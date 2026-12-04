// src/components/biuro/BiuroInvoicesPanel.tsx
'use client';

import React, { useMemo, useState } from 'react';
import type { KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import {
  getInvoiceStatusMeta,
  getSiteConfidenceMeta,
  isDirectNoWzInvoice,
  isNeedsClassificationInvoice,
  isSubcontractorInvoice,
  isWithWzInvoice,
} from '@/lib/biuro/document-labels';
import type { OriginalViewerTarget } from './BiuroOriginalViewer';

export interface SavedInvoiceRecord extends KSeFMatchResult {
  id?: string;
  updated_at?: string;
}

interface Props {
  invoices: SavedInvoiceRecord[];
  sites: Array<{ id: string; name: string; location?: string }>;
  onRefresh: () => void;
  onOpenInvoice: (invoice: SavedInvoiceRecord) => void;
  onOpenOriginal?: (target: OriginalViewerTarget) => void;
  onGoToUpload?: () => void;
}

type InvoiceSegment = 'ALL' | 'DIRECT_KSEF' | 'WITH_WZ' | 'NEEDS_CLASSIFICATION' | 'SUBCONTRACTOR';

export default function BiuroInvoicesPanel({
  invoices,
  onRefresh,
  onOpenInvoice,
  onOpenOriginal,
  onGoToUpload,
}: Props) {
  const [segment, setSegment] = useState<InvoiceSegment>('ALL');
  const [onlyNeedsDecision, setOnlyNeedsDecision] = useState(false);
  const [search, setSearch] = useState('');
  const [recalculating, setRecalculating] = useState(false);
  const [markingDirectNo, setMarkingDirectNo] = useState<string | null>(null);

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

  const handleMarkDirectException = async (inv: SavedInvoiceRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    setMarkingDirectNo(inv.invoice_number);
    try {
      await fetch('/api/biuro/reconciled-invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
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

                    <td className="p-3.5">
                      {inv.target_site ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-800">{inv.target_site}</span>
                          {(() => {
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
                          })()}
                        </div>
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
                          {inv.manager_signature?.is_signed ? (
                            <div className="text-emerald-700 font-semibold">
                              ✓ Potwierdził kierownik{inv.manager_signature.signed_by ? ` (${inv.manager_signature.signed_by})` : ''}
                            </div>
                          ) : (
                            <div className="text-amber-700">Czeka na kierownika budowy</div>
                          )}
                        </div>
                      ) : needsClass ? (
                        <div className="text-rose-700 font-semibold">
                          Do wyjaśnienia trybu (brak WZ i nagrania)
                        </div>
                      ) : linkedWzs.length > 0 ? (
                        <div className="font-mono text-slate-700">
                          {linkedWzs.slice(0, 3).join(', ')}
                          {linkedWzs.length > 3 ? ` (+${linkedWzs.length - 3})` : ''}
                        </div>
                      ) : (
                        <span className="text-amber-700 font-semibold">0 WZ w systemie · oczekuje na WZ</span>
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
