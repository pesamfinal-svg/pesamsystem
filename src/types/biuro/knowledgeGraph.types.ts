// src/types/biuro/knowledgeGraph.types.ts
//
// Kompletne kontrakty TypeScript/JSON dla Trybu Alternatywnego V2:
// - 6-gałęziowe drzewo dokumentu `BiuroGraphNode` (`biuro_graph_nodes/{nodeId}`)
// - Deterministyczne nitki `BiuroGraphEdge` (`biuro_graph_edges/{edgeId}`)
// - Kolejka paczkowa 2. Toku `EnrichmentQueueRecord` (`biuro_enrichment_queue/{id}`)
// - Słownik aliasów budów per NIP `VendorSiteAliasRecord` (`biuro_vendor_site_aliases/{id}`)
// - Trwałe mostki między sprzecznymi embeddingami `VendorEmbeddingBridge` (`biuro_embedding_bridges/{id}`)
// - Kontrakty API V2 (`/api/biuro/v2/*`) oraz Cebuli A2A.

import type { DocumentPaymentSignals } from './canonicalDocument';

export type AccountingGroupV2 =
  | 'WZ_DELIVERY'
  | 'RESERVATION_PRE_DOC'
  | 'CONTRACT_AGREEMENT'
  | 'FINAL_INVOICE_FOR_WZ'
  | 'DIRECT_INVOICE_NO_WZ'
  | 'PAPER_INVOICE_FROM_FIELD'
  | 'FISCAL_RECEIPT';

export interface AccountingClassificationChoice {
  group: AccountingGroupV2;
  button_label_pl: string;
}

export interface AccountingClassificationVerdict {
  group: AccountingGroupV2;
  is_paper_from_field: boolean;
  certainty: 'CERTAIN' | 'EITHER_OR_ASK_MONIKA';
  /** Wypełniane wyłącznie dla EITHER_OR_ASK_MONIKA (dokładnie 2 opcje zamiast 4) */
  either_or_choices?: AccountingClassificationChoice[];
  evidence_summary_pl: string;
}

export type EnrichmentSourceCollection =
  | 'reconciled_deliveries'
  | 'reconciled_invoices'
  | 'biuro_recovery_queue'
  | 'biuro_contracts'
  | 'driver_notes';

/** Kolekcja Firestore: `biuro_enrichment_queue/{id}` */
export interface EnrichmentQueueRecord {
  id: string;
  source_collection: EnrichmentSourceCollection;
  source_doc_id: string;
  document_number: string | null;
  vendor_nip: string | null;
  vendor_name: string | null;
  declared_site_id: string | null;
  printed_site_hint: string | null;
  storage_path: string | null;
  mime_type: string | null;
  driver_clicked_mode?: string | null;
  status: 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED';
  created_at: string;
  processed_at?: string | null;
  error_message?: string | null;
}

export interface DeepContractTerms {
  scope_description: string;
  agreed_total_net: number | null;
  agreed_unit_price_net?: number | null;
  agreed_quantity?: number | null;
  agreed_unit?: string | null;
  period_or_deadline?: string | null;
  used_net_amount: number;
}

export interface GraphDiscoveredSection {
  section_index: number;
  visual_region_on_document: string;
  raw_verbatim_content: string;
  contextual_meaning_and_accounting_role: string;
}

export interface GraphOutsideObservation {
  kind:
    | 'TRANSPORT_OR_DELIVERY_FEE'
    | 'RETURNABLE_PACKAGING_NOTE'
    | 'CONTRACT_OR_ORDER_REFERENCE'
    | 'HANDWRITTEN_NOTE'
    | 'DISCOUNT_OR_REBATE_NOTE'
    | 'OTHER';
  raw_text: string;
  situational_meaning_pl: string;
}

export interface GraphNodeItemAllocation {
  invoice_doc_id: string;
  invoice_number: string;
  allocated_qty: number;
  track: 'RAW' | 'NORMALIZED';
  allocated_at: string;
}

