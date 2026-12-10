// src/lib/biuro/v2/v2-settlement-persistence.service.ts
//
// Wspólny, deterministyczny zapis zatwierdzonego lub automatycznego rozliczenia V2:
// - Aktualizuje salda w `biuro_graph_nodes` (tor RAW, tor NORMALIZED oraz limity Umów)
// - Przelicza krawędzie `biuro_graph_edges`
// - Synchronizuje `reconciled_deliveries` oraz `reconciled_invoices`, aby Biuro widziało wynik od razu.

import { adminDb } from '@/lib/firebase/admin';
import { DeterministicMathEngine } from '@/lib/biuro/normalization/deterministic-math.engine';
import {
  applyInvoiceAllocationsToDeliveries,
  resolveInvoiceSiteForAllocation,
} from '@/lib/biuro/normalization/delivery-allocations';
import { rebuildGraphEdgesForNode } from '@/lib/biuro/graph/graph-thread-builder';
import type {
  BiuroGraphNode,
  ProposedItemOrContractLink,
} from '@/types/biuro/knowledgeGraph.types';
import type { KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';

const NODES_COLLECTION = 'biuro_graph_nodes';

export interface PersistV2SettlementOutcome {
  invoiceFullySettled: boolean;
  updatedTargetNodeIds: string[];
  updatedDeliveryDocIds: string[];
  updatedInvoiceDocId: string | null;
}

export async function persistApprovedV2Settlement(params: {
  invoiceNode: BiuroGraphNode;
  links: ProposedItemOrContractLink[];
  targetNodesById?: Map<string, BiuroGraphNode>;
  verifiedByName?: string;
  verifiedByUid?: string | null;
  markFullySettled?: boolean;
}): Promise<PersistV2SettlementOutcome> {
  const { invoiceNode, links, verifiedByName, verifiedByUid } = params;
  const now = new Date().toISOString();
  const invoiceDocId = invoiceNode.origin_and_file.source_doc_id;
  const invoiceNumber =
    invoiceNode.parties_and_site_context?.document_number || invoiceDocId;

  const targetCache = new Map<string, BiuroGraphNode>(
    params.targetNodesById ? Array.from(params.targetNodesById.entries()) : []
  );

  for (const lk of links) {
    if (!targetCache.has(lk.target_node_id)) {
      const snap = await adminDb.collection(NODES_COLLECTION).doc(lk.target_node_id).get();
      if (snap.exists) {
        targetCache.set(lk.target_node_id, snap.data() as BiuroGraphNode);
      }
    }
  }

  const updatedTargetNodeIds: string[] = [];
  const updatedDeliveryDocIds: string[] = [];

  for (const lk of links) {
    const tgtNode = targetCache.get(lk.target_node_id);
    if (!tgtNode) continue;

    if (
      (tgtNode.accounting_group === 'CONTRACT_AGREEMENT' || lk.track === 'CONTRACT') &&
      tgtNode.spatial_and_situational_map?.contract_terms
    ) {
      const prevUsed = tgtNode.spatial_and_situational_map.contract_terms.used_net_amount || 0;
      const nextUsed = DeterministicMathEngine.roundCurrency(prevUsed + (lk.allocated_net || 0));
      const limit = tgtNode.spatial_and_situational_map.contract_terms.agreed_total_net ?? 0;
      const remainingNet = Math.max(0, DeterministicMathEngine.roundCurrency(limit - nextUsed));
      const nextStatus: BiuroGraphNode['billing_status'] =
        limit > 0 && remainingNet <= 0.01 ? 'FULLY_BILLED' : 'PARTIALLY_BILLED';

      tgtNode.spatial_and_situational_map.contract_terms.used_net_amount = nextUsed;
      tgtNode.billing_status = nextStatus;
      tgtNode.financial_and_threads_summary.open_unbilled_net = remainingNet;
      tgtNode.financial_and_threads_summary.billing_status = nextStatus;
      tgtNode.updated_at = now;
      await adminDb.collection(NODES_COLLECTION).doc(tgtNode.node_id).set(tgtNode, { merge: true });
      updatedTargetNodeIds.push(tgtNode.node_id);
      continue;
    }

    if (lk.target_item_lp != null) {
      const tgtItem = tgtNode.items.find(it => it.lp === lk.target_item_lp);
      if (!tgtItem) continue;

      const allocTrack: 'RAW' | 'NORMALIZED' =
        lk.track === 'NORMALIZED' ? 'NORMALIZED' : 'RAW';

      const existingAllocs = (tgtItem.billing_allocation_state.invoice_allocations || []).filter(
        a => !(a.invoice_doc_id === invoiceDocId && a.invoice_number === invoiceNumber)
      );

      existingAllocs.push({
        invoice_doc_id: invoiceDocId,
        invoice_number: invoiceNumber,
        allocated_qty: lk.allocated_qty,
        track: allocTrack,
        allocated_at: now,
      });

      const rawTotal = tgtItem.raw_from_paper.quantity || 0;
      const normTotal = tgtItem.normalized_pesam?.quantity || rawTotal;
      const normPerRaw = rawTotal > 0 && normTotal > 0 ? normTotal / rawTotal : 1;

      const billedRawOnly = existingAllocs
        .filter(a => a.track === 'RAW')
        .reduce((s, a) => s + a.allocated_qty, 0);
      const billedNormOnly = existingAllocs
        .filter(a => a.track === 'NORMALIZED')
        .reduce((s, a) => s + a.allocated_qty, 0);

      const effectiveRawUsed = DeterministicMathEngine.roundUnits(
        billedRawOnly + (normPerRaw > 0 ? billedNormOnly / normPerRaw : billedNormOnly)
      );
      const effectiveNormUsed = DeterministicMathEngine.roundUnits(
        billedRawOnly * normPerRaw + billedNormOnly
      );

      tgtItem.billing_allocation_state = {
        billed_raw_qty: effectiveRawUsed,
        remaining_raw_qty: Math.max(0, DeterministicMathEngine.roundUnits(rawTotal - effectiveRawUsed)),
        remaining_norm_qty: Math.max(0, DeterministicMathEngine.roundUnits(normTotal - effectiveNormUsed)),
        invoice_allocations: existingAllocs,
      };

      const allItemsFullyBilled = tgtNode.items.every(
        it => (it.billing_allocation_state.remaining_raw_qty ?? 0) <= 0.001
      );
      const anyItemBilled = tgtNode.items.some(
        it => (it.billing_allocation_state.billed_raw_qty ?? 0) > 0.001
      );
      const nextStatus: BiuroGraphNode['billing_status'] = allItemsFullyBilled
        ? 'FULLY_BILLED'
        : anyItemBilled
        ? 'PARTIALLY_BILLED'
        : 'OPEN';

      tgtNode.billing_status = nextStatus;
      tgtNode.financial_and_threads_summary.billing_status = nextStatus;
      tgtNode.updated_at = now;
      await adminDb.collection(NODES_COLLECTION).doc(tgtNode.node_id).set(tgtNode, { merge: true });
      updatedTargetNodeIds.push(tgtNode.node_id);

      if (tgtNode.origin_and_file.source_collection === 'reconciled_deliveries') {
        updatedDeliveryDocIds.push(tgtNode.origin_and_file.source_doc_id);
      }
    }
  }

  // Sprawdź, czy cała faktura jest pokryta
  const coveredLps = new Set(links.map(l => l.invoice_item_lp));
  const allInvItemsCovered =
    typeof params.markFullySettled === 'boolean'
      ? params.markFullySettled
      : (invoiceNode.items || []).length > 0 &&
        (invoiceNode.items || []).every(it => coveredLps.has(it.lp));

  const nextInvBillingStatus: BiuroGraphNode['billing_status'] = allInvItemsCovered
    ? 'FULLY_BILLED'
    : links.length > 0
    ? 'PARTIALLY_BILLED'
    : invoiceNode.billing_status;

  invoiceNode.billing_status = nextInvBillingStatus;
  invoiceNode.financial_and_threads_summary.billing_status = nextInvBillingStatus;
  if (allInvItemsCovered) {
    invoiceNode.financial_and_threads_summary.open_unbilled_net = 0;
  }
  invoiceNode.updated_at = now;

  await adminDb.collection(NODES_COLLECTION).doc(invoiceNode.node_id).set(invoiceNode, { merge: true });
  await rebuildGraphEdgesForNode(invoiceNode).catch(() => {});

  // Synchronizuj `reconciled_invoices` i `reconciled_deliveries` (V1-kompatybilny widok Biura)
  let updatedInvoiceDocId: string | null = null;
  if (invoiceNode.origin_and_file.source_collection === 'reconciled_invoices') {
    const recInvRef = adminDb.collection('reconciled_invoices').doc(invoiceDocId);
    const recSnap = await recInvRef.get();
    if (recSnap.exists) {
      const existingRec = recSnap.data() as KSeFMatchResult;
      const updatedMatches: KSeFMatchResult['item_matches'] = (existingRec.item_matches || []).map(
        (m, idx) => {
          const lp = idx + 1;
          const lpLinks = links.filter(l => l.invoice_item_lp === lp);
          if (lpLinks.length === 0) return m;

          const deliveryRefs = lpLinks
            .map(lk => {
              const tgt = targetCache.get(lk.target_node_id);
              if (!tgt || tgt.origin_and_file.source_collection !== 'reconciled_deliveries' || lk.target_item_lp == null) {
                return null;
              }
              const tgtItem = tgt.items?.find(i => i.lp === lk.target_item_lp);
              const unitPriceNet =
                lk.track === 'NORMALIZED'
                  ? tgtItem?.normalized_pesam?.unit_price_net ?? tgtItem?.raw_from_paper?.unit_price_net ?? m.ksef_price_net ?? 0
                  : tgtItem?.raw_from_paper?.unit_price_net ?? m.ksef_price_net ?? 0;
              return {
                reconciliation_id: tgt.origin_and_file.source_doc_id,
                wz_number:
                  tgt.parties_and_site_context?.document_number ||
                  tgt.origin_and_file.source_doc_id,
                lp: lk.target_item_lp,
                quantity: lk.allocated_qty,
                unit_price_net: unitPriceNet,
                match_track: (lk.track === 'NORMALIZED' ? 'NORMALIZED' : 'RAW') as 'RAW' | 'NORMALIZED',
                site_id: tgt.resolved_site_id || null,
                site_name: tgt.parties_and_site_context?.site_resolution?.declared_site_name || null,
                allocated_invoice_net: lk.allocated_net,
              };
            })
            .filter((x): x is NonNullable<typeof x> => Boolean(x));

          return {
            ...m,
            status: 'AUTO_APPROVED',
            matched_deliveries:
              deliveryRefs.length > 0 ? deliveryRefs : m.matched_deliveries || [],
            alert_reason: undefined,
          };
        }
      );

      const nextOverall: KSeFMatchResult['overall_status'] = allInvItemsCovered
        ? 'FULLY_MATCHED'
        : 'PARTIAL_MATCH';

      const totalMatchedNet = DeterministicMathEngine.roundCurrency(
        updatedMatches
          .filter(m => m.status === 'AUTO_APPROVED')
          .reduce((s, m) => s + (m.ksef_total_net || 0), 0)
      );

      const mergedRec: KSeFMatchResult = {
        ...existingRec,
        item_matches: updatedMatches,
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

      await recInvRef.set(
        {
          ...mergedRec,
          updated_at: now,
        },
        { merge: true }
      );
      updatedInvoiceDocId = invoiceDocId;

      const allocSite = resolveInvoiceSiteForAllocation(mergedRec);
      await applyInvoiceAllocationsToDeliveries(
        mergedRec.invoice_number,
        mergedRec.item_matches,
        allocSite
      ).catch(() => {});
    }
  }

  return {
    invoiceFullySettled: allInvItemsCovered,
    updatedTargetNodeIds: Array.from(new Set(updatedTargetNodeIds)),
    updatedDeliveryDocIds: Array.from(new Set(updatedDeliveryDocIds)),
    updatedInvoiceDocId,
  };
}
