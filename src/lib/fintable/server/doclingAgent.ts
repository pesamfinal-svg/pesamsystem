import { DocumentProcessorServiceClient } from '@google-cloud/documentai';
import { ThinkingLevel, Type } from '@google/genai';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import {
  createFallbackReviewAssignment,
  tryDeterministicConstructionCategory,
} from '@/lib/fintable/categoryCatalog';
import { shouldHandoffToContextDocumentSpecialist } from '@/lib/fintable/contextDocumentTypes';
import {
  buildTemplateGuidancePrompt,
  deriveRequiredFieldsFromDoclingHeaders,
  normalizeDoclingDocument,
  VALID_DOC_TYPES,
  validateDoclingTableCompleteness,
  validateMappedDoclingPayload,
  type MappedDoclingPayload,
} from '@/lib/fintable/doclingNormalization';
import { materializeVirtualLineFields } from '@/lib/fintable/formulaEvaluator';
import {
  buildIncomingDocumentRecord,
} from '@/lib/fintable/incomingDocumentBuilder';
import { routeIncomingDocument } from '@/lib/fintable/incomingRouter';
import {
  canWrapImageInPdfForLayoutParser,
  parseDocumentLayoutBlocks,
  wrapImageInSinglePagePdf,
  type LayoutBlockLike,
  type ParsedLayoutDocument,
} from '@/lib/fintable/layoutBlocksExtractor';
import {
  classifyLineItemsThreeLayer,
  ContextSpecialistHandoffSignal,
  matchTextToSitesWithEmbeddings,
  resolveEffectiveDriftFromVerifiedHeaders,
} from '@/lib/fintable/server/agentEngine';
import {
  normalizeNip,
  verifyDocumentMath,
} from '@/lib/fintable/mathEngine';
import { isSiteRuleKey } from '@/lib/fintable/siteMatcher';
import { synthesizeContractorTemplate } from '@/lib/fintable/templateSynthesizer';
import type {
  AgentAnalysisResult,
  AgentTraceStep,
  ConstructionSite,
  ContractorTemplate,
  CustomMetadataRule,
  DocumentType,
  ExtractedFinancialDocument,
  MathVerificationReport,
  OperatorProfile,
  PipelineProgressEvent,
  ProductCategoryMemoryEntry,
  RouterDiagnostics,
  RoutingPath,
  SiteMatchResult,
} from '@/lib/fintable/types';

export interface DoclingAgentInput {
  imageBase64?: string;
  mimeType?: string;
  fileName?: string;
  knownTemplates: ContractorTemplate[];
  constructionSites?: ConstructionSite[];
  preselectedSiteId?: string;
  strategy?: 'economical' | 'precise';
  uploadedBy?: OperatorProfile | null;
  productCategoryMemory?: ProductCategoryMemoryEntry[];
  allowContextSpecialistHandoff?: boolean;
  /** When true (mobile /plac/ingest), stop after Layout Parser + Router if no ACTIVE template matched so phone doesn't wait 60s. */
  fastPathOnly?: boolean;
  onProgress?: (event: PipelineProgressEvent) => void;
}

interface DoclingConvertResponse {
  document?: {
    filename?: string;
    md_content?: string;
    text_content?: string;
    json_content?: {
      tables?: unknown[];
      pages?: Record<string, unknown>;
    };
  };
  md_content?: string;
  status?: string;
  errors?: Array<{ message?: string }>;
}

function guessFileExtension(mimeType?: string): string {
  const m = (mimeType || '').toLowerCase();
  if (m.includes('pdf')) return 'pdf';
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  return 'pdf';
}

function isDocumentForLayoutParser(fileName: string, mimeType?: string): boolean {
  const extMatch = /\.(pdf|docx|html?|pptx|xlsx|xlsm)$/i.test(fileName.trim());
  const m = (mimeType || '').toLowerCase();
  const mimeMatch =
    m === 'application/pdf' ||
    m.includes('wordprocessingml') ||
    m.includes('spreadsheetml') ||
    m.includes('presentationml') ||
    m === 'text/html';
  return extMatch || mimeMatch;
}

