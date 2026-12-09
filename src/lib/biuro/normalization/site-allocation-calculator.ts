// src/lib/biuro/normalization/site-allocation-calculator.ts
//
// Deterministyczny kalkulator podziału faktury zbiorczej na budowy (`site_allocations`),
// obsługi pozycji transportowych, rabatów > 20% oraz flag alertów "⚠️ Sprawdź" dla Moniki.

import { DeterministicMathEngine } from './deterministic-math.engine';
import type {
  InvoiceSiteAllocation,
  KSeFMatchResult,
  MonikaAlertReason,
  ReconciledDelivery,
  TransportResolutionInfo,
} from '@/types/biuro/reconciledDelivery.types';
import type { BiuroMatchingPolicy } from '@/types/biuro/matchingPolicy.types';
import { DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';

const TRANSPORT_ITEM_REGEX =
  /\b(transport\w*|dostaw[aey]|dow[oó]z|hds|kurier\w*|przesy[lł]k[aie]|roz[lł]adun\w*|us[lł]ug[aie]\s+transport\w*|fracht\w*)\b/i;

export function isTransportItemName(name: string | null | undefined): boolean {
  return TRANSPORT_ITEM_REGEX.test((name || '').trim());
}

export interface ComputeSiteAllocationsParams {
  result: KSeFMatchResult;
  deliveries: ReconciledDelivery[];
  policy?: BiuroMatchingPolicy;
  transportOverrideMode?: 'PROPORTIONAL_SPLIT' | 'ASSIGNED_TO_SITE';
  transportOverrideSiteId?: string | null;
  transportOverrideSiteName?: string | null;
}

interface SiteBucketAcc {
  site_id: string | null;
  site_name: string;
  allocated_net: number;
  allocated_wz_net: number;
  wz_numbers: Set<string>;
  reconciliation_ids: Set<string>;
  items_count: number;
}

function getBucketKey(siteId: string | null | undefined): string {
  return siteId && siteId.trim() ? siteId.trim() : '__UNASSIGNED__';
}

/**
 * Wzbogaca `matched_deliveries` o dane budowy (`site_id`, `site_name`, `allocated_invoice_net`),
 * wylicza deterministyczny podział kwotowy faktury na budowy (`site_allocations`, suma === total_net_ksef),
 * obsługuje transport / rabat globalny oraz wyznacza flagi alertów `pending_monika_alert` dla Moniki.
 */
export function enrichAndComputeSiteAllocations(params: ComputeSiteAllocationsParams): KSeFMatchResult {
  const {
    result,
    deliveries,
    policy = DEFAULT_BIURO_MATCHING_POLICY,
    transportOverrideMode,
    transportOverrideSiteId,
    transportOverrideSiteName,
  } = params;

  const deliveryById = new Map<string, ReconciledDelivery>();
  for (const d of deliveries || []) {
    if (d?.reconciliation_id) {
      deliveryById.set(d.reconciliation_id, d);
    }
  }

  const buckets = new Map<string, SiteBucketAcc>();
  const ensureBucket = (siteId: string | null | undefined, siteName?: string | null): SiteBucketAcc => {
    const cleanId = siteId && siteId.trim() ? siteId.trim() : null;
    const key = getBucketKey(cleanId);
    const existing = buckets.get(key);
    if (existing) {
      if (siteName && existing.site_name === 'Nie przypisano') {
        existing.site_name = siteName;
      }
      return existing;
    }
    const created: SiteBucketAcc = {
      site_id: cleanId,
      site_name: siteName && siteName.trim() ? siteName.trim() : cleanId ? cleanId : 'Nie przypisano',
      allocated_net: 0,
      allocated_wz_net: 0,
      wz_numbers: new Set<string>(),
      reconciliation_ids: new Set<string>(),
      items_count: 0,
    };
    buckets.set(key, created);
    return created;
  };

  let matchedTransportNet = 0;
  let matchedTransportSiteId: string | null = null;
  let matchedTransportSiteName: string | null = null;
  let unmatchedTransportNet = 0;
  let nonTransportItemCount = 0;
  let matchedNonTransportCount = 0;

  const enrichedItemMatches = (result.item_matches || []).map(item => {
    const isTransport = isTransportItemName(item.ksef_item_name);
    if (!isTransport) {
      nonTransportItemCount += 1;
    }

    const enrichedDeliveries = (item.matched_deliveries || []).map(ref => {
      const del = deliveryById.get(ref.reconciliation_id);
      const siteId = ref.site_id !== undefined ? ref.site_id : del?.parties?.target_site_id ?? null;
      const siteName =
        ref.site_name ||
        del?.parties?.target_site ||
        (siteId ? siteId : 'Nie przypisano');

      const shareRatio =
        item.ksef_quantity > 0 ? Math.min(1, Math.max(0, ref.quantity / item.ksef_quantity)) : 0;
      const allocatedInvNet =
        typeof ref.allocated_invoice_net === 'number' && Number.isFinite(ref.allocated_invoice_net)
          ? ref.allocated_invoice_net
          : DeterministicMathEngine.roundCurrency(item.ksef_total_net * shareRatio);

      const wzNet = DeterministicMathEngine.roundCurrency(ref.quantity * (ref.unit_price_net || 0));

      const bucket = ensureBucket(siteId, siteName);
      bucket.allocated_net = DeterministicMathEngine.roundCurrency(bucket.allocated_net + allocatedInvNet);
      bucket.allocated_wz_net = DeterministicMathEngine.roundCurrency(bucket.allocated_wz_net + wzNet);
      if (ref.wz_number) bucket.wz_numbers.add(ref.wz_number);
      if (ref.reconciliation_id) bucket.reconciliation_ids.add(ref.reconciliation_id);
      bucket.items_count += 1;

      if (isTransport) {
        matchedTransportNet = DeterministicMathEngine.roundCurrency(matchedTransportNet + allocatedInvNet);
        matchedTransportSiteId = siteId;
        matchedTransportSiteName = siteName;
      }

      return {
        ...ref,
        site_id: siteId,
        site_name: siteName,
        allocated_invoice_net: allocatedInvNet,
      };
    });

    const matchedNetSum = enrichedDeliveries.reduce((s, r) => s + (r.allocated_invoice_net || 0), 0);
    const remainingLineNet = DeterministicMathEngine.roundCurrency((item.ksef_total_net || 0) - matchedNetSum);

    if (!isTransport && enrichedDeliveries.length > 0) {
      matchedNonTransportCount += 1;
    }

    if (isTransport && remainingLineNet > 0.005) {
      unmatchedTransportNet = DeterministicMathEngine.roundCurrency(unmatchedTransportNet + remainingLineNet);
    } else if (!isTransport && remainingLineNet > 0.005) {
      // Część niezmatchowana nietransportowa -> przypisz do budowy z nagłówka faktury lub Nieprzypisane
      const fallbackSiteId = result.target_site_id || null;
      const fallbackSiteName =
        fallbackSiteId && result.target_site && result.target_site !== 'Nie przypisano'
          ? result.target_site
          : 'Nie przypisano';
      const bucket = ensureBucket(fallbackSiteId, fallbackSiteName);
      bucket.allocated_net = DeterministicMathEngine.roundCurrency(bucket.allocated_net + remainingLineNet);
      bucket.items_count += 1;
    }

    return {
      ...item,
      matched_deliveries: enrichedDeliveries,
    };
  });

  // Obsługa kosztów transportu oraz globalnego rabatu
  let transportResolution: TransportResolutionInfo | null = result.transport_resolution ?? null;

  const distributeProportionally = (extraAmountNet: number) => {
    if (Math.abs(extraAmountNet) < 0.005) return;
    const positiveBuckets = Array.from(buckets.values()).filter(b => b.allocated_net > 0);
    if (positiveBuckets.length === 0) {
      const b = ensureBucket(result.target_site_id || null, result.target_site || 'Nie przypisano');
      b.allocated_net = DeterministicMathEngine.roundCurrency(b.allocated_net + extraAmountNet);
      return;
    }
    const baseSum = positiveBuckets.reduce((s, b) => s + b.allocated_net, 0);
    let distributed = 0;
    for (let i = 0; i < positiveBuckets.length; i++) {
      const b = positiveBuckets[i];
      const share =
        i === positiveBuckets.length - 1
          ? DeterministicMathEngine.roundCurrency(extraAmountNet - distributed)
          : DeterministicMathEngine.roundCurrency((b.allocated_net / baseSum) * extraAmountNet);
      b.allocated_net = DeterministicMathEngine.roundCurrency(b.allocated_net + share);
      distributed = DeterministicMathEngine.roundCurrency(distributed + share);
    }
  };

  if (unmatchedTransportNet > 0.005) {
    if (nonTransportItemCount === 0 || (matchedNonTransportCount === 0 && buckets.size === 0)) {
      const b = ensureBucket(
        transportOverrideSiteId || result.target_site_id || null,
        transportOverrideSiteName || result.target_site || 'Nie przypisano'
      );
      b.allocated_net = DeterministicMathEngine.roundCurrency(b.allocated_net + unmatchedTransportNet);
      b.items_count += 1;
      transportResolution = {
        mode: 'STANDALONE_TRANSPORT_INVOICE',
        amount_net: unmatchedTransportNet,
        target_site_id: b.site_id,
        target_site_name: b.site_name,
        needs_monika_choice: !result.biuro_verified?.is_verified,
        explanation_pl: `Osobna faktura za transport (${unmatchedTransportNet.toFixed(2)} zł netto) — sprawdź przypisanie do budowy.`,
      };
    } else if (transportOverrideMode === 'ASSIGNED_TO_SITE' && transportOverrideSiteId) {
      const b = ensureBucket(transportOverrideSiteId, transportOverrideSiteName || transportOverrideSiteId);
      b.allocated_net = DeterministicMathEngine.roundCurrency(b.allocated_net + unmatchedTransportNet);
      transportResolution = {
        mode: 'ASSIGNED_TO_SITE',
        amount_net: unmatchedTransportNet,
        target_site_id: b.site_id,
        target_site_name: b.site_name,
        needs_monika_choice: false,
        explanation_pl: `Transport (${unmatchedTransportNet.toFixed(2)} zł netto) przypisano w całości do budowy ${b.site_name}.`,
      };
    } else {
      distributeProportionally(unmatchedTransportNet);
      const assignedSiteCount = Array.from(buckets.values()).filter(b => Boolean(b.site_id)).length;
      transportResolution = {
        mode: 'PROPORTIONAL_SPLIT',
        amount_net: unmatchedTransportNet,
        target_site_id: assignedSiteCount === 1 ? Array.from(buckets.values()).find(b => b.site_id)?.site_id ?? null : null,
        target_site_name:
          assignedSiteCount === 1 ? Array.from(buckets.values()).find(b => b.site_id)?.site_name ?? null : null,
        needs_monika_choice: !result.biuro_verified?.is_verified && assignedSiteCount >= 2,
        explanation_pl:
          assignedSiteCount >= 2
            ? `Doliczony transport (${unmatchedTransportNet.toFixed(2)} zł netto) nie widniał na WZ — wstępnie podzielono proporcjonalnie na ${assignedSiteCount} budowy (możesz zmienić w alercie).`
            : `Transport (${unmatchedTransportNet.toFixed(2)} zł netto) doliczono do budowy z faktury.`,
      };
    }
  } else if (matchedTransportNet > 0.005) {
    transportResolution = {
      mode: 'MATCHED_ON_DELIVERY',
      amount_net: matchedTransportNet,
      target_site_id: matchedTransportSiteId,
      target_site_name: matchedTransportSiteName,
      needs_monika_choice: false,
      explanation_pl: `Transport (${matchedTransportNet.toFixed(2)} zł netto) zmatchowano bezpośrednio z dokumentem wydania dla budowy ${matchedTransportSiteName || 'Nie przypisano'}.`,
    };
  }

  // Globalny rabat (wiersz ujemny z faktury) -> rozdziel proporcjonalnie na budowy
  if (typeof result.invoice_discounts_net === 'number' && Math.abs(result.invoice_discounts_net) > 0.005) {
    distributeProportionally(result.invoice_discounts_net);
  }

  // Jeśli nadal brak koszyków (np. faktura bezpośrednia / usługowa bez WZ)
  if (buckets.size === 0) {
    const b = ensureBucket(result.target_site_id || null, result.target_site || 'Nie przypisano');
    b.allocated_net = DeterministicMathEngine.roundCurrency(result.total_net_ksef || 0);
    b.items_count = enrichedItemMatches.length;
  }

  // Konwersja na tablicę i wyrównanie różnicy groszowej do total_net_ksef
  const rawAllocations: InvoiceSiteAllocation[] = Array.from(buckets.values())
    .map(b => ({
      site_id: b.site_id,
      site_name: b.site_name,
      allocated_net: DeterministicMathEngine.roundCurrency(b.allocated_net),
      allocated_wz_net: DeterministicMathEngine.roundCurrency(b.allocated_wz_net),
      share_pct: 0,
      wz_numbers: Array.from(b.wz_numbers),
      reconciliation_ids: Array.from(b.reconciliation_ids),
      items_count: b.items_count,
    }))
    .sort((a, b) => b.allocated_net - a.allocated_net);

  const targetTotalNet = DeterministicMathEngine.roundCurrency(result.total_net_ksef || 0);
  const currentSumNet = DeterministicMathEngine.roundCurrency(
    rawAllocations.reduce((s, a) => s + a.allocated_net, 0)
  );
  const roundingDiff = DeterministicMathEngine.roundCurrency(targetTotalNet - currentSumNet);
  if (rawAllocations.length > 0 && Math.abs(roundingDiff) > 0 && Math.abs(roundingDiff) <= 0.5) {
    rawAllocations[0].allocated_net = DeterministicMathEngine.roundCurrency(
      rawAllocations[0].allocated_net + roundingDiff
    );
  }

  for (const alloc of rawAllocations) {
    alloc.share_pct =
      targetTotalNet > 0
        ? Math.round((alloc.allocated_net / targetTotalNet) * 1000) / 10
        : rawAllocations.length === 1
        ? 100
        : 0;
  }

  const assignedAllocations = rawAllocations.filter(a => Boolean(a.site_id));
  const distinctAssignedSiteIds = assignedAllocations.map(a => a.site_id as string);
  const isMultiSite = distinctAssignedSiteIds.length >= 2;

  let nextTargetSiteId = result.target_site_id ?? null;
  let nextTargetSite = result.target_site ?? null;
  let nextSiteOrigin = result.site_assignment_origin;

  if (isMultiSite) {
    nextTargetSiteId = null;
    const namesPreview = assignedAllocations
      .slice(0, 3)
      .map(a => a.site_name)
      .join(', ');
    nextTargetSite = `Zbiorcza (${distinctAssignedSiteIds.length} budowy: ${namesPreview}${
      assignedAllocations.length > 3 ? '…' : ''
    })`;
    nextSiteOrigin = 'MULTI_SITE_WZ_SPLIT';
  } else if (distinctAssignedSiteIds.length === 1 && !nextTargetSiteId) {
    nextTargetSiteId = distinctAssignedSiteIds[0];
    nextTargetSite = assignedAllocations[0].site_name;
    if (!nextSiteOrigin || nextSiteOrigin === 'UNASSIGNED') {
      nextSiteOrigin = 'WZ_INHERITED';
    }
  }

  // Wyznacz powody alertu "⚠️ Sprawdź" dla Moniki (próg rabatu > 20%, wiele budów, transport, pre-invoice doc, podwyżka, braki)
  const confirmDiscountAbove = policy.ksef_reconciliation_rules?.confirm_discount_above_pct ?? 20.0;
  const reasons = new Set<MonikaAlertReason>(result.monika_alert_reasons || []);

  if (isMultiSite) {
    reasons.add('MULTI_SITE_SPLIT');
  }
  if (transportResolution?.needs_monika_choice) {
    reasons.add('TRANSPORT_DECISION');
  }

  const hasDiscountOverThreshold = enrichedItemMatches.some(
    m =>
      m.matched_deliveries.length > 0 &&
      typeof m.variance_pct === 'number' &&
      m.variance_pct < -confirmDiscountAbove - 0.01
  );
  if (hasDiscountOverThreshold) {
    reasons.add('DISCOUNT_OVER_20_PCT');
  }

  const hasPreInvoiceDocMatched =
    (result.resolved_pre_invoice_links?.length || 0) > 0 ||
    enrichedItemMatches.some(m =>
      m.matched_deliveries.some(ref => {
        const del = deliveryById.get(ref.reconciliation_id);
        return del?.metadata?.delivery_nature === 'PRE_INVOICE_RESERVATION_OR_ORDER';
      })
    );
  if (hasPreInvoiceDocMatched) {
    reasons.add('PRE_INVOICE_DOC_MATCHED');
  }

  const hasPriceIncrease =
    result.overall_status === 'PRICE_DISCREPANCY' ||
    enrichedItemMatches.some(
      m => m.status === 'HITL_PRICE_ALERT' || (typeof m.variance_amount === 'number' && m.variance_amount >= 0.01)
    );
  if (hasPriceIncrease) {
    reasons.add('PRICE_INCREASE');
  }

  const hasUnresolvedGaps =
    result.overall_status === 'PARTIAL_MATCH' ||
    result.overall_status === 'MISSING_WZ_ITEMS' ||
    enrichedItemMatches.some(m => m.status === 'UNMATCHED' || m.status === 'PARTIAL_MATCH' || m.status === 'UNIT_MISMATCH');
  if (hasUnresolvedGaps && result.billing_bucket !== 'DIRECT_NO_WZ' && result.billing_bucket !== 'SUBCONTRACTOR') {
    reasons.add('PARTIAL_OR_AMBIGUOUS');
  }

  const alertReasonsList = Array.from(reasons);
  const pendingMonikaAlert = !result.biuro_verified?.is_verified && alertReasonsList.length > 0;

  return {
    ...result,
    item_matches: enrichedItemMatches,
    target_site_id: nextTargetSiteId,
    target_site: nextTargetSite,
    site_assignment_origin: nextSiteOrigin,
    is_multi_site: isMultiSite,
    allocated_site_ids: distinctAssignedSiteIds,
    site_allocations: rawAllocations,
    ...(transportResolution ? { transport_resolution: transportResolution } : {}),
    monika_alert_reasons: alertReasonsList,
    pending_monika_alert: pendingMonikaAlert,
  };
}
