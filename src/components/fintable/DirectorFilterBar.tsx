'use client';

import React from 'react';
import { AlertTriangle, Building2, Calendar, Search, ShieldAlert, X } from 'lucide-react';
import { formatMonthLabelPl } from './DirectorDocumentCard';

export type DirectorQueueFilter = 'TO_DIRECTOR' | 'ROUTED_TO_ME' | 'HISTORY' | 'ALL';
export type DirectorTypeFilter = 'ALL' | 'PACKAGES' | 'NO_DOCS';
export type DirectorSignatureFilter = 'ALL' | 'MISSING' | 'NOT_REQUIRED';

interface DirectorFilterBarProps {
  queueFilter: DirectorQueueFilter;
  onChangeQueue: (q: DirectorQueueFilter) => void;
  counts: {
    toDirector: number;
    routedToMe: number;
    history: number;
    all: number;
    noDocs: number;
  };
  siteFilter: string;
  onChangeSite: (s: string) => void;
  siteOptions: Array<{ name: string; count: number }>;
  monthFilter: string;
  onChangeMonth: (m: string) => void;
  monthOptions: string[];
  typeFilter: DirectorTypeFilter;
  onChangeType: (t: DirectorTypeFilter) => void;
  signatureFilter: DirectorSignatureFilter;
  onChangeSignature: (s: DirectorSignatureFilter) => void;
  problemsOnly: boolean;
  onToggleProblemsOnly: () => void;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  onResetRefinements: () => void;
}

export function DirectorFilterBar({
  queueFilter,
  onChangeQueue,
  counts,
  siteFilter,
  onChangeSite,
  siteOptions,
  monthFilter,
  onChangeMonth,
  monthOptions,
  typeFilter,
  onChangeType,
  signatureFilter,
  onChangeSignature,
  problemsOnly,
  onToggleProblemsOnly,
  searchQuery,
  onChangeSearch,
  onResetRefinements,
}: DirectorFilterBarProps) {
  const activeChips: Array<{ key: string; label: string; onClear: () => void }> = [];
  if (siteFilter !== 'ALL') {
    activeChips.push({
      key: 'site',
      label: `Budowa: ${siteFilter}`,
      onClear: () => onChangeSite('ALL'),
    });
  }
  if (monthFilter !== 'ALL') {
    activeChips.push({
      key: 'month',
      label: `Miesiąc: ${formatMonthLabelPl(monthFilter)}`,
      onClear: () => onChangeMonth('ALL'),
    });
  }
  if (typeFilter !== 'ALL') {
    activeChips.push({
      key: 'type',
      label: typeFilter === 'PACKAGES' ? 'Typ: Pakiety z dok.' : 'Typ: FV bez dokumentów',
      onClear: () => onChangeType('ALL'),
    });
  }
  if (signatureFilter !== 'ALL') {
    activeChips.push({
      key: 'sig',
      label:
        signatureFilter === 'MISSING' ? 'Podpisy: Braki' : 'Podpisy: Nie wymagane',
      onClear: () => onChangeSignature('ALL'),
    });
  }
  if (problemsOnly) {
    activeChips.push({
      key: 'prob',
      label: 'Tylko z problemami',
      onClear: onToggleProblemsOnly,
    });
  }
  if (searchQuery.trim()) {
    activeChips.push({
      key: 'q',
      label: `Szukaj: „${searchQuery.trim()}”`,
      onClear: () => onChangeSearch(''),
    });
  }

  return (
    <div className="shrink-0 space-y-1.5">
      {/* Tier 1: Workflow Queue (segmented control) */}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="inline-flex flex-wrap items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 gap-0.5">
          {(
            [
              { id: 'TO_DIRECTOR', label: 'Do podpisu', count: counts.toDirector },
              { id: 'ROUTED_TO_ME', label: 'Przekazane do mnie', count: counts.routedToMe },
              { id: 'HISTORY', label: 'Historia', count: counts.history },
              { id: 'ALL', label: 'Wszystkie', count: counts.all },
            ] as const
          ).map((item) => {
            const active = queueFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeQueue(item.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-700 hover:bg-white/80'
                }`}
              >
                <span>{item.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Tier 2 inline controls on wide screens */}
        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1">
            <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
            <select
              aria-label="Filtr budowy"
              value={siteFilter}
              onChange={(e) => onChangeSite(e.target.value)}
              className="text-[11px] font-semibold bg-transparent focus:outline-none max-w-[165px]"
            >
              <option value="ALL">Wszystkie budowy</option>
              {siteOptions.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name} ({s.count})
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1">
            <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
            <select
              aria-label="Filtr miesiąca"
              value={monthFilter}
              onChange={(e) => onChangeMonth(e.target.value)}
              className="text-[11px] font-semibold bg-transparent focus:outline-none"
            >
              <option value="ALL">Wszystkie miesiące</option>
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabelPl(m)}
                </option>
              ))}
            </select>
          </div>

          <select
            aria-label="Filtr typu dokumentu"
            value={typeFilter}
            onChange={(e) => onChangeType(e.target.value as DirectorTypeFilter)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold"
          >
            <option value="ALL">Typ: Wszystkie</option>
            <option value="PACKAGES">Pakiety z dok.</option>
            <option value="NO_DOCS">FV bez dokumentów ({counts.noDocs})</option>
          </select>

          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1">
            <ShieldAlert className="w-3 h-3 text-slate-400 shrink-0" />
            <select
              aria-label="Filtr podpisów"
              value={signatureFilter}
              onChange={(e) => onChangeSignature(e.target.value as DirectorSignatureFilter)}
              className="text-[11px] font-semibold bg-transparent focus:outline-none"
            >
              <option value="ALL">Podpisy: Wszystkie</option>
              <option value="MISSING">Braki podpisów</option>
              <option value="NOT_REQUIRED">Nie wymagane</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleProblemsOnly}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
              problemsOnly
                ? 'bg-rose-600 text-white border-rose-700'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-rose-50 hover:text-rose-800'
            }`}
          >
            <AlertTriangle className="w-3 h-3" />
            Tylko z problemami
          </button>

          <div className="relative">
            <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Szukaj nr FV / dostawcy…"
              className="w-44 rounded-lg border border-slate-300 bg-white pl-6 pr-2 py-1 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-300"
            />
          </div>
        </div>
      </div>

      {/* Active refinement chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-[10px]">
          <span className="text-slate-500 font-semibold mr-0.5">Aktywne filtry:</span>
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClear}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-900 border border-indigo-200 font-bold cursor-pointer hover:bg-indigo-100"
            >
              {chip.label}
              <X className="w-2.5 h-2.5" />
            </button>
          ))}
          <button
            type="button"
            onClick={onResetRefinements}
            className="ml-1 text-rose-700 hover:underline font-bold cursor-pointer"
          >
            Wyczyść filtry
          </button>
        </div>
      )}
    </div>
  );
}
