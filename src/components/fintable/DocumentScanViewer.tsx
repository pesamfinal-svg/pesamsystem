'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  RotateCw,
} from 'lucide-react';

const PDF_WORKER_URL = '/pdf.worker.min.mjs';
if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions.workerSrc !== PDF_WORKER_URL) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4.0;
const PDF_RENDER_SCALE = 2.5;

interface RenderedPage {
  key: string;
  url: string;
  width: number;
  height: number;
}

export interface DocumentScanViewerProps {
  previewUrl: string | null;
  previewMime: string;
  fileName?: string | null;
  title?: string;
  loading?: boolean;
  emptyMessage?: string;
}

function clampZoom(value: number): number {
  return Number(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)).toFixed(2));
}

function rotateImageToDataUrl(
  src: string,
  rotation: number
): Promise<{ url: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const normRot = ((rotation % 360) + 360) % 360;
      if (normRot === 0) {
        resolve({ url: src, width: img.naturalWidth || 800, height: img.naturalHeight || 1100 });
        return;
      }
      const swap = normRot === 90 || normRot === 270;
      const w = swap ? img.naturalHeight : img.naturalWidth;
      const h = swap ? img.naturalWidth : img.naturalHeight;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas 2D context unavailable'));
        return;
      }
      ctx.translate(w / 2, h / 2);
      ctx.rotate((normRot * Math.PI) / 180);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      resolve({ url: canvas.toDataURL('image/png'), width: w, height: h });
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

export function DocumentScanViewer(props: DocumentScanViewerProps) {
  return <DocumentScanViewerInner key={props.previewUrl ?? 'empty'} {...props} />;
}

