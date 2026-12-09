// src/app/api/biuro/v2/on-open-message/route.ts
//
// Wyzwalacz „Na otwarcie wiadomości w Messengerze”:
// Kiedy Monika kliknie konkretną wiadomość z dokumentem w Messengerze / kolejce,
// ten endpoint w locie przepuszcza dokument przez 2. Tok (jeśli czekał jeszcze w paczce <10 szt.),
// zwraca wynik Autoklasyfikatora Grupy Księgowej (pytając tylko gdy EITHER_OR_ASK_MONIKA),
// liczbę wykrytych nitek Grafu oraz ewentualne 2-zdaniowe wyjaśnienie 1-kliku.

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { ensureSingleDocumentEnrichedNow } from '@/lib/biuro/v2/enrichment-queue.service';
import type {
  EnrichmentSourceCollection,
  OnOpenMessageV2Response,
  V2InvoiceSettlementResult,
} from '@/types/biuro/knowledgeGraph.types';

export const runtime = 'nodejs';
export const maxDuration = 120;

const ALLOWED_COLLECTIONS = new Set<EnrichmentSourceCollection>([
  'reconciled_deliveries',
  'reconciled_invoices',
  'biuro_recovery_queue',
  'biuro_contracts',
  'driver_notes',
]);

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      sourceCollection?: string;
      sourceDocId?: string;
      forceRefresh?: boolean;
    };

    const sourceCollection = body.sourceCollection as EnrichmentSourceCollection;
    const sourceDocId = String(body.sourceDocId || '').trim();

    if (!ALLOWED_COLLECTIONS.has(sourceCollection) || !sourceDocId) {
      return NextResponse.json<OnOpenMessageV2Response>(
        {
          success: false,
          nodeId: null,
          enrichmentPerformedNow: false,
          classification: null,
          candidateEdgesCount: 0,
          error: 'Wymagane poprawne pola sourceCollection oraz sourceDocId.',
        },
        { status: 400 }
      );
    }

    const { node, enrichedNow } = await ensureSingleDocumentEnrichedNow({
      sourceCollection,
      sourceDocId,
      forceRefresh: Boolean(body.forceRefresh),
    });

    if (!node) {
      return NextResponse.json<OnOpenMessageV2Response>(
        {
          success: false,
          nodeId: null,
          enrichmentPerformedNow: false,
          classification: null,
          candidateEdgesCount: 0,
          error: 'Nie znaleziono dokumentu źródłowego.',
        },
        { status: 404 }
      );
    }

    const edgesSnap = await adminDb
      .collection('biuro_graph_edges')
      .where('from_node_id', '==', node.node_id)
      .limit(50)
      .get();

    const rawNodeData = (
      await adminDb.collection('biuro_graph_nodes').doc(node.node_id).get()
    ).data() as { v2_last_settlement_proposal?: V2InvoiceSettlementResult } | undefined;

    const lastProposal = rawNodeData?.v2_last_settlement_proposal || null;

    return NextResponse.json<OnOpenMessageV2Response>({
      success: true,
      nodeId: node.node_id,
      enrichmentPerformedNow: enrichedNow,
      classification: node.accounting_classification,
      candidateEdgesCount: edgesSnap.size,
      pendingMonikaBridgeExplanationPl: lastProposal?.humanExplanationPl || null,
      pendingBridgeProposals: lastProposal?.proposedBridges || [],
      nodePreview: node,
    });
  } catch (err) {
    return NextResponse.json<OnOpenMessageV2Response>(
      {
        success: false,
        nodeId: null,
        enrichmentPerformedNow: false,
        classification: null,
        candidateEdgesCount: 0,
        error: err instanceof Error ? err.message : 'Błąd ładowania kontekstu Grafu V2.',
      },
      { status: 500 }
    );
  }
}
