import { DocumentProcessorServiceClient } from '@google-cloud/documentai';
import { Type } from '@google/genai';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import {
  createFallbackReviewAssignment,
  findInProductCategoryMemory,
  tryDeterministicConstructionCategory,
} from '@/lib/fintable/categoryCatalog';
import { materializeVirtualLineFields } from '@/lib/fintable/formulaEvaluator';
import { buildIncomingDocumentRecord } from '@/lib/fintable/incomingDocumentBuilder';
import { ContextSpecialistHandoffSignal } from '@/lib/fintable/server/agentEngine';
import {
  normalizeNip,
  parsePolishNumber,
  parseVatRate,
  verifyDocumentMath,
} from '@/lib/fintable/mathEngine';
import {
  computeTokenContainmentFloor,
  findExactSiteMatch,
} from '@/lib/fintable/siteMatcher';
import { synthesizeContractorTemplate } from '@/lib/fintable/templateSynthesizer';
import type {
  AgentAnalysisResult,
  AgentTraceStep,
  ConstructionSite,
  ContractorTemplate,
  DocumentType,
  ExtractedFinancialDocument,
  FinancialLineItem,
  MathMode,
  MathVerificationReport,
  OperatorProfile,
  PipelineProgressEvent,
  ProductCategoryMemoryEntry,
  RoutingPath,
  VatAggregationMode,
  VatBucketSummary,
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

const VALID_DOC_TYPES: DocumentType[] = [
  'FAKTURA_VAT',
  'FAKTURA_ZALICZKOWA',
  'WZ',
  'KOREKTA',
  'PARAGON',
  'RACHUNEK',
  'PROFORMA',
  'INNY',
];

function guessFileExtension(mimeType?: string): string {
  const m = (mimeType || '').toLowerCase();
  if (m.includes('pdf')) return 'pdf';
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  return 'pdf';
}

function isImageForDocumentAi(fileName: string, mimeType?: string): boolean {
  const extMatch = /\.(png|jpe?g|bmp|tiff?|gif)$/i.test(fileName.trim());
  const m = (mimeType || '').toLowerCase();
  const mimeMatch =
    m === 'image/png' ||
    m === 'image/jpeg' ||
    m === 'image/jpg' ||
    m === 'image/bmp' ||
    m === 'image/tiff' ||
    m === 'image/gif';
  return extMatch || mimeMatch;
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

interface LayoutBlockLike {
  textBlock?: {
    text?: string | null;
    type?: string | null;
    blocks?: LayoutBlockLike[] | null;
  } | null;
  tableBlock?: {
    headerRows?: Array<{ cells?: Array<{ blocks?: LayoutBlockLike[] | null }> | null }> | null;
    bodyRows?: Array<{ cells?: Array<{ blocks?: LayoutBlockLike[] | null }> | null }> | null;
  } | null;
  listBlock?: {
    listEntries?: Array<{ blocks?: LayoutBlockLike[] | null }> | null;
  } | null;
}

function renderLayoutBlocksToMarkdown(
  blocks: LayoutBlockLike[] | null | undefined,
  stats: { tableCount: number }
): string {
  if (!Array.isArray(blocks) || blocks.length === 0) return '';
  const parts: string[] = [];

  const flattenInline = (nested: LayoutBlockLike[] | null | undefined): string =>
    renderLayoutBlocksToMarkdown(nested, { tableCount: 0 })
      .replace(/\s+/g, ' ')
      .trim();

  for (const block of blocks) {
    if (block.textBlock) {
      const txt = (block.textBlock.text ?? '').trim();
      const t = (block.textBlock.type ?? '').toLowerCase();
      if (txt) {
        if (t.startsWith('heading-1')) parts.push(`# ${txt}`);
        else if (t.startsWith('heading-2')) parts.push(`## ${txt}`);
        else if (t.startsWith('heading')) parts.push(`### ${txt}`);
        else parts.push(txt);
      }
      if (block.textBlock.blocks?.length) {
        const sub = renderLayoutBlocksToMarkdown(block.textBlock.blocks, stats);
        if (sub) parts.push(sub);
      }
    } else if (block.tableBlock) {
      const formatRow = (row: { cells?: Array<{ blocks?: LayoutBlockLike[] | null }> | null }) =>
        (row.cells ?? []).map((cell) => flattenInline(cell.blocks).replace(/\|/g, '\\|'));
      const headerRows = (block.tableBlock.headerRows ?? [])
        .map(formatRow)
        .filter((r) => r.length > 0);
      const bodyRows = (block.tableBlock.bodyRows ?? [])
        .map(formatRow)
        .filter((r) => r.length > 0);
      const allRows = [...headerRows, ...bodyRows];
      if (allRows.length > 0) {
        stats.tableCount += 1;
        const colCount = Math.max(...allRows.map((r) => r.length));
        const padRow = (r: string[]) =>
          `| ${Array.from({ length: colCount }, (_, i) => r[i] ?? '').join(' | ')} |`;
        const separator = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
        parts.push([padRow(allRows[0]), separator, ...allRows.slice(1).map(padRow)].join('\n'));
      }
    } else if (block.listBlock?.listEntries?.length) {
      const items = block.listBlock.listEntries
        .map((e) => flattenInline(e.blocks))
        .filter(Boolean)
        .map((line) => `- ${line}`);
      if (items.length > 0) parts.push(items.join('\n'));
    }
  }

  return parts.join('\n\n').trim();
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

async function callGoogleDocumentAi(params: {
  base64: string;
  mimeType: string;
  fileName: string;
  mode: 'ocr' | 'layout';
}): Promise<{ markdown: string; tableCount: number; pageCount: number; endpointUrl: string }> {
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
  const [result] = await client.processDocument({
    name,
    rawDocument: {
      content: params.base64,
      mimeType: params.mimeType,
    },
  });

  const doc = result.document;
  const pages = Array.isArray(doc?.pages) ? doc.pages : [];

  // 1. Layout Parser zwraca strukturę w document.documentLayout.blocks
  const layoutBlocks = (doc as { documentLayout?: { blocks?: LayoutBlockLike[] | null } | null })
    ?.documentLayout?.blocks;
  if (Array.isArray(layoutBlocks) && layoutBlocks.length > 0) {
    const stats = { tableCount: 0 };
    const layoutMd = renderLayoutBlocksToMarkdown(layoutBlocks, stats);
    if (layoutMd) {
      return {
        markdown: layoutMd,
        tableCount: stats.tableCount,
        pageCount: Math.max(1, pages.length),
        endpointUrl: `documentai://${location}/${processorId}`,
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
      ? `${fullText}\n\n## Tabele (Document AI)\n\n${markdownTables.join('\n\n')}`.trim()
      : fullText;

  if (!markdown) {
    throw new Error(
      `Google Document AI (${params.mode}) zwrócił pusty wynik dla przesłanego pliku.`
    );
  }

  return {
    markdown,
    tableCount: markdownTables.length,
    pageCount: Math.max(1, pages.length),
    endpointUrl: `documentai://${location}/${processorId}`,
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

/**
 * Deterministycznie wyciąga kandydatów NIP z Markdownu Doclinga i szuka pasującego
 * wzorca kontrahenta w istniejącej bazie szablonów PESAM.
 */
function findMatchingTemplateFromMarkdown(
  markdown: string,
  knownTemplates: ContractorTemplate[]
): ContractorTemplate | null {
  if (!knownTemplates.length || !markdown.trim()) return null;

  const nipCandidates = new Set<string>();
  const nipMatches = markdown.match(/(?:PL\s*)?(?:\d[\s-]?){10}/gi) ?? [];
  for (const raw of nipMatches) {
    const clean = normalizeNip(raw);
    if (clean.length === 10) nipCandidates.add(clean);
  }
  if (nipCandidates.size === 0) return null;

  const upperMd = markdown.slice(0, 4000).toUpperCase();
  // KRYTYCZNE: sprawdzaj FAKTURA / KOREKTA / PROFORMA PRZED WZ,
  // bo faktury VAT bardzo często zawierają sekcję „Lista dokumentów WZ:”.
  const inferredDocType: DocumentType | null =
    /\bKOREKT|KORYGUJ/.test(upperMd)
      ? 'KOREKTA'
      : /\bZALICZK/.test(upperMd)
        ? 'FAKTURA_ZALICZKOWA'
        : /\bPRO\s*FORMA|PROFORMA\b/.test(upperMd)
          ? 'PROFORMA'
          : /\bFAKTURA\s*VAT\b|\bFAKTURA\b|\bFV\b|\bFS\b/.test(upperMd)
            ? 'FAKTURA_VAT'
            : /\bWYDANIE\s+ZEWN|\bWYDANIE\s*-\s*PRZELEW|\bWZ\b/.test(upperMd)
              ? 'WZ'
              : null;

  const byNip = knownTemplates.filter((t) => nipCandidates.has(normalizeNip(t.contractorNip)));
  if (byNip.length === 0) return null;

  if (inferredDocType) {
    const exactType = byNip.find((t) => t.documentType === inferredDocType);
    if (exactType) return exactType;
  }
  return null;
}

function buildTemplateGuidancePrompt(template: ContractorTemplate | null): string {
  if (!template) return '';
  const cols = (template.columns ?? [])
    .map(
      (c) =>
        `  - "${c.sourceHeader}" -> ${c.canonicalField}${c.formulaExpression ? ` (wzór: ${c.formulaExpression})` : ''}`
    )
    .join('\n');
  const multipliers =
    template.extractionRules?.unitMultipliers &&
    Object.keys(template.extractionRules.unitMultipliers).length > 0
      ? JSON.stringify(template.extractionRules.unitMultipliers)
      : 'brak';

  return [
    '',
    '=== ZNANY SCHEMAT KONTRAHENTA Z BAZY PESAM (STOSUJ TE REGUŁY) ===',
    `Kontrahent: ${template.contractorName} (NIP: ${template.contractorNip})`,
    `Typ dokumentu: ${template.documentType}`,
    `Tryb liczenia (mathMode): ${template.mathMode}`,
    `Agregacja VAT (vatAggregationMode): ${template.vatAggregationMode}`,
    `Obsługa rabatów: ${template.extractionRules?.discountHandling ?? 'NONE'}`,
    `Baza ceny jednostkowej: ${template.extractionRules?.priceBasisPerUnit ?? 'PER_STATED_UNIT'}`,
    `Mnożniki jednostek: ${multipliers}`,
    template.verbalDescription ? `Opis słowny schematu: ${template.verbalDescription}` : '',
    cols ? `Mapowanie kolumn:\n${cols}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function buildMathFeedbackPrompt(mathReport: MathVerificationReport): string {
  const failingChecks = mathReport.checks
    .filter((c) => !c.passed)
    .slice(0, 12)
    .map((c) => `- ${c.label}: oczekiwano ${c.expected}, na dokumencie ${c.actual} (delta: ${c.delta})`)
    .join('\n');

  return [
    '',
    '=== POPRAWKA MATEMATYCZNA (WYKRYTO ROZBIEŻNOŚĆ W BIG.JS) ===',
    `Status: ${mathReport.documentStatus} | deltaNet=${mathReport.deltaNet} | deltaVat=${mathReport.deltaVat} | deltaGross=${mathReport.deltaGross}`,
    'Sprawdź ponownie wszystkie ilości, ceny jednostkowe, rabaty, stawki VAT oraz sumy w tabeli z Markdownu Doclinga i popraw błędne wiersze:',
    failingChecks || '- Rozbieżność w sumach podsumowania względem wierszy.',
  ].join('\n');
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

interface MappedDoclingPayload {
  isContractOrProtocol?: boolean;
  contractOrProtocolReason?: string;
  documentType?: string;
  documentNumber?: string;
  issueDate?: string;
  deliveryDate?: string;
  currency?: string;
  seller?: { name?: string; nip?: string; address?: string };
  buyer?: { name?: string; nip?: string; address?: string };
  mathMode?: string;
  vatAggregationMode?: string;
  rawHeaders?: string[];
  siteHintText?: string;
  ksefNumber?: string;
  relatedWzNumbers?: string[];
  paymentMethod?: string;
  paymentDueDate?: string;
  bankAccount?: string;
  lineItems?: Array<{
    lineNo?: number;
    productName?: string;
    codePkwiu?: string;
    quantity?: number | string;
    unit?: string;
    vatRateLabel?: string;
    unitNetPrice?: number | string;
    unitGrossPrice?: number | string;
    discountPercent?: number | string;
    netValue?: number | string;
    vatValue?: number | string;
    grossValue?: number | string;
  }>;
  summary?: {
    totalNet?: number | string;
    totalVat?: number | string;
    totalGross?: number | string;
    vatBuckets?: Array<{
      vatRateLabel?: string;
      netTotal?: number | string;
      vatTotal?: number | string;
      grossTotal?: number | string;
    }>;
  };
}

const DOCLING_MAPPER_SCHEMA = {
  type: Type.OBJECT,
  properties: {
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
    ksefNumber: { type: Type.STRING },
    relatedWzNumbers: { type: Type.ARRAY, items: { type: Type.STRING } },
    paymentMethod: { type: Type.STRING },
    paymentDueDate: { type: Type.STRING },
    bankAccount: { type: Type.STRING },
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
        },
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
          },
        },
      },
    },
  },
};

function toOptionalNum(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const parsed = typeof val === 'number' ? val : parsePolishNumber(String(val));
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : undefined;
}

async function mapDoclingMarkdownToPesamJson(params: {
  markdown: string;
  fileName: string;
  modelsToTry: string[];
  matchedTemplate: ContractorTemplate | null;
  mathFeedbackReport?: MathVerificationReport | null;
}): Promise<{ payload: MappedDoclingPayload; modelUsed: string }> {
  const ai = getVertexAiClient();
  const truncatedMd =
    params.markdown.length > 60_000 ? params.markdown.slice(0, 60_000) : params.markdown;
  const prompt = [
    'Jesteś precyzyjnym mapperem JSON dla systemu PESAM.',
    'Otrzymujesz dokument finansowy (Faktura VAT / WZ / Korekta / Paragon / Proforma) przekonwertowany do Markdown przez silnik Docling.',
    'Twoim zadaniem jest WYŁĄCZNIE zmapowanie danych z poniższego Markdownu na strukturę JSON bez wymyślania wartości.',
    'Zasady:',
    '- isContractOrProtocol: OCEŃ KONTEKSTOWO CAŁY DOKUMENT. Ustaw true WYŁĄCZNIE gdy głównym dokumentem jest dokument prawno-umowny lub odbiorowy bez tabeli faktury/WZ: UMOWA (np. „Umowa o wykonanie robót…”, paragrafy § 1, § 2…), ANEKS DO UMOWY, ZLECENIE ROBÓT/USŁUG, PROTOKÓŁ ODBIORU lub OFERTA/WARUNKI HANDLOWE — nawet jeśli w treści paragrafów wspomniano o „rozliczaniu fakturami” i nawet jeśli dla tego NIP-u podano poniżej znany schemat faktury! Dla każdej faktycznej Faktury VAT, Zaliczkowej, WZ, Korekty, Proformy, Rachunku i Paragonu ustaw false.',
    '- contractOrProtocolReason: jeśli isContractOrProtocol=true, wpisz krótko jaki to dokument (np. „Umowa o wykonanie robót murarskich”).',
    '- documentType: jedno z FAKTURA_VAT, FAKTURA_ZALICZKOWA, WZ, KOREKTA, PARAGON, RACHUNEK, PROFORMA, INNY.',
    '- issueDate / deliveryDate: format YYYY-MM-DD (jeśli obecne).',
    '- currency: np. PLN, EUR.',
    '- mathMode: NETTO_DRIVEN lub BRUTTO_DRIVEN.',
    '- vatAggregationMode: PER_BUCKET lub PER_LINE.',
    '- seller: zawsze faktyczny sprzedawca/wystawca dokumentu (NIGDY nabywca ani nazwa budowy).',
    '- ksefNumber: numer KSeF, jeśli jest na dokumencie.',
    '- relatedWzNumbers: lista WSZYSTKICH numerów powiązanych dokumentów WZ/WZT z sekcji „Lista dokumentów WZ” lub uwag.',
    '- paymentMethod, paymentDueDate (YYYY-MM-DD), bankAccount: jeśli obecne na dokumencie.',
    '- siteHintText: jeśli w dokumencie podano nazwę budowy / obiektu / adres dostawy / komentarz wskazujący budowę, wpisz ten krótki fragment.',
    '- lineItems: przenieś WSZYSTKIE wiersze z tabeli pozycji (zachowaj dokładne liczby, ilości, jednostki, rabaty, ceny i wartości).',
    `Nazwa pliku: ${params.fileName}`,
    buildTemplateGuidancePrompt(params.matchedTemplate),
    params.mathFeedbackReport ? buildMathFeedbackPrompt(params.mathFeedbackReport) : '',
    '',
    '=== TREŚĆ Z DOCLING (MARKDOWN) ===',
    truncatedMd,
  ]
    .filter(Boolean)
    .join('\n');

  let lastError: unknown = null;

  for (const model of params.modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: DOCLING_MAPPER_SCHEMA,
          temperature: 0,
        },
      });
      const text = response.text?.trim() || '';
      if (!text) throw new Error('Pusta odpowiedź mappera JSON.');
      const parsed = JSON.parse(text) as MappedDoclingPayload;
      return { payload: parsed, modelUsed: model };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Nie udało się zmapować wyniku Docling do struktury PESAM.');
}

function normalizeDoclingDocument(
  raw: MappedDoclingPayload,
  fallbackFileName: string,
  matchedTemplate: ContractorTemplate | null
): ExtractedFinancialDocument {
  const rawType = String(
    raw.documentType || matchedTemplate?.documentType || 'FAKTURA_VAT'
  ).toUpperCase() as DocumentType;
  const documentType: DocumentType = VALID_DOC_TYPES.includes(rawType) ? rawType : 'FAKTURA_VAT';
  const mathMode: MathMode =
    raw.mathMode === 'BRUTTO_DRIVEN'
      ? 'BRUTTO_DRIVEN'
      : raw.mathMode === 'NETTO_DRIVEN'
        ? 'NETTO_DRIVEN'
        : matchedTemplate?.mathMode || 'NETTO_DRIVEN';
  const vatAggregationMode: VatAggregationMode =
    raw.vatAggregationMode === 'PER_LINE'
      ? 'PER_LINE'
      : raw.vatAggregationMode === 'PER_BUCKET'
        ? 'PER_BUCKET'
        : matchedTemplate?.vatAggregationMode || 'PER_BUCKET';

  const lineItems: FinancialLineItem[] = (Array.isArray(raw.lineItems) ? raw.lineItems : []).map(
    (item, idx) => {
      const vatParsed = parseVatRate(item.vatRateLabel || '23%');
      const quantity = toOptionalNum(item.quantity) ?? 0;
      const unitNetPrice = toOptionalNum(item.unitNetPrice);
      const unitGrossPrice = toOptionalNum(item.unitGrossPrice);
      const discountPercent = toOptionalNum(item.discountPercent);
      const netValue = toOptionalNum(item.netValue);
      const vatValue = toOptionalNum(item.vatValue);
      const grossValue = toOptionalNum(item.grossValue);

      return {
        lineNo:
          Number.isFinite(Number(item.lineNo)) && Number(item.lineNo) > 0
            ? Number(item.lineNo)
            : idx + 1,
        productName: String(item.productName || '').trim() || `Pozycja ${idx + 1}`,
        ...(item.codePkwiu ? { codePkwiu: String(item.codePkwiu).trim() } : {}),
        quantity,
        unit: String(item.unit || 'szt.').trim() || 'szt.',
        vatRateLabel: vatParsed.label,
        vatRateDecimal: vatParsed.decimal,
        ...(unitNetPrice !== undefined ? { unitNetPrice } : {}),
        ...(unitGrossPrice !== undefined ? { unitGrossPrice } : {}),
        ...(discountPercent !== undefined ? { discountPercent } : {}),
        ...(netValue !== undefined ? { netValue } : {}),
        ...(vatValue !== undefined ? { vatValue } : {}),
        ...(grossValue !== undefined ? { grossValue } : {}),
      };
    }
  );

  const vatBuckets: VatBucketSummary[] = (
    Array.isArray(raw.summary?.vatBuckets) ? raw.summary.vatBuckets : []
  ).map((b) => {
    const vatParsed = parseVatRate(b.vatRateLabel || '23%');
    return {
      vatRateLabel: vatParsed.label,
      vatRateDecimal: vatParsed.decimal,
      netTotal: toOptionalNum(b.netTotal) ?? 0,
      vatTotal: toOptionalNum(b.vatTotal) ?? 0,
      grossTotal: toOptionalNum(b.grossTotal) ?? 0,
    };
  });

  const matchedPrintedHeaders =
    matchedTemplate?.columns
      ?.filter((c) => c.columnSource !== 'VIRTUAL')
      .map((c) => c.sourceHeader)
      .filter(Boolean) ?? [];

  const rawHeaders =
    matchedPrintedHeaders.length > 0
      ? matchedPrintedHeaders
      : Array.isArray(raw.rawHeaders) && raw.rawHeaders.length > 0
        ? raw.rawHeaders
            .flatMap((h) => {
              const clean = String(h).trim();
              if (/^vat\s+warto[śs][ćc]\s+netto$/i.test(clean)) {
                return ['VAT', 'Wartość netto'];
              }
              return clean ? [clean] : [];
            })
        : ['Lp.', 'Nazwa towaru/usługi', 'Ilość', 'J.m.', 'VAT', 'Cena netto', 'Wartość netto'];

  const wzList = Array.isArray(raw.relatedWzNumbers)
    ? raw.relatedWzNumbers.map((w) => String(w).trim()).filter(Boolean)
    : [];
  const customMetadata: Record<string, string | number | boolean | null> = {
    ocrEngine: 'docling',
    ...(raw.ksefNumber?.trim() ? { numerKsef: raw.ksefNumber.trim() } : {}),
    ...(wzList.length > 0 ? { powiazaneWz: wzList.join(', ') } : {}),
    ...(raw.paymentMethod?.trim() ? { formaPlatnosci: raw.paymentMethod.trim() } : {}),
    ...(raw.paymentDueDate?.trim() ? { terminPlatnosci: raw.paymentDueDate.trim() } : {}),
    ...(raw.bankAccount?.trim() ? { numerKonta: raw.bankAccount.trim() } : {}),
  };

  return {
    documentType,
    documentNumber: String(raw.documentNumber || '').trim() || fallbackFileName,
    issueDate: String(raw.issueDate || '').trim() || new Date().toISOString().slice(0, 10),
    ...(raw.deliveryDate ? { deliveryDate: String(raw.deliveryDate).trim() } : {}),
    currency: String(raw.currency || 'PLN').trim().toUpperCase() || 'PLN',
    seller: {
      name:
        String(raw.seller?.name || '').trim() ||
        matchedTemplate?.contractorName ||
        'Nieznany sprzedawca',
      nip: normalizeNip(String(raw.seller?.nip || matchedTemplate?.contractorNip || '')),
      address: String(raw.seller?.address || '').trim(),
    },
    buyer: {
      name: String(raw.buyer?.name || '').trim(),
      nip: normalizeNip(String(raw.buyer?.nip || '')),
      address: String(raw.buyer?.address || '').trim(),
    },
    mathMode,
    vatAggregationMode,
    rawHeaders,
    lineItems,
    summary: {
      ...(toOptionalNum(raw.summary?.totalNet) !== undefined
        ? { totalNet: toOptionalNum(raw.summary?.totalNet) }
        : {}),
      ...(toOptionalNum(raw.summary?.totalVat) !== undefined
        ? { totalVat: toOptionalNum(raw.summary?.totalVat) }
        : {}),
      ...(toOptionalNum(raw.summary?.totalGross) !== undefined
        ? { totalGross: toOptionalNum(raw.summary?.totalGross) }
        : {}),
      vatBuckets,
    },
    customMetadata,
  };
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
      clues.push({ text, label: `Docling: ${label}` });
    }
  }
  return clues;
}

function attachCategoriesAndSite(params: {
  doc: ExtractedFinancialDocument;
  siteHintText?: string;
  markdown?: string;
  constructionSites: ConstructionSite[];
  preselectedSiteId?: string;
  productCategoryMemory: ProductCategoryMemoryEntry[];
}): ExtractedFinancialDocument {
  const nextDoc: ExtractedFinancialDocument = {
    ...params.doc,
    lineItems: params.doc.lineItems.map((item) => {
      const fromMemory = findInProductCategoryMemory(
        {
          supplierNip: params.doc.seller.nip,
          code: item.codePkwiu,
          productName: item.productName,
        },
        params.productCategoryMemory
      );
      if (fromMemory) return { ...item, categoryAssignment: fromMemory };
      const deterministic = tryDeterministicConstructionCategory(item.productName);
      if (deterministic) return { ...item, categoryAssignment: deterministic };
      return { ...item, categoryAssignment: createFallbackReviewAssignment() };
    }),
  };

  if (params.preselectedSiteId) {
    const preSite =
      params.constructionSites.find((s) => s.id === params.preselectedSiteId) ?? null;
    if (preSite) {
      nextDoc.siteMatch = {
        rawText: preSite.name,
        sourceLabel: 'Wybrano przed wgraniem',
        matchedSiteId: preSite.id,
        matchedSiteName: preSite.name,
        matchedVia: 'EXACT_NAME',
        status: 'CONFIRMED',
      };
    }
  } else if (params.constructionSites.length > 0) {
    const candidates: Array<{ text: string; label: string }> = [];
    if (params.siteHintText?.trim()) {
      candidates.push({
        text: params.siteHintText.trim(),
        label: 'Docling: wskazówka w dokumencie',
      });
    }
    if (params.markdown) {
      for (const clue of extractSiteCluesFromMarkdown(params.markdown)) {
        if (!candidates.some((c) => c.text.toLowerCase() === clue.text.toLowerCase())) {
          candidates.push(clue);
        }
      }
    }

    // 1. Najpierw szukaj dokładnego dopasowania nazwy lub aliasu
    for (const c of candidates) {
      const exact = findExactSiteMatch(c.text, params.constructionSites);
      if (exact) {
        nextDoc.siteMatch = {
          rawText: c.text.slice(0, 120),
          sourceLabel: c.label,
          matchedSiteId: exact.site.id,
          matchedSiteName: exact.site.name,
          matchedVia: exact.matchedVia,
          similarityScore: 1,
          status: 'AUTO_MATCHED',
        };
        break;
      }
    }

    // 2. Jeśli brak dokładnego — szukaj częściowego dopasowania słów (np. "ryglice" -> "SIM RYGLICE")
    if (!nextDoc.siteMatch) {
      let best: {
        site: ConstructionSite;
        score: number;
        text: string;
        label: string;
      } | null = null;
      for (const c of candidates) {
        for (const site of params.constructionSites) {
          const score = computeTokenContainmentFloor(c.text, site);
          if (score >= 0.6 && (!best || score > best.score)) {
            best = { site, score, text: c.text, label: c.label };
          }
        }
      }
      if (best) {
        nextDoc.siteMatch = {
          rawText: best.text.slice(0, 120),
          sourceLabel: best.label,
          matchedSiteId: best.site.id,
          matchedSiteName: best.site.name,
          matchedVia: 'EMBEDDING',
          similarityScore: best.score,
          status: 'NEEDS_CONFIRMATION',
        };
      }
    }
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
    throw new Error('Brak pliku dokumentu do analizy w trybie Docling.');
  }
  const cleanBase64 = rawBase64.includes('base64,') ? rawBase64.split('base64,')[1] : rawBase64;
  const ext = guessFileExtension(input.mimeType);
  const safeFileName = input.fileName?.trim() || `dokument.${ext}`;

  emitProgress({
    nodeId: 'incoming_doc',
    status: 'done',
    detail: `Załadowano dokument (${input.mimeType || ext}) · tryb Docling`,
    durationMs: Math.max(1, Date.now() - startAll),
  });

  // 1. Routing silnika ekstrakcji:
  //    - obrazy (.png/.jpg/.jpeg/...) -> Google Document AI OCR (pesam-ocr)
  //    - dokumenty (.pdf/.docx/.xlsx/...) -> Google Document AI Layout Parser (pesam-layout), jeśli skonfigurowany
  //    - fallback -> Docling Serve
  const useDocumentAiOcr = isImageForDocumentAi(safeFileName, input.mimeType);
  const useDocumentAiLayout =
    !useDocumentAiOcr &&
    Boolean(process.env.GCP_LAYOUT_PROCESSOR_ID?.trim()) &&
    isDocumentForLayoutParser(safeFileName, input.mimeType);
  const useDocumentAi = useDocumentAiOcr || useDocumentAiLayout;
  const ocrEngineLabel = useDocumentAiLayout
    ? 'google-document-ai-layout'
    : useDocumentAiOcr
      ? 'google-document-ai-ocr'
      : 'docling-serve';
  const doclingStart = Date.now();
  emitProgress({
    nodeId: 'module0_router',
    status: 'active',
    detail: useDocumentAiLayout
      ? 'Google Document AI (Layout Parser): parsowanie PDF/dokumentu i struktur tabel...'
      : useDocumentAiOcr
        ? 'Google Document AI (OCR): szybki odczyt obrazu i tabel...'
        : 'Docling: parsowanie PDF/skanu, OCR i odczyt struktur tabel...',
    engine: ocrEngineLabel,
  });

  const doclingRes = useDocumentAi
    ? await callGoogleDocumentAi({
        base64: cleanBase64,
        mimeType: resolveDocumentAiMimeType(safeFileName, input.mimeType),
        fileName: safeFileName,
        mode: useDocumentAiLayout ? 'layout' : 'ocr',
      })
    : await callDoclingServe({
        base64: cleanBase64,
        fileName: safeFileName,
      });
  const doclingMs = Math.max(1, Date.now() - doclingStart);

  // 2. Wstępne dopasowanie istniejącego szablonu kontrahenta z Markdownu (kontekstowa ocena czy to umowa odbywa się w modelu AI w kroku 3)
  const preMatchedTemplate = findMatchingTemplateFromMarkdown(
    doclingRes.markdown,
    input.knownTemplates
  );
  const useFastTemplatePath = Boolean(preMatchedTemplate) && strategy === 'economical';
  const HEAVY_MODEL = 'gemini-4-hydrogen';
  const FAST_MODEL = 'gemini-3.5-flash';
  const initialModels = useFastTemplatePath
    ? [FAST_MODEL, AI_MODELS.VISION_FALLBACK]
    : [HEAVY_MODEL, FAST_MODEL, AI_MODELS.VISION_FALLBACK];

  trace.push({
    stepNo: trace.length + 1,
    skillName: useDocumentAiLayout
      ? 'Google Document AI (Layout Parser) + Router szablonów'
      : useDocumentAiOcr
        ? 'Google Document AI (OCR obrazu) + Router szablonów'
        : 'Docling Serve (OCR + ekstrakcja tabel) + Router szablonów',
    toolName: useDocumentAi ? 'documentai_process_document' : 'docling_convert_source',
    modelUsed: ocrEngineLabel,
    durationMs: doclingMs,
    inputSummary: `${safeFileName} (${Math.round((cleanBase64.length * 3) / 4 / 1024)} KB)`,
    outputSummary: `Markdown: ${doclingRes.markdown.length} znaków · ${doclingRes.tableCount} tabel(e) · ${
      preMatchedTemplate
        ? `Znaleziono schemat: ${preMatchedTemplate.contractorName} (${preMatchedTemplate.documentType}) → FAST_PATH (3.5-flash)`
        : 'Nowy kontrahent / tryb precyzyjny → budowa schematu (gemini-4-hydrogen)'
    }`,
    status: 'success',
  });

  emitProgress({
    nodeId: 'module0_router',
    status: 'done',
    detail: preMatchedTemplate
      ? `${useDocumentAiLayout ? 'Document AI Layout' : useDocumentAiOcr ? 'Document AI OCR' : 'Docling'} + znany schemat (${preMatchedTemplate.contractorName}) → szybki odczyt 3.5-flash`
      : `${useDocumentAiLayout ? 'Document AI Layout' : useDocumentAiOcr ? 'Document AI OCR' : 'Docling'} odczytał ${doclingRes.tableCount} tabel(e) → budowa schematu (gemini-4-hydrogen)`,
    engine: ocrEngineLabel,
    branchTaken: useFastTemplatePath ? 'fast_path' : 'module1_heavy',
    durationMs: doclingMs,
  });

  // 3. Mapowanie Markdown -> ExtractedFinancialDocument (z regułami szablonu jeśli znany)
  const mapStart = Date.now();
  const mapperNodeId = useFastTemplatePath ? 'fast_path_flash' : 'module1_heavy';
  emitProgress({
    nodeId: mapperNodeId,
    status: 'active',
    detail: useFastTemplatePath
      ? `Szybkie mapowanie Markdownu Doclinga wg schematu ${preMatchedTemplate?.contractorName}...`
      : 'Pełne mapowanie Markdownu Doclinga i budowa schematu kontrahenta...',
    engine: initialModels[0],
  });

  const firstMap = await mapDoclingMarkdownToPesamJson({
    markdown: doclingRes.markdown,
    fileName: safeFileName,
    modelsToTry: initialModels,
    matchedTemplate: preMatchedTemplate,
  });

  // Kontekstowe przekazanie umowy/aneksu/protokołu do Specjalisty ds. Umów (identycznie jak w starym systemie)
  if (firstMap.payload.isContractOrProtocol === true) {
    const reason =
      firstMap.payload.contractOrProtocolReason?.trim() ||
      firstMap.payload.documentNumber?.trim() ||
      safeFileName;
    const mapDuration = Math.max(1, Date.now() - mapStart);
    trace.push({
      stepNo: trace.length + 1,
      skillName: 'Klasyfikacja kontekstowa AI → dokument umowny/protokół',
      toolName: 'map_docling_markdown_to_pesam',
      modelUsed: firstMap.modelUsed,
      durationMs: mapDuration,
      inputSummary: `Kontekstowa analiza całego dokumentu (${doclingRes.markdown.length} znaków)`,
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
  let normalizedDoc = normalizeDoclingDocument(payload, safeFileName, preMatchedTemplate);
  const mapMs = Math.max(1, Date.now() - mapStart);

  // Dokładne dopasowanie szablonu już po zmapowaniu NIP + typu dokumentu
  const sellerNip = normalizeNip(normalizedDoc.seller.nip);
  const matchedTemplate =
    preMatchedTemplate ??
    input.knownTemplates.find(
      (t) =>
        normalizeNip(t.contractorNip) === sellerNip &&
        t.documentType === normalizedDoc.documentType
    ) ??
    null;

  let routingPath: RoutingPath = useFastTemplatePath ? 'FAST_PATH' : 'FIRST_SCAN_HEAVY';
  let circuitBreakerEscalated = false;

  trace.push({
    stepNo: trace.length + 1,
    skillName: useFastTemplatePath
      ? 'FAST_PATH: Mapper JSON (3.5-flash + schemat kontrahenta)'
      : 'FIRST_SCAN: Mapper JSON + budowa schematu (gemini-4-hydrogen)',
    toolName: 'map_docling_markdown_to_pesam',
    modelUsed,
    durationMs: mapMs,
    inputSummary: `Markdown z Docling (${doclingRes.markdown.length} znaków)${matchedTemplate ? ` + szablon ${matchedTemplate.id}` : ''}`,
    outputSummary: `${normalizedDoc.documentType} ${normalizedDoc.documentNumber} · ${normalizedDoc.lineItems.length} poz. · Sprzedawca: ${normalizedDoc.seller.name}`,
    status: 'success',
  });

  emitProgress({
    nodeId: mapperNodeId,
    status: 'done',
    detail: `Zmapowano ${normalizedDoc.lineItems.length} pozycji z wyniku Docling`,
    engine: modelUsed,
    durationMs: mapMs,
  });

  // 4. Weryfikacja matematyczna (ten sam big.js co w starym systemie) + auto-eskalacja przy błędzie
  const mathStart = Date.now();
  let finalMathReport = verifyDocumentMath(normalizedDoc, matchedTemplate);

  if (!finalMathReport.isVerified && modelUsed !== HEAVY_MODEL) {
    const repairStart = Date.now();
    emitProgress({
      nodeId: 'module1_heavy',
      status: 'active',
      detail: 'Circuit Breaker: rozbieżność matematyczna po 3.5-flash — poprawa modelem gemini-4-hydrogen...',
      engine: HEAVY_MODEL,
      circuitBreakerEscalated: true,
    });

    try {
      const retryMap = await mapDoclingMarkdownToPesamJson({
        markdown: doclingRes.markdown,
        fileName: safeFileName,
        modelsToTry: [HEAVY_MODEL, FAST_MODEL],
        matchedTemplate,
        mathFeedbackReport: finalMathReport,
      });
      const candidateDoc = normalizeDoclingDocument(
        retryMap.payload,
        safeFileName,
        matchedTemplate
      );
      const candidateMath = verifyDocumentMath(candidateDoc, matchedTemplate);
      if (candidateMath.isVerified || candidateMath.confidenceScore >= finalMathReport.confidenceScore) {
        payload = retryMap.payload;
        normalizedDoc = candidateDoc;
        finalMathReport = candidateMath;
        modelUsed = retryMap.modelUsed;
        routingPath = 'ESCALATED_AFTER_CIRCUIT_BREAKER';
        circuitBreakerEscalated = true;
      }

      trace.push({
        stepNo: trace.length + 1,
        skillName: 'Circuit Breaker: Korekta matematyczna na wyniku Docling (gemini-4-hydrogen)',
        toolName: 'docling_circuit_breaker_repair',
        modelUsed: retryMap.modelUsed,
        durationMs: Math.max(1, Date.now() - repairStart),
        inputSummary: `Poprawa po błędzie matematycznym (${finalMathReport.documentStatus})`,
        outputSummary: `${finalMathReport.documentStatus} · Netto: ${finalMathReport.computedTotalNet.toFixed(2)} · Brutto: ${finalMathReport.computedTotalGross.toFixed(2)}`,
        status: finalMathReport.isVerified ? 'success' : 'warning',
      });
    } catch (repairErr) {
      trace.push({
        stepNo: trace.length + 1,
        skillName: 'Circuit Breaker: Korekta matematyczna (gemini-4-hydrogen)',
        toolName: 'docling_circuit_breaker_repair',
        modelUsed: HEAVY_MODEL,
        durationMs: Math.max(1, Date.now() - repairStart),
        inputSummary: 'Próba auto-poprawy rozbieżności',
        outputSummary: `Nie udało się poprawić: ${repairErr instanceof Error ? repairErr.message : String(repairErr)}`,
        status: 'warning',
      });
    }
  }

  // Kategoryzacja i dopasowanie budowy na finalnym dokumencie
  const sites = Array.isArray(input.constructionSites) ? input.constructionSites : [];
  const memory = Array.isArray(input.productCategoryMemory) ? input.productCategoryMemory : [];
  normalizedDoc = attachCategoriesAndSite({
    doc: normalizedDoc,
    siteHintText: payload.siteHintText,
    markdown: doclingRes.markdown,
    constructionSites: sites,
    preselectedSiteId: input.preselectedSiteId,
    productCategoryMemory: memory,
  });

  const generatedTemplate = synthesizeContractorTemplate(
    normalizedDoc,
    matchedTemplate,
    finalMathReport
  );

  // Deterministyczna materializacja kolumn wirtualnych (Cena brutto fx, Kwota VAT fx, Wart. brutto fx)
  normalizedDoc = {
    ...materializeVirtualLineFields(normalizedDoc, generatedTemplate),
    doclingMarkdown: doclingRes.markdown.slice(0, 120_000),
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
  const modelStrategyLabel = `Docling (${routingPath === 'FAST_PATH' ? 'FAST' : '4-hydrogen'}) + ${modelUsed}`;
  const matchedSiteObj: ConstructionSite | null =
    normalizedDoc.siteMatch?.matchedSiteId
      ? sites.find((s) => s.id === normalizedDoc.siteMatch?.matchedSiteId) ?? null
      : null;

  const routerDiagnostics = {
    nipMatched: Boolean(matchedTemplate),
    matchedNip: sellerNip || null,
    supplierSource: sellerNip ? ('NIP_EXACT' as const) : ('UNMATCHED' as const),
    docTypeStatus: matchedTemplate ? ('MATCHED' as const) : ('UNMATCHED' as const),
    headerFingerprintMatched: Boolean(matchedTemplate),
    ...(matchedTemplate ? {} : { driftReason: 'Nowy kontrahent w trybie Docling' }),
  };

  const incomingDocumentRecord = buildIncomingDocumentRecord({
    document: normalizedDoc,
    mathReport: finalMathReport,
    template: generatedTemplate,
    routingPath,
    modelStrategy: modelStrategyLabel,
    routerDiagnostics,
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
    detail: `Docling: zapisano ${incomingDocumentRecord.tabelaPozycji.length} poz. (${routingPath}) w standardowym formacie PESAM`,
    engine: 'docling-serve',
    branchTaken: routingPath === 'FAST_PATH' ? 'fast_path' : 'module1_heavy',
    circuitBreakerEscalated,
    durationMs: Math.max(1, Date.now() - mod2Start),
  });

  return {
    document: normalizedDoc,
    mathReport: finalMathReport,
    generatedTemplate,
    matchedExistingTemplateId: matchedTemplate?.id ?? null,
    trace,
    modelStrategy: modelStrategyLabel,
    totalDurationMs: Date.now() - startAll,
    routingPath,
    routerDiagnostics,
    incomingDocumentRecord,
  };
}
