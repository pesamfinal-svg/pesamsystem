'use client';

import React, { useMemo, useRef, useState } from 'react';
import { ClipboardPaste, FileText, Sparkles, Upload } from 'lucide-react';
import { captureCurrentDeviceOrigin } from '@/lib/fintable/deviceInfo';
import type { ConstructionSite, IncomingDocumentRecord } from '@/lib/fintable/types';

interface OsDropzoneHeroProps {
  recentRecords: IncomingDocumentRecord[];
  constructionSites?: ConstructionSite[];
  managedSiteIds?: string[];
  selectedSiteId?: string;
  onChangeSelectedSiteId?: (siteId: string) => void;
  ocrEngine?: 'standard' | 'docling';
  onChangeOcrEngine?: (engine: 'standard' | 'docling') => void;
  defaultSiteFilter?: string;
  getAuthToken?: () => Promise<string | null>;
  onUploadFileDirect?: (file: File, siteId?: string, ingestTaskId?: string) => void;
  onPasteFromClipboard?: (siteId?: string) => Promise<void> | void;
  onTriggerUpload: () => void;
  onOpenRecentExplorer: (documentId?: string) => void;
}

export function OsDropzoneHero({
  recentRecords,
  constructionSites = [],
  managedSiteIds = [],
  selectedSiteId: controlledSiteId,
  onChangeSelectedSiteId,
  ocrEngine = 'standard',
  onChangeOcrEngine,
  defaultSiteFilter,
  getAuthToken,
  onUploadFileDirect,
  onPasteFromClipboard,
  onTriggerUpload,
  onOpenRecentExplorer,
}: OsDropzoneHeroProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [localSiteId, setLocalSiteId] = useState<string>(() => {
    if (defaultSiteFilter && defaultSiteFilter !== 'ALL' && defaultSiteFilter !== 'UNASSIGNED') {
      return constructionSites.find((s) => s.name === defaultSiteFilter)?.id ?? '';
    }
    return '';
  });
  const [queueStatus, setQueueStatus] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const effectiveSiteId = controlledSiteId !== undefined ? controlledSiteId : localSiteId;
  const setEffectiveSiteId = (nextId: string) => {
    if (onChangeSelectedSiteId) {
      onChangeSelectedSiteId(nextId);
    } else {
      setLocalSiteId(nextId);
    }
  };

  const { mySites, otherSites } = useMemo(() => {
    const managedSet = new Set(managedSiteIds);
    const mine = constructionSites.filter((s) => managedSet.has(s.id));
    const others = constructionSites.filter((s) => !managedSet.has(s.id));
    return { mySites: mine, otherSites: others };
  }, [constructionSites, managedSiteIds]);

  const selectedSiteName = useMemo(
    () => constructionSites.find((s) => s.id === effectiveSiteId)?.name ?? '',
    [constructionSites, effectiveSiteId]
  );

  const registerWebTaskBestEffort = async (files: File[], taskId: string) => {
    if (!getAuthToken || files.length === 0) return;
    try {
      const token = await getAuthToken();
      if (!token) return;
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

    if (onUploadFileDirect) {
      if (files.length > 1) {
        setQueueStatus(`Przekazano ${files.length} plików do odczytu…`);
        setTimeout(() => setQueueStatus(null), 3500);
      }
      for (const file of files) {
        const taskId = `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        void registerWebTaskBestEffort([file], taskId);
        onUploadFileDirect(file, effectiveSiteId, taskId);
      }
    } else {
      onTriggerUpload();
    }
  };

  const handlePasteClick = async () => {
    if (onPasteFromClipboard) {
      await onPasteFromClipboard(effectiveSiteId);
      return;
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.read) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgType = item.types.find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            const file = new File([blob], `zrzut_ekranu_${Date.now()}.png`, { type: imgType });
            await handleFiles([file]);
            return;
          }
        }
        setQueueStatus('W schowku nie ma obrazu. Naciśnij Ctrl+V lub skopiuj zrzut ekranu.');
        setTimeout(() => setQueueStatus(null), 3500);
        return;
      }
    } catch {
      // fallthrough
    }
    setQueueStatus('Naciśnij Ctrl+V na klawiaturze, aby wkleić zrzut ekranu.');
    setTimeout(() => setQueueStatus(null), 3500);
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
      onPaste={(e) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (const item of Array.from(items)) {
          if (item.kind === 'file') {
            const file = item.getAsFile();
            if (file) {
              e.preventDefault();
              e.stopPropagation();
              const named =
                file.name && file.name !== 'image.png'
                  ? file
                  : new File([file], `zrzut_ekranu_${Date.now()}.png`, {
                      type: file.type || 'image/png',
                    });
              void handleFiles([named]);
              return;
            }
          }
        }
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
            Przeciągnij pliki, wybierz z dysku lub <strong>wklej zrzut ekranu (Ctrl+V)</strong> — system odczyta pozycje, sprawdzi rachunki i przypisze wybraną budowę.
          </p>
          {queueStatus && (
            <div className="text-[11px] font-bold text-blue-700">{queueStatus}</div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {onChangeOcrEngine && (
          <div
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
            role="group"
            aria-label="Silnik OCR przy wgrywaniu"
          >
            <button
              type="button"
              onClick={() => onChangeOcrEngine('standard')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                ocrEngine === 'standard'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Obecny system PESAM (bez zmian)"
            >
              Standard
            </button>
            <button
              type="button"
              onClick={() => onChangeOcrEngine('docling')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                ocrEngine === 'docling'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-indigo-700'
              }`}
              title="Testowy silnik Docling (zapisuje w identycznym formacie PESAM)"
            >
              Docling (test)
            </button>
          </div>
        )}
        {constructionSites.length > 0 && (
          <select
            aria-label="Budowa dla wgrywanych plików"
            value={effectiveSiteId}
            onChange={(e) => setEffectiveSiteId(e.target.value)}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold max-w-[230px] cursor-pointer ${
              effectiveSiteId && mySites.some((s) => s.id === effectiveSiteId)
                ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <option value="">Budowa: rozpoznaj auto</option>
            {mySites.length > 0 ? (
              <>
                <optgroup label="Twoje budowy">
                  {mySites.map((s) => (
                    <option key={s.id} value={s.id}>
                      ★ {s.name}
                    </option>
                  ))}
                </optgroup>
                {otherSites.length > 0 && (
                  <optgroup label="Pozostałe budowy (np. zastępstwo)">
                    {otherSites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </>
            ) : (
              constructionSites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))
            )}
          </select>
        )}

        <button
          type="button"
          onClick={() => void handlePasteClick()}
          className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-bold transition cursor-pointer whitespace-nowrap"
          title="Wklej zrzut ekranu ze schowka (lub naciśnij Ctrl+V)"
        >
          <ClipboardPaste className="w-4 h-4 text-indigo-700" />
          Wklej zrzut (Ctrl+V)
        </button>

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
