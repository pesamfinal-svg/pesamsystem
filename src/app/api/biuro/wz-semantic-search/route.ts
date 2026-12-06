// src/app/api/biuro/wz-semantic-search/route.ts
// Szybkie wyszukiwanie semantyczne i asortymentowe w dokumentach WZ (`reconciled_deliveries`):
// 1) Tryb ogólny (tab Dokumenty WZ): łączy wyszukiwanie tokenowo-synonimiczne z wektorami `text-embedding-004`
// 2) Tryb pozycji faktury (`INVOICE_ITEM_LOOKUP`): dla klikniętej pozycji faktury błyskawicznie
//    przeszukuje WZ dostawcy (zarówno z tej samej budowy, jak i z innych budów w razie pomyłki kierowcy)
//    i ocenia dopasowanie nazwy (Tor 1 + Tor 2 + embedding), ceny jednostkowej oraz wolnego salda.

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import type { ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { VendorCatalogItem } from '@/types/biuro/vendorCatalog.types';
import { cosineSimilarity, generateBatchEmbeddings } from '@/lib/biuro/normalization/item-embedding.service';
import { scoreProductNameMatch } from '@/lib/biuro/normalization/ksef-reconciler';
import { doesWzMatchLocalQuery, scoreTextMatchForLookup } from '@/lib/biuro/wz-search';

export const runtime = 'nodejs';

export interface WzItemLookupCandidate {
  reconciliation_id: string;
  wz_number: string;
  document_date: string | null;
  vendor_name: string;
  vendor_nip: string;
  target_site_id: string | null;
  target_site: string;
  site_resolution_source?: string | null;
  driver_verdict?: string | null;
  lp: number;
  raw_name: string;
  normalized_name: string;
  unit: string;
  raw_qty: number;
  remaining_qty: number;
  unit_price_net: number;
  same_site: boolean;
  is_unassigned_site: boolean;
  match_score: number;
  semantic_similarity: number;
  price_diff_pct: number | null;
  match_reasons: string[];
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      query,
      mode = 'GENERAL',
      vendorNip,
      targetSiteId,
      targetSiteName,
      invoiceNumber,
      quantity,
      unitPrice,
      limit = 20,
    } = body as {
      query: string;
      mode?: 'GENERAL' | 'INVOICE_ITEM_LOOKUP';
      vendorNip?: string;
      targetSiteId?: string | null;
      targetSiteName?: string | null;
      invoiceNumber?: string;
      quantity?: number;
      unitPrice?: number;
      limit?: number;
    };

    const cleanQuery = (query || '').trim();
    if (!cleanQuery) {
      return NextResponse.json({ success: true, deliveryIds: [], candidates: [] });
    }

    const sanitizedNip = (vendorNip || '').replace(/\D/g, '');
    const delQuery = sanitizedNip
      ? adminDb.collection('reconciled_deliveries').where('parties.vendor.nip', '==', sanitizedNip).limit(400)
      : adminDb.collection('reconciled_deliveries').orderBy('metadata.created_at', 'desc').limit(400);

    const [delSnap, aliasSnap] = await Promise.all([
      delQuery.get(),
      sanitizedNip
        ? adminDb
            .collection(`vendor_catalogs/${sanitizedNip}/items`)
            .limit(200)
            .get()
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    const deliveries: ReconciledDelivery[] = delSnap.docs.map(d => d.data() as ReconciledDelivery);
    const vendorAliases: VendorCatalogItem[] = aliasSnap
      ? aliasSnap.docs.map(d => d.data() as VendorCatalogItem)
      : [];

    // Wygeneruj embedding zapytania oraz brakujących nazw znormalizowanych (z cache RAM)
    const textsToEmbed: string[] = [cleanQuery];
    if (mode === 'GENERAL') {
      for (const del of deliveries) {
        for (const it of del.items || []) {
          if (!it.raw?.name_embedding?.length && it.raw?.name) {
            textsToEmbed.push(it.raw.name);
          }
          if (it.normalized?.standard_name) {
            textsToEmbed.push(it.normalized.standard_name);
          }
        }
      }
    } else {
      for (const del of deliveries) {
        for (const it of del.items || []) {
          if (!it.raw?.name_embedding?.length && it.raw?.name) {
            textsToEmbed.push(it.raw.name);
          }
        }
      }
    }

    const embMap = await generateBatchEmbeddings(textsToEmbed.slice(0, 120));
    const queryEmbedding = embMap.get(cleanQuery) || null;

    if (mode === 'GENERAL') {
      const scoredDeliveries: Array<{ id: string; score: number; matchedItemName?: string }> = [];

      for (const del of deliveries) {
        const localMatched = doesWzMatchLocalQuery(del, cleanQuery);
        let bestScore = localMatched ? 0.85 : 0;
        let bestItemName: string | undefined;

        for (const it of del.items || []) {
          const rawName = it.raw?.name || '';
          const normName = it.normalized?.standard_name || '';

          const tokenRaw = scoreTextMatchForLookup(cleanQuery, rawName);
          const tokenNorm = scoreTextMatchForLookup(cleanQuery, normName);
          const tokenBest = Math.max(tokenRaw.tokenOverlapRatio, tokenNorm.tokenOverlapRatio);

          const rawEmb = it.raw?.name_embedding?.length ? it.raw.name_embedding : embMap.get(rawName.trim());
          const normEmb = embMap.get(normName.trim());
          const cosRaw = cosineSimilarity(queryEmbedding, rawEmb);
          const cosNorm = cosineSimilarity(queryEmbedding, normEmb);
          const cosBest = Math.max(cosRaw, cosNorm);

          const prodRaw = scoreProductNameMatch(cleanQuery, rawName, vendorAliases, queryEmbedding, rawEmb);
          const prodNorm = scoreProductNameMatch(cleanQuery, normName, vendorAliases, queryEmbedding, normEmb);
          const prodScore = Math.max(
            prodRaw.matched ? prodRaw.score / 1000 : 0,
            prodNorm.matched ? prodNorm.score / 1000 : 0
          );

          const combined = Math.max(tokenBest * 0.9, cosBest, prodScore);
          if (combined > bestScore) {
            bestScore = combined;
            bestItemName = normName || rawName;
          }
        }

        if (localMatched || bestScore >= 0.62) {
          scoredDeliveries.push({
            id: del.reconciliation_id,
            score: Math.round(bestScore * 100),
            matchedItemName: bestItemName,
          });
        }
      }

      scoredDeliveries.sort((a, b) => b.score - a.score);
      const top = scoredDeliveries.slice(0, Math.max(1, limit));

      return NextResponse.json({
        success: true,
        deliveryIds: top.map(t => t.id),
        matches: top,
      });
    }

    // Tryb INVOICE_ITEM_LOOKUP
    const candidates: WzItemLookupCandidate[] = [];
    const targetSiteLower = (targetSiteName || '').trim().toLowerCase();

    for (const del of deliveries) {
      const delSiteId = del.parties?.target_site_id || null;
      const delSiteName = del.parties?.target_site || 'Nie przypisano';
      const isUnassignedSite = !delSiteId;
      const sameSite = Boolean(
        (targetSiteId && delSiteId === targetSiteId) ||
          (!targetSiteId && targetSiteLower && delSiteName.toLowerCase() === targetSiteLower)
      );

      for (const it of del.items || []) {
        const otherAllocs = (it.invoice_allocations || []).filter(
          a => !invoiceNumber || a.invoice_number !== invoiceNumber
        );
        const usedQty = otherAllocs.reduce((s, a) => s + (Number(a.quantity) || 0), 0);
        const remainingQty = Math.max(0, Math.round((it.raw.quantity - usedQty) * 1000) / 1000);

        const rawName = it.raw?.name || '';
        const normName = it.normalized?.standard_name || rawName;
        const rawEmb = it.raw?.name_embedding?.length ? it.raw.name_embedding : embMap.get(rawName.trim());

        const prodRaw = scoreProductNameMatch(cleanQuery, rawName, vendorAliases, queryEmbedding, rawEmb);
        const prodNorm = scoreProductNameMatch(cleanQuery, normName, vendorAliases, queryEmbedding, rawEmb);
        const tokenBest = Math.max(
          scoreTextMatchForLookup(cleanQuery, rawName).tokenOverlapRatio,
          scoreTextMatchForLookup(cleanQuery, normName).tokenOverlapRatio
        );
        const semSim = cosineSimilarity(queryEmbedding, rawEmb);

        const priceDiffPct =
          typeof unitPrice === 'number' && unitPrice > 0 && it.raw.unit_price_net > 0
            ? Math.round((Math.abs(it.raw.unit_price_net - unitPrice) / unitPrice) * 1000) / 10
            : null;

        const isNameHit = prodRaw.matched || prodNorm.matched || tokenBest >= 0.5 || semSim >= 0.65;
        const isExactPriceAndQty =
          priceDiffPct !== null &&
          priceDiffPct <= 2 &&
          typeof quantity === 'number' &&
          quantity > 0 &&
          remainingQty >= quantity * 0.99;

        if (!isNameHit && !isExactPriceAndQty) continue;

        let matchScore = Math.max(
          prodRaw.matched ? prodRaw.score : 0,
          prodNorm.matched ? prodNorm.score : 0,
          Math.round(tokenBest * 750),
          Math.round(semSim * 650)
        );

        const reasons: string[] = [];
        if (prodRaw.matched || prodNorm.matched) {
          reasons.push('Zgodna nazwa');
        } else if (semSim >= 0.65) {
          reasons.push(`Semantycznie ${Math.round(semSim * 100)}%`);
        } else if (tokenBest >= 0.5) {
          reasons.push('Zgodne słowa kluczowe');
        }

        if (priceDiffPct !== null && priceDiffPct <= 2) {
          matchScore += 180;
          reasons.push(`Cena zgodna (${it.raw.unit_price_net.toFixed(2)} zł)`);
        } else if (priceDiffPct !== null && priceDiffPct <= 5) {
          matchScore += 80;
        }

        if (remainingQty > 0.001) {
          matchScore += 120;
          if (typeof quantity === 'number' && quantity > 0 && Math.abs(remainingQty - quantity) <= 0.01) {
            matchScore += 120;
            reasons.push(`Dokładna ilość (${remainingQty} ${it.raw.unit})`);
          } else {
            reasons.push(`Wolne: ${remainingQty} ${it.raw.unit}`);
          }
        } else {
          matchScore -= 400;
          reasons.push('Już w pełni rozliczone');
        }

        if (sameSite) {
          matchScore += 150;
        } else if (isUnassignedSite) {
          matchScore += 60;
        }

        candidates.push({
          reconciliation_id: del.reconciliation_id,
          wz_number: del.metadata?.source_wz_id || del.reconciliation_id,
          document_date: del.metadata?.document_date || (del.metadata?.created_at || '').slice(0, 10) || null,
          vendor_name: del.parties?.vendor?.name || '',
          vendor_nip: del.parties?.vendor?.nip || '',
          target_site_id: delSiteId,
          target_site: delSiteName,
          site_resolution_source: del.parties?.site_resolution_source || null,
          driver_verdict: del.driver_audit?.verdict_reason || null,
          lp: it.lp,
          raw_name: rawName,
          normalized_name: normName,
          unit: it.raw.unit,
          raw_qty: it.raw.quantity,
          remaining_qty: remainingQty,
          unit_price_net: it.raw.unit_price_net,
          same_site: sameSite,
          is_unassigned_site: isUnassignedSite,
          match_score: matchScore,
          semantic_similarity: Math.round(semSim * 100),
          price_diff_pct: priceDiffPct,
          match_reasons: reasons,
        });
      }
    }

    candidates.sort((a, b) => b.match_score - a.match_score);

    return NextResponse.json({
      success: true,
      candidates: candidates.slice(0, Math.max(1, limit)),
    });
  } catch (err: any) {
    console.error('[API /api/biuro/wz-semantic-search POST] Error:', err);
    return NextResponse.json(
      { success: false, deliveryIds: [], candidates: [], error: err?.message || 'Błąd wyszukiwania WZ.' },
      { status: 500 }
    );
  }
}
