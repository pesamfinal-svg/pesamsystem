// src/components/biuro/BiuroInvoicesPanel.tsx
'use client';

import React, { useMemo, useState } from 'react';
import type { KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import { getInvoiceStatusMeta } from '@/lib/biuro/document-labels';

export interface SavedInvoiceRecord extends KSeFMatchResult {
  id?: string;
  updated_at?: string;
}

interface Props {
  invoices: SavedInvoiceRecord[];
  sites: Array<{ id: string; name: string; location?: string }>;
  onRefresh: () => void;
  onOpenInvoice: (invoice: SavedInvoiceRecord) => void;
}

type InvoiceSegment = 'ALL' | 'DIRECT_KSEF' | 'WITH_WZ' | 'SUBCONTRACTOR';

export default function BiuroInvoicesPanel({
  invoices,
  onRefresh,
  onOpenInvoice,
}: Props) {
  const [segment, setSegment] = useState<InvoiceSegment>('ALL');
  const [onlyNeedsDecision, setOnlyNeedsDecision] = useState(false);
  const [search, setSearch] = useState('');
  const [recalculating, setRecalculating] = useState(false);

  const isSubcontractor = (inv: SavedInvoiceRecord) =>
    inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING' ||
    inv.overall_status === 'SUBCONTRACTOR_SERVICE_APPROVED' ||
    inv.invoice_category === 'SUBCONTRACTOR_SERVICE';

  const isWithWz = (inv: SavedInvoiceRecord) =>
    !isSubcontractor(inv) &&
    (inv.overall_status === 'FULLY_MATCHED' ||
      inv.overall_status === 'PARTIAL_MATCH' ||
      inv.overall_status === 'PRICE_DISCREPANCY');

  const isDirectNoWz = (inv: SavedInvoiceRecord) =>
    !isSubcontractor(inv) &&
    (inv.overall_status === 'DIRECT_INVOICE_VOICE_CONFIRMED' ||
      inv.overall_status === 'DIRECT_INVOICE_APPROVED' ||
      inv.overall_status === 'MISSING_WZ_ITEMS');

  const needsDecision = (inv: SavedInvoiceRecord) =>
    inv.overall_status === 'PARTIAL_MATCH' ||
    inv.overall_status === 'PRICE_DISCREPANCY' ||
    inv.overall_status === 'MISSING_WZ_ITEMS' ||
    inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING';

  const countDirect = useMemo(() => invoices.filter(isDirectNoWz).length, [invoices]);
  const countWithWz = useMemo(() => invoices.filter(isWithWz).length, [invoices]);
  const countSub = useMemo(() => invoices.filter(isSubcontractor).length, [invoices]);
  const countDecision = useMemo(() => invoices.filter(needsDecision).length, [invoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (segment === 'DIRECT_KSEF' && !isDirectNoWz(inv)) return false;
      if (segment === 'WITH_WZ' && !isWithWz(inv)) return false;
      if (segment === 'SUBCONTRACTOR' && !isSubcontractor(inv)) return false;
      if (onlyNeedsDecision && !needsDecision(inv)) return false;
      if (q) {
        const hay = `${inv.invoice_number} ${inv.vendor_name || ''} ${inv.vendor_nip || ''} ${inv.target_site || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [invoices, segment, onlyNeedsDecision, search]);

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Usunąć tę fakturę z listy rozliczeń?')) return;
    await fetch(`/api/biuro/reconciled-invoices?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    onRefresh();
  };

  const handleRecalculate = async () => {
    setRecalculating(true);
    try {
      await fetch('/api/biuro/reconciled-invoices', { method: 'POST' });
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
            onClick={() => setSegment('SUBCONTRACTOR')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              segment === 'SUBCONTRACTOR' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Usługowe / Podwykonawcy ({countSub})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

      {/* Tabela faktur */}
      {filtered.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-500 space-y-1">
          <div className="font-bold text-slate-700 text-sm">Brak faktur spełniających kryteria</div>
          <p>Zmień filtr lub wgraj dokument w zakładce „Wgraj dokumenty”.</p>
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
                const statusMeta = getInvoiceStatusMeta(inv.overall_status);
                const sub = isSubcontractor(inv);
                const direct = isDirectNoWz(inv);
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

                    <td className="p-3.5">
                      {inv.target_site ? (
                        <span className="font-semibold text-slate-800">{inv.target_site}</span>
                      ) : (
                        <span className="text-amber-700 font-semibold">Do wyboru</span>
                      )}
                    </td>

                    <td className="p-3.5 text-[11px]">
                      {sub ? (
                        <span className="text-indigo-700 font-semibold">Usługa podwykonawcy (bez WZ)</span>
                      ) : direct ? (
                        <div className="space-y-0.5">
                          {inv.matched_driver_note ? (
                            <div className="text-emerald-700 font-semibold">
                              ✓ Meldunek: {inv.matched_driver_note.driver_name}
                            </div>
                          ) : (
                            <div className="text-slate-500">Brak meldunku kierowcy</div>
                          )}
                          {inv.overall_status !== 'DIRECT_INVOICE_APPROVED' && (
                            <div className="text-slate-400">Czeka na kierownika budowy</div>
                          )}
                        </div>
                      ) : linkedWzs.length > 0 ? (
                        <div className="font-mono text-slate-700">
                          {linkedWzs.slice(0, 3).join(', ')}
                          {linkedWzs.length > 3 ? ` (+${linkedWzs.length - 3})` : ''}
                        </div>
                      ) : (
                        <span className="text-rose-600 font-semibold">Brak dopasowanych WZ</span>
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
                      <div className="inline-flex items-center gap-1.5">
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
