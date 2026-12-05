// src/lib/pdf/pdf-page-splitter.ts
// Dzieli wielostronicowy PDF na pojedyncze strony (1-stronicowe bufory PDF) za pomocą `pdf-lib`.
// Umożliwia niezawodne przetwarzanie paczek skanów (np. 7 WZ w jednym pliku PDF).

import { PDFDocument } from 'pdf-lib';

export async function splitPdfIntoPageBuffers(buffer: Buffer): Promise<Buffer[]> {
  try {
    const srcDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    const pageCount = srcDoc.getPageCount();
    if (pageCount <= 1) {
      return [buffer];
    }

    const pages: Buffer[] = [];
    for (let i = 0; i < pageCount; i++) {
      const singleDoc = await PDFDocument.create();
      const [copiedPage] = await singleDoc.copyPages(srcDoc, [i]);
      singleDoc.addPage(copiedPage);
      const bytes = await singleDoc.save();
      pages.push(Buffer.from(bytes));
    }
    return pages;
  } catch (err) {
    console.warn('[pdf-page-splitter] Nie udało się podzielić PDF na strony, przetwarzanie jako całość:', err);
    return [buffer];
  }
}

export async function mergePdfPageBuffers(buffers: Buffer[]): Promise<Buffer> {
  if (buffers.length === 0) return Buffer.alloc(0);
  if (buffers.length === 1) return buffers[0];
  try {
    const mergedDoc = await PDFDocument.create();
    for (const buf of buffers) {
      const src = await PDFDocument.load(buf, { ignoreEncryption: true });
      const indices = Array.from({ length: src.getPageCount() }, (_, i) => i);
      const copied = await mergedDoc.copyPages(src, indices);
      for (const page of copied) {
        mergedDoc.addPage(page);
      }
    }
    const bytes = await mergedDoc.save();
    return Buffer.from(bytes);
  } catch (err) {
    console.warn('[pdf-page-splitter] Błąd łączenia stron PDF:', err);
    return buffers[0];
  }
}

export async function mergeImagesToPdfBuffer(
  images: Array<{ buffer: Buffer; mimeType?: string }>
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  for (const item of images) {
    const mime = (item.mimeType || '').toLowerCase();
    if (mime === 'application/pdf') {
      try {
        const src = await PDFDocument.load(item.buffer, { ignoreEncryption: true });
        const copied = await pdfDoc.copyPages(src, src.getPageIndices());
        for (const p of copied) pdfDoc.addPage(p);
      } catch {
        // ignore invalid PDF page
      }
      continue;
    }

    const embedded = mime.includes('png')
      ? await pdfDoc.embedPng(item.buffer)
      : await pdfDoc.embedJpg(item.buffer);
    const page = pdfDoc.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: embedded.width,
      height: embedded.height,
    });
  }
  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}
