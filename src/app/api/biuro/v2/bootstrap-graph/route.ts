// src/app/api/biuro/v2/bootstrap-graph/route.ts
//
// Endpoint uruchamiany przyciskiem „Odpal V2 dla istniejących dokumentów”:
// Wczytuje istniejące już w bazie WZ, Faktury, Umowy i wpisy kolejki (wraz z ich zdjęciami/PDF w Storage),
// wzbogaca je w 2. Toku do `biuro_graph_nodes` i wylicza deterministyczne nitki `biuro_graph_edges`.

import { NextResponse } from 'next/server';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { bootstrapExistingDocumentsIntoV2Graph } from '@/lib/biuro/v2/enrichment-queue.service';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json().catch(() => ({}))) as {
      siteId?: string | null;
      vendorNips?: string[];
      maxDocs?: number;
      forceRefresh?: boolean;
    };

    const result = await bootstrapExistingDocumentsIntoV2Graph({
      siteId: body.siteId || null,
      vendorNips: Array.isArray(body.vendorNips) ? body.vendorNips : undefined,
      maxDocs: typeof body.maxDocs === 'number' ? body.maxDocs : 25,
      forceRefresh: Boolean(body.forceRefresh),
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd indeksowania dokumentów do Grafu V2.',
      },
      { status: 500 }
    );
  }
}