function resolveDocumentAiMimeType(fileName: string, mimeType?: string): string {
  const m = (mimeType || '').toLowerCase();
  const f = fileName.trim().toLowerCase();
  if (m === 'image/png' || f.endsWith('.png')) return 'image/png';
  if (m === 'image/jpeg' || m === 'image/jpg' || f.endsWith('.jpg') || f.endsWith('.jpeg')) {
    return 'image/jpeg';
  }
  if (m === 'image/webp' || f.endsWith('.webp')) return 'image/webp';
  if (m === 'image/tiff' || f.endsWith('.tif') || f.endsWith('.tiff')) return 'image/tiff';
  if (m === 'image/bmp' || f.endsWith('.bmp')) return 'image/bmp';
  if (m === 'image/gif' || f.endsWith('.gif')) return 'image/gif';
  if (m === 'application/pdf' || f.endsWith('.pdf')) return 'application/pdf';
  if (f.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (f.endsWith('.xlsx') || f.endsWith('.xlsm')) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  if (f.endsWith('.pptx')) {
    return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  }
  if (f.endsWith('.html') || f.endsWith('.htm')) return 'text/html';
  return mimeType || 'application/pdf';
}

function extractTextFromAnchor(
  fullText: string,
  textAnchor?: {
    textSegments?: Array<{
      startIndex?: unknown;
      endIndex?: unknown;
    }> | null;
  } | null
): string {
  if (!textAnchor?.textSegments?.length) return '';
  return textAnchor.textSegments
    .map((seg) => {
      const start = Number(seg.startIndex ?? 0);
      const end = Number(seg.endIndex ?? 0);
      return fullText.slice(start, end);
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripBinaryAndImageFields(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripBinaryAndImageFields);
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const lk = k.toLowerCase();
      if (
        lk === 'image' ||
        lk === 'content' ||
        lk === 'rawdocument' ||
        lk === 'boundingpoly' ||
        lk === 'normalizedvertices' ||
        lk === 'vertices'
      ) {
        continue;
      }
      if (v !== null && v !== undefined) {
        out[k] = stripBinaryAndImageFields(v);
      }
    }
    return out;
  }
  return value;
}

interface ExtractionEngineResult {
  markdown: string;
  filteredLayoutJson?: string;
  structuredPromptContext: string;
  parsedLayout: ParsedLayoutDocument | null;
  tableCount: number;
  pageCount: number;
  endpointUrl: string;
  engineUsed: 'google-document-ai-layout' | 'google-document-ai-ocr' | 'docling-serve';
  wrappedImageToPdf?: boolean;
  fallbackNote?: string;
}

async function callGoogleDocumentAi(params: {
  base64: string;
  mimeType: string;
  fileName: string;
  mode: 'ocr' | 'layout';
}): Promise<ExtractionEngineResult> {
  const projectId =
    process.env.GCP_PROJECT_ID?.trim() || process.env.FIREBASE_ADMIN_PROJECT_ID?.trim() || '';
  const location = process.env.GCP_LOCATION?.trim() || 'eu';
  const processorId =
    params.mode === 'layout'
      ? process.env.GCP_LAYOUT_PROCESSOR_ID?.trim() || ''
      : process.env.GCP_PROCESSOR_ID?.trim() || '';

  if (!projectId || !location || !processorId) {
    const missingKey = params.mode === 'layout' ? 'GCP_LAYOUT_PROCESSOR_ID' : 'GCP_PROCESSOR_ID';
    throw new Error(
      `Brak konfiguracji Google Document AI (${missingKey}). Ustaw GCP_PROJECT_ID, GCP_LOCATION oraz ${missingKey}.`
    );
  }

  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();
  const useInlineCreds = !process.env.GOOGLE_APPLICATION_CREDENTIALS && clientEmail && privateKey;

  const client = new DocumentProcessorServiceClient({
    apiEndpoint: `${location}-documentai.googleapis.com`,
    ...(useInlineCreds
      ? {
          credentials: {
            client_email: clientEmail,
            private_key: privateKey,
          },
        }
      : {}),
  });

  const name = `projects/${projectId}/locations/${location}/processors/${processorId}`;
  const fieldMaskPaths =
    params.mode === 'layout'
      ? ['document_layout', 'pages.page_number']
      : ['text', 'pages.page_number', 'pages.tables'];

  const requestBase = {
    name,
    rawDocument: {
      content: params.base64,
      mimeType: params.mimeType,
    },
  };

  let result;
  try {
    [result] = await client.processDocument({
      ...requestBase,
      fieldMask: { paths: fieldMaskPaths },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isFieldMaskRejection =
      /INVALID_ARGUMENT/i.test(msg) && /field_?mask/i.test(msg);
    if (!isFieldMaskRejection) {
      throw err;
    }
    [result] = await client.processDocument(requestBase);
  }

  const doc = result.document;
  const pages = Array.isArray(doc?.pages) ? doc.pages : [];

  // 1. Layout Parser zwraca strukturę w document.documentLayout.blocks
  const layoutBlocks = (doc as { documentLayout?: { blocks?: LayoutBlockLike[] | null } | null })
    ?.documentLayout?.blocks;
  if (Array.isArray(layoutBlocks) && layoutBlocks.length > 0) {
    const parsedLayout = parseDocumentLayoutBlocks(layoutBlocks, {
      fallbackFileName: params.fileName,
    });
    if (parsedLayout.markdown) {
      const pageCount = Math.max(parsedLayout.pageCount, pages.length, 1);
      const filteredLayoutJson = JSON.stringify(
        {
          engineUsed: 'google-document-ai-layout',
          pageCount,
          tableCount: parsedLayout.tableCount,
          parsedSummary: {
            rawTitleHeader: parsedLayout.rawTitleHeader,
            documentNumberCandidate: parsedLayout.documentNumberCandidate,
            sellerNip: parsedLayout.sellerNip,
            buyerNip: parsedLayout.buyerNip,
            primaryRawHeaders: parsedLayout.primaryRawHeaders,
            itemsTablesCount: parsedLayout.itemsTables.length,
            vatSummaryTablesCount: parsedLayout.vatSummaryTables.length,
            auxiliaryTablesCount: parsedLayout.auxiliaryTables.length,
          },
          documentLayoutBlocks: stripBinaryAndImageFields(layoutBlocks),
        },
        null,
        2
      ).slice(0, 120_000);

      return {
        markdown: parsedLayout.markdown,
        filteredLayoutJson,
        structuredPromptContext: parsedLayout.structuredPromptContext,
        parsedLayout,
        tableCount: parsedLayout.tableCount,
        pageCount,
        endpointUrl: `documentai://${location}/${processorId}`,
        engineUsed: 'google-document-ai-layout',
      };
    }
  }

  // 2. Document OCR zwraca tekst w document.text + tabele w document.pages[].tables
  const fullText = doc?.text?.trim() || '';
  const markdownTables: string[] = [];

  for (const page of pages) {
    const tables = Array.isArray(page.tables) ? page.tables : [];
    for (const table of tables) {
      const formatRow = (
        row: { cells?: Array<{ layout?: { textAnchor?: Parameters<typeof extractTextFromAnchor>[1] } | null }> | null }
      ) =>
        (row.cells ?? [])
          .map((cell) =>
            extractTextFromAnchor(fullText, cell.layout?.textAnchor).replace(/\|/g, '\\|')
          );

      const headerRows = (table.headerRows ?? []).map(formatRow).filter((r) => r.length > 0);
      const bodyRows = (table.bodyRows ?? []).map(formatRow).filter((r) => r.length > 0);
      const allRows = [...headerRows, ...bodyRows];
      if (allRows.length === 0) continue;

      const colCount = Math.max(...allRows.map((r) => r.length));
      const padRow = (r: string[]) =>
        `| ${Array.from({ length: colCount }, (_, i) => r[i] ?? '').join(' | ')} |`;
      const separator = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
      const lines = [padRow(allRows[0]), separator, ...allRows.slice(1).map(padRow)];
      markdownTables.push(lines.join('\n'));
    }
  }

  const markdown =
    markdownTables.length > 0
      ? `${fullText}\n\n## Tabele (Document AI OCR)\n\n${markdownTables.join('\n\n')}`.trim()
      : fullText;

  if (!markdown) {
    throw new Error(
      `Google Document AI (${params.mode}) zwrócił pusty wynik dla przesłanego pliku.`
    );
  }

  return {
    markdown,
    filteredLayoutJson: JSON.stringify(
      {
        engineUsed: 'google-document-ai-ocr',
        pageCount: Math.max(1, pages.length),
        tableCount: markdownTables.length,
        textPreview: fullText.slice(0, 15_000),
      },
      null,
      2
    ).slice(0, 120_000),
    structuredPromptContext: markdown,
    parsedLayout: null,
    tableCount: markdownTables.length,
    pageCount: Math.max(1, pages.length),
    endpointUrl: `documentai://${location}/${processorId}`,
    engineUsed: 'google-document-ai-ocr',
  };
}

function resolveDoclingBaseUrl(): string {
  const configured = process.env.DOCLING_API_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (process.env.NODE_ENV !== 'production') {
    return 'http://127.0.0.1:5001';
  }
  throw new Error(
    'Brak konfiguracji DOCLING_API_URL w środowisku produkcyjnym. Ustaw zmienną DOCLING_API_URL w apphosting.yaml.'
  );
}

async function extractDocumentStructure(params: {
  cleanBase64: string;
  originalMimeType: string;
  fileName: string;
}): Promise<ExtractionEngineResult> {
  const hasLayoutProcessor = Boolean(process.env.GCP_LAYOUT_PROCESSOR_ID?.trim());
  const hasOcrProcessor = Boolean(process.env.GCP_PROCESSOR_ID?.trim());

  if (hasLayoutProcessor) {
    const isDirectDoc = isDocumentForLayoutParser(params.fileName, params.originalMimeType);
    let wrapKind: 'jpeg' | 'png' | null = null;

    if (!isDirectDoc) {
      const rawBytes = Buffer.from(params.cleanBase64, 'base64');
      wrapKind = canWrapImageInPdfForLayoutParser(
        params.fileName,
        params.originalMimeType,
        rawBytes
      );
    }

    if (isDirectDoc || wrapKind) {
      try {
        const payloadBase64 = wrapKind
          ? await wrapImageInSinglePagePdf(params.cleanBase64, wrapKind)
          : params.cleanBase64;
        const payloadMime = wrapKind ? 'application/pdf' : params.originalMimeType;
        const layoutRes = await callGoogleDocumentAi({
          base64: payloadBase64,
          mimeType: payloadMime,
          fileName: params.fileName,
          mode: 'layout',
        });
        return {
          ...layoutRes,
          wrappedImageToPdf: Boolean(wrapKind),
        };
      } catch (layoutErr) {
        if (!hasOcrProcessor) {
          throw layoutErr;
        }
        const reason = layoutErr instanceof Error ? layoutErr.message : String(layoutErr);
        const ocrRes = await callGoogleDocumentAi({
          base64: params.cleanBase64,
          mimeType: params.originalMimeType,
          fileName: params.fileName,
          mode: 'ocr',
        });
        return {
          ...ocrRes,
          fallbackNote: `Fallback z Layout Parser na OCR: ${reason.slice(0, 140)}`,
        };
      }
    }
  }

  if (hasOcrProcessor) {
    return await callGoogleDocumentAi({
      base64: params.cleanBase64,
      mimeType: params.originalMimeType,
      fileName: params.fileName,
      mode: 'ocr',
    });
  }

  const doclingRes = await callDoclingServe({
    base64: params.cleanBase64,
    fileName: params.fileName,
  });
  return {
    ...doclingRes,
    structuredPromptContext: doclingRes.markdown,
    parsedLayout: null,
    engineUsed: 'docling-serve',
  };
}

function buildMathFeedbackPrompt(
  mathReport: MathVerificationReport,
  lineItemCount?: number,
  completenessIssues?: string[]
): string {
  const failingChecks = mathReport.checks
    .filter((c) => !c.passed)
    .slice(0, 12)
    .map((c) => `- ${c.label}: oczekiwano ${c.expected}, na dokumencie ${c.actual} (delta: ${c.delta})`)
    .join('\n');

  const zeroItemsWarning =
    (lineItemCount !== undefined && lineItemCount === 0) ||
    mathReport.checks.length === 0 ||
    (mathReport.computedTotalNet === 0 && mathReport.computedTotalGross === 0)
      ? 'KRYTYCZNE: Poprzedni odczyt zwrócił 0 pozycji lub zerowe kwoty! Przeczytaj uważnie WSZYSTKIE wiersze z głównej tabeli pozycji na oryginalnym skanie i w blokach Document AI.'
      : '';

  const missingBlock =
    completenessIssues && completenessIssues.length > 0
      ? [
          'BRAKUJĄCE POLA Z WYDRUKU (UZUPEŁNIJ OBOWIĄZKOWO Z ORYGINALNEGO SKANU I TABELI):',
          ...completenessIssues.slice(0, 12).map((iss) => `- ${iss}`),
        ].join('\n')
      : '';

  return [
    '',
    '=== POPRAWKA MATEMATYCZNA I KOMPLETNOŚCI TABELI (WYKRYTO BRAKI / ROZBIEŻNOŚCI) ===',
    `Status: ${mathReport.documentStatus} | deltaNet=${mathReport.deltaNet} | deltaVat=${mathReport.deltaVat} | deltaGross=${mathReport.deltaGross}`,
    zeroItemsWarning,
    missingBlock,
    'Sprawdź ponownie wszystkie ilości, ceny jednostkowe (netto i brutto), wartości (netto i brutto), kolumny dodatkowe (np. Brak, GTIN), rabaty, stawki VAT oraz sumy podsumowania (totalNet, totalVat, totalGross):',
    failingChecks || (missingBlock ? '' : '- Rozbieżność w sumach podsumowania względem wierszy.'),
  ]
    .filter(Boolean)
    .join('\n');
}

async function callDoclingServe(params: {
  base64: string;
  fileName: string;
}): Promise<{ markdown: string; tableCount: number; pageCount: number; endpointUrl: string }> {
  const baseUrl = resolveDoclingBaseUrl();
  const endpointUrl = `${baseUrl}/v1/convert/source`;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (process.env.DOCLING_API_KEY?.trim()) {
    headers['X-Api-Key'] = process.env.DOCLING_API_KEY.trim();
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 240_000);
  try {
    const res = await fetch(endpointUrl, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        options: {
          to_formats: ['md', 'json'],
          do_ocr: true,
          do_table_structure: true,
        },
        sources: [
          {
            kind: 'file',
            base64_string: params.base64,
            filename: params.fileName,
          },
        ],
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(
        `Docling Serve zwrócił HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 260)}` : ''}`
      );
    }

    const data = (await res.json()) as DoclingConvertResponse;
    const markdown =
      data.document?.md_content ||
      data.md_content ||
      data.document?.text_content ||
      '';
    if (!markdown.trim()) {
      const errMsg = data.errors?.map((e) => e.message).filter(Boolean).join('; ');
      throw new Error(
        errMsg
          ? `Docling nie zwrócił treści dokumentu: ${errMsg}`
          : 'Docling zwrócił pustą treść (md_content).'
      );
    }

    const tableCount = Array.isArray(data.document?.json_content?.tables)
      ? data.document.json_content.tables.length
      : 0;
    const pageCount = data.document?.json_content?.pages
      ? Object.keys(data.document.json_content.pages).length
      : 1;

    return { markdown, tableCount, pageCount, endpointUrl };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Przekroczono limit czasu (240s) odpowiedzi z serwera Docling.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

const CONTEXT_TRIAGE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    isContractOrProtocol: { type: Type.BOOLEAN },
    contractOrProtocolReason: { type: Type.STRING },
    documentType: { type: Type.STRING },
    documentNumber: { type: Type.STRING },
    sellerNip: { type: Type.STRING },
    sellerName: { type: Type.STRING },
    rawHeaders: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    'isContractOrProtocol',
    'documentType',
    'documentNumber',
    'sellerNip',
    'sellerName',
    'rawHeaders',
  ],
};

interface ContextualTriageResult {
  isContractOrProtocol: boolean;
  contractOrProtocolReason: string;
  documentType: DocumentType | null;
  documentNumber: string;
  sellerNip: string;
  sellerName: string;
  rawHeaders: string[];
  modelUsed: string;
}

function buildCompactTriageContext(
  _parsedLayout: ParsedLayoutDocument | null,
  markdown: string,
  fileName: string
): string {
  const cleanMd = markdown.trim();
  const excerpt =
    cleanMd.length <= 10_000
      ? cleanMd
      : `${cleanMd.slice(0, 8000)}\n\n[... pominięto środek długiego dokumentu ...]\n\n${cleanMd.slice(-2000)}`;
  return [`Nazwa pliku: ${fileName}`, excerpt].join('\n\n');
}

async function runContextualLayoutTriage(params: {
  parsedLayout: ParsedLayoutDocument | null;
  markdown: string;
  fileName: string;
}): Promise<ContextualTriageResult> {
  const ai = getVertexAiClient();
  const contextText = buildCompactTriageContext(
    params.parsedLayout,
    params.markdown,
    params.fileName
  );
  const prompt = [
    'Jesteś szybkim klasyfikatorem kontekstowym dokumentów budowlanych i księgowych PESAM.',
    'Otrzymujesz pełny tekst Markdown z Google Document AI (wszystkie sekcje i tabele po kolei).',
    'Oceń z CAŁEGO kontekstu dokumentu (nagłówek, numer nawet jeśli OCR przekręcił literkę np. WT zamiast WZT, kolumny tabeli towarowej, obecność magazynu/daty wydania vs terminu płatności/konta bankowego/KSeF, paragrafy umowy §, podpisy wydania/odbioru):',
    '- isContractOrProtocol: true WYŁĄCZNIE dla UMOWY, ANEKSU, ZLECENIA ROBÓT/USŁUG, PROTOKÓŁU ODBIORU lub OFERTY bez tabeli faktury/WZ. Dla każdej Faktury, Zaliczkowej, WZ, Korekty, Proformy, Rachunku, Paragonu oraz Rezerwacji towaru / Potwierdzenia zamówienia ustaw false.',
    '- contractOrProtocolReason: krótki opis jeśli isContractOrProtocol=true (w przeciwnym razie pusty napis "").',
    '- documentType: jedno z FAKTURA_VAT, FAKTURA_ZALICZKOWA, WZ, KOREKTA, PARAGON, RACHUNEK, PROFORMA, INNY.',
    '- documentNumber: dokładny numer dokumentu (jeśli obecny).',
    '- sellerNip: 10-cyfrowy NIP sprzedawcy/wystawcy (NIGDY numer telefonu TEL/FAX, BDO, REGON ani NIP nabywcy PESAM 8720004013!).',
    '- sellerName: pełna nazwa sprzedawcy/wystawcy.',
    '- rawHeaders: dokładna lista nagłówków kolumn GŁÓWNEJ TABELI POZYCJI TOWAROWYCH/USŁUGOWYCH od lewej do prawej (ignoruj tabelki Odbiorca/Adres/NIP, tabelę płatności, listę dokumentów WZ, podsumowanie VAT i podpisy; jeśli brak tabeli pozycji np. umowa, zwróć []).',
    '',
    '=== PEŁNY MARKDOWN Z DOCUMENT AI ===',
    contextText,
  ].join('\n');

  const models = [AI_MODELS.VISION_PRIMARY, AI_MODELS.VISION_FALLBACK];
  let lastError: unknown = null;
  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: CONTEXT_TRIAGE_SCHEMA,
          temperature: 0,
          maxOutputTokens: 2048,
        },
      });
      const text = response.text?.trim() || '';
      if (!text) throw new Error('Pusta odpowiedź kontekstowego triage.');
      const parsed = JSON.parse(text) as {
        isContractOrProtocol?: boolean;
        contractOrProtocolReason?: string;
        documentType?: string;
        documentNumber?: string;
        sellerNip?: string;
        sellerName?: string;
        rawHeaders?: string[];
      };
      const rawType = String(parsed.documentType || '').trim().toUpperCase() as DocumentType;
      const rawHeaders = Array.isArray(parsed.rawHeaders)
        ? parsed.rawHeaders.map((h) => String(h ?? '').trim()).filter(Boolean)
        : [];
      return {
        isContractOrProtocol: parsed.isContractOrProtocol === true,
        contractOrProtocolReason: String(parsed.contractOrProtocolReason || '').trim(),
        documentType: VALID_DOC_TYPES.includes(rawType) ? rawType : null,
        documentNumber: String(parsed.documentNumber || '').trim(),
        sellerNip: normalizeNip(String(parsed.sellerNip || '')),
        sellerName: String(parsed.sellerName || '').trim(),
        rawHeaders,
        modelUsed: model,
      };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Nie udało się wykonać kontekstowego triage dokumentu.');
}

const DOCLING_MAPPER_BASE_PROPERTIES = {
  isContractOrProtocol: { type: Type.BOOLEAN },
  contractOrProtocolReason: { type: Type.STRING },
  documentType: { type: Type.STRING },
  documentNumber: { type: Type.STRING },
  issueDate: { type: Type.STRING },
  deliveryDate: { type: Type.STRING },
  currency: { type: Type.STRING },
  seller: {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING },
      nip: { type: Type.STRING },
      address: { type: Type.STRING },
    },
    required: ['name'],
  },
  buyer: {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING },
      nip: { type: Type.STRING },
      address: { type: Type.STRING },
    },
  },
  mathMode: { type: Type.STRING },
  vatAggregationMode: { type: Type.STRING },
  rawHeaders: { type: Type.ARRAY, items: { type: Type.STRING } },
  siteHintText: { type: Type.STRING },
  siteHintLabel: { type: Type.STRING },
  siteCandidates: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        rawText: { type: Type.STRING },
        sourceLabel: { type: Type.STRING },
      },
      required: ['rawText', 'sourceLabel'],
    },
  },
  ksefNumber: { type: Type.STRING },
  relatedWzNumbers: { type: Type.ARRAY, items: { type: Type.STRING } },
  paymentMethod: { type: Type.STRING },
  paymentDueDate: { type: Type.STRING },
  bankAccount: { type: Type.STRING },
  extraMetadata: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        fieldKey: { type: Type.STRING },
        value: { type: Type.STRING },
      },
    },
  },
  lineItems: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        lineNo: { type: Type.NUMBER },
        productName: { type: Type.STRING },
        codePkwiu: { type: Type.STRING },
        quantity: { type: Type.NUMBER },
        unit: { type: Type.STRING },
        vatRateLabel: { type: Type.STRING },
        unitNetPrice: { type: Type.NUMBER },
        unitGrossPrice: { type: Type.NUMBER },
        discountPercent: { type: Type.NUMBER },
        netValue: { type: Type.NUMBER },
        vatValue: { type: Type.NUMBER },
        grossValue: { type: Type.NUMBER },
        extraFields: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              header: { type: Type.STRING },
              value: { type: Type.STRING },
            },
            required: ['header', 'value'],
          },
        },
      },
      required: ['lineNo', 'productName', 'quantity', 'unit'],
    },
  },
  summary: {
    type: Type.OBJECT,
    properties: {
      totalNet: { type: Type.NUMBER },
      totalVat: { type: Type.NUMBER },
      totalGross: { type: Type.NUMBER },
      vatBuckets: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            vatRateLabel: { type: Type.STRING },
            netTotal: { type: Type.NUMBER },
            vatTotal: { type: Type.NUMBER },
            grossTotal: { type: Type.NUMBER },
          },
          required: ['vatRateLabel', 'netTotal', 'vatTotal', 'grossTotal'],
        },
      },
    },
    required: ['vatBuckets'],
  },
};

const DOCLING_MAPPER_SCHEMA = {
  type: Type.OBJECT,
  properties: DOCLING_MAPPER_BASE_PROPERTIES,
  required: [
    'isContractOrProtocol',
    'documentType',
    'documentNumber',
    'seller',
    'mathMode',
    'rawHeaders',
    'lineItems',
    'summary',
  ],
};

const DOCLING_FIRST_SCAN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    ...DOCLING_MAPPER_BASE_PROPERTIES,
    proposedColumns: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          sourceHeader: { type: Type.STRING },
          canonicalField: { type: Type.STRING },
          dataType: { type: Type.STRING },
          required: { type: Type.BOOLEAN },
          verbalRule: { type: Type.STRING },
          columnSource: { type: Type.STRING },
          formulaExpression: { type: Type.STRING },
        },
      },
    },
    proposedMathProfile: {
      type: Type.OBJECT,
      properties: {
        pricingBasis: { type: Type.STRING },
        vatAggregationMode: { type: Type.STRING },
        roundingPolicy: { type: Type.STRING },
        auditSkillIds: { type: Type.ARRAY, items: { type: Type.STRING } },
        aiRationale: { type: Type.STRING },
      },
    },
    documentClassification: {
      type: Type.OBJECT,
      properties: {
        documentType: { type: Type.STRING },
        documentSubtype: { type: Type.STRING },
        evidencePhrases: { type: Type.ARRAY, items: { type: Type.STRING } },
        detectedErpSoftware: { type: Type.STRING },
        accountingMeaning: { type: Type.STRING },
      },
    },
  },
  required: [
    'isContractOrProtocol',
    'documentType',
    'documentNumber',
    'seller',
    'mathMode',
    'rawHeaders',
    'lineItems',
    'summary',
    'proposedColumns',
    'proposedMathProfile',
  ],
};

function buildDoclingResponseSchema(params: {
  includeSchemaSynthesis: boolean;
  lineRequired: string[];
  summaryRequired: string[];
}) {
  const baseProps = {
    ...DOCLING_MAPPER_BASE_PROPERTIES,
    lineItems: {
      ...DOCLING_MAPPER_BASE_PROPERTIES.lineItems,
      items: {
        ...DOCLING_MAPPER_BASE_PROPERTIES.lineItems.items,
        required: params.lineRequired,
      },
    },
    summary: {
      ...DOCLING_MAPPER_BASE_PROPERTIES.summary,
      required: params.summaryRequired,
    },
  };

  if (params.includeSchemaSynthesis) {
    return {
      ...DOCLING_FIRST_SCAN_SCHEMA,
      properties: {
        ...DOCLING_FIRST_SCAN_SCHEMA.properties,
        ...baseProps,
      },
    };
  }

  return {
    ...DOCLING_MAPPER_SCHEMA,
    properties: baseProps,
  };
}

async function mapDoclingMarkdownToPesamJson(params: {
  structuredContext: string;
  fileName: string;
  modelsToTry: string[];
  matchedTemplate: ContractorTemplate | null;
  constructionSites?: ConstructionSite[];
  includeSchemaSynthesis?: boolean;
  attachMedia?: { base64: string; mimeType: string } | null;
  mathFeedbackReport?: MathVerificationReport | null;
  completenessIssues?: string[];
  lineItemCount?: number;
  thinkingLevel?: ThinkingLevel;
  hasItemsTable?: boolean;
  hasMonetaryTotals?: boolean;
  detectedHeaders?: string[];
}): Promise<{ payload: MappedDoclingPayload; modelUsed: string }> {
  const ai = getVertexAiClient();
  const truncatedCtx =
    params.structuredContext.length > 60_000
      ? params.structuredContext.slice(0, 60_000)
      : params.structuredContext;

  const knownSitesList = Array.isArray(params.constructionSites) ? params.constructionSites : [];
  const sitesGuidancePrompt =
    knownSitesList.length > 0
      ? [
          '=== ZNANE BUDOWY I ALIASY W BAZIE PESAM (do wykrycia lokalizacji dostawy) ===',
          ...knownSitesList.slice(0, 60).map(
            (s) =>
              `- "${s.name}"${s.aliases?.length ? ` [aliasy: ${s.aliases.join(', ')}]` : ''}${s.addressHint ? ` (${s.addressHint})` : ''}`
          ),
          'Przeszukaj CAŁY dokument (nie tylko etykiety „Opis/Uwagi” — także adres dostawy, dopiski przy nabywcy, magazyn docelowy, stopkę, komentarze) i wypisz w siteCandidates oraz siteHintText WSZYSTKIE fragmenty mogące wskazywać budowę lub miejsce dostawy. Ignoruj siedzibę Sprzedawcy i standardowe podpisy.',
        ].join('\n')
      : '';

  const schemaSynthesisInstructions = params.includeSchemaSynthesis
    ? [
        '- proposedColumns: dla KAŻDEJ fizycznej kolumny w głównej tabeli pozycji zwróć mapowanie: sourceHeader (dokładnie jak na wydruku), canonicalField (jedna z: lineNo, productName, codePkwiu, quantity, unit, vatRate, unitNetPrice, unitGrossPrice, discountPercent, netValue, vatValue, grossValue, custom), dataType (integer|string|decimal|percent|currency), required (bool), verbalRule (krótki opis), columnSource ("PRINTED").',
        '- proposedMathProfile: pricingBasis (NET_UNIT_TO_NET_AND_VAT | GROSS_UNIT_TO_GROSS_AND_NET | GROSS_TOTAL_REVERSE_VAT | QUANTITY_ONLY), vatAggregationMode (PER_BUCKET | PER_LINE | EXEMPT), roundingPolicy (HALF_UP_2DP | GROSS_UNIT_ROUNDING_ALLOWED), auditSkillIds (wybierz pasujące ID skilli z: LINE_NET_QTY_X_PRICE, LINE_NET_DISCOUNT_ON_UNIT_PRICE, LINE_NET_HIDDEN_4DP_UNIT_PRICE, LINE_GROSS_QTY_X_PRICE, LINE_VAT_STRICT_NET_X_RATE, LINE_VAT_ROUNDED_UNIT_GROSS_PAIR, LINE_REVERSE_NET_FROM_GROSS, BUCKET_VAT_STRICT_PER_RATE, DOC_SUM_NET_EQ_TOTAL_NET, DOC_SUM_VAT_EQ_TOTAL_VAT, DOC_SUM_GROSS_EQ_TOTAL_GROSS, DOC_IDENTITY_TOTAL_NET_PLUS_VAT_EQ_GROSS), aiRationale (1 krótkie zdanie).',
        '- documentClassification: documentType, documentSubtype (np. "Wydanie zewnętrzne WZT"), evidencePhrases (ogólne frazy rozpoznawcze, np. ["Wydanie zewnętrzne", "Prefiks numeru: WZT/"] — bez konkretnych dat i danych nabywcy), detectedErpSoftware (opcjonalnie), accountingMeaning (krótkie zdanie).',
      ]
    : [];

  const prompt = [
    'Jesteś precyzyjnym mapperem JSON dla systemu PESAM.',
    params.attachMedia
      ? 'Otrzymujesz ustrukturyzowany wynik z Google Cloud Document AI (bloki nagłówka, tabela pozycji z indeksami kolumn i tabela VAT) ORAZ oryginalny obraz/PDF dokumentu do weryfikacji wizualnej.'
      : 'Otrzymujesz ustrukturyzowany wynik z Google Cloud Document AI (bloki nagłówka, tabela pozycji z indeksami kolumn i tabela VAT).',
    'Twoim zadaniem jest precyzyjne zmapowanie danych na strukturę JSON bez wymyślania wartości.',
    'Zasady:',
    '- isContractOrProtocol: OCEŃ KONTEKSTOWO CAŁY DOKUMENT. Ustaw true WYŁĄCZNIE gdy głównym dokumentem jest dokument prawno-umowny lub odbiorowy bez tabeli faktury/WZ: UMOWA (np. „Umowa o wykonanie robót…”, paragrafy § 1, § 2…), ANEKS DO UMOWY, ZLECENIE ROBÓT/USŁUG, PROTOKÓŁ ODBIORU lub OFERTA/WARUNKI HANDLOWE — nawet jeśli w treści paragrafów wspomniano o „rozliczaniu fakturami” i nawet jeśli dla tego NIP-u podano poniżej znany schemat faktury! Dla każdej faktycznej Faktury VAT, Zaliczkowej, WZ, Korekty, Proformy, Rachunku, Paragonu oraz Rezerwacji towaru / Potwierdzenia zamówienia (typ INNY, documentSubtype: „Rezerwacja towaru”) ustaw false.',
    '- contractOrProtocolReason: jeśli isContractOrProtocol=true, wpisz krótko jaki to dokument (np. „Umowa o wykonanie robót murarskich”).',
    '- documentType: jedno z FAKTURA_VAT, FAKTURA_ZALICZKOWA, WZ, KOREKTA, PARAGON, RACHUNEK, PROFORMA, INNY.',
    '- rawHeaders: dokładna lista nagłówków głównej tabeli pozycji (1 fizyczna kolumna = 1 element).',
    '- issueDate / deliveryDate: format YYYY-MM-DD (jeśli obecne).',
    '- currency: np. PLN, EUR.',
    '- mathMode: NETTO_DRIVEN lub BRUTTO_DRIVEN (lub QUANTITY_ONLY jeśli brak cen).',
    '- vatAggregationMode: PER_BUCKET lub PER_LINE.',
    '- seller: zawsze faktyczny sprzedawca/wystawca dokumentu (NIGDY nabywca PESAM ani nazwa budowy).',
    '- ksefNumber: numer KSeF, jeśli jest na dokumencie.',
    '- relatedWzNumbers: lista WSZYSTKICH numerów powiązanych dokumentów WZ/WZT z sekcji „Lista dokumentów WZ” lub uwag.',
    '- paymentMethod, paymentDueDate (YYYY-MM-DD), bankAccount: jeśli obecne na dokumencie.',
    '- siteHintText: jeśli w dokumencie podano nazwę budowy / obiektu / adres dostawy / komentarz / dopisek wskazujący budowę (np. „Ryglice”), wpisz ten krótki fragment.',
    '- siteHintLabel: etykieta pola lub miejsca, z którego pochodzi siteHintText (np. „Opis”, „Miejsce dostawy”, „Uwagi”, „Pod adresem nabywcy”).',
    '- siteCandidates: wypisz WSZYSTKIE dopiski z całego dokumentu wskazujące budowę, obiekt, adres dostawy, komentarz lub miejsce rozładunku jako pary { rawText, sourceLabel } (np. { rawText: "RYGLICE", sourceLabel: "Komentarz" }). Nie ograniczaj się tylko do etykiet typu „Uwagi”.',
    '- extraMetadata: jeśli schemat podaje dodatkowe pola metadanych (customMetadataRules), wpisz je jako pary { fieldKey, value }.',
    '- lineItems: przenieś WSZYSTKIE wiersze z głównej tabeli pozycji, ściśle respektując indeksy kolumn (puste komórki jak brakujące PKWiU nie mogą przesuwać kolumn w lewo!). NIGDY nie włączaj wierszy „Razem:”, „W tym:”, „Suma:” ani podpisów jako pozycji w lineItems! Mapuj kolumny po ZNACZENIU biznesowym, nawet jeśli nagłówek na wydruku ma niestandardową nazwę (np. „Cena sprzed. netto” → unitNetPrice, „Wartość w cenach sprzed. netto” → netValue, „Cena sprzed. brutto” → unitGrossPrice, „Wartość w cenach sprzed. brutto” → grossValue, „Odchyl. na VAT” / „Kwota VAT” → vatValue, „Brak” / „GTIN” → extraFields).',
    '- lineItems[].extraFields: dla KAŻDEJ dodatkowej/niestandardowej kolumny obecnej w tabeli pozycji (np. „Brak”, „Niedobór”, „GTIN”, „EAN”, „Kaucja”, „Cena przed rabatem”, dodatkowe kody lub uwagi wiersza) zapisz dokładną parę { header, value } (kody kreskowe GTIN/EAN zawsze z zachowaniem wiodącego zera).',
    ...schemaSynthesisInstructions,
    `Nazwa pliku: ${params.fileName}`,
    buildTemplateGuidancePrompt(params.matchedTemplate),
    sitesGuidancePrompt,
    params.mathFeedbackReport
      ? buildMathFeedbackPrompt(
          params.mathFeedbackReport,
          params.lineItemCount,
          params.completenessIssues
        )
      : '',
    '',
    '=== USTRUKTURYZOWANA TREŚĆ Z DOCUMENT AI ===',
    truncatedCtx,
  ]
    .filter(Boolean)
    .join('\n');

  const contents = params.attachMedia
    ? [
        {
          role: 'user' as const,
          parts: [
            {
              inlineData: {
                mimeType: params.attachMedia.mimeType,
                data: params.attachMedia.base64,
              },
            },
            { text: prompt },
          ],
        },
      ]
    : prompt;

  const { lineRequired, summaryRequired } = deriveRequiredFieldsFromDoclingHeaders(
    params.detectedHeaders ?? [],
    { hasMonetaryTotals: Boolean(params.hasMonetaryTotals) }
  );
  const responseSchema = buildDoclingResponseSchema({
    includeSchemaSynthesis: Boolean(params.includeSchemaSynthesis),
    lineRequired,
    summaryRequired,
  });

  let lastError: unknown = null;
  let lastIncomplete: { payload: MappedDoclingPayload; modelUsed: string } | null = null;

  for (const model of params.modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          responseMimeType: 'application/json',
          responseSchema,
          temperature: 0,
          maxOutputTokens: 16384,
          ...(model === 'gemini-4-hydrogen'
            ? {
                thinkingConfig: {
                  thinkingLevel: params.thinkingLevel ?? ThinkingLevel.LOW,
                },
              }
            : {}),
        },
      });
      const text = response.text?.trim() || '';
      if (!text) throw new Error('Pusta odpowiedź mappera JSON.');
      const parsed = JSON.parse(text) as MappedDoclingPayload;
      const validation = validateMappedDoclingPayload(parsed, {
        hasItemsTable: Boolean(params.hasItemsTable),
        hasMonetaryTotals: Boolean(params.hasMonetaryTotals),
      });
      if (!validation.valid) {
        lastIncomplete = { payload: parsed, modelUsed: model };
        throw new Error(validation.reason || 'Niekompletny wynik mapowania Document AI.');
      }
      return { payload: parsed, modelUsed: model };
    } catch (err) {
      lastError = err;
    }
  }

  if (lastIncomplete) {
    return lastIncomplete;
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Nie udało się zmapować wyniku Document AI do struktury PESAM.');
}

function extractSiteCluesFromMarkdown(markdown: string): Array<{ text: string; label: string }> {
  const clues: Array<{ text: string; label: string }> = [];
  const linePattern =
    /(?:^|\n)\s*(?:\*\*|#+\s*)?(Opis|Uwagi|Komentarz|Budowa|Obiekt|Inwestycja|Miejsce dostawy|Adres dostawy|Dotyczy)\s*:?\*?\*?\s*([^\n|]{2,120})/gi;
  let match: RegExpExecArray | null;
  while ((match = linePattern.exec(markdown)) !== null) {
    const label = match[1].trim();
    const text = match[2].replace(/\*+/g, '').trim();
    if (text && text.length >= 2) {
      clues.push({ text, label: `Document AI: ${label}` });
    }
  }
  return clues;
}

interface SiteMatchCandidateInput {
  rawText: string;
  fieldLabel: string;
  suggestedRule?: CustomMetadataRule;
}

async function enrichDocumentWithCategoriesAndSite(params: {
  doc: ExtractedFinancialDocument;
  siteHintText?: string;
  siteHintLabel?: string;
  siteCandidates?: Array<{ rawText?: string; sourceLabel?: string }>;
  markdown?: string;
  matchedTemplate: ContractorTemplate | null;
  constructionSites: ConstructionSite[];
  preselectedSiteId?: string;
  productCategoryMemory: ProductCategoryMemoryEntry[];
  trace: AgentTraceStep[];
}): Promise<ExtractedFinancialDocument> {
  let nextDoc: ExtractedFinancialDocument = { ...params.doc };

  // 1. Pełna 3-warstwowa klasyfikacja 16+2 działów budowlanych (1:1 ze Standard)
  const catStart = Date.now();
  try {
    const classItems = nextDoc.lineItems.map((item, idx) => ({
      id: String(idx),
      productName: item.productName,
      code: item.codePkwiu,
      unit: item.unit,
    }));
    const classifiedMap = await classifyLineItemsThreeLayer({
      items: classItems,
      supplierNip: nextDoc.seller.nip,
      memory: params.productCategoryMemory,
    });
    nextDoc = {
      ...nextDoc,
      lineItems: nextDoc.lineItems.map((item, idx) => ({
        ...item,
        categoryAssignment:
          classifiedMap[String(idx)] ??
          tryDeterministicConstructionCategory(item.productName) ??
          createFallbackReviewAssignment('TOWAR'),
      })),
    };
    const countsBySource = nextDoc.lineItems.reduce<Record<string, number>>((acc, li) => {
      const src = li.categoryAssignment?.source ?? 'FALLBACK_REVIEW';
      acc[src] = (acc[src] ?? 0) + 1;
      return acc;
    }, {});
    const srcSummary = Object.entries(countsBySource)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');
    params.trace.push({
      stepNo: params.trace.length + 1,
      skillName: 'Klasyfikacja 16+2 działów budowlanych (3-warstwowa)',
      toolName: 'classify_line_items_three_layer',
      modelUsed: countsBySource.AI_FLASH_LITE
        ? `catalog + gemini-embedding-2 + ${AI_MODELS.LITE_CLASSIFIER}`
        : countsBySource.EMBEDDING
          ? 'catalog + gemini-embedding-2'
          : 'deterministic-catalog (0 zł AI)',
      durationMs: Math.max(1, Date.now() - catStart),
      inputSummary: `${nextDoc.lineItems.length} pozycji do kategoryzacji`,
      outputSummary: `Przypisano kategorie 16+2 (${srcSummary})`,
      status: 'success',
    });
  } catch (catErr) {
    nextDoc = {
      ...nextDoc,
      lineItems: nextDoc.lineItems.map((item) => ({
        ...item,
        categoryAssignment:
          tryDeterministicConstructionCategory(item.productName) ??
          createFallbackReviewAssignment('TOWAR'),
      })),
    };
    params.trace.push({
      stepNo: params.trace.length + 1,
      skillName: 'Klasyfikacja 16+2 działów budowlanych (fallback)',
      toolName: 'classify_line_items_three_layer',
      modelUsed: 'deterministic-fallback',
      durationMs: Math.max(1, Date.now() - catStart),
      inputSummary: `${nextDoc.lineItems.length} pozycji`,
      outputSummary: `Użyto reguł lokalnych (${catErr instanceof Error ? catErr.message : 'fallback'})`,
      status: 'warning',
    });
  }

  // 2. Semantyczne dopasowanie budowy (1:1 ze Standard + strażnik NEEDS_CONFIRMATION)
  // WAŻNE: Nawet gdy podano preselectedSiteId, najpierw wyciągamy frazy z treści dokumentu,
  // aby UI (DocumentIngestWizardModal) mógł wykryć i zaproponować nowy alias dla wybranej budowy.
  const preSite = params.preselectedSiteId
    ? params.constructionSites.find((s) => s.id === params.preselectedSiteId) ?? null
    : null;

  const candidates: SiteMatchCandidateInput[] = [];
  const pushUnique = (cand: SiteMatchCandidateInput) => {
    const clean = cand.rawText.trim();
    if (clean.length < 2) return;
    if (candidates.some((c) => c.rawText.toLowerCase() === clean.toLowerCase())) return;
    candidates.push({ ...cand, rawText: clean });
  };

  // (a) Saved template customMetadataRules pointing to construction site
  const meta = nextDoc.customMetadata ?? {};
  for (const rule of params.matchedTemplate?.extractionRules?.customMetadataRules ?? []) {
    if (rule.dataType !== 'string' || !isSiteRuleKey(rule.fieldKey, rule.label)) continue;
    const val = meta[rule.fieldKey];
    if (typeof val === 'string' && val.trim().length >= 2) {
      pushUnique({
        rawText: val,
        fieldLabel: rule.label,
        suggestedRule: rule,
      });
    }
  }

  // (b) Explicit AI site hint + multi-clue siteCandidates
  if (params.siteHintText?.trim()) {
    const hintLabel = params.siteHintLabel?.trim() || 'Document AI: wskazówka budowy';
    pushUnique({
      rawText: params.siteHintText,
      fieldLabel: hintLabel,
      suggestedRule: {
        fieldKey: 'constructionSiteLocation',
        label: hintLabel,
        dataType: 'string',
        verbalInstruction: `Odczytaj tekst wskazujący budowę z pola "${hintLabel}" (np. "${params.siteHintText.trim()}").`,
      },
    });
  }
  for (const sc of params.siteCandidates ?? []) {
    const rawText = String(sc?.rawText ?? '').trim();
    if (rawText.length < 2) continue;
    const label = String(sc?.sourceLabel ?? '').trim() || 'Document AI: wskazówka budowy';
    pushUnique({
      rawText,
      fieldLabel: label,
      suggestedRule: {
        fieldKey: 'constructionSiteLocation',
        label,
        dataType: 'string',
        verbalInstruction: `Odczytaj tekst wskazujący budowę z pola "${label}" (np. "${rawText}").`,
      },
    });
  }

  // (c) Clues extracted from Document AI Markdown
  if (params.markdown) {
    for (const clue of extractSiteCluesFromMarkdown(params.markdown)) {
      pushUnique({
        rawText: clue.text,
        fieldLabel: clue.label,
        suggestedRule: {
          fieldKey: 'constructionSiteLocation',
          label: clue.label,
          dataType: 'string',
          verbalInstruction: `Odczytaj tekst wskazujący budowę z pola "${clue.label}" (np. "${clue.text.trim()}").`,
        },
      });
    }
  }

  if (candidates.length > 0) {
    const siteStart = Date.now();
    try {
      const scoredList =
        params.constructionSites.length > 0
          ? await Promise.all(
              candidates.slice(0, 5).map((cand) =>
                matchTextToSitesWithEmbeddings({
                  rawText: cand.rawText,
                  sourceLabel: cand.fieldLabel,
                  ruleKey: cand.suggestedRule?.fieldKey,
                  suggestedRule: cand.suggestedRule,
                  sites: params.constructionSites,
                  aiLooksLikeSiteClue: true,
                })
              )
            )
          : candidates.slice(0, 5).map(
              (cand): SiteMatchResult => ({
                rawText: cand.rawText,
                sourceLabel: cand.fieldLabel,
                ...(cand.suggestedRule?.fieldKey ? { ruleKey: cand.suggestedRule.fieldKey } : {}),
                ...(cand.suggestedRule ? { suggestedRule: cand.suggestedRule } : {}),
                matchedVia: 'UNMATCHED',
                status: 'NEEDS_CONFIRMATION',
              })
            );

      const statusWeight = (s: SiteMatchResult['status']) =>
        s === 'AUTO_MATCHED' || s === 'CONFIRMED' ? 2 : s === 'NEEDS_CONFIRMATION' ? 1 : 0;
      const sorted = [...scoredList].sort(
        (a, b) =>
          statusWeight(b.status) - statusWeight(a.status) ||
          (b.similarityScore ?? 0) - (a.similarityScore ?? 0)
      );
      const bestMatch = sorted[0];
      const alternativeLocations = candidates
        .filter((c) => c.rawText !== bestMatch.rawText || c.fieldLabel !== bestMatch.sourceLabel)
        .map((c) => ({
          rawText: c.rawText,
          sourceLabel: c.fieldLabel,
        }));
      if (alternativeLocations.length > 0) {
        bestMatch.alternativeLocations = alternativeLocations;
      }

      nextDoc.siteMatch = bestMatch;

      if (bestMatch.status === 'AUTO_MATCHED' && bestMatch.suggestedRule) {
        nextDoc.proposedCustomMetadataRules = [
          ...(nextDoc.proposedCustomMetadataRules ?? []),
          bestMatch.suggestedRule,
        ];
        nextDoc.customMetadata = {
          ...(nextDoc.customMetadata ?? {}),
          [bestMatch.suggestedRule.fieldKey]: bestMatch.rawText,
        };
      }

      const scorePct =
        bestMatch.similarityScore !== undefined
          ? `${Math.round(bestMatch.similarityScore * 100)}%`
          : '—';
      params.trace.push({
        stepNo: params.trace.length + 1,
        skillName: 'Dopasowanie Budowy (gemini-embedding-2)',
        toolName: 'match_construction_site',
        modelUsed:
          bestMatch.matchedVia === 'EXACT_NAME' || bestMatch.matchedVia === 'ALIAS'
            ? 'deterministic-alias-match'
            : 'gemini-embedding-2',
        durationMs: Math.max(1, Date.now() - siteStart),
        inputSummary: `${candidates.length} miejsc(e) ze skanu vs ${params.constructionSites.length} budów z bazy`,
        outputSummary:
          bestMatch.status === 'AUTO_MATCHED'
            ? `Dopasowano automatycznie: ${bestMatch.matchedSiteName} (${bestMatch.matchedVia}, ${scorePct})`
            : bestMatch.status === 'NEEDS_CONFIRMATION'
              ? bestMatch.matchedSiteName
                ? `Do potwierdzenia: "${bestMatch.rawText}" (${bestMatch.sourceLabel}) → ${bestMatch.matchedSiteName} (${scorePct})`
                : `Wykryto potencjalną lokalizację budowy "${bestMatch.rawText}" (${bestMatch.sourceLabel}) — wymaga potwierdzenia`
              : `Brak dopasowania do słownika budów (${scorePct})`,
        status: bestMatch.status === 'AUTO_MATCHED' ? 'success' : 'warning',
      });
    } catch (siteErr) {
      params.trace.push({
        stepNo: params.trace.length + 1,
        skillName: 'Dopasowanie Budowy (gemini-embedding-2)',
        toolName: 'match_construction_site',
        modelUsed: 'gemini-embedding-2',
        durationMs: Math.max(1, Date.now() - siteStart),
        inputSummary: `${candidates.length} kandydatów`,
        outputSummary: `Błąd dopasowania embeddingowego: ${siteErr instanceof Error ? siteErr.message : String(siteErr)}`,
        status: 'warning',
      });
    }
  } else if (preSite) {
    nextDoc.siteMatch = {
      rawText: preSite.name,
      sourceLabel: 'Wybrano przed wgraniem',
      matchedSiteId: preSite.id,
      matchedSiteName: preSite.name,
      matchedVia: 'EXACT_NAME',
      status: 'CONFIRMED',
    };
  }

  return nextDoc;
}

export async function runDoclingFinancialDocumentAgent(
  input: DoclingAgentInput
): Promise<AgentAnalysisResult> {
  const startAll = Date.now();
  const trace: AgentTraceStep[] = [];
  const strategy = input.strategy ?? 'economical';
  const emitProgress = (evt: Omit<PipelineProgressEvent, 'type' | 'timestampMs'>) => {
    input.onProgress?.({
      type: 'progress',
      ...evt,
      timestampMs: Date.now() - startAll,
    });
  };

  const rawBase64 = input.imageBase64 ?? '';
  if (!rawBase64) {
    throw new Error('Brak pliku dokumentu do analizy w trybie Document AI.');
  }
  const cleanBase64 = rawBase64.includes('base64,') ? rawBase64.split('base64,')[1] : rawBase64;
  const ext = guessFileExtension(input.mimeType);
  const safeFileName = input.fileName?.trim() || `dokument.${ext}`;
  const originalResolvedMime = resolveDocumentAiMimeType(safeFileName, input.mimeType);

  emitProgress({
    nodeId: 'incoming_doc',
    status: 'done',
    detail: `Załadowano dokument (${originalResolvedMime}) · tryb Document AI`,
    durationMs: Math.max(1, Date.now() - startAll),
  });

  // 1. Ekstrakcja struktury: priorytet Google Cloud Document AI (Layout Parser dla dokumentów i JPG/PNG owiniętych w PDF)
  //    z automatycznym fallbackiem na Document OCR (pesam-ocr) i ostatecznie Docling Serve.
  const extractStart = Date.now();
  emitProgress({
    nodeId: 'module0_router',
    status: 'active',
    detail: process.env.GCP_LAYOUT_PROCESSOR_ID?.trim()
      ? 'Google Document AI (Layout Parser): analiza struktury bloków i tabel...'
      : process.env.GCP_PROCESSOR_ID?.trim()
        ? 'Google Document AI (OCR): odczyt tekstu i tabel...'
        : 'Docling: parsowanie dokumentu i odczyt struktur tabel...',
    engine: process.env.GCP_LAYOUT_PROCESSOR_ID?.trim()
      ? 'google-document-ai-layout'
      : process.env.GCP_PROCESSOR_ID?.trim()
        ? 'google-document-ai-ocr'
        : 'docling-serve',
  });

  const extractionRes = await extractDocumentStructure({
    cleanBase64,
    originalMimeType: originalResolvedMime,
    fileName: safeFileName,
  });
  const extractMs = Math.max(1, Date.now() - extractStart);
  const engineUsed = extractionRes.engineUsed;
  const engineDisplayName =
    engineUsed === 'google-document-ai-layout'
      ? 'Document AI (Layout Parser)'
      : engineUsed === 'google-document-ai-ocr'
        ? 'Document AI (OCR)'
        : 'Docling Serve';

  // 2. Zawsze lekki AI Triage (gemini-3.5-flash na samym tekście Markdown, bez obrazu) + deterministyczny router PESAM
  const parsedLayout = extractionRes.parsedLayout;
  let triageHeaders: string[] = [];
  let triageSellerNip = '';
  let triageSellerName = '';
  let triageDocNumber = '';
  let routingDecision = parsedLayout
    ? routeIncomingDocument({
        sellerNip: parsedLayout.sellerNip,
        buyerNip: parsedLayout.buyerNip || '8720004013',
        rawHeaderLine: parsedLayout.rawTitleHeader,
        documentNumber: parsedLayout.documentNumberCandidate,
        rawHeaders: parsedLayout.primaryRawHeaders,
        knownTemplates: input.knownTemplates,
      })
    : routeIncomingDocument({
        sellerNip: '',
        buyerNip: '8720004013',
        rawHeaderLine: extractionRes.markdown.slice(0, 600),
        documentNumber: safeFileName,
        rawHeaders: [],
        knownTemplates: input.knownTemplates,
      });

  const triageStart = Date.now();
  try {
    const triage = await runContextualLayoutTriage({
      parsedLayout,
      markdown: extractionRes.markdown,
      fileName: safeFileName,
    });
    const triageMs = Math.max(1, Date.now() - triageStart);

    if (triage.isContractOrProtocol && input.allowContextSpecialistHandoff !== false) {
      const reason = triage.contractOrProtocolReason || triage.documentNumber || safeFileName;
      trace.push({
        stepNo: trace.length + 1,
        skillName: `AI Triage (${triage.modelUsed}) → dokument umowny/protokół`,
        toolName: 'contextual_layout_triage',
        modelUsed: triage.modelUsed,
        durationMs: triageMs,
        inputSummary: `Analiza pełnego Markdownu ${engineDisplayName}`,
        outputSummary: `Rozpoznano umowę/aneks/protokół („${reason.slice(0, 90)}”) — przekazuję do Specjalisty ds. Umów`,
        status: 'success',
      });
      throw new ContextSpecialistHandoffSignal({
        reason: `AI Triage rozpoznał umowę/protokół: ${reason.slice(0, 90)}`,
        stage1Trace: trace,
        rawTitleHeader: reason.slice(0, 120),
      });
    }

    triageHeaders = triage.rawHeaders;
    triageSellerNip = triage.sellerNip;
    triageSellerName = triage.sellerName;
    triageDocNumber = triage.documentNumber;

    const effectiveHeadersForRouting =
      triageHeaders.length > 0 ? triageHeaders : parsedLayout?.primaryRawHeaders || [];

    routingDecision = routeIncomingDocument({
      sellerNip: triageSellerNip || parsedLayout?.sellerNip || '',
      buyerNip: parsedLayout?.buyerNip || '8720004013',
      sellerName: triageSellerName || undefined,
      rawHeaderLine: parsedLayout?.rawTitleHeader || '',
      documentNumber: triageDocNumber || parsedLayout?.documentNumberCandidate || safeFileName,
      detectedDocType: triage.documentType ?? undefined,
      rawHeaders: effectiveHeadersForRouting,
      knownTemplates: input.knownTemplates,
    });

    trace.push({
      stepNo: trace.length + 1,
      skillName: `AI Triage (${triage.modelUsed} · sam tekst Markdown)`,
      toolName: 'contextual_layout_triage',
      modelUsed: triage.modelUsed,
      durationMs: triageMs,
      inputSummary: `Pełny Markdown (${extractionRes.markdown.length} znaków, bez obrazu)`,
      outputSummary: `Typ: ${routingDecision.resolvedDocType} · NIP: ${
        triageSellerNip || parsedLayout?.sellerNip || 'brak'
      } · Kolumn: ${effectiveHeadersForRouting.length}${
        routingDecision.allowFastPath ? ' → odblokowano FAST_PATH' : ''
      }`,
      status: 'success',
    });
  } catch (triageErr) {
    if (triageErr instanceof ContextSpecialistHandoffSignal) {
      throw triageErr;
    }
    trace.push({
      stepNo: trace.length + 1,
      skillName: 'AI Triage (fallback na parser bloków)',
      toolName: 'contextual_layout_triage',
      modelUsed: AI_MODELS.VISION_PRIMARY,
      durationMs: Math.max(1, Date.now() - triageStart),
      inputSummary: 'Próba kontekstowego rozpoznania NIP i kolumn',
      outputSummary: `Kontynuacja na wyniku parsera (${triageErr instanceof Error ? triageErr.message : String(triageErr)})`,
      status: 'warning',
    });
  }

  const routedTemplate = routingDecision.matchedTemplate;
  const driftedFromTemplate = routingDecision.driftedFromTemplate;
  const useFastTemplatePath =
    Boolean(routingDecision.allowFastPath && routedTemplate) && strategy === 'economical';

  const HEAVY_MODELS = ['gemini-4-hydrogen', AI_MODELS.VISION_PRIMARY, AI_MODELS.PRO_ARBITER];
  const FAST_MODELS = [AI_MODELS.VISION_PRIMARY, AI_MODELS.VISION_FALLBACK];
  const initialModels = useFastTemplatePath ? FAST_MODELS : HEAVY_MODELS;

  const hasItemsTable = Boolean(
    parsedLayout
      ? parsedLayout.primaryItemsTable && parsedLayout.primaryItemsTable.rows.length > 0
      : extractionRes.tableCount > 0
  );
  const hasMonetaryTotals = Boolean(
    (parsedLayout?.vatSummaryTables.length ?? 0) > 0 ||
      /(?:razem\s+do\s+zap[łl]aty|warto[śs][ćc]\s+brutto|kwota\s+vat|suma\s*:?\s*\d)/i.test(
        extractionRes.markdown
      )
  );

  trace.push({
    stepNo: trace.length + 1,
    skillName: `${engineDisplayName} + Router szablonów PESAM`,
    toolName:
      engineUsed === 'docling-serve' ? 'docling_convert_source' : 'documentai_process_document',
    modelUsed: engineUsed,
    durationMs: extractMs,
    inputSummary: `${safeFileName} (${Math.round((cleanBase64.length * 3) / 4 / 1024)} KB)${
      extractionRes.wrappedImageToPdf ? ' · JPG/PNG->PDF (pdf-lib)' : ''
    }${extractionRes.fallbackNote ? ` · ${extractionRes.fallbackNote}` : ''}`,
    outputSummary: `Strony: ${extractionRes.pageCount} · Tabele: ${extractionRes.tableCount} · Typ: ${routingDecision.resolvedDocType} · ${
      useFastTemplatePath && routedTemplate
        ? `Znaleziono aktywny schemat: ${routedTemplate.contractorName} (${routedTemplate.documentType}) → FAST_PATH (${AI_MODELS.VISION_PRIMARY})`
        : driftedFromTemplate
          ? `Wykryto zmianę układu kolumn (layout drift) dla ${driftedFromTemplate.contractorName} → nowa wersja (${HEAVY_MODELS[0]})`
          : `Nowy kontrahent / DRAFT / tryb precyzyjny → budowa schematu (${HEAVY_MODELS[0]})`
    }`,
    status: 'success',
  });

  emitProgress({
    nodeId: 'module0_router',
    status: 'done',
    detail:
      useFastTemplatePath && routedTemplate
        ? `${engineDisplayName} + znany schemat (${routedTemplate.contractorName}) → szybki odczyt ${AI_MODELS.VISION_PRIMARY}`
        : `${engineDisplayName}: ${extractionRes.tableCount} tabel(e), typ ${routingDecision.resolvedDocType} → budowa schematu (${HEAVY_MODELS[0]})`,
    engine: engineUsed,
    branchTaken: useFastTemplatePath ? 'fast_path' : 'module1_heavy',
    durationMs: extractMs,
  });

  if (input.allowContextSpecialistHandoff !== false) {
    const handoffCheck = shouldHandoffToContextDocumentSpecialist({
      detectedDocType: routingDecision.resolvedDocType,
      rawTitleHeader: parsedLayout?.rawTitleHeader,
      documentNumber: parsedLayout?.documentNumberCandidate,
      rawHeaders: parsedLayout?.primaryRawHeaders,
    });
    if (handoffCheck.shouldHandoff) {
      trace.push({
        stepNo: trace.length + 1,
        skillName: 'Bramka dokumentów umownych → Specjalista ds. Umów',
        toolName: 'should_handoff_to_context_specialist',
        modelUsed: 'deterministic-gate (0 zł AI)',
        durationMs: 1,
        inputSummary: `Tytuł: "${parsedLayout?.rawTitleHeader || safeFileName}" · Typ: ${routingDecision.resolvedDocType}`,
        outputSummary: `${handoffCheck.reason} — przekazuję do Specjalisty ds. Umów`,
        status: 'success',
      });
      throw new ContextSpecialistHandoffSignal({
        reason: handoffCheck.reason,
        stage1Trace: [...trace],
        rawTitleHeader: (parsedLayout?.rawTitleHeader || safeFileName).slice(0, 120),
      });
    }
  }

  if (input.fastPathOnly && !useFastTemplatePath) {
    const deferredDoc: ExtractedFinancialDocument = {
      documentNumber: parsedLayout?.documentNumberCandidate || safeFileName,
      documentType: routingDecision.resolvedDocType,
      issueDate: '',
      currency: 'PLN',
      mathMode: 'NETTO_DRIVEN',
      vatAggregationMode: 'PER_BUCKET',
      rawHeaders: parsedLayout?.primaryRawHeaders || [],
      seller: {
        name:
          parsedLayout?.sellerSectionText?.split('\n')[0]?.trim().slice(0, 120) ||
          'Nieznany sprzedawca',
        nip: parsedLayout?.sellerNip || '',
        address: '',
      },
      buyer: {
        name: 'PESAM',
        nip: parsedLayout?.buyerNip || '8720004013',
        address: '',
      },
      lineItems: [],
      summary: {
        totalNet: 0,
        totalVat: 0,
        totalGross: 0,
        vatBuckets: [],
      },
      doclingMarkdown: extractionRes.markdown.slice(0, 120_000),
      ...(extractionRes.filteredLayoutJson
        ? { doclingLayoutJson: extractionRes.filteredLayoutJson }
        : {}),
    };
    const deferredMath: MathVerificationReport = {
      isVerified: false,
      documentStatus: 'BŁĄD_DO_WERYFIKACJI',
      hasRoundingAnnotation: false,
      roundingInfoCount: 0,
      confidenceScore: 0,
      mathModeDetected: 'NETTO_DRIVEN',
      vatAggregationDetected: 'PER_BUCKET',
      checks: [],
      computedTotalNet: 0,
      computedTotalVat: 0,
      computedTotalGross: 0,
      deltaNet: 0,
      deltaVat: 0,
      deltaGross: 0,
      summaryMessage:
        'Nowy wzór dokumentu (Document AI) — przekazano do Biura (budowanie schematu i potwierdzenie kwot).',
    };
    const stubTemplate = synthesizeContractorTemplate(deferredDoc, null);
    return {
      document: deferredDoc,
      mathReport: deferredMath,
      generatedTemplate: stubTemplate,
      matchedExistingTemplateId: null,
      trace,
      modelStrategy: 'document-ai-fast-path-deferred-to-biuro',
      totalDurationMs: Math.max(1, Date.now() - startAll),
      routingPath: 'FIRST_SCAN_HEAVY',
      routerDiagnostics: routingDecision.diagnostics,
      deferredToBiuroSchema: true,
    };
  }

  // Oznacz nieużywaną gałąź jako skipped (1:1 ze Standard)
  if (useFastTemplatePath) {
    emitProgress({
      nodeId: 'module1_heavy',
      status: 'skipped',
      detail: `Pominięto — aktywny wzorzec obsługuje szybki ${AI_MODELS.VISION_PRIMARY}`,
      branchTaken: 'fast_path',
    });
  } else {
    emitProgress({
      nodeId: 'fast_path_flash',
      status: 'skipped',
      detail: 'Brak aktywnego wzorca / tryb precyzyjny — pominięto szybką ścieżkę',
      branchTaken: 'module1_heavy',
    });
  }

  // 3. Dwubiegowe mapowanie:
  //    - FAST_PATH: bloki JSON + aktywny schemat kontrahenta -> gemini-3.5-flash (bez wysyłania obrazu)
  //    - FIRST_SCAN_HEAVY: bloki JSON + oryginalny obraz/PDF -> gemini-4-hydrogen (buduje pełny schemat PESAM)
  const mapStart = Date.now();
  const mapperNodeId = useFastTemplatePath ? 'fast_path_flash' : 'module1_heavy';
  emitProgress({
    nodeId: mapperNodeId,
    status: 'active',
    detail:
      useFastTemplatePath && routedTemplate
        ? `FAST_PATH: szybkie mapowanie bloków Document AI wg schematu ${routedTemplate.contractorName}...`
        : 'FIRST_SCAN: multimodalne mapowanie bloków i budowa schematu kontrahenta...',
    engine: initialModels[0],
    branchTaken: useFastTemplatePath ? 'fast_path' : 'module1_heavy',
  });

  const initialDetectedHeaders =
    triageHeaders.length > 0
      ? triageHeaders
      : parsedLayout?.primaryRawHeaders && parsedLayout.primaryRawHeaders.length > 0
        ? parsedLayout.primaryRawHeaders
        : routedTemplate?.columns
            ?.filter((c) => c.columnSource !== 'VIRTUAL')
            .map((c) => c.sourceHeader) ?? [];

  const sites = Array.isArray(input.constructionSites) ? input.constructionSites : [];

  const firstMap = await mapDoclingMarkdownToPesamJson({
    structuredContext: extractionRes.structuredPromptContext,
    fileName: safeFileName,
    modelsToTry: initialModels,
    matchedTemplate: routedTemplate,
    constructionSites: sites,
    includeSchemaSynthesis: !useFastTemplatePath,
    attachMedia: useFastTemplatePath
      ? null
      : { base64: cleanBase64, mimeType: originalResolvedMime },
    thinkingLevel: useFastTemplatePath ? ThinkingLevel.LOW : ThinkingLevel.MEDIUM,
    hasItemsTable,
    hasMonetaryTotals,
    detectedHeaders: initialDetectedHeaders,
  });

  // Kontekstowe przekazanie umowy/aneksu/protokołu do Specjalisty ds. Umów (identycznie jak w starym systemie)
  if (
    firstMap.payload.isContractOrProtocol === true &&
    input.allowContextSpecialistHandoff !== false
  ) {
    const reason =
      firstMap.payload.contractOrProtocolReason?.trim() ||
      firstMap.payload.documentNumber?.trim() ||
      safeFileName;
    const mapDuration = Math.max(1, Date.now() - mapStart);
    trace.push({
      stepNo: trace.length + 1,
      skillName: 'Klasyfikacja kontekstowa AI → dokument umowny/protokół',
      toolName: 'map_document_ai_to_pesam',
      modelUsed: firstMap.modelUsed,
      durationMs: mapDuration,
      inputSummary: `Kontekstowa analiza całego dokumentu (${extractionRes.markdown.length} znaków)`,
      outputSummary: `Rozpoznano umowę/aneks/protokół („${reason.slice(0, 90)}”) — przekazuję do Specjalisty ds. Umów`,
      status: 'success',
    });
    throw new ContextSpecialistHandoffSignal({
      reason: `Kontekstowa klasyfikacja AI rozpoznała umowę/protokół: ${reason.slice(0, 90)}`,
      stage1Trace: trace,
      rawTitleHeader: reason.slice(0, 120),
    });
  }

  let payload = firstMap.payload;
  let modelUsed = firstMap.modelUsed;
  let normalizedDoc = normalizeDoclingDocument(payload, safeFileName, routedTemplate, {
    ocrEngineUsed: engineUsed,
    modelUsedForProfile: modelUsed,
    forcedDocumentType: routingDecision.resolvedDocType !== 'INNY' ? routingDecision.resolvedDocType : null,
    parsedHeaders: parsedLayout?.primaryRawHeaders,
  });
  const mapMs = Math.max(1, Date.now() - mapStart);

  // Jeśli AI z kontekstu dokumentu zwróciło inny typ niż wstępny szablon, nie przywiązuj się do błędnego szablonu
  const effectiveRoutedTemplate =
    routedTemplate && routedTemplate.documentType === normalizedDoc.documentType
      ? routedTemplate
      : null;

  // Dokładne dopasowanie szablonu po zmapowaniu NIP + typu dokumentu (zachowanie drift detection)
  const sellerNip = normalizeNip(normalizedDoc.seller.nip);
  const postMapRouting =
    effectiveRoutedTemplate
      ? null
      : routeIncomingDocument({
          sellerNip,
          buyerNip: normalizeNip(normalizedDoc.buyer.nip) || '8720004013',
          sellerName: normalizedDoc.seller.name,
          rawHeaderLine: parsedLayout?.rawTitleHeader || '',
          documentNumber: normalizedDoc.documentNumber,
          detectedDocType: normalizedDoc.documentType,
          rawHeaders: normalizedDoc.rawHeaders,
          knownTemplates: input.knownTemplates,
        });

  const matchedTemplate = effectiveRoutedTemplate ?? postMapRouting?.matchedTemplate ?? null;
  const effectiveDriftedTemplate =
    postMapRouting?.driftedFromTemplate ??
    (driftedFromTemplate && driftedFromTemplate.documentType === normalizedDoc.documentType
      ? driftedFromTemplate
      : null);
  const finalRouterDiagnostics: RouterDiagnostics = postMapRouting?.diagnostics
    ? postMapRouting.diagnostics
    : routingDecision.diagnostics;

  let routingPath: RoutingPath = useFastTemplatePath ? 'FAST_PATH' : 'FIRST_SCAN_HEAVY';
  let circuitBreakerEscalated = false;

  trace.push({
    stepNo: trace.length + 1,
    skillName: useFastTemplatePath
      ? `FAST_PATH: Mapper JSON (${modelUsed} + schemat kontrahenta)`
      : `FIRST_SCAN: Mapper JSON + budowa schematu (${modelUsed})`,
    toolName: 'map_document_ai_to_pesam',
    modelUsed,
    durationMs: mapMs,
    inputSummary: `Bloki ${engineDisplayName} (${extractionRes.structuredPromptContext.length} znaków)${
      matchedTemplate ? ` + szablon ${matchedTemplate.id}` : ''
    }${useFastTemplatePath ? '' : ' + oryginalny obraz/PDF'}`,
    outputSummary: `${normalizedDoc.documentType} ${normalizedDoc.documentNumber} · ${normalizedDoc.lineItems.length} poz. · Sprzedawca: ${normalizedDoc.seller.name}`,
    status: 'success',
  });

  emitProgress({
    nodeId: mapperNodeId,
    status: 'done',
    detail: `Zmapowano ${normalizedDoc.lineItems.length} pozycji z wyniku ${engineDisplayName}`,
    engine: modelUsed,
    durationMs: mapMs,
  });

  // 4. Weryfikacja matematyczna (big.js) + Multimodalny Circuit Breaker (max 1 próba naprawy z oryginalnym obrazem!)
  const mathStart = Date.now();
  emitProgress({
    nodeId: 'frozen_audit',
    status: 'active',
    detail: 'Audyt matematyczny big.js (0 zł AI)...',
    engine: 'big.js · 0 zł AI',
    branchTaken: useFastTemplatePath ? 'fast_path' : 'module1_heavy',
  });
  let finalMathReport = verifyDocumentMath(normalizedDoc, matchedTemplate);
  let completenessReport = validateDoclingTableCompleteness(normalizedDoc, {
    primaryTableHeaders: parsedLayout?.primaryItemsTable?.headers,
    primaryTableRows: parsedLayout?.primaryItemsTable?.rows,
    markdown: extractionRes.markdown,
  });

  if (!finalMathReport.isVerified || !completenessReport.isComplete) {
    const repairStart = Date.now();
    circuitBreakerEscalated = true;
    const cbReasonLabel = !finalMathReport.isVerified
      ? `rozbieżność matematyczna (${finalMathReport.documentStatus})`
      : `niekompletne kolumny wydruku (${completenessReport.missingIssues.length} brak.)`;
    emitProgress({
      nodeId: 'frozen_audit',
      status: 'warning',
      detail: `${cbReasonLabel} → Circuit Breaker`,
      engine: 'big.js · 0 zł AI',
      branchTaken: routingPath === 'FAST_PATH' ? 'fast_path' : 'module1_heavy',
      circuitBreakerEscalated: true,
      durationMs: Math.max(1, Date.now() - mathStart),
    });
    emitProgress({
      nodeId: 'module1_heavy',
      status: 'active',
      detail: `Circuit Breaker: ${cbReasonLabel} — weryfikacja wizualna z oryginalnym skanem (${HEAVY_MODELS[0]})...`,
      engine: HEAVY_MODELS[0],
      branchTaken: routingPath === 'FAST_PATH' ? 'fast_path' : 'module1_heavy',
      circuitBreakerEscalated: true,
    });

    try {
      const cbDetectedHeaders = Array.from(
        new Set([
          ...(parsedLayout?.primaryRawHeaders ?? []),
          ...(normalizedDoc.rawHeaders ?? []),
        ])
      );
      const retryMap = await mapDoclingMarkdownToPesamJson({
        structuredContext: extractionRes.structuredPromptContext,
        fileName: safeFileName,
        modelsToTry: HEAVY_MODELS,
        matchedTemplate: matchedTemplate ?? effectiveDriftedTemplate,
        constructionSites: sites,
        includeSchemaSynthesis: true,
        attachMedia: { base64: cleanBase64, mimeType: originalResolvedMime },
        mathFeedbackReport: finalMathReport,
        completenessIssues: completenessReport.missingIssues,
        lineItemCount: normalizedDoc.lineItems.length,
        thinkingLevel: ThinkingLevel.MEDIUM,
        hasItemsTable,
        hasMonetaryTotals,
        detectedHeaders: cbDetectedHeaders,
      });
      const candidateDoc = normalizeDoclingDocument(
        retryMap.payload,
        safeFileName,
        matchedTemplate,
        {
          ocrEngineUsed: engineUsed,
          modelUsedForProfile: retryMap.modelUsed,
          forcedDocumentType:
            routingDecision.resolvedDocType !== 'INNY' ? routingDecision.resolvedDocType : null,
          parsedHeaders: parsedLayout?.primaryRawHeaders,
        }
      );
      const candidateMath = verifyDocumentMath(candidateDoc, matchedTemplate);
      const candidateCompleteness = validateDoclingTableCompleteness(candidateDoc, {
        primaryTableHeaders: parsedLayout?.primaryItemsTable?.headers,
        primaryTableRows: parsedLayout?.primaryItemsTable?.rows,
        markdown: extractionRes.markdown,
      });
      const improvedCompleteness =
        candidateCompleteness.missingIssues.length < completenessReport.missingIssues.length;
      const shouldAdoptCandidate =
        (candidateMath.isVerified && (!finalMathReport.isVerified || improvedCompleteness)) ||
        (!finalMathReport.isVerified &&
          (candidateDoc.lineItems.length > normalizedDoc.lineItems.length ||
            (candidateDoc.lineItems.length > 0 &&
              candidateMath.confidenceScore > finalMathReport.confidenceScore)));

      if (shouldAdoptCandidate) {
        payload = retryMap.payload;
        normalizedDoc = candidateDoc;
        finalMathReport = candidateMath;
        completenessReport = candidateCompleteness;
        modelUsed = retryMap.modelUsed;
        routingPath = 'ESCALATED_AFTER_CIRCUIT_BREAKER';
      }

      const repairMs = Math.max(1, Date.now() - repairStart);
      trace.push({
        stepNo: trace.length + 1,
        skillName: `Circuit Breaker: Korekta multimodalna (${retryMap.modelUsed} + oryginalny skan)`,
        toolName: 'document_ai_circuit_breaker_repair',
        modelUsed: retryMap.modelUsed,
        durationMs: repairMs,
        inputSummary: `Poprawa po błędzie matematycznym (${finalMathReport.documentStatus})`,
        outputSummary: `${finalMathReport.documentStatus} · Netto: ${finalMathReport.computedTotalNet.toFixed(2)} · Brutto: ${finalMathReport.computedTotalGross.toFixed(2)}`,
        status: finalMathReport.isVerified ? 'success' : 'warning',
      });

      emitProgress({
        nodeId: 'module1_heavy',
        status: finalMathReport.isVerified ? 'done' : 'warning',
        detail: `Circuit Breaker: ${finalMathReport.documentStatus} (${normalizedDoc.lineItems.length} poz.)`,
        engine: retryMap.modelUsed,
        branchTaken: routingPath === 'FAST_PATH' ? 'fast_path' : 'module1_heavy',
        circuitBreakerEscalated: true,
        durationMs: repairMs,
      });
    } catch (repairErr) {
      const repairMs = Math.max(1, Date.now() - repairStart);
      trace.push({
        stepNo: trace.length + 1,
        skillName: `Circuit Breaker: Korekta multimodalna (${HEAVY_MODELS[0]})`,
        toolName: 'document_ai_circuit_breaker_repair',
        modelUsed: HEAVY_MODELS[0],
        durationMs: repairMs,
        inputSummary: 'Próba auto-poprawy rozbieżności',
        outputSummary: `Nie udało się poprawić: ${repairErr instanceof Error ? repairErr.message : String(repairErr)}`,
        status: 'warning',
      });

      emitProgress({
        nodeId: 'module1_heavy',
        status: 'warning',
        detail: `Circuit Breaker: nie udało się poprawić (${repairErr instanceof Error ? repairErr.message.slice(0, 80) : 'błąd'})`,
        engine: HEAVY_MODELS[0],
        branchTaken: routingPath === 'FAST_PATH' ? 'fast_path' : 'module1_heavy',
        circuitBreakerEscalated: true,
        durationMs: repairMs,
      });
    }
  }

  emitProgress({
    nodeId: 'frozen_audit',
    status: finalMathReport.isVerified ? 'done' : 'warning',
    detail: `${finalMathReport.documentStatus} · Netto: ${finalMathReport.computedTotalNet.toFixed(2)} · VAT: ${finalMathReport.computedTotalVat.toFixed(2)} · Brutto: ${finalMathReport.computedTotalGross.toFixed(2)}`,
    engine: 'big.js · 0 zł AI',
    branchTaken: routingPath === 'FAST_PATH' ? 'fast_path' : 'module1_heavy',
    circuitBreakerEscalated,
    durationMs: Math.max(1, Date.now() - mathStart),
  });

  // Kategoryzacja 16+2 (3-warstwowa) i semantyczne dopasowanie budowy (embeddingi + strażnik NEEDS_CONFIRMATION)
  const memory = Array.isArray(input.productCategoryMemory) ? input.productCategoryMemory : [];
  normalizedDoc = await enrichDocumentWithCategoriesAndSite({
    doc: normalizedDoc,
    siteHintText: payload.siteHintText,
    siteHintLabel: payload.siteHintLabel,
    siteCandidates: payload.siteCandidates,
    markdown: extractionRes.markdown,
    matchedTemplate,
    constructionSites: sites,
    preselectedSiteId: input.preselectedSiteId,
    productCategoryMemory: memory,
    trace,
  });

  const isNewVersionFromDrift = resolveEffectiveDriftFromVerifiedHeaders(
    effectiveDriftedTemplate,
    normalizedDoc.rawHeaders
  );
  const generatedTemplate = synthesizeContractorTemplate(
    normalizedDoc,
    effectiveDriftedTemplate ?? matchedTemplate,
    finalMathReport,
    {
      isNewVersionFromDrift,
      rawTitleHeader: parsedLayout?.rawTitleHeader,
    }
  );

  // Deterministyczna materializacja kolumn wirtualnych (Cena brutto fx, Kwota VAT fx, Wart. brutto fx)
  normalizedDoc = {
    ...materializeVirtualLineFields(normalizedDoc, generatedTemplate),
    doclingMarkdown: extractionRes.markdown.slice(0, 120_000),
    ...(extractionRes.filteredLayoutJson
      ? { doclingLayoutJson: extractionRes.filteredLayoutJson }
      : {}),
  };

  trace.push({
    stepNo: trace.length + 1,
    skillName: 'Weryfikacja matematyczna (big.js)',
    toolName: 'verify_document_math',
    modelUsed: 'deterministic-bigjs (0 zł AI)',
    durationMs: Math.max(1, Date.now() - mathStart),
    inputSummary: `${normalizedDoc.lineItems.length} pozycji · tryb ${normalizedDoc.mathMode}`,
    outputSummary: `${finalMathReport.documentStatus} · Netto: ${finalMathReport.computedTotalNet.toFixed(2)} · VAT: ${finalMathReport.computedTotalVat.toFixed(2)} · Brutto: ${finalMathReport.computedTotalGross.toFixed(2)}`,
    status: finalMathReport.isVerified ? 'success' : 'warning',
  });

  // 5. Moduł 2: ten sam składacz JSON co w starym systemie (identyczny zapis do Firestore)
  const mod2Start = Date.now();
  const modelStrategyLabel = `${engineDisplayName} (${routingPath === 'FAST_PATH' ? 'FAST' : routingPath === 'ESCALATED_AFTER_CIRCUIT_BREAKER' ? 'CB' : 'SCHEMA'}) + ${modelUsed}`;
  const preselectedSiteObj = input.preselectedSiteId
    ? sites.find((s) => s.id === input.preselectedSiteId) ?? null
    : null;
  const matchedSiteObj: ConstructionSite | null =
    preselectedSiteObj ??
    (normalizedDoc.siteMatch &&
    (normalizedDoc.siteMatch.status === 'AUTO_MATCHED' ||
      normalizedDoc.siteMatch.status === 'CONFIRMED')
      ? sites.find(
          (s) =>
            (normalizedDoc.siteMatch?.matchedSiteId &&
              s.id === normalizedDoc.siteMatch.matchedSiteId) ||
            (normalizedDoc.siteMatch?.matchedSiteName &&
              s.name.trim().toLowerCase() ===
                normalizedDoc.siteMatch.matchedSiteName.trim().toLowerCase())
        ) ?? null
      : null);

  const incomingDocumentRecord = buildIncomingDocumentRecord({
    document: normalizedDoc,
    mathReport: finalMathReport,
    template: generatedTemplate,
    routingPath,
    modelStrategy: modelStrategyLabel,
    routerDiagnostics: finalRouterDiagnostics,
    uploadedBy: input.uploadedBy ?? null,
    assignedSite: matchedSiteObj,
  });

  trace.push({
    stepNo: trace.length + 1,
    skillName: 'Moduł 2: Ujednolicony JSON PESAM (identyczny ze starym systemem)',
    toolName: 'build_incoming_document_record',
    modelUsed: 'deterministic-module2-builder (0 zł AI)',
    durationMs: Math.max(1, Date.now() - mod2Start),
    inputSummary: `${incomingDocumentRecord.tabelaPozycji.length} pozycji`,
    outputSummary: `Złożono rekord ${incomingDocumentRecord.meta.documentId} (${incomingDocumentRecord.audytMatematyczny.status})`,
    status: finalMathReport.isVerified ? 'success' : 'warning',
  });

  emitProgress({
    nodeId: 'module2_json',
    status: finalMathReport.isVerified ? 'done' : 'warning',
    detail: `${engineDisplayName}: zapisano ${incomingDocumentRecord.tabelaPozycji.length} poz. (${routingPath}) w standardowym formacie PESAM`,
    engine: engineUsed,
    branchTaken: routingPath === 'FAST_PATH' ? 'fast_path' : 'module1_heavy',
    circuitBreakerEscalated,
    durationMs: Math.max(1, Date.now() - mod2Start),
  });

  const totalDurationMs = Date.now() - startAll;
  incomingDocumentRecord.agentTrace = trace;
  incomingDocumentRecord.totalDurationMs = totalDurationMs;

  return {
    document: normalizedDoc,
    mathReport: finalMathReport,
    generatedTemplate,
    matchedExistingTemplateId: matchedTemplate?.id ?? null,
    trace,
    modelStrategy: modelStrategyLabel,
    totalDurationMs,
    routingPath,
    routerDiagnostics: finalRouterDiagnostics,
    incomingDocumentRecord,
    isNewVersionFromDrift,
  };
}
