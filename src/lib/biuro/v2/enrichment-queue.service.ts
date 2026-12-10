// src/lib/biuro/v2/enrichment-queue.service.ts
//
// Kolejka paczkowa 2. Toku (`biuro_enrichment_queue`):
// - Każdy dokument po szybkim 1. strzale trafia lekko do kolejki ze statusem 'PENDING'.
// - Po uzbieraniu progu `DEFAULT_ENRICHMENT_BATCH_THRESHOLD = 10` dokumentów w tle odpala się
//   paczkowe wzbogacenie 2. Toku (bez blokowania odpowiedzi kierowcy/Biura).
// - Jeśli Monika otworzy w Messengerze dokument, który jeszcze czeka w kolejce (<10 szt.),
//   `ensureSingleDocumentEnrichedNow` natychmiast przepuszcza właśnie ten 1 dokument przez 2. Tok.

import { adminDb } from '@/lib/firebase/admin';
import {
  buildGraphNodeId,
  enrichSingleDocumentToGraphNode,
} from '@/lib/biuro/graph/deep-metadata-enricher.service';
import type {
  BiuroGraphNode,
  EnrichmentQueueRecord,
  EnrichmentSourceCollection,
} from '@/types/biuro/knowledgeGraph.types';

const QUEUE_COLLECTION = 'biuro_enrichment_queue';
const NODES_COLLECTION = 'biuro_graph_nodes';

export const DEFAULT_ENRICHMENT_BATCH_THRESHOLD = 10;

export function buildEnrichmentQueueDocId(
  sourceCollection: EnrichmentSourceCollection,
  sourceDocId: string
): string {
  const cleanId = sourceDocId.replace(/[^A-Za-z0-9_\-]/g, '_').slice(0, 90);
  return `${sourceCollection}__${cleanId}`;
}

export async function getEnrichmentQueueStats(): Promise<{
  pendingCount: number;
  enrichedTotalCount: number;
  threshold: number;
}> {
  try {
    const [pendingSnap, nodesSnap] = await Promise.all([
      adminDb.collection(QUEUE_COLLECTION).where('status', '==', 'PENDING').limit(200).get(),
      adminDb.collection(NODES_COLLECTION).where('enrichment_status', '==', 'ENRICHED_V2').limit(500).get(),
    ]);
    return {
      pendingCount: pendingSnap.size,
      enrichedTotalCount: nodesSnap.size,
      threshold: DEFAULT_ENRICHMENT_BATCH_THRESHOLD,
    };
  } catch {
    return {
      pendingCount: 0,
      enrichedTotalCount: 0,
      threshold: DEFAULT_ENRICHMENT_BATCH_THRESHOLD,
    };
  }
}

export async function enqueueDocumentForV2Enrichment(
  entry: Omit<EnrichmentQueueRecord, 'id' | 'status' | 'created_at' | 'processed_at' | 'error_message'>,
  options?: { threshold?: number; autoTriggerBatch?: boolean }
): Promise<{ queueId: string; pendingCount: number; batchTriggered: boolean }> {
  const queueId = buildEnrichmentQueueDocId(entry.source_collection, entry.source_doc_id);
  const now = new Date().toISOString();

  const record: EnrichmentQueueRecord = {
    ...entry,
    id: queueId,
    status: 'PENDING',
    created_at: now,
    processed_at: null,
    error_message: null,
  };

  await adminDb.collection(QUEUE_COLLECTION).doc(queueId).set(record, { merge: true });

  const pendingSnap = await adminDb
    .collection(QUEUE_COLLECTION)
    .where('status', '==', 'PENDING')
    .limit(50)
    .get();
  const pendingCount = pendingSnap.size;
  const threshold = options?.threshold ?? DEFAULT_ENRICHMENT_BATCH_THRESHOLD;
  const shouldTrigger = (options?.autoTriggerBatch ?? true) && pendingCount >= threshold;

  if (shouldTrigger) {
    // Wyzwolenie w tle bez blokowania szybkiej odpowiedzi 1. strzału
    void processPendingEnrichmentBatch({ limit: Math.max(threshold, 15) }).catch(err => {
      console.warn('[enrichment-queue] Background batch warning:', err);
    });
  }

  return { queueId, pendingCount, batchTriggered: shouldTrigger };
}

