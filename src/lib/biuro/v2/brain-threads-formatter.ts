// src/lib/biuro/v2/brain-threads-formatter.ts
//
// Czysta (bezpośrednio testowalna bez Firestore) transformacja wyliczonych nitek
// Grafu Wiedzy (`biuro_graph_edges`) w zwięzłą, czytelną mapę powiązań dla Mózgu V2,
// aby Mózg na starcie widział dokładnie CO z CZYM się wiąże i PO JAKIM SYGNALE,
// zanim ułoży własny plan (i zanim zdecyduje, czy warto sięgnąć do skanu konkretnej WZ/FV).

import type { BiuroGraphEdge, BiuroGraphNode } from '@/types/biuro/knowledgeGraph.types';

export interface BrainPromptThreadItem {
  invoice_item_lp: number | null;
  invoice_item_name: string | null;
  target_node_id: string;
  target_doc_number: string | null;
  target_group: BiuroGraphNode['accounting_group'] | null;
  target_site_name: string | null;
  target_item_lp: number | null;
  target_item_name: string | null;
  edge_kind: BiuroGraphEdge['edge_kind'];
  strength_score: number;
  matched_signals: string[];
  implied_discount_pct: number | null;
  is_price_increase: boolean;
  reason_pl: string;
}

export function formatGraphThreadsForBrainPrompt(params: {
  invoiceNode: BiuroGraphNode;
  targetNodes: BiuroGraphNode[];
  edges: BiuroGraphEdge[];
  maxThreads?: number;
}): BrainPromptThreadItem[] {
  const { invoiceNode, targetNodes, edges, maxThreads = 60 } = params;
  const targetById = new Map(targetNodes.map(t => [t.node_id, t]));
  const invItemByLp = new Map((invoiceNode.items || []).map(i => [i.lp, i]));

  return [...edges]
    .sort((a, b) => b.strength_score - a.strength_score)
    .slice(0, maxThreads)
    .map(edge => {
      const tgt = targetById.get(edge.to_node_id);
      const invItem = edge.from_item_lp != null ? invItemByLp.get(edge.from_item_lp) : undefined;
      const tgtItem =
        tgt && edge.to_item_lp != null
          ? (tgt.items || []).find(i => i.lp === edge.to_item_lp)
          : undefined;

      const signals: string[] = [];
      if (edge.edge_kind === 'GTIN_EXACT_MATCH') signals.push('GTIN_EXACT');
      if (edge.edge_kind === 'LEARNED_EMBEDDING_BRIDGE') signals.push('LEARNED_BRIDGE');
      if (edge.edge_kind === 'EXACT_WZ_OR_DOC_REF') signals.push('EXPLICIT_WZ_REF');
      if (edge.edge_kind === 'QTY_DIM_DISCOUNT_MATCH') signals.push('QTY_DIM_DISCOUNT');
      if (edge.edge_kind === 'CONTRACT_SCOPE_AND_AMOUNT') signals.push('CONTRACT_SCOPE');
      if (edge.math_facts.dimension_matches) signals.push('DIMENSIONS_MATCH');
      if (edge.math_facts.qty_matches) signals.push('QTY_MATCH');
      if (typeof edge.math_facts.vector_cosine === 'number') {
        signals.push(`VECTOR_COSINE_${edge.math_facts.vector_cosine.toFixed(2)}`);
      }
      if (typeof edge.math_facts.implied_discount_pct === 'number') {
        signals.push(`DISCOUNT_${edge.math_facts.implied_discount_pct}%`);
      }
      if (edge.math_facts.is_price_increase) {
        signals.push('PRICE_INCREASE_BLOCKED');
      }

      return {
        invoice_item_lp: edge.from_item_lp ?? null,
        invoice_item_name: invItem?.raw_from_paper?.raw_name || null,
        target_node_id: edge.to_node_id,
        target_doc_number: tgt?.parties_and_site_context?.document_number || null,
        target_group: tgt?.accounting_group || null,
        target_site_name: tgt?.parties_and_site_context?.site_resolution?.declared_site_name || null,
        target_item_lp: edge.to_item_lp ?? null,
        target_item_name: tgtItem?.raw_from_paper?.raw_name || null,
        edge_kind: edge.edge_kind,
        strength_score: edge.strength_score,
        matched_signals: signals,
        implied_discount_pct: edge.math_facts.implied_discount_pct ?? null,
        is_price_increase: Boolean(edge.math_facts.is_price_increase),
        reason_pl: signals.length > 0 ? signals.join(' + ') : edge.edge_kind,
      };
    });
}
