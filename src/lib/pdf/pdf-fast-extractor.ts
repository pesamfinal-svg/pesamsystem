// src/lib/pdf/pdf-fast-extractor.ts
// Ekstraktor pełnego tekstu z PDF z warstwą tekstową (Fast Path) oparty o silnik `unpdf` (PDF.js).
// Obsługuje standardy ERP (Subiekt GT/nexo, Comarch Optima, Enova, Symfonia, Wapro):
//   - tabele ToUnicode, /ObjStm, Identity-H, UTF-16, Windows-1250.

import { extractText } from 'unpdf';
import { sanitizePolishErpArtifacts } from './polish-erp-sanitizer';

export { sanitizePolishErpArtifacts };

export interface ExtractedPdfText {
    fullText: string;
    pageTexts: string[];
    charCount: number;
    extractionTimeMs: number;
}

export async function extractFullTextFromPdf(buffer: Buffer): Promise<ExtractedPdfText> {
    const startTime = performance.now();

    try {
        const { text } = await extractText(new Uint8Array(buffer), { mergePages: false });
        const rawPages = Array.isArray(text) ? text : [String(text || '')];

        const pageTexts = rawPages
            .map(page => sanitizePolishErpArtifacts(page || '').trim())
            .filter(Boolean);

        const fullText = sanitizePolishErpArtifacts(pageTexts.join('\n\n'));
        const extractionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;

        return {
            fullText,
            pageTexts,
            charCount: fullText.length,
            extractionTimeMs,
        };
    } catch (err) {
        console.warn('[pdf-fast-extractor] Błąd ekstrakcji unpdf:', err);
        const extractionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;
        return {
            fullText: '',
            pageTexts: [],
            charCount: 0,
            extractionTimeMs,
        };
    }
}
