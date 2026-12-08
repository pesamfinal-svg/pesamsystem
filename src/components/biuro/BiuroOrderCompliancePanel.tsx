'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import type { SavedInvoiceRecord } from './BiuroInvoicesPanel';
import type { DriverNoteRecord } from './BiuroDriverNotesPanel';
import {
  buildOrderComplianceCsv,
  buildOrderComplianceReport,
  DEFAULT_DAYS_AFTER,
  DEFAULT_DAYS_BEFORE,
  DEFAULT_MINOR_THRESHOLD_NET,
  type OrderComplianceStatus,
  type SystemOrderRecord,
} from '@/lib/biuro/order-compliance';
import {
  collectAvailableBillingMonths,
  getInvoiceUniqueKey,
  resolveDefaultBillingMonth,
} from '@/lib/biuro/invoice-constellation';
import { getNextYearMonth, getPreviousYearMonth } from '@/lib/biuro/date-utils';

interface SiteOption {
  id: string;
  name: string;
  location?: string;
}

interface Props {
  orders: SystemOrderRecord[];
  deliveries: ReconciledDelivery[];
  invoices: SavedInvoiceRecord[];
  driverNotes?: DriverNoteRecord[];
  siteExpenses?: SiteExpenseRecord[];
  sites: SiteOption[];
  closedMonths?: string[];
  onOpenWz: (delivery: ReconciledDelivery) => void;
  onOpenInvoice: (invoice: SavedInvoiceRecord) => void;
  onRefresh?: () => void;
}

const EXCEPTIONS_STORAGE_KEY = 'pesam_biuro_order_compliance_exceptions_v1';

type StatusFilter = 'ALL' | OrderComplianceStatus;

