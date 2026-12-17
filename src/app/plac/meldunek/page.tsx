'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { useAuth } from '@/lib/auth/AuthContext';
import { assessPlacImageQuality, compressPlacImage } from '@/lib/plac/image-compress';
import {
  confirmAndRemovePendingHdUpload,
  enqueuePendingHdUpload,
  enqueuePendingMeldunek,
  listPendingHdUploads,
  listPendingMeldunki,
  loadOfflineCache,
  markPendingHdUploadRetry,
  markPendingHdUploadStatus,
  removePendingMeldunek,
  saveOfflineCache,
  updatePendingMeldunekStatus,
  type OfflineMeldunekMode,
  type PendingMeldunek,
} from '@/lib/db/plac-offline-db';
import type { CanonicalIngestPayload } from '@/types/shared/canonicalDocument';
import type { RecoveryVendorCheck } from '@/types/shared/recoveryQueue.types';
import type { DriverTodaySubmission } from '@/app/api/plac/my-today/route';

import {
  DEFAULT_VENDOR_TILES,
  type DriverNoteItem,
  type ParsedItem,
  type PhotoPage,
  type ReceiptPreviewData,
  type RecordingContext,
  type SiteOption,
  type SubmittedSummary,
  type WizardStepId,
  type WizardTrack,
} from '@/components/plac/meldunek/types';
import { WizardShell } from '@/components/plac/meldunek/WizardShell';
import { StartModesStep } from '@/components/plac/meldunek/StartModesStep';
import { InvoiceChoiceStep } from '@/components/plac/meldunek/ChoiceSteps';
import { SitePickerStep } from '@/components/plac/meldunek/SitePickerStep';
import { PhotoCaptureStep } from '@/components/plac/meldunek/PhotoCaptureStep';
import { KsefNoPaperStep } from '@/components/plac/meldunek/KsefNoPaperStep';
import { DocPreviewStep } from '@/components/plac/meldunek/DocPreviewStep';
import { VoiceNoteStep } from '@/components/plac/meldunek/VoiceNoteStep';
import { ParagonCategoryStep, ParagonPreviewStep } from '@/components/plac/meldunek/ParagonSteps';
import { DoneStep } from '@/components/plac/meldunek/DoneStep';
import { DriverHistoryModal } from '@/components/plac/meldunek/DriverHistoryModal';
import { buildKsefNoPaperRawText } from '@/lib/plac/ksef-no-paper';

function getLocalDateStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatShortDateChip(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return 'Dziś';
  const parts = dateStr.split('-');
  if (parts.length === 3) return `${parts[2]}.${parts[1]}`;
  return dateStr;
}

function getPageUploadName(file: Blob, idx: number): string {
  const mime = (file.type || '').toLowerCase();
  const origName = file instanceof File ? file.name.toLowerCase() : '';
  const isPdf = mime === 'application/pdf' || origName.endsWith('.pdf');
  return isPdf ? `strona_${idx + 1}.pdf` : `strona_${idx + 1}.jpg`;
}

function isNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (err instanceof TypeError) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('load failed') ||
    msg.includes('abort') ||
    msg.includes('timeout')
  );
}

