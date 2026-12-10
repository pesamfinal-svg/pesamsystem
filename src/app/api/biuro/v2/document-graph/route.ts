// src/app/api/biuro/v2/document-graph/route.ts
//
// Endpoint inspektora Grafu V2 dla pojedynczego klikniętego dokumentu (Faktura, WZ, Umowa, Kolejka):
// - Odczytuje aktualne 6-gałęziowe metadane `BiuroGraphNode` i wszystkie nitki `biuro_graph_edges`
//   (zarówno wychodzące z faktury, jak i przychodzące do WZ!) wraz z opisem dokumentów po drugiej stronie nici.
// - Jeśli użytkownik kliknie „Odpal V2 na tym dokumencie” (`runV2: true`), dociąga też sąsiednie dokumenty
//   tego kontrahenta/budowy ze zdjęć i bazy, przelicza 2. Tok + nitki, a przy `runBrain: true` odpala Cebulę A2A.

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { buildGraphNodeId } from '@/lib/biuro/graph/deep-metadata-enricher.service';
import { rebuildGraphEdgesForNode } from '@/lib/biuro/graph/graph-thread-builder';
import {
  bootstrapExistingDocumentsIntoV2Graph,
  ensureSingleDocumentEnrichedNow,
} from '@/lib/biuro/v2/enrichment-queue.service';
import { runSiteBrainSettlementV2 } from '@/lib/biuro/v2/site-brain-coordinator.agent';
import type {
  BiuroGraphEdge,
  BiuroGraphNode,
  EnrichmentSourceCollection,
  V2InvoiceSettlementResult,
} from '@/types/biuro/knowledgeGraph.types';

export const runtime = 'nodejs';
export const maxDuration = 300;

const ALLOWED_COLLECTIONS = new Set<EnrichmentSourceCollection>([
  'reconciled_deliveries',
  'reconciled_invoices',
  'biuro_recovery_queue',
  'biuro_contracts',
  'driver_notes',
]);

export interface DocumentGraphPeerSummary {
  node_id: string;
  source_collection: EnrichmentSourceCollection;
  source_doc_id: string;
  document_number: string | null;
  accounting_group: BiuroGraphNode['accounting_group'];
  billing_status: BiuroGraphNode['billing_status'];
  site_name: string | null;
  vendor_name: string | null;
  printed_total_net: number | null;
  items_by_lp: Record<
    number,
    {
      lp: number;
      raw_name: string;
      quantity: number;
      unit: string;
      unit_price_net: number | null;
      total_net: number | null;
      remaining_raw_qty: number;
      dimensions_normalized: string | null;
      gtin: string | null;
    }
  >;
}