export interface GraphNodeItem {
  lp: number;
  raw_from_paper: {
    raw_name: string;
    vendor_item_code?: string | null;
    gtin?: string | null;
    gtin_checksum_valid?: boolean | null;
    pkwiu?: string | null;
    quantity: number;
    unit: string;
    unit_price_net: number | null;
    total_net: number | null;
    unit_price_gross?: number | null;
    total_gross?: number | null;
    vat_amount?: number | null;
    vat_rate?: number | null;
    /** Mapa: dokładna nazwa kolumny z Wiersza 0 -> surowa wartość z papieru */
    column_values_with_legend?: Record<string, string | number | null> | null;
  };
  normalized_pesam: {
    standard_name: string;
    quantity: number;
    unit: string;
    unit_price_net: number | null;
    total_net: number | null;
    conversion_formula: string;
  };
  semantic_and_context: {
    contextual_meaning_pl: string | null;
    category: string | null;
    brand_or_model: string | null;
    dimensions_normalized: string | null;
    pack_qty: number | null;
    pack_unit: string | null;
    embedding_256d?: number[];
  };
  zero_cost_math_audit: {
    row_math_ok: boolean;
    formula_checked: string | null;
    blind_reocr_repaired: boolean;
    repair_note?: string | null;
  };
  billing_allocation_state: {
    billed_raw_qty: number;
    remaining_raw_qty: number;
    remaining_norm_qty: number;
    invoice_allocations: GraphNodeItemAllocation[];
  };
}

/**
 * Kolekcja Firestore: `biuro_graph_nodes/{nodeId}`
 * 6-gałęziowe drzewo dokumentu (WZ, Rezerwacja, Umowa, Faktura, Paragon).
 */
export interface BiuroGraphNode {
  node_id: string;
  schema_version: '2.0';
  enrichment_status: 'FAST_PASS_ONLY' | 'ENRICHED_V2';
  updated_at: string;

  // Płaskie klucze indeksowe pod szybkie zapytania Firestore (.where)
  vendor_nip: string | null;
  resolved_site_id: string | null;
  accounting_group: AccountingGroupV2;
  billing_status: 'OPEN' | 'PARTIALLY_BILLED' | 'FULLY_BILLED' | 'NOT_APPLICABLE';
  detected_categories: string[];

  /** Gałąź 1: Pochodzenie dokumentu, wybór kafelka kierownika i pliki */
  origin_and_file: {
    source_collection: EnrichmentSourceCollection;
    source_doc_id: string;
    source_origin: 'DRIVER_APP' | 'BIURO_UPLOAD' | 'KSEF_STREAM';
    submitted_by_uid?: string | null;
    submitted_by_name?: string | null;
    driver_clicked_tile?: string | null;
    driver_voice_or_note?: string | null;
    files: {
      preview_storage_path: string | null;
      hd_google_drive_file_id?: string | null;
      mime_type: string | null;
      page_count?: number;
    };
  };

  /** Gałąź 2: Grupa księgowa (Autoklasyfikator V2) i sygnały płatności z kartki */
  accounting_classification: AccountingClassificationVerdict & {
    raw_document_title: string | null;
    delivery_nature?: 'STANDARD_RELEASE' | 'PRE_INVOICE_RESERVATION_OR_ORDER' | null;
    asked_monika: boolean;
    payment_signals: DocumentPaymentSignals;
  };

