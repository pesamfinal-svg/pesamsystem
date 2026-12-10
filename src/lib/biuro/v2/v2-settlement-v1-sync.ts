// src/lib/biuro/v2/v2-settlement-v1-sync.ts
//
// Czysta (bezpośrednio testowalna bez Firestore) transformacja zatwierdzonego
// rozliczenia V2 na spójny rekord V1 (`reconciled_invoices`), z wyliczeniem
// `matched_quantity_total`, `missing_quantity`, `found_wz_numbers` oraz
// `site_allocations` / `target_site_id` przez kalkulator V1.

import { DeterministicMathEngine } from '@/lib/biuro/normalization/deterministic-math.engine';
import { enrichAndComputeSiteAllocations } from '@/lib/biuro/normalization/site-allocation-calculator';
import type {
  BiuroGraphNode,
  ProposedItemOrContractLink,
} from '@/types/biuro/knowledgeGraph.types';
import type { KSeFMatchResult, ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';

export function buildV1SyncedInvoiceFromV2Settlement(params: {
  existingRec: KSeFMatchResult;
  links: ProposedItemOrContractLink[];
  targetCache: Map<string, BiuroGraphNode>;
  linkedDeliveries: ReconciledDelivery[];
  allInvItemsCovered: boolean;
  now: string;
  verifiedByName?: string;
  verifiedByUid?: string | null;
}): KSeFMatchResult {
  const {
    existingRec,
    links,
    targetCache,
    linkedDeliveries,
    allInvItemsCovered,
    now,
    verifiedByName,
    verifiedByUid,
  } = params;

  const updatedMatches: KSeFMatchResult['item_matches'] = (existingRec.item_matches || []).map(
    (m, idx) => {
      const lp = idx + 1;
      const lpLinks = links.filter(l => l.invoice_item_lp === lp);
      if (lpLinks.length === 0) return m;

      const deliveryRefs = lpLinks
        .map(lk => {
          const tgt = targetCache.get(lk.target_node_id);
          if (
            !tgt ||
            tgt.origin_and_file.source_collection !== 'reconciled_deliveries' ||
            lk.target_item_lp == null
          ) {
            return null;
          }
          const tgtItem = tgt.items?.find(i => i.lp === lk.target_item_lp);
          const unitPriceNet =
            lk.track === 'NORMALIZED'
              ? tgtItem?.normalized_pesam?.unit_price_net ??
                tgtItem?.raw_from_paper?.unit_price_net ??
                m.ksef_price_net ??
                0
              : tgtItem?.raw_from_paper?.unit_price_net ?? m.ksef_price_net ?? 0;
          return {
            reconciliation_id: tgt.origin_and_file.source_doc_id,
            wz_number:
              tgt.parties_and_site_context?.document_number ||
              tgt.origin_and_file.source_doc_id,
            lp: lk.target_item_lp,
            quantity: lk.allocated_qty,
            unit_price_net: unitPriceNet,
            match_track: (lk.track === 'NORMALIZED' ? 'NORMALIZED' : 'RAW') as
              | 'RAW'
              | 'NORMALIZED',
            site_id: tgt.resolved_site_id || null,
            site_name:
              tgt.parties_and_site_context?.site_resolution?.declared_site_name || null,
            allocated_invoice_net: lk.allocated_net,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const effectiveRefs =
        deliveryRefs.length > 0 ? deliveryRefs : m.matched_deliveries || [];
      const sumLinkedQty = DeterministicMathEngine.roundUnits(
        lpLinks.reduce((s, l) => s + (l.allocated_qty || 0), 0)
      );
      const nextMatchedQty =
        sumLinkedQty > 0
          ? Math.min(m.ksef_quantity || sumLinkedQty, sumLinkedQty)
          : m.ksef_quantity || 0;
      const nextMissingQty = Math.max(
        0,
        DeterministicMathEngine.roundUnits((m.ksef_quantity || 0) - nextMatchedQty)
      );
      const firstRefPrice =
        effectiveRefs.length > 0 ? effectiveRefs[0].unit_price_net : m.wz_price_net;

      return {
        ...m,
        status: nextMissingQty <= 0.001 ? 'AUTO_APPROVED' : 'PARTIAL_MATCH',
        matched_quantity_total: nextMatchedQty,
        missing_quantity: nextMissingQty,
        matched_deliveries: effectiveRefs,
        wz_price_net: firstRefPrice ?? m.wz_price_net,
        alert_reason: nextMissingQty <= 0.001 ? undefined : m.alert_reason,
      };
    }
  );

  const foundWzNumbers = Array.from(
    new Set([
      ...(existingRec.found_wz_numbers || []),
      ...updatedMatches.flatMap(m =>
        (m.matched_deliveries || []).map(d => d.wz_number).filter(Boolean)
      ),
    ])
  );

  const nextOverall: KSeFMatchResult['overall_status'] = allInvItemsCovered
    ? 'FULLY_MATCHED'
    : 'PARTIAL_MATCH';

  const totalMatchedNet = DeterministicMathEngine.roundCurrency(
    updatedMatches
      .filter(m => m.status === 'AUTO_APPROVED')
      .reduce((s, m) => s + (m.ksef_total_net || 0), 0)
  );

  const baseRec: KSeFMatchResult = {
    ...existingRec,
    item_matches: updatedMatches,
    found_wz_numbers: foundWzNumbers,
    overall_status: nextOverall,
    total_net_wz_matched: totalMatchedNet,
    requires_hitl_review: !allInvItemsCovered,
    pending_monika_alert: !allInvItemsCovered,
    ...(allInvItemsCovered
      ? {
          monika_alert_reasons: [],
          biuro_verified: {
            is_verified: true,
            verified_at: now,
            verified_by: verifiedByName || 'System V2 (Cebula A2A)',
            verified_by_uid: verifiedByUid || null,
          },
        }
      : {}),
  };

  // Przelicz `site_allocations`, `is_multi_site` oraz `target_site_id` zgodnie z silnikiem V1
  const enriched = enrichAndComputeSiteAllocations({
    result: baseRec,
    deliveries: linkedDeliveries,
  });

  // Jeśli całość została zatwierdzona przez V2, nie cofaj flagi akceptacji alertem z kalkulatora
  if (allInvItemsCovered) {
    return {
      ...enriched,
      requires_hitl_review: false,
      pending_monika_alert: false,
      monika_alert_reasons: [],
    };
  }

  return enriched;
}