export async function processPendingEnrichmentBatch(options?: {
  limit?: number;
  siteIdFilter?: string;
  vendorNipsFilter?: string[];
}): Promise<{ processedCount: number; failedCount: number; nodeIds: string[] }> {
  const maxItems = options?.limit ?? 15;
  const snap = await adminDb
    .collection(QUEUE_COLLECTION)
    .where('status', '==', 'PENDING')
    .limit(Math.max(maxItems * 2, 30))
    .get();

  const vendorSet =
    options?.vendorNipsFilter && options.vendorNipsFilter.length > 0
      ? new Set(options.vendorNipsFilter.map(n => n.replace(/\D/g, '')))
      : null;

  const candidates = snap.docs
    .map(d => d.data() as EnrichmentQueueRecord)
    .filter(item => {
      if (options?.siteIdFilter && item.declared_site_id && item.declared_site_id !== options.siteIdFilter) {
        // Jeśli mamy filtr budowy ORAZ listę NIP-ów, przepuść także dokumenty z Pierścienia Kontrahenta!
        if (vendorSet && item.vendor_nip && vendorSet.has(item.vendor_nip.replace(/\D/g, ''))) {
          return true;
        }
        return false;
      }
      return true;
    })
    .slice(0, maxItems);

  let processedCount = 0;
  let failedCount = 0;
  const nodeIds: string[] = [];

  for (const item of candidates) {
    const qRef = adminDb.collection(QUEUE_COLLECTION).doc(item.id);
    try {
      await qRef.set({ status: 'PROCESSING' }, { merge: true });
      const node = await enrichSingleDocumentToGraphNode({
        sourceCollection: item.source_collection,
        sourceDocId: item.source_doc_id,
      });
      await qRef.set(
        {
          status: 'DONE',
          processed_at: new Date().toISOString(),
          error_message: null,
        },
        { merge: true }
      );
      if (node) {
        nodeIds.push(node.node_id);
        processedCount += 1;
      }
    } catch (err) {
      failedCount += 1;
      await qRef.set(
        {
          status: 'FAILED',
          processed_at: new Date().toISOString(),
          error_message: err instanceof Error ? err.message : String(err),
        },
        { merge: true }
      );
    }
  }

  return { processedCount, failedCount, nodeIds };
}

/**
 * Wywoływane natychmiast w chwili, gdy Monika otworzy wiadomość z dokumentem w Messengerze:
 * jeśli drzewo `BiuroGraphNode` ma już status `ENRICHED_V2`, zwraca je w 0 ms;
 * w przeciwnym razie w locie uruchamia 2. Tok dla tego pojedynczego dokumentu i oznacza wpis w kolejce jako DONE.
 */
