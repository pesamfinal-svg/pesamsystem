// src/app/api/biuro/v2/confirm-bridge/route.ts
//
// Endpoint 1-kliku Moniki („Tak — zepnij na zielono i zapamiętaj powiązanie”):
// 1. Ponownie weryfikuje salda i blokadę podwyżki (+0,01 zł) przez Krytyka 0 zł przed zapisem,
// 2. Zapisuje trwały mostek między sprzecznymi embeddingami w `biuro_embedding_bridges`,
// 3. Aktualizuje zużyte salda na obu torach (RAW / NORMALIZED / Umowy) w `biuro_graph_nodes`,
//    `reconciled_deliveries` oraz `reconciled_invoices` (bez zamykania całej faktury przy spięciu częściowym).

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { saveVendorEmbeddingBridge } from '@/lib/biuro/v2/embedding-bridges.service';
import { validateSettlementProposalDeterministic } from '@/lib/biuro/v2/settlement-critic.engine';
import { persistApprovedV2Settlement } from '@/lib/biuro/v2/v2-settlement-persistence.service';
import type {
  BiuroGraphNode,
  ProposedBridgeRecord,
  ProposedItemOrContractLink,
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

    const invNodeRef = adminDb.collection('biuro_graph_nodes').doc(invoiceNodeId);
    const invNodeSnap = await invNodeRef.get();
    const invNode = invNodeSnap.exists ? (invNodeSnap.data() as BiuroGraphNode) : null;

    const targetMap = new Map<string, BiuroGraphNode>();
    for (const br of bridges) {
      if (!targetMap.has(br.targetNodeId)) {
        const snap = await adminDb.collection('biuro_graph_nodes').doc(br.targetNodeId).get();
        if (snap.exists) {
          targetMap.set(br.targetNodeId, snap.data() as BiuroGraphNode);
        }
      }
    }

    const proposedLinks: ProposedItemOrContractLink[] = bridges.map(br => ({
      invoice_item_lp: br.invoiceItemLp,
      target_node_id: br.targetNodeId,
      target_item_lp: br.targetItemLp,
      allocated_qty: br.allocatedQty,
      allocated_net: br.allocatedNet,
      track: br.track,
      match_reason:
        br.bridgeKind === 'SERVICE_TO_CONTRACT'
          ? 'CONTRACT_SCOPE_MATCH'
          : 'ELIMINATION_AND_MATH',
      web_search_proof: br.webSearchProof || null,
    }));

    // Ponowna twarda weryfikacja Krytykiem 0 zł przed zapisem (kontrola sald i blokada podwyżki +0,01 zł)
    if (invNode && targetMap.size > 0) {
      const criticCheck = validateSettlementProposalDeterministic({
        invoiceNode: invNode,
        targetNodes: Array.from(targetMap.values()),
        proposedLinks,
        vendorRule: null,
      });

      if (criticCheck.errors.length > 0 || criticCheck.hasPriceIncreaseBlock) {
        return NextResponse.json(
          {
            success: false,
            error: `Krytyk 0 zł zablokował zatwierdzenie mostka: ${criticCheck.errors.join(' | ')}`,
            criticErrors: criticCheck.errors,
          },
          { status: 409 }
        );
      }
    }

    const savedBridgeIds: string[] = [];

    for (const br of bridges) {
      const tgtNode = targetMap.get(br.targetNodeId) || null;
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
    }

    // 2. Zapisz alokacje i zaktualizuj salda w Grafie oraz w Biurze (RAW + NORMALIZED + Umowy)
    let persistenceOutcome = {
      invoiceFullySettled: false,
      updatedTargetNodeIds: [] as string[],
      updatedDeliveryDocIds: [] as string[],
      updatedInvoiceDocId: null as string | null,
    };

    if (invNode) {
      persistenceOutcome = await persistApprovedV2Settlement({
        invoiceNode: invNode,
        links: proposedLinks,
        targetNodesById: targetMap,
        verifiedByName: auth.actor.name || auth.actor.email || 'Monika (Biuro V2)',
        verifiedByUid: auth.actor.uid || null,
      });
    } else if (invoiceDocId) {
      const now = new Date().toISOString();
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
      invoiceFullySettled: persistenceOutcome.invoiceFullySettled,
      message: persistenceOutcome.invoiceFullySettled
        ? `Zapisano ${savedBridgeIds.length} trwały(ch) mostek(ów) i zamknięto całą fakturę na zielono.`
        : `Zapisano ${savedBridgeIds.length} trwały(ch) mostek(ów) i zaktualizowano salda (pozostałe pozycje czekają na dopięcie).`,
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