async function resolveExistingNode(
  sourceCollection: EnrichmentSourceCollection,
  sourceDocId: string
): Promise<BiuroGraphNode | null> {
  const directId = buildGraphNodeId(sourceCollection, sourceDocId);
  const directSnap = await adminDb.collection('biuro_graph_nodes').doc(directId).get();
  if (directSnap.exists) {
    return directSnap.data() as BiuroGraphNode;
  }

  if (sourceCollection === 'reconciled_invoices') {
    const invSnap = await adminDb
      .collection('reconciled_invoices')
      .where('invoice_number', '==', sourceDocId)
      .limit(1)
      .get();
    if (!invSnap.empty) {
      const resolvedId = buildGraphNodeId(sourceCollection, invSnap.docs[0].id);
      const snap2 = await adminDb.collection('biuro_graph_nodes').doc(resolvedId).get();
      if (snap2.exists) return snap2.data() as BiuroGraphNode;
    }
  }

  return null;
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      sourceCollection?: string;
      sourceDocId?: string;
      runV2?: boolean;
      forceReocrFromPhoto?: boolean;
      runBrain?: boolean;
    };

    const startedAt = Date.now();
    const sourceCollection = body.sourceCollection as EnrichmentSourceCollection;
    const sourceDocId = String(body.sourceDocId || '').trim();

    if (!ALLOWED_COLLECTIONS.has(sourceCollection) || !sourceDocId) {
      return NextResponse.json(
        { success: false, error: 'Wymagane poprawne pola sourceCollection oraz sourceDocId.' },
        { status: 400 }
      );
    }

    let node: BiuroGraphNode | null = null;
    let enrichedNow = false;
    let bootstrappedPeersCount = 0;
    let settlementRunResult: V2InvoiceSettlementResult | null = null;

    if (body.runV2 || body.forceReocrFromPhoto || body.runBrain) {
      const enriched = await ensureSingleDocumentEnrichedNow({
        sourceCollection,
        sourceDocId,
        forceRefresh: Boolean(body.runV2 || body.forceReocrFromPhoto),
        extractionMode: body.forceReocrFromPhoto ? 'FORCE_VISION_FILE' : 'STRUCTURED_FIRST',
        skipEdgeRebuild: true,
      });
      node = enriched.node;
      enrichedNow = enriched.enrichedNow;

      if (!node) {
        return NextResponse.json(
          { success: false, error: 'Nie znaleziono dokumentu źródłowego w bazie.' },
          { status: 404 }
        );
      }

      // Szybko (równolegle w trybie STRUCTURED_FIRST) dociągnij sąsiednie dokumenty tego kontrahenta / budowy
      const boot = await bootstrapExistingDocumentsIntoV2Graph({
        siteId: node.resolved_site_id || null,
        vendorNips: node.vendor_nip ? [node.vendor_nip] : [],
        maxDocs: 50,
        extractionMode: 'STRUCTURED_FIRST',
      }).catch(() => null);
      bootstrappedPeersCount = boot?.enrichedCount || 0;

      // Przelicz deterministyczne nitki raz dla klikniętego węzła z uwzględnieniem wszystkich sąsiadów
      await rebuildGraphEdgesForNode(node).catch(() => {});

      if (
        body.runBrain &&
        (node.accounting_group === 'FINAL_INVOICE_FOR_WZ' ||
          node.accounting_group === 'DIRECT_INVOICE_NO_WZ' ||
          node.accounting_group === 'PAPER_INVOICE_FROM_FIELD')
      ) {
        const settleRes = await runSiteBrainSettlementV2({
          siteId: node.resolved_site_id || 'UNASSIGNED',
          invoiceIds: [node.origin_and_file.source_doc_id],
          skipBootstrap: true,
          skipSiteAliasPause: true,
        });

        settlementRunResult =
          [
            ...(settleRes.autoClosedGreenInvoices || []),
            ...(settleRes.needsOneClickMessengerInvoices || []),
            ...(settleRes.blockedPriceIncreaseInvoices || []),
            ...(settleRes.openUnmatchedInvoices || []),
          ][0] || null;

        // Odśwież węzeł po zapisie z Cebuli A2A
        const freshSnap = await adminDb.collection('biuro_graph_nodes').doc(node.node_id).get();
        if (freshSnap.exists) {
          node = freshSnap.data() as BiuroGraphNode;
        }
      }
    } else {
      node = await resolveExistingNode(sourceCollection, sourceDocId);
    }

    if (!node) {
      return NextResponse.json({
        success: true,
        existsInGraph: false,
        node: null,
        edges: [],
        peersById: {},
        lastSettlementProposal: null,
        bootstrappedPeersCount: 0,
        durationMs: Date.now() - startedAt,
        diagnostics: null,
      });
    }

    const [fromSnap, toSnap, nodeRawSnap, vendorPeersSnap] = await Promise.all([
      adminDb
        .collection('biuro_graph_edges')
        .where('from_node_id', '==', node.node_id)
        .limit(100)
        .get(),
      adminDb
        .collection('biuro_graph_edges')
        .where('to_node_id', '==', node.node_id)
        .limit(100)
        .get(),
      adminDb.collection('biuro_graph_nodes').doc(node.node_id).get(),
      node.vendor_nip
        ? adminDb
            .collection('biuro_graph_nodes')
            .where('vendor_nip', '==', node.vendor_nip)
            .limit(80)
            .get()
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    const edgeById = new Map<string, BiuroGraphEdge>();
    for (const d of [...fromSnap.docs, ...toSnap.docs]) {
      const e = d.data() as BiuroGraphEdge;
      edgeById.set(e.edge_id, e);
    }
    const edges = Array.from(edgeById.values()).sort((a, b) => b.strength_score - a.strength_score);

    const peerIds = Array.from(
      new Set(
        edges
          .flatMap(e => [e.from_node_id, e.to_node_id])
          .filter(id => id && id !== node!.node_id)
      )
    ).slice(0, 40);

    const peersById: Record<string, DocumentGraphPeerSummary> = {};
    await Promise.all(
      peerIds.map(async pid => {
        const snap = await adminDb.collection('biuro_graph_nodes').doc(pid).get();
        if (!snap.exists) return;
        const p = snap.data() as BiuroGraphNode;
        const itemsByLp: DocumentGraphPeerSummary['items_by_lp'] = {};
        for (const it of p.items || []) {
          itemsByLp[it.lp] = {
            lp: it.lp,
            raw_name: it.raw_from_paper.raw_name,
            quantity: it.raw_from_paper.quantity,
            unit: it.raw_from_paper.unit,
            unit_price_net: it.raw_from_paper.unit_price_net,
            total_net: it.raw_from_paper.total_net,
            remaining_raw_qty: it.billing_allocation_state?.remaining_raw_qty ?? it.raw_from_paper.quantity,
            dimensions_normalized: it.semantic_and_context?.dimensions_normalized || null,
            gtin: it.raw_from_paper.gtin || null,
          };
        }
        peersById[pid] = {
          node_id: p.node_id,
          source_collection: p.origin_and_file.source_collection,
          source_doc_id: p.origin_and_file.source_doc_id,
          document_number: p.parties_and_site_context?.document_number || null,
          accounting_group: p.accounting_group,
          billing_status: p.billing_status,
          site_name: p.parties_and_site_context?.site_resolution?.declared_site_name || null,
          vendor_name: p.parties_and_site_context?.vendor?.canonical_name || null,
          printed_total_net: p.financial_and_threads_summary?.printed_total_net ?? null,
          items_by_lp: itemsByLp,
        };
      })
    );

    const vendorPeerNodes = (vendorPeersSnap?.docs || [])
      .map(d => d.data() as BiuroGraphNode)
      .filter(p => p.node_id !== node!.node_id);
    const vendorTargetPeers = vendorPeerNodes.filter(
      p =>
        (p.accounting_group === 'WZ_DELIVERY' ||
          p.accounting_group === 'RESERVATION_PRE_DOC' ||
          p.accounting_group === 'CONTRACT_AGREEMENT') &&
        p.billing_status !== 'FULLY_BILLED'
    );

    const rawNodeRecord = nodeRawSnap.data() as
      | { v2_last_settlement_proposal?: V2InvoiceSettlementResult }
      | undefined;

    return NextResponse.json({
      success: true,
      existsInGraph: true,
      enrichedNow,
      bootstrappedPeersCount,
      durationMs: Date.now() - startedAt,
      diagnostics: {
        vendorNodesCount: vendorPeerNodes.length,
        openTargetPeersCount: vendorTargetPeers.length,
        openTargetDocNumbers: vendorTargetPeers
          .map(p => p.parties_and_site_context?.document_number || p.origin_and_file.source_doc_id)
          .slice(0, 10),
      },
      node,
      edges,
      peersById,
      lastSettlementProposal: settlementRunResult || rawNodeRecord?.v2_last_settlement_proposal || null,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd odczytu Grafu V2 dla dokumentu.',
      },
      { status: 500 }
    );
  }
}
