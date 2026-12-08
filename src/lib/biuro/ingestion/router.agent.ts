// src/lib/biuro/ingestion/router.agent.ts
//
// Agent Dyspozytor (Ingestion Router Agent)
// Deterministyczny router (0 zł kosztu, 2-5 ms):
// - XML / JSON KSeF -> Agent-KSeF (natywny, 100% deterministyczny parser 0 zł)
// - Audio -> Agent-Audio (STT)
// - Wszystkie pliki PDF (cyfrowe i skany) oraz obrazy -> Agent-Vision (jeden spójny potok wizyjny,
//   bez poszatkowanych kolumn i krzaków czcionek ERP z FastPath).

import type { DocumentSourceType } from '@/types/biuro/canonicalDocument';

export type WorkerAgentType = 'Agent-KSeF' | 'Agent-FastPath' | 'Agent-Vision' | 'Agent-Audio';

export interface RouteDecision {
  targetAgent: WorkerAgentType;
  sourceType: DocumentSourceType;
  reason: string;
  detectionDetails?: Record<string, unknown>;
}

export class IngestionRouterAgent {
  static async inspect(buffer: Buffer, fileName: string, mimeType?: string): Promise<RouteDecision> {
    const lowerName = fileName.toLowerCase();

    // 1. JSON (KSeF API / Canonical Payload)
    const isJson =
      mimeType === 'application/json' ||
      lowerName.endsWith('.json') ||
      buffer.subarray(0, 50).toString('utf-8').trim().startsWith('{');

    if (isJson) {
      return {
        targetAgent: 'Agent-KSeF',
        sourceType: 'KSEF_JSON',
        reason: 'Wykryto ustrukturyzowany strumień JSON (KSeF API / Canonical Ingest) -> Agent-KSeF (0 zł).',
      };
    }

    // 2. XML KSeF (FA_VAT / FA(2) / FA(3))
    const isXml =
      mimeType === 'text/xml' ||
      mimeType === 'application/xml' ||
      lowerName.endsWith('.xml');

    if (isXml) {
      const headerSnippet = buffer.subarray(0, 2000).toString('utf-8');
      const isKsef =
        headerSnippet.includes('<Faktura') ||
        headerSnippet.includes('crd:KSeF') ||
        headerSnippet.includes('schemat.ksef') ||
        headerSnippet.includes('FA_VAT') ||
        headerSnippet.includes('http://crd.gov.pl/wzor/');

      if (isKsef) {
        return {
          targetAgent: 'Agent-KSeF',
          sourceType: 'KSEF_XML',
          reason: 'Wykryto ustrukturyzowany plik XML faktury KSeF (FA_VAT) -> Agent-KSeF (0 zł).',
        };
      }
    }

    // 3. Audio (dyktafon kierowcy)
    const isAudio =
      mimeType?.startsWith('audio/') ||
      lowerName.endsWith('.mp3') ||
      lowerName.endsWith('.m4a') ||
      lowerName.endsWith('.wav') ||
      lowerName.endsWith('.ogg') ||
      lowerName.endsWith('.aac') ||
      lowerName.endsWith('.webm');

    if (isAudio) {
      return {
        targetAgent: 'Agent-Audio',
        sourceType: 'DRIVER_AUDIO',
        reason: 'Plik dźwiękowy z nagraniem kierowcy -> Agent-Audio (STT).',
      };
    }

    // 4. Obrazy (zdjęcia z telefonu, skany JPG/PNG/WEBP)
    const isImage =
      mimeType?.startsWith('image/') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.webp') ||
      lowerName.endsWith('.bmp') ||
      lowerName.endsWith('.tiff');

    if (isImage) {
      return {
        targetAgent: 'Agent-Vision',
        sourceType: 'SCAN_VISION',
        reason: 'Plik graficzny (zdjęcie z telefonu / skan) -> zunifikowany Agent-Vision.',
      };
    }

    // 5. Wszystkie pliki PDF -> jeden spójny potok Agent-Vision (rezygnacja z FastPath)
    const isPdf =
      mimeType === 'application/pdf' ||
      lowerName.endsWith('.pdf') ||
      buffer.subarray(0, 5).toString('ascii').startsWith('%PDF');

    if (isPdf) {
      return {
        targetAgent: 'Agent-Vision',
        sourceType: 'SCAN_VISION',
        reason: 'Plik PDF -> zunifikowany Agent-Vision (spójny odczyt tabeli, pieczątek i dopisków bez FastPath).',
      };
    }

    return {
      targetAgent: 'Agent-Vision',
      sourceType: 'SCAN_VISION',
      reason: 'Nierozpoznany format pliku -> domyślny Agent-Vision.',
    };
  }
}
