// src/types/biuro/recoveryQueue.types.ts
//
// Kontrakty typów dla nowego obiegu dokumentów:
// - tryby wejścia Kierowcy (WZ / Zakup bez WZ / Paragon) oraz Biura (Faktura końcowa / Dokument bezpośredni)
// - kolejka weryfikacji HITL w Biurze (`biuro_recovery_queue` -> przycisk "🚨 Sprawdź")
// - baza zweryfikowanych kontrahentów (`biuro_verified_vendors`) ze zmiennymi szkieletami WZ

import type { CanonicalIngestPayload } from './canonicalDocument';
import type { ManagerSignatureInfo, ManagerDisputeInfo } from './reconciledDelivery.types';

export type DriverSubmissionMode = 'WZ' | 'DIRECT_NO_WZ' | 'PARAGON';

export type BiuroUploadMode = 'FINAL_INVOICE_FOR_WZ' | 'DIRECT_DOCUMENT';

export type RecoveryQueueReason =
    | 'NEW_VENDOR_CONFIRMATION'
    | 'DUPLICATE_COLLISION'
    | 'INCOMPLETE_CONTRACT'
    | 'GATEKEEPER_DISCREPANCY'
    | 'INVALID_NIP_OR_WZ'
    | 'SERVICE_VS_PURCHASE_AMBIGUOUS'
    | 'PROCESSING_ERROR';

export type RecoveryQueueStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface RecoverySourceFile {
    storage_path: string;
    file_name: string;
    mime_type: string;
    uploaded_at: string;
    expires_at?: string;
}

export interface RecoveryDuplicateConflict {
    collection: 'reconciled_deliveries' | 'reconciled_invoices' | 'biuro_recovery_queue';
    existing_doc_id: string;
    existing_doc_number: string;
    existing_vendor_name?: string | null;
    existing_vendor_nip?: string | null;
    existing_site_id?: string | null;
    existing_site_name?: string | null;
    existing_total_net?: number | null;
    existing_created_at?: string | null;
    existing_driver_name?: string | null;
    existing_source_file?: RecoverySourceFile | null;
}

export interface RecoverySecondPassReport {
    triggered: boolean;
    trigger_reasons: string[];
    resolved_by_second_pass: boolean;
    notes?: string | null;
    corrected_fields?: string[];
    detected_discount_or_transport_net?: number | null;
    confidence_after?: number;
}

export interface RecoveryVendorCheck {
    is_new_vendor: boolean;
    nip_valid: boolean;
    vendor_auto_corrected: boolean;
    original_ocr_name?: string | null;
    original_ocr_nip?: string | null;
    matched_profile_nip?: string | null;
    matched_profile_name?: string | null;
    match_method?: 'EXACT_NIP' | 'EMBEDDING_NAME' | 'UNRECOGNIZED';
    similarity_score?: number;
    wz_skeleton_observed?: string | null;
    wz_skeleton_known?: boolean;
    wz_sanity_ok: boolean;
    wz_sanity_issues?: string[];
}

export interface RecoveryDraftContractItem {
    lp: number;
    raw_name: string;
    quantity: number;
    raw_unit: string;
    unit_price_net: number | null;
    total_net: number | null;
    vat_rate: number | null;
}

export type VendorExpectedPattern =
    | 'WZ_THEN_INVOICE'
    | 'PRE_INVOICE_DOC_WITH_DISCOUNT'
    | 'CONSOLIDATED_MULTI_SITE'
    | 'SEPARATE_OR_ADDED_TRANSPORT'
    | 'DIRECT_PURCHASE_NO_WZ'
    | 'SUBCONTRACTOR_OR_SERVICE'
    | 'FLEXIBLE_UNKNOWN';

export interface VendorBillingHints {
    expected_patterns: VendorExpectedPattern[];
    free_note?: string | null;
    updated_at: string;
}

export interface RecoveryDraftContract {
    doc_kind: 'WZ' | 'FAKTURA_BEZ_WZ' | 'FAKTURA_KONCOWA' | 'PARAGON';
    document_number: string;
    issue_date: string;
    delivery_date?: string | null;
    vendor_name: string;
    vendor_nip: string;
    buyer_name?: string | null;
    buyer_nip?: string | null;
    target_site_id: string | null;
    target_site_name: string | null;
    invoice_category: 'MATERIAL_PURCHASE' | 'SUBCONTRACTOR_SERVICE' | 'UNKNOWN';
    total_net: number | null;
    total_vat: number | null;
    total_gross: number | null;
    discount_or_transport_net?: number | null;
    items: RecoveryDraftContractItem[];
    driver_comment?: string | null;
    is_repair_expense: boolean;
    purpose_note?: string | null;
    vendor_billing_hints?: VendorBillingHints | null;
}

export interface RecoveryQueueItem {
    id: string;
    created_at: string;
    updated_at?: string;
    status: RecoveryQueueStatus;
    source_origin: 'DRIVER_APP' | 'BIURO_UPLOAD';
    driver_submission_mode?: DriverSubmissionMode | null;
    biuro_upload_mode?: BiuroUploadMode | null;
    submitted_by_uid?: string | null;
    submitted_by_name?: string | null;
    reasons: RecoveryQueueReason[];
    primary_reason: RecoveryQueueReason;
    human_summary_pl: string;
    source_file?: RecoverySourceFile | null;
    driver_note_text?: string | null;
    driver_audio_transcript?: string | null;
    linked_site_expense_id?: string | null;
    vendor_check?: RecoveryVendorCheck | null;
    second_pass_report?: RecoverySecondPassReport | null;
    duplicate_conflict?: RecoveryDuplicateConflict | null;
    extracted_payload?: CanonicalIngestPayload | null;
    draft_contract: RecoveryDraftContract;
    resolved_at?: string | null;
    resolved_by_uid?: string | null;
    resolved_by_name?: string | null;
    resolution_action?: 'APPROVED_NEW' | 'REPLACED_EXISTING' | 'REJECTED_DUPLICATE' | 'REJECTED_INVALID' | null;
    resolution_target_collection?: 'reconciled_deliveries' | 'reconciled_invoices' | 'site_expenses' | null;
    resolution_target_id?: string | null;
    rejection_reason?: string | null;
    manager_signature?: ManagerSignatureInfo;
    manager_dispute?: ManagerDisputeInfo | null;
}

export interface VerifiedVendorProfile {
    nip: string;
    canonical_name: string;
    aliases: string[];
    name_embedding?: number[];
    wz_skeletons: string[];
    default_invoice_category?: 'MATERIAL_PURCHASE' | 'SUBCONTRACTOR_SERVICE';
    billing_hints?: VendorBillingHints | null;
    first_approved_at: string;
    first_approved_by?: string | null;
    last_seen_at: string;
    usage_count: number;
}