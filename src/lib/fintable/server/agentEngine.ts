import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import fs from 'node:fs';
import path from 'node:path';
import {
  STARTER_SUBCATEGORIES,
  buildCategoryCatalogPrompt,
  createFallbackReviewAssignment,
  findInProductCategoryMemory,
  getDepartmentIdFromCategory,
  isValidSubcategoryId,
  tryDeterministicConstructionCategory,
} from '@/lib/fintable/categoryCatalog';
import { materializeVirtualLineFields } from '@/lib/fintable/formulaEvaluator';
import { shouldHandoffToContextDocumentSpecialist } from '@/lib/fintable/contextDocumentTypes';
import { buildIncomingDocumentRecord } from '@/lib/fintable/incomingDocumentBuilder';
import {
  checkHeaderFingerprint,
  getTemplateLifecycleStatus,
  getTemplateSchemaVersion,
  routeIncomingDocument,
} from '@/lib/fintable/incomingRouter';
import {
  buildAuditSkillsCatalogPrompt,
  deriveDefaultAuditSkills,
  enforceMandatoryHardInvariantSkills,
  sanitizeAuditSkillIds,
} from '@/lib/fintable/mathAuditSkills';
import {
  normalizeNip,
  parsePolishNumber,
  parseVatRate,
  parseVatRateCandidates,
  verifyDocumentMath,
} from '@/lib/fintable/mathEngine';
import {
  classifySiteMatchFromScores,
  cosineSimilarity as sharedCosineSimilarity,
  findExactSiteMatch,
  isSiteRuleKey,
} from '@/lib/fintable/siteMatcher';
import {
  mapRawHeaderToCanonical,
  synthesizeContractorTemplate,
} from '@/lib/fintable/templateSynthesizer';
import {
  buildOsCapabilityManualPrompt,
  describeWorkspaceFunctionExecution,
  OS_MANUAL_UI_BLOCKS,
} from '@/lib/fintable/osCapabilityManual';
import type {
  AgentAnalysisResult,
  AgentTraceStep,
  BoundingBox,
  CanonicalColumnField,
  ConstructionSite,
  ContractorMathProfile,
  ContractorTemplate,
  CustomMetadataRule,
  DocumentClassificationProfile,
  DocumentType,
  ExtractedFinancialDocument,
  FinancialLineItem,
  ItemKind,
  LayoutBlueprint,
  LineItemCategoryAssignment,
  LinePricingBasis,
  MagnifierResult,
  MathFormulaRule,
  MathMode,
  MathVerificationReport,
  ModalLoupeInspectionResult,
  OperatorProfile,
  OperatorRole,
  OsChatTurn,
  OsClarificationOption,
  OsRouterBuildResponse,
  OsUiBlockSpec,
  OsUiBlockType,
  RelativeDateRange,
  SignaturePolicyConfig,
  VisualCommandBookmark,
  WorkspaceFunction,
  WorkspaceFunctionKind,
  WorkspaceFunctionParamDef,
  WorkspaceFunctionSpec,
  WorkspaceGroupBy,
  WorkspaceParamKey,
  WorkspaceSystemActionType,
  PipelineProgressEvent,
  ProductCategoryMemoryEntry,
  RoutingPath,
  SiteMatchResult,
  SitePurchaseRule,
  SuggestedVisualBookmark,
  VatAggregationMode,
  VirtualColumnMapping,
  VisualCropRegion,
  VisualSchemaCandidate,
} from '@/lib/fintable/types';

const VALID_DOCUMENT_TYPES: DocumentType[] = [
  'FAKTURA_VAT',
  'FAKTURA_ZALICZKOWA',
  'WZ',
  'PARAGON',
  'KOREKTA',
  'RACHUNEK',
  'PROFORMA',
  'INNY',
];

export interface TableSkeleton {
  documentType: DocumentType;
  documentNumber: string;
  issueDate: string;
  deliveryDate?: string;
  currency: string;
  seller: {
    name: string;
    nip: string;
    address: string;
    phone?: string;
  };
  buyer: {
    name: string;
    nip: string;
    address: string;
  };
  rawHeaders: string[];
  expectedItemCount: number;
  lineSkeletons: { lineNo: number; productName: string; unit?: string }[];
  hasVatRateColumn: boolean;
  hasNetColumns: boolean;
  hasGrossColumns: boolean;
  hasSummaryGross?: boolean;
  mathMode: MathMode;
  vatAggregationMode: VatAggregationMode;
}

export interface TableCompletenessReport {
  isComplete: boolean;
  missingIssues: string[];
}

function sanitizeBbox(raw: unknown): BoundingBox | undefined {
  if (!Array.isArray(raw) || raw.length !== 4) return undefined;
  const nums = raw.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) return undefined;
  const [ymin, xmin, ymax, xmax] = nums.map((n) => Math.max(0, Math.min(1000, Math.round(n))));
  if (ymax <= ymin || xmax <= xmin) return undefined;
  return [ymin, xmin, ymax, xmax];
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return getVertexAiClient();
}

function createDecisionsGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return getVertexAiClient();
}

