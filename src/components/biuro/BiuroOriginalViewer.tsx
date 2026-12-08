// src/components/biuro/BiuroOriginalViewer.tsx
'use client';

import React, { useState } from 'react';

export interface OriginalViewerTarget {
  storagePath: string;
  driveFileId?: string | null;
  fileName: string;
  mimeType?: string;
  title?: string;
}

interface Props {
  target: OriginalViewerTarget | null;
  onClose: () => void;
}

export default function BiuroOriginalViewer({ target, onClose }: Props) {
  const [expanded, setExpanded] = useState(false);

  if (!target) return null;

  const previewUrl = target.driveFileId
    ? `/api/biuro/document-preview?driveFileId=${encodeURIComponent(target.driveFileId)}&path=${encodeURIComponent(target.storagePath)}`
    : `/api/biuro/document-preview?path=${encodeURIComponent(target.storagePath)}`;
  const isImage =
    target.mimeType?.startsWith('image/') ||
    /\.(png|jpe?g|webp)$/i.test(target.storagePath);

  return (
    <div
      className={`fixed right-4 bottom-4 z-[60] bg-white rounded-2xl shadow-2xl border border-slate-300 flex flex-col overflow-hidden transition-all ${
        expanded
          ? 'top-4 left-4 sm:left-auto sm:w-[76vw] max-w-6xl'
          : 'top-16 w-[92vw] sm:w-[540px] md:w-[620px]'
      }`}
    >
      <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Podgląd oryginału
          </div>
          <div className="text-xs font-bold truncate">
            {target.title || target.fileName}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href={previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-100 border border-slate-700"
          >
            Otwórz w nowej karcie ↗
          </a>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-100 border border-slate-700 cursor-pointer"
          >
            {expanded ? 'Zmniejsz' : 'Powiększ'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-rose-600 text-xs font-bold flex items-center justify-center cursor-pointer"
            title="Zamknij podgląd"
          >
            ✕
          </button>
        </div>
      </div>

      <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center p-2">
        {isImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewUrl}
            alt={target.fileName}
            className="max-w-full max-h-full object-contain rounded shadow"
          />
        ) : (
          <iframe
            src={previewUrl}
            title={target.fileName}
            className="w-full h-full min-h-[400px] rounded border border-slate-200 bg-white"
          />
        )}
      </div>
    </div>
  );
}
