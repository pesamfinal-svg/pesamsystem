// src/components/biuro/BiuroSitesTreePanel.tsx
'use client';

import React, { useMemo, useState } from 'react';
import type { ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { SavedInvoiceRecord } from './BiuroInvoicesPanel';
import type { OriginalViewerTarget } from './BiuroOriginalViewer';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import type { DriverNoteRecord } from './BiuroDriverNotesPanel';
import BiuroConstellationExplorer from './BiuroConstellationExplorer';
import {
  isDirectNoWzInvoice,
  isSubcontractorInvoice,
  isWithWzInvoice,
} from '@/lib/biuro/document-labels';
import {
  calculateSiteBiuroCostLedger,
  getDeliveryRemainingNet,
  getInvoiceNetForSite,
  isDeliveryOpenOrPartial,
} from '@/lib/biuro/site-cost-ledger';

interface SiteOption {
  id: string;
  name: string;
  location?: string;
}

interface Props {
  sites: SiteOption[];
  deliveries: ReconciledDelivery[];
  invoices: SavedInvoiceRecord[];
  driverNotes?: DriverNoteRecord[];
  siteExpenses?: SiteExpenseRecord[];
  closedMonths?: string[];
  onOpenWz: (delivery: ReconciledDelivery) => void;
  onOpenInvoice: (invoice: SavedInvoiceRecord) => void;
  onOpenOriginal?: (target: OriginalViewerTarget) => void;
  onOpenV2SiteSettlement?: (siteId: string, siteName: string) => void;
}

export default function BiuroSitesTreePanel({
  sites,
  deliveries,
  invoices,
  driverNotes = [],
  siteExpenses = [],
  closedMonths = [],
  onOpenWz,
  onOpenInvoice,
  onOpenOriginal,
  onOpenV2SiteSettlement,
}: Props) {
  const [viewMode, setViewMode] = useState<'MAP' | 'TREE'>('MAP');
  const [siteSearch, setSiteSearch] = useState('');
  const [selectedSiteKey, setSelectedSiteKey] = useState<string>(sites[0]?.id || 'UNASSIGNED');
  const [expandedInvoices, setExpandedInvoices] = useState<Record<string, boolean>>({});

  const deliveryById = useMemo(() => {
    const map = new Map<string, ReconciledDelivery>();
    for (const d of deliveries) map.set(d.reconciliation_id, d);
    return map;
  }, [deliveries]);

  // Grupowanie per siteId (lub 'UNASSIGNED')
  const siteStats = useMemo(() => {
    const byKey = new Map<
      string,
      {
        key: string;
        name: string;
        location?: string;
        wzList: ReconciledDelivery[];
        invWithWz: SavedInvoiceRecord[];
        invDirect: SavedInvoiceRecord[];
        invNeedsClass: SavedInvoiceRecord[];
        invSub: SavedInvoiceRecord[];
        openWz: ReconciledDelivery[];
        expenses: SiteExpenseRecord[];
        totalNet: number;
        needsDecisionCount: number;
      }
    >();

    const ensureBucket = (key: string, name: string, location?: string) => {
      if (!byKey.has(key)) {
        byKey.set(key, {
          key,
          name,
          location,
          wzList: [],
          invWithWz: [],
          invDirect: [],
          invNeedsClass: [],
          invSub: [],
          openWz: [],
          expenses: [],
          totalNet: 0,
          needsDecisionCount: 0,
        });
      }
      return byKey.get(key)!;
    };

    for (const s of sites) {
      ensureBucket(s.id, s.name, s.location);
    }
    ensureBucket('UNASSIGNED', 'Nieprzypisane / Do wyboru', 'Dokumenty bez przypisanej budowy');

    for (const d of deliveries) {
      const key = d.parties.target_site_id && byKey.has(d.parties.target_site_id)
        ? d.parties.target_site_id
        : 'UNASSIGNED';
      const bucket = byKey.get(key)!;
      bucket.wzList.push(d);
      const remainingNet = getDeliveryRemainingNet(d);
      if (isDeliveryOpenOrPartial(d)) {
        bucket.openWz.push(d);
        bucket.totalNet += remainingNet;
      }
      if (!d.parties.target_site_id) bucket.needsDecisionCount++;
    }

    for (const inv of invoices) {
      // Jeśli faktura zbiorcza ma wielobudowowe rozbicie (`site_allocations`), dopisz ją do każdej z powiązanych budów w jej dokładnym udziale!
      if (inv.is_multi_site && Array.isArray(inv.site_allocations) && inv.site_allocations.length > 0) {
        for (const alloc of inv.site_allocations) {
          const key = alloc.site_id && byKey.has(alloc.site_id) ? alloc.site_id : 'UNASSIGNED';
          const bucket = byKey.get(key)!;
          if (isSubcontractorInvoice(inv)) {
            bucket.invSub.push(inv);
            if (inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING') bucket.needsDecisionCount++;
          } else if (isWithWzInvoice(inv)) {
            bucket.invWithWz.push(inv);
            if (inv.overall_status !== 'FULLY_MATCHED' || inv.pending_monika_alert) bucket.needsDecisionCount++;
          } else if (isDirectNoWzInvoice(inv)) {
            bucket.invDirect.push(inv);
          } else {
            bucket.invNeedsClass.push(inv);
            bucket.needsDecisionCount++;
          }
          bucket.totalNet += alloc.allocated_net || 0;
        }
        continue;
      }

      const rawSiteId = inv.target_site_id || (inv as any).suggested_site_id || null;
      const key = rawSiteId && byKey.has(rawSiteId) ? rawSiteId : 'UNASSIGNED';
      const bucket = byKey.get(key)!;
      if (isSubcontractorInvoice(inv)) {
        bucket.invSub.push(inv);
        if (inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING') bucket.needsDecisionCount++;
      } else if (isWithWzInvoice(inv)) {
        bucket.invWithWz.push(inv);
        if (inv.overall_status !== 'FULLY_MATCHED' || inv.pending_monika_alert) bucket.needsDecisionCount++;
      } else if (isDirectNoWzInvoice(inv)) {
        bucket.invDirect.push(inv);
      } else {
        bucket.invNeedsClass.push(inv);
        bucket.needsDecisionCount++;
      }
      bucket.totalNet += inv.total_net_ksef || 0;
    }

    for (const exp of siteExpenses) {
      const key = exp.siteId && byKey.has(exp.siteId) ? exp.siteId : 'UNASSIGNED';
      const bucket = byKey.get(key)!;
      bucket.expenses.push(exp);
    }

    return Array.from(byKey.values());
  }, [sites, deliveries, invoices, siteExpenses]);

  const filteredSites = useMemo(() => {
    const q = siteSearch.trim().toLowerCase();
    const list = siteStats.filter((s) => {
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || (s.location || '').toLowerCase().includes(q);
    });
    // UNASSIGNED zawsze na końcu
    return [
      ...list.filter((s) => s.key !== 'UNASSIGNED'),
      ...list.filter((s) => s.key === 'UNASSIGNED'),
    ];
  }, [siteStats, siteSearch]);

  const activeBucket =
    siteStats.find((s) => s.key === selectedSiteKey) || filteredSites[0] || siteStats[0];

  const getLinkedDeliveriesForInvoice = (inv: SavedInvoiceRecord): ReconciledDelivery[] => {
    const ids = new Set<string>();
    for (const m of inv.item_matches || []) {
      for (const ref of m.matched_deliveries || []) {
        if (ref.reconciliation_id) ids.add(ref.reconciliation_id);
      }
    }
    const result: ReconciledDelivery[] = [];
    for (const id of ids) {
      const found = deliveryById.get(id);
      if (found) result.push(found);
    }
    if (result.length === 0) {
      for (const d of deliveries) {
        const nos = d.financial_summary.ksef_matched_invoice_nos || [];
        if (
          d.financial_summary.ksef_matched_invoice_no === inv.invoice_number ||
          nos.includes(inv.invoice_number)
        ) {
          result.push(d);
        }
      }
    }
    return result;
  };

  const activeLedger = useMemo(() => {
    if (!activeBucket) return null;
    return calculateSiteBiuroCostLedger({
      siteId: activeBucket.key,
      deliveries: activeBucket.wzList,
      invoices: [
        ...activeBucket.invWithWz,
        ...activeBucket.invDirect,
        ...activeBucket.invNeedsClass,
        ...activeBucket.invSub,
      ],
      siteExpenses: activeBucket.expenses,
    });
  }, [activeBucket]);

  const sumWithWz = activeLedger
    ? activeLedger.invoicedWithWzNet
    : 0;
  const sumDirect = activeLedger
    ? activeLedger.directAndSubcontractorsNet
    : 0;
  const sumOpenWz = activeLedger
    ? activeLedger.openWzRemainingNet
    : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-black text-slate-900">
            Budowy i dopasowania — {viewMode === 'MAP' ? 'Mapa Powiązań (Budowa → Grupa → Faktura → WZ)' : 'Lista drzewa'}
          </h2>
          <p className="text-xs text-slate-500">
            {viewMode === 'MAP'
              ? '1× klik na węzeł pokazuje szczegóły po prawej · 2× klik (lub „Rozwiń →”) schodzi poziom niżej'
              : 'Klasyczny widok drzewa faktur, otwartych WZ i paragonów na budowie'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenV2SiteSettlement && selectedSiteKey && selectedSiteKey !== 'UNASSIGNED' && (
            <button
              type="button"
              onClick={() => {
                const currentSite = sites.find(s => s.id === selectedSiteKey);
                onOpenV2SiteSettlement(selectedSiteKey, currentSite?.name || selectedSiteKey);
              }}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-xs transition cursor-pointer"
            >
              🧠 Rozlicz budowę (V2)
            </button>
          )}
          <div
            role="group"
            aria-label="Tryb widoku budów"
            className="inline-flex rounded-xl bg-slate-200/80 p-1 border border-slate-300"
          >
          <button
            type="button"
            onClick={() => setViewMode('MAP')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              viewMode === 'MAP'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            🕸️ Mapa powiązań
          </button>
          <button
            type="button"
            onClick={() => setViewMode('TREE')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              viewMode === 'TREE'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            📋 Lista drzewa
          </button>
          </div>
        </div>
      </div>

      {viewMode === 'MAP' ? (
        <BiuroConstellationExplorer
          sites={sites}
          selectedSiteId={selectedSiteKey}
          onSelectSite={setSelectedSiteKey}
          invoices={invoices}
          deliveries={deliveries}
          driverNotes={driverNotes}
          siteExpenses={siteExpenses}
          closedMonths={closedMonths}
          onOpenInvoiceModal={inv => onOpenInvoice(inv as SavedInvoiceRecord)}
          onOpenWzModal={onOpenWz}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Lewa kolumna: lista budów */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-3 h-fit">
        <div className="text-xs font-extrabold text-slate-900">Wybierz budowę</div>
        <input
          type="text"
          value={siteSearch}
          onChange={(e) => setSiteSearch(e.target.value)}
          placeholder="Szukaj budowy..."
          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
        />

        <div className="space-y-1.5 max-h-[600px] overflow-y-auto pr-1">
          {filteredSites.map((s) => {
            const isSelected = activeBucket?.key === s.key;
            const totalInvCount =
              s.invWithWz.length + s.invDirect.length + s.invNeedsClass.length + s.invSub.length;
            const isUnassigned = s.key === 'UNASSIGNED';
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => setSelectedSiteKey(s.key)}
                className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                  isSelected
                    ? 'bg-blue-50/80 border-blue-300'
                    : isUnassigned
                    ? 'bg-amber-50/40 border-amber-200 hover:bg-amber-50'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className={`text-xs font-extrabold ${isSelected ? 'text-blue-700' : 'text-slate-900'}`}>
                    {s.name}
                  </div>
                  {s.needsDecisionCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                      {s.needsDecisionCount} do decyzji
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 font-mono mt-1">
                  {totalInvCount} FV · {s.wzList.length} WZ · {s.expenses.length} par./napr. · {s.totalNet.toFixed(2)} zł
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Prawa kolumna: drzewo powiązań wybranej budowy */}
      {activeBucket && (
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 space-y-6">
          {/* Nagłówek budowy */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              {activeBucket.location && (
                <div className="text-[11px] font-semibold text-slate-500">{activeBucket.location}</div>
              )}
              <h2 className="text-lg font-black text-slate-900">{activeBucket.name}</h2>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-right font-mono">
              <div>
                <div className="text-[10px] font-sans font-semibold text-slate-500">Faktury z WZ</div>
                <div className="text-sm font-black text-slate-900">{sumWithWz.toFixed(2)} zł</div>
              </div>
              <div>
                <div className="text-[10px] font-sans font-semibold text-slate-500">Faktury bez WZ / Usługi</div>
                <div className="text-sm font-black text-slate-900">{sumDirect.toFixed(2)} zł</div>
              </div>
              <div>
                <div className="text-[10px] font-sans font-semibold text-slate-500">Otwarte WZ</div>
                <div className="text-sm font-black text-blue-700">{sumOpenWz.toFixed(2)} zł</div>
              </div>
              <div>
                <div className="text-[10px] font-sans font-semibold text-slate-500">Paragony i naprawy</div>
                <div className="text-sm font-black text-amber-700">{activeBucket.expenses.length} poz.</div>
              </div>
            </div>
          </div>

          {/* Gałąź 1: Faktury z WZ */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-slate-900">
                Faktury z WZ ({activeBucket.invWithWz.length})
              </h3>
              <span className="text-[11px] text-slate-400">
                Kliknij fakturę lub podpięty dokument WZ, aby otworzyć szczegóły
              </span>
            </div>

            {activeBucket.invWithWz.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                Brak faktur powiązanych z WZ na tej budowie.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeBucket.invWithWz.map((inv) => {
                  const invKey = inv.id || inv.invoice_number;
                  const isOpen = expandedInvoices[invKey] ?? true;
                  const linkedWzs = getLinkedDeliveriesForInvoice(inv);
                  return (
                    <div key={invKey} className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="p-3.5 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedInvoices((prev) => ({ ...prev, [invKey]: !isOpen }))
                            }
                            className="w-6 h-6 rounded border border-slate-300 bg-white text-slate-600 font-bold text-xs flex items-center justify-center cursor-pointer shrink-0 mt-0.5"
                          >
                            {isOpen ? '−' : '+'}
                          </button>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-black text-blue-700">{inv.invoice_number}</span>
                              <span className="text-slate-600">
                                {inv.vendor_name || inv.vendor_nip} · {inv.invoice_date}
                              </span>
                            </div>
                            <div
                              className={`text-[11px] font-semibold mt-0.5 flex flex-wrap items-center gap-2 ${
                                inv.overall_status === 'MISSING_WZ_ITEMS' ? 'text-amber-700' : 'text-emerald-700'
                              }`}
                            >
                              <span>
                                {inv.overall_status === 'MISSING_WZ_ITEMS'
                                  ? '0 WZ w systemie · oczekuje na WZ'
                                  : `Pokryto z ${linkedWzs.length} dokumentów WZ · ${
                                      inv.overall_status === 'FULLY_MATCHED'
                                        ? '100% zgodności ilościowej i cenowej'
                                        : inv.overall_status
                                    }`}
                              </span>
                              <span className={inv.manager_signature?.is_signed ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-bold'}>
                                · {inv.manager_signature?.is_signed
                                  ? `✓ Potwierdził kierownik${inv.manager_signature.signed_by ? ` (${inv.manager_signature.signed_by})` : ''}`
                                  : '❌ Czeka na podpis kierownika'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right font-mono">
                            <div className="text-xs font-black text-slate-900">
                              {(inv.total_net_ksef || 0).toFixed(2)} zł
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Pokryte: {(inv.total_net_wz_matched || 0).toFixed(2)} zł
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenInvoice(inv)}
                            className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 cursor-pointer transition"
                          >
                            Otwórz fakturę
                          </button>
                        </div>
                      </div>

                      {isOpen && linkedWzs.length > 0 && (
                        <div className="p-3 pl-8 bg-white border-t border-slate-200 space-y-2">
                          {linkedWzs.map((del) => (
                            <div
                              key={del.reconciliation_id}
                              className="p-2.5 rounded-lg border border-slate-200 hover:border-blue-300 bg-slate-50/40 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-mono font-bold text-slate-900">
                                    {del.metadata.source_wz_id}
                                  </span>
                                  <span className="font-mono text-[11px] text-slate-500">
                                    {del.metadata.document_date || (del.metadata.created_at || '').slice(0, 10)} · {del.items?.length || 0} poz.
                                  </span>
                                  {del.manager_signature?.is_signed ? (
                                    <span className="text-[11px] font-semibold text-emerald-700">
                                      ✓ Potwierdził kierownik{del.manager_signature.signed_by ? ` (${del.manager_signature.signed_by})` : ''}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-bold text-rose-600">
                                      ❌ Czeka na podpis kierownika
                                    </span>
                                  )}
                                  {(del.parties?.site_resolution_source === 'DRIVER_VOICE_ANCHOR' ||
                                    (!del.parties?.site_resolution_source && del.driver_audit?.is_physically_confirmed)) && (
                                    <span className="text-[11px] font-semibold text-blue-700">
                                      · Przypisano z nagrania kierowcy
                                    </span>
                                  )}
                                  {del.parties?.site_resolution_source === 'INVOICE_SETTLED' && (
                                    <span className="text-[11px] font-semibold text-sky-700">
                                      · Przypisano z rozliczonej faktury
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {(del.items || []).map((i) => i.raw.name).join(', ')}
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5 shrink-0">
                                <span className="font-mono text-xs font-bold text-slate-800">
                                  {del.financial_summary.total_net_wz.toFixed(2)} zł
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onOpenWz(del)}
                                  className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition"
                                >
                                  Podgląd WZ
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Gałąź 2: Faktury bezpośrednie bez WZ i Usługi */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-slate-900">
                Faktury bezpośrednie bez WZ i Usługi ({activeBucket.invDirect.length + activeBucket.invSub.length})
              </h3>
              <span className="text-[11px] text-slate-400">
                Zakupy bezpośrednie kierowców oraz usługi podwykonawców
              </span>
            </div>

            {activeBucket.invDirect.length + activeBucket.invSub.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                Brak faktur bezpośrednich ani usługowych na tej budowie.
              </div>
            ) : (
              <div className="space-y-2">
                {[...activeBucket.invDirect, ...activeBucket.invSub].map((inv) => (
                  <div
                    key={inv.id || inv.invoice_number}
                    className="p-3.5 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-black text-blue-700">{inv.invoice_number}</span>
                        <span className="text-slate-700">
                          {inv.vendor_name || inv.vendor_nip} · {inv.invoice_date}
                        </span>
                      </div>
                      <div className="text-[11px] mt-0.5 font-semibold text-emerald-700 flex flex-wrap items-center gap-2">
                        <span>
                          {inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING'
                            ? 'Usługa podwykonawcy — oczekuje na zatwierdzenie'
                            : 'Zatwierdzona do kosztów budowy'}
                        </span>
                        <span className={inv.manager_signature?.is_signed ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-bold'}>
                          · {inv.manager_signature?.is_signed
                            ? `✓ Potwierdził kierownik${inv.manager_signature.signed_by ? ` (${inv.manager_signature.signed_by})` : ''}`
                            : '❌ Czeka na podpis kierownika'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right font-mono">
                        <div className="text-xs font-black text-slate-900">
                          {(inv.total_net_ksef || 0).toFixed(2)} zł
                        </div>
                        <div className="text-[10px] text-slate-500">{inv.item_matches?.length || 0} poz.</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(inv)}
                        className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 cursor-pointer transition"
                      >
                        Otwórz fakturę
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Gałąź 2b: Do wyjaśnienia trybu (brak WZ i nagrania) */}
          {activeBucket.invNeedsClass.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-rose-800">
                  Do wyjaśnienia trybu (brak WZ i nagrania) ({activeBucket.invNeedsClass.length})
                </h3>
                <span className="text-[11px] text-slate-400">
                  Nieznany tryb dostawcy — wgraj WZ lub zatwierdź wyjątek bez WZ
                </span>
              </div>
              <div className="space-y-2">
                {activeBucket.invNeedsClass.map((inv) => (
                  <div
                    key={inv.id || inv.invoice_number}
                    className="p-3.5 border border-rose-200 bg-rose-50/30 rounded-xl flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-black text-blue-700">{inv.invoice_number}</span>
                        <span className="text-slate-700">
                          {inv.vendor_name || inv.vendor_nip} · {inv.invoice_date}
                        </span>
                      </div>
                      <div className="text-[11px] mt-0.5 font-semibold text-rose-700">
                        Do wyjaśnienia trybu (brak WZ i nagrania)
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right font-mono">
                        <div className="text-xs font-black text-slate-900">
                          {(inv.total_net_ksef || 0).toFixed(2)} zł
                        </div>
                        <div className="text-[10px] text-slate-500">{inv.item_matches?.length || 0} poz.</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(inv)}
                        className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 cursor-pointer transition"
                      >
                        Otwórz fakturę
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Gałąź 3: Otwarte WZ oczekujące na fakturę */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold text-slate-900">
              Otwarte WZ oczekujące na fakturę ({activeBucket.openWz.length})
            </h3>
            {activeBucket.openWz.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                Brak otwartych dokumentów WZ na tej budowie.
              </div>
            ) : (
              <div className="space-y-2">
                {activeBucket.openWz.map((del) => (
                  <div
                    key={del.reconciliation_id}
                    className="p-3 border border-slate-200 rounded-xl flex items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-900">{del.metadata.source_wz_id}</span>
                        <span className="text-slate-600">{del.parties.vendor.name}</span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {del.metadata.document_date || (del.metadata.created_at || '').slice(0, 10)} · {del.items?.length || 0} poz.
                        </span>
                        {del.manager_signature?.is_signed ? (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            ✓ Potwierdził kierownik{del.manager_signature.signed_by ? ` (${del.manager_signature.signed_by})` : ''}
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-rose-600">
                            ❌ Czeka na podpis kierownika
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {(del.items || []).map((i) => i.raw.name).join(', ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {del.financial_summary.total_net_wz.toFixed(2)} zł
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenWz(del)}
                        className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 cursor-pointer transition"
                      >
                        Podgląd WZ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Gałąź 4: Paragony i koszty napraw (site_expenses) */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h3 className="text-xs font-extrabold text-slate-900">
                🧾 Paragony i koszty napraw ({activeBucket.expenses.length})
              </h3>
              <span className="text-[11px] text-slate-400">
                Pozycje 🔧 Z WZ / Z FV rozliczają się normalnie wyżej i nie dublują sumy faktur
              </span>
            </div>

            {activeBucket.expenses.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                Brak paragonów i kosztów napraw dla tej budowy.
              </div>
            ) : (
              <div className="space-y-2">
                {activeBucket.expenses.map((exp) => {
                  const status = exp.approval_status || 'APPROVED';
                  const isFromDoc =
                    exp.source_type === 'WZ_REPAIR' ||
                    exp.source_type === 'FV_REPAIR' ||
                    exp.source_type === 'KSEF_VOICE_REPAIR';

                  return (
                    <div
                      key={exp.id}
                      className="p-3.5 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900">{exp.title}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              status === 'PENDING_CONSERVATOR'
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : status === 'REJECTED'
                                ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            }`}
                          >
                            {status === 'PENDING_CONSERVATOR'
                              ? '⏳ Oczekuje na akceptację konserwatora'
                              : status === 'REJECTED'
                              ? '❌ Odrzucone przez konserwatora'
                              : '✅ Zaakceptowane przez konserwatora'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold border border-slate-200">
                            {isFromDoc ? '🔧 Z WZ / Z FV' : '🧾 Paragon'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {exp.date || '-'} · {exp.vendor_name || 'Sklep ?'}
                          {exp.linked_doc_no ? ` · Dok: ${exp.linked_doc_no}` : ''}
                        </div>
                        {exp.notes && (
                          <div className="text-[11px] text-slate-600 italic">
                            💬 {exp.notes}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {exp.awaiting_amount || !exp.amount
                            ? 'Oczekuje na KSeF'
                            : `${Number(exp.amount).toFixed(2)} zł`}
                        </span>
                        {exp.source_file?.storage_path && onOpenOriginal && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenOriginal({
                                storagePath: exp.source_file!.storage_path,
                                fileName: exp.source_file!.file_name,
                                mimeType: exp.source_file!.mime_type,
                                title: `${activeBucket.name} — ${exp.linked_doc_no || exp.title}`,
                              })
                            }
                            className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition"
                          >
                            👁️ Oryginał
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
        </div>
      )}
    </div>
  );
}