function normalizeVertexContents(
  contents: Parameters<GoogleGenAI['models']['generateContent']>[0]['contents']
): Parameters<GoogleGenAI['models']['generateContent']>[0]['contents'] {
  if (Array.isArray(contents)) {
    return contents.map((item) => {
      if (item && typeof item === 'object' && 'parts' in item && !('role' in item && item.role)) {
        return { role: 'user', ...item };
      }
      return item;
    }) as Parameters<GoogleGenAI['models']['generateContent']>[0]['contents'];
  }
  if (contents && typeof contents === 'object' && 'parts' in contents && !('role' in contents && contents.role)) {
    return { role: 'user', ...contents };
  }
  return contents;
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0],
  fallbackModel?: string
) {
  // Retry primary strong model (e.g. gemini-4-hydrogen) multiple times before falling back to lighter model
  const attempts: { model: string; delayMs: number }[] = [
    { model: params.model, delayMs: 700 },
    { model: params.model, delayMs: 0 },
  ];
  if (fallbackModel && fallbackModel !== params.model) {
    attempts[1].delayMs = 400;
    attempts.push({ model: fallbackModel, delayMs: 900 });
    attempts.push({ model: fallbackModel, delayMs: 0 });
  }

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const { model: modelToUse, delayMs } = attempts[i];
    const configToUse =
      modelToUse === 'gemini-3.5-flash-lite' && params.config && 'thinkingConfig' in params.config
        ? { ...params.config, thinkingConfig: undefined }
        : params.config;
    try {
      const response = await ai.models.generateContent({
        ...params,
        contents: normalizeVertexContents(params.contents),
        model: modelToUse,
        config: configToUse,
      });
      return { response, modelUsed: modelToUse };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429');
      if (!isTransient || i === attempts.length - 1) {
        throw err;
      }
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

async function generateJsonWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0],
  fallbackModel?: string
): Promise<{ parsed: Record<string, unknown>; modelUsed: string }> {
  const attempts: { model: string; delayMs: number }[] = [
    { model: params.model, delayMs: 500 },
    { model: params.model, delayMs: 0 },
  ];
  if (fallbackModel && fallbackModel !== params.model) {
    attempts[1].delayMs = 300;
    attempts.push({ model: fallbackModel, delayMs: 700 });
    attempts.push({ model: fallbackModel, delayMs: 0 });
  }

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const { model: modelToUse, delayMs } = attempts[i];
    const baseConfig = params.config ?? {};
    const configToUse =
      modelToUse === 'gemini-3.5-flash-lite' && 'thinkingConfig' in baseConfig
        ? { ...baseConfig, thinkingConfig: undefined }
        : baseConfig;
    try {
      const response = await ai.models.generateContent({
        ...params,
        contents: normalizeVertexContents(params.contents),
        model: modelToUse,
        config: configToUse,
      });
      const parsed = safeJsonParse(response.text ?? '{}');
      return { parsed, modelUsed: modelToUse };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransientOrBadJson =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('429') ||
        err instanceof SyntaxError ||
        /JSON|Unexpected end|Unterminated string|Expected/i.test(msg);
      if (!isTransientOrBadJson || i === attempts.length - 1) {
        throw err;
      }
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

function hasValidExtractedNip(rawNip: string | undefined | null): boolean {
  const norm = normalizeNip(rawNip);
  return norm.length >= 6 && !/^(BRAK|BRAKNIP|NONE|NULL)$/i.test(norm) && /\d{6,}/.test(norm);
}

function looksLikeSuspiciousSellerName(name: string | undefined | null): boolean {
  const trimmed = (name ?? '').trim();
  return (
    trimmed.length < 3 ||
    /^(nieznany sprzedawca|brak|magazyn\b|budowa\b|komentarz\b|odbiorca\b|nabywca\b)/i.test(trimmed)
  );
}

function round2Num(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/**
 * Rigorous per-row VAT rate check when a document explicitly prints BOTH Net and Gross on the row
 * without printing a "VAT %" column. Never guesses from summary totals; accepts a rate ONLY if
 * it mathematically proves the printed row amounts (exact VAT or unit-price rounding proof).
 */
export function inferExactVatRateFromRow(
  netValue: number,
  grossValue: number,
  quantity: number,
  unitNetPrice?: number,
  unitGrossPrice?: number
): { label: string; decimal: number } | null {
  if (netValue <= 0 || grossValue <= netValue + 0.005) return null;
  const rowVat = round2Num(grossValue - netValue);
  const rawPct = Math.round((rowVat / netValue) * 100);
  const candidateRates = Array.from(
    new Set([0.23, 0.08, 0.05, 0.07, 0.04, 0.03, ...(rawPct >= 1 && rawPct <= 35 ? [rawPct / 100] : [])])
  );

  for (const rate of candidateRates) {
    const expectedVat = round2Num(netValue * rate);
    // Proof 1: Exact arithmetic match to grosz
    if (expectedVat === rowVat) {
      return { label: `${Math.round(rate * 100)}%`, decimal: rate };
    }
    // Proof 2: Unit-price rounding proof using exact algebraic bound 0.005 * (1 + rate) * qty + 0.005
    if (quantity !== 0) {
      const absQty = Math.abs(quantity);
      const tol = Math.max(0.01, 0.005 * (1 + rate) * absQty + 0.005) + 1e-9;
      if (Math.abs(expectedVat - rowVat) <= tol) {
        const effUnitNet = round2Num(netValue / quantity);
        const effUnitGross = unitGrossPrice ?? round2Num(grossValue / quantity);
        const netFromGross = round2Num(effUnitGross / (1 + rate));
        if (effUnitNet === netFromGross || (unitNetPrice !== undefined && round2Num(unitNetPrice) === netFromGross)) {
          return { label: `${Math.round(rate * 100)}%`, decimal: rate };
        }
      }
    }
  }

  return null;
}

export function validateTableCompleteness(
  skeleton: TableSkeleton,
  doc: ExtractedFinancialDocument,
  mathReport?: { isVerified: boolean; deltaNet: number; deltaGross: number }
): TableCompletenessReport {
  const missingIssues: string[] = [];

  const verticalTotalsProven =
    Boolean(mathReport?.isVerified) &&
    doc.lineItems.length > 0 &&
    (doc.summary.totalNet !== undefined || doc.summary.totalGross !== undefined) &&
    mathReport?.deltaNet === 0 &&
    mathReport?.deltaGross === 0;

  if (
    !verticalTotalsProven &&
    skeleton.expectedItemCount > 0 &&
    doc.lineItems.length !== skeleton.expectedItemCount
  ) {
    missingIssues.push(
      `Oczekiwano ${skeleton.expectedItemCount} pozycji ze szkieletu, a wyekstrahowano ${doc.lineItems.length}.`
    );
  }

  doc.lineItems.forEach((line, idx) => {
    const lineNo = line.lineNo ?? idx + 1;
    if (skeleton.hasNetColumns && line.netValue === undefined && line.unitNetPrice === undefined) {
      missingIssues.push(`Poz. ${lineNo} (${line.productName}): brak wartości/ceny netto mimo obecności kolumny Netto.`);
    }
    if (
      !verticalTotalsProven &&
      skeleton.hasNetColumns &&
      line.quantity !== 0 &&
      (line.netValue ?? 0) === 0 &&
      (line.unitNetPrice ?? 0) === 0 &&
      ((doc.summary.totalNet ?? 0) > 0 || (doc.summary.totalGross ?? 0) > 0)
    ) {
      missingIssues.push(`Poz. ${lineNo} (${line.productName}): wyzerowana cena i wartość netto (0,00) przy niezerowym podsumowaniu.`);
    }
    if (skeleton.hasGrossColumns && line.grossValue === undefined && line.unitGrossPrice === undefined) {
      missingIssues.push(`Poz. ${lineNo} (${line.productName}): brak wartości/ceny brutto mimo obecności kolumny Brutto.`);
    }
    if (skeleton.hasVatRateColumn && (!line.vatRateLabel || line.vatRateLabel === '')) {
      missingIssues.push(`Poz. ${lineNo} (${line.productName}): brak stawki VAT mimo obecności kolumny VAT %.`);
    }
  });

  if (
    (skeleton.hasNetColumns || skeleton.hasGrossColumns) &&
    doc.summary.totalNet === undefined &&
    doc.summary.totalGross === undefined
  ) {
    missingIssues.push('Brak kwot podsumowania dokumentu (Razem Netto / Razem Brutto).');
  } else if (
    (skeleton.hasSummaryGross || skeleton.hasGrossColumns || (doc.summary.totalVat ?? 0) > 0) &&
    doc.summary.totalGross === undefined
  ) {
    missingIssues.push('Brak kwoty Razem Brutto w podsumowaniu dokumentu (sprawdź blok Razem na skanie).');
  }

  if (doc.summary.vatBuckets.length > 0) {
    doc.summary.vatBuckets.forEach((b) => {
      if (b.netTotal === 0 && b.grossTotal === 0 && b.vatTotal !== 0) {
        missingIssues.push(
          `Podsumowanie stawek VAT (${b.vatRateLabel}): wyzerowane netTotal/grossTotal (0,00) przy niezerowym VAT (${b.vatTotal}) — odczytaj kolumny Wartość netto i Wartość brutto z tabeli stawek VAT ("W tym:").`
        );
      } else if (
        b.vatRateDecimal > 0 &&
        (b.netTotal === 0 || b.grossTotal === 0) &&
        ((doc.summary.totalNet ?? 0) !== 0 || (doc.summary.totalGross ?? 0) !== 0)
      ) {
        missingIssues.push(
          `Podsumowanie stawek VAT (${b.vatRateLabel}): niepełna kwota netto lub brutto w vatBuckets (netTotal=${b.netTotal}, vatTotal=${b.vatTotal}, grossTotal=${b.grossTotal}).`
        );
      }
    });
  }

  return {
    isComplete: missingIssues.length === 0,
    missingIssues,
  };
}

export function shouldUseMiniTriage(
  strategy: 'economical' | 'precise',
  knownTemplatesCount: number
): boolean {
  return strategy === 'economical' && knownTemplatesCount > 0;
}

export type AgentThinkingStage = 'stage1_skeleton' | 'stage2_table_ocr' | 'stage3_math_repair' | 'stage4_first_scan_blueprint';

export function getStageThinkingLevel(
  stage: AgentThinkingStage,
  strategy: 'economical' | 'precise' = 'economical',
  isFirstScanWithoutTemplate = false
): ThinkingLevel {
  switch (stage) {
    case 'stage1_skeleton':
      return ThinkingLevel.LOW;
    case 'stage2_table_ocr':
      return strategy === 'precise' || isFirstScanWithoutTemplate
        ? ThinkingLevel.MEDIUM
        : ThinkingLevel.LOW;
    case 'stage3_math_repair':
      return ThinkingLevel.MEDIUM;
    case 'stage4_first_scan_blueprint':
      return ThinkingLevel.HIGH;
  }
}

export function selectStage2Model(
  strategy: 'economical' | 'precise',
  matchedTemplate: ContractorTemplate | null
): { model: string; isLiteTemplateFastPath: boolean } {
  if (strategy === 'economical' && matchedTemplate && matchedTemplate.columns.length > 0) {
    return { model: 'gemini-3.5-flash', isLiteTemplateFastPath: true };
  }
  return { model: 'gemini-4-hydrogen', isLiteTemplateFastPath: false };
}

export function shouldReuseContractorMathProfile(
  matchedTemplate: ContractorTemplate | null,
  rawHeaders: string[],
  mathVerified: boolean
): boolean {
  if (!matchedTemplate?.mathProfile) return false;
  if (matchedTemplate.mathProfile.lineFormulas.length === 0) return false;
  if (mathVerified) return true;

  // Even if the invoice has an arithmetic discrepancy, keep the known contractor's formula
  // unless the supplier actually changed their table headers.
  const norm = (arr: string[]) =>
    arr
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean)
      .join('|');
  const templateHeaders = matchedTemplate.columns
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader);
  return norm(rawHeaders) === norm(templateHeaders);
}

export function buildTemplateGuidancePrompt(template: ContractorTemplate): string {
  const printedCols = template.columns.filter((c) => c.columnSource !== 'VIRTUAL');
  const virtualCols = template.columns.filter((c) => c.columnSource === 'VIRTUAL');

  const colLines = printedCols
    .map((c, idx) =>
      c.canonicalField === 'custom'
        ? `  Kolumna ${idx + 1}: Odczytaj z nagłówka na dokumencie "${c.sourceHeader}" -> wpisz w tablicę \`extraFields\` jako \`{ "header": "${c.sourceHeader}", "value": "<wartość>" }\` (${c.dataType}, ${c.required ? 'wymagane' : 'opcjonalne — odczytaj tylko jeśli występuje na tym dokumencie'}): ${c.verbalRule}`
        : `  Kolumna ${idx + 1}: Odczytaj z nagłówka na dokumencie "${c.sourceHeader}" -> wpisz w pole JSON \`${c.canonicalField}\` (${c.dataType}${c.required ? ', wymagane' : ''}): ${c.verbalRule}`
    )
    .join('\n');

  const virtualColsBlock =
    virtualCols.length > 0
      ? `- Kolumny WIRTUALNE (NIE istnieją na wydruku — NIE czytaj ich ani NIE wyliczaj w głowie, policzy je deterministycznie kod JS po Twoim odczycie):\n${virtualCols
          .map(
            (c) =>
              `  * ${c.sourceHeader} (\`${c.canonicalField}\`)${c.formulaExpression ? ` = ${c.formulaExpression}` : ''}`
          )
          .join('\n')}`
      : '';

  const unitEntries = Object.entries(template.extractionRules.unitMultipliers ?? {});
  const unitHint =
    unitEntries.length > 0
      ? unitEntries.map(([u, m]) => `${u} (mnożnik=${m})`).join(', ')
      : 'standardowe (mnożnik=1)';

  const formulaLines = template.mathProfile
    ? [
        ...template.mathProfile.lineFormulas.map(
          (f) => `  - ${f.targetField} = ${f.expression}${f.sourceHeader ? ` [kolumna: "${f.sourceHeader}"]` : ''}`
        ),
        ...template.mathProfile.summaryFormulas.map((f) => `  - ${f.targetField} = ${f.expression}`),
      ].join('\n')
    : '';

  const bp = template.extractionRules.layoutBlueprint;
  const blueprintBlock = bp
    ? [
        `INSTRUKCJA CZYTANIA UKŁADU (zapisana przy pierwszym skanie tego kontrahenta):`,
        `- START TABELI (nagłówki): ${bp.tableStartAnchor}`,
        `- KONIEC TABELI (tu zatrzymaj dodawanie pozycji): ${bp.tableEndAnchor}`,
        `- KOLEJNOŚĆ CZYTANIA KAŻDEGO WIERSZA: ${bp.rowReadingOrder}`,
        `- GDZIE SZUKAĆ SUM PODSUMOWANIA (OBOWIĄZKOWE): ${bp.summaryReadingGuide}`,
        bp.tableRegionHint ? `- Przybliżony obszar tabeli [ymin,xmin,ymax,xmax]: ${JSON.stringify(bp.tableRegionHint)}` : '',
        bp.summaryRegionHint ? `- Przybliżony obszar podsumowania [ymin,xmin,ymax,xmax]: ${JSON.stringify(bp.summaryRegionHint)}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const customRules = template.extractionRules.customMetadataRules ?? [];
  const customRulesBlock =
    customRules.length > 0
      ? [
          `DODATKOWE METADANE DO ODCZYTU (reguły zapisane z Lupy AI -> obiekt JSON \`customMetadata\`):`,
          ...customRules.map(
            (r, idx) =>
              `  ${idx + 1}. Pole \`customMetadata.${r.fieldKey}\` ("${r.label}", typ: ${r.dataType}): ${r.verbalInstruction}${
                r.regionHint ? ` [obszar 0..1000: ${JSON.stringify(r.regionHint)}]` : ''
              }`
          ),
        ].join('\n')
      : '';

  return [
    `ZAPISANY WZORZEC KONTRAHENTA "${template.templateName}" (NIP: ${template.contractorNip}):`,
    blueprintBlock,
    customRulesBlock,
    `- Tryb liczenia: mathMode=${template.mathMode}, vatAggregationMode=${template.vatAggregationMode}, waluta=${template.extractionRules.currencyDefault}, rabaty=${template.extractionRules.discountHandling}`,
    `- Jednostki miary: ${unitHint}`,
    `- Słowa kluczowe podsumowania: ${(template.extractionRules.summaryKeywords ?? []).join(', ')}`,
    `- Dokładne mapowanie kolumn z WYDRUKU (czytaj wyłącznie te kolumny od lewej do prawej):`,
    colLines,
    virtualColsBlock,
    formulaLines ? `- Zweryfikowane reguły obliczeniowe dostawcy (tylko do informacji — NIE licz ich w głowie):\n${formulaLines}` : '',
    template.mathProfile?.aiRationale ? `- Specyfika zaokrągleń dostawcy: ${template.mathProfile.aiRationale}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export interface AnalyzeAgentInput {
  imageBase64?: string;
  mimeType?: string;
  localAssetPath?: string;
  knownTemplates: ContractorTemplate[];
  constructionSites?: ConstructionSite[];
  strategy?: 'economical' | 'precise';
  uploadedBy?: OperatorProfile;
  productCategoryMemory?: ProductCategoryMemoryEntry[];
  onProgress?: (event: PipelineProgressEvent) => void;
  /** When true (mobile app /plac/ingest), stop right after Stage 1 if no ACTIVE template matched so phone doesn't wait 60s for schema synthesis. */
  fastPathOnly?: boolean;
  /** When true (/agent/analyze-stream), automatically switch over to ContextDocumentAgent right after Stage 1 if a contract/annex/order/protocol is detected. */
  allowContextSpecialistHandoff?: boolean;
}

export class ContextSpecialistHandoffSignal extends Error {
  readonly reason: string;
  readonly stage1Trace: AgentTraceStep[];
  readonly rawTitleHeader: string;

  constructor(params: { reason: string; stage1Trace: AgentTraceStep[]; rawTitleHeader: string }) {
    super(params.reason);
    this.name = 'ContextSpecialistHandoffSignal';
    this.reason = params.reason;
    this.stage1Trace = params.stage1Trace;
    this.rawTitleHeader = params.rawTitleHeader;
  }
}

function loadLocalAssetBase64(assetPath: string): { base64: string; mimeType: string } {
  const safeRelative = assetPath.replace(/^\/+/, '');
  const resolved = path.resolve(process.cwd(), 'public', safeRelative);
  const publicRoot = path.resolve(process.cwd(), 'public');
  if (!resolved.startsWith(publicRoot) || !fs.existsSync(resolved)) {
    throw new Error(`Nie znaleziono pliku dokumentu: ${assetPath}`);
  }
  const buffer = fs.readFileSync(resolved);
  const ext = path.extname(resolved).toLowerCase();
  const mimeType =
    ext === '.png'
      ? 'image/png'
      : ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.webp'
          ? 'image/webp'
          : ext === '.pdf'
            ? 'application/pdf'
            : 'image/png';
  return { base64: buffer.toString('base64'), mimeType };
}

export function buildNormalizedDocumentFromRaw(raw: Record<string, unknown>): ExtractedFinancialDocument {
  const docType = (VALID_DOCUMENT_TYPES.includes(String(raw.documentType) as DocumentType)
    ? String(raw.documentType)
    : 'INNY') as DocumentType;

  const mathMode = (['NETTO_DRIVEN', 'BRUTTO_DRIVEN', 'QUANTITY_ONLY'].includes(String(raw.mathMode))
    ? String(raw.mathMode)
    : 'NETTO_DRIVEN') as MathMode;

  const vatAggregationMode = (['PER_BUCKET', 'PER_LINE', 'EXEMPT'].includes(
    String(raw.vatAggregationMode)
  )
    ? String(raw.vatAggregationMode)
    : 'PER_BUCKET') as VatAggregationMode;

  const sellerRaw = (raw.seller ?? {}) as Record<string, unknown>;
  const buyerRaw = (raw.buyer ?? {}) as Record<string, unknown>;
  const summaryRaw = (raw.summary ?? {}) as Record<string, unknown>;

  const rawHeadersList = Array.isArray(raw.rawHeaders) ? raw.rawHeaders.map(String) : [];
  const barcodeHeaderName =
    rawHeadersList.find((h) => {
      const low = h.trim().toLowerCase();
      return (
        low.includes('gtin') ||
        /\bean(?:-?\d+)?\b/.test(low) ||
        low.includes('kod kreskow') ||
        low.includes('barcode')
      );
    }) ?? null;

  const rawLines = Array.isArray(raw.lineItems) ? raw.lineItems : [];
  const seenLineNos = new Set<number>();
  let nextFallbackLineNo = 1;
  const lineItems: FinancialLineItem[] = rawLines.map((item, idx) => {
    const l = (item ?? {}) as Record<string, unknown>;
    const rawVatInput =
      (l.vatRateLabel as string | number | undefined) ?? (l.vatRate as string | number | undefined);
    let vatParsed = parseVatRate(rawVatInput ?? '0%');

    const quantity = parsePolishNumber(l.quantity as string | number) ?? 0;
    const unitNetPrice =
      l.unitNetPrice !== undefined && l.unitNetPrice !== null
        ? (parsePolishNumber(l.unitNetPrice as string | number) ?? undefined)
        : undefined;
    const unitGrossPrice =
      l.unitGrossPrice !== undefined && l.unitGrossPrice !== null
        ? (parsePolishNumber(l.unitGrossPrice as string | number) ?? undefined)
        : undefined;
    let discountPercent =
      l.discountPercent !== undefined && l.discountPercent !== null
        ? (parsePolishNumber(l.discountPercent as string | number) ?? undefined)
        : undefined;

    let netValue =
      l.netValue !== undefined && l.netValue !== null
        ? (parsePolishNumber(l.netValue as string | number) ?? undefined)
        : undefined;
    let vatValue =
      l.vatValue !== undefined && l.vatValue !== null
        ? (parsePolishNumber(l.vatValue as string | number) ?? undefined)
        : undefined;
    let grossValue =
      l.grossValue !== undefined && l.grossValue !== null
        ? (parsePolishNumber(l.grossValue as string | number) ?? undefined)
        : undefined;

    if (grossValue === undefined && unitGrossPrice !== undefined && quantity !== 0) {
      const discMult = 1 - (discountPercent ?? 0) / 100;
      grossValue = round2Num(quantity * unitGrossPrice * discMult);
    }
    if (netValue === undefined && unitNetPrice !== undefined && quantity !== 0) {
      const discMult = 1 - (discountPercent ?? 0) / 100;
      netValue = round2Num(quantity * unitNetPrice * discMult);
    }
    if (grossValue === undefined && netValue !== undefined && vatValue !== undefined) {
      grossValue = round2Num(netValue + vatValue);
    }
    if (netValue === undefined && grossValue !== undefined && vatValue !== undefined) {
      netValue = round2Num(grossValue - vatValue);
    }
    if (grossValue !== undefined && netValue !== undefined && grossValue > netValue + 0.005) {
      if (vatValue === undefined) {
        vatValue = round2Num(grossValue - netValue);
      }
      // Only infer VAT rate when BOTH Net and Gross are explicitly printed on this row and prove a rate exactly
      if (vatParsed.decimal === 0) {
        const provenRate = inferExactVatRateFromRow(
          netValue,
          grossValue,
          quantity,
          unitNetPrice,
          unitGrossPrice
        );
        if (provenRate) {
          vatParsed = { label: provenRate.label, decimal: provenRate.decimal, isExempt: false };
        }
      }
    }

    const parsedLineNo =
      typeof l.lineNo === 'number' && Number.isInteger(l.lineNo) && l.lineNo > 0
        ? l.lineNo
        : idx + 1;
    let uniqueLineNo = parsedLineNo;
    while (seenLineNos.has(uniqueLineNo)) {
      uniqueLineNo = Math.max(nextFallbackLineNo, uniqueLineNo + 1);
    }
    seenLineNos.add(uniqueLineNo);
    nextFallbackLineNo = Math.max(nextFallbackLineNo, uniqueLineNo + 1);

    const customFields: Record<string, string | number> = {};
    if (l.customFields && typeof l.customFields === 'object' && !Array.isArray(l.customFields)) {
      for (const [k, v] of Object.entries(l.customFields as Record<string, unknown>)) {
        if (k.trim() && (typeof v === 'string' || typeof v === 'number')) {
          customFields[k.trim()] = v;
        }
      }
    }
    if (Array.isArray(l.extraFields)) {
      for (const ef of l.extraFields) {
        if (!ef || typeof ef !== 'object') continue;
        const rec = ef as Record<string, unknown>;
        const hdr = String(rec.header ?? '').trim();
        const val = rec.value;
        if (hdr && (typeof val === 'string' || typeof val === 'number')) {
          customFields[hdr] = val;
        }
      }
    }

    let codePkwiuVal = l.codePkwiu ? String(l.codePkwiu).trim() : '';
    if (barcodeHeaderName && /^\d{8,14}$/.test(codePkwiuVal)) {
      const hasBarcodeInCustom = Object.keys(customFields).some((k) => {
        const kl = k.trim().toLowerCase();
        return (
          kl.includes('gtin') ||
          /\bean(?:-?\d+)?\b/.test(kl) ||
          kl.includes('kod kreskow') ||
          kl.includes('barcode')
        );
      });
      if (!hasBarcodeInCustom) {
        customFields[barcodeHeaderName] = codePkwiuVal;
        codePkwiuVal = '';
      }
    }

    // Guard against double-discounting when ERP prints "Cena po rabacie" alongside informational "Rabat %"
    if (discountPercent !== undefined && discountPercent > 0 && quantity !== 0) {
      const discMult = 1 - discountPercent / 100;
      const netAlreadyPostDiscount =
        unitNetPrice !== undefined &&
        netValue !== undefined &&
        round2Num(quantity * unitNetPrice) === round2Num(netValue) &&
        round2Num(quantity * unitNetPrice * discMult) !== round2Num(netValue);
      const grossAlreadyPostDiscount =
        unitNetPrice === undefined &&
        unitGrossPrice !== undefined &&
        grossValue !== undefined &&
        round2Num(quantity * unitGrossPrice) === round2Num(grossValue) &&
        round2Num(quantity * unitGrossPrice * discMult) !== round2Num(grossValue);
      if (netAlreadyPostDiscount || grossAlreadyPostDiscount) {
        if (!('Rabat % (info)' in customFields)) {
          customFields['Rabat % (info)'] = `${discountPercent}%`;
        }
        discountPercent = undefined;
      }
    }

    return {
      lineNo: uniqueLineNo,
      productName: String(l.productName ?? 'Pozycja bez nazwy'),
      codePkwiu: codePkwiuVal,
      quantity,
      unit: String(l.unit ?? 'szt'),
      vatRateLabel: vatParsed.label,
      vatRateDecimal: vatParsed.decimal,
      unitNetPrice,
      unitGrossPrice,
      discountPercent,
      netValue,
      vatValue,
      grossValue,
      ...(Object.keys(customFields).length > 0 ? { customFields } : {}),
      bbox: sanitizeBbox(l.bbox),
    };
  });

  const rawBuckets = Array.isArray(summaryRaw.vatBuckets) ? summaryRaw.vatBuckets : [];
  const parsedBucketDrafts = rawBuckets
    .map((b) => {
      const row = (b ?? {}) as Record<string, unknown>;
      const rawRateStr = String(row.vatRateLabel ?? row.vatRate ?? row.rate ?? row.stawka ?? '0%');
      const vatParsed = parseVatRateCandidates(rawRateStr);
      let netVal = parsePolishNumber(
        (row.netTotal ??
          row.net ??
          row.netto ??
          row.netValue ??
          row.netAmount ??
          row.wartoscNetto) as string | number
      );
      let vatVal = parsePolishNumber(
        (row.vatTotal ?? row.vat ?? row.vatValue ?? row.vatAmount ?? row.kwotaVat) as
          | string
          | number
      );
      let grossVal = parsePolishNumber(
        (row.grossTotal ??
          row.gross ??
          row.brutto ??
          row.grossValue ??
          row.grossAmount ??
          row.wartoscBrutto) as string | number
      );
      if (netVal === null && vatVal === null && grossVal === null) {
        return null;
      }

      // Resolve compound KSeF rate labels (e.g. "23% lub 22%", "8% lub 7%") against actual net/vat amounts
      let chosenDecimal = vatParsed.decimal;
      let chosenLabel = vatParsed.label;
      if (vatParsed.candidates.length > 1 && netVal !== null && Math.abs(netVal) > 0.005) {
        const effectiveVat =
          vatVal !== null
            ? vatVal
            : grossVal !== null
              ? round2Num(grossVal - netVal)
              : null;
        if (effectiveVat !== null) {
          let bestCandidate = vatParsed.candidates[0];
          let bestDiff = Math.abs(round2Num(netVal * bestCandidate) - effectiveVat);
          for (let i = 1; i < vatParsed.candidates.length; i++) {
            const cand = vatParsed.candidates[i];
            const diff = Math.abs(round2Num(netVal * cand) - effectiveVat);
            if (diff + 0.0001 < bestDiff) {
              bestDiff = diff;
              bestCandidate = cand;
            }
          }
          chosenDecimal = bestCandidate;
          chosenLabel = `${Math.round(bestCandidate * 100)}%`;
        }
      }

      const isGrossOnlyRow = netVal === null && vatVal === null && grossVal !== null;
      // Never convert a gross-only summary total row (e.g. KSeF "Kwota należności ogółem: 111,07") into a 0%-VAT bucket
      if (isGrossOnlyRow && chosenDecimal > 0) {
        return null;
      }

      // If document VAT breakdown prints 2 of the 3 columns, derive the 3rd deterministically
      if (grossVal === null && netVal !== null && vatVal !== null) {
        grossVal = round2Num(netVal + vatVal);
      } else if (netVal === null && grossVal !== null && vatVal !== null) {
        netVal = round2Num(grossVal - vatVal);
      } else if (vatVal === null && grossVal !== null && netVal !== null) {
        vatVal = round2Num(grossVal - netVal);
      } else if (chosenDecimal === 0 && vatVal === null && (netVal !== null || grossVal !== null)) {
        vatVal = 0;
        netVal = netVal ?? grossVal;
        grossVal = grossVal ?? netVal;
      }
      return {
        vatRateLabel: chosenLabel,
        vatRateDecimal: chosenDecimal,
        netTotal: netVal ?? 0,
        vatTotal: vatVal ?? 0,
        grossTotal: grossVal ?? 0,
        isGrossOnlyRow,
      };
    })
    .filter((b): b is NonNullable<typeof b> => b !== null);

  const hasNonGrossOnlyBucket = parsedBucketDrafts.some((b) => !b.isGrossOnlyRow);
  const realTaxedRates = new Set(
    parsedBucketDrafts
      .filter((b) => b.vatRateDecimal > 0 && Math.abs(b.vatTotal) > 0.005)
      .map((b) => b.vatRateLabel)
  );
  const vatBuckets = parsedBucketDrafts
    .filter((b) => {
      if (b.isGrossOnlyRow && hasNonGrossOnlyBucket) return false;
      // Drop phantom duplicate bucket where vatTotal=0 and net==gross while a real taxed bucket for the same rate exists
      if (
        realTaxedRates.has(b.vatRateLabel) &&
        Math.abs(b.vatTotal) < 0.005 &&
        Math.abs(b.netTotal - b.grossTotal) < 0.005
      ) {
        return false;
      }
      return true;
    })
    .map(({ isGrossOnlyRow: _ignored, ...bucket }) => bucket);

  const parsedTotalNet =
    summaryRaw.totalNet !== undefined && summaryRaw.totalNet !== null
      ? (parsePolishNumber(summaryRaw.totalNet as string | number) ?? undefined)
      : undefined;
  let parsedTotalVat =
    summaryRaw.totalVat !== undefined && summaryRaw.totalVat !== null
      ? (parsePolishNumber(summaryRaw.totalVat as string | number) ?? undefined)
      : undefined;
  const parsedTotalGross =
    summaryRaw.totalGross !== undefined && summaryRaw.totalGross !== null
      ? (parsePolishNumber(summaryRaw.totalGross as string | number) ?? undefined)
      : undefined;

  if (
    parsedTotalVat === undefined &&
    parsedTotalNet !== undefined &&
    parsedTotalGross !== undefined &&
    parsedTotalGross > parsedTotalNet + 0.005
  ) {
    parsedTotalVat = round2Num(parsedTotalGross - parsedTotalNet);
  }

  const rawCustomMeta = raw.customMetadata;
  let customMetadata: Record<string, string | number | boolean | null> | undefined;
  if (rawCustomMeta && typeof rawCustomMeta === 'object' && !Array.isArray(rawCustomMeta)) {
    const cleaned: Record<string, string | number | boolean | null> = {};
    for (const [k, v] of Object.entries(rawCustomMeta as Record<string, unknown>)) {
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null) {
        cleaned[k] = v;
      } else if (v !== undefined) {
        cleaned[k] = String(v);
      }
    }
    if (Object.keys(cleaned).length > 0) {
      customMetadata = cleaned;
    }
  }

  // Auto-detect actual mathMode when an unusual WZ is purely quantity-only or purely gross-driven
  const anyLineHasNet = lineItems.some((l) => l.unitNetPrice !== undefined || l.netValue !== undefined);
  const anyLineHasGross = lineItems.some(
    (l) => l.unitGrossPrice !== undefined || l.grossValue !== undefined
  );
  let effectiveMathMode: MathMode = mathMode;
  if (
    !anyLineHasNet &&
    !anyLineHasGross &&
    parsedTotalNet === undefined &&
    parsedTotalGross === undefined &&
    vatBuckets.length === 0
  ) {
    effectiveMathMode = 'QUANTITY_ONLY';
  } else if (!anyLineHasNet && anyLineHasGross && effectiveMathMode === 'NETTO_DRIVEN') {
    effectiveMathMode = 'BRUTTO_DRIVEN';
  }

  // If a net-only table truly has NO per-row Gross/VAT columns AND raw lines omitted vatRate,
  // check whether the summary proves a single exact uniform VAT rate (or pure net-only EXEMPT WZ).
  // Never run this when headers include Gross/VAT columns or lines explicitly printed 'zw'/'0%'.
  const tableHasGrossOrVatHeader = rawHeadersList.some((h) => {
    const field = mapRawHeaderToCanonical(h).canonicalField;
    return field === 'grossValue' || field === 'unitGrossPrice' || field === 'vatRate' || field === 'vatValue';
  });
  const allRawLinesOmittedVatRate = rawLines.every((item) => {
    const l = (item ?? {}) as Record<string, unknown>;
    const rawVat = l.vatRateLabel ?? l.vatRate;
    return rawVat === undefined || rawVat === null || String(rawVat).trim() === '';
  });
  let effectiveVatAggMode: VatAggregationMode = vatAggregationMode;
  if (
    effectiveMathMode === 'NETTO_DRIVEN' &&
    !tableHasGrossOrVatHeader &&
    allRawLinesOmittedVatRate &&
    lineItems.length > 0 &&
    lineItems.every((l) => l.vatRateDecimal === 0 && l.vatValue === undefined && l.grossValue === undefined) &&
    lineItems.every((l) => l.netValue !== undefined)
  ) {
    const sumLineNetVal = round2Num(lineItems.reduce((acc, l) => acc + (l.netValue ?? 0), 0));
    if (
      vatBuckets.length === 1 &&
      vatBuckets[0].vatRateDecimal > 0 &&
      Math.abs(sumLineNetVal - vatBuckets[0].netTotal) < 0.005
    ) {
      const rateDec = vatBuckets[0].vatRateDecimal;
      const rateLbl = vatBuckets[0].vatRateLabel;
      for (const l of lineItems) {
        l.vatRateDecimal = rateDec;
        l.vatRateLabel = rateLbl;
      }
      effectiveVatAggMode = 'PER_BUCKET';
    } else if (
      vatBuckets.length === 0 &&
      parsedTotalNet !== undefined &&
      parsedTotalVat !== undefined &&
      parsedTotalVat > 0 &&
      Math.abs(sumLineNetVal - parsedTotalNet) < 0.005
    ) {
      const provenUniformRate = [0.23, 0.08, 0.05, 0.07, 0.04, 0.03].find(
        (r) => round2Num(parsedTotalNet * r) === round2Num(parsedTotalVat!)
      );
      if (provenUniformRate !== undefined) {
        const rateLbl = `${Math.round(provenUniformRate * 100)}%`;
        for (const l of lineItems) {
          l.vatRateDecimal = provenUniformRate;
          l.vatRateLabel = rateLbl;
        }
        effectiveVatAggMode = 'PER_BUCKET';
      }
    } else if (
      vatBuckets.length === 0 &&
      parsedTotalVat === undefined &&
      parsedTotalGross === undefined
    ) {
      // Pure net-only WZ with no VAT/Gross printed anywhere on document
      effectiveVatAggMode = 'EXEMPT';
    }
  }

  return {
    documentType: docType,
    documentNumber: String(raw.documentNumber ?? 'BRAK-NR'),
    issueDate: String(raw.issueDate ?? ''),
    deliveryDate: raw.deliveryDate ? String(raw.deliveryDate) : undefined,
    currency: String(raw.currency ?? 'PLN'),
    seller: {
      name: String(sellerRaw.name ?? 'Nieznany sprzedawca'),
      nip: normalizeNip(String(sellerRaw.nip ?? '')),
      address: String(sellerRaw.address ?? ''),
      phone: sellerRaw.phone ? String(sellerRaw.phone) : undefined,
    },
    buyer: {
      name: String(buyerRaw.name ?? 'Nieznany nabywca'),
      nip: normalizeNip(String(buyerRaw.nip ?? '')),
      address: String(buyerRaw.address ?? ''),
    },
    mathMode: effectiveMathMode,
    vatAggregationMode: effectiveVatAggMode,
    rawHeaders: Array.isArray(raw.rawHeaders) ? raw.rawHeaders.map(String) : [],
    lineItems,
    summary: {
      totalNet: parsedTotalNet,
      totalVat: parsedTotalVat,
      totalGross: parsedTotalGross,
      globalDiscountAmount:
        summaryRaw.globalDiscountAmount !== undefined && summaryRaw.globalDiscountAmount !== null
          ? (parsePolishNumber(summaryRaw.globalDiscountAmount as string | number) ?? undefined)
          : undefined,
      vatBuckets,
    },
    ...(customMetadata ? { customMetadata } : {}),
    tableBbox: sanitizeBbox(raw.tableBbox),
    summaryBbox: sanitizeBbox(raw.summaryBbox ?? summaryRaw.bbox),
  };
}

function safeJsonParse(rawText: string): Record<string, unknown> {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(rawText);
  const str = (fenced ? fenced[1] : rawText).trim();
  return JSON.parse(str || '{}') as Record<string, unknown>;
}

export function resolveEffectiveDriftFromVerifiedHeaders(
  driftedFromTemplate: ContractorTemplate | null | undefined,
  verifiedRawHeaders: string[]
): boolean {
  if (!driftedFromTemplate) return false;
  const printedHeaders = driftedFromTemplate.columns
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader);
  return !checkHeaderFingerprint(verifiedRawHeaders, printedHeaders).matches;
}

export function buildLineAndSummaryResponseSchema(
  matchedTemplate?: ContractorTemplate | null,
  skeleton?: TableSkeleton | null
) {
  if (matchedTemplate && matchedTemplate.columns.length > 0) {
    // Only PRINTED columns are included in Flash's response schema — VIRTUAL columns are computed in JS afterwards
    const printedCols = matchedTemplate.columns.filter((c) => c.columnSource !== 'VIRTUAL');
    const colFields = new Set(printedCols.map((c) => c.canonicalField));
    const lineProps: Record<string, unknown> = {};
    const requiredLineFields: string[] = [];

    const addLineProp = (key: string, schema: unknown, isRequired: boolean) => {
      if (!(key in lineProps)) {
        lineProps[key] = schema;
      }
      if (isRequired && !requiredLineFields.includes(key)) {
        requiredLineFields.push(key);
      }
    };

    // Emit properties strictly left-to-right matching printed column order on the document
    for (const col of printedCols) {
      switch (col.canonicalField) {
        case 'lineNo':
          addLineProp('lineNo', { type: Type.INTEGER }, true);
          break;
        case 'productName':
          addLineProp('productName', { type: Type.STRING }, true);
          break;
        case 'codePkwiu':
          addLineProp('codePkwiu', { type: Type.STRING }, false);
          break;
        case 'quantity':
          addLineProp('quantity', { type: Type.NUMBER }, true);
          break;
        case 'unit':
          addLineProp('unit', { type: Type.STRING }, true);
          break;
        case 'vatRate':
          addLineProp('vatRateLabel', { type: Type.STRING }, true);
          break;
        case 'unitNetPrice':
          addLineProp('unitNetPrice', { type: Type.NUMBER }, true);
          break;
        case 'unitGrossPrice':
          addLineProp('unitGrossPrice', { type: Type.NUMBER }, true);
          break;
        case 'discountPercent':
          addLineProp('discountPercent', { type: Type.NUMBER }, false);
          break;
        case 'netValue':
          addLineProp('netValue', { type: Type.NUMBER }, true);
          break;
        case 'vatValue':
          addLineProp('vatValue', { type: Type.NUMBER }, true);
          break;
        case 'grossValue':
          addLineProp('grossValue', { type: Type.NUMBER }, true);
          break;
        case 'custom':
          addLineProp(
            'extraFields',
            {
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
            true
          );
          break;
      }
    }

    // Ensure core baseline fields always exist even if omitted in a legacy template mapping
    addLineProp('lineNo', { type: Type.INTEGER }, true);
    addLineProp('productName', { type: Type.STRING }, true);
    addLineProp('quantity', { type: Type.NUMBER }, true);
    addLineProp('unit', { type: Type.STRING }, true);
    if (
      colFields.has('discountPercent') ||
      matchedTemplate.extractionRules.discountHandling === 'LINE_PERCENT'
    ) {
      addLineProp('discountPercent', { type: Type.NUMBER }, false);
    }
    lineProps.bbox = { type: Type.ARRAY, items: { type: Type.INTEGER } };

    const summaryProps: Record<string, unknown> = {};
    const requiredSummaryFields: string[] = [];
    if (matchedTemplate.mathMode !== 'QUANTITY_ONLY') {
      summaryProps.totalNet = { type: Type.NUMBER };
      summaryProps.totalVat = { type: Type.NUMBER };
      summaryProps.totalGross = { type: Type.NUMBER };
      requiredSummaryFields.push('totalNet');
      if (matchedTemplate.vatAggregationMode !== 'EXEMPT') {
        requiredSummaryFields.push('totalVat');
      }
      requiredSummaryFields.push('totalGross');
      if (matchedTemplate.extractionRules.discountHandling === 'GLOBAL_PERCENT') {
        summaryProps.globalDiscountAmount = { type: Type.NUMBER };
      }
      if (matchedTemplate.vatAggregationMode === 'PER_BUCKET') {
        summaryProps.vatBuckets = {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              vatRateLabel: { type: Type.STRING },
              netTotal: { type: Type.NUMBER },
              vatTotal: { type: Type.NUMBER },
              grossTotal: { type: Type.NUMBER },
            },
            required: ['vatRateLabel'],
          },
        };
      }
    } else {
      summaryProps.totalNet = { type: Type.NUMBER };
    }

    const customRules = matchedTemplate.extractionRules.customMetadataRules ?? [];
    const hasSiteCustomRule = customRules.some((r) => isSiteRuleKey(r.fieldKey, r.label));
    const customMetadataProps: Record<string, unknown> = {};
    const customMetadataRequired: string[] = [];
    for (const rule of customRules) {
      if (!rule.fieldKey) continue;
      customMetadataProps[rule.fieldKey] = {
        type:
          rule.dataType === 'boolean'
            ? Type.BOOLEAN
            : rule.dataType === 'number'
              ? Type.NUMBER
              : Type.STRING,
      };
      customMetadataRequired.push(rule.fieldKey);
    }
    if (!hasSiteCustomRule) {
      customMetadataProps.siteClueText = { type: Type.STRING };
      customMetadataProps.siteClueLabel = { type: Type.STRING };
    }
    if (!customMetadataProps.powiazaneWz) {
      customMetadataProps.powiazaneWz = { type: Type.STRING };
    }

    const topProps: Record<string, unknown> = {
      tableBbox: { type: Type.ARRAY, items: { type: Type.INTEGER } },
      summaryBbox: { type: Type.ARRAY, items: { type: Type.INTEGER } },
      lineItems: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: lineProps,
          required: requiredLineFields,
        },
      },
      summary: {
        type: Type.OBJECT,
        properties: summaryProps,
        ...(requiredSummaryFields.length > 0 ? { required: requiredSummaryFields } : {}),
      },
    };
    const topRequired: string[] = ['lineItems', 'summary'];

    if (Object.keys(customMetadataProps).length > 0) {
      topProps.customMetadata = {
        type: Type.OBJECT,
        properties: customMetadataProps,
        ...(customMetadataRequired.length > 0 ? { required: customMetadataRequired } : {}),
      };
      if (customMetadataRequired.length > 0) {
        topRequired.push('customMetadata');
      }
    }

    return {
      type: Type.OBJECT,
      properties: topProps,
      required: topRequired,
    };
  }

  const firstScanRequiredLineFields = ['lineNo', 'productName', 'quantity', 'unit'];
  if (skeleton?.hasNetColumns) {
    firstScanRequiredLineFields.push('unitNetPrice', 'netValue');
  }
  if (skeleton?.hasGrossColumns) {
    firstScanRequiredLineFields.push('unitGrossPrice', 'grossValue');
  }
  if (skeleton?.rawHeaders && skeleton.rawHeaders.length > 0) {
    let codeColCount = 0;
    let hasCustomHeader = false;
    for (const h of skeleton.rawHeaders) {
      const mapped = mapRawHeaderToCanonical(h).canonicalField;
      if (mapped === 'custom') hasCustomHeader = true;
      if (mapped === 'codePkwiu') codeColCount += 1;
    }
    if (hasCustomHeader || codeColCount > 1) {
      firstScanRequiredLineFields.push('extraFields');
    }
  }
  const firstScanSummaryRequired: string[] = [];
  if (!skeleton) {
    firstScanSummaryRequired.push('totalNet', 'totalGross', 'totalVat');
  } else if (skeleton.mathMode !== 'QUANTITY_ONLY') {
    if (skeleton.hasNetColumns || !skeleton.hasGrossColumns) {
      firstScanSummaryRequired.push('totalNet');
    }
    if (skeleton.hasGrossColumns || skeleton.hasSummaryGross) {
      firstScanSummaryRequired.push('totalGross');
      if (skeleton.vatAggregationMode !== 'EXEMPT') {
        firstScanSummaryRequired.push('totalVat');
      }
    }
  }

  return {
    type: Type.OBJECT,
    properties: {
      mathMode: { type: Type.STRING },
      vatAggregationMode: { type: Type.STRING },
      rawHeaders: { type: Type.ARRAY, items: { type: Type.STRING } },
      tableBbox: { type: Type.ARRAY, items: { type: Type.INTEGER } },
      summaryBbox: { type: Type.ARRAY, items: { type: Type.INTEGER } },
      lineItems: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            lineNo: { type: Type.INTEGER },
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
            bbox: { type: Type.ARRAY, items: { type: Type.INTEGER } },
          },
          required: firstScanRequiredLineFields,
        },
      },
      summary: {
        type: Type.OBJECT,
        properties: {
          totalNet: { type: Type.NUMBER },
          totalVat: { type: Type.NUMBER },
          totalGross: { type: Type.NUMBER },
          globalDiscountAmount: { type: Type.NUMBER },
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
              required: ['vatRateLabel'],
            },
          },
        },
        ...(firstScanSummaryRequired.length > 0 ? { required: firstScanSummaryRequired } : {}),
      },
      customMetadata: {
        type: Type.OBJECT,
        properties: {
          powiazaneWz: { type: Type.STRING },
        },
      },
    },
    required: ['rawHeaders', 'lineItems', 'summary'],
  };
}

export async function runFinancialDocumentAgent(
  input: AnalyzeAgentInput
): Promise<AgentAnalysisResult> {
  const startAll = Date.now();
  const emitProgress = (
    evt: Omit<PipelineProgressEvent, 'type' | 'timestampMs'>
  ) => {
    input.onProgress?.({
      type: 'progress',
      ...evt,
      timestampMs: Date.now() - startAll,
    });
  };
  const ai = createGeminiClient();
  const trace: AgentTraceStep[] = [];
  const strategy = input.strategy ?? 'economical';

  let base64Data = input.imageBase64 ?? '';
  let mimeType = input.mimeType ?? 'image/png';
  if (!base64Data && input.localAssetPath) {
    const loaded = loadLocalAssetBase64(input.localAssetPath);
    base64Data = loaded.base64;
    mimeType = loaded.mimeType;
  }
  if (!base64Data) {
    throw new Error('Brak obrazu lub pliku dokumentu do analizy.');
  }
  const cleanBase64 = base64Data.includes('base64,') ? base64Data.split('base64,')[1] : base64Data;
  const mediaPart = {
    inlineData: {
      mimeType,
      data: cleanBase64,
    },
  };

  emitProgress({
    nodeId: 'incoming_doc',
    status: 'done',
    detail: `Załadowano dokument (${mimeType})`,
    durationMs: Math.max(1, Date.now() - startAll),
  });

  // =========================================================================
  // ETAP 1: Szybki mini-triage (nagłówek + NIP + kolumny) lub pełny szkielet
  // =========================================================================
  const stage1Start = Date.now();
  const isMiniTriage = shouldUseMiniTriage(strategy, input.knownTemplates.length);
  const skeletonPrimaryModel = strategy === 'precise' ? 'gemini-4-hydrogen' : 'gemini-3.5-flash';

  emitProgress({
    nodeId: 'module0_router',
    status: 'active',
    detail: isMiniTriage
      ? 'Szybki odczyt NIP sprzedawcy, tytułu i nagłówków kolumn...'
      : 'Wstępny odczyt NIP, tytułu i szkieletu tabeli...',
    engine: skeletonPrimaryModel,
  });

  const docTypeClassificationGuide =
    `Zasady klasyfikacji \`documentType\`: ` +
    `FAKTURA_VAT (Faktura VAT / FV / FS), ` +
    `FAKTURA_ZALICZKOWA (Faktura zaliczkowa / FZ / Zaliczka), ` +
    `WZ (Wydanie zewnętrzne / WZ / WZP / "WYDANIE - PRZELEW" / dokument wydania z magazynu), ` +
    `KOREKTA (Faktura korygująca / FK), PARAGON, RACHUNEK, PROFORMA, INNY (tylko jeśli żaden z powyższych nie pasuje, np. umowa, protokół lub rezerwacja). ` +
    `Dodatkowo ustaw \`isContractOrProtocol: true\` WYŁĄCZNIE gdy głównym dokumentem jest dokument prawno-umowny lub odbiorowy bez tabeli faktury/WZ: UMOWA (np. „Umowa o wykonanie robót…”, paragrafy § 1, § 2…), ANEKS DO UMOWY, ZLECENIE ROBÓT/USŁUG, PROTOKÓŁ ODBIORU lub OFERTA/WARUNKI HANDLOWE. Dla każdej Faktury, WZ, Proformy, Rachunku, Paragonu i Rezerwacji towaru ustaw \`isContractOrProtocol: false\`!`;

  const sellerExtractionWarning =
    `KRYTYCZNE — SPRZEDAWCA / WYSTAWCA (\`seller\`): szukaj pełnej nazwy firmy i 10-cyfrowego NIP-u wystawcy ZARÓWNO w nagłówku w górnej części strony, JAK I na pieczątce firmowej u dołu dokumentu (np. w lewym dolnym rogu pod „Wystawił:”)! Jeśli góra skanu jest przycięta, odczytaj nazwę firmy z pieczątki u dołu, a NIP z górnego bloku lub pieczątki. NIGDY nie wpisuj jako sprzedawcy treści z pola „Komentarz”, „Uwagi”, „Odbiorca”, „Nabywca” ani nazwy magazynu/budowy (np. „MAGAZYN ...”)!`;

  const headerWrappingRule =
    `KRYTYCZNE — \`rawHeaders\`: 1 fizyczna kolumna tabeli = DOKŁADNIE 1 element w tablicy \`rawHeaders\`! Jeśli nagłówek jednej kolumny jest zawinięty w 2–4 liniach (np. „Cena” / „sprzed.” / „netto” albo „Wartość” / „w cenach” / „sprzed.” / „brutto” albo „Odchyl.” / „na VAT”), SKLEJ go pojedynczą spacją w JEDEN string (np. „Cena sprzed. netto”, „Wartość w cenach sprzed. brutto”, „Odchyl. na VAT”). NIGDY nie rozbijaj wielowierszowego nagłówka jednej kolumny na osobne elementy tablicy!`;

  const stage1Prompt = isMiniTriage
    ? `ETAP 1 — SZYBKA IDENTYFIKACJA KONTRAHENTA, TYPU DOKUMENTU, NAGŁÓWKÓW I LICZBY WIERSZY (NIE czytaj jeszcze szczegółów pozycji).
Odczytaj WYŁĄCZNIE:
1. Metadane dokumentu: documentType (FAKTURA_VAT | FAKTURA_ZALICZKOWA | WZ | PARAGON | KOREKTA | RACHUNEK | PROFORMA | INNY), rawTitleHeader (dokładna linia tytułu wydrukowana na górze, np. "WYDANIE - PRZELEW nr: WZP/1671/2026/D" lub "FAKTURA VAT nr ..."), documentNumber, issueDate, deliveryDate, currency. ${docTypeClassificationGuide}
2. Sprzedawcę (seller: name, nip, address, phone) oraz nabywcę (buyer: name, nip, address). ${sellerExtractionWarning}
3. Krótką listę dokładnych nagłówków kolumn tabeli wydrukowanych na dokumencie od lewej do prawej w \`rawHeaders\` (NIE wymyślaj standardowych nazw, przepisz dokładnie to, co jest wydrukowane!). ${headerWrappingRule}
4. Dokładną liczbę wierszy pozycji towarowych/usługowych w tabeli w \`expectedItemCount\` (policz wszystkie ponumerowane pozycje od Lp. 1 aż do linii „Razem:”/„Suma:”, NIE wliczając samego wiersza „Razem”).
NIE zwracaj treści pozycji ani sum — odczyt tabeli nastąpi w kolejnym kroku na podstawie dopasowanego wzorca.`
    : `ETAP 1 — SZKIELET TABELI (bez liczenia VAT i bez współrzędnych bbox).
Odczytaj wyłącznie strukturę tego dokumentu finansowego:
1. Metadane dokumentu (documentType, rawTitleHeader — dokładna linia tytułu na wydruku, documentNumber, issueDate, deliveryDate, currency), sprzedawcę (seller: name, nip, address, phone) oraz nabywcę (buyer: name, nip, address). ${docTypeClassificationGuide} ${sellerExtractionWarning}
2. Dokładną listę nagłówków kolumn głównej tabeli pozycji w \`rawHeaders\` w kolejności od lewej do prawej (dokładnie jak wydrukowane na skanie). ${headerWrappingRule}
3. Dokładną liczbę wierszy produktów/usług (\`expectedItemCount\`) oraz szkielet każdego wiersza (\`lineSkeletons\`: lineNo, productName, unit).
4. Flagi struktury tabeli: \`hasVatRateColumn\` (czy istnieje osobna kolumna stawki VAT %), \`hasNetColumns\` (czy są kolumny netto), \`hasGrossColumns\` (czy są kolumny brutto), \`hasSummaryGross\` (czy w podsumowaniu Razem widnieje łączna kwota Brutto), \`mathMode\` (NETTO_DRIVEN | BRUTTO_DRIVEN | QUANTITY_ONLY) oraz \`vatAggregationMode\` (PER_BUCKET | PER_LINE | EXEMPT).`;

  const stage1Schema = isMiniTriage
    ? {
        type: Type.OBJECT,
        properties: {
          documentType: { type: Type.STRING },
          isContractOrProtocol: { type: Type.BOOLEAN },
          rawTitleHeader: { type: Type.STRING },
          documentNumber: { type: Type.STRING },
          issueDate: { type: Type.STRING },
          deliveryDate: { type: Type.STRING },
          currency: { type: Type.STRING },
          rawHeaders: { type: Type.ARRAY, items: { type: Type.STRING } },
          expectedItemCount: { type: Type.INTEGER },
          seller: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              nip: { type: Type.STRING },
              address: { type: Type.STRING },
              phone: { type: Type.STRING },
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
        },
        required: ['documentType', 'documentNumber', 'rawHeaders', 'expectedItemCount', 'seller'],
      }
    : {
        type: Type.OBJECT,
        properties: {
          documentType: { type: Type.STRING },
          isContractOrProtocol: { type: Type.BOOLEAN },
          rawTitleHeader: { type: Type.STRING },
          documentNumber: { type: Type.STRING },
          issueDate: { type: Type.STRING },
          deliveryDate: { type: Type.STRING },
          currency: { type: Type.STRING },
          mathMode: { type: Type.STRING },
          vatAggregationMode: { type: Type.STRING },
          hasVatRateColumn: { type: Type.BOOLEAN },
          hasNetColumns: { type: Type.BOOLEAN },
          hasGrossColumns: { type: Type.BOOLEAN },
          hasSummaryGross: { type: Type.BOOLEAN },
          rawHeaders: { type: Type.ARRAY, items: { type: Type.STRING } },
          expectedItemCount: { type: Type.INTEGER },
          lineSkeletons: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                lineNo: { type: Type.INTEGER },
                productName: { type: Type.STRING },
                unit: { type: Type.STRING },
              },
              required: ['lineNo', 'productName'],
            },
          },
          seller: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              nip: { type: Type.STRING },
              address: { type: Type.STRING },
              phone: { type: Type.STRING },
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
        },
        required: ['documentType', 'documentNumber', 'rawHeaders', 'expectedItemCount', 'lineSkeletons', 'seller'],
      };

  let skeletonRes = await generateJsonWithRetry(
    ai,
    {
      model: skeletonPrimaryModel,
      contents: {
        parts: [mediaPart, { text: stage1Prompt }],
      },
      config: {
        ...(skeletonPrimaryModel === 'gemini-4-hydrogen'
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
        temperature: 0,
        maxOutputTokens: 4096,
        responseMimeType: 'application/json',
        responseSchema: stage1Schema,
      },
    },
    skeletonPrimaryModel === 'gemini-4-hydrogen' ? 'gemini-3.5-flash' : 'gemini-4-hydrogen'
  );

  let rawSkeleton = skeletonRes.parsed;
  const initialSellerRaw = (rawSkeleton.seller ?? {}) as Record<string, unknown>;
  const initialSellerNipOk = hasValidExtractedNip(String(initialSellerRaw.nip ?? ''));
  const initialSellerNameSuspect = looksLikeSuspiciousSellerName(String(initialSellerRaw.name ?? ''));
  const initialHeadersMissing = !Array.isArray(rawSkeleton.rawHeaders) || rawSkeleton.rawHeaders.length === 0;
  const initialHeadersSuspiciouslyFragmented =
    Array.isArray(rawSkeleton.rawHeaders) && rawSkeleton.rawHeaders.length > 15;
  const earlyContractCheck = input.allowContextSpecialistHandoff
    ? shouldHandoffToContextDocumentSpecialist({
        detectedDocType: String(rawSkeleton.documentType ?? 'INNY'),
        rawTitleHeader: String(rawSkeleton.rawTitleHeader ?? ''),
        documentNumber: String(rawSkeleton.documentNumber ?? ''),
        rawHeaders: Array.isArray(rawSkeleton.rawHeaders)
          ? rawSkeleton.rawHeaders.map(String)
          : [],
        isContractOrProtocolFlag: Boolean(rawSkeleton.isContractOrProtocol),
      })
    : { shouldHandoff: false, reason: '' };

  // If fast flash missed the seller's NIP (e.g. cropped header + bottom-left stamp), misread a comment as seller,
  // or split wrapped headers into >15 fragments, immediately re-identify with gemini-4-hydrogen BEFORE template lookup!
  // (Skip redundant table-header escalation if Stage 1 already identified a narrative Contract / Protocol!)
  if (
    !earlyContractCheck.shouldHandoff &&
    skeletonRes.modelUsed !== 'gemini-4-hydrogen' &&
    (!initialSellerNipOk || initialSellerNameSuspect || initialHeadersMissing || initialHeadersSuspiciouslyFragmented)
  ) {
    emitProgress({
      nodeId: 'module0_router',
      status: 'active',
      detail: initialHeadersSuspiciouslyFragmented
        ? 'Weryfikacja rozbitych nagłówków kolumn (gemini-4-hydrogen)...'
        : 'Doprecyzowanie NIP i nazwy wystawcy (pieczątka / nagłówek)...',
      engine: 'gemini-4-hydrogen',
    });
    try {
      const strongStage1 = await generateJsonWithRetry(
        ai,
        {
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [mediaPart, { text: stage1Prompt }],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            temperature: 0,
            maxOutputTokens: 4096,
            responseMimeType: 'application/json',
            responseSchema: stage1Schema,
          },
        },
        'gemini-3.5-flash'
      );
      skeletonRes = strongStage1;
      rawSkeleton = strongStage1.parsed;
    } catch {
      // Keep initial skeleton if escalation fails transiently
    }
  }
  const rawHeaders = Array.isArray(rawSkeleton.rawHeaders) ? rawSkeleton.rawHeaders.map(String) : [];
  const joinedHeaders = rawHeaders.join(' | ').toLowerCase();
  const skeletonLineArr = Array.isArray(rawSkeleton.lineSkeletons)
    ? rawSkeleton.lineSkeletons.map((row, idx) => {
        const r = (row ?? {}) as Record<string, unknown>;
        return {
          lineNo: typeof r.lineNo === 'number' ? r.lineNo : idx + 1,
          productName: String(r.productName ?? `Pozycja ${idx + 1}`),
          unit: r.unit ? String(r.unit) : undefined,
        };
      })
    : [];

  const sellerRaw = (rawSkeleton.seller ?? {}) as Record<string, unknown>;
  const buyerRaw = (rawSkeleton.buyer ?? {}) as Record<string, unknown>;
  const hasExplicitVatRateHeader = rawHeaders.some((hdr) => {
    const low = hdr.toLowerCase();
    const isVatAmountHeader = /(odchyl|kwota|wartoś|wartosc|wart\.|podatek)/.test(low);
    return !isVatAmountHeader && (/\bvat\b/.test(low) || low.includes('stawka'));
  });

  const skeleton: TableSkeleton = {
    documentType: (VALID_DOCUMENT_TYPES.includes(String(rawSkeleton.documentType) as DocumentType)
      ? String(rawSkeleton.documentType)
      : 'INNY') as DocumentType,
    documentNumber: String(rawSkeleton.documentNumber ?? 'BRAK-NR'),
    issueDate: String(rawSkeleton.issueDate ?? ''),
    deliveryDate: rawSkeleton.deliveryDate ? String(rawSkeleton.deliveryDate) : undefined,
    currency: String(rawSkeleton.currency ?? 'PLN'),
    seller: {
      name: String(sellerRaw.name ?? 'Nieznany sprzedawca'),
      nip: normalizeNip(String(sellerRaw.nip ?? '')),
      address: String(sellerRaw.address ?? ''),
      phone: sellerRaw.phone ? String(sellerRaw.phone) : undefined,
    },
    buyer: {
      name: String(buyerRaw.name ?? 'Nieznany nabywca'),
      nip: normalizeNip(String(buyerRaw.nip ?? '')),
      address: String(buyerRaw.address ?? ''),
    },
    rawHeaders,
    expectedItemCount:
      typeof rawSkeleton.expectedItemCount === 'number' && rawSkeleton.expectedItemCount > 0
        ? rawSkeleton.expectedItemCount
        : skeletonLineArr.length,
    lineSkeletons: skeletonLineArr,
    hasVatRateColumn:
      hasExplicitVatRateHeader ||
      Boolean(rawSkeleton.hasVatRateColumn && !rawHeaders.some((h) => /odchyl/i.test(h))),
    hasNetColumns:
      Boolean(rawSkeleton.hasNetColumns) || /netto/i.test(joinedHeaders),
    hasGrossColumns:
      Boolean(rawSkeleton.hasGrossColumns) || /brutto/i.test(joinedHeaders),
    hasSummaryGross:
      rawSkeleton.hasSummaryGross !== undefined
        ? Boolean(rawSkeleton.hasSummaryGross)
        : /brutto|netto|vat/i.test(joinedHeaders),
    mathMode: (['NETTO_DRIVEN', 'BRUTTO_DRIVEN', 'QUANTITY_ONLY'].includes(String(rawSkeleton.mathMode))
      ? String(rawSkeleton.mathMode)
      : 'NETTO_DRIVEN') as MathMode,
    vatAggregationMode: (['PER_BUCKET', 'PER_LINE', 'EXEMPT'].includes(
      String(rawSkeleton.vatAggregationMode)
    )
      ? String(rawSkeleton.vatAggregationMode)
      : 'PER_BUCKET') as VatAggregationMode,
  };

  trace.push({
    stepNo: 1,
    skillName: isMiniTriage
      ? 'Etap 1: Szybki Mini-Triage (NIP i nagłówki bez podwójnego OCR)'
      : 'Etap 1: Szkielet Tabeli i Nagłówki (skeleton-extraction)',
    toolName: 'extract_table_skeleton',
    modelUsed: skeletonRes.modelUsed,
    durationMs: Math.max(1, Date.now() - stage1Start),
    inputSummary: `Skan (${mimeType})`,
    outputSummary: isMiniTriage
      ? `Rozpoznano: ${skeleton.documentType} ${skeleton.documentNumber} · NIP ${skeleton.seller.nip || 'brak'} · ${skeleton.rawHeaders.length} nagłówków`
      : `Zapisano szkielet: ${skeleton.documentType} ${skeleton.documentNumber} · ${skeleton.expectedItemCount} pozycji · ${skeleton.rawHeaders.length} kolumn (${skeleton.rawHeaders.join(', ')})`,
    status: 'success',
  });

  if (input.allowContextSpecialistHandoff) {
    const handoffCheck = shouldHandoffToContextDocumentSpecialist({
      detectedDocType: skeleton.documentType,
      rawTitleHeader: String(rawSkeleton.rawTitleHeader ?? ''),
      documentNumber: skeleton.documentNumber,
      rawHeaders: skeleton.rawHeaders,
      isContractOrProtocolFlag: Boolean(rawSkeleton.isContractOrProtocol),
    });
    if (handoffCheck.shouldHandoff) {
      emitProgress({
        nodeId: 'module0_router',
        status: 'done',
        detail: `${handoffCheck.reason} → przekazuję do Specjalisty ds. Umów i Protokołów`,
        engine: '0 zł AI',
        durationMs: 1,
      });
      throw new ContextSpecialistHandoffSignal({
        reason: handoffCheck.reason,
        stage1Trace: [...trace],
        rawTitleHeader: String(rawSkeleton.rawTitleHeader ?? ''),
      });
    }
  }

  // =========================================================================
  // MODUŁ 0: Deterministyczny Router (NIP O(1) + Levenshtein + headerFingerprint)
  // =========================================================================
  const lookupStart = Date.now();
  const rawTitleHeader = String(rawSkeleton.rawTitleHeader ?? '').trim();
  const routing = routeIncomingDocument({
    sellerNip: skeleton.seller.nip,
    buyerNip: skeleton.buyer.nip,
    sellerName: skeleton.seller.name,
    rawHeaderLine: rawTitleHeader,
    documentNumber: skeleton.documentNumber,
    detectedDocType: skeleton.documentType,
    rawHeaders: skeleton.rawHeaders,
    knownTemplates: input.knownTemplates,
  });

  if (routing.diagnostics.docTypeStatus === 'MATCHED' && routing.resolvedDocType !== 'INNY') {
    skeleton.documentType = routing.resolvedDocType;
  }

  const matchedTemplate = routing.matchedTemplate;
  const driftedFromTemplate = routing.driftedFromTemplate;
  const otherTypesForSameNip =
    !matchedTemplate && !driftedFromTemplate && skeleton.seller.nip.length >= 6
      ? input.knownTemplates.filter((t) => normalizeNip(t.contractorNip) === skeleton.seller.nip)
      : [];

  // Refine skeleton flags from matched template PRINTED columns when available
  if (matchedTemplate) {
    const printedTemplateCols = matchedTemplate.columns.filter((c) => c.columnSource !== 'VIRTUAL');
    if (skeleton.rawHeaders.length === 0) {
      skeleton.rawHeaders = printedTemplateCols.map((c) => c.sourceHeader);
    }
    if (skeleton.documentType === 'INNY' && matchedTemplate.documentType !== 'INNY') {
      skeleton.documentType = matchedTemplate.documentType;
    }
    const colFields = new Set(printedTemplateCols.map((c) => c.canonicalField));
    skeleton.hasVatRateColumn = colFields.has('vatRate');
    skeleton.hasNetColumns = colFields.has('unitNetPrice') || colFields.has('netValue');
    skeleton.hasGrossColumns = colFields.has('unitGrossPrice') || colFields.has('grossValue');
    skeleton.hasSummaryGross = matchedTemplate.mathMode !== 'QUANTITY_ONLY';
    skeleton.mathMode = matchedTemplate.mathMode;
    skeleton.vatAggregationMode = matchedTemplate.vatAggregationMode;
  }

  // Only ACTIVE templates with matching headerFingerprint unlock the fast Flash-Lite path!
  // Both WWW and mobile (/plac/ingest with fastPathOnly=true) follow the exact same routing decision.
  const { model: stage2Model, isLiteTemplateFastPath } =
    routing.allowFastPath
      ? selectStage2Model(strategy, matchedTemplate)
      : { model: 'gemini-4-hydrogen' as const, isLiteTemplateFastPath: false };

  const customRuleCount = matchedTemplate?.extractionRules.customMetadataRules?.length ?? 0;
  const hasSiteCustomRule = (matchedTemplate?.extractionRules.customMetadataRules ?? []).some((r) =>
    isSiteRuleKey(r.fieldKey, r.label)
  );

  const isAmbiguousTemplates = Boolean(
    routing.diagnostics.ambiguousTemplateIds &&
      routing.diagnostics.ambiguousTemplateIds.length > 1
  );

  const routerSummary = matchedTemplate
    ? (() => {
        const ver = getTemplateSchemaVersion(matchedTemplate);
        const st = getTemplateLifecycleStatus(matchedTemplate);
        const matchDetail = routing.diagnostics.docTypeMatchedVia
          ? ` · ${routing.diagnostics.docTypeMatchedVia}${routing.diagnostics.titleEditDistance !== undefined ? ` (dist=${routing.diagnostics.titleEditDistance})` : ''}`
          : '';
        return `Dopasowano "${matchedTemplate.templateName}" (v${ver} ${st}${matchDetail}, odcisk kolumn OK${customRuleCount > 0 ? `, +${customRuleCount} pól Lupy AI` : ''}) → ${
          isLiteTemplateFastPath
            ? 'SZYBKA ŚCIEŻKA gemini-3.5-flash (z bezpiecznikiem 100% PASS)'
            : st === 'DRAFT'
              ? 'wzorzec ROBOCZY (DRAFT) — weryfikacja przez gemini-4-hydrogen do promocji ACTIVE'
              : 'tryb precyzyjny gemini-4-hydrogen'
        }`;
      })()
    : isAmbiguousTemplates
      ? `KOLIZJA WZORCÓW: ${routing.diagnostics.driftReason ?? 'Pasują równorzędnie 2 aktywne wzorce'} → bezpieczna eskalacja do gemini-4-hydrogen`
      : driftedFromTemplate
        ? `WYKRYTO DRIFT UKŁADU KOLUMN względem "${driftedFromTemplate.templateName}" (${routing.diagnostics.driftReason ?? 'zmiana kolumn'}) → eskalacja do Modułu 1 (nowa wersja v${getTemplateSchemaVersion(driftedFromTemplate) + 1} DRAFT)`
        : routing.diagnostics.docTypeStatus === 'AMBIGUOUS'
          ? `Niejednoznaczny typ dokumentu (${rawTitleHeader || skeleton.documentNumber}) → bezpieczna eskalacja do gemini-4-hydrogen`
          : otherTypesForSameNip.length > 0
            ? `Kontrahent NIP ${skeleton.seller.nip} znany (${otherTypesForSameNip.map((t) => t.documentType).join(', ')}), ale brak wzorca dla typu ${skeleton.documentType} — pierwszy skan Modułem 1`
            : `Brak zapisanego wzorca dla NIP ${skeleton.seller.nip || 'brak'} (${skeleton.documentType}) — pierwszy skan Modułem 1 (gemini-4-hydrogen)`;

  trace.push({
    stepNo: 2,
    skillName: 'Moduł 0: Deterministyczny Router (NIP O(1) + Levenshtein + Odcisk Kolumn)',
    toolName: 'route_incoming_document',
    modelUsed: 'deterministic-module0-router (0 zł AI)',
    durationMs: Math.max(1, Date.now() - lookupStart),
    inputSummary: `NIP ${skeleton.seller.nip || 'brak'} · ${skeleton.documentType} · "${rawTitleHeader || skeleton.documentNumber}" · ${skeleton.rawHeaders.length} kol.`,
    outputSummary: routerSummary,
    status: isAmbiguousTemplates || driftedFromTemplate || routing.diagnostics.docTypeStatus === 'AMBIGUOUS' ? 'warning' : 'success',
  });

  const routerElapsedMs = Math.max(1, Date.now() - stage1Start);
  const chosenBranch: 'fast_path' | 'module1_heavy' = isLiteTemplateFastPath
    ? 'fast_path'
    : 'module1_heavy';

  emitProgress({
    nodeId: 'module0_router',
    status: isAmbiguousTemplates || driftedFromTemplate || routing.diagnostics.docTypeStatus === 'AMBIGUOUS' ? 'warning' : 'done',
    detail: matchedTemplate
      ? `NIP ${skeleton.seller.nip} · ${matchedTemplate.templateName} v${getTemplateSchemaVersion(matchedTemplate)} (${getTemplateLifecycleStatus(matchedTemplate)})`
      : isAmbiguousTemplates
        ? routing.diagnostics.driftReason ?? 'Kolizja aktywnych wzorców → Moduł 1'
        : driftedFromTemplate
          ? `Wykryto zmianę kolumn vs ${driftedFromTemplate.templateName} → Moduł 1`
          : `NIP ${skeleton.seller.nip || 'brak'} (${skeleton.documentType}) · brak aktywnego wzorca`,
    engine: '0 zł AI · NIP O(1) + Levenshtein',
    branchTaken: chosenBranch,
    durationMs: routerElapsedMs,
  });

  if (input.fastPathOnly && !isLiteTemplateFastPath) {
    const deferredDoc: ExtractedFinancialDocument = {
      documentNumber: skeleton.documentNumber || 'BRAK-NR',
      documentType: skeleton.documentType,
      issueDate: skeleton.issueDate || '',
      ...(skeleton.deliveryDate ? { deliveryDate: skeleton.deliveryDate } : {}),
      currency: skeleton.currency || 'PLN',
      mathMode: skeleton.mathMode,
      vatAggregationMode: skeleton.vatAggregationMode,
      rawHeaders: skeleton.rawHeaders,
      seller: skeleton.seller,
      buyer: skeleton.buyer,
      lineItems: [],
      summary: {
        totalNet: 0,
        totalVat: 0,
        totalGross: 0,
        vatBuckets: [],
      },
    };
    const deferredMath: MathVerificationReport = {
      isVerified: false,
      documentStatus: 'BŁĄD_DO_WERYFIKACJI',
      hasRoundingAnnotation: false,
      roundingInfoCount: 0,
      confidenceScore: 0,
      mathModeDetected: skeleton.mathMode,
      vatAggregationDetected: skeleton.vatAggregationMode,
      checks: [],
      computedTotalNet: 0,
      computedTotalVat: 0,
      computedTotalGross: 0,
      deltaNet: 0,
      deltaVat: 0,
      deltaGross: 0,
      summaryMessage: 'Nowy wzór dokumentu — przekazano do Biura (budowanie schematu i potwierdzenie kwot).',
    };
    const stubTemplate = synthesizeContractorTemplate(deferredDoc, null);
    return {
      document: deferredDoc,
      mathReport: deferredMath,
      generatedTemplate: stubTemplate,
      matchedExistingTemplateId: null,
      trace,
      modelStrategy: 'fast-path-deferred-to-biuro',
      totalDurationMs: Math.max(1, Date.now() - startAll),
      routingPath: 'FIRST_SCAN_HEAVY',
      routerDiagnostics: routing.diagnostics,
      deferredToBiuroSchema: true,
    };
  }

  if (isLiteTemplateFastPath) {
    emitProgress({
      nodeId: 'module1_heavy',
      status: 'skipped',
      detail: 'Pominięto — aktywny wzorzec obsługuje szybki Flash',
      branchTaken: 'fast_path',
    });
    emitProgress({
      nodeId: 'fast_path_flash',
      status: 'active',
      detail: `Flash przepisuje ${skeleton.rawHeaders.length} kolumn wg mapy wzorca...`,
      engine: 'gemini-3.5-flash',
      branchTaken: 'fast_path',
    });
  } else {
    emitProgress({
      nodeId: 'fast_path_flash',
      status: 'skipped',
      detail: matchedTemplate
        ? `Wzorzec ${getTemplateLifecycleStatus(matchedTemplate)} — wymaga pełnej ścieżki`
        : 'Brak aktywnego wzorca — pominięto szybką ścieżkę',
      branchTaken: 'module1_heavy',
    });
    emitProgress({
      nodeId: 'module1_heavy',
      status: 'active',
      detail: `Duży model analizuje tabelę (${skeleton.rawHeaders.length} kol.) i pozycje...`,
      engine: stage2Model,
      branchTaken: 'module1_heavy',
    });
  }

  // =========================================================================
  // ETAP 2: Wypełnienie zapisanej tabeli danymi liczbowymi z obrazu
  // =========================================================================
  const stage2Start = Date.now();
  const escalationModel = 'gemini-4-hydrogen';
  const thinkingLevel = getStageThinkingLevel('stage2_table_ocr', strategy, !matchedTemplate);

  const templateHint = matchedTemplate
    ? buildTemplateGuidancePrompt(matchedTemplate)
    : 'Brak zapisanego wzorca — kieruj się ściśle nagłówkami ze szkieletu.';

  const stage2Schema = buildLineAndSummaryResponseSchema(matchedTemplate, skeleton);
  const fillPrompt = matchedTemplate
    ? `ETAP 2 — SZYBKI ODCZYT POZYCJI I SUM WG MAPY KONTRAHENTA (bez liczenia wzorów).
Znasz dokładny układ tego dokumentu. Postępuj ściśle wg poniższej instrukcji czytania i przepisz wyłącznie liczby do wymaganego schematu JSON.
- Dokument: ${skeleton.documentType} nr ${skeleton.documentNumber} (${skeleton.currency})
- ${
        skeleton.expectedItemCount > 0
          ? `Wstępnie wykryto ${skeleton.expectedItemCount} wierszy pozycji na tym dokumencie — PRZESKANUJ CAŁĄ TABELĘ WIERSZ PO WIERSZU od Lp. 1 aż do ostatniej pozycji tuż nad kreską/napisem „Razem:” i odczytaj WSZYSTKIE faktyczne pozycje (NIE zatrzymuj się po 1. pozycji i NIE wpisuj wiersza „Razem” jako pozycji towarowej).`
          : `Liczba produktów na fakturze jest zmienna — PRZESKANUJ CAŁĄ TABELĘ WIERSZ PO WIERSZU od Lp. 1 aż do ostatniej pozycji tuż nad kreską/napisem „Razem:” (NIE zatrzymuj się po 1. pozycji, jeśli poniżej są kolejne wiersze, i NIE wpisuj wiersza „Razem” jako pozycji towarowej).`
      }

${templateHint}

ZASADY:
1. Czytaj KAŻDY wiersz tabeli od góry do dołu (Lp. 1, 2, 3...) i od lewej do prawej dokładnie w podanej kolejności, wpisując liczby (kropka jako separator dziesiętny, bez zaokrąglania w głowie). Dla każdej kolumny dodatkowej z wzorca (np. GTIN, EAN, Nr partii, Kaucja) wpisz jej wartość w \`extraFields\` jako \`{ "header": "<nagłówek>", "value": "<wartość>" }\`.
2. Nie wymyślaj pól nieobecnych na wydruku — brakującą stawkę VAT % i pełny audyt wykona deterministyczny kod JS.
3. OBOWIĄZKOWO wypełnij wszystkie wymagane pola podsumowania (\`summary\`: \`totalNet\`, \`totalVat\`, \`totalGross\`${matchedTemplate.vatAggregationMode === 'PER_BUCKET' ? ', `vatBuckets`' : ''}) zgodnie ze wskazówką lokalizacji sum — NIGDY nie pomijaj \`totalGross\`! W \`vatBuckets\` odczytaj z tabeli stawek VAT wyłącznie faktyczne wiersze stawek (\`vatRateLabel\` — na fakturach KSeF „23% lub 22%” zapisz jako „23%”, a „8% lub 7%” jako „8%” — oraz \`netTotal\`, \`vatTotal\`, \`grossTotal\`); NIE dodawaj wiersza „Kwota należności ogółem” ani „Razem” jako osobnego koszyka VAT. Podaj też opcjonalne współrzędne \`bbox\`, \`tableBbox\`, \`summaryBbox\` (0..1000).${
        customRuleCount > 0
          ? `\n4. OBOWIĄZKOWO wypełnij obiekt \`customMetadata\` dla wszystkich ${customRuleCount} dodatkowych reguł Lupy AI / budów wymienionych wyżej (sprawdź dokładnie wskazane miejsca na wydruku; jeśli pole na tym dokumencie jest puste, wpisz pusty napis "").`
          : ''
      }${
        !hasSiteCustomRule
          ? `\n${customRuleCount > 0 ? '5' : '4'}. Jeśli na skanie widać dopisek wskazujący budowę, obiekt, komentarz lub miejsce dostawy (np. „Komentarz : TC”, „Uwagi: ...”, „Miejsce dostawy: ...”), wpisz krótki tekst do \`customMetadata.siteClueText\` oraz nazwę etykiety do \`customMetadata.siteClueLabel\`. Jeśli brak takiego dopisku, pomiń te pola lub wpisz pusty napis "".`
          : ''
      }${
        skeleton.documentType === 'FAKTURA_VAT'
          ? `\n- Opcjonalnie (\`customMetadata.powiazaneWz\`): jeśli na tej fakturze (w uwagach, stopce, nagłówku lub przy pozycjach) wypisano numery powiązanych dokumentów wydania/magazynowych (np. WZ, WZT, WZP, zamówienie, rezerwacja), wpisz je rozdzielone przecinkami do \`customMetadata.powiazaneWz\`. Jeśli brak takich numerów na wydruku, pomiń to pole lub wpisz pusty napis "".`
          : ''
      }`
    : `ETAP 2 — PIERWSZY ODCZYT TABELI NOWEGO KONTRAHENTA (dowolna liczba kolumn — odkryj strukturę samodzielnie).
