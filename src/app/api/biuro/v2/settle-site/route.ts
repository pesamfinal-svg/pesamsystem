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

    const res = await runSiteBrainSettlementV2({
      siteId,
      invoiceIds: Array.isArray(body.invoiceIds) ? body.invoiceIds : undefined,
      confirmedInvoiceAliases: Array.isArray(body.confirmedInvoiceAliases)
        ? body.confirmedInvoiceAliases
        : undefined,
    });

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