function DocumentScanViewerInner({
  previewUrl,
  previewMime,
  fileName,
  title = 'Dokument',
  loading = false,
  emptyMessage = 'Brak lokalnego pliku obrazu — sprawdź pozycje lub zakładkę OCR / JSON.',
}: DocumentScanViewerProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const pdfTaskRef = useRef<PDFDocumentLoadingTask | null>(null);
  const pageCacheRef = useRef<Map<string, RenderedPage>>(new Map());

  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const [rotation, setRotation] = useState(0);
  const [pageNo, setPageNo] = useState(1);
  const [numPages, setNumPages] = useState(1);
  const [pdfLoadVersion, setPdfLoadVersion] = useState(0);
  const [renderedPage, setRenderedPage] = useState<RenderedPage | null>(null);
  const [pdfFailed, setPdfFailed] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(640);
  const [isPanning, setIsPanning] = useState(false);

  const panStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ active: false, pointerId: -1, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });

  const isPdf = Boolean(
    previewUrl &&
      (previewMime.toLowerCase().includes('pdf') ||
        previewUrl.startsWith('data:application/pdf'))
  );

  const currentRenderKey = `${pageNo}_${rotation}`;
  const isRendering = Boolean(previewUrl && !pdfFailed && renderedPage?.key !== currentRenderKey);

  // Measure viewport width so zoom = 1 always fits the document cleanly edge-to-edge
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setViewportWidth(w);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load PDF document proxy once per previewUrl
  useEffect(() => {
    if (!isPdf || !previewUrl) {
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        let docSource: { url: string } | { data: Uint8Array } = { url: previewUrl };
        if (previewUrl.startsWith('data:') && previewUrl.includes('base64,')) {
          const b64 = previewUrl.split('base64,')[1] || '';
          const bin = window.atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          docSource = { data: bytes };
        }

        const loadingTask = pdfjsLib.getDocument(docSource);
        pdfTaskRef.current = loadingTask;
        const pdf = await loadingTask.promise;
        if (cancelled) {
          void loadingTask.destroy();
          return;
        }
        pdfDocRef.current = pdf;
        const total = Math.max(1, pdf.numPages || 1);
        setNumPages(total);
        setPdfLoadVersion((v) => v + 1);
      } catch (err) {
        console.error('DocumentScanViewer PDF load error:', err);
        if (!cancelled) {
          setPdfFailed(true);
        }
      }
    })();

    return () => {
      cancelled = true;
      pdfDocRef.current = null;
      if (pdfTaskRef.current) {
        void pdfTaskRef.current.destroy();
        pdfTaskRef.current = null;
      }
    };
  }, [isPdf, previewUrl]);

  // Render active PDF page (or rotated image) at high DPI
  useEffect(() => {
    if (!previewUrl || pdfFailed) return;

    const cacheKey = currentRenderKey;
    const cached = pageCacheRef.current.get(cacheKey);
    if (cached) {
      const raf = window.requestAnimationFrame(() => setRenderedPage(cached));
      return () => window.cancelAnimationFrame(raf);
    }

    if (!isPdf) {
      let cancelled = false;
      rotateImageToDataUrl(previewUrl, rotation)
        .then((res) => {
          if (!cancelled) {
            const entry: RenderedPage = { key: cacheKey, ...res };
            pageCacheRef.current.set(cacheKey, entry);
            setRenderedPage(entry);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setRenderedPage({ key: cacheKey, url: previewUrl, width: 800, height: 1100 });
          }
        });
      return () => {
        cancelled = true;
      };
    }

    // PDF rendering
    const pdf = pdfDocRef.current;
    if (!pdf) return;

    let cancelled = false;

    (async () => {
      try {
        const targetPage = Math.min(Math.max(1, pageNo), pdf.numPages || 1);
        const page = await pdf.getPage(targetPage);
        if (cancelled) return;
        const totalRotation = (page.rotate + rotation) % 360;
        const vp = page.getViewport({ scale: PDF_RENDER_SCALE, rotation: totalRotation });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Brak kontekstu 2D');
        await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
        if (cancelled) return;
        const result: RenderedPage = {
          key: cacheKey,
          url: canvas.toDataURL('image/png'),
          width: canvas.width,
          height: canvas.height,
        };
        pageCacheRef.current.set(cacheKey, result);
        setRenderedPage(result);
      } catch (err) {
        console.error('DocumentScanViewer PDF page render error:', err);
        if (!cancelled) {
          setPdfFailed(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isPdf, previewUrl, pageNo, rotation, currentRenderKey, pdfLoadVersion, pdfFailed]);

  // Smooth zoom anchored to a point (cursor or viewport center)
  const zoomAtPoint = useCallback((nextZoomRaw: number, clientX?: number, clientY?: number) => {
    const viewport = viewportRef.current;
    const sheet = sheetRef.current;
    const prevZoom = zoomRef.current;
    const nextZoom = clampZoom(nextZoomRaw);
    if (nextZoom === prevZoom) return;

    if (!viewport || !sheet) {
      zoomRef.current = nextZoom;
      setZoom(nextZoom);
      return;
    }

    const rect = viewport.getBoundingClientRect();
    const anchorX = clientX !== undefined ? clientX - rect.left : viewport.clientWidth / 2;
    const anchorY = clientY !== undefined ? clientY - rect.top : viewport.clientHeight / 2;

    const docX = viewport.scrollLeft + anchorX - sheet.offsetLeft;
    const docY = viewport.scrollTop + anchorY - sheet.offsetTop;
    const scaleRatio = nextZoom / prevZoom;

    zoomRef.current = nextZoom;
    setZoom(nextZoom);

    window.requestAnimationFrame(() => {
      const nextSheet = sheetRef.current;
      if (!nextSheet) return;
      viewport.scrollLeft = Math.max(0, nextSheet.offsetLeft + docX * scaleRatio - anchorX);
      viewport.scrollTop = Math.max(0, nextSheet.offsetTop + docY * scaleRatio - anchorY);
    });
  }, []);

  const handleResetZoom = useCallback(() => {
    zoomRef.current = 1;
    setZoom(1);
    if (viewportRef.current) {
      viewportRef.current.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    }
  }, []);

  // Direct mouse wheel / trackpad pinch zoom anchored to cursor
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !renderedPage) return;

    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 0.5) return;
      e.preventDefault();

      // Finer step for smooth trackpad / pinch, snappier step for mouse wheel
      const isFine = e.ctrlKey || Math.abs(e.deltaY) < 40;
      const step = isFine ? 1.08 : 1.15;
      const factor = e.deltaY < 0 ? step : 1 / step;
      zoomAtPoint(zoomRef.current * factor, e.clientX, e.clientY);
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, [renderedPage, zoomAtPoint]);

  // Keyboard shortcuts for zoom (+, -, 0) and PDF pages (ArrowLeft / ArrowRight)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput) return;

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomAtPoint(zoomRef.current + 0.25);
      } else if (e.key === '-') {
        e.preventDefault();
        zoomAtPoint(zoomRef.current - 0.25);
      } else if (e.key === '0') {
        e.preventDefault();
        handleResetZoom();
      } else if (isPdf && numPages > 1 && e.key === 'ArrowLeft') {
        e.preventDefault();
        setPageNo((p) => Math.max(1, p - 1));
      } else if (isPdf && numPages > 1 && e.key === 'ArrowRight') {
        e.preventDefault();
        setPageNo((p) => Math.min(numPages, p + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPdf, numPages, zoomAtPoint, handleResetZoom]);

  // Pointer drag-to-pan
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !viewportRef.current || !renderedPage) return;
    panStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: viewportRef.current.scrollLeft,
      scrollTop: viewportRef.current.scrollTop,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPanning(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panStateRef.current.active || !viewportRef.current) return;
    const dx = e.clientX - panStateRef.current.startX;
    const dy = e.clientY - panStateRef.current.startY;
    viewportRef.current.scrollLeft = panStateRef.current.scrollLeft - dx;
    viewportRef.current.scrollTop = panStateRef.current.scrollTop - dy;
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panStateRef.current.active) return;
    panStateRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsPanning(false);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!renderedPage) return;
    if (zoomRef.current > 1.15) {
      handleResetZoom();
    } else {
      zoomAtPoint(2.0, e.clientX, e.clientY);
    }
  };

  const handleDownloadOriginal = () => {
    if (!previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = fileName || `${title}.${isPdf ? 'pdf' : 'png'}`;
    a.click();
  };

  // Fit-to-width base dimensions
  const baseWidth = Math.max(240, viewportWidth - 32);
  const aspectRatio =
    renderedPage && renderedPage.width > 0 ? renderedPage.height / renderedPage.width : 1.414;
  const displayWidth = Math.round(baseWidth * zoom);
  const displayHeight = Math.round(displayWidth * aspectRatio);

  return (
    <div className="flex flex-col h-full min-h-0 bg-slate-100">
      {/* Compact single toolbar — no browser PDF chrome, no thumbnail sidebar */}
      <div className="shrink-0 px-3 py-1.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-[11px]">
        <span
          className="font-semibold text-slate-600 truncate min-w-0"
          title={fileName ? `Oryginał dokumentu · ${fileName}` : 'Oryginał dokumentu'}
        >
          Oryginał dokumentu
          {fileName ? ` · ${fileName}` : ''}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Page switcher: shown ONLY for multi-page PDFs */}
          {isPdf && numPages > 1 && (
            <div className="inline-flex items-center rounded-md border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setPageNo((p) => Math.max(1, p - 1))}
                disabled={pageNo <= 1}
                className="p-1 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                title="Poprzednia strona (←)"
              >
                <ChevronLeft className="w-3.5 h-3.5 text-slate-700" />
              </button>
              <span className="px-1.5 font-mono text-[10px] text-slate-700 tabular-nums select-none">
                {pageNo}/{numPages}
              </span>
              <button
                type="button"
                onClick={() => setPageNo((p) => Math.min(numPages, p + 1))}
                disabled={pageNo >= numPages}
                className="p-1 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                title="Następna strona (→)"
              >
                <ChevronRight className="w-3.5 h-3.5 text-slate-700" />
              </button>
            </div>
          )}

          {/* Zoom controls */}
          <div className="inline-flex items-center rounded-md border border-slate-200 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => zoomAtPoint(zoomRef.current - 0.25)}
              disabled={!renderedPage || zoom <= MIN_ZOOM}
              className="p-1 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
              title="Oddal (−)"
            >
              <Minus className="w-3.5 h-3.5 text-slate-700" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              disabled={!renderedPage}
              className="px-1.5 py-0.5 font-mono text-[11px] text-slate-700 hover:bg-slate-100 tabular-nums min-w-[44px] text-center cursor-pointer"
              title="Dopasuj do szerokości (0)"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => zoomAtPoint(zoomRef.current + 0.25)}
              disabled={!renderedPage || zoom >= MAX_ZOOM}
              className="p-1 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
              title="Przybliż (+)"
            >
              <Plus className="w-3.5 h-3.5 text-slate-700" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetZoom}
            disabled={!renderedPage || zoom === 1}
            className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-35 text-slate-600 cursor-pointer"
            title="Dopasuj do szerokości (0)"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            disabled={!renderedPage}
            className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-35 text-slate-600 cursor-pointer"
            title="Obróć o 90°"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          {previewUrl && (
            <>
              <button
                type="button"
                onClick={handleDownloadOriginal}
                className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                title="Pobierz oryginał"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                title="Otwórz w nowej karcie"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </>
          )}
        </div>
      </div>

      {/* Interactive document canvas */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onDoubleClick={handleDoubleClick}
        className={`flex-1 min-h-0 overflow-auto relative select-none ${
          renderedPage ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
      >
        {loading || (isRendering && !renderedPage) ? (
          <div className="h-full w-full flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            Ładowanie oryginału...
          </div>
        ) : previewUrl && pdfFailed ? (
          <iframe
            src={`${previewUrl}#navpanes=0&view=FitH`}
            title={title}
            className="w-full h-full border-0 bg-white"
          />
        ) : renderedPage ? (
          <div className="min-w-full min-h-full p-4 flex items-start justify-center">
            <div
              ref={sheetRef}
              style={{ width: displayWidth, height: displayHeight }}
              className="relative shrink-0 bg-white rounded shadow-md ring-1 ring-slate-900/5 overflow-hidden"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={renderedPage.url}
                alt={title}
                draggable={false}
                className="w-full h-full block object-contain pointer-events-none"
              />
              {isRendering && (
                <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-slate-600" />
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center text-center text-xs text-slate-500 gap-1.5 px-6">
            <FileText className="w-8 h-8 text-slate-300" />
            <div>{emptyMessage}</div>
          </div>
        )}
      </div>

      {/* Subtle footer hint */}
      {renderedPage && (
        <div className="shrink-0 px-3 py-1 border-t border-slate-200/80 bg-slate-50/90 flex items-center justify-between text-[10px] text-slate-500">
          <span>Kółko myszy: przybliż w miejscu kursora · Przeciągnij: przesuń · 2× klik: 200%</span>
          {isPdf && numPages > 1 && (
            <span className="font-mono text-slate-600">
              Strona {pageNo} z {numPages}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