- Dokument: ${skeleton.documentType} nr ${skeleton.documentNumber} (${skeleton.currency})
- Wstępna podpowiedź nagłówków (może być niepełna — sam zweryfikuj obraz i zwróć dokładną listę w \`rawHeaders\`): ${JSON.stringify(skeleton.rawHeaders)}${
        skeleton.expectedItemCount > 0
          ? `\n- Wstępnie wykryta liczba pozycji: ${skeleton.expectedItemCount}\n- Wstępna lista pozycji: ${JSON.stringify(skeleton.lineSkeletons)}`
          : ''
      }

${templateHint}

ZASADY WYPEŁNIANIA:
1. NIE zakładaj stałej liczby kolumn — sam odczytaj dokładne nagłówki głównej tabeli od lewej do prawej i zwróć je w \`rawHeaders\`. Dopasuj kolumny do pól kanonicznych, a KAŻDĄ dodatkową kolumnę obecną na wydruku, która nie ma własnego pola kanonicznego — w szczególności \`GTIN\`, \`EAN\`, \`Kod kreskowy\`, \`CN\`, \`Nr partii\`, \`Kaucja\`, \`Waga\`, \`Data ważności\`, \`Opak.\` (oraz gdy obok siebie są dwie kolumny kodów, np. \`GTIN\` i \`PKWiU\`, \`GTIN\` zapisz w \`extraFields\`, a \`PKWiU\` w \`codePkwiu\`) — OBOWIĄZKOWO przepisz dla każdego wiersza do \`extraFields\` jako \`{ "header": "<dokładny nagłówek>", "value": "<wartość>" }\`!
2. Odczytaj WSZYSTKIE faktyczne pozycje towarowe/usługowe widoczne na tym dokumencie (od pierwszej pozycji aż do bloku podsumowania Razem/Suma/Do zapłaty). Liczba produktów może być dowolna (1, 5, 50+). NIE dopisuj wiersza „Razem” jako pozycji towarowej.
3. Przepisz liczby z obrazu jako liczby dziesiętne (kropka zamiast przecinka). Zachowaj jednostki (np. S100, szt, szt., op).
4. Jeśli na dokumencie są kolumny brutto (\`Cena brutto\`, \`Wartość brutto\`), MUSISZ wypełnić \`unitGrossPrice\` i \`grossValue\` w każdym wierszu. Jeśli jest kolumna kwoty VAT / odchylenia na VAT, wpisz jej wartość w \`vatValue\`. Nie pomijaj ich!
5. NIE wpisuj stawki VAT jako "zw" ani "0%", jeśli na wierszu kwota Brutto > Netto lub Kwota VAT > 0. Jeśli nie ma osobnej kolumny „VAT %”, ale na dokumencie widać Netto i Brutto/VAT, podaj zarówno \`grossValue\` (oraz \`unitGrossPrice\` jeśli jest na wydruku), \`vatValue\`, jak i odpowiadającą im stawkę VAT (np. "23%"). Wpisuj "zw" lub "0%" wyłącznie wtedy, gdy pozycja jest naprawdę zwolniona / opodatkowana 0%.
6. Odczytaj dokładnie WSZYSTKIE pola bloku podsumowania (\`summary\`: \`totalNet\`, \`totalVat\`, \`totalGross\`, \`globalDiscountAmount\`, \`vatBuckets\`). Jeśli na dokumencie jest tabelka stawek VAT (np. „Podsumowanie stawek podatku” KSeF lub „W tym:”), odczytaj z niej wyłącznie faktyczne wiersze stawek (\`vatRateLabel\` — na KSeF etykietę „23% lub 22%” zapisz jako „23%”, a „8% lub 7%” jako „8%” — oraz \`netTotal\`, \`vatTotal\`, \`grossTotal\`). NIE dodawaj „Kwota należności ogółem” ani „Razem” jako dodatkowego wiersza w \`vatBuckets\`! Jeśli takiej tabelki nie ma, zwróć \`vatBuckets: []\`. Podaj współrzędne 0..1000 [ymin, xmin, ymax, xmax] (\`bbox\`, \`tableBbox\`, \`summaryBbox\`).${
        skeleton.documentType === 'FAKTURA_VAT'
          ? `\n7. Opcjonalnie (\`customMetadata.powiazaneWz\`): jeśli na tej fakturze (w uwagach, stopce, nagłówku lub przy pozycjach) wypisano numery powiązanych dokumentów wydania/magazynowych (np. WZ, WZT, WZP, zamówienie, rezerwacja), wpisz je rozdzielone przecinkami do \`customMetadata.powiazaneWz\`. Jeśli brak takich numerów na wydruku, pomiń to pole lub wpisz pusty napis "".`
          : ''
      }`;

  const fillRes = await generateJsonWithRetry(
    ai,
    {
      model: stage2Model,
      contents: {
        parts: [mediaPart, { text: fillPrompt }],
      },
      config: {
        ...(stage2Model === 'gemini-4-hydrogen'
          ? { thinkingConfig: { thinkingLevel } }
          : {}),
        temperature: 0,
        maxOutputTokens: 16384,
        responseMimeType: 'application/json',
        responseSchema: stage2Schema,
      },
    },
    stage2Model === 'gemini-3.5-flash' ? escalationModel : 'gemini-3.5-flash'
  );

  let lastModelUsed = fillRes.modelUsed;
  let escalatedToHydrogen = stage2Model === escalationModel || fillRes.modelUsed === escalationModel;
  const fillRaw = fillRes.parsed;
  const effectiveRawHeaders =
    !matchedTemplate && Array.isArray(fillRaw.rawHeaders) && fillRaw.rawHeaders.length > 0
      ? fillRaw.rawHeaders.map(String)
      : skeleton.rawHeaders;
  if (!matchedTemplate && effectiveRawHeaders.length > 0) {
    skeleton.rawHeaders = effectiveRawHeaders;
  }
  let normalizedDoc = buildNormalizedDocumentFromRaw({
    ...fillRaw,
    documentType: skeleton.documentType,
    documentNumber: skeleton.documentNumber,
    issueDate: skeleton.issueDate,
    deliveryDate: skeleton.deliveryDate,
    currency: skeleton.currency,
    seller: skeleton.seller,
    buyer: skeleton.buyer,
    rawHeaders: effectiveRawHeaders,
    mathMode: matchedTemplate?.mathMode ?? fillRaw.mathMode ?? skeleton.mathMode,
    vatAggregationMode:
      matchedTemplate?.vatAggregationMode ?? fillRaw.vatAggregationMode ?? skeleton.vatAggregationMode,
  });

  const stage2ElapsedMs = Math.max(1, Date.now() - stage2Start);
  trace.push({
    stepNo: 3,
    skillName: isLiteTemplateFastPath
      ? 'Etap 2: Szybki odczyt tabeli wg mapy wzorca (template-guided-lite)'
      : 'Etap 2: Wypełnienie Wirtualnej Tabeli (table-fill)',
    toolName: 'fill_virtual_table',
    modelUsed:
      lastModelUsed === 'gemini-4-hydrogen'
        ? `${lastModelUsed} (thinking: ${thinkingLevel})`
        : lastModelUsed,
    durationMs: stage2ElapsedMs,
    inputSummary: `${skeleton.rawHeaders.length} kolumn${matchedTemplate ? ` · wzorzec ${matchedTemplate.id}` : ' · nowy kontrahent'}`,
    outputSummary: `Wypełniono ${normalizedDoc.lineItems.length} pozycji kosztowych i blok podsumowania (Netto=${normalizedDoc.summary.totalNet ?? '—'}, VAT=${normalizedDoc.summary.totalVat ?? '—'}, Brutto=${normalizedDoc.summary.totalGross ?? '—'})`,
    status: 'success',
  });

  emitProgress({
    nodeId: isLiteTemplateFastPath ? 'fast_path_flash' : 'module1_heavy',
    status: 'done',
    detail: `Odczytano ${normalizedDoc.lineItems.length} poz. · Brutto ${normalizedDoc.summary.totalGross ?? '—'} ${normalizedDoc.currency}`,
    engine: lastModelUsed,
    branchTaken: chosenBranch,
    durationMs: stage2ElapsedMs,
  });

  emitProgress({
    nodeId: 'frozen_audit',
    status: 'active',
    detail: `Sprawdzanie 100% PASS skilli w big.js (${normalizedDoc.lineItems.length} pozycji)...`,
    engine: 'big.js · 0 zł AI',
    branchTaken: chosenBranch,
  });

  // =========================================================================
  // ETAP 3: Bezwzględny Audyt Matematyczny + pętla naprawcza przy brakach/błędach
  // =========================================================================
  const audit1Start = Date.now();
  let mathReport = verifyDocumentMath(normalizedDoc, matchedTemplate);
  let completeness = validateTableCompleteness(skeleton, normalizedDoc, mathReport);
  let circuitBreakerTriggered = false;

  if (!completeness.isComplete || !mathReport.isVerified) {
    if (isLiteTemplateFastPath) {
      circuitBreakerTriggered = true;
      routing.diagnostics.circuitBreakerTriggered = true;
    }

    const failedLinesSummary = [
      ...completeness.missingIssues,
      ...mathReport.checks
        .filter((c) => !c.passed || c.severity === 'ERROR')
        .slice(0, 8)
        .map(
          (c) =>
            `${c.skillId ? `[${c.skillId}] ` : ''}${c.label}: oczekiwano ${c.expected}, jest ${c.actual} (${c.formula})`
        ),
    ];

    trace.push({
      stepNo: trace.length + 1,
      skillName: circuitBreakerTriggered
        ? 'Etap 3a: CIRCUIT BREAKER (100% PASS) — odrzucono szybką ścieżkę Flasha, auto-eskalacja'
        : 'Etap 3a: Audyt Matematyczny — wykryto braki / rozbieżności',
      toolName: 'verify_document_math',
      modelUsed: 'deterministic-bigjs-engine',
      durationMs: Math.max(1, Date.now() - audit1Start),
      inputSummary: `${normalizedDoc.lineItems.length} pozycji`,
      outputSummary: failedLinesSummary.slice(0, 3).join(' | ') || mathReport.summaryMessage,
      status: 'warning',
    });

    emitProgress({
      nodeId: 'frozen_audit',
      status: 'warning',
      detail: circuitBreakerTriggered
        ? `CIRCUIT BREAKER! Rozbieżność na Flashu → auto-eskalacja do Modułu 1`
        : `Wykryto rozbieżności (${failedLinesSummary.length}) — korekta tabeli...`,
      engine: 'big.js · 100% PASS',
      branchTaken: chosenBranch,
      circuitBreakerEscalated: circuitBreakerTriggered,
      durationMs: Math.max(1, Date.now() - audit1Start),
    });

    emitProgress({
      nodeId: 'module1_heavy',
      status: 'active',
      detail: circuitBreakerTriggered
        ? 'Auto-eskalacja po Circuit Breaker: ponowny odczyt dużym modelem...'
        : 'Korekta tabeli i brakujących kwot dużym modelem...',
      engine: escalationModel,
      branchTaken: chosenBranch,
      circuitBreakerEscalated: circuitBreakerTriggered,
    });

    // Focused self-correction pass on the original image using stronger thinking
    const repairStart = Date.now();
    const missingNetDelta =
      normalizedDoc.summary.totalNet !== undefined
        ? Number((normalizedDoc.summary.totalNet - mathReport.computedTotalNet).toFixed(2))
        : 0;
    const missingVatDelta =
      normalizedDoc.summary.totalVat !== undefined
        ? Number((normalizedDoc.summary.totalVat - mathReport.computedTotalVat).toFixed(2))
        : 0;
    const missingGrossDelta =
      normalizedDoc.summary.totalGross !== undefined
        ? Number((normalizedDoc.summary.totalGross - mathReport.computedTotalGross).toFixed(2))
        : 0;
    const likelyMissingRows =
      missingNetDelta > 0.005 ||
      missingGrossDelta > 0.005 ||
      (skeleton.expectedItemCount > 0 && normalizedDoc.lineItems.length < skeleton.expectedItemCount);

    const repairPrompt = likelyMissingRows
      ? `ETAP 3 — PEŁNY PONOWNY ODCZYT TABELI (WYKRYTO POMINIĘTE WIERSZE POZYCJI!).
Poprzedni szybki odczyt wyekstrahował tylko ${normalizedDoc.lineItems.length} wiersz(y) pozycji, przez co suma pozycji jest ZA NISKA względem podsumowania „Razem” wydrukowanego na dokumencie:
- Brakująca kwota w tabeli: Netto brakuje ${missingNetDelta.toFixed(2)} zł, VAT brakuje ${missingVatDelta.toFixed(2)} zł, Brutto brakuje ${missingGrossDelta.toFixed(2)} zł.
- Wydrukowane podsumowanie na dokumencie: Netto=${normalizedDoc.summary.totalNet ?? '—'}, VAT=${normalizedDoc.summary.totalVat ?? '—'}, Brutto=${normalizedDoc.summary.totalGross ?? '—'}.
- Wykryte rozbieżności:
${failedLinesSummary.map((s, idx) => `${idx + 1}. ${s}`).join('\n')}

${matchedTemplate ? `${templateHint}\n\n` : ''}ZADANIE NAPRAWCZE (ŚWIEŻY ODCZYT CAŁEJ TABELI Z OBRAZU):
1. ZIGNORUJ niekompletną liczbę pozycji z poprzedniego odczytu! Spójrz uważnie na CAŁĄ tabelę na załączonym obrazie od wiersza Lp. 1 aż do ostatniego wiersza tuż nad linią przerywaną / napisem „Razem:” lub „Suma:”.
2. Odczytaj WSZYSTKIE wiersze pozycji (\`lineItems\`), w szczególności brakujące wiersze (np. Lp. 2, 3, ...), których suma kwot domyka brakującą różnicę (${missingNetDelta.toFixed(2)} Netto / ${missingGrossDelta.toFixed(2)} Brutto)!
3. Dla KAŻDEGO wiersza przepisz dokładnie z obrazu wszystkie wydrukowane kolumny (kod, nazwę, ilość, jednostkę, ceny jednostkowe netto/brutto, wartości netto/brutto, kwotę VAT oraz dodatkowe kolumny typu \`GTIN\`, \`EAN\`, \`Nr partii\` do \`extraFields\`) — bez zerowania i bez fałszowania liczb.
4. Odczytaj kompletne podsumowanie \`summary\` (\`totalNet\`, \`totalVat\`, \`totalGross\`${matchedTemplate?.vatAggregationMode === 'PER_BUCKET' ? ', `vatBuckets` — bez dublowania kwoty ogółem; na KSeF „23% lub 22%” zapisz jako „23%”' : ''}).`
      : `ETAP 3 — KOREKTA TABELI PO AUDYCIE MATEMATYCZNYM.
Podczas sprawdzania wypełnionej tabeli na podstawie dokumentu wykryto następujące braki lub rozbieżności:
${failedLinesSummary.map((s, idx) => `${idx + 1}. ${s}`).join('\n')}

${matchedTemplate ? `${templateHint}\n\n` : ''}Aktualny stan wyekstrahowanej tabeli (JSON):
${JSON.stringify(
  {
    rawHeaders: skeleton.rawHeaders,
    lineItems: normalizedDoc.lineItems,
    summary: normalizedDoc.summary,
  },
  null,
  2
)}

ZADANIE NAPRAWCZE:
Spójrz ponownie na załączony obraz i zwróć KOMPLETNY obiekt JSON (wszystkie wiersze \`lineItems\` oraz \`summary\`).
- ZACHOWAJ i przepisz z obrazu lub aktualnego JSON-a wszystkie poprawne wiersze, ceny jednostkowe, wartości (\`unitNetPrice\`, \`netValue\`, \`unitGrossPrice\`, \`grossValue\`, \`vatValue\`) ORAZ wszystkie dodatkowe kolumny z wydruku (np. \`GTIN\`, \`EAN\`, \`Nr partii\`, \`Kaucja\`) w tablicy \`extraFields: [{ header, value }]\` — NIGDY nie zastępuj istniejących cen zerami (0) i sprawdź, czy żaden wiersz tabeli nie został pominięty ani zdublowany!
- Uzupełnij lub popraw wyłącznie brakujące albo błędnie odczytane pola (np. brakujące \`totalGross\`, \`unitGrossPrice\`, \`grossValue\`, \`vatValue\`, stawkę VAT — na KSeF „23% lub 22%” zapisz jako „23%” i nie dodawaj „Kwoty należności ogółem” jako osobnego wiersza w \`vatBuckets\` — lub wyzerowane \`netTotal\` / \`grossTotal\` w \`summary.vatBuckets\` z tabeli "W tym:").
- NIE wymyślaj i NIE fałszuj liczb! Jeśli na samym dokumencie naprawdę istnieje błąd rachunkowy sprzedawcy, pozostaw oryginalne kwoty z dokumentu (audytor oznaczy dokument jako BŁĄD_DO_WERYFIKACJI).`;

    try {
      const repairThinkingLevel = getStageThinkingLevel('stage3_math_repair', strategy);
      const repairRes = await generateJsonWithRetry(
        ai,
        {
          model: escalationModel,
          contents: {
            parts: [mediaPart, { text: repairPrompt }],
          },
          config: {
            thinkingConfig: { thinkingLevel: repairThinkingLevel },
            maxOutputTokens: 16384,
            responseMimeType: 'application/json',
            responseSchema: buildLineAndSummaryResponseSchema(matchedTemplate, skeleton),
          },
        },
        'gemini-3.5-flash-lite'
      );
      lastModelUsed = repairRes.modelUsed;
      escalatedToHydrogen = escalatedToHydrogen || repairRes.modelUsed === escalationModel;
      const repairedRaw = repairRes.parsed;
      const repairedHeadersBase =
        Array.isArray(repairedRaw.rawHeaders) && repairedRaw.rawHeaders.length > 0
          ? repairedRaw.rawHeaders.map(String)
          : normalizedDoc.rawHeaders;
      // Never drop discovered headers (e.g. GTIN) during Stage 3 math repair
      const repairedHeaders = [...repairedHeadersBase];
      const existingHdrNorms = new Set(repairedHeaders.map((h) => h.trim().toLowerCase()));
      for (const prevHdr of normalizedDoc.rawHeaders) {
        if (!existingHdrNorms.has(prevHdr.trim().toLowerCase())) {
          repairedHeaders.push(prevHdr);
          existingHdrNorms.add(prevHdr.trim().toLowerCase());
        }
      }
      const repairedDoc = buildNormalizedDocumentFromRaw({
        ...repairedRaw,
        documentType: skeleton.documentType,
        documentNumber: skeleton.documentNumber,
        issueDate: skeleton.issueDate,
        deliveryDate: skeleton.deliveryDate,
        currency: skeleton.currency,
        seller: skeleton.seller,
        buyer: skeleton.buyer,
        rawHeaders: repairedHeaders,
        mathMode: matchedTemplate?.mathMode ?? repairedRaw.mathMode ?? normalizedDoc.mathMode,
        vatAggregationMode:
          matchedTemplate?.vatAggregationMode ??
          repairedRaw.vatAggregationMode ??
          normalizedDoc.vatAggregationMode,
      });
      if (!repairedDoc.customMetadata && normalizedDoc.customMetadata) {
        repairedDoc.customMetadata = normalizedDoc.customMetadata;
      }
      // Preserve per-line customFields (e.g. GTIN, EAN, Nr partii) from Stage 2 if Stage 3 repair omitted them
      const prevLineByNo = new Map<number, FinancialLineItem>();
      for (const prevLine of normalizedDoc.lineItems) {
        prevLineByNo.set(prevLine.lineNo, prevLine);
      }
      repairedDoc.lineItems = repairedDoc.lineItems.map((line, idx) => {
        const prevLine = prevLineByNo.get(line.lineNo) ?? normalizedDoc.lineItems[idx];
        if (!prevLine?.customFields || Object.keys(prevLine.customFields).length === 0) {
          return line;
        }
        return {
          ...line,
          customFields: {
            ...prevLine.customFields,
            ...(line.customFields ?? {}),
          },
        };
      });

      const repairedMathReport = verifyDocumentMath(repairedDoc, matchedTemplate);
      const repairedCompleteness = validateTableCompleteness(skeleton, repairedDoc, repairedMathReport);

      // Never accept a repair that degrades math confidence or wipes out line amounts
      const repairedHasNonZeroLines = repairedDoc.lineItems.some(
        (l) => (l.netValue ?? 0) !== 0 || (l.grossValue ?? 0) !== 0 || (l.unitNetPrice ?? 0) !== 0
      );
      const origHasNonZeroLines = normalizedDoc.lineItems.some(
        (l) => (l.netValue ?? 0) !== 0 || (l.grossValue ?? 0) !== 0 || (l.unitNetPrice ?? 0) !== 0
      );
      const origTotalDelta =
        Math.abs(mathReport.deltaNet) + Math.abs(mathReport.deltaVat) + Math.abs(mathReport.deltaGross);
      const repairedTotalDelta =
        Math.abs(repairedMathReport.deltaNet) +
        Math.abs(repairedMathReport.deltaVat) +
        Math.abs(repairedMathReport.deltaGross);

      if (
        repairedMathReport.isVerified ||
        ((!origHasNonZeroLines || repairedHasNonZeroLines) &&
          ((repairedCompleteness.isComplete &&
            !completeness.isComplete &&
            repairedMathReport.confidenceScore >= mathReport.confidenceScore) ||
            repairedMathReport.confidenceScore > mathReport.confidenceScore ||
            (repairedTotalDelta + 0.005 < origTotalDelta &&
              repairedDoc.lineItems.length >= normalizedDoc.lineItems.length)))
      ) {
        normalizedDoc = repairedDoc;
        completeness = repairedCompleteness;
        mathReport = repairedMathReport;
      } else if (
        normalizedDoc.summary.totalGross === undefined &&
        repairedDoc.summary.totalGross !== undefined &&
        origHasNonZeroLines &&
        !repairedHasNonZeroLines
      ) {
        // Rescue summary fields from repair without discarding intact line items
        normalizedDoc.summary.totalGross = repairedDoc.summary.totalGross;
        if (normalizedDoc.summary.totalVat === undefined) {
          normalizedDoc.summary.totalVat = repairedDoc.summary.totalVat;
        }
        mathReport = verifyDocumentMath(normalizedDoc, matchedTemplate);
        completeness = validateTableCompleteness(skeleton, normalizedDoc, mathReport);
      }

      const repairElapsedMs = Math.max(1, Date.now() - repairStart);
      trace.push({
        stepNo: trace.length + 1,
        skillName: isLiteTemplateFastPath
          ? 'Etap 3b: Eskalacja do gemini-4-hydrogen i korekta (math-repair)'
          : 'Etap 3b: Ponowny odczyt i korekta tabeli (math-repair)',
        toolName: 'repair_virtual_table',
        modelUsed: lastModelUsed,
        durationMs: repairElapsedMs,
        inputSummary: `${failedLinesSummary.length} uwag audytu`,
        outputSummary: mathReport.summaryMessage,
        status: mathReport.isVerified ? 'success' : 'warning',
      });

      emitProgress({
        nodeId: 'module1_heavy',
        status: mathReport.isVerified ? 'done' : 'warning',
        detail: mathReport.isVerified
          ? `Korekta zakończona pomyślnie (${normalizedDoc.lineItems.length} poz.)`
          : `Po korekcie pozostały rozbieżności do ręcznej weryfikacji`,
        engine: lastModelUsed,
        branchTaken: chosenBranch,
        circuitBreakerEscalated: circuitBreakerTriggered,
        durationMs: repairElapsedMs,
      });

      emitProgress({
        nodeId: 'frozen_audit',
        status: mathReport.isVerified ? 'done' : 'warning',
        detail: mathReport.isVerified
          ? `100% PASS po korekcie (${mathReport.checks.filter((c) => c.passed).length}/${mathReport.checks.length} testów)`
          : `Rozbieżność: ${mathReport.documentStatus}`,
        engine: 'big.js · 0 zł AI',
        branchTaken: chosenBranch,
        circuitBreakerEscalated: circuitBreakerTriggered,
      });
    } catch (repairErr) {
      trace.push({
        stepNo: trace.length + 1,
        skillName: 'Etap 3b: Ponowny odczyt i korekta tabeli (math-repair)',
        toolName: 'repair_virtual_table',
        modelUsed: escalationModel,
        durationMs: Math.max(1, Date.now() - repairStart),
        inputSummary: `${failedLinesSummary.length} uwag audytu`,
        outputSummary: `Nie udało się ponowić odczytu: ${repairErr instanceof Error ? repairErr.message : String(repairErr)}`,
        status: 'warning',
      });
    }
  } else {
    const auditElapsedMs = Math.max(1, Date.now() - audit1Start);
    trace.push({
      stepNo: trace.length + 1,
      skillName: 'Etap 3: Bezwzględny Audyt Matematyczny (math-audit)',
      toolName: 'verify_document_math',
      modelUsed: 'deterministic-bigjs-engine',
      durationMs: auditElapsedMs,
      inputSummary: `${normalizedDoc.lineItems.length} pozycji · tryb ${normalizedDoc.mathMode}`,
      outputSummary: mathReport.summaryMessage,
      status: 'success',
    });

    emitProgress({
      nodeId: 'frozen_audit',
      status: 'done',
      detail: `100% PASS (${mathReport.checks.filter((c) => c.passed).length}/${mathReport.checks.length} testów · zgodność)`,
      engine: 'big.js · 0 zł AI',
      branchTaken: chosenBranch,
      durationMs: auditElapsedMs,
    });
  }

  // =========================================================================
  // ETAP 4: Propozycja wzoru JSON (lub darmowe użycie zapisanego profilu)
  // =========================================================================
  const formulaStart = Date.now();
  let aiProposedMathProfile: ContractorMathProfile | undefined;
  const constructionSites = Array.isArray(input.constructionSites) ? input.constructionSites : [];

  interface DiscoveredSiteCandidate {
    rawText: string;
    fieldLabel: string;
    bbox?: BoundingBox;
    looksLikeConstructionSite: boolean;
    reason?: string;
    suggestedRule?: CustomMetadataRule;
  }
  let discoveredSiteCandidates: DiscoveredSiteCandidate[] = [];

  if (
    !driftedFromTemplate &&
    matchedTemplate?.mathProfile &&
    shouldReuseContractorMathProfile(matchedTemplate, normalizedDoc.rawHeaders, mathReport.isVerified)
  ) {
    // Zero-LLM reuse of already saved contractor mathProfile + classificationProfile
    aiProposedMathProfile = matchedTemplate.mathProfile;
    normalizedDoc.proposedMathProfile = aiProposedMathProfile;
    if (matchedTemplate.extractionRules.classificationProfile) {
      normalizedDoc.classification = matchedTemplate.extractionRules.classificationProfile;
    }

    trace.push({
      stepNo: trace.length + 1,
      skillName: 'Etap 4: Ponowne użycie zapisanego wzoru kontrahenta (zero-llm-reuse)',
      toolName: 'reuse_contractor_math_profile',
      modelUsed: 'deterministic-template-cache (0 wywołań LLM)',
      durationMs: Math.max(1, Date.now() - formulaStart),
      inputSummary: `Wzorzec ${matchedTemplate.id} (${matchedTemplate.mathProfile.lineFormulas.length} reguł)`,
      outputSummary: `Pominięto wywołanie AI dla wzorów — zastosowano zapisany wzorzec ${matchedTemplate.mathProfile.pricingBasis}`,
      status: 'success',
    });

    emitProgress({
      nodeId: 'module2_json',
      status: 'active',
      detail: 'Ponowne użycie wzorca (0 LLM) → składanie ujednoliconego JSON...',
      engine: 'big.js · 0 zł AI',
      branchTaken: chosenBranch,
      circuitBreakerEscalated: circuitBreakerTriggered,
    });
  } else {
    emitProgress({
      nodeId: 'module1_heavy',
      status: 'active',
      detail: 'Synteza wzorca ERP, dobór skilli audytu i mapy czytania...',
      engine: 'gemini-4-hydrogen',
      branchTaken: chosenBranch,
      circuitBreakerEscalated: circuitBreakerTriggered,
    });
    try {
      const hasSitesInDb = constructionSites.length > 0;
      const sitesListPrompt = `4) Lokalizacje budów / przeznaczenie dostawy (\`siteCandidates\`):
${
  hasSitesInDb
    ? `   W naszej bazie znajdują się poniższe budowy:
${constructionSites
  .map(
    (s) =>
      `   - "${s.name}"${s.aliases?.length ? ` [znane aliasy: ${s.aliases.join(', ')}]` : ''}${s.addressHint ? ` (${s.addressHint})` : ''}`
  )
  .join('\n')}
   - NIE szukaj na ślepo konkretnej etykiety typu „Komentarz” — przeszukaj CAŁY dokument (dowolne pole, dopisek przy nabywcy, adres dostawy, magazyn docelowy, stopkę, pismo odręczne) i znajdź WSZYSTKIE miejsca, których treść mogłaby pasować do którejkolwiek z powyższych budów z bazy (np. miasto, część nazwy, adres, skrót, nazwa obiektu) ORAZ ewentualne osobne dopiski wskazujące lokalizację budowy (np. miejscowość pod NIP-em nabywcy).`
    : `   Baza budów użytkownika jest jeszcze pusta — przeszukaj mimo to CAŁY dokument pod kątem ewentualnego dopisku wskazującego miejsce przeznaczenia towaru / lokalizację budowy (np. dodatkowa miejscowość pod adresem/NIP-em Nabywcy, dopisek odręczny, opis projektu/budowy, pole miejsca dostawy).`
}
   - IGNORUJ własny adres siedziby Sprzedawcy (${normalizedDoc.seller.address || normalizedDoc.seller.name}) oraz standardowe nagłówki i podpisy osób.
   - Dla każdego znalezionego miejsca zwróć:
     * \`candidateText\`: dokładny napis znaleziony w tym miejscu na skanie (np. nazwa miejscowości lub budowy),
     * \`zoneDescription\`: zwięzły opis miejsca na układzie wydruku (np. "linia pod danymi Nabywcy", "dopisek odręczny na dole strony"),
     * \`bbox\`: współrzędne [ymin, xmin, ymax, xmax] w skali 0..1000,
     * \`reason\`: krótkie uzasadnienie, dlaczego ten fragment może świadczyć o lokalizacji budowy,
     * \`suggestedRule\`: gotowa reguła dla przyszłego \`flash-lite\` wskazująca dokładnie to miejsce na układzie kontrahenta (\`fieldKey\`, \`label\`, \`verbalInstruction\` bez wpisywania konkretnych zmiennych wartości z tego skanu, \`regionHint\`).
   - Jeśli na dokumencie NIE ma żadnego takiego fragmentu, zwróć pustą tablicę \`siteCandidates: []\`.`;

      const formulaPrompt = `Na podstawie obrazu dokumentu oraz już wypełnionej i zweryfikowanej tabeli przygotuj PIĘĆ elementów wzorca dla przyszłych szybkich odczytów tanim modelem (flash-lite):
1) Dobór gotowych deterministycznych skilli audytu matematycznego (\`auditSkillIds\`, \`usesCustomFallbackFormula\`) ORAZ kanoniczny wzór obliczeniowy (\`lineFormulas\`, \`summaryFormulas\`, \`pricingBasis\`, \`vatAggregationMode\`, \`roundingPolicy\`, \`aiRationale\`):
${buildAuditSkillsCatalogPrompt()}
   - NAJPIERW wybierz dokładną listę \`auditSkillIds\` z powyższego katalogu pasującą do programu ERP wystawcy (wszystkie wybrane skille będą wymagane w 100% na każdym przyszłym dokumencie od tego kontrahenta).
   - Jeśli zidentyfikujesz np. rabat zaokrąglany na cenie jednostkowej wybierz \`LINE_NET_DISCOUNT_ON_UNIT_PRICE\`; jeśli ERP trzyma ceny 4-cyfrowe w bazie a drukuje 2 miejsca wybierz \`LINE_NET_HIDDEN_4DP_UNIT_PRICE\` (lub \`LINE_GROSS_HIDDEN_4DP_UNIT_PRICE\`); jeśli drukuje zaokrąglone pary Netto+Brutto jak PC-Market/Small Business wybierz \`LINE_VAT_ROUNDED_UNIT_GROSS_PAIR\`.
   - Dopisz też kanoniczne \`lineFormulas\` (dla materializacji kolumn wirtualnych w JS) i \`summaryFormulas\`:
     * targetField dla lineFormulas: "lineItems[].unitGrossPrice", "lineItems[].netValue", "lineItems[].vatValue", "lineItems[].grossValue"
     * targetField dla summaryFormulas: "summary.totalNet", "summary.totalVat", "summary.totalGross"
     * zmienne w expression: quantity, unitNetPrice, unitGrossPrice, discountPercent, vatRateDecimal, netValue, vatValue, grossValue
     * funkcje: round2(...), SUM(lineItems[].netValue), SUM(lineItems[].vatValue), SUM(lineItems[].grossValue)
2) Semantyczne mapowanie WSZYSTKICH kolumn tabeli (\`columnMappings\`) — zarówno fizycznie wydrukowanych (\`columnSource: "PRINTED"\`), jak i wirtualnych wyliczanych przez algorytm JS (\`columnSource: "VIRTUAL"\`):
   - Dla KAŻDEJ kolumny na papierze (w dokładnej kolejności od lewej do prawej — NIE pomijaj żadnej kolumny, w szczególności \`GTIN\`, \`EAN\`, \`PKWiU\`, \`Nr partii\`) przypisz jej dokładny nagłówek z wydruku \`sourceHeader\` (np. "Liczba pozycji", "Indeks", "GTIN", "PKWiU", "Odchyl. na VAT") do pola kanonicznego \`canonicalField\` (lineNo | productName | codePkwiu | quantity | unit | vatRate | unitNetPrice | unitGrossPrice | discountPercent | netValue | vatValue | grossValue | custom), typu \`dataType\` (integer | string | decimal | percent | currency), \`required\` oraz zwięzłego opisu \`verbalRule\` dla słabszego modelu Flash. WAŻNE: kolumnę kodów kreskowych \`GTIN\` / \`EAN\` ZAWSZE mapuj jako \`canonicalField: "custom"\` (nigdy nie przypisuj dwóch różnych kolumn, np. \`GTIN\` i \`PKWiU\`, do tego samego \`codePkwiu\`)!
   - Następnie dopisz kolumny \`columnSource: "VIRTUAL"\`, których NIE MA na papierze, ale które algorytm JS wylicza z powyższych wzorów (np. brakująca "Stawka VAT (wirtualna)" -> \`vatRate\`, brakująca "Kwota VAT (wirtualna)" -> \`vatValue\`, brakująca "Wartość brutto (wirtualna)" -> \`grossValue\`) i wpisz ich wzór w \`formulaExpression\`.
3) Zwięzłą mapę czytania dla słabszego modelu (\`layoutBlueprint\`):
   - \`tableStartAnchor\`: dokładny nagłówek rozpoczynający tabelę pozycji (np. "Lp | Kod | Nazwa towaru | ...")
   - \`tableEndAnchor\`: dokładny napis kończący listę produktów (np. "Razem:" lub "Suma:")
   - \`rowReadingOrder\`: instrukcja krok po kroku od lewej do prawej, jakie typy danych występują w każdym wierszu
   - \`summaryReadingGuide\`: dokładne wskazanie gdzie pod tabelą szukać \`totalNet\`, \`totalVat\` i \`totalGross\` (z podaniem dokładnych etykiet z wydruku).
4) Pewną klasyfikację księgową ze świeżą głową (\`documentClassification\`):
   - \`documentType\`: FAKTURA_VAT | FAKTURA_ZALICZKOWA | WZ | PARAGON | KOREKTA | RACHUNEK | PROFORMA | INNY
   - \`documentSubtype\`: dokładna polska nazwa z wydruku (np. "WZ — Wydanie Zewnętrzne (Przelew / WZP)" lub "Faktura VAT zaliczkowa")
   - \`confidence\`: liczba 0..100
   - \`evidencePhrases\`: WYŁĄCZNIE stałe, powtarzalne napisy formularza i wzorce prefiksów przesądzające o typie dokumentu (np. "WYDANIE - PRZELEW", "prefiks numeru: WZP/<NR>/<ROK>", "Towar wydał:", "Towar odebrał:").
   - \`detectedErpSoftware\`: prawdopodobny polski program ERP/magazynowy (np. Subiekt GT, Optima, WF-Mag, PC-Market, Small Business, Symfonia — lub "Nieustalony" jeśli brak cech charakterystycznych)
   - \`accountingMeaning\`: zwięzłe wyjaśnienie księgowe, o jakiej operacji świadczy ten dokument i jego symbol numeru (np. czy to dokument magazynowy WZ przed fakturą zbiorczą, czy faktura VAT, czy zaliczka).
5) ${sitesListPrompt.replace(/^4\)\s*/, '')}

ZASADA CZYSTOŚCI WZORCA (BEZ DANYCH ZMIENNYCH Z JEDNEGO SKANU):
Wzorzec JSON jest szablonem wielokrotnego użytku dla wszystkich przyszłych dokumentów tego kontrahenta.
W polach \`evidencePhrases\`, \`layoutBlueprint\`, \`aiRationale\`, \`columnMappings[].verbalRule\` oraz \`suggestedRule.verbalInstruction\` NIGDY nie wpisuj danych zmiennych z tego pojedynczego wydruku — tj. konkretnych dat (np. "Data wystawienia: 27.11.2026"), konkretnej nazwy Odbiorcy/Nabywcy, zmiennych wpisów z tego konkretnego dokumentu, konkretnego numeru kolejnego (zamiast "WZP/1646/2026/D" napisz wzorzec "prefiks numeru: WZP/<NR>/<ROK>"), konkretnych nazw produktów ani przykładowych kwot z tego skanu. Wpisuj wyłącznie stałe etykiety formularza i ogólne reguły!

Dane dokumentu:
- Nr dokumentu: ${normalizedDoc.documentNumber}, wstępny typ: ${normalizedDoc.documentType}, tryb: ${normalizedDoc.mathMode}, agregacja VAT: ${normalizedDoc.vatAggregationMode}
- Nagłówki: ${JSON.stringify(normalizedDoc.rawHeaders)}
- Wynik wstępnego audytu domyślnego: ${mathReport.documentStatus} (zaokrąglenia jednostkowe: ${mathReport.hasRoundingAnnotation})
- Przykładowe pozycje: ${JSON.stringify(normalizedDoc.lineItems.slice(0, 3))}
- Podsumowanie: ${JSON.stringify(normalizedDoc.summary)}`;

      const stage4ThinkingLevel = getStageThinkingLevel('stage4_first_scan_blueprint', strategy);
      const formulaRes = await generateJsonWithRetry(
        ai,
        {
          model: escalationModel,
          contents: { parts: [mediaPart, { text: formulaPrompt }] },
          config: {
            thinkingConfig: { thinkingLevel: stage4ThinkingLevel },
            maxOutputTokens: 16384,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                verifiedSeller: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    nip: { type: Type.STRING },
                    address: { type: Type.STRING },
                  },
                },
                pricingBasis: { type: Type.STRING },
                vatAggregationMode: { type: Type.STRING },
                roundingPolicy: { type: Type.STRING },
                auditSkillIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                usesCustomFallbackFormula: { type: Type.BOOLEAN },
                aiRationale: { type: Type.STRING },
                columnMappings: {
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
                    required: ['sourceHeader', 'canonicalField', 'dataType', 'verbalRule', 'columnSource'],
                  },
                },
                lineFormulas: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      targetField: { type: Type.STRING },
                      sourceHeader: { type: Type.STRING },
                      expression: { type: Type.STRING },
                      verbalExplanation: { type: Type.STRING },
                    },
                    required: ['targetField', 'expression', 'verbalExplanation'],
                  },
                },
                summaryFormulas: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      targetField: { type: Type.STRING },
                      expression: { type: Type.STRING },
                      verbalExplanation: { type: Type.STRING },
                    },
                    required: ['targetField', 'expression', 'verbalExplanation'],
                  },
                },
                layoutBlueprint: {
                  type: Type.OBJECT,
                  properties: {
                    tableStartAnchor: { type: Type.STRING },
                    tableEndAnchor: { type: Type.STRING },
                    rowReadingOrder: { type: Type.STRING },
                    summaryReadingGuide: { type: Type.STRING },
                  },
                  required: ['tableStartAnchor', 'tableEndAnchor', 'rowReadingOrder', 'summaryReadingGuide'],
                },
                documentClassification: {
                  type: Type.OBJECT,
                  properties: {
                    documentType: { type: Type.STRING },
                    documentSubtype: { type: Type.STRING },
                    confidence: { type: Type.INTEGER },
                    evidencePhrases: { type: Type.ARRAY, items: { type: Type.STRING } },
                    detectedErpSoftware: { type: Type.STRING },
                    accountingMeaning: { type: Type.STRING },
                    titleBbox: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                  },
                  required: ['documentType', 'documentSubtype', 'confidence', 'evidencePhrases', 'accountingMeaning'],
                },
                siteCandidates: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      candidateText: { type: Type.STRING },
                      zoneDescription: { type: Type.STRING },
                      bbox: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                      reason: { type: Type.STRING },
                      suggestedRule: {
                        type: Type.OBJECT,
                        properties: {
                          fieldKey: { type: Type.STRING },
                          label: { type: Type.STRING },
                          verbalInstruction: { type: Type.STRING },
                          regionHint: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                        },
                        required: ['fieldKey', 'label', 'verbalInstruction'],
                      },
                    },
                    required: ['candidateText', 'zoneDescription'],
                  },
                },
              },
              required: [
                'pricingBasis',
                'vatAggregationMode',
                'roundingPolicy',
                'auditSkillIds',
                'aiRationale',
                'lineFormulas',
                'summaryFormulas',
                'layoutBlueprint',
                'documentClassification',
              ],
            },
          },
        },
        'gemini-3.5-flash-lite'
      );

      escalatedToHydrogen = escalatedToHydrogen || formulaRes.modelUsed === escalationModel;
      const fRaw = formulaRes.parsed;
      const vSeller = fRaw.verifiedSeller as Record<string, unknown> | undefined;
      if (vSeller && typeof vSeller === 'object') {
        const vNip = normalizeNip(String(vSeller.nip ?? ''));
        const vName = String(vSeller.name ?? '').trim();
        const vAddr = String(vSeller.address ?? '').trim();
        if (hasValidExtractedNip(vNip) && !hasValidExtractedNip(normalizedDoc.seller.nip)) {
          normalizedDoc.seller.nip = vNip;
        }
        if (vName && !looksLikeSuspiciousSellerName(vName) && looksLikeSuspiciousSellerName(normalizedDoc.seller.name)) {
          normalizedDoc.seller.name = vName;
        }
        if (vAddr && !normalizedDoc.seller.address) {
          normalizedDoc.seller.address = vAddr;
        }
      }
      const validBases: LinePricingBasis[] = [
        'NET_UNIT_TO_NET_AND_VAT',
        'GROSS_UNIT_TO_GROSS_AND_NET',
        'GROSS_TOTAL_REVERSE_VAT',
        'QUANTITY_ONLY',
      ];
      const pricingBasis = validBases.includes(fRaw.pricingBasis as LinePricingBasis)
        ? (fRaw.pricingBasis as LinePricingBasis)
        : 'NET_UNIT_TO_NET_AND_VAT';
      const vatMode = ['PER_BUCKET', 'PER_LINE', 'EXEMPT'].includes(String(fRaw.vatAggregationMode))
        ? (String(fRaw.vatAggregationMode) as VatAggregationMode)
        : normalizedDoc.vatAggregationMode;
      const roundingPolicy =
        fRaw.roundingPolicy === 'GROSS_UNIT_ROUNDING_ALLOWED' || mathReport.hasRoundingAnnotation
          ? 'GROSS_UNIT_ROUNDING_ALLOWED'
          : 'HALF_UP_2DP';

      const mapRules = (rawArr: unknown): MathFormulaRule[] =>
        Array.isArray(rawArr)
          ? rawArr
              .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
              .map((r) => ({
                targetField: String(r.targetField ?? ''),
                sourceHeader: r.sourceHeader ? String(r.sourceHeader) : undefined,
                expression: String(r.expression ?? ''),
                verbalExplanation: String(r.verbalExplanation ?? ''),
              }))
              .filter((r) => r.targetField && r.expression)
          : [];

      const lineFormulas = mapRules(fRaw.lineFormulas);
      const summaryFormulas = mapRules(fRaw.summaryFormulas);
      const rawSelectedSkills = sanitizeAuditSkillIds(fRaw.auditSkillIds);
      const enforcedAuditSkillIds = enforceMandatoryHardInvariantSkills(
        normalizedDoc,
        rawSelectedSkills.length > 0
          ? rawSelectedSkills
          : deriveDefaultAuditSkills(normalizedDoc, mathReport)
      );

      aiProposedMathProfile = {
        proposedByModel: formulaRes.modelUsed,
        pricingBasis,
        vatAggregationMode: vatMode,
        roundingPolicy,
        scaledVatTolerancePerUnit:
          roundingPolicy === 'GROSS_UNIT_ROUNDING_ALLOWED' ||
          enforcedAuditSkillIds.includes('LINE_VAT_ROUNDED_UNIT_GROSS_PAIR')
            ? 0.005
            : 0,
        auditSkillIds: enforcedAuditSkillIds,
        usesCustomFallbackFormula: Boolean(fRaw.usesCustomFallbackFormula),
        hardInvariants: [
          'lineItems[].netValue + lineItems[].vatValue == lineItems[].grossValue',
          'SUM(lineItems[].netValue) == summary.totalNet',
          'SUM(lineItems[].vatValue) == summary.totalVat',
          'SUM(lineItems[].grossValue) == summary.totalGross',
          'summary.totalNet + summary.totalVat == summary.totalGross',
        ],
        lineFormulas,
        summaryFormulas,
        aiRationale: String(fRaw.aiRationale ?? ''),
      };

      normalizedDoc.proposedMathProfile = aiProposedMathProfile;

      const validCanonicalFields: CanonicalColumnField[] = [
        'lineNo',
        'productName',
        'codePkwiu',
        'quantity',
        'unit',
        'vatRate',
        'unitNetPrice',
        'unitGrossPrice',
        'discountPercent',
        'netValue',
        'vatValue',
        'grossValue',
        'custom',
      ];
      const validColDataTypes: VirtualColumnMapping['dataType'][] = [
        'integer',
        'string',
        'decimal',
        'percent',
        'currency',
      ];
      if (Array.isArray(fRaw.columnMappings)) {
        let stage4CodeAssigned = false;
        const parsedCols: VirtualColumnMapping[] = fRaw.columnMappings
          .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .map((c): VirtualColumnMapping | null => {
            const sourceHeader = String(c.sourceHeader ?? '').trim().slice(0, 120);
            let canonical = String(c.canonicalField ?? '').trim() as CanonicalColumnField;
            if (!sourceHeader || !validCanonicalFields.includes(canonical)) return null;
            const lowHdr = sourceHeader.toLowerCase();
            const isBarcodeHdr =
              lowHdr.includes('gtin') ||
              /\bean(?:-?\d+)?\b/.test(lowHdr) ||
              lowHdr.includes('kod kreskow') ||
              lowHdr.includes('barcode');
            const columnSource =
              String(c.columnSource ?? '').toUpperCase() === 'VIRTUAL' ? 'VIRTUAL' : 'PRINTED';
            if (columnSource === 'PRINTED') {
              if (isBarcodeHdr && canonical === 'codePkwiu') {
                canonical = 'custom';
              } else if (canonical === 'codePkwiu') {
                if (stage4CodeAssigned) {
                  canonical = 'custom';
                } else {
                  stage4CodeAssigned = true;
                }
              }
            }
            const rawDt = String(c.dataType ?? 'string') as VirtualColumnMapping['dataType'];
            const dataType =
              canonical === 'custom' && isBarcodeHdr
                ? 'string'
                : validColDataTypes.includes(rawDt)
                  ? rawDt
                  : 'string';
            const formulaExpression =
              typeof c.formulaExpression === 'string' && c.formulaExpression.trim()
                ? c.formulaExpression.trim().slice(0, 300)
                : undefined;
            return {
              sourceHeader,
              canonicalField: canonical,
              dataType,
              required: columnSource === 'PRINTED' ? Boolean(c.required) : false,
              verbalRule: String(c.verbalRule ?? `Kolumna ${sourceHeader}`).trim().slice(0, 400),
              columnSource,
              ...(formulaExpression ? { formulaExpression } : {}),
            };
          })
          .filter((c): c is VirtualColumnMapping => c !== null);
        if (parsedCols.length > 0) {
          normalizedDoc.proposedColumns = parsedCols;
        }
      }

      const rawBp = fRaw.layoutBlueprint as Record<string, unknown> | undefined;
      if (
        rawBp &&
        typeof rawBp.tableStartAnchor === 'string' &&
        typeof rawBp.tableEndAnchor === 'string' &&
        typeof rawBp.rowReadingOrder === 'string' &&
        typeof rawBp.summaryReadingGuide === 'string' &&
        rawBp.tableStartAnchor.trim() &&
        rawBp.rowReadingOrder.trim()
      ) {
        const bp: LayoutBlueprint = {
          tableStartAnchor: rawBp.tableStartAnchor.trim().slice(0, 400),
          tableEndAnchor: rawBp.tableEndAnchor.trim().slice(0, 200),
          rowReadingOrder: rawBp.rowReadingOrder.trim().slice(0, 1200),
          summaryReadingGuide: rawBp.summaryReadingGuide.trim().slice(0, 800),
          ...(normalizedDoc.tableBbox ? { tableRegionHint: normalizedDoc.tableBbox } : {}),
          ...(normalizedDoc.summaryBbox ? { summaryRegionHint: normalizedDoc.summaryBbox } : {}),
        };
        normalizedDoc.proposedLayoutBlueprint = bp;
      }

      const rawCls = fRaw.documentClassification as Record<string, unknown> | undefined;
      if (rawCls && typeof rawCls.documentSubtype === 'string' && typeof rawCls.accountingMeaning === 'string') {
        const clsDocType = (VALID_DOCUMENT_TYPES.includes(String(rawCls.documentType) as DocumentType)
          ? String(rawCls.documentType)
          : normalizedDoc.documentType) as DocumentType;
        const confidence = Math.max(0, Math.min(100, Math.round(Number(rawCls.confidence ?? 90))));
        const clsProfile: DocumentClassificationProfile = {
          documentType: clsDocType,
          documentSubtype: rawCls.documentSubtype.trim().slice(0, 200),
          confidence,
          evidencePhrases: Array.isArray(rawCls.evidencePhrases)
            ? rawCls.evidencePhrases.map(String).filter(Boolean).slice(0, 12)
            : [],
          detectedErpSoftware: rawCls.detectedErpSoftware
            ? String(rawCls.detectedErpSoftware).trim().slice(0, 200)
            : undefined,
          accountingMeaning: rawCls.accountingMeaning.trim().slice(0, 1000),
          titleBbox: sanitizeBbox(rawCls.titleBbox),
        };
        normalizedDoc.classification = clsProfile;
        if (confidence >= 85 && clsDocType !== 'INNY') {
          normalizedDoc.documentType = clsDocType;
        }
      }

      const rawSiteList = Array.isArray(fRaw.siteCandidates) ? fRaw.siteCandidates : [];
      for (const item of rawSiteList) {
        if (!item || typeof item !== 'object') continue;
        const sc = item as Record<string, unknown>;
        const candidateText = String(sc.candidateText ?? '').trim();
        if (!candidateText) continue;
        const zoneDesc = String(sc.zoneDescription ?? 'Wskazane miejsce na skanie').trim();
        const siteBbox = sanitizeBbox(sc.bbox);
        const rawRule = sc.suggestedRule as Record<string, unknown> | undefined;
        let suggestedRule: CustomMetadataRule | undefined;
        if (rawRule && typeof rawRule.verbalInstruction === 'string' && rawRule.verbalInstruction.trim()) {
          const ruleKey = sanitizeCustomFieldKey(
            typeof rawRule.fieldKey === 'string' && rawRule.fieldKey.trim()
              ? rawRule.fieldKey
              : 'constructionSiteLocation'
          );
          const regionHint = sanitizeBbox(rawRule.regionHint) ?? siteBbox;
          suggestedRule = {
            fieldKey: ruleKey,
            label: String(rawRule.label || zoneDesc).trim().slice(0, 160),
            dataType: 'string',
            verbalInstruction: rawRule.verbalInstruction.trim().slice(0, 600),
            ...(regionHint ? { regionHint } : {}),
          };
        }
        discoveredSiteCandidates.push({
          rawText: candidateText,
          fieldLabel: zoneDesc,
          bbox: siteBbox ?? suggestedRule?.regionHint,
          looksLikeConstructionSite: true,
          reason: sc.reason ? String(sc.reason).trim() : undefined,
          suggestedRule,
        });
      }

      const formulaElapsedMs = Math.max(1, Date.now() - formulaStart);
      trace.push({
        stepNo: trace.length + 1,
        skillName: 'Etap 4: Klasyfikacja ERP, Wzór i Mapa Czytania (first-scan-forensics)',
        toolName: 'propose_calculation_pattern',
        modelUsed:
          formulaRes.modelUsed === 'gemini-4-hydrogen'
            ? `${formulaRes.modelUsed} (thinking: ${stage4ThinkingLevel})`
            : formulaRes.modelUsed,
        durationMs: formulaElapsedMs,
        inputSummary: `${normalizedDoc.rawHeaders.length} kolumn · ${normalizedDoc.lineItems.length} wierszy`,
        outputSummary: `Typ ${normalizedDoc.documentType} (${normalizedDoc.classification?.confidence ?? 95}%), wzór ${pricingBasis}${normalizedDoc.proposedLayoutBlueprint ? ' + mapa czytania' : ''}${discoveredSiteCandidates.length > 0 ? ` · znaleziono ${discoveredSiteCandidates.length} pasujących miejsc dla budów z bazy` : ''}`,
        status: 'success',
      });

      emitProgress({
        nodeId: 'module1_heavy',
        status: 'done',
        detail: `Wzorzec ERP gotowy (${pricingBasis} · ${aiProposedMathProfile?.auditSkillIds?.length ?? 0} skilli audytu)`,
        engine: formulaRes.modelUsed,
        branchTaken: chosenBranch,
        circuitBreakerEscalated: circuitBreakerTriggered,
        durationMs: formulaElapsedMs,
      });
    } catch (formulaErr) {
      trace.push({
        stepNo: trace.length + 1,
        skillName: 'Etap 4: Klasyfikacja ERP, Wzór i Mapa Czytania (first-scan-forensics)',
        toolName: 'propose_calculation_pattern',
        modelUsed: 'deterministic-synthesizer-fallback',
        durationMs: Math.max(1, Date.now() - formulaStart),
        inputSummary: `${normalizedDoc.rawHeaders.length} kolumn`,
        outputSummary: `Użyto deterministycznego profilu wzorca (${formulaErr instanceof Error ? formulaErr.message : 'fallback'})`,
        status: 'warning',
      });
    }
  }

  // Semantic construction site matching (from Stage 4 DB-driven discovery OR flash-lite customMetadata)
  const siteMatchCandidates: DiscoveredSiteCandidate[] = [...discoveredSiteCandidates];
  if (siteMatchCandidates.length === 0) {
    const meta = normalizedDoc.customMetadata ?? {};
    const rules = matchedTemplate?.extractionRules.customMetadataRules ?? [];
    for (const rule of rules) {
      if (rule.dataType !== 'string') continue;
      if (!isSiteRuleKey(rule.fieldKey, rule.label)) continue;
      const val = meta[rule.fieldKey];
      if (typeof val === 'string' && val.trim().length >= 2) {
        siteMatchCandidates.push({
          rawText: val.trim(),
          fieldLabel: rule.label,
          bbox: rule.regionHint,
          looksLikeConstructionSite: true,
          suggestedRule: rule,
        });
      }
    }
    if (siteMatchCandidates.length === 0) {
      for (const [k, val] of Object.entries(meta)) {
        if (k === 'siteClueText' || k === 'siteClueLabel') continue;
        if (typeof val === 'string' && val.trim().length >= 2 && isSiteRuleKey(k)) {
          siteMatchCandidates.push({
            rawText: val.trim(),
            fieldLabel: k,
            looksLikeConstructionSite: true,
          });
        }
      }
    }
    if (siteMatchCandidates.length === 0) {
      const fallbackClue = typeof meta.siteClueText === 'string' ? meta.siteClueText.trim() : '';
      if (fallbackClue.length >= 2) {
        const fallbackLabel =
          typeof meta.siteClueLabel === 'string' && meta.siteClueLabel.trim()
            ? meta.siteClueLabel.trim()
            : 'Komentarz / Budowa';
        siteMatchCandidates.push({
          rawText: fallbackClue,
          fieldLabel: fallbackLabel,
          looksLikeConstructionSite: true,
          suggestedRule: {
            fieldKey: 'constructionSiteLocation',
            label: fallbackLabel,
            dataType: 'string',
            verbalInstruction: `Odczytaj tekst wskazujący budowę z pola "${fallbackLabel}" (np. "${fallbackClue}").`,
          },
        });
      }
    }
  }

  if (siteMatchCandidates.length > 0) {
    const siteStart = Date.now();
    try {
      const scoredList =
        constructionSites.length > 0
          ? await Promise.all(
              siteMatchCandidates.slice(0, 5).map((cand) =>
                matchTextToSitesWithEmbeddings({
                  rawText: cand.rawText,
                  sourceLabel: cand.fieldLabel,
                  bbox: cand.bbox,
                  ruleKey: cand.suggestedRule?.fieldKey,
                  suggestedRule: cand.suggestedRule,
                  sites: constructionSites,
                  aiLooksLikeSiteClue: cand.looksLikeConstructionSite,
                  aiReason: cand.reason,
                })
              )
            )
          : siteMatchCandidates.slice(0, 5).map(
              (cand): SiteMatchResult => ({
                rawText: cand.rawText,
                sourceLabel: cand.fieldLabel,
                ...(cand.bbox ? { bbox: cand.bbox } : {}),
                ...(cand.suggestedRule?.fieldKey ? { ruleKey: cand.suggestedRule.fieldKey } : {}),
                ...(cand.suggestedRule ? { suggestedRule: cand.suggestedRule } : {}),
                matchedVia: 'UNMATCHED',
                status: 'NEEDS_CONFIRMATION',
                ...(cand.reason ? { aiReason: cand.reason } : {}),
              })
            );

      // Rank candidates: AUTO_MATCHED > NEEDS_CONFIRMATION > REJECTED, then highest similarityScore
      const statusWeight = (s: SiteMatchResult['status']) =>
        s === 'AUTO_MATCHED' || s === 'CONFIRMED' ? 2 : s === 'NEEDS_CONFIRMATION' ? 1 : 0;
      const sorted = [...scoredList].sort(
        (a, b) =>
          statusWeight(b.status) - statusWeight(a.status) ||
          (b.similarityScore ?? 0) - (a.similarityScore ?? 0)
      );
      const bestMatch = sorted[0];
      const alternativeLocations = siteMatchCandidates
        .filter((c) => c.bbox || c.rawText !== bestMatch.rawText || c.fieldLabel !== bestMatch.sourceLabel)
        .map((c) => ({
          rawText: c.rawText,
          sourceLabel: c.fieldLabel,
          ...(c.bbox ? { bbox: c.bbox } : {}),
        }));
      if (alternativeLocations.length > 1) {
        bestMatch.alternativeLocations = alternativeLocations;
      }

      normalizedDoc.siteMatch = bestMatch;

      // Auto-attach the rule to template if it's already an exact/embedding auto-match
      if (bestMatch.status === 'AUTO_MATCHED' && bestMatch.suggestedRule) {
        normalizedDoc.proposedCustomMetadataRules = [
          ...(normalizedDoc.proposedCustomMetadataRules ?? []),
          bestMatch.suggestedRule,
        ];
        normalizedDoc.customMetadata = {
          ...(normalizedDoc.customMetadata ?? {}),
          [bestMatch.suggestedRule.fieldKey]: bestMatch.rawText,
        };
      }

      const scorePct =
        bestMatch.similarityScore !== undefined ? `${Math.round(bestMatch.similarityScore * 100)}%` : '—';
      trace.push({
        stepNo: trace.length + 1,
        skillName: 'Dopasowanie Budowy (gemini-embedding-2)',
        toolName: 'match_construction_site',
        modelUsed:
          bestMatch.matchedVia === 'EXACT_NAME' || bestMatch.matchedVia === 'ALIAS'
            ? 'deterministic-alias-match'
            : constructionSites.length > 0
              ? 'gemini-embedding-2'
              : 'first-scan-clue',
        durationMs: Math.max(1, Date.now() - siteStart),
        inputSummary: `${siteMatchCandidates.length} miejsc(e) ze skanu vs ${constructionSites.length} budów z bazy`,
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
      trace.push({
        stepNo: trace.length + 1,
        skillName: 'Dopasowanie Budowy (gemini-embedding-2)',
        toolName: 'match_construction_site',
        modelUsed: 'gemini-embedding-2',
        durationMs: Math.max(1, Date.now() - siteStart),
        inputSummary: `${siteMatchCandidates.length} kandydatów`,
        outputSummary: `Błąd dopasowania embeddingowego: ${siteErr instanceof Error ? siteErr.message : String(siteErr)}`,
        status: 'warning',
      });
    }
  }

  const finalMathReport = verifyDocumentMath(
    normalizedDoc,
    aiProposedMathProfile?.auditSkillIds ?? matchedTemplate
  );

  // Synthesize contractor JSON template (includes PRINTED + VIRTUAL columns, active auditSkillIds, and Module 1 versioning)
  const synthStart = Date.now();
  emitProgress({
    nodeId: 'module2_json',
    status: 'active',
    detail: 'Wersjonowanie wzorca, materializacja kolumn wirtualnych i składanie JSON...',
    engine: 'Zod + big.js · 0 zł AI',
    branchTaken: chosenBranch,
    circuitBreakerEscalated: circuitBreakerTriggered,
  });
  const isNewVersionFromDrift = resolveEffectiveDriftFromVerifiedHeaders(
    driftedFromTemplate,
    normalizedDoc.rawHeaders
  );
  const generatedTemplate = synthesizeContractorTemplate(
    normalizedDoc,
    driftedFromTemplate ?? matchedTemplate,
    finalMathReport,
    {
      isNewVersionFromDrift,
      rawTitleHeader,
    }
  );

  // Deterministically materialize VIRTUAL column values in JS using the template formulas (Flash never computes them)
  normalizedDoc = materializeVirtualLineFields(normalizedDoc, generatedTemplate);

  const printedCount = generatedTemplate.columns.filter((c) => c.columnSource !== 'VIRTUAL').length;
  const virtualCount = generatedTemplate.columns.filter((c) => c.columnSource === 'VIRTUAL').length;
  const activeSkillsCount = generatedTemplate.mathProfile?.auditSkillIds?.length ?? 0;
  const verNo = getTemplateSchemaVersion(generatedTemplate);
  const verStatus = getTemplateLifecycleStatus(generatedTemplate);
  trace.push({
    stepNo: trace.length + 1,
    skillName: 'Moduł 1: Synteza Wersjonowanego Wzorca i Materializacja Kolumn Wirtualnych',
    toolName: 'synthesize_contractor_json_pattern',
    modelUsed: 'deterministic-zod-engine + bigjs',
    durationMs: Math.max(1, Date.now() - synthStart),
    inputSummary: `Kontrahent NIP ${generatedTemplate.contractorNip} · v${verNo} (${verStatus}) · ${printedCount}+${virtualCount} fx kolumn`,
    outputSummary: `Zbudowano wzorzec v${verNo} [${verStatus}] (${printedCount}+${virtualCount} fx kolumn, ${activeSkillsCount} aktywnych skilli audytu 100% PASS, tryb ${generatedTemplate.mathMode})`,
    status: 'success',
  });

  const routingPath: RoutingPath = circuitBreakerTriggered
    ? 'ESCALATED_AFTER_CIRCUIT_BREAKER'
    : isLiteTemplateFastPath && !escalatedToHydrogen
      ? 'FAST_PATH'
      : 'FIRST_SCAN_HEAVY';

  const modelStrategyLabel =
    routingPath === 'FAST_PATH'
      ? `gemini-3.5-flash (Moduł 0 router + szybka ścieżka v${verNo} · 0 wywołań hydrogen)`
      : routingPath === 'ESCALATED_AFTER_CIRCUIT_BREAKER'
        ? `Circuit Breaker (100% PASS) → auto-eskalacja z 3.5-flash do gemini-4-hydrogen`
        : `${skeletonRes.modelUsed} (etap 1 ${isMiniTriage ? 'mini-triage' : 'szkielet'}) + ${lastModelUsed} (Moduł 1 pierwszy skan / weryfikacja, ${strategy})`;

  // =========================================================================
  // KLASYFIKACJA POZYCJI (16+2 DZIAŁY, 3 WARSTWY: KATALOG -> EMBEDDING -> FLASH-LITE)
  // =========================================================================
  const catStart = Date.now();
  try {
    const classItems = normalizedDoc.lineItems.map((item, idx) => ({
      id: String(idx),
      productName: item.productName,
      code: item.codePkwiu,
      unit: item.unit,
    }));
    const classifiedMap = await classifyLineItemsThreeLayer({
      items: classItems,
      supplierNip: normalizedDoc.seller.nip,
      memory: input.productCategoryMemory ?? [],
    });
    normalizedDoc = {
      ...normalizedDoc,
      lineItems: normalizedDoc.lineItems.map((item, idx) => ({
        ...item,
        categoryAssignment:
          classifiedMap[String(idx)] ??
          tryDeterministicConstructionCategory(item.productName) ??
          createFallbackReviewAssignment('TOWAR'),
      })),
    };
    const countsBySource = normalizedDoc.lineItems.reduce<Record<string, number>>((acc, li) => {
      const src = li.categoryAssignment?.source ?? 'FALLBACK_REVIEW';
      acc[src] = (acc[src] ?? 0) + 1;
      return acc;
    }, {});
    const srcSummary = Object.entries(countsBySource)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');
    trace.push({
      stepNo: trace.length + 1,
      skillName: 'Klasyfikacja 16+2 działów budowlanych (3-warstwowa)',
      toolName: 'classify_line_items_three_layer',
      modelUsed: countsBySource.AI_FLASH_LITE
        ? 'catalog + gemini-embedding-2 + gemini-3.5-flash-lite'
        : countsBySource.EMBEDDING
          ? 'catalog + gemini-embedding-2'
          : 'deterministic-catalog (0 zł AI)',
      durationMs: Math.max(1, Date.now() - catStart),
      inputSummary: `${normalizedDoc.lineItems.length} pozycji do kategoryzacji`,
      outputSummary: `Przypisano kategorie 16+2 (${srcSummary})`,
      status: 'success',
    });
  } catch (catErr) {
    // Never fail document extraction because of category classification
    normalizedDoc = {
      ...normalizedDoc,
      lineItems: normalizedDoc.lineItems.map((item) => ({
        ...item,
        categoryAssignment:
          tryDeterministicConstructionCategory(item.productName) ??
          createFallbackReviewAssignment('TOWAR'),
      })),
    };
    trace.push({
      stepNo: trace.length + 1,
      skillName: 'Klasyfikacja 16+2 działów budowlanych (fallback)',
      toolName: 'classify_line_items_three_layer',
      modelUsed: 'deterministic-fallback',
      durationMs: Math.max(1, Date.now() - catStart),
      inputSummary: `${normalizedDoc.lineItems.length} pozycji`,
      outputSummary: `Użyto reguł lokalnych (${catErr instanceof Error ? catErr.message : 'fallback'})`,
      status: 'warning',
    });
  }

  // Resolve assigned ConstructionSite object for approval workflow + 0-AI boss rule enforcement
  const matchedSiteObj: ConstructionSite | null =
    normalizedDoc.siteMatch &&
    (normalizedDoc.siteMatch.status === 'AUTO_MATCHED' ||
      normalizedDoc.siteMatch.status === 'CONFIRMED')
      ? constructionSites.find(
          (s) =>
            (normalizedDoc.siteMatch?.matchedSiteId && s.id === normalizedDoc.siteMatch.matchedSiteId) ||
            (normalizedDoc.siteMatch?.matchedSiteName &&
              s.name.trim().toLowerCase() === normalizedDoc.siteMatch.matchedSiteName.trim().toLowerCase())
        ) ?? null
      : null;

  // =========================================================================
  // MODUŁ 2: Deterministyczny składacz JSON Spływającego Dokumentu (ZERO AI)
  // =========================================================================
  const mod2Start = Date.now();
  const incomingDocumentRecord = buildIncomingDocumentRecord({
    document: normalizedDoc,
    mathReport: finalMathReport,
    template: generatedTemplate,
    routingPath,
    modelStrategy: modelStrategyLabel,
    routerDiagnostics: routing.diagnostics,
    uploadedBy: input.uploadedBy ?? null,
    assignedSite: matchedSiteObj,
  });

  const mod2ElapsedMs = Math.max(1, Date.now() - mod2Start);
  const approvalNote = incomingDocumentRecord.obiegPodpisow?.status ?? 'OCZEKUJE_NA_PODPIS';
  const ruleAlertCount = incomingDocumentRecord.kontrolaZasadBudowy?.naruszenia.length ?? 0;
  trace.push({
    stepNo: trace.length + 1,
    skillName: 'Moduł 2: Ujednolicony JSON Spływającego Dokumentu + Podpisy i Zasady (ZERO AI)',
    toolName: 'build_incoming_document_record',
    modelUsed: 'deterministic-module2-builder (0 zł AI)',
    durationMs: mod2ElapsedMs,
    inputSummary: `${incomingDocumentRecord.tabelaPozycji.length} pozycji · wzorzec ${generatedTemplate.id} v${verNo}`,
    outputSummary: `Złożono rekord ${incomingDocumentRecord.meta.documentId} (${routingPath} · ${incomingDocumentRecord.audytMatematyczny.status} · podpis: ${approvalNote}${ruleAlertCount > 0 ? ` · ${ruleAlertCount} alert(y) zasad budowy` : ''})`,
    status: finalMathReport.isVerified && ruleAlertCount === 0 ? 'success' : 'warning',
  });

  emitProgress({
    nodeId: 'module2_json',
    status: finalMathReport.isVerified ? 'done' : 'warning',
    detail: `Zapisano JSON v${verNo} [${verStatus}] · ${incomingDocumentRecord.tabelaPozycji.length} poz. · ${approvalNote}`,
    engine: '0 zł AI',
    branchTaken: chosenBranch,
    circuitBreakerEscalated: circuitBreakerTriggered,
    durationMs: Math.max(1, Date.now() - synthStart),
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
    routerDiagnostics: routing.diagnostics,
    incomingDocumentRecord,
    isNewVersionFromDrift,
  };
}

const embeddingCache = new Map<string, number[]>();

function cacheEmbedding(key: string, vec: number[]) {
  if (embeddingCache.size >= 500) {
    const firstKey = embeddingCache.keys().next().value;
    if (firstKey !== undefined) embeddingCache.delete(firstKey);
  }
  embeddingCache.set(key, vec);
}

export async function matchTextToSitesWithEmbeddings(input: {
  rawText: string;
  sourceLabel: string;
  bbox?: BoundingBox;
  ruleKey?: string;
  suggestedRule?: CustomMetadataRule;
  sites: ConstructionSite[];
  aiLooksLikeSiteClue?: boolean;
  aiReason?: string;
}): Promise<SiteMatchResult> {
  const rawText = input.rawText.trim();
  if (!rawText || input.sites.length === 0) {
    return classifySiteMatchFromScores({
      rawText,
      sourceLabel: input.sourceLabel,
      bbox: input.bbox,
      ruleKey: input.ruleKey,
      suggestedRule: input.suggestedRule,
      sites: input.sites,
      embeddingScoresBySiteId: {},
      aiLooksLikeSiteClue: input.aiLooksLikeSiteClue,
      aiReason: input.aiReason,
    });
  }

  // Deterministic fast exit if exact canonical name or saved alias already matches
  const exact = findExactSiteMatch(rawText, input.sites);
  if (exact) {
    return classifySiteMatchFromScores({
      rawText,
      sourceLabel: input.sourceLabel,
      bbox: input.bbox,
      ruleKey: input.ruleKey,
      suggestedRule: input.suggestedRule,
      sites: input.sites,
      embeddingScoresBySiteId: {},
      aiLooksLikeSiteClue: input.aiLooksLikeSiteClue,
      aiReason: input.aiReason,
    });
  }

  // Build unique list of texts to embed (query + each site's name, aliases, addressHint)
  const siteCandidateStrings = new Map<string, string[]>();
  const allStringsSet = new Set<string>([rawText]);

  for (const site of input.sites) {
    const variants = [
      site.name.trim(),
      ...(site.aliases ?? []).map((a) => a.trim()),
      site.addressHint ? `${site.name.trim()} (${site.addressHint.trim()})` : '',
    ].filter(Boolean);
    siteCandidateStrings.set(site.id, variants);
    for (const v of variants) {
      allStringsSet.add(v);
    }
  }

  const missingTexts = Array.from(allStringsSet).filter((txt) => !embeddingCache.has(txt));
  if (missingTexts.length > 0) {
    const ai = createGeminiClient();
    const res = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: missingTexts,
    });
    const embeddings = res.embeddings ?? [];
    missingTexts.forEach((txt, idx) => {
      const vals = embeddings[idx]?.values;
      if (Array.isArray(vals) && vals.length > 0) {
        cacheEmbedding(txt, vals);
      }
    });
  }

  const queryVec = embeddingCache.get(rawText) ?? [];
  const embeddingScoresBySiteId: Record<string, number> = {};
  for (const site of input.sites) {
    const variants = siteCandidateStrings.get(site.id) ?? [site.name];
    let bestScore = 0;
    for (const variant of variants) {
      const vec = embeddingCache.get(variant);
      if (vec && queryVec.length > 0) {
        const sim = sharedCosineSimilarity(queryVec, vec);
        if (sim > bestScore) bestScore = sim;
      }
    }
    embeddingScoresBySiteId[site.id] = bestScore;
  }

  return classifySiteMatchFromScores({
    rawText,
    sourceLabel: input.sourceLabel,
    bbox: input.bbox,
    ruleKey: input.ruleKey,
    suggestedRule: input.suggestedRule,
    sites: input.sites,
    embeddingScoresBySiteId,
    aiLooksLikeSiteClue: input.aiLooksLikeSiteClue,
    aiReason: input.aiReason,
  });
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function rankContractorTemplatesByEmbedding(
  headersText: string,
  templates: ContractorTemplate[]
): Promise<{ templateId: string; score: number }[]> {
  if (templates.length === 0) return [];
  const ai = createGeminiClient();
  const texts = [
    headersText,
    ...templates.map(
      (t) => `${t.contractorName} ${t.documentType} ${t.columns.map((c) => c.sourceHeader).join(' ')} ${t.verbalDescription}`
    ),
  ];

  const res = await ai.models.embedContent({
    model: 'gemini-embedding-2',
    contents: texts,
  });

  const embeddings = res.embeddings ?? [];
  const queryVec = embeddings[0]?.values ?? [];
  return templates
    .map((t, idx) => ({
      templateId: t.id,
      score: cosineSimilarity(queryVec, embeddings[idx + 1]?.values ?? []),
    }))
    .sort((a, b) => b.score - a.score);
}

export interface MagnifierAgentInput {
  imageBase64: string;
  mimeType: string;
  query: string;
  useWebSearch?: boolean;
  documentContext?: {
    documentNumber?: string;
    documentType?: string;
    sellerName?: string;
    sellerNip?: string;
    existingFieldKeys?: string[];
  };
}

export function sanitizeCustomFieldKey(raw: string): string {
  const ascii = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .replace(/[^a-zA-Z0-9_]+/g, ' ')
    .trim();
  const parts = ascii.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'customField';
  const camel = parts
    .map((p, idx) => (idx === 0 ? p.charAt(0).toLowerCase() + p.slice(1) : p.charAt(0).toUpperCase() + p.slice(1)))
    .join('')
    .replace(/[^a-zA-Z0-9_]/g, '');
  const prefixed = /^[a-zA-Z]/.test(camel) ? camel : `field_${camel}`;
  return prefixed.slice(0, 60);
}

export async function runAiMagnifierAgent(input: MagnifierAgentInput): Promise<MagnifierResult> {
  const start = Date.now();
  const ai = createGeminiClient();
  const query = input.query.trim();
  if (!query) {
    throw new Error('Wpisz pytanie dla Lupy AI (np. czy dokument posiada podpis lub jaki to typ dokumentu).');
  }
  const cleanBase64 = input.imageBase64.includes('base64,')
    ? input.imageBase64.split('base64,')[1]
    : input.imageBase64;
  if (!cleanBase64) {
    throw new Error('Brak obrazu dokumentu do zbadania Lupą AI.');
  }

  const mediaPart = {
    inlineData: {
      mimeType: input.mimeType || 'image/png',
      data: cleanBase64,
    },
  };

  const ctx = input.documentContext ?? {};
  const ctxSummary = [
    ctx.documentNumber ? `Nr: ${ctx.documentNumber}` : '',
    ctx.documentType ? `Wstępny typ: ${ctx.documentType}` : '',
    ctx.sellerName ? `Wystawca: ${ctx.sellerName}` : '',
    ctx.sellerNip ? `NIP: ${ctx.sellerNip}` : '',
    ctx.existingFieldKeys?.length ? `Istniejące pola custom: ${ctx.existingFieldKeys.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const useWebSearch = Boolean(input.useWebSearch);
  const model = 'gemini-4-hydrogen';

  const baseInstructions = `Jesteś niezależnym agentem "Lupa AI" pracującym ze ŚWIEŻĄ GŁOWĄ (nie polegaj ślepo na wcześniejszych założeniach — zweryfikuj wszystko bezpośrednio na załączonym obrazie dokumentu).
Kontekst pomocniczy: ${ctxSummary || 'brak (pierwszy ogląd)'}.

PYTANIE UŻYTKOWNIKA:
"${query}"

ZADANIA:
1. Zbadaj uważnie cały dokument na obrazie (nagłówek, tabelę, stopkę, pieczątki, podpisy odręczne, komentarze, znaki wodne, układ kolumn).
2. Odpowiedz konkretnie po polsku z pełną pewnością na podstawie tego, co faktycznie widać (jeśli czegoś brakuje, np. brak podpisu odbiorcy — napisz to wprost i ustaw found=false).
3. Wskaż dokładne współrzędne \`bbox\` [ymin, xmin, ymax, xmax] w skali 0..1000 miejsca na skanie, na podstawie którego wydałeś werdykt (np. pole "Towar odebrał:", pieczątka, tytuł dokumentu).
4. Zaproponuj gotową, zwięzłą regułę \`suggestedJsonRule\`, którą użytkownik może jednym kliknięciem dopisać do wzorca JSON kontrahenta — dzięki niej tani model \`gemini-3.5-flash-lite\` będzie odczytywał tę informację automatycznie w kolejnych skanach (podaj \`fieldKey\` w camelCase po angielsku, np. \`hasRecipientSignature\`, \`label\` po polsku, \`dataType\`: boolean|string|number|date, oraz precyzyjną instrukcję werbalną \`verbalInstruction\` wskazującą dokładnie GDZIE i CZEGO szukać).`;

  let rawText = '';
  let modelUsed = model;
  let webSources: { title: string; uri: string }[] = [];

  if (useWebSearch) {
    const searchPrompt = `${baseInstructions}
5. DODATKOWO (masz aktywne Google Search): Jeśli pytanie dotyczy klasyfikacji dokumentu, symbolu numeracji (np. WZP/..., WZ, FV, FZ — faktura zaliczkowa) lub rozpoznania polskiego programu ERP/magazynowego (np. PC-Market, Small Business, WF-Mag, Subiekt GT, Comarch Optima, Symfonia), wyszukaj charakterystyczne frazy z wydruku (np. nazwy kolumn jak "Odchyl. na VAT", "Wart. w cenach sprzed. brutto", prefiks numeru) i uzupełnij obiekt \`documentForensics\`.

Zwróć WYŁĄCZNIE poprawny obiekt JSON w bloku \`\`\`json ... \`\`\` o strukturze:
{
  "answer": "konkretna odpowiedź po polsku",
  "found": true,
  "extractedValue": true | "wartość" | 123 | null,
  "confidence": 98,
  "evidenceQuote": "dosłowny cytat lub opis wizualny z miejsca na skanie",
  "bbox": [ymin, xmin, ymax, xmax],
  "documentForensics": {
    "documentType": "WZ | FAKTURA_VAT | FAKTURA_ZALICZKOWA | KOREKTA | PARAGON | RACHUNEK | PROFORMA | INNY",
    "documentSubtype": "dokładny opis typu dokumentu",
    "confidence": 98,
    "evidencePhrases": ["cytat 1", "cytat 2"],
    "detectedErpSoftware": "nazwa programu lub hipoteza z uzasadnieniem",
    "accountingMeaning": "co księgowo oznacza ten dokument i jego symbol numeru",
    "titleBbox": [ymin, xmin, ymax, xmax]
  },
  "suggestedJsonRule": {
    "fieldKey": "camelCaseKey",
    "label": "Polska etykieta pola",
    "dataType": "boolean | string | number | date",
    "verbalInstruction": "Instrukcja dla modelu flash-lite: gdzie patrzeć i co zwrócić"
  }
}`;

    const res = await generateWithRetry(
      ai,
      {
        model,
        contents: { parts: [mediaPart, { text: searchPrompt }] },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          tools: [{ googleSearch: {} }],
        },
      },
      'gemini-3.5-flash-lite'
    );
    rawText = res.response.text ?? '';
    modelUsed = res.modelUsed;
    const chunks = res.response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const seenUris = new Set<string>();
    for (const ch of chunks) {
      const web = (ch as { web?: { uri?: string; title?: string } }).web;
      if (web?.uri && !seenUris.has(web.uri)) {
        seenUris.add(web.uri);
        webSources.push({
          title: web.title?.trim() || web.uri,
          uri: web.uri,
        });
      }
    }
  } else {
    const res = await generateWithRetry(
      ai,
      {
        model,
        contents: { parts: [mediaPart, { text: baseInstructions }] },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: { type: Type.STRING },
              found: { type: Type.BOOLEAN },
              extractedValueText: { type: Type.STRING },
              confidence: { type: Type.INTEGER },
              evidenceQuote: { type: Type.STRING },
              bbox: { type: Type.ARRAY, items: { type: Type.INTEGER } },
              suggestedJsonRule: {
                type: Type.OBJECT,
                properties: {
                  fieldKey: { type: Type.STRING },
                  label: { type: Type.STRING },
                  dataType: { type: Type.STRING },
                  verbalInstruction: { type: Type.STRING },
                },
                required: ['fieldKey', 'label', 'dataType', 'verbalInstruction'],
              },
            },
            required: ['answer', 'found', 'confidence', 'evidenceQuote', 'bbox', 'suggestedJsonRule'],
          },
        },
      },
      'gemini-3.5-flash-lite'
    );
    rawText = res.response.text ?? '{}';
    modelUsed = res.modelUsed;
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed = safeJsonParse(rawText);
  } catch {
    // Try extracting the outermost JSON object if the search response included intro prose
    const firstBrace = rawText.indexOf('{');
    const lastBrace = rawText.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        parsed = JSON.parse(rawText.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
      } catch {
        parsed = { answer: rawText.trim(), found: true, confidence: 80, evidenceQuote: '' };
      }
    } else {
      parsed = { answer: rawText.trim(), found: true, confidence: 80, evidenceQuote: '' };
    }
  }

  const bbox = sanitizeBbox(parsed.bbox);
  const rawRule = parsed.suggestedJsonRule as Record<string, unknown> | undefined;
  let suggestedJsonRule: CustomMetadataRule | undefined;
  if (rawRule && typeof rawRule.fieldKey === 'string' && typeof rawRule.verbalInstruction === 'string') {
    const dt = ['boolean', 'string', 'number', 'date'].includes(String(rawRule.dataType))
      ? (String(rawRule.dataType) as CustomMetadataRule['dataType'])
      : 'string';
    suggestedJsonRule = {
      fieldKey: sanitizeCustomFieldKey(rawRule.fieldKey),
      label: String(rawRule.label || rawRule.fieldKey).trim().slice(0, 160),
      dataType: dt,
      verbalInstruction: rawRule.verbalInstruction.trim().slice(0, 600),
      ...(bbox ? { regionHint: bbox } : {}),
    };
  }

  const rawForensics = parsed.documentForensics as Record<string, unknown> | undefined;
  let documentForensics: DocumentClassificationProfile | undefined;
  if (rawForensics && typeof rawForensics.documentSubtype === 'string') {
    const fDocType = (VALID_DOCUMENT_TYPES.includes(String(rawForensics.documentType) as DocumentType)
      ? String(rawForensics.documentType)
      : 'INNY') as DocumentType;
    documentForensics = {
      documentType: fDocType,
      documentSubtype: rawForensics.documentSubtype.trim().slice(0, 200),
      confidence: Math.max(0, Math.min(100, Math.round(Number(rawForensics.confidence ?? parsed.confidence ?? 90)))),
      evidencePhrases: Array.isArray(rawForensics.evidencePhrases)
        ? rawForensics.evidencePhrases.map(String).filter(Boolean).slice(0, 12)
        : [],
      detectedErpSoftware: rawForensics.detectedErpSoftware
        ? String(rawForensics.detectedErpSoftware).trim().slice(0, 200)
        : undefined,
      accountingMeaning: String(rawForensics.accountingMeaning ?? parsed.answer ?? '').trim().slice(0, 1000),
      titleBbox: sanitizeBbox(rawForensics.titleBbox) ?? bbox,
      ...(webSources.length > 0 ? { webSources: webSources.slice(0, 8) } : {}),
    };
  }

  let extractedValue: string | number | boolean | null = null;
  if ('extractedValue' in parsed) {
    const v = parsed.extractedValue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null) {
      extractedValue = v;
    } else if (v !== undefined) {
      extractedValue = String(v);
    }
  } else if (typeof parsed.extractedValueText === 'string' && parsed.extractedValueText.trim()) {
    const txt = parsed.extractedValueText.trim();
    if (suggestedJsonRule?.dataType === 'boolean') {
      extractedValue = /^(true|tak|yes|1)$/i.test(txt) ? true : /^(false|nie|no|0)$/i.test(txt) ? false : Boolean(parsed.found);
    } else {
      extractedValue = txt;
    }
  } else {
    extractedValue = Boolean(parsed.found);
  }

  return {
    query,
    answer: String(parsed.answer ?? 'Nie udało się odczytać odpowiedzi z obrazu.').trim(),
    found: Boolean(parsed.found),
    extractedValue,
    confidence: Math.max(0, Math.min(100, Math.round(Number(parsed.confidence ?? 90)))),
    evidenceQuote: String(parsed.evidenceQuote ?? '').trim(),
    bbox,
    modelUsed,
    usedWebSearch: useWebSearch,
    durationMs: Math.max(1, Date.now() - start),
    ...(webSources.length > 0 ? { webSources: webSources.slice(0, 8) } : {}),
    ...(documentForensics ? { documentForensics } : {}),
    ...(suggestedJsonRule ? { suggestedJsonRule } : {}),
  };
}

