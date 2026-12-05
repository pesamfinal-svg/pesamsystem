'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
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

interface SiteOption {
  id: string;
  name: string;
  location?: string;
}

interface VendorTile {
  label: string;
  vendor_hint: string;
  vendor_nip_hint: string | null;
}

interface ParsedItem {
  name: string;
  quantity: number | null;
  unit: string | null;
}

interface DriverNoteItem {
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

interface ReceiptPreviewData {
  amount_gross: number;
  vendor_name: string | null;
  description: string;
  category: 'NAPRAWA' | 'MATERIAL' | 'PALIWO' | 'NARZĘDZIA' | 'INNE';
  transcript: string;
}

type FlowScreen =
  | 'START_MODES'
  | 'WZ_SETUP'
  | 'INVOICE_CHOICE'
  | 'INVOICE_PHOTO_SETUP'
  | 'DOC_PREVIEW'
  | 'VOICE_SPEAK'
  | 'VOICE_REVIEW'
  | 'PARAGON_SETUP'
  | 'PARAGON_PREVIEW'
  | 'DONE';

type EditableCard = 'site' | 'vendor' | 'purchase_mode' | 'items';

const DEFAULT_VENDOR_TILES: VendorTile[] = [
  { label: 'Ogrodnik Ruciak', vendor_hint: 'Ogrodnik Ruciak', vendor_nip_hint: null },
  { label: 'CMB Dębica', vendor_hint: 'CMB Dębica', vendor_nip_hint: null },
  { label: 'Bricoman / Brico', vendor_hint: 'Bricoman / Brico', vendor_nip_hint: null },
  { label: 'SIG', vendor_hint: 'SIG', vendor_nip_hint: null },
  { label: 'Castorama', vendor_hint: 'Castorama', vendor_nip_hint: null },
];

const RECEIPT_CATEGORIES: Array<ReceiptPreviewData['category']> = [
  'NAPRAWA',
  'MATERIAL',
  'PALIWO',
  'NARZĘDZIA',
  'INNE',
];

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
  retries = 2
): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 90000);
      try {
        const res = await fetch(url, { ...init, signal: controller.signal });
        if (res.status >= 502 && res.status <= 504 && attempt < retries) {
          await new Promise(r => setTimeout(r, 500));
          continue;
        }
        return res;
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 450));
      }
    }
  }
  throw lastErr;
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

  // Główna nawigacja ekranów
  const [screen, setScreen] = useState<FlowScreen>('START_MODES');
  const [editingCard, setEditingCard] = useState<EditableCard | null>(null);
  const [isEditingTranscript, setIsEditingTranscript] = useState(false);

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
  const [photoPages, setPhotoPages] = useState<Array<{ file: File; previewUrl: string }>>([]);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [docPreviewType, setDocPreviewType] = useState<'WZ' | 'FAKTURA'>('WZ');
  const [docPayload, setDocPayload] = useState<CanonicalIngestPayload | null>(null);
  const [driverNoteComment, setDriverNoteComment] = useState('');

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
  const [recordingContext, setRecordingContext] = useState<
    null | 'START' | 'FOLLOWUP' | 'WZ_REF' | 'DOC_NUMBER_VOICE' | 'DOC_NOTE_VOICE' | 'PARAGON_VOICE'
  >(null);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isParsingAi, setIsParsingAi] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Wysyłka i podsumowanie
  const [submitting, setSubmitting] = useState(false);
  const [submittedSummary, setSubmittedSummary] = useState<{
    title: string;
    date: string;
    site: string;
    vendor: string;
    modeLabel: string;
    wzRef?: string;
    itemsText: string;
    extraNote?: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const driverName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Kierowca';

  const todayStr = useMemo(() => getLocalDateStr(0), []);

  const refreshPendingQueue = useCallback(async () => {
    try {
      const items = await listPendingMeldunki();
      setPendingQueue(items);
    } catch {
      setPendingQueue([]);
    }
  }, []);

  const loadData = useCallback(async () => {
    // Najpierw załaduj z cache offline, żeby budowa była natychmiast dostępna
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

  const syncSinglePendingItem = useCallback(async (item: PendingMeldunek): Promise<void> => {
    if (item.mode === 'WZ_PHOTO' || item.mode === 'INVOICE_PHOTO') {
      const fd = new FormData();
      item.image_blobs.forEach((blob, idx) => {
        fd.append('files', blob, `strona_${idx + 1}.jpg`);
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
          if (typeof jsonParse.declared_line_count === 'number') finalDlc = jsonParse.declared_line_count;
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
  }, [sites, vendorTiles]);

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

  const filteredSites = useMemo(() => {
    const q = siteSearch.trim().toLowerCase();
    if (!q) return sites;
    return sites.filter(
      s =>
        s.name.toLowerCase().includes(q) ||
        (s.location && s.location.toLowerCase().includes(q))
    );
  }, [sites, siteSearch]);

  const selectedSiteObj = sites.find(s => s.id === selectedSiteId);
  const displaySiteName = selectedSiteObj?.name || siteHint || 'Brak budowy';
  const dateChipText = formatShortDateChip(eventDate, todayStr);
  const isCustomDate = eventDate !== todayStr;

  const resetAll = () => {
    setScreen('START_MODES');
    setEditingCard(null);
    setIsEditingTranscript(false);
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
    setDocPayload(null);
    setDriverNoteComment('');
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
      const added: Array<{ file: File; previewUrl: string }> = [];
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
      vendor: vendorHint.trim() || docPayload?.document?.seller?.name || 'Zostanie odczytany po powrocie sieci',
      modeLabel: `📡 Kolejka offline (${mode})`,
      wzRef: wzRef.trim() || undefined,
      itemsText: `${photoPages.length > 0 ? `${photoPages.length} str. zdjęć` : 'Nagranie / tekst'} — wyśle się automatycznie po odzyskaniu zasięgu.`,
    });
    setScreen('DONE');
  };

  // Krok 1 -> Krok 2: Odczyt zdjęcia WZ lub Faktury papierowej (previewOnly=true)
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
        fd.append('files', p.file, `strona_${idx + 1}.jpg`);
      });
      fd.append('previewOnly', 'true');
      fd.append('explicitSiteId', selectedSiteId);
      fd.append('explicitSiteName', displaySiteName);
      fd.append('explicitDocType', docType);
      if (eventDate) fd.append('explicitEventDate', eventDate);
      if (wzRef.trim()) fd.append('explicitWzRef', wzRef.trim());

      const res = await fetchWithQuickRetry('/api/biuro/process-document', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Nie udało się odczytać dokumentu.');
      }

      const payload = json.data as CanonicalIngestPayload;
      payload.document = {
        ...payload.document,
        type: docType,
        number: wzRef.trim() || payload.document?.number || null,
        target_site_hint: displaySiteName,
      };
      setDocPayload(payload);
      if (payload.document.number) setWzRef(payload.document.number);
      setScreen('DOC_PREVIEW');
    } catch (err: any) {
      if (isNetworkFailure(err)) {
        setOfflineFallbackReady(offlineMode);
        setErrorMsg('Brak zasięgu lub zerwane połączenie. Zdjęcia zostały zachowane — możesz zapisać je w kolejce offline.');
      } else {
        setErrorMsg(err?.message || 'Błąd odczytu dokumentu.');
      }
    } finally {
      setIsParsingAi(false);
    }
  };

  // Krok 2: Zatwierdzenie i wysyłka odczytanego WZ / Faktury do Biura (bez powtórnego OCR)
  const handleConfirmDocumentToBiuro = async () => {
    if (!docPayload || !selectedSiteId) return;
    const offlineMode: OfflineMeldunekMode = docPreviewType === 'WZ' ? 'WZ_PHOTO' : 'INVOICE_PHOTO';

    if (!isOnline) {
      setOfflineFallbackReady(offlineMode);
      setErrorMsg('Brak połączenia z internetem — zapisz dokument w kolejce offline.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setOfflineFallbackReady(null);

    try {
      const updatedPayload: CanonicalIngestPayload = {
        ...docPayload,
        document: {
          ...docPayload.document,
          type: docPreviewType,
          number: wzRef.trim() || docPayload.document?.number || null,
          target_site_hint: displaySiteName,
        },
      };

      const fd = new FormData();
      photoPages.forEach((p, idx) => {
        fd.append('files', p.file, `strona_${idx + 1}.jpg`);
      });
      fd.append('preParsedPayload', JSON.stringify(updatedPayload));
      fd.append('explicitSiteId', selectedSiteId);
      fd.append('explicitSiteName', displaySiteName);
      fd.append('explicitDocType', docPreviewType);
      if (eventDate) fd.append('explicitEventDate', eventDate);
      if (updatedPayload.document.number) {
        fd.append('explicitWzRef', updatedPayload.document.number);
      }
      fd.append('driverConfirmedPhoto', 'true');
      fd.append('driverName', driverName);
      if (driverNoteComment.trim()) {
        fd.append('driverNoteComment', driverNoteComment.trim());
      }

      const res = await fetchWithQuickRetry('/api/biuro/process-document', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się wysłać dokumentu do Biura.');
      }

      setSubmittedSummary({
        title: `${docPreviewType === 'WZ' ? 'WZ' : 'Faktura'} wysłana do Biura (100% budowa)`,
        date: updatedPayload.document.issue_date || eventDate,
        site: displaySiteName,
        vendor: updatedPayload.document.seller?.name || 'Rozpoznany na dokumencie',
        modeLabel:
          docPreviewType === 'WZ'
            ? `📦 WZ (${photoPages.length} str.)`
            : `🧾 Faktura papierowa (${photoPages.length} str.)`,
        wzRef: updatedPayload.document.number || undefined,
        itemsText: `${updatedPayload.items.length} poz. • Suma netto: ${(updatedPayload.totals?.total_net ?? 0).toFixed(2)} zł`,
        extraNote: driverNoteComment.trim() || undefined,
      });
      setScreen('DONE');
      await loadData();
    } catch (err: any) {
      if (isNetworkFailure(err)) {
        setOfflineFallbackReady(offlineMode);
        setErrorMsg('Zerwano połączenie podczas wysyłki. Zdjęcia są bezpieczne — zapisz je w kolejce offline.');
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
      setScreen('PARAGON_PREVIEW');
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
        modeLabel: `🧾 Paragon (${receiptPreview.category})`,
        itemsText: `${receiptPreview.description} • ${receiptPreview.amount_gross.toFixed(2)} zł brutto`,
        extraNote: driverNoteComment.trim() || undefined,
      });
      setScreen('DONE');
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

  // Ścieżka głosowa (WZ_VOICE / KSEF_VOICE) + korekta numeru w podglądzie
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
      fd.append(
        'step',
        opts.stepMode === 'FULL' ? 'FULL' : 'FOLLOWUP'
      );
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
          if (opts.stepMode === 'DOC_NUMBER_VOICE' && docPayload) {
            setDocPayload({
              ...docPayload,
              document: { ...docPayload.document, number: extractedNo },
            });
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

      const cands: SiteOption[] = Array.isArray(json.site_candidates) ? json.site_candidates : [];
      if (json.site_id && !selectedSiteId) {
        setSelectedSiteId(json.site_id);
        setSiteHint(json.site_hint || '');
        setSiteCandidates([]);
      } else if (json.site_id && opts.stepMode === 'FULL') {
        setSelectedSiteId(json.site_id);
        setSiteHint(json.site_hint || '');
        setSiteCandidates([]);
      } else if (cands.length > 1 && !selectedSiteId) {
        setSiteHint(json.site_hint || '');
        setSiteCandidates(cands);
      } else if (json.site_hint && !selectedSiteId) {
        setSiteHint(json.site_hint);
      }

      if (json.vendor_hint) {
        const matchedTile = matchVendorTile(json.vendor_hint);
        setVendorHint(matchedTile ? matchedTile.vendor_hint : json.vendor_hint);
        setVendorNipHint(matchedTile?.vendor_nip_hint || null);
      }

      if (json.purchase_mode === 'DIRECT_KSEF' || json.purchase_mode === 'WZ_DELIVERY') {
        setPurchaseMode(json.purchase_mode);
      }
      if (json.wz_ref) setWzRef(json.wz_ref);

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

      setEditingCard(null);
      setScreen('VOICE_REVIEW');
    } catch (err: any) {
      if (isNetworkFailure(err)) {
        setOfflineFallbackReady(offlineMode);
        setErrorMsg('Brak zasięgu lub błąd sieci. Nagranie jest zapisane — zapisz je w kolejce offline.');
      } else {
        setErrorMsg(err?.message || 'Błąd analizy AI.');
      }
    } finally {
      setIsParsingAi(false);
    }
  };

  const startRecording = async (
    ctx: 'START' | 'FOLLOWUP' | 'WZ_REF' | 'DOC_NUMBER_VOICE' | 'DOC_NOTE_VOICE' | 'PARAGON_VOICE'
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

  const isSiteCertain =
    Boolean(selectedSiteId) || (Boolean(siteHint.trim()) && siteCandidates.length <= 1);
  const isSiteAmbiguous = !selectedSiteId && siteCandidates.length > 1;
  const isVendorOk = Boolean(vendorHint.trim());
  const isModeOk = purchaseMode === 'DIRECT_KSEF' || purchaseMode === 'WZ_DELIVERY';
  const hasItemsHint = parsedItems.length > 0 || Boolean(manualItemInput.trim());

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
        modeLabel: purchaseMode === 'DIRECT_KSEF' ? '🧾 Faktura KSeF' : '📦 Na WZ',
        wzRef: wzRef.trim() || undefined,
        itemsText:
          finalItems.length > 0
            ? finalItems
                .map(i => (i.quantity ? `${i.quantity} ${i.unit || 'szt'} ${i.name}` : i.name))
                .join(', ')
            : 'Bez szczegółów towaru',
      });
      setScreen('DONE');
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

  // Wspólny blok wyboru budowy (kafelki + wyszukiwarka z cache offline)
  const renderSitePicker = (title = '📍 Wybierz budowę (obowiązkowe):') => (
    <section className="rounded-3xl border border-slate-800 bg-slate-900 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-black text-slate-100">{title}</h2>
        {selectedSiteId && (
          <span className="text-[11px] font-black text-emerald-400">✓ {displaySiteName}</span>
        )}
      </div>

      <input
        type="text"
        value={siteSearch}
        onChange={e => setSiteSearch(e.target.value)}
        placeholder="🔍 Szukaj budowy..."
        className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm font-bold text-white placeholder:text-slate-500"
      />

      <div className="grid grid-cols-1 gap-2 max-h-56 overflow-y-auto pr-0.5">
        {filteredSites.map(s => {
          const active = selectedSiteId === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSelectedSiteId(s.id);
                setSiteHint(s.name);
                setSiteCandidates([]);
              }}
              className={`min-h-[52px] w-full rounded-2xl border px-4 py-3 text-left text-sm font-black transition active:scale-[0.98] ${
                active
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-700 bg-slate-950 text-slate-100 hover:border-slate-500'
              }`}
            >
              {s.name}
              {s.location ? (
                <span className="block text-xs font-normal text-slate-400 mt-0.5">
                  {s.location}
                </span>
              ) : null}
            </button>
          );
        })}
        {filteredSites.length === 0 && (
          <p className="text-xs text-slate-500 text-center py-3">
            Brak pasujących budów w liście / cache offline.
          </p>
        )}
      </div>
    </section>
  );

  const showSiteSection = !isSiteCertain || isSiteAmbiguous || editingCard === 'site';
  const showVendorSection = !isVendorOk || editingCard === 'vendor';
  const showModeSection =
    !isModeOk || purchaseMode === 'WZ_DELIVERY' || editingCard === 'purchase_mode';
  const showItemsSection = !hasItemsHint || editingCard === 'items';

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-100 flex flex-col">
      {/* Kompaktowy Nagłówek h-14 */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-800 bg-slate-900/95 backdrop-blur px-3 flex items-center justify-between gap-2">
        {screen === 'START_MODES' ? (
          <Link
            href="/plac"
            className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 active:scale-95 transition whitespace-nowrap"
          >
            ← Wróć
          </Link>
        ) : (
          <button
            type="button"
            onClick={resetAll}
            className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 active:scale-95 transition whitespace-nowrap"
          >
            ← Tryby
          </button>
        )}

        <h1 className="text-sm font-black tracking-wide text-slate-100 truncate">
          Meldunek Zakupu
        </h1>

        <div className="flex items-center gap-1.5 shrink-0">
          {pendingQueue.length > 0 && (
            <button
              type="button"
              onClick={() => void syncPendingQueue()}
              disabled={!isOnline || isSyncingQueue}
              className="rounded-xl border border-amber-500/60 bg-amber-500/20 px-2 py-2 text-[11px] font-black text-amber-300 whitespace-nowrap"
              title="Kolejka offline"
            >
              📡 {pendingQueue.length}
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsDateEditorOpen(v => !v)}
            className={`rounded-xl border px-2.5 py-2 text-xs font-black transition active:scale-95 whitespace-nowrap ${
              isCustomDate
                ? 'border-amber-500/70 bg-amber-500/20 text-amber-300'
                : 'border-slate-700 bg-slate-800 text-slate-200'
            }`}
          >
            📅 {dateChipText}
          </button>
        </div>
      </header>

      {/* Pasek statusu offline / synchronizacji kolejki */}
      {(!isOnline || pendingQueue.length > 0) && (
        <div className="border-b border-amber-500/30 bg-amber-950/50 px-3 py-2">
          <div className="max-w-md mx-auto flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-amber-200">
              {!isOnline
                ? `🟠 Tryb offline${pendingQueue.length > 0 ? ` • ⏳ Czeka na internet (${pendingQueue.length})` : ' — dane zapiszą się w telefonie'}`
                : isSyncingQueue
                ? `🔄 Wysyłanie zaległych meldunków (${pendingQueue.length})...`
                : `📡 Do wysłania z kolejki offline: ${pendingQueue.length}`}
            </span>
            {isOnline && pendingQueue.length > 0 && (
              <button
                type="button"
                disabled={isSyncingQueue}
                onClick={() => void syncPendingQueue()}
                className="rounded-xl bg-amber-400 text-slate-950 px-3 py-1.5 font-black text-[11px] shrink-0 active:scale-95 disabled:opacity-50"
              >
                🔄 Wyślij zaległe ({pendingQueue.length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Zwinięty panel wyboru daty */}
      {isDateEditorOpen && (
        <div className="border-b border-slate-800 bg-slate-900/95 px-4 py-3">
          <div className="max-w-md mx-auto space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400">Data zakupu / dokumentu</span>
              <button
                type="button"
                onClick={() => setIsDateEditorOpen(false)}
                className="text-xs font-bold text-slate-400 hover:text-white"
              >
                Zamknij ✕
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Dzisiaj', offset: 0 },
                { label: 'Wczoraj', offset: -1 },
                { label: '-2 dni', offset: -2 },
              ].map(btn => {
                const target = getLocalDateStr(btn.offset);
                const active = eventDate === target;
                return (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => {
                      setEventDate(target);
                      setIsDateEditorOpen(false);
                    }}
                    className={`min-h-[44px] rounded-xl border text-xs font-black transition ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                        : 'border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>
            <input
              type="date"
              value={eventDate}
              onChange={e => {
                if (e.target.value) {
                  setEventDate(e.target.value);
                  setIsDateEditorOpen(false);
                }
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-bold text-white"
            />
          </div>
        </div>
      )}

      {/* Błędy + przycisk awaryjnego zapisu do kolejki offline */}
      {errorMsg && (
        <div className="max-w-md mx-auto w-full px-4 pt-3 space-y-2">
          <div className="rounded-2xl border border-rose-500/60 bg-rose-950/70 px-4 py-3 text-xs font-bold text-rose-200 flex items-start justify-between gap-2">
            <span>⚠️ {errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-rose-300 hover:text-white shrink-0"
            >
              ✕
            </button>
          </div>
          {offlineFallbackReady && (
            <button
              type="button"
              onClick={() => void handleSaveToOfflineQueue(offlineFallbackReady)}
              className="w-full min-h-[54px] rounded-2xl border-2 border-amber-400 bg-amber-500 text-slate-950 text-sm font-black shadow-lg active:scale-[0.98] transition"
            >
              📡 Brak połączenia — Zapisz do wysłania w zasięgu
            </button>
          )}
        </div>
      )}

      {/* ==================== EKRAN STARTOWY: 3 DUŻE TRYBY ==================== */}
      {screen === 'START_MODES' && (
        <main className="max-w-md mx-auto w-full flex-1 flex flex-col p-4 space-y-6">
          <div className="space-y-1 text-center pt-1">
            <h2 className="text-lg font-black text-slate-100">Co dziś zgłaszasz?</h2>
            <p className="text-xs text-slate-400">Wybierz jedną z 3 ścieżek — resztę zrobi AI</p>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {/* 1. Mam WZ */}
            <button
              type="button"
              onClick={() => {
                setPurchaseMode('WZ_DELIVERY');
                setDocPreviewType('WZ');
                setScreen('WZ_SETUP');
              }}
              className="min-h-[108px] rounded-3xl border-2 border-emerald-500/60 bg-gradient-to-br from-emerald-500/20 via-slate-900 to-slate-950 p-5 text-left flex items-center gap-4 active:scale-[0.98] transition shadow-lg"
            >
              <span className="text-4xl shrink-0">📦</span>
              <div className="min-w-0">
                <div className="text-lg font-black text-emerald-300">Mam WZ</div>
                <p className="text-xs text-slate-300 mt-0.5 leading-snug">
                  Odbiór na WZ — zdjęcie kwitu (1 lub wiele stron) albo zgłoszenie głosem
                </p>
              </div>
            </button>

            {/* 2. Faktura */}
            <button
              type="button"
              onClick={() => {
                setPurchaseMode('DIRECT_KSEF');
                setDocPreviewType('FAKTURA');
                setScreen('INVOICE_CHOICE');
              }}
              className="min-h-[108px] rounded-3xl border-2 border-sky-500/60 bg-gradient-to-br from-sky-500/20 via-slate-900 to-slate-950 p-5 text-left flex items-center gap-4 active:scale-[0.98] transition shadow-lg"
            >
              <span className="text-4xl shrink-0">🧾</span>
              <div className="min-w-0">
                <div className="text-lg font-black text-sky-300">Faktura</div>
                <p className="text-xs text-slate-300 mt-0.5 leading-snug">
                  Zakup bez WZ: zgłoszenie głosem pod KSeF albo zdjęcie papierowej faktury
                </p>
              </div>
            </button>

            {/* 3. Paragon */}
            <button
              type="button"
              onClick={() => {
                setScreen('PARAGON_SETUP');
              }}
              className="min-h-[108px] rounded-3xl border-2 border-amber-500/60 bg-gradient-to-br from-amber-500/20 via-slate-900 to-slate-950 p-5 text-left flex items-center gap-4 active:scale-[0.98] transition shadow-lg"
            >
              <span className="text-4xl shrink-0">🧾</span>
              <div className="min-w-0">
                <div className="text-lg font-black text-amber-300">Paragon</div>
                <p className="text-xs text-slate-300 mt-0.5 leading-snug">
                  Drobny wydatek gotówkowy / kartą na budowę — zdjęcie paragonu lub głos
                </p>
              </div>
            </button>
          </div>

          {/* Kolejka offline w pamięci telefonu */}
          {pendingQueue.length > 0 && (
            <section className="space-y-2 border-t border-slate-900 pt-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-amber-300">
                ⏳ Czeka na wysłanie ({pendingQueue.length})
              </h3>
              <div className="space-y-2">
                {pendingQueue.map(item => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-amber-500/40 bg-amber-950/30 p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-black text-amber-200 truncate">
                        {item.site_name} • {item.mode}
                      </div>
                      <div className="text-[11px] text-amber-300/80 truncate">
                        {item.image_blobs.length > 0
                          ? `📷 ${item.image_blobs.length} str.`
                          : item.raw_text || '🎙️ Nagranie audio'}
                        {item.error_msg ? ` • ⚠️ ${item.error_msg}` : ''}
                      </div>
                    </div>
                    <span className="text-[10px] font-black px-2 py-1 rounded-full bg-amber-500/20 text-amber-200 shrink-0">
                      {item.status === 'SYNCING' ? 'Wysyła...' : 'Offline'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Ostatnie meldunki (5) */}
          {recentNotes.length > 0 && (
            <section className="space-y-2.5 border-t border-slate-900 pt-4 pb-6">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-400">
                Ostatnie meldunki ({recentNotes.length})
              </h2>
              <div className="space-y-2">
                {recentNotes.map(n => {
                  const isMatched = Boolean(n.matched_document_no);
                  return (
                    <div
                      key={n.id}
                      className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-slate-200 truncate">
                          {n.site_hint || 'Brak budowy'} • {n.vendor_hint || 'Sklep ?'}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${
                            isMatched
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                          }`}
                        >
                          {isMatched
                            ? `✅ Powiązano: ${n.matched_document_no}`
                            : '⏳ Czeka na WZ/FV'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 line-clamp-1">{n.raw_text}</p>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </main>
      )}

      {/* ==================== ŚCIEŻKA A: MAM WZ (KROK 1) ==================== */}
      {screen === 'WZ_SETUP' && (
        <main className="max-w-md mx-auto w-full flex-1 flex flex-col p-4 space-y-4 pb-10">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-emerald-300">📦 Mam WZ — Krok 1</h2>
            <span className="text-[11px] font-bold text-slate-400">Budowa 100%</span>
          </div>

          {renderSitePicker('📍 1. Wybierz budowę (1 tapnięcie):')}

          {/* Numer WZ (opcjonalny przed zdjęciem) */}
          <section className="rounded-3xl border border-slate-800 bg-slate-900 p-3.5 space-y-2">
            <label className="block text-xs font-black text-slate-300">
              🔢 2. Numer WZ (opcjonalnie — możesz też poprawić po odczycie)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={wzRef}
                onChange={e => setWzRef(e.target.value.toUpperCase())}
                placeholder="np. WZP/1653"
                className="flex-1 min-h-[48px] rounded-2xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm font-bold text-white placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={() =>
                  recordingContext === 'WZ_REF' ? stopRecording() : startRecording('WZ_REF')
                }
                className={`min-h-[48px] px-4 rounded-2xl border text-sm font-black transition ${
                  recordingContext === 'WZ_REF'
                    ? 'border-rose-400 bg-rose-600 text-white animate-pulse'
                    : 'border-slate-700 bg-slate-800 text-slate-200'
                }`}
              >
                {recordingContext === 'WZ_REF' ? `⏹️ ${recordingSec}s` : '🎙️'}
              </button>
            </div>
          </section>

          {/* Zdjęcia wielostronicowe WZ */}
          <section className="rounded-3xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-200">
                📷 3. Zdjęcie WZ (1 lub wiele stron)
              </span>
              {photoPages.length > 0 && (
                <span className="text-xs font-black text-emerald-400">
                  {photoPages.length} str.
                </span>
              )}
            </div>

            {photoPages.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {photoPages.map((p, idx) => (
                  <div
                    key={`${p.previewUrl}-${idx}`}
                    className="relative rounded-2xl border border-slate-700 bg-slate-950 overflow-hidden aspect-[3/4]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.previewUrl}
                      alt={`Strona ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 rounded-md bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-black text-white">
                      Str. {idx + 1}
                    </span>
                    <span className="absolute bottom-1 right-1 rounded-md bg-slate-950/85 px-1.5 py-0.5 text-[9px] font-mono text-emerald-300">
                      {Math.round(p.file.size / 1024)}KB
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePhotoPage(idx)}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-rose-600 text-white text-xs font-black flex items-center justify-center shadow"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            <label className="min-h-[56px] w-full rounded-2xl border-2 border-emerald-500/60 bg-emerald-500/15 hover:bg-emerald-500/25 px-4 py-3 flex items-center justify-center gap-2 text-sm font-black text-emerald-200 cursor-pointer active:scale-[0.98] transition">
              <span>
                {isCompressingPhoto
                  ? '⏳ Kompresowanie zdjęcia...'
                  : photoPages.length > 0
                  ? '➕ Kolejna strona WZ'
                  : '📷 Zrób zdjęcie WZ (1 lub więcej stron)'}
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                multiple
                className="hidden"
                onChange={e => {
                  void handleAddPhotoFiles(e.target.files, 'DOCUMENT');
                  e.target.value = '';
                }}
              />
            </label>

            {photoPages.length > 0 && (
              isOnline ? (
                <button
                  type="button"
                  disabled={!selectedSiteId || isParsingAi || isCompressingPhoto}
                  onClick={() => void handleReadDocumentPreview('WZ')}
                  className="w-full min-h-[56px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-base font-black shadow-lg active:scale-[0.98] transition disabled:opacity-40"
                >
                  {isParsingAi ? '✨ AI odczytuje strony WZ...' : '✨ Odczytaj WZ'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!selectedSiteId || isCompressingPhoto}
                  onClick={() => void handleSaveToOfflineQueue('WZ_PHOTO')}
                  className="w-full min-h-[56px] rounded-2xl bg-amber-500 text-slate-950 text-sm font-black shadow-lg active:scale-[0.98] transition disabled:opacity-40"
                >
                  📡 Zapisz WZ w kolejce offline
                </button>
              )
            )}
          </section>

          {/* Alternatywa głosowa bez zdjęcia */}
          <button
            type="button"
            onClick={() => {
              setPurchaseMode('WZ_DELIVERY');
              setScreen('VOICE_SPEAK');
            }}
            className="w-full min-h-[54px] rounded-2xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-4 py-3 text-sm font-black text-slate-200 active:scale-[0.98] transition"
          >
            🎙️ Powiedz (bez zdjęcia)
          </button>
        </main>
      )}

      {/* ==================== ŚCIEŻKA B: FAKTURA (WYBÓR) ==================== */}
      {screen === 'INVOICE_CHOICE' && (
        <main className="max-w-md mx-auto w-full flex-1 flex flex-col p-4 space-y-4">
          <h2 className="text-base font-black text-sky-300">🧾 Faktura (bez WZ)</h2>

          <button
            type="button"
            onClick={() => {
              setPurchaseMode('DIRECT_KSEF');
              setScreen('VOICE_SPEAK');
            }}
            className="min-h-[120px] rounded-3xl border-2 border-sky-500/60 bg-gradient-to-br from-sky-500/20 via-slate-900 to-slate-950 p-5 text-left flex items-center gap-4 active:scale-[0.98] transition"
          >
            <span className="text-4xl shrink-0">🎙️</span>
            <div>
              <div className="text-base font-black text-sky-300">
                Faktura na KSeF (Powiedz głosem)
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-snug">
                Bez zdjęcia i bez numeru faktury — spina się automatycznie w oknie ±2 dni, gdy faktura wpadnie z KSeF.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setDocPreviewType('FAKTURA');
              setScreen('INVOICE_PHOTO_SETUP');
            }}
            className="min-h-[120px] rounded-3xl border-2 border-emerald-500/50 bg-gradient-to-br from-emerald-500/15 via-slate-900 to-slate-950 p-5 text-left flex items-center gap-4 active:scale-[0.98] transition"
          >
            <span className="text-4xl shrink-0">📷</span>
            <div>
              <div className="text-base font-black text-emerald-300">
                Mam fakturę papierową (Zrób zdjęcie)
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-snug">
                Np. zakup z BM lub hurtowni z fakturą od ręki (1 lub wiele stron + podgląd przed wysłaniem).
              </p>
            </div>
          </button>
        </main>
      )}

      {/* ==================== ŚCIEŻKA B2: FAKTURA PAPIEROWA (KROK 1) ==================== */}
      {screen === 'INVOICE_PHOTO_SETUP' && (
        <main className="max-w-md mx-auto w-full flex-1 flex flex-col p-4 space-y-4 pb-10">
          <h2 className="text-base font-black text-sky-300">📷 Faktura papierowa — Krok 1</h2>

          {renderSitePicker('📍 1. Wybierz budowę:')}

          <section className="rounded-3xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-200">
                📷 2. Strony faktury ({photoPages.length})
              </span>
            </div>

            {photoPages.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {photoPages.map((p, idx) => (
                  <div
                    key={`${p.previewUrl}-${idx}`}
                    className="relative rounded-2xl border border-slate-700 bg-slate-950 overflow-hidden aspect-[3/4]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.previewUrl}
                      alt={`Strona ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 rounded-md bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-black text-white">
                      Str. {idx + 1}
                    </span>
                    <span className="absolute bottom-1 right-1 rounded-md bg-slate-950/85 px-1.5 py-0.5 text-[9px] font-mono text-emerald-300">
                      {Math.round(p.file.size / 1024)}KB
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePhotoPage(idx)}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-rose-600 text-white text-xs font-black flex items-center justify-center shadow"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            <label className="min-h-[56px] w-full rounded-2xl border-2 border-sky-500/60 bg-sky-500/15 hover:bg-sky-500/25 px-4 py-3 flex items-center justify-center gap-2 text-sm font-black text-sky-200 cursor-pointer active:scale-[0.98] transition">
              <span>
                {isCompressingPhoto
                  ? '⏳ Kompresowanie...'
                  : photoPages.length > 0
                  ? '➕ Kolejna strona faktury'
                  : '📷 Dodaj stronę faktury'}
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                multiple
                className="hidden"
                onChange={e => {
                  void handleAddPhotoFiles(e.target.files, 'DOCUMENT');
                  e.target.value = '';
                }}
              />
            </label>

            {photoPages.length > 0 && (
              isOnline ? (
                <button
                  type="button"
                  disabled={!selectedSiteId || isParsingAi || isCompressingPhoto}
                  onClick={() => void handleReadDocumentPreview('FAKTURA')}
                  className="w-full min-h-[56px] rounded-2xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-base font-black shadow-lg active:scale-[0.98] transition disabled:opacity-40"
                >
                  {isParsingAi ? '✨ AI odczytuje fakturę...' : '✨ Odczytaj dokument'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!selectedSiteId || isCompressingPhoto}
                  onClick={() => void handleSaveToOfflineQueue('INVOICE_PHOTO')}
                  className="w-full min-h-[56px] rounded-2xl bg-amber-500 text-slate-950 text-sm font-black shadow-lg active:scale-[0.98] transition disabled:opacity-40"
                >
                  📡 Zapisz fakturę w kolejce offline
                </button>
              )
            )}
          </section>
        </main>
      )}

      {/* ==================== KROK 2 PO ODCZYCIE ZDJĘCIA (WZ / FAKTURA) ==================== */}
      {screen === 'DOC_PREVIEW' && docPayload && (
        <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
          <div className="flex-1 p-4 space-y-3.5 pb-28">
            <div className="rounded-2xl border border-emerald-500/50 bg-emerald-950/30 px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-black uppercase text-emerald-400">
                  📍 Budowa (100% pewna)
                </div>
                <div className="text-sm font-black text-white">{displaySiteName}</div>
              </div>
              <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1 text-[10px] font-black text-emerald-300">
                {photoPages.length} str.
              </span>
            </div>

            {/* Numer WZ / Faktury + korekta głosem */}
            <section className="rounded-3xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
              <div>
                <label className="block text-xs font-black text-slate-400 mb-1">
                  🔢 {docPreviewType === 'WZ' ? 'Numer WZ (sprawdź z papieru)' : 'Numer Faktury'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={wzRef}
                    onChange={e => {
                      const val = e.target.value.toUpperCase();
                      setWzRef(val);
                      setDocPayload(prev =>
                        prev ? { ...prev, document: { ...prev.document, number: val || null } } : prev
                      );
                    }}
                    placeholder="Wpisz lub podyktuj numer..."
                    className="flex-1 min-h-[48px] rounded-2xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm font-black text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      recordingContext === 'DOC_NUMBER_VOICE'
                        ? stopRecording()
                        : startRecording('DOC_NUMBER_VOICE')
                    }
                    className={`min-h-[48px] px-4 rounded-2xl border text-sm font-black ${
                      recordingContext === 'DOC_NUMBER_VOICE'
                        ? 'border-rose-400 bg-rose-600 text-white animate-pulse'
                        : 'border-slate-700 bg-slate-800 text-slate-200'
                    }`}
                  >
                    {recordingContext === 'DOC_NUMBER_VOICE' ? `⏹️ ${recordingSec}s` : '🎙️'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    🏪 Sprzedawca
                  </label>
                  <input
                    type="text"
                    value={docPayload.document.seller?.name || ''}
                    onChange={e =>
                      setDocPayload(prev =>
                        prev
                          ? {
                              ...prev,
                              document: {
                                ...prev.document,
                                seller: { ...prev.document.seller, name: e.target.value },
                              },
                            }
                          : prev
                      )
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-bold text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    📅 Data wystawienia
                  </label>
                  <input
                    type="date"
                    value={docPayload.document.issue_date || eventDate}
                    onChange={e =>
                      setDocPayload(prev =>
                        prev
                          ? {
                              ...prev,
                              document: { ...prev.document, issue_date: e.target.value },
                            }
                          : prev
                      )
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-bold text-white"
                  />
                </div>
              </div>
            </section>

            {/* Pozycje i suma netto */}
            <section className="rounded-3xl border border-slate-800 bg-slate-900 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-200">
                  📋 Pozycje ({docPayload.items.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Netto:</span>
                  <input
                    type="number"
                    step="0.01"
                    value={docPayload.totals?.total_net ?? 0}
                    onChange={e => {
                      const val = parseFloat(e.target.value) || 0;
                      setDocPayload(prev =>
                        prev ? { ...prev, totals: { ...prev.totals, total_net: val } } : prev
                      );
                    }}
                    className="w-24 rounded-xl border border-slate-700 bg-slate-950 px-2 py-1 text-right text-xs font-black text-emerald-300"
                  />
                  <span className="text-[11px] text-slate-400">zł</span>
                </div>
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                {docPayload.items.map((it, idx) => (
                  <div
                    key={`${it.lp}-${idx}`}
                    className="rounded-2xl border border-slate-800 bg-slate-950 p-2.5 space-y-1.5"
                  >
                    <input
                      type="text"
                      value={it.raw_name}
                      onChange={e => {
                        const val = e.target.value;
                        setDocPayload(prev =>
                          prev
                            ? {
                                ...prev,
                                items: prev.items.map((item, i) =>
                                  i === idx ? { ...item, raw_name: val } : item
                                ),
                              }
                            : prev
                        );
                      }}
                      className="w-full bg-transparent text-xs font-bold text-slate-100 outline-none border-b border-slate-800 pb-1"
                    />
                    <div className="flex items-center gap-2 text-xs">
                      <input
                        type="number"
                        step="0.01"
                        value={it.quantity}
                        onChange={e => {
                          const qty = parseFloat(e.target.value) || 0;
                          setDocPayload(prev =>
                            prev
                              ? {
                                  ...prev,
                                  items: prev.items.map((item, i) =>
                                    i === idx ? { ...item, quantity: qty } : item
                                  ),
                                }
                              : prev
                          );
                        }}
                        className="w-16 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-xs font-bold text-white"
                      />
                      <input
                        type="text"
                        value={it.raw_unit}
                        onChange={e => {
                          const u = e.target.value;
                          setDocPayload(prev =>
                            prev
                              ? {
                                  ...prev,
                                  items: prev.items.map((item, i) =>
                                    i === idx ? { ...item, raw_unit: u } : item
                                  ),
                                }
                              : prev
                          );
                        }}
                        className="w-14 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-xs text-slate-300"
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Netto"
                        value={it.total_net ?? ''}
                        onChange={e => {
                          const net = e.target.value === '' ? null : parseFloat(e.target.value);
                          setDocPayload(prev =>
                            prev
                              ? {
                                  ...prev,
                                  items: prev.items.map((item, i) =>
                                    i === idx ? { ...item, total_net: net } : item
                                  ),
                                }
                              : prev
                          );
                        }}
                        className="flex-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-right text-xs font-mono text-slate-200"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Dodatkowa notatka głosowa / opis (bez przełączników księgowych!) */}
            <section className="rounded-3xl border border-slate-800 bg-slate-900 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-slate-200">
                  🎙️ Dodatkowa notatka głosowa / opis (opcjonalnie)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    recordingContext === 'DOC_NOTE_VOICE'
                      ? stopRecording()
                      : startRecording('DOC_NOTE_VOICE')
                  }
                  className={`rounded-xl px-3 py-1.5 text-xs font-black border ${
                    recordingContext === 'DOC_NOTE_VOICE'
                      ? 'border-rose-400 bg-rose-600 text-white animate-pulse'
                      : 'border-slate-700 bg-slate-800 text-emerald-300'
                  }`}
                >
                  {recordingContext === 'DOC_NOTE_VOICE' ? `⏹️ ${recordingSec}s` : '🎙️ Nagraj'}
                </button>
              </div>
              <textarea
                rows={2}
                value={driverNoteComment}
                onChange={e => setDriverNoteComment(e.target.value)}
                placeholder="np. zakup lampy LED do zwróconej uszkodzonej lampy z budowy..."
                className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500"
              />
            </section>
          </div>

          <div className="sticky bottom-0 bg-slate-950/95 backdrop-blur border-t border-slate-800 p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            <div className="max-w-md mx-auto">
              <button
                type="button"
                disabled={submitting || isParsingAi}
                onClick={() => void handleConfirmDocumentToBiuro()}
                className="w-full min-h-[54px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-base font-black shadow-xl active:scale-[0.98] transition disabled:opacity-40"
              >
                {submitting ? 'Wysyłanie do Biura...' : '✅ Zatwierdź i wyślij do Biura'}
              </button>
            </div>
          </div>
        </main>
      )}

      {/* ==================== ŚCIEŻKA C: PARAGON (KROK 1) ==================== */}
      {screen === 'PARAGON_SETUP' && (
        <main className="max-w-md mx-auto w-full flex-1 flex flex-col p-4 space-y-4 pb-10">
          <h2 className="text-base font-black text-amber-300">🧾 Paragon — Krok 1</h2>

          {renderSitePicker('📍 1. Wybierz budowę:')}

          <section className="rounded-3xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
            <label className="block text-xs font-black text-slate-200">
              📷 2. Zrób zdjęcie paragonu LUB 🎙️ powiedz wydatek
            </label>

            {photoPages.length > 0 && (
              <div className="flex items-center gap-3 rounded-2xl border border-amber-500/40 bg-slate-950 p-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoPages[0].previewUrl}
                  alt="Paragon"
                  className="w-16 h-20 object-cover rounded-xl"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-black text-amber-200">Zdjęcie gotowe</div>
                  <div className="text-[11px] text-slate-400">
                    Rozmiar po kompresji: {Math.round(photoPages[0].file.size / 1024)} KB
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemovePhotoPage(0)}
                  className="rounded-xl bg-rose-600/80 px-2.5 py-1.5 text-xs font-black text-white"
                >
                  ✕
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <label className="min-h-[64px] rounded-2xl border-2 border-amber-500/60 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-2 flex flex-col items-center justify-center gap-1 text-xs font-black text-amber-200 cursor-pointer active:scale-[0.98]">
                <span className="text-xl">📷</span>
                <span>{isCompressingPhoto ? 'Kompresuję...' : 'Zdjęcie paragonu'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={e => {
                    void handleAddPhotoFiles(e.target.files, 'RECEIPT');
                    e.target.value = '';
                  }}
                />
              </label>

              {recordingContext === 'PARAGON_VOICE' ? (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="min-h-[64px] rounded-2xl border-2 border-rose-400 bg-rose-600 text-white text-xs font-black animate-pulse flex flex-col items-center justify-center gap-1"
                >
                  <span className="text-xl">⏹️</span>
                  <span>Stop ({recordingSec}s)</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!selectedSiteId || isParsingAi}
                  onClick={() => void startRecording('PARAGON_VOICE')}
                  className="min-h-[64px] rounded-2xl border border-slate-700 bg-slate-950 hover:border-amber-400 px-3 py-2 flex flex-col items-center justify-center gap-1 text-xs font-black text-slate-100 disabled:opacity-40"
                >
                  <span className="text-xl">🎙️</span>
                  <span>Powiedz wydatek</span>
                </button>
              )}
            </div>

            <textarea
              rows={2}
              value={driverNoteComment}
              onChange={e => setDriverNoteComment(e.target.value)}
              placeholder="Opcjonalny opis/kontekst (np. zakup śrubek do naprawy rozdzielni po budowie Tuchów)..."
              className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500"
            />

            {photoPages.length > 0 && (
              isOnline ? (
                <button
                  type="button"
                  disabled={!selectedSiteId || isParsingAi || isCompressingPhoto}
                  onClick={() => void handleReadReceiptPreview({})}
                  className="w-full min-h-[54px] rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-base font-black shadow-lg active:scale-[0.98] transition disabled:opacity-40"
                >
                  {isParsingAi ? '✨ AI odczytuje paragon...' : '✨ Odczytaj paragon'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!selectedSiteId || isCompressingPhoto}
                  onClick={() => void handleSaveToOfflineQueue('PARAGON_PHOTO')}
                  className="w-full min-h-[54px] rounded-2xl bg-amber-500 text-slate-950 text-sm font-black shadow-lg"
                >
                  📡 Zapisz paragon w kolejce offline
                </button>
              )
            )}
          </section>
        </main>
      )}

      {/* ==================== ŚCIEŻKA C2: PARAGON PODGLĄD ==================== */}
      {screen === 'PARAGON_PREVIEW' && receiptPreview && (
        <main className="max-w-md mx-auto w-full flex-1 flex flex-col justify-between p-4 space-y-4">
          <div className="space-y-3.5">
            <div className="rounded-2xl border border-amber-500/40 bg-amber-950/30 p-3.5">
              <div className="text-[11px] font-black uppercase text-amber-400">📍 Budowa</div>
              <div className="text-sm font-black text-white">{displaySiteName}</div>
            </div>

            <section className="rounded-3xl border border-slate-800 bg-slate-900 p-4 space-y-3">
              <div>
                <label className="block text-xs font-black text-slate-400 mb-1">
                  💰 Kwota brutto (PLN)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={receiptPreview.amount_gross}
                  onChange={e =>
                    setReceiptPreview(prev =>
                      prev ? { ...prev, amount_gross: parseFloat(e.target.value) || 0 } : prev
                    )
                  }
                  className="w-full min-h-[52px] rounded-2xl border border-slate-700 bg-slate-950 px-4 text-xl font-black text-amber-300"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 mb-1">🏪 Sklep</label>
                <input
                  type="text"
                  value={receiptPreview.vendor_name || ''}
                  onChange={e =>
                    setReceiptPreview(prev =>
                      prev ? { ...prev, vendor_name: e.target.value } : prev
                    )
                  }
                  placeholder="Nazwa sklepu / stacji"
                  className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm font-bold text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 mb-1">📝 Opis</label>
                <input
                  type="text"
                  value={receiptPreview.description}
                  onChange={e =>
                    setReceiptPreview(prev =>
                      prev ? { ...prev, description: e.target.value } : prev
                    )
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm font-bold text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 mb-1">
                  🏷️ Kategoria
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {RECEIPT_CATEGORIES.map(cat => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setReceiptPreview(prev => (prev ? { ...prev, category: cat } : prev))
                      }
                      className={`rounded-xl px-3 py-1.5 text-xs font-black border ${
                        receiptPreview.category === cat
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 bg-slate-950 text-slate-400'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 mb-1">
                  💬 Dodatkowa notatka
                </label>
                <textarea
                  rows={2}
                  value={driverNoteComment}
                  onChange={e => setDriverNoteComment(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>
            </section>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirmReceipt()}
            className="w-full min-h-[56px] rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-base font-black shadow-xl active:scale-[0.98] transition disabled:opacity-40"
          >
            {submitting ? 'Wysyłanie...' : '✅ Wyślij paragon'}
          </button>
        </main>
      )}

      {/* ==================== ŚCIEŻKA GŁOSOWA: SPEAK (WZ_VOICE / KSEF_VOICE) ==================== */}
      {screen === 'VOICE_SPEAK' && (
        <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
          <section className="min-h-[calc(100dvh-72px)] flex flex-col justify-between p-4">
            <div className="pt-2 text-center space-y-2.5">
              {selectedSiteId && (
                <div className="inline-block rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-black text-emerald-300">
                  📍 {displaySiteName}
                </div>
              )}
              <p className="text-lg font-black leading-snug text-slate-100">
                Powiedz na jaką <span className="text-emerald-400">budowę</span>, z{' '}
                <span className="text-emerald-400">jakiego sklepu</span>, czy{' '}
                <span className="text-emerald-400">WZ (nr i ile pozycji)</span> czy{' '}
                <span className="text-emerald-400">KSeF</span>, oraz{' '}
                <span className="text-emerald-400">1 rzecz z ilością</span>.
              </p>
              <div className="space-y-1 text-xs text-slate-400">
                <p>
                  <span className="font-bold text-slate-300">📦 Na WZ:</span> „Tuchów z CMB, WZ nr 123, 7 pozycji, w tym 7 płyt gips-karton”
                </p>
                <p>
                  <span className="font-bold text-slate-300">🧾 Na KSeF:</span> „Ryglice z Maluxa, faktura na KSeF, 4 farby”
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center my-4">
              {isParsingAi ? (
                <div className="w-full min-h-[190px] rounded-3xl border border-emerald-500/40 bg-emerald-950/30 flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <div className="text-4xl animate-pulse">✨</div>
                  <p className="text-base font-black text-emerald-300">
                    AI sprawdza czy wszystko mamy...
                  </p>
                </div>
              ) : recordingContext === 'START' ? (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="w-full min-h-[190px] rounded-3xl border-2 border-rose-400 bg-rose-600 hover:bg-rose-500 active:scale-[0.98] transition shadow-2xl shadow-rose-900/50 flex flex-col items-center justify-center gap-2 p-6 animate-pulse"
                >
                  <span className="text-5xl">⏹️</span>
                  <span className="text-xl font-black text-white">
                    Zakończ ({recordingSec}s)
                  </span>
                  <span className="text-xs font-bold text-rose-100">
                    Kliknij, gdy skończysz mówić
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startRecording('START')}
                  className="w-full min-h-[190px] rounded-3xl border-2 border-emerald-400/80 bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 active:scale-[0.98] transition shadow-2xl shadow-emerald-900/40 flex flex-col items-center justify-center gap-2 p-6"
                >
                  <span className="text-5xl">🎙️</span>
                  <span className="text-2xl font-black text-slate-950">
                    Naciśnij i mów
                  </span>
                  <span className="text-xs font-bold text-emerald-950/80">
                    Jednym zdaniem — AI uzupełni resztę
                  </span>
                </button>
              )}
            </div>

            <div className="pb-1 space-y-2">
              {!isOnline && audioBlob && (
                <button
                  type="button"
                  onClick={() =>
                    void handleSaveToOfflineQueue(
                      purchaseMode === 'WZ_DELIVERY' ? 'WZ_VOICE' : 'KSEF_VOICE'
                    )
                  }
                  className="w-full min-h-[52px] rounded-2xl bg-amber-500 text-slate-950 text-sm font-black"
                >
                  📡 Zapisz nagranie w kolejce offline
                </button>
              )}
              <button
                type="button"
                disabled={isParsingAi || recordingContext !== null}
                onClick={() => {
                  setEditingCard(null);
                  setScreen('VOICE_REVIEW');
                }}
                className="w-full min-h-[52px] rounded-2xl border border-slate-700 bg-slate-900 hover:bg-slate-800 active:scale-[0.98] transition px-4 py-3 text-sm font-bold text-slate-200 disabled:opacity-50"
              >
                ⌨️ Wypełnij ręcznie (bez mikrofonu)
              </button>
            </div>
          </section>
        </main>
      )}

      {/* ==================== ŚCIEŻKA GŁOSOWA: REVIEW ==================== */}
      {screen === 'VOICE_REVIEW' && (
        <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
          <div className="flex-1 p-3.5 space-y-3.5 pb-24">
            {(rawText || isEditingTranscript) && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 px-3.5 py-2.5">
                {isEditingTranscript ? (
                  <div className="space-y-2">
                    <textarea
                      value={rawText}
                      onChange={e => setRawText(e.target.value)}
                      rows={2}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      placeholder="Treść meldunku..."
                    />
                    <button
                      type="button"
                      onClick={() => setIsEditingTranscript(false)}
                      className="text-xs font-bold text-emerald-400"
                    >
                      Gotowe ✓
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditingTranscript(true)}
                    className="w-full text-left flex items-start justify-between gap-2"
                  >
                    <p className="text-xs text-slate-300 line-clamp-2">
                      <span className="text-slate-500 font-bold">🎙️ </span>
                      „{rawText}”
                    </p>
                    <span className="text-[11px] font-bold text-slate-500 shrink-0">✏️</span>
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setEditingCard(prev => (prev === 'site' ? null : 'site'))}
                className={`rounded-2xl border p-3 text-left transition active:scale-[0.98] ${
                  isSiteCertain && !isSiteAmbiguous
                    ? 'border-emerald-500/60 bg-emerald-950/40'
                    : 'border-amber-500/80 bg-amber-950/40'
                }`}
              >
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  📍 Budowa
                </div>
                <div
                  className={`mt-1 text-sm font-black leading-tight line-clamp-2 ${
                    isSiteCertain && !isSiteAmbiguous ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {isSiteAmbiguous
                    ? `Wybierz z ${siteCandidates.length} opcji`
                    : isSiteCertain
                    ? displaySiteName
                    : 'Wybierz budowę'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setEditingCard(prev => (prev === 'vendor' ? null : 'vendor'))}
                className={`rounded-2xl border p-3 text-left transition active:scale-[0.98] ${
                  isVendorOk
                    ? 'border-emerald-500/60 bg-emerald-950/40'
                    : 'border-orange-500/80 bg-orange-950/40'
                }`}
              >
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  🏪 Sklep
                </div>
                <div
                  className={`mt-1 text-sm font-black leading-tight line-clamp-2 ${
                    isVendorOk ? 'text-emerald-300' : 'text-orange-300'
                  }`}
                >
                  {isVendorOk ? vendorHint : 'Wybierz sklep'}
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setEditingCard(prev => (prev === 'purchase_mode' ? null : 'purchase_mode'))
                }
                className={`rounded-2xl border p-3 text-left transition active:scale-[0.98] ${
                  isModeOk
                    ? 'border-emerald-500/60 bg-emerald-950/40'
                    : 'border-orange-500/80 bg-orange-950/40'
                }`}
              >
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  📄 Dokument
                </div>
                <div
                  className={`mt-1 text-sm font-black leading-tight ${
                    isModeOk ? 'text-emerald-300' : 'text-orange-300'
                  }`}
                >
                  {purchaseMode === 'WZ_DELIVERY'
                    ? wzRef
                      ? `📦 WZ: ${wzRef}`
                      : '📦 Na WZ'
                    : purchaseMode === 'DIRECT_KSEF'
                    ? '🧾 Faktura KSeF'
                    : 'WZ czy KSeF?'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setEditingCard(prev => (prev === 'items' ? null : 'items'))}
                className={`rounded-2xl border p-3 text-left transition active:scale-[0.98] ${
                  hasItemsHint
                    ? 'border-emerald-500/60 bg-emerald-950/40'
                    : 'border-slate-700 bg-slate-900/70'
                }`}
              >
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  🧱 Co kupiłeś
                </div>
                <div
                  className={`mt-1 text-sm font-black leading-tight line-clamp-2 ${
                    hasItemsHint ? 'text-emerald-300' : 'text-slate-400'
                  }`}
                >
                  {parsedItems.length > 0
                    ? parsedItems
                        .map(i => (i.quantity ? `${i.quantity}x ${i.name}` : i.name))
                        .join(', ')
                    : manualItemInput.trim() || 'Opcjonalnie (dodaj 1 rzecz)'}
                </div>
              </button>
            </div>

            {showSiteSection && (
              <section className="rounded-3xl border border-amber-500/40 bg-slate-900 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-amber-300">
                    {isSiteAmbiguous
                      ? '⭐ Doprecyzuj budowę (kilka pasujących):'
                      : '📍 Wybierz budowę:'}
                  </h2>
                  {isSiteCertain && !isSiteAmbiguous && (
                    <button
                      type="button"
                      onClick={() => setEditingCard(null)}
                      className="text-xs font-bold text-slate-400"
                    >
                      Zwiń
                    </button>
                  )}
                </div>

                {siteCandidates.length > 1 && (
                  <div className="grid grid-cols-1 gap-2">
                    {siteCandidates.map(cand => (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => {
                          setSelectedSiteId(cand.id);
                          setSiteHint(cand.name);
                          setSiteCandidates([]);
                          setEditingCard(null);
                        }}
                        className="min-h-[54px] w-full rounded-2xl border-2 border-amber-400/80 bg-amber-500/15 hover:bg-amber-500/25 px-4 py-3.5 text-left text-base font-black text-amber-200 active:scale-[0.98] transition"
                      >
                        ⭐ {cand.name}
                      </button>
                    ))}
                  </div>
                )}

                <input
                  type="text"
                  value={siteSearch}
                  onChange={e => setSiteSearch(e.target.value)}
                  placeholder="🔍 Szukaj budowy..."
                  className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm font-bold text-white placeholder:text-slate-500"
                />

                <div className="grid grid-cols-1 gap-2 max-h-64 overflow-y-auto pr-0.5">
                  {filteredSites.map(s => {
                    const active = selectedSiteId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSelectedSiteId(s.id);
                          setSiteHint(s.name);
                          setSiteCandidates([]);
                          setEditingCard(null);
                        }}
                        className={`min-h-[52px] w-full rounded-2xl border px-4 py-3.5 text-left text-sm font-black transition active:scale-[0.98] ${
                          active
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-700 bg-slate-950 text-slate-100 hover:border-slate-500'
                        }`}
                      >
                        {s.name}
                        {s.location ? (
                          <span className="block text-xs font-normal text-slate-400 mt-0.5">
                            {s.location}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {showVendorSection && (
              <section className="rounded-3xl border border-orange-500/40 bg-slate-900 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-orange-300">🏪 Gdzie kupiłeś?</h2>
                  {isVendorOk && (
                    <button
                      type="button"
                      onClick={() => setEditingCard(null)}
                      className="text-xs font-bold text-slate-400"
                    >
                      Zwiń
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {vendorTiles.map(v => {
                    const active = vendorHint === v.vendor_hint && !customVendorMode;
                    return (
                      <button
                        key={v.vendor_hint}
                        type="button"
                        onClick={() => {
                          setVendorHint(v.vendor_hint);
                          setVendorNipHint(v.vendor_nip_hint);
                          setCustomVendorMode(false);
                          setEditingCard(null);
                        }}
                        className={`min-h-[52px] rounded-2xl border px-3 py-3 text-sm font-black transition active:scale-[0.98] ${
                          active
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-700 bg-slate-950 text-slate-100 hover:border-slate-500'
                        }`}
                      >
                        {v.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setCustomVendorMode(true);
                      setVendorNipHint(null);
                    }}
                    className={`min-h-[52px] rounded-2xl border px-3 py-3 text-sm font-black transition active:scale-[0.98] ${
                      customVendorMode
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    Inny sklep...
                  </button>
                </div>

                {customVendorMode && (
                  <input
                    type="text"
                    value={vendorHint}
                    onChange={e => setVendorHint(e.target.value)}
                    placeholder="Wpisz nazwę sklepu / hurtowni..."
                    className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm font-bold text-white"
                  />
                )}
              </section>
            )}

            {showModeSection && (
              <section className="rounded-3xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-slate-200">📄 Jaki dokument?</h2>
                  {isModeOk && editingCard === 'purchase_mode' && (
                    <button
                      type="button"
                      onClick={() => setEditingCard(null)}
                      className="text-xs font-bold text-slate-400"
                    >
                      Zwiń
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPurchaseMode('WZ_DELIVERY');
                      setEditingCard(null);
                    }}
                    className={`min-h-[76px] rounded-2xl border p-3 flex flex-col items-center justify-center gap-1 transition active:scale-[0.98] ${
                      purchaseMode === 'WZ_DELIVERY'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-950 text-slate-200'
                    }`}
                  >
                    <span className="text-2xl">📦</span>
                    <span className="text-sm font-black">Na WZ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPurchaseMode('DIRECT_KSEF');
                      setWzRef('');
                      setEditingCard(null);
                    }}
                    className={`min-h-[76px] rounded-2xl border p-3 flex flex-col items-center justify-center gap-1 transition active:scale-[0.98] ${
                      purchaseMode === 'DIRECT_KSEF'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-950 text-slate-200'
                    }`}
                  >
                    <span className="text-2xl">🧾</span>
                    <span className="text-sm font-black">Faktura KSeF</span>
                  </button>
                </div>

                {purchaseMode === 'WZ_DELIVERY' && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={wzRef}
                      onChange={e => setWzRef(e.target.value.toUpperCase())}
                      placeholder="Numer WZ (np. WZP/1653)"
                      className="flex-1 min-h-[48px] rounded-2xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-bold text-white placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        recordingContext === 'WZ_REF'
                          ? stopRecording()
                          : startRecording('WZ_REF')
                      }
                      className={`min-h-[48px] px-4 rounded-2xl border text-sm font-black transition ${
                        recordingContext === 'WZ_REF'
                          ? 'border-rose-400 bg-rose-600 text-white animate-pulse'
                          : 'border-slate-700 bg-slate-800 text-slate-200'
                      }`}
                    >
                      {recordingContext === 'WZ_REF' ? `⏹️ ${recordingSec}s` : '🎙️'}
                    </button>
                  </div>
                )}
              </section>
            )}

            {showItemsSection && (
              <section className="rounded-3xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-slate-200">🧱 Co kupiłeś?</h2>
                  {hasItemsHint && (
                    <button
                      type="button"
                      onClick={() => setEditingCard(null)}
                      className="text-xs font-bold text-slate-400"
                    >
                      Zwiń
                    </button>
                  )}
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">
                  Podaj chociaż 1 przykładową rzecz z zakupu (opcjonalnie możesz dodać ile było pozycji — przy KSeF nie trzeba).
                </p>

                {parsedItems.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {parsedItems.map((it, idx) => (
                      <span
                        key={`${it.name}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200"
                      >
                        {it.quantity ? `${it.quantity} ${it.unit || 'szt'} ` : ''}
                        {it.name}
                        <button
                          type="button"
                          onClick={() =>
                            setParsedItems(prev => prev.filter((_, i) => i !== idx))
                          }
                          className="text-emerald-400 hover:text-white"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleAddManualItem('Różne materiały (bez szczegółów)');
                      setEditingCard(null);
                    }}
                    className="min-h-[44px] rounded-2xl border border-slate-700 bg-slate-950 hover:border-emerald-500/60 px-3.5 py-2 text-xs font-bold text-slate-200 active:scale-[0.98]"
                  >
                    Różne materiały (bez szczegółów)
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualItemInput}
                    onChange={e => setManualItemInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddManualItem(manualItemInput);
                      }
                    }}
                    placeholder="np. płyty OSB, pianka i kołki..."
                    className="flex-1 min-h-[48px] rounded-2xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm font-bold text-white placeholder:text-slate-500"
                  />
                  {manualItemInput.trim() && (
                    <button
                      type="button"
                      onClick={() => handleAddManualItem(manualItemInput)}
                      className="min-h-[48px] rounded-2xl bg-emerald-500 px-4 text-xs font-black text-slate-950"
                    >
                      Dodaj
                    </button>
                  )}
                </div>
              </section>
            )}
          </div>

          <div className="sticky bottom-0 bg-slate-950/95 backdrop-blur border-t border-slate-800 p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            <div className="max-w-md mx-auto flex gap-2.5">
              {recordingContext === 'FOLLOWUP' ? (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="flex-1 min-h-[52px] rounded-2xl bg-rose-600 text-white text-sm font-black animate-pulse px-3"
                >
                  ⏹️ Stop ({recordingSec}s)
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isParsingAi || submitting}
                  onClick={() => void startRecording('FOLLOWUP')}
                  className="flex-1 min-h-[52px] rounded-2xl border border-slate-700 bg-slate-900 hover:bg-slate-800 active:scale-[0.98] transition text-sm font-black text-slate-100 px-3 disabled:opacity-50"
                >
                  {isParsingAi ? '✨ AI...' : '🎙️ Dopowiedz braki'}
                </button>
              )}

              <button
                type="button"
                disabled={!isSiteCertain || !isModeOk || submitting || isParsingAi}
                onClick={() => void handleSubmitVoiceNote()}
                className="flex-[1.4] min-h-[52px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] transition text-sm font-black text-slate-950 px-4 disabled:opacity-40 disabled:bg-slate-800 disabled:text-slate-500"
              >
                {submitting ? 'Wysyłanie...' : '✅ Wyślij meldunek'}
              </button>
            </div>
          </div>
        </main>
      )}

      {/* ==================== EKRAN 3: DONE ==================== */}
      {screen === 'DONE' && submittedSummary && (
        <main className="max-w-md mx-auto w-full flex-1 flex flex-col justify-between p-4">
          <div className="my-auto space-y-4">
            <div className="rounded-3xl border border-emerald-500/50 bg-emerald-950/30 p-5 space-y-3 text-center">
              <div className="text-5xl">✅</div>
              <h2 className="text-xl font-black text-emerald-300">{submittedSummary.title}</h2>
              <div className="text-left rounded-2xl bg-slate-950/70 border border-slate-800 p-4 space-y-2 text-sm">
                <div>
                  <span className="text-slate-400 font-bold">📅 Data: </span>
                  <span className="font-black text-slate-100">{submittedSummary.date}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold">📍 Budowa: </span>
                  <span className="font-black text-slate-100">{submittedSummary.site}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold">🏪 Sklep: </span>
                  <span className="font-black text-slate-100">{submittedSummary.vendor}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold">📄 Dokument: </span>
                  <span className="font-black text-slate-100">
                    {submittedSummary.modeLabel}
                    {submittedSummary.wzRef ? ` (${submittedSummary.wzRef})` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold">🧱 Szczegóły: </span>
                  <span className="font-bold text-slate-200">{submittedSummary.itemsText}</span>
                </div>
                {submittedSummary.extraNote && (
                  <div className="text-xs text-slate-300 italic">
                    💬 {submittedSummary.extraNote}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="pb-2">
            <button
              type="button"
              onClick={resetAll}
              className="w-full min-h-[60px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] transition text-base font-black text-slate-950 shadow-xl"
            >
              🎙️ Kolejny meldunek
            </button>
          </div>
        </main>
      )}
    </div>
  );
}
