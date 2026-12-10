// src/components/biuro/BiuroInvoiceModal.tsx
'use client';

import React, { useState } from 'react';
import type { SavedInvoiceRecord } from './BiuroInvoicesPanel';
import InvoiceReconciliationCard from './InvoiceReconciliationCard';
import BiuroV2GraphInspector from './BiuroV2GraphInspector';
import { isDirectNoWzInvoice, isSubcontractorInvoice } from '@/lib/biuro/document-labels';
import type { OriginalViewerTarget } from './BiuroOriginalViewer';

interface SiteOption {
  id: string;
  name: string;
  location?: string;
}

interface Props {
  invoice: SavedInvoiceRecord;
  sites: SiteOption[];
  v2Enabled?: boolean;
  backToWzLabel?: string | null;
  onBackToWz?: () => void;
  onClose: () => void;
  onUpdated: () => void;
  onDelete: (id: string) => void;
  onOpenOriginal?: (target: OriginalViewerTarget) => void;
  onOpenWz?: (reconciliationId: string) => void;
}

export default function BiuroInvoiceModal({
  invoice,
  sites,
  v2Enabled = false,
  backToWzLabel,
  onBackToWz,
  onClose,
  onUpdated,
  onDelete,
  onOpenOriginal,
  onOpenWz,
}: Props) {
  const [modalTab, setModalTab] = useState<'V1' | 'V2'>('V1');
  const effectiveModalTab = v2Enabled ? modalTab : 'V1';
  const sourceFile = invoice.source_file;
  const v2DocId = invoice.id || invoice.invoice_number;
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Nagłówek modalu */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            {onBackToWz && (
              <button
                type="button"
                onClick={onBackToWz}
                className="text-xs font-bold text-blue-700 hover:text-blue-800 cursor-pointer mb-1 inline-flex items-center gap-1"
              >
                <span>← Wróć do dokumentu WZ {backToWzLabel || ''}</span>
              </button>
            )}
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-lg font-black text-slate-900">
                {invoice.invoice_number}
              </span>
              {invoice.ksef_id && (
                <span className="px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 font-mono text-[11px] font-semibold">
                  KSeF: {invoice.ksef_id}
                </span>
              )}
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  invoice.manager_signature?.is_signed
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                {invoice.manager_signature?.is_signed
                  ? `✓ Potwierdził kierownik${invoice.manager_signature.signed_by ? ` (${invoice.manager_signature.signed_by})` : ''}`
                  : '❌ Czeka na podpis kierownika'}
              </span>
            </div>
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-3">
              <span className="font-semibold text-slate-900">
                {invoice.vendor_name || invoice.vendor_nip}
              </span>
              <span className="font-mono text-slate-500">NIP: {invoice.vendor_nip || 'brak'}</span>
              <span className="font-mono text-slate-500">Data: {invoice.invoice_date}</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {sourceFile?.storage_path && onOpenOriginal && (
              sourceFile.deleted_at ? (
                <span className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-400">
                  Skany usunięto po 60 dniach
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onOpenOriginal({
                      storagePath: sourceFile.storage_path,
                      fileName: sourceFile.file_name,
                      mimeType: sourceFile.mime_type,
                      title: `Faktura ${invoice.invoice_number}`,
                    })
                  }
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-blue-50 border border-blue-200 text-xs font-bold text-blue-700 shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                >
                  <span>👁️</span>
                  <span>Podgląd oryginału</span>
                </button>
              )
            )}
            <div className="text-right font-mono">
              <div className="text-base font-black text-slate-900">
                {(invoice.total_net_ksef || 0).toFixed(2)} zł{' '}
                <span className="text-xs font-semibold text-slate-500">netto</span>
              </div>
              {isDirectNoWzInvoice(invoice) ? (
                <div className="text-xs font-semibold text-sky-700">
                  ⚡ Zakup bezpośredni (bez WZ)
                </div>
              ) : isSubcontractorInvoice(invoice) ? (
                <div className="text-xs font-semibold text-indigo-700">
                  👷 Usługa podwykonawcy (bez WZ)
                </div>
              ) : (
                <div className="text-xs font-semibold text-emerald-700">
                  Pokryte z WZ: {(invoice.total_net_wz_matched || 0).toFixed(2)} zł
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 font-bold flex items-center justify-center cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Pasek zakładek: V1 vs Metadane i Nici V2 (widoczny wyłącznie w trybie Silnika V2) */}
        {v2Enabled && (
          <div className="px-6 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setModalTab('V1')}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                  effectiveModalTab === 'V1' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                📋 Rozliczenie faktury
              </button>
              <button
                type="button"
                onClick={() => setModalTab('V2')}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                  effectiveModalTab === 'V2' ? 'bg-indigo-700 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🕸️ Metadane & Nici V2
              </button>
            </div>
            <span className="text-[11px] text-slate-500">
              Zobacz metadane, wyliczone nici powiązań oraz plan i akcje Mózgu V2 dla tej faktury.
            </span>
          </div>
        )}

        {/* Treść modalu */}
        <div className="p-5 overflow-y-auto bg-slate-50/50 space-y-4">
          {effectiveModalTab === 'V2' ? (
            <BiuroV2GraphInspector
              sourceCollection="reconciled_invoices"
              sourceDocId={v2DocId}
              isInvoice
              onV2ActionCompleted={onUpdated}
              onOpenPeerDoc={(peerCol, peerId) => {
                if (peerCol === 'reconciled_deliveries' && onOpenWz) {
                  onOpenWz(peerId);
                }
              }}
            />
          ) : (
            <>
              {invoice.is_multi_site && Array.isArray(invoice.site_allocations) && invoice.site_allocations.length > 1 && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-indigo-950">
                      🔀 Podział faktury zbiorczej na budowy ({invoice.site_allocations.length})
                    </span>
                    <span className="font-mono text-xs font-black text-indigo-900">
                      Razem: {(invoice.total_net_ksef || 0).toFixed(2)} zł netto
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {invoice.site_allocations.map((alloc, i) => (
                      <div
                        key={`${alloc.site_id || 'UNASSIGNED'}-${i}`}
                        className="rounded-lg border border-indigo-200 bg-white px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{alloc.site_name}</div>
                          {alloc.wz_numbers.length > 0 && (
                            <div className="text-[10px] text-slate-500 truncate">
                              WZ: {alloc.wz_numbers.join(', ')}
                            </div>
                          )}
                        </div>
                        <div className="text-right font-mono shrink-0">
                          <div className="font-black text-slate-900">{alloc.allocated_net.toFixed(2)} zł</div>
                          <div className="text-[10px] text-indigo-700 font-bold">{alloc.share_pct}%</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  {invoice.transport_resolution && (
                    <div className="text-[11px] text-sky-900 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1.5">
                      🚚 {invoice.transport_resolution.explanation_pl}
                    </div>
                  )}
                </div>
              )}

              {Array.isArray(invoice.resolved_pre_invoice_links) && invoice.resolved_pre_invoice_links.length > 0 && (
                <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-3.5 py-2.5 text-xs text-teal-950 space-y-1">
                  <div className="font-black">📋 Powiązano z dokumentem rezerwacji / wydania przed fakturą:</div>
                  {invoice.resolved_pre_invoice_links.map((lk, idx) => (
                    <div key={idx} className="font-mono text-[11px]">
                      {lk.invoice_wz_ref ? `${lk.invoice_wz_ref} → ` : ''}
                      <strong>{lk.matched_doc_number}</strong>
                      {lk.matched_doc_title ? ` (${lk.matched_doc_title})` : ''}
                      {lk.discount_pct > 0 ? ` · rabat -${lk.discount_pct.toFixed(1)}%` : ''}
                    </div>
                  ))}
                </div>
              )}

              <InvoiceReconciliationCard
                result={invoice}
                sites={sites}
                onUpdated={onUpdated}
                onOpenWz={onOpenWz}
              />
            </>
          )}
        </div>

        {/* Stopka modalu */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            {invoice.id && (
              <button
                type="button"
                onClick={() => onDelete(invoice.id!)}
                className="px-3 py-1.5 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 rounded-lg text-xs font-bold cursor-pointer transition"
              >
                Usuń fakturę
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold cursor-pointer transition"
          >
            Zamknij
          </button>
        </div>
      </div>
    </div>
  );
}
