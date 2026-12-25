'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  PanelRightOpen,
  Search,
  Send,
  X,
} from 'lucide-react';
import { getDocumentOriginalFile } from '@/lib/fintable/documentImageStore';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import { DocumentNotesSection } from './DocumentNotesSection';
import type { IncomingDocumentRecord, OperatorPermissions } from '@/lib/fintable/types';

interface DocumentQuickLookModalProps {
  record: IncomingDocumentRecord;
  siteLabel: string;
  isSigned: boolean;
  statusLabel: string;
  statusBadgeClass: string;
  permissions: OperatorPermissions;
  currentIndex: number;
  totalCount: number;
  getAuthToken?: () => Promise<string | null>;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSign: () => void;
  onSendToAccounting: () => void;
  onOpenDrawer: () => void;
  onOpenOriginalModal: () => void;
}

export function DocumentQuickLookModal({
  record,
  siteLabel,
  isSigned,
  statusLabel,
  statusBadgeClass,
  permissions,
  currentIndex,
  totalCount,
  getAuthToken,
  onClose,
  onPrev,
  onNext,
  onSign,
  onSendToAccounting,
  onOpenDrawer,
  onOpenOriginalModal,
}: DocumentQuickLookModalProps) {
  const [zoom, setZoom] = useState(1);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setZoom(1);
    setLoading(true);

    (async () => {
      try {
        const local = await getDocumentOriginalFile(record.meta.documentId);
        if (local?.dataUrl && active) {
          setPreviewUrl(local.dataUrl);
          setPreviewMime(local.mimeType || 'image/jpeg');
          setLoading(false);
          return;
        }
        const storagePath =
          typeof record.polaDodatkowe?.storagePath === 'string'
            ? record.polaDodatkowe.storagePath
            : null;
        if (storagePath && storagePath.startsWith('biuro_originals/')) {
          const token = getAuthToken ? await getAuthToken() : null;
          const res = await fetch(
            `/api/shared/document-preview?path=${encodeURIComponent(storagePath)}`,
            token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
          );
          if (res.ok && active) {
            const blob = await res.blob();
            objectUrl = URL.createObjectURL(blob);
            setPreviewUrl(objectUrl);
            setPreviewMime(blob.type || 'image/jpeg');
            setLoading(false);
            return;
          }
        }
        if (active) {
          setPreviewUrl(null);
          setLoading(false);
        }
      } catch {
        if (active) {
          setPreviewUrl(null);
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [record.meta.documentId, record.polaDodatkowe?.storagePath, getAuthToken]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        onPrev();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        onNext();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onOpenDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onPrev, onNext, onOpenDrawer]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[90vh] rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="shrink-0 px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-bold shrink-0">
              {record.dokument.typ}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-slate-900 truncate">
                {record.dokument.numer}{' '}
                <span className="font-normal text-slate-500">
                  · {record.dostawca.nazwa}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
                <span>{siteLabel}</span>
                <span>·</span>
                <span className="font-mono font-bold text-slate-900">
                  {fmtMoney(record.podsumowanie.razemBrutto ?? 0)} zł
                </span>
                <span>·</span>
                <span className={`px-1.5 py-0.2 rounded border text-[10px] font-semibold ${statusBadgeClass}`}>
                  {statusLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden text-xs">
              <button
                type="button"
                onClick={onPrev}
                disabled={totalCount <= 1}
                className="p-1.5 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="Poprzedni (↑ / ←)"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-mono text-[11px] text-slate-600 tabular-nums">
                {currentIndex + 1} / {totalCount}
              </span>
              <button
                type="button"
                onClick={onNext}
                disabled={totalCount <= 1}
                className="p-1.5 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="Następny (↓ / →)"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white text-[11px] font-mono">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(1))))}
                className="px-2 py-1 hover:bg-slate-100 cursor-pointer"
              >
                −
              </button>
              <span className="w-10 text-center">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(1))))}
                className="px-2 py-1 hover:bg-slate-100 cursor-pointer"
              >
                +
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
              title="Zamknij (Spacja / Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Full-height scan canvas */}
        <div
          className="flex-1 min-h-0 overflow-auto bg-slate-200/80 flex items-start justify-center p-4"
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              setZoom((z) =>
                Math.max(0.6, Math.min(2.6, Number((z + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2))))
              );
            }
          }}
        >
          {loading ? (
            <div className="m-auto flex items-center gap-2 text-xs text-slate-600">
              <Loader2 className="w-4 h-4 animate-spin" />
              Ładowanie oryginału...
            </div>
          ) : previewUrl ? (
            previewMime.includes('pdf') ? (
              <iframe
                src={previewUrl}
                title={record.dokument.numer}
                className="w-full h-full border-0 rounded-lg bg-white shadow"
              />
            ) : (
              <img
                src={previewUrl}
                alt={record.dokument.numer}
                style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
                className="max-w-full rounded-lg shadow-md bg-white transition-transform"
              />
            )
          ) : (
            <div className="m-auto text-center text-xs text-slate-500 space-y-2">
              <FileText className="w-10 h-10 text-slate-400 mx-auto" />
              <div>Brak lokalnego pliku obrazu dla tego dokumentu.</div>
            </div>
          )}
        </div>

        {/* Compact conversation/notes strip if any exist on this document */}
        {Array.isArray(record.notatkiKomunikatora) && record.notatkiKomunikatora.length > 0 && (
          <div className="shrink-0 px-4 py-2 border-t border-slate-200 bg-slate-50/70">
            <DocumentNotesSection record={record} compact />
          </div>
        )}

        {/* Bottom quick action bar */}
        <div className="shrink-0 px-4 py-2.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            {!isSigned && permissions.canSignDocuments && (
              <button
                type="button"
                onClick={onSign}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Podpisz odbiór
              </button>
            )}
            {permissions.canSendToAccountingReview && (
              <button
                type="button"
                onClick={onSendToAccounting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Przekaż do księgowej
              </button>
            )}
            <button
              type="button"
              onClick={onOpenOriginalModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-indigo-600" />
              Lupa AI
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-[11px] text-slate-400">
              ↑/↓ zmień dokument · Spacja zamknij · Enter otwórz Biurko
            </span>
            <button
              type="button"
              onClick={onOpenDrawer}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
            >
              <PanelRightOpen className="w-3.5 h-3.5" />
              Otwórz Biurko
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
