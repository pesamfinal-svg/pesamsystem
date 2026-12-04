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
  quantity: number;
  unit: string;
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

interface PendingWzItem {
  reconciliation_id: string;
  metadata: { source_wz_id: string; status: string; created_at?: string };
  parties: { vendor: { name: string }; target_site: string };
  financial_summary: { total_net_wz: number };
  items: Array<{ lp: number }>;
}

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

export default function PlacMeldunekPage() {
  const { user } = useAuth();
  const [activeView, setActiveView] = useState<'driver' | 'warehouse'>('driver');

  // Dane ze źródeł Firestore
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [vendorTiles, setVendorTiles] = useState<VendorTile[]>(DEFAULT_VENDOR_TILES);
  const [recentNotes, setRecentNotes] = useState<DriverNoteItem[]>([]);
  const [pendingWz, setPendingWz] = useState<PendingWzItem[]>([]);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  // Stan kreatora 5-krokowego
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [eventDate, setEventDate] = useState<string>(() => getLocalDateStr(0));
  const [isDateEditorOpen, setIsDateEditorOpen] = useState(false);

  // Krok 1: Budowa
  const [siteSearch, setSiteSearch] = useState('');
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [siteHint, setSiteHint] = useState('');

  // Krok 2: Hurtownia
  const [vendorHint, setVendorHint] = useState('');
  const [vendorNipHint, setVendorNipHint] = useState<string | null>(null);
  const [customVendorMode, setCustomVendorMode] = useState(false);

  // Krok 3: Dokument
  const [purchaseMode, setPurchaseMode] = useState<'' | 'DIRECT_KSEF' | 'WZ_DELIVERY'>('');
  const [wzRef, setWzRef] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  // Krok 4: Co kupiłeś
  const [rawText, setRawText] = useState('');
  const [declaredLineCount, setDeclaredLineCount] = useState<number | null>(null);
  const [parsedItems, setParsedItems] = useState<ParsedItem[]>([]);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  // Nagrywanie audio (wspólne dla różnych przycisków mikrofonu)
  const [recordingContext, setRecordingContext] = useState<null | 'TURBO' | 'SITE' | 'VENDOR' | 'WZ_REF' | 'ITEMS'>(null);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isParsingAi, setIsParsingAi] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Wysyłka i potwierdzenie
  const [submitting, setSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState<string | null>(null);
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

    try {
      const resDel = await fetch('/api/biuro/reconciled-deliveries');
      const jsonDel = await resDel.json();
      if (jsonDel.success && Array.isArray(jsonDel.data)) {
        setPendingWz(
          jsonDel.data.filter((d: PendingWzItem) => d.metadata?.status === 'PENDING_HITL_VOICE')
        );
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

  const callWizardParse = async (opts: {
    stepMode: 'FULL' | 'SITE' | 'VENDOR' | 'ITEMS';
    blob?: Blob;
    text?: string;
  }) => {
    setIsParsingAi(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append('step', opts.stepMode);
      fd.append('activeSites', JSON.stringify(sites));
      fd.append('knownVendors', JSON.stringify(vendorTiles.map(v => v.vendor_hint)));
      if (opts.blob) fd.append('audio', opts.blob, 'voice.webm');
      if (opts.text) fd.append('text', opts.text);

      const res = await fetch('/api/plac/driver-wizard-parse', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się przeanalizować nagrania.');
      }

      if (opts.stepMode === 'FULL') {
        if (json.site_id) {
          setSelectedSiteId(json.site_id);
          setSiteHint(json.site_hint || '');
        } else if (json.site_hint) {
          setSelectedSiteId('');
          setSiteHint(json.site_hint);
        }
        if (json.vendor_hint) {
          const matchedTile = vendorTiles.find(
            v =>
              v.vendor_hint.toLowerCase().includes(json.vendor_hint.toLowerCase()) ||
              json.vendor_hint.toLowerCase().includes(v.vendor_hint.toLowerCase())
          );
          setVendorHint(matchedTile ? matchedTile.vendor_hint : json.vendor_hint);
          setVendorNipHint(matchedTile?.vendor_nip_hint || null);
        }
        if (json.purchase_mode === 'DIRECT_KSEF' || json.purchase_mode === 'WZ_DELIVERY') {
          setPurchaseMode(json.purchase_mode);
        }
        if (json.wz_ref) setWzRef(json.wz_ref);
        if (json.transcript) setRawText(json.transcript);
        if (json.declared_line_count) setDeclaredLineCount(json.declared_line_count);
        if (Array.isArray(json.items)) setParsedItems(json.items);
        setStep(5);
      } else if (opts.stepMode === 'SITE') {
        if (json.site_id) {
          setSelectedSiteId(json.site_id);
          setSiteHint(json.site_hint || '');
        } else {
          setSelectedSiteId('');
          setSiteHint(json.site_hint || json.transcript || '');
        }
      } else if (opts.stepMode === 'VENDOR') {
        const vName = json.vendor_hint || json.transcript || '';
        const matchedTile = vendorTiles.find(
          v =>
            v.vendor_hint.toLowerCase().includes(vName.toLowerCase()) ||
            vName.toLowerCase().includes(v.vendor_hint.toLowerCase())
        );
        setVendorHint(matchedTile ? matchedTile.vendor_hint : vName);
        setVendorNipHint(matchedTile?.vendor_nip_hint || null);
        setCustomVendorMode(true);
      } else if (opts.stepMode === 'ITEMS') {
        if (json.transcript) setRawText(json.transcript);
        if (json.declared_line_count) setDeclaredLineCount(json.declared_line_count);
        if (Array.isArray(json.items)) setParsedItems(json.items);
        if (!purchaseMode && (json.purchase_mode === 'DIRECT_KSEF' || json.purchase_mode === 'WZ_DELIVERY')) {
          setPurchaseMode(json.purchase_mode);
        }
        if (!wzRef && json.wz_ref) setWzRef(json.wz_ref);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Błąd analizy AI.');
    } finally {
      setIsParsingAi(false);
    }
  };

  const startRecording = async (ctx: 'TURBO' | 'SITE' | 'VENDOR' | 'WZ_REF' | 'ITEMS') => {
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

        if (ctx === 'ITEMS' || ctx === 'TURBO') {
          setAudioBlob(blob);
          setAudioUrl(prev => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(blob);
          });
        }

        if (ctx === 'WZ_REF') {
          await callWizardParse({ stepMode: 'FULL', blob });
          return;
        }

        await callWizardParse({
          stepMode: ctx === 'TURBO' ? 'FULL' : ctx,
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
      setErrorMsg('Brak dostępu do mikrofonu. Możesz wpisać dane ręcznie.');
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
    setStep(1);
    setSelectedSiteId('');
    setSiteHint('');
    setSiteSearch('');
    setVendorHint('');
    setVendorNipHint(null);
    setCustomVendorMode(false);
    setPurchaseMode('');
    setWzRef('');
    setPhotoFile(null);
    setRawText('');
    setDeclaredLineCount(null);
    setParsedItems([]);
    setAudioBlob(null);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setSubmittedSuccess(null);
    setErrorMsg(null);
  };

  const handleSubmit = async () => {
    if (!rawText.trim() && !audioBlob && parsedItems.length === 0 && !photoFile) {
      setErrorMsg('Dodaj krótki opis, nagranie głosowe lub zdjęcie dokumentu.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    const chosenSite = sites.find(s => s.id === selectedSiteId);
    const effectiveSiteName = chosenSite?.name || siteHint.trim() || null;

    try {
      let transcriptForWz = rawText.trim();
      if (rawText.trim() || audioBlob || parsedItems.length > 0) {
        const fd = new FormData();
        if (audioBlob) fd.append('audio', audioBlob, 'meldunek.webm');
        if (rawText.trim()) fd.append('raw_text', rawText.trim());
        if (wzRef.trim()) fd.append('wz_ref', wzRef.trim());
        if (purchaseMode) fd.append('purchase_mode', purchaseMode);
        fd.append('driver_name', driverName);
        fd.append('event_date', eventDate);
        if (selectedSiteId) fd.append('site_id', selectedSiteId);
        if (effectiveSiteName) fd.append('site_name', effectiveSiteName);
        if (vendorHint.trim()) fd.append('vendor_hint', vendorHint.trim());
        if (vendorNipHint) fd.append('vendor_nip_hint', vendorNipHint);
        if (declaredLineCount) fd.append('declared_line_count', String(declaredLineCount));
        if (parsedItems.length > 0) {
          fd.append('pre_parsed_items', JSON.stringify(parsedItems));
          fd.append('skip_ai', 'true');
        }

        const resNote = await fetch('/api/biuro/driver-note', { method: 'POST', body: fd });
        const jsonNote = await resNote.json();
        if (!resNote.ok || !jsonNote.success) {
          throw new Error(jsonNote.error || 'Błąd zapisu meldunku.');
        }

        transcriptForWz = jsonNote.transcript || transcriptForWz;
      }

      let photoMsg = '';
      if (photoFile) {
        const fdPhoto = new FormData();
        fdPhoto.append('file', photoFile, photoFile.name);
        const combinedDriverText = [
          transcriptForWz,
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
        photoMsg = `\n📸 Przetworzono zdjęcie: ${jsonDoc.data?.document?.number || photoFile.name}`;
      }

      const modeLabel =
        purchaseMode === 'DIRECT_KSEF'
          ? 'Faktura na KSeF (bez WZ)'
          : purchaseMode === 'WZ_DELIVERY'
          ? 'Dostawa na WZ'
          : 'Auto-rozpoznano';

      setSubmittedSuccess(
        `✅ Meldunek wysłany do Biura AI!\n📅 Data: ${eventDate} • 📍 ${effectiveSiteName || 'Nie podano'} • 🏪 ${vendorHint || 'Nie podano'} • ${modeLabel}${photoMsg}`
      );
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Wystąpił błąd podczas wysyłania.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprovePendingWz = async (reconciliationId: string) => {
    setApprovingId(reconciliationId);
    try {
      const res = await fetch('/api/biuro/reconciled-deliveries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reconciliation_id: reconciliationId, approve_hitl: true }),
      });
      if (res.ok) {
        await loadData();
      }
    } finally {
      setApprovingId(null);
    }
  };

  const selectedSiteObj = sites.find(s => s.id === selectedSiteId);
  const displaySiteName = selectedSiteObj?.name || siteHint || 'Nie wybrano';

  const stepLabels = [
    { num: 1 as const, label: 'Budowa' },
    { num: 2 as const, label: 'Skąd zakup' },
    { num: 3 as const, label: 'Dokument' },
    { num: 4 as const, label: 'Co kupiłeś' },
    { num: 5 as const, label: 'Wyślij' },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-14">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <Link
            href="/plac"
            className="px-3 py-1.5 rounded-xl bg-slate-800 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            ← Wróć
          </Link>
          <div className="text-center">
            <h1 className="text-sm font-black text-emerald-400 uppercase tracking-wide">
              Kreator Meldunku Kierowcy
            </h1>
            <p className="text-[10px] text-slate-400">{driverName}</p>
          </div>
          <div className="w-16" />
        </div>
      </header>

      <main className="max-w-xl mx-auto p-4 space-y-4">
        {/* Przełącznik Kierowca / Magazynier */}
        <div className="grid grid-cols-2 gap-2 bg-slate-900 p-1.5 rounded-2xl border border-slate-800">
          <button
            type="button"
            onClick={() => setActiveView('driver')}
            className={`py-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
              activeView === 'driver' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            🎙️ Kierowca (Nowe nagranie)
          </button>
          <button
            type="button"
            onClick={() => setActiveView('warehouse')}
            className={`py-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
              activeView === 'warehouse' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            📦 Magazynier ({pendingWz.length} WZ)
          </button>
        </div>

        {activeView === 'driver' ? (
          <div className="space-y-4">
            {/* Pasek Testowy Daty (event_date) */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 px-3.5 py-2.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-300">
                  📅 Data meldunku:{' '}
                  <span className={eventDate === todayStr ? 'text-emerald-400' : 'text-amber-300'}>
                    {eventDate === todayStr ? `Dzisiaj (${eventDate})` : eventDate}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsDateEditorOpen(v => !v)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer"
                >
                  {isDateEditorOpen ? 'Ukryj' : 'Zmień'}
                </button>
              </div>

              {isDateEditorOpen && (
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setEventDate(getLocalDateStr(0))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      eventDate === getLocalDateStr(0)
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    Dzisiaj
                  </button>
                  <button
                    type="button"
                    onClick={() => setEventDate(getLocalDateStr(-1))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      eventDate === getLocalDateStr(-1)
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    Wczoraj
                  </button>
                  <button
                    type="button"
                    onClick={() => setEventDate(getLocalDateStr(-2))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      eventDate === getLocalDateStr(-2)
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    -2 dni
                  </button>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={e => setEventDate(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono ml-auto"
                  />
                </div>
              )}
            </div>

            {submittedSuccess ? (
              <div className="p-6 rounded-3xl border border-emerald-500/40 bg-emerald-950/30 space-y-4 text-center">
                <div className="text-4xl">✅</div>
                <p className="text-xs text-emerald-200 font-semibold whitespace-pre-line leading-relaxed">
                  {submittedSuccess}
                </p>
                <button
                  type="button"
                  onClick={resetWizard}
                  className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm shadow-lg cursor-pointer transition"
                >
                  + Kolejny meldunek
                </button>
              </div>
            ) : (
              <>
                {/* Pasek postępu 5 kroków */}
                <div className="grid grid-cols-5 gap-1.5">
                  {stepLabels.map(s => {
                    const isActive = step === s.num;
                    const isDone = step > s.num;
                    return (
                      <button
                        key={s.num}
                        type="button"
                        onClick={() => setStep(s.num)}
                        className={`py-2 px-1 rounded-xl text-center transition cursor-pointer border ${
                          isActive
                            ? 'bg-emerald-600/25 border-emerald-400 text-emerald-300'
                            : isDone
                            ? 'bg-slate-800/90 border-emerald-700/50 text-emerald-400'
                            : 'bg-slate-900 border-slate-800 text-slate-500'
                        }`}
                      >
                        <div className="text-[10px] font-black">{s.num}</div>
                        <div className="text-[10px] font-bold truncate">{s.label}</div>
                      </button>
                    );
                  })}
                </div>

                {errorMsg && (
                  <div className="p-3 bg-rose-950/70 border border-rose-500/50 rounded-xl text-xs text-rose-200 font-semibold">
                    ⚠️ {errorMsg}
                  </div>
                )}

                {isParsingAi && (
                  <div className="p-3 bg-indigo-950/70 border border-indigo-500/40 rounded-xl text-xs text-indigo-200 font-bold text-center animate-pulse">
                    ✨ AI analizuje nagranie...
                  </div>
                )}

                {/* KROK 1: WYBIERZ BUDOWĘ */}
                {step === 1 && (
                  <div className="space-y-3">
                    {/* Tryb Turbo */}
                    <div className="p-3.5 rounded-2xl border border-indigo-500/30 bg-indigo-950/25 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-black text-indigo-300">
                          🎙️ Powiedz wszystko naraz (AI)
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Np. „Ogrodnik na TC H400, dwie pace hydrochłonne na WZ” → od razu do wysyłki
                        </div>
                      </div>
                      {recordingContext === 'TURBO' ? (
                        <button
                          type="button"
                          onClick={stopRecording}
                          className="shrink-0 px-3.5 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-black animate-pulse cursor-pointer"
                        >
                          ⏹️ {recordingSec}s
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(recordingContext) || isParsingAi}
                          onClick={() => startRecording('TURBO')}
                          className="shrink-0 px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black cursor-pointer"
                        >
                          🎙️ Turbo
                        </button>
                      )}
                    </div>

                    <div className="p-4 rounded-3xl border border-slate-800 bg-slate-900 space-y-3">
                      <h2 className="text-sm font-black text-white">
                        1. Wybierz budowę (Dokąd jedzie materiał?)
                      </h2>

                      <input
                        type="text"
                        value={siteSearch}
                        onChange={e => setSiteSearch(e.target.value)}
                        placeholder="🔍 Szukaj budowy..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                        {filteredSites.map(s => {
                          const selected = selectedSiteId === s.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setSelectedSiteId(s.id);
                                setSiteHint(s.name);
                              }}
                              className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                                selected
                                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 shadow'
                                  : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:border-slate-700'
                              }`}
                            >
                              <div className="text-xs font-black">{s.name}</div>
                              {s.location && (
                                <div className="text-[10px] text-slate-400 mt-0.5">{s.location}</div>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {!selectedSiteId && siteHint && (
                        <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-xs text-emerald-200">
                          📍 Wykryta nazwa budowy: <b>{siteHint}</b>
                        </div>
                      )}

                      <div className="pt-1 flex flex-col gap-2">
                        {recordingContext === 'SITE' ? (
                          <button
                            type="button"
                            onClick={stopRecording}
                            className="w-full py-3 rounded-xl bg-rose-600 text-white text-xs font-black animate-pulse cursor-pointer"
                          >
                            ⏹️ Zatrzymaj nagrywanie nazwy budowy ({recordingSec}s)
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(recordingContext) || isParsingAi}
                            onClick={() => startRecording('SITE')}
                            className="w-full py-2.5 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-xs font-bold text-slate-200 cursor-pointer"
                          >
                            🎙️ Nie ma na liście — powiedz nazwę budowy
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!selectedSiteId && !siteHint.trim()}
                        onClick={() => setStep(2)}
                        className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black text-sm cursor-pointer transition"
                      >
                        Dalej →
                      </button>
                    </div>
                  </div>
                )}

                {/* KROK 2: SKĄD ZAKUP (HURTOWNIA) */}
                {step === 2 && (
                  <div className="p-4 rounded-3xl border border-slate-800 bg-slate-900 space-y-3">
                    <h2 className="text-sm font-black text-white">
                      2. Skąd zakup? (Hurtownia / Sklep)
                    </h2>

                    <div className="grid grid-cols-2 gap-2">
                      {vendorTiles.map(vt => {
                        const selected =
                          vendorHint.toLowerCase() === vt.vendor_hint.toLowerCase() && !customVendorMode;
                        return (
                          <button
                            key={vt.label}
                            type="button"
                            onClick={() => {
                              setCustomVendorMode(false);
                              setVendorHint(vt.vendor_hint);
                              setVendorNipHint(vt.vendor_nip_hint);
                            }}
                            className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                              selected
                                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                                : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:border-slate-700'
                            }`}
                          >
                            <div className="text-xs font-black">{vt.label}</div>
                            {vt.vendor_nip_hint && (
                              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                NIP: {vt.vendor_nip_hint}
                              </div>
                            )}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => {
                          setCustomVendorMode(true);
                          setVendorNipHint(null);
                        }}
                        className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                          customVendorMode
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-black">🏪 Inny sklep / hurtownia</div>
                      </button>
                    </div>

                    {(customVendorMode || !vendorTiles.some(v => v.vendor_hint === vendorHint)) && (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          value={vendorHint}
                          onChange={e => {
                            setVendorHint(e.target.value);
                            setVendorNipHint(null);
                          }}
                          placeholder="Wpisz nazwę sklepu / hurtowni..."
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                        />
                        {recordingContext === 'VENDOR' ? (
                          <button
                            type="button"
                            onClick={stopRecording}
                            className="w-full py-2.5 rounded-xl bg-rose-600 text-white text-xs font-black animate-pulse cursor-pointer"
                          >
                            ⏹️ Zatrzymaj ({recordingSec}s)
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(recordingContext) || isParsingAi}
                            onClick={() => startRecording('VENDOR')}
                            className="w-full py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-xs font-bold text-slate-200 cursor-pointer"
                          >
                            🎙️ Powiedz nazwę sklepu / hurtowni
                          </button>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                      >
                        ← Wstecz
                      </button>
                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm cursor-pointer"
                      >
                        Dalej →
                      </button>
                    </div>
                  </div>
                )}

                {/* KROK 3: JAKI MASZ DOKUMENT */}
                {step === 3 && (
                  <div className="p-4 rounded-3xl border border-slate-800 bg-slate-900 space-y-3">
                    <h2 className="text-sm font-black text-white">
                      3. Jaki masz dokument?
                    </h2>

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setPurchaseMode('WZ_DELIVERY')}
                        className={`w-full p-4 rounded-2xl border text-left transition cursor-pointer ${
                          purchaseMode === 'WZ_DELIVERY'
                            ? 'border-emerald-400 bg-emerald-500/20'
                            : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-sm font-black text-white">📦 Mam papierowe WZ</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Odbiór towaru na dokument wydania WZ
                        </div>
                      </button>

                      {purchaseMode === 'WZ_DELIVERY' && (
                        <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={wzRef}
                              onChange={e => setWzRef(e.target.value)}
                              placeholder="Numer WZ (opcjonalnie, np. WZP/1653)"
                              className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                            />
                            {recordingContext === 'WZ_REF' ? (
                              <button
                                type="button"
                                onClick={stopRecording}
                                className="px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-black animate-pulse cursor-pointer"
                              >
                                ⏹️
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={Boolean(recordingContext) || isParsingAi}
                                onClick={() => startRecording('WZ_REF')}
                                title="Podyktuj numer WZ"
                                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                              >
                                🎙️
                              </button>
                            )}
                          </div>
                          <div>
                            <label className="text-[11px] font-bold text-slate-400 block mb-1">
                              📷 Zrób zdjęcie WZ (opcjonalnie)
                            </label>
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              capture="environment"
                              onChange={e => setPhotoFile(e.target.files?.[0] || null)}
                              className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-white"
                            />
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setPurchaseMode('DIRECT_KSEF')}
                        className={`w-full p-4 rounded-2xl border text-left transition cursor-pointer ${
                          purchaseMode === 'DIRECT_KSEF'
                            ? 'border-amber-400 bg-amber-500/20'
                            : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-sm font-black text-white">🧾 Faktura na KSeF (bez WZ)</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Zakup „od ręki” bezpośrednio na fakturę w KSeF
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPurchaseMode('')}
                        className={`w-full p-4 rounded-2xl border text-left transition cursor-pointer ${
                          purchaseMode === ''
                            ? 'border-indigo-400 bg-indigo-500/20'
                            : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-sm font-black text-white">🎙️ Nie wiem / Powiem przy nagrywaniu</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          AI ustali tryb automatycznie na podstawie nagrania
                        </div>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                      >
                        ← Wstecz
                      </button>
                      <button
                        type="button"
                        onClick={() => setStep(4)}
                        className="py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm cursor-pointer"
                      >
                        Dalej →
                      </button>
                    </div>
                  </div>
                )}

                {/* KROK 4: CO KUPIŁEŚ + PODGLĄD AI */}
                {step === 4 && (
                  <div className="p-4 rounded-3xl border border-slate-800 bg-slate-900 space-y-3.5">
                    <h2 className="text-sm font-black text-white">
                      4. Co kupiłeś? (Krótki meldunek)
                    </h2>

                    <div className="p-3 rounded-2xl bg-slate-950/90 border border-slate-800 text-xs text-slate-300 space-y-1">
                      <div>
                        Wybrano: <b className="text-emerald-300">{displaySiteName}</b> •{' '}
                        <b className="text-amber-300">{vendorHint || 'Dowolna hurtownia'}</b> •{' '}
                        <b>
                          {purchaseMode === 'DIRECT_KSEF'
                            ? 'Faktura KSeF'
                            : purchaseMode === 'WZ_DELIVERY'
                            ? 'Na WZ'
                            : 'Auto'}
                        </b>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Powiedz liczbę pozycji i główny towar (np. „2 pozycje, dwie pace hydrochłonne”).
                      </div>
                    </div>

                    {recordingContext === 'ITEMS' ? (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="w-full py-5 rounded-2xl bg-rose-600 hover:bg-rose-500 animate-pulse text-white font-black text-base shadow-lg cursor-pointer flex items-center justify-center gap-2"
                      >
                        <span className="text-2xl">⏹️</span>
                        <span>Zatrzymaj nagranie ({recordingSec}s)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(recordingContext) || isParsingAi}
                        onClick={() => startRecording('ITEMS')}
                        className="w-full py-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-base shadow-lg cursor-pointer flex items-center justify-center gap-2"
                      >
                        <span className="text-2xl">🎙️</span>
                        <span>{audioBlob ? 'Nagraj ponownie' : 'Nagraj krótki meldunek'}</span>
                      </button>
                    )}

                    {audioUrl && (
                      <audio controls src={audioUrl} className="w-full h-9" />
                    )}

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-400 block">
                        Transkrypcja / opis ręczny:
                      </label>
                      <textarea
                        rows={2}
                        value={rawText}
                        onChange={e => setRawText(e.target.value)}
                        placeholder="np. 2 pozycje, w tym dwie pace hydrochłonne"
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                      />
                      {rawText.trim() && (
                        <button
                          type="button"
                          disabled={isParsingAi}
                          onClick={() => callWizardParse({ stepMode: 'ITEMS', text: rawText.trim() })}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600/30 border border-indigo-500/40 text-[11px] font-bold text-indigo-200 hover:bg-indigo-600/40 cursor-pointer"
                        >
                          ✨ Odśwież podgląd AI z tekstu
                        </button>
                      )}
                    </div>

                    {!photoFile && (
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 block mb-1">
                          📷 Dodaj zdjęcie WZ / paragonu (opcjonalnie):
                        </label>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          capture="environment"
                          onChange={e => setPhotoFile(e.target.files?.[0] || null)}
                          className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-white"
                        />
                      </div>
                    )}

                    {/* Podgląd AI przed wysłaniem */}
                    {(parsedItems.length > 0 || declaredLineCount) && (
                      <div className="p-3.5 rounded-2xl bg-emerald-950/35 border border-emerald-500/40 space-y-2">
                        <div className="flex items-center justify-between text-xs font-black text-emerald-300">
                          <span>✨ Podgląd rozpoznany przez AI</span>
                          {declaredLineCount && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-[10px]">
                              Liczba pozycji: {declaredLineCount}
                            </span>
                          )}
                        </div>
                        {parsedItems.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {parsedItems.map((it, idx) => (
                              <span
                                key={idx}
                                className="px-2.5 py-1 rounded-xl bg-slate-900 border border-emerald-500/30 text-xs font-bold text-emerald-100"
                              >
                                {it.quantity} {it.unit} · {it.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                      >
                        ← Wstecz
                      </button>
                      <button
                        type="button"
                        disabled={!rawText.trim() && !audioBlob && parsedItems.length === 0 && !photoFile}
                        onClick={() => setStep(5)}
                        className="py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black text-sm cursor-pointer"
                      >
                        Dalej →
                      </button>
                    </div>
                  </div>
                )}

                {/* KROK 5: PODSUMOWANIE I WYSYŁKA */}
                {step === 5 && (
                  <div className="p-4 rounded-3xl border border-slate-800 bg-slate-900 space-y-3.5">
                    <h2 className="text-sm font-black text-white">
                      5. Podsumowanie i wysyłka
                    </h2>

                    <div className="space-y-2 text-xs">
                      <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-slate-400">📅 Data zakupu:</span>
                        <input
                          type="date"
                          value={eventDate}
                          onChange={e => setEventDate(e.target.value)}
                          className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="w-full p-3 rounded-2xl bg-slate-950 border border-slate-800 hover:border-slate-700 flex items-center justify-between text-left cursor-pointer"
                      >
                        <span className="text-slate-400">📍 Budowa:</span>
                        <span className="font-black text-emerald-300">{displaySiteName} ✎</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="w-full p-3 rounded-2xl bg-slate-950 border border-slate-800 hover:border-slate-700 flex items-center justify-between text-left cursor-pointer"
                      >
                        <span className="text-slate-400">🏪 Hurtownia:</span>
                        <span className="font-black text-amber-300">{vendorHint || 'Nie podano'} ✎</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="w-full p-3 rounded-2xl bg-slate-950 border border-slate-800 hover:border-slate-700 flex items-center justify-between text-left cursor-pointer"
                      >
                        <span className="text-slate-400">📄 Tryb:</span>
                        <span className="font-black text-white">
                          {purchaseMode === 'DIRECT_KSEF'
                            ? 'Faktura na KSeF'
                            : purchaseMode === 'WZ_DELIVERY'
                            ? `Na WZ${wzRef ? ` (${wzRef})` : ''}`
                            : 'Auto z tekstu'}{' '}
                          ✎
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setStep(4)}
                        className="w-full p-3 rounded-2xl bg-slate-950 border border-slate-800 hover:border-slate-700 space-y-1.5 text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">📦 Pozycje / Meldunek:</span>
                          <span className="text-[11px] font-bold text-slate-300">
                            {declaredLineCount ? `${declaredLineCount} poz. ` : ''}✎
                          </span>
                        </div>
                        {rawText && <p className="text-slate-200">{rawText}</p>}
                        {parsedItems.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {parsedItems.map((it, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-emerald-200"
                              >
                                {it.quantity} {it.unit} · {it.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setStep(4)}
                        className="py-4 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                      >
                        ← Wstecz
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleSubmit}
                        className="col-span-2 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-sm shadow-lg cursor-pointer transition"
                      >
                        {submitting ? '⏳ Wysyłanie do Biura AI...' : '✅ Wyślij meldunek do Biura'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Ostatnie 5 meldunków ze statusem */}
            {recentNotes.length > 0 && (
              <div className="pt-2 space-y-2">
                <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                  Ostatnie meldunki ({recentNotes.length})
                </h3>
                <div className="space-y-2">
                  {recentNotes.map(n => (
                    <div
                      key={n.id}
                      className="p-3 rounded-2xl bg-slate-900 border border-slate-800 text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            n.purchase_mode === 'DIRECT_KSEF'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          }`}
                        >
                          {n.purchase_mode === 'DIRECT_KSEF' ? '🧾 Faktura KSeF' : `📦 WZ ${n.wz_ref || ''}`}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            n.matched_document_no
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {n.matched_document_no
                            ? `✅ Powiązano: ${n.matched_document_no}`
                            : '⏳ Oczekuje na skan WZ/FV'}
                        </span>
                      </div>
                      <p className="text-slate-200">{n.raw_text}</p>
                      <div className="flex flex-wrap gap-2 text-[10px] text-slate-400">
                        {n.event_date && <span>📅 {n.event_date}</span>}
                        {n.site_hint && <span>📍 {n.site_hint}</span>}
                        {n.vendor_hint && <span>🏪 {n.vendor_hint}</span>}
                        {n.declared_line_count && <span>🔢 {n.declared_line_count} poz.</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <h2 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
              WZ oczekujące na potwierdzenie odbioru ({pendingWz.length})
            </h2>
            {pendingWz.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-slate-900 border border-slate-800 text-xs text-slate-400">
                ✅ Wszystkie dokumenty WZ są potwierdzone.
              </div>
            ) : (
              pendingWz.map(del => (
                <div
                  key={del.reconciliation_id}
                  className="p-4 rounded-2xl bg-slate-900 border border-amber-500/30 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-black text-sm text-amber-300">
                      {del.metadata.source_wz_id}
                    </span>
                    <span className="font-mono text-xs font-bold text-white">
                      {del.financial_summary.total_net_wz.toFixed(2)} zł netto
                    </span>
                  </div>
                  <div className="text-xs text-slate-300">
                    <div>
                      Dostawca: <b>{del.parties.vendor.name}</b>
                    </div>
                    <div>
                      Budowa: <b>{del.parties.target_site}</b> • Pozycji: {del.items?.length || 0}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={approvingId === del.reconciliation_id}
                    onClick={() => handleApprovePendingWz(del.reconciliation_id)}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer transition"
                  >
                    {approvingId === del.reconciliation_id
                      ? '⏳ Zatwierdzanie...'
                      : '✅ Potwierdzam fizyczny odbiór na placu'}
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}
