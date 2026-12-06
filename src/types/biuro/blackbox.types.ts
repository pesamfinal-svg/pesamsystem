// src/types/biuro/blackbox.types.ts
//
// Kontrakt Wewnętrznej Czarnej Skrzynki Miesiąca (biuro_blackbox/{YYYY-MM}/events)
// oraz propozycji Ostatecznego Sprawdzenia (Moduł 7).

export type BlackboxActor = 'SYSTEM' | 'AI_AGENT' | 'DRIVER' | 'CONSERVATOR' | 'BIURO';

export type BlackboxEventType =
  | 'DOC_INGESTED'
  | 'WZ_SITE_RESOLVED'
  | 'AUTO_MATCH_OK'
  | 'AUTO_MATCH_BLOCKED_AMBIGUOUS'
  | 'SITE_CONFLICT_DETECTED'
  | 'DRIVER_NOTE_LINKED'
  | 'DRIVER_MODE_MISMATCH'
  | 'RECEIPT_CREATED'
  | 'CONSERVATOR_APPROVED'
  | 'CONSERVATOR_REJECTED'
  | 'HUMAN_OVERRIDE'
  | 'AI_AUDIT_PROPOSED'
  | 'AI_AUDIT_ACCEPTED'
  | 'AI_AUDIT_REJECTED'
  | 'MONTH_CLOSED'
  | 'POST_CLOSE_ADJUSTMENT';

export interface BlackboxEntityRef {
  kind: 'WZ' | 'INVOICE' | 'DRIVER_NOTE' | 'SITE_EXPENSE' | 'MONTH' | 'AUDIT_PROPOSAL';
  id: string;
  number?: string | null;
  site_id?: string | null;
  vendor_nip?: string | null;
}

export interface BlackboxEventRecord {
  id?: string;
  seq: number;
  timestamp_warsaw: string;
  month_key: string; // YYYY-MM wg daty dokumentu/okresu
  actor: BlackboxActor;
  event_type: BlackboxEventType;
  entity: BlackboxEntityRef;
  reason_code: string;
  summary?: string;
  before_snapshot?: Record<string, unknown> | null;
  after_snapshot?: Record<string, unknown> | null;
  evidence?: Record<string, unknown> | null;
}

export type AuditProposalCategory =
  | 'DUPLICATE_SUSPECTED'
  | 'MISSING_LINK_PROPOSAL'
  | 'SITE_CONFLICT_RESOLUTION'
  | 'MONTH_BOUNDARY_MOVE'
  | 'WEEKEND_DATE_LINK'
  | 'CLEAN_READY_TO_CLOSE';

export type AuditProposalStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export interface FinalAuditProposal {
  id: string;
  month_key: string;
  category: AuditProposalCategory;
  severity: 'HIGH' | 'MEDIUM' | 'INFO';
  title: string;
  description: string;
  hitl_question: string;
  recommended_action: {
    action_type:
      | 'LINK_WZ_TO_INVOICE'
      | 'RESOLVE_SITE_CONFLICT'
      | 'MOVE_BILLING_MONTH'
      | 'LINK_DRIVER_NOTE'
      | 'MARK_DUPLICATE'
      | 'CONFIRM_CLEAN';
    target_entity_kind: 'WZ' | 'INVOICE' | 'DRIVER_NOTE' | 'SITE_EXPENSE' | 'MONTH';
    target_entity_id: string;
    payload?: Record<string, unknown>;
  };
  evidence: Record<string, unknown>;
  status: AuditProposalStatus;
  created_at_warsaw: string;
  decided_at_warsaw?: string | null;
  decided_by?: string | null;
  decision_note?: string | null;
}
