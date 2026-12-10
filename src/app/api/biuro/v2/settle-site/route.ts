// src/app/api/biuro/v2/settle-site/route.ts
//
// Endpoint „Rozlicz budowę (Tryb V2 — Cebula A2A)”:
// - Krok 0: sprawdza niepotwierdzone nazwy budów dostawców na Fakturach Końcowych (z podpowiedzią z WZ kierowców)
// - Po potwierdzeniu aliasów uruchamia Cebulę A2A w 2 Pierścieniach (Budowa + Kontrahent)

import { NextResponse } from 'next/server';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { runSiteBrainSettlementV2 } from '@/lib/biuro/v2/site-brain-coordinator.agent';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      siteId?: string;
      invoiceIds?: string[];
      skipBootstrap?: boolean;
      stream?: boolean;
      confirmedInvoiceAliases?: Array<{
        vendorNip: string;
        vendorName?: string | null;
        rawVendorPhrase: string;
        targetSiteId: string;
        targetSiteName: string;
      }>;
    };

    const siteId = String(body.siteId || '').trim();
    if (!siteId) {
      return NextResponse.json(
        { success: false, error: 'Wymagany identyfikator budowy (siteId).' },
        { status: 400 }
      );
    }

    const commonParams = {
      siteId,
      invoiceIds: Array.isArray(body.invoiceIds) ? body.invoiceIds : undefined,
      skipBootstrap: typeof body.skipBootstrap === 'boolean' ? body.skipBootstrap : undefined,
      confirmedInvoiceAliases: Array.isArray(body.confirmedInvoiceAliases)
        ? body.confirmedInvoiceAliases
        : undefined,
    };

    if (body.stream) {
      const encoder = new TextEncoder();
      const readable = new ReadableStream({
        async start(controller) {
          let closed = false;
          const sendLine = (payload: Record<string, unknown>) => {
            if (closed) return;
            try {
              controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
            } catch {
              closed = true;
            }
          };

          sendLine({
            type: 'progress',
            phase: 'bootstrap',
            message: 'Połączono z serwerem. Uruchamiam analizę Grafu Wiedzy V2...',
          });

          const heartbeat = setInterval(() => {
            sendLine({ type: 'heartbeat', ts: Date.now() });
          }, 8000);

          try {
            const res = await runSiteBrainSettlementV2({
              ...commonParams,
              onProgress: ev => {
                sendLine({ type: 'progress', ...ev });
              },
            });
            sendLine({ type: 'result', data: res });
          } catch (err) {
            sendLine({
              type: 'error',
              error: err instanceof Error ? err.message : 'Błąd rozliczania budowy w Trybie V2.',
            });
          } finally {
            clearInterval(heartbeat);
            if (!closed) {
              closed = true;
              try {
                controller.close();
              } catch {
                // ignore already closed
              }
            }
          }
        },
      });

      return new Response(readable, {
        headers: {
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
        },
      });
    }

    const res = await runSiteBrainSettlementV2(commonParams);

    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        step: 'SETTLEMENT_COMPLETED',
        error: err instanceof Error ? err.message : 'Błąd rozliczania budowy w Trybie V2.',
      },
      { status: 500 }
    );
  }
}
