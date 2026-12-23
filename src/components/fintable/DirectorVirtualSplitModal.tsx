'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Split, Trash2, X } from 'lucide-react';
import type { DirectorSheetRow } from '@/lib/fintable/directorMacroEngine';
import type { VirtualCostSplitEntry } from '@/lib/fintable/types';

interface DirectorVirtualSplitModalProps {
  row: DirectorSheetRow | null;
  siteOptions: string[];
  onSave: (row: DirectorSheetRow, split: VirtualCostSplitEntry[] | undefined) => void;
  onClose: () => void;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function DirectorVirtualSplitModal({
  row,
  siteOptions,
  onSave,
  onClose,
}: DirectorVirtualSplitModalProps) {
  const [entries, setEntries] = useState<VirtualCostSplitEntry[]>([]);

  useEffect(() => {
    if (!row) return;
    if (row.virtualSplit && row.virtualSplit.length > 0) {
      setEntries(row.virtualSplit.map((s) => ({ ...s })));
    } else {
      const otherSite = siteOptions.find((s) => s !== row.siteName) || row.siteName;
      const half = round2(row.fvNet / 2);
      setEntries([
        { siteName: row.siteName, amountNet: half, percent: 50, note: '' },
        { siteName: otherSite, amountNet: round2(row.fvNet - half), percent: 50, note: '' },
      ]);
    }
  }, [row, siteOptions]);

  if (!row) return null;

  const totalAssigned = round2(entries.reduce((s, e) => s + (Number(e.amountNet) || 0), 0));
  const diff = round2(row.fvNet - totalAssigned);
  const balanced = Math.abs(diff) <= 0.02;

  const updateEntry = (idx: number, patch: Partial<VirtualCostSplitEntry>) => {
    setEntries((prev) =>
      prev.map((e, i) => {
        if (i !== idx) return e;
        const next = { ...e, ...patch };
        if (patch.percent !== undefined && row.fvNet > 0) {
          const pct = Math.max(0, Math.min(100, Number(patch.percent) || 0));
          next.percent = pct;
          next.amountNet = round2((row.fvNet * pct) / 100);
        } else if (patch.amountNet !== undefined && row.fvNet > 0) {
          const amt = Math.max(0, Number(patch.amountNet) || 0);
          next.amountNet = amt;
          next.percent = round2((amt / row.fvNet) * 100);
        }
        return next;
      })
    );
  };

  const addEntry = () => {
    const remaining = Math.max(0, diff);
    setEntries((prev) => [
      ...prev,
      {
        siteName: siteOptions[0] || row.siteName,
        amountNet: remaining,
        percent: row.fvNet > 0 ? round2((remaining / row.fvNet) * 100) : 0,
        note: '',
      },
    ]);
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden text-xs">
        <header className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Split className="w-4 h-4 text-indigo-600 shrink-0" />
            <div className="min-w-0">
              <div className="font-black text-slate-900 text-sm truncate">
                Wirtualny podział kosztu na budowy
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {row.productName} · {row.fvNet.toFixed(2)} zł netto
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-4 space-y-2.5">
          <p className="text-[11px] text-slate-600">
            Oryginalna faktura pozostaje 1:1 w księgowości. Podział wirtualny aktualizuje
            bilans po korektach w Księdze Budowy (<code>site_dossiers</code>).
          </p>

          <div className="space-y-2 max-h-[45vh] overflow-y-auto">
            {entries.map((entry, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-1.5 items-center rounded-xl border border-slate-200 bg-slate-50/70 p-2"
              >
                <select
                  value={entry.siteName}
                  onChange={(e) => updateEntry(idx, { siteName: e.target.value })}
                  className="col-span-5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold"
                >
                  {siteOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <div className="col-span-3 flex items-center gap-1">
                  <input
                    type="number"
                    step="0.01"
                    value={entry.amountNet}
                    onChange={(e) => updateEntry(idx, { amountNet: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-mono text-right"
                  />
                  <span className="text-[10px] text-slate-500">zł</span>
                </div>
                <div className="col-span-2 flex items-center gap-1">
                  <input
                    type="number"
                    step="0.1"
                    value={entry.percent ?? 0}
                    onChange={(e) => updateEntry(idx, { percent: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-1.5 py-1.5 text-[11px] font-mono text-right"
                  />
                  <span className="text-[10px] text-slate-500">%</span>
                </div>
                <button
                  type="button"
                  onClick={() => setEntries((prev) => prev.filter((_, i) => i !== idx))}
                  disabled={entries.length <= 1}
                  className="col-span-2 justify-self-end p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <input
                  type="text"
                  value={entry.note ?? ''}
                  onChange={(e) => updateEntry(idx, { note: e.target.value })}
                  placeholder="Notatka do tego udziału (opcjonalnie)…"
                  className="col-span-12 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px]"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={addEntry}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Dodaj budowę
            </button>
            <div
              className={`font-mono font-bold px-2.5 py-1 rounded-lg border ${
                balanced
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              Suma: {totalAssigned.toFixed(2)} / {row.fvNet.toFixed(2)} zł
              {!balanced ? ` (pozostało ${diff.toFixed(2)} zł)` : ' ✓'}
            </div>
          </div>
        </div>

        <footer className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onSave(row, undefined);
              onClose();
            }}
            className="px-3 py-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 font-bold cursor-pointer"
          >
            Usuń podział
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold cursor-pointer"
            >
              Anuluj
            </button>
            <button
              type="button"
              disabled={!balanced}
              onClick={() => {
                onSave(row, entries.filter((e) => e.amountNet > 0));
                onClose();
              }}
              className="px-4 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white font-bold cursor-pointer"
            >
              Zastosuj podział
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
