// src/app/api/biuro/final-audit/route.ts
//
// Endpoint zakładki "Ostateczne sprawdzenie" (Moduł 7):
// - GET ?month=YYYY-MM -> podsumowanie Fazy A, zapisane propozycje oraz zdarzenia Czarnej Skrzynki
// - POST { month_key } -> uruchamia Fazę A + Fazę B (gemini-2.5-pro z narzędziami na czystych JSON-ach)
// - PATCH { month_key, proposal_id, decision, decided_by?, decision_note? } -> Zatwierdź / Odrzuć propozycję i wpis do Czarnej Skrzynki

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { getNowWarsawTimestamp, getTodayWarsaw, getYearMonth } from '@/lib/biuro/date-utils';
import { getMonthBlackboxEvents, recordBlackboxEvent } from '@/lib/biuro/blackbox-ledger';
import { runDeterministicFinalAuditPhaseA, runFinalAuditAgent, type AuditDataset } from '@/lib/biuro/final-audit.agent';
import { reconcilePendingInvoicesForVendor } from '@/lib/biuro/normalization/reconcile-pending-invoices';
import type { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import type { FinalAuditProposal } from '@/types/biuro/blackbox.types';

export const runtime = 'nodejs';

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

async function loadAuditDataset(monthKey: string): Promise<AuditDataset> {
  const [delSnap, invSnap, notesSnap, expSnap, blackboxEvents] = await Promise.all([
    adminDb.collection('reconciled_deliveries').get(),
    adminDb.collection('reconciled_invoices').get(),
    adminDb.collection('driver_wz_notes').get(),
    adminDb.collection('site_expenses').get(),
    getMonthBlackboxEvents(monthKey, undefined, 500).catch(() => []),
  ]);

  return {
    monthKey,
    deliveries: delSnap.docs.map(d => d.data() as ReconciledDelivery),
    invoices: invSnap.docs.map(d => ({ id: d.id, ...(d.data() as KSeFMatchResult) })),
    driverNotes: notesSnap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<AuditDataset['driverNotes'][number], 'id'>) })),
    siteExpenses: expSnap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<SiteExpenseRecord, 'id'>) })),
    blackboxEvents,
  };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const monthKey = (searchParams.get('month') || getYearMonth(getTodayWarsaw())).trim();
    if (!/^\d{4}-\d{2}$/.test(monthKey)) {
      return NextResponse.json({ success: false, error: 'Niepoprawny format miesiąca (YYYY-MM).' }, { status: 400 });
    }

    const [dataset, propSnap] = await Promise.all([
      loadAuditDataset(monthKey),
      adminDb
        .collection('biuro_final_audits')
        .doc(monthKey)
        .collection('proposals')
        .limit(100)
        .get(),
    ]);

    const phaseA = runDeterministicFinalAuditPhaseA(dataset);
    const proposals: FinalAuditProposal[] = propSnap.docs.map(d => d.data() as FinalAuditProposal);

    return NextResponse.json({
      success: true,
      month_key: monthKey,
      phaseA,
      proposals,
      blackbox_events: dataset.blackboxEvents,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: getErrorMessage(err, 'Błąd odczytu Ostatecznego sprawdzenia.') },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const monthKey = String(body.month_key || getYearMonth(getTodayWarsaw())).trim();
    if (!/^\d{4}-\d{2}$/.test(monthKey)) {
      return NextResponse.json({ success: false, error: 'Wymagany parametr month_key (YYYY-MM).' }, { status: 400 });
    }

    const dataset = await loadAuditDataset(monthKey);
    const { phaseA, proposals, usedAi } = await runFinalAuditAgent(dataset);

    const proposalsCol = adminDb
      .collection('biuro_final_audits')
      .doc(monthKey)
      .collection('proposals');

    const existingSnap = await proposalsCol.get();
    const resolvedKeys = new Set<string>();
    const pendingDeletions: Promise<unknown>[] = [];

    for (const docSnap of existingSnap.docs) {
      const existing = docSnap.data() as FinalAuditProposal;
      if (existing.status === 'PENDING') {
        pendingDeletions.push(docSnap.ref.delete());
      } else {
        const key = `${existing.recommended_action?.action_type}:${existing.recommended_action?.target_entity_kind}:${existing.recommended_action?.target_entity_id}`;
        resolvedKeys.add(key);
      }
    }
    await Promise.all(pendingDeletions);

    const newProposals = proposals.filter(prop => {
      const key = `${prop.recommended_action.action_type}:${prop.recommended_action.target_entity_kind}:${prop.recommended_action.target_entity_id}`;
      if (resolvedKeys.has(key)) return false;
      resolvedKeys.add(key);
      return true;
    });

    await Promise.all(
      newProposals.map(async prop => {
        await proposalsCol.doc(prop.id).set(prop);
        await recordBlackboxEvent({
          month_key: monthKey,
          actor: usedAi ? 'AI_AGENT' : 'SYSTEM',
          event_type: 'AI_AUDIT_PROPOSED',
          entity: {
            kind: 'AUDIT_PROPOSAL',
            id: prop.id,
            number: prop.recommended_action.target_entity_id,
          },
          reason_code: prop.category,
          summary: prop.title,
          after_snapshot: { category: prop.category, severity: prop.severity },
        });
      })
    );

    const allProposalsSnap = await proposalsCol.get();
    const allProposals: FinalAuditProposal[] = allProposalsSnap.docs.map(d => d.data() as FinalAuditProposal);
    const blackboxEvents = await getMonthBlackboxEvents(monthKey, undefined, 500).catch(() => dataset.blackboxEvents);

    return NextResponse.json({
      success: true,
      month_key: monthKey,
      used_ai: usedAi,
      phaseA,
      proposals: allProposals,
      blackbox_events: blackboxEvents,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: getErrorMessage(err, 'Błąd uruchamiania Ostatecznego sprawdzenia.') },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const monthKey = String(body.month_key || '').trim();
    const proposalId = String(body.proposal_id || '').trim();
    const decision = String(body.decision || '').toUpperCase();
    const decidedBy = String(body.decided_by || 'Biuro').trim();
    const decisionNote = body.decision_note ? String(body.decision_note).trim() : null;

    if (!/^\d{4}-\d{2}$/.test(monthKey) || !proposalId) {
      return NextResponse.json(
        { success: false, error: 'Wymagane parametry: month_key (YYYY-MM) i proposal_id.' },
        { status: 400 }
      );
    }
    if (decision !== 'ACCEPTED' && decision !== 'REJECTED') {
      return NextResponse.json(
        { success: false, error: 'Parametr decision musi mieć wartość ACCEPTED lub REJECTED.' },
        { status: 400 }
      );
    }

    const propRef = adminDb
      .collection('biuro_final_audits')
      .doc(monthKey)
      .collection('proposals')
      .doc(proposalId);
    const snap = await propRef.get();
    if (!snap.exists) {
      return NextResponse.json({ success: false, error: 'Nie znaleziono wskazanej propozycji.' }, { status: 404 });
    }

    const prev = snap.data() as FinalAuditProposal;
    const nowWarsaw = getNowWarsawTimestamp();
    const updated: FinalAuditProposal = {
      ...prev,
      status: decision as 'ACCEPTED' | 'REJECTED',
      decided_at_warsaw: nowWarsaw,
      decided_by: decidedBy,
      decision_note: decisionNote,
    };

    await propRef.set(updated, { merge: true });

    await recordBlackboxEvent({
      month_key: monthKey,
      actor: 'BIURO',
      event_type: decision === 'ACCEPTED' ? 'AI_AUDIT_ACCEPTED' : 'AI_AUDIT_REJECTED',
      entity: {
        kind: 'AUDIT_PROPOSAL',
        id: proposalId,
        number: prev.recommended_action?.target_entity_id || proposalId,
      },
      reason_code: prev.category,
      summary: `${decision === 'ACCEPTED' ? 'Zatwierdzono' : 'Odrzucono'}: ${prev.title}`,
      before_snapshot: { status: prev.status },
      after_snapshot: { status: updated.status, decided_by: decidedBy, decision_note: decisionNote },
    });

    let actionApplied = false;
    if (decision === 'ACCEPTED' && prev.recommended_action) {
      const action = prev.recommended_action;
      const payload = action.payload || {};
      const targetId = action.target_entity_id;

      if (action.action_type === 'MARK_DUPLICATE' && action.target_entity_kind === 'SITE_EXPENSE' && targetId) {
        await adminDb.collection('site_expenses').doc(targetId).set(
          {
            approval_status: 'REJECTED',
            rejectedReason: decisionNote || 'Oznaczono jako duplikat faktury KSeF (Ostateczne sprawdzenie)',
            rejectedByName: decidedBy,
            rejectedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        actionApplied = true;
      } else if (action.action_type === 'MOVE_BILLING_MONTH' && action.target_entity_kind === 'INVOICE' && targetId) {
        const targetMonth = String(payload.target_month || prev.month_key || '').trim();
        if (/^\d{4}-\d{2}$/.test(targetMonth)) {
          await adminDb.collection('reconciled_invoices').doc(targetId).set(
            { billing_month: targetMonth },
            { merge: true }
          );
          await recordBlackboxEvent({
            month_key: monthKey,
            actor: 'BIURO',
            event_type: 'HUMAN_OVERRIDE',
            entity: { kind: 'INVOICE', id: targetId, number: targetId },
            reason_code: 'MOVE_BILLING_MONTH',
            summary: `Przeniesiono fakturę ${targetId} do miesiąca rozliczeniowego ${targetMonth}`,
            after_snapshot: { billing_month: targetMonth },
          });
          actionApplied = true;
        }
      } else if (action.action_type === 'RESOLVE_SITE_CONFLICT' && targetId && payload.site_id) {
        const siteId = String(payload.site_id);
        const siteName = payload.site_name ? String(payload.site_name) : siteId;
        if (action.target_entity_kind === 'INVOICE') {
          await adminDb.collection('reconciled_invoices').doc(targetId).set(
            {
              target_site_id: siteId,
              target_site: siteName,
              site_conflict: null,
              requires_hitl_review: false,
            },
            { merge: true }
          );
          await recordBlackboxEvent({
            month_key: monthKey,
            actor: 'BIURO',
            event_type: 'HUMAN_OVERRIDE',
            entity: { kind: 'INVOICE', id: targetId, number: targetId },
            reason_code: 'RESOLVE_SITE_CONFLICT',
            summary: `Rozwiązano konflikt budowy na fakturze ${targetId} -> ${siteName}`,
            after_snapshot: { target_site_id: siteId, target_site: siteName },
          });
          actionApplied = true;
        } else if (action.target_entity_kind === 'WZ') {
          await adminDb.collection('reconciled_deliveries').doc(targetId).set(
            {
              parties: {
                target_site_id: siteId,
                target_site: siteName,
                site_match_status: 'MATCHED',
                site_resolution_source: 'MANUAL',
                site_conflict: null,
              },
            },
            { merge: true }
          );
          await recordBlackboxEvent({
            month_key: monthKey,
            actor: 'BIURO',
            event_type: 'WZ_SITE_RESOLVED',
            entity: { kind: 'WZ', id: targetId, number: targetId },
            reason_code: 'RESOLVE_SITE_CONFLICT',
            summary: `Rozwiązano konflikt budowy na WZ ${targetId} -> ${siteName}`,
            after_snapshot: { target_site_id: siteId, target_site: siteName },
          });
          actionApplied = true;
        }
      } else if (action.action_type === 'LINK_DRIVER_NOTE' && action.target_entity_kind === 'DRIVER_NOTE' && targetId && payload.matched_document_no) {
        const matchedNo = String(payload.matched_document_no);
        const matchedType = payload.matched_document_type ? String(payload.matched_document_type) : 'WZ';
        await adminDb.collection('driver_wz_notes').doc(targetId).set(
          {
            matched_document_no: matchedNo,
            matched_document_type: matchedType,
            matched_at: new Date().toISOString(),
          },
          { merge: true }
        );
        await recordBlackboxEvent({
          month_key: monthKey,
          actor: 'BIURO',
          event_type: 'DRIVER_NOTE_LINKED',
          entity: { kind: 'DRIVER_NOTE', id: targetId, number: matchedNo },
          reason_code: 'LINK_DRIVER_NOTE',
          summary: `Powiązano meldunek kierowcy ${targetId} z dokumentem ${matchedType} ${matchedNo}`,
          after_snapshot: { matched_document_no: matchedNo, matched_document_type: matchedType },
        });
        actionApplied = true;
      } else if (action.action_type === 'LINK_WZ_TO_INVOICE' && action.target_entity_kind === 'INVOICE' && targetId) {
        const invRef = adminDb.collection('reconciled_invoices').doc(targetId);
        const invSnap = await invRef.get();
        const invData = (invSnap.data() || {}) as Partial<KSeFMatchResult>;
        const wzIds = Array.isArray(payload.wz_ids) ? payload.wz_ids.map(String) : [];
        const existingWzNos = Array.isArray(invData.found_wz_numbers) ? invData.found_wz_numbers : [];
        const mergedWzNos = Array.from(new Set([...existingWzNos, ...wzIds]));
        const invNumber = invData.invoice_number || targetId;

        if (mergedWzNos.length > 0) {
          await invRef.set(
            {
              found_wz_numbers: mergedWzNos,
              requires_hitl_review: false,
              updated_at: new Date().toISOString(),
            },
            { merge: true }
          );
        }
        if (invData.vendor_nip) {
          await reconcilePendingInvoicesForVendor(String(invData.vendor_nip)).catch(() => 0);
        }
        await recordBlackboxEvent({
          month_key: monthKey,
          actor: 'BIURO',
          event_type: 'HUMAN_OVERRIDE',
          entity: { kind: 'INVOICE', id: targetId, number: invNumber },
          reason_code: 'LINK_WZ_TO_INVOICE',
          summary: `Powiązano fakturę ${invNumber} z WZ (${mergedWzNos.join(', ') || 'przeliczono'})`,
          after_snapshot: { found_wz_numbers: mergedWzNos },
        });
        actionApplied = true;
      }
    }

    return NextResponse.json({
      success: true,
      proposal: updated,
      action_applied: actionApplied,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: getErrorMessage(err, 'Błąd zapisu decyzji audytu.') },
      { status: 500 }
    );
  }
}
