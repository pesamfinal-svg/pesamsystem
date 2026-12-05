'use client';

import React, { useState } from 'react';
import type { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import { BottomCta } from './WizardShell';
import type { RecordingContext } from './types';

interface DocPreviewStepProps {
  docType: 'WZ' | 'FAKTURA';
  docPayload: CanonicalIngestPayload;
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
  docPayload,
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

  const toggleRow = (row: 'number' | 'date' | 'seller' | 'items') => {
    setOpenRow(prev => (prev === row ? null : row));
  };

  const docNumberDisplay = wzRef || docPayload.document.number || 'Brak numeru (dotknij)';
  const issueDateDisplay = docPayload.document.issue_date || eventDate;
  const sellerDisplay = docPayload.document.seller?.name || 'Brak sprzedawcy (dotknij)';
  const totalNet = docPayload.totals?.total_net ?? 0;

  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-3 pb-28">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">Sprawdź odczyt</h1>
          <p className="text-base text-[#9fb3d1]">Dotknij wiersza, jeśli trzeba coś poprawić</p>
        </div>

        {/* Wiersz 1: Numer WZ / Faktury */}
        <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] overflow-hidden">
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
                className={`text-base font-black truncate ${
                  wzRef || docPayload.document.number ? 'text-[#34d399]' : 'text-[#fbbf24]'
                }`}
              >
                {docNumberDisplay}
              </div>
            </div>
            <span className="text-xs font-bold text-[#9fb3d1] shrink-0">
              {openRow === 'number' ? 'Zwiń' : 'Popraw'}
            </span>
          </button>
          {openRow === 'number' && (
            <div className="border-t border-[#33415c] p-3.5 bg-[#0B1220] flex gap-2">
              <input
                type="text"
                value={wzRef}
                onChange={e => onChangeWzRef(e.target.value.toUpperCase())}
                placeholder="Wpisz lub podyktuj numer..."
                className="flex-1 min-h-[52px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3.5 text-base font-black text-white"
              />
              <button
                type="button"
                aria-label="Podyktuj numer dokumentu"
                onClick={onToggleRecordDocNumber}
                className={`min-h-[52px] px-4 rounded-xl border text-sm font-black ${
                  recordingContext === 'DOC_NUMBER_VOICE'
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

        {/* Wiersz 3: Sprzedawca */}
        <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] overflow-hidden">
          <button
            type="button"
            onClick={() => toggleRow('seller')}
            className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#9fb3d1]">Sprzedawca</div>
              <div
                className={`text-base font-black truncate ${
                  docPayload.document.seller?.name ? 'text-slate-100' : 'text-[#fbbf24]'
                }`}
              >
                {sellerDisplay}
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
                  className="w-32 min-h-[48px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3 text-right text-sm font-black text-[#34d399]"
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
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="0.01"
                        value={it.quantity}
                        onChange={e =>
                          onChangeItem(idx, { quantity: parseFloat(e.target.value) || 0 })
                        }
                        aria-label="Ilość"
                        className="w-20 min-h-[44px] rounded-lg border border-[#33415c] bg-[#0B1220] px-2.5 text-sm font-bold text-white"
                      />
                      <input
                        type="text"
                        value={it.raw_unit}
                        onChange={e => onChangeItem(idx, { raw_unit: e.target.value })}
                        aria-label="Jednostka"
                        className="w-16 min-h-[44px] rounded-lg border border-[#33415c] bg-[#0B1220] px-2 text-sm text-slate-200"
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Netto"
                        value={it.total_net ?? ''}
                        onChange={e =>
                          onChangeItem(idx, {
                            total_net:
                              e.target.value === '' ? null : parseFloat(e.target.value),
                          })
                        }
                        aria-label="Kwota netto pozycji"
                        className="flex-1 min-h-[44px] rounded-lg border border-[#33415c] bg-[#0B1220] px-2.5 text-right text-sm font-mono text-slate-100"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <BottomCta label="Wszystko się zgadza" onClick={onNext} variant={accent} />
    </main>
  );
}
