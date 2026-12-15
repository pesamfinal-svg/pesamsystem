// src/types/biuro/reconciledDelivery.types.ts
//
// Zunifikowany Kontrakt Wyjściowy Modułu 2 (Reconciled Delivery Contract)
// Zapisywany w kolekcji Firestore `reconciled_deliveries/{reconciliation_id}`
// Zgodny ze specyfikacją biuro-ai.md §5

import { PesamAccountingUnit } from './vendorCatalog.types';
import type { ItemSemanticProfile } from './canonicalDocument';

export type ReconciledStatus = 
  | 'AUTO_RECONCILED'
  | 'PENDING_HITL_VOICE'
  | 'PENDING_HITL_PRICE'
  | 'PENDING_HITL_LEARNING'
  | 'MANUALLY_APPROVED'
  | 'REJECTED';

export interface DriverAuditInfo {
  verification_method:
    | 'CHECKSUM_AND_ANCHOR'
    | 'DIRECT_ITEM_MATCH'
    | 'DRIVER_APP_PHOTO_CONFIRMED'
    | 'NONE';
  is_physically_confirmed: boolean;
  declared_line_count?: number;
  actual_line_count?: number;
  line_count_matched?: boolean;
  anchor_item?: string;
  anchor_quantity_matched?: boolean;
  driver_audio_ref?: string;
  driver_audio_text?: string;
  driver_note_comment?: string | null;
  driver_note_embedding?: number[];
  verdict_reason?: string;
  driver_name?: string;
}

export interface TorRawItem {
  name: string;
  ocr_raw_name?: string;
  name_embedding?: number[];
  embedding_version?: string;
  semantic_profile?: ItemSemanticProfile;
  quantity: number;
  unit: string;
  unit_price_net: number;
  total_net: number;
  vat_rate?: number;
}

export interface TorNormalizedItem {
  standard_name: string;
  name_embedding?: number[];
  quantity: number;
  unit: PesamAccountingUnit;
  unit_price_net: number;
  total_net: number;
}

export interface ItemConversionMetadata {
  multiplier: number;
  formula: string;
  source: 'VENDOR_PROFILE_CACHE' | 'AUTO_GEOMETRY_DISCOVERY' | 'MANUAL' | 'DEFAULT_1TO1';
  confidence?: number;
}

export interface InvoiceItemAllocation {
  invoice_number: string;
  quantity: number;
  match_track: 'RAW' | 'NORMALIZED';
  allocated_at: string;
}

export interface ReconciledItem {
  lp: number;
  canonical_id: string;
  raw: TorRawItem;
  normalized: TorNormalizedItem;
  conversion: ItemConversionMetadata;
  requires_hitl_approval?: boolean;
  hitl_note?: string;
  billed_quantity?: number;
  remaining_quantity?: number;
  billed_raw_qty?: number;
  billed_norm_qty?: number;
  invoice_allocations?: InvoiceItemAllocation[];
}

export interface FinancialSummary {
  total_net_wz: number;
  total_vat_wz: number;
  total_gross_wz: number;
  ksef_matched_invoice_no?: string | null;
  ksef_matched_invoice_nos?: string[];
  billing_status?: 'OPEN' | 'PARTIALLY_BILLED' | 'FULLY_BILLED';
  ksef_price_variance_pct?: number | null;
  budget_status: 'CHARGED_TO_SITE' | 'PENDING_MATCH' | 'DISCREPANCY_FLAGGED' | 'MANUALLY_OVERRIDDEN';
  ksef_match_track?: 'TOR_RAW' | 'TOR_NORMALIZED' | 'NONE';
}

export interface BiuroVerificationInfo {
  is_verified: boolean;
  verified_at?: string;
  verified_by?: string;
  verified_by_uid?: string | null;
}

export interface ManagerSignatureInfo {
  is_signed: boolean;
  signed_at?: string;
  signed_by?: string;
  signed_by_uid?: string | null;
}

export interface ManagerDisputeMessage {
  id: string;
  author_uid?: string | null;
  author_name: string;
  author_role: 'MANAGER' | 'BIURO';
  text: string;
  created_at: string;
}