  /** Gałąź 3: Podmioty, reguła Moniki dla kontrahenta oraz Budowa (wybór z listy ORAZ druk z kartki) */
  parties_and_site_context: {
    document_number: string | null;
    document_number_tokens: string[];
    issue_date: string | null;
    referenced_wz_numbers: string[];
    vendor: {
      nip: string | null;
      nip_checksum_valid: boolean;
      ocr_raw_name: string | null;
      canonical_name: string | null;
      monika_rule_mode?: 'REQUIRE_WZ_REF' | 'AGGREGATE_WZ_NO_REF' | 'DIRECT_NO_WZ' | 'SUBCONTRACTOR_SERVICE' | null;
      monika_rule_summary?: string | null;
    };
    buyer: {
      nip: string | null;
      name: string | null;
    };
    site_resolution: {
      declared_site_id: string | null;
      declared_site_name: string | null;
      declared_by_role: 'MANAGER_APP_PICKER' | 'MONIKA_BIURO' | 'ALIAS_AUTO' | 'NONE';
      printed_site_hint_on_paper: string | null;
      handwritten_site_note?: string | null;
      has_site_conflict: boolean;
      learned_vendor_alias_recorded?: {
        vendor_nip: string;
        phrases_linked_to_site: string[];
        target_site_id: string;
      } | null;
    };
  };

  /** Gałąź 4: Swobodna Mapa Przestrzenna, zmetadanowane sekcje 2-kolumnowe, Wiersz 0, fakty spoza wykazu i warunki Umów */
  spatial_and_situational_map: {
    spatial_map_summary: string;
    discovered_sections?: GraphDiscoveredSection[];
    table_header_row0: string[] | null;
    outside_table_observations: GraphOutsideObservation[];
    contract_terms: DeepContractTerms | null;
    doc_summary_embedding_256d?: number[];
  };

  /** Gałąź 5: Pozycje dokumentu */
  items: GraphNodeItem[];

  /** Gałąź 6: Podsumowanie kwotowe, otwarte saldo i skrót powiązanych nitek */
  financial_and_threads_summary: {
    currency: 'PLN' | 'EUR';
    calculated_total_net: number | null;
    printed_total_net: number | null;
    open_unbilled_net: number | null;
    billing_status: 'OPEN' | 'PARTIALLY_BILLED' | 'FULLY_BILLED' | 'NOT_APPLICABLE';
    manager_signature_status?: 'SIGNED_ON_UPLOAD' | 'UNSIGNED' | 'DISPUTED';
    linked_threads_preview: {
      driver_note_id?: string | null;
      known_vendor_bridges_applicable: string[];
    };
  };
}

export type GraphEdgeKind =
  | 'EXACT_WZ_OR_DOC_REF'
  | 'GTIN_EXACT_MATCH'
  | 'LEARNED_EMBEDDING_BRIDGE'
  | 'QTY_DIM_DISCOUNT_MATCH'
  | 'CONTRACT_SCOPE_AND_AMOUNT'
  | 'VECTOR_SIMILARITY_CANDIDATE';

/** Kolekcja Firestore: `biuro_graph_edges/{edgeId}` */
export interface BiuroGraphEdge {
  edge_id: string;
  from_node_id: string;
  from_item_lp?: number | null;
  to_node_id: string;
  to_item_lp?: number | null;
  vendor_nip: string | null;
  site_id: string | null;
  edge_kind: GraphEdgeKind;
  strength_score: number;
  math_facts: {
    qty_matches: boolean;
    dimension_matches: boolean;
    implied_discount_pct: number | null;
    is_price_increase: boolean;
    vector_cosine?: number | null;
  };
  updated_at: string;
}

/** Kolekcja Firestore: `biuro_vendor_site_aliases/{vendorNip}__{canonicalPhrase}` */
export interface VendorSiteAliasRecord {
  id: string;
  vendor_nip: string;
  vendor_name?: string | null;
  raw_vendor_phrase: string;
  canonical_phrase: string;
  target_site_id: string;
  target_site_name: string;
  source: 'LEARNED_FROM_DRIVER_WZ' | 'CONFIRMED_BY_MONIKA_ON_INVOICE';
  confirmed_by_biuro: boolean;
  evidence_wz_numbers: string[];
  usage_count: number;
  updated_at: string;
}

