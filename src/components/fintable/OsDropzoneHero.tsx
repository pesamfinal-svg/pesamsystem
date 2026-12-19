'use client';

import React, { useRef, useState } from 'react';
import { FileText, Sparkles, Upload } from 'lucide-react';
import { captureCurrentDeviceOrigin } from '@/lib/fintable/deviceInfo';
import type { ConstructionSite, IncomingDocumentRecord } from '@/lib/fintable/types';

interface OsDropzoneHeroProps {
  recentRecords: IncomingDocumentRecord[];
  constructionSites?: ConstructionSite[];
  defaultSiteFilter?: string;
  getAuthToken?: () => Promise<string | null>;
  onUploadFileDirect?: (file: File) => void;
  onTriggerUpload: () => void;
  onOpenRecentExplorer: (documentId?: string) => void;
}

export function OsDropzoneHero({
  recentRecords,
  constructionSites = [],
  defaultSiteFilter,
  getAuthToken,
  onUploadFileDirect,
  onTriggerUpload,
  onOpenRecentExplorer,
}: OsDropzoneHeroProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [selectedSiteName, setSelectedSiteName] = useState<string>(
    defaultSiteFilter && defaultSiteFilter !== 'ALL' && defaultSiteFilter !== 'UNASSIGNED'
      ? defaultSiteFilter
      : ''
  );
  const [queueStatus, setQueueStatus] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const registerWebTaskBestEffort = async (files: File[]) => {
    if (!getAuthToken || files.length === 0) return;
    try {
      const token = await getAuthToken();
      if (!token) return;
      const taskId = `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const deviceOrigin = captureCurrentDeviceOrigin();
      const networkType =
        typeof navigator !== 'undefined' && navigator.onLine === false ? 'OFFLINE' : 'WIFI';
      await fetch('/api/plac/ingest-tasks', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          taskId,
          source: 'BIURO_WEB',
          mode: 'BIURO_UPLOAD',
          siteName: selectedSiteName || null,
          pageCount: files.length,
          fileNames: files.map((f) => f.name),
          trigger: 'INITIAL_CAPTURE',
          deviceManufacturer: deviceOrigin.platform,
          deviceModel: `${deviceOrigin.browser} (${deviceOrigin.deviceType === 'MOBILE' ? 'Telefon' : deviceOrigin.deviceType === 'TABLET' ? 'Tablet' : 'Komputer'})`,
          osVersion: deviceOrigin.platform,
          appVersion: 'web',
          networkType,
        }),
      });
    } catch {
      // Nie blokuj wgrywania
    }
  };

  const handleFiles = async (fileList: FileList | File[] | null | undefined) => {
    const files = fileList ? Array.from(fileList).filter((f) => f.size > 0) : [];
    if (files.length === 0) return;

    void registerWebTaskBestEffort(files);

    if (onUploadFileDirect) {
      if (files.length > 1) {
        setQueueStatus(`Przekazano ${files.length} plików do odczytu…`);
        setTimeout(() => setQueueStatus(null), 3500);
      }
      for (const file of files) {
        onUploadFileDirect(file);
      }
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
        void handleFiles(e.dataTransfer.files);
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
        multiple
        accept="application/pdf,image/png,image/jpeg,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="flex items-start sm:items-center gap-4 min-w-0">
        <button
          type="button"
          onClick={() => (onUploadFileDirect ? inputRef.current?.click() : onTriggerUpload())}
          className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-blue-700 hover:bg-blue-800 text-white flex items-center justify-center shrink-0 shadow-md transition cursor-pointer"
          title="Wybierz plik(i) PDF, skan lub zdjęcie"
        >
          <Upload className="w-6 h-6" />
        </button>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
              Wgraj dokumenty (jeden lub wiele PDF / zdjęć WZ lub Faktury)
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
              <Sparkles className="w-3 h-3" />
              Odczyt + Audyt kwot
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Przeciągnij pliki tutaj — system zarejestruje zadanie, odczyta pozycje, sprawdzi rachunki i przypisze budowę.
          </p>
          {queueStatus && (
            <div className="text-[11px] font-bold text-blue-700">{queueStatus}</div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {constructionSites.length > 0 && (
          <select
            aria-label="Opcjonalna budowa dla wgrywanych plików"
            value={selectedSiteName}
            onChange={(e) => setSelectedSiteName(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 max-w-[200px]"
          >
            <option value="">Budowa: rozpoznaj auto</option>
            {constructionSites.map((s) => (
              <option key={s.id} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={() => (onUploadFileDirect ? inputRef.current?.click() : onTriggerUpload())}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition cursor-pointer whitespace-nowrap"
        >
          <Upload className="w-4 h-4" />
          Wybierz pliki z dysku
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