function formatPln(val: number): string {
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

function getStatusBadge(status: OrderComplianceStatus) {
  switch (status) {
    case 'NO_ORDER':
      return {
        label: '🔴 Poza systemem',
        cls: 'bg-rose-100 text-rose-800 border-rose-300',
      };
    case 'ADDON_OR_MINOR':
      return {
        label: '🟡 Dokupka / drobny',
        cls: 'bg-amber-100 text-amber-900 border-amber-300',
      };
    case 'MATCHED_ORDER':
      return {
        label: '🟢 Z zamówienia',
        cls: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      };
    case 'JUSTIFIED_EXCEPTION':
      return {
        label: '🛡️ Wyjątek / awaria',
        cls: 'bg-slate-200 text-slate-800 border-slate-300',
      };
  }
}

export default function BiuroOrderCompliancePanel({
  orders,
  deliveries,
  invoices,
  driverNotes = [],
  siteExpenses = [],
  sites,
  closedMonths = [],
  onOpenWz,
  onOpenInvoice,
  onRefresh,
}: Props) {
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
  const [daysBefore, setDaysBefore] = useState<number>(DEFAULT_DAYS_BEFORE);
  const [minorThresholdNet, setMinorThresholdNet] = useState<number>(DEFAULT_MINOR_THRESHOLD_NET);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('NO_ORDER');
  const [driverFilter, setDriverFilter] = useState<string>('ALL');
  const [siteFilter, setSiteFilter] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');
  const [justifiedIds, setJustifiedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!userPickedMonth && defaultMonth) {
      setSelectedMonth(defaultMonth);
    }
  }, [defaultMonth, userPickedMonth]);

  // Wczytaj zapisane lokalnie oznaczenia wyjątków/awarii (zero mutacji księgowych)
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(EXCEPTIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setJustifiedIds(parsed.filter((x): x is string => typeof x === 'string'));
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleJustified = (rowId: string) => {
    setJustifiedIds(prev => {
      const next = prev.includes(rowId) ? prev.filter(id => id !== rowId) : [...prev, rowId];
      try {
        window.localStorage.setItem(EXCEPTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const report = useMemo(
    () =>
      buildOrderComplianceReport({
        orders,
        deliveries,
        invoices,
        driverNotes,
        siteExpenses,
        sites,
        selectedMonth,
        daysBefore,
        daysAfter: DEFAULT_DAYS_AFTER,
        minorThresholdNet,
        justifiedIds,
      }),
    [
      orders,
      deliveries,
      invoices,
      driverNotes,
      siteExpenses,
      sites,
      selectedMonth,
      daysBefore,
      minorThresholdNet,
      justifiedIds,
    ]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.rows.filter(r => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (driverFilter !== 'ALL' && r.driverName !== driverFilter) return false;
      if (siteFilter !== 'ALL' && r.siteId !== siteFilter) return false;
      if (q) {
        const hay = `${r.documentNumber} ${r.siteName} ${r.driverName} ${r.vendorName} ${r.itemsPreview} ${r.matchedOrderId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [report.rows, statusFilter, driverFilter, siteFilter, search]);

  const handleStepMonth = (delta: -1 | 1) => {
    setUserPickedMonth(true);
    if (selectedMonth === 'ALL') {
      setSelectedMonth(defaultMonth || availableMonths[0] || 'ALL');
      return;
    }
    const next = delta < 0 ? getPreviousYearMonth(selectedMonth) : getNextYearMonth(selectedMonth);
    if (next) setSelectedMonth(next);
  };

  const handleExportCsv = () => {
    const csv = buildOrderComplianceCsv(report);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pesam_zamowienia_vs_zakupy_${selectedMonth === 'ALL' ? 'calosc' : selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenDocument = (reconciliationId?: string, invoiceKey?: string) => {
    if (reconciliationId) {
      const found = deliveries.find(d => d.reconciliation_id === reconciliationId);
      if (found) onOpenWz(found);
      return;
    }
    if (invoiceKey) {
      const found = invoices.find(i => getInvoiceUniqueKey(i) === invoiceKey);
      if (found) onOpenInvoice(found);
    }
  };

  return (
    <div className="space-y-5">
      {/* Nagłówek + pasek sterowania */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-black text-slate-900">
              🛒 Zamówienia vs Zakupy — Kontrola dyscypliny
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
              Audyt operacyjny · nie wpływa na rozliczenia
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Porównuje zamówienia złożone przez kierowników w systemie (<code>orders</code>) z realnymi zakupami materiałowymi (WZ, Direct KSeF, paragony), żeby wyłapać zakupy „na telefon”.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Wybór miesiąca */}
          <div className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 border border-slate-300 gap-0.5">
            <button
              type="button"
              onClick={() => handleStepMonth(-1)}
              className="px-2 py-1 rounded-lg text-xs font-black text-slate-700 hover:bg-white cursor-pointer"
            >
              ◀
            </button>
            <select
              aria-label="Miesiąc raportu"
              value={selectedMonth}
              onChange={e => {
                setUserPickedMonth(true);
                setSelectedMonth(e.target.value);
              }}
              className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono font-black text-slate-900 outline-none cursor-pointer"
            >
              {availableMonths.map(m => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
              <option value="ALL">Całość</option>
            </select>
            <button
              type="button"
              onClick={() => handleStepMonth(1)}
              className="px-2 py-1 rounded-lg text-xs font-black text-slate-700 hover:bg-white cursor-pointer"
            >
              ▶
            </button>
          </div>

          {/* Okno czasowe */}
          <select
            aria-label="Okno dopasowania dni"
            value={daysBefore}
            onChange={e => setDaysBefore(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
            title="Ile dni wstecz szukać zamówienia dla tej budowy"
          >
            <option value={3}>Okno: −3/+1 dni</option>
            <option value={7}>Okno: −7/+1 dni</option>
            <option value={14}>Okno: −14/+1 dni</option>
          </select>

          {/* Próg drobnej dokupki */}
          <select
            aria-label="Próg drobnej dokupki"
            value={minorThresholdNet}
            onChange={e => setMinorThresholdNet(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
            title="Zakupy bez zamówienia poniżej tego progu traktuj jako drobną dokupkę"
          >
            <option value={0}>Próg drobnych: brak (0 zł)</option>
            <option value={150}>Drobne &lt; 150 zł</option>
            <option value={300}>Drobne &lt; 300 zł</option>
            <option value={500}>Drobne &lt; 500 zł</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
          >
            📥 Eksport CSV dla Szefa
          </button>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition"
            >
              Odśwież
            </button>
          )}
        </div>
      </div>

      {/* Karty KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Zgodność z systemem
          </div>
          <div
            className={`text-2xl font-black font-mono mt-1 ${
              report.compliancePct >= 85
                ? 'text-emerald-700'
                : report.compliancePct >= 65
                ? 'text-amber-700'
                : 'text-rose-700'
            }`}
          >
            {report.compliancePct}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {report.matchedCount} z zamówienia · {report.addonOrMinorCount} dokupki/drobne
          </div>
        </div>

        <div className="bg-rose-50/70 rounded-2xl border border-rose-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
            🔴 Poza systemem („Na telefon”)
          </div>
          <div className="text-2xl font-black font-mono text-rose-800 mt-1">
            {report.noOrderCount} szt.
          </div>
          <div className="text-[11px] font-mono font-bold text-rose-700 mt-1">
            Łącznie {formatPln(report.noOrderNet)} netto
          </div>
        </div>

        <div className="bg-amber-50/60 rounded-2xl border border-amber-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
            🟡 Dokupki / drobne (&lt; {minorThresholdNet} zł)
          </div>
          <div className="text-2xl font-black font-mono text-amber-900 mt-1">
            {report.addonOrMinorCount} szt.
          </div>
          <div className="text-[11px] text-amber-800/80 mt-1">
            Dobrane przy zamówieniu lub drobne zakupy
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Zamówienia w sklepie / Zakupy
          </div>
          <div className="text-2xl font-black font-mono text-slate-900 mt-1">
            {report.totalOrdersInPeriod} / {report.totalPurchases}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Wartość zakupów: {formatPln(report.totalPurchasesNet)}
          </div>
        </div>
      </div>

      {/* Dwa rankingi obok siebie: Kierowcy + Budowy */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Ranking Kierowców */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              🚚 Ranking wg Kierowcy (kliknij aby przefiltrować)
            </h3>
            {driverFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setDriverFilter('ALL')}
                className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
              >
                Wyczyść filtr kierowcy ✕
              </button>
            )}
          </div>
          {report.driverStats.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Brak zakupów w wybranym okresie.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 text-[10px] uppercase font-bold text-slate-500 border-b border-slate-200">
                    <th className="p-3">Kierowca</th>
                    <th className="p-3 text-right">Zakupy</th>
                    <th className="p-3 text-right">Z zam.</th>
                    <th className="p-3 text-right">🔴 Poza syst.</th>
                    <th className="p-3 text-right">Kwota poza</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.driverStats.map(d => {
                    const isSelected = driverFilter === d.driverName;
                    return (
                      <tr
                        key={d.driverName}
                        onClick={() =>
                          setDriverFilter(curr => (curr === d.driverName ? 'ALL' : d.driverName))
                        }
                        className={`cursor-pointer transition ${
                          isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="p-3 font-bold text-slate-900">
                          <div>{d.driverName}</div>
                          <div className="mt-1 h-1.5 w-28 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                d.noOrderPct >= 40
                                  ? 'bg-rose-500'
                                  : d.noOrderPct > 0
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                              }`}
                              style={{ width: `${Math.max(6, d.compliancePct)}%` }}
                            />
                          </div>
                        </td>
                        <td className="p-3 text-right font-mono">{d.totalPurchases}</td>
                        <td className="p-3 text-right font-mono text-emerald-700 font-bold">
                          {d.matchedCount}
                        </td>
                        <td className="p-3 text-right font-mono">
                          {d.noOrderCount > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-black">
                              {d.noOrderCount} ({d.noOrderPct}%)
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-bold">0</span>
                          )}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">
                          {d.noOrderNet > 0 ? formatPln(d.noOrderNet) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Ranking Budów */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              🏗️ Ranking wg Budowy (kliknij aby przefiltrować)
            </h3>
            {siteFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSiteFilter('ALL')}
                className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
              >
                Wyczyść filtr budowy ✕
              </button>
            )}
          </div>
          {report.siteStats.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Brak danych dla budów w wybranym okresie.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 text-[10px] uppercase font-bold text-slate-500 border-b border-slate-200">
                    <th className="p-3">Budowa / Zamawiający</th>
                    <th className="p-3 text-right">Zam. w syst.</th>
                    <th className="p-3 text-right">Zakupy</th>
                    <th className="p-3 text-right">🔴 Poza syst.</th>
                    <th className="p-3 text-right">Kwota poza</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.siteStats.map(s => {
                    const isSelected = siteFilter === s.siteId;
                    return (
                      <tr
                        key={s.siteId}
                        onClick={() =>
                          setSiteFilter(curr => (curr === s.siteId ? 'ALL' : s.siteId))
                        }
                        className={`cursor-pointer transition ${
                          isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="p-3">
                          <div className="font-bold text-slate-900">{s.siteName}</div>
                          {s.orderedByNames.length > 0 && (
                            <div className="text-[10px] text-slate-500 truncate max-w-[200px]">
                              Zamawiali: {s.orderedByNames.join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-blue-700">
                          {s.ordersCount}
                        </td>
                        <td className="p-3 text-right font-mono">{s.totalPurchases}</td>
                        <td className="p-3 text-right font-mono">
                          {s.noOrderCount > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-black">
                              {s.noOrderCount} ({s.noOrderPct}%)
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-bold">0</span>
                          )}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">
                          {s.noOrderNet > 0 ? formatPln(s.noOrderNet) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Szczegółowa lista zakupów */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'NO_ORDER', label: `🔴 Poza systemem (${report.noOrderCount})` },
                { id: 'ADDON_OR_MINOR', label: `🟡 Dokupki/Drobne (${report.addonOrMinorCount})` },
                { id: 'MATCHED_ORDER', label: `🟢 Z zamówienia (${report.matchedCount})` },
                { id: 'JUSTIFIED_EXCEPTION', label: `🛡️ Wyjątki (${report.justifiedCount})` },
                { id: 'ALL', label: `Wszystkie (${report.totalPurchases})` },
              ] as Array<{ id: StatusFilter; label: string }>
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Szukaj dok., kierowcy, budowy, materiału..."
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs w-64 outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {filteredRows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Brak zakupów spełniających wybrane filtry.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[10px] uppercase font-bold text-slate-500 border-b border-slate-200">
                  <th className="p-3">Data / Dokument</th>
                  <th className="p-3">Budowa</th>
                  <th className="p-3">Kierowca</th>
                  <th className="p-3">Dostawca / Materiały</th>
                  <th className="p-3 text-right">Kwota netto</th>
                  <th className="p-3">Ocena i powiązanie</th>
                  <th className="p-3 text-right">Akcje</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map(row => {
                  const badge = getStatusBadge(row.status);
                  const isJustified = row.status === 'JUSTIFIED_EXCEPTION';
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70 align-top">
                      <td className="p-3">
                        <div className="font-mono font-black text-slate-900">{row.documentNumber}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {row.date || 'brak daty'} ·{' '}
                          {row.kind === 'WZ'
                            ? 'WZ'
                            : row.kind === 'DIRECT_KSEF'
                            ? 'Direct KSeF'
                            : 'Paragon'}
                        </div>
                      </td>
                      <td className="p-3 font-semibold text-slate-800">{row.siteName}</td>
                      <td className="p-3 font-semibold text-slate-900">{row.driverName}</td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-900">{row.vendorName}</div>
                        {row.itemsPreview && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[260px]">
                            {row.itemsPreview}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-slate-900">
                        {formatPln(row.amountNet)}
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <div className="text-[11px] text-slate-600 mt-1">{row.reason}</div>
                        {row.matchedOrderBy && (
                          <div className="text-[10px] text-slate-500">
                            Zamówił: {row.matchedOrderBy} ({row.matchedOrderDate})
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                          {(row.reconciliationId || row.invoiceKey) && (
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenDocument(row.reconciliationId, row.invoiceKey)
                              }
                              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                            >
                              {row.reconciliationId ? 'Podgląd WZ' : 'Podgląd FV'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleJustified(row.id)}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                              isJustified
                                ? 'bg-slate-800 text-white border-slate-800 hover:bg-slate-700'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                            title="Wyłącz ten zakup ze statystyki 'poza systemem' (bez wpływu na księgowość)"
                          >
                            {isJustified ? 'Cofnij wyjątek' : 'Awaria / wyjątek'}
                          </button>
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
    </div>
  );
}
