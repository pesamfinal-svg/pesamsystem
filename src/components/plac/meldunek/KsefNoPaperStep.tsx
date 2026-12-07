'use client';

import React, { useMemo, useState } from 'react';
import { BottomCta } from './WizardShell';
import {
  DEFAULT_VENDOR_TILES,
  type ParsedItem,
  type RecordingContext,
} from './types';
import {
  parseQuickItemInput,
  validateKsefNoPaperDraft,
} from '@/lib/plac/ksef-no-paper';

interface KsefNoPaperStepProps {
  siteId: string;
  siteName: string;
  eventDate: string;
  vendorHint: string;
  onChangeVendorHint: (val: string) => void;
  items: ParsedItem[];
  onAddItems: (newItems: ParsedItem[]) => void;
  onRemoveItem: (idx: number) => void;
  draftItemText: string;
  onChangeDraftItemText: (val: string) => void;
  extraNote: string;
  onChangeExtraNote: (val: string) => void;
  isRepairExpense: boolean;
  onToggleRepairExpense: (checked: boolean) => void;
  recordingContext: RecordingContext;
  recordingSec: number;
  isParsingAi: boolean;
  submitting: boolean;
  isOnline: boolean;
  voiceFollowupMissing?: Array<'vendor' | 'items'>;
  onToggleRecord: () => void;
  onSubmitOnline: (effectiveItems: ParsedItem[], isRepairOverride?: boolean) => void;
  onSaveOffline: (effectiveItems: ParsedItem[], isRepairOverride?: boolean) => void;
}

const SITE_EXPENSE_KEYWORDS = [
  'napraw',
  'awari',
  'serwis',
  'częśc',
  'łożysk',
  'pasek',
  'olej',
  'filtr',
  'smar',
  'wiertł',
  'tarcza',
  'brzeszczot',
  'szlifierk',
  'wkrętark',
  'młotek',
  'klucz',
  'pistolet',
  'szpachelk',
  'szczotk',
  'wałek',
  'pędzel',
  'wąż',
  'opona',
  'akumulator',
  'żarówk',
  'bezpiecznik',
  'uszczelk',
  'zawór',
  'narzędz',
  'kask',
  'rękawic',
];

function detectPotentialSiteExpense(items: ParsedItem[], extraNote: string): boolean {
  const haystack = [
    ...items.map(i => i.name || ''),
    extraNote || '',
  ]
    .join(' ')
    .toLowerCase();
  if (!haystack.trim()) return false;
  return SITE_EXPENSE_KEYWORDS.some(kw => haystack.includes(kw));
}

function formatItemBadge(item: ParsedItem): string {
  if (typeof item.quantity === 'number' && Number.isFinite(item.quantity)) {
    return item.unit
      ? `${item.name} · ${item.quantity} ${item.unit}`
      : `${item.name} · ${item.quantity}`;
  }
  return item.name;
}

