'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GripHorizontal,
  GripVertical,
  MessageSquare,
  MoreHorizontal,
  MoreVertical,
  Plus,
  RotateCcw,
  Search,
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
  onAddCustomColumn?: (col: Partial<DirectorCustomColumnDef>) => Promise<void>;
  rowMessageCounts?: Record<string, number>;
  readOnly?: boolean;
  isFullscreen?: boolean;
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

const HIGHLIGHT_CLS: Record<string, string> = {
  amber: 'bg-amber-100/70',
  rose: 'bg-rose-100/70',
  emerald: 'bg-emerald-100/60',
  indigo: 'bg-indigo-100/60',
};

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
  onAddCustomColumn,
  rowMessageCounts = {},
  readOnly = false,
  isFullscreen = false,
}: DirectorSpreadsheetGridProps) {
  const [search, setSearch] = useState('');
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
  const [showAddColModal, setShowAddColModal] = useState(false);
  const [newColLabel, setNewColLabel] = useState('');
  const [newColType, setNewColType] = useState<DirectorCustomColumnDef['type']>('text');
  const [newColOptions, setNewColOptions] = useState('');
  const [newColSync, setNewColSync] = useState(false);
  const [addingCol, setAddingCol] = useState(false);
  const [liveHeight, setLiveHeight] = useState<number | null>(null);

  const dragStartRef = useRef<{ startY: number; startH: number } | null>(null);

  const currentHeightPx = liveHeight ?? prefs.sheetHeightPx ?? 520;
  const density = prefs.density ?? 'normal';
  const cellPad = density === 'compact' ? 'px-1.5 py-1' : density === 'comfortable' ? 'px-2.5 py-2.5' : 'px-2 py-1.5';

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

  // Apply quick UI search & pill filters
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return macroResult.rows.filter((r) => {
      if (quickFilter === 'DIFFS' && Math.abs(r.diff) <= 0.005) return false;
      if (quickFilter === 'NO_WZ' && r.sourceType !== 'FV_NO_WZ') return false;
      if (quickFilter === 'EDITED' && !r.isEdited) return false;
      const msgKey = `${r.sourceId}::${r.lineId}`;
      if (quickFilter === 'WITH_MSG' && !rowMessageCounts[msgKey] && !rowMessageCounts[r.lineId]) return false;
      if (q) {
        const hay = `${r.productName} ${r.invoiceNumber} ${r.supplierName} ${r.wzSummary} ${r.category} ${r.effectiveSiteName} ${r.directorNote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [macroResult.rows, search, quickFilter, rowMessageCounts]);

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
              {onPreviewDocument && (r.sourceId || r.documentId) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPreviewDocument(r.sourceType === 'FV_WZ' ? r.sourceId : (r.documentId || r.sourceId));
                  }}
                  title="Podgląd skanu FV ↔ WZ"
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
                  {onPreviewDocument && (r.sourceId || r.documentId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuRowKey(null);
                        onPreviewDocument(r.sourceType === 'FV_WZ' ? r.sourceId : (r.documentId || r.sourceId));
                      }}
                      className="w-full text-left px-2.5 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-500" />
                      Podgląd skanu dokumentu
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
        cell: ({ row }) =>
          row.original.sourceType === 'FV_NO_WZ' ? (
            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[9px] font-bold whitespace-nowrap">
              FV bez WZ
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[9px] font-bold whitespace-nowrap">
              FV↔WZ ({row.original.wzCount})
            </span>
          ),
      },
      {
        id: 'supplierName',
        accessorKey: 'supplierName',
        header: 'Dostawca',
        cell: ({ row }) => (
          <div className="max-w-[140px] truncate text-[10px] font-semibold text-slate-700" title={row.original.supplierName}>
            {row.original.supplierName}
          </div>
        ),
      },
      {
        id: 'productName',
        accessorKey: 'productName',
        header: 'Pozycja / FV',
        cell: ({ row }) => (
          <div className="min-w-[180px]">
            <div className="font-bold text-slate-900 leading-tight">{row.original.productName}</div>
            <div className="text-[10px] font-mono text-slate-500">
              {row.original.invoiceNumber} · Lp {row.original.invoiceLineLp}
            </div>
          </div>
        ),
      },
      {
        id: 'wzSummary',
        accessorKey: 'wzSummary',
        header: 'Podpięte WZ',
        cell: ({ row }) => {
          const r = row.original;
          if (!r.wzSummary) {
            return <div className="max-w-[150px] text-[10px] font-mono text-slate-400">—</div>;
          }
          if (onPreviewDocument) {
            return (
              <button
                type="button"
                onClick={() => onPreviewDocument(r.sourceType === 'FV_WZ' ? r.sourceId : (r.documentId || r.sourceId))}
                title={`${r.wzSummary} — kliknij, aby otworzyć podgląd FV ↔ WZ`}
                className="max-w-[150px] text-left text-[10px] font-mono text-indigo-700 hover:text-indigo-900 hover:underline truncate cursor-pointer"
              >
                {r.wzSummary}
              </button>
            );
          }
          return (
            <div className="max-w-[150px] text-[10px] font-mono text-blue-900 truncate" title={r.wzSummary}>
              {r.wzSummary}
            </div>
          );
        },
      },
      {
        id: 'quantity',
        accessorKey: 'quantity',
        header: 'Ilość',
        cell: ({ row }) => (
          <div className="text-right font-mono whitespace-nowrap">
            {row.original.quantity} {row.original.unit}
          </div>
        ),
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
        header: 'WZ netto',
        cell: ({ row }) => (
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
        id: 'category',
        accessorKey: 'category',
        header: 'Kategoria',
        cell: ({ row }) =>
          readOnly ? (
            <span className="text-[11px] text-slate-700">{row.original.category || '—'}</span>
          ) : (
            <input
              type="text"
              list="director-cat-list"
              value={row.original.category}
              onChange={(e) => onUpdateRow(row.original, { category: e.target.value })}
              placeholder="Wybierz / wpisz…"
              className="w-full min-w-[140px] rounded border border-slate-200 focus:border-indigo-500 bg-white px-2 py-1 text-[11px] focus:outline-none"
            />
          ),
      },
      {
        id: 'effectiveSiteName',
        accessorKey: 'effectiveSiteName',
        header: 'Budowa (wirtualnie)',
        cell: ({ row }) => {
          const r = row.original;
          const hasSplit = Boolean(r.virtualSplit && r.virtualSplit.length > 0);
          if (hasSplit) {
            return (
              <button
                type="button"
                onClick={() => !readOnly && onOpenVirtualSplit(r)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-100 border border-amber-300 text-amber-950 font-bold text-[10px] cursor-pointer whitespace-nowrap"
              >
                <Split className="w-3 h-3" />
                Podzielone ({r.virtualSplit!.length})
              </button>
            );
          }
          if (readOnly) {
            return <span className="text-[11px] text-slate-700">{r.effectiveSiteName}</span>;
          }
          return (
            <select
              value={r.effectiveSiteName}
              onChange={(e) =>
                onUpdateRow(r, { reassignedSiteName: e.target.value })
              }
              className="w-full min-w-[145px] rounded border border-slate-200 focus:border-indigo-500 bg-white px-1.5 py-1 text-[11px] focus:outline-none"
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
            <span className="text-[11px] text-slate-600">{row.original.directorNote || '—'}</span>
          ) : (
            <input
              type="text"
              value={row.original.directorNote}
              onChange={(e) => onUpdateRow(row.original, { directorNote: e.target.value })}
              placeholder="Notatka…"
              className="w-full min-w-[140px] rounded border border-slate-200 focus:border-indigo-500 bg-white px-2 py-1 text-[11px] focus:outline-none"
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
    macroResult.computedColumns,
    onOpenRowQuestion,
    onOpenVirtualSplit,
    onPreviewDocument,
    onUpdateRow,
    openMenuRowKey,
    readOnly,
    rowMessageCounts,
    siteOptions,
  ]);

  const columns = useMemo<LegacyColumnDef<DirectorSheetRow>[]>(() => {
    const order = prefs.columnOrder;
    if (!order || order.length === 0) return rawColumns;
    const orderIdx = new Map(order.map((id, i) => [id, i]));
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
        'Ilość': r.quantity,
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
    <div className="bg-white flex flex-col">
      <datalist id="director-cat-list">
        {SUGGESTED_CATEGORIES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      {/* Toolbar */}
      <div className="px-3 py-2 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Szukaj pozycji, dostawcy, WZ, kategorii…"
            className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>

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
        </div>
      </div>

      {macroResult.warnings.length > 0 && (
        <div className="px-3 py-1.5 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-900">
          ⚠ {macroResult.warnings.join(' | ')}
        </div>
      )}

      {/* Scrollable grid container with persisted height */}
      <div
        className="overflow-auto relative"
        style={isFullscreen ? { height: 'calc(100vh - 260px)', minHeight: 360 } : { height: currentHeightPx }}
      >
        {macroResult.grouped ? (
          <table className="w-full text-left border-collapse text-[11px]">
            <thead className="sticky top-0 z-10 bg-slate-100 text-[10px] font-extrabold uppercase text-slate-600 border-b border-slate-300">
              <tr>
                <th className="p-2 w-8" />
                {macroResult.grouped.groupFields.map((gf) => (
                  <th key={gf} className="p-2">{gf}</th>
                ))}
                <th className="p-2 text-right">Pozycji</th>
                {macroResult.grouped.aggregations.map((agg) => (
                  <th key={agg.as} className="p-2 text-right">{agg.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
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
                      <td className="p-2">
                        {exp ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      </td>
                      {macroResult.grouped!.groupFields.map((gf) => (
                        <td key={gf} className="p-2 text-slate-900">{g.groupValues[gf]}</td>
                      ))}
                      <td className="p-2 text-right font-mono">{g.rowCount}</td>
                      {macroResult.grouped!.aggregations.map((agg) => (
                        <td key={agg.as} className="p-2 text-right font-mono text-indigo-900">
                          {agg.format === 'currency'
                            ? fmtPln(g.aggregations[agg.as])
                            : g.aggregations[agg.as]}
                        </td>
                      ))}
                    </tr>
                    {exp &&
                      g.rows.map((sub) => (
                        <tr key={sub.rowKey} className="bg-white text-[10px] text-slate-700">
                          <td className="p-1.5" />
                          <td colSpan={macroResult.grouped!.groupFields.length} className="p-1.5 pl-4">
                            {sub.productName} ({sub.invoiceNumber})
                          </td>
                          <td className="p-1.5 text-right font-mono">{sub.quantity} {sub.unit}</td>
                          <td colSpan={macroResult.grouped!.aggregations.length} className="p-1.5 text-right font-mono">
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
          <table className="w-full text-left border-collapse text-[11px]">
            <thead className="sticky top-0 z-10 bg-slate-100 text-[10px] font-extrabold uppercase text-slate-600 border-b border-slate-300">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const isDataCol = header.column.id !== 'actions';
                    const isDragTarget = isDataCol && dragOverColId === header.column.id && draggedColId !== header.column.id;
                    return (
                      <th
                        key={header.id}
                        draggable={isDataCol}
                        onDragStart={
                          isDataCol
                            ? (e) => {
                                setDraggedColId(header.column.id);
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', header.column.id);
                              }
                            : undefined
                        }
                        onDragOver={
                          isDataCol
                            ? (e) => {
                                if (!draggedColId || draggedColId === header.column.id) return;
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                if (dragOverColId !== header.column.id) {
                                  setDragOverColId(header.column.id);
                                }
                              }
                            : undefined
                        }
                        onDrop={
                          isDataCol
                            ? (e) => {
                                e.preventDefault();
                                const src = draggedColId || e.dataTransfer.getData('text/plain');
                                if (src && src !== header.column.id) {
                                  reorderColumnByDrop(src, header.column.id);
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
                                  colId: header.column.id,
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
                        className={`group/th ${cellPad} whitespace-nowrap transition-colors ${
                          isDataCol ? 'cursor-grab active:cursor-grabbing' : ''
                        } ${canSort ? 'select-none hover:bg-slate-200/70' : ''} ${
                          isDragTarget ? 'bg-indigo-100 border-l-2 border-l-indigo-600' : ''
                        }`}
                      >
                        <div className="inline-flex items-center gap-1">
                          <span
                            onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                            className={`inline-flex items-center gap-1 ${canSort ? 'cursor-pointer' : ''}`}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {canSort && <ArrowUpDown className="w-2.5 h-2.5 opacity-60" />}
                          </span>
                          {isDataCol && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                setColContextMenu({
                                  colId: header.column.id,
                                  x: rect.left,
                                  y: rect.bottom + 4,
                                });
                              }}
                              title="Opcje kolumny (kolejność, ukryj, sortuj)"
                              className="p-0.5 rounded opacity-45 group-hover/th:opacity-100 hover:bg-slate-300/70 text-slate-600 cursor-pointer transition-opacity"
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
            <tbody className="divide-y divide-slate-200">
              {table.getRowModel().rows.map((row) => {
                const r = row.original;
                const rowBg = r.highlightColor
                  ? HIGHLIGHT_CLS[r.highlightColor]
                  : r.isEdited
                    ? 'bg-indigo-50/35'
                    : Math.abs(r.diff) > 0.005
                      ? 'bg-amber-50/30'
                      : 'bg-white';
                return (
                  <tr key={row.id} className={`${rowBg} hover:bg-slate-50`}>
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className={`${cellPad} align-middle`}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                );
              })}
              {table.getRowModel().rows.length === 0 && (
                <tr>
                  <td
                    colSpan={Math.max(1, table.getVisibleLeafColumns().length)}
                    className="p-10 text-center text-slate-500"
                  >
                    Brak pozycji w arkuszu. Przeciągnij dokument z lewego panelu albo kliknij strzałkę „→”.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot className="sticky bottom-0 z-10 bg-slate-100 border-t-2 border-slate-300 font-mono font-extrabold text-slate-900">
              <tr>
                <td colSpan={6} className="p-2 font-sans text-right text-[11px]">
                  Suma widocznych ({filteredRows.length} poz.):
                </td>
                <td className="p-2 text-right whitespace-nowrap">{fmtPln(totals.fvNet)}</td>
                <td className="p-2 text-right whitespace-nowrap">{fmtPln(totals.wzNet)}</td>
                <td className="p-2 text-right whitespace-nowrap">
                  {totals.diff > 0 ? '+' : ''}
                  {fmtPln(totals.diff)}
                </td>
                <td
                  colSpan={Math.max(1, table.getVisibleLeafColumns().length - 9)}
                  className="p-2 font-sans text-[10px] font-semibold text-slate-600"
                >
                  Zmienione: {totals.editedCount}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {/* Bottom vertical resize handle */}
      {!isFullscreen && (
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
