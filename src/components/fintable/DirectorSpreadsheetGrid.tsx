'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GripHorizontal,
  GripVertical,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  MoreHorizontal,
  MoreVertical,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Split,
  X,
} from 'lucide-react';
import { flexRender } from '@tanstack/react-table';
import {
  getCoreRowModel,
  getSortedRowModel,
  useLegacyTable,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy';
import * as XLSX from 'xlsx';
import {
  executeDirectorMacro,
  type DirectorSheetRow,
} from '@/lib/fintable/directorMacroEngine';
import { levenshtein } from '@/lib/fintable/incomingRouter';
import {
  normalizePolishSearchTokens,
  polishRoughStem,
} from '@/lib/fintable/semanticSearchEngine';
import type {
  DirectorCustomColumnDef,
  DirectorLineOverride,
  DirectorMacroStep,
  DirectorSheetUserPreferences,
} from '@/lib/fintable/types';

interface DirectorSpreadsheetGridProps {
  rows: DirectorSheetRow[];
  siteOptions: string[];
  customColumns: DirectorCustomColumnDef[];
  activeMacroSteps: DirectorMacroStep[];
  activeMacroName?: string;
  prefs: DirectorSheetUserPreferences;
  onPrefsChange: (patch: Partial<DirectorSheetUserPreferences>) => void;
  onUpdateRow: (row: DirectorSheetRow, patch: Partial<DirectorLineOverride>) => void;
  onOpenRowQuestion: (row: DirectorSheetRow) => void;
  onOpenVirtualSplit: (row: DirectorSheetRow) => void;
  onPreviewDocument?: (documentId: string) => void;
  onPreviewRow?: (row: DirectorSheetRow) => void;
  onAddCustomColumn?: (col: Partial<DirectorCustomColumnDef>) => Promise<void>;
  getAuthToken?: () => Promise<string | null>;
  rowMessageCounts?: Record<string, number>;
  readOnly?: boolean;
  isFullscreen?: boolean;
  headerSlot?: React.ReactNode;
}

const SUGGESTED_CATEGORIES = [
  'Narzędzia i osprzęt',
  'Materiały budowlane',
  'Sucha zabudowa (G-K)',
  'Chemia budowlana / kleje',
  'Elektryka',
  'Hydraulika / HVAC',
  'Izolacje / ocieplenie',
  'BHP i ochrona',
  'Transport / HDS / palety',
  'Łączniki / gwoździe / śruby',
  'Inne / koszty ogólne',
];

function fmtPln(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

function fmtComputed(val: unknown, format: string): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'TAK' : 'NIE';
  if (typeof val === 'number') {
    if (format === 'currency') return fmtPln(val);
    if (format === 'percent') return `${val.toFixed(1)}%`;
    return val.toLocaleString('pl-PL', { maximumFractionDigits: 2 });
  }
  return String(val);
}

function foldPolish(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildRowSearchHaystack(r: DirectorSheetRow): string {
  const customVals = Object.values(r.customFields ?? {})
    .filter((v) => v !== null && v !== undefined && v !== '')
    .map(String)
    .join(' ');
  return foldPolish(
    `${r.productName} ${r.invoiceNumber} ${r.supplierName} ${r.wzSummary} ${r.wzNumbers.join(' ')} ${r.category} ${r.effectiveSiteName} ${r.directorNote} ${customVals}`
  );
}

function maxFuzzyDist(tokenLen: number): number {
  if (tokenLen >= 8) return 3;
  if (tokenLen >= 5) return 2;
  if (tokenLen >= 3) return 1;
  return 0;
}

const HIGHLIGHT_CLS: Record<string, string> = {
  amber: 'bg-amber-100/70',
  rose: 'bg-rose-100/70',
  emerald: 'bg-emerald-100/60',
  indigo: 'bg-indigo-100/60',
};

const INVOICE_STRIPE_COLORS = [
  { bar: 'border-l-4 border-l-indigo-500', pill: 'bg-indigo-100 text-indigo-800 border-indigo-200', headerBg: 'bg-indigo-50/70' },
  { bar: 'border-l-4 border-l-teal-500', pill: 'bg-teal-100 text-teal-800 border-teal-200', headerBg: 'bg-teal-50/70' },
  { bar: 'border-l-4 border-l-violet-500', pill: 'bg-violet-100 text-violet-800 border-violet-200', headerBg: 'bg-violet-50/70' },
  { bar: 'border-l-4 border-l-sky-500', pill: 'bg-sky-100 text-sky-800 border-sky-200', headerBg: 'bg-sky-50/70' },
  { bar: 'border-l-4 border-l-slate-500', pill: 'bg-slate-200 text-slate-800 border-slate-300', headerBg: 'bg-slate-100/80' },
  { bar: 'border-l-4 border-l-emerald-500', pill: 'bg-emerald-100 text-emerald-800 border-emerald-200', headerBg: 'bg-emerald-50/70' },
] as const;

function getInvoiceGroupKey(r: DirectorSheetRow): string {
  return r.sourceId || r.invoiceNumber || r.documentId || 'bez-fv';
}

export function DirectorSpreadsheetGrid({
  rows,
  siteOptions,
  customColumns,
  activeMacroSteps,
  activeMacroName,
  prefs,
  onPrefsChange,
  onUpdateRow,
  onOpenRowQuestion,
  onOpenVirtualSplit,
  onPreviewDocument,
  onPreviewRow,
  onAddCustomColumn,
  getAuthToken,
  rowMessageCounts = {},
  readOnly = false,
  isFullscreen = false,
  headerSlot,
}: DirectorSpreadsheetGridProps) {
  const [search, setSearch] = useState('');
  const [sheetFullscreen, setSheetFullscreen] = useState(false);
  const [semanticMatchScores, setSemanticMatchScores] = useState<
    Map<string, { score: number; reason?: string }> | null
  >(null);
  const [semanticMinScore, setSemanticMinScore] = useState<number>(0.48);
  const [semanticLoading, setSemanticLoading] = useState(false);
  const [semanticError, setSemanticError] = useState<string | null>(null);
  const [quickFilter, setQuickFilter] = useState<'ALL' | 'DIFFS' | 'NO_WZ' | 'EDITED' | 'WITH_MSG'>('ALL');
  const [sorting, setSorting] = useState<Array<{ id: string; desc: boolean }>>([]);
  const [showColMenu, setShowColMenu] = useState(false);
  const [colContextMenu, setColContextMenu] = useState<{
    colId: string;
    x: number;
    y: number;
  } | null>(null);
  const [draggedColId, setDraggedColId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);
  const [openMenuRowKey, setOpenMenuRowKey] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [groupByInvoice, setGroupByInvoice] = useState(true);
  const [collapsedInvoiceKeys, setCollapsedInvoiceKeys] = useState<Record<string, boolean>>({});
  const [hoveredInvoiceKey, setHoveredInvoiceKey] = useState<string | null>(null);
  const [showAddColModal, setShowAddColModal] = useState(false);
  const [newColLabel, setNewColLabel] = useState('');
  const [newColType, setNewColType] = useState<DirectorCustomColumnDef['type']>('text');
  const [newColOptions, setNewColOptions] = useState('');
  const [newColSync, setNewColSync] = useState(false);
  const [addingCol, setAddingCol] = useState(false);
  const [liveHeight, setLiveHeight] = useState<number | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const dragStartRef = useRef<{ startY: number; startH: number } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const autoScrollRafRef = useRef<number | null>(null);
  const autoScrollDirRef = useRef<'left' | 'right' | null>(null);

  const updateScrollEdges = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  const stopAutoScroll = () => {
    autoScrollDirRef.current = null;
    if (autoScrollRafRef.current !== null) {
      cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
  };

  const startAutoScroll = (dir: 'left' | 'right') => {
    stopAutoScroll();
    autoScrollDirRef.current = dir;
    const step = () => {
      const el = scrollContainerRef.current;
      if (!el || !autoScrollDirRef.current) {
        stopAutoScroll();
        return;
      }
      const delta = autoScrollDirRef.current === 'right' ? 9 : -9;
      el.scrollLeft += delta;
      updateScrollEdges();
      const atStart = autoScrollDirRef.current === 'left' && el.scrollLeft <= 1;
      const atEnd =
        autoScrollDirRef.current === 'right' &&
        el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
      if (atStart || atEnd) {
        stopAutoScroll();
        return;
      }
      autoScrollRafRef.current = requestAnimationFrame(step);
    };
    autoScrollRafRef.current = requestAnimationFrame(step);
  };

  const nudgeScroll = (dir: 'left' | 'right') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir === 'right' ? 280 : -280, behavior: 'smooth' });
  };

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    updateScrollEdges();
    const onScroll = () => updateScrollEdges();
    el.addEventListener('scroll', onScroll, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updateScrollEdges());
      ro.observe(el);
      if (el.firstElementChild) ro.observe(el.firstElementChild);
    }
    return () => {
      el.removeEventListener('scroll', onScroll);
      ro?.disconnect();
    };
  }, [rows.length, customColumns.length, sheetFullscreen, isFullscreen, prefs.hiddenColumns, prefs.columnOrder, activeMacroSteps]);

  useEffect(() => {
    return () => stopAutoScroll();
  }, []);

  const currentHeightPx = liveHeight ?? prefs.sheetHeightPx ?? 520;
  const density = prefs.density ?? 'normal';
  const cellPad = density === 'compact' ? 'px-1.5 py-1' : density === 'comfortable' ? 'px-2.5 py-2.5' : 'px-2 py-1.5';

  const effectiveFullscreen = isFullscreen || sheetFullscreen;

  useEffect(() => {
    if (!sheetFullscreen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheetFullscreen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [sheetFullscreen]);

  const handlePreviewRow = (r: DirectorSheetRow) => {
    if (onPreviewRow) {
      onPreviewRow(r);
      return;
    }
    if (onPreviewDocument && (r.sourceId || r.documentId)) {
      onPreviewDocument(r.sourceType === 'FV_WZ' ? r.sourceId : (r.documentId || r.sourceId));
    }
  };

  useEffect(() => {
    if (!colContextMenu) return;
    const close = () => setColContextMenu(null);
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setColContextMenu(null);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onEsc);
    };
  }, [colContextMenu]);

  // Run macro engine first
  const macroResult = useMemo(
    () => executeDirectorMacro(rows, activeMacroSteps),
    [rows, activeMacroSteps]
  );

  // Apply quick UI pills + hybrid search (Tier 1: Polish diacritics/stems, Tier 2: Levenshtein fuzzy fallback)
  const { filteredRows, searchMode } = useMemo(() => {
    const base = macroResult.rows.filter((r) => {
      if (quickFilter === 'DIFFS' && Math.abs(r.diff) <= 0.005) return false;
      if (quickFilter === 'NO_WZ' && r.sourceType !== 'FV_NO_WZ') return false;
      if (quickFilter === 'EDITED' && !r.isEdited) return false;
      const msgKey = `${r.sourceId}::${r.lineId}`;
      if (quickFilter === 'WITH_MSG' && !rowMessageCounts[msgKey] && !rowMessageCounts[r.lineId]) return false;
      return true;
    });

    const rawQ = foldPolish(search);
    if (!rawQ) return { filteredRows: base, searchMode: 'NONE' as const };

    const qTokens = normalizePolishSearchTokens(rawQ);
    const haystacks = base.map((r) => buildRowSearchHaystack(r));

    // Tier 1: exact diacritic-folded substring OR all tokens match by token/Polish stem/prefix
    const exactHits: DirectorSheetRow[] = [];
    for (let i = 0; i < base.length; i++) {
      const hay = haystacks[i];
      if (hay.includes(rawQ)) {
        exactHits.push(base[i]);
        continue;
      }
      if (qTokens.length > 0) {
        const targetTokens = normalizePolishSearchTokens(hay);
        const targetSet = new Set(targetTokens);
        const targetStems = new Set(targetTokens.map(polishRoughStem));
        const allMatch = qTokens.every((qt) => {
          if (targetSet.has(qt)) return true;
          const qStem = polishRoughStem(qt);
          if (targetStems.has(qStem)) return true;
          return targetTokens.some((tt) => tt.startsWith(qt) || (qStem.length >= 4 && tt.startsWith(qStem)));
        });
        if (allMatch) {
          exactHits.push(base[i]);
        }
      }
    }

    if (exactHits.length > 0) {
      return { filteredRows: exactHits, searchMode: 'EXACT' as const };
    }

    // Tier 2: Levenshtein typo-tolerant fallback (only when Tier 1 returns 0 rows and query >= 3 chars)
    const fuzzyTokens = qTokens.filter((t) => t.length >= 3);
    if (fuzzyTokens.length === 0) {
      return { filteredRows: [], searchMode: 'EXACT' as const };
    }

    const fuzzyHits: Array<{ row: DirectorSheetRow; score: number }> = [];
    for (let i = 0; i < base.length; i++) {
      const targetTokens = normalizePolishSearchTokens(haystacks[i]);
      if (targetTokens.length === 0) continue;
      let totalDist = 0;
      const allFuzzyOk = fuzzyTokens.every((qt) => {
        const limit = maxFuzzyDist(qt.length);
        let best = Infinity;
        for (const tt of targetTokens) {
          if (tt.includes(qt)) {
            best = 0;
            break;
          }
          // Skip obviously distant token lengths for speed
          if (Math.abs(tt.length - qt.length) > limit) continue;
          const d = levenshtein(qt, tt);
          if (d < best) best = d;
        }
        if (best <= limit) {
          totalDist += best;
          return true;
        }
        return false;
      });
      if (allFuzzyOk) {
        fuzzyHits.push({ row: base[i], score: totalDist });
      }
    }

    fuzzyHits.sort((a, b) => a.score - b.score);
    if (fuzzyHits.length > 0) {
      return {
        filteredRows: fuzzyHits.map((h) => h.row),
        searchMode: 'FUZZY' as const,
      };
    }

    // Tier 3: optional semantic AI matches returned by /api/fintable/os/director-row-search
    if (semanticMatchScores !== null) {
      const semHits = base
        .filter((r) => semanticMatchScores.has(r.rowKey))
        .sort(
          (a, b) =>
            (semanticMatchScores.get(b.rowKey)?.score ?? 0) -
            (semanticMatchScores.get(a.rowKey)?.score ?? 0)
        );
      return {
        filteredRows: semHits,
        searchMode: semHits.length > 0 ? ('SEMANTIC' as const) : ('NONE_FOUND' as const),
      };
    }

    return {
      filteredRows: [],
      searchMode: 'NONE_FOUND' as const,
    };
  }, [macroResult.rows, search, quickFilter, rowMessageCounts, semanticMatchScores]);

  useEffect(() => {
    setSemanticMatchScores(null);
    setSemanticMinScore(0.48);
    setSemanticError(null);
  }, [search]);

  const handleSemanticRowSearch = async (minScore = 0.48) => {
    const cleanQ = search.trim();
    if (cleanQ.length < 3 || semanticLoading) return;
    setSemanticLoading(true);
    setSemanticError(null);
    setSemanticMinScore(minScore);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch('/api/fintable/os/director-row-search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          query: cleanQ,
          minScore,
          rows: macroResult.rows.slice(0, 200).map((r) => ({
            rowKey: r.rowKey,
            text: [
              r.productName,
              r.category ? `kat:${r.category}` : '',
              r.directorNote ? `not:${r.directorNote}` : '',
            ]
              .filter(Boolean)
              .join(' | '),
          })),
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        matches?: Array<{ rowKey: string; score: number; reason?: string }>;
        error?: string;
      };
      if (!res.ok || !json.success) {
        setSemanticError(json.error || 'Nie udało się wyszukać kontekstowo.');
      } else {
        const nextMap = new Map<string, { score: number; reason?: string }>();
        for (const m of json.matches ?? []) {
          nextMap.set(m.rowKey, { score: m.score, reason: m.reason });
        }
        setSemanticMatchScores(nextMap);
      }
    } catch {
      setSemanticError('Błąd połączenia z wyszukiwarką AI.');
    } finally {
      setSemanticLoading(false);
    }
  };

  const hasCategoryData = useMemo(
    () => filteredRows.some((r) => Boolean(r.category && r.category.trim())),
    [filteredRows]
  );
  const hasNoteData = useMemo(
    () => filteredRows.some((r) => Boolean(r.directorNote && r.directorNote.trim())),
    [filteredRows]
  );

  const hiddenSet = useMemo(
    () => new Set(prefs.hiddenColumns ?? []),
    [prefs.hiddenColumns]
  );

  const columnVisibility = useMemo(() => {
    const vis: Record<string, boolean> = {};
    for (const k of hiddenSet) vis[k] = false;
    return vis;
  }, [hiddenSet]);

  const toggleColumnVisibility = (colId: string) => {
    const next = new Set(hiddenSet);
    if (next.has(colId)) next.delete(colId);
    else next.add(colId);
    onPrefsChange({ hiddenColumns: Array.from(next) });
  };

  const sheetBaseMode = useMemo<'UMOWA_ONLY' | 'WZ_ONLY' | 'MIXED'>(() => {
    const kinds = new Set(
      rows
        .map((r) => r.baseDocKind)
        .filter((k): k is 'WZ' | 'UMOWA' | 'REZERWACJA' => Boolean(k && k !== 'NONE'))
    );
    if (kinds.size === 1 && kinds.has('UMOWA')) return 'UMOWA_ONLY';
    if (kinds.size === 1 && kinds.has('WZ')) return 'WZ_ONLY';
    return kinds.size === 0 ? 'WZ_ONLY' : 'MIXED';
  }, [rows]);

  const rawColumns = useMemo<LegacyColumnDef<DirectorSheetRow>[]>(() => {
    const base: LegacyColumnDef<DirectorSheetRow>[] = [
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => {
          const r = row.original;
          const msgCount =
            rowMessageCounts[`${r.sourceId}::${r.lineId}`] ??
            rowMessageCounts[r.lineId] ??
            0;
          const menuOpen = openMenuRowKey === r.rowKey;
          return (
            <div className="relative flex items-center gap-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenMenuRowKey(menuOpen ? null : r.rowKey);
                }}
                title="Menu pozycji"
                className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
              {(onPreviewRow || onPreviewDocument) && (r.sourceId || r.documentId) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePreviewRow(r);
                  }}
                  title="Otwórz bezpośrednio to spięcie FV ↔ WZ"
                  className="p-1 rounded hover:bg-indigo-100 text-indigo-600 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
              )}
              {msgCount > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenRowQuestion(r)}
                  title={`Konwersacja (${msgCount} wiad.)`}
                  className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-full bg-indigo-100 hover:bg-indigo-200 text-indigo-800 text-[9px] font-bold cursor-pointer"
                >
                  <MessageSquare className="w-2.5 h-2.5" />
                  {msgCount}
                </button>
              )}

              {menuOpen && (
                <div
                  className="absolute left-0 top-full mt-1 z-40 w-56 rounded-xl border border-slate-200 bg-white shadow-xl py-1 text-[11px]"
                  onMouseLeave={() => setOpenMenuRowKey(null)}
                >
                  <div className="px-2.5 py-1 border-b border-slate-100 font-bold text-slate-800 truncate">
                    {r.productName}
                  </div>
                  {(onPreviewRow || onPreviewDocument) && (r.sourceId || r.documentId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuRowKey(null);
                        handlePreviewRow(r);
                      }}
                      className="w-full text-left px-2.5 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-500" />
                      Podgląd tego spięcia FV ↔ WZ
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuRowKey(null);
                      onOpenRowQuestion(r);
                    }}
                    className="w-full text-left px-2.5 py-1.5 hover:bg-indigo-50 flex items-center gap-2 text-indigo-800 font-semibold cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {msgCount > 0 ? `Historia rozmowy (${msgCount})` : 'Zapytaj Kierownika / Biuro'}
                  </button>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuRowKey(null);
                        onOpenVirtualSplit(r);
                      }}
                      className="w-full text-left px-2.5 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                    >
                      <Split className="w-3.5 h-3.5 text-amber-600" />
                      Wirtualny podział na budowy
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'sourceType',
        accessorKey: 'sourceType',
        header: 'Typ',
        cell: ({ row }) => {
          const r = row.original;
          if (r.sourceType === 'FV_NO_WZ' || r.baseDocKind === 'NONE') {
            return (
              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[9px] font-bold whitespace-nowrap">
                FV bez bazy
              </span>
            );
          }
          if (r.baseDocKind === 'UMOWA') {
            return (
              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[9px] font-bold whitespace-nowrap">
                FV↔UMOWA
              </span>
            );
          }
          if (r.baseDocKind === 'REZERWACJA') {
            return (
              <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 text-[9px] font-bold whitespace-nowrap">
                FV↔REZ ({r.wzCount})
              </span>
            );
          }
          return (
            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[9px] font-bold whitespace-nowrap">
              FV↔WZ ({r.wzCount})
            </span>
          );
        },
      },
      {
        id: 'productName',
        accessorKey: 'productName',
        header: 'Pozycja / FV',
        cell: ({ row }) => {
          const r = row.original;
          const canPreview = Boolean((onPreviewRow || onPreviewDocument) && (r.sourceId || r.documentId));
          return (
            <div
              onClick={canPreview ? () => handlePreviewRow(r) : undefined}
              title={canPreview ? `${r.productName} — kliknij, aby otworzyć spięcie FV ↔ WZ` : r.productName}
              className={`min-w-[120px] max-w-[205px] ${canPreview ? 'cursor-pointer group/prod' : ''}`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <div className={`font-bold text-slate-900 leading-tight truncate ${canPreview ? 'group-hover/prod:text-indigo-700' : ''}`}>
                  {r.productName}
                </div>
                {searchMode === 'SEMANTIC' && semanticMatchScores?.has(r.rowKey) && (() => {
                  const hit = semanticMatchScores.get(r.rowKey)!;
                  return (
                    <span
                      title={
                        hit.reason
                          ? `AI: ${hit.reason} (${Math.round(hit.score * 100)}%)`
                          : `Trafność wyszukiwania kontekstowego AI: ${Math.round(hit.score * 100)}%`
                      }
                      className="shrink-0 px-1 py-0.2 rounded bg-indigo-100 border border-indigo-200 text-indigo-800 text-[9px] font-mono font-bold"
                    >
                      AI {Math.round(hit.score * 100)}%
                    </span>
                  );
                })()}
              </div>
              <div className="text-[10px] font-mono text-slate-500 truncate">
                {r.invoiceNumber} · Lp {r.invoiceLineLp}
              </div>
            </div>
          );
        },
      },
      {
        id: 'supplierName',
        accessorKey: 'supplierName',
        header: 'Dostawca',
        cell: ({ row }) => (
          <div className="max-w-[98px] truncate text-[10px] font-semibold text-slate-700" title={row.original.supplierName}>
            {row.original.supplierName}
          </div>
        ),
      },
      {
        id: 'quantity',
        accessorKey: 'quantity',
        header: 'Il. FV',
        cell: ({ row }) => (
          <div className="text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
            {row.original.quantity} {row.original.unit}
          </div>
        ),
      },
      {
        id: 'wzQuantity',
        accessorKey: 'wzQuantity',
        header:
          sheetBaseMode === 'UMOWA_ONLY'
            ? 'Il. Umowa'
            : sheetBaseMode === 'MIXED'
              ? 'Il. baza'
              : 'Il. WZ',
        cell: ({ row }) => {
          const r = row.original;
          const hasWz = r.wzCount > 0;
          const qtyDiff = hasWz && Math.abs(r.quantity - r.wzQuantity) > 0.001;
          const tooltip = r.wzBreakdown.length
            ? r.wzBreakdown.map((b) => `${b.wzNumber}: ${b.quantity} ${b.unit} (${fmtPln(b.net)})`).join('\n') +
              `\nRazem: ${r.wzQuantity} ${r.wzUnit}`
            : 'Brak podpiętych WZ';
          return (
            <div
              title={tooltip}
              className={`text-right font-mono whitespace-nowrap ${
                !hasWz
                  ? 'text-slate-400'
                  : qtyDiff
                    ? 'font-bold text-amber-700'
                    : 'font-semibold text-slate-700'
              }`}
            >
              {hasWz ? `${r.wzQuantity} ${r.wzUnit}` : '—'}
            </div>
          );
        },
      },
      {
        id: 'fvNet',
        accessorKey: 'fvNet',
        header: 'FV netto',
        cell: ({ row }) => (
          <div className="text-right font-mono font-bold text-slate-900 whitespace-nowrap">
            {fmtPln(row.original.fvNet)}
          </div>
        ),
      },
      {
        id: 'wzNet',
        accessorKey: 'wzNet',
        header:
          sheetBaseMode === 'UMOWA_ONLY'
            ? 'Umowa netto'
            : sheetBaseMode === 'MIXED'
              ? 'Baza netto'
              : 'WZ netto',
        cell: ({ row }) =>
          row.original.isUnpricedBase ? (
            <div className="text-right text-[10px] font-semibold text-amber-700 whitespace-nowrap">
              brak wyceny
            </div>
          ) : (
            <div className="text-right font-mono text-slate-700 whitespace-nowrap">
              {fmtPln(row.original.wzNet)}
            </div>
          ),
      },
      {
        id: 'diff',
        accessorKey: 'diff',
        header: 'Różnica',
        cell: ({ row }) => {
          if (row.original.isUnpricedBase) {
            return (
              <div className="text-right font-mono text-slate-400 whitespace-nowrap" title="Wzór umowy bez wpisanych stawek — brak wyceny bazowej">
                —
              </div>
            );
          }
          const d = row.original.diff;
          return (
            <div
              className={`text-right font-mono font-bold whitespace-nowrap ${
                Math.abs(d) <= 0.005
                  ? 'text-emerald-700'
                  : d < 0
                    ? 'text-teal-700'
                    : 'text-rose-700'
              }`}
            >
              {d > 0 ? '+' : ''}
              {fmtPln(d)}
            </div>
          );
        },
      },
      {
        id: 'wzSummary',
        accessorKey: 'wzSummary',
        header:
          sheetBaseMode === 'UMOWA_ONLY'
            ? 'Podpięta Umowa'
            : sheetBaseMode === 'MIXED'
              ? 'Dok. bazowy'
              : 'Podpięte WZ',
        cell: ({ row }) => {
          const r = row.original;
          if (!r.wzCount) {
            return <div className="text-[10px] font-mono text-slate-400 whitespace-nowrap">—</div>;
          }
          const basePrefix =
            r.baseDocKind === 'UMOWA'
              ? 'UMOWA · '
              : r.baseDocKind === 'REZERWACJA'
                ? 'REZ · '
                : '';
          const label =
            r.wzBreakdown.length === 1
              ? `${basePrefix}${r.wzBreakdown[0].wzNumber}`
              : `${r.wzCount} ${r.baseDocKind === 'UMOWA' ? 'umów' : r.baseDocKind === 'REZERWACJA' ? 'dok.' : 'WZ'} (${r.wzBreakdown.map((b) => b.quantity).join('+')} ${r.wzUnit})`;
          const tooltip =
            r.wzBreakdown
              .map((b) => `${b.wzNumber}: ${b.quantity} ${b.unit} (${fmtPln(b.net)})`)
              .join('\n') +
            `\nRazem: ${r.wzQuantity} ${r.wzUnit} · ${fmtPln(r.wzNet)}` +
            ((onPreviewRow || onPreviewDocument) ? '\nKliknij, aby otworzyć spięcie' : '');
          if (onPreviewRow || onPreviewDocument) {
            return (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePreviewRow(r);
                }}
                title={tooltip}
                className="max-w-[140px] text-left text-[10px] font-mono font-semibold text-indigo-700 hover:text-indigo-900 hover:underline truncate whitespace-nowrap cursor-pointer"
              >
                {label}
              </button>
            );
          }
          return (
            <div className="max-w-[140px] text-[10px] font-mono text-slate-700 truncate whitespace-nowrap" title={tooltip}>
              {label}
            </div>
          );
        },
      },
      {
        id: 'category',
        accessorKey: 'category',
        header: 'Kategoria',
        cell: ({ row }) =>
          readOnly ? (
            <span className="text-[11px] text-slate-700 truncate block max-w-[115px]">{row.original.category || '—'}</span>
          ) : (
            <input
              type="text"
              list="director-cat-list"
              value={row.original.category}
              onChange={(e) => onUpdateRow(row.original, { category: e.target.value })}
              placeholder={hasCategoryData ? 'Kategoria…' : '+ kateg.'}
              title={row.original.category || 'Kliknij, aby przypisać kategorię'}
              className={`rounded border border-slate-200 focus:border-indigo-500 bg-white px-1.5 py-0.5 text-[11px] focus:outline-none transition-[width] duration-150 ${
                hasCategoryData
                  ? 'w-full min-w-[92px] max-w-[130px]'
                  : 'w-[58px] focus:w-[135px] placeholder:text-slate-400'
              }`}
            />
          ),
      },
      {
        id: 'effectiveSiteName',
        accessorKey: 'effectiveSiteName',
        header: 'Budowa',
        cell: ({ row }) => {
          const r = row.original;
          const hasSplit = Boolean(r.virtualSplit && r.virtualSplit.length > 0);
          if (hasSplit) {
            return (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!readOnly) onOpenVirtualSplit(r);
                }}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-950 font-bold text-[10px] cursor-pointer whitespace-nowrap"
              >
                <Split className="w-3 h-3" />
                Podzielone ({r.virtualSplit!.length})
              </button>
            );
          }
          if (readOnly) {
            return <span className="text-[11px] text-slate-700 truncate block max-w-[115px]">{r.effectiveSiteName}</span>;
          }
          return (
            <select
              value={r.effectiveSiteName}
              onChange={(e) =>
                onUpdateRow(r, { reassignedSiteName: e.target.value })
              }
              title={r.effectiveSiteName}
              className="w-full min-w-[82px] max-w-[115px] rounded border border-slate-200 focus:border-indigo-500 bg-white px-1 py-0.5 text-[11px] focus:outline-none"
            >
              {siteOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          );
        },
      },
      {
        id: 'directorNote',
        accessorKey: 'directorNote',
        header: 'Notatka',
        cell: ({ row }) =>
          readOnly ? (
            <span className="text-[11px] text-slate-600 truncate block max-w-[115px]">{row.original.directorNote || '—'}</span>
          ) : (
            <input
              type="text"
              value={row.original.directorNote}
              onChange={(e) => onUpdateRow(row.original, { directorNote: e.target.value })}
              placeholder={hasNoteData ? 'Notatka…' : '+ not.'}
              title={row.original.directorNote || 'Kliknij, aby dodać notatkę'}
              className={`rounded border border-slate-200 focus:border-indigo-500 bg-white px-1.5 py-0.5 text-[11px] focus:outline-none transition-[width] duration-150 ${
                hasNoteData
                  ? 'w-full min-w-[85px] max-w-[125px]'
                  : 'w-[52px] focus:w-[135px] placeholder:text-slate-400'
              }`}
            />
          ),
      },
    ];

    // Dynamic custom columns
    for (const col of customColumns) {
      base.push({
        id: `custom.${col.key}`,
        accessorFn: (r) => r.customFields[col.key] ?? '',
        header: col.label,
        cell: ({ row }) => {
          const r = row.original;
          const val = r.customFields[col.key];
          const setCustom = (nextVal: string | number | boolean | null) =>
            onUpdateRow(r, {
              customFields: {
                ...(r.customFields ?? {}),
                [col.key]: nextVal,
              },
            });
          if (readOnly) {
            if (col.type === 'boolean') return val ? 'TAK' : 'NIE';
            if (col.type === 'currency') return fmtPln(typeof val === 'number' ? val : Number(val));
            return String(val ?? '—');
          }
          if (col.type === 'boolean') {
            return (
              <input
                type="checkbox"
                checked={Boolean(val)}
                onChange={(e) => setCustom(e.target.checked)}
                className="w-4 h-4 accent-indigo-600 cursor-pointer"
              />
            );
          }
          if (col.type === 'select') {
            return (
              <select
                value={String(val ?? '')}
                onChange={(e) => setCustom(e.target.value || null)}
                className="w-full min-w-[110px] rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
              >
                <option value="">—</option>
                {(col.options ?? []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            );
          }
          if (col.type === 'number' || col.type === 'currency') {
            return (
              <input
                type="number"
                step="0.01"
                value={val === null || val === undefined ? '' : String(val)}
                onChange={(e) => setCustom(e.target.value === '' ? null : Number(e.target.value))}
                className="w-full min-w-[90px] rounded border border-slate-200 bg-white px-1.5 py-1 font-mono text-right text-[11px]"
              />
            );
          }
          return (
            <input
              type={col.type === 'date' ? 'date' : 'text'}
              value={String(val ?? '')}
              onChange={(e) => setCustom(e.target.value || null)}
              className="w-full min-w-[110px] rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
            />
          );
        },
      });
    }

    // Macro computed columns
    for (const cc of macroResult.computedColumns) {
      base.push({
        id: `computed.${cc.columnKey}`,
        accessorFn: (r) => r.computed[cc.columnKey] ?? '',
        header: `fx ${cc.label}`,
        cell: ({ row }) => (
          <div className="font-mono text-right font-bold text-indigo-800 whitespace-nowrap">
            {fmtComputed(row.original.computed[cc.columnKey], cc.format)}
          </div>
        ),
      });
    }

    return base;
  }, [
    customColumns,
    hasCategoryData,
    hasNoteData,
    macroResult.computedColumns,
    onOpenRowQuestion,
    onOpenVirtualSplit,
    onPreviewDocument,
    onPreviewRow,
    onUpdateRow,
    openMenuRowKey,
    readOnly,
    rowMessageCounts,
    searchMode,
    semanticMatchScores,
    sheetBaseMode,
    siteOptions,
  ]);

  const columns = useMemo<LegacyColumnDef<DirectorSheetRow>[]>(() => {
    const order = prefs.columnOrder;
    if (!order || order.length === 0) return rawColumns;
    // If the user has a saved legacy order from before `wzQuantity` was added,
    // place `wzQuantity` right after `quantity` instead of dumping it at the far right.
    const effectiveOrder = [...order];
    if (!effectiveOrder.includes('wzQuantity')) {
      const qtyIdx = effectiveOrder.indexOf('quantity');
      if (qtyIdx !== -1) {
        effectiveOrder.splice(qtyIdx + 1, 0, 'wzQuantity');
      }
    }
    const orderIdx = new Map(effectiveOrder.map((id, i) => [id, i]));
    const actionsCol = rawColumns.find((c) => c.id === 'actions');
    const rest = rawColumns.filter((c) => c.id !== 'actions');
    rest.sort((a, b) => {
      const ia = a.id && orderIdx.has(a.id) ? orderIdx.get(a.id)! : 9999;
      const ib = b.id && orderIdx.has(b.id) ? orderIdx.get(b.id)! : 9999;
      if (ia !== ib) return ia - ib;
      return rawColumns.indexOf(a) - rawColumns.indexOf(b);
    });
    return actionsCol ? [actionsCol, ...rest] : rest;
  }, [rawColumns, prefs.columnOrder]);

  const orderedDataColumnIds = useMemo(
    () => columns.map((c) => c.id).filter((id): id is string => Boolean(id) && id !== 'actions'),
    [columns]
  );

  const moveColumn = (
    colId: string,
    direction: 'first' | 'left' | 'right' | 'last'
  ) => {
    const list = [...orderedDataColumnIds];
    const idx = list.indexOf(colId);
    if (idx === -1) return;
    list.splice(idx, 1);
    if (direction === 'first') list.unshift(colId);
    else if (direction === 'last') list.push(colId);
    else if (direction === 'left') list.splice(Math.max(0, idx - 1), 0, colId);
    else if (direction === 'right') list.splice(Math.min(list.length, idx + 1), 0, colId);
    onPrefsChange({ columnOrder: list });
  };

  const reorderColumnByDrop = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const list = [...orderedDataColumnIds];
    const fromIdx = list.indexOf(sourceId);
    const toIdx = list.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    list.splice(fromIdx, 1);
    list.splice(toIdx, 0, sourceId);
    onPrefsChange({ columnOrder: list });
  };

  const table = useLegacyTable({
    data: filteredRows,
    columns,
    state: {
      sorting,
      columnVisibility,
    },
    onSortingChange: (updater) => {
      setSorting((old) => (typeof updater === 'function' ? updater(old) : updater));
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const totals = useMemo(() => {
    const fvNet = filteredRows.reduce((s, r) => s + r.fvNet, 0);
    const wzNet = filteredRows.reduce((s, r) => s + r.wzNet, 0);
    const diff = Math.round((fvNet - wzNet) * 100) / 100;
    const editedCount = filteredRows.filter((r) => r.isEdited).length;
    return { fvNet, wzNet, diff, editedCount };
  }, [filteredRows]);

  const handleExportExcel = () => {
    const exportRows = filteredRows.map((r) => {
      const obj: Record<string, string | number | boolean | null> = {
        Typ: r.sourceType === 'FV_NO_WZ' ? 'FV bez WZ' : 'FV↔WZ',
        Dostawca: r.supplierName,
        Faktura: r.invoiceNumber,
        Lp: r.invoiceLineLp,
        Pozycja: r.productName,
        'Podpięte WZ': r.wzSummary,
        'Ilość FV': r.quantity,
        'Ilość WZ': r.wzQuantity,
        'J.m.': r.unit,
        'FV netto (zł)': r.fvNet,
        'WZ netto (zł)': r.wzNet,
        'Różnica (zł)': r.diff,
        Kategoria: r.category,
        Budowa: r.virtualSplit?.length
          ? r.virtualSplit.map((s) => `${s.siteName}: ${s.amountNet} zł`).join(' | ')
          : r.effectiveSiteName,
        Notatka: r.directorNote,
      };
      for (const col of customColumns) {
        obj[col.label] = r.customFields[col.key] ?? '';
      }
      for (const cc of macroResult.computedColumns) {
        obj[`fx ${cc.label}`] = r.computed[cc.columnKey] ?? '';
      }
      return obj;
    });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportRows);
    XLSX.utils.book_append_sheet(wb, ws, (activeMacroName || 'Arkusz').slice(0, 30));
    const safeName = (activeMacroName || 'ARKUSZ_DYREKCJI').replace(/[^a-zA-Z0-9_-]/g, '_');
    XLSX.writeFile(wb, `${safeName}.xlsx`);
  };

  // Vertical drag resize handler
  const onStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragStartRef.current = { startY: e.clientY, startH: currentHeightPx };
    const onMove = (ev: PointerEvent) => {
      if (!dragStartRef.current) return;
      const nextH = Math.max(300, Math.min(1400, Math.round(dragStartRef.current.startH + (ev.clientY - dragStartRef.current.startY))));
      setLiveHeight(nextH);
    };
    const onUp = (ev: PointerEvent) => {
      if (!dragStartRef.current) return;
      const finalH = Math.max(300, Math.min(1400, Math.round(dragStartRef.current.startH + (ev.clientY - dragStartRef.current.startY))));
      dragStartRef.current = null;
      setLiveHeight(null);
      onPrefsChange({ sheetHeightPx: finalH });
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleSubmitNewCol = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddCustomColumn || !newColLabel.trim()) return;
    setAddingCol(true);
    try {
      const key = newColLabel
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ł/g, 'l')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 42);
      await onAddCustomColumn({
        key: key || `kol_${Date.now().toString(36)}`,
        label: newColLabel.trim(),
        type: newColType,
        options:
          newColType === 'select'
            ? newColOptions.split(',').map((s) => s.trim()).filter(Boolean)
            : undefined,
        syncToSiteDossier: newColSync,
        defaultVisible: true,
      });
      setNewColLabel('');
      setNewColOptions('');
      setNewColSync(false);
      setShowAddColModal(false);
    } finally {
      setAddingCol(false);
    }
  };

  return (
    <div
      className={
        sheetFullscreen
          ? 'fixed inset-0 z-[70] bg-white flex flex-col'
          : 'bg-white flex flex-col'
      }
    >
      <datalist id="director-cat-list">
        {SUGGESTED_CATEGORIES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      {headerSlot && (
        <div className={sheetFullscreen ? 'relative z-40 shrink-0' : 'relative z-30'}>
          {headerSlot}
        </div>
      )}

      {/* Toolbar */}
      <div className="px-3 py-2 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[210px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            spellCheck={false}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Szukaj (np. tasma, śruba, dostawca, WZ)…"
            className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-28 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {searchMode === 'FUZZY' && (
              <span
                title="Nie znaleziono dokładnego dopasowania — pokazano najbliższe wyniki (Levenshtein)"
                className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-200 text-amber-800 text-[9px] font-bold pointer-events-none whitespace-nowrap"
              >
                ≈ podobnie
              </span>
            )}
            {searchMode === 'SEMANTIC' && (
              <span
                title="Dopasowane kontekstowo przez embeddingi AI (gemini-embedding-2), posortowane od najlepszych"
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-100 border border-indigo-200 text-indigo-800 text-[9px] font-bold pointer-events-none whitespace-nowrap"
              >
                <Sparkles className="w-2.5 h-2.5" />
                AI
              </span>
            )}
            {searchMode === 'NONE_FOUND' && getAuthToken && search.trim().length >= 3 && semanticMatchScores === null && (
              <button
                type="button"
                disabled={semanticLoading}
                onClick={() => void handleSemanticRowSearch(0.48)}
                title="Brak wyników dokładnych i Levenshtein — wyszukaj kontekstowo (embeddingi AI)"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-[9px] font-bold cursor-pointer whitespace-nowrap"
              >
                {semanticLoading ? (
                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                ) : (
                  <Sparkles className="w-2.5 h-2.5" />
                )}
                Szukaj AI
              </button>
            )}
            {search.length > 0 && (
              <button
                type="button"
                aria-label="Wyczyść wyszukiwanie"
                title="Wyczyść wyszukiwanie"
                onClick={() => setSearch('')}
                className="p-0.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/80 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        {semanticError && (
          <span className="text-[10px] text-rose-700 font-semibold">{semanticError}</span>
        )}

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'ALL', label: `Wszystkie (${macroResult.rows.length})` },
              { id: 'DIFFS', label: 'Różnice' },
              { id: 'NO_WZ', label: 'FV bez WZ' },
              { id: 'WITH_MSG', label: 'Z pytaniami' },
              { id: 'EDITED', label: `Zmienione (${totals.editedCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setQuickFilter(f.id)}
              className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                quickFilter === f.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {f.label}
            </button>
          ))}

          {/* Density */}
          {/* Grouping toggle: by invoice vs flat list */}
          <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setGroupByInvoice(true)}
              title="Grupuj wiersze według faktury z paskiem koloru"
              className={`px-2 py-1 cursor-pointer ${
                groupByInvoice ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Po FV
            </button>
            <button
              type="button"
              onClick={() => setGroupByInvoice(false)}
              title="Płaska lista (swobodne sortowanie wszystkich pozycji)"
              className={`px-2 py-1 cursor-pointer border-l border-slate-300 ${
                !groupByInvoice ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Płaska
            </button>
          </div>

          <select
            value={density}
            onChange={(e) =>
              onPrefsChange({ density: e.target.value as DirectorSheetUserPreferences['density'] })
            }
            title="Gęstość wierszy"
            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-700"
          >
            <option value="compact">Kompakt</option>
            <option value="normal">Normalny</option>
            <option value="comfortable">Wygodny</option>
          </select>

          {/* Column visibility */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowColMenu((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[10px] font-bold text-slate-700 cursor-pointer"
            >
              <Columns3 className="w-3 h-3" />
              Kolumny
            </button>
            {showColMenu && (
              <div className="absolute right-0 top-full mt-1 z-50 w-72 rounded-2xl border border-slate-200 bg-white shadow-2xl p-2 text-[11px]">
                <div className="flex items-center justify-between px-1.5 pb-1.5 mb-1 border-b border-slate-100">
                  <span className="font-extrabold text-slate-800 text-[11px]">
                    Kolejność i widoczność kolumn
                  </span>
                  <button
                    type="button"
                    onClick={() => onPrefsChange({ columnOrder: [], hiddenColumns: [] })}
                    title="Przywróć domyślny układ kolumn"
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Resetuj
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-0.5 pr-0.5">
                  {orderedDataColumnIds.map((colId, idx) => {
                    const col = table.getAllLeafColumns().find((c) => c.id === colId);
                    if (!col) return null;
                    const label = String(col.columnDef.header || col.id);
                    return (
                      <div
                        key={col.id}
                        draggable
                        onDragStart={() => setDraggedColId(col.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (draggedColId) reorderColumnByDrop(draggedColId, col.id);
                          setDraggedColId(null);
                        }}
                        onDragEnd={() => setDraggedColId(null)}
                        className={`flex items-center gap-1.5 px-1.5 py-1 rounded-lg hover:bg-slate-50 border border-transparent ${
                          draggedColId === col.id ? 'opacity-50 border-indigo-300 bg-indigo-50/40' : ''
                        }`}
                      >
                        <GripVertical className="w-3 h-3 text-slate-400 cursor-grab shrink-0" />
                        <label className="flex items-center gap-1.5 flex-1 min-w-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!hiddenSet.has(col.id)}
                            onChange={() => toggleColumnVisibility(col.id)}
                          />
                          <span className="truncate font-medium text-slate-700">{label}</span>
                        </label>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveColumn(col.id, 'left')}
                            title="Przesuń wyżej (w lewo w tabeli)"
                            className="p-0.5 rounded hover:bg-slate-200 disabled:opacity-25 text-slate-600 cursor-pointer"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderedDataColumnIds.length - 1}
                            onClick={() => moveColumn(col.id, 'right')}
                            title="Przesuń niżej (w prawo w tabeli)"
                            className="p-0.5 rounded hover:bg-slate-200 disabled:opacity-25 text-slate-600 cursor-pointer"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="pt-1.5 mt-1 border-t border-slate-100 text-[10px] text-slate-400 px-1">
                  Przeciągaj wiersze lub kliknij ⋮ / prawy przycisk na nagłówku kolumny.
                </div>
              </div>
            )}
          </div>

          {!readOnly && onAddCustomColumn && (
            <button
              type="button"
              onClick={() => setShowAddColModal(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[10px] font-bold cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Kolumna
            </button>
          )}

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-900 text-[10px] font-bold cursor-pointer"
          >
            <FileSpreadsheet className="w-3 h-3" />
            .xlsx
          </button>

          <div className="pl-2 ml-0.5 border-l border-slate-300/90 flex items-center">
            <button
              type="button"
              onClick={() => setSheetFullscreen((v) => !v)}
              title={
                sheetFullscreen
                  ? 'Wyjdź z pełnego ekranu arkusza (Esc)'
                  : 'Otwórz sam arkusz na pełnym ekranie'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-[11px] font-extrabold shadow-xs cursor-pointer transition ${
                sheetFullscreen
                  ? 'border-indigo-700 bg-indigo-600 text-white hover:bg-indigo-700'
                  : 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              {sheetFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              {sheetFullscreen ? 'Wyjdź (Esc)' : 'Pełny ekran'}
            </button>
          </div>
        </div>
      </div>

      {macroResult.warnings.length > 0 && (
        <div className="px-3 py-1.5 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-900">
          ⚠ {macroResult.warnings.join(' | ')}
        </div>
      )}

      {/* Scrollable grid wrapper with delicate hover auto-scroll edge strips */}
      <div className={`relative ${sheetFullscreen ? 'flex-1 min-h-0 flex flex-col' : ''}`}>
        {canScrollLeft && (
          <button
            type="button"
            aria-label="Przewiń kolumny w lewo"
            title="Najedź, aby płynnie przesunąć w lewo (lub kliknij)"
            onPointerEnter={() => startAutoScroll('left')}
            onPointerLeave={stopAutoScroll}
            onClick={() => nudgeScroll('left')}
            className="group/edge absolute left-0 top-0 bottom-0 z-30 w-8 flex items-center justify-start pl-1 bg-gradient-to-r from-white/90 via-white/40 to-transparent hover:from-indigo-50/90 hover:via-indigo-50/35 transition-colors cursor-w-resize"
          >
            <span className="h-14 w-4 rounded-full bg-slate-900/15 group-hover/edge:bg-indigo-600 text-slate-600 group-hover/edge:text-white flex items-center justify-center shadow-xs transition-all">
              <ChevronLeft className="w-3 h-3" />
            </span>
          </button>
        )}

        {canScrollRight && (
          <button
            type="button"
            aria-label="Przewiń kolumny w prawo"
            title="Najedź, aby płynnie przesunąć w prawo (lub kliknij)"
            onPointerEnter={() => startAutoScroll('right')}
            onPointerLeave={stopAutoScroll}
            onClick={() => nudgeScroll('right')}
            className="group/edge absolute right-0 top-0 bottom-0 z-30 w-8 flex items-center justify-end pr-1 bg-gradient-to-l from-white/90 via-white/40 to-transparent hover:from-indigo-50/90 hover:via-indigo-50/35 transition-colors cursor-e-resize"
          >
            <span className="h-14 w-4 rounded-full bg-slate-900/15 group-hover/edge:bg-indigo-600 text-slate-600 group-hover/edge:text-white flex items-center justify-center shadow-xs transition-all">
              <ChevronRight className="w-3 h-3" />
            </span>
          </button>
        )}

        {/* Scrollable grid container with persisted height and sticky header */}
        <div
          ref={scrollContainerRef}
          className={`overflow-auto relative ${sheetFullscreen ? 'flex-1 min-h-0' : ''}`}
          style={
            sheetFullscreen
              ? undefined
            : isFullscreen
              ? { height: 'calc(100vh - 250px)', minHeight: 360 }
              : { height: currentHeightPx, maxHeight: 'calc(100vh - 260px)', minHeight: 300 }
        }
      >
        {macroResult.grouped ? (
          <table className="w-full text-left border-separate border-spacing-0 text-[11px]">
            <thead className="sticky top-0 z-20 bg-slate-100 text-[10px] font-extrabold uppercase text-slate-600 shadow-[0_1px_0_0_#cbd5e1]">
              <tr>
                <th className="p-2 w-8 border-b border-r border-slate-200/70" />
                {macroResult.grouped.groupFields.map((gf) => (
                  <th key={gf} className="p-2 border-b border-r border-slate-200/70">{gf}</th>
                ))}
                <th className="p-2 text-right border-b border-r border-slate-200/70">Pozycji</th>
                {macroResult.grouped.aggregations.map((agg) => (
                  <th key={agg.as} className="p-2 text-right border-b border-r border-slate-200/70 last:border-r-0">{agg.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {macroResult.grouped.groups.map((g) => {
                const exp = Boolean(expandedGroups[g.groupKey]);
                return (
                  <React.Fragment key={g.groupKey}>
                    <tr
                      className="bg-indigo-50/40 hover:bg-indigo-50 font-bold cursor-pointer"
                      onClick={() =>
                        setExpandedGroups((p) => ({ ...p, [g.groupKey]: !p[g.groupKey] }))
                      }
                    >
                      <td className="p-2 border-b border-r border-slate-200/70">
                        {exp ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      </td>
                      {macroResult.grouped!.groupFields.map((gf) => (
                        <td key={gf} className="p-2 text-slate-900 border-b border-r border-slate-200/70">{g.groupValues[gf]}</td>
                      ))}
                      <td className="p-2 text-right font-mono border-b border-r border-slate-200/70">{g.rowCount}</td>
                      {macroResult.grouped!.aggregations.map((agg) => (
                        <td key={agg.as} className="p-2 text-right font-mono text-indigo-900 border-b border-r border-slate-200/70 last:border-r-0">
                          {agg.format === 'currency'
                            ? fmtPln(g.aggregations[agg.as])
                            : g.aggregations[agg.as]}
                        </td>
                      ))}
                    </tr>
                    {exp &&
                      g.rows.map((sub) => (
                        <tr
                          key={sub.rowKey}
                          onClick={(onPreviewRow || onPreviewDocument) ? () => handlePreviewRow(sub) : undefined}
                          className={`bg-white text-[10px] text-slate-700 hover:bg-slate-50 ${
                            (onPreviewRow || onPreviewDocument) ? 'cursor-pointer' : ''
                          }`}
                        >
                          <td className="p-1.5 border-b border-r border-slate-200/60" />
                          <td colSpan={macroResult.grouped!.groupFields.length} className="p-1.5 pl-4 border-b border-r border-slate-200/60">
                            {sub.productName} ({sub.invoiceNumber})
                          </td>
                          <td className="p-1.5 text-right font-mono border-b border-r border-slate-200/60">{sub.quantity} {sub.unit}</td>
                          <td colSpan={macroResult.grouped!.aggregations.length} className="p-1.5 text-right font-mono border-b border-slate-200/60">
                            FV: {fmtPln(sub.fvNet)} · WZ: {fmtPln(sub.wzNet)}
                          </td>
                        </tr>
                      ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left border-separate border-spacing-0 text-[11px]">
            <thead className="sticky top-0 z-20 bg-slate-100 text-[10px] font-extrabold uppercase text-slate-600 shadow-[0_1px_0_0_#cbd5e1]">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => {
                    const colId = header.column.id;
                    const canSort = header.column.getCanSort();
                    const isDataCol = colId !== 'actions';
                    const isDragTarget = isDataCol && dragOverColId === colId && draggedColId !== colId;
                    const isNumRight =
                      colId === 'quantity' ||
                      colId === 'wzQuantity' ||
                      colId === 'fvNet' ||
                      colId === 'wzNet' ||
                      colId === 'diff' ||
                      colId.startsWith('computed.');
                    const sepCls =
                      colId === 'quantity'
                        ? 'border-l border-l-slate-300/80'
                        : colId === 'diff'
                          ? 'border-r-slate-300/80'
                          : '';
                    const wzBgCls =
                      colId === 'wzQuantity' || colId === 'wzNet' ? 'bg-slate-200/45' : '';
                    return (
                      <th
                        key={header.id}
                        draggable={isDataCol}
                        onDragStart={
                          isDataCol
                            ? (e) => {
                                setDraggedColId(colId);
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', colId);
                              }
                            : undefined
                        }
                        onDragOver={
                          isDataCol
                            ? (e) => {
                                if (!draggedColId || draggedColId === colId) return;
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                if (dragOverColId !== colId) {
                                  setDragOverColId(colId);
                                }
                              }
                            : undefined
                        }
                        onDrop={
                          isDataCol
                            ? (e) => {
                                e.preventDefault();
                                const src = draggedColId || e.dataTransfer.getData('text/plain');
                                if (src && src !== colId) {
                                  reorderColumnByDrop(src, colId);
                                }
                                setDraggedColId(null);
                                setDragOverColId(null);
                              }
                            : undefined
                        }
                        onDragEnd={() => {
                          setDraggedColId(null);
                          setDragOverColId(null);
                        }}
                        onContextMenu={
                          isDataCol
                            ? (e) => {
                                e.preventDefault();
                                setColContextMenu({
                                  colId,
                                  x: e.clientX,
                                  y: e.clientY,
                                });
                              }
                            : undefined
                        }
                        title={
                          isDataCol
                            ? 'Przeciągnij kolumnę w lewo/prawo · Kliknij, aby sortować · Prawy przycisk lub ⋮: więcej opcji'
                            : undefined
                        }
                        className={`group/th relative ${cellPad} whitespace-nowrap border-b border-r border-slate-200/75 last:border-r-0 ${sepCls} ${wzBgCls} ${
                          isNumRight ? 'text-right' : ''
                        } transition-colors ${
                          isDataCol ? 'cursor-grab active:cursor-grabbing' : ''
                        } ${canSort ? 'select-none hover:bg-slate-200/70' : ''} ${
                          isDragTarget ? 'bg-indigo-100 border-l-2 border-l-indigo-600' : ''
                        }`}
                      >
                        <div className={`inline-flex items-center gap-0.5 ${isNumRight ? 'justify-end' : ''}`}>
                          <span
                            onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                            className={`inline-flex items-center gap-0.5 ${canSort ? 'cursor-pointer' : ''}`}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {canSort && <ArrowUpDown className="w-2.5 h-2.5 opacity-45 shrink-0" />}
                          </span>
                          {isDataCol && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                setColContextMenu({
                                  colId,
                                  x: rect.left,
                                  y: rect.bottom + 4,
                                });
                              }}
                              title="Opcje kolumny (kolejność, ukryj, sortuj)"
                              className="absolute right-0.5 top-1/2 -translate-y-1/2 p-0.5 rounded bg-slate-100/95 shadow-2xs opacity-0 group-hover/th:opacity-100 hover:bg-slate-300/90 text-slate-600 cursor-pointer transition-opacity"
                            >
                              <MoreVertical className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {(() => {
                const allRows = table.getRowModel().rows;
                const colSpan = Math.max(1, table.getVisibleLeafColumns().length);
                const invoiceColorMap = new Map<string, (typeof INVOICE_STRIPE_COLORS)[number]>();
                let nextColorIdx = 0;
                for (const row of allRows) {
                  const key = getInvoiceGroupKey(row.original);
                  if (!invoiceColorMap.has(key)) {
                    invoiceColorMap.set(
                      key,
                      INVOICE_STRIPE_COLORS[nextColorIdx % INVOICE_STRIPE_COLORS.length]
                    );
                    nextColorIdx += 1;
                  }
                }

                const renderDataRow = (row: (typeof allRows)[number], invKey: string) => {
                  const r = row.original;
                  const stripe =
                    invoiceColorMap.get(invKey) ?? INVOICE_STRIPE_COLORS[0];
                  const isHoveredGroup = hoveredInvoiceKey === invKey && invoiceColorMap.size > 1;
                  const rowBg = r.highlightColor
                    ? HIGHLIGHT_CLS[r.highlightColor]
                    : isHoveredGroup
                      ? 'bg-indigo-50/45'
                      : r.isEdited
                        ? 'bg-indigo-50/30'
                        : Math.abs(r.diff) > 0.005
                          ? 'bg-amber-50/25'
                          : 'bg-white';
                  return (
                    <tr
                      key={row.id}
                      onMouseEnter={() => setHoveredInvoiceKey(invKey)}
                      onMouseLeave={() => setHoveredInvoiceKey(null)}
                      className={`${rowBg} hover:bg-slate-50/90`}
                    >
                      {row.getVisibleCells().map((cell, cellIdx) => {
                        const colId = cell.column.id;
                        const sepCls =
                          colId === 'quantity'
                            ? 'border-l border-l-slate-300/80'
                            : colId === 'diff'
                              ? 'border-r-slate-300/80'
                              : '';
                        const wzBgCls =
                          colId === 'wzQuantity' || colId === 'wzNet' ? 'bg-slate-50/55' : '';
                        const stripeCls = cellIdx === 0 ? stripe.bar : '';
                        return (
                          <td
                            key={cell.id}
                            className={`${cellPad} align-middle border-b border-r border-slate-200/65 last:border-r-0 ${stripeCls} ${sepCls} ${wzBgCls}`}
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        );
                      })}
                    </tr>
                  );
                };

                if (!groupByInvoice || allRows.length === 0) {
                  return allRows.map((row) => renderDataRow(row, getInvoiceGroupKey(row.original)));
                }

                const groups: Array<{
                  key: string;
                  rows: typeof allRows;
                  invoiceNumber: string;
                  supplierName: string;
                  wzNumbers: string[];
                  totalNet: number;
                }> = [];
                const groupMap = new Map<string, (typeof groups)[number]>();
                for (const row of allRows) {
                  const r = row.original;
                  const key = getInvoiceGroupKey(r);
                  let g = groupMap.get(key);
                  if (!g) {
                    g = {
                      key,
                      rows: [],
                      invoiceNumber: r.invoiceNumber || 'Bez numeru FV',
                      supplierName: r.supplierName || '',
                      wzNumbers: [],
                      totalNet: 0,
                    };
                    groupMap.set(key, g);
                    groups.push(g);
                  }
                  g.rows.push(row);
                  g.totalNet += Number(r.fvNet ?? 0);
                  for (const wn of r.wzNumbers ?? []) {
                    if (wn && !g.wzNumbers.includes(wn)) g.wzNumbers.push(wn);
                  }
                }

                return groups.map((g) => {
                  const stripe =
                    invoiceColorMap.get(g.key) ?? INVOICE_STRIPE_COLORS[0];
                  const isCollapsed = Boolean(collapsedInvoiceKeys[g.key]);
                  const wzPreview =
                    g.wzNumbers.length > 0
                      ? `${g.wzNumbers.length} WZ: ${g.wzNumbers.slice(0, 3).join(', ')}${g.wzNumbers.length > 3 ? ` +${g.wzNumbers.length - 3}` : ''}`
                      : 'brak WZ';
                  return (
                    <React.Fragment key={`grp_${g.key}`}>
                      <tr
                        onClick={() =>
                          setCollapsedInvoiceKeys((prev) => ({ ...prev, [g.key]: !prev[g.key] }))
                        }
                        onMouseEnter={() => setHoveredInvoiceKey(g.key)}
                        onMouseLeave={() => setHoveredInvoiceKey(null)}
                        className={`${stripe.headerBg} hover:brightness-95 cursor-pointer select-none`}
                      >
                        <td
                          colSpan={colSpan}
                          className={`px-2.5 py-1.5 border-b border-t border-slate-200/90 ${stripe.bar}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              {isCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                              )}
                              <span
                                className={`px-1.5 py-0.5 rounded-md border font-mono font-extrabold text-[10px] ${stripe.pill}`}
                              >
                                {g.invoiceNumber}
                              </span>
                              {g.supplierName && (
                                <span className="font-bold text-slate-800 truncate max-w-[240px]">
                                  {g.supplierName}
                                </span>
                              )}
                              <span className="text-[10px] font-medium text-slate-600 font-mono">
                                {wzPreview}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 font-mono text-[10px]">
                              <span className="text-slate-500">{g.rows.length} poz.</span>
                              <span className="font-black text-slate-900">{fmtPln(g.totalNet)}</span>
                            </div>
                          </div>
                        </td>
                      </tr>
                      {!isCollapsed && g.rows.map((row) => renderDataRow(row, g.key))}
                    </React.Fragment>
                  );
                });
              })()}
              {table.getRowModel().rows.length === 0 && (
                <tr>
                  <td
                    colSpan={Math.max(1, table.getVisibleLeafColumns().length)}
                    className="p-10 text-center text-slate-500 border-b border-slate-200 space-y-2"
                  >
                    {search.trim().length >= 3 && searchMode === 'NONE_FOUND' ? (
                      <div className="space-y-2">
                        <div>
                          Nie znaleziono pozycji dla „<strong>{search.trim()}</strong>” (ani dokładnie, ani z tolerancją literówek).
                        </div>
                        {getAuthToken && semanticMatchScores === null && (
                          <button
                            type="button"
                            disabled={semanticLoading}
                            onClick={() => void handleSemanticRowSearch(0.48)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                          >
                            {semanticLoading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                            {semanticLoading ? 'Szukam kontekstowo…' : 'Spróbuj wyszukać kontekstowo (AI, ≥48%)'}
                          </button>
                        )}
                        {getAuthToken && semanticMatchScores !== null && semanticMinScore > 0.4 && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] text-slate-400">
                              Brak wyników przy progu ≥{Math.round(semanticMinScore * 100)}%.
                            </div>
                            <button
                              type="button"
                              disabled={semanticLoading}
                              onClick={() => void handleSemanticRowSearch(0.38)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-60 text-indigo-800 text-xs font-bold cursor-pointer"
                            >
                              {semanticLoading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="w-3.5 h-3.5" />
                              )}
                              Pokaż też słabsze (≥38%)
                            </button>
                          </div>
                        )}
                        {semanticMatchScores !== null && semanticMinScore <= 0.4 && (
                          <div className="text-[11px] text-slate-400">
                            Wyszukiwanie kontekstowe AI również nie znalazło dopasowań (nawet ≥38%).
                          </div>
                        )}
                      </div>
                    ) : (
                      'Brak pozycji w arkuszu. Przeciągnij dokument z lewego panelu albo kliknij strzałkę „→”.'
                    )}
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot className="sticky bottom-0 z-20 bg-slate-100 font-mono font-extrabold text-slate-900 shadow-[0_-1px_0_0_#cbd5e1]">
              <tr>
                {table.getVisibleLeafColumns().map((col, idx) => {
                  const colId = col.id;
                  const sepCls =
                    colId === 'quantity'
                      ? 'border-l border-l-slate-300/80'
                      : colId === 'diff'
                        ? 'border-r-slate-300/80'
                        : '';
                  const wzBgCls =
                    colId === 'wzQuantity' || colId === 'wzNet' ? 'bg-slate-200/45' : '';
                  const baseCls = `p-2 border-t border-r border-slate-200/75 last:border-r-0 whitespace-nowrap ${sepCls} ${wzBgCls}`;
                  if (colId === 'productName') {
                    return (
                      <td key={colId} className={`${baseCls} font-sans text-[11px] text-slate-700`}>
                        Suma ({filteredRows.length} poz.)
                      </td>
                    );
                  }
                  if (colId === 'fvNet') {
                    return (
                      <td key={colId} className={`${baseCls} text-right`}>
                        {fmtPln(totals.fvNet)}
                      </td>
                    );
                  }
                  if (colId === 'wzNet') {
                    return (
                      <td key={colId} className={`${baseCls} text-right`}>
                        {fmtPln(totals.wzNet)}
                      </td>
                    );
                  }
                  if (colId === 'diff') {
                    return (
                      <td
                        key={colId}
                        className={`${baseCls} text-right ${
                          Math.abs(totals.diff) <= 0.005
                            ? 'text-emerald-700'
                            : totals.diff < 0
                              ? 'text-teal-700'
                              : 'text-rose-700'
                        }`}
                      >
                        {totals.diff > 0 ? '+' : ''}
                        {fmtPln(totals.diff)}
                      </td>
                    );
                  }
                  if (idx === table.getVisibleLeafColumns().length - 1 && totals.editedCount > 0) {
                    return (
                      <td key={colId} className={`${baseCls} font-sans text-[10px] font-semibold text-slate-600`}>
                        Zmienione: {totals.editedCount}
                      </td>
                    );
                  }
                  return <td key={colId} className={baseCls} />;
                })}
              </tr>
            </tfoot>
          </table>
        )}
        </div>
      </div>

      {/* Bottom vertical resize handle */}
      {!effectiveFullscreen && (
        <div
          onPointerDown={onStartResize}
          title="Chwyć i przeciągnij, aby zmienić wysokość arkusza (zapisuje się w Twoich ustawieniach)"
          className="h-3.5 bg-slate-100 hover:bg-indigo-100 border-t border-slate-200 flex items-center justify-center cursor-ns-resize select-none transition"
        >
          <GripHorizontal className="w-4 h-3 text-slate-400" />
        </div>
      )}

      {/* Add custom column modal */}
      {showAddColModal && (
        <div
          className="fixed inset-0 z-[80] bg-slate-900/50 flex items-center justify-center p-3"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddColModal(false);
          }}
        >
          <form
            onSubmit={(e) => void handleSubmitNewCol(e)}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-black text-sm text-slate-900">Dodaj własną kolumnę</h4>
              <button
                type="button"
                onClick={() => setShowAddColModal(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">Nazwa kolumny</label>
              <input
                type="text"
                required
                value={newColLabel}
                onChange={(e) => setNewColLabel(e.target.value)}
                placeholder="np. Refaktura na inwestora"
                className="w-full mt-0.5 rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">Typ danych</label>
              <select
                value={newColType}
                onChange={(e) => setNewColType(e.target.value as DirectorCustomColumnDef['type'])}
                className="w-full mt-0.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              >
                <option value="text">Tekst</option>
                <option value="number">Liczba</option>
                <option value="currency">Kwota (zł)</option>
                <option value="boolean">Tak / Nie (checkbox)</option>
                <option value="select">Lista wyboru</option>
                <option value="date">Data</option>
              </select>
            </div>
            {newColType === 'select' && (
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">
                  Opcje (po przecinku)
                </label>
                <input
                  type="text"
                  value={newColOptions}
                  onChange={(e) => setNewColOptions(e.target.value)}
                  placeholder="Etap 1, Etap 2, Wykończenie"
                  className="w-full mt-0.5 rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </div>
            )}
            <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={newColSync}
                onChange={(e) => setNewColSync(e.target.checked)}
              />
              Synchronizuj wpisane dane z Księgą Budowy (<code>site_dossiers</code>)
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddColModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-bold cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={addingCol || !newColLabel.trim()}
                className="px-4 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white font-bold cursor-pointer"
              >
                {addingCol ? 'Dodaję…' : 'Utwórz kolumnę'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Chrome-style context menu for column headers (right-click or ⋮) */}
      {colContextMenu && (() => {
        const targetCol = table.getAllLeafColumns().find((c) => c.id === colContextMenu.colId);
        if (!targetCol) return null;
        const colIdx = orderedDataColumnIds.indexOf(colContextMenu.colId);
        const isFirst = colIdx <= 0;
        const isLast = colIdx === -1 || colIdx >= orderedDataColumnIds.length - 1;
        const headerLabel = String(targetCol.columnDef.header || targetCol.id);
        const leftPos = typeof window !== 'undefined' ? Math.min(colContextMenu.x, window.innerWidth - 245) : colContextMenu.x;
        const topPos = typeof window !== 'undefined' ? Math.min(colContextMenu.y, window.innerHeight - 310) : colContextMenu.y;

        return (
          <div
            role="menu"
            onMouseDown={(e) => e.stopPropagation()}
            style={{ left: Math.max(8, leftPos), top: Math.max(8, topPos) }}
            className="fixed z-[85] w-60 rounded-2xl border border-slate-200/90 bg-white py-1.5 shadow-[0_12px_32px_-4px_rgba(15,23,42,0.18),0_4px_12px_-2px_rgba(15,23,42,0.08)] text-[12px] text-slate-700"
          >
            <div className="px-3 py-1.5 border-b border-slate-100 text-[10px] font-extrabold uppercase tracking-wide text-slate-400 truncate">
              Kolumna: {headerLabel}
            </div>
            <button
              type="button"
              disabled={isFirst}
              onClick={() => {
                moveColumn(colContextMenu.colId, 'first');
                setColContextMenu(null);
              }}
              className="w-[calc(100%-12px)] mx-1.5 mt-1 px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-slate-100 disabled:opacity-35 cursor-pointer text-left"
            >
              <ChevronsLeft className="w-3.5 h-3.5 text-slate-500" />
              Przesuń na początek (1.)
            </button>
            <button
              type="button"
              disabled={isFirst}
              onClick={() => {
                moveColumn(colContextMenu.colId, 'left');
                setColContextMenu(null);
              }}
              className="w-[calc(100%-12px)] mx-1.5 px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-slate-100 disabled:opacity-35 cursor-pointer text-left"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
              Przesuń w lewo
            </button>
            <button
              type="button"
              disabled={isLast}
              onClick={() => {
                moveColumn(colContextMenu.colId, 'right');
                setColContextMenu(null);
              }}
              className="w-[calc(100%-12px)] mx-1.5 px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-slate-100 disabled:opacity-35 cursor-pointer text-left"
            >
              <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
              Przesuń w prawo
            </button>
            <button
              type="button"
              disabled={isLast}
              onClick={() => {
                moveColumn(colContextMenu.colId, 'last');
                setColContextMenu(null);
              }}
              className="w-[calc(100%-12px)] mx-1.5 px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-slate-100 disabled:opacity-35 cursor-pointer text-left"
            >
              <ChevronsRight className="w-3.5 h-3.5 text-slate-500" />
              Przesuń na koniec
            </button>
            <div className="my-1 border-t border-slate-100" />
            {targetCol.getCanSort() && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSorting([{ id: colContextMenu.colId, desc: false }]);
                    setColContextMenu(null);
                  }}
                  className="w-[calc(100%-12px)] mx-1.5 px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-slate-100 cursor-pointer text-left"
                >
                  <ArrowUp className="w-3.5 h-3.5 text-slate-500" />
                  Sortuj rosnąco
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSorting([{ id: colContextMenu.colId, desc: true }]);
                    setColContextMenu(null);
                  }}
                  className="w-[calc(100%-12px)] mx-1.5 px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-slate-100 cursor-pointer text-left"
                >
                  <ArrowDown className="w-3.5 h-3.5 text-slate-500" />
                  Sortuj malejąco
                </button>
                <div className="my-1 border-t border-slate-100" />
              </>
            )}
            <button
              type="button"
              onClick={() => {
                toggleColumnVisibility(colContextMenu.colId);
                setColContextMenu(null);
              }}
              className="w-[calc(100%-12px)] mx-1.5 px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-rose-50 text-rose-700 cursor-pointer text-left"
            >
              <EyeOff className="w-3.5 h-3.5" />
              Ukryj tę kolumnę
            </button>
            <button
              type="button"
              onClick={() => {
                setColContextMenu(null);
                setShowColMenu(true);
              }}
              className="w-[calc(100%-12px)] mx-1.5 px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-indigo-50 text-indigo-700 font-semibold cursor-pointer text-left"
            >
              <Columns3 className="w-3.5 h-3.5" />
              Kolejność wszystkich kolumn…
            </button>
          </div>
        );
      })()}
    </div>
  );
}
