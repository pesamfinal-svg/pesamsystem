// src/lib/biuro/v2/biuro-a2a-workers.ts
//
// Implementacja 4 wyspecjalizowanych pracowników A2A dla Cebuli V2:
// 1. `runBiuroPreReconcilerWorker` (Warstwa 0 zł — Pierwszy Matematyk + Reguły Moniki + Bilans)
// 2. `runBiuroDataScoutWorker`     (Warstwa Flash/Firestore — 2 Pierścienie: Budowa + Kontrahent)
// 3. `runBiuroGraphInspectorWorker`(Warstwa Flash/Graf — Umowy 'Ryszard', Rezerwacje, dopiski spoza tabeli)
// 4. `runBiuroWebVerifierWorker`   (Warstwa Flash + Google Search z kontekstem Wiersza 0 i sąsiadów)

// Brak top-level importu adminDb / getVertexAiClient — czysty pre-reconciler działa bez inicjalizacji chmury (np. w testach)
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import { DeterministicMathEngine } from '@/lib/biuro/normalization/deterministic-math.engine';
import { cosineSimilarity } from '@/lib/biuro/normalization/item-embedding.service';
import { normalizeSearchText, scoreTextMatchForLookup } from '@/lib/biuro/wz-search';
import { computeDeterministicEdgesBetweenInvoiceAndTargets } from '@/lib/biuro/graph/graph-thread-builder';
import type {
  BiuroGraphEdge,
  BiuroGraphNode,
  ProposedItemOrContractLink,
  VendorEmbeddingBridge,
} from '@/types/biuro/knowledgeGraph.types';
import type { VendorNaturalRule } from '@/types/biuro/vendorRule.types';

const NODES_COLLECTION = 'biuro_graph_nodes';

export interface PreReconcilerReport {
  deterministicLinks: ProposedItemOrContractLink[];
  unmatchedInvoiceLps: number[];
  medianMatchedDiscountPct: number | null;
  matchedRatio: string; // np. "9/10"
  openGapNetPln: number;
  eliminationCandidates: Array<{
    invoiceLp: number;
    invoiceName: string;
    invoiceQty: number;
    invoicePriceNet: number | null;
    targetNodeId: string;
    targetDocNumber: string | null;
    targetItemLp: number | null;
    targetName: string;
    targetRemainingQty: number;
    targetPriceNet: number | null;
    impliedDiscountPct: number | null;
    edgeKind: BiuroGraphEdge['edge_kind'];
    vectorCosine: number | null;
    matchesConsistentDiscount: boolean;
  }>;
  availableTargetSummary: Array<{
    nodeId: string;
    group: BiuroGraphNode['accounting_group'];
    docNumber: string | null;
    siteName: string | null;
    openUnbilledNet: number | null;
    openItemsCount: number;
  }>;
}

/**
 * 1. Warstwa 0 zł: `biuro-pre-reconciler`
 * Spina deterministycznie pewne pozycje (GTIN, znany mostek embeddingów, jednoznaczna nazwa + nr WZ/Umowa)
 * przy twardej blokadzie podwyżki ceny (FV <= WZ/Umowa) i wystawia raport luk + kandydatów eliminacji.
 */