export async function ensureSingleDocumentEnrichedNow(params: {
  sourceCollection: EnrichmentSourceCollection;
  sourceDocId: string;
  forceRefresh?: boolean;
}): Promise<{ node: BiuroGraphNode | null; enrichedNow: boolean }> {
  let effectiveDocId = params.sourceDocId;
  let nodeId = buildGraphNodeId(params.sourceCollection, effectiveDocId);

  if (!params.forceRefresh) {
    try {
      const existingSnap = await adminDb.collection(NODES_COLLECTION).doc(nodeId).get();
      if (existingSnap.exists) {
        const existingNode = existingSnap.data() as BiuroGraphNode;
        if (existingNode.enrichment_status === 'ENRICHED_V2') {
          return { node: existingNode, enrichedNow: false };
        }
      }
      if (params.sourceCollection === 'reconciled_invoices') {
        const byNo = await adminDb
          .collection('reconciled_invoices')
          .where('invoice_number', '==', effectiveDocId)
          .limit(1)
          .get();
        if (!byNo.empty) {
          effectiveDocId = byNo.docs[0].id;
          nodeId = buildGraphNodeId(params.sourceCollection, effectiveDocId);
          const byNoNodeSnap = await adminDb.collection(NODES_COLLECTION).doc(nodeId).get();
          if (byNoNodeSnap.exists) {
            const existingNode = byNoNodeSnap.data() as BiuroGraphNode;
            if (existingNode.enrichment_status === 'ENRICHED_V2') {
              return { node: existingNode, enrichedNow: false };
            }
          }
        }
      }
    } catch {
      // fallback to enriching now
    }
  }

  const node = await enrichSingleDocumentToGraphNode({
    sourceCollection: params.sourceCollection,
    sourceDocId: effectiveDocId,
  });

  if (node) {
    const queueId = buildEnrichmentQueueDocId(params.sourceCollection, node.origin_and_file.source_doc_id);
    await adminDb
      .collection(QUEUE_COLLECTION)
      .doc(queueId)
      .set(
        {
          id: queueId,
          source_collection: params.sourceCollection,
          source_doc_id: node.origin_and_file.source_doc_id,
          status: 'DONE',
          processed_at: new Date().toISOString(),
        },
        { merge: true }
      )
      .catch(() => {});
  }

  return { node, enrichedNow: Boolean(node) };
}

/**
 * Dociąga istniejące już wcześniej dokumenty z bazy (`reconciled_deliveries`, `reconciled_invoices`,
 * `biuro_contracts`, `biuro_recovery_queue`) do Grafu V2 (`biuro_graph_nodes` + `biuro_graph_edges`),
 * jeśli nie zostały jeszcze wzbogacone w 2. Toku.
 */