export interface ManagerDisputeInfo {
  status: 'OPEN' | 'RESOLVED';
  opened_at: string;
  opened_by: string;
  opened_by_uid?: string | null;
  reason: string;
  resolved_at?: string | null;
  resolved_by?: string | null;
  messages: ManagerDisputeMessage[];
}

export interface ReconciledDelivery {
  reconciliation_id: string; // np. "REC-20261124-WZT963-001"
  metadata: {
    created_at: string; // ISO-8601
    status: ReconciledStatus;
    confidence_score: number;
    source_wz_id: string;
    ingest_id?: string;
    source_type?: string;
    document_category?: 'MATERIAL_PURCHASE' | 'SUBCONTRACTOR_SERVICE' | 'MIXED' | 'UNKNOWN';
    raw_document_title?: string | null;
    delivery_nature?: 'STANDARD_RELEASE' | 'PRE_INVOICE_RESERVATION_OR_ORDER';
    settled_as_invoice_wz_ref?: string | null;
    document_date?: string | null;
    processing_time_ms?: number;
    source_file?: {
      storage_path: string;
      file_name: string;
      mime_type: string;
      uploaded_at: string;
      expires_at: string; // uploaded_at + 60 dni (dla tymczasowego cache Storage)
      deleted_at?: string;
      drive_file_id?: string | null;
      drive_web_view_link?: string | null;
      hd_quality_status?: 'PREVIEW_2400' | 'ORIGINAL_HD';
      hd_requested?: boolean;
      submitted_by_uid?: string | null;
    };
  };
  parties: {
    vendor: {
      nip: string;
      name: string;
    };
    buyer: {
      nip: string;
      name: string;
    };
    target_site: string;
    target_site_id?: string | null;
    raw_site_hint?: string | null;
    site_match_status?: 'MATCHED' | 'AMBIGUOUS' | 'UNMATCHED';
    site_candidates?: Array<{ id: string; name: string; location?: string }>;
    site_resolution_source?: 'DOCUMENT' | 'DRIVER_VOICE_ANCHOR' | 'INVOICE_SETTLED' | 'MANUAL';
    site_match_confidence?: number; // 0–100
    site_match_method?: string;
    site_conflict?: {
      driver_site_id: string;
      driver_site_name: string;
      doc_site_id: string;
      doc_site_name: string;
      doc_raw_hint?: string | null;
    } | null;
  };
  biuro_verified?: BiuroVerificationInfo;
  manager_signature?: ManagerSignatureInfo;
  manager_dispute?: ManagerDisputeInfo | null;
  driver_audit: DriverAuditInfo;
  items: ReconciledItem[];
  financial_summary: FinancialSummary;
}

export interface KSeFMatchedDeliveryRef {
  reconciliation_id: string;
  wz_number: string;
  lp: number;
  quantity: number;
  unit_price_net: number;
  match_track: 'RAW' | 'NORMALIZED';
  site_id?: string | null;
  site_name?: string | null;
  allocated_invoice_net?: number;
}

export interface InvoiceSiteAllocation {
  site_id: string | null;
  site_name: string;
  allocated_net: number;
  allocated_wz_net: number;
  share_pct: number;
  wz_numbers: string[];
  reconciliation_ids: string[];
  items_count: number;
}

export interface TransportResolutionInfo {
  mode: 'MATCHED_ON_DELIVERY' | 'PROPORTIONAL_SPLIT' | 'ASSIGNED_TO_SITE' | 'STANDALONE_TRANSPORT_INVOICE';
  amount_net: number;
  target_site_id?: string | null;
  target_site_name?: string | null;
  needs_monika_choice?: boolean;
  explanation_pl: string;
}

export interface PairingSeriesStep {
  invoice_item_index: number;
  invoice_item_name: string;
  matched_deliveries: KSeFMatchedDeliveryRef[];
  semantic_explanation_pl: string;
  web_search_proof?: string | null;
  discount_pct?: number | null;
  is_reshuffled_from_step1?: boolean;
  is_price_increase?: boolean;
}

