'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  PanelRightOpen,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import type {
  ConstructionSite,
  IncomingDocumentRecord,
  OperatorPermissions,
} from '@/lib/fintable/types';

export interface DocumentContextMenuState {
  x: number;
  y: number;
  record: IncomingDocumentRecord;
  isSigned: boolean;
  selectedCount: number;
}

interface DocumentContextMenuProps {
  menu: DocumentContextMenuState;
  constructionSites: ConstructionSite[];
  permissions: OperatorPermissions;
  onClose: () => void;
  onQuickLook: (record: IncomingDocumentRecord) => void;
  onOpenDrawer: (record: IncomingDocumentRecord, initialTab?: 'overview' | 'items' | 'ocr_json') => void;
  onSign: (record: IncomingDocumentRecord) => void;
  onSendToSiteManager?: (record: IncomingDocumentRecord) => void;
  onSendToAccounting: (record: IncomingDocumentRecord) => void;
  onReassignSite?: (record: IncomingDocumentRecord, site: ConstructionSite) => void;
  onOpenOriginalModal: (record: IncomingDocumentRecord) => void;
  onOpenFiszki: (record: IncomingDocumentRecord) => void;
  onCopyJson: (record: IncomingDocumentRecord) => void;
  onDownloadJson: (record: IncomingDocumentRecord) => void;
  onDelete?: (record: IncomingDocumentRecord) => void;
}

export function DocumentContextMenu({
  menu,
  constructionSites,
  permissions,
  onClose,
  onQuickLook,
  onOpenDrawer,
  onSign,
  onSendToSiteManager,
  onSendToAccounting,
  onReassignSite,
  onOpenOriginalModal,
  onOpenFiszki,
  onCopyJson,
  onDownloadJson,
  onDelete,
}: DocumentContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [siteSubmenuOpen, setSiteSubmenuOpen] = useState(false);
  const [pos, setPos] = useState({ left: menu.x, top: menu.y });
  const [submenuOnLeft, setSubmenuOnLeft] = useState(false);

  useEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 12;
    const submenuWidth = 228;
    const maxLeft = Math.max(pad, window.innerWidth - rect.width - pad);
    const maxTop = Math.max(pad, window.innerHeight - rect.height - pad);
    const clampedLeft = Math.min(menu.x, maxLeft);
    setPos({
      left: clampedLeft,
      top: Math.min(menu.y, maxTop),
    });
    setSubmenuOnLeft(clampedLeft + rect.width + submenuWidth > window.innerWidth - pad);
  }, [menu.x, menu.y]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const isMulti = menu.selectedCount > 1;
  const targetLabel = isMulti
    ? `Zaznaczone (${menu.selectedCount} dok.)`
    : menu.record.dokument.numer;

  return (
    <div
      ref={menuRef}
      style={{ left: pos.left, top: pos.top }}
      className="fixed z-50 w-64 rounded-xl border border-slate-200 bg-white/98 backdrop-blur-md shadow-xl py-1.5 text-xs text-slate-800 select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="px-3 py-1.5 border-b border-slate-100 mb-1">
        <div className="font-bold text-slate-900 truncate">{targetLabel}</div>
        {!isMulti && (
          <div className="text-[10px] text-slate-500 truncate">{menu.record.dostawca.nazwa}</div>
        )}
      </div>

      {!isMulti && (
        <>
          <button
            type="button"
            onClick={() => {
              onQuickLook(menu.record);
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-slate-100 text-left cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <Eye className="w-3.5 h-3.5 text-slate-500" />
              Szybki podgląd skanu
            </span>
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-500">
              Spacja
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenDrawer(menu.record, 'overview');
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-slate-100 text-left cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <PanelRightOpen className="w-3.5 h-3.5 text-blue-600" />
              Otwórz Biurko (Skan + Dane)
            </span>
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-500">
              Enter
            </kbd>
          </button>

          <div className="my-1 border-t border-slate-100" />
        </>
      )}

      {!menu.isSigned && permissions.canSignDocuments && (
        <button
          type="button"
          onClick={() => {
            onSign(menu.record);
            onClose();
          }}
          className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-emerald-50 text-emerald-800 font-semibold text-left cursor-pointer"
        >
          <Check className="w-3.5 h-3.5 text-emerald-600" />
          {isMulti ? `Podpisz zaznaczone (${menu.selectedCount})` : 'Podpisz odbiór'}
        </button>
      )}

      {!menu.isSigned && onSendToSiteManager && (
        <button
          type="button"
          onClick={() => {
            onSendToSiteManager(menu.record);
            onClose();
          }}
          className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-indigo-50 text-indigo-900 font-medium text-left cursor-pointer"
        >
          <Send className="w-3.5 h-3.5 text-indigo-600" />
          Wyślij do podpisu (kierownik)
        </button>
      )}

      {permissions.canSendToAccountingReview && (
        <button
          type="button"
          onClick={() => {
            onSendToAccounting(menu.record);
            onClose();
          }}
          className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-amber-50 text-amber-900 font-medium text-left cursor-pointer"
        >
          <Send className="w-3.5 h-3.5 text-amber-600" />
          {isMulti ? `Przekaż do księgowej (${menu.selectedCount})` : 'Przekaż do księgowej'}
        </button>
      )}

      {onReassignSite && constructionSites.length > 0 && (
        <div
          className="relative"
          onMouseEnter={() => setSiteSubmenuOpen(true)}
          onMouseLeave={() => setSiteSubmenuOpen(false)}
        >
          <button
            type="button"
            onClick={() => setSiteSubmenuOpen((v) => !v)}
            className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-slate-100 text-left cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              Przypisz do budowy
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {siteSubmenuOpen && (
            <div
              className={`absolute top-0 w-56 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl py-1 z-50 ${
                submenuOnLeft ? 'right-full mr-1' : 'left-full ml-1'
              }`}
            >
              {constructionSites.map((site) => (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => {
                    onReassignSite(menu.record, site);
                    onClose();
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-800 truncate cursor-pointer"
                >
                  {site.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {!isMulti && (
        <>
          <div className="my-1 border-t border-slate-100" />

          <button
            type="button"
            onClick={() => {
              onOpenOriginalModal(menu.record);
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-slate-100 text-left cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-indigo-600" />
            Lupa AI (pełne okno)
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenFiszki(menu.record);
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-slate-100 text-left cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
            Otwórz Fiszki
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenDrawer(menu.record, 'ocr_json');
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-slate-100 text-left cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-slate-500" />
            Diagnostyka OCR i JSON
          </button>

          <div className="flex items-center gap-1 px-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onCopyJson(menu.record);
                onClose();
              }}
              className="flex-1 px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-100 inline-flex items-center justify-center gap-1 text-[11px] text-slate-700 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              Kopiuj JSON
            </button>
            <button
              type="button"
              onClick={() => {
                onDownloadJson(menu.record);
                onClose();
              }}
              className="flex-1 px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-100 inline-flex items-center justify-center gap-1 text-[11px] text-slate-700 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              Pobierz
            </button>
          </div>
        </>
      )}

      {permissions.canDeleteDocuments && onDelete && (
        <>
          <div className="my-1 border-t border-slate-100" />
          <button
            type="button"
            onClick={() => {
              onDelete(menu.record);
              onClose();
            }}
            className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-red-50 text-red-700 font-medium text-left cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 text-red-600" />
            {isMulti ? `Usuń zaznaczone (${menu.selectedCount})` : 'Usuń dokument'}
          </button>
        </>
      )}
    </div>
  );
}
