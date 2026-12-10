'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { KSeFMatchResult, ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import {
  buildInvoiceConstellationModel,
  computeConstellationGeometry,
  DEFAULT_ORBIT_PAGE_SIZE,
  paginateConstellationNodes,
  type ConstellationDriverNoteInput,
  type ConstellationDrillTarget,
  type ConstellationLevelKind,
  type ConstellationNodeData,
  type SiteConstellationMode,
  type SiteGroupingMode,
  type UnifiedConstellationModel,
} from '@/lib/biuro/invoice-constellation';

export interface ConstellationBreadcrumb {
  label: string;
  kind: ConstellationLevelKind;
  onClick: () => void;
}

interface InvoiceConstellationGraphProps {
  model?: UnifiedConstellationModel;
  invoice?: KSeFMatchResult & { id?: string };
  deliveries?: ReconciledDelivery[];
  driverNotes?: ConstellationDriverNoteInput[];
  siteExpenses?: SiteExpenseRecord[];
  closedMonths?: string[];
  breadcrumbs?: ConstellationBreadcrumb[];
  onDrillDown?: (target: ConstellationDrillTarget) => void;
  onBack?: () => void;
  onOpenCurrentCenterModal?: () => void;
  openCurrentCenterLabel?: string;
  onOpenInvoiceDetails?: (invoice: KSeFMatchResult & { id?: string }) => void;
  onOpenWz?: (reconciliationId: string, wzNumber?: string) => void;
  onSearchMissingWz?: (invoice: KSeFMatchResult & { id?: string }) => void;
  siteMode?: SiteConstellationMode;
  onChangeSiteMode?: (mode: SiteConstellationMode) => void;
  groupingMode?: SiteGroupingMode;
  onChangeGroupingMode?: (mode: SiteGroupingMode) => void;
  headerExtraControls?: React.ReactNode;
  pageSize?: number;
}

type SelectionTarget =
  | { type: 'CENTER' }
  | { type: 'NODE'; nodeId: string };

type DrawerFilter = 'ALL' | 'PROBLEMS' | 'NO_NOTE';

function formatPln(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;
}

function getNodeVisualTheme(node: ConstellationNodeData, selected: boolean) {
  // Priorytet 1: Alerty i błędy zawsze wyraźnie czerwone lub bursztynowe
  if (node.statusTone === 'danger') {
    return {
      card: selected
        ? 'border-rose-400 bg-[#2d0a16] ring-2 ring-rose-400/80'
        : 'border-rose-500 bg-[#230912] hover:border-rose-400',
      badge: 'bg-rose-500/25 text-rose-200 border-rose-400/60',
      topTag: 'text-rose-300',
      stroke: '#f43f5e',
      glow: 'rgba(244, 63, 94, 0.45)',
    };
  }

  if (node.statusTone === 'warning') {
    return {
      card: selected
        ? 'border-amber-400 bg-[#291b06] ring-2 ring-amber-400/70'
        : 'border-amber-500/80 bg-[#1a150c] hover:border-amber-400',
      badge: 'bg-amber-500/20 text-amber-300 border-amber-500/50',
      topTag: 'text-amber-300',
      stroke: '#f59e0b',
      glow: 'rgba(245, 158, 11, 0.32)',
    };
  }

  // Priorytet 2: Wyraźne rozróżnienie kolorystyczne wg TYPU dokumentu (FV ≠ WZ ≠ Meldunek ≠ Paragon)
  if (node.kind === 'WZ') {
    return {
      card: selected
        ? 'border-cyan-300 bg-[#072630] ring-2 ring-cyan-400/75'
        : 'border-cyan-500/80 bg-[#081b24] hover:border-cyan-300',
      badge: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/45',
      topTag: 'text-cyan-300',
      stroke: '#22d3ee',
      glow: 'rgba(34, 211, 238, 0.32)',
    };
  }

  if (node.kind === 'DRIVER_NOTE') {
    return {
      card: selected
        ? 'border-violet-300 bg-[#1f1238] ring-2 ring-violet-400/75'
        : 'border-violet-500/80 bg-[#150e28] hover:border-violet-300',
      badge: 'bg-violet-500/25 text-violet-200 border-violet-400/45',
      topTag: 'text-violet-300',
      stroke: '#a78bfa',
      glow: 'rgba(167, 139, 250, 0.34)',
    };
  }

  if (node.kind === 'REPAIR_EXPENSE') {
    return {
      card: selected
        ? 'border-sky-300 bg-[#0b2338] ring-2 ring-sky-400/70'
        : 'border-sky-500/75 bg-[#0c1a2c] hover:border-sky-300',
      badge: 'bg-sky-500/20 text-sky-200 border-sky-400/45',
      topTag: 'text-sky-300',
      stroke: '#38bdf8',
      glow: 'rgba(56, 189, 248, 0.3)',
    };
  }

  if (node.kind === 'RECEIPT') {
    return {
      card: selected
        ? 'border-teal-300 bg-[#082623] ring-2 ring-teal-400/70'
        : 'border-teal-500/75 bg-[#0a1d1c] hover:border-teal-300',
      badge: 'bg-teal-500/20 text-teal-200 border-teal-400/45',
      topTag: 'text-teal-300',
      stroke: '#2dd4bf',
      glow: 'rgba(45, 212, 191, 0.3)',
    };
  }

  if (node.kind === 'INVOICE' && node.statusTone === 'info') {
    return {
      card: selected
        ? 'border-indigo-300 bg-[#111938] ring-2 ring-indigo-400/70'
        : 'border-indigo-400/80 bg-[#0e152b] hover:border-indigo-300',
      badge: 'bg-indigo-500/25 text-indigo-200 border-indigo-400/45',
      topTag: 'text-indigo-300',
      stroke: '#818cf8',
      glow: 'rgba(129, 140, 248, 0.32)',
    };
  }

  if (node.statusTone === 'ok') {
    return {
      card: selected
        ? 'border-emerald-300 bg-[#08261e] ring-2 ring-emerald-400/70'
        : 'border-emerald-500/80 bg-[#0b1b18] hover:border-emerald-300',
      badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/45',
      topTag: 'text-emerald-300',
      stroke: '#10b981',
      glow: 'rgba(16, 185, 129, 0.3)',
    };
  }

  return {
    card: selected
      ? 'border-sky-400 bg-[#082032] ring-2 ring-sky-400/70'
      : 'border-sky-500/75 bg-[#0d192b] hover:border-sky-400',
    badge: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    topTag: 'text-sky-300',
    stroke: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.3)',
  };
}

