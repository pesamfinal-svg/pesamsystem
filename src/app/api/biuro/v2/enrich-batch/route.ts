// src/app/api/biuro/v2/enrich-batch/route.ts
//
// Endpoint paczkowego 2. Toku Metadanych (`biuro_enrichment_queue`):
// - GET: zwraca licznik dokumentów oczekujących w kolejce i liczbę gotowych drzew Grafu V2.
// - POST: uruchamia przetwarzanie oczekującej paczki (np. 10 dokumentów lub ręczne dociągnięcie).

import { NextResponse } from 'next/server';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  getEnrichmentQueueStats,
  processPendingEnrichmentBatch,
} from '@/lib/biuro/v2/enrichment-queue.service';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  const stats = await getEnrichmentQueueStats();
  return NextResponse.json({ success: true, ...stats });
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json().catch(() => ({}))) as {
      limit?: number;
      siteIdFilter?: string;
      vendorNipsFilter?: string[];
    };

    const result = await processPendingEnrichmentBatch({
      limit: typeof body.limit === 'number' ? Math.min(Math.max(body.limit, 1), 30) : 15,
      siteIdFilter: body.siteIdFilter,
      vendorNipsFilter: body.vendorNipsFilter,
    });
    const stats = await getEnrichmentQueueStats();

    return NextResponse.json({
      success: true,
      ...result,
      ...stats,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd przetwarzania paczki 2. Toku.',
      },
      { status: 500 }
    );
  }
}