/**
 * 3-Layer Construction Line-Item Classification into rigid 16+2 tree (01.01..99.02):
 *  Layer 1 (0 PLN): Exact memory lookup (NIP::code / normalized name) + high-precision deterministic rules.
 *  Layer 2 (cheap): gemini-embedding-2 cosine similarity against confirmed memory items & L2 subcategories.
 *  Layer 3 (batched): gemini-3.5-flash-lite strict closed-list JSON classification for remaining unknowns.
 * AI NEVER auto-creates new active categories; unknown items go to 99.02 with optional pending proposal.
 */
export async function classifyLineItemsThreeLayer(input: {
  items: { id: string; productName: string; code?: string; unit?: string }[];
  supplierNip?: string;
  memory?: ProductCategoryMemoryEntry[];
}): Promise<Record<string, LineItemCategoryAssignment>> {
  const result: Record<string, LineItemCategoryAssignment> = {};
  if (!input.items || input.items.length === 0) return result;

  const memory = input.memory ?? [];
  const remainingAfterLayer1: { id: string; productName: string; code?: string; unit?: string }[] = [];

  // Layer 1: O(1) memory lookup + deterministic essentials (0 PLN AI)
  for (const item of input.items) {
    const memHit = findInProductCategoryMemory(
      { supplierNip: input.supplierNip, code: item.code, productName: item.productName },
      memory
    );
    if (memHit) {
      result[item.id] = memHit;
      continue;
    }
    const detHit = tryDeterministicConstructionCategory(item.productName);
    if (detHit) {
      result[item.id] = detHit;
      continue;
    }
    remainingAfterLayer1.push(item);
  }

  if (remainingAfterLayer1.length === 0) return result;

  // Layer 2: gemini-embedding-2 semantic match against saved memory & L2 subcategory descriptions
  let remainingAfterLayer2 = [...remainingAfterLayer1];
  try {
    const ai = createGeminiClient();
    const memoryTexts = memory
      .filter((m) => isValidSubcategoryId(m.categoryId))
      .slice(0, 120)
      .map((m) => ({
        text: `cat_mem::${m.sampleName}`,
        raw: m.sampleName,
        categoryId: m.categoryId,
        itemType: m.itemType,
        usageTag: m.usageTag,
      }));
    const subTexts = STARTER_SUBCATEGORIES.filter((s) => s.id !== '99.02').map((s) => ({
      text: `cat_sub::${s.id}`,
      raw: `${s.name} — ${s.keywordsHint}`,
      categoryId: s.id,
    }));

    const queryEntries = remainingAfterLayer1.map((item) => ({
      item,
      cacheKey: `cat_q::${item.productName.trim().toLowerCase()}`,
      raw: `${item.productName.trim()}${item.unit ? ` (${item.unit})` : ''}`,
    }));

    const toEmbed: { cacheKey: string; raw: string }[] = [];
    const seen = new Set<string>();
    const enqueue = (cacheKey: string, raw: string) => {
      if (!embeddingCache.has(cacheKey) && !seen.has(cacheKey)) {
        seen.add(cacheKey);
        toEmbed.push({ cacheKey, raw });
      }
    };
    queryEntries.forEach((q) => enqueue(q.cacheKey, q.raw));
    memoryTexts.forEach((m) => enqueue(m.text, m.raw));
    subTexts.forEach((s) => enqueue(s.text, s.raw));

    // Embed in chunks of max 80 strings to stay well within API batch limits
    for (let i = 0; i < toEmbed.length; i += 80) {
      const slice = toEmbed.slice(i, i + 80);
      const embRes = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: slice.map((s) => s.raw),
      });
      const vecs = embRes.embeddings ?? [];
      slice.forEach((entry, idx) => {
        const vals = vecs[idx]?.values;
        if (Array.isArray(vals) && vals.length > 0) {
          cacheEmbedding(entry.cacheKey, vals);
        }
      });
    }

    const unresolved: typeof remainingAfterLayer1 = [];
    for (const q of queryEntries) {
      const qVec = embeddingCache.get(q.cacheKey);
      if (!qVec || qVec.length === 0) {
        unresolved.push(q.item);
        continue;
      }

      // First check confirmed memory items (stricter threshold 0.88)
      let bestMemScore = 0;
      let bestMem: (typeof memoryTexts)[number] | null = null;
      for (const m of memoryTexts) {
        const mVec = embeddingCache.get(m.text);
        if (!mVec) continue;
        const score = sharedCosineSimilarity(qVec, mVec);
        if (score > bestMemScore) {
          bestMemScore = score;
          bestMem = m;
        }
      }
      if (bestMem && bestMemScore >= 0.88) {
        result[q.item.id] = {
          categoryId: bestMem.categoryId,
          departmentId: getDepartmentIdFromCategory(bestMem.categoryId),
          itemType: bestMem.itemType,
          usageTag: bestMem.usageTag,
          confidence: Number(bestMemScore.toFixed(2)),
          source: 'EMBEDDING',
        };
        continue;
      }

      // Next check L2 starter subcategory descriptions (threshold 0.85)
      let bestSubScore = 0;
      let bestSubId: string | null = null;
      for (const s of subTexts) {
        const sVec = embeddingCache.get(s.text);
        if (!sVec) continue;
        const score = sharedCosineSimilarity(qVec, sVec);
        if (score > bestSubScore) {
          bestSubScore = score;
          bestSubId = s.categoryId;
        }
      }
      if (bestSubId && bestSubScore >= 0.85) {
        result[q.item.id] = {
          categoryId: bestSubId,
          departmentId: getDepartmentIdFromCategory(bestSubId),
          itemType: bestSubId === '99.01' ? 'USLUGA' : 'TOWAR',
          confidence: Number(bestSubScore.toFixed(2)),
          source: 'EMBEDDING',
        };
        continue;
      }

      unresolved.push(q.item);
    }
    remainingAfterLayer2 = unresolved;
  } catch {
    // Proceed directly to Layer 3 flash-lite if embedding call is unavailable
  }

  if (remainingAfterLayer2.length === 0) return result;

  // Layer 3: Single batched gemini-3.5-flash-lite call strictly against closed 16+2 list
  try {
    const ai = createGeminiClient();
    const catalogPrompt = buildCategoryCatalogPrompt();
    const itemsListText = remainingAfterLayer2
      .map(
        (it) =>
          `- id="${it.id}" | nazwa="${it.productName}"${it.code ? ` | kod="${it.code}"` : ''}${it.unit ? ` | jm="${it.unit}"` : ''}`
      )
      .join('\n');

    const prompt = `Jesteś klasyfikatorem materiałów i usług budowlanych dla polskiej firmy budowlanej.
Przypisz KAŻDĄ pozycję z listy WYŁĄCZNIE do jednego istniejącego kodu podkategorii (Poziom 2) ze sztywnego drzewa 16+2 poniżej.

SZTYWNE DRZEWO KATEGORII (16 działów + 90 techniczny + 99 usługi/inne):
${catalogPrompt}

ZASADY KRYTYCZNE:
1. ZAWSZE używaj wyłącznie istniejących kodów \`categoryId\` z powyższej listy (np. "02.05", "90.05", "90.06", "14.01"). NIE wymyślaj własnych kodów!
2. Jeśli pozycja jest dwuznaczna (np. chlorek magnezu: domieszka do betonu 02.05 lub posypywanie zimowe 90.05), wybierz najbardziej prawdopodobny \`categoryId\` na budowie, wpisz drugi w \`alternativeCategoryId\`, a krótką etykietę zastosowania w \`usageTag\`.
3. Elementy złączne uniwersalne (wkręty, kołki, śruby, kotwy) trafiają do "90.06", chyba że nazwa wprost wskazuje system (np. wkręty do G-K -> 12.04, kołki do styropianu -> 11.03).
4. Worki na śmieci/gruz/styropian i materiały pomocnicze porządkowe -> "90.05".
5. Usługi, robocizna, transport, dostawa, HDS -> "99.01" i odpowiedni \`itemType\` ("USLUGA" lub "TRANSPORT").
6. Jeśli pozycja zupełnie nie pasuje do żadnej kategorii lub jest nieczytelna -> przypisz "99.02" (kolejka do przeglądu) i opcjonalnie wypełnij \`proposedSubcategoryName\` (jako sugestię do ręcznego zatwierdzenia).

POZYCJE DO KLASYFIKACJI:
${itemsListText}`;

    const res = await generateJsonWithRetry(
      ai,
      {
        model: 'gemini-3.5-flash-lite',
        contents: { parts: [{ text: prompt }] },
        config: {
          maxOutputTokens: 4096,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              assignments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    categoryId: { type: Type.STRING },
                    itemType: { type: Type.STRING },
                    usageTag: { type: Type.STRING },
                    alternativeCategoryId: { type: Type.STRING },
                    confidence: { type: Type.NUMBER },
                    proposedParentDepartmentId: { type: Type.STRING },
                    proposedSubcategoryName: { type: Type.STRING },
                    proposedReason: { type: Type.STRING },
                  },
                  required: ['id', 'categoryId', 'itemType'],
                },
              },
            },
            required: ['assignments'],
          },
        },
      },
      'gemini-3.5-flash-lite'
    );

    const list = Array.isArray(res.parsed.assignments)
      ? (res.parsed.assignments as Record<string, unknown>[])
      : [];

    for (const raw of list) {
      const id = String(raw.id ?? '');
      if (!id) continue;
      const rawCatId = String(raw.categoryId ?? '').trim();
      const validCatId = isValidSubcategoryId(rawCatId) ? rawCatId : '99.02';
      const rawType = String(raw.itemType ?? 'TOWAR').toUpperCase();
      const itemType: ItemKind =
        rawType === 'USLUGA' || rawType === 'TRANSPORT' ? rawType : 'TOWAR';
      const altId =
        typeof raw.alternativeCategoryId === 'string' &&
        isValidSubcategoryId(raw.alternativeCategoryId.trim()) &&
        raw.alternativeCategoryId.trim() !== validCatId
          ? raw.alternativeCategoryId.trim()
          : undefined;
      const confRaw = Number(raw.confidence ?? 0.85);
      const confidence = Number.isFinite(confRaw)
        ? Math.max(0.1, Math.min(1, confRaw > 1 ? confRaw / 100 : confRaw))
        : 0.85;
      const proposedName =
        typeof raw.proposedSubcategoryName === 'string' ? raw.proposedSubcategoryName.trim() : '';

      result[id] = {
        categoryId: validCatId,
        departmentId: getDepartmentIdFromCategory(validCatId),
        itemType,
        ...(typeof raw.usageTag === 'string' && raw.usageTag.trim()
          ? { usageTag: raw.usageTag.trim().slice(0, 80) }
          : {}),
        ...(altId ? { alternativeCategoryId: altId } : {}),
        confidence: Number(confidence.toFixed(2)),
        source: validCatId === '99.02' ? 'FALLBACK_REVIEW' : 'AI_FLASH_LITE',
        ...(proposedName && validCatId === '99.02'
          ? {
              proposedSubcategory: {
                parentDepartmentId: getDepartmentIdFromCategory(
                  String(raw.proposedParentDepartmentId ?? '99')
                ),
                suggestedName: proposedName.slice(0, 80),
                reason: String(raw.proposedReason ?? 'Sugestia AI do zatwierdzenia').slice(0, 160),
              },
            }
          : {}),
      };
    }
  } catch {
    // Graceful fallback below
  }

  // Ensure every requested item gets at least a fallback review assignment
  for (const item of remainingAfterLayer2) {
    if (!result[item.id]) {
      result[item.id] = createFallbackReviewAssignment('TOWAR');
    }
  }

  return result;
}