function getNodeTypeLabel(node: ConstellationNodeData): string {
  switch (node.kind) {
    case 'INVOICE':
      return 'FAKTURA KSeF';
    case 'WZ':
      return 'DOKUMENT WZ';
    case 'DRIVER_NOTE':
      return 'MELDUNEK Z PLACU';
    case 'RECEIPT':
      return 'PARAGON';
    case 'REPAIR_EXPENSE':
      return 'NAPRAWA W DOK.';
    case 'MISSING_ITEMS':
      return 'BRAK POKRYCIA';
    case 'PRICE_ALERT':
      return 'ALERT CENY';
    case 'CLUSTER':
      return node.clusterKind === 'VENDOR' ? 'DOSTAWCA' : 'GRUPA';
    default:
      return '';
  }
}

function getKindIcon(kind: ConstellationNodeData['kind'], clusterKind?: ConstellationNodeData['clusterKind']): string {
  if (kind === 'CLUSTER') {
    if (clusterKind === 'PROBLEMS') return '🚨';
    if (clusterKind === 'VENDOR') return '🏢';
    if (clusterKind === 'LOOSE_WZ') return '📦';
    if (clusterKind === 'RECEIPTS') return '📄';
    if (clusterKind === 'DRIVER_NOTES') return '🎙️';
    if (clusterKind === 'DIRECT_KSEF') return '⚡';
    if (clusterKind === 'SUBCONTRACTORS') return '👷';
    return '🧾';
  }
  switch (kind) {
    case 'INVOICE':
      return '🧾';
    case 'WZ':
      return '📦';
    case 'RECEIPT':
      return '📄';
    case 'MISSING_ITEMS':
      return '🚨';
    case 'PRICE_ALERT':
      return '⚠️';
    case 'DRIVER_NOTE':
      return '🎙️';
    case 'REPAIR_EXPENSE':
      return '🔧';
    default:
      return '○';
  }
}

function getCenterIcon(kind: ConstellationLevelKind): string {
  if (kind === 'SITE') return '🏗️';
  if (kind === 'CLUSTER') return '🗂️';
  if (kind === 'WZ') return '📦';
  return '🧾';
}

