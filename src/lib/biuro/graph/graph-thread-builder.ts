// src/lib/biuro/graph/graph-thread-builder.ts
//
// 100% deterministyczny Budowniczy Nitek Grafu (0 zł, ZERO wywołań LLM):
// Łączy drzewa dokumentów `BiuroGraphNode` w kolekcji `biuro_graph_edges` według twardych faktów:
// 1. EXACT_WZ_OR_DOC_REF        -> numer WZ/Rezerwacji/Umowy wskazany wprost na fakturze
// 2. GTIN_EXACT_MATCH           -> zwalidowany kod EAN/GTIN 1:1
// 3. LEARNED_EMBEDDING_BRIDGE   -> trwały mostek z `biuro_embedding_bridges`
// 4. CONTRACT_SCOPE_AND_AMOUNT  -> faktura usługowa <-> Umowa/Zlecenie tego kontrahenta (Pierścień Kontrahenta!)
// 5. QTY_DIM_DISCOUNT_MATCH     -> zgodna ilość + wymiar (np. 10x100) + relacja cenowa FV <= WZ
// 6. VECTOR_SIMILARITY_CANDIDATE-> podobieństwo wektorów 256d >= 0.78

// Brak top-level importu adminDb — czyste funkcje działają bez inicjalizacji Firebase (np. w testach)
import { DeterministicMathEngine } from '@/lib/biuro/normalization/deterministic-math.engine';
import { extractDimensionsTokens, validateGtinChecksum } from '@/lib/biuro/normalization/gtin-validator';
import { cosineSimilarity } from '@/lib/biuro/normalization/item-embedding.service';
import { normalizeAndMatchWzNumber, scoreTextMatchForLookup } from '@/lib/biuro/wz-search';
import {
  findMatchingEmbeddingBridgeInMemory,
  loadVendorEmbeddingBridges,
} from '@/lib/biuro/v2/embedding-bridges.service';
import type {
  BiuroGraphEdge,
  BiuroGraphNode,
  VendorEmbeddingBridge,
} from '@/types/biuro/knowledgeGraph.types';

const NODES_COLLECTION = 'biuro_graph_nodes';
const EDGES_COLLECTION = 'biuro_graph_edges';

function isInvoiceGroup(group: BiuroGraphNode['accounting_group']): boolean {
  return (
    group === 'FINAL_INVOICE_FOR_WZ' ||
    group === 'DIRECT_INVOICE_NO_WZ' ||
    group === 'PAPER_INVOICE_FROM_FIELD'
  );
}

function isTargetSupportGroup(group: BiuroGraphNode['accounting_group']): boolean {
  return (
    group === 'WZ_DELIVERY' ||
    group === 'RESERVATION_PRE_DOC' ||
    group === 'CONTRACT_AGREEMENT'
  );
}

/**
 * Czysta funkcja deterministyczna obliczająca wszystkie nitki powiązań między węzłem Faktury
 * a pulą kandydatów (WZ, Rezerwacji i Umów z Pierścienia Budowy i Pierścienia Kontrahenta).
 */
