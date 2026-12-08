// src/app/api/biuro/price-radar/route.ts
// Endpoint analityczny "Radar Cen dla Szefa" — tylko odczyt, poza księgowaniem faktur.

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { buildBossPriceRadarAlerts } from '@/lib/biuro/price-radar.service';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import type { KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const snap = await adminDb
      .collection('reconciled_invoices')
      .orderBy('updated_at', 'desc')
      .limit(300)
      .get();
    const invoices = snap.docs.map(d => d.data() as KSeFMatchResult);
    const alerts = buildBossPriceRadarAlerts(invoices);

    return NextResponse.json(
      {
        success: true,
        count: alerts.length,
        alerts,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, alerts: [], error: err instanceof Error ? err.message : 'Błąd Radaru Cen.' },
      { status: 500 }
    );
  }
}
