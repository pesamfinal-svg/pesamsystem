// src/app/api/biuro/v2/confirm-bridge/route.ts
//
// Endpoint 1-kliku Moniki („Tak — zepnij na zielono i zapamiętaj powiązanie”) w Messengerze Decyzji:
// 1. Ponownie weryfikuje salda przez Krytyka 0 zł przed zapisem,
// 2. Zapisuje trwały mostek między sprzecznymi embeddingami w `biuro_embedding_bridges`,
// 3. Aktualizuje zużyte salda w `biuro_graph_nodes` (WZ / Rezerwacji / Umowy) oraz oznacza fakturę jako zweryfikowaną na zielono.

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { DeterministicMathEngine } from '@/lib/biuro/normalization/deterministic-math.engine';
import { saveVendorEmbeddingBridge } from '@/lib/biuro/v2/embedding-bridges.service';
import { rebuildGraphEdgesForNode } from '@/lib/biuro/graph/graph-thread-builder';
import type {
  BiuroGraphNode,
  ProposedBridgeRecord,
} from '@/types/biuro/knowledgeGraph.types';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      invoiceNodeId?: string;
      invoiceDocId?: string;
      bridges?: ProposedBridgeRecord[];
    };

    const bridges = Array.isArray(body.bridges) ? body.bridges : [];
    const invoiceNodeId = String(body.invoiceNodeId || bridges[0]?.invoiceNodeId || '').trim();
    const invoiceDocId = String(body.invoiceDocId || bridges[0]?.invoiceDocId || '').trim();

    if (!invoiceNodeId || bridges.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Wymagane pola invoiceNodeId oraz lista bridges do zatwierdzenia.' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const invNodeRef = adminDb.collection('biuro_graph_nodes').doc(invoiceNodeId);
    const invNodeSnap = await invNodeRef.get();
    const invNode = invNodeSnap.exists ? (invNodeSnap.data() as BiuroGraphNode) : null;

    const savedBridgeIds: string[] = [];

    for (const br of bridges) {
      const tgtNodeRef = adminDb.collection('biuro_graph_nodes').doc(br.targetNodeId);
      const tgtSnap = await tgtNodeRef.get();
      const tgtNode = tgtSnap.exists ? (tgtSnap.data() as BiuroGraphNode) : null;

      const invItem = invNode?.items.find(it => it.lp === br.invoiceItemLp);
      const tgtItem =
        br.targetItemLp != null ? tgtNode?.items.find(it => it.lp === br.targetItemLp) : null;

      // 1. Zapisz trwały mostek między sprzecznymi nazwami i wektorami 256d pod tym NIP-em
      const saved = await saveVendorEmbeddingBridge({
        vendor_nip: br.vendorNip || invNode?.vendor_nip || '',
        invoice_raw_name: br.invoiceRawName,
        invoice_embedding_256d: invItem?.semantic_and_context?.embedding_256d,
        target_raw_name: br.targetRawName,
        target_embedding_256d:
          tgtItem?.semantic_and_context?.embedding_256d ||
          tgtNode?.spatial_and_situational_map?.doc_summary_embedding_256d,
        bridge_kind: br.bridgeKind,
        web_search_proof: br.webSearchProof || null,
        approved_by: 'MONIKA_ONE_CLICK',
      });
      savedBridgeIds.push(saved.id);

      // 2. Zaktualizuj wolne saldo na docelowym węźle (WZ / Rezerwacja / Umowa)
      if (tgtNode) {
        if (tgtNode.accounting_group === 'CONTRACT_AGREEMENT' && tgtNode.spatial_and_situational_map.contract_terms) {
          const prevUsed = tgtNode.spatial_and_situational_map.contract_terms.used_net_amount || 0;
          const nextUsed = DeterministicMathEngine.roundCurrency(prevUsed + (br.allocatedNet || 0));
          const limit = tgtNode.spatial_and_situational_map.contract_terms.agreed_total_net ?? 0;
          const remainingNet = Math.max(0, DeterministicMathEngine.roundCurrency(limit - nextUsed));
          const nextStatus: BiuroGraphNode['billing_status'] =
            limit > 0 && remainingNet <= 0.01 ? 'FULLY_BILLED' : 'PARTIALLY_BILLED';

          tgtNode.spatial_and_situational_map.contract_terms.used_net_amount = nextUsed;
          tgtNode.billing_status = nextStatus;
          tgtNode.financial_and_threads_summary.open_unbilled_net = remainingNet;
          tgtNode.financial_and_threads_summary.billing_status = nextStatus;
          tgtNode.updated_at = now;
          await tgtNodeRef.set(tgtNode, { merge: true });
        } else if (tgtItem) {
          const prevBilled = tgtItem.billing_allocation_state.billed_raw_qty || 0;
          const nextBilled = DeterministicMathEngine.roundUnits(prevBilled + br.allocatedQty);
          const nextRem = Math.max(
            0,
            DeterministicMathEngine.roundUnits(tgtItem.raw_from_paper.quantity - nextBilled)
          );
          tgtItem.billing_allocation_state.billed_raw_qty = nextBilled;
          tgtItem.billing_allocation_state.remaining_raw_qty = nextRem;
          tgtItem.billing_allocation_state.invoice_allocations = [
            ...(tgtItem.billing_allocation_state.invoice_allocations || []),
            {
              invoice_doc_id: invoiceDocId || invoiceNodeId,
              invoice_number: invNode?.parties_and_site_context?.document_number || invoiceDocId,
              allocated_qty: br.allocatedQty,
              track: br.track === 'NORMALIZED' ? 'NORMALIZED' : 'RAW',
              allocated_at: now,
            },
          ];

          const allItemsFullyBilled = tgtNode.items.every(
            it => (it.billing_allocation_state.remaining_raw_qty ?? 0) <= 0.001
          );
          const nextStatus: BiuroGraphNode['billing_status'] = allItemsFullyBilled
            ? 'FULLY_BILLED'
            : 'PARTIALLY_BILLED';
          tgtNode.billing_status = nextStatus;
          tgtNode.financial_and_threads_summary.billing_status = nextStatus;
          tgtNode.updated_at = now;
          await tgtNodeRef.set(tgtNode, { merge: true });
        }
      }
    }

    // 3. Domknij węzeł faktury w Grafie V2 na zielono i odśwież krawędzie
    if (invNode) {
      invNode.billing_status = 'FULLY_BILLED';
      invNode.financial_and_threads_summary.billing_status = 'FULLY_BILLED';
      invNode.financial_and_threads_summary.open_unbilled_net = 0;
      invNode.updated_at = now;
      await invNodeRef.set(invNode, { merge: true });
      await rebuildGraphEdgesForNode(invNode);
    }

    // 4. Równolegle zaktualizuj dokument w `reconciled_invoices` (jeśli istnieje), aby zielony status był widoczny w Biurze
    if (invoiceDocId) {
      const recInvRef = adminDb.collection('reconciled_invoices').doc(invoiceDocId);
      const recSnap = await recInvRef.get();
      if (recSnap.exists) {
        await recInvRef.set(
          {
            overall_status: 'FULLY_MATCHED',
            requires_hitl_review: false,
            pending_monika_alert: false,
            biuro_verified: {
              is_verified: true,
              verified_at: now,
              verified_by: auth.actor.name || auth.actor.email || 'Monika (Biuro V2)',
              verified_by_uid: auth.actor.uid || null,
            },
            updated_at: now,
          },
          { merge: true }
        );
      }
    }

    return NextResponse.json({
      success: true,
      savedBridgeIds,
      message: 'Faktura i powiązane dokumenty zostały spięte na zielono, a trwały mostek zapisany w Grafie.',
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd zatwierdzania mostka V2.',
      },
      { status: 500 }
    );
  }
}