export function runBiuroPreReconcilerWorker(params: {
  invoiceNode: BiuroGraphNode;
  twoRingTargets: BiuroGraphNode[];
  edges?: BiuroGraphEdge[];
  vendorRule?: VendorNaturalRule | null;
  bridges?: VendorEmbeddingBridge[];
}): PreReconcilerReport {
  const { invoiceNode, twoRingTargets, vendorRule, bridges = [] } = params;
  const edges =
    params.edges && params.edges.length > 0
      ? params.edges
      : computeDeterministicEdgesBetweenInvoiceAndTargets({
          invoiceNode,
          candidateTargets: twoRingTargets,
          bridges,
        });

  const targetById = new Map(twoRingTargets.map(t => [t.node_id, t]));
  const remainingTargetQty = new Map<string, number>();
  for (const t of twoRingTargets) {
    for (const it of t.items || []) {
      const rem = it.billing_allocation_state?.remaining_raw_qty ?? it.raw_from_paper.quantity;
      remainingTargetQty.set(`${t.node_id}#${it.lp}`, rem);
    }
  }

  const deterministicLinks: ProposedItemOrContractLink[] = [];
  const matchedLps = new Set<number>();
  const matchedDiscounts: number[] = [];

  const invItems = invoiceNode.items || [];

  // Krok A: Jeśli reguła to SUBCONTRACTOR_SERVICE lub w Pierścieniu Kontrahenta jest pasująca Umowa ze zgodnym mostkiem
  const contractEdges = edges.filter(
    e =>
      (e.edge_kind === 'CONTRACT_SCOPE_AND_AMOUNT' || e.edge_kind === 'LEARNED_EMBEDDING_BRIDGE') &&
      targetById.get(e.to_node_id)?.accounting_group === 'CONTRACT_AGREEMENT'
  );
  if (
    contractEdges.length > 0 &&
    (vendorRule?.wz_mode === 'SUBCONTRACTOR_SERVICE' ||
      invoiceNode.accounting_group === 'DIRECT_INVOICE_NO_WZ')
  ) {
    const bestConEdge = [...contractEdges].sort((a, b) => b.strength_score - a.strength_score)[0];
    if (bestConEdge && bestConEdge.edge_kind === 'LEARNED_EMBEDDING_BRIDGE' && !bestConEdge.math_facts.is_price_increase) {
      for (const invItem of invItems) {
        deterministicLinks.push({
          invoice_item_lp: invItem.lp,
          target_node_id: bestConEdge.to_node_id,
          target_item_lp: null,
          allocated_qty: invItem.raw_from_paper.quantity,
          allocated_net: invItem.raw_from_paper.total_net || 0,
          track: 'CONTRACT',
          match_reason: 'LEARNED_BRIDGE',
          explanation_pl: 'Spięto deterministycznie po zatwierdzonym mostku z Umową kontrahenta.',
        });
        matchedLps.add(invItem.lp);
      }
    }
  }

  // Krok B: Twarde dopasowania pozycyjne (GTIN 1:1, Zapisany Mostek, Dokładna Nazwa/Tokeny >= 0.85) bez podwyżki ceny
  for (const invItem of invItems) {
    if (matchedLps.has(invItem.lp)) continue;

    const itemEdges = edges
      .filter(e => e.from_item_lp === invItem.lp && e.to_item_lp != null && !e.math_facts.is_price_increase)
      .sort((a, b) => b.strength_score - a.strength_score);

    let chosenEdge: BiuroGraphEdge | null = null;
    let chosenReason: ProposedItemOrContractLink['match_reason'] | null = null;

    for (const e of itemEdges) {
      const key = `${e.to_node_id}#${e.to_item_lp}`;
      const rem = remainingTargetQty.get(key) ?? 0;
      if (rem + 0.001 < invItem.raw_from_paper.quantity) continue;

      if (e.edge_kind === 'GTIN_EXACT_MATCH') {
        chosenEdge = e;
        chosenReason = 'GTIN_EXACT';
        break;
      }
      if (e.edge_kind === 'LEARNED_EMBEDDING_BRIDGE') {
        chosenEdge = e;
        chosenReason = 'LEARNED_BRIDGE';
        break;
      }

      const tgtNode = targetById.get(e.to_node_id);
      const tgtItem = tgtNode?.items.find(it => it.lp === e.to_item_lp);
      if (tgtItem) {
        const nameScore = scoreTextMatchForLookup(
          invItem.raw_from_paper.raw_name,
          tgtItem.raw_from_paper.raw_name
        );
        const exactNorm =
          normalizeSearchText(invItem.raw_from_paper.raw_name) ===
          normalizeSearchText(tgtItem.raw_from_paper.raw_name);
        if (exactNorm || (nameScore.tokenOverlapRatio >= 0.85 && e.math_facts.qty_matches)) {
          chosenEdge = e;
          chosenReason = 'EXACT_WZ_REF_AND_NAME';
          break;
        }
      }
    }

    if (chosenEdge && chosenReason && chosenEdge.to_item_lp != null) {
      const key = `${chosenEdge.to_node_id}#${chosenEdge.to_item_lp}`;
      const prevRem = remainingTargetQty.get(key) ?? 0;
      remainingTargetQty.set(
        key,
        Math.max(0, DeterministicMathEngine.roundUnits(prevRem - invItem.raw_from_paper.quantity))
      );

      deterministicLinks.push({
        invoice_item_lp: invItem.lp,
        target_node_id: chosenEdge.to_node_id,
        target_item_lp: chosenEdge.to_item_lp,
        allocated_qty: invItem.raw_from_paper.quantity,
        allocated_net: invItem.raw_from_paper.total_net || 0,
        track: 'RAW',
        match_reason: chosenReason,
        explanation_pl:
          chosenReason === 'GTIN_EXACT'
            ? 'Zgodny kod GTIN/EAN (Warstwa 0 zł).'
            : chosenReason === 'LEARNED_BRIDGE'
            ? 'Zatwierdzony wcześniej trwały mostek nazewniczy (Warstwa 0 zł).'
            : 'Dokładna zgodność nazwy, ilości i ceny (FV <= WZ).',
      });
      matchedLps.add(invItem.lp);
      if (typeof chosenEdge.math_facts.implied_discount_pct === 'number') {
        matchedDiscounts.push(chosenEdge.math_facts.implied_discount_pct);
      }
    }
  }

  // Wylicz medianę rabatu z już spiętych pozycji (np. 9/10 pozycji ma -10%)
  let medianMatchedDiscountPct: number | null = null;
  if (matchedDiscounts.length > 0) {
    const sorted = [...matchedDiscounts].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    medianMatchedDiscountPct =
      sorted.length % 2 === 1
        ? sorted[mid]
        : DeterministicMathEngine.roundPct((sorted[mid - 1] + sorted[mid]) / 2);
  }

  const unmatchedInvoiceLps = invItems.filter(it => !matchedLps.has(it.lp)).map(it => it.lp);
  const openGapNetPln = DeterministicMathEngine.roundCurrency(
    invItems
      .filter(it => !matchedLps.has(it.lp))
      .reduce((acc, it) => acc + (it.raw_from_paper.total_net || 0), 0)
  );

  // Krok C: Zbierz kandydatów do procesu eliminacji (np. została 1 luka FV i 1 luka WZ o tej samej ilości, wymiarze i rabacie -10%)
  const eliminationCandidates: PreReconcilerReport['eliminationCandidates'] = [];
  for (const lp of unmatchedInvoiceLps) {
    const invItem = invItems.find(it => it.lp === lp);
    if (!invItem) continue;

    const candEdges = edges
      .filter(
        e =>
          (e.from_item_lp === lp || e.edge_kind === 'CONTRACT_SCOPE_AND_AMOUNT') &&
          !e.math_facts.is_price_increase
      )
      .sort((a, b) => b.strength_score - a.strength_score)
      .slice(0, 5);

    for (const e of candEdges) {
      const tgtNode = targetById.get(e.to_node_id);
      if (!tgtNode) continue;

      if (tgtNode.accounting_group === 'CONTRACT_AGREEMENT') {
        const terms = tgtNode.spatial_and_situational_map?.contract_terms;
        eliminationCandidates.push({
          invoiceLp: lp,
          invoiceName: invItem.raw_from_paper.raw_name,
          invoiceQty: invItem.raw_from_paper.quantity,
          invoicePriceNet: invItem.raw_from_paper.unit_price_net,
          targetNodeId: tgtNode.node_id,
          targetDocNumber: tgtNode.parties_and_site_context?.document_number || 'Umowa',
          targetItemLp: null,
          targetName: terms?.scope_description || tgtNode.accounting_classification.raw_document_title || 'Umowa',
          targetRemainingQty: 1,
          targetPriceNet: terms?.agreed_total_net ?? tgtNode.financial_and_threads_summary?.open_unbilled_net ?? null,
          impliedDiscountPct: e.math_facts.implied_discount_pct,
          edgeKind: e.edge_kind,
          vectorCosine: e.math_facts.vector_cosine ?? null,
          matchesConsistentDiscount: true,
        });
        continue;
      }

      if (e.to_item_lp == null) continue;
      const rem = remainingTargetQty.get(`${e.to_node_id}#${e.to_item_lp}`) ?? 0;
      if (rem <= 0.001) continue;
      const tgtItem = tgtNode.items.find(it => it.lp === e.to_item_lp);
      if (!tgtItem) continue;

      const matchesConsistentDiscount =
        medianMatchedDiscountPct !== null &&
        typeof e.math_facts.implied_discount_pct === 'number' &&
        Math.abs(e.math_facts.implied_discount_pct - medianMatchedDiscountPct) <= 2.5;

      eliminationCandidates.push({
        invoiceLp: lp,
        invoiceName: invItem.raw_from_paper.raw_name,
        invoiceQty: invItem.raw_from_paper.quantity,
        invoicePriceNet: invItem.raw_from_paper.unit_price_net,
        targetNodeId: tgtNode.node_id,
        targetDocNumber: tgtNode.parties_and_site_context?.document_number || tgtNode.node_id,
        targetItemLp: tgtItem.lp,
        targetName: tgtItem.raw_from_paper.raw_name,
        targetRemainingQty: rem,
        targetPriceNet: tgtItem.raw_from_paper.unit_price_net,
        impliedDiscountPct: e.math_facts.implied_discount_pct,
        edgeKind: e.edge_kind,
        vectorCosine: e.math_facts.vector_cosine ?? null,
        matchesConsistentDiscount,
      });
    }
  }

  const availableTargetSummary = twoRingTargets.map(t => ({
    nodeId: t.node_id,
    group: t.accounting_group,
    docNumber: t.parties_and_site_context?.document_number || null,
    siteName: t.parties_and_site_context?.site_resolution?.declared_site_name || null,
    openUnbilledNet: t.financial_and_threads_summary?.open_unbilled_net ?? null,
    openItemsCount: (t.items || []).filter(
      it => (remainingTargetQty.get(`${t.node_id}#${it.lp}`) ?? 0) > 0.001
    ).length,
  }));

  return {
    deterministicLinks,
    unmatchedInvoiceLps,
    medianMatchedDiscountPct,
    matchedRatio: `${matchedLps.size}/${invItems.length}`,
    openGapNetPln,
    eliminationCandidates,
    availableTargetSummary,
  };
}