export function computeDeterministicEdgesBetweenInvoiceAndTargets(params: {
  invoiceNode: BiuroGraphNode;
  candidateTargets: BiuroGraphNode[];
  bridges: VendorEmbeddingBridge[];
}): BiuroGraphEdge[] {
  const { invoiceNode, candidateTargets, bridges } = params;
  const now = new Date().toISOString();
  const edges: BiuroGraphEdge[] = [];
  const invNip = (invoiceNode.vendor_nip || '').replace(/\D/g, '') || null;
  const invRefs = invoiceNode.parties_and_site_context?.referenced_wz_numbers || [];

  for (const target of candidateTargets) {
    if (target.node_id === invoiceNode.node_id) continue;
    if (!isTargetSupportGroup(target.accounting_group)) continue;

    const tgtNip = (target.vendor_nip || '').replace(/\D/g, '') || null;
    if (invNip && tgtNip && invNip !== tgtNip) continue;

    const tgtDocNo = target.parties_and_site_context?.document_number || null;
    const exactDocRefMatched =
      Boolean(tgtDocNo) &&
      invRefs.some(ref => normalizeAndMatchWzNumber(ref, tgtDocNo, { allowPrefix: false }));

    const effectiveSiteId = invoiceNode.resolved_site_id || target.resolved_site_id || null;

    // A) Dokument bazowy to UMOWA / ZLECENIE (np. Firma Ryszard - zbrojenie)
    if (target.accounting_group === 'CONTRACT_AGREEMENT') {
      const terms = target.spatial_and_situational_map?.contract_terms;
      const invNet = invoiceNode.financial_and_threads_summary?.calculated_total_net ??
        invoiceNode.financial_and_threads_summary?.printed_total_net ?? 0;
      const contractLimit = terms?.agreed_total_net ?? target.financial_and_threads_summary?.printed_total_net ?? null;
      const remainingLimit =
        contractLimit !== null
          ? DeterministicMathEngine.roundCurrency(contractLimit - (terms?.used_net_amount || 0))
          : null;

      const isPriceIncrease =
        remainingLimit !== null && invNet > 0
          ? DeterministicMathEngine.roundCurrency(invNet - remainingLimit) >= 0.01
          : false;

      const vecSim = cosineSimilarity(
        invoiceNode.spatial_and_situational_map?.doc_summary_embedding_256d,
        target.spatial_and_situational_map?.doc_summary_embedding_256d
      );

      // Sprawdź także mostek usługowy do umowy
      const invSummaryName =
        invoiceNode.items[0]?.raw_from_paper?.raw_name ||
        invoiceNode.parties_and_site_context?.document_number ||
        '';
      const bridge = findMatchingEmbeddingBridgeInMemory({
        invoiceRawName: invSummaryName,
        invoiceEmbedding: invoiceNode.spatial_and_situational_map?.doc_summary_embedding_256d,
        targetRawName: terms?.scope_description || tgtDocNo || '',
        targetEmbedding: target.spatial_and_situational_map?.doc_summary_embedding_256d,
        bridges,
      });

      const amountFits = remainingLimit !== null && invNet > 0 && invNet <= remainingLimit + 0.001;
      const score = bridge
        ? 0.96
        : exactDocRefMatched
        ? 0.95
        : Math.min(0.94, (amountFits ? 0.5 : 0.2) + Math.max(0, vecSim) * 0.45);

      if (score >= 0.45 || exactDocRefMatched || bridge) {
        edges.push({
          edge_id: `${invoiceNode.node_id}__CONTRACT__${target.node_id}`,
          from_node_id: invoiceNode.node_id,
          from_item_lp: null,
          to_node_id: target.node_id,
          to_item_lp: null,
          vendor_nip: invNip,
          site_id: effectiveSiteId,
          edge_kind: bridge ? 'LEARNED_EMBEDDING_BRIDGE' : 'CONTRACT_SCOPE_AND_AMOUNT',
          strength_score: Math.round(score * 1000) / 1000,
          math_facts: {
            qty_matches: true,
            dimension_matches: false,
            implied_discount_pct:
              remainingLimit && remainingLimit > 0 && invNet > 0
                ? DeterministicMathEngine.roundPct(((invNet - remainingLimit) / remainingLimit) * 100)
                : null,
            is_price_increase: isPriceIncrease,
            vector_cosine: vecSim > 0 ? Math.round(vecSim * 1000) / 1000 : null,
          },
          updated_at: now,
        });
      }
      continue;
    }

    // B) Węzeł WZ lub Rezerwacja — krawędź nagłówkowa po numerze WZ
    if (exactDocRefMatched) {
      edges.push({
        edge_id: `${invoiceNode.node_id}__DOCREF__${target.node_id}`,
        from_node_id: invoiceNode.node_id,
        from_item_lp: null,
        to_node_id: target.node_id,
        to_item_lp: null,
        vendor_nip: invNip,
        site_id: effectiveSiteId,
        edge_kind: 'EXACT_WZ_OR_DOC_REF',
        strength_score: 0.98,
        math_facts: {
          qty_matches: true,
          dimension_matches: false,
          implied_discount_pct: null,
          is_price_increase: false,
          vector_cosine: null,
        },
        updated_at: now,
      });
    }

    // C) Krawędzie pozycyjne (wiersz FV <-> wiersz WZ/Rezerwacji)
    for (const invItem of invoiceNode.items || []) {
      const invGtin = validateGtinChecksum(invItem.raw_from_paper?.gtin);
      const invDim =
        invItem.semantic_and_context?.dimensions_normalized ||
        extractDimensionsTokens(invItem.raw_from_paper?.raw_name);
      const invQty = invItem.raw_from_paper?.quantity || 0;
      const invPrice = invItem.raw_from_paper?.unit_price_net;

      for (const tgtItem of target.items || []) {
        const remRaw = tgtItem.billing_allocation_state?.remaining_raw_qty ?? tgtItem.raw_from_paper?.quantity ?? 0;
        if (remRaw <= 0.001) continue;

        const tgtGtin = validateGtinChecksum(tgtItem.raw_from_paper?.gtin);
        const tgtDim =
          tgtItem.semantic_and_context?.dimensions_normalized ||
          extractDimensionsTokens(tgtItem.raw_from_paper?.raw_name);
        const tgtPrice = tgtItem.raw_from_paper?.unit_price_net;

        const qtyMatches =
          Math.abs(invQty - remRaw) <= 0.001 ||
          Math.abs(
            (invItem.normalized_pesam?.quantity || 0) -
              (tgtItem.billing_allocation_state?.remaining_norm_qty || 0)
          ) <= 0.001;

        const dimMatches = Boolean(
          invDim && tgtDim && invDim.toLowerCase() === tgtDim.toLowerCase()
        );

        let impliedDiscountPct: number | null = null;
        let isPriceIncrease = false;
        if (typeof invPrice === 'number' && typeof tgtPrice === 'number' && tgtPrice > 0) {
          const variance = DeterministicMathEngine.calculatePriceVariance({
            priceWz: tgtPrice,
            priceKsef: invPrice,
          });
          impliedDiscountPct = variance.variancePct;
          isPriceIncrease = DeterministicMathEngine.roundCurrency(invPrice - tgtPrice) >= 0.01;
        }

        const vecSim = cosineSimilarity(
          invItem.semantic_and_context?.embedding_256d,
          tgtItem.semantic_and_context?.embedding_256d
        );

        // 1. Twardy GTIN 1:1
        if (invGtin.valid && tgtGtin.valid && invGtin.normalized === tgtGtin.normalized) {
          edges.push({
            edge_id: `${invoiceNode.node_id}_lp${invItem.lp}__GTIN__${target.node_id}_lp${tgtItem.lp}`,
            from_node_id: invoiceNode.node_id,
            from_item_lp: invItem.lp,
            to_node_id: target.node_id,
            to_item_lp: tgtItem.lp,
            vendor_nip: invNip,
            site_id: effectiveSiteId,
            edge_kind: 'GTIN_EXACT_MATCH',
            strength_score: isPriceIncrease ? 0.85 : 0.99,
            math_facts: {
              qty_matches: qtyMatches,
              dimension_matches: dimMatches,
              implied_discount_pct: impliedDiscountPct,
              is_price_increase: isPriceIncrease,
              vector_cosine: vecSim > 0 ? Math.round(vecSim * 1000) / 1000 : null,
            },
            updated_at: now,
          });
          continue;
        }

        // 2. Zapisany trwały mostek sprzecznych embeddingów (np. Diva 10x100 <-> Kołek Fischer 10x100)
        const bridge = findMatchingEmbeddingBridgeInMemory({
          invoiceRawName: invItem.raw_from_paper.raw_name,
          invoiceEmbedding: invItem.semantic_and_context?.embedding_256d,
          targetRawName: tgtItem.raw_from_paper.raw_name,
          targetEmbedding: tgtItem.semantic_and_context?.embedding_256d,
          bridges,
        });
        if (bridge) {
          edges.push({
            edge_id: `${invoiceNode.node_id}_lp${invItem.lp}__BRIDGE__${target.node_id}_lp${tgtItem.lp}`,
            from_node_id: invoiceNode.node_id,
            from_item_lp: invItem.lp,
            to_node_id: target.node_id,
            to_item_lp: tgtItem.lp,
            vendor_nip: invNip,
            site_id: effectiveSiteId,
            edge_kind: 'LEARNED_EMBEDDING_BRIDGE',
            strength_score: isPriceIncrease ? 0.82 : 0.97,
            math_facts: {
              qty_matches: qtyMatches,
              dimension_matches: dimMatches,
              implied_discount_pct: impliedDiscountPct,
              is_price_increase: isPriceIncrease,
              vector_cosine: vecSim > 0 ? Math.round(vecSim * 1000) / 1000 : null,
            },
            updated_at: now,
          });
          continue;
        }

        const nameScore = scoreTextMatchForLookup(
          invItem.raw_from_paper.raw_name,
          tgtItem.raw_from_paper.raw_name
        );

        // 3. Silna nitka ilościowo-wymiarowo-cenowa (również przy rozliczeniu częściowym ze zgodnym wymiarem i podobną nazwą)
        const discountPlausible =
          impliedDiscountPct === null || (impliedDiscountPct <= 0.05 && impliedDiscountPct >= -35);
        const partialQtyFits = invQty > 0 && invQty <= remRaw + 0.001;

        if (
          dimMatches &&
          discountPlausible &&
          (qtyMatches || (partialQtyFits && (nameScore.tokenOverlapRatio >= 0.45 || vecSim >= 0.65)))
        ) {
          edges.push({
            edge_id: `${invoiceNode.node_id}_lp${invItem.lp}__QTYDIM__${target.node_id}_lp${tgtItem.lp}`,
            from_node_id: invoiceNode.node_id,
            from_item_lp: invItem.lp,
            to_node_id: target.node_id,
            to_item_lp: tgtItem.lp,
            vendor_nip: invNip,
            site_id: effectiveSiteId,
            edge_kind: 'QTY_DIM_DISCOUNT_MATCH',
            strength_score: Math.round((0.74 + Math.max(0, vecSim, nameScore.tokenOverlapRatio * 0.8) * 0.2) * 1000) / 1000,
            math_facts: {
              qty_matches: qtyMatches,
              dimension_matches: true,
              implied_discount_pct: impliedDiscountPct,
              is_price_increase: isPriceIncrease,
              vector_cosine: vecSim > 0 ? Math.round(vecSim * 1000) / 1000 : null,
            },
            updated_at: now,
          });
          continue;
        }

        // 4. Nitka semantyczna / leksykalna (wektor 256d >= 0.72 LUB wyraźna zbieżność tokenów i synonimów budowlanych)
        const hasSemanticMatch = vecSim >= 0.72;
        const hasLexicalMatch =
          nameScore.tokenOverlapRatio >= 0.5 &&
          nameScore.matchedCount >= (nameScore.totalTokens <= 2 ? 1 : 2);
        const hasHybridHint =
          (vecSim >= 0.58 || nameScore.tokenOverlapRatio >= 0.33) &&
          (dimMatches || qtyMatches);

        if (hasSemanticMatch || hasLexicalMatch || hasHybridHint) {
          const effectiveScore = Math.max(vecSim, nameScore.tokenOverlapRatio * 0.85, 0.58);
          edges.push({
            edge_id: `${invoiceNode.node_id}_lp${invItem.lp}__VEC__${target.node_id}_lp${tgtItem.lp}`,
            from_node_id: invoiceNode.node_id,
            from_item_lp: invItem.lp,
            to_node_id: target.node_id,
            to_item_lp: tgtItem.lp,
            vendor_nip: invNip,
            site_id: effectiveSiteId,
            edge_kind: 'VECTOR_SIMILARITY_CANDIDATE',
            strength_score: Math.min(0.95, Math.round(effectiveScore * 1000) / 1000),
            math_facts: {
              qty_matches: qtyMatches,
              dimension_matches: dimMatches,
              implied_discount_pct: impliedDiscountPct,
              is_price_increase: isPriceIncrease,
              vector_cosine: vecSim > 0 ? Math.round(vecSim * 1000) / 1000 : null,
            },
            updated_at: now,
          });
        }
      }
    }
  }

  return edges;
}

