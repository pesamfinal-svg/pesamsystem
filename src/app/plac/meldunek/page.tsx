'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { useAuth } from '@/lib/auth/AuthContext';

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

type ScreenState = 'SPEAK' | 'REVIEW' | 'DONE';
type EditableCard = 'site' | 'vendor' | 'purchase_mode' | 'items';

const DEFAULT_VENDOR_TILES: VendorTile[] = [
  { label: 'Ogrodnik Ruciak', vendor_hint: 'Ogrodnik Ruciak', vendor_nip_hint: null },
  { label: 'CMB Dębica', vendor_hint: 'CMB Dębica', vendor_nip_hint: null },
  { label: 'Bricoman / Brico', vendor_hint: 'Bricoman / Brico', vendor_nip_hint: null },
  { label: 'SIG', vendor_hint: 'SIG', vendor_nip_hint: null },
  { label: 'Castorama', vendor_hint: 'Castorama', vendor_nip_hint: null },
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

export default function PlacMeldunekPage() {
  const { user } = useAuth();

  // Dane ze źródeł Firestore
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [vendorTiles, setVendorTiles] = useState<VendorTile[]>(DEFAULT_VENDOR_TILES);
  const [recentNotes, setRecentNotes] = useState<DriverNoteItem[]>([]);

  // Główny stan ekranu (SPEAK -> REVIEW -> DONE)
  const [screen, setScreen] = useState<ScreenState>('SPEAK');
  const [editingCard, setEditingCard] = useState<EditableCard | null>(null);
  const [isEditingTranscript, setIsEditingTranscript] = useState(false);

  // Data zdarzenia (domyślnie zwinięta pod chipem w nagłówku)
  const [eventDate, setEventDate] = useState<string>(() => getLocalDateStr(0));
  const [isDateEditorOpen, setIsDateEditorOpen] = useState(false);

  // Dane meldunku
  const [siteSearch, setSiteSearch] = useState('');
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [siteHint, setSiteHint] = useState('');
  const [siteCandidates, setSiteCandidates] = useState<SiteOption[]>([]);

  const [vendorHint, setVendorHint] = useState('');
  const [vendorNipHint, setVendorNipHint] = useState<string | null>(null);
  const [customVendorMode, setCustomVendorMode] = useState(false);

  const [purchaseMode, setPurchaseMode] = useState<'' | 'DIRECT_KSEF' | 'WZ_DELIVERY'>('');
  const [wzRef, setWzRef] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  const [rawText, setRawText] = useState('');
  const [manualItemInput, setManualItemInput] = useState('');
  const [declaredLineCount, setDeclaredLineCount] = useState<number | null>(null);
  const [parsedItems, setParsedItems] = useState<ParsedItem[]>([]);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  // Nagrywanie audio
  const [recordingContext, setRecordingContext] = useState<null | 'START' | 'FOLLOWUP' | 'WZ_REF'>(null);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isParsingAi, setIsParsingAi] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Wysyłka i komunikaty
  const [submitting, setSubmitting] = useState(false);
  const [submittedSummary, setSubmittedSummary] = useState<{
    date: string;
    site: string;
    vendor: string;
    modeLabel: string;
    wzRef?: string;
    itemsText: string;
    photoMsg?: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const driverName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Kierowca';

  const todayStr = useMemo(() => getLocalDateStr(0), []);

  const loadData = async () => {
    try {
      const q = query(collection(db, 'sites'), orderBy('name', 'asc'));
      const snap = await getDocs(q);
      setSites(
        snap.docs.map(d => ({
          id: d.id,
          name: (d.data() as any).name || d.id,
          location: (d.data() as any).location,
        }))
      );
    } catch {
      // ignore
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
      }
    } catch {
      // ignore
    }

    try {
      const resNotes = await fetch('/api/biuro/driver-note');
      const jsonNotes = await resNotes.json();
      if (jsonNotes.success && Array.isArray(jsonNotes.data)) {
        setRecentNotes(jsonNotes.data.slice(0, 5));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredSites = useMemo(() => {
    const q = siteSearch.trim().toLowerCase();
    if (!q) return sites;
    return sites.filter(
      s =>
        s.name.toLowerCase().includes(q) ||
        (s.location && s.location.toLowerCase().includes(q))
    );
  }, [sites, siteSearch]);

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
    stepMode: 'FULL' | 'FOLLOWUP' | 'WZ_REF';
    blob?: Blob;
    text?: string;
  }) => {
    setIsParsingAi(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append('step', opts.stepMode === 'WZ_REF' ? 'FOLLOWUP' : opts.stepMode);
      fd.append('activeSites', JSON.stringify(sites));
      fd.append('knownVendors', JSON.stringify(vendorTiles.map(v => v.vendor_hint)));

      if (opts.stepMode === 'FOLLOWUP' || opts.stepMode === 'WZ_REF') {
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
          })
        );
      }

      if (opts.blob) fd.append('audio', opts.blob, 'voice.webm');
      if (opts.text) fd.append('text', opts.text);

      const res = await fetch('/api/plac/driver-wizard-parse', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się przeanalizować nagrania.');
      }

      if (opts.stepMode === 'WZ_REF') {
        if (json.wz_ref) setWzRef(json.wz_ref);
        else if (json.transcript) setWzRef(json.transcript.toUpperCase().trim());
        return;
      }

      // Budowa i niejednoznaczni kandydaci
      const cands: SiteOption[] = Array.isArray(json.site_candidates) ? json.site_candidates : [];
      if (json.site_id) {
        setSelectedSiteId(json.site_id);
        setSiteHint(json.site_hint || '');
        setSiteCandidates([]);
      } else if (cands.length > 1) {
        setSelectedSiteId('');
        setSiteHint(json.site_hint || '');
        setSiteCandidates(cands);
      } else if (json.site_hint && !selectedSiteId) {
        setSiteHint(json.site_hint);
        setSiteCandidates([]);
      }

      // Hurtownia
      if (json.vendor_hint) {
        const matchedTile = matchVendorTile(json.vendor_hint);
        setVendorHint(matchedTile ? matchedTile.vendor_hint : json.vendor_hint);
        setVendorNipHint(matchedTile?.vendor_nip_hint || null);
      }

      // Tryb dokumentu & WZ
      if (json.purchase_mode === 'DIRECT_KSEF' || json.purchase_mode === 'WZ_DELIVERY') {
        setPurchaseMode(json.purchase_mode);
      }
      if (json.wz_ref) setWzRef(json.wz_ref);

      // Transkrypcja (w FOLLOWUP dopisujemy)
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

      setEditingCard(null);
      setScreen('REVIEW');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Błąd analizy AI.');
    } finally {
      setIsParsingAi(false);
    }
  };

  const startRecording = async (ctx: 'START' | 'FOLLOWUP' | 'WZ_REF') => {
    setErrorMsg(null);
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
      setErrorMsg('Brak dostępu do mikrofonu. Kliknij „Wypełnij ręcznie”.');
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

  const resetWizard = () => {
    setScreen('SPEAK');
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
    setPhotoFile(null);
    setRawText('');
    setManualItemInput('');
    setDeclaredLineCount(null);
    setParsedItems([]);
    setAudioBlob(null);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setSubmittedSummary(null);
    setErrorMsg(null);
  };

  const isSiteCertain = Boolean(selectedSiteId) || (Boolean(siteHint.trim()) && siteCandidates.length <= 1);
  const isSiteAmbiguous = !selectedSiteId && siteCandidates.length > 1;
  const isVendorOk = Boolean(vendorHint.trim());
  const isModeOk = purchaseMode === 'DIRECT_KSEF' || purchaseMode === 'WZ_DELIVERY';
  const hasItemsHint = parsedItems.length > 0 || Boolean(manualItemInput.trim());

  const canSubmit = isSiteCertain && isModeOk && !submitting && !isParsingAi;

  const handleAddManualItem = (nameToAdd: string) => {
    const cleaned = nameToAdd.trim();
    if (!cleaned) return;
    setParsedItems(prev => [...prev, { name: cleaned, quantity: null, unit: null }]);
    setManualItemInput('');
  };

  const handleSubmit = async () => {
    if (!isSiteCertain || !isModeOk) {
      setErrorMsg('Wybierz budowę oraz tryb dokumentu (WZ lub Faktura KSeF).');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    const chosenSite = sites.find(s => s.id === selectedSiteId);
    const effectiveSiteName = chosenSite?.name || siteHint.trim() || null;

    const finalItems: ParsedItem[] =
      manualItemInput.trim() && !parsedItems.some(i => i.name.toLowerCase() === manualItemInput.trim().toLowerCase())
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

      const resNote = await fetch('/api/biuro/driver-note', { method: 'POST', body: fd });
      const jsonNote = await resNote.json();
      if (!resNote.ok || !jsonNote.success) {
        throw new Error(jsonNote.error || 'Błąd zapisu meldunku.');
      }

      let photoMsg = '';
      if (photoFile) {
        const fdPhoto = new FormData();
        fdPhoto.append('file', photoFile, photoFile.name);
        const combinedDriverText = [
          jsonNote.transcript || fallbackRawText,
          effectiveSiteName ? `na budowę ${effectiveSiteName}` : '',
        ]
          .filter(Boolean)
          .join(', ');
        if (combinedDriverText) fdPhoto.append('driverText', combinedDriverText);

        const resDoc = await fetch('/api/biuro/process-document', {
          method: 'POST',
          body: fdPhoto,
        });
        const jsonDoc = await resDoc.json();
        if (!resDoc.ok || !jsonDoc.success) {
          throw new Error(jsonDoc.error || 'Błąd przetwarzania zdjęcia dokumentu.');
        }
        photoMsg = `Zdjęcie: ${jsonDoc.data?.document?.number || photoFile.name}`;
      }

      const modeLabel =
        purchaseMode === 'DIRECT_KSEF' ? '🧾 Faktura KSeF' : '📦 Na WZ';

      setSubmittedSummary({
        date: eventDate,
        site: effectiveSiteName || 'Nie podano',
        vendor: vendorHint.trim() || 'Nie podano',
        modeLabel,
        wzRef: wzRef.trim() || undefined,
        itemsText:
          finalItems.length > 0
            ? finalItems
                .map(i => (i.quantity ? `${i.quantity} ${i.unit || 'szt'} ${i.name}` : i.name))
                .join(', ')
            : 'Bez szczegółów towaru',
        photoMsg: photoMsg || undefined,
      });
      setScreen('DONE');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Wystąpił błąd podczas wysyłania.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedSiteObj = sites.find(s => s.id === selectedSiteId);
  const displaySiteName = selectedSiteObj?.name || siteHint || 'Brak budowy';
  const dateChipText = formatShortDateChip(eventDate, todayStr);
  const isCustomDate = eventDate !== todayStr;

  const showSiteSection = !isSiteCertain || isSiteAmbiguous || editingCard === 'site';
  const showVendorSection = !isVendorOk || editingCard === 'vendor';
  const showModeSection =
    !isModeOk || purchaseMode === 'WZ_DELIVERY' || editingCard === 'purchase_mode';
  const showItemsSection = !hasItemsHint || editingCard === 'items';

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-100 flex flex-col">
      {/* Kompaktowy Nagłówek h-14 */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-800 bg-slate-900/95 backdrop-blur px-3 flex items-center justify-between gap-2">
        <Link
          href="/plac"
          className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 active:scale-95 transition whitespace-nowrap"
        >
          ← Wróć
        </Link>

        <h1 className="text-sm font-black tracking-wide text-slate-100 truncate">
          Meldunek Zakupu
        </h1>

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
      </header>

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

      {/* Błędy globalne */}
      {errorMsg && (
        <div className="max-w-md mx-auto w-full px-4 pt-3">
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
        </div>
      )}

      {/* ==================== EKRAN 1: SPEAK ==================== */}
      {screen === 'SPEAK' && (
        <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
          <section className="min-h-[calc(100dvh-72px)] flex flex-col justify-between p-4">
            {/* Góra: krótka, czytelna instrukcja w aucie */}
            <div className="pt-2 text-center space-y-2.5">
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

            {/* Środek: ogromny przycisk mikrofonu */}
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
                  onClick={() => startRecording('START')}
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

            {/* Dół: przycisk ręcznego wypełnienia */}
            <div className="pb-1">
              <button
                type="button"
                disabled={isParsingAi || recordingContext !== null}
                onClick={() => {
                  setEditingCard(null);
                  setScreen('REVIEW');
                }}
                className="w-full min-h-[52px] rounded-2xl border border-slate-700 bg-slate-900 hover:bg-slate-800 active:scale-[0.98] transition px-4 py-3 text-sm font-bold text-slate-200 disabled:opacity-50"
              >
                ⌨️ Wypełnij ręcznie (bez mikrofonu)
              </button>
            </div>
          </section>

          {/* Poniżej ekranu startowego: Ostatnie meldunki (5) */}
          {recentNotes.length > 0 && (
            <section className="px-4 pb-8 pt-2 space-y-2.5 border-t border-slate-900">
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

      {/* ==================== EKRAN 2: REVIEW ==================== */}
      {screen === 'REVIEW' && (
        <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
          <div className="flex-1 p-3.5 space-y-3.5 pb-24">
            {/* 1. Pasek transkrypcji (zwinięty/kompaktowy z opcją edycji) */}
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

            {/* 2. Siatka 4 dużych kart stanu (grid-cols-2 gap-2.5) */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* Karta 1: Budowa */}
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

              {/* Karta 2: Sklep / Hurtownia */}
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

              {/* Karta 3: Dokument */}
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

              {/* Karta 4: Co kupiłeś */}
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

            {/* 3. Sekcja aktywna — TYLKO brakujące / niejednoznaczne lub kliknięte do edycji */}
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

                {/* Sugerowane kandydatki przy niejednoznaczności */}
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
                  <h2 className="text-sm font-black text-orange-300">
                    🏪 Gdzie kupiłeś?
                  </h2>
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
                  <h2 className="text-sm font-black text-slate-200">
                    📄 Jaki dokument?
                  </h2>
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
                      setPhotoFile(null);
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

                {/* Numer WZ + opcjonalne zdjęcie TYLKO dla WZ_DELIVERY */}
                {purchaseMode === 'WZ_DELIVERY' && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex gap-2">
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

                    <label className="min-h-[48px] flex items-center justify-between gap-2 rounded-2xl border border-dashed border-slate-700 bg-slate-950/60 px-4 py-2.5 text-xs font-bold text-slate-300 cursor-pointer">
                      <span>
                        📷 {photoFile ? `Wybrano: ${photoFile.name}` : 'Zrób zdjęcie kwitu WZ (opcjonalnie)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        capture="environment"
                        className="hidden"
                        onChange={e => setPhotoFile(e.target.files?.[0] || null)}
                      />
                    </label>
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

          {/* 4. Stała dolna belka akcji */}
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
                  onClick={() => startRecording('FOLLOWUP')}
                  className="flex-1 min-h-[52px] rounded-2xl border border-slate-700 bg-slate-900 hover:bg-slate-800 active:scale-[0.98] transition text-sm font-black text-slate-100 px-3 disabled:opacity-50"
                >
                  {isParsingAi ? '✨ AI...' : '🎙️ Dopowiedz braki'}
                </button>
              )}

              <button
                type="button"
                disabled={!canSubmit}
                onClick={handleSubmit}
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
              <h2 className="text-xl font-black text-emerald-300">
                Meldunek wysłany do Biura AI!
              </h2>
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
                  <span className="text-slate-400 font-bold">🧱 Towar: </span>
                  <span className="font-bold text-slate-200">{submittedSummary.itemsText}</span>
                </div>
                {submittedSummary.photoMsg && (
                  <div className="text-xs font-bold text-emerald-400">
                    📸 {submittedSummary.photoMsg}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="pb-2">
            <button
              type="button"
              onClick={resetWizard}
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
