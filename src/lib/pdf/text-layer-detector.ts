// src/lib/pdf/text-layer-detector.ts
// Detektor warstwy tekstowej w plikach PDF / obrazach / audio oparty o `unpdf`.

import { extractFullTextFromPdf } from './pdf-fast-extractor';

export interface DetectionResult {
    fileName: string;
    fileType: 'pdf' | 'image' | 'audio' | 'unknown';
    hasTextLayer: boolean;
    extractedCharactersCount: number;
    extractedTextSample: string;
    recommendedPath: 'FAST_PATH' | 'SLOW_PATH' | 'SPEECH_TO_TEXT';
    reason: string;
    executionTimeMs: number;
    detectedMetadata?: {
        isComarchOptima?: boolean;
        hasImages?: boolean;
        hasFonts?: boolean;
        nipFound?: string | null;
        docNumberFound?: string | null;
    };
}

/**
 * Detektor warstwy tekstowej w plikach PDF / obrazach / audio.
 * Dla plików PDF wykorzystuje przemysłowy ekstraktor `unpdf` (PDF.js) zamiast ręcznego parsowania strumieni.
 */
export async function detectDocumentTextLayer(
    buffer: Buffer,
    fileName: string,
    mimeType?: string
): Promise<DetectionResult> {
    const startTime = performance.now();
    const lowerName = fileName.toLowerCase();

    // 1. Sprawdzenie plików graficznych (zdjęcia z kabiny auta, skany JPG/PNG)
    const isImage = (
        mimeType?.startsWith('image/') ||
        lowerName.endsWith('.jpg') ||
        lowerName.endsWith('.jpeg') ||
        lowerName.endsWith('.png') ||
        lowerName.endsWith('.webp') ||
        lowerName.endsWith('.bmp') ||
        lowerName.endsWith('.tiff')
    );

    if (isImage) {
        const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;
        return {
            fileName,
            fileType: 'image',
            hasTextLayer: false,
            extractedCharactersCount: 0,
            extractedTextSample: '',
            recommendedPath: 'SLOW_PATH',
            reason: 'Plik jest rastrowym zdjęciem/grafiką ze smartfona lub skanera bez cyfrowej warstwy tekstu. Wymagany model wizyjny (Agent-Vision).',
            executionTimeMs,
            detectedMetadata: {
                hasImages: true,
                hasFonts: false
            }
        };
    }

    // 2. Sprawdzenie plików audio (notatki dyktowane przez kierowców)
    const isAudio = (
        mimeType?.startsWith('audio/') ||
        lowerName.endsWith('.mp3') ||
        lowerName.endsWith('.m4a') ||
        lowerName.endsWith('.wav') ||
        lowerName.endsWith('.ogg') ||
        lowerName.endsWith('.aac')
    );

    if (isAudio) {
        const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;
        return {
            fileName,
            fileType: 'audio',
            hasTextLayer: false,
            extractedCharactersCount: 0,
            extractedTextSample: '',
            recommendedPath: 'SPEECH_TO_TEXT',
            reason: 'Plik dźwiękowy (notatka foniczna kierowcy). Kierowany do transkrypcji Agent-Audio.',
            executionTimeMs
        };
    }

    // 3. Sprawdzenie pliku PDF
    const isPdf =
        mimeType === 'application/pdf' ||
        lowerName.endsWith('.pdf') ||
        buffer.subarray(0, 5).toString('ascii').startsWith('%PDF');

    if (!isPdf) {
        const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;
        return {
            fileName,
            fileType: 'unknown',
            hasTextLayer: false,
            extractedCharactersCount: 0,
            extractedTextSample: '',
            recommendedPath: 'SLOW_PATH',
            reason: 'Nierozpoznany format pliku. Domyślnie skierowany do analizy wizyjnej.',
            executionTimeMs
        };
    }

    // Analiza warstwy tekstowej przez unpdf (bez fałszywego parsowania surowych strumieni/krzywych)
    const extracted = await extractFullTextFromPdf(buffer);
    const cleanedText = (extracted.fullText || '').trim();
    const alnumCount = (cleanedText.match(/[a-zA-Z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g) || []).length;
    const textSample = cleanedText.slice(0, 250);

    const isComarchOptima = /Comarch|Optima|CDN Optima|WNT|WZT?\//i.test(cleanedText);
    const nipMatch = cleanedText.match(/\b\d{3}[-\s]?\d{3}[-\s]?\d{2}[-\s]?\d{2}\b|\b\d{10}\b/);
    const docNumberMatch = cleanedText.match(/(?:WZ|WZT|WZP|FA|FV)[0-9A-Z/\-_]{3,25}/i);

    const hasTextLayer = alnumCount >= 30;
    const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;

    if (hasTextLayer) {
        return {
            fileName,
            fileType: 'pdf',
            hasTextLayer: true,
            extractedCharactersCount: alnumCount,
            extractedTextSample: textSample,
            recommendedPath: 'FAST_PATH',
            reason: `Wykryto czytelną warstwę tekstową przez unpdf (${alnumCount} znaków alfanumerycznych${isComarchOptima ? ', struktura Comarch ERP' : ''}). Plik kwalifikuje się do Agent-FastPath.`,
            executionTimeMs,
            detectedMetadata: {
                isComarchOptima,
                hasImages: false,
                hasFonts: true,
                nipFound: nipMatch ? nipMatch[0] : null,
                docNumberFound: docNumberMatch ? docNumberMatch[0] : null
            }
        };
    }

    return {
        fileName,
        fileType: 'pdf',
        hasTextLayer: false,
        extractedCharactersCount: alnumCount,
        extractedTextSample: textSample,
        recommendedPath: 'SLOW_PATH',
        reason: `Plik PDF nie posiada czytelnej warstwy tekstowej (${alnumCount} znaków alfanumerycznych wg unpdf < 30). Jest to skan lub PDF wektorowy (np. KSeF na krzywych). Kierowany bezpośrednio do Agent-Vision.`,
        executionTimeMs,
        detectedMetadata: {
            isComarchOptima: false,
            hasImages: true,
            hasFonts: false
        }
    };
}
