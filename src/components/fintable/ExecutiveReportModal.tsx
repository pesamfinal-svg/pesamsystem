'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  ChevronDown,
  Loader2,
  Maximize2,
  Minimize2,
  Sparkles,
  X,
} from 'lucide-react';
import { ExecutiveReportRenderer } from './ExecutiveReportRenderer';
import { formatMonthLabelPl } from './DirectorDocumentCard';
import type { GeneratedExecutiveReport } from '@/lib/fintable/types';

export type ExecutiveReportScope = 'SELECTED' | 'SITE' | 'ALL';

interface ExecutiveReportModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  reports: GeneratedExecutiveReport[];
  allReports?: GeneratedExecutiveReport[];
  selectedReportIds?: string[];
  selectedSiteNames?: string[];
  availableSites?: string[];
  availableMonths?: string[];
  generating?: boolean;
  generationProgress?: { current: number; total: number; currentSite?: string } | null;
  onGenerate?: () => void;
  onGenerateMode?: (mode: 'COMBINED' | 'PER_SITE') => void;
  onReportUpdated?: (updated: GeneratedExecutiveReport) => void;
  onClose: () => void;
  getAuthToken?: () => Promise<string | null>;
}

function hasCriticalAlert(report: GeneratedExecutiveReport): boolean {
  return (report.blocks ?? []).some(
    (b) => b.type === 'CALLOUT_ALERT' && (b.severity === 'CRITICAL' || b.severity === 'WARNING')
  );
}

function fmtShortDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  return d.toLocaleString('pl-PL', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ExecutiveReportModal({
  open,
  title,
  subtitle,
  reports,
  allReports,
  selectedReportIds = [],
  selectedSiteNames = [],
  availableSites = [],
  availableMonths = [],
  generating = false,
  generationProgress = null,
  onGenerate,
  onGenerateMode,
  onReportUpdated,
  onClose,
  getAuthToken,
}: ExecutiveReportModalProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scopeOverride, setScopeOverride] = useState<ExecutiveReportScope | null>(null);
  const [siteFilterOverride, setSiteFilterOverride] = useState<string | null>(null);
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [activeReportId, setActiveReportId] = useState<string | null>(null);
  const [genMenuOpen, setGenMenuOpen] = useState(false);
  const [reportOverrides, setReportOverrides] = useState<Record<string, GeneratedExecutiveReport>>({});

  const scope: ExecutiveReportScope =
    scopeOverride ?? (reports.length > 0 ? 'SELECTED' : (allReports ?? reports).length > 0 ? 'ALL' : 'SELECTED');
  const siteFilter: string =
    siteFilterOverride ?? (selectedSiteNames.length === 1 ? selectedSiteNames[0] : 'ALL');
  const setScope = setScopeOverride;
  const setSiteFilter = setSiteFilterOverride;

  const masterList = allReports ?? reports;
  const distinctSites = useMemo(() => {
    const set = new Set<string>(availableSites);
    for (const r of masterList) {
      for (const s of r.siteNames ?? []) if (s) set.add(s);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pl'));
  }, [availableSites, masterList]);

  const distinctMonths = useMemo(() => {
    const set = new Set<string>(availableMonths);
    for (const r of masterList) {
      if (r.monthKey) set.add(r.monthKey);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [availableMonths, masterList]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (genMenuOpen) {
          setGenMenuOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, genMenuOpen]);

  const scopedReports = useMemo(() => {
    let base: GeneratedExecutiveReport[];
    if (scope === 'SELECTED') {
      base = reports;
    } else if (scope === 'SITE') {
      const targetSite = siteFilter !== 'ALL' ? siteFilter : selectedSiteNames[0] || '';
      base = targetSite
        ? masterList.filter((r) =>
            (r.siteNames ?? []).some((s) => s.toLowerCase() === targetSite.toLowerCase())
          )
        : masterList;
    } else {
      base = masterList;
    }
    if (monthFilter !== 'ALL') {
      base = base.filter((r) => r.monthKey === monthFilter);
    }
    return [...base].sort((a, b) =>
      String(b.generatedAtIso || '').localeCompare(String(a.generatedAtIso || ''))
    );
  }, [scope, reports, masterList, siteFilter, selectedSiteNames, monthFilter]);

  const activeReport = useMemo(() => {
    if (scopedReports.length === 0) return null;
    const base = scopedReports.find((r) => r.id === activeReportId) ?? scopedReports[0];
    return reportOverrides[base.id] ?? base;
  }, [scopedReports, activeReportId, reportOverrides]);

  if (!open) return null;

  const canSplitBySite = Boolean(onGenerateMode && selectedSiteNames.length > 1);
  const triggerGenerate = (mode: 'COMBINED' | 'PER_SITE') => {
    setGenMenuOpen(false);
    if (onGenerateMode) {
      onGenerateMode(mode);
    } else if (onGenerate) {
      onGenerate();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden transition-all ${
          isFullscreen
            ? 'fixed inset-2 rounded-2xl'
            : 'w-full max-w-6xl h-[90vh] rounded-2xl'
        }`}
      >
        {/* Top bar */}
        <header className="shrink-0 px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="p-2 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white shrink-0 shadow-xs">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 truncate">{title}</h3>
              {subtitle && (
                <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 relative">
            {(onGenerate || onGenerateMode) && (
              <div className="relative flex items-center">
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => triggerGenerate('COMBINED')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer ${
                    canSplitBySite ? 'rounded-l-xl border-r border-white/25' : 'rounded-xl'
                  }`}
                >
                  {generating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {generating && generationProgress
                    ? `Generuję ${generationProgress.current}/${generationProgress.total}${generationProgress.currentSite ? ` (${generationProgress.currentSite})` : ''}…`
                    : generating
                      ? 'Analizuję dane…'
                      : 'Generuj nowy raport'}
                </button>
                {canSplitBySite && (
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => setGenMenuOpen((o) => !o)}
                    title="Wybierz tryb generowania dla wielu budów"
                    className="px-2 py-1.5 rounded-r-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white cursor-pointer"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                )}
                {genMenuOpen && canSplitBySite && (
                  <div className="absolute right-0 top-full mt-1.5 w-72 rounded-xl border border-slate-200 bg-white shadow-xl py-1 z-20 text-xs">
                    <button
                      type="button"
                      onClick={() => triggerGenerate('COMBINED')}
                      className="w-full text-left px-3 py-2 hover:bg-purple-50 cursor-pointer"
                    >
                      <div className="font-bold text-slate-900">Jeden raport zbiorczy</div>
                      <div className="text-[10px] text-slate-500">
                        Łączy wszystkie zaznaczone pakiety ({selectedReportIds.length}) w jednym raporcie.
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerGenerate('PER_SITE')}
                      className="w-full text-left px-3 py-2 hover:bg-purple-50 cursor-pointer border-t border-slate-100"
                    >
                      <div className="font-bold text-slate-900">
                        Osobny raport dla każdej budowy ({selectedSiteNames.length})
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Wygeneruje kolejno osobny raport dla: {selectedSiteNames.join(', ')}.
                      </div>
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              title={isFullscreen ? 'Wyjdź z pełnego ekranu' : 'Pełny ekran'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {isFullscreen ? 'Mniejsze okno' : 'Pełny ekran'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Zamknij
            </button>
          </div>
        </header>

        {/* Scope & history filter strip */}
        <div className="shrink-0 px-4 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 gap-0.5">
            {(
              [
                { id: 'SELECTED', label: `Zaznaczone (${reports.length})` },
                {
                  id: 'SITE',
                  label:
                    selectedSiteNames.length === 1
                      ? `Budowa: ${selectedSiteNames[0]}`
                      : 'Wg budowy',
                },
                { id: 'ALL', label: `Wszystkie (${masterList.length})` },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setScope(s.id);
                  setActiveReportId(null);
                }}
                className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                  scope === s.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {scope === 'SITE' && (
              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1">
                <Building2 className="w-3 h-3 text-slate-400" />
                <select
                  value={siteFilter}
                  onChange={(e) => setSiteFilter(e.target.value)}
                  className="text-[11px] font-semibold bg-transparent focus:outline-none"
                >
                  <option value="ALL">Wszystkie budowy</option>
                  {distinctSites.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1">
              <Calendar className="w-3 h-3 text-slate-400" />
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="text-[11px] font-semibold bg-transparent focus:outline-none"
              >
                <option value="ALL">Wszystkie miesiące</option>
                {distinctMonths.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthLabelPl(m)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Master-detail body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden bg-slate-50/40">
          {/* Left column: report list */}
          <aside className="md:w-[270px] shrink-0 border-b md:border-b-0 md:border-r border-slate-200 bg-white flex flex-col max-h-48 md:max-h-none overflow-hidden">
            <div className="px-3 py-2 border-b border-slate-100 text-[10px] font-extrabold uppercase tracking-wide text-slate-500 flex items-center justify-between">
              <span>Historia raportów ({scopedReports.length})</span>
            </div>
            {selectedReportIds.length > 1 && scope === 'SELECTED' && (
              <div className="px-3 py-1.5 bg-purple-50 border-b border-purple-100 text-[10px] text-purple-900 font-semibold">
                Zaznaczono {selectedReportIds.length} pakietów — raport zbiorczy obejmuje je razem.
              </div>
            )}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {scopedReports.length === 0 ? (
                <div className="p-5 text-center text-[11px] text-slate-500">
                  Brak raportów w tym zakresie.
                </div>
              ) : (
                scopedReports.map((ar) => {
                  const selected = activeReport?.id === ar.id;
                  const alert = hasCriticalAlert(ar);
                  const sitesText =
                    (ar.siteNames ?? []).length === 0
                      ? '—'
                      : ar.siteNames.length === 1
                        ? ar.siteNames[0]
                        : `${ar.siteNames.length} budowy`;
                  return (
                    <button
                      key={ar.id}
                      type="button"
                      onClick={() => setActiveReportId(ar.id)}
                      className={`w-full text-left px-3 py-2.5 transition cursor-pointer space-y-1 ${
                        selected
                          ? 'bg-indigo-50 border-l-4 border-l-indigo-600'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono text-[10px] font-bold text-slate-500">
                          {fmtShortDate(ar.generatedAtIso)}
                        </span>
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            alert ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                          title={alert ? 'Raport zawiera alerty / blokady' : 'Bez krytycznych alertów'}
                        />
                      </div>
                      <div className="text-[11px] font-extrabold text-slate-900 line-clamp-2 leading-snug">
                        {ar.title || 'Raport Zarządczy'}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-1.5 text-[10px] text-slate-500">
                        <span className="font-semibold text-slate-700 truncate max-w-[130px]">
                          {sitesText}
                        </span>
                        {ar.monthKey && (
                          <>
                            <span>·</span>
                            <span>{ar.monthKey}</span>
                          </>
                        )}
                        {(ar.reportIds ?? []).length > 0 && (
                          <>
                            <span>·</span>
                            <span>{ar.reportIds.length} pak.</span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right column: single active report */}
          <div className="flex-1 min-w-0 overflow-y-auto p-3 sm:p-4">
            {!activeReport ? (
              <div className="h-full flex items-center justify-center">
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3 max-w-md">
                  <Sparkles className="w-8 h-8 text-purple-300 mx-auto" />
                  <div className="text-xs text-slate-600">
                    Brak wygenerowanego raportu AI w wybranym zakresie. Możesz przełączyć zakres na{' '}
                    <strong>„Wszystkie”</strong> albo wygenerować nowy raport.
                  </div>
                  {(onGenerate || onGenerateMode) && (
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => triggerGenerate('COMBINED')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      {generating ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      Generuj raport AI teraz
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <ExecutiveReportRenderer
                key={activeReport.id}
                report={activeReport}
                getAuthToken={getAuthToken}
                onClose={onClose}
                onReportUpdated={(updated) => {
                  setReportOverrides((prev) => ({ ...prev, [updated.id]: updated }));
                  onReportUpdated?.(updated);
                }}
              />
            )}
          </div>
        </div>

        {/* Footer reminder */}
        <footer className="shrink-0 px-4 py-2 border-t border-slate-200 bg-white flex items-center justify-between text-[11px] text-slate-500">
          <span>Twój arkusz Excel pod spodem zachował wszystkie filtry i niezapisane edycje.</span>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200">
            ESC — zamknij
          </span>
        </footer>
      </div>
    </div>
  );
}
