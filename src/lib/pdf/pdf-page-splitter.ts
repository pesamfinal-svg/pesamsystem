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
