'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
const pdfWorkerUrl = '/pdf.worker.min.mjs';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  FileText,
  Grid3X3,
  Play,
  RefreshCw,
  Search,
  Stamp,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import type {
  BoundingBox,
  ConstructionSite,
  ExtractedFinancialDocument,
  FinancialLineItem,
  MathVerificationReport,
} from '@/lib/fintable/types';
import { AuditStampSvg } from './AuditStampSvg';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface DocumentFocusRegion {
  bbox: BoundingBox;
  label: string;
  tone?: 'blue' | 'emerald' | 'amber' | 'violet' | 'slate' | 'red';
  autoZoom?: number;
}

interface DocumentViewerProps {
  uploadedFileName: string | null;
  uploadedMimeType: string | null;
  uploadedPreviewUrl: string | null;
  document: ExtractedFinancialDocument | null;
  mathReport: MathVerificationReport | null;
  isAnalyzing: boolean;
  selectedLineNo: number | null;
  replaySignal: number;
  magnifierHighlight?: { bbox: BoundingBox; label: string; found: boolean } | null;
  focusRegion?: DocumentFocusRegion | null;
  constructionSites?: ConstructionSite[];
  managedSiteIds?: string[];
  selectedSiteId?: string;
  onChangeSelectedSiteId?: (siteId: string) => void;
  onPasteFromClipboard?: (siteId?: string) => Promise<void> | void;
  onSelectLine: (lineNo: number | null) => void;
  onUploadFile: (file: File) => void;
  onClearFile: () => void;
  onReanalyze: () => void;
  onOpenModalLoupe?: () => void;
}

function getLineBox(
  line: FinancialLineItem,
  idx: number,
  total: number,
  tableBbox?: BoundingBox
): BoundingBox {
  if (line.bbox) return line.bbox;
  const [tMinY, tMinX, tMaxY, tMaxX] = tableBbox ?? [380, 45, 730, 955];
  const headerOffset = Math.min(45, (tMaxY - tMinY) * 0.14);
  const bodyTop = tMinY + headerOffset;
  const rowH = Math.max(24, (tMaxY - bodyTop) / Math.max(1, total));
  const y1 = Math.round(bodyTop + idx * rowH);
  const y2 = Math.round(Math.min(960, y1 + rowH - 2));
  return [y1, tMinX, Math.max(y1 + 18, y2), tMaxX];
}

function padBox(bbox: BoundingBox, padY = 12, padX = 12): BoundingBox {
  const [ymin, xmin, ymax, xmax] = bbox;
  return [
    Math.max(2, Math.round(ymin - padY)),
    Math.max(2, Math.round(xmin - padX)),
    Math.min(998, Math.round(ymax + padY)),
    Math.min(998, Math.round(xmax + padX)),
  ];
}

function getLineFormulaSummary(
  line: FinancialLineItem,
  doc: ExtractedFinancialDocument,
  report: MathVerificationReport | null
): { text: string; status: 'PASS' | 'INFO' | 'ERROR' } {
  const lineChecks = report?.checks.filter((c) => c.lineNo === line.lineNo) ?? [];
  const hasError = lineChecks.some((c) => !c.passed || c.severity === 'ERROR');
  const hasInfo = lineChecks.some((c) => c.severity === 'INFO');
  const status: 'PASS' | 'INFO' | 'ERROR' = hasError ? 'ERROR' : hasInfo ? 'INFO' : 'PASS';

  if (doc.mathMode === 'QUANTITY_ONLY') {
    return {
      text: `Poz. ${line.lineNo}: ${line.quantity} ${line.unit} (${line.productName.slice(0, 22)})`,
      status,
    };
  }
  const unitPrice =
    doc.mathMode === 'BRUTTO_DRIVEN' ? (line.unitGrossPrice ?? 0) : (line.unitNetPrice ?? 0);
  const mainTotal =
    doc.mathMode === 'BRUTTO_DRIVEN' ? (line.grossValue ?? 0) : (line.netValue ?? 0);
  const vatInfo =
    line.vatValue !== undefined
      ? ` · VAT ${fmtMoney(line.vatValue)}${hasInfo ? ' (zaokr. ✓)' : ''}`
      : '';
  const suffix = status === 'ERROR' ? ' ✗' : ' ✓';

  return {
    text: `Poz. ${line.lineNo}: ${line.quantity} × ${fmtMoney(unitPrice)} = ${fmtMoney(mainTotal)}${vatInfo}${suffix}`,
    status,
  };
}

