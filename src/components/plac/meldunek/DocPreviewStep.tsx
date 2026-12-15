'use client';

import React, { useState } from 'react';
import type { CanonicalIngestPayload } from '@/types/shared/canonicalDocument';
import type { RecoveryVendorCheck } from '@/types/shared/recoveryQueue.types';
import { BottomCta } from './WizardShell';
import type { RecordingContext } from './types';

interface DocPreviewStepProps {
  docType: 'WZ' | 'FAKTURA';
  docPayloads: CanonicalIngestPayload[];
  vendorChecks?: RecoveryVendorCheck[];
  activeDocIdx: number;
  onSelectDocIdx: (idx: number) => void;
  wzRef: string;
  eventDate: string;
  recordingContext: RecordingContext;
  recordingSec: number;
  onChangeWzRef: (val: string) => void;
  onToggleRecordDocNumber: () => void;
  onChangeSeller: (val: string) => void;
  onChangeIssueDate: (val: string) => void;
  onChangeTotalNet: (val: number) => void;
  onChangeItem: (
    idx: number,
    patch: Partial<{ raw_name: string; quantity: number; raw_unit: string; total_net: number | null }>
  ) => void;
  onNext: () => void;
  accent?: 'emerald' | 'sky';
}

export function DocPreviewStep({
  docType,
  docPayloads,
  vendorChecks = [],
  activeDocIdx,
  onSelectDocIdx,
  wzRef,
  eventDate,
  recordingContext,
  recordingSec,
  onChangeWzRef,
  onToggleRecordDocNumber,
  onChangeSeller,
  onChangeIssueDate,
  onChangeTotalNet,
  onChangeItem,
  onNext,
  accent = 'emerald',
}: DocPreviewStepProps) {
  const [openRow, setOpenRow] = useState<'number' | 'date' | 'seller' | 'items' | null>(null);

  const docPayload = docPayloads[activeDocIdx] || docPayloads[0];
  if (!docPayload) return null;

  const vendorCheck = vendorChecks[activeDocIdx] || vendorChecks[0];

  const toggleRow = (row: 'number' | 'date' | 'seller' | 'items') => {
    setOpenRow(prev => (prev === row ? null : row));
  };

  const effectiveDocNumber =
    docPayloads.length === 1 ? wzRef || docPayload.document.number : docPayload.document.number;
  const docNumberDisplay = effectiveDocNumber || 'Brak numeru (dotknij)';
  const issueDateDisplay = docPayload.document.issue_date || eventDate;
  const sellerDisplay = docPayload.document.seller?.name || 'Brak sprzedawcy (dotknij)';
  const sellerNip = docPayload.document.seller?.nip || '';
  const totalNet = docPayload.totals?.total_net ?? 0;

  const hasNumberWarning = Boolean(vendorCheck && !vendorCheck.wz_sanity_ok);
  const hasVendorAutoCorrected = Boolean(vendorCheck?.vendor_auto_corrected);
  const isNewVendor = Boolean(vendorCheck?.is_new_vendor);
  const hasNipWarning = Boolean(vendorCheck && !vendorCheck.nip_valid);

  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-3 pb-28">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">
            {docPayloads.length > 1
              ? `Sprawdź odczyt (${docPayloads.length} dok.)`
              : 'Sprawdź odczyt'}
          </h1>
          <p className="text-base text-[#9fb3d1]">Dotknij wiersza, jeśli trzeba coś poprawić</p>
        </div>

        {/* Informacja o nowym kontrahencie */}
        {isNewVendor && (
          <div className="rounded-2xl border border-[#fbbf24]/50 bg-amber-950/30 px-3.5 py-2.5 text-xs font-bold text-[#fbbf24]">
            🆕 Nowy kontrahent — po wysłaniu trafi do jednorazowego potwierdzenia w Biurze.
          </div>
        )}

        {/* Przełącznik dokumentów, jeśli na zdjęciach było więcej niż 1 WZ / Faktura */}
        {docPayloads.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {docPayloads.map((d, i) => {
              const active = i === activeDocIdx;
              const label = d.document?.number || `Dok. ${i + 1}`;
              return (
                <button
                  key={`${label}-${i}`}
                  type="button"
                  onClick={() => {
                    onSelectDocIdx(i);
                    setOpenRow(null);
                  }}
                  className={`min-h-[44px] shrink-0 rounded-xl border px-3.5 py-2 text-xs font-black transition ${active
                      ? 'border-[#34d399] bg-[#34d399]/20 text-[#34d399]'
                      : 'border-[#33415c] bg-[#111b2e] text-[#9fb3d1]'
                    }`}
                >
                  {i + 1}. {label}
                </button>
              );
            })}
          </div>
        )}

        {/* Wiersz 1: Numer WZ / Faktury */}
        <div
          className={`rounded-2xl border overflow-hidden ${hasNumberWarning
              ? 'border-[#fbbf24] bg-amber-950/20'
              : 'border-[#33415c] bg-[#111b2e]'
            }`}
        >
          <button
            type="button"
            onClick={() => toggleRow('number')}
            className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#9fb3d1]">
                {docType === 'WZ' ? 'Numer WZ' : 'Numer faktury'}
              </div>
              <div
                className={`text-base font-black truncate ${effectiveDocNumber && !hasNumberWarning ? 'text-[#34d399]' : 'text-[#fbbf24]'
                  }`}
              >
                {docNumberDisplay}
              </div>
              {hasNumberWarning && vendorCheck?.wz_sanity_issues?.[0] && (
                <div className="text-[11px] font-bold text-[#fbbf24] mt-0.5">
                  ⚠️ Sprawdź numer: {vendorCheck.wz_sanity_issues[0]}
                </div>
              )}
            </div>
            <span className="text-xs font-bold text-[#9fb3d1] shrink-0">
              {openRow === 'number' ? 'Zwiń' : 'Popraw'}
            </span>
          </button>
          {openRow === 'number' && (
            <div className="border-t border-[#33415c] p-3.5 bg-[#0B1220] flex gap-2">
              <input
                type="text"
                value={effectiveDocNumber || ''}
                onChange={e => onChangeWzRef(e.target.value.toUpperCase())}
                placeholder="Wpisz lub podyktuj numer..."
                className="flex-1 min-w-0 min-h-[52px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3.5 text-base font-black text-white"
              />
              <button
                type="button"
                aria-label="Podyktuj numer dokumentu"
                onClick={onToggleRecordDocNumber}
                className={`min-h-[52px] px-4 rounded-xl border text-sm font-black shrink-0 ${recordingContext === 'DOC_NUMBER_VOICE'
                    ? 'border-rose-400 bg-[#dc2626] text-white animate-pulse'
                    : 'border-[#33415c] bg-[#111b2e] text-slate-100'
                  }`}
              >
                {recordingContext === 'DOC_NUMBER_VOICE' ? `${recordingSec}s` : '🎙️'}
              </button>
            </div>
          )}
        </div>

        {/* Wiersz 2: Data wystawienia */}
        <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] overflow-hidden">
          <button
            type="button"
            onClick={() => toggleRow('date')}
            className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#9fb3d1]">Data wystawienia</div>
              <div className="text-base font-black text-slate-100">{issueDateDisplay}</div>
            </div>
            <span className="text-xs font-bold text-[#9fb3d1] shrink-0">
              {openRow === 'date' ? 'Zwiń' : 'Popraw'}
            </span>
          </button>
          {openRow === 'date' && (
            <div className="border-t border-[#33415c] p-3.5 bg-[#0B1220]">
              <input
                type="date"
                value={issueDateDisplay}
                onChange={e => onChangeIssueDate(e.target.value)}
                className="w-full min-h-[52px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3.5 text-base font-bold text-white"
              />
            </div>
          )}
        </div>

        {/* Wiersz 3: Sprzedawca (z podświetleniem autokorekty z bazy kontrahentów) */}
        <div
          className={`rounded-2xl border-2 overflow-hidden transition ${hasVendorAutoCorrected
              ? 'border-[#34d399] bg-emerald-950/25 shadow-[0_0_15px_rgba(52,211,153,0.2)]'
              : hasNipWarning
                ? 'border-[#fbbf24] bg-amber-950/20'
                : 'border-[#33415c] bg-[#111b2e]'
            }`}
        >
          <button
            type="button"
            onClick={() => toggleRow('seller')}
            className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#9fb3d1]">Sprzedawca</span>
                {hasVendorAutoCorrected && (
                  <span className="rounded-full bg-[#34d399]/20 border border-[#34d399]/50 px-2 py-0.5 text-[10px] font-black text-[#34d399] animate-pulse">
                    ✨ Poprawiono wg bazy
                  </span>
                )}
              </div>
              <div
                className={`text-base font-black truncate ${docPayload.document.seller?.name ? 'text-slate-100' : 'text-[#fbbf24]'
                  }`}
              >
                {sellerDisplay}
              </div>
              <div className="text-[11px] font-bold text-[#9fb3d1]">
                {sellerNip ? `NIP: ${sellerNip}` : 'Brak NIP'}
                {hasVendorAutoCorrected && vendorCheck?.original_ocr_name
                  ? ` • OCR odczytał: „${vendorCheck.original_ocr_name}”`
                  : ''}
                {hasNipWarning ? ' • ⚠️ Niepewny NIP (sprawdzi Biuro)' : ''}
              </div>
            </div>
            <span className="text-xs font-bold text-[#9fb3d1] shrink-0">
              {openRow === 'seller' ? 'Zwiń' : 'Popraw'}
            </span>
          </button>
          {openRow === 'seller' && (
            <div className="border-t border-[#33415c] p-3.5 bg-[#0B1220]">
              <input
                type="text"
                value={docPayload.document.seller?.name || ''}
                onChange={e => onChangeSeller(e.target.value)}
                placeholder="Nazwa hurtowni / sprzedawcy"
                className="w-full min-h-[52px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3.5 text-base font-bold text-white"
              />
            </div>
          )}
        </div>

        {/* Wiersz 4: Pozycje + łączne netto */}
        <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] overflow-hidden">
          <button
            type="button"
            onClick={() => toggleRow('items')}
            className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-left"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#9fb3d1]">
                Pozycje ({docPayload.items.length})
              </div>
              <div className="text-base font-black text-[#34d399]">
                Netto: {totalNet.toFixed(2)} zł
              </div>
            </div>
            <span className="text-xs font-bold text-[#9fb3d1] shrink-0">
              {openRow === 'items' ? 'Zwiń' : 'Rozwiń i edytuj'}
            </span>
          </button>

          {openRow === 'items' && (
            <div className="border-t border-[#33415c] p-3.5 bg-[#0B1220] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#9fb3d1]">Suma netto (zł):</span>
                <input
                  type="number"
                  step="0.01"
                  value={totalNet}
                  onChange={e => onChangeTotalNet(parseFloat(e.target.value) || 0)}
                  className="w-32 min-w-0 min-h-[48px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3 text-right text-sm font-black text-[#34d399]"
                />
              </div>

              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-0.5">
                {docPayload.items.map((it, idx) => (
                  <div
                    key={`${it.lp}-${idx}`}
                    className="rounded-xl border border-[#33415c] bg-[#111b2e] p-2.5 space-y-2"
                  >
                    <input
                      type="text"
                      value={it.raw_name}
                      onChange={e => onChangeItem(idx, { raw_name: e.target.value })}
                      className="w-full min-h-[40px] bg-transparent text-sm font-bold text-white border-b border-[#33415c] pb-1 outline-none"
                    />
                    {it.ocr_raw_name && it.ocr_raw_name !== it.raw_name && (
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#9fb3d1]">
                        <span className="truncate">OCR: {it.ocr_raw_name}</span>
                        <button
                          type="button"
                          onClick={() => onChangeItem(idx, { raw_name: it.ocr_raw_name! })}
                          className="shrink-0 font-bold text-[#fbbf24] hover:underline"
                        >
                          Przywróć
                        </button>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="0.01"
                        value={it.quantity}
                        onChange={e =>
                          onChangeItem(idx, { quantity: parseFloat(e.target.value) || 0 })
                        }
                        aria-label="Ilość"
                        className="w-16 min-w-0 min-h-[44px] rounded-lg border border-[#33415c] bg-[#0B1220] px-2 text-sm font-bold text-white text-center"
                      />
                      <input
                        type="text"
                        value={it.raw_unit}
                        onChange={e => onChangeItem(idx, { raw_unit: e.target.value })}
                        aria-label="Jednostka"
                        className="w-14 min-w-0 min-h-[44px] rounded-lg border border-[#33415c] bg-[#0B1220] px-2 text-sm text-slate-200 text-center"
                      />
                      <div className="flex-1 min-w-0 flex items-center gap-1 rounded-lg border border-[#33415c] bg-[#0B1220] px-2.5 min-h-[44px]">
                        <input
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          value={it.total_net ?? ''}
                          onChange={e =>
                            onChangeItem(idx, {
                              total_net:
                                e.target.value === '' ? null : parseFloat(e.target.value),
                            })
                          }
                          aria-label="Kwota netto pozycji"
                          className="w-full min-w-0 bg-transparent text-right text-sm font-mono font-bold text-[#34d399] outline-none"
                        />
                        <span className="text-[11px] font-bold text-[#9fb3d1] shrink-0">zł</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <BottomCta
        label={docPayloads.length > 1 ? `Wszystko się zgadza (${docPayloads.length} dok.)` : 'Wszystko się zgadza'}
        onClick={onNext}
        variant={accent}
      />
    </main>
  );
}