/**
 * 2. Warstwa Flash/Firestore: `biuro-data-scout`
 * Pobiera z Firestore lekki podgraf z DWÓCH Pierścieni:
 * - Pierścień Budowy (`resolved_site_id === siteId`), ORAZ
 * - Pierścień Kontrahenta (wszystkie otwarte WZ, Rezerwacje i Umowy dla podanych NIP-ów,
 *   nawet jeśli dokument np. Umowa firmy Ryszard nie ma wpisanego `resolved_site_id`!).
 */
export async function runBiuroDataScoutWorker(params: {
  siteId?: string | null;
  vendorNips: string[];
  categoryFilter?: string | null;
  textOrDimQuery?: string | null;
  queryEmbedding?: number[] | null;
}): Promise<{
  siteRingNodes: BiuroGraphNode[];
  vendorRingNodes: BiuroGraphNode[];
  combinedNodes: BiuroGraphNode[];
}> {
  const cleanNips = Array.from(
    new Set((params.vendorNips || []).map(n => n.replace(/\D/g, '')).filter(n => n.length === 10))
  ).slice(0, 10);

  const siteRingNodes: BiuroGraphNode[] = [];
  const vendorRingNodes: BiuroGraphNode[] = [];
  const seen = new Map<string, BiuroGraphNode>();

  const isTargetNode = (n: BiuroGraphNode) =>
    (n.accounting_group === 'WZ_DELIVERY' ||
      n.accounting_group === 'RESERVATION_PRE_DOC' ||
      n.accounting_group === 'CONTRACT_AGREEMENT') &&
    n.billing_status !== 'FULLY_BILLED';

  try {
    const { adminDb } = await import('@/lib/firebase/admin');
    if (params.siteId) {
      const siteSnap = await adminDb
        .collection(NODES_COLLECTION)
        .where('resolved_site_id', '==', params.siteId)
        .limit(120)
        .get();
      for (const doc of siteSnap.docs) {
        const node = doc.data() as BiuroGraphNode;
        if (isTargetNode(node)) {
          siteRingNodes.push(node);
          seen.set(node.node_id, node);
        }
      }
    }

    for (const nip of cleanNips) {
      const vendorSnap = await adminDb
        .collection(NODES_COLLECTION)
        .where('vendor_nip', '==', nip)
        .limit(120)
        .get();
      for (const doc of vendorSnap.docs) {
        const node = doc.data() as BiuroGraphNode;
        if (isTargetNode(node)) {
          vendorRingNodes.push(node);
          seen.set(node.node_id, node);
        }
      }
    }
  } catch (err) {
    console.warn('[biuro-data-scout] Błąd odczytu podgrafu z Firestore:', err);
  }

  let combinedNodes = Array.from(seen.values());

  // Opcjonalne zawężenie przez Zwiadowcę (kategoria, tekst/wymiar lub wektor 256d)
  if (params.categoryFilter) {
    const catLower = params.categoryFilter.toLowerCase();
    const filtered = combinedNodes.filter(
      n =>
        n.accounting_group === 'CONTRACT_AGREEMENT' ||
        (n.detected_categories || []).some(c => c.toLowerCase().includes(catLower))
    );
    if (filtered.length > 0) combinedNodes = filtered;
  }

  if (params.textOrDimQuery && params.textOrDimQuery.trim()) {
    const qNorm = normalizeSearchText(params.textOrDimQuery);
    combinedNodes.sort((a, b) => {
      const scoreA = Math.max(
        ...a.items.map(it => scoreTextMatchForLookup(qNorm, it.raw_from_paper.raw_name).tokenOverlapRatio),
        a.spatial_and_situational_map?.contract_terms?.scope_description
          ? scoreTextMatchForLookup(qNorm, a.spatial_and_situational_map.contract_terms.scope_description).tokenOverlapRatio
          : 0
      );
      const scoreB = Math.max(
        ...b.items.map(it => scoreTextMatchForLookup(qNorm, it.raw_from_paper.raw_name).tokenOverlapRatio),
        b.spatial_and_situational_map?.contract_terms?.scope_description
          ? scoreTextMatchForLookup(qNorm, b.spatial_and_situational_map.contract_terms.scope_description).tokenOverlapRatio
          : 0
      );
      return scoreB - scoreA;
    });
  } else if (params.queryEmbedding && params.queryEmbedding.length > 0) {
    combinedNodes.sort((a, b) => {
      const simA = Math.max(
        cosineSimilarity(params.queryEmbedding, a.spatial_and_situational_map?.doc_summary_embedding_256d),
        ...a.items.map(it => cosineSimilarity(params.queryEmbedding, it.semantic_and_context?.embedding_256d))
      );
      const simB = Math.max(
        cosineSimilarity(params.queryEmbedding, b.spatial_and_situational_map?.doc_summary_embedding_256d),
        ...b.items.map(it => cosineSimilarity(params.queryEmbedding, it.semantic_and_context?.embedding_256d))
      );
      return simB - simA;
    });
  }

  return { siteRingNodes, vendorRingNodes, combinedNodes };
}

