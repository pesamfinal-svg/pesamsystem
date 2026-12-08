// src/components/biuro/BiuroInvoiceModal.tsx
'use client';

import React from 'react';
import type { SavedInvoiceRecord } from './BiuroInvoicesPanel';
import InvoiceReconciliationCard from './InvoiceReconciliationCard';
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
  backToWzLabel,
  onBackToWz,
  onClose,
  onUpdated,
  onDelete,
  onOpenOriginal,
  onOpenWz,
}: Props) {
  const sourceFile = invoice.source_file;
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
              {isDirectNoWzInvoice(invoice) && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    invoice.manager_signature?.is_signed
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {invoice.manager_signature?.is_signed
                    ? `✓ Potwierdził kierownik${invoice.manager_signature.signed_by ? ` (${invoice.manager_signature.signed_by})` : ''}`
                    : 'Czeka na kierownika budowy'}
                </span>
              )}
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

        {/* Treść modalu: istniejący InvoiceReconciliationCard ze wszystkimi akcjami */}
        <div className="p-5 overflow-y-auto bg-slate-50/50">
          <InvoiceReconciliationCard
            result={invoice}
            sites={sites}
            onUpdated={onUpdated}
            onOpenWz={onOpenWz}
          />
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
