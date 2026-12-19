import * as pdfjsLib from 'pdfjs-dist';
const pdfWorkerUrl = '/pdf.worker.min.mjs';
import type { BoundingBox, VisualCropRegion } from './types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Nie udało się wczytać obrazu do wycięcia fragmentu.'));
    img.src = src;
  });
}

/**
 * Renders page 1 of a PDF data URL into a high-resolution PNG data URL
 * so zoom/pan, bbox highlights, canvas CUT cutouts, and Flash-Lite scans work seamlessly on PDFs too.
 */
export async function renderPdfFirstPageToDataUrl(pdfDataUrl: string): Promise<string> {
  const base64Marker = ';base64,';
  const idx = pdfDataUrl.indexOf(base64Marker);
  const rawBase64 = idx >= 0 ? pdfDataUrl.slice(idx + base64Marker.length) : pdfDataUrl;
  const binary = atob(rawBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 2.0 });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Brak kontekstu Canvas 2D do renderowania PDF.');

  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  return canvas.toDataURL('image/png');
}

/**
 * Rozszerza znormalizowany bbox [ymin, xmin, ymax, xmax] (0..1000) o adaptacyjny margines
 * proporcjonalny do rozmiaru wycinka (odporność na zdjęcia z różnej odległości i lekkie przesunięcia).
 */
export function expandBoundingBoxWithPadding(
  bbox: BoundingBox,
  paddingFrac = 0.18
): BoundingBox {
  const safePad = Math.max(0, Math.min(0.35, paddingFrac));
  const [rawYmin, rawXmin, rawYmax, rawXmax] = bbox;
  const h = Math.max(10, rawYmax - rawYmin);
  const w = Math.max(10, rawXmax - rawXmin);
  const padY = Math.round(h * safePad);
  const padX = Math.round(w * safePad);
  return [
    Math.max(0, Math.round(rawYmin - padY)),
    Math.max(0, Math.round(rawXmin - padX)),
    Math.min(1000, Math.round(rawYmax + padY)),
    Math.min(1000, Math.round(rawXmax + padX)),
  ];
}

/**
 * Pure client-side CUT function (0 PLN AI, < 20ms):
 * Slices one or multiple normalized [ymin, xmin, ymax, xmax] (0..1000) regions
 * from an image data URL into crisp PNG cutout data URLs.
 */
export async function cropRegionsFromImageDataUrl(
  imageDataUrl: string,
  regions: VisualCropRegion[],
  paddingRatio = 0.015
): Promise<Record<string, string>> {
  if (!imageDataUrl || regions.length === 0) return {};
  const img = await loadImageElement(imageDataUrl);
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) return {};

  const out: Record<string, string> = {};
  const padX = Math.round(natW * paddingRatio);
  const padY = Math.round(natH * paddingRatio);

  for (const region of regions) {
    const effectiveBbox =
      region.source === 'SCHEMA_CUT'
        ? expandBoundingBoxWithPadding(region.bbox, 0.18)
        : region.bbox;
    const [ymin, xmin, ymax, xmax] = effectiveBbox;
    const sx = Math.max(0, Math.floor((xmin / 1000) * natW) - padX);
    const sy = Math.max(0, Math.floor((ymin / 1000) * natH) - padY);
    const ex = Math.min(natW, Math.ceil((xmax / 1000) * natW) + padX);
    const ey = Math.min(natH, Math.ceil((ymax / 1000) * natH) + padY);
    const sw = Math.max(16, ex - sx);
    const sh = Math.max(16, ey - sy);

    const canvas = document.createElement('canvas');
    // Upscale tiny regions gently so signatures/stamps stay sharp in the side panel
    const scaleFactor = sw < 320 ? Math.min(2, 360 / sw) : 1;
    canvas.width = Math.round(sw * scaleFactor);
    canvas.height = Math.round(sh * scaleFactor);

    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    out[region.id] = canvas.toDataURL('image/png');
  }

  return out;
}

/**
 * Helper to strip data URL prefix into raw base64 + mimeType for server API payloads.
 */
export function splitDataUrl(dataUrl: string, fallbackMime = 'image/png'): {
  base64: string;
  mimeType: string;
} {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], base64: match[2] };
  }
  return { mimeType: fallbackMime, base64: dataUrl };
}

/**
 * Computes optimal zoom scale and offset so a target normalized bbox [ymin, xmin, ymax, xmax]
 * centers cleanly in the modal viewport.
 */
export function computeFocusTransformForBbox(
  bbox: BoundingBox,
  imgRenderedWidth: number,
  imgRenderedHeight: number,
  viewportWidth: number,
  viewportHeight: number
): { scale: number; x: number; y: number } {
  const [ymin, xmin, ymax, xmax] = bbox;
  const cxNorm = (xmin + xmax) / 2000;
  const cyNorm = (ymin + ymax) / 2000;
  const boxW = Math.max(0.06, (xmax - xmin) / 1000) * imgRenderedWidth;
  const boxH = Math.max(0.05, (ymax - ymin) / 1000) * imgRenderedHeight;

  const targetScaleX = (viewportWidth * 0.65) / boxW;
  const targetScaleY = (viewportHeight * 0.55) / boxH;
  const scale = Math.max(1.35, Math.min(3.4, Number(Math.min(targetScaleX, targetScaleY).toFixed(2))));

  const dxFromCenter = (cxNorm - 0.5) * imgRenderedWidth;
  const dyFromCenter = (cyNorm - 0.5) * imgRenderedHeight;

  return {
    scale,
    x: Math.round(-dxFromCenter * scale),
    y: Math.round(-dyFromCenter * scale),
  };
}
