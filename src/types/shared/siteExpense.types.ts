// src/types/biuro/siteExpense.types.ts

export type SiteExpenseApprovalStatus = 'PENDING_CONSERVATOR' | 'APPROVED' | 'REJECTED';

export type SiteExpenseSourceType =
  | 'PARAGON'
  | 'WZ_REPAIR'
  | 'FV_REPAIR'
  | 'KSEF_VOICE_REPAIR'
  | 'MANUAL';

export interface SiteExpenseSourceFile {
  storage_path: string;
  file_name: string;
  mime_type: string;
  uploaded_at: string;
  expires_at?: string;
}

export interface SiteExpenseRecord {
  id: string;
  siteId: string;
  siteName: string;
  title: string;
  category: string;
  amount: number;
  awaiting_amount?: boolean;
  date: string;
  notes?: string;
  approval_status?: SiteExpenseApprovalStatus;
  source_type?: SiteExpenseSourceType;
  linked_doc_type?: 'WZ' | 'FAKTURA' | 'PARAGON' | 'DRIVER_NOTE';
  linked_doc_id?: string | null;
  linked_doc_no?: string | null;
  linked_note_id?: string | null;
  vendor_name?: string | null;
  repair_item_names?: string[];
  repair_asset_id?: string | null;
  repair_asset_label?: string | null;
  amount_needs_confirmation?: boolean;
  source_file?: SiteExpenseSourceFile | null;
  items_preview?: Array<{
    name: string;
    quantity?: number;
    unit?: string;
    total_net?: number | null;
  }>;
  reportedByUid?: string;
  reportedByName?: string;
  createdAt?: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectedByUid?: string;
  rejectedByName?: string;
  rejectedAt?: string;
  rejectedReason?: string | null;
  isManual?: boolean;
  biuro_verified?: {
    is_verified: boolean;
    verified_at?: string;
    verified_by?: string;
    verified_by_uid?: string | null;
  };
  manager_signature?: {
    is_signed: boolean;
    signed_at?: string;
    signed_by?: string;
    signed_by_uid?: string | null;
  };
  manager_dispute?: {
    status: 'OPEN' | 'RESOLVED';
    opened_at: string;
    opened_by: string;
    opened_by_uid?: string | null;
    reason: string;
    resolved_at?: string | null;
    resolved_by?: string | null;
    messages: Array<{
      id: string;
      author_uid?: string | null;
      author_name: string;
      author_role: 'MANAGER' | 'BIURO';
      text: string;
      created_at: string;
    }>;
  } | null;
}

export function isSiteExpenseApprovedForCost(exp: Pick<SiteExpenseRecord, 'approval_status'>): boolean {
  return !exp.approval_status || exp.approval_status === 'APPROVED';
}