export default function InvoiceConstellationGraph({
  model: explicitModel,
  invoice,
  deliveries,
  driverNotes,
  siteExpenses,
  closedMonths,
  breadcrumbs,
  onDrillDown,
  onBack,
  onOpenCurrentCenterModal,
  openCurrentCenterLabel,
  onOpenInvoiceDetails,
  onOpenWz,
  onSearchMissingWz,
  siteMode,
  onChangeSiteMode,
  groupingMode,
  onChangeGroupingMode,
  headerExtraControls,
  pageSize = DEFAULT_ORBIT_PAGE_SIZE,
}: InvoiceConstellationGraphProps) {
  const [viewDimension, setViewDimension] = useState<'3D' | '2D'>('3D');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selection, setSelection] = useState<SelectionTarget>({ type: 'CENTER' });
  const [orbitPage, setOrbitPage] = useState<number>(1);
  const [drawerSearch, setDrawerSearch] = useState<string>('');
  const [drawerFilter, setDrawerFilter] = useState<DrawerFilter>('ALL');
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const model = useMemo<UnifiedConstellationModel>(() => {
    if (explicitModel) return explicitModel;
    if (invoice) {
      return buildInvoiceConstellationModel(invoice, {
        deliveries,
        driverNotes,
        siteExpenses,
        closedMonths,
      });
    }
    return {
      center: {
        kind: 'SITE',
        superTitle: 'Brak danych',
        title: 'Wybierz element',
        subtitle: '',
        metaLine: '',
        badgeText: '0',
        primaryMetricLabel: 'Dokumenty',
        primaryMetricValue: '0',
        secondaryMetricLabel: 'Kwota',
        secondaryMetricValue: '0,00 zł',
        drawerSummaryLeftLabel: 'Łącznie',
        drawerSummaryLeftValue: '0,00 zł',
        drawerSummaryRightLabel: 'Uwagi',
        drawerSummaryRightValue: '0',
        rowsHeading: 'Pozycje (0)',
        coveragePct: 100,
        hasDiscrepancy: false,
        discrepancyReasons: [],
        allRows: [],
      },
      nodes: [],
    };
  }, [explicitModel, invoice, deliveries, driverNotes, siteExpenses, closedMonths]);

  const centerKey = `${model.center.kind}:${model.center.title}:${model.center.billingMonth || 'ALL'}:${groupingMode || ''}:${siteMode || ''}`;

  // Reset UI selection and pagination whenever the level/context changes
  useEffect(() => {
    setSelection({ type: 'CENTER' });
    setHoveredNodeId(null);
    setOrbitPage(1);
    setDrawerSearch('');
    setDrawerFilter('ALL');
  }, [centerKey]);

  const pageResult = useMemo(
    () => paginateConstellationNodes(model.nodes, orbitPage, pageSize),
    [model.nodes, orbitPage, pageSize]
  );

  const geometry = useMemo(
    () => computeConstellationGeometry(pageResult.pageNodes, { centerKind: model.center.kind }),
    [pageResult.pageNodes, model.center.kind]
  );

  const isDense = pageResult.pageNodes.length > 8;

  // Center the horizontal scroll on narrow mobile viewports when level/geometry changes
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (el.scrollWidth > el.clientWidth) {
      el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) / 2);
    }
  }, [centerKey, geometry.width, pageResult.page]);

  const selectedNode = useMemo(() => {
    if (selection.type !== 'NODE') return null;
    return model.nodes.find(n => n.id === selection.nodeId) || null;
  }, [model.nodes, selection]);

  const activeNode = useMemo(() => {
    if (hoveredNodeId) {
      return model.nodes.find(n => n.id === hoveredNodeId) || selectedNode;
    }
    return selectedNode;
  }, [hoveredNodeId, model.nodes, selectedNode]);

  const filteredCenterRows = useMemo(() => {
    const q = drawerSearch.trim().toLowerCase();
    return model.center.allRows.filter(row => {
      if (drawerFilter === 'PROBLEMS' && !row.isProblem) return false;
      if (drawerFilter === 'NO_NOTE' && row.hasDriverNote !== false) return false;
      if (q) {
        const hay = `${row.name} ${row.sublabel} ${row.rightBadge} ${row.vendorName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [model.center.allRows, drawerSearch, drawerFilter]);

  const focusNodeFromRow = (nodeId: string | undefined) => {
    if (!nodeId) return;
    const idx = model.nodes.findIndex(n => n.id === nodeId);
    if (idx === -1) return;
    const targetPage = Math.floor(idx / Math.max(1, Math.min(12, pageSize))) + 1;
    setOrbitPage(targetPage);
    setSelection({ type: 'NODE', nodeId });
  };

  const { center } = model;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* Pasek narzędzi + ścieżka powrotu (Breadcrumbs) */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {onBack && breadcrumbs && breadcrumbs.length > 1 && (
            <button
              type="button"
              onClick={onBack}
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer transition"
            >
              ← Wróć
            </button>
          )}

          {breadcrumbs && breadcrumbs.length > 0 ? (
            <nav aria-label="Ścieżka powiązań" className="flex flex-wrap items-center gap-1 text-xs">
              {breadcrumbs.map((bc, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={`${bc.kind}-${bc.label}-${idx}`}>
                    {idx > 0 && <span className="text-slate-400 font-bold">›</span>}
                    <button
                      type="button"
                      disabled={isLast}
                      onClick={bc.onClick}
                      className={`px-2 py-0.5 rounded-md font-bold transition ${
                        isLast
                          ? 'bg-slate-900 text-white cursor-default'
                          : 'text-blue-700 hover:bg-blue-50 cursor-pointer'
                      }`}
                    >
                      {getCenterIcon(bc.kind)} {bc.label}
                    </button>
                  </React.Fragment>
                );
              })}
            </nav>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-slate-500">
                Mapa powiązań
              </span>
              <span className="font-mono text-sm font-black text-slate-900">
                {center.title}
              </span>
            </div>
          )}

          {center.isClosedMonth && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-800 text-slate-100 border border-slate-700">
              <span>🔒</span>
              <span>Miesiąc zamknięty</span>
            </span>
          )}

          {(center.postCloseAdjustment || (center.closedMonthAdjustmentsCount || 0) > 0) && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
              <span>⚠️</span>
              <span>
                {center.postCloseAdjustment
                  ? 'Korekta po zamknięciu'
                  : `${center.closedMonthAdjustmentsCount} kor. po zamkn.`}
              </span>
            </span>
          )}

          {center.hasDiscrepancy ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
              <span>●</span>
              <span>{center.discrepancyReasons.join(' · ')}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
              <span>✓</span>
              <span>Spójne ({center.coveragePct}%)</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {headerExtraControls}

          {center.kind === 'SITE' && onChangeGroupingMode && (
            <div
              role="group"
              aria-label="Grupowanie węzłów na budowie"
              className="inline-flex rounded-xl bg-slate-200/80 p-0.5 border border-slate-300"
            >
              <button
                type="button"
                onClick={() => onChangeGroupingMode('BY_TYPE')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  groupingMode === 'BY_TYPE' || !groupingMode
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Wg typu
              </button>
              <button
                type="button"
                onClick={() => onChangeGroupingMode('BY_VENDOR')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  groupingMode === 'BY_VENDOR'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Wg dostawcy
              </button>
              <button
                type="button"
                onClick={() => onChangeGroupingMode('PROBLEMS_ONLY')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  groupingMode === 'PROBLEMS_ONLY'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-700 hover:text-rose-700'
                }`}
              >
                🚨 Tylko problemy
              </button>
            </div>
          )}

          {center.kind === 'SITE' && onChangeSiteMode && (
            <div
              role="group"
              aria-label="Filtr WZ na budowie"
              className="inline-flex rounded-xl bg-slate-200/80 p-0.5 border border-slate-300"
            >
              <button
                type="button"
                onClick={() => onChangeSiteMode('SMART_FLOW')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  siteMode !== 'INCLUDE_PARTIAL_WZ'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                FV + Luźne WZ
              </button>
              <button
                type="button"
                onClick={() => onChangeSiteMode('INCLUDE_PARTIAL_WZ')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  siteMode === 'INCLUDE_PARTIAL_WZ'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                + Częściowe WZ
              </button>
            </div>
          )}

          <div
            role="group"
            aria-label="Tryb rzutu mapy"
            className="inline-flex rounded-xl bg-slate-200/80 p-0.5 border border-slate-300"
          >
            <button
              type="button"
              onClick={() => setViewDimension('3D')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                viewDimension === '3D'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              3D Przestrzeń
            </button>
            <button
              type="button"
              onClick={() => setViewDimension('2D')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                viewDimension === '2D'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              2D Płaski
            </button>
          </div>

          {(onOpenCurrentCenterModal || (onOpenInvoiceDetails && invoice)) && (
            <button
              type="button"
              onClick={() =>
                onOpenCurrentCenterModal
                  ? onOpenCurrentCenterModal()
                  : invoice && onOpenInvoiceDetails?.(invoice)
              }
              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
            >
              {openCurrentCenterLabel || 'Otwórz dokument →'}
            </button>
          )}
        </div>
      </div>

      {/* Główny układ: Canvas SVG + Panel szczegółów */}
      <div className="grid grid-cols-1 xl:grid-cols-12">
        {/* Lewa/główna część: Scena gwiazdy SVG */}
        <div
          ref={scrollContainerRef}
          className="xl:col-span-8 bg-[#09111f] relative overflow-x-auto border-b xl:border-b-0 xl:border-r border-slate-800 flex flex-col justify-between"
        >
          {/* Pasek paginacji orbity / info o klastrach */}
          {(pageResult.totalPages > 1 || center.groupingUsed === 'CLUSTERS') && (
            <div className="px-4 py-2 border-b border-slate-800/80 bg-slate-950/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 z-40 relative">
              <div className="flex items-center gap-2">
                {center.groupingUsed === 'CLUSTERS' ? (
                  <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-500/40 text-sky-200 font-bold">
                    Widok klastrów ({center.totalRawItemsCount || model.nodes.length} dok. pogrupowanych)
                  </span>
                ) : (
                  <span className="text-slate-400">
                    Priorytet na orbicie: <strong className="text-rose-300">alerty najpierw</strong>
                  </span>
                )}
              </div>

              {pageResult.totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pageResult.page <= 1}
                    onClick={() => setOrbitPage(p => Math.max(1, p - 1))}
                    className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-bold cursor-pointer transition"
                  >
                    ◀
                  </button>
                  <span className="font-mono text-slate-200 px-1">
                    {pageResult.startIndex}–{pageResult.endIndex} z {pageResult.totalCount} (str. {pageResult.page}/{pageResult.totalPages})
                  </span>
                  <button
                    type="button"
                    disabled={pageResult.page >= pageResult.totalPages}
                    onClick={() => setOrbitPage(p => Math.min(pageResult.totalPages, p + 1))}
                    className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-bold cursor-pointer transition"
                  >
                    ▶
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="relative flex-1">
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-20 pointer-events-none"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 1px 1px, rgba(148,163,184,0.35) 1px, transparent 0)',
                backgroundSize: '24px 24px',
              }}
            />

            <div
              data-testid="invoice-constellation-stage"
              data-level={center.kind}
              data-dimension={viewDimension}
              data-has-discrepancy={center.hasDiscrepancy ? 'true' : 'false'}
              className="relative mx-auto select-none transition-transform duration-500 ease-out"
              style={{
                minWidth: isDense ? '840px' : '700px',
                maxWidth: `${geometry.width}px`,
                aspectRatio: `${geometry.width} / ${geometry.height}`,
                perspective: viewDimension === '3D' ? '1250px' : undefined,
              }}
            >
              <div
                className="relative w-full h-full transition-transform duration-500 ease-out"
                style={{
                  transform:
                    viewDimension === '3D'
                      ? 'rotateX(9deg) scale(0.97)'
                      : 'rotateX(0deg) scale(1)',
                  transformStyle: 'preserve-3d',
                }}
              >
                {/* Warstwa SVG umieszczona wyraźnie ZA wszystkimi kartami (Z = -18px) */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none z-0"
                  style={{
                    transform: viewDimension === '3D' ? 'translateZ(-18px)' : undefined,
                  }}
                >
                  <svg
                    viewBox={`0 0 ${geometry.width} ${geometry.height}`}
                    className="w-full h-full block"
                  >
                    <defs>
                      <radialGradient id="fv-center-glow" cx="50%" cy="50%" r="50%">
                        <stop
                          offset="0%"
                          stopColor={center.hasDiscrepancy ? '#f43f5e' : '#10b981'}
                          stopOpacity="0.28"
                        />
                        <stop offset="100%" stopColor="#09111f" stopOpacity="0" />
                      </radialGradient>
                    </defs>

                    <circle cx={geometry.cx} cy={geometry.cy} r={175} fill="url(#fv-center-glow)" />

                    {geometry.layoutMode === 'HIERARCHICAL' ? (
                      <>
                        {/* Subtelne linie warstw hierarchii pionowej */}
                        <line
                          x1={32}
                          y1={Math.round(geometry.height * (center.kind === 'INVOICE' ? 0.42 : 0.34))}
                          x2={geometry.width - 32}
                          y2={Math.round(geometry.height * (center.kind === 'INVOICE' ? 0.42 : 0.34))}
                          stroke="#1e293b"
                          strokeWidth="1"
                          strokeDasharray="6 6"
                        />
                        <line
                          x1={32}
                          y1={Math.round(geometry.height * (center.kind === 'INVOICE' ? 0.74 : 0.67))}
                          x2={geometry.width - 32}
                          y2={Math.round(geometry.height * (center.kind === 'INVOICE' ? 0.74 : 0.67))}
                          stroke="#1e293b"
                          strokeWidth="1"
                          strokeDasharray="6 6"
                        />
                        <text
                          x={28}
                          y={26}
                          fill="#64748b"
                          fontSize="10"
                          fontWeight="700"
                          letterSpacing="1"
                        >
                          {center.kind === 'INVOICE' ? '▲ WARSTWA 1 · FAKTURA KSeF' : '▲ WARSTWA 1 · FAKTURA KSeF (ROZLICZENIE)'}
                        </text>
                        <text
                          x={28}
                          y={Math.round(geometry.height * (center.kind === 'INVOICE' ? 0.42 : 0.34)) + 16}
                          fill="#22d3ee"
                          fillOpacity="0.65"
                          fontSize="10"
                          fontWeight="700"
                          letterSpacing="1"
                        >
                          {center.kind === 'INVOICE' ? '● WARSTWA 2 · DOKUMENTY WZ' : '● WARSTWA 2 · DOKUMENT WZ (MAGAZYN)'}
                        </text>
                        <text
                          x={28}
                          y={Math.round(geometry.height * (center.kind === 'INVOICE' ? 0.74 : 0.67)) + 16}
                          fill="#a78bfa"
                          fillOpacity="0.7"
                          fontSize="10"
                          fontWeight="700"
                          letterSpacing="1"
                        >
                          ▼ WARSTWA 3 · MELDUNEK Z PLACU / NAPRAWY
                        </text>
                      </>
                    ) : (
                      <>
                        <ellipse
                          cx={geometry.cx}
                          cy={geometry.cy}
                          rx={geometry.width * 0.34}
                          ry={geometry.height * 0.34}
                          fill="none"
                          stroke="#1e293b"
                          strokeWidth="1"
                          strokeDasharray="4 6"
                        />
                        {pageResult.pageNodes.length > 8 && (
                          <ellipse
                            cx={geometry.cx}
                            cy={geometry.cy}
                            rx={geometry.width * 0.43}
                            ry={geometry.height * 0.43}
                            fill="none"
                            stroke="#1e293b"
                            strokeWidth="1"
                            strokeDasharray="4 6"
                          />
                        )}
                      </>
                    )}

                    {geometry.positioned.map(pos => {
                      const tone = getNodeVisualTheme(pos.node, false);
                      const isHighlighted =
                        hoveredNodeId === pos.node.id ||
                        (selection.type === 'NODE' && selection.nodeId === pos.node.id);
                      const hasOtherHighlight =
                        (hoveredNodeId !== null && hoveredNodeId !== pos.node.id) ||
                        (selection.type === 'NODE' &&
                          selection.nodeId !== pos.node.id &&
                          hoveredNodeId === null);

                      const isDashed =
                        pos.node.kind === 'MISSING_ITEMS' ||
                        pos.node.kind === 'PRICE_ALERT';

                      return (
                        <g key={pos.node.id}>
                          {(isHighlighted || pos.node.blinking) && (
                            <path
                              d={pos.connectorPath}
                              fill="none"
                              stroke={tone.stroke}
                              strokeWidth={isHighlighted ? 7 : 5}
                              strokeOpacity={pos.node.blinking ? 0.28 : 0.22}
                              strokeLinecap="round"
                              className={pos.node.blinking ? 'animate-pulse' : ''}
                            />
                          )}

                          <path
                            d={pos.connectorPath}
                            fill="none"
                            stroke={tone.stroke}
                            strokeWidth={isHighlighted ? 3.25 : 2.2}
                            strokeOpacity={hasOtherHighlight && !isHighlighted ? 0.32 : 0.9}
                            strokeDasharray={isDashed ? '8 5' : undefined}
                            strokeLinecap="round"
                            className={pos.node.blinking ? 'animate-pulse' : 'transition-all duration-200'}
                          />

                          <circle
                            cx={pos.x}
                            cy={pos.y}
                            r={isHighlighted ? 6 : 4}
                            fill={tone.stroke}
                            fillOpacity={hasOtherHighlight && !isHighlighted ? 0.35 : 1}
                          />
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Centralny Kafel (Budowa / Klaster / Faktura / WZ) */}
                <button
                  type="button"
                  data-testid="constellation-center-node"
                  aria-label={`${center.superTitle} ${center.title}, ${center.primaryMetricValue}, ${center.secondaryMetricValue}${center.hasDiscrepancy ? ', wymaga uwagi' : ''}`}
                  onClick={() => setSelection({ type: 'CENTER' })}
                  style={{
                    left: `${(geometry.cx / geometry.width) * 100}%`,
                    top: `${(geometry.cy / geometry.height) * 100}%`,
                    transform:
                      viewDimension === '3D'
                        ? 'translate(-50%, -50%) translateZ(42px)'
                        : 'translate(-50%, -50%)',
                    boxShadow: center.hasDiscrepancy
                      ? '0 0 32px rgba(244, 63, 94, 0.45), 0 18px 36px rgba(0, 0, 0, 0.7)'
                      : '0 0 28px rgba(16, 185, 129, 0.28), 0 18px 36px rgba(0, 0, 0, 0.7)',
                  }}
                  className={`absolute z-30 ${
                    isDense ? 'w-[220px] p-3' : 'w-[248px] p-3.5'
                  } rounded-2xl border-2 text-left transition-all cursor-pointer ${
                    center.hasDiscrepancy
                      ? 'border-rose-500 bg-[#0b1322] ring-4 ring-rose-500/30'
                      : center.kind === 'WZ'
                      ? selection.type === 'CENTER'
                        ? 'border-cyan-400 bg-[#071c26] ring-4 ring-cyan-400/25'
                        : 'border-cyan-500/85 bg-[#071c26] hover:border-cyan-300'
                      : selection.type === 'CENTER'
                      ? 'border-emerald-400 bg-[#091c18] ring-4 ring-emerald-400/25'
                      : 'border-emerald-500/80 bg-[#091c18] hover:border-emerald-400'
                  }`}
                >
                  {center.hasDiscrepancy && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-1.5 rounded-[20px] border-2 border-rose-500/80 animate-pulse"
                    />
                  )}

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 whitespace-nowrap truncate">
                        {getCenterIcon(center.kind)} {center.superTitle}
                      </div>
                      <div className="font-mono text-sm font-black text-white truncate">
                        {center.title}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black border ${
                        center.hasDiscrepancy
                          ? 'bg-rose-500 text-white border-rose-300 animate-pulse'
                          : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                      }`}
                    >
                      {center.badgeText}
                    </span>
                  </div>

                  <div className="mt-1.5 text-xs font-semibold text-slate-200 truncate">
                    {center.subtitle}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {center.metaLine}
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-slate-800 grid grid-cols-2 gap-2">
                    <div>
                      <div className="text-[10px] text-slate-400">{center.primaryMetricLabel}</div>
                      <div className="text-xs font-black text-white">
                        {center.primaryMetricValue}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400">{center.secondaryMetricLabel}</div>
                      <div className="font-mono text-xs font-black text-emerald-300">
                        {center.secondaryMetricValue}
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        center.hasDiscrepancy ? 'bg-rose-500' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${Math.max(8, center.coveragePct)}%` }}
                    />
                  </div>
                </button>

                {/* Pusty stan (gdy brak dokumentów w okresie / filtrze) */}
                {pageResult.pageNodes.length === 0 && (
                  <div
                    style={{ left: '50%', top: '80%', transform: 'translate(-50%, -50%)' }}
                    className="absolute z-20 rounded-xl border border-dashed border-slate-700 bg-[#0d1726] px-4 py-2.5 text-xs text-slate-400"
                  >
                    Brak dokumentów spełniających kryteria dla tego widoku / okresu
                  </div>
                )}

                {/* Węzły satelitarne wokół centrum */}
                {geometry.positioned.map(pos => {
                  const { node } = pos;
                  const isSelected = selection.type === 'NODE' && selection.nodeId === node.id;
                  const tone = getNodeVisualTheme(node, isSelected);
                  const canDrill = Boolean(node.drillTarget && onDrillDown);
                  const typeLabel = getNodeTypeLabel(node);

                  return (
                    <button
                      key={node.id}
                      type="button"
                      data-testid={`constellation-node-${node.kind}-${node.id}`}
                      aria-label={`${node.title}, ${node.badgeText}${node.amountNet != null ? `, ${formatPln(node.amountNet)}` : ''}${canDrill ? ', kliknij dwukrotnie aby rozwinąć' : ''}`}
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onMouseLeave={() => setHoveredNodeId(curr => (curr === node.id ? null : curr))}
                      onClick={() => setSelection({ type: 'NODE', nodeId: node.id })}
                      onDoubleClick={() => {
                        if (node.drillTarget && onDrillDown) {
                          onDrillDown(node.drillTarget);
                        }
                      }}
                      style={{
                        left: `${(pos.x / geometry.width) * 100}%`,
                        top: `${(pos.y / geometry.height) * 100}%`,
                        transform:
                          viewDimension === '3D'
                            ? `translate(-50%, -50%) translateZ(${pos.depthOffsetZ}px)`
                            : 'translate(-50%, -50%)',
                        boxShadow:
                          viewDimension === '3D'
                            ? `0 14px 24px rgba(0,0,0,0.6), 0 0 18px ${tone.glow}`
                            : `0 6px 14px rgba(0,0,0,0.45)`,
                      }}
                      className={`absolute z-20 ${
                        isDense ? 'w-[152px] px-2.5 py-1.5' : 'w-[174px] px-3 py-2'
                      } rounded-xl border-2 text-left transition-all cursor-pointer ${tone.card}`}
                    >
                      {node.blinking && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -inset-1 rounded-xl border border-rose-500/80 animate-pulse"
                        />
                      )}

                      {typeLabel && (
                        <div className={`text-[9px] font-black uppercase tracking-wider mb-0.5 ${tone.topTag}`}>
                          {typeLabel}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 text-[11px] font-black text-white truncate">
                          <span>{getKindIcon(node.kind, node.clusterKind)}</span>
                          <span className="truncate">{node.title}</span>
                        </span>
                        {canDrill && (
                          <span
                            className="text-[10px] font-black text-slate-400 shrink-0"
                            title="Kliknij dwukrotnie aby wejść głębiej"
                          >
                            ↳
                          </span>
                        )}
                      </div>

                      <div className="mt-0.5 text-[10px] text-slate-300/90 truncate">
                        {node.subtitle}
                      </div>
                      {node.metaHint && (
                        <div className="mt-0.5 text-[10px] font-semibold text-sky-300/95 truncate">
                          {node.metaHint}
                        </div>
                      )}

                      <div className="mt-1.5 flex items-center justify-between gap-1">
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${tone.badge}`}>
                          {node.badgeText}
                        </span>
                        {node.amountNet != null && (
                          <span className="font-mono text-[11px] font-bold text-slate-100">
                            {formatPln(node.amountNet)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Legenda na dole płótna */}
          <div className="px-4 py-2.5 border-t border-slate-800/80 bg-slate-950/80 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                🧾 Faktura KSeF
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                📦 WZ (rozliczona)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                📦 Luźna WZ / Korekta
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-violet-400" />
                🎙️ Meldunek z placu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                🚨 Braki / do decyzji
              </span>
            </div>
            <span className="text-slate-500">
              1× klik: szczegóły · 2× klik (↳): wejdź głębiej
            </span>
          </div>
        </div>

        {/* Prawa kolumna: Panel szczegółów klikniętego węzła / centrum z wyszukiwarką i filtrami */}
        <div
          data-testid="constellation-detail-panel"
          className="xl:col-span-4 bg-white p-4 flex flex-col justify-between gap-4 max-h-[720px] overflow-y-auto"
        >
          {activeNode ? (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    {activeNode.kind === 'CLUSTER'
                      ? activeNode.clusterKind === 'VENDOR'
                        ? 'Grupa dostawcy'
                        : 'Klaster strumienia kosztów'
                      : activeNode.kind === 'INVOICE'
                      ? 'Faktura KSeF'
                      : activeNode.kind === 'WZ'
                      ? 'Dokument WZ'
                      : activeNode.kind === 'RECEIPT'
                      ? 'Paragon / Wydatek własny'
                      : activeNode.kind === 'MISSING_ITEMS'
                      ? 'Brakujące dopasowanie'
                      : activeNode.kind === 'PRICE_ALERT'
                      ? 'Alerty cen i jednostek'
                      : activeNode.kind === 'DRIVER_NOTE'
                      ? 'Meldunek kierowcy'
                      : 'Naprawa ujęta w dokumencie'}
                  </div>
                  <h4 className="text-base font-black text-slate-900 mt-0.5">
                    {getKindIcon(activeNode.kind, activeNode.clusterKind)} {activeNode.title}
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">{activeNode.subtitle}</p>
                  {activeNode.metaHint && (
                    <div className="mt-1.5 inline-block rounded-lg bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-800">
                      {activeNode.metaHint}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSelection({ type: 'CENTER' })}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  Centrum
                </button>
              </div>

              {activeNode.drillTarget && onDrillDown && (
                <button
                  type="button"
                  data-testid="constellation-drilldown-btn"
                  onClick={() => onDrillDown(activeNode.drillTarget!)}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black cursor-pointer transition flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <span>
                    {activeNode.drillTarget.level === 'CLUSTER'
                      ? `Otwórz grupę ${activeNode.drillTarget.label} →`
                      : activeNode.drillTarget.level === 'INVOICE'
                      ? `Rozwiń powiązania FV ${activeNode.drillTarget.label} →`
                      : `Rozwiń powiązania WZ ${activeNode.drillTarget.label} →`}
                  </span>
                </button>
              )}

              {activeNode.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500 text-center">
                  Brak przypisanych pozycji w tym węźle.
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                  <div className="grid grid-cols-12 gap-1 px-2.5 py-1.5 bg-slate-100 border-b border-slate-200 text-[10px] font-black uppercase tracking-wide text-slate-600">
                    <div className="col-span-5">Nazwa pozycji</div>
                    <div className="col-span-2 text-right">Ilość</div>
                    <div className="col-span-2 text-right">Cena</div>
                    <div className="col-span-3 text-right">Wartość</div>
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {activeNode.items.map((it, idx) => {
                      const numQty = typeof it.quantity === 'number' ? it.quantity : Number(it.quantity);
                      const resolvedUnitPrice =
                        it.unitPriceNet != null
                          ? it.unitPriceNet
                          : Number.isFinite(numQty) && numQty > 0 && it.totalNet > 0
                            ? Math.round((it.totalNet / numQty) * 100) / 100
                            : null;
                      return (
                        <li
                          key={`${it.name}-${idx}`}
                          className={`px-2.5 py-2 text-xs ${
                            activeNode.kind === 'MISSING_ITEMS'
                              ? 'bg-rose-50/70'
                              : activeNode.kind === 'PRICE_ALERT'
                              ? 'bg-amber-50/70'
                              : 'bg-white'
                          }`}
                        >
                          <div className="grid grid-cols-12 gap-1 items-start">
                            <div className="col-span-5 font-bold text-slate-900 break-words leading-snug">
                              {it.name}
                            </div>
                            <div className="col-span-2 text-right font-mono text-[11px] text-slate-700 whitespace-nowrap">
                              {it.quantity} {it.unit}
                            </div>
                            <div className="col-span-2 text-right font-mono text-[11px] text-slate-600 whitespace-nowrap">
                              {resolvedUnitPrice != null ? formatPln(resolvedUnitPrice) : '—'}
                            </div>
                            <div className="col-span-3 text-right font-mono text-[11px] font-bold text-slate-900 whitespace-nowrap">
                              {it.totalNet > 0 ? formatPln(it.totalNet) : '—'}
                            </div>
                          </div>
                          {it.alertReason && (
                            <div className="mt-1 text-[11px] font-semibold text-rose-700">
                              {it.alertReason}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {activeNode.amountNet != null && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Podsumowanie wartości netto</span>
                  <span className="font-mono text-sm font-black text-slate-900">
                    {formatPln(activeNode.amountNet)}
                  </span>
                </div>
              )}

              <div className="pt-1 flex flex-wrap gap-2">
                {activeNode.kind === 'WZ' && activeNode.reconciliationId && onOpenWz && (
                  <button
                    type="button"
                    onClick={() => onOpenWz(activeNode.reconciliationId!, activeNode.wzNumber)}
                    className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition"
                  >
                    Otwórz pełny dokument {activeNode.wzNumber}
                  </button>
                )}
                {(activeNode.kind === 'MISSING_ITEMS' || activeNode.kind === 'PRICE_ALERT') &&
                  invoice &&
                  (onSearchMissingWz || onOpenInvoiceDetails) && (
                    <button
                      type="button"
                      onClick={() =>
                        onSearchMissingWz
                          ? onSearchMissingWz(invoice)
                          : onOpenInvoiceDetails?.(invoice)
                      }
                      className="w-full py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer transition"
                    >
                      Wyszukaj brakujące WZ / Rozlicz fakturę →
                    </button>
                  )}
              </div>
            </div>
          ) : (
            /* Szczegóły centrum aktualnego poziomu */
            <div className="space-y-3">
              <div className="pb-3 border-b border-slate-200">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  {center.superTitle}
                </div>
                <h4 className="font-mono text-base font-black text-slate-900 mt-0.5">
                  {center.title}
                </h4>
                <p className="text-xs text-slate-600">
                  {center.subtitle} · {center.metaLine}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    {center.drawerSummaryLeftLabel}
                  </div>
                  <div className="font-mono text-sm font-black text-slate-900 mt-0.5">
                    {center.drawerSummaryLeftValue}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    {center.drawerSummaryRightLabel}
                  </div>
                  <div
                    className={`font-mono text-sm font-black mt-0.5 ${
                      center.hasDiscrepancy ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {center.drawerSummaryRightValue}
                  </div>
                </div>
              </div>

              {/* Wyszukiwarka i filtry prawego panelu */}
              {center.allRows.length > 0 && (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={drawerSearch}
                    onChange={e => setDrawerSearch(e.target.value)}
                    placeholder="Szukaj nr FV/WZ, dostawcy, pozycji..."
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDrawerFilter('ALL')}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer transition ${
                        drawerFilter === 'ALL'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Wszystkie ({center.allRows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerFilter('PROBLEMS')}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer transition ${
                        drawerFilter === 'PROBLEMS'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-rose-50'
                      }`}
                    >
                      🚨 Problemy ({center.allRows.filter(r => r.isProblem).length})
                    </button>
                    {center.allRows.some(r => r.hasDriverNote === false) && (
                      <button
                        type="button"
                        onClick={() => setDrawerFilter('NO_NOTE')}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer transition ${
                          drawerFilter === 'NO_NOTE'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-amber-50'
                        }`}
                      >
                        ⚠️ Bez meldunku ({center.allRows.filter(r => r.hasDriverNote === false).length})
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  {center.rowsHeading}
                  {filteredCenterRows.length !== center.allRows.length
                    ? ` · filtr: ${filteredCenterRows.length}`
                    : ''}
                </div>
                {filteredCenterRows.length === 0 ? (
                  <p className="text-xs text-slate-500">Brak pozycji spełniających filtr.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {filteredCenterRows.map(row => (
                      <li
                        key={`${row.lp}-${row.name}`}
                        onClick={() => focusNodeFromRow(row.nodeId)}
                        className={`rounded-xl border p-2 text-xs transition ${
                          row.nodeId ? 'cursor-pointer hover:shadow-xs' : ''
                        } ${
                          row.rightTone === 'danger'
                            ? 'border-rose-300 bg-rose-50'
                            : row.rightTone === 'warning'
                            ? 'border-amber-300 bg-amber-50'
                            : row.rightTone === 'info'
                            ? 'border-sky-200 bg-sky-50/70'
                            : 'border-slate-200 bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-slate-900">
                            {row.lp}. {row.name}
                          </span>
                          {row.totalNet != null && (
                            <span className="font-mono font-bold text-slate-800 shrink-0">
                              {formatPln(row.totalNet)}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-600">
                          <span className="truncate max-w-[190px]">{row.sublabel}</span>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-mono font-semibold ${
                                row.rightTone === 'danger'
                                  ? 'text-rose-700'
                                  : row.rightTone === 'warning'
                                  ? 'text-amber-700'
                                  : row.rightTone === 'info'
                                  ? 'text-sky-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {row.rightBadge}
                            </span>
                            {row.drillTarget && onDrillDown && (
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  onDrillDown(row.drillTarget!);
                                }}
                                className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold hover:bg-slate-700 cursor-pointer"
                              >
                                Rozwiń →
                              </button>
                            )}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {(onOpenCurrentCenterModal || (onOpenInvoiceDetails && invoice)) && (
            <button
              type="button"
              onClick={() =>
                onOpenCurrentCenterModal
                  ? onOpenCurrentCenterModal()
                  : invoice && onOpenInvoiceDetails?.(invoice)
              }
              className="w-full py-2.5 px-3 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer transition"
            >
              {openCurrentCenterLabel || 'Pełne okno weryfikacji'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
