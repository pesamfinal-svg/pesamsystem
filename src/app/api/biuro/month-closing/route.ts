// src/app/api/biuro/month-closing/route.ts
//
// Endpoint zamykania miesiąca księgowego (D1, D2, C7):
// - GET ?month=YYYY-MM -> zwraca listę zamkniętych miesięcy oraz checklistę gotowości do zamknięcia
// - POST { month_key, closed_by, notes?, force? } -> zamyka miesiąc w `biuro_closed_months` i dopisuje `MONTH_CLOSED` do Czarnej Skrzynki

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { buildMonthCloseChecklist } from '@/lib/biuro/month-closing';
import { getNowWarsawTimestamp, getTodayWarsaw, getYearMonth } from '@/lib/biuro/date-utils';
import { recordBlackboxEvent } from '@/lib/biuro/blackbox-ledger';
import type { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const monthKey = (searchParams.get('month') || getYearMonth(getTodayWarsaw())).trim();

    const [closedSnap, delSnap, invSnap, notesSnap, expSnap] = await Promise.all([
      adminDb.collection('biuro_closed_months').get(),
      adminDb.collection('reconciled_deliveries').limit(1000).get(),
      adminDb.collection('reconciled_invoices').limit(1000).get(),
      adminDb.collection('driver_wz_notes').limit(500).get(),
      adminDb.collection('site_expenses').limit(1000).get(),
    ]);

    const closedMonths = closedSnap.docs.map(d => ({ id: d.id, ...(d.data() as { month_key?: string } & Record<string, unknown>) }));
    const checklist = buildMonthCloseChecklist({
      monthKey,
      deliveries: delSnap.docs.map(d => d.data() as ReconciledDelivery),
      invoices: invSnap.docs.map(d => ({ id: d.id, ...(d.data() as KSeFMatchResult) })),
      driverNotes: notesSnap.docs.map(d => ({ id: d.id, ...(d.data() as Record<string, unknown>) })),
      siteExpenses: expSnap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<SiteExpenseRecord, 'id'>) })),
    });

    return NextResponse.json({
      success: true,
      month_key: monthKey,
      is_closed: closedMonths.some(m => m.id === monthKey || m.month_key === monthKey),
      closed_months: closedMonths,
      checklist,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Błąd odczytu stanu zamknięcia miesiąca.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const monthKey = String(body.month_key || '').trim();
    const closedBy = String(body.closed_by || 'Biuro').trim();
    const notes = body.notes ? String(body.notes).trim() : null;
    const force = Boolean(body.force);

    if (!/^\d{4}-\d{2}$/.test(monthKey)) {
      return NextResponse.json(
        { success: false, error: 'Wymagany poprawny parametr month_key (YYYY-MM).' },
        { status: 400 }
      );
    }

    const [delSnap, invSnap, notesSnap, expSnap] = await Promise.all([
      adminDb.collection('reconciled_deliveries').limit(1000).get(),
      adminDb.collection('reconciled_invoices').limit(1000).get(),
      adminDb.collection('driver_wz_notes').limit(500).get(),
      adminDb.collection('site_expenses').limit(1000).get(),
    ]);

    const checklist = buildMonthCloseChecklist({
      monthKey,
      deliveries: delSnap.docs.map(d => d.data() as ReconciledDelivery),
      invoices: invSnap.docs.map(d => ({ id: d.id, ...(d.data() as KSeFMatchResult) })),
      driverNotes: notesSnap.docs.map(d => ({ id: d.id, ...(d.data() as Record<string, unknown>) })),
      siteExpenses: expSnap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<SiteExpenseRecord, 'id'>) })),
    });

    if (!checklist.is_ready_to_close && !force) {
      return NextResponse.json(
        {
          success: false,
          error: `Miesiąc ${monthKey} posiada ${checklist.blocking_count} otwartych spraw blokujących zamknięcie.`,
          checklist,
        },
        { status: 409 }
      );
    }

    const closedAtWarsaw = getNowWarsawTimestamp();
    const record = {
      month_key: monthKey,
      closed_at_warsaw: closedAtWarsaw,
      closed_by: closedBy,
      notes,
      forced: force && !checklist.is_ready_to_close,
      blocking_count_at_close: checklist.blocking_count,
    };

    await adminDb.collection('biuro_closed_months').doc(monthKey).set(record);

    await recordBlackboxEvent({
      month_key: monthKey,
      actor: 'BIURO',
      event_type: 'MONTH_CLOSED',
      entity: { kind: 'MONTH', id: monthKey, number: monthKey },
      reason_code: force ? 'MONTH_CLOSED_FORCED' : 'MONTH_CLOSED_CLEAN',
      after_snapshot: record,
    });

    return NextResponse.json({
      success: true,
      closed_month: record,
      checklist,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Błąd zamykania miesiąca.' },
      { status: 500 }
    );
  }
}
