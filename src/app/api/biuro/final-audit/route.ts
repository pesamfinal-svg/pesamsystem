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
import { runDeterministicFinalAuditPhaseA, runFinalAuditAgent } from '@/lib/biuro/final-audit.agent';
import type { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import type { FinalAuditProposal } from '@/types/biuro/blackbox.types';

export const runtime = 'nodejs';

async function loadAuditDataset(monthKey: string) {
  const [delSnap, invSnap, notesSnap, expSnap, blackboxEvents] = await Promise.all([
    adminDb.collection('reconciled_deliveries').limit(1000).get(),
    adminDb.collection('reconciled_invoices').limit(1000).get(),
    adminDb.collection('driver_wz_notes').limit(500).get(),
    adminDb.collection('site_expenses').limit(1000).get(),
    getMonthBlackboxEvents(monthKey, undefined, 500).catch(() => []),
  ]);

  return {
    monthKey,
    deliveries: delSnap.docs.map(d => d.data() as ReconciledDelivery),
    invoices: invSnap.docs.map(d => ({ id: d.id, ...(d.data() as KSeFMatchResult) })),
    driverNotes: notesSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) })),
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
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd odczytu Ostatecznego sprawdzenia.' },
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

    await Promise.all(
      proposals.map(async prop => {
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

    const blackboxEvents = await getMonthBlackboxEvents(monthKey, undefined, 500).catch(() => dataset.blackboxEvents);

    return NextResponse.json({
      success: true,
      month_key: monthKey,
      used_ai: usedAi,
      phaseA,
      proposals,
      blackbox_events: blackboxEvents,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd uruchamiania Ostatecznego sprawdzenia.' },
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

    return NextResponse.json({
      success: true,
      proposal: updated,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd zapisu decyzji audytu.' },
      { status: 500 }
    );
  }
}
