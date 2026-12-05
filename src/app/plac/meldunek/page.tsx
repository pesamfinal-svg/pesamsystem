'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { useAuth } from '@/lib/auth/AuthContext';
import { compressPlacImage } from '@/lib/plac/image-compress';
import {
  enqueuePendingMeldunek,
  listPendingMeldunki,
  loadOfflineCache,
  removePendingMeldunek,
  saveOfflineCache,
  updatePendingMeldunekStatus,
  type OfflineMeldunekMode,
  type PendingMeldunek,
} from '@/lib/db/plac-offline-db';
import type { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';

import {
  DEFAULT_VENDOR_TILES,
  type DriverNoteItem,
  type ParsedItem,
  type PhotoPage,
  type ReceiptPreviewData,
  type RecordingContext,
  type SiteOption,
  type SubmittedSummary,
  type VendorTile,
  type WizardStepId,
  type WizardTrack,
} from '@/components/plac/meldunek/types';
import { WizardShell } from '@/components/plac/meldunek/WizardShell';
import { StartModesStep } from '@/components/plac/meldunek/StartModesStep';
import { SitePickerStep } from '@/components/plac/meldunek/SitePickerStep';
import { InputMethodChoiceStep, InvoiceChoiceStep } from '@/components/plac/meldunek/ChoiceSteps';
import { PhotoCaptureStep } from '@/components/plac/meldunek/PhotoCaptureStep';
import { DocPreviewStep } from '@/components/plac/meldunek/DocPreviewStep';
import { VoiceNoteStep } from '@/components/plac/meldunek/VoiceNoteStep';
import { ParagonCategoryStep, ParagonPreviewStep } from '@/components/plac/meldunek/ParagonSteps';
import {
  VoiceQuestionStep,
  VoiceSpeakStep,
  VoiceSummaryStep,
  type VoiceMissingKind,
} from '@/components/plac/meldunek/VoiceFlowSteps';
import { DoneStep } from '@/components/plac/meldunek/DoneStep';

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

  // Dane ze źródeł Firestore + cache offline
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [vendorTiles, setVendorTiles] = useState<VendorTile[]>(DEFAULT_VENDOR_TILES);
  const [recentNotes, setRecentNotes] = useState<DriverNoteItem[]>([]);

  // Status sieci i kolejka offline (Dexie)
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [pendingQueue, setPendingQueue] = useState<PendingMeldunek[]>([]);
  const [isSyncingQueue, setIsSyncingQueue] = useState<boolean>(false);
  const [offlineFallbackReady, setOfflineFallbackReady] = useState<OfflineMeldunekMode | null>(null);

  // Nawigacja kreatora (maszyna kroków + historia bez utraty danych)
  const [track, setTrack] = useState<WizardTrack>('WZ');
  const [step, setStep] = useState<WizardStepId>('START_MODES');
  const [stepHistory, setStepHistory] = useState<WizardStepId[]>([]);
  const [forcedQuestion, setForcedQuestion] = useState<VoiceMissingKind | null>(null);
  const [wzRefSkipped, setWzRefSkipped] = useState(false);

  // Data zdarzenia
  const [eventDate, setEventDate] = useState<string>(() => getLocalDateStr(0));
  const [isDateEditorOpen, setIsDateEditorOpen] = useState(false);

  // Wybór budowy / hurtowni / trybu
  const [siteSearch, setSiteSearch] = useState('');
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [siteHint, setSiteHint] = useState('');
  const [siteCandidates, setSiteCandidates] = useState<SiteOption[]>([]);

  const [vendorHint, setVendorHint] = useState('');
  const [vendorNipHint, setVendorNipHint] = useState<string | null>(null);
  const [customVendorMode, setCustomVendorMode] = useState(false);

  const [purchaseMode, setPurchaseMode] = useState<'' | 'DIRECT_KSEF' | 'WZ_DELIVERY'>('');
  const [wzRef, setWzRef] = useState('');

  // Zdjęcia wielostronicowe (WZ / Faktura papierowa / Paragon)
  const [photoPages, setPhotoPages] = useState<PhotoPage[]>([]);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [docPreviewType, setDocPreviewType] = useState<'WZ' | 'FAKTURA'>('WZ');
  const [docPayloads, setDocPayloads] = useState<CanonicalIngestPayload[]>([]);
  const [activeDocIdx, setActiveDocIdx] = useState(0);
  const [driverNoteComment, setDriverNoteComment] = useState('');
  const [noteTargetDocNo, setNoteTargetDocNo] = useState('');

  // Paragon
  const [receiptPreview, setReceiptPreview] = useState<ReceiptPreviewData | null>(null);
  const [receiptVoiceBlob, setReceiptVoiceBlob] = useState<Blob | null>(null);

  // Ścieżka głosowa
  const [rawText, setRawText] = useState('');
  const [manualItemInput, setManualItemInput] = useState('');
  const [declaredLineCount, setDeclaredLineCount] = useState<number | null>(null);
  const [parsedItems, setParsedItems] = useState<ParsedItem[]>([]);
  const [isRepairExpense, setIsRepairExpense] = useState(false);
  const [purposeNote, setPurposeNote] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  // Nagrywanie audio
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
    const cachedVendors = await loadOfflineCache<VendorTile[]>('vendors');
    if (cachedVendors && cachedVendors.length > 0) {
      setVendorTiles(cachedVendors);
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }

    try {
      const q = query(collection(db, 'sites'), orderBy('name', 'asc'));
      const snap = await getDocs(q);
      const loaded = snap.docs.map(d => ({
        id: d.id,
        name: (d.data() as any).name || d.id,
        location: (d.data() as any).location,
      }));
      if (loaded.length > 0) {
        setSites(loaded);
        await saveOfflineCache('sites', loaded);
      }
    } catch {
      // keep cached sites
    }

    try {
      const vrSnap = await getDocs(collection(db, 'biuro_vendor_rules'));
      const dynamicVendors: VendorTile[] = [];
      vrSnap.docs.forEach(d => {
        const data = d.data() as any;
        if (data.is_active === false) return;
        const name = (data.vendor_name_pattern || '').trim();
        const nip = (data.vendor_nip || '').replace(/\D/g, '') || null;
        if (name) {
          dynamicVendors.push({ label: name, vendor_hint: name, vendor_nip_hint: nip });
        }
      });

      if (dynamicVendors.length > 0) {
        const merged: VendorTile[] = [...DEFAULT_VENDOR_TILES];
        for (const dv of dynamicVendors) {
          const existingIdx = merged.findIndex(
            m =>
              m.vendor_hint.toLowerCase().includes(dv.vendor_hint.toLowerCase()) ||
              dv.vendor_hint.toLowerCase().includes(m.vendor_hint.toLowerCase())
          );
          if (existingIdx >= 0) {
            if (!merged[existingIdx].vendor_nip_hint && dv.vendor_nip_hint) {
              merged[existingIdx] = {
                ...merged[existingIdx],
                vendor_nip_hint: dv.vendor_nip_hint,
              };
            }
          } else {
            merged.push(dv);
          }
        }
        setVendorTiles(merged);
        await saveOfflineCache('vendors', merged);
      }
    } catch {
      // keep cached vendors
    }

    try {
      const resNotes = await fetch('/api/biuro/driver-note');
      const jsonNotes = await resNotes.json();
      if (jsonNotes.success && Array.isArray(jsonNotes.data)) {
        setRecentNotes(jsonNotes.data.slice(0, 5));
      }
    } catch {
      // ignore offline
    }
  }, []);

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
        if (item.event_date) fd.append('explicitEventDate', item.event_date);
        if (item.wz_ref) fd.append('explicitWzRef', item.wz_ref);
        fd.append('driverConfirmedPhoto', 'true');
        fd.append('driverName', item.driver_name);
        if (item.driver_note_comment) fd.append('driverNoteComment', item.driver_note_comment);

        const res = await fetchWithQuickRetry('/api/biuro/process-document', {
          method: 'POST',
          body: fd,
        });
        const json = await res.json();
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
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Błąd synchronizacji paragonu.');
        }
        return;
      }

      // WZ_VOICE lub KSEF_VOICE
      const parseFd = new FormData();
      parseFd.append('step', 'FULL');
      parseFd.append('activeSites', JSON.stringify(sites));
      parseFd.append('knownVendors', JSON.stringify(vendorTiles.map(v => v.vendor_hint)));
      if (item.audio_blob) parseFd.append('audio', item.audio_blob, 'voice.webm');
      if (item.raw_text) parseFd.append('text', item.raw_text);

      let parsedItemsFromVoice: ParsedItem[] = [];
      let finalTranscript = item.raw_text;
      let finalVendor = item.vendor_hint;
      let finalWzRef = item.wz_ref;
      let finalDlc: number | null = null;
      let finalRepair = false;
      let finalPurpose: string | null = null;

      if (item.audio_blob || item.raw_text) {
        try {
          const resParse = await fetchWithQuickRetry('/api/plac/driver-wizard-parse', {
            method: 'POST',
            body: parseFd,
          });
          const jsonParse = await resParse.json();
          if (resParse.ok && jsonParse.success) {
            if (jsonParse.transcript) finalTranscript = jsonParse.transcript;
            if (!finalVendor && jsonParse.vendor_hint) finalVendor = jsonParse.vendor_hint;
            if (!finalWzRef && jsonParse.wz_ref) finalWzRef = jsonParse.wz_ref;
            if (Array.isArray(jsonParse.items)) parsedItemsFromVoice = jsonParse.items;
            if (typeof jsonParse.declared_line_count === 'number') {
              finalDlc = jsonParse.declared_line_count;
            }
            finalRepair = Boolean(jsonParse.is_repair_expense);
            finalPurpose = jsonParse.purpose_note || null;
          }
        } catch {
          // Fallback do bezpośredniego zapisu w driver-note
        }
      }

      const noteFd = new FormData();
      if (item.audio_blob) noteFd.append('audio', item.audio_blob, 'meldunek.webm');
      noteFd.append('raw_text', finalTranscript || `Meldunek offline (${item.site_name})`);
      if (finalWzRef) noteFd.append('wz_ref', finalWzRef);
      noteFd.append('purchase_mode', item.mode === 'KSEF_VOICE' ? 'DIRECT_KSEF' : 'WZ_DELIVERY');
      noteFd.append('driver_name', item.driver_name);
      noteFd.append('event_date', item.event_date);
      if (item.site_id) noteFd.append('site_id', item.site_id);
      if (item.site_name) noteFd.append('site_name', item.site_name);
      if (finalVendor) noteFd.append('vendor_hint', finalVendor);
      if (item.vendor_nip_hint) noteFd.append('vendor_nip_hint', item.vendor_nip_hint);
      if (finalDlc) noteFd.append('declared_line_count', String(finalDlc));
      if (parsedItemsFromVoice.length > 0) {
        noteFd.append('pre_parsed_items', JSON.stringify(parsedItemsFromVoice));
        noteFd.append('skip_ai', 'true');
      }
      if (finalRepair) {
        noteFd.append('is_repair_expense', 'true');
        if (finalPurpose) noteFd.append('purpose_note', finalPurpose);
      }

      const resNote = await fetchWithQuickRetry('/api/biuro/driver-note', {
        method: 'POST',
        body: noteFd,
      });
      const jsonNote = await resNote.json();
      if (!resNote.ok || !jsonNote.success) {
        throw new Error(jsonNote.error || 'Błąd synchronizacji meldunku.');
      }
    },
    [sites, vendorTiles]
  );

  const syncPendingQueue = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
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
        } catch (err: any) {
          await updatePendingMeldunekStatus(
            item.id,
            'ERROR',
            err?.message || 'Błąd wysyłania'
          );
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
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const selectedSiteObj = sites.find(s => s.id === selectedSiteId);
  const displaySiteName = selectedSiteObj?.name || siteHint || 'Brak budowy';
  const dateChipText = formatShortDateChip(eventDate, todayStr);
  const isCustomDate = eventDate !== todayStr;

  const resetAll = () => {
    setStep('START_MODES');
    setStepHistory([]);
    setForcedQuestion(null);
    setWzRefSkipped(false);
    setSelectedSiteId('');
    setSiteHint('');
    setSiteSearch('');
    setSiteCandidates([]);
    setVendorHint('');
    setVendorNipHint(null);
    setCustomVendorMode(false);
    setPurchaseMode('');
    setWzRef('');
    photoPages.forEach(p => URL.revokeObjectURL(p.previewUrl));
    setPhotoPages([]);
    setDocPayloads([]);
    setActiveDocIdx(0);
    setDriverNoteComment('');
    setNoteTargetDocNo('');
    setReceiptPreview(null);
    setReceiptVoiceBlob(null);
    setRawText('');
    setManualItemInput('');
    setDeclaredLineCount(null);
    setParsedItems([]);
    setIsRepairExpense(false);
    setPurposeNote(null);
    setAudioBlob(null);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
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

  // Dodawanie stron zdjęć z kompresją <canvas>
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
        const compressed = await compressPlacImage(rawFile, preset);
        const previewUrl = URL.createObjectURL(compressed);
        added.push({ file: compressed, previewUrl });
      }
      if (preset === 'RECEIPT') {
        photoPages.forEach(p => URL.revokeObjectURL(p.previewUrl));
        setPhotoPages(added.slice(0, 1));
      } else {
        setPhotoPages(prev => [...prev, ...added]);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Nie udało się przygotować zdjęcia.');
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

  // Zapis do kolejki offline (Dexie) bez utraty zdjęć/nagrania
  const handleSaveToOfflineQueue = async (mode: OfflineMeldunekMode) => {
    const id = `OFF-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const chosenSite = sites.find(s => s.id === selectedSiteId);
    const effectiveSiteName = chosenSite?.name || siteHint.trim() || 'Nie wybrano';

    const pendingItem: PendingMeldunek = {
      id,
      mode,
      event_date: eventDate,
      site_id: selectedSiteId,
      site_name: effectiveSiteName,
      wz_ref: wzRef.trim().toUpperCase(),
      vendor_hint: vendorHint.trim(),
      vendor_nip_hint: vendorNipHint,
      raw_text: rawText.trim(),
      driver_note_comment: driverNoteComment.trim(),
      driver_name: driverName,
      audio_blob: mode === 'PARAGON_VOICE' ? receiptVoiceBlob : audioBlob,
      image_blobs: photoPages.map(p => p.file),
      status: 'PENDING_SYNC',
      error_msg: null,
      created_at: new Date().toISOString(),
    };

    await enqueuePendingMeldunek(pendingItem);
    await refreshPendingQueue();

    setSubmittedSummary({
      title: 'Zapisano w kolejce offline (IndexedDB)',
      date: eventDate,
      site: effectiveSiteName,
      vendor:
        vendorHint.trim() ||
        docPayloads[0]?.document?.seller?.name ||
        'Zostanie odczytany po powrocie sieci',
      modeLabel: `Kolejka offline (${mode})`,
      wzRef: wzRef.trim() || undefined,
      itemsText: `${
        photoPages.length > 0 ? `${photoPages.length} str. zdjęć` : 'Nagranie / tekst'
      } — wyśle się automatycznie po odzyskaniu zasięgu.`,
    });
    setStep('DONE');
  };

  // Odczyt zdjęcia WZ lub Faktury papierowej (previewOnly=true)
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
      if (eventDate) fd.append('explicitEventDate', eventDate);
      if (wzRef.trim()) fd.append('explicitWzRef', wzRef.trim());

      const res = await fetchWithQuickRetry(
        '/api/biuro/process-document',
        {
          method: 'POST',
          body: fd,
        },
        120000,
        0
      );
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Nie udało się odczytać dokumentu.');
      }

      const rawDocs: CanonicalIngestPayload[] = [
        json.data as CanonicalIngestPayload,
        ...(Array.isArray(json.extra_payloads) ? (json.extra_payloads as CanonicalIngestPayload[]) : []),
      ];
      const normalizedDocs = rawDocs.map((p, idx) => ({
        ...p,
        document: {
          ...p.document,
          type: docType,
          number: (idx === 0 && wzRef.trim()) ? wzRef.trim() : p.document?.number || null,
          target_site_hint: displaySiteName,
        },
      }));
      setDocPayloads(normalizedDocs);
      setActiveDocIdx(0);
      if (normalizedDocs[0]?.document?.number) setWzRef(normalizedDocs[0].document.number);
      pushStep('DOC_PREVIEW');
    } catch (err: any) {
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
        setErrorMsg(err?.message || 'Błąd odczytu dokumentu.');
      }
    } finally {
      setIsParsingAi(false);
    }
  };

  // Zatwierdzenie i wysyłka odczytanego WZ / Faktury do Biura (lub bez podglądu AI)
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
      if (eventDate) fd.append('explicitEventDate', eventDate);
      const effectiveWzRef =
        updatedPayloads.length === 1
          ? wzRef.trim() || updatedPayloads[0]?.document.number || ''
          : updatedPayloads.map(d => d.document.number).filter(Boolean).join(', ');
      if (effectiveWzRef && updatedPayloads.length <= 1) {
        fd.append('explicitWzRef', effectiveWzRef);
      }
      fd.append('driverConfirmedPhoto', 'true');
      fd.append('driverName', driverName);
      if (effectiveComment) {
        fd.append('driverNoteComment', effectiveComment);
        if (noteTargetDocNo) {
          fd.append('driverNoteTargetDocNo', noteTargetDocNo);
        }
      }

      const res = await fetchWithQuickRetry(
        '/api/biuro/process-document',
        {
          method: 'POST',
          body: fd,
        },
        120000,
        0
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się wysłać dokumentu do Biura.');
      }

      const totalItemsCount = updatedPayloads.reduce((sum, d) => sum + d.items.length, 0);
      const totalNetSum = updatedPayloads.reduce(
        (sum, d) => sum + (d.totals?.total_net ?? 0),
        0
      );

      setSubmittedSummary({
        title:
          updatedPayloads.length > 1
            ? `${updatedPayloads.length} dokumenty (${docPreviewType}) wysłane do Biura`
            : `${docPreviewType === 'WZ' ? 'WZ' : 'Faktura'} wysłana do Biura (100% budowa)`,
        date: updatedPayloads[0]?.document.issue_date || eventDate,
        site: displaySiteName,
        vendor: updatedPayloads[0]?.document.seller?.name || 'Rozpoznawany przez Biuro AI',
        modeLabel:
          docPreviewType === 'WZ'
            ? `WZ (${photoPages.length} str.)`
            : `Faktura papierowa (${photoPages.length} str.)`,
        wzRef: effectiveWzRef || undefined,
        itemsText:
          updatedPayloads.length > 0
            ? `${totalItemsCount} poz. • Suma netto: ${totalNetSum.toFixed(2)} zł`
            : `${photoPages.length} str. wysłane do przetworzenia w Biurze`,
        extraNote: effectiveComment || undefined,
      });
      setStep('DONE');
      await loadData();
    } catch (err: any) {
      const actuallyOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      if (actuallyOffline || isNetworkFailure(err)) {
        setOfflineFallbackReady(offlineMode);
        setErrorMsg(
          actuallyOffline
            ? 'Brak zasięgu podczas wysyłki. Zdjęcia są bezpieczne — zapisz je w kolejce offline.'
            : 'Wysyłka trwała zbyt długo lub przerwano połączenie. Możesz zapisać paczkę w kolejce offline.'
        );
      } else {
        setErrorMsg(err?.message || 'Błąd wysyłki do Biura.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Ścieżka C: Odczyt Paragonu (zdjęcie lub głos) -> PARAGON_PREVIEW
  const handleReadReceiptPreview = async (opts: { audio?: Blob; textOnly?: string }) => {
    if (!selectedSiteId) {
      setErrorMsg('Najpierw wybierz budowę.');
      return;
    }
    const mode: OfflineMeldunekMode = photoPages.length > 0 ? 'PARAGON_PHOTO' : 'PARAGON_VOICE';
    if (!isOnline) {
      setOfflineFallbackReady(mode);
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
      if (photoPages.length > 0) {
        fd.append('image', photoPages[0].file, 'paragon.jpg');
      }
      if (opts.audio) {
        fd.append('audio', opts.audio, 'paragon.webm');
      }
      if (opts.textOnly || driverNoteComment.trim()) {
        fd.append('text', [opts.textOnly, driverNoteComment.trim()].filter(Boolean).join(' • '));
      }

      const res = await fetchWithQuickRetry('/api/plac/parse-receipt', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Nie udało się odczytać paragonu.');
      }
      setReceiptPreview(json.data as ReceiptPreviewData);
      if (json.data.transcript && !driverNoteComment.trim()) {
        setDriverNoteComment(json.data.transcript);
      }
      pushStep('PARAGON_PREVIEW');
    } catch (err: any) {
      if (isNetworkFailure(err)) {
        setOfflineFallbackReady(mode);
        setErrorMsg('Brak połączenia z internetem. Zapisz paragon w kolejce offline.');
      } else {
        setErrorMsg(err?.message || 'Błąd odczytu paragonu.');
      }
    } finally {
      setIsParsingAi(false);
    }
  };

  const handleConfirmReceipt = async () => {
    if (!selectedSiteId || !receiptPreview) return;
    const mode: OfflineMeldunekMode = photoPages.length > 0 ? 'PARAGON_PHOTO' : 'PARAGON_VOICE';
    if (!isOnline) {
      setOfflineFallbackReady(mode);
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
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Błąd zapisu paragonu.');
      }

      setSubmittedSummary({
        title: 'Paragon wysłany do akceptacji Konserwatora i podglądu Biura',
        date: eventDate,
        site: displaySiteName,
        vendor: receiptPreview.vendor_name || 'Sklep / Punkt',
        modeLabel: `Paragon (${receiptPreview.category})`,
        itemsText: `${receiptPreview.description} • ${receiptPreview.amount_gross.toFixed(2)} zł brutto`,
        extraNote: driverNoteComment.trim() || undefined,
      });
      setStep('DONE');
      await loadData();
    } catch (err: any) {
      if (isNetworkFailure(err)) {
        setOfflineFallbackReady(mode);
        setErrorMsg('Zerwano połączenie. Zapisz paragon w kolejce offline.');
      } else {
        setErrorMsg(err?.message || 'Błąd wysyłania paragonu.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const matchVendorTile = (hint: string) => {
    const lower = hint.toLowerCase();
    return vendorTiles.find(
      v =>
        v.vendor_hint.toLowerCase().includes(lower) ||
        lower.includes(v.vendor_hint.toLowerCase()) ||
        v.vendor_hint
          .toLowerCase()
          .split(/[/,\s-]+/)
          .some(tok => tok.length >= 4 && lower.includes(tok))
    );
  };

  const isSiteCertain =
    Boolean(selectedSiteId) || (Boolean(siteHint.trim()) && siteCandidates.length <= 1);
  const isSiteAmbiguous = !selectedSiteId && siteCandidates.length > 1;
  const isVendorOk = Boolean(vendorHint.trim());
  const isModeOk = purchaseMode === 'DIRECT_KSEF' || purchaseMode === 'WZ_DELIVERY';

  const getNextMissingVoiceQuestion = (opts?: {
    siteCertain?: boolean;
    siteAmbiguous?: boolean;
    vendorOk?: boolean;
    modeOk?: boolean;
    modeVal?: '' | 'DIRECT_KSEF' | 'WZ_DELIVERY';
    wzRefVal?: string;
    wzSkippedVal?: boolean;
  }): VoiceMissingKind | null => {
    const sc = opts?.siteCertain ?? isSiteCertain;
    const sa = opts?.siteAmbiguous ?? isSiteAmbiguous;
    const vo = opts?.vendorOk ?? isVendorOk;
    const mo = opts?.modeOk ?? isModeOk;
    const mv = opts?.modeVal ?? purchaseMode;
    const wr = opts?.wzRefVal ?? wzRef;
    const ws = opts?.wzSkippedVal ?? wzRefSkipped;

    if (!sc || sa) return 'site';
    if (!vo) return 'vendor';
    if (!mo) return 'mode';
    if (mv === 'WZ_DELIVERY' && !wr.trim() && !ws) return 'wz_ref';
    return null;
  };

  const callWizardParse = async (opts: {
    stepMode: 'FULL' | 'FOLLOWUP' | 'WZ_REF' | 'DOC_NUMBER_VOICE' | 'DOC_NOTE_VOICE';
    blob?: Blob;
    text?: string;
  }) => {
    const offlineMode: OfflineMeldunekMode =
      purchaseMode === 'WZ_DELIVERY' ? 'WZ_VOICE' : 'KSEF_VOICE';

    if (!isOnline && (opts.stepMode === 'FULL' || opts.stepMode === 'FOLLOWUP')) {
      setOfflineFallbackReady(offlineMode);
      setErrorMsg('Brak internetu — możesz zapisać nagranie w kolejce offline.');
      return;
    }

    setIsParsingAi(true);
    setErrorMsg(null);
    setOfflineFallbackReady(null);

    try {
      const fd = new FormData();
      fd.append('step', opts.stepMode === 'FULL' ? 'FULL' : 'FOLLOWUP');
      fd.append('activeSites', JSON.stringify(sites));
      fd.append('knownVendors', JSON.stringify(vendorTiles.map(v => v.vendor_hint)));

      if (opts.stepMode !== 'FULL') {
        fd.append(
          'currentDraft',
          JSON.stringify({
            site_id: selectedSiteId || null,
            site_hint: siteHint || null,
            vendor_hint: vendorHint || null,
            purchase_mode: purchaseMode || null,
            wz_ref: wzRef || null,
            declared_line_count: declaredLineCount,
            items: parsedItems,
            is_repair_expense: isRepairExpense,
            purpose_note: purposeNote,
          })
        );
      }

      if (opts.blob) fd.append('audio', opts.blob, 'voice.webm');
      if (opts.text) fd.append('text', opts.text);

      const res = await fetchWithQuickRetry('/api/plac/driver-wizard-parse', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się przeanalizować nagrania.');
      }

      if (opts.stepMode === 'WZ_REF' || opts.stepMode === 'DOC_NUMBER_VOICE') {
        const extractedNo = json.wz_ref || json.transcript?.toUpperCase().trim() || '';
        if (extractedNo) {
          setWzRef(extractedNo);
          if (opts.stepMode === 'DOC_NUMBER_VOICE' && docPayloads.length > 0) {
            setDocPayloads(prev =>
              prev.map((d, i) =>
                i === activeDocIdx ? { ...d, document: { ...d.document, number: extractedNo } } : d
              )
            );
          }
        }
        return;
      }

      if (opts.stepMode === 'DOC_NOTE_VOICE') {
        if (json.transcript) {
          setDriverNoteComment(prev =>
            prev.trim() ? `${prev.trim()} • ${json.transcript}` : json.transcript
          );
        }
        return;
      }

      let nextSiteId = selectedSiteId;
      let nextSiteHint = siteHint;
      let nextCandidates = siteCandidates;

      const cands: SiteOption[] = Array.isArray(json.site_candidates) ? json.site_candidates : [];
      if (json.site_id && !selectedSiteId) {
        nextSiteId = json.site_id;
        nextSiteHint = json.site_hint || '';
        nextCandidates = [];
      } else if (json.site_id && opts.stepMode === 'FULL') {
        nextSiteId = json.site_id;
        nextSiteHint = json.site_hint || '';
        nextCandidates = [];
      } else if (cands.length > 1 && !selectedSiteId) {
        nextSiteHint = json.site_hint || '';
        nextCandidates = cands;
      } else if (json.site_hint && !selectedSiteId) {
        nextSiteHint = json.site_hint;
      }

      setSelectedSiteId(nextSiteId);
      setSiteHint(nextSiteHint);
      setSiteCandidates(nextCandidates);

      let nextVendor = vendorHint;
      if (json.vendor_hint) {
        const matchedTile = matchVendorTile(json.vendor_hint);
        nextVendor = matchedTile ? matchedTile.vendor_hint : json.vendor_hint;
        setVendorHint(nextVendor);
        setVendorNipHint(matchedTile?.vendor_nip_hint || null);
      }

      let nextMode = purchaseMode;
      if (json.purchase_mode === 'DIRECT_KSEF' || json.purchase_mode === 'WZ_DELIVERY') {
        nextMode = json.purchase_mode;
        setPurchaseMode(nextMode);
      }

      let nextWzRef = wzRef;
      if (json.wz_ref) {
        nextWzRef = json.wz_ref;
        setWzRef(nextWzRef);
      }

      if (json.transcript) {
        setRawText(prev =>
          opts.stepMode === 'FOLLOWUP' && prev.trim()
            ? `${prev.trim()} • ${json.transcript}`
            : json.transcript
        );
      }
      if (typeof json.declared_line_count === 'number' && json.declared_line_count > 0) {
        setDeclaredLineCount(json.declared_line_count);
      }
      if (Array.isArray(json.items)) {
        setParsedItems(json.items);
      }
      if (typeof json.is_repair_expense === 'boolean') {
        setIsRepairExpense(prev => prev || json.is_repair_expense);
      }
      if (json.purpose_note) {
        setPurposeNote(json.purpose_note);
      }

      setForcedQuestion(null);
      const nextSiteCertain =
        Boolean(nextSiteId) || (Boolean(nextSiteHint.trim()) && nextCandidates.length <= 1);
      const nextSiteAmbiguous = !nextSiteId && nextCandidates.length > 1;
      const missing = getNextMissingVoiceQuestion({
        siteCertain: nextSiteCertain,
        siteAmbiguous: nextSiteAmbiguous,
        vendorOk: Boolean(nextVendor.trim()),
        modeOk: nextMode === 'DIRECT_KSEF' || nextMode === 'WZ_DELIVERY',
        modeVal: nextMode,
        wzRefVal: nextWzRef,
      });

      if (opts.stepMode === 'FULL') {
        pushStep(missing ? 'VOICE_QUESTION' : 'VOICE_SUMMARY');
      } else if (missing) {
        setStep('VOICE_QUESTION');
      } else {
        setStep('VOICE_SUMMARY');
      }
    } catch (err: any) {
      if (isNetworkFailure(err)) {
        setOfflineFallbackReady(offlineMode);
        setErrorMsg(
          'Brak zasięgu lub błąd sieci. Nagranie jest zapisane — zapisz je w kolejce offline.'
        );
      } else {
        setErrorMsg(err?.message || 'Błąd analizy AI.');
      }
    } finally {
      setIsParsingAi(false);
    }
  };

  const startRecording = async (ctx: Exclude<RecordingContext, null>) => {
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

        if (ctx === 'PARAGON_VOICE') {
          setReceiptVoiceBlob(blob);
          await handleReadReceiptPreview({ audio: blob });
          return;
        }

        if (ctx === 'START' || ctx === 'FOLLOWUP') {
          setAudioBlob(blob);
          setAudioUrl(prev => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(blob);
          });
        }

        await callWizardParse({
          stepMode: ctx === 'START' ? 'FULL' : ctx,
          blob,
        });
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingContext(ctx);
      setRecordingSec(0);
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => setRecordingSec(s => s + 1), 1000);
    } catch {
      setErrorMsg('Brak dostępu do mikrofonu. Możesz użyć wpisu ręcznego lub aparatu.');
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

  const handleAddManualItem = (nameToAdd: string) => {
    const cleaned = nameToAdd.trim();
    if (!cleaned) return;
    setParsedItems(prev => [...prev, { name: cleaned, quantity: null, unit: null }]);
    setManualItemInput('');
  };

  const handleSubmitVoiceNote = async () => {
    if (!isSiteCertain || !isModeOk) {
      setErrorMsg('Wybierz budowę oraz tryb dokumentu (WZ lub Faktura KSeF).');
      return;
    }
    const offlineMode: OfflineMeldunekMode =
      purchaseMode === 'WZ_DELIVERY' ? 'WZ_VOICE' : 'KSEF_VOICE';

    if (!isOnline) {
      setOfflineFallbackReady(offlineMode);
      setErrorMsg('Brak internetu — zapisz meldunek w kolejce offline.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setOfflineFallbackReady(null);

    const chosenSite = sites.find(s => s.id === selectedSiteId);
    const effectiveSiteName = chosenSite?.name || siteHint.trim() || null;

    const finalItems: ParsedItem[] =
      manualItemInput.trim() &&
      !parsedItems.some(i => i.name.toLowerCase() === manualItemInput.trim().toLowerCase())
        ? [...parsedItems, { name: manualItemInput.trim(), quantity: null, unit: null }]
        : parsedItems;

    const fallbackRawText =
      rawText.trim() ||
      [
        effectiveSiteName ? `na ${effectiveSiteName}` : '',
        vendorHint.trim() ? `w ${vendorHint.trim()}` : '',
        purchaseMode === 'DIRECT_KSEF' ? 'faktura KSeF' : 'na WZ',
        finalItems.length > 0 ? finalItems.map(i => i.name).join(', ') : '',
      ]
        .filter(Boolean)
        .join(', ');

    try {
      const fd = new FormData();
      if (audioBlob) fd.append('audio', audioBlob, 'meldunek.webm');
      fd.append('raw_text', fallbackRawText);
      if (wzRef.trim()) fd.append('wz_ref', wzRef.trim());
      fd.append('purchase_mode', purchaseMode);
      fd.append('driver_name', driverName);
      fd.append('event_date', eventDate);
      if (selectedSiteId) fd.append('site_id', selectedSiteId);
      if (effectiveSiteName) fd.append('site_name', effectiveSiteName);
      if (vendorHint.trim()) fd.append('vendor_hint', vendorHint.trim());
      if (vendorNipHint) fd.append('vendor_nip_hint', vendorNipHint);
      if (declaredLineCount) fd.append('declared_line_count', String(declaredLineCount));
      fd.append('pre_parsed_items', JSON.stringify(finalItems));
      fd.append('skip_ai', 'true');
      if (isRepairExpense) fd.append('is_repair_expense', 'true');
      if (purposeNote) fd.append('purpose_note', purposeNote);

      const resNote = await fetchWithQuickRetry('/api/biuro/driver-note', {
        method: 'POST',
        body: fd,
      });
      const jsonNote = await resNote.json();
      if (!resNote.ok || !jsonNote.success) {
        throw new Error(jsonNote.error || 'Błąd zapisu meldunku.');
      }

      setSubmittedSummary({
        title: 'Meldunek wysłany do Biura AI!',
        date: eventDate,
        site: effectiveSiteName || 'Nie podano',
        vendor: vendorHint.trim() || 'Nie podano',
        modeLabel: purchaseMode === 'DIRECT_KSEF' ? 'Faktura KSeF' : 'Na WZ',
        wzRef: wzRef.trim() || undefined,
        itemsText:
          finalItems.length > 0
            ? finalItems
                .map(i => (i.quantity ? `${i.quantity} ${i.unit || 'szt'} ${i.name}` : i.name))
                .join(', ')
            : 'Bez szczegółów towaru',
      });
      setStep('DONE');
      await loadData();
    } catch (err: any) {
      if (isNetworkFailure(err)) {
        setOfflineFallbackReady(offlineMode);
        setErrorMsg('Zerwano połączenie. Zapisz meldunek w kolejce offline.');
      } else {
        setErrorMsg(err?.message || 'Wystąpił błąd podczas wysyłania.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Wyliczenie etykiety ścieżki oraz postępu "N z M"
  const { trackLabel, stepNumber, totalSteps } = useMemo(() => {
    if (step === 'START_MODES' || step === 'DONE') {
      return { trackLabel: 'Meldunek Zakupu', stepNumber: 0, totalSteps: 0 };
    }
    if (track === 'WZ') {
      if (step === 'SITE_PICKER') return { trackLabel: 'Mam WZ', stepNumber: 1, totalSteps: 5 };
      if (step === 'INPUT_METHOD_CHOICE')
        return { trackLabel: 'Mam WZ', stepNumber: 2, totalSteps: 5 };
      if (step === 'PHOTO_CAPTURE') return { trackLabel: 'Mam WZ', stepNumber: 3, totalSteps: 5 };
      if (step === 'DOC_PREVIEW') return { trackLabel: 'Mam WZ', stepNumber: 4, totalSteps: 5 };
      if (step === 'DOC_VOICE_NOTE') return { trackLabel: 'Mam WZ', stepNumber: 5, totalSteps: 5 };
      if (step === 'VOICE_SPEAK')
        return { trackLabel: 'Zgłoszenie głosem', stepNumber: 2, totalSteps: 4 };
      if (step === 'VOICE_QUESTION')
        return { trackLabel: 'Zgłoszenie głosem', stepNumber: 3, totalSteps: 4 };
      if (step === 'VOICE_SUMMARY')
        return { trackLabel: 'Zgłoszenie głosem', stepNumber: 4, totalSteps: 4 };
    }
    if (track === 'INVOICE') {
      if (step === 'INVOICE_CHOICE') return { trackLabel: 'Faktura', stepNumber: 1, totalSteps: 4 };
      if (step === 'SITE_PICKER') return { trackLabel: 'Faktura', stepNumber: 2, totalSteps: 5 };
      if (step === 'PHOTO_CAPTURE') return { trackLabel: 'Faktura', stepNumber: 3, totalSteps: 5 };
      if (step === 'DOC_PREVIEW') return { trackLabel: 'Faktura', stepNumber: 4, totalSteps: 5 };
      if (step === 'DOC_VOICE_NOTE') return { trackLabel: 'Faktura', stepNumber: 5, totalSteps: 5 };
      if (step === 'VOICE_SPEAK')
        return { trackLabel: 'Faktura KSeF', stepNumber: 2, totalSteps: 4 };
      if (step === 'VOICE_QUESTION')
        return { trackLabel: 'Faktura KSeF', stepNumber: 3, totalSteps: 4 };
      if (step === 'VOICE_SUMMARY')
        return { trackLabel: 'Faktura KSeF', stepNumber: 4, totalSteps: 4 };
    }
    if (track === 'PARAGON') {
      if (step === 'SITE_PICKER') return { trackLabel: 'Paragon', stepNumber: 1, totalSteps: 4 };
      if (step === 'PARAGON_INPUT' || step === 'PHOTO_CAPTURE')
        return { trackLabel: 'Paragon', stepNumber: 2, totalSteps: 4 };
      if (step === 'PARAGON_PREVIEW') return { trackLabel: 'Paragon', stepNumber: 3, totalSteps: 4 };
      if (step === 'PARAGON_CATEGORY') return { trackLabel: 'Paragon', stepNumber: 4, totalSteps: 4 };
    }
    return { trackLabel: 'Meldunek', stepNumber: 1, totalSteps: 4 };
  }, [step, track]);

  const activeMissingKind: VoiceMissingKind =
    forcedQuestion || getNextMissingVoiceQuestion() || 'site';

  const advanceAfterVoiceAnswer = (override?: {
    siteCertain?: boolean;
    siteAmbiguous?: boolean;
    vendorOk?: boolean;
    modeOk?: boolean;
    modeVal?: '' | 'DIRECT_KSEF' | 'WZ_DELIVERY';
    wzRefVal?: string;
    wzSkippedVal?: boolean;
  }) => {
    if (forcedQuestion) {
      setForcedQuestion(null);
      setStep('VOICE_SUMMARY');
      return;
    }
    const nextMissing = getNextMissingVoiceQuestion(override);
    if (!nextMissing) {
      setStep('VOICE_SUMMARY');
    }
  };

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
        step === 'VOICE_SUMMARY'
          ? () => {
              setForcedQuestion('site');
              setStep('VOICE_QUESTION');
            }
          : step !== 'DOC_PREVIEW' && step !== 'DOC_VOICE_NOTE'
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
        <StartModesStep
          onSelectWz={() => {
            setTrack('WZ');
            setPurchaseMode('WZ_DELIVERY');
            setDocPreviewType('WZ');
            pushStep('SITE_PICKER');
          }}
          onSelectInvoice={() => {
            setTrack('INVOICE');
            setPurchaseMode('DIRECT_KSEF');
            setDocPreviewType('FAKTURA');
            pushStep('INVOICE_CHOICE');
          }}
          onSelectParagon={() => {
            setTrack('PARAGON');
            pushStep('SITE_PICKER');
          }}
          pendingQueue={pendingQueue}
          isOnline={isOnline}
          isSyncingQueue={isSyncingQueue}
          onSyncQueue={() => void syncPendingQueue()}
          recentNotes={recentNotes}
          onDeleteNote={async (noteId: string) => {
            if (!confirm('Usunąć ten meldunek z historii?')) return;
            try {
              const res = await fetch(`/api/biuro/driver-note?id=${encodeURIComponent(noteId)}`, {
                method: 'DELETE',
              });
              if (res.ok) {
                setRecentNotes(prev => prev.filter(n => n.id !== noteId));
              }
            } catch {
              // ignore
            }
          }}
        />
      )}

      {step === 'INVOICE_CHOICE' && (
        <InvoiceChoiceStep
          onSelectKsef={() => {
            setPurchaseMode('DIRECT_KSEF');
            pushStep('VOICE_SPEAK');
          }}
          onSelectPaper={() => {
            setDocPreviewType('FAKTURA');
            pushStep('SITE_PICKER');
          }}
        />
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
            setSiteCandidates([]);
          }}
          onNext={() => {
            if (track === 'WZ') pushStep('INPUT_METHOD_CHOICE');
            else if (track === 'INVOICE') pushStep('PHOTO_CAPTURE');
            else pushStep('PARAGON_INPUT');
          }}
          accent={track === 'INVOICE' ? 'sky' : track === 'PARAGON' ? 'amber' : 'emerald'}
        />
      )}

      {step === 'INPUT_METHOD_CHOICE' && (
        <InputMethodChoiceStep
          title="Zdjęcie czy głos?"
          subtitle="Wybierz najwygodniejszy sposób dla WZ"
          photoLabel="Zrób zdjęcie"
          photoDesc="Najszybciej. AI odczyta kartkę."
          voiceLabel="Powiedz głosem"
          voiceDesc="Gdy nie masz kartki pod ręką."
          accent="emerald"
          onChoosePhoto={() => pushStep('PHOTO_CAPTURE')}
          onChooseVoice={() => {
            setPurchaseMode('WZ_DELIVERY');
            pushStep('VOICE_SPEAK');
          }}
        />
      )}

      {step === 'PHOTO_CAPTURE' && (
        <PhotoCaptureStep
          title={
            track === 'PARAGON'
              ? 'Zdjęcie paragonu'
              : docPreviewType === 'FAKTURA'
              ? 'Zdjęcia faktury'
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
            if (track === 'PARAGON') void handleReadReceiptPreview({});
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
                  setActiveDocIdx(0);
                  pushStep('DOC_VOICE_NOTE');
                }
              : undefined
          }
        />
      )}

      {step === 'DOC_PREVIEW' && docPayloads.length > 0 && (
        <DocPreviewStep
          docType={docPreviewType}
          docPayloads={docPayloads}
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

      {step === 'PARAGON_INPUT' && (
        <InputMethodChoiceStep
          title="Zdjęcie czy głos?"
          subtitle="Zrób zdjęcie paragonu lub powiedz wydatek"
          photoLabel="Zdjęcie paragonu"
          photoDesc="Zrób zdjęcie — AI odczyta kwotę i sklep"
          voiceLabel="Powiedz wydatek"
          voiceDesc="Nagraj krótko, co i za ile kupiłeś"
          accent="amber"
          onChoosePhoto={() => pushStep('PHOTO_CAPTURE')}
          onChooseVoice={() => {
            if (recordingContext === 'PARAGON_VOICE') {
              stopRecording();
            } else {
              void startRecording('PARAGON_VOICE');
            }
          }}
          directVoiceRecording
          recordingContext={recordingContext}
          recordingSec={recordingSec}
          isParsingAi={isParsingAi}
          isOnline={isOnline}
          hasRecordedParagonVoice={Boolean(receiptVoiceBlob)}
          onSaveParagonVoiceOffline={() => void handleSaveToOfflineQueue('PARAGON_VOICE')}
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

      {step === 'VOICE_SPEAK' && (
        <VoiceSpeakStep
          recordingContext={recordingContext}
          recordingSec={recordingSec}
          isParsingAi={isParsingAi}
          isOnline={isOnline}
          hasAudioBlob={Boolean(audioBlob)}
          onStartRecord={() => void startRecording('START')}
          onStopRecord={stopRecording}
          onSaveOffline={() =>
            void handleSaveToOfflineQueue(
              purchaseMode === 'WZ_DELIVERY' ? 'WZ_VOICE' : 'KSEF_VOICE'
            )
          }
          onFillManually={() => {
            setForcedQuestion(null);
            const missing = getNextMissingVoiceQuestion();
            pushStep(missing ? 'VOICE_QUESTION' : 'VOICE_SUMMARY');
          }}
        />
      )}

      {step === 'VOICE_QUESTION' && (
        <VoiceQuestionStep
          missingKind={activeMissingKind}
          recognizedSite={isSiteCertain && !isSiteAmbiguous ? displaySiteName : undefined}
          recognizedVendor={isVendorOk ? vendorHint : undefined}
          recognizedMode={
            isModeOk
              ? purchaseMode === 'DIRECT_KSEF'
                ? 'Faktura KSeF'
                : wzRef
                ? `WZ: ${wzRef}`
                : 'Na WZ'
              : undefined
          }
          recognizedItems={
            parsedItems.length > 0
              ? parsedItems.map(i => (i.quantity ? `${i.quantity}x ${i.name}` : i.name)).join(', ')
              : undefined
          }
          sites={sites}
          siteCandidates={siteCandidates}
          siteSearch={siteSearch}
          onSiteSearchChange={setSiteSearch}
          onSelectSite={s => {
            setSelectedSiteId(s.id);
            setSiteHint(s.name);
            setSiteCandidates([]);
            advanceAfterVoiceAnswer({ siteCertain: true, siteAmbiguous: false });
          }}
          vendorTiles={vendorTiles}
          vendorHint={vendorHint}
          customVendorMode={customVendorMode}
          onSelectVendorTile={tile => {
            setVendorHint(tile.vendor_hint);
            setVendorNipHint(tile.vendor_nip_hint);
            setCustomVendorMode(false);
            advanceAfterVoiceAnswer({ vendorOk: true });
          }}
          onEnableCustomVendor={() => {
            setCustomVendorMode(true);
            setVendorNipHint(null);
          }}
          onChangeVendorHint={setVendorHint}
          onConfirmCustomVendor={() => {
            if (vendorHint.trim()) {
              advanceAfterVoiceAnswer({ vendorOk: true });
            }
          }}
          onSelectMode={m => {
            setPurchaseMode(m);
            if (m === 'DIRECT_KSEF') setWzRef('');
            advanceAfterVoiceAnswer({ modeOk: true, modeVal: m });
          }}
          wzRef={wzRef}
          onChangeWzRef={setWzRef}
          recordingContext={recordingContext}
          recordingSec={recordingSec}
          onToggleRecordWzRef={() =>
            recordingContext === 'WZ_REF' ? stopRecording() : void startRecording('WZ_REF')
          }
          onFinishWzRef={() => {
            if (!wzRef.trim()) setWzRefSkipped(true);
            advanceAfterVoiceAnswer({ wzRefVal: wzRef, wzSkippedVal: !wzRef.trim() });
          }}
        />
      )}

      {step === 'VOICE_SUMMARY' && (
        <VoiceSummaryStep
          rawText={rawText}
          onChangeRawText={setRawText}
          siteName={displaySiteName}
          isSiteCertain={isSiteCertain && !isSiteAmbiguous}
          vendorHint={vendorHint}
          isVendorOk={isVendorOk}
          purchaseMode={purchaseMode}
          wzRef={wzRef}
          isModeOk={isModeOk}
          parsedItems={parsedItems}
          manualItemInput={manualItemInput}
          onChangeManualItemInput={setManualItemInput}
          onAddManualItem={handleAddManualItem}
          onRemoveParsedItem={idx => setParsedItems(prev => prev.filter((_, i) => i !== idx))}
          onEditField={field => {
            setForcedQuestion(field);
            setStep('VOICE_QUESTION');
          }}
          recordingContext={recordingContext}
          recordingSec={recordingSec}
          isParsingAi={isParsingAi}
          submitting={submitting}
          onToggleFollowupRecord={() =>
            recordingContext === 'FOLLOWUP'
              ? stopRecording()
              : void startRecording('FOLLOWUP')
          }
          onSubmit={() => void handleSubmitVoiceNote()}
        />
      )}

      {step === 'DONE' && submittedSummary && (
        <DoneStep summary={submittedSummary} onNewReport={resetAll} />
      )}
    </WizardShell>
  );
}