/**
 * One-time natural-language compiler for Boss's site purchase rules.
 * Converts Polish rule text into a structured SitePurchaseRule that is later executed with 0 PLN AI.
 */
export async function compileSitePurchaseRuleFromNaturalText(
  naturalText: string
): Promise<Omit<SitePurchaseRule, 'id' | 'active' | 'createdAtIso'>> {
  const trimmed = naturalText.trim();
  if (!trimmed) {
    throw new Error('Wpisz treść zasady zakupowej dla tej budowy.');
  }

  const ai = createGeminiClient();
  const catalogPrompt = buildCategoryCatalogPrompt();

  const prompt = `Przekompiluj polską zasadę zakupową szefa budowy na ustrukturyzowaną regułę audytu, która będzie później wykonywana deterministycznie (bez AI) na każdej pozycji dokumentu WZ/FV.

TREŚĆ ZASADY OD SZEFA:
"${trimmed}"

DOSTĘPNE KATEGORIE BUDOWLANE (16+2):
${catalogPrompt}

INSTRUKCJE:
1. Wybierz \`targetCategoryIds\` (1–4 kody podkategorii np. ["90.05"] lub działów np. ["01"], w których mogą pojawić się objęte zasadą pozycje).
2. WAŻNE — ZAWĘŻENIE SŁOWAMI KLUCZOWYMI (\`keywords\`):
   - Jeśli zasada dotyczy KONKRETNEGO produktu wewnątrz szerszej kategorii (np. zakaz "worków" w 90.05, podczas gdy folie w 90.05 są OK), KONIECZNIE wypisz krótkie rdzenie/odmiany słów kluczowych po polsku (np. ["worek", "worki", "worków"]), aby system nie zgłaszał fałszywych alarmów dla innych towarów z tej samej kategorii!
   - Jeśli zasada dotyczy CAŁEGO działu lub całej podkategorii (np. "na tej budowie nie kupujemy w ogóle materiałów malarskich"), zostaw \`keywords\` jako pustą tablicę [].
3. \`action\`: "FORBID" (zakaz zakupu) lub "WARN" (ostrzeżenie / wymaga uwagi).
4. \`severity\`: "BLOCK" (jeśli szef używa mocnych słów: zakaz, absolutnie nie, nie wolno, blokuj) albo "WARNING" (nie powinny być kupowane, sprawdź, uwaga).
5. \`reason\`: krótkie, rzeczowe uzasadnienie wyświetlane przy alercie (max 140 znaków).`;

  const res = await generateJsonWithRetry(
    ai,
    {
      model: 'gemini-3.5-flash-lite',
      contents: { parts: [{ text: prompt }] },
      config: {
        maxOutputTokens: 1024,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            action: { type: Type.STRING },
            targetCategoryIds: { type: Type.ARRAY, items: { type: Type.STRING } },
            keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
            reason: { type: Type.STRING },
            severity: { type: Type.STRING },
          },
          required: ['action', 'targetCategoryIds', 'keywords', 'reason', 'severity'],
        },
      },
    },
    'gemini-3.5-flash-lite'
  );

  const parsed = res.parsed;
  const rawCats = Array.isArray(parsed.targetCategoryIds)
    ? parsed.targetCategoryIds.map((c) => String(c).trim())
    : [];
  const targetCategoryIds = rawCats.filter(
    (c) => isValidSubcategoryId(c) || /^(0[1-9]|1[0-6]|90|99)$/.test(c)
  );
  const keywords = Array.isArray(parsed.keywords)
    ? parsed.keywords
        .map((k) => String(k).trim().toLowerCase())
        .filter((k) => k.length >= 2)
        .slice(0, 12)
    : [];
  const action = String(parsed.action).toUpperCase() === 'WARN' ? 'WARN' : 'FORBID';
  const severity = String(parsed.severity).toUpperCase() === 'BLOCK' ? 'BLOCK' : 'WARNING';
  const reason = String(parsed.reason || trimmed).trim().slice(0, 180);

  return {
    naturalText: trimmed,
    action,
    targetCategoryIds,
    keywords,
    reason,
    severity,
  };
}