export interface PairingSeriesOption {
  id: string;
  label: string;
  rationale_pl: string;
  coverage_pct: number;
  financial_deviation_net: number;
  steps: PairingSeriesStep[];
  site_allocations: InvoiceSiteAllocation[];
  transport_resolution?: TransportResolutionInfo | null;
  learned_aliases?: Array<{ wz_name: string; invoice_name: string }>;
  python_proof_stdout?: string | null;
}

export type MonikaAlertReason =
  | 'MULTI_SITE_SPLIT'
  | 'TRANSPORT_DECISION'
  | 'DISCOUNT_OVER_20_PCT'
  | 'PRE_INVOICE_DOC_MATCHED'
  | 'PRICE_INCREASE'
  | 'PARTIAL_OR_AMBIGUOUS'
  | 'RESHUFFLED_GLOBAL_SERIES';

export interface KSeFMatchResult {
  invoice_number: string;
  invoice_date: string;
  vendor_nip: string;
  vendor_name?: string;
  ksef_id?: string | null;
  referenced_wz_numbers?: string[];
  found_wz_numbers?: string[];
  missing_wz_numbers?: string[];
  item_matches: Array<{
    ksef_item_name: string;
    ksef_quantity: number;
    ksef_unit: string;
    ksef_price_net: number;
    ksef_total_net: number;
    matched_reconciled_id?: string;
    matched_lp?: number;
    matched_quantity_total: number;
    missing_quantity: number;
    matched_deliveries: KSeFMatchedDeliveryRef[];
    match_track: 'RAW' | 'NORMALIZED' | 'UNMATCHED';
    wz_price_net: number | null;
    variance_pct: number | null;
    variance_amount: number | null;
    status: 'AUTO_APPROVED' | 'PARTIAL_MATCH' | 'HITL_PRICE_ALERT' | 'UNMATCHED' | 'UNIT_MISMATCH';
    alert_reason?: string;
    match_source?: 'EXACT' | 'VENDOR_ALIAS' | 'SUBSTRING' | 'TOKENS' | 'EMBEDDING_ONLY' | 'AI_ARBITER' | 'NONE';
    discount_anomaly?: boolean;
  }>;
  /** Podsumowanie rozkładu rabatów całej faktury (do oceny realności rabatu i dla Arbitra AI) */
  invoice_discount_context?: {
    median_discount_pct: number;
    sample_count: number;
    has_consistent_discount: boolean;
  };
  /** Źródło przypisania budowy na fakturze końcowej (oznaczenia dla Moniki) */
  site_assignment_origin?: 'KSEF_DESCRIPTION' | 'WZ_INHERITED' | 'MULTI_SITE_WZ_SPLIT' | 'MONIKA_MANUAL' | 'DRIVER_APP' | 'UNASSIGNED';
  /** Podział faktury zbiorczej na wiele budów (co do grosza równy total_net_ksef) */
  is_multi_site?: boolean;
  allocated_site_ids?: string[];
  site_allocations?: InvoiceSiteAllocation[];
  transport_resolution?: TransportResolutionInfo | null;
  resolved_pre_invoice_links?: Array<{
    invoice_wz_ref?: string | null;
    matched_doc_number: string;
    matched_doc_title?: string | null;
    reconciliation_id: string;
    discount_pct: number;
  }>;
  pairing_proposals?: PairingSeriesOption[];
  pending_monika_alert?: boolean;
  monika_alert_reasons?: MonikaAlertReason[];
  orchestrator_trace?: {
    ran_at: string;
    tools_used: string[];
    summary_pl: string;
    used_web_search?: boolean;
    used_python_sandbox?: boolean;
  };
  /** Wynik Autonomicznego Arbitra AI dla pozycji spornych/UNMATCHED */
  arbiter_diagnosis?: {
    ran_at: string;
    summary_pl: string;
    auto_resolved_count: number;
    pending_decisions: Array<{
      item_index: number;
      invoice_item_name: string;
      issue_kind: 'PRICE_INCREASE' | 'DISCOUNT_ANOMALY' | 'TIE_AMBIGUOUS' | 'WRONG_SITE_WZ' | 'UNMATCHED' | 'UNIT_CONVERSION';
      explanation_pl: string;
      suggested_wz_id?: string | null;
      suggested_wz_number?: string | null;
      suggested_wz_item_name?: string | null;
      suggested_site_id?: string | null;
      suggested_site_name?: string | null;
      confidence?: number;
    }>;
  };
  total_net_ksef: number;
  total_net_wz_matched: number;
  invoice_discounts_net?: number;
  buyer_nip?: string | null;
  delivery_date?: string | null;
  billing_month?: string | null;
  is_correction?: boolean;
  corrected_invoice_number?: string | null;
  post_close_adjustment?: boolean;
  requires_hitl_review?: boolean;
  site_conflict?: {
    invoice_site_id?: string | null;
    invoice_site_name?: string | null;
    wz_number?: string;
    wz_site_id?: string | null;
    wz_site_name?: string | null;
  } | null;
  alerts?: Array<{
    code: string;
    message: string;
    severity?: 'HIGH' | 'MEDIUM' | 'INFO';
    wz_number?: string;
    site_id?: string;
  }>;
  overall_status:
    | 'FULLY_MATCHED'
    | 'PARTIAL_MATCH'
    | 'PRICE_DISCREPANCY'
    | 'MISSING_WZ_ITEMS'
    | 'DIRECT_INVOICE_VOICE_CONFIRMED'
    | 'DIRECT_INVOICE_APPROVED'
    | 'SUBCONTRACTOR_SERVICE_PENDING'
    | 'SUBCONTRACTOR_SERVICE_APPROVED';
  invoice_category?: 'MATERIAL_PURCHASE' | 'SUBCONTRACTOR_SERVICE' | 'UNKNOWN';
  reconciliation_mode?: 'TIER1_PRIMARY' | 'TIER2_FALLBACK_BALANCE';
  tier1_initial_status?:
    | 'FULLY_MATCHED'
    | 'PARTIAL_MATCH'
    | 'PRICE_DISCREPANCY'
    | 'MISSING_WZ_ITEMS'
    | 'DIRECT_INVOICE_VOICE_CONFIRMED'
    | 'DIRECT_INVOICE_APPROVED'
    | 'SUBCONTRACTOR_SERVICE_PENDING'
    | 'SUBCONTRACTOR_SERVICE_APPROVED';
  tier2_summary_note?: string;
  vendor_balance_snapshot?: Array<{
    item_name: string;
    total_wz_qty: number;
    total_invoiced_qty: number;
    remaining_wz_qty: number;
    unit: string;
  }>;
  unmatched_wz_candidates?: Array<{
    reconciliation_id: string;
    wz_number: string;
    document_date?: string | null;
    target_site?: string;
    lp: number;
    raw_name: string;
    remaining_qty: number;
    unit: string;
    unit_price_net: number;
  }>;
  matched_driver_note?: {
    note_id: string;
    driver_name: string;
    raw_text: string;
    site_hint?: string | null;
    vendor_hint?: string | null;
  };
  target_site?: string | null;
  target_site_id?: string | null;
  target_site_hint?: string | null;
  site_match_status?: 'MATCHED' | 'AMBIGUOUS' | 'UNMATCHED';
  suggested_site_id?: string | null;
  suggested_site_name?: string | null;
  site_candidates?: Array<{ id: string; name: string; location?: string }>;
  site_match_confidence?: number; // 0–100
  site_match_method?: string;
  source_file?: {
    storage_path: string;
    file_name: string;
    mime_type: string;
    uploaded_at: string;
    expires_at: string; // uploaded_at + 60 dni
    deleted_at?: string;
  };
  billing_bucket?: 'WITH_WZ' | 'DIRECT_NO_WZ' | 'SUBCONTRACTOR' | 'NEEDS_CLASSIFICATION';
  has_vendor_wz_history?: boolean;
  biuro_verified?: BiuroVerificationInfo;
  manager_signature?: ManagerSignatureInfo;
  manager_dispute?: ManagerDisputeInfo | null;
}