export interface GraphInspectorFindings {
  openContracts: Array<{
    nodeId: string;
    docNumber: string | null;
    scopeDescription: string;
    agreedTotalNet: number | null;
    remainingLimitNet: number | null;
    siteName: string | null;
  }>;
  openReservations: Array<{
    nodeId: string;
    docNumber: string | null;
    rawTitle: string | null;
    openUnbilledNet: number | null;
    siteName: string | null;
  }>;
  outsideTableObservations: Array<{
    nodeId: string;
    docNumber: string | null;
    kind: string;
    rawText: string;
    meaningPl: string;
  }>;
  siteConflicts: Array<{
    nodeId: string;
    docNumber: string | null;
    declaredSite: string | null;
    printedSiteHint: string | null;
  }>;
}

/**
 * 3. Warstwa Flash/Graf: `biuro-graph-inspector`
 * Bada Umowy/Zlecenia (np. Firma Ryszard), Rezerwacje (RO-WZ), zapisy spoza tabeli (transport/palety)
 * oraz ewentualne konflikty budowy (wybór kierownika vs napis na kartce).
 */
export async function runBiuroGraphInspectorWorker(params: {
  invoiceNode?: BiuroGraphNode | null;
  candidateNodes: BiuroGraphNode[];
}): Promise<GraphInspectorFindings> {
  const allNodes = [
    ...(params.invoiceNode ? [params.invoiceNode] : []),
    ...params.candidateNodes,
  ];

  const openContracts: GraphInspectorFindings['openContracts'] = [];
  const openReservations: GraphInspectorFindings['openReservations'] = [];
  const outsideTableObservations: GraphInspectorFindings['outsideTableObservations'] = [];
  const siteConflicts: GraphInspectorFindings['siteConflicts'] = [];

  for (const n of allNodes) {
    const docNo = n.parties_and_site_context?.document_number || null;
    const siteName = n.parties_and_site_context?.site_resolution?.declared_site_name || null;

    if (n.accounting_group === 'CONTRACT_AGREEMENT') {
      const terms = n.spatial_and_situational_map?.contract_terms;
      const limit = terms?.agreed_total_net ?? n.financial_and_threads_summary?.printed_total_net ?? null;
      const used = terms?.used_net_amount || 0;
      openContracts.push({
        nodeId: n.node_id,
        docNumber: docNo,
        scopeDescription: terms?.scope_description || n.accounting_classification.raw_document_title || 'Umowa',
        agreedTotalNet: limit,
        remainingLimitNet: limit !== null ? DeterministicMathEngine.roundCurrency(limit - used) : null,
        siteName,
      });
    }

    if (n.accounting_group === 'RESERVATION_PRE_DOC') {
      openReservations.push({
        nodeId: n.node_id,
        docNumber: docNo,
        rawTitle: n.accounting_classification.raw_document_title || null,
        openUnbilledNet: n.financial_and_threads_summary?.open_unbilled_net ?? null,
        siteName,
      });
    }

    for (const obs of n.spatial_and_situational_map?.outside_table_observations || []) {
      outsideTableObservations.push({
        nodeId: n.node_id,
        docNumber: docNo,
        kind: obs.kind,
        rawText: obs.raw_text,
        meaningPl: obs.situational_meaning_pl,
      });
    }

    if (n.parties_and_site_context?.site_resolution?.has_site_conflict) {
      siteConflicts.push({
        nodeId: n.node_id,
        docNumber: docNo,
        declaredSite: siteName,
        printedSiteHint: n.parties_and_site_context.site_resolution.printed_site_hint_on_paper,
      });
    }
  }

  return {
    openContracts,
    openReservations,
    outsideTableObservations,
    siteConflicts,
  };
}

