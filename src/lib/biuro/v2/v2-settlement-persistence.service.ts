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
import { resolveInvoiceDocRef } from '@/lib/biuro/normalization/invoice-id';
import { rebuildGraphEdgesForNode } from '@/lib/biuro/graph/graph-thread-builder';
import { buildV1SyncedInvoiceFromV2Settlement } from './v2-settlement-v1-sync';
import type {
  BiuroGraphNode,
  ProposedItemOrContractLink,
} from '@/types/biuro/knowledgeGraph.types';
import type { KSeFMatchResult, ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';

const NODES_COLLECTION = 'biuro_graph_nodes';

export interface PersistV2SettlementOutcome {
  invoiceFullySettled: boolean;
  updatedTargetNodeIds: string[];
  updatedDeliveryDocIds: string[];
  updatedInvoiceDocId: string | null;
}

export { buildV1SyncedInvoiceFromV2Settlement };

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
    let recInvRef = adminDb.collection('reconciled_invoices').doc(invoiceDocId);
    let recSnap = await recInvRef.get();
    if (!recSnap.exists && invoiceNumber) {
      const resolvedInv = await resolveInvoiceDocRef(
        invoiceNode.vendor_nip,
        invoiceNumber
      );
      const fallbackSnap = await resolvedInv.ref.get();
      if (fallbackSnap.exists) {
        recInvRef = resolvedInv.ref;
        recSnap = fallbackSnap;
      }
    }

    if (recSnap.exists) {
      const existingRec = recSnap.data() as KSeFMatchResult;

      // Pobierz powiązane WZ z Firestore, aby kalkulator V1 poprawnie wyliczył `site_allocations` i `target_site_id`
      const deliveryIdsToFetch = Array.from(
        new Set([
          ...updatedDeliveryDocIds,
          ...(existingRec.item_matches || []).flatMap(m =>
            (m.matched_deliveries || []).map(d => d.reconciliation_id).filter(Boolean)
          ),
        ])
      );
      const linkedDeliveries: ReconciledDelivery[] = [];
      for (const dId of deliveryIdsToFetch) {
        const dSnap = await adminDb.collection('reconciled_deliveries').doc(dId).get();
        if (dSnap.exists) {
          linkedDeliveries.push(dSnap.data() as ReconciledDelivery);
        }
      }

      const mergedRec = buildV1SyncedInvoiceFromV2Settlement({
        existingRec,
        links,
        targetCache,
        linkedDeliveries,
        allInvItemsCovered,
        now,
        verifiedByName,
        verifiedByUid,
      });

      await recInvRef.set(
        {
          ...mergedRec,
          updated_at: now,
        },
        { merge: true }
      );
      updatedInvoiceDocId = recInvRef.id;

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
