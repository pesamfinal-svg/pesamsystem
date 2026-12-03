// src/components/biuro/BiuroInvoicesPanel.tsx
'use client';

import React, { useState } from 'react';
import type { KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import { getDocumentNatureMeta, getInvoiceStatusMeta } from '@/lib/biuro/document-labels';
import InvoiceReconciliationCard from './InvoiceReconciliationCard';

export interface SavedInvoiceRecord extends KSeFMatchResult {
  id?: string;
  updated_at?: string;
}

interface Props {
  invoices: SavedInvoiceRecord[];
  sites: Array<{ id: string; name: string; location?: string }>;
  onRefresh: () => void;
}

type InvoiceFilter = 'ALL' | 'WITH_WZ' | 'DIRECT_KSEF' | 'SUBCONTRACTOR' | 'NEEDS_ATTENTION';

export default function BiuroInvoicesPanel({ invoices, sites, onRefresh }: Props) {
  const [filter, setFilter] = useState<InvoiceFilter>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const isSubcontractor = (inv: SavedInvoiceRecord) =>
    inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING' ||
    inv.overall_status === 'SUBCONTRACTOR_SERVICE_APPROVED' ||
    inv.invoice_category === 'SUBCONTRACTOR_SERVICE';

  const isWithWz = (inv: SavedInvoiceRecord) =>
    !isSubcontractor(inv) && (
      inv.overall_status === 'FULLY_MATCHED' ||
      inv.overall_status === 'PARTIAL_MATCH' ||
      inv.overall_status === 'PRICE_DISCREPANCY'
    );

  const isDirectNoWz = (inv: SavedInvoiceRecord) =>
    !isSubcontractor(inv) && (
      inv.overall_status === 'DIRECT_INVOICE_VOICE_CONFIRMED' ||
      inv.overall_status === 'DIRECT_INVOICE_APPROVED' ||
      inv.overall_status === 'MISSING_WZ_ITEMS'
    );

  const needsAttention = (inv: SavedInvoiceRecord) =>
    inv.overall_status === 'PARTIAL_MATCH' ||
    inv.overall_status === 'PRICE_DISCREPANCY' ||
    inv.overall_status === 'MISSING_WZ_ITEMS' ||
    inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING';

  const countWithWz = invoices.filter(isWithWz).length;
  const countDirect = invoices.filter(isDirectNoWz).length;
  const countSub = invoices.filter(isSubcontractor).length;
  const countAttention = invoices.filter(needsAttention).length;

  const filtered = invoices.filter(inv => {
    if (filter === 'WITH_WZ') return isWithWz(inv);
    if (filter === 'DIRECT_KSEF') return isDirectNoWz(inv);
    if (filter === 'SUBCONTRACTOR') return isSubcontractor(inv);
    if (filter === 'NEEDS_ATTENTION') return needsAttention(inv);
    return true;
  });

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Usunąć tę fakturę z listy rozliczeń?')) return;
    await fetch(`/api/biuro/reconciled-invoices?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    onRefresh();
  };

  const categoryBadge = (inv: SavedInvoiceRecord) => {
    const nature = getDocumentNatureMeta(
      isSubcontractor(inv) ? 'SUBCONTRACTOR_SERVICE' : (inv.invoice_category || 'MATERIAL_PURCHASE')
    );
    return (
      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${nature.badgeClass}`}>
        {nature.invoiceBadgeLabel}
      </span>
    );
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <span>🧾</span> Faktury KSeF & Usługi (`reconciled_invoices`)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Wyraźny podział na faktury powiązane z WZ, zakupy bezpośrednie kierowców bez WZ oraz usługi podwykonawców.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              filter === 'ALL' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Wszystkie ({invoices.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('WITH_WZ')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              filter === 'WITH_WZ' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            📦 Zakupowe z WZ ({countWithWz})
          </button>
          <button
            type="button"
            onClick={() => setFilter('DIRECT_KSEF')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              filter === 'DIRECT_KSEF' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            🎙️ Zakupowe bez WZ ({countDirect})
          </button>
          <button
            type="button"
            onClick={() => setFilter('SUBCONTRACTOR')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              filter === 'SUBCONTRACTOR' ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100'
            }`}
          >
            👷 Usługowe / Podwykonawcy ({countSub})
          </button>
          <button
            type="button"
            onClick={() => setFilter('NEEDS_ATTENTION')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              filter === 'NEEDS_ATTENTION' ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            ⚠️ Wymagają uwagi ({countAttention})
          </button>
          <button
            type="button"
            onClick={async () => {
              await fetch('/api/biuro/reconciled-invoices', { method: 'POST' });
              onRefresh();
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
          >
            🔄 Przelicz z WZ
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            ↻ Odśwież
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl space-y-2">
          <span className="text-3xl block">🧾</span>
          <div className="font-bold text-slate-700 text-sm">Brak faktur w tej kategorii</div>
          <p className="text-xs text-slate-500">
            Wgraj fakturę PDF lub JSON/XML KSeF w zakładce <b>1. Ingestia & Agenci A2A</b>, a pojawi się tutaj automatycznie.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((inv) => {
            const key = inv.id || inv.invoice_number;
            const isExpanded = expandedId === key;
            const statusMeta = getInvoiceStatusMeta(inv.overall_status);
            return (
              <div key={key} className="border border-slate-200 rounded-2xl overflow-hidden">
                <div
                  onClick={() => setExpandedId(isExpanded ? null : key)}
                  className="p-4 bg-slate-50/60 hover:bg-slate-100/70 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-slate-400 font-bold">{isExpanded ? '▼' : '▶'}</span>
                    <span className="font-mono font-black text-sm text-slate-900">{inv.invoice_number}</span>
                    {categoryBadge(inv)}
                    <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusMeta.pillClass}`}>
                      {statusMeta.shortLabel}
                    </span>
                    {inv.reconciliation_mode === 'TIER2_FALLBACK_BALANCE' && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-900 border border-sky-300 text-[10px] font-bold">
                        🧮 Tryb 2 (N-do-M)
                      </span>
                    )}
                    {inv.target_site && (
                      <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[11px] font-bold text-blue-800">
                        📍 {inv.target_site}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right font-mono text-xs">
                      <div className="font-bold text-slate-900">{(inv.total_net_ksef || 0).toFixed(2)} zł netto</div>
                      <div className="text-[10px] text-slate-500">{inv.vendor_name || inv.vendor_nip}</div>
                    </div>
                    {inv.id && (
                      <button
                        type="button"
                        onClick={(e) => handleDelete(inv.id!, e)}
                        className="px-2.5 py-1 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 rounded-lg text-[11px] font-bold transition cursor-pointer"
                      >
                        🗑️
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-4 border-t border-slate-200 bg-white">
                    <InvoiceReconciliationCard result={inv} sites={sites} onUpdated={onRefresh} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