export async function bootstrapExistingDocumentsIntoV2Graph(options?: {
  siteId?: string | null;
  vendorNips?: string[];
  maxDocs?: number;
  forceRefresh?: boolean;
}): Promise<{
  scannedCount: number;
  enrichedCount: number;
  alreadyReadyCount: number;
  failedCount: number;
  enrichedNodeIds: string[];
}> {
  const maxDocs = Math.min(Math.max(options?.maxDocs ?? 25, 1), 80);
  const cleanNips = new Set(
    (options?.vendorNips || []).map(n => n.replace(/\D/g, '')).filter(n => n.length === 10)
  );
  const siteId = options?.siteId || null;

  const candidates: Array<{
    sourceCollection: EnrichmentSourceCollection;
    sourceDocId: string;
    priority: number;
  }> = [];

  try {
    const [delSnap, invSnap, conSnap, rqSnap] = await Promise.all([
      adminDb.collection('reconciled_deliveries').limit(150).get(),
      adminDb.collection('reconciled_invoices').limit(150).get(),
      adminDb.collection('biuro_contracts').limit(80).get().catch(() => null),
      adminDb.collection('biuro_recovery_queue').where('status', '==', 'PENDING').limit(60).get().catch(() => null),
    ]);

    const discoveredSiteVendorNips = new Set<string>(cleanNips);

    for (const d of invSnap.docs) {
      const data = d.data() as Record<string, any>;
      const invSite = data.target_site_id || data.suggested_site_id || null;
      const nip = String(data.vendor_nip || '').replace(/\D/g, '');
      if (siteId && invSite === siteId && nip.length === 10) {
        discoveredSiteVendorNips.add(nip);
      }
    }
    for (const d of delSnap.docs) {
      const data = d.data() as Record<string, any>;
      const delSite = data.parties?.target_site_id || null;
      const nip = String(data.parties?.vendor?.nip || '').replace(/\D/g, '');
      if (siteId && delSite === siteId && nip.length === 10) {
        discoveredSiteVendorNips.add(nip);
      }
    }

    for (const d of delSnap.docs) {
      const data = d.data() as Record<string, any>;
      const delSite = data.parties?.target_site_id || null;
      const nip = String(data.parties?.vendor?.nip || '').replace(/\D/g, '');
      const isOpen = data.financial_summary?.billing_status !== 'FULLY_BILLED';
      if (siteId && delSite !== siteId && !discoveredSiteVendorNips.has(nip)) continue;
      if (!siteId && cleanNips.size > 0 && !cleanNips.has(nip)) continue;
      candidates.push({
        sourceCollection: 'reconciled_deliveries',
        sourceDocId: d.id,
        priority: isOpen ? 1 : 4,
      });
    }

    for (const d of invSnap.docs) {
      const data = d.data() as Record<string, any>;
      const invSite = data.target_site_id || data.suggested_site_id || null;
      const nip = String(data.vendor_nip || '').replace(/\D/g, '');
      const isOpen =
        data.overall_status !== 'FULLY_MATCHED' &&
        data.overall_status !== 'DIRECT_INVOICE_APPROVED' &&
        data.overall_status !== 'SUBCONTRACTOR_SERVICE_APPROVED';
      if (siteId && invSite !== siteId && !discoveredSiteVendorNips.has(nip)) continue;
      if (!siteId && cleanNips.size > 0 && !cleanNips.has(nip)) continue;
      candidates.push({
        sourceCollection: 'reconciled_invoices',
        sourceDocId: d.id,
        priority: isOpen ? 0 : 4,
      });
    }

    if (conSnap) {
      for (const d of conSnap.docs) {
        const data = d.data() as Record<string, any>;
        const conSite = data.site_id || data.target_site_id || null;
        const nip = String(data.vendor_nip || '').replace(/\D/g, '');
        if (siteId && conSite && conSite !== siteId && !discoveredSiteVendorNips.has(nip)) continue;
        if (!siteId && cleanNips.size > 0 && !cleanNips.has(nip)) continue;
        candidates.push({
          sourceCollection: 'biuro_contracts',
          sourceDocId: d.id,
          priority: 2,
        });
      }
    }

    if (rqSnap) {
      for (const d of rqSnap.docs) {
        const data = d.data() as Record<string, any>;
        const rqSite = data.draft_contract?.target_site_id || null;
        const nip = String(data.draft_contract?.vendor_nip || '').replace(/\D/g, '');
        if (siteId && rqSite && rqSite !== siteId && !discoveredSiteVendorNips.has(nip)) continue;
        if (!siteId && cleanNips.size > 0 && !cleanNips.has(nip)) continue;
        candidates.push({
          sourceCollection: 'biuro_recovery_queue',
          sourceDocId: d.id,
          priority: 3,
        });
      }
    }
  } catch (err) {
    console.warn('[enrichment-queue] bootstrap scan warning:', err);
  }

  candidates.sort((a, b) => a.priority - b.priority);

  let scannedCount = 0;
  let enrichedCount = 0;
  let alreadyReadyCount = 0;
  let failedCount = 0;
  const enrichedNodeIds: string[] = [];

  for (const cand of candidates) {
    if (enrichedCount >= maxDocs) break;
    scannedCount += 1;
    try {
      const res = await ensureSingleDocumentEnrichedNow({
        sourceCollection: cand.sourceCollection,
        sourceDocId: cand.sourceDocId,
        forceRefresh: Boolean(options?.forceRefresh),
      });
      if (res.node) {
        if (res.enrichedNow) {
          enrichedCount += 1;
          enrichedNodeIds.push(res.node.node_id);
        } else {
          alreadyReadyCount += 1;
        }
      }
    } catch (err) {
      failedCount += 1;
      console.warn('[enrichment-queue] bootstrap doc warning:', cand.sourceDocId, err);
    }
  }

  return {
    scannedCount,
    enrichedCount,
    alreadyReadyCount,
    failedCount,
    enrichedNodeIds,
  };
}