export function DocumentViewer({
  uploadedFileName,
  uploadedMimeType,
  uploadedPreviewUrl,
  document: doc,
  mathReport,
  isAnalyzing,
  selectedLineNo,
  replaySignal,
  magnifierHighlight,
  focusRegion,
  constructionSites = [],
  managedSiteIds = [],
  selectedSiteId = '',
  onChangeSelectedSiteId,
  onPasteFromClipboard,
  onSelectLine,
  onUploadFile,
  onClearFile,
  onReanalyze,
  onOpenModalLoupe,
}: DocumentViewerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollViewportRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragPanRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0, moved: false });
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const [autoZoomEnabled, setAutoZoomEnabled] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  // Rendered page image for PDFs so the SVG grid & stamp overlay directly onto the PDF sheet
  const [pdfRenderedImageUrl, setPdfRenderedImageUrl] = useState<string | null>(null);
  const [pdfRenderFailed, setPdfRenderFailed] = useState(false);
  const [pdfPageNo, setPdfPageNo] = useState(1);
  const [pdfNumPages, setPdfNumPages] = useState(1);

  // Invisible grid & audit playback state
  const [showGridAlways, setShowGridAlways] = useState(false);
  const [showStamp, setShowStamp] = useState(true);
  const [isSweeping, setIsSweeping] = useState(false);
  const [sweepTarget, setSweepTarget] = useState<'LINE' | 'SUMMARY' | 'DONE' | null>(null);
  const [sweepLineNo, setSweepLineNo] = useState<number | null>(null);

  const isPdf = uploadedMimeType === 'application/pdf';
  const isImage = Boolean(uploadedMimeType?.startsWith('image/'));
  const displaySheetUrl = isImage ? uploadedPreviewUrl : isPdf ? pdfRenderedImageUrl : null;

  useEffect(() => {
    setZoom(1);
    setPdfPageNo(1);
    setPdfNumPages(1);
  }, [uploadedFileName, uploadedPreviewUrl]);

  // Mouse wheel / trackpad pinch-or-scroll zoom anchored to cursor over the paper sheet
  useEffect(() => {
    const viewport = scrollViewportRef.current;
    if (!viewport || !displaySheetUrl) return;

    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 0.5) return;
      e.preventDefault();

      const prevZoom = zoomRef.current;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextZoom = Number(Math.min(3.0, Math.max(0.7, prevZoom * factor)).toFixed(2));
      if (nextZoom === prevZoom) return;

      const sheet = sheetRef.current;
      const rect = viewport.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const docX = viewport.scrollLeft + cursorX - (sheet?.offsetLeft ?? 0);
      const docY = viewport.scrollTop + cursorY - (sheet?.offsetTop ?? 0);
      const scaleRatio = nextZoom / prevZoom;

      zoomRef.current = nextZoom;
      setZoom(nextZoom);

      window.requestAnimationFrame(() => {
        const nextSheet = sheetRef.current;
        if (!nextSheet) return;
        viewport.scrollLeft = Math.max(0, nextSheet.offsetLeft + docX * scaleRatio - cursorX);
        viewport.scrollTop = Math.max(0, nextSheet.offsetTop + docY * scaleRatio - cursorY);
      });
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, [displaySheetUrl]);

  // Smooth auto-zoom & pan whenever active fiszka focusRegion changes
  const focusKey = focusRegion
    ? `${focusRegion.bbox.join(',')}_${focusRegion.autoZoom ?? 1}`
    : 'none';

  useEffect(() => {
    if (!autoZoomEnabled || !displaySheetUrl || isSweeping) return;
    if (!focusRegion) {
      setZoom(1);
      if (scrollViewportRef.current) {
        scrollViewportRef.current.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      }
      return;
    }

    const targetZoom = Math.min(2.2, Math.max(1, focusRegion.autoZoom ?? 1.45));
    setZoom(targetZoom);

    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const viewport = scrollViewportRef.current;
        const sheet = sheetRef.current;
        if (!viewport || !sheet) return;
        const [ymin, xmin, ymax, xmax] = focusRegion.bbox;
        const cx = (xmin + xmax) / 2000;
        const cy = (ymin + ymax) / 2000;
        const targetLeft = Math.max(
          0,
          sheet.offsetLeft + cx * sheet.offsetWidth - viewport.clientWidth / 2
        );
        const targetTop = Math.max(
          0,
          sheet.offsetTop + cy * sheet.offsetHeight - viewport.clientHeight / 2
        );
        viewport.scrollTo({ left: targetLeft, top: targetTop, behavior: 'smooth' });
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [focusKey, autoZoomEnabled, displaySheetUrl, isSweeping]);

  // Render selected page of uploaded PDF onto canvas -> crisp PNG for grid & stamp overlay
  useEffect(() => {
    if (!isPdf || !uploadedPreviewUrl) {
      setPdfRenderedImageUrl(null);
      setPdfRenderFailed(false);
      setPdfNumPages(1);
      return;
    }

    let cancelled = false;
    setPdfRenderFailed(false);
    (async () => {
      try {
        let docSource: { url: string } | { data: Uint8Array } = { url: uploadedPreviewUrl };
        if (uploadedPreviewUrl.startsWith('data:') && uploadedPreviewUrl.includes('base64,')) {
          const b64 = uploadedPreviewUrl.split('base64,')[1] || '';
          const bin = window.atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          docSource = { data: bytes };
        }
        const loadingTask = pdfjsLib.getDocument(docSource);
        const pdf = await loadingTask.promise;
        const total = Math.max(1, pdf.numPages || 1);
        const targetPage = Math.min(Math.max(1, pdfPageNo), total);
        if (!cancelled) setPdfNumPages(total);
        const page = await pdf.getPage(targetPage);
        const viewport = page.getViewport({ scale: 2.0 });
        const canvas = window.document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Brak kontekstu 2D');
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        if (!cancelled) {
          setPdfRenderedImageUrl(canvas.toDataURL('image/png'));
        }
      } catch (err) {
        console.error('PDF canvas render fallback:', err);
        if (!cancelled) {
          setPdfRenderFailed(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isPdf, uploadedPreviewUrl, pdfPageNo]);

  // Run animated audit sweep on document when analysis finishes or when replaySignal increments
  const lastPlaybackKeyRef = useRef<string>('');
  useEffect(() => {
    if (!doc || !mathReport || isAnalyzing) {
      setIsSweeping(false);
      setSweepTarget(null);
      setSweepLineNo(null);
      return;
    }

    const playbackKey = `${doc.documentNumber}_${doc.lineItems.length}_${replaySignal}`;
    if (lastPlaybackKeyRef.current === playbackKey) {
      return;
    }
    lastPlaybackKeyRef.current = playbackKey;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || doc.lineItems.length === 0) {
      setIsSweeping(false);
      setSweepTarget('DONE');
      setSweepLineNo(null);
      return;
    }

    let step = 0;
    const totalSteps = doc.lineItems.length;
    setIsSweeping(true);
    setSweepTarget('LINE');
    setSweepLineNo(doc.lineItems[0].lineNo);

    const interval = window.setInterval(() => {
      step++;
      if (step < totalSteps) {
        setSweepTarget('LINE');
        setSweepLineNo(doc.lineItems[step].lineNo);
      } else if (step === totalSteps) {
        setSweepTarget('SUMMARY');
        setSweepLineNo(null);
      } else {
        window.clearInterval(interval);
        setIsSweeping(false);
        setSweepTarget('DONE');
        setSweepLineNo(null);
      }
    }, 460);

    return () => window.clearInterval(interval);
  }, [doc, mathReport, isAnalyzing, replaySignal]);

  const handleManualReplay = () => {
    if (!doc || !mathReport) return;
    lastPlaybackKeyRef.current = '';
    setShowStamp(true);
    let step = 0;
    const totalSteps = doc.lineItems.length;
    if (totalSteps === 0) {
      setSweepTarget('DONE');
      return;
    }
    setIsSweeping(true);
    setSweepTarget('LINE');
    setSweepLineNo(doc.lineItems[0].lineNo);

    const interval = window.setInterval(() => {
      step++;
      if (step < totalSteps) {
        setSweepTarget('LINE');
        setSweepLineNo(doc.lineItems[step].lineNo);
      } else if (step === totalSteps) {
        setSweepTarget('SUMMARY');
        setSweepLineNo(null);
      } else {
        window.clearInterval(interval);
        setIsSweeping(false);
        setSweepTarget('DONE');
        setSweepLineNo(null);
      }
    }, 460);
  };

  const lineBoxes = useMemo(() => {
    if (!doc) return [];
    return doc.lineItems.map((line, idx) => ({
      line,
      bbox: getLineBox(line, idx, doc.lineItems.length, doc.tableBbox),
      summary: getLineFormulaSummary(line, doc, mathReport),
    }));
  }, [doc, mathReport]);

  const summaryBox: BoundingBox = doc?.summaryBbox ?? [740, 480, 865, 955];
  const activeFocusLineNo = selectedLineNo ?? (sweepTarget === 'LINE' ? sweepLineNo : null);
  const gridVisible = showGridAlways || isSweeping || activeFocusLineNo !== null;
  const stampVisible = Boolean(doc && mathReport && showStamp && !isSweeping);

  const activeCallout = useMemo(() => {
    if (!doc || !mathReport) return null;
    if (activeFocusLineNo !== null) {
      const found = lineBoxes.find((b) => b.line.lineNo === activeFocusLineNo);
      if (found) {
        return {
          bbox: found.bbox,
          text: found.summary.text,
          status: found.summary.status,
        };
      }
    }
    if (sweepTarget === 'SUMMARY') {
      return {
        bbox: summaryBox,
        text: `Σ Razem: Netto ${fmtMoney(mathReport.computedTotalNet)} + VAT ${fmtMoney(mathReport.computedTotalVat)} = ${fmtMoney(mathReport.computedTotalGross)} ${doc.currency} ${mathReport.isVerified ? '✓' : '✗'}`,
        status: (mathReport.isVerified ? 'PASS' : 'ERROR') as 'PASS' | 'ERROR',
      };
    }
    return null;
  }, [doc, mathReport, activeFocusLineNo, lineBoxes, sweepTarget, summaryBox]);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onUploadFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const focusStrokeColor =
    focusRegion?.tone === 'red'
      ? '#DC2626'
      : focusRegion?.tone === 'emerald'
        ? '#047857'
        : focusRegion?.tone === 'amber'
          ? '#B45309'
          : focusRegion?.tone === 'violet'
            ? '#6D28D9'
            : focusRegion?.tone === 'slate'
              ? '#475569'
              : '#1D4ED8';

  return (
    <section
      aria-label="Wgrywanie i podgląd dokumentu finansowego"
      data-testid="document-viewer"
      className="bg-white border border-slate-200 rounded-lg flex flex-col overflow-hidden"
    >
      <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Kartka dokumentu</h2>
            {focusRegion && (
              <span className="text-xs text-slate-500 truncate hidden sm:inline">
                · {focusRegion.label}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5 truncate">
            {uploadedFileName
              ? `${uploadedFileName} · ${uploadedMimeType || 'plik'}`
              : 'PDF, skan JPG/PNG/WEBP lub zrzut ekranu (Ctrl+V)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {displaySheetUrl && (
            <div className="flex items-center border border-slate-200 rounded-md overflow-hidden bg-white">
              <button
                type="button"
                aria-label="Pomniejsz podgląd"
                onClick={() => {
                  setAutoZoomEnabled(false);
                  setZoom((z) => Math.max(0.7, Number((z - 0.2).toFixed(2))));
                }}
                className="p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Resetuj powiększenie do 100%"
                onClick={() => {
                  setZoom(1);
                  if (scrollViewportRef.current) {
                    scrollViewportRef.current.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
                  }
                }}
                className="px-2 py-1 text-xs font-mono tabular-nums text-slate-700 border-x border-slate-200 hover:bg-slate-50 whitespace-nowrap"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                aria-label="Powiększ podgląd"
                onClick={() => {
                  setAutoZoomEnabled(false);
                  setZoom((z) => Math.min(3.0, Number((z + 0.2).toFixed(2))));
                }}
                className="p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isPdf && pdfNumPages > 1 && (
            <div className="flex items-center border border-slate-200 rounded-md overflow-hidden bg-white">
              <button
                type="button"
                aria-label="Poprzednia strona PDF"
                disabled={pdfPageNo <= 1}
                onClick={() => setPdfPageNo((p) => Math.max(1, p - 1))}
                className="p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 py-1 text-xs font-mono tabular-nums text-slate-700 border-x border-slate-200 whitespace-nowrap">
                Str. {pdfPageNo}/{pdfNumPages}
              </span>
              <button
                type="button"
                aria-label="Następna strona PDF"
                disabled={pdfPageNo >= pdfNumPages}
                onClick={() => setPdfPageNo((p) => Math.min(pdfNumPages, p + 1))}
                className="p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {uploadedFileName && onOpenModalLoupe && (
            <button
              type="button"
              onClick={onOpenModalLoupe}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-violet-800 bg-violet-50 border border-violet-200 rounded-md hover:bg-violet-100 transition-colors whitespace-nowrap"
              title="Otwórz pełnoekranowy podgląd z Lupą AI, wycinkami CUT i zakładkami"
            >
              <Search className="w-3.5 h-3.5" />
              Lupa / Modal
            </button>
          )}

          {uploadedFileName && (
            <button
              type="button"
              disabled={isAnalyzing}
              aria-label="Analizuj ponownie bieżący plik"
              onClick={onReanalyze}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
              Ponów
            </button>
          )}

          {uploadedFileName && (
            <button
              type="button"
              aria-label="Wyczyść wgrany plik"
              onClick={onClearFile}
              className="p-1.5 text-slate-500 hover:text-red-600 border border-slate-200 rounded-md transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp,image/*"
            aria-label="Wybierz plik PDF, skan lub zrzut ekranu"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadFile(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Wgraj plik
          </button>
        </div>
      </div>

      {/* Grid & Audit Playback Controls Bar (visible once document is analyzed) */}
      {doc && mathReport && displaySheetUrl && (
        <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={handleManualReplay}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800 transition-colors whitespace-nowrap"
          >
            <Play className="w-3 h-3" />
            {isSweeping ? 'Trwa sprawdzanie...' : 'Sprawdź na dokumencie'}
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAutoZoomEnabled((v) => !v)}
              aria-pressed={autoZoomEnabled}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                autoZoomEnabled
                  ? 'bg-blue-50 text-blue-800 border-blue-300'
                  : 'bg-white text-slate-600 border-slate-300 hover:text-slate-900'
              }`}
            >
              <ZoomIn className="w-3 h-3" />
              Auto-zoom fiszek
            </button>

            <button
              type="button"
              onClick={() => setShowGridAlways((v) => !v)}
              aria-pressed={showGridAlways}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                showGridAlways
                  ? 'bg-blue-50 text-blue-800 border-blue-300'
                  : 'bg-white text-slate-600 border-slate-300 hover:text-slate-900'
              }`}
            >
              <Grid3X3 className="w-3 h-3" />
              Siatka 0–1000
            </button>

            <button
              type="button"
              onClick={() => setShowStamp((v) => !v)}
              aria-pressed={showStamp}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                showStamp
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : 'bg-white text-slate-600 border-slate-300 hover:text-slate-900'
              }`}
            >
              <Stamp className="w-3 h-3" />
              Pieczątka
            </button>
          </div>
        </div>
      )}

      {/* Paper Desk & Calibrated Document Sheet */}
      <div
        ref={scrollViewportRef}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onMouseDown={(e) => {
          if (!displaySheetUrl || e.button !== 0) return;
          const viewport = scrollViewportRef.current;
          if (!viewport) return;
          dragPanRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            scrollLeft: viewport.scrollLeft,
            scrollTop: viewport.scrollTop,
            moved: false,
          };
          setIsPanning(true);
        }}
        onMouseMove={(e) => {
          if (!dragPanRef.current.active) return;
          const viewport = scrollViewportRef.current;
          if (!viewport) return;
          const dx = e.clientX - dragPanRef.current.startX;
          const dy = e.clientY - dragPanRef.current.startY;
          if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
            dragPanRef.current.moved = true;
          }
          viewport.scrollLeft = dragPanRef.current.scrollLeft - dx;
          viewport.scrollTop = dragPanRef.current.scrollTop - dy;
        }}
        onMouseUp={() => {
          dragPanRef.current.active = false;
          setIsPanning(false);
        }}
        onMouseLeave={() => {
          dragPanRef.current.active = false;
          setIsPanning(false);
        }}
        className={`p-3 sm:p-4 min-h-[480px] h-[calc(100vh-215px)] max-h-[820px] overflow-auto flex ${
          displaySheetUrl ? 'items-start justify-start' : 'items-center justify-center'
        } ${isPanning ? 'cursor-grabbing select-none' : displaySheetUrl ? 'cursor-grab' : ''} transition-colors ${
          isDragging ? 'bg-blue-50/80 border-2 border-dashed border-blue-500' : 'bg-[#EAECEF]'
        }`}
      >
        {displaySheetUrl ? (
          <div
            ref={sheetRef}
            style={{ width: `${Math.round(zoom * 100)}%` }}
            className="mx-auto shrink-0"
          >
            <div className="relative w-full rounded-[2px] border border-slate-300 bg-white shadow-md overflow-hidden">
              <img
                src={displaySheetUrl}
                alt={`Podgląd dokumentu ${uploadedFileName ?? ''}`}
                referrerPolicy="no-referrer"
                draggable={false}
                className="block w-full h-auto select-none"
              />

              {/* Unified Padded Square Highlights & Calibration Grid (SVG 0..1000) */}
              {doc && (
                <svg
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  data-testid="document-grid-overlay"
                  className="absolute inset-0 w-full h-full"
                >
                  <defs>
                    <pattern
                      id="finTableCalibrationGrid"
                      width="100"
                      height="100"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 100 0 L 0 0 0 100"
                        fill="none"
                        stroke="#2563EB"
                        strokeWidth="1"
                        strokeOpacity={showGridAlways ? 0.24 : isSweeping ? 0.14 : 0}
                      />
                    </pattern>
                  </defs>

                  {/* Base calibration mesh (invisible unless Siatka toggled or sweeping) */}
                  <rect
                    x="0"
                    y="0"
                    width="1000"
                    height="1000"
                    fill="url(#finTableCalibrationGrid)"
                    className="pointer-events-none transition-opacity duration-200"
                  />

                  {/* Active Fiszka Region: clean padded frame with transparent center */}
                  {focusRegion && !magnifierHighlight && activeFocusLineNo === null && (() => {
                    const [fy1, fx1, fy2, fx2] = padBox(focusRegion.bbox, 10, 10);
                    return (
                      <rect
                        x={fx1}
                        y={fy1}
                        width={Math.max(24, fx2 - fx1)}
                        height={Math.max(20, fy2 - fy1)}
                        rx="4"
                        fill="none"
                        stroke={focusStrokeColor}
                        strokeOpacity="0.65"
                        strokeWidth="2"
                        strokeDasharray="6 4"
                        className="pointer-events-none"
                      />
                    );
                  })()}

                  {/* Clickable line item targets: clean padded box, transparent center */}
                  {lineBoxes.map(({ line, bbox, summary }, boxIdx) => {
                    const [ymin, xmin, ymax, xmax] = padBox(bbox, 6, 8);
                    const isFocused = activeFocusLineNo === line.lineNo;
                    const stroke =
                      summary.status === 'ERROR'
                        ? '#DC2626'
                        : summary.status === 'INFO'
                          ? '#0284C7'
                          : '#059669';

                    return (
                      <g
                        key={`${line.lineNo}-${boxIdx}`}
                        onClick={() => {
                          if (dragPanRef.current.moved) return;
                          onSelectLine(selectedLineNo === line.lineNo ? null : line.lineNo);
                        }}
                        className="cursor-pointer"
                      >
                        <rect
                          x={xmin}
                          y={ymin}
                          width={Math.max(20, xmax - xmin)}
                          height={Math.max(16, ymax - ymin)}
                          rx="3"
                          fill="transparent"
                          stroke={stroke}
                          strokeWidth={isFocused ? 2.4 : gridVisible ? 1.2 : 0}
                          strokeOpacity={isFocused ? 0.92 : gridVisible ? 0.45 : 0}
                          strokeDasharray={isFocused ? undefined : '4 3'}
                        />
                      </g>
                    );
                  })}

                  {/* Summary Totals Zone: clean padded box, transparent center */}
                  {(sweepTarget === 'SUMMARY' || gridVisible) && (() => {
                    const [sy1, sx1, sy2, sx2] = padBox(summaryBox, 8, 8);
                    return (
                      <rect
                        x={sx1}
                        y={sy1}
                        width={Math.max(20, sx2 - sx1)}
                        height={Math.max(20, sy2 - sy1)}
                        rx="4"
                        fill="none"
                        stroke={mathReport?.isVerified ? '#059669' : '#DC2626'}
                        strokeWidth={sweepTarget === 'SUMMARY' ? 2.4 : 1.2}
                        strokeOpacity={sweepTarget === 'SUMMARY' ? 0.92 : 0.45}
                        strokeDasharray={sweepTarget === 'SUMMARY' ? undefined : '4 3'}
                        className="pointer-events-none"
                      />
                    );
                  })()}

                  {/* Lupa AI Target Square: padded outer frame, zero fill & zero crosshairs so text stays 100% readable */}
                  {magnifierHighlight && (() => {
                    const [my1, mx1, my2, mx2] = padBox(magnifierHighlight.bbox, 14, 14);
                    const color = magnifierHighlight.found ? '#7C3AED' : '#D97706';
                    return (
                      <rect
                        x={mx1}
                        y={my1}
                        width={Math.max(28, mx2 - mx1)}
                        height={Math.max(24, my2 - my1)}
                        rx="4"
                        fill="none"
                        stroke={color}
                        strokeWidth="2.4"
                        className="pointer-events-none"
                      />
                    );
                  })()}
                </svg>
              )}

              {/* Compact Lupa AI Label positioned cleanly outside above the padded square */}
              {magnifierHighlight && (() => {
                const [my1, mx1] = padBox(magnifierHighlight.bbox, 14, 14);
                return (
                  <div
                    style={{
                      top: `${Math.min(90, Math.max(1, my1 / 10 - 4.2))}%`,
                      left: `${Math.min(62, Math.max(2, mx1 / 10))}%`,
                    }}
                    className={`absolute z-20 px-2 py-0.5 rounded text-[10px] font-semibold shadow-xs border pointer-events-none max-w-[60%] truncate ${
                      magnifierHighlight.found
                        ? 'bg-violet-800/95 text-white border-violet-700'
                        : 'bg-amber-800/95 text-white border-amber-700'
                    }`}
                  >
                    {magnifierHighlight.label}
                  </div>
                );
              })()}

              {/* Floating Live Verification Callout Anchored Cleanly Below Active Line Box */}
              {!magnifierHighlight && activeCallout && (
                <div
                  style={{
                    top: `${Math.min(88, Math.max(4, activeCallout.bbox[2] / 10 + 1.4))}%`,
                    left: `${Math.min(48, Math.max(3, activeCallout.bbox[1] / 10))}%`,
                  }}
                  className={`absolute z-10 px-2 py-1 rounded text-[10px] font-mono tabular-nums font-semibold shadow-xs border pointer-events-none max-w-[92%] truncate ${
                    activeCallout.status === 'ERROR'
                      ? 'bg-red-900/95 text-white border-red-700'
                      : activeCallout.status === 'INFO'
                        ? 'bg-sky-900/95 text-white border-sky-700'
                        : 'bg-emerald-900/95 text-white border-emerald-700'
                  }`}
                >
                  {activeCallout.text}
                </div>
              )}

              {/* Official Accounting Audit Stamp Overlay */}
              {stampVisible && doc && mathReport && (
                <div className="absolute bottom-3 right-3 z-20 pointer-events-none">
                  <AuditStampSvg
                    report={mathReport}
                    documentNumber={doc.documentNumber}
                    currency={doc.currency}
                    issueDate={doc.issueDate}
                  />
                </div>
              )}
            </div>
          </div>
        ) : uploadedPreviewUrl && isPdf && pdfRenderFailed ? (
          <div className="relative w-full">
            <iframe
              title={`Podgląd PDF ${uploadedFileName ?? ''}`}
              src={uploadedPreviewUrl}
              className="w-full h-[520px] rounded border border-slate-200 bg-white"
            />
            {doc && mathReport && showStamp && (
              <div className="absolute bottom-4 right-4 z-20 pointer-events-none">
                <AuditStampSvg
                  report={mathReport}
                  documentNumber={doc.documentNumber}
                  currency={doc.currency}
                  issueDate={doc.issueDate}
                />
              </div>
            )}
          </div>
        ) : uploadedFileName ? (
          <div className="text-center p-6 bg-white border border-slate-200 rounded-lg max-w-sm">
            <FileText className="w-8 h-8 text-blue-700 mx-auto" />
            <div className="mt-2 text-xs font-semibold text-slate-900">{uploadedFileName}</div>
            <div className="mt-1 text-xs text-slate-500">
              {isPdf ? 'Renderowanie podglądu PDF i siatki...' : 'Plik przesłany do analizy przez agenta AI.'}
            </div>
          </div>
        ) : (
          <div className="w-full max-w-md border-2 border-dashed border-slate-300 bg-white rounded-lg p-8 text-center">
            <Upload className="w-8 h-8 text-blue-700 mx-auto" />
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              Upuść dokument finansowy tutaj
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              Obsługiwane formaty: <strong>PDF</strong> (faktury, WZ, korekty), skany oraz zdjęcia (<strong>PNG, JPG, WEBP</strong>) i zrzuty ekranu.
            </p>

            {constructionSites.length > 0 && onChangeSelectedSiteId && (
              <div className="mt-4 text-left">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Docelowa budowa (opcjonalnie):
                </label>
                <select
                  aria-label="Docelowa budowa przed wgraniem dokumentu"
                  value={selectedSiteId}
                  onChange={(e) => onChangeSelectedSiteId(e.target.value)}
                  className={`w-full rounded-md border px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                    selectedSiteId && managedSiteIds.includes(selectedSiteId)
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                      : 'border-slate-300 bg-white text-slate-800'
                  }`}
                >
                  <option value="">Budowa: rozpoznaj auto</option>
                  {managedSiteIds.length > 0 && constructionSites.some((s) => managedSiteIds.includes(s.id)) ? (
                    <>
                      <optgroup label="Twoje budowy">
                        {constructionSites
                          .filter((s) => managedSiteIds.includes(s.id))
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              ★ {s.name}
                            </option>
                          ))}
                      </optgroup>
                      {constructionSites.some((s) => !managedSiteIds.includes(s.id)) && (
                        <optgroup label="Pozostałe budowy (np. zastępstwo)">
                          {constructionSites
                            .filter((s) => !managedSiteIds.includes(s.id))
                            .map((s) => (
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
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Wybierz PDF lub obraz
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onPasteFromClipboard) {
                    void onPasteFromClipboard(selectedSiteId);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100 transition-colors cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-indigo-700" />
                Wklej zrzut (Ctrl+V)
              </button>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Możesz też wkleić zrzut ekranu skrótem Ctrl+V</span>
            </div>
          </div>
        )}
      </div>

      {/* Stamp / Grid status caption when verified */}
      {doc && mathReport && (
        <div className="px-4 py-2 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-1.5 min-w-0">
            <CheckCircle2
              className={`w-3.5 h-3.5 shrink-0 ${mathReport.isVerified ? 'text-emerald-700' : 'text-red-700'}`}
            />
            <span className="truncate">
              {activeFocusLineNo !== null
                ? `Wskazano pozycję ${activeFocusLineNo}`
                : focusRegion
                  ? `Sekcja: ${focusRegion.label}`
                  : 'Kółko myszy: zoom · Przeciągnij: przesuwanie'}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-[11px] text-slate-400">
              Scroll: zoom · Przeciągnij: przesuń
            </span>
            {selectedLineNo !== null && (
              <button
                type="button"
                onClick={() => onSelectLine(null)}
                className="text-blue-700 hover:underline font-medium"
              >
                Pokaż cały obszar
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
