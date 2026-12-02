'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { useAuth } from '@/lib/auth/AuthContext';

interface SiteOption {
  id: string;
  name: string;
  location?: string;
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
  created_at_iso?: string;
  items?: Array<{ name: string; quantity: number; unit: string }>;
}

interface PendingWzItem {
  reconciliation_id: string;
  metadata: { source_wz_id: string; status: string; created_at?: string };
  parties: { vendor: { name: string }; target_site: string };
  financial_summary: { total_net_wz: number };
  items: Array<{ lp: number }>;
}

export default function PlacMeldunekPage() {
  const { user } = useAuth();
  const [activeView, setActiveView] = useState<'driver' | 'warehouse'>('driver');

  const [sites, setSites] = useState<SiteOption[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [purchaseMode, setPurchaseMode] = useState<'' | 'DIRECT_KSEF' | 'WZ_DELIVERY'>('');
  const [wzRef, setWzRef] = useState('');
  const [rawText, setRawText] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  // Nagrywanie audio (MediaRecorder)
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [recordingSec, setRecordingSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [recentNotes, setRecentNotes] = useState<DriverNoteItem[]>([]);
  const [pendingWz, setPendingWz] = useState<PendingWzItem[]>([]);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const driverName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Kierowca';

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
      const resNotes = await fetch('/api/biuro/driver-note');
      const jsonNotes = await resNotes.json();
      if (jsonNotes.success && Array.isArray(jsonNotes.data)) {
        setRecentNotes(jsonNotes.data.slice(0, 10));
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
    };
  }, []);

  const startRecording = async () => {
    setErrorMsg(null);
    setResultMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setAudioBlob(blob);
        stream.getTracks().forEach(t => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSec(0);
      timerRef.current = setInterval(() => setRecordingSec(s => s + 1), 1000);
    } catch {
      setErrorMsg('Brak dostępu do mikrofonu. Możesz wpisać meldunek tekstowo poniżej.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!audioBlob && !rawText.trim() && !photoFile) {
      setErrorMsg('Nagraj wiadomość głosową, wpisz treść lub dodaj zdjęcie WZ.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setResultMsg(null);

    const chosenSite = sites.find(s => s.id === selectedSiteId);

    try {
      // 1. Zapisz meldunek kierowcy (audio lub tekst)
      let transcriptForWz = rawText.trim();
      if (audioBlob || rawText.trim()) {
        const fd = new FormData();
        if (audioBlob) fd.append('audio', audioBlob, 'meldunek.webm');
        if (rawText.trim()) fd.append('raw_text', rawText.trim());
        if (wzRef.trim()) fd.append('wz_ref', wzRef.trim());
        if (purchaseMode) fd.append('purchase_mode', purchaseMode);
        fd.append('driver_name', driverName);
        if (selectedSiteId) fd.append('site_id', selectedSiteId);
        if (chosenSite?.name) fd.append('site_name', chosenSite.name);

        const resNote = await fetch('/api/biuro/driver-note', { method: 'POST', body: fd });
        const jsonNote = await resNote.json();
        if (!resNote.ok || !jsonNote.success) {
          throw new Error(jsonNote.error || 'Błąd zapisu meldunku.');
        }

        transcriptForWz = jsonNote.transcript || transcriptForWz;
        const modeLabel = jsonNote.purchase_mode === 'DIRECT_KSEF' ? 'Faktura na KSeF (bez WZ)' : 'Dostawa na WZ';
        const lineCountInfo = jsonNote.declared_line_count ? ` • Pozycji: ${jsonNote.declared_line_count}` : '';
        setResultMsg(
          `✅ Zapisano meldunek (${modeLabel}${lineCountInfo}). Budowa: ${jsonNote.site_hint || chosenSite?.name || 'nie podano'}.`
        );
      }

      // 2. Jeśli dołączono zdjęcie WZ/paragonu — wyślij też do potoku Biura A2A
      if (photoFile) {
        const fdPhoto = new FormData();
        fdPhoto.append('file', photoFile, photoFile.name);
        if (transcriptForWz) fdPhoto.append('driverText', transcriptForWz);
        const resDoc = await fetch('/api/biuro/process-document', { method: 'POST', body: fdPhoto });
        const jsonDoc = await resDoc.json();
        if (!resDoc.ok || !jsonDoc.success) {
          throw new Error(jsonDoc.error || 'Błąd przetwarzania zdjęcia dokumentu.');
        }
        setResultMsg(prev =>
          `${prev ? prev + '\n' : ''}📸 Przetworzono zdjęcie dokumentu (${jsonDoc.data?.document?.number || photoFile.name}).`
        );
      }

      setAudioBlob(null);
      setRawText('');
      setWzRef('');
      setPhotoFile(null);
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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-14">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <Link href="/plac" className="px-3 py-1.5 rounded-xl bg-slate-800 text-xs font-bold text-slate-200 hover:bg-slate-700">
            ← Wróć
          </Link>
          <div className="text-center">
            <h1 className="text-sm font-black text-emerald-400 uppercase tracking-wide">
              Meldunki & Odbiory WZ
            </h1>
            <p className="text-[10px] text-slate-400">{driverName}</p>
          </div>
          <div className="w-16" />
        </div>
      </header>

      <main className="max-w-xl mx-auto p-4 space-y-5">
        {/* Przełącznik Kierowca / Magazynier */}
        <div className="grid grid-cols-2 gap-2 bg-slate-900 p-1.5 rounded-2xl border border-slate-800">
          <button
            type="button"
            onClick={() => setActiveView('driver')}
            className={`py-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
              activeView === 'driver' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            🎙️ Kierowca (Meldunek)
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
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Duży przycisk nagrywania */}
            <div className="p-5 rounded-3xl border border-emerald-500/30 bg-slate-900 text-center space-y-3">
              <p className="text-xs text-slate-300">
                Powiedz np.: <i className="text-emerald-300">„Kupiłem w CMB na budowę Kielce, 6 pozycji, w tym 30 płyt OSB, faktura na KSeF”</i>
              </p>

              {!isRecording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className="w-full py-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-98 text-white font-black text-base shadow-lg cursor-pointer transition flex items-center justify-center gap-2"
                >
                  <span className="text-2xl">🎙️</span>
                  <span>{audioBlob ? 'Nagraj ponownie' : 'Nagraj meldunek głosowy'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="w-full py-5 rounded-2xl bg-rose-600 hover:bg-rose-500 animate-pulse text-white font-black text-base shadow-lg cursor-pointer transition flex items-center justify-center gap-2"
                >
                  <span className="text-2xl">⏹️</span>
                  <span>Zatrzymaj nagranie ({recordingSec}s)</span>
                </button>
              )}

              {audioBlob && !isRecording && (
                <div className="text-xs font-bold text-emerald-400">
                  ✅ Nagrano głos ({Math.round(audioBlob.size / 1024)} KB) — gotowe do wysłania
                </div>
              )}
            </div>

            {/* Szybkie pola tekstowe i wybór trybu */}
            <div className="p-4 rounded-2xl border border-slate-800 bg-slate-900 space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-400 block mb-1">
                  Lub wpisz / doprecyzuj treść meldunku:
                </label>
                <textarea
                  rows={2}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="np. Kupiłem na budowę Kielce, 6 pozycji, w tym 30 płyt OSB, faktura na KSeF"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">Budowa</label>
                  <select
                    value={selectedSiteId}
                    onChange={(e) => setSelectedSiteId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  >
                    <option value="">-- Wykryj z głosu lub wybierz --</option>
                    {sites.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.location ? `(${s.location})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">Tryb zakupu</label>
                  <select
                    value={purchaseMode}
                    onChange={(e) => setPurchaseMode(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  >
                    <option value="">✨ Wykryj z głosu</option>
                    <option value="DIRECT_KSEF">🧾 Faktura na KSeF (bez WZ)</option>
                    <option value="WZ_DELIVERY">📦 Na WZ</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">Numer WZ (jeśli masz)</label>
                  <input
                    type="text"
                    value={wzRef}
                    onChange={(e) => setWzRef(e.target.value)}
                    placeholder="np. WZT/963/11/2026/DE"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">Zdjęcie WZ / paragonu (opcjonalnie)</label>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    capture="environment"
                    onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-white"
                  />
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 bg-rose-950/70 border border-rose-500/50 rounded-xl text-xs text-rose-200 font-semibold">
                ⚠️ {errorMsg}
              </div>
            )}

            {resultMsg && (
              <div className="p-3 bg-emerald-950/70 border border-emerald-500/50 rounded-xl text-xs text-emerald-200 font-semibold whitespace-pre-line">
                {resultMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 rounded-2xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-black text-sm shadow-lg cursor-pointer transition"
            >
              {submitting ? '⏳ Wysyłanie do Biura AI...' : '📤 Wyślij meldunek do Biura'}
            </button>

            {/* Ostatnie meldunki */}
            {recentNotes.length > 0 && (
              <div className="pt-2 space-y-2">
                <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                  Ostatnie meldunki ({recentNotes.length})
                </h3>
                <div className="space-y-2">
                  {recentNotes.map(n => (
                    <div key={n.id} className="p-3 rounded-2xl bg-slate-900 border border-slate-800 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          n.purchase_mode === 'DIRECT_KSEF'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}>
                          {n.purchase_mode === 'DIRECT_KSEF' ? '🧾 Faktura KSeF' : `📦 WZ ${n.wz_ref || ''}`}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {n.created_at_iso ? new Date(n.created_at_iso).toLocaleString('pl-PL') : ''}
                        </span>
                      </div>
                      <p className="text-slate-200">{n.raw_text}</p>
                      <div className="flex flex-wrap gap-2 text-[10px] text-slate-400">
                        {n.site_hint && <span>📍 {n.site_hint}</span>}
                        {n.vendor_hint && <span>🏪 {n.vendor_hint}</span>}
                        {n.declared_line_count && <span>🔢 {n.declared_line_count} poz.</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </form>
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
                <div key={del.reconciliation_id} className="p-4 rounded-2xl bg-slate-900 border border-amber-500/30 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-black text-sm text-amber-300">{del.metadata.source_wz_id}</span>
                    <span className="font-mono text-xs font-bold text-white">
                      {del.financial_summary.total_net_wz.toFixed(2)} zł netto
                    </span>
                  </div>
                  <div className="text-xs text-slate-300">
                    <div>Dostawca: <b>{del.parties.vendor.name}</b></div>
                    <div>Budowa: <b>{del.parties.target_site}</b> • Pozycji: {del.items?.length || 0}</div>
                  </div>
                  <button
                    type="button"
                    disabled={approvingId === del.reconciliation_id}
                    onClick={() => handleApprovePendingWz(del.reconciliation_id)}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer transition"
                  >
                    {approvingId === del.reconciliation_id ? '⏳ Zatwierdzanie...' : '✅ Potwierdzam fizyczny odbiór na placu'}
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
