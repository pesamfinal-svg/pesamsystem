// src/lib/db/plac-offline-db.ts
// Kolejka offline dla meldunków kierowcy (/plac/meldunek) oparta o Dexie (IndexedDB).
// Wersja 2: dodatkowo tabela `pending_hd_uploads` dla pełnych Oryginałów HD (100% rozdzielczości)
// wszystkich WZ — rekord NIE jest usuwany przy błędzie sieci/LTE, lecz czeka na retry
// aż serwer potwierdzi fizyczny zapis na Google Drive (`confirmed_saved: true`).

import Dexie, { Table } from 'dexie';

export type OfflineMeldunekMode =
  | 'WZ_PHOTO'
  | 'WZ_VOICE'
  | 'KSEF_VOICE'
  | 'INVOICE_PHOTO'
  | 'PARAGON_PHOTO'
  | 'PARAGON_VOICE';

export interface PendingMeldunek {
  id: string;
  mode: OfflineMeldunekMode;
  event_date: string;
  site_id: string;
  site_name: string;
  wz_ref: string;
  vendor_hint: string;
  vendor_nip_hint?: string | null;
  raw_text: string;
  driver_note_comment: string;
  driver_name: string;
  pre_parsed_items?: Array<{ name: string; quantity: number | null; unit: string | null }>;
  is_repair_expense?: boolean;
  is_repair_by_item?: boolean[];
  repair_item_names?: string[];
  repair_asset_id?: string | null;
  repair_asset_label?: string | null;
  audio_blob?: Blob | null;
  image_blobs: Blob[];
  status: 'PENDING_SYNC' | 'SYNCING' | 'ERROR';
  error_msg?: string | null;
  created_at: string;
}

export interface PendingHdOriginalUpload {
  id: string;
  doc_type: 'WZ' | 'FAKTURA';
  doc_number: string;
  reconciliation_id?: string | null;
  event_date: string;
  submitted_by_uid?: string | null;
  original_blobs: Blob[];
  file_names: string[];
  status: 'PENDING' | 'UPLOADING' | 'RETRY_SCHEDULED';
  attempts: number;
  last_error?: string | null;
  created_at: string;
}

export interface PlacOfflineCacheEntry {
  key: string;
  value: string;
  updated_at: string;
}

class PesamPlacOfflineDatabase extends Dexie {
  pending_meldunki!: Table<PendingMeldunek, string>;
  pending_hd_uploads!: Table<PendingHdOriginalUpload, string>;
  cache!: Table<PlacOfflineCacheEntry, string>;

  constructor() {
    super('PesamPlacOfflineDB');
    this.version(1).stores({
      pending_meldunki: 'id, mode, status, created_at',
      cache: 'key',
    });
    this.version(2).stores({
      pending_meldunki: 'id, mode, status, created_at',
      pending_hd_uploads: 'id, status, created_at',
      cache: 'key',
    });
  }
}

export const placOfflineDb = new PesamPlacOfflineDatabase();

export async function enqueuePendingMeldunek(item: PendingMeldunek): Promise<void> {
  await placOfflineDb.pending_meldunki.put(item);
}

export async function listPendingMeldunki(): Promise<PendingMeldunek[]> {
  return placOfflineDb.pending_meldunki.orderBy('created_at').toArray();
}

export async function updatePendingMeldunekStatus(
  id: string,
  status: PendingMeldunek['status'],
  errorMsg?: string | null
): Promise<void> {
  await placOfflineDb.pending_meldunki.update(id, {
    status,
    error_msg: errorMsg ?? null,
  });
}

export async function removePendingMeldunek(id: string): Promise<void> {
  await placOfflineDb.pending_meldunki.delete(id);
}

// ── Niezniszczalna kolejka Oryginałów HD -> Google Drive ──

export async function enqueuePendingHdUpload(item: PendingHdOriginalUpload): Promise<void> {
  await placOfflineDb.pending_hd_uploads.put(item);
}

export async function listPendingHdUploads(): Promise<PendingHdOriginalUpload[]> {
  return placOfflineDb.pending_hd_uploads.orderBy('created_at').toArray();
}

export async function markPendingHdUploadRetry(id: string, errorMsg: string): Promise<void> {
  const existing = await placOfflineDb.pending_hd_uploads.get(id);
  if (!existing) return;
  await placOfflineDb.pending_hd_uploads.update(id, {
    status: 'RETRY_SCHEDULED',
    attempts: (existing.attempts || 0) + 1,
    last_error: errorMsg,
  });
}

export async function markPendingHdUploadStatus(
  id: string,
  status: PendingHdOriginalUpload['status']
): Promise<void> {
  await placOfflineDb.pending_hd_uploads.update(id, { status });
}

/**
 * Usuwa lokalny Oryginał HD z telefonu WYŁĄCZNIE po otrzymaniu twardego potwierdzenia zapisu z serwera.
 */
export async function confirmAndRemovePendingHdUpload(
  id: string,
  serverConfirmedSaved: boolean
): Promise<boolean> {
  if (!serverConfirmedSaved) return false;
  await placOfflineDb.pending_hd_uploads.delete(id);
  return true;
}

export async function saveOfflineCache<T>(key: string, data: T): Promise<void> {
  const json = JSON.stringify(data);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(`pesam_plac_${key}`, json);
    }
  } catch {
    // ignore storage quota errors
  }
  try {
    await placOfflineDb.cache.put({
      key,
      value: json,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // ignore IndexedDB errors
  }
}

export async function loadOfflineCache<T>(key: string): Promise<T | null> {
  try {
    const entry = await placOfflineDb.cache.get(key);
    if (entry?.value) {
      return JSON.parse(entry.value) as T;
    }
  } catch {
    // fallback to localStorage
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(`pesam_plac_${key}`);
      if (raw) return JSON.parse(raw) as T;
    }
  } catch {
    // ignore
  }
  return null;
}
