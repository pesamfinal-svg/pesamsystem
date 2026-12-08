'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { KSeFMatchResult, ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import InvoiceConstellationGraph, { type ConstellationBreadcrumb } from './InvoiceConstellationGraph';
import {
  buildClusterConstellationModel,
  buildInvoiceConstellationModel,
  buildSiteConstellationModel,
  buildWzConstellationModel,
  collectAvailableBillingMonths,
  getDeliveryBillingMonth,
  getDriverNoteBillingMonth,
  getInvoiceBillingMonth,
  getInvoiceUniqueKey,
  resolveConstellationSiteKey,
  resolveDefaultBillingMonth,
  type ConstellationClusterKind,
  type ConstellationDriverNoteInput,
  type ConstellationDrillTarget,
  type SiteConstellationMode,
  type SiteGroupingMode,
} from '@/lib/biuro/invoice-constellation';
import { getNextYearMonth, getPreviousYearMonth } from '@/lib/biuro/date-utils';

export interface ConstellationSiteOption {
  id: string;
  name: string;
  location?: string;
}

type DrillStackItem =
  | { level: 'SITE'; siteId: string; label: string }
  | {
      level: 'CLUSTER';
      clusterId: string;
      clusterKind: ConstellationClusterKind;
      label: string;
      vendorKey?: string;
    }
  | { level: 'INVOICE'; invoiceKey: string; label: string }
  | { level: 'WZ'; reconciliationId: string; label: string };

interface BiuroConstellationExplorerProps {
  sites: ConstellationSiteOption[];
  selectedSiteId: string;
  onSelectSite?: (siteId: string) => void;
  showSiteSidebar?: boolean;
  invoices: Array<KSeFMatchResult & { id?: string }>;
  deliveries: ReconciledDelivery[];
  driverNotes?: ConstellationDriverNoteInput[];
  siteExpenses?: SiteExpenseRecord[];
  closedMonths?: string[];
  onOpenInvoiceModal?: (invoice: KSeFMatchResult & { id?: string }) => void;
  onOpenWzModal?: (delivery: ReconciledDelivery) => void;
}