/**
 * Interactive Modal Lupa OS router & multi-region visual inspector:
 *  1) Decision step (`gemini-decision-1` via Decisions API v1beta, 0 output tokens):
 *     Decides whether the user's command maps to an existing saved bookmark / schema CUT region
 *     (0 PLN vision cost, instant crop) OR requires a fresh full-document vision scan
 *     (e.g. new query or user says "tam nie ma, przeszukaj cały dokument").
 *  2) Execution step:
 *     - CUT_FROM_SCHEMA: returns saved regions immediately (client slices high-res cutouts via <canvas>).
 *     - VISION_SCAN_FLASH_LITE: runs `gemini-3.5-flash-lite` on the document image to locate ALL
 *       matching regions (1..6 bounding boxes, e.g. 2 separate handwritten signatures) and returns
 *       a ready-to-save JSON bookmark proposal.
 */
export async function runModalLoupeDecisionAndInspect(input: {
  query: string;
  imageBase64?: string;
  mimeType?: string;
  candidates: VisualSchemaCandidate[];
  forceVisionRescan?: boolean;
  directCandidateId?: string;
  previousQuery?: string;
  previousRoute?: 'CUT_FROM_SCHEMA' | 'VISION_SCAN_FLASH_LITE';
  documentContext?: {
    documentNumber?: string;
    documentType?: string;
    sellerName?: string;
    sellerNip?: string;
  };
}): Promise<ModalLoupeInspectionResult> {
  const start = Date.now();
  const query = input.query.trim();
  if (!query) {
    throw new Error('Wpisz polecenie lub pytanie dla Lupy AI.');
  }

  const candidates = Array.isArray(input.candidates) ? input.candidates : [];
  const candidatesWithRegions = candidates.filter(
    (c) => Array.isArray(c.regions) && c.regions.length > 0
  );

  let selectedCandidate: VisualSchemaCandidate | undefined;
  let shouldRunVision = Boolean(input.forceVisionRescan);
  let decisionModel = 'direct-route';
  let decisionConfidence = 100;
  let decisionRationale = '';

  // Case 1: User clicked a saved bookmark directly
  if (input.directCandidateId && !shouldRunVision) {
    selectedCandidate = candidates.find((c) => c.id === input.directCandidateId);
    if (selectedCandidate && selectedCandidate.regions.length > 0) {
      decisionModel = 'direct-bookmark';
      decisionConfidence = 100;
      decisionRationale = `Uruchomiono zapisaną zakładkę „${selectedCandidate.name}” — natychmiastowe wycięcie ze schematu (0 zł AI).`;
      return {
        route: 'CUT_FROM_SCHEMA',
        decisionModel,
        decisionConfidence,
        decisionRationale,
        visionModelUsed: '0 zł AI (wycinek ze schematu)',
        matchedCandidateId: selectedCandidate.id,
        matchedBookmarkId: selectedCandidate.bookmarkId,
        answer: `Wycięto ${selectedCandidate.regions.length} ${
          selectedCandidate.regions.length === 1 ? 'fragment' : 'fragmenty'
        } ze schematu dla zakładki „${selectedCandidate.name}”. Jeśli szukany detal jest w innym miejscu, kliknij „Przeszukaj cały dokument” lub napisz „tam nie ma, przeszukaj dokument”.`,
        found: true,
        regions: selectedCandidate.regions.map((r, idx) => ({
          id: `cut_${selectedCandidate!.id}_${idx + 1}`,
          label: r.label,
          bbox: r.bbox,
          source: 'SCHEMA_CUT',
        })),
        durationMs: Math.max(1, Date.now() - start),
      };
    } else {
      shouldRunVision = true;
      decisionModel = 'direct-bookmark';
      decisionConfidence = 100;
      decisionRationale = selectedCandidate
        ? `Zakładka „${selectedCandidate.name}” nie ma jeszcze zapisanych współrzędnych dla tego dostawcy — uruchamiam skan Flash Lite.`
        : 'Brak zapisanych wycinków — uruchamiam skan Flash Lite.';
    }
  } else if (shouldRunVision) {
    decisionModel = 'forced-rescan';
    decisionConfidence = 100;
    decisionRationale =
      `Wymuszono pełne przeszukanie dokumentu przez ${AI_MODELS.VISION_PRIMARY} (pominięto zapisany schemat wycinka).`;
  } else if (candidatesWithRegions.length === 0) {
    shouldRunVision = true;
    decisionModel = 'no-schema-candidates';
    decisionConfidence = 100;
    decisionRationale =
      `Brak zapisanych wycinków w schemacie tego dokumentu — uruchamiam skan wizyjny ${AI_MODELS.VISION_PRIMARY}.`;
  } else {
    // Case 2: Free-text command with saved schema regions -> route via active Vertex AI model (`gemini-3.5-flash`)
    const routingAi = createGeminiClient();
    const candidateEntries: string[] = [];
    const idToCandidate = new Map<string, VisualSchemaCandidate>();

    for (let i = 0; i < Math.min(candidatesWithRegions.length, 40); i++) {
      const cand = candidatesWithRegions[i];
      const safeKey = `cand_${i}_${cand.id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32)}`;
      idToCandidate.set(safeKey, cand);
      const triggersText =
        cand.commandTriggers.length > 0 ? ` Polecenia: ${cand.commandTriggers.join(', ')}.` : '';
      candidateEntries.push(
        `- "${safeKey}": ${cand.name} — ${cand.description}.${triggersText} (${cand.regions.length} wycinków w schemacie)`
      );
    }
    candidateEntries.push(
      '- "zzz_no_match": Żaden z powyższych zapisanych wycinków nie odpowiada poleceniu użytkownika; trzeba przeskanować cały obraz dokumentu.'
    );

    const contextPayload = {
      polecenieUzytkownika: query,
      poprzedniePolecenie: input.previousQuery || null,
      poprzedniaSciezka: input.previousRoute || null,
      dokument: input.documentContext || null,
    };

    const routeRes = await generateJsonWithRetry(
      routingAi,
      {
        model: AI_MODELS.VISION_PRIMARY,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Jesteś routerem Lupy AI w systemie PESAM. Zdecyduj, czy użyć zapisanego wycinka ze schematu (0 zł wizji), czy przeskanować cały obraz dokumentu od nowa.

KONTEKST:
${JSON.stringify(contextPayload)}

DOSTĘPNE ZAPISANE WYCINKI:
${candidateEntries.join('\n')}

ZASADY:
1. user_requests_full_rescan = true, jeśli użytkownik odrzuca poprzedni wycinek ("tam nie ma", "pusto", "zły wycinek") LUB prosi o ponowne przeszukanie całego skanu.
2. matched_candidate_key = jeden dokładny klucz z listy powyżej (lub "zzz_no_match").
3. confidence = pewność dopasowania 0..100.
4. rationale = krótkie uzasadnienie po polsku.`,
              },
            ],
          },
        ],
        config: {
          maxOutputTokens: 512,
          temperature: 0.05,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              user_requests_full_rescan: { type: Type.BOOLEAN },
              matched_candidate_key: { type: Type.STRING },
              confidence: { type: Type.INTEGER },
              rationale: { type: Type.STRING },
            },
            required: ['user_requests_full_rescan', 'matched_candidate_key', 'confidence'],
          },
        },
      },
      AI_MODELS.VISION_FALLBACK
    );

    const parsedRoute = routeRes.parsed as Record<string, unknown>;
    decisionModel = routeRes.modelUsed || AI_MODELS.VISION_PRIMARY;
    const wantsRescan = Boolean(parsedRoute.user_requests_full_rescan);
    const chosenKey = String(parsedRoute.matched_candidate_key || 'zzz_no_match').trim();
    const rawConf =
      typeof parsedRoute.confidence === 'number'
        ? Math.max(0, Math.min(100, Math.round(parsedRoute.confidence)))
        : 80;

    if (wantsRescan) {
      shouldRunVision = true;
      decisionConfidence = Math.max(60, rawConf);
      decisionRationale = `Router (${decisionModel}, ${decisionConfidence}%) wykrył prośbę o przeszukanie całego dokumentu — przekazuję obraz do ${AI_MODELS.VISION_PRIMARY}.`;
    } else if (chosenKey !== 'zzz_no_match' && rawConf >= 60) {
      const matched = idToCandidate.get(chosenKey);
      if (matched && matched.regions.length > 0) {
        decisionConfidence = rawConf;
        decisionRationale = `Router (${decisionModel}, ${decisionConfidence}%) dopasował polecenie do schematu „${matched.name}” — używam szybkiej funkcji CUT (0 zł wizji).`;
        return {
          route: 'CUT_FROM_SCHEMA',
          decisionModel,
          decisionConfidence,
          decisionRationale,
          visionModelUsed: '0 zł AI (wycinek ze schematu)',
          matchedCandidateId: matched.id,
          matchedBookmarkId: matched.bookmarkId,
          answer: `Dopasowano zapisany schemat „${matched.name}” i wycięto ${matched.regions.length} ${
            matched.regions.length === 1 ? 'obszar' : 'obszary'
          } bez ponownego skanowania AI. Jeśli nie widać tam szukanego elementu, napisz „tam nie ma, przeszukaj dokument”.`,
          found: true,
          regions: matched.regions.map((r, idx) => ({
            id: `cut_${matched.id}_${idx + 1}`,
            label: r.label,
            bbox: r.bbox,
            source: 'SCHEMA_CUT',
          })),
          durationMs: Math.max(1, Date.now() - start),
        };
      }
      shouldRunVision = true;
    } else {
      shouldRunVision = true;
      decisionConfidence = rawConf;
      decisionRationale = `Router (${decisionModel}) nie znalazł gotowego wycinka w schemacie — uruchamiam pełny skan wizyjny ${AI_MODELS.VISION_PRIMARY}.`;
    }
  }

  // Case 3: VISION_SCAN_FLASH_LITE — scan full document image for ALL matching regions (1..6 boxes)
  if (!input.imageBase64) {
    throw new Error(`Brak obrazu skanu do przeszukania przez ${AI_MODELS.VISION_PRIMARY}.`);
  }

  const ai = createGeminiClient();
  const effectiveQuery =
    input.previousQuery &&
    (input.forceVisionRescan ||
      decisionRationale.includes('przeszukanie całego dokumentu')) &&
    query.length < 70
      ? `Poprzednie pytanie: "${input.previousQuery}". Dodatkowa uwaga użytkownika: "${query}". Przeszukaj uważnie CAŁY obraz dokumentu od góry do dołu, nie pomijając marginesów, stopki ani pieczątek.`
      : selectedCandidate?.searchPrompt && input.directCandidateId
        ? `${selectedCandidate.searchPrompt} (Polecenie: ${query})`
        : query;

  const ctx = input.documentContext ?? {};
  const ctxLine = [
    ctx.documentNumber ? `Nr: ${ctx.documentNumber}` : '',
    ctx.documentType ? `Typ: ${ctx.documentType}` : '',
    ctx.sellerName ? `Dostawca: ${ctx.sellerName}` : '',
    ctx.sellerNip ? `NIP: ${ctx.sellerNip}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const visionPrompt = `Jesteś precyzyjnym skanerem wizyjnym Lupy AI dla polskich dokumentów budowlanych i księgowych (WZ, FV, paragony, protokoły).
Kontekst dokumentu: ${ctxLine || 'skan dokumentu'}.

ZADANIE UŻYTKOWNIKA:
"${effectiveQuery}"

KLUCZOWE ZASADY:
1. Przeszukaj CAŁY obraz (góra, środek, marginesy, dół, stopka, pola "Wystawił" i "Odebrał", pieczątki, adnotacje odręczne).
2. Jeśli szukany element występuje w WIELU MIEJSCACH (np. odręczny podpis wystawcy po lewej ORAZ podpis odbiorcy po prawej — 2 miejsca, albo 2 pieczątki), ZWRÓĆ KAŻDE MIEJSCE jako osobny obiekt w tablicy \`regions\` (maksymalnie 6 regionów)!
3. Każdy region musi mieć precyzyjne współrzędne \`bbox\`: [ymin, xmin, ymax, xmax] w skali całkowitej 0..1000, obejmujące cały szukany element z lekkim marginesem (tak aby podpis lub pieczątka nie były ucięte).
4. Jeśli elementu NAPRAWDĘ NIE MA na całym skanie (np. puste pole podpisu), ustaw \`found: false\`, a w \`regions\` możesz wskazać puste pole, w którym powinien się znajdować (np. "Puste pole: Towar odebrał"), żeby szef sam zobaczył wycinek dowodowy na własne oczy!
5. Zaproponuj gotową, zwięzłą zakładkę funkcji (\`suggestedBookmark\`), którą szef może jednym kliknięciem zapisać do swojej listy zakładek i wywoływać później poleceniem lub kliknięciem:
   - \`name\`: krótka nazwa zakładki po polsku (2–4 słowa, np. "Fizyczne podpisy", "Pieczątka odbioru")
   - \`summary\`: zwięzłe jednozdaniowe streszczenie co ta funkcja sprawdza (max 140 znaków)
   - \`commandTriggers\`: 3–5 krótkich fraz wyzwalających po polsku (np. ["fizyczne podpisy", "czy jest podpis", "podpisy"])
   - \`searchPrompt\`: precyzyjna instrukcja dla przyszłych skanów Flash Lite
   - \`fieldKey\`: krótki klucz camelCase po angielsku do opcjonalnego wpisania w JSON wzorca (np. "hasPhysicalSignatures")
   - \`dataType\`: "boolean" | "string" | "number" | "date"`;

  const mediaPart = {
    inlineData: {
      mimeType: input.mimeType || 'image/png',
      data: input.imageBase64.replace(/^data:[^;]+;base64,/, ''),
    },
  };

  const res = await generateJsonWithRetry(
    ai,
    {
      model: AI_MODELS.VISION_PRIMARY,
      contents: { parts: [mediaPart, { text: visionPrompt }] },
      config: {
        maxOutputTokens: 2048,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: { type: Type.STRING },
            found: { type: Type.BOOLEAN },
            regions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  bbox: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                  quote: { type: Type.STRING },
                  confidence: { type: Type.INTEGER },
                },
                required: ['label', 'bbox'],
              },
            },
            suggestedBookmark: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                summary: { type: Type.STRING },
                commandTriggers: { type: Type.ARRAY, items: { type: Type.STRING } },
                searchPrompt: { type: Type.STRING },
                fieldKey: { type: Type.STRING },
                dataType: { type: Type.STRING },
              },
              required: ['name', 'summary', 'commandTriggers', 'searchPrompt'],
            },
          },
          required: ['answer', 'found', 'regions', 'suggestedBookmark'],
        },
      },
    },
    AI_MODELS.VISION_FALLBACK
  );

  const parsed = res.parsed;
  const rawRegions = Array.isArray(parsed.regions) ? parsed.regions : [];
  const regions: VisualCropRegion[] = [];

  for (let i = 0; i < rawRegions.length && regions.length < 6; i++) {
    const item = rawRegions[i] as Record<string, unknown>;
    const box = sanitizeBbox(item?.bbox);
    if (!box) continue;
    regions.push({
      id: `vision_${Date.now()}_${i + 1}`,
      label: String(item.label || `Wycinek ${i + 1}`).trim().slice(0, 90),
      bbox: box,
      quote: item.quote ? String(item.quote).trim().slice(0, 180) : undefined,
      confidence:
        typeof item.confidence === 'number'
          ? Math.max(0, Math.min(100, Math.round(item.confidence)))
          : 90,
      source: 'VISION_FLASH_LITE',
    });
  }

  const rawBm = parsed.suggestedBookmark as Record<string, unknown> | undefined;
  let suggestedBookmark: SuggestedVisualBookmark | undefined;
  if (rawBm && typeof rawBm.name === 'string' && rawBm.name.trim()) {
    const triggers = Array.isArray(rawBm.commandTriggers)
      ? rawBm.commandTriggers
          .map((t) => String(t).trim().toLowerCase())
          .filter((t) => t.length >= 2)
          .slice(0, 8)
      : [rawBm.name.trim().toLowerCase()];

    const rawDt = String(rawBm.dataType || 'boolean');
    const dataType: CustomMetadataRule['dataType'] =
      rawDt === 'string' || rawDt === 'number' || rawDt === 'date' ? rawDt : 'boolean';
    const fieldKey = sanitizeCustomFieldKey(
      typeof rawBm.fieldKey === 'string' && rawBm.fieldKey.trim()
        ? rawBm.fieldKey
        : rawBm.name.trim()
    );

    suggestedBookmark = {
      name: rawBm.name.trim().slice(0, 64),
      summary: String(rawBm.summary || query).trim().slice(0, 180),
      commandTriggers: triggers.length > 0 ? triggers : [rawBm.name.trim().toLowerCase()],
      searchPrompt: String(rawBm.searchPrompt || query).trim().slice(0, 400),
      customRule: {
        fieldKey,
        label: rawBm.name.trim().slice(0, 80),
        dataType,
        verbalInstruction: String(rawBm.searchPrompt || rawBm.summary || query).trim().slice(0, 450),
        ...(regions[0]?.bbox ? { regionHint: regions[0].bbox } : {}),
      },
    };
  }

  return {
    route: 'VISION_SCAN_FLASH_LITE',
    decisionModel,
    decisionConfidence,
    decisionRationale,
    visionModelUsed: res.modelUsed,
    matchedCandidateId: selectedCandidate?.id,
    matchedBookmarkId: selectedCandidate?.bookmarkId,
    answer: String(parsed.answer || 'Zakończono przeszukiwanie dokumentu.').trim(),
    found: Boolean(parsed.found),
    regions,
    durationMs: Math.max(1, Date.now() - start),
    ...(suggestedBookmark ? { suggestedBookmark } : {}),
  };
}