/**
 * 4. Warstwa Flash + Google Search: `biuro-web-verifier`
 * Rozszyfrowuje w Google Search nieznaną nazwę handlową (np. "Diva 10x100"),
 * ZAWSZE z pełnym kontekstem Wiersza 0 i sąsiednich pozycji z tej samej faktury.
 */
export async function runBiuroWebVerifierWorker(params: {
  productName: string;
  row0Headers?: string[] | null;
  neighborItems?: string[];
  expectedDimensions?: string | null;
}): Promise<{
  decodedProductType: string;
  matchesCategory: string | null;
  proofSummaryPl: string;
}> {
  const row0Text =
    params.row0Headers && params.row0Headers.length > 0
      ? `Kolumny faktury (Wiersz 0): ${params.row0Headers.join(' | ')}.`
      : '';
  const neighborsText =
    params.neighborItems && params.neighborItems.length > 0
      ? `Sąsiednie pozycje na tej samej fakturze: ${params.neighborItems.slice(0, 6).join('; ')}.`
      : '';
  const dimText = params.expectedDimensions ? `Oczekiwany wymiar: ${params.expectedDimensions}.` : '';

  const prompt = `Sprawdź w Google Search polską branżową nazwę produktu budowlanego: "${params.productName}".
Kontekst z dokumentu: ${row0Text} ${neighborsText} ${dimText}
Odpowiedz krótko po polsku (2-3 zdania): jaki to dokładnie wyrób budowlany (np. kołek rozporowy, wkręt, zaprawa, paca), jakie ma wymiary i pakowanie, aby zweryfikować czy odpowiada pozycji z WZ.`;

  try {
    const ai = getVertexAiClient();
    const res = await generateContentWithRetry(
      ai,
      {
        model: AI_MODELS.VISION_PRIMARY,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          temperature: 0.1,
          tools: [{ googleSearch: {} }],
        },
      },
      {
        label: `BiuroWebVerifier:${params.productName.slice(0, 30)}`,
        fallbackModels: [AI_MODELS.VISION_FALLBACK],
      }
    );
    const text = (res.text || '').trim();
    const lower = text.toLowerCase();
    let cat: string | null = null;
    if (/ko[łl]ek|dybel|kotw/i.test(lower)) cat = 'kolek_rozporowy';
    else if (/wkr[ęe]t|[śs]rub/i.test(lower)) cat = 'wkret';
    else if (/pac[ay]/i.test(lower)) cat = 'paca';
    else if (/zapraw|klej/i.test(lower)) cat = 'zaprawa';

    return {
      decodedProductType: text || `Nie udało się jednoznacznie rozszyfrować "${params.productName}".`,
      matchesCategory: cat,
      proofSummaryPl: text || `Brak wyników Google Search dla "${params.productName}".`,
    };
  } catch (err) {
    return {
      decodedProductType: `Błąd zapytania Google Search dla "${params.productName}".`,
      matchesCategory: null,
      proofSummaryPl: err instanceof Error ? err.message : 'Błąd połączenia z Google Search.',
    };
  }
}
