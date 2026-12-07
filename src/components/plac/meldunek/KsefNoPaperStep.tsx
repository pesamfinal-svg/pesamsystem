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
  onToggleRecord: () => void;
  onSubmitOnline: (effectiveItems: ParsedItem[]) => void;
  onSaveOffline: (effectiveItems: ParsedItem[]) => void;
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
  onToggleRecord,
  onSubmitOnline,
  onSaveOffline,
}: KsefNoPaperStepProps) {
  const [showValidation, setShowValidation] = useState(false);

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

  const handlePrimarySubmit = () => {
    if (!validation.valid) {
      setShowValidation(true);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    if (draftItemText.trim()) {
      const parsed = parseQuickItemInput(draftItemText);
      if (parsed.length > 0) {
        onAddItems(parsed);
        onChangeDraftItemText('');
      }
    }
    if (isOnline) {
      onSubmitOnline(validation.effectiveItems);
    } else {
      onSaveOffline(validation.effectiveItems);
    }
  };

  const vendorMissing = showValidation && !vendorHint.trim();
  const itemsMissing = showValidation && validation.effectiveItems.length === 0;

  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-5 pb-28">
        <div className="space-y-1">
          <h1 className="text-[26px] leading-tight font-black text-slate-100">
            Faktura poszła na KSeF
          </h1>
          <p className="text-sm text-[#9fb3d1]">
            Sklep nie wydrukował faktury? Zgłoś budowę{' '}
            <span className="font-bold text-slate-100">{siteName}</span>, hurtownię i chociaż jedną
            kupioną pozycję, żeby Biuro spięło to później z KSeF.
          </p>
        </div>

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
    </main>
  );
}