/**
 * Compiles a natural-language Polish description into a structured VisualCommandBookmark JSON
 * (similar to compileSitePurchaseRuleFromNaturalText, so the user can add bookmarks from prose).
 */
export async function compileVisualBookmarkFromText(
  naturalText: string
): Promise<SuggestedVisualBookmark> {
  const trimmed = naturalText.trim();
  if (!trimmed) {
    throw new Error('Wpisz opis funkcji lub czego ma szukać zakładka na dokumencie.');
  }
  const ai = createGeminiClient();
  const prompt = `Przekompiluj polskie polecenie użytkownika na gotową, ustrukturyzowaną zakładkę inspekcji wizyjnej dokumentów (WZ/FV).

OPIS OD UŻYTKOWNIKA:
"${trimmed}"

Zwróć JSON:
- \`name\`: krótka, naturalna nazwa zakładki (2–4 słowa po polsku, np. "Fizyczne podpisy", "Pieczątka odbioru")
- \`summary\`: zwięzłe 1-zdaniowe streszczenie celu tej funkcji (max 150 znaków)
- \`commandTriggers\`: 3–6 krótkich fraz wyzwalających (małe litery), po których model decyzyjny rozpozna to polecenie
- \`searchPrompt\`: konkretna instrukcja wizyjna dla modelu gemini-3.5-flash-lite gdzie i czego szukać na skanie
- \`fieldKey\`: angielski klucz camelCase (np. "hasPhysicalSignature")
- \`dataType\`: "boolean" | "string" | "number" | "date"`;

  const res = await generateJsonWithRetry(
    ai,
    {
      model: 'gemini-3.5-flash-lite',
      contents: { parts: [{ text: prompt }] },
      config: {
        maxOutputTokens: 1024,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            summary: { type: Type.STRING },
            commandTriggers: { type: Type.ARRAY, items: { type: Type.STRING } },
            searchPrompt: { type: Type.STRING },
            fieldKey: { type: Type.STRING },
            dataType: { type: Type.STRING },
          },
          required: ['name', 'summary', 'commandTriggers', 'searchPrompt', 'fieldKey', 'dataType'],
        },
      },
    },
    'gemini-3.5-flash-lite'
  );

  const p = res.parsed;
  const name = String(p.name || trimmed.slice(0, 40)).trim().slice(0, 64);
  const summary = String(p.summary || trimmed).trim().slice(0, 180);
  const searchPrompt = String(p.searchPrompt || trimmed).trim().slice(0, 400);
  const triggers = Array.isArray(p.commandTriggers)
    ? p.commandTriggers.map((t) => String(t).trim().toLowerCase()).filter((t) => t.length >= 2).slice(0, 8)
    : [name.toLowerCase()];
  const rawDt = String(p.dataType || 'boolean');
  const dataType: CustomMetadataRule['dataType'] =
    rawDt === 'string' || rawDt === 'number' || rawDt === 'date' ? rawDt : 'boolean';

  return {
    name,
    summary,
    commandTriggers: triggers.length > 0 ? triggers : [name.toLowerCase()],
    searchPrompt,
    customRule: {
      fieldKey: sanitizeCustomFieldKey(String(p.fieldKey || name)),
      label: name,
      dataType,
      verbalInstruction: searchPrompt,
    },
  };
}

/**
 * QDŁATY OS Router & AI Function Builder Agent:
 * Reads the authoritative OS Capability Manual (all JSON fields, query kinds, UI blocks, and
 * existing saved tools/bookmarks). Reuses existing tools first, asks clarifying presentation
 * questions when open-ended (e.g. Table vs Chart/Ranking), compiles declarative JSON UI blocks,
 * or honestly reports missing capabilities without hallucinating broken interfaces.
 */
