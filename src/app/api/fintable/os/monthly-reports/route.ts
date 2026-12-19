import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import type { MonthlyExecutiveReportSnapshot } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function sanitizeId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const monthKey = searchParams.get('monthKey') || '';

    const [reportsSnap, closedSnap] = await Promise.all([
      adminDb.collection('fintable_monthly_reports').limit(150).get().catch(() => null),
      adminDb.collection('closed_months').limit(60).get().catch(() => null),
    ]);

    const reports: MonthlyExecutiveReportSnapshot[] = [];
    if (reportsSnap) {
      for (const doc of reportsSnap.docs) {
        const data = doc.data() as MonthlyExecutiveReportSnapshot;
        if (monthKey && data.monthKey !== monthKey) continue;
        reports.push(data);
      }
    }

    const closedMonths: string[] = [];
    if (closedSnap) {
      for (const doc of closedSnap.docs) {
        const data = doc.data() as { month_key?: string };
        closedMonths.push(data.month_key || doc.id);
      }
    }
    for (const rep of reports) {
      if (rep.status === 'SIGNED_DIGITAL' && !closedMonths.includes(rep.monthKey)) {
        closedMonths.push(rep.monthKey);
      }
    }

    reports.sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''));

    return NextResponse.json(
      {
        success: true,
        reports,
        closedMonths: Array.from(new Set(closedMonths)).sort(),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/monthly-reports GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać raportów miesięcznych.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      report?: MonthlyExecutiveReportSnapshot;
    };
    const report = body.report;
    if (!report || !report.monthKey || !report.siteName) {
      return NextResponse.json(
        { success: false, error: 'Brak wymaganych danych raportu (monthKey, siteName).' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const nowIso = new Date().toISOString();
    const safeId = sanitizeId(
      report.id ||
        `rep_${report.monthKey}_${report.siteName}_${report.contractorFilter || 'all'}`
    );

    const saved: MonthlyExecutiveReportSnapshot = {
      ...report,
      id: safeId,
      updatedAtIso: nowIso,
      ...(report.status === 'SIGNED_DIGITAL'
        ? {
            signedByUid: auth.actor.uid || report.signedByUid || 'unknown',
            signedByName: report.signedByName || auth.actor.name || auth.actor.email || 'Szef',
            signedAtIso: report.signedAtIso || nowIso,
          }
        : {}),
    };

    await adminDb
      .collection('fintable_monthly_reports')
      .doc(safeId)
      .set(saved, { merge: true });

    // Jeśli raport obejmuje całą budowę/miesiąc i został podpisany cyfrowo,
    // zapisz ślad zamknięcia okresu kompatybilny z month-closing.ts
    if (
      saved.status === 'SIGNED_DIGITAL' &&
      saved.siteName === 'ALL' &&
      (!saved.contractorFilter || saved.contractorFilter === 'ALL')
    ) {
      await adminDb
        .collection('closed_months')
        .doc(sanitizeId(saved.monthKey))
        .set(
          {
            month_key: saved.monthKey,
            closed_at_warsaw: nowIso,
            closed_by: saved.signedByName || 'Zarząd',
            snapshot_totals: {
              invoiced_net: saved.totals.invoicedNet,
              open_wz_net: saved.totals.openWzNet,
              approved_receipts: saved.totals.receiptsGross,
            },
            notes: saved.executiveNotes || null,
          },
          { merge: true }
        )
        .catch(() => {});
    }

    return NextResponse.json(
      { success: true, report: saved },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/monthly-reports POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zapisać raportu miesięcznego.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
