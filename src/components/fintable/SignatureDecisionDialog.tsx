'use client';

import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Loader2,
  Mail,
  PenLine,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { IncomingDocumentRecord } from '@/lib/fintable/types';

export type SignatureDecisionChoice = 'SEND_TO_MANAGER' | 'PAPER_SIGNED' | 'NOT_REQUIRED';

export interface SignatureDecisionPayload {
  documentIds: string[];
  decision: SignatureDecisionChoice;
  reason?: string;
  paperSignerName?: string;
  saveToTemplateId?: string;
}

const NOT_REQUIRED_REASONS = [
  'Faktura KSeF do podpisanych WZ',
  'Media / abonament / telekom',
  'Dokument rozliczony umową / rezerwacją',
  'Opłata bankowa / stały koszt biura',
  'Inny powód…',
];

function computeDeterministicSuggestion(doc: IncomingDocumentRecord): {
  choice: SignatureDecisionChoice | null;
  reason: string;
} {
  const typ = doc.dokument?.typ;
  if (typ === 'WZ' || typ === 'PARAGON') {
    return {
      choice: 'SEND_TO_MANAGER',
      reason: `Typ ${typ} — zwykle wymaga potwierdzenia kierownika budowy.`,
    };
  }
  const hasLinkedWz =
    Array.isArray(doc.stanRozliczenia?.powiazaneDokumenty) &&
    doc.stanRozliczenia!.powiazaneDokumenty.some((ref) => /wz/i.test(String(ref)));
  if ((typ === 'FAKTURA_VAT' || typ === 'FAKTURA_ZALICZKOWA') && hasLinkedWz) {
    return {
      choice: 'NOT_REQUIRED',
      reason: 'Faktura ma już powiązane WZ — podpis kierownika jest na WZ.',
    };
  }
  if (typ === 'FAKTURA_VAT' || typ === 'FAKTURA_ZALICZKOWA') {
    return {
      choice: null,
      reason: 'Faktura bez WZ — np. tankowanie wymaga podpisu, a media zwykle nie.',
    };
  }
  return {
    choice: null,
    reason: 'Brak automatycznej sugestii — wybierz ręcznie dla tego szablonu.',
  };
}

interface SignatureDecisionDialogProps {
  open: boolean;
  documents: IncomingDocumentRecord[];
  saving?: boolean;
  onSubmit: (payload: SignatureDecisionPayload) => Promise<void> | void;
  onClose: () => void;
  title?: string;
}