async function fetchWithQuickRetry(
  url: string,
  init: RequestInit,
  timeoutMs = 20000,
  maxRetries = 1
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      clearTimeout(timer);
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < maxRetries && typeof navigator !== 'undefined' && navigator.onLine) {
        await new Promise(r => setTimeout(r, 600));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

export default function PlacMeldunekPage() {
  const { user } = useAuth();

  // Dane z Firestore + lista dzisiejszych zgłoszeń + cache offline
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [recentNotes, setRecentNotes] = useState<DriverNoteItem[]>([]);
  const [todaySubmissions, setTodaySubmissions] = useState<DriverTodaySubmission[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [editingHistorySub, setEditingHistorySub] = useState<DriverTodaySubmission | null>(null);

  // Status sieci i kolejka offline (Dexie)
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [pendingQueue, setPendingQueue] = useState<PendingMeldunek[]>([]);
  const [isSyncingQueue, setIsSyncingQueue] = useState<boolean>(false);
  const [offlineFallbackReady, setOfflineFallbackReady] = useState<OfflineMeldunekMode | null>(null);

  // Nawigacja kreatora (wyłącznie photo-first)
  const [track, setTrack] = useState<WizardTrack>('WZ');
  const [step, setStep] = useState<WizardStepId>('START_MODES');
  const [stepHistory, setStepHistory] = useState<WizardStepId[]>([]);

  // Data zdarzenia
  const [eventDate, setEventDate] = useState<string>(() => getLocalDateStr(0));
  const [isDateEditorOpen, setIsDateEditorOpen] = useState(false);

  // Wybór budowy i referencja numeru
  const [siteSearch, setSiteSearch] = useState('');
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [siteHint, setSiteHint] = useState('');
  const [wzRef, setWzRef] = useState('');

  // Zdjęcia wielostronicowe (WZ / Zakup bez WZ / Paragon)
  const [photoPages, setPhotoPages] = useState<PhotoPage[]>([]);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [docPreviewType, setDocPreviewType] = useState<'WZ' | 'FAKTURA'>('WZ');
  const [docPayloads, setDocPayloads] = useState<CanonicalIngestPayload[]>([]);
  const [vendorChecks, setVendorChecks] = useState<RecoveryVendorCheck[]>([]);
  const [activeDocIdx, setActiveDocIdx] = useState(0);
  const [driverNoteComment, setDriverNoteComment] = useState('');
  const [noteTargetDocNo, setNoteTargetDocNo] = useState('');

  // Paragon
  const [receiptPreview, setReceiptPreview] = useState<ReceiptPreviewData | null>(null);

  // Faktura na KSeF bez wydruku
  const [ksefVendorHint, setKsefVendorHint] = useState('');
  const [ksefItems, setKsefItems] = useState<ParsedItem[]>([]);
  const [ksefDraftItemText, setKsefDraftItemText] = useState('');
  const [ksefExtraNote, setKsefExtraNote] = useState('');
  const [ksefIsRepair, setKsefIsRepair] = useState(false);
  const [ksefRepairItemNames, setKsefRepairItemNames] = useState<string[]>([]);
  const [ksefRepairAssetId, setKsefRepairAssetId] = useState<string | null>(null);
  const [ksefRepairAssetLabel, setKsefRepairAssetLabel] = useState<string | null>(null);
  const [ksefRepairReason, setKsefRepairReason] = useState('');
  const [editSuccessToast, setEditSuccessToast] = useState<string | null>(null);

  // Nagrywanie audio (wyłącznie opcjonalny opis do zdjęcia lub dyktowanie numeru WZ)
  const [recordingContext, setRecordingContext] = useState<RecordingContext>(null);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isParsingAi, setIsParsingAi] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Wysyłka i podsumowanie
  const [submitting, setSubmitting] = useState(false);
  const [submittedSummary, setSubmittedSummary] = useState<SubmittedSummary | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const driverName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Kierowca';

  const todayStr = useMemo(() => getLocalDateStr(0), []);
  const yesterdayStr = useMemo(() => getLocalDateStr(-1), []);
  const twoDaysAgoStr = useMemo(() => getLocalDateStr(-2), []);

  const refreshPendingQueue = useCallback(async () => {
    try {
      const items = await listPendingMeldunki();
      setPendingQueue(items);
    } catch {
      setPendingQueue([]);
    }
  }, []);

  const loadData = useCallback(async () => {
    const cachedSites = await loadOfflineCache<SiteOption[]>('sites');
    if (cachedSites && cachedSites.length > 0) {
      setSites(cachedSites);
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }

    try {
      const q = query(collection(db, 'sites'), orderBy('name', 'asc'));
      const snap = await getDocs(q);
      const loaded = snap.docs.map(d => {
        const raw = d.data() as { name?: string; location?: string };
        return {
          id: d.id,
          name: raw.name || d.id,
          location: raw.location,
        };
      });
      if (loaded.length > 0) {
        setSites(loaded);
        await saveOfflineCache('sites', loaded);
      }
    } catch {
      // keep cached sites
    }

    try {
      const resNotes = await fetch('/api/plac/driver-note');
      const jsonNotes = (await resNotes.json()) as { success?: boolean; data?: DriverNoteItem[] };
      if (jsonNotes.success && Array.isArray(jsonNotes.data)) {
        setRecentNotes(jsonNotes.data.slice(0, 8));
      }
    } catch {
      // ignore offline
    }

    try {
      const params = new URLSearchParams();
      if (user?.uid) params.set('uid', user.uid);
      if (driverName) params.set('driverName', driverName);
      const resToday = await fetch(`/api/plac/my-today?${params.toString()}`);
      const jsonToday = (await resToday.json()) as {
        success?: boolean;
        items?: DriverTodaySubmission[];
      };
      if (jsonToday.success && Array.isArray(jsonToday.items)) {
        setTodaySubmissions(jsonToday.items);
      }
    } catch {
      // ignore offline
    }
  }, [driverName, user?.uid]);

  const syncSinglePendingItem = useCallback(
    async (item: PendingMeldunek): Promise<void> => {
      if (item.mode === 'WZ_PHOTO' || item.mode === 'INVOICE_PHOTO') {
        const fd = new FormData();
        item.image_blobs.forEach((blob, idx) => {
          fd.append('files', blob, getPageUploadName(blob, idx));
        });
        fd.append('explicitSiteId', item.site_id);
        fd.append('explicitSiteName', item.site_name);
        fd.append('explicitDocType', item.mode === 'INVOICE_PHOTO' ? 'FAKTURA' : 'WZ');
        fd.append(
          'driverSubmissionMode',
          item.mode === 'INVOICE_PHOTO' ? 'DIRECT_NO_WZ' : 'WZ'
        );
        if (user?.uid) fd.append('submittedByUid', user.uid);
        if (item.event_date) fd.append('explicitEventDate', item.event_date);
        if (item.wz_ref) fd.append('explicitWzRef', item.wz_ref);
        fd.append('driverConfirmedPhoto', 'true');
        fd.append('driverName', item.driver_name);
        if (item.driver_note_comment) {
          fd.append('driverNoteComment', item.driver_note_comment);
          fd.append('driverAudioTranscript', item.driver_note_comment);
        }

        const res = await fetchWithQuickRetry('/api/plac/ingest', {
          method: 'POST',
          body: fd,
        });
        const json = (await res.json()) as { success?: boolean; error?: string };
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Błąd synchronizacji dokumentu.');
        }
        return;
      }

      if (item.mode === 'PARAGON_PHOTO' || item.mode === 'PARAGON_VOICE') {
        const fd = new FormData();
        fd.append('siteId', item.site_id);
        fd.append('siteName', item.site_name);
        fd.append('eventDate', item.event_date);
        fd.append('driverName', item.driver_name);
        if (item.driver_note_comment) fd.append('driverNoteComment', item.driver_note_comment);
        if (item.raw_text) fd.append('text', item.raw_text);
        if (item.image_blobs.length > 0) {
          fd.append('image', item.image_blobs[0], 'paragon.jpg');
        }
        if (item.audio_blob) {
          fd.append('audio', item.audio_blob, 'paragon.webm');
        }
        const res = await fetchWithQuickRetry('/api/plac/parse-receipt', {
          method: 'POST',
          body: fd,
        });
        const json = (await res.json()) as { success?: boolean; error?: string };
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Błąd synchronizacji paragonu.');
        }
        return;
      }

      // Obsługa starszych wpisów offline sprzed aktualizacji (WZ_VOICE / KSEF_VOICE)
      const noteFd = new FormData();
      if (item.audio_blob) noteFd.append('audio', item.audio_blob, 'meldunek.webm');
      noteFd.append('raw_text', item.raw_text || `Meldunek offline (${item.site_name})`);
      if (item.wz_ref) noteFd.append('wz_ref', item.wz_ref);
      noteFd.append('purchase_mode', item.mode === 'KSEF_VOICE' ? 'DIRECT_KSEF' : 'WZ_DELIVERY');
      noteFd.append('driver_name', item.driver_name);
      noteFd.append('event_date', item.event_date);
      if (item.site_id) noteFd.append('site_id', item.site_id);
      if (item.site_name) noteFd.append('site_name', item.site_name);
      if (item.vendor_hint) noteFd.append('vendor_hint', item.vendor_hint);
      if (item.vendor_nip_hint) noteFd.append('vendor_nip_hint', item.vendor_nip_hint);
      if (item.pre_parsed_items && item.pre_parsed_items.length > 0) {
        noteFd.append('pre_parsed_items', JSON.stringify(item.pre_parsed_items));
        noteFd.append('skip_ai', 'true');
      }
      if (typeof item.is_repair_expense === 'boolean') {
        noteFd.append('is_repair_expense', String(item.is_repair_expense));
      }
      if (item.repair_item_names && item.repair_item_names.length > 0) {
        noteFd.append('repair_item_names', JSON.stringify(item.repair_item_names));
      }
      if (item.repair_asset_id) {
        noteFd.append('repair_asset_id', item.repair_asset_id);
      }
      if (item.repair_asset_label) {
        noteFd.append('repair_asset_label', item.repair_asset_label);
      }
      if (item.driver_note_comment) {
        noteFd.append('purpose_note', item.driver_note_comment);
      }

      const resNote = await fetchWithQuickRetry('/api/plac/driver-note', {
        method: 'POST',
        body: noteFd,
      });
      const jsonNote = (await resNote.json()) as { success?: boolean; error?: string };
      if (!resNote.ok || !jsonNote.success) {
        throw new Error(jsonNote.error || 'Błąd synchronizacji meldunku.');
      }
    },
    [user?.uid]
  );

  const syncPendingHdUploads = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
      const pendingHd = await listPendingHdUploads();
      for (const hd of pendingHd) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) break;
        await markPendingHdUploadStatus(hd.id, 'UPLOADING');
        try {
          const fd = new FormData();
          hd.original_blobs.forEach((blob, idx) => {
            fd.append('files', blob, hd.file_names[idx] || `strona_${idx + 1}_hd.jpg`);
          });
          fd.append('docType', hd.doc_type);
          fd.append('docNumber', hd.doc_number);
          if (hd.reconciliation_id) fd.append('reconciliationId', hd.reconciliation_id);
          fd.append('eventDate', hd.event_date);
          if (hd.submitted_by_uid) fd.append('submittedByUid', hd.submitted_by_uid);

          const res = await fetchWithQuickRetry('/api/plac/upload-hd-original', {
            method: 'POST',
            body: fd,
          }, 90000, 0);
          const json = (await res.json()) as { success?: boolean; confirmed_saved?: boolean; error?: string };
          if (res.ok && json.success && json.confirmed_saved === true) {
            await confirmAndRemovePendingHdUpload(hd.id, true);
          } else {
            await markPendingHdUploadRetry(hd.id, json.error || `HTTP ${res.status}`);
          }
        } catch (err: unknown) {
          // Błąd LTE / zerwanie połączenia -> NIGDY nie usuwamy z Dexie, zostaje do retry!
          await markPendingHdUploadRetry(hd.id, err instanceof Error ? err.message : 'Błąd sieci LTE');
        }
      }
    } catch {
      // ignore IndexedDB errors
    }
  }, []);

  const syncPendingQueue = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    void syncPendingHdUploads();
    if (isSyncingQueue) return;

    const current = await listPendingMeldunki();
    if (current.length === 0) return;

    setIsSyncingQueue(true);
    let anySuccess = false;
    try {
      for (const item of current) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) break;
        await updatePendingMeldunekStatus(item.id, 'SYNCING');
        await refreshPendingQueue();
        try {
          await syncSinglePendingItem(item);
          await removePendingMeldunek(item.id);
          anySuccess = true;
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Błąd wysyłania';
          await updatePendingMeldunekStatus(item.id, 'ERROR', msg);
        }
      }
      await refreshPendingQueue();
      if (anySuccess) {
        await loadData();
      }
    } finally {
      setIsSyncingQueue(false);
    }
  }, [isSyncingQueue, loadData, refreshPendingQueue, syncSinglePendingItem]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsOnline(navigator.onLine);
      const onOnline = () => {
        setIsOnline(true);
        void syncPendingQueue();
      };
      const onOffline = () => setIsOnline(false);

      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);

      void loadData();
      void refreshPendingQueue().then(() => {
        if (navigator.onLine) {
          void syncPendingQueue();
        }
      });

      return () => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const selectedSiteObj = sites.find(s => s.id === selectedSiteId);
  const displaySiteName = selectedSiteObj?.name || siteHint || 'Brak budowy';
  const dateChipText = formatShortDateChip(eventDate, todayStr);
  const isCustomDate = eventDate !== todayStr;

  const resetAll = () => {
    setStep('START_MODES');
    setStepHistory([]);
    setSelectedSiteId('');
    setSiteHint('');
    setSiteSearch('');
    setWzRef('');
    photoPages.forEach(p => URL.revokeObjectURL(p.previewUrl));
    setPhotoPages([]);
    setDocPayloads([]);
    setVendorChecks([]);
    setActiveDocIdx(0);
    setDriverNoteComment('');
    setNoteTargetDocNo('');
    setReceiptPreview(null);
    setKsefVendorHint('');
    setKsefItems([]);
    setKsefDraftItemText('');
    setKsefExtraNote('');
    setKsefIsRepair(false);
    setKsefRepairItemNames([]);
    setKsefRepairAssetId(null);
    setKsefRepairAssetLabel(null);
    setKsefRepairReason('');
    setSubmittedSummary(null);
    setErrorMsg(null);
    setOfflineFallbackReady(null);
  };

  const pushStep = (next: WizardStepId) => {
    setErrorMsg(null);
    setOfflineFallbackReady(null);
    setStepHistory(prev => [...prev, step]);
    setStep(next);
  };

  const goBack = () => {
    setErrorMsg(null);
    setOfflineFallbackReady(null);
    if (recordingContext) stopRecording();
    if (stepHistory.length === 0) {
      resetAll();
      return;
    }
    const prevStep = stepHistory[stepHistory.length - 1];
    setStepHistory(prev => prev.slice(0, -1));
    if (prevStep === 'START_MODES') {
      resetAll();
    } else {
      setStep(prevStep);
    }
  };

  const handleAddPhotoFiles = async (
    fileList: FileList | null,
    preset: 'DOCUMENT' | 'RECEIPT'
  ) => {
    if (!fileList || fileList.length === 0) return;
    setIsCompressingPhoto(true);
    setErrorMsg(null);
    setOfflineFallbackReady(null);
    try {
      const added: PhotoPage[] = [];
      for (const rawFile of Array.from(fileList)) {
        const [compressed, quality] = await Promise.all([
          compressPlacImage(rawFile, preset),
          assessPlacImageQuality(rawFile).catch(() => null),
        ]);
        const previewUrl = URL.createObjectURL(compressed);
        added.push({
          file: compressed,
          originalFile: rawFile,
          previewUrl,
          qualityWarning: quality?.warning || null,
        });
      }
      if (preset === 'RECEIPT') {
        photoPages.forEach(p => URL.revokeObjectURL(p.previewUrl));
        setPhotoPages(added.slice(0, 1));
      } else {
        setPhotoPages(prev => [...prev, ...added]);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Nie udało się przygotować zdjęcia.');
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleRemovePhotoPage = (idx: number) => {
    setPhotoPages(prev => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSaveToOfflineQueue = async (
    mode: OfflineMeldunekMode,
    ksefOverrideItems?: ParsedItem[],
    isRepairOverride?: boolean
  ) => {
    const id = `OFF-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
    const chosenSite = sites.find(s => s.id === selectedSiteId);
    const effectiveSiteName = chosenSite?.name || siteHint.trim() || 'Nie wybrano';
    const isKsefNoPaper = mode === 'KSEF_VOICE';
    const effectiveKsefItems = ksefOverrideItems ?? ksefItems;

    const pendingItem: PendingMeldunek = {
      id,
      mode,
      event_date: eventDate,
      site_id: selectedSiteId,
      site_name: effectiveSiteName,
      wz_ref: isKsefNoPaper ? 'DIRECT_KSEF' : wzRef.trim().toUpperCase(),
      vendor_hint: isKsefNoPaper
        ? ksefVendorHint.trim()
        : docPayloads[0]?.document?.seller?.name || '',
      vendor_nip_hint: isKsefNoPaper ? null : docPayloads[0]?.document?.seller?.nip || null,
      raw_text: isKsefNoPaper
        ? buildKsefNoPaperRawText({
            siteName: effectiveSiteName,
            vendorHint: ksefVendorHint,
            items: effectiveKsefItems,
            extraNote: ksefExtraNote,
          })
        : '',
      driver_note_comment: isKsefNoPaper
        ? [ksefRepairReason.trim(), ksefExtraNote.trim()].filter(Boolean).join(' • ')
        : driverNoteComment.trim(),
      driver_name: driverName,
      pre_parsed_items: isKsefNoPaper ? effectiveKsefItems : undefined,
      is_repair_expense: isKsefNoPaper
        ? typeof isRepairOverride === 'boolean'
          ? isRepairOverride
          : ksefIsRepair
        : undefined,
      repair_item_names: isKsefNoPaper && ksefRepairItemNames.length > 0 ? ksefRepairItemNames : undefined,
      repair_asset_id: isKsefNoPaper ? ksefRepairAssetId : undefined,
      repair_asset_label: isKsefNoPaper ? ksefRepairAssetLabel : undefined,
      audio_blob: null,
      image_blobs: isKsefNoPaper ? [] : photoPages.map(p => p.file),
      status: 'PENDING_SYNC',
      error_msg: null,
      created_at: new Date().toISOString(),
    };

    await enqueuePendingMeldunek(pendingItem);
    await refreshPendingQueue();

    setSubmittedSummary({
      title: 'Zapisano w kolejce offline (w pamięci telefonu)',
      date: eventDate,
      site: effectiveSiteName,
      vendor: isKsefNoPaper
        ? ksefVendorHint.trim() || 'Hurtownia'
        : docPayloads[0]?.document?.seller?.name || 'Zostanie odczytany po powrocie sieci',
      modeLabel: isKsefNoPaper ? 'Kolejka offline (Faktura na KSeF)' : `Kolejka offline (${mode})`,
      wzRef: isKsefNoPaper ? 'DIRECT_KSEF' : wzRef.trim() || undefined,
      itemsText: isKsefNoPaper
        ? `${effectiveKsefItems.length} poz. — wyślą się automatycznie po odzyskaniu zasięgu.`
        : `${photoPages.length} str. zdjęć — wyślą się automatycznie po odzyskaniu zasięgu.`,
      extraNote: isKsefNoPaper ? ksefExtraNote.trim() || undefined : undefined,
    });
    setStep('DONE');
  };

  const handleSubmitKsefNoPaper = async (
    effectiveItems: ParsedItem[],
    isRepairOverride?: boolean
  ) => {
    if (!selectedSiteId) {
      setErrorMsg('Najpierw wybierz budowę.');
      return;
    }
    if (!isOnline) {
      await handleSaveToOfflineQueue('KSEF_VOICE', effectiveItems, isRepairOverride);
      return;
    }
    const effectiveRepair = typeof isRepairOverride === 'boolean' ? isRepairOverride : ksefIsRepair;

    setSubmitting(true);
    setErrorMsg(null);
    setOfflineFallbackReady(null);

    try {
      const rawText = buildKsefNoPaperRawText({
        siteName: displaySiteName,
        vendorHint: ksefVendorHint,
        items: effectiveItems,
        extraNote: ksefExtraNote,
      });

      const combinedPurposeNote = [ksefRepairReason.trim(), ksefExtraNote.trim()]
        .filter(Boolean)
        .join(' • ');

      const res = await fetchWithQuickRetry('/api/plac/driver-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purchase_mode: 'DIRECT_KSEF',
          wz_ref: 'DIRECT_KSEF',
          site_id: selectedSiteId,
          site_name: displaySiteName,
          vendor_hint: ksefVendorHint.trim(),
          event_date: eventDate,
          driver_name: driverName,
          pre_parsed_items: effectiveItems,
          raw_text: rawText,
          skip_ai: true,
          is_repair_expense: effectiveRepair,
          repair_item_names: effectiveRepair ? ksefRepairItemNames : [],
          repair_asset_id: effectiveRepair ? ksefRepairAssetId : null,
          repair_asset_label: effectiveRepair ? ksefRepairAssetLabel : null,
          purpose_note: combinedPurposeNote || undefined,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się wysłać zgłoszenia KSeF.');
      }

      const itemsPreview = effectiveItems
        .slice(0, 3)
        .map(it =>
          it.quantity ? `${it.quantity}${it.unit ? ` ${it.unit}` : ''} ${it.name}` : it.name
        )
        .join(', ');

      setSubmittedSummary({
        title: '🟡 Zgłoszono zakup na KSeF (bez wydruku)',
        date: eventDate,
        site: displaySiteName,
        vendor: ksefVendorHint.trim(),
        modeLabel: 'Faktura na KSeF (bez wydruku)',
        wzRef: 'DIRECT_KSEF',
        itemsText: `${effectiveItems.length} poz.: ${itemsPreview}${effectiveItems.length > 3 ? '…' : ''}`,
        extraNote: ksefExtraNote.trim() || undefined,
      });
      setStep('DONE');
      await loadData();
    } catch (err: unknown) {
      const actuallyOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      if (actuallyOffline || isNetworkFailure(err)) {
        setOfflineFallbackReady('KSEF_VOICE');
        setErrorMsg(
          'Brak połączenia z internetem. Zapisz zgłoszenie w kolejce offline, a wyśle się automatycznie po powrocie sieci.'
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Błąd wysyłki zgłoszenia KSeF.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Odczyt zdjęcia WZ lub Zakupu bez WZ (previewOnly=true)
  const handleReadDocumentPreview = async (docType: 'WZ' | 'FAKTURA') => {
    if (!selectedSiteId) {
      setErrorMsg('Najpierw wybierz budowę.');
      return;
    }
    if (photoPages.length === 0) {
      setErrorMsg('Dodaj przynajmniej 1 zdjęcie dokumentu.');
      return;
    }

    const offlineMode: OfflineMeldunekMode = docType === 'WZ' ? 'WZ_PHOTO' : 'INVOICE_PHOTO';
    if (!isOnline) {
      setOfflineFallbackReady(offlineMode);
      setErrorMsg('Brak internetu — zapisz dokument w kolejce offline.');
      return;
    }

    setIsParsingAi(true);
    setErrorMsg(null);
    setOfflineFallbackReady(null);
    setDocPreviewType(docType);

    try {
      const fd = new FormData();
      photoPages.forEach((p, idx) => {
        fd.append('files', p.file, getPageUploadName(p.file, idx));
      });
      fd.append('previewOnly', 'true');
      fd.append('explicitSiteId', selectedSiteId);
      fd.append('explicitSiteName', displaySiteName);
      fd.append('explicitDocType', docType);
      fd.append('driverSubmissionMode', docType === 'FAKTURA' ? 'DIRECT_NO_WZ' : 'WZ');
      if (user?.uid) fd.append('submittedByUid', user.uid);
      if (eventDate) fd.append('explicitEventDate', eventDate);
      if (wzRef.trim()) fd.append('explicitWzRef', wzRef.trim());

      const res = await fetchWithQuickRetry(
        '/api/plac/ingest',
        {
          method: 'POST',
          body: fd,
        },
        120000,
        0
      );
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        deferred_to_biuro_schema?: boolean;
        auto_signed?: boolean;
        assigned_manager_name?: string | null;
        reconciled_delivery?: { reconciliation_id?: string };
        data?: CanonicalIngestPayload;
        extra_payloads?: CanonicalIngestPayload[];
        a2a_meta?: {
          vendor_checks?: RecoveryVendorCheck[];
        };
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Nie udało się odczytać dokumentu.');
      }

      // Nowy wzór dokumentu (brak schematu) -> zapisano od razu w Biurze bez czekania 60s na budowie!
      if (json.deferred_to_biuro_schema) {
        const hdBlobs = photoPages.map(p => p.originalFile || p.file);
        if (hdBlobs.length > 0) {
          const hdId = `HD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
          await enqueuePendingHdUpload({
            id: hdId,
            doc_type: docType,
            doc_number: json.data.document?.number || wzRef.trim() || hdId,
            reconciliation_id: json.reconciled_delivery?.reconciliation_id || null,
            event_date: json.data.document?.issue_date || eventDate,
            submitted_by_uid: user?.uid || null,
            original_blobs: hdBlobs,
            file_names: hdBlobs.map((b, i) => (b instanceof File ? b.name : `strona_${i + 1}_hd.jpg`)),
            status: 'PENDING',
            attempts: 0,
            created_at: new Date().toISOString(),
          }).catch(() => {});
          void syncPendingHdUploads();
        }

        setSubmittedSummary({
          title: json.auto_signed
            ? '🟢 Nowy wzór — wysłano do Biura (podpisany automatycznie przez Ciebie)'
            : '🟡 Nowy wzór — wysłano do Biura i do podpisu Kierownika',
          date: json.data.document?.issue_date || eventDate,
          site: displaySiteName,
          vendor: json.data.document?.seller?.name || 'Nowy kontrahent (schemat w Biurze)',
          modeLabel:
            docType === 'WZ'
              ? `WZ (${photoPages.length} str. · nowy schemat)`
              : `Zakup bez WZ (${photoPages.length} str. · nowy schemat)`,
          wzRef: json.data.document?.number || wzRef.trim() || undefined,
          itemsText: json.auto_signed
            ? 'Biuro zbuduje schemat i potwierdzi kwoty — dokument ma już status podpisanego przez Kierownika Budowy.'
            : json.assigned_manager_name
              ? `Biuro zbuduje schemat i potwierdzi kwoty. Wysłano do podpisu Kierownika: ${json.assigned_manager_name}.`
              : 'Biuro zbuduje schemat i potwierdzi kwoty. Dokument trafił do podpisu Kierownika Budowy.',
        });
        setStep('DONE');
        await loadData();
        return;
      }

      const rawDocs: CanonicalIngestPayload[] = [
        json.data,
        ...(Array.isArray(json.extra_payloads) ? json.extra_payloads : []),
      ];
      const normalizedDocs = rawDocs.map((p, idx) => ({
        ...p,
        document: {
          ...p.document,
          type: docType,
          number: idx === 0 && wzRef.trim() ? wzRef.trim() : p.document?.number || null,
          target_site_hint: displaySiteName,
        },
      }));
      setDocPayloads(normalizedDocs);
      setVendorChecks(
        Array.isArray(json.a2a_meta?.vendor_checks) ? json.a2a_meta.vendor_checks : []
      );
      setActiveDocIdx(0);
      if (normalizedDocs[0]?.document?.number) setWzRef(normalizedDocs[0].document.number);
      pushStep('DOC_PREVIEW');
    } catch (err: unknown) {
      const actuallyOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      if (actuallyOffline) {
        setOfflineFallbackReady(offlineMode);
        setErrorMsg(
          'Brak zasięgu. Zdjęcia zostały zachowane — zapisz je w kolejce offline, a wyślą się po powrocie sieci.'
        );
      } else if (isNetworkFailure(err)) {
        setOfflineFallbackReady(offlineMode);
        setErrorMsg(
          'Odczyt AI trwa dłużej niż zwykle lub przerwano połączenie. Możesz zapisać paczkę do kolejki albo spróbować ponownie.'
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Błąd odczytu dokumentu.');
      }
    } finally {
      setIsParsingAi(false);
    }
  };

  // Zatwierdzenie i wysyłka odczytanego WZ / Zakupu bez WZ do Biura
  const handleConfirmDocumentToBiuro = async (skipNote = false) => {
    if (!selectedSiteId || photoPages.length === 0) return;
    const offlineMode: OfflineMeldunekMode = docPreviewType === 'WZ' ? 'WZ_PHOTO' : 'INVOICE_PHOTO';

    if (!isOnline) {
      setOfflineFallbackReady(offlineMode);
      setErrorMsg('Brak połączenia z internetem — zapisz dokument w kolejce offline.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setOfflineFallbackReady(null);

    const effectiveComment = skipNote ? '' : driverNoteComment.trim();

    try {
      const updatedPayloads: CanonicalIngestPayload[] = docPayloads.map((p, idx) => ({
        ...p,
        document: {
          ...p.document,
          type: docPreviewType,
          number:
            idx === 0 && docPayloads.length === 1
              ? wzRef.trim() || p.document?.number || null
              : p.document?.number || null,
          target_site_hint: displaySiteName,
        },
      }));

      const fd = new FormData();
      photoPages.forEach((p, idx) => {
        fd.append('files', p.file, getPageUploadName(p.file, idx));
      });
      if (updatedPayloads.length > 0) {
        fd.append('preParsedPayloads', JSON.stringify(updatedPayloads));
      }
      fd.append('explicitSiteId', selectedSiteId);
      fd.append('explicitSiteName', displaySiteName);
      fd.append('explicitDocType', docPreviewType);
      fd.append('driverSubmissionMode', docPreviewType === 'FAKTURA' ? 'DIRECT_NO_WZ' : 'WZ');
      if (user?.uid) fd.append('submittedByUid', user.uid);
      if (eventDate) fd.append('explicitEventDate', eventDate);
      const effectiveWzRef =
        updatedPayloads.length === 1
          ? wzRef.trim() || updatedPayloads[0]?.document.number || ''
          : updatedPayloads
            .map(d => d.document.number)
            .filter((n): n is string => Boolean(n))
            .join(', ');
      if (effectiveWzRef && updatedPayloads.length <= 1) {
        fd.append('explicitWzRef', effectiveWzRef);
      }
      fd.append('driverConfirmedPhoto', 'true');
      fd.append('driverName', driverName);
      if (effectiveComment) {
        fd.append('driverNoteComment', effectiveComment);
        fd.append('driverAudioTranscript', effectiveComment);
        if (noteTargetDocNo) {
          fd.append('driverNoteTargetDocNo', noteTargetDocNo);
        }
      }

      const res = await fetchWithQuickRetry(
        '/api/plac/ingest',
        {
          method: 'POST',
          body: fd,
        },
        120000,
        0
      );
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        auto_signed?: boolean;
        assigned_manager_name?: string | null;
        queued_for_biuro_count?: number;
        reconciled_delivery?: { reconciliation_id?: string };
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się wysłać dokumentu do Biura.');
      }

      // Zakolejkuj pełne Oryginały HD (100% rozdzielczości) w Dexie i wyślij na Google Drive w tle z bezpiecznym retry
      const hdBlobs = photoPages.map(p => p.originalFile || p.file);
      if (hdBlobs.length > 0) {
        const hdId = `HD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
        await enqueuePendingHdUpload({
          id: hdId,
          doc_type: docPreviewType,
          doc_number: updatedPayloads[0]?.document?.number || effectiveWzRef || hdId,
          reconciliation_id: json.reconciled_delivery?.reconciliation_id || null,
          event_date: updatedPayloads[0]?.document?.issue_date || eventDate,
          submitted_by_uid: user?.uid || null,
          original_blobs: hdBlobs,
          file_names: hdBlobs.map((b, i) => (b instanceof File ? b.name : `strona_${i + 1}_hd.jpg`)),
          status: 'PENDING',
          attempts: 0,
          created_at: new Date().toISOString(),
        }).catch(() => {});
        void syncPendingHdUploads();
      }

      const totalItemsCount = updatedPayloads.reduce((sum, d) => sum + d.items.length, 0);
      const totalNetSum = updatedPayloads.reduce(
        (sum, d) => sum + (d.totals?.total_net ?? 0),
        0
      );
      const isQueuedInBiuro = Number(json.queued_for_biuro_count || 0) > 0;

      setSubmittedSummary({
        title: json.auto_signed
          ? `🟢 ${docPreviewType === 'WZ' ? 'WZ' : 'Zakup bez WZ'} zaksięgowany i podpisany automatycznie (Kierownik)`
          : isQueuedInBiuro
            ? '🟡 Wysłano do Biura i do podpisu Kierownika Budowy'
            : json.assigned_manager_name
              ? `📩 Wysłano do podpisu Kierownika (${json.assigned_manager_name})`
              : `📩 ${docPreviewType === 'WZ' ? 'WZ' : 'Zakup bez WZ'} wysłany do podpisu Kierownika Budowy`,
        date: updatedPayloads[0]?.document.issue_date || eventDate,
        site: displaySiteName,
        vendor: updatedPayloads[0]?.document.seller?.name || 'Rozpoznawany przez Biuro AI',
        modeLabel:
          docPreviewType === 'WZ'
            ? `WZ (${photoPages.length} str.)`
            : `Zakup bez WZ (${photoPages.length} str.)`,
        wzRef: effectiveWzRef || undefined,
        itemsText:
          updatedPayloads.length > 0
            ? `${totalItemsCount} poz. • Suma netto: ${totalNetSum.toFixed(2)} zł`
            : `${photoPages.length} str. wysłane do przetworzenia w Biurze`,
        extraNote: effectiveComment || undefined,
      });
      setStep('DONE');
      await loadData();
    } catch (err: unknown) {
      const actuallyOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      if (actuallyOffline || isNetworkFailure(err)) {
        setOfflineFallbackReady(offlineMode);
        setErrorMsg(
          actuallyOffline
            ? 'Brak zasięgu podczas wysyłki. Zdjęcia są bezpieczne — zapisz je w kolejce offline.'
            : 'Wysyłka trwała zbyt długo lub przerwano połączenie. Możesz zapisać paczkę w kolejce offline.'
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Błąd wysyłki do Biura.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Ścieżka Paragon (wyłącznie ze zdjęciem) -> PARAGON_PREVIEW
  const handleReadReceiptPreview = async () => {
    if (!selectedSiteId) {
      setErrorMsg('Najpierw wybierz budowę.');
      return;
    }
    if (photoPages.length === 0) {
      setErrorMsg('Zrób najpierw zdjęcie paragonu.');
      return;
    }
    if (!isOnline) {
      setOfflineFallbackReady('PARAGON_PHOTO');
      setErrorMsg('Brak zasięgu — zapisz paragon w kolejce offline.');
      return;
    }

    setIsParsingAi(true);
    setErrorMsg(null);
    setOfflineFallbackReady(null);

    try {
      const fd = new FormData();
      fd.append('previewOnly', 'true');
      fd.append('siteId', selectedSiteId);
      fd.append('siteName', displaySiteName);
      fd.append('eventDate', eventDate);
      fd.append('image', photoPages[0].file, 'paragon.jpg');
      if (driverNoteComment.trim()) {
        fd.append('text', driverNoteComment.trim());
      }

      const res = await fetchWithQuickRetry('/api/plac/parse-receipt', {
        method: 'POST',
        body: fd,
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        data?: ReceiptPreviewData;
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Nie udało się odczytać paragonu.');
      }
      setReceiptPreview(json.data);
      if (json.data.transcript && !driverNoteComment.trim()) {
        setDriverNoteComment(json.data.transcript);
      }
      pushStep('PARAGON_PREVIEW');
    } catch (err: unknown) {
      if (isNetworkFailure(err)) {
        setOfflineFallbackReady('PARAGON_PHOTO');
        setErrorMsg('Brak połączenia z internetem. Zapisz paragon w kolejce offline.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Błąd odczytu paragonu.');
      }
    } finally {
      setIsParsingAi(false);
    }
  };

  const handleConfirmReceipt = async () => {
    if (!selectedSiteId || !receiptPreview) return;
    if (!isOnline) {
      setOfflineFallbackReady('PARAGON_PHOTO');
      setErrorMsg('Brak internetu — zapisz paragon w kolejce offline.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append('siteId', selectedSiteId);
      fd.append('siteName', displaySiteName);
      fd.append('eventDate', eventDate);
      fd.append('driverName', driverName);
      if (driverNoteComment.trim()) fd.append('driverNoteComment', driverNoteComment.trim());
      if (photoPages.length > 0) fd.append('image', photoPages[0].file, 'paragon.jpg');
      fd.append('preParsed', JSON.stringify(receiptPreview));

      const res = await fetchWithQuickRetry('/api/plac/parse-receipt', {
        method: 'POST',
        body: fd,
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Błąd zapisu paragonu.');
      }

      setSubmittedSummary({
        title: '🟢 Paragon zapisany i przekazany do wglądu Konserwatora / Biura',
        date: eventDate,
        site: displaySiteName,
        vendor: receiptPreview.vendor_name || 'Sklep / Punkt',
        modeLabel: `Paragon (${receiptPreview.category})`,
        itemsText: `${receiptPreview.description} • ${receiptPreview.amount_gross.toFixed(2)} zł brutto`,
        extraNote: driverNoteComment.trim() || undefined,
      });
      setStep('DONE');
      await loadData();
    } catch (err: unknown) {
      if (isNetworkFailure(err)) {
        setOfflineFallbackReady('PARAGON_PHOTO');
        setErrorMsg('Zerwano połączenie. Zapisz paragon w kolejce offline.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Błąd wysyłania paragonu.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Transkrypcja wyłącznie do notatki przy zdjęciu lub dyktowania numeru WZ
  const callVoiceHelperForPhoto = async (
    stepMode: 'DOC_NUMBER_VOICE' | 'DOC_NOTE_VOICE',
    blob: Blob
  ) => {
    setIsParsingAi(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append('step', 'FOLLOWUP');
      fd.append('activeSites', JSON.stringify(sites));
      fd.append('knownVendors', JSON.stringify([]));
      fd.append(
        'currentDraft',
        JSON.stringify({
          site_id: selectedSiteId || null,
          site_hint: displaySiteName,
          wz_ref: wzRef || null,
          items: [] as ParsedItem[],
        })
      );
      fd.append('audio', blob, 'voice.webm');

      const res = await fetchWithQuickRetry('/api/plac/driver-wizard-parse', {
        method: 'POST',
        body: fd,
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        wz_ref?: string;
        transcript?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się rozpoznać nagrania.');
      }

      if (stepMode === 'DOC_NUMBER_VOICE') {
        const extractedNo = json.wz_ref || json.transcript?.toUpperCase().trim() || '';
        if (extractedNo) {
          setWzRef(extractedNo);
          if (docPayloads.length > 0) {
            setDocPayloads(prev =>
              prev.map((d, i) =>
                i === activeDocIdx ? { ...d, document: { ...d.document, number: extractedNo } } : d
              )
            );
          }
        }
        return;
      }

      if (json.transcript) {
        setDriverNoteComment(prev =>
          prev.trim() ? `${prev.trim()} • ${json.transcript}` : json.transcript || ''
        );
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd transkrypcji nagrania.');
    } finally {
      setIsParsingAi(false);
    }
  };

  const startRecording = async (
    ctx: 'DOC_NUMBER_VOICE' | 'DOC_NOTE_VOICE'
  ) => {
    setErrorMsg(null);
    setOfflineFallbackReady(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = e => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        stream.getTracks().forEach(t => t.stop());
        await callVoiceHelperForPhoto(ctx, blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingContext(ctx);
      setRecordingSec(0);
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => setRecordingSec(s => s + 1), 1000);
    } catch {
      setErrorMsg('Brak dostępu do mikrofonu. Wpisz tekst ręcznie.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recordingContext) {
      mediaRecorderRef.current.stop();
    }
    setRecordingContext(null);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const { trackLabel, stepNumber, totalSteps } = useMemo(() => {
    if (step === 'START_MODES' || step === 'DONE') {
      return { trackLabel: 'Meldunek Zakupu', stepNumber: 0, totalSteps: 0 };
    }
    if (track === 'WZ') {
      if (step === 'SITE_PICKER') return { trackLabel: 'WZ', stepNumber: 1, totalSteps: 4 };
      if (step === 'PHOTO_CAPTURE') return { trackLabel: 'WZ', stepNumber: 2, totalSteps: 4 };
      if (step === 'DOC_PREVIEW') return { trackLabel: 'WZ', stepNumber: 3, totalSteps: 4 };
      if (step === 'DOC_VOICE_NOTE') return { trackLabel: 'WZ', stepNumber: 4, totalSteps: 4 };
    }
    if (track === 'INVOICE') {
      if (step === 'SITE_PICKER') return { trackLabel: 'Zakup bez WZ', stepNumber: 1, totalSteps: 4 };
      if (step === 'INVOICE_CHOICE') return { trackLabel: 'Zakup bez WZ', stepNumber: 2, totalSteps: 4 };
      if (step === 'PHOTO_CAPTURE') return { trackLabel: 'Zakup bez WZ', stepNumber: 3, totalSteps: 4 };
      if (step === 'KSEF_NO_PAPER') return { trackLabel: 'Faktura na KSeF', stepNumber: 3, totalSteps: 3 };
      if (step === 'DOC_PREVIEW') return { trackLabel: 'Zakup bez WZ', stepNumber: 4, totalSteps: 4 };
      if (step === 'DOC_VOICE_NOTE') return { trackLabel: 'Zakup bez WZ', stepNumber: 4, totalSteps: 4 };
    }
    if (track === 'PARAGON') {
      if (step === 'SITE_PICKER') return { trackLabel: 'Paragon', stepNumber: 1, totalSteps: 4 };
      if (step === 'PHOTO_CAPTURE') return { trackLabel: 'Paragon', stepNumber: 2, totalSteps: 4 };
      if (step === 'PARAGON_PREVIEW') return { trackLabel: 'Paragon', stepNumber: 3, totalSteps: 4 };
      if (step === 'PARAGON_CATEGORY') return { trackLabel: 'Paragon', stepNumber: 4, totalSteps: 4 };
    }
    return { trackLabel: 'Meldunek', stepNumber: 1, totalSteps: 4 };
  }, [step, track]);

  const showSiteBadge =
    Boolean(selectedSiteId) &&
    step !== 'START_MODES' &&
    step !== 'SITE_PICKER' &&
    step !== 'DONE';

  return (
    <WizardShell
      isStart={step === 'START_MODES'}
      trackLabel={trackLabel}
      stepNumber={stepNumber}
      totalSteps={totalSteps}
      onBack={goBack}
      siteName={displaySiteName}
      showSiteBadge={showSiteBadge}
      onChangeSite={
        step !== 'DOC_PREVIEW' && step !== 'DOC_VOICE_NOTE'
          ? () => pushStep('SITE_PICKER')
          : undefined
      }
      isOnline={isOnline}
      pendingQueue={pendingQueue}
      isSyncingQueue={isSyncingQueue}
      onSyncQueue={() => void syncPendingQueue()}
      eventDate={eventDate}
      dateChipText={dateChipText}
      isCustomDate={isCustomDate}
      isDateEditorOpen={isDateEditorOpen}
      onToggleDateEditor={() => setIsDateEditorOpen(v => !v)}
      onSelectDate={d => {
        setEventDate(d);
        setIsDateEditorOpen(false);
      }}
      todayStr={todayStr}
      yesterdayStr={yesterdayStr}
      twoDaysAgoStr={twoDaysAgoStr}
      errorMsg={errorMsg}
      onClearError={() => setErrorMsg(null)}
      offlineFallbackReady={offlineFallbackReady}
      onSaveOfflineFallback={m => void handleSaveToOfflineQueue(m)}
    >
      {step === 'START_MODES' && (
        <>
          {editSuccessToast && (
            <div className="max-w-md mx-auto w-full px-4 pt-3">
              <div
                role="status"
                className="rounded-2xl border border-emerald-500/70 bg-emerald-950/80 px-4 py-3 text-sm font-black text-emerald-200 text-center shadow-lg"
              >
                ✅ {editSuccessToast}
              </div>
            </div>
          )}
          <StartModesStep
            onSelectWz={() => {
              setTrack('WZ');
              setDocPreviewType('WZ');
              pushStep('SITE_PICKER');
            }}
            onSelectInvoice={() => {
              setTrack('INVOICE');
              setDocPreviewType('FAKTURA');
              pushStep('SITE_PICKER');
            }}
            onSelectParagon={() => {
              setTrack('PARAGON');
              pushStep('SITE_PICKER');
            }}
            pendingQueue={pendingQueue}
            isOnline={isOnline}
            isSyncingQueue={isSyncingQueue}
            onSyncQueue={() => void syncPendingQueue()}
            todaySubmissions={todaySubmissions}
            onRefreshToday={() => void loadData()}
            onOpenHistory={() => {
              setEditingHistorySub(null);
              setIsHistoryOpen(true);
            }}
            onEditSubmission={sub => {
              setEditingHistorySub(sub);
              setIsHistoryOpen(true);
            }}
          />
        </>
      )}

      {step === 'SITE_PICKER' && (
        <SitePickerStep
          sites={sites}
          recentNotes={recentNotes}
          selectedSiteId={selectedSiteId}
          siteSearch={siteSearch}
          onSiteSearchChange={setSiteSearch}
          onSelectSite={s => {
            setSelectedSiteId(s.id);
            setSiteHint(s.name);
          }}
          onNext={() =>
            pushStep(track === 'INVOICE' ? 'INVOICE_CHOICE' : 'PHOTO_CAPTURE')
          }
          accent={track === 'INVOICE' ? 'sky' : track === 'PARAGON' ? 'amber' : 'emerald'}
        />
      )}

      {step === 'INVOICE_CHOICE' && (
        <InvoiceChoiceStep
          onSelectPaper={() => pushStep('PHOTO_CAPTURE')}
          onSelectKsef={() => {
            setKsefRepairItemNames([]);
            setKsefRepairAssetId(null);
            setKsefRepairAssetLabel(null);
            setKsefRepairReason('');
            pushStep('KSEF_NO_PAPER');
          }}
        />
      )}

      {step === 'PHOTO_CAPTURE' && (
        <PhotoCaptureStep
          title={
            track === 'PARAGON'
              ? 'Zdjęcie paragonu'
              : docPreviewType === 'FAKTURA'
                ? 'Zdjęcia faktury bez WZ'
                : 'Zdjęcia WZ'
          }
          subtitle={
            track === 'PARAGON'
              ? 'Zrób wyraźne zdjęcie paragonu'
              : 'Kolejne strony dodawaj następnymi zdjęciami'
          }
          photoPages={photoPages}
          isCompressingPhoto={isCompressingPhoto}
          isParsingAi={isParsingAi}
          isOnline={isOnline}
          allowMultiple={track !== 'PARAGON'}
          accent={track === 'INVOICE' ? 'sky' : track === 'PARAGON' ? 'amber' : 'emerald'}
          onAddFiles={files =>
            void handleAddPhotoFiles(files, track === 'PARAGON' ? 'RECEIPT' : 'DOCUMENT')
          }
          onRemovePage={handleRemovePhotoPage}
          onSubmitOnline={() => {
            if (track === 'PARAGON') void handleReadReceiptPreview();
            else void handleReadDocumentPreview(docPreviewType);
          }}
          onSaveOffline={() => {
            const mode: OfflineMeldunekMode =
              track === 'PARAGON'
                ? 'PARAGON_PHOTO'
                : docPreviewType === 'FAKTURA'
                  ? 'INVOICE_PHOTO'
                  : 'WZ_PHOTO';
            void handleSaveToOfflineQueue(mode);
          }}
          onSkipPreview={
            track !== 'PARAGON'
              ? () => {
                setDocPayloads([]);
                setVendorChecks([]);
                setActiveDocIdx(0);
                pushStep('DOC_VOICE_NOTE');
              }
              : undefined
          }
          onBackToChoice={track === 'INVOICE' ? () => pushStep('INVOICE_CHOICE') : undefined}
        />
      )}

      {step === 'KSEF_NO_PAPER' && (
        <KsefNoPaperStep
          siteId={selectedSiteId}
          siteName={displaySiteName}
          sites={sites}
          eventDate={eventDate}
          onChangeEventDate={setEventDate}
          vendorHint={ksefVendorHint}
          onChangeVendorHint={setKsefVendorHint}
          items={ksefItems}
          onSetItems={setKsefItems}
          onAddItems={newItems => setKsefItems(prev => [...prev, ...newItems])}
          onRemoveItem={idx => setKsefItems(prev => prev.filter((_, i) => i !== idx))}
          draftItemText={ksefDraftItemText}
          onChangeDraftItemText={setKsefDraftItemText}
          extraNote={ksefExtraNote}
          onChangeExtraNote={setKsefExtraNote}
          isRepairExpense={ksefIsRepair}
          onToggleRepairExpense={setKsefIsRepair}
          repairItemNames={ksefRepairItemNames}
          onChangeRepairItemNames={setKsefRepairItemNames}
          repairAssetId={ksefRepairAssetId}
          repairAssetLabel={ksefRepairAssetLabel}
          onChangeRepairAsset={(id, label) => {
            setKsefRepairAssetId(id);
            setKsefRepairAssetLabel(label);
          }}
          repairReason={ksefRepairReason}
          onChangeRepairReason={setKsefRepairReason}
          submitting={submitting}
          isOnline={isOnline}
          onSubmitOnline={(effectiveItems, isRepairOverride) =>
            void handleSubmitKsefNoPaper(effectiveItems, isRepairOverride)
          }
          onSaveOffline={(effectiveItems, isRepairOverride) =>
            void handleSaveToOfflineQueue('KSEF_VOICE', effectiveItems, isRepairOverride)
          }
        />
      )}

      {step === 'DOC_PREVIEW' && docPayloads.length > 0 && (
        <DocPreviewStep
          docType={docPreviewType}
          docPayloads={docPayloads}
          vendorChecks={vendorChecks}
          activeDocIdx={activeDocIdx}
          onSelectDocIdx={setActiveDocIdx}
          wzRef={wzRef}
          eventDate={eventDate}
          recordingContext={recordingContext}
          recordingSec={recordingSec}
          accent={docPreviewType === 'FAKTURA' ? 'sky' : 'emerald'}
          onChangeWzRef={val => {
            if (docPayloads.length === 1) setWzRef(val);
            setDocPayloads(prev =>
              prev.map((d, i) =>
                i === activeDocIdx
                  ? { ...d, document: { ...d.document, number: val || null } }
                  : d
              )
            );
          }}
          onToggleRecordDocNumber={() =>
            recordingContext === 'DOC_NUMBER_VOICE'
              ? stopRecording()
              : void startRecording('DOC_NUMBER_VOICE')
          }
          onChangeSeller={val =>
            setDocPayloads(prev =>
              prev.map((d, i) =>
                i === activeDocIdx
                  ? {
                    ...d,
                    document: { ...d.document, seller: { ...d.document.seller, name: val } },
                  }
                  : d
              )
            )
          }
          onChangeIssueDate={val =>
            setDocPayloads(prev =>
              prev.map((d, i) =>
                i === activeDocIdx ? { ...d, document: { ...d.document, issue_date: val } } : d
              )
            )
          }
          onChangeTotalNet={val =>
            setDocPayloads(prev =>
              prev.map((d, i) =>
                i === activeDocIdx ? { ...d, totals: { ...d.totals, total_net: val } } : d
              )
            )
          }
          onChangeItem={(idx, patch) =>
            setDocPayloads(prev =>
              prev.map((d, i) =>
                i === activeDocIdx
                  ? {
                    ...d,
                    items: d.items.map((item, itemIdx) =>
                      itemIdx === idx ? { ...item, ...patch } : item
                    ),
                  }
                  : d
              )
            )
          }
          onNext={() => pushStep('DOC_VOICE_NOTE')}
        />
      )}

      {step === 'DOC_VOICE_NOTE' && (
        <VoiceNoteStep
          driverNoteComment={driverNoteComment}
          onChangeComment={setDriverNoteComment}
          availableDocNumbers={docPayloads
            .map(d => d.document?.number || '')
            .filter(Boolean)}
          selectedDocNumber={noteTargetDocNo}
          onSelectDocNumber={setNoteTargetDocNo}
          recordingContext={recordingContext}
          recordingSec={recordingSec}
          isParsingAi={isParsingAi}
          submitting={submitting}
          accent={docPreviewType === 'FAKTURA' ? 'sky' : 'emerald'}
          onToggleRecord={() =>
            recordingContext === 'DOC_NOTE_VOICE'
              ? stopRecording()
              : void startRecording('DOC_NOTE_VOICE')
          }
          onSendWithNote={() => void handleConfirmDocumentToBiuro(false)}
          onSendWithoutNote={() => void handleConfirmDocumentToBiuro(true)}
        />
      )}

      {step === 'PARAGON_PREVIEW' && receiptPreview && (
        <ParagonPreviewStep
          receiptPreview={receiptPreview}
          driverNoteComment={driverNoteComment}
          onChangeAmount={val =>
            setReceiptPreview(prev => (prev ? { ...prev, amount_gross: val } : prev))
          }
          onChangeVendor={val =>
            setReceiptPreview(prev => (prev ? { ...prev, vendor_name: val } : prev))
          }
          onChangeDescription={val =>
            setReceiptPreview(prev => (prev ? { ...prev, description: val } : prev))
          }
          onChangeComment={setDriverNoteComment}
          onNext={() => pushStep('PARAGON_CATEGORY')}
        />
      )}

      {step === 'PARAGON_CATEGORY' && receiptPreview && (
        <ParagonCategoryStep
          selectedCategory={receiptPreview.category}
          submitting={submitting}
          onSelectCategory={cat =>
            setReceiptPreview(prev => (prev ? { ...prev, category: cat } : prev))
          }
          onSubmit={() => void handleConfirmReceipt()}
        />
      )}

      {step === 'DONE' && submittedSummary && (
        <DoneStep summary={submittedSummary} onNewReport={resetAll} />
      )}

      <DriverHistoryModal
        isOpen={isHistoryOpen}
        onClose={() => {
          setIsHistoryOpen(false);
          setEditingHistorySub(null);
        }}
        uid={user?.uid || ''}
        driverName={driverName}
        sites={sites}
        todayStr={todayStr}
        yesterdayStr={yesterdayStr}
        twoDaysAgoStr={twoDaysAgoStr}
        initialEditingSubmission={editingHistorySub}
        onUpdated={() => loadData()}
        onEditSaved={msg => {
          setIsHistoryOpen(false);
          setEditingHistorySub(null);
          setStep('START_MODES');
          setStepHistory([]);
          setEditSuccessToast(msg);
          setTimeout(() => setEditSuccessToast(null), 5000);
        }}
      />
    </WizardShell>
  );
}