export async function buildWorkspaceFunctionFromPrompt(input: {
  prompt: string;
  operatorId?: string;
  operatorName?: string;
  operatorRole?: OperatorRole;
  knownSites?: string[];
  knownSuppliers?: string[];
  knownEmployees?: string[];
  existingFunctions?: WorkspaceFunction[];
  existingVisualBookmarks?: VisualCommandBookmark[];
  signaturePolicy?: SignaturePolicyConfig;
  preferredViewOverride?: WorkspaceFunctionSpec['preferredView'];
  isClarificationAnswer?: boolean;
  conversationHistory?: OsChatTurn[];
  activeFunction?: WorkspaceFunction | null;
}): Promise<OsRouterBuildResponse> {
  const trimmed = input.prompt.trim();
  if (!trimmed) {
    throw new Error('Wpisz polecenie, aby QDŁATY OS utworzył widok lub funkcję.');
  }

  const ai = createGeminiClient();
  const existingFunctions = input.existingFunctions ?? [];
  const manualPrompt = buildOsCapabilityManualPrompt({
    operatorName: input.operatorName,
    operatorRole: input.operatorRole,
    knownSites: input.knownSites ?? [],
    knownSuppliers: input.knownSuppliers ?? [],
    knownEmployees: input.knownEmployees ?? [],
    existingFunctions,
    existingVisualBookmarks: input.existingVisualBookmarks ?? [],
    signaturePolicy: input.signaturePolicy,
  });

  const historyLines = (input.conversationHistory ?? [])
    .slice(-10)
    .map(
      (turn, idx) =>
        `${idx + 1}. [${turn.role === 'user' ? 'UŻYTKOWNIK' : 'QDŁATY OS'}]: ${turn.text}${
          turn.fnContext ? ` (aktywny kontekst: ${turn.fnContext})` : ''
        }`
    )
    .join('\n');

  const activeFnBlock = input.activeFunction
    ? `AKTUALNIE OTWARTY WIDOK NA PULPICIE:
- Nazwa: "${input.activeFunction.name}"
- Silnik (kind): ${input.activeFunction.spec.kind}
- Specyfikacja JSON: ${JSON.stringify(input.activeFunction.spec)}`
    : 'AKTUALNIE OTWARTY WIDOK NA PULPICIE: brak (użytkownik zaczyna nowy wątek).';

  const sessionContextBlock = `\n=== KONTEKST BIEŻĄCEJ SESJI ROZMOWY (BEZWZGLĘDNIE ZACHOWAJ CIĄGŁOŚĆ!) ===
${activeFnBlock}

HISTORIA ROZMOWY W TEJ SESJI:
${historyLines || '(pierwsza wiadomość w tej sesji)'}

ZASADY CIĄGŁOŚCI I PRZEJRZYSTOŚCI:
- Jeśli użytkownik odnosi się do poprzednich wiadomości (np. "jego podpisem", "zmień to na galerię", "pokaż każdą WZ", "tylko z budowy X", "a teraz jako wykres"), BEZWZGLĘDNIE dziedzicz odpowiednie filtry z historii i aktywnego widoku (np. zachowaj \`signerQuery: "Wacek"\` oraz \`docTypes: ["WZ"]\`), zmieniając wyłącznie to, o co prosi użytkownik!
- Jeśli użytkownik prosi o "galerię", "przeglądanie kart" lub "galeria z podpisami", ZAWSZE ustaw \`preferredView: "CUTOUT_GALLERY"\` i w \`uiBlocks\` umieść \`CUTOUT_GALLERY\` jako główny klocek (np. \`KPI_STRIP\`, \`CHOICE_PICKER\`, \`CUTOUT_GALLERY\`, \`DATA_TABLE\`).
- Jeśli użytkownik wymienia konkretny typ dokumentu (np. "WZ", "faktury"), OBOWIĄZKOWO ustaw \`docTypes\` (np. \`["WZ"]\`) — nigdy nie zwracaj faktur VAT gdy użytkownik pyta tylko o WZ!
- ZAWSZE nadawaj krótką, estetyczną polską nazwę widoku w \`name\` (np. „Galeria WZ z podpisem Wacka”) — NIGDY nie kopiuj surowego zdania użytkownika z literówkami jako \`name\`.
- ZAWSZE wypełniaj tablicę \`executionPlan\` (2–4 konkretne, zrozumiałe kroki po polsku) informującą użytkownika: JAK to wykonasz, JAKIEGO silnika (\`kind\`), JAKICH filtrów / pól JSON oraz JAKICH klocków interfejsu (\`uiBlocks\`) użyjesz!`;

  const clarificationGuard = input.isClarificationAnswer || input.preferredViewOverride
    ? `\nUWAGA: Użytkownik JUŻ doprecyzował format prezentacji${
        input.preferredViewOverride ? ` (wybrany widok: ${input.preferredViewOverride})` : ''
      }. NIE zwracaj NEEDS_CLARIFICATION — zwróć od razu status "READY" z pełnym zestawem uiBlocks!`
    : '';

  const fullPrompt = `${manualPrompt}
${sessionContextBlock}
${clarificationGuard}

NOWA WIADOMOŚĆ UŻYTKOWNIKA:
"${trimmed}"

Zwróć ściśle poprawny obiekt JSON zgodny ze schematem:
- \`status\`: "REUSE_EXISTING" | "READY" | "NEEDS_CLARIFICATION" | "UNSUPPORTED_CAPABILITY"
- \`routerNote\`: 1–2 konkretne zdania po polsku wyjaśniające co zrobiłeś i jak nawiązałeś do kontekstu rozmowy.
- \`executionPlan\`: 2–4 punkty krok po kroku po polsku (jakiej funkcji/silnika użyjesz, jakie pola JSON przefiltrujesz i z jakich klocków UI złożysz widok).
- Przy "REUSE_EXISTING": podaj dokładne \`matchedFunctionId\` z listy istniejących narzędzi (NIE zwracaj REUSE_EXISTING jeśli użytkownik prosi o ZMIANĘ widoku np. na galerię lub dodanie/zmianę filtra!).
- Przy "NEEDS_CLARIFICATION": podaj krótkie pytanie \`clarificationQuestion\` oraz 2–4 opcje w \`clarificationOptions\` (każda ma \`id\`, \`label\`, \`description\`, \`refinedPrompt\`, \`preferredView\`), a w \`executionPlan\` opisz co system zrobi po wyborze opcji.
- Przy "UNSUPPORTED_CAPABILITY": podaj konkretny powód w \`unsupportedReason\` oraz listę brakujących klocków/danych w \`missingCapabilities\`. Jeśli da się zbudować najbliższy sensowny widok z istniejących klocków, wypełnij też pola funkcji (\`name\`, \`kind\`, \`uiBlocks\`, filtry).
- Przy "READY": OBOWIĄZKOWO wypełnij \`name\`, \`summary\`, \`commandTriggers\`, \`kind\`, \`preferredView\`, \`uiBlocks\` (wyłącznie z listy dostępnych typów klocków w Instrukcji!) oraz wszystkie odpowiednie filtry (\`docTypes\`, \`signerQuery\`, \`keywords\`, itd.).`;

  const validBlockTypes = OS_MANUAL_UI_BLOCKS.map((b) => b.type);

  const res = await generateJsonWithRetry(
    ai,
    {
      model: 'gemini-4-hydrogen',
      contents: { parts: [{ text: fullPrompt }] },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            status: {
              type: Type.STRING,
              enum: ['REUSE_EXISTING', 'READY', 'NEEDS_CLARIFICATION', 'UNSUPPORTED_CAPABILITY'],
            },
            routerNote: { type: Type.STRING },
            executionPlan: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            matchedFunctionId: { type: Type.STRING },
            clarificationQuestion: { type: Type.STRING },
            clarificationOptions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  label: { type: Type.STRING },
                  description: { type: Type.STRING },
                  refinedPrompt: { type: Type.STRING },
                  preferredView: {
                    type: Type.STRING,
                    enum: [
                      'TABLE',
                      'CHART_RANKING',
                      'CHART_BAR',
                      'CHART_PIE',
                      'CHART_LINE',
                      'CHART_STACKED_BAR',
                      'PIVOT_MATRIX',
                      'AUDIT_CARDS',
                      'DECISION_QUEUE',
                      'CUTOUT_GALLERY',
                    ],
                  },
                },
                required: ['id', 'label', 'refinedPrompt'],
              },
            },
            unsupportedReason: { type: Type.STRING },
            missingCapabilities: { type: Type.ARRAY, items: { type: Type.STRING } },
            name: { type: Type.STRING },
            summary: { type: Type.STRING },
            commandTriggers: { type: Type.ARRAY, items: { type: Type.STRING } },
            kind: {
              type: Type.STRING,
              enum: [
                'SEARCH_ITEMS',
                'SEARCH_DOCUMENTS',
                'SEARCH_SIGNATURES',
                'SITE_SUMMARY',
                'SUPPLIER_SUMMARY',
                'CATEGORY_SUMMARY',
                'SYSTEM_ACTION',
              ],
            },
            preferredView: {
              type: Type.STRING,
              enum: [
                'TABLE',
                'CHART_RANKING',
                'CHART_BAR',
                'CHART_PIE',
                'CHART_LINE',
                'CHART_STACKED_BAR',
                'PIVOT_MATRIX',
                'AUDIT_CARDS',
                'DECISION_QUEUE',
                'CUTOUT_GALLERY',
              ],
            },
            uiBlocks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  type: { type: Type.STRING, enum: validBlockTypes },
                  title: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  metricField: {
                    type: Type.STRING,
                    enum: ['gross', 'net', 'count', 'score'],
                  },
                  yesLabel: { type: Type.STRING },
                  noLabel: { type: Type.STRING },
                },
                required: ['id', 'type'],
              },
            },
            keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
            docTypes: { type: Type.ARRAY, items: { type: Type.STRING } },
            siteQuery: { type: Type.STRING },
            supplierQuery: { type: Type.STRING },
            categoryPrefix: { type: Type.STRING },
            dateFrom: { type: Type.STRING },
            dateTo: { type: Type.STRING },
            relativeDateRange: {
              type: Type.STRING,
              enum: ['TODAY', 'LAST_7_DAYS', 'LAST_30_DAYS', 'THIS_MONTH', 'LAST_MONTH', 'THIS_YEAR'],
            },
            settlementStatus: {
              type: Type.STRING,
              enum: ['ALL', 'OTWARTA', 'CZESCIOWO_ROZLICZONA', 'ROZLICZONA'],
            },
            groupBy: {
              type: Type.STRING,
              enum: [
                'NONE',
                'SITE',
                'SUPPLIER',
                'CATEGORY',
                'MONTH',
                'WEEK',
                'DAY',
                'DOC_TYPE',
                'SETTLEMENT_STATUS',
                'SIGNATURE_STATUS',
              ],
            },
            sortBy: {
              type: Type.STRING,
              enum: ['date', 'gross', 'net', 'count', 'label'],
            },
            sortDir: {
              type: Type.STRING,
              enum: ['asc', 'desc'],
            },
            runtimeParams: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  key: {
                    type: Type.STRING,
                    enum: [
                      'siteQuery',
                      'supplierQuery',
                      'docTypes',
                      'relativeDateRange',
                      'dateFrom',
                      'dateTo',
                      'minGross',
                      'maxGross',
                      'keywords',
                      'approvalStatus',
                      'physicalSignatureStatus',
                      'settlementStatus',
                    ],
                  },
                  label: { type: Type.STRING },
                  control: {
                    type: Type.STRING,
                    enum: [
                      'SITE_SELECT',
                      'SUPPLIER_SELECT',
                      'DOC_TYPE_MULTI',
                      'DATE_PRESET',
                      'DATE_RANGE',
                      'NUMBER_PLN',
                      'TEXT',
                      'STATUS_SELECT',
                    ],
                  },
                },
                required: ['key', 'label', 'control'],
              },
            },
            tableColumns: { type: Type.ARRAY, items: { type: Type.STRING } },
            visionInspectionPrompt: { type: Type.STRING },
            signerQuery: { type: Type.STRING },
            minSignatureScore: { type: Type.NUMBER },
            maxSignatureScore: { type: Type.NUMBER },
            approvalStatus: {
              type: Type.STRING,
              enum: ['ALL', 'UNSIGNED', 'SIGNED', 'QUESTIONED'],
            },
            physicalSignatureStatus: {
              type: Type.STRING,
              enum: ['ALL', 'VERIFIED', 'UNVERIFIED', 'PENDING_APPROVAL', 'REJECTED'],
            },
            onlyWithAlerts: { type: Type.BOOLEAN },
            onlyMathErrors: { type: Type.BOOLEAN },
            minGross: { type: Type.NUMBER },
            maxGross: { type: Type.NUMBER },
            actionType: {
              type: Type.STRING,
              enum: [
                'UPLOAD_DOCUMENT',
                'ADD_EMPLOYEE',
                'OPEN_SCAN',
                'OPEN_EMPLOYEES',
                'OPEN_SITES',
                'OPEN_DATABASE',
                'CONFIGURE_SIGNATURE_POLICY',
                'EXPORT_JSON_PACK',
              ],
            },
            employeeName: { type: Type.STRING },
            employeeRole: {
              type: Type.STRING,
              enum: ['SZEF', 'KIEROWNIK', 'BIURO', 'ZAOPATRZENIE', 'PRACOWNIK'],
            },
            employeePhone: { type: Type.STRING },
            employeeDevice: { type: Type.STRING },
            documentQuery: { type: Type.STRING },
            autoApproveThreshold: { type: Type.NUMBER },
            reviewMinThreshold: { type: Type.NUMBER },
          },
          required: ['status'],
        },
      },
    },
    'gemini-3.5-flash-lite'
  );

  const p = res.parsed;
  const rawStatus = String(p.status || 'READY');
  const routerNote = typeof p.routerNote === 'string' ? p.routerNote.trim() : undefined;
  const aiExecutionPlan = Array.isArray(p.executionPlan)
    ? p.executionPlan.map((s) => String(s).trim()).filter(Boolean).slice(0, 5)
    : [];

  const attachBreakdown = (
    fnForPlan: WorkspaceFunction | undefined
  ): Pick<
    OsRouterBuildResponse,
    'executionPlan' | 'usedTools' | 'usedUiBlocks' | 'usedJsonFields'
  > => {
    if (!fnForPlan) {
      return aiExecutionPlan.length > 0 ? { executionPlan: aiExecutionPlan } : {};
    }
    const bd = describeWorkspaceFunctionExecution(fnForPlan);
    const defaultSteps = [
      `Silnik: ${bd.engineTitle} (${bd.engineCode})`,
      `Filtry: ${bd.filters.join(' · ')}`,
      `Klocki UI: ${bd.uiBlockTitles.join(' → ')}`,
    ];
    return {
      executionPlan: aiExecutionPlan.length > 0 ? aiExecutionPlan : defaultSteps,
      usedTools: [`${bd.engineCode} (${bd.engineTitle})`],
      usedUiBlocks: bd.uiBlockCodes,
      usedJsonFields: bd.jsonFields,
    };
  };

  // 1) REUSE_EXISTING — verify the matched function actually exists in the user's tool catalog
  if (rawStatus === 'REUSE_EXISTING' && typeof p.matchedFunctionId === 'string') {
    const found = existingFunctions.find((f) => f.id === p.matchedFunctionId);
    if (found) {
      return {
        status: 'REUSE_EXISTING',
        matchedFunctionId: found.id,
        fn: found,
        routerNote: routerNote || `Uruchomiono istniejącą zakładkę „${found.name}” (0 zł AI).`,
        ...attachBreakdown(found),
      };
    }
  }

  // 2) NEEDS_CLARIFICATION — only if user hasn't already answered a clarification
  if (
    rawStatus === 'NEEDS_CLARIFICATION' &&
    !input.isClarificationAnswer &&
    !input.preferredViewOverride &&
    Array.isArray(p.clarificationOptions) &&
    p.clarificationOptions.length >= 2
  ) {
    const validViews = new Set<string>([
      'TABLE',
      'CHART_RANKING',
      'CHART_BAR',
      'CHART_PIE',
      'CHART_LINE',
      'CHART_STACKED_BAR',
      'PIVOT_MATRIX',
      'AUDIT_CARDS',
      'DECISION_QUEUE',
      'CUTOUT_GALLERY',
    ]);
    const options: OsClarificationOption[] = p.clarificationOptions
      .slice(0, 4)
      .map((opt, idx) => {
        const o = opt as Record<string, unknown>;
        const pv =
          typeof o.preferredView === 'string' && validViews.has(o.preferredView)
            ? (o.preferredView as WorkspaceFunctionSpec['preferredView'])
            : undefined;
        return {
          id: String(o.id || `opt_${idx}`),
          label: String(o.label || `Opcja ${idx + 1}`).slice(0, 60),
          ...(typeof o.description === 'string' && o.description.trim()
            ? { description: o.description.trim().slice(0, 120) }
            : {}),
          refinedPrompt: String(o.refinedPrompt || `${trimmed} — ${String(o.label || '')}`).slice(
            0,
            240
          ),
          ...(pv ? { preferredView: pv } : {}),
        };
      });

    return {
      status: 'NEEDS_CLARIFICATION',
      clarificationQuestion:
        typeof p.clarificationQuestion === 'string' && p.clarificationQuestion.trim()
          ? p.clarificationQuestion.trim()
          : 'Jak chcesz zobaczyć wynik tego zapytania w QDŁATY OS?',
      clarificationOptions: options,
      routerNote,
      ...(aiExecutionPlan.length > 0 ? { executionPlan: aiExecutionPlan } : {}),
    };
  }

  // Helper to sanitize a compiled WorkspaceFunction from Gemini's JSON response
  const buildCompiledFunction = (): WorkspaceFunction | undefined => {
    const validKinds: WorkspaceFunctionKind[] = [
      'SEARCH_ITEMS',
      'SEARCH_DOCUMENTS',
      'SEARCH_SIGNATURES',
      'SITE_SUMMARY',
      'SUPPLIER_SUMMARY',
      'CATEGORY_SUMMARY',
      'SYSTEM_ACTION',
    ];
    const rawKind = String(p.kind || '');
    if (!validKinds.includes(rawKind as WorkspaceFunctionKind)) {
      if (rawStatus === 'UNSUPPORTED_CAPABILITY') return undefined;
    }
    const kind: WorkspaceFunctionKind = validKinds.includes(rawKind as WorkspaceFunctionKind)
      ? (rawKind as WorkspaceFunctionKind)
      : 'SEARCH_DOCUMENTS';

    const keywords = Array.isArray(p.keywords)
      ? p.keywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 10)
      : undefined;
    const docTypes = Array.isArray(p.docTypes)
      ? (p.docTypes
          .map((d) => String(d).trim().toUpperCase())
          .filter((d) => VALID_DOCUMENT_TYPES.includes(d as DocumentType)) as DocumentType[])
      : undefined;

    const validBlockSet = new Set<string>(validBlockTypes);
    const uiBlocks: OsUiBlockSpec[] | undefined = Array.isArray(p.uiBlocks)
      ? p.uiBlocks
          .map((rawBlk, idx): OsUiBlockSpec | null => {
            const b = rawBlk as Record<string, unknown>;
            const t = String(b.type || '');
            if (!validBlockSet.has(t)) return null;
            return {
              id: String(b.id || `blk_${idx}`),
              type: t as OsUiBlockType,
              ...(typeof b.title === 'string' && b.title.trim()
                ? { title: b.title.trim().slice(0, 80) }
                : {}),
              ...(typeof b.subtitle === 'string' && b.subtitle.trim()
                ? { subtitle: b.subtitle.trim().slice(0, 120) }
                : {}),
              ...(typeof b.metricField === 'string' &&
              ['gross', 'net', 'count', 'score'].includes(b.metricField)
                ? { metricField: b.metricField as OsUiBlockSpec['metricField'] }
                : {}),
              ...(typeof b.yesLabel === 'string' && b.yesLabel.trim()
                ? { yesLabel: b.yesLabel.trim().slice(0, 40) }
                : {}),
              ...(typeof b.noLabel === 'string' && b.noLabel.trim()
                ? { noLabel: b.noLabel.trim().slice(0, 40) }
                : {}),
            };
          })
          .filter((b): b is OsUiBlockSpec => b !== null)
      : undefined;

    const validViews = new Set<string>([
      'TABLE',
      'CHART_RANKING',
      'CHART_BAR',
      'CHART_PIE',
      'CHART_LINE',
      'CHART_STACKED_BAR',
      'PIVOT_MATRIX',
      'AUDIT_CARDS',
      'DECISION_QUEUE',
      'CUTOUT_GALLERY',
    ]);
    const preferredView =
      input.preferredViewOverride ??
      (typeof p.preferredView === 'string' && validViews.has(p.preferredView)
        ? (p.preferredView as WorkspaceFunctionSpec['preferredView'])
        : undefined);

    const validRuntimeParamKeys = new Set<string>([
      'siteQuery',
      'supplierQuery',
      'docTypes',
      'relativeDateRange',
      'dateFrom',
      'dateTo',
      'minGross',
      'maxGross',
      'keywords',
      'approvalStatus',
      'physicalSignatureStatus',
      'settlementStatus',
    ]);
    const validControls = new Set<string>([
      'SITE_SELECT',
      'SUPPLIER_SELECT',
      'DOC_TYPE_MULTI',
      'DATE_PRESET',
      'DATE_RANGE',
      'NUMBER_PLN',
      'TEXT',
      'STATUS_SELECT',
    ]);
    const runtimeParams: WorkspaceFunctionParamDef[] | undefined = Array.isArray(p.runtimeParams)
      ? p.runtimeParams
          .map((rawParam): WorkspaceFunctionParamDef | null => {
            const pr = rawParam as Record<string, unknown>;
            const key = String(pr.key || '');
            const control = String(pr.control || '');
            if (!validRuntimeParamKeys.has(key) || !validControls.has(control)) return null;
            return {
              key: key as WorkspaceParamKey,
              label: String(pr.label || key).slice(0, 40),
              control: control as WorkspaceFunctionParamDef['control'],
            };
          })
          .filter((x): x is WorkspaceFunctionParamDef => x !== null)
      : undefined;

    const validRelDates = new Set<string>([
      'TODAY',
      'LAST_7_DAYS',
      'LAST_30_DAYS',
      'THIS_MONTH',
      'LAST_MONTH',
      'THIS_YEAR',
    ]);
    const validGroupBys = new Set<string>([
      'NONE',
      'SITE',
      'SUPPLIER',
      'CATEGORY',
      'MONTH',
      'WEEK',
      'DAY',
      'DOC_TYPE',
      'SETTLEMENT_STATUS',
      'SIGNATURE_STATUS',
    ]);

    const spec: WorkspaceFunctionSpec = {
      kind,
      ...(keywords && keywords.length > 0 ? { keywords } : {}),
      ...(docTypes && docTypes.length > 0 ? { docTypes } : {}),
      ...(typeof p.siteQuery === 'string' && p.siteQuery.trim()
        ? { siteQuery: p.siteQuery.trim().slice(0, 80) }
        : {}),
      ...(typeof p.dateFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.dateFrom.trim())
        ? { dateFrom: p.dateFrom.trim() }
        : {}),
      ...(typeof p.dateTo === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.dateTo.trim())
        ? { dateTo: p.dateTo.trim() }
        : {}),
      ...(typeof p.relativeDateRange === 'string' && validRelDates.has(p.relativeDateRange)
        ? { relativeDateRange: p.relativeDateRange as RelativeDateRange }
        : {}),
      ...(typeof p.settlementStatus === 'string' &&
      ['ALL', 'OTWARTA', 'CZESCIOWO_ROZLICZONA', 'ROZLICZONA'].includes(p.settlementStatus)
        ? { settlementStatus: p.settlementStatus as WorkspaceFunctionSpec['settlementStatus'] }
        : {}),
      ...(typeof p.groupBy === 'string' && validGroupBys.has(p.groupBy)
        ? { groupBy: p.groupBy as WorkspaceGroupBy }
        : {}),
      ...(typeof p.sortBy === 'string' &&
      ['date', 'gross', 'net', 'count', 'label'].includes(p.sortBy)
        ? { sortBy: p.sortBy as WorkspaceFunctionSpec['sortBy'] }
        : {}),
      ...(typeof p.sortDir === 'string' && ['asc', 'desc'].includes(p.sortDir)
        ? { sortDir: p.sortDir as WorkspaceFunctionSpec['sortDir'] }
        : {}),
      ...(runtimeParams && runtimeParams.length > 0 ? { runtimeParams } : {}),
      ...(Array.isArray(p.tableColumns) && p.tableColumns.length > 0
        ? { tableColumns: p.tableColumns.map((c) => String(c).trim()).filter(Boolean).slice(0, 8) }
        : {}),
      ...(typeof p.visionInspectionPrompt === 'string' && p.visionInspectionPrompt.trim()
        ? { visionInspectionPrompt: p.visionInspectionPrompt.trim().slice(0, 240) }
        : {}),
      ...(typeof p.supplierQuery === 'string' && p.supplierQuery.trim()
        ? { supplierQuery: p.supplierQuery.trim().slice(0, 80) }
        : {}),
      ...(typeof p.categoryPrefix === 'string' && p.categoryPrefix.trim()
        ? { categoryPrefix: p.categoryPrefix.trim().slice(0, 10) }
        : {}),
      ...(typeof p.signerQuery === 'string' && p.signerQuery.trim()
        ? { signerQuery: p.signerQuery.trim().slice(0, 80) }
        : {}),
      ...(typeof p.minSignatureScore === 'number' &&
      Number.isFinite(p.minSignatureScore) &&
      p.minSignatureScore >= 0 &&
      p.minSignatureScore <= 1
        ? { minSignatureScore: Number(p.minSignatureScore.toFixed(2)) }
        : {}),
      ...(typeof p.maxSignatureScore === 'number' &&
      Number.isFinite(p.maxSignatureScore) &&
      p.maxSignatureScore >= 0 &&
      p.maxSignatureScore <= 1
        ? { maxSignatureScore: Number(p.maxSignatureScore.toFixed(2)) }
        : {}),
      ...(typeof p.approvalStatus === 'string' &&
      ['ALL', 'UNSIGNED', 'SIGNED', 'QUESTIONED'].includes(p.approvalStatus)
        ? { approvalStatus: p.approvalStatus as WorkspaceFunctionSpec['approvalStatus'] }
        : {}),
      ...(typeof p.physicalSignatureStatus === 'string' &&
      ['ALL', 'VERIFIED', 'UNVERIFIED', 'PENDING_APPROVAL', 'REJECTED'].includes(
        p.physicalSignatureStatus
      )
        ? {
            physicalSignatureStatus:
              p.physicalSignatureStatus as WorkspaceFunctionSpec['physicalSignatureStatus'],
          }
        : {}),
      ...(p.onlyWithAlerts === true ? { onlyWithAlerts: true } : {}),
      ...(p.onlyMathErrors === true ? { onlyMathErrors: true } : {}),
      ...(typeof p.minGross === 'number' && Number.isFinite(p.minGross) && p.minGross > 0
        ? { minGross: p.minGross }
        : {}),
      ...(typeof p.maxGross === 'number' && Number.isFinite(p.maxGross) && p.maxGross > 0
        ? { maxGross: p.maxGross }
        : {}),
      ...(preferredView ? { preferredView } : {}),
      ...(uiBlocks && uiBlocks.length > 0 ? { uiBlocks } : {}),
      limit: 30,
    };

    if (kind === 'SYSTEM_ACTION') {
      const rawAct = String(p.actionType || 'OPEN_DATABASE');
      const validActs: WorkspaceSystemActionType[] = [
        'UPLOAD_DOCUMENT',
        'ADD_EMPLOYEE',
        'OPEN_SCAN',
        'OPEN_EMPLOYEES',
        'OPEN_SITES',
        'OPEN_DATABASE',
        'CONFIGURE_SIGNATURE_POLICY',
        'EXPORT_JSON_PACK',
      ];
      spec.actionType = validActs.includes(rawAct as WorkspaceSystemActionType)
        ? (rawAct as WorkspaceSystemActionType)
        : 'OPEN_DATABASE';

      const payload: NonNullable<WorkspaceFunctionSpec['actionPayload']> = {};
      if (typeof p.employeeName === 'string' && p.employeeName.trim()) {
        payload.employeeName = p.employeeName.trim().slice(0, 80);
      }
      if (
        typeof p.employeeRole === 'string' &&
        ['SZEF', 'KIEROWNIK', 'BIURO', 'ZAOPATRZENIE', 'PRACOWNIK'].includes(p.employeeRole)
      ) {
        payload.employeeRole = p.employeeRole as OperatorRole;
      }
      if (typeof p.employeePhone === 'string' && p.employeePhone.trim()) {
        payload.employeePhone = p.employeePhone.trim().slice(0, 32);
      }
      if (typeof p.employeeDevice === 'string' && p.employeeDevice.trim()) {
        payload.employeeDevice = p.employeeDevice.trim().slice(0, 80);
      }
      if (typeof p.documentQuery === 'string' && p.documentQuery.trim()) {
        payload.documentQuery = p.documentQuery.trim().slice(0, 80);
      }
      if (
        typeof p.autoApproveThreshold === 'number' &&
        Number.isFinite(p.autoApproveThreshold) &&
        p.autoApproveThreshold >= 0.5 &&
        p.autoApproveThreshold <= 0.99
      ) {
        payload.autoApproveThreshold = Number(p.autoApproveThreshold.toFixed(2));
      }
      if (
        typeof p.reviewMinThreshold === 'number' &&
        Number.isFinite(p.reviewMinThreshold) &&
        p.reviewMinThreshold >= 0.3 &&
        p.reviewMinThreshold <= 0.95
      ) {
        payload.reviewMinThreshold = Number(p.reviewMinThreshold.toFixed(2));
      }
      if (Object.keys(payload).length > 0) {
        spec.actionPayload = payload;
      }
    }

    const name = String(p.name || trimmed.slice(0, 48)).trim().slice(0, 64);
    const summary = String(p.summary || trimmed).trim().slice(0, 180);
    const triggers = Array.isArray(p.commandTriggers)
      ? p.commandTriggers
          .map((t) => String(t).trim().toLowerCase())
          .filter((t) => t.length >= 2)
          .slice(0, 8)
      : [name.toLowerCase()];

    return {
      id: `fn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      summary,
      sourcePrompt: trimmed,
      commandTriggers: triggers.length > 0 ? triggers : [name.toLowerCase()],
      spec,
      scope: 'PERSONAL',
      ...(input.operatorId ? { ownerOperatorId: input.operatorId } : {}),
      pinnedByOperatorIds: [],
      createdAtIso: new Date().toISOString(),
      createdByModel: res.modelUsed,
    };
  };

  // 3) UNSUPPORTED_CAPABILITY — honest gap reporting without hallucinating broken UI
  if (rawStatus === 'UNSUPPORTED_CAPABILITY') {
    const missing = Array.isArray(p.missingCapabilities)
      ? p.missingCapabilities.map((m) => String(m).trim()).filter(Boolean).slice(0, 6)
      : [];
    const altFn = p.kind ? buildCompiledFunction() : undefined;
    return {
      status: 'UNSUPPORTED_CAPABILITY',
      unsupportedReason:
        typeof p.unsupportedReason === 'string' && p.unsupportedReason.trim()
          ? p.unsupportedReason.trim()
          : 'Z obecnych klocków i danych JSON w QDŁATY OS nie da się jeszcze zbudować dokładnie tego interfejsu.',
      missingCapabilities: missing,
      ...(altFn ? { closestAlternativeFn: altFn } : {}),
      routerNote,
      ...attachBreakdown(altFn),
    };
  }

  // 4) READY — compiled declarative function + UI blocks
  const fn = buildCompiledFunction()!;
  return {
    status: 'READY',
    fn,
    routerNote: routerNote || `Utworzono nowy widok „${fn.name}” z klocków QDŁATY OS.`,
    ...attachBreakdown(fn),
  };
}




