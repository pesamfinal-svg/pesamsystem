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
  const nodeId = buildGraphNodeId(params.sourceCollection, params.sourceDocId);

  if (!params.forceRefresh) {
    try {
      const existingSnap = await adminDb.collection(NODES_COLLECTION).doc(nodeId).get();
      if (existingSnap.exists) {
        const existingNode = existingSnap.data() as BiuroGraphNode;
        if (existingNode.enrichment_status === 'ENRICHED_V2') {
          return { node: existingNode, enrichedNow: false };
        }
      }
    } catch {
      // fallback to enriching now
    }
  }

  const node = await enrichSingleDocumentToGraphNode({
    sourceCollection: params.sourceCollection,
    sourceDocId: params.sourceDocId,
  });

  if (node) {
    const queueId = buildEnrichmentQueueDocId(params.sourceCollection, params.sourceDocId);
    await adminDb
      .collection(QUEUE_COLLECTION)
      .doc(queueId)
      .set(
        {
          id: queueId,
          source_collection: params.sourceCollection,
          source_doc_id: params.sourceDocId,
          status: 'DONE',
          processed_at: new Date().toISOString(),
        },
        { merge: true }
      )
      .catch(() => {});
  }

  return { node, enrichedNow: Boolean(node) };
}