export function KsefNoPaperStep({
  siteId,
  siteName,
  eventDate,
  vendorHint,
  onChangeVendorHint,
  items,
  onAddItems,
  onRemoveItem,
  draftItemText,
  onChangeDraftItemText,
  extraNote,
  onChangeExtraNote,
  isRepairExpense,
  onToggleRepairExpense,
  recordingContext,
  recordingSec,
  isParsingAi,
  submitting,
  isOnline,
  voiceFollowupMissing = [],
  onToggleRecord,
  onSubmitOnline,
  onSaveOffline,
}: KsefNoPaperStepProps) {
  const [showValidation, setShowValidation] = useState(false);
  const [showSiteExpenseModal, setShowSiteExpenseModal] = useState(false);
  const [siteExpenseConfirmed, setSiteExpenseConfirmed] = useState(false);

  const validation = useMemo(
    () => validateKsefNoPaperDraft({ siteId, vendorHint, items, draftItemText }),
    [siteId, vendorHint, items, draftItemText]
  );

  const isRecording = recordingContext === 'KSEF_NO_PAPER_VOICE';

  const handleCommitDraftText = () => {
    const parsed = parseQuickItemInput(draftItemText);
    if (parsed.length === 0) return;
    onAddItems(parsed);
    onChangeDraftItemText('');
  };

  const dispatchSubmit = (isRepairOverride?: boolean) => {
    if (draftItemText.trim()) {
      const parsed = parseQuickItemInput(draftItemText);
      if (parsed.length > 0) {
        onAddItems(parsed);
        onChangeDraftItemText('');
      }
    }
    if (isOnline) {
      onSubmitOnline(validation.effectiveItems, isRepairOverride);
    } else {
      onSaveOffline(validation.effectiveItems, isRepairOverride);
    }
  };

  const handlePrimarySubmit = () => {
    if (!validation.valid) {
      setShowValidation(true);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    if (
      !isRepairExpense &&
      !siteExpenseConfirmed &&
      detectPotentialSiteExpense(validation.effectiveItems, extraNote)
    ) {
      setShowSiteExpenseModal(true);
      return;
    }

    dispatchSubmit();
  };

  const vendorMissing =
    (showValidation && !vendorHint.trim()) ||
    (voiceFollowupMissing.includes('vendor') && !vendorHint.trim());
  const itemsMissing =
    (showValidation && validation.effectiveItems.length === 0) ||
    (voiceFollowupMissing.includes('items') && validation.effectiveItems.length === 0);

  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-5 pb-28">
        <div className="space-y-1">
          <h1 className="text-[26px] leading-tight font-black text-slate-100">
            Faktura poszła na KSeF
          </h1>
          <p className="text-sm text-[#9fb3d1]">
            Wypełnij kontrakt zgłoszenia ręcznie albo podyktuj wszystko głosem.
          </p>
        </div>

        {/* Kontrakt danych do KSeF */}
        <div className="rounded-3xl border border-[#38bdf8]/40 bg-[#111b2e] p-4 space-y-2.5">
          <div className="text-xs font-black uppercase tracking-wider text-[#38bdf8]">
            📋 Dane wymagane do kontraktu KSeF
          </div>
          <ul className="space-y-1.5 text-xs">
            <li className="flex items-center justify-between gap-2 text-slate-200">
              <span>✅ Budowa i data</span>
              <span className="font-bold text-slate-100 truncate">
                {siteName} · {eventDate}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2 text-slate-200">
              <span>{vendorHint.trim() ? '✅' : '○'} Sklep / hurtownia *</span>
              <span className={vendorHint.trim() ? 'font-bold text-[#38bdf8]' : 'text-amber-300 font-bold'}>
                {vendorHint.trim() || 'Wymagane'}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2 text-slate-200">
              <span>{validation.effectiveItems.length > 0 ? '✅' : '○'} Kupione pozycje *</span>
              <span
                className={
                  validation.effectiveItems.length > 0
                    ? 'font-bold text-[#38bdf8]'
                    : 'text-amber-300 font-bold'
                }
              >
                {validation.effectiveItems.length > 0
                  ? `${validation.effectiveItems.length} poz.`
                  : 'Min. 1 pozycja'}
              </span>
            </li>
          </ul>
          <p className="text-[11px] text-[#9fb3d1] leading-snug pt-1 border-t border-[#33415c]/70">
            System sprawdza, czy zakup dotyczy naprawy / narzędzi (site_expenses) i w razie potrzeby dopyta przed wysłaniem.
          </p>
        </div>

        {voiceFollowupMissing.length > 0 && (vendorMissing || itemsMissing) && (
          <div
            role="status"
            className="rounded-2xl border-2 border-amber-400/80 bg-amber-950/50 p-3.5 space-y-1 text-xs font-bold text-amber-100"
          >
            <div className="text-sm font-black text-amber-300">
              🤖 Brakuje danych do kontraktu — uzupełnij poniżej:
            </div>
            {vendorMissing && <div>• Wskaż lub wpisz nazwę sklepu / hurtowni (sekcja 1).</div>}
            {itemsMissing && <div>• Podaj lub podyktuj co najmniej jedną kupioną pozycję (sekcja 2).</div>}
          </div>
        )}

        {showValidation && !validation.valid && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-500/70 bg-rose-950/70 p-3.5 space-y-1 text-xs font-bold text-rose-200"
          >
            {validation.errors.map(err => (
              <div key={err}>• {err}</div>
            ))}
          </div>
        )}

        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="ksef-vendor-input"
              className="text-xs font-black uppercase tracking-wider text-[#9fb3d1]"
            >
              1. Sklep / Hurtownia *
            </label>
            {vendorHint.trim() && (
              <span className="text-[11px] font-bold text-[#38bdf8]">Wybrano</span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {DEFAULT_VENDOR_TILES.map(tile => {
              const active = vendorHint.trim().toLowerCase() === tile.vendor_hint.toLowerCase();
              return (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() => onChangeVendorHint(tile.vendor_hint)}
                  className={`min-h-[48px] rounded-2xl border px-3 py-2 text-left text-xs font-black transition active:scale-[0.98] ${
                    active
                      ? 'border-[#38bdf8] bg-[#38bdf8]/20 text-[#38bdf8]'
                      : 'border-[#33415c] bg-[#111b2e] text-slate-100 hover:border-slate-500'
                  }`}
                >
                  {tile.label}
                </button>
              );
            })}
          </div>

          <input
            id="ksef-vendor-input"
            type="text"
            value={vendorHint}
            onChange={e => onChangeVendorHint(e.target.value)}
            placeholder="Lub wpisz inny sklep / hurtownię (np. Mrówka, PSB...)"
            className={`w-full min-h-[52px] rounded-2xl border bg-[#111b2e] px-4 py-3 text-base font-bold text-white placeholder:text-[#9fb3d1]/60 ${
              vendorMissing ? 'border-rose-500' : 'border-[#33415c]'
            }`}
          />
        </section>

        <section
          className={`space-y-3 rounded-3xl border bg-[#111b2e] p-4 ${
            itemsMissing ? 'border-rose-500/80' : 'border-[#38bdf8]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="ksef-item-input"
              className="text-xs font-black uppercase tracking-wider text-[#38bdf8]"
            >
              2. Co kupiłeś? (min. 1 pozycja) *
            </label>
            <span className="text-xs font-bold text-[#9fb3d1]">
              Pozycji: {validation.effectiveItems.length}
            </span>
          </div>

          {isOnline && (
            <button
              type="button"
              onClick={onToggleRecord}
              disabled={isParsingAi || submitting}
              className={`min-h-[56px] w-full rounded-2xl border-2 px-4 py-3 text-sm font-black transition active:scale-[0.98] disabled:opacity-50 ${
                isRecording
                  ? 'border-rose-500 bg-rose-500/20 text-rose-200 animate-pulse'
                  : 'border-[#38bdf8]/60 bg-[#0B1220] text-[#38bdf8] hover:border-[#38bdf8]'
              }`}
            >
              {isParsingAi
                ? '✨ AI rozpoznaje pozycje i sklep...'
                : isRecording
                ? `⏹ Zatrzymaj nagranie (${recordingSec}s)`
                : '🎙️ Podyktuj sklep i kupione pozycje'}
            </button>
          )}

          <div className="flex gap-2">
            <input
              id="ksef-item-input"
              type="text"
              value={draftItemText}
              onChange={e => onChangeDraftItemText(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCommitDraftText();
                }
              }}
              placeholder="np. 5 wiader czarnych, folia"
              className="flex-1 min-w-0 min-h-[52px] rounded-2xl border border-[#33415c] bg-[#0B1220] px-3.5 py-2.5 text-sm font-bold text-white placeholder:text-[#9fb3d1]/60"
            />
            <button
              type="button"
              onClick={handleCommitDraftText}
              disabled={!draftItemText.trim()}
              className="min-h-[52px] rounded-2xl border border-[#38bdf8] bg-[#38bdf8]/15 px-4 text-sm font-black text-[#38bdf8] disabled:opacity-40 active:scale-95 transition shrink-0"
            >
              Dodaj
            </button>
          </div>

          <p className="text-[11px] text-[#9fb3d1] leading-snug">
            Możesz wpisać kilka pozycji po przecinku lub podać samą nazwę bez dokładnej ilości.
          </p>

          {items.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {items.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  className="inline-flex items-center gap-2 rounded-2xl border border-[#38bdf8]/50 bg-[#0B1220] pl-3 pr-1.5 py-1.5 text-xs font-bold text-slate-100"
                >
                  <span>{formatItemBadge(item)}</span>
                  <button
                    type="button"
                    aria-label={`Usuń pozycję ${item.name}`}
                    onClick={() => onRemoveItem(idx)}
                    className="w-6 h-6 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500/40 text-xs font-black flex items-center justify-center"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="ksef-extra-note"
              className="text-xs font-black uppercase tracking-wider text-[#9fb3d1]"
            >
              Dodatkowa uwaga (opcjonalnie)
            </label>
            <input
              id="ksef-extra-note"
              type="text"
              value={extraNote}
              onChange={e => onChangeExtraNote(e.target.value)}
              placeholder="np. pilne na dach, odebrał Mirek..."
              className="w-full min-h-[48px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-2.5 text-sm font-medium text-white placeholder:text-[#9fb3d1]/60"
            />
          </div>

          <label className="flex items-start gap-3 rounded-2xl border border-[#33415c] bg-[#111b2e] p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isRepairExpense}
              onChange={e => onToggleRepairExpense(e.target.checked)}
              className="mt-0.5 h-5 w-5 rounded border-[#33415c] bg-[#0B1220] accent-[#fbbf24]"
            />
            <span className="text-xs font-bold text-slate-200 leading-snug">
              Zakup naprawczy / awaria (wyślij dodatkowo do wglądu Konserwatora)
            </span>
          </label>
        </section>
      </div>

      <BottomCta
        label={
          submitting
            ? 'Wysyłam do Biura...'
            : isOnline
            ? 'Wyślij do Biura (leci na KSeF)'
            : 'Zapisz w kolejce offline'
        }
        disabled={submitting || isParsingAi || isRecording}
        onClick={handlePrimarySubmit}
        variant={isOnline ? 'sky' : 'offline'}
      />

      {showSiteExpenseModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          onClick={() => setShowSiteExpenseModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border-2 border-[#fbbf24]/70 bg-[#111b2e] p-5 space-y-4 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <div className="text-xs font-black uppercase tracking-wider text-[#fbbf24]">
                🔧 Wykryto możliwy wydatek budowy (site_expenses)
              </div>
              <h2 className="text-xl font-black text-slate-100 leading-tight">
                Czy ten zakup służył do naprawy lub utrzymania budowy?
              </h2>
              <p className="text-xs text-[#9fb3d1] leading-relaxed">
                <strong className="text-slate-100">Kiedy używamy site_expenses?</strong> Gdy kupiony przedmiot
                służy do naprawy sprzętu, usunięcia awarii albo jako narzędzie / wyposażenie na budowie
                (a nie materiał budowlany do wbudowania).
              </p>
            </div>

            <div className="rounded-2xl border border-[#33415c] bg-[#0B1220] p-3 text-xs text-slate-200">
              <span className="text-[#9fb3d1]">Pozycje: </span>
              <span className="font-bold">
                {validation.effectiveItems.map(i => i.name).join(', ')}
              </span>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  onToggleRepairExpense(true);
                  setSiteExpenseConfirmed(true);
                  setShowSiteExpenseModal(false);
                  dispatchSubmit(true);
                }}
                className="w-full min-h-[54px] rounded-2xl bg-[#fbbf24] text-slate-950 text-sm font-black px-4 py-3 active:scale-[0.98] transition"
              >
                ✅ Tak — dodaj do wydatków budowy (site_expenses)
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleRepairExpense(false);
                  setSiteExpenseConfirmed(true);
                  setShowSiteExpenseModal(false);
                  dispatchSubmit(false);
                }}
                className="w-full min-h-[52px] rounded-2xl border-2 border-[#38bdf8] bg-[#38bdf8]/15 text-[#38bdf8] text-sm font-black px-4 py-3 active:scale-[0.98] transition"
              >
                📦 Nie — zwykły materiał na budowę
              </button>
              <button
                type="button"
                onClick={() => setShowSiteExpenseModal(false)}
                className="w-full py-2 text-xs font-bold text-[#9fb3d1] hover:text-white"
              >
                Wróć do edycji
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
