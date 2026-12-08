import type { OfflineMeldunekMode } from '@/lib/db/plac-offline-db';

export interface SiteOption {
  id: string;
  name: string;
  location?: string;
}

export interface VendorTile {
  label: string;
  vendor_hint: string;
  vendor_nip_hint: string | null;
}

export interface ParsedItem {
  name: string;
  quantity: number | null;
  unit: string | null;
  suggested_repair?: boolean;
  suggested_asset_id?: string | null;
  suggested_asset_label?: string | null;
  repair_reason_suggestion?: string | null;
}

export interface DriverNoteItem {
  id: string;
  wz_ref?: string;
  purchase_mode?: string;
  declared_line_count?: number | null;
  raw_text: string;
  vendor_hint?: string | null;
  site_hint?: string | null;
  driver_name?: string;
  event_date?: string;
  matched_document_no?: string | null;
  matched_document_type?: 'WZ' | 'FAKTURA' | null;
  created_at_iso?: string;
  items?: ParsedItem[];
}

export interface ReceiptPreviewData {
  amount_gross: number;
  vendor_name: string | null;
  description: string;
  category: 'NAPRAWA' | 'MATERIAL' | 'PALIWO' | 'NARZĘDZIA' | 'INNE';
  transcript: string;
}

export type WizardTrack = 'WZ' | 'INVOICE' | 'PARAGON';

export type WizardStepId =
  | 'START_MODES'
  | 'INVOICE_CHOICE'
  | 'SITE_PICKER'
  | 'INPUT_METHOD_CHOICE'
  | 'PHOTO_CAPTURE'
  | 'KSEF_NO_PAPER'
  | 'DOC_PREVIEW'
  | 'DOC_VOICE_NOTE'
  | 'PARAGON_INPUT'
  | 'PARAGON_PREVIEW'
  | 'PARAGON_CATEGORY'
  | 'VOICE_SPEAK'
  | 'VOICE_QUESTION'
  | 'VOICE_SUMMARY'
  | 'DONE';

export type RecordingContext =
  | null
  | 'START'
  | 'FOLLOWUP'
  | 'WZ_REF'
  | 'DOC_NUMBER_VOICE'
  | 'DOC_NOTE_VOICE'
  | 'PARAGON_VOICE'
  | 'KSEF_NO_PAPER_VOICE';

export interface SubmittedSummary {
  title: string;
  date: string;
  site: string;
  vendor: string;
  modeLabel: string;
  wzRef?: string;
  itemsText: string;
  extraNote?: string;
}

export interface PhotoPage {
  file: File;
  originalFile?: File;
  previewUrl: string;
  qualityWarning?: string | null;
}

export const DEFAULT_VENDOR_TILES: VendorTile[] = [
  { label: 'Ogrodnik Ruciak', vendor_hint: 'Ogrodnik Ruciak', vendor_nip_hint: null },
  { label: 'CMB Dębica', vendor_hint: 'CMB Dębica', vendor_nip_hint: null },
  { label: 'Bricoman / Brico', vendor_hint: 'Bricoman / Brico', vendor_nip_hint: null },
  { label: 'SIG', vendor_hint: 'SIG', vendor_nip_hint: null },
  { label: 'Castorama', vendor_hint: 'Castorama', vendor_nip_hint: null },
];

export const RECEIPT_CATEGORIES: Array<ReceiptPreviewData['category']> = [
  'MATERIAL',
  'NAPRAWA',
  'PALIWO',
  'NARZĘDZIA',
  'INNE',
];

export const CATEGORY_LABELS: Record<ReceiptPreviewData['category'], string> = {
  MATERIAL: 'Materiał',
  NAPRAWA: 'Naprawa',
  PALIWO: 'Paliwo',
  NARZĘDZIA: 'Narzędzia',
  INNE: 'Inne',
};

export type OfflineSaver = (mode: OfflineMeldunekMode) => Promise<void>;
