'use client';

import React, { useRef, useState } from 'react';
import { FileText, Sparkles, Upload } from 'lucide-react';
import type { IncomingDocumentRecord } from '@/lib/fintable/types';

interface OsDropzoneHeroProps {
  recentRecords: IncomingDocumentRecord[];
  onUploadFileDirect?: (file: File) => void;
  onTriggerUpload: () => void;
  onOpenRecentExplorer: (documentId?: string) => void;
}

export function OsDropzoneHero({
  recentRecords,
  onUploadFileDirect,
  onTriggerUpload,
  onOpenRecentExplorer,
}: OsDropzoneHeroProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = (file: File | undefined | null) => {
    if (!file) return;
    if (onUploadFileDirect) {
      onUploadFileDirect(file);
    } else {
      onTriggerUpload();
    }
  };

  return (
    <section
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        const file = e.dataTransfer.files?.[0];
        handleFile(file);
      }}
      className={`rounded-2xl border-2 border-dashed transition-all p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
        isDragOver
          ? 'border-blue-600 bg-blue-50/90 scale-[1.005]'
          : 'border-slate-300 bg-gradient-to-br from-white via-slate-50/80 to-blue-50/40 hover:border-blue-400'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="flex items-start sm:items-center gap-4 min-w-0">
        <button
          type="button"
          onClick={() => (onUploadFileDirect ? inputRef.current?.click() : onTriggerUpload())}
          className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-blue-700 hover:bg-blue-800 text-white flex items-center justify-center shrink-0 shadow-md transition cursor-pointer"
          title="Wybierz plik PDF, skan lub zdjęcie"
        >
          <Upload className="w-6 h-6" />
        </button>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
              Wgraj dokument (PDF / skan / zdjęcie WZ lub Faktury)
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
              <Sparkles className="w-3 h-3" />
              OCR + Audyt matematyczny
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Przeciągnij plik tutaj lub kliknij przycisk — system rozpozna dostawcę, sprawdzi matematykę i przypisze budowę.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => (onUploadFileDirect ? inputRef.current?.click() : onTriggerUpload())}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition cursor-pointer whitespace-nowrap"
        >
          <Upload className="w-4 h-4" />
          Wybierz plik z dysku
        </button>

        {recentRecords.length > 0 && (
          <button
            type="button"
            onClick={() => onOpenRecentExplorer(recentRecords[0].meta.documentId)}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-blue-600" />
            Ostatni: {recentRecords[0].dokument.numer}
          </button>
        )}
      </div>
    </section>
  );
}
