// src/app/api/biuro/final-audit/deep-solve/route.ts
//
// Endpoint Drugiego Toru Rozumowania (Tor 2: Goal-Oriented Python Sandbox Solver):
// - GET ?month=YYYY-MM -> zwraca zapisane grupy wielowariantowych planów (Plan A/B/C)
// - POST { month_key } -> uruchamia Python Sandbox Solver na pełnych JSON-ach + zapisuje plany
// - PATCH { month_key, group_id, plan_id, step_id, decision, ... } -> zatwierdza/odrzuca krok po kroku

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { getNowWarsawTimestamp, getTodayWarsaw, getYearMonth } from '@/lib/biuro/date-utils';
import { getMonthBlackboxEvents, recordBlackboxEvent } from '@/lib/biuro/blackbox-ledger';
import { runDeepAuditSolver, type DeepAuditDataset } from '@/lib/biuro/final-audit-deep.agent';
import { reconcilePendingInvoicesForVendor } from '@/lib/biuro/normalization/reconcile-pending-invoices';
import type { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import type {
  DeepAuditPlanGroup,
  DeepPlanStep,
  FinalAuditProposal,
} from '@/types/biuro/blackbox.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

async function loadDeepAuditDataset(monthKey: string): Promise<DeepAuditDataset> {
  const [delSnap, invSnap, notesSnap, expSnap, sitesSnap, propSnap] = await Promise.all([
    adminDb.collection('reconciled_deliveries').get(),
    adminDb.collection('reconciled_invoices').get(),
    adminDb.collection('driver_wz_notes').get(),
    adminDb.collection('site_expenses').get(),
    adminDb.collection('sites').get(),
    adminDb
      .collection('biuro_final_audits')
      .doc(monthKey)
      .collection('proposals')
      .limit(100)
      .get(),
  ]);

  return {
    monthKey,
    deliveries: delSnap.docs.map(d => d.data() as ReconciledDelivery),
    invoices: invSnap.docs.map(d => ({ id: d.id, ...(d.data() as KSeFMatchResult) })),
    driverNotes: notesSnap.docs.map(d => ({
      id: d.id,
      ...(d.data() as Omit<DeepAuditDataset['driverNotes'][number], 'id'>),
    })),
    siteExpenses: expSnap.docs.map(d => ({
      id: d.id,
      ...(d.data() as Omit<SiteExpenseRecord, 'id'>),
    })),
    sites: sitesSnap.docs.map(d => {
      const data = d.data() as { name?: string; location?: string };
      return {
        id: d.id,
        name: data.name || d.id,
        location: data.location,
      };
    }),
    phaseBProposals: propSnap.docs.map(d => d.data() as FinalAuditProposal),
  };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const monthKey = (searchParams.get('month') || getYearMonth(getTodayWarsaw())).trim();
    if (!/^\d{4}-\d{2}$/.test(monthKey)) {
      return NextResponse.json({ success: false, error: 'Niepoprawny format miesiąca (YYYY-MM).' }, { status: 400 });
    }

    const snap = await adminDb
      .collection('biuro_final_audits')
      .doc(monthKey)
      .collection('deep_plans')
      .limit(50)
      .get();

    const groups: DeepAuditPlanGroup[] = snap.docs.map(d => d.data() as DeepAuditPlanGroup);

    return NextResponse.json({
      success: true,
      month_key: monthKey,
      groups,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: getErrorMessage(err, 'Błąd odczytu planów Toru 2.') },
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

    const dataset = await loadDeepAuditDataset(monthKey);
    const { groups, rawStdout, usedFallbackExtractor } = await runDeepAuditSolver(dataset);

    const deepPlansCol = adminDb
      .collection('biuro_final_audits')
      .doc(monthKey)
      .collection('deep_plans');

    // Usuń tylko te grupy, w których żaden krok nie został jeszcze zatwierdzony/odrzucony
    const existingSnap = await deepPlansCol.get();
    const deletions: Promise<unknown>[] = [];
    for (const docSnap of existingSnap.docs) {
      const existing = docSnap.data() as DeepAuditPlanGroup;
      const hasDecisions = existing.plans?.some(p =>
        p.steps?.some(s => s.status !== 'PENDING')
      );
      if (!hasDecisions) {
        deletions.push(docSnap.ref.delete());
      }
    }
    await Promise.all(deletions);

    await Promise.all(
      groups.map(async grp => {
        await deepPlansCol.doc(grp.id).set(grp);
        await recordBlackboxEvent({
          month_key: monthKey,
          actor: 'AI_AGENT',
          event_type: 'DEEP_SOLVE_PROPOSED',
          entity: {
            kind: 'AUDIT_PROPOSAL',
            id: grp.id,
            number: grp.plans[0]?.title || grp.id,
          },
          reason_code: 'TOR2_DEEP_SOLVE',
          summary: `Tor 2: ${grp.problem_summary} (${grp.plans.length} wariantów)`,
          after_snapshot: {
            plans_count: grp.plans.length,
            best_deviation_net: grp.plans[0]?.financial_deviation_net ?? null,
          },
        });
      })
    );

    const allSnap = await deepPlansCol.get();
    const allGroups: DeepAuditPlanGroup[] = allSnap.docs.map(d => d.data() as DeepAuditPlanGroup);
    const blackboxEvents = await getMonthBlackboxEvents(monthKey, undefined, 500).catch(() => []);

    return NextResponse.json({
      success: true,
      month_key: monthKey,
      groups: allGroups,
      raw_stdout: rawStdout,
      used_fallback_extractor: usedFallbackExtractor,
      blackbox_events: blackboxEvents,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: getErrorMessage(err, 'Błąd uruchamiania Toru 2 (Sandbox).') },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const monthKey = String(body.month_key || '').trim();
    const groupId = String(body.group_id || '').trim();
    const planId = String(body.plan_id || '').trim();
    const stepId = body.step_id ? String(body.step_id).trim() : null;
    const selectPlanOnly = Boolean(body.select_plan_only);
    const decision = String(body.decision || '').toUpperCase();
    const decidedBy = String(body.decided_by || 'Biuro').trim();
    const decisionNote = body.decision_note ? String(body.decision_note).trim() : null;

    if (!/^\d{4}-\d{2}$/.test(monthKey) || !groupId || !planId) {
      return NextResponse.json(
        { success: false, error: 'Wymagane parametry: month_key, group_id, plan_id.' },
        { status: 400 }
      );
    }

    const groupRef = adminDb
      .collection('biuro_final_audits')
      .doc(monthKey)
      .collection('deep_plans')
      .doc(groupId);
    const groupSnap = await groupRef.get();
    if (!groupSnap.exists) {
      return NextResponse.json({ success: false, error: 'Nie znaleziono wskazanej grupy planów.' }, { status: 404 });
    }

    const group = groupSnap.data() as DeepAuditPlanGroup;
    const targetPlan = group.plans.find(p => p.id === planId);
    if (!targetPlan) {
      return NextResponse.json({ success: false, error: 'Nie znaleziono wskazanego wariantu planu.' }, { status: 404 });
    }

    if (selectPlanOnly) {
      const updatedGroup: DeepAuditPlanGroup = { ...group, selected_plan_id: planId };
      await groupRef.set(updatedGroup, { merge: true });
      return NextResponse.json({ success: true, group: updatedGroup, action_applied: false });
    }

    if (!stepId || (decision !== 'ACCEPTED' && decision !== 'REJECTED')) {
      return NextResponse.json(
        { success: false, error: 'Wymagane parametry: step_id oraz decision (ACCEPTED | REJECTED).' },
        { status: 400 }
      );
    }

    const targetStep = targetPlan.steps.find(s => s.id === stepId);
    if (!targetStep) {
      return NextResponse.json({ success: false, error: 'Nie znaleziono wskazanego kroku.' }, { status: 404 });
    }

    const nowWarsaw = getNowWarsawTimestamp();
    const updatedStep: DeepPlanStep = {
      ...targetStep,
      status: decision as 'ACCEPTED' | 'REJECTED',
      decided_at_warsaw: nowWarsaw,
      decided_by: decidedBy,
      decision_note: decisionNote,
    };

    let actionApplied = false;

    if (decision === 'ACCEPTED') {
      const p = targetStep.payload || {};
      const targetId = targetStep.target_entity_id;

      if (targetStep.action_type === 'REASSIGN_WZ_SITE' && targetId && p.to_site_id) {
        const siteId = String(p.to_site_id);
        const siteName = p.to_site_name ? String(p.to_site_name) : siteId;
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
          entity: { kind: 'WZ', id: targetId, number: targetStep.target_entity_number || targetId, site_id: siteId },
          reason_code: 'TOR2_REASSIGN_WZ_SITE',
          summary: `Tor 2: Przepisano WZ ${targetStep.target_entity_number || targetId} na budowę ${siteName}`,
          before_snapshot: { site_id: p.from_site_id || null, site_name: p.from_site_name || null },
          after_snapshot: { site_id: siteId, site_name: siteName },
        });
        actionApplied = true;
      } else if (targetStep.action_type === 'REASSIGN_INVOICE_SITE' && targetId && p.to_site_id) {
        const siteId = String(p.to_site_id);
        const siteName = p.to_site_name ? String(p.to_site_name) : siteId;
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
          entity: { kind: 'INVOICE', id: targetId, number: targetStep.target_entity_number || targetId, site_id: siteId },
          reason_code: 'TOR2_REASSIGN_INVOICE_SITE',
          summary: `Tor 2: Przepisano fakturę ${targetStep.target_entity_number || targetId} na budowę ${siteName}`,
          before_snapshot: { site_id: p.from_site_id || null, site_name: p.from_site_name || null },
          after_snapshot: { site_id: siteId, site_name: siteName },
        });
        actionApplied = true;
      } else if (targetStep.action_type === 'MOVE_BILLING_MONTH' && targetId && p.target_month) {
        const targetMonth = String(p.target_month).trim();
        if (/^\d{4}-\d{2}$/.test(targetMonth)) {
          await adminDb.collection('reconciled_invoices').doc(targetId).set(
            { billing_month: targetMonth },
            { merge: true }
          );
          await recordBlackboxEvent({
            month_key: monthKey,
            actor: 'BIURO',
            event_type: 'HUMAN_OVERRIDE',
            entity: { kind: 'INVOICE', id: targetId, number: targetStep.target_entity_number || targetId },
            reason_code: 'TOR2_MOVE_BILLING_MONTH',
            summary: `Tor 2: Przeniesiono fakturę ${targetStep.target_entity_number || targetId} do miesiąca ${targetMonth}`,
            after_snapshot: { billing_month: targetMonth },
          });
          actionApplied = true;
        }
      } else if (targetStep.action_type === 'LINK_WZ_TO_INVOICE' && targetId) {
        const invRef = adminDb.collection('reconciled_invoices').doc(targetId);
        const invSnap = await invRef.get();
        const invData = (invSnap.data() || {}) as Partial<KSeFMatchResult>;
        const wzIds = Array.isArray(p.wz_ids) ? p.wz_ids.map(String) : [];
        const wzNumbers = Array.isArray(p.wz_numbers) ? p.wz_numbers.map(String) : [];
        const existingWzNos = Array.isArray(invData.found_wz_numbers) ? invData.found_wz_numbers : [];
        const mergedWzNos = Array.from(new Set([...existingWzNos, ...(wzNumbers.length > 0 ? wzNumbers : wzIds)]));
        const invNumber = invData.invoice_number || targetStep.target_entity_number || targetId;

        await invRef.set(
          {
            found_wz_numbers: mergedWzNos,
            requires_hitl_review: false,
            updated_at: new Date().toISOString(),
          },
          { merge: true }
        );

        await Promise.all(
          wzIds.map(async wzId => {
            const wzRef = adminDb.collection('reconciled_deliveries').doc(wzId);
            const wzSnap = await wzRef.get();
            if (!wzSnap.exists) return;
            const wzData = wzSnap.data() as ReconciledDelivery;
            const prevNos = wzData.financial_summary?.ksef_matched_invoice_nos || [];
            const nextNos = Array.from(new Set([...prevNos, invNumber]));
            await wzRef.set(
              {
                financial_summary: {
                  ...wzData.financial_summary,
                  ksef_matched_invoice_no: nextNos[0] || invNumber,
                  ksef_matched_invoice_nos: nextNos,
                },
              },
              { merge: true }
            );
          })
        );

        const vendorNip = p.vendor_nip || invData.vendor_nip;
        if (vendorNip) {
          await reconcilePendingInvoicesForVendor(String(vendorNip)).catch(() => 0);
        }

        await recordBlackboxEvent({
          month_key: monthKey,
          actor: 'BIURO',
          event_type: 'HUMAN_OVERRIDE',
          entity: { kind: 'INVOICE', id: targetId, number: invNumber },
          reason_code: 'TOR2_LINK_WZ_TO_INVOICE',
          summary: `Tor 2: Powiązano WZ (${mergedWzNos.join(', ')}) z fakturą ${invNumber}`,
          after_snapshot: { found_wz_numbers: mergedWzNos },
        });
        actionApplied = true;
      } else if (targetStep.action_type === 'LINK_DRIVER_NOTE' && targetId && p.matched_document_no) {
        const matchedNo = String(p.matched_document_no);
        const matchedType = p.matched_document_type ? String(p.matched_document_type) : 'WZ';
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
          reason_code: 'TOR2_LINK_DRIVER_NOTE',
          summary: `Tor 2: Powiązano meldunek ${targetId} z ${matchedType} ${matchedNo}`,
          after_snapshot: { matched_document_no: matchedNo, matched_document_type: matchedType },
        });
        actionApplied = true;
      } else if (targetStep.action_type === 'MARK_DUPLICATE' && targetId) {
        await adminDb.collection('site_expenses').doc(targetId).set(
          {
            approval_status: 'REJECTED',
            rejectedReason: decisionNote || 'Oznaczono jako duplikat faktury KSeF (Tor 2)',
            rejectedByName: decidedBy,
            rejectedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        actionApplied = true;
      }
    }

    await recordBlackboxEvent({
      month_key: monthKey,
      actor: 'BIURO',
      event_type: decision === 'ACCEPTED' ? 'DEEP_STEP_APPLIED' : 'DEEP_STEP_REJECTED',
      entity: {
        kind: 'DEEP_PLAN_STEP',
        id: stepId,
        number: targetStep.target_entity_number || targetStep.target_entity_id,
      },
      reason_code: targetStep.action_type,
      summary: `${decision === 'ACCEPTED' ? 'Zatwierdzono krok' : 'Odrzucono krok'}: ${targetStep.title}`,
      before_snapshot: { status: targetStep.status, before: targetStep.before_summary },
      after_snapshot: { status: updatedStep.status, after: targetStep.after_summary, action_applied: actionApplied },
    });

    const updatedGroup: DeepAuditPlanGroup = {
      ...group,
      selected_plan_id: planId,
      plans: group.plans.map(pl =>
        pl.id === planId
          ? { ...pl, steps: pl.steps.map(st => (st.id === stepId ? updatedStep : st)) }
          : pl
      ),
    };

    await groupRef.set(updatedGroup, { merge: true });
    const blackboxEvents = await getMonthBlackboxEvents(monthKey, undefined, 500).catch(() => []);

    return NextResponse.json({
      success: true,
      group: updatedGroup,
      action_applied: actionApplied,
      blackbox_events: blackboxEvents,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: getErrorMessage(err, 'Błąd zapisu decyzji kroku Toru 2.') },
      { status: 500 }
    );
  }
}
