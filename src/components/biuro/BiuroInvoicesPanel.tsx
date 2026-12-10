// src/components/biuro/BiuroInvoicesPanel.tsx
'use client';

import React, { useMemo, useState } from 'react';
import type { KSeFMatchResult, ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import type { DriverNoteRecord } from './BiuroDriverNotesPanel';
import InvoiceConstellationGraph, { type ConstellationBreadcrumb } from './InvoiceConstellationGraph';
import {
  buildInvoiceConstellationModel,
  buildWzConstellationModel,
  getInvoiceUniqueKey,
  type ConstellationDrillTarget,
} from '@/lib/biuro/invoice-constellation';
import {
  getInvoiceStatusMeta,
  getSiteConfidenceMeta,
  isDirectNoWzInvoice,
  isNeedsClassificationInvoice,
  isSubcontractorInvoice,
  isWithWzInvoice,
} from '@/lib/biuro/document-labels';
import type { OriginalViewerTarget } from './BiuroOriginalViewer';
import { getBiuroAuthHeaders } from '@/lib/biuro/client-auth';

export interface SavedInvoiceRecord extends KSeFMatchResult {
  id?: string;
  updated_at?: string;
}

interface Props {
  invoices: SavedInvoiceRecord[];
  sites: Array<{ id: string; name: string; location?: string }>;
  deliveries?: ReconciledDelivery[];
  driverNotes?: DriverNoteRecord[];
  siteExpenses?: SiteExpenseRecord[];
  closedMonths?: string[];
  onRefresh: () => void;
  onOpenInvoice: (invoice: SavedInvoiceRecord) => void;
  onOpenWz?: (delivery: ReconciledDelivery) => void;
  onOpenOriginal?: (target: OriginalViewerTarget) => void;
  onGoToUpload?: () => void;
}

type InvoiceSegment = 'ALL' | 'DIRECT_KSEF' | 'WITH_WZ' | 'NEEDS_CLASSIFICATION' | 'SUBCONTRACTOR';

export default function BiuroInvoicesPanel({
  invoices,
  sites,
  deliveries = [],
  driverNotes = [],
  siteExpenses = [],
  closedMonths = [],
  onRefresh,
  onOpenInvoice,
  onOpenWz,
  onOpenOriginal,
  onGoToUpload,
}: Props) {
  const [viewMode, setViewMode] = useState<'LIST' | 'MAP'>('LIST');
  const [selectedMapInvoiceKey, setSelectedMapInvoiceKey] = useState<string | null>(null);
  const [mapDrillWzId, setMapDrillWzId] = useState<string | null>(null);
  const [segment, setSegment] = useState<InvoiceSegment>('ALL');
  const [onlyNeedsDecision, setOnlyNeedsDecision] = useState(false);
  const [search, setSearch] = useState('');
  const [recalculating, setRecalculating] = useState(false);
  const [markingDirectNo, setMarkingDirectNo] = useState<string | null>(null);
  const [assigningSiteInvKey, setAssigningSiteInvKey] = useState<string | null>(null);

  const needsDecision = (inv: SavedInvoiceRecord) =>
    inv.overall_status === 'PARTIAL_MATCH' ||
    inv.overall_status === 'PRICE_DISCREPANCY' ||
    inv.overall_status === 'MISSING_WZ_ITEMS' ||
    inv.billing_bucket === 'NEEDS_CLASSIFICATION' ||
    inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING';

  const countDirect = useMemo(() => invoices.filter(isDirectNoWzInvoice).length, [invoices]);
  const countWithWz = useMemo(() => invoices.filter(isWithWzInvoice).length, [invoices]);
  const countNeedsClass = useMemo(() => invoices.filter(isNeedsClassificationInvoice).length, [invoices]);
  const countSub = useMemo(() => invoices.filter(isSubcontractorInvoice).length, [invoices]);
  const countDecision = useMemo(() => invoices.filter(needsDecision).length, [invoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (segment === 'DIRECT_KSEF' && !isDirectNoWzInvoice(inv)) return false;
      if (segment === 'WITH_WZ' && !isWithWzInvoice(inv)) return false;
      if (segment === 'NEEDS_CLASSIFICATION' && !isNeedsClassificationInvoice(inv)) return false;
      if (segment === 'SUBCONTRACTOR' && !isSubcontractorInvoice(inv)) return false;
      if (onlyNeedsDecision && !needsDecision(inv)) return false;
      if (q) {
        const hay = `${inv.invoice_number} ${inv.vendor_name || ''} ${inv.vendor_nip || ''} ${inv.target_site || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [invoices, segment, onlyNeedsDecision, search]);

  const selectedMapInvoice = useMemo(() => {
    if (filtered.length === 0) return null;
    if (selectedMapInvoiceKey) {
      const found = filtered.find(inv => getInvoiceUniqueKey(inv) === selectedMapInvoiceKey);
      if (found) return found;
    }
    return filtered[0];
  }, [filtered, selectedMapInvoiceKey]);

  const mapDrillDelivery = useMemo(() => {
    if (!mapDrillWzId) return null;
    return (
      deliveries.find(d => d.reconciliation_id === mapDrillWzId) ||
      deliveries.find(d => d.metadata.source_wz_id === mapDrillWzId) ||
      null
    );
  }, [deliveries, mapDrillWzId]);

  const mapModel = useMemo(() => {
    if (mapDrillDelivery) {
      return buildWzConstellationModel(mapDrillDelivery, {
        invoices,
        driverNotes,
        siteExpenses,
        closedMonths,
      });
    }
    if (selectedMapInvoice) {
      return buildInvoiceConstellationModel(selectedMapInvoice, {
        deliveries,
        driverNotes,
        siteExpenses,
        closedMonths,
      });
    }
    return undefined;
  }, [mapDrillDelivery, selectedMapInvoice, invoices, deliveries, driverNotes, siteExpenses, closedMonths]);

  const mapBreadcrumbs = useMemo<ConstellationBreadcrumb[]>(() => {
    if (!selectedMapInvoice) return [];
    const base: ConstellationBreadcrumb[] = [
      {
        kind: 'INVOICE',
        label: selectedMapInvoice.invoice_number,
        onClick: () => setMapDrillWzId(null),
      },
    ];
    if (mapDrillDelivery) {
      base.push({
        kind: 'WZ',
        label: mapDrillDelivery.metadata.source_wz_id || mapDrillDelivery.reconciliation_id,
        onClick: () => undefined,
      });
    }
    return base;
  }, [selectedMapInvoice, mapDrillDelivery]);

  const handleMapDrillDown = (target: ConstellationDrillTarget) => {
    if (target.level === 'WZ') {
      setMapDrillWzId(target.reconciliationId);
    } else if (target.level === 'INVOICE') {
      setMapDrillWzId(null);
      setSelectedMapInvoiceKey(target.invoiceKey);
    }
  };

  const handleQuickAssignInvoiceSite = async (
    inv: SavedInvoiceRecord,
    siteId: string,
    e: React.ChangeEvent<HTMLSelectElement>
  ) => {
    e.stopPropagation();
    const chosen = sites.find(s => s.id === siteId);
    if (!chosen) return;
    const key = inv.id || inv.invoice_number;
    setAssigningSiteInvKey(key);
    try {
      const headers = await getBiuroAuthHeaders({ 'Content-Type': 'application/json' });
      await fetch('/api/biuro/reconciled-invoices', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          invoice_number: inv.invoice_number,
          vendor_nip: inv.vendor_nip,
          target_site_id: chosen.id,
          target_site: chosen.name,
        }),
      });
      onRefresh();
    } finally {
      setAssigningSiteInvKey(null);
    }
  };

  const handleMarkDirectException = async (inv: SavedInvoiceRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    setMarkingDirectNo(inv.invoice_number);
    try {
      const headers = await getBiuroAuthHeaders({ 'Content-Type': 'application/json' });
      await fetch('/api/biuro/reconciled-invoices', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          invoice_number: inv.invoice_number,
          mark_as_direct_exception: true,
        }),
      });
      onRefresh();
    } finally {
      setMarkingDirectNo(null);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Usunąć tę fakturę z listy rozliczeń?')) return;
    const headers = await getBiuroAuthHeaders();
    await fetch(`/api/biuro/reconciled-invoices?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers,
    });
    onRefresh();
  };

  const handleRecalculate = async () => {
    setRecalculating(true);
    try {
      const headers = await getBiuroAuthHeaders();
      await fetch('/api/biuro/reconciled-invoices', { method: 'POST', headers });
      onRefresh();
    } finally {
      setRecalculating(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Pasek górny */}
      <div className="p-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setSegment('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              segment === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Wszystkie ({invoices.length})
          </button>
          <button
            type="button"
            onClick={() => setSegment('DIRECT_KSEF')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              segment === 'DIRECT_KSEF' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Faktury bez WZ ({countDirect})
          </button>
          <button
            type="button"
            onClick={() => setSegment('WITH_WZ')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              segment === 'WITH_WZ' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Faktury z WZ ({countWithWz})
          </button>
          <button
            type="button"
            onClick={() => setSegment('NEEDS_CLASSIFICATION')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              segment === 'NEEDS_CLASSIFICATION' ? 'bg-white text-rose-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Do wyjaśnienia ({countNeedsClass})
          </button>
          <button
            type="button"
            onClick={() => setSegment('SUBCONTRACTOR')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              segment === 'SUBCONTRACTOR' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Usługowe / Podwykonawcy ({countSub})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Tryb widoku faktur"
            className="inline-flex rounded-xl bg-slate-200/80 p-0.5 border border-slate-300"
          >
            <button
              type="button"
              onClick={() => setViewMode('MAP')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                viewMode === 'MAP'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              🕸️ Mapa powiązań
            </button>
            <button
              type="button"
              onClick={() => setViewMode('LIST')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                viewMode === 'LIST'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              📋 Lista
            </button>
          </div>

          <button
            type="button"
            onClick={() => setOnlyNeedsDecision((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              onlyNeedsDecision
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Tylko do decyzji ({countDecision})
          </button>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Szukaj nr FV lub dostawcy..."
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs w-52 outline-none focus:ring-2 focus:ring-blue-500"
          />

          <button
            type="button"
            disabled={recalculating}
            onClick={handleRecalculate}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white cursor-pointer transition"
          >
            {recalculating ? 'Przeliczanie...' : 'Przelicz z WZ'}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition"
          >
            Odśwież
          </button>
        </div>
      </div>

      {/* Tabela faktur lub Mapa powiązań */}
      {filtered.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-500 space-y-1">
          <div className="font-bold text-slate-700 text-sm">Brak faktur spełniających kryteria</div>
          <p>Zmień filtr lub wgraj dokument w zakładce „Wgraj dokumenty”.</p>
        </div>
      ) : viewMode === 'MAP' ? (
        <div className="p-4 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-4 items-start bg-slate-50/50">
          <aside className="bg-white rounded-2xl border border-slate-200 p-2.5 space-y-1.5 max-h-[680px] overflow-y-auto">
            <div className="px-2 py-1 text-[11px] font-black uppercase tracking-wider text-slate-500">
              Faktury ({filtered.length})
            </div>
            {filtered.map(inv => {
              const key = getInvoiceUniqueKey(inv);
              const isSelected = selectedMapInvoice && getInvoiceUniqueKey(selectedMapInvoice) === key;
              const isAlert = needsDecision(inv);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setSelectedMapInvoiceKey(key);
                    setMapDrillWzId(null);
                  }}
                  className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50/80 border-blue-400 shadow-xs'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-mono text-xs font-black truncate ${isSelected ? 'text-blue-700' : 'text-slate-900'}`}>
                      {inv.invoice_number}
                    </span>
                    {isAlert && (
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate mt-0.5">
                    {inv.vendor_name || inv.vendor_nip}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1 text-[10px] text-slate-500 font-mono">
                    <span>{inv.delivery_date || inv.invoice_date}</span>
                    <span className="font-bold text-slate-800">{(inv.total_net_ksef || 0).toFixed(2)} zł</span>
                  </div>
                </button>
              );
            })}
          </aside>

          <div className="min-w-0">
            <InvoiceConstellationGraph
              model={mapModel}
              invoice={selectedMapInvoice || undefined}
              deliveries={deliveries}
              driverNotes={driverNotes}
              siteExpenses={siteExpenses}
              closedMonths={closedMonths}
              breadcrumbs={mapBreadcrumbs}
              onDrillDown={handleMapDrillDown}
              onBack={mapDrillDelivery ? () => setMapDrillWzId(null) : undefined}
              onOpenCurrentCenterModal={
                mapDrillDelivery && onOpenWz
                  ? () => onOpenWz(mapDrillDelivery)
                  : selectedMapInvoice
                  ? () => onOpenInvoice(selectedMapInvoice)
                  : undefined
              }
              openCurrentCenterLabel={
                mapDrillDelivery
                  ? `Otwórz pełną WZ ${mapDrillDelivery.metadata.source_wz_id} →`
                  : selectedMapInvoice
                  ? `Otwórz pełną FV ${selectedMapInvoice.invoice_number} →`
                  : undefined
              }
              onOpenInvoiceDetails={inv => onOpenInvoice(inv as SavedInvoiceRecord)}
              onOpenWz={recId => {
                const found =
                  deliveries.find(d => d.reconciliation_id === recId) ||
                  deliveries.find(d => d.metadata.source_wz_id === recId);
                if (found && onOpenWz) onOpenWz(found);
              }}
              onSearchMissingWz={inv => onOpenInvoice(inv as SavedInvoiceRecord)}
            />
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[10px] uppercase font-bold">
                <th className="p-3.5">Numer faktury</th>
                <th className="p-3.5">Dostawca</th>
                <th className="p-3.5">Budowa</th>
                <th className="p-3.5">Powiązane WZ / Potwierdzenie</th>
                <th className="p-3.5 text-right">Kwota netto</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Akcja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((inv) => {
                const key = inv.id || inv.invoice_number;
                const statusMeta = getInvoiceStatusMeta(inv.overall_status, inv.billing_bucket);
                const sub = isSubcontractorInvoice(inv);
                const direct = isDirectNoWzInvoice(inv);
                const withWz = isWithWzInvoice(inv);
                const needsClass = isNeedsClassificationInvoice(inv);
                const isWaitingForWz = withWz && inv.overall_status === 'MISSING_WZ_ITEMS';
                const linkedWzs = Array.from(
                  new Set(
                    (inv.item_matches || [])
                      .flatMap((m) => (m.matched_deliveries || []).map((d) => d.wz_number))
                      .filter(Boolean)
                  )
                );

                return (
                  <tr
                    key={key}
                    onClick={() => onOpenInvoice(inv)}
                    className="hover:bg-slate-50/80 cursor-pointer transition align-top"
                  >
                    <td className="p-3.5">
                      <div className="font-mono font-black text-blue-700">{inv.invoice_number}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {inv.invoice_date} {inv.ksef_id ? '· KSeF' : ''}
                      </div>
                    </td>

                    <td className="p-3.5">
                      <div className="font-semibold text-slate-900 max-w-[230px] truncate">
                        {inv.vendor_name || inv.vendor_nip}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                        NIP: {inv.vendor_nip || 'brak'} · {inv.item_matches?.length || 0} poz.
                      </div>
                    </td>

                    <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                      {inv.target_site && inv.target_site !== 'Nie przypisano' ? (
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-800">{inv.target_site}</span>
                            {inv.site_assignment_origin === 'KSEF_DESCRIPTION' ? (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold border bg-emerald-50 text-emerald-800 border-emerald-200">
                                🏷️ Z opisu KSeF
                              </span>
                            ) : inv.site_assignment_origin === 'MONIKA_MANUAL' ? (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold border bg-indigo-50 text-indigo-800 border-indigo-200">
                                👩 Wybór Biura
                              </span>
                            ) : inv.site_assignment_origin === 'WZ_INHERITED' ? (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold border bg-sky-50 text-sky-800 border-sky-200">
                                🔗 Z WZ
                              </span>
                            ) : (
                              (() => {
                                const cm = getSiteConfidenceMeta(
                                  inv.site_match_confidence,
                                  inv.site_match_method
                                );
                                return cm ? (
                                  <span
                                    title={cm.tooltip}
                                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${cm.badgeClass}`}
                                  >
                                    {cm.label}
                                  </span>
                                ) : null;
                              })()
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] font-bold text-amber-800">
                            ⚠️ Brak w opisie — wybierz budowę:
                          </span>
                          <select
                            disabled={assigningSiteInvKey === key}
                            defaultValue=""
                            onChange={(e) => handleQuickAssignInvoiceSite(inv, e.target.value, e)}
                            className="px-2 py-1 rounded-lg border border-amber-300 bg-amber-50/70 text-[11px] font-semibold text-slate-800 max-w-[190px] cursor-pointer"
                          >
                            <option value="" disabled>
                              {assigningSiteInvKey === key ? 'Paruję z WZ...' : '— Wybierz budowę —'}
                            </option>
                            {sites.map(s => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </td>

                    <td className="p-3.5 text-[11px]">
                      {sub ? (
                        <div className="space-y-0.5">
                          <span className="text-indigo-700 font-semibold">Usługa podwykonawcy (bez WZ)</span>
                          {inv.manager_signature?.is_signed ? (
                            <div className="text-emerald-700 font-semibold">
                              ✓ Potwierdził kierownik{inv.manager_signature.signed_by ? ` (${inv.manager_signature.signed_by})` : ''}
                            </div>
                          ) : (
                            <div className="text-rose-600 font-bold">❌ Czeka na podpis kierownika</div>
                          )}
                        </div>
                      ) : direct ? (
                        <div className="space-y-0.5">
                          {inv.matched_driver_note ? (
                            <div className="text-emerald-700 font-semibold">
                              ✓ Meldunek: {inv.matched_driver_note.driver_name}
                            </div>
                          ) : (
                            <div className="text-slate-500">Brak meldunku kierowcy</div>
                          )}
                          {inv.manager_signature?.is_signed ? (
                            <div className="text-emerald-700 font-semibold">
                              ✓ Potwierdził kierownik{inv.manager_signature.signed_by ? ` (${inv.manager_signature.signed_by})` : ''}
                            </div>
                          ) : (
                            <div className="text-rose-600 font-bold">❌ Czeka na podpis kierownika</div>
                          )}
                        </div>
                      ) : needsClass ? (
                        <div className="space-y-0.5">
                          <div className="text-rose-700 font-semibold">
                            Do wyjaśnienia trybu (brak WZ i nagrania)
                          </div>
                          {inv.manager_signature?.is_signed ? (
                            <div className="text-emerald-700 font-semibold">
                              ✓ Potwierdził kierownik{inv.manager_signature.signed_by ? ` (${inv.manager_signature.signed_by})` : ''}
                            </div>
                          ) : (
                            <div className="text-rose-600 font-bold">❌ Czeka na podpis kierownika</div>
                          )}
                        </div>
                      ) : linkedWzs.length > 0 ? (
                        <div className="space-y-0.5">
                          <div className="font-mono text-slate-700">
                            {linkedWzs.slice(0, 3).join(', ')}
                            {linkedWzs.length > 3 ? ` (+${linkedWzs.length - 3})` : ''}
                          </div>
                          {inv.manager_signature?.is_signed ? (
                            <div className="text-emerald-700 font-semibold">
                              ✓ Potwierdził kierownik{inv.manager_signature.signed_by ? ` (${inv.manager_signature.signed_by})` : ''}
                            </div>
                          ) : (
                            <div className="text-rose-600 font-bold">❌ Czeka na podpis kierownika</div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          <span className="text-amber-700 font-semibold">0 WZ w systemie · oczekuje na WZ</span>
                          {inv.manager_signature?.is_signed ? (
                            <div className="text-emerald-700 font-semibold">
                              ✓ Potwierdził kierownik{inv.manager_signature.signed_by ? ` (${inv.manager_signature.signed_by})` : ''}
                            </div>
                          ) : (
                            <div className="text-rose-600 font-bold">❌ Czeka na podpis kierownika</div>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="p-3.5 text-right font-mono">
                      <div className="font-bold text-slate-900">
                        {(inv.total_net_ksef || 0).toFixed(2)} zł
                      </div>
                      {inv.reconciliation_mode === 'TIER2_FALLBACK_BALANCE' && (
                        <div className="text-[10px] text-sky-700 font-semibold">Tryb 2 (N-do-M)</div>
                      )}
                    </td>

                    <td className="p-3.5">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusMeta.pillClass}`}
                      >
                        {statusMeta.shortLabel}
                      </span>
                    </td>

                    <td className="p-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                        {inv.source_file?.storage_path && !inv.source_file.deleted_at && onOpenOriginal && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenOriginal({
                                storagePath: inv.source_file!.storage_path,
                                fileName: inv.source_file!.file_name,
                                mimeType: inv.source_file!.mime_type,
                                title: `Faktura ${inv.invoice_number}`,
                              });
                            }}
                            className="px-2.5 py-1 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg text-[11px] font-bold text-blue-700 cursor-pointer transition"
                            title="Podgląd oryginalnego pliku"
                          >
                            👁️ Oryginał
                          </button>
                        )}
                        {(isWaitingForWz || needsClass) && onGoToUpload && (
                          <button
                            type="button"
                            onClick={onGoToUpload}
                            className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg text-[11px] font-bold text-amber-900 cursor-pointer transition"
                          >
                            Wgraj WZ
                          </button>
                        )}
                        {needsClass && (
                          <button
                            type="button"
                            disabled={markingDirectNo === inv.invoice_number}
                            onClick={(e) => handleMarkDirectException(inv, e)}
                            className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 border border-emerald-300 rounded-lg text-[11px] font-bold text-emerald-800 cursor-pointer transition"
                          >
                            {markingDirectNo === inv.invoice_number ? 'Zapisywanie...' : 'Bez WZ (wyjątek)'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(inv)}
                          className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition"
                        >
                          Otwórz
                        </button>
                        {inv.id && (
                          <button
                            type="button"
                            onClick={(e) => handleDelete(inv.id!, e)}
                            title="Usuń fakturę"
                            className="px-2 py-1 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 rounded-lg text-[11px] font-bold cursor-pointer transition"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