/** Kolekcja Firestore: `biuro_embedding_bridges/{bridgeId}` */
export interface VendorEmbeddingBridge {
  id: string;
  vendor_nip: string;
  invoice_raw_name: string;
  invoice_clean_key: string;
  invoice_embedding_256d?: number[];
  target_raw_name: string;
  target_clean_key: string;
  target_embedding_256d?: number[];
  bridge_kind: 'MATERIAL_ITEM_ALIAS' | 'SERVICE_TO_CONTRACT';
  web_search_proof?: string | null;
  approved_by: 'MONIKA_ONE_CLICK' | 'AUTO_GOOGLE_VERIFIED';
  usage_count: number;
  created_at: string;
  updated_at: string;
}

export interface ProposedItemOrContractLink {
  invoice_item_lp: number;
  target_node_id: string;
  target_item_lp?: number | null; // null gdy łączymy z całą Umową (CONTRACT_AGREEMENT)
  allocated_qty: number;
  allocated_net: number;
  track: 'RAW' | 'NORMALIZED' | 'CONTRACT';
  match_reason:
    | 'GTIN_EXACT'
    | 'LEARNED_BRIDGE'
    | 'EXACT_WZ_REF_AND_NAME'
    | 'ELIMINATION_AND_MATH'
    | 'WEB_VERIFIED_SEMANTIC'
    | 'CONTRACT_SCOPE_MATCH';
  web_search_proof?: string | null;
  explanation_pl?: string;
}

export interface ProposedBridgeRecord {
  vendorNip: string;
  invoiceDocId: string;
  invoiceNodeId: string;
  invoiceItemLp: number;
  invoiceRawName: string;
  targetNodeId: string;
  targetDocId: string;
  targetItemLp: number | null;
  targetRawName: string;
  allocatedQty: number;
  allocatedNet: number;
  track: 'RAW' | 'NORMALIZED' | 'CONTRACT';
  bridgeKind: 'MATERIAL_ITEM_ALIAS' | 'SERVICE_TO_CONTRACT';
  webSearchProof?: string | null;
}

export interface UnconfirmedInvoiceSiteAliasItem {
  invoiceId: string;
  invoiceNumber: string;
  vendorNip: string;
  vendorName: string;
  printedInvoiceSitePhrase: string;
  suggestedSiteId: string | null;
  suggestedSiteName: string | null;
  suggestionEvidence: string;
}

export interface V2InvoiceSettlementResult {
  invoiceId: string;
  invoiceNumber: string;
  invoiceNodeId: string;
  status: 'AUTO_CLOSED_GREEN' | 'NEEDS_ONE_CLICK_MESSENGER' | 'BLOCKED_PRICE_INCREASE' | 'OPEN_UNMATCHED';
  brainModelUsed: string | null;
  escalatedToCarbon: boolean;
  criticApproved: boolean;
  criticErrors: string[];
  humanExplanationPl: string;
  proposedLinks: ProposedItemOrContractLink[];
  proposedBridges: ProposedBridgeRecord[];
  delegatedToolsLog?: string[];
}

export interface SettleSiteV2Response {
  success: boolean;
  step: 'NEEDS_FINAL_INVOICE_SITE_ALIAS_CONFIRMATION' | 'SETTLEMENT_COMPLETED';
  enrichedBeforeRunCount?: number;
  unconfirmedInvoiceSiteAliases?: UnconfirmedInvoiceSiteAliasItem[];
  autoClosedGreenInvoices?: V2InvoiceSettlementResult[];
  needsOneClickMessengerInvoices?: V2InvoiceSettlementResult[];
  blockedPriceIncreaseInvoices?: V2InvoiceSettlementResult[];
  openUnmatchedInvoices?: V2InvoiceSettlementResult[];
  error?: string;
}

export interface OnOpenMessageV2Response {
  success: boolean;
  nodeId: string | null;
  enrichmentPerformedNow: boolean;
  classification: AccountingClassificationVerdict | null;
  candidateEdgesCount: number;
  pendingMonikaBridgeExplanationPl?: string | null;
  pendingBridgeProposals?: ProposedBridgeRecord[];
  nodePreview?: BiuroGraphNode | null;
  error?: string;
}