/**
 * Odświeża deterministyczne nitki `biuro_graph_edges` w Firestore dla świeżo wzbogaconego węzła.
 */
export async function rebuildGraphEdgesForNode(node: BiuroGraphNode): Promise<BiuroGraphEdge[]> {
  const nip = (node.vendor_nip || '').replace(/\D/g, '');
  if (nip.length !== 10) return [];

  try {
    const { adminDb } = await import('@/lib/firebase/admin');
    const [peersSnap, bridges] = await Promise.all([
      adminDb
        .collection(NODES_COLLECTION)
        .where('vendor_nip', '==', nip)
        .limit(120)
        .get(),
      loadVendorEmbeddingBridges(nip),
    ]);

    const peers = peersSnap.docs.map(d => d.data() as BiuroGraphNode);
    const computedEdges: BiuroGraphEdge[] = [];

    if (isInvoiceGroup(node.accounting_group)) {
      computedEdges.push(
        ...computeDeterministicEdgesBetweenInvoiceAndTargets({
          invoiceNode: node,
          candidateTargets: peers,
          bridges,
        })
      );
    } else if (isTargetSupportGroup(node.accounting_group)) {
      const openInvoices = peers.filter(
        p => isInvoiceGroup(p.accounting_group) && p.billing_status !== 'FULLY_BILLED'
      );
      for (const inv of openInvoices) {
        computedEdges.push(
          ...computeDeterministicEdgesBetweenInvoiceAndTargets({
            invoiceNode: inv,
            candidateTargets: [node],
            bridges,
          })
        );
      }
    }

    // Zapisz krawędzie wsadowo (limit 400 na batch Firestore)
    if (computedEdges.length > 0) {
      const batch = adminDb.batch();
      for (const edge of computedEdges.slice(0, 400)) {
        batch.set(adminDb.collection(EDGES_COLLECTION).doc(edge.edge_id), edge, { merge: true });
      }
      await batch.commit();
    }

    return computedEdges;
  } catch (err) {
    console.warn('[graph-thread-builder] Błąd przeliczania nitek Grafu:', err);
    return [];
  }
}