export default function BiuroConstellationExplorer({
  sites,
  selectedSiteId,
  onSelectSite,
  showSiteSidebar = true,
  invoices,
  deliveries,
  driverNotes = [],
  siteExpenses = [],
  closedMonths = [],
  onOpenInvoiceModal,
  onOpenWzModal,
}: BiuroConstellationExplorerProps) {
  const [siteSearch, setSiteSearch] = useState('');
  const [drillStack, setDrillStack] = useState<DrillStackItem[]>([]);
  const [siteMode, setSiteMode] = useState<SiteConstellationMode>('SMART_FLOW');
  const [groupingMode, setGroupingMode] = useState<SiteGroupingMode>('BY_TYPE');

  const availableMonths = useMemo(
    () =>
      collectAvailableBillingMonths({
        invoices,
        deliveries,
        driverNotes,
        siteExpenses,
        closedMonths,
      }),
    [invoices, deliveries, driverNotes, siteExpenses, closedMonths]
  );

  const defaultMonth = useMemo(
    () =>
      resolveDefaultBillingMonth({
        invoices,
        deliveries,
        driverNotes,
        siteExpenses,
        closedMonths,
      }),
    [invoices, deliveries, driverNotes, siteExpenses, closedMonths]
  );

  const [selectedMonth, setSelectedMonth] = useState<string | 'ALL'>(defaultMonth || 'ALL');
  const [userPickedMonth, setUserPickedMonth] = useState(false);

  useEffect(() => {
    if (!userPickedMonth && defaultMonth) {
      setSelectedMonth(defaultMonth);
    }
  }, [defaultMonth, userPickedMonth]);

  // Reset drill stack when parent switches site
  useEffect(() => {
    setDrillStack([]);
  }, [selectedSiteId]);

  // Spójna lista budów + zawsze obecna pozycja UNASSIGNED na końcu (jak w BiuroSitesTreePanel)
  const allSites = useMemo<ConstellationSiteOption[]>(() => {
    const hasUnassigned = sites.some(s => s.id === 'UNASSIGNED');
    if (hasUnassigned) return sites;
    return [
      ...sites,
      {
        id: 'UNASSIGNED',
        name: 'Nieprzypisane / Do wyboru',
        location: 'Dokumenty bez przypisanej budowy',
      },
    ];
  }, [sites]);

  const knownSiteIds = useMemo(
    () => new Set(sites.filter(s => s.id !== 'UNASSIGNED').map(s => s.id)),
    [sites]
  );

  const activeSite = useMemo(
    () => allSites.find(s => s.id === selectedSiteId) || allSites[0] || { id: 'UNASSIGNED', name: 'Budowa' },
    [allSites, selectedSiteId]
  );

  // Filtrowanie po budowie spójne z BiuroSitesTreePanel (nieznane/puste ID -> UNASSIGNED)
  const siteInvoices = useMemo(
    () =>
      invoices.filter(
        inv =>
          resolveConstellationSiteKey(inv.target_site_id || inv.suggested_site_id, knownSiteIds) ===
          activeSite.id
      ),
    [invoices, knownSiteIds, activeSite.id]
  );

  const siteDeliveries = useMemo(
    () =>
      deliveries.filter(
        d => resolveConstellationSiteKey(d.parties?.target_site_id, knownSiteIds) === activeSite.id
      ),
    [deliveries, knownSiteIds, activeSite.id]
  );

  const siteDriverNotes = useMemo(
    () =>
      driverNotes.filter(
        n => resolveConstellationSiteKey(n.site_id, knownSiteIds) === activeSite.id
      ),
    [driverNotes, knownSiteIds, activeSite.id]
  );

  const siteExps = useMemo(
    () =>
      siteExpenses.filter(
        e => resolveConstellationSiteKey(e.siteId, knownSiteIds) === activeSite.id
      ),
    [siteExpenses, knownSiteIds, activeSite.id]
  );

  const closedSet = useMemo(() => new Set(closedMonths), [closedMonths]);

  // Statystyki lewego paska budów (respektują wybrany miesiąc rozliczeniowy)
  const sidebarSites = useMemo(() => {
    const q = siteSearch.trim().toLowerCase();
    const filterMonth = selectedMonth && selectedMonth !== 'ALL';

    return allSites
      .filter(s => !q || s.name.toLowerCase().includes(q) || (s.location || '').toLowerCase().includes(q))
      .map(s => {
        const sInvs = invoices.filter(i => {
          if (resolveConstellationSiteKey(i.target_site_id || i.suggested_site_id, knownSiteIds) !== s.id) {
            return false;
          }
          return !filterMonth || getInvoiceBillingMonth(i) === selectedMonth;
        });
        const sDels = deliveries.filter(d => {
          if (resolveConstellationSiteKey(d.parties?.target_site_id, knownSiteIds) !== s.id) {
            return false;
          }
          return !filterMonth || getDeliveryBillingMonth(d) === selectedMonth;
        });
        const sNotes = driverNotes.filter(n => {
          if (n.matched_document_no) return false;
          if (resolveConstellationSiteKey(n.site_id, knownSiteIds) !== s.id) return false;
          return !filterMonth || getDriverNoteBillingMonth(n) === selectedMonth;
        });
        const hasAlerts =
          sInvs.some(
            i =>
              i.overall_status === 'PARTIAL_MATCH' ||
              i.overall_status === 'MISSING_WZ_ITEMS' ||
              i.overall_status === 'PRICE_DISCREPANCY' ||
              Boolean(i.post_close_adjustment)
          ) || sNotes.some(n => n.purchase_mode === 'DIRECT_KSEF');
        return { site: s, fvCount: sInvs.length, wzCount: sDels.length, noteCount: sNotes.length, hasAlerts };
      });
  }, [allSites, siteSearch, invoices, deliveries, driverNotes, knownSiteIds, selectedMonth]);

  const effectiveTop = useMemo<DrillStackItem>(
    () =>
      drillStack.length > 0
        ? drillStack[drillStack.length - 1]
        : { level: 'SITE', siteId: activeSite.id, label: activeSite.name },
    [drillStack, activeSite.id, activeSite.name]
  );

  const currentInvoice = useMemo(() => {
    if (effectiveTop.level !== 'INVOICE') return undefined;
    return (
      invoices.find(i => getInvoiceUniqueKey(i) === effectiveTop.invoiceKey) ||
      invoices.find(i => i.invoice_number === effectiveTop.invoiceKey)
    );
  }, [effectiveTop, invoices]);

  const currentDelivery = useMemo(() => {
    if (effectiveTop.level !== 'WZ') return undefined;
    return (
      deliveries.find(d => d.reconciliation_id === effectiveTop.reconciliationId) ||
      deliveries.find(d => d.metadata.source_wz_id === effectiveTop.reconciliationId)
    );
  }, [effectiveTop, deliveries]);

  const currentModel = useMemo(() => {
    if (effectiveTop.level === 'INVOICE' && currentInvoice) {
      // WAŻNE: na Poziomie 2 przekazujemy PEŁNE `deliveries` (ze wszystkich miesięcy),
      // aby podpięte WZ z poprzedniego miesiąca były zawsze widoczne z czytelną datą WZ.
      return buildInvoiceConstellationModel(currentInvoice, {
        deliveries,
        driverNotes,
        siteExpenses,
        closedMonths,
      });
    }
    if (effectiveTop.level === 'WZ' && currentDelivery) {
      return buildWzConstellationModel(currentDelivery, {
        invoices,
        driverNotes,
        siteExpenses,
        closedMonths,
      });
    }
    if (effectiveTop.level === 'CLUSTER') {
      return buildClusterConstellationModel({
        siteId: activeSite.id,
        siteName: activeSite.name,
        siteLocation: activeSite.location,
        clusterKind: effectiveTop.clusterKind,
        clusterLabel: effectiveTop.label,
        vendorKey: effectiveTop.vendorKey,
        invoices: siteInvoices,
        deliveries: siteDeliveries,
        driverNotes: siteDriverNotes,
        siteExpenses: siteExps,
        siteMode,
        selectedMonth,
        closedMonths,
      });
    }
    return buildSiteConstellationModel({
      siteId: activeSite.id,
      siteName: activeSite.name,
      siteLocation: activeSite.location,
      invoices: siteInvoices,
      deliveries: siteDeliveries,
      driverNotes: siteDriverNotes,
      siteExpenses: siteExps,
      siteMode,
      groupingMode,
      selectedMonth,
      closedMonths,
    });
  }, [
    effectiveTop,
    currentInvoice,
    currentDelivery,
    deliveries,
    siteExpenses,
    invoices,
    driverNotes,
    closedMonths,
    activeSite,
    siteInvoices,
    siteDeliveries,
    siteDriverNotes,
    siteExps,
    siteMode,
    groupingMode,
    selectedMonth,
  ]);

  const breadcrumbs: ConstellationBreadcrumb[] = useMemo(() => {
    const base: ConstellationBreadcrumb[] = [
      {
        kind: 'SITE',
        label: activeSite.name,
        onClick: () => setDrillStack([]),
      },
    ];
    drillStack.forEach((step, idx) => {
      base.push({
        kind: step.level,
        label: step.label,
        onClick: () => setDrillStack(prev => prev.slice(0, idx + 1)),
      });
    });
    return base;
  }, [activeSite.name, drillStack]);

  const handleDrillDown = (target: ConstellationDrillTarget) => {
    setDrillStack(prev => {
      // Deduplikacja ścieżki: jeśli dokument/grupa jest już w breadcrumbs, cofnij do tego poziomu
      const existingIdx = prev.findIndex(item => {
        if (item.level !== target.level) return false;
        if (item.level === 'INVOICE' && target.level === 'INVOICE') {
          return item.invoiceKey === target.invoiceKey;
        }
        if (item.level === 'WZ' && target.level === 'WZ') {
          return item.reconciliationId === target.reconciliationId;
        }
        if (item.level === 'CLUSTER' && target.level === 'CLUSTER') {
          return item.clusterId === target.clusterId;
        }
        return false;
      });
      if (existingIdx !== -1) {
        return prev.slice(0, existingIdx + 1);
      }

      if (target.level === 'CLUSTER') {
        return [
          ...prev,
          {
            level: 'CLUSTER',
            clusterId: target.clusterId,
            clusterKind: target.clusterKind,
            label: target.label,
            vendorKey: target.vendorKey,
          },
        ];
      }
      if (target.level === 'INVOICE') {
        return [
          ...prev,
          { level: 'INVOICE', invoiceKey: target.invoiceKey, label: target.label },
        ];
      }
      return [
        ...prev,
        { level: 'WZ', reconciliationId: target.reconciliationId, label: target.label },
      ];
    });
  };

  const handleBack = () => {
    setDrillStack(prev => prev.slice(0, -1));
  };

  const handleStepMonth = (delta: -1 | 1) => {
    setUserPickedMonth(true);
    setDrillStack([]);
    if (selectedMonth === 'ALL') {
      setSelectedMonth(defaultMonth || availableMonths[0] || 'ALL');
      return;
    }
    const next = delta < 0 ? getPreviousYearMonth(selectedMonth) : getNextYearMonth(selectedMonth);
    if (next) setSelectedMonth(next);
  };

  const monthControls = (
    <div
      role="group"
      aria-label="Miesiąc rozliczeniowy"
      className="inline-flex items-center rounded-xl bg-slate-200/80 p-0.5 border border-slate-300 gap-0.5"
    >
      <button
        type="button"
        title="Poprzedni miesiąc"
        onClick={() => handleStepMonth(-1)}
        className="px-2 py-1 rounded-lg text-[11px] font-black text-slate-700 hover:bg-white cursor-pointer transition"
      >
        ◀
      </button>
      <select
        aria-label="Wybierz miesiąc rozliczeniowy"
        value={selectedMonth}
        onChange={e => {
          setUserPickedMonth(true);
          setDrillStack([]);
          setSelectedMonth(e.target.value);
        }}
        className="bg-white border border-slate-300 rounded-lg px-2 py-0.5 text-[11px] font-mono font-black text-slate-900 outline-none cursor-pointer"
      >
        {availableMonths.map(m => (
          <option key={m} value={m}>
            {m} {closedSet.has(m) ? '🔒' : ''}
          </option>
        ))}
        {selectedMonth !== 'ALL' && !availableMonths.includes(selectedMonth) && (
          <option value={selectedMonth}>
            {selectedMonth} {closedSet.has(selectedMonth) ? '🔒' : ''}
          </option>
        )}
        <option value="ALL">Cała budowa</option>
      </select>
      <button
        type="button"
        title="Następny miesiąc"
        onClick={() => handleStepMonth(1)}
        className="px-2 py-1 rounded-lg text-[11px] font-black text-slate-700 hover:bg-white cursor-pointer transition"
      >
        ▶
      </button>
      <button
        type="button"
        onClick={() => {
          setUserPickedMonth(true);
          setDrillStack([]);
          setSelectedMonth(curr => (curr === 'ALL' ? defaultMonth || availableMonths[0] || 'ALL' : 'ALL'));
        }}
        className={`px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
          selectedMonth === 'ALL'
            ? 'bg-indigo-600 text-white shadow-xs'
            : 'text-slate-700 hover:bg-white'
        }`}
      >
        Cała budowa
      </button>
    </div>
  );

  const openCenterModal =
    currentInvoice && onOpenInvoiceModal
      ? () => onOpenInvoiceModal(currentInvoice)
      : currentDelivery && onOpenWzModal
      ? () => onOpenWzModal(currentDelivery)
      : undefined;

  const openCenterLabel =
    currentInvoice
      ? `Otwórz pełną FV ${currentInvoice.invoice_number} →`
      : currentDelivery
      ? `Otwórz pełną WZ ${currentDelivery.metadata.source_wz_id} →`
      : undefined;

  return (
    <div className={showSiteSidebar ? 'grid grid-cols-1 lg:grid-cols-[228px_minmax(0,1fr)] gap-4 items-start' : ''}>
      {showSiteSidebar && (
        <aside className="bg-white rounded-2xl border border-slate-200 p-3 space-y-3 shadow-xs">
          <div>
            <div className="flex items-center justify-between gap-1">
              <div className="text-xs font-black text-slate-900">Wybierz budowę</div>
              <span className="font-mono text-[10px] font-bold text-slate-500">
                {selectedMonth === 'ALL' ? 'Narast.' : selectedMonth}
              </span>
            </div>
            <input
              type="text"
              value={siteSearch}
              onChange={e => setSiteSearch(e.target.value)}
              placeholder="Szukaj budowy..."
              className="mt-2 w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="space-y-1.5 max-h-[600px] overflow-y-auto pr-0.5">
            {sidebarSites.map(({ site, fvCount, wzCount, noteCount, hasAlerts }) => {
              const isSelected = site.id === activeSite.id;
              const isUnassigned = site.id === 'UNASSIGNED';
              return (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => {
                    setDrillStack([]);
                    onSelectSite?.(site.id);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50/70 border-blue-400 shadow-xs'
                      : isUnassigned
                      ? 'bg-amber-50/40 border-amber-200 hover:bg-amber-50'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-black truncate ${
                        isSelected ? 'text-blue-700' : 'text-slate-900'
                      }`}
                    >
                      {site.name}
                    </span>
                    {hasAlerts && (
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {fvCount} FV · {wzCount} WZ · {noteCount} meld.
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      )}

      <div className={showSiteSidebar ? 'min-w-0' : ''}>
        <InvoiceConstellationGraph
          model={currentModel}
          invoice={currentInvoice}
          deliveries={deliveries}
          driverNotes={driverNotes}
          siteExpenses={siteExpenses}
          closedMonths={closedMonths}
          breadcrumbs={breadcrumbs}
          onDrillDown={handleDrillDown}
          onBack={drillStack.length > 0 ? handleBack : undefined}
          onOpenCurrentCenterModal={openCenterModal}
          openCurrentCenterLabel={openCenterLabel}
          onOpenInvoiceDetails={inv => onOpenInvoiceModal?.(inv)}
          onOpenWz={recId => {
            const del =
              deliveries.find(d => d.reconciliation_id === recId) ||
              deliveries.find(d => d.metadata.source_wz_id === recId);
            if (del && onOpenWzModal) onOpenWzModal(del);
          }}
          onSearchMissingWz={inv => onOpenInvoiceModal?.(inv)}
          siteMode={siteMode}
          onChangeSiteMode={setSiteMode}
          groupingMode={groupingMode}
          onChangeGroupingMode={setGroupingMode}
          headerExtraControls={effectiveTop.level === 'SITE' || effectiveTop.level === 'CLUSTER' ? monthControls : undefined}
        />
      </div>
    </div>
  );
}