export function SignatureDecisionDialog({
  open,
  documents,
  saving = false,
  onSubmit,
  onClose,
  title = 'Decyzja o podpisie kierownika',
}: SignatureDecisionDialogProps) {
  const [selectedChoice, setSelectedChoice] = useState<SignatureDecisionChoice>('SEND_TO_MANAGER');
  const [selectedReason, setSelectedReason] = useState<string>(NOT_REQUIRED_REASONS[0]);
  const [customReason, setCustomReason] = useState<string>('');
  const [paperSignerName, setPaperSignerName] = useState<string>('');
  const [rememberForTemplate, setRememberForTemplate] = useState<boolean>(true);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const safeIndex = Math.min(activeIndex, Math.max(0, documents.length - 1));
  const activeDoc = documents[safeIndex] ?? null;

  const suggestion = useMemo(
    () => (activeDoc ? computeDeterministicSuggestion(activeDoc) : { choice: null, reason: '' }),
    [activeDoc]
  );

  if (!open || !activeDoc) return null;

  const isDriverDoc = activeDoc.polaDodatkowe?.zrodloTerenowe === 'DRIVER_APP';
  const physicalStatus = activeDoc.weryfikacjaPodpisuFizycznego?.status;
  const physicalSigner = activeDoc.weryfikacjaPodpisuFizycznego?.pracownikNazwa;
  const templateId = activeDoc.meta?.templateId || '';
  const supplierName = activeDoc.dostawca?.nazwa || 'Nieznany dostawca';
  const docNum = activeDoc.dokument?.numer || activeDoc.meta.documentId;
  const siteName =
    typeof activeDoc.polaDodatkowe?.przypisanaBudowa === 'string'
      ? activeDoc.polaDodatkowe.przypisanaBudowa
      : 'Nieprzypisana';
  const effectiveReason =
    selectedChoice === 'NOT_REQUIRED'
      ? selectedReason === 'Inny powód…'
        ? customReason.trim() || 'Inny powód'
        : selectedReason
      : undefined;

  const handleConfirm = async (applyToAll = false) => {
    const ids = applyToAll
      ? documents.filter((d) => !(selectedChoice === 'NOT_REQUIRED' && d.polaDodatkowe?.zrodloTerenowe === 'DRIVER_APP')).map((d) => d.meta.documentId)
      : [activeDoc.meta.documentId];
    if (ids.length === 0) return;

    await onSubmit({
      documentIds: ids,
      decision: selectedChoice,
      ...(effectiveReason ? { reason: effectiveReason } : {}),
      ...(selectedChoice === 'PAPER_SIGNED' && paperSignerName.trim()
        ? { paperSignerName: paperSignerName.trim() }
        : {}),
      ...(rememberForTemplate && selectedChoice !== 'PAPER_SIGNED' && templateId && !applyToAll
        ? { saveToTemplateId: templateId }
        : {}),
    });

    if (activeIndex + 1 < documents.length && !applyToAll) {
      setActiveIndex((prev) => prev + 1);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <header className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="p-1.5 rounded-xl bg-indigo-100 text-indigo-700 shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 truncate">{title}</h3>
              <p className="text-[11px] text-slate-500 truncate">
                {documents.length > 1
                  ? `Do decyzji (${safeIndex + 1}/${documents.length})`
                  : 'Decyzja dla wgranego dokumentu'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-4 space-y-3.5 text-xs">
          {/* Active document card summary */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-extrabold text-slate-900 break-all">{docNum}</span>
              <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-bold text-slate-700 shrink-0">
                {activeDoc.dokument?.typ}
              </span>
            </div>
            <div className="font-semibold text-slate-800 truncate">{supplierName}</div>
            <div className="text-[11px] text-slate-500">
              Budowa: <strong className="text-slate-700">{siteName}</strong>
              {typeof activeDoc.podsumowanie?.razemNetto === 'number'
                ? ` · ${activeDoc.podsumowanie.razemNetto.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł netto`
                : ''}
            </div>
          </div>

          {/* Deterministic suggestion hint */}
          <div
            className={`rounded-xl border px-3 py-2 flex items-start gap-2 text-[11px] ${
              suggestion.choice === 'SEND_TO_MANAGER'
                ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                : suggestion.choice === 'NOT_REQUIRED'
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <div>
              <span className="font-bold">Sugestia: </span>
              {suggestion.reason}
              {suggestion.choice && suggestion.choice !== selectedChoice && (
                <button
                  type="button"
                  onClick={() => setSelectedChoice(suggestion.choice!)}
                  className="ml-2 underline font-bold cursor-pointer"
                >
                  Zastosuj
                </button>
              )}
            </div>
          </div>

          {isDriverDoc && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-900 font-semibold">
              Dokument pochodzi z dostawy kierowcy (Android) — opcja „Nie wymaga podpisu” jest zablokowana.
            </div>
          )}

          {/* 3 decision buttons */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setSelectedChoice('SEND_TO_MANAGER')}
              className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-start gap-2.5 cursor-pointer ${
                selectedChoice === 'SEND_TO_MANAGER'
                  ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-400'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <Mail className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
              <div>
                <div className="font-extrabold text-slate-900">Wyślij do podpisu kierownika</div>
                <div className="text-[11px] text-slate-500">
                  Dokument trafi do kolejki kierownika budowy (WWW i aplikacja Android).
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedChoice('PAPER_SIGNED')}
              className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-start gap-2.5 cursor-pointer ${
                selectedChoice === 'PAPER_SIGNED'
                  ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-400'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <PenLine className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="font-extrabold text-slate-900">
                  Ma już podpis kierownika na papierze
                </div>
                <div className="text-[11px] text-slate-500">
                  {physicalStatus === 'DOPASOWANO_DO_PRACOWNIKA'
                    ? `System rozpoznał podpis: ${physicalSigner || 'pracownik'}.`
                    : physicalStatus === 'OCZEKUJE_NA_ZATWIERDZENIE'
                      ? 'Wykryto podpis na skanie (czeka w kolejce Tak/Nie) lub potwierdź ręcznie.'
                      : 'Bez wymogu podpisu cyfrowego — zapiszemy kto potwierdził podpis na skanie.'}
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={isDriverDoc}
              onClick={() => setSelectedChoice('NOT_REQUIRED')}
              className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-start gap-2.5 ${
                isDriverDoc
                  ? 'opacity-45 cursor-not-allowed border-slate-200 bg-slate-50'
                  : selectedChoice === 'NOT_REQUIRED'
                    ? 'border-slate-700 bg-slate-100 ring-1 ring-slate-600 cursor-pointer'
                    : 'border-slate-200 bg-white hover:bg-slate-50 cursor-pointer'
              }`}
            >
              <Ban className="w-4 h-4 text-slate-600 mt-0.5 shrink-0" />
              <div>
                <div className="font-extrabold text-slate-900">Nie wymaga podpisu kierownika</div>
                <div className="text-[11px] text-slate-500">
                  Nie trafi do kolejki kierownika (np. media, FV KSeF do podpisanych WZ).
                </div>
              </div>
            </button>
          </div>

          {selectedChoice === 'PAPER_SIGNED' && (
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">
                Kto podpisał na papierze (opcjonalnie)
              </label>
              <input
                type="text"
                value={paperSignerName}
                onChange={(e) => setPaperSignerName(e.target.value)}
                placeholder={
                  physicalSigner ||
                  activeDoc.obiegPodpisow?.przypisanyKierownikBudowy ||
                  'Np. Jan Kowalski'
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>
          )}

          {selectedChoice === 'NOT_REQUIRED' && (
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-700">Powód</label>
              <select
                value={selectedReason}
                onChange={(e) => setSelectedReason(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
              >
                {NOT_REQUIRED_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              {selectedReason === 'Inny powód…' && (
                <input
                  type="text"
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  placeholder="Wpisz krótki powód…"
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                />
              )}
            </div>
          )}

          {selectedChoice !== 'PAPER_SIGNED' && templateId && !isDriverDoc && (
            <label className="flex items-start gap-2 rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberForTemplate}
                onChange={(e) => setRememberForTemplate(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-700"
              />
              <span className="text-[11px] text-slate-700">
                <strong className="text-slate-900">
                  Zapamiętaj dla tego szablonu ({supplierName} · {activeDoc.dokument?.typ})
                </strong>{' '}
                — kolejne dokumenty i wersje v2/v3 zastosują tę decyzję automatycznie.
              </span>
            </label>
          )}
        </div>

        <footer className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer hover:bg-slate-100"
          >
            Później
          </button>
          <div className="flex items-center gap-2">
            {documents.length > 1 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleConfirm(true)}
                className="px-3 py-1.5 rounded-xl border border-indigo-300 bg-indigo-50 text-indigo-900 text-xs font-bold cursor-pointer hover:bg-indigo-100 disabled:opacity-50"
              >
                Zastosuj do wszystkich ({documents.length})
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleConfirm(false)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              Zapisz decyzję
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
