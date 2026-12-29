import { checkHeaderFingerprint, normalizeHeaderText } from './incomingRouter';
import { sanitizeAuditSkillIds } from './mathAuditSkills';
import { normalizeNip, parsePolishNumber, parseVatRate } from './mathEngine';
import type {
  CanonicalColumnField,
  ContractorMathProfile,
  ContractorTemplate,
  DocumentClassificationProfile,
  DocumentType,
  ExtractedFinancialDocument,
  FinancialLineItem,
  LinePricingBasis,
  MathMode,
  VatAggregationMode,
  VatBucketSummary,
  VirtualColumnMapping,
} from './types';

export const VALID_DOC_TYPES: DocumentType[] = [
  'FAKTURA_VAT',
  'FAKTURA_ZALICZKOWA',
  'WZ',
  'KOREKTA',
  'PARAGON',
  'RACHUNEK',
  'PROFORMA',
  'INNY',
];

export const VALID_CANONICAL_FIELDS: CanonicalColumnField[] = [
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

export const VALID_COL_DATA_TYPES: VirtualColumnMapping['dataType'][] = [
  'integer',
  'string',
  'decimal',
  'percent',
  'currency',
];

export const VALID_PRICING_BASIS: LinePricingBasis[] = [
  'NET_UNIT_TO_NET_AND_VAT',
  'GROSS_UNIT_TO_GROSS_AND_NET',
  'GROSS_TOTAL_REVERSE_VAT',
  'QUANTITY_ONLY',
];

export interface MappedDoclingPayload {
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
  siteHintLabel?: string;
  siteCandidates?: Array<{
    rawText?: string;
    sourceLabel?: string;
  }>;
  ksefNumber?: string;
  relatedWzNumbers?: string[];
  paymentMethod?: string;
  paymentDueDate?: string;
  bankAccount?: string;
  extraMetadata?: Array<{
    fieldKey?: string;
    value?: string | number | boolean | null;
  }>;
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
    extraFields?: Array<{
      header?: string;
      value?: string | number | null;
    }>;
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
  proposedColumns?: Array<{
    sourceHeader?: string;
    canonicalField?: string;
    dataType?: string;
    required?: boolean;
    verbalRule?: string;
    columnSource?: string;
    formulaExpression?: string;
  }>;
  proposedMathProfile?: {
    pricingBasis?: string;
    vatAggregationMode?: string;
    roundingPolicy?: string;
    auditSkillIds?: string[];
    aiRationale?: string;
  };
  documentClassification?: {
    documentType?: string;
    documentSubtype?: string;
    evidencePhrases?: string[];
    detectedErpSoftware?: string;
    accountingMeaning?: string;
  };
}

export function toOptionalNum(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const parsed = typeof val === 'number' ? val : parsePolishNumber(String(val));
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : undefined;
}

export function validateMappedDoclingPayload(
  payload: MappedDoclingPayload,
  opts: { hasItemsTable: boolean; hasMonetaryTotals: boolean }
): { valid: boolean; reason?: string } {
  if (payload.isContractOrProtocol === true) {
    return { valid: true };
  }

  const lines = Array.isArray(payload.lineItems) ? payload.lineItems : [];
  if (opts.hasItemsTable && lines.length === 0) {
    return {
      valid: false,
      reason: 'Model zwrócił 0 pozycji mimo wykrytej tabeli pozycji w Document AI.',
    };
  }

  if (opts.hasMonetaryTotals && payload.mathMode !== 'QUANTITY_ONLY') {
    const hasLineAmount = lines.some((l) =>
      [l.netValue, l.grossValue, l.unitNetPrice, l.unitGrossPrice].some((v) => {
        const n = toOptionalNum(v);
        return n !== undefined && Math.abs(n) > 0;
      })
    );
    const summaryNet = toOptionalNum(payload.summary?.totalNet) ?? 0;
    const summaryGross = toOptionalNum(payload.summary?.totalGross) ?? 0;
    const hasSummaryAmount = Math.abs(summaryNet) > 0 || Math.abs(summaryGross) > 0;

    if (!hasLineAmount && !hasSummaryAmount) {
      return {
        valid: false,
        reason: 'Model zwrócił zerowe/puste kwoty mimo tabeli VAT w Document AI.',
      };
    }
  }

  return { valid: true };
}

export interface DoclingCompletenessReport {
  isComplete: boolean;
  missingIssues: string[];
}

const SUMMARY_ROW_PREFIX_RE = /^(razem|suma|w\s+tym|og[oó][łl]em|do\s+zap[łl]aty)\b/i;

/**
 * Counts non-empty, non-summary rows in the primary items table extracted by Document AI.
 */
export function countExpectedItemRows(rows?: string[][]): number {
  if (!Array.isArray(rows) || rows.length === 0) return 0;
  let count = 0;
  for (const row of rows) {
    const nonEmpty = (row ?? []).map((c) => String(c ?? '').trim()).filter(Boolean);
    if (nonEmpty.length === 0) continue;
    if (SUMMARY_ROW_PREFIX_RE.test(nonEmpty[0])) continue;
    count++;
  }
  return count;
}

/**
 * Checks whether printed financial & custom columns present in the document headers
 * (e.g. Wartość netto, Cena brutto, Wartość brutto, Brak, GTIN, summary.totalGross)
 * and expected row counts from Layout Parser were actually extracted.
 */
export function validateDoclingTableCompleteness(
  doc: ExtractedFinancialDocument,
  options?: {
    primaryTableHeaders?: string[];
    primaryTableRows?: string[][];
    markdown?: string;
  }
): DoclingCompletenessReport {
  const missingIssues: string[] = [];

  const expectedRowCount = countExpectedItemRows(options?.primaryTableRows);
  if (expectedRowCount > 0 && doc.lineItems.length < expectedRowCount) {
    missingIssues.push(
      `Wykryto ${expectedRowCount} wierszy pozycji w tabeli Document AI, a zmapowano tylko ${doc.lineItems.length} — sprawdź brakujące wiersze i przepisz wszystkie pozycje!`
    );
  }
  if (
    expectedRowCount > 0 &&
    doc.lineItems.length > expectedRowCount &&
    doc.lineItems.some((l) => SUMMARY_ROW_PREFIX_RE.test((l.productName ?? '').trim()))
  ) {
    missingIssues.push(
      'Wiersz podsumowania (Razem / Suma) został błędnie włączony jako pozycja w `lineItems` — usuń go i pozostaw wyłącznie faktyczne pozycje towarowe.'
    );
  }

  if (doc.mathMode === 'QUANTITY_ONLY' || doc.lineItems.length === 0) {
    return { isComplete: missingIssues.length === 0, missingIssues };
  }

  const allHeaders = Array.from(
    new Set([...(doc.rawHeaders ?? []), ...(options?.primaryTableHeaders ?? [])])
  );
  const normHeaders = allHeaders.map((h) => h.toLowerCase().trim());

  const hasNetValueCol = normHeaders.some(
    (h) => /(warto[śs][ćc]|wart\.|kwota)/.test(h) && h.includes('netto')
  );
  const hasUnitGrossCol = normHeaders.some(
    (h) => h.includes('cena') && h.includes('brutto')
  );
  const hasGrossValueCol = normHeaders.some(
    (h) => /(warto[śs][ćc]|wart\.|kwota)/.test(h) && h.includes('brutto')
  );
  const hasSummaryGrossInText = Boolean(
    hasGrossValueCol ||
      hasUnitGrossCol ||
      /(?:razem\s+do\s+zap[łl]aty|wart\.\s*w\s*cenach\s*sprzed\.\s*brutto|warto[śs][ćc]\s+brutto|do\s+zap[łl]aty)/i.test(
        options?.markdown ?? ''
      )
  );

  const hasAnyPositivePriceOrSummary =
    (doc.summary.totalNet ?? 0) > 0 ||
    (doc.summary.totalGross ?? 0) > 0 ||
    doc.lineItems.some(
      (l) => (l.unitNetPrice ?? 0) > 0 || (l.netValue ?? 0) > 0 || (l.grossValue ?? 0) > 0
    );

  doc.lineItems.forEach((line, idx) => {
    const lineNo = line.lineNo ?? idx + 1;
    const nonZeroQty = line.quantity !== 0;
    if (
      hasNetValueCol &&
      nonZeroQty &&
      hasAnyPositivePriceOrSummary &&
      (line.netValue === undefined || (line.netValue === 0 && (line.unitNetPrice ?? 0) > 0))
    ) {
      missingIssues.push(
        `Poz. ${lineNo} (${line.productName}): brak wartości netto (\`netValue\`) mimo obecności kolumny Wartość netto na wydruku.`
      );
    }
    if (
      hasUnitGrossCol &&
      nonZeroQty &&
      hasAnyPositivePriceOrSummary &&
      (line.unitGrossPrice === undefined ||
        (line.unitGrossPrice === 0 && ((line.unitNetPrice ?? 0) > 0 || (line.grossValue ?? 0) > 0)))
    ) {
      missingIssues.push(
        `Poz. ${lineNo} (${line.productName}): brak ceny brutto (\`unitGrossPrice\`) mimo obecności kolumny Cena brutto na wydruku.`
      );
    }
    if (
      hasGrossValueCol &&
      nonZeroQty &&
      hasAnyPositivePriceOrSummary &&
      (line.grossValue === undefined ||
        (line.grossValue === 0 && ((line.unitNetPrice ?? 0) > 0 || (line.netValue ?? 0) > 0)))
    ) {
      missingIssues.push(
        `Poz. ${lineNo} (${line.productName}): brak wartości brutto (\`grossValue\`) mimo obecności kolumny Wartość brutto na wydruku.`
      );
    }
  });

  if (hasSummaryGrossInText && hasAnyPositivePriceOrSummary && doc.summary.totalGross === undefined) {
    missingIssues.push(
      'Brak kwoty Razem Brutto (`summary.totalGross`) w podsumowaniu dokumentu — odczytaj ją z sekcji Razem / Wart. w cenach sprzed. brutto / Do zapłaty.'
    );
  }

  // Check notable custom printed columns (e.g. Brak, Niedobór, GTIN, EAN) that have values in Document AI table rows
  const notableCustomRe = /\b(brak|niedob[oó]r|gtin|ean(?:-?\d+)?|kod\s+kreskow)\b/i;
  const parsedHeaders = options?.primaryTableHeaders ?? [];
  const parsedRows = options?.primaryTableRows ?? [];

  for (const hdr of allHeaders) {
    if (!notableCustomRe.test(hdr)) continue;
    const hdrNorm = normalizeHeaderText(hdr);
    const colIdx = parsedHeaders.findIndex((ph) => normalizeHeaderText(ph) === hdrNorm);
    const hasValueInLayoutRows =
      colIdx >= 0 && parsedRows.some((r) => Boolean((r[colIdx] ?? '').trim()));
    // For "Brak" / "Niedobór", even if Layout Parser missed the cell, require checking extraFields when header is printed
    const shouldVerifyCustomCol = hasValueInLayoutRows || /\b(brak|niedob[oó]r)\b/i.test(hdr);
    if (!shouldVerifyCustomCol) continue;

    const anyLineHasCustom = doc.lineItems.some((l) =>
      Object.entries(l.customFields ?? {}).some(
        ([k, v]) => normalizeHeaderText(k) === hdrNorm && String(v ?? '').trim() !== ''
      )
    );
    if (!anyLineHasCustom) {
      missingIssues.push(
        `Kolumna "${hdr}" jest obecna na wydruku, ale nie przepisano żadnej jej wartości do \`extraFields\` — sprawdź każdą pozycję i wpisz \`{ "header": "${hdr}", "value": "<wartość>" }\`.`
      );
    }
  }

  return {
    isComplete: missingIssues.length === 0,
    missingIssues,
  };
}

/**
 * Derives dynamic `required` field lists for Vertex AI Structured Outputs based on
 * the physical column headers detected by Document AI Layout Parser (or template).
 * Keeps `QUANTITY_ONLY` WZ/Rezerwacja and contracts strictly free of mandatory prices.
 */
export function deriveRequiredFieldsFromDoclingHeaders(
  headers: string[],
  opts?: { hasMonetaryTotals?: boolean; isContractCandidate?: boolean }
): { lineRequired: string[]; summaryRequired: string[] } {
  const lineRequired = ['lineNo', 'productName', 'quantity', 'unit'];
  const summaryRequired = ['vatBuckets'];

  if (opts?.isContractCandidate) {
    return { lineRequired, summaryRequired };
  }

  const normHeaders = (headers ?? []).map((h) => String(h ?? '').toLowerCase().trim()).filter(Boolean);

  const hasUnitNetCol = normHeaders.some(
    (h) => h.includes('cena') && h.includes('netto') && !h.includes('przed rab')
  );
  const hasNetValueCol = normHeaders.some(
    (h) => /(warto[śs][ćc]|wart\.|kwota)/.test(h) && h.includes('netto')
  );
  const hasUnitGrossCol = normHeaders.some(
    (h) => h.includes('cena') && h.includes('brutto')
  );
  const hasGrossValueCol = normHeaders.some(
    (h) => /(warto[śs][ćc]|wart\.|kwota)/.test(h) && h.includes('brutto')
  );
  const hasVatValueCol = normHeaders.some(
    (h) => /(warto[śs][ćc]|wart\.|kwota|podatek|odchyl)/.test(h) && h.includes('vat')
  );
  const hasNotableCustomCol = normHeaders.some((h) =>
    /\b(brak|niedob[oó]r|gtin|ean(?:-?\d+)?|kod\s+kreskow)\b/.test(h)
  );

  if (hasUnitNetCol) lineRequired.push('unitNetPrice');
  if (hasNetValueCol) lineRequired.push('netValue');
  if (hasUnitGrossCol) lineRequired.push('unitGrossPrice');
  if (hasGrossValueCol) lineRequired.push('grossValue');
  if (hasVatValueCol) lineRequired.push('vatValue');
  if (hasNotableCustomCol) lineRequired.push('extraFields');

  if (hasUnitNetCol || hasNetValueCol) {
    summaryRequired.push('totalNet');
  }
  if (hasUnitGrossCol || hasGrossValueCol || opts?.hasMonetaryTotals) {
    summaryRequired.push('totalGross');
  }

  return {
    lineRequired: Array.from(new Set(lineRequired)),
    summaryRequired: Array.from(new Set(summaryRequired)),
  };
}

function isStrictTokenSubsetOfMergedHeader(
  candidateHeader: string,
  rawHeaders: string[],
  exactNormSet: ReadonlySet<string>
): boolean {
  const candNorm = normalizeHeaderText(candidateHeader);
  if (!candNorm || exactNormSet.has(candNorm)) return false;
  const candTokens = candNorm.split(' ').filter(Boolean);
  if (candTokens.length === 0) return false;

  for (const rawHdr of rawHeaders) {
    const rawNorm = normalizeHeaderText(rawHdr);
    if (!rawNorm || rawNorm === candNorm) continue;
    const rawTokens = rawNorm.split(' ').filter(Boolean);
    if (rawTokens.length <= candTokens.length) continue;
    const rawTokenSet = new Set(rawTokens);
    if (candTokens.every((t) => rawTokenSet.has(t))) {
      return true;
    }
  }
  return false;
}

const BARCODE_HEADER_RE = /\b(gtin|ean(?:-?\d+)?|barcode)\b|kod\s+kreskow/i;
const PURE_NUMERIC_STR_RE = /^-?\d+(?:[.,]\d+)?$/;
const FIELD_KEY_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;

function parseExtraFieldValue(header: string, rawVal: string | number): string | number {
  if (typeof rawVal === 'number') {
    return BARCODE_HEADER_RE.test(header) ? String(rawVal) : rawVal;
  }
  const trimmed = rawVal.trim();
  if (BARCODE_HEADER_RE.test(header)) {
    return trimmed;
  }
  // Preserve identifiers/codes with leading zeros (e.g. "05901234567890", "0012") as strings
  if (/^0\d+/.test(trimmed)) {
    return trimmed;
  }
  if (PURE_NUMERIC_STR_RE.test(trimmed)) {
    const parsed = parsePolishNumber(trimmed);
    if (typeof parsed === 'number' && Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return trimmed;
}

export function buildTemplateGuidancePrompt(template: ContractorTemplate | null): string {
  if (!template) return '';
  const printedCols = (template.columns ?? []).filter((c) => c.columnSource !== 'VIRTUAL');
  const cols = printedCols
    .map(
      (c, idx) =>
        `  - [${idx}] "${c.sourceHeader}" -> ${c.canonicalField}${c.verbalRule ? ` (${c.verbalRule})` : ''}`
    )
    .join('\n');
  const virtualCols = (template.columns ?? [])
    .filter((c) => c.columnSource === 'VIRTUAL')
    .map(
      (c) =>
        `  - VIRTUAL "${c.sourceHeader}" -> ${c.canonicalField} (${c.formulaExpression || 'wylicza JS'})`
    )
    .join('\n');
  const multipliers =
    template.extractionRules?.unitMultipliers &&
    Object.keys(template.extractionRules.unitMultipliers).length > 0
      ? JSON.stringify(template.extractionRules.unitMultipliers)
      : 'brak';
  const customRules =
    template.extractionRules?.customMetadataRules &&
    template.extractionRules.customMetadataRules.length > 0
      ? template.extractionRules.customMetadataRules
          .map((r) => `  - ${r.fieldKey} (${r.label}): ${r.verbalInstruction}`)
          .join('\n')
      : '';

  return [
    '',
    '=== ZNANY SCHEMAT KONTRAHENTA Z BAZY PESAM (STOSUJ TE REGUŁY) ===',
    `Kontrahent: ${template.contractorName} (NIP: ${template.contractorNip})`,
    `Oczekiwany typ dokumentu wg schematu: ${template.documentType} (ZWERYFIKUJ Z KONTEKSTU CAŁEGO DOKUMENTU — jeśli z treści, nagłówków, kolumn lub podpisów jednoznacznie wynika inny typ, np. KOREKTA, PROFORMA, FAKTURA_ZALICZKOWA, WZ lub dokument umowny, zwróć faktyczny typ wynikający z kontekstu!).`,
    `Tryb liczenia (mathMode): ${template.mathMode}`,
    `Agregacja VAT (vatAggregationMode): ${template.vatAggregationMode}`,
    `Obsługa rabatów: ${template.extractionRules?.discountHandling ?? 'NONE'}`,
    `Baza ceny jednostkowej: ${template.extractionRules?.priceBasisPerUnit ?? 'PER_STATED_UNIT'}`,
    `Mnożniki jednostek: ${multipliers}`,
    template.verbalDescription ? `Opis słowny schematu: ${template.verbalDescription}` : '',
    cols
      ? `Mapowanie kolumn PRINTED (zachowuj indeksy komórek, puste komórki = brak wartości):\n${cols}`
      : '',
    virtualCols ? `Kolumny wirtualne (wylicza JS):\n${virtualCols}` : '',
    customRules ? `Dodatkowe pola metadanych (zwróć w extraMetadata):\n${customRules}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function normalizeDoclingDocument(
  raw: MappedDoclingPayload,
  fallbackFileName: string,
  matchedTemplate: ContractorTemplate | null,
  options?: {
    ocrEngineUsed?: string;
    modelUsedForProfile?: string;
    forcedDocumentType?: DocumentType | null;
    parsedHeaders?: string[];
  }
): ExtractedFinancialDocument {
  // Contextual documentType returned by AI (when valid and not generic 'INNY') wins over template/router hint
  const aiRawType = String(raw.documentType || '').trim().toUpperCase() as DocumentType;
  const hasSpecificAiType = VALID_DOC_TYPES.includes(aiRawType) && aiRawType !== 'INNY';
  const documentType: DocumentType = hasSpecificAiType
    ? aiRawType
    : options?.forcedDocumentType && VALID_DOC_TYPES.includes(options.forcedDocumentType)
      ? options.forcedDocumentType
      : matchedTemplate?.documentType && VALID_DOC_TYPES.includes(matchedTemplate.documentType)
        ? matchedTemplate.documentType
        : VALID_DOC_TYPES.includes(aiRawType)
          ? aiRawType
          : 'FAKTURA_VAT';

  // If AI overrode the document type from context, do not inherit headers/rules from a mismatched template
  const effectiveTemplate =
    matchedTemplate && matchedTemplate.documentType === documentType ? matchedTemplate : null;

  const mathMode: MathMode =
    raw.mathMode === 'BRUTTO_DRIVEN'
      ? 'BRUTTO_DRIVEN'
      : raw.mathMode === 'QUANTITY_ONLY'
        ? 'QUANTITY_ONLY'
        : raw.mathMode === 'NETTO_DRIVEN'
          ? 'NETTO_DRIVEN'
          : effectiveTemplate?.mathMode || 'NETTO_DRIVEN';
  const vatAggregationMode: VatAggregationMode =
    raw.vatAggregationMode === 'PER_LINE'
      ? 'PER_LINE'
      : raw.vatAggregationMode === 'EXEMPT'
        ? 'EXEMPT'
        : raw.vatAggregationMode === 'PER_BUCKET'
          ? 'PER_BUCKET'
          : effectiveTemplate?.vatAggregationMode || 'PER_BUCKET';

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

      const customFields: Record<string, string | number> = {};
      if (Array.isArray(item.extraFields)) {
        for (const ef of item.extraFields) {
          const header = String(ef?.header ?? '').trim();
          const val = ef?.value;
          if (!header || val === null || val === undefined) continue;
          if (typeof val === 'string' && !val.trim()) continue;
          customFields[header] = parseExtraFieldValue(header, val);
        }
      }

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
        ...(Object.keys(customFields).length > 0 ? { customFields } : {}),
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

  const rawProposedColumns: VirtualColumnMapping[] | undefined = Array.isArray(raw.proposedColumns)
    ? raw.proposedColumns
        .map((c): VirtualColumnMapping | null => {
          const sourceHeader = String(c?.sourceHeader ?? '').trim().slice(0, 120);
          const canonical = String(c?.canonicalField ?? '').trim() as CanonicalColumnField;
          if (!sourceHeader || !VALID_CANONICAL_FIELDS.includes(canonical)) return null;
          const rawDt = String(c?.dataType ?? 'string') as VirtualColumnMapping['dataType'];
          const dataType = VALID_COL_DATA_TYPES.includes(rawDt) ? rawDt : 'string';
          const columnSource =
            String(c?.columnSource ?? '').toUpperCase() === 'VIRTUAL' ? 'VIRTUAL' : 'PRINTED';
          return {
            sourceHeader,
            canonicalField: canonical,
            dataType,
            required: columnSource === 'PRINTED' ? Boolean(c?.required) : false,
            verbalRule: String(c?.verbalRule ?? `Kolumna ${sourceHeader}`).trim().slice(0, 400),
            columnSource,
            ...(c?.formulaExpression?.trim()
              ? { formulaExpression: c.formulaExpression.trim().slice(0, 300) }
              : {}),
          };
        })
        .filter((c): c is VirtualColumnMapping => c !== null)
    : undefined;

  const matchedPrintedHeaders =
    effectiveTemplate?.columns
      ?.filter((c) => c.columnSource !== 'VIRTUAL')
      .map((c) => c.sourceHeader)
      .filter(Boolean) ?? [];

  const proposedPrintedHeaders = (rawProposedColumns ?? [])
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader)
    .filter(Boolean);

  let rawHeaders: string[];
  let proposedColumns: VirtualColumnMapping[] | undefined = rawProposedColumns;

  if (matchedPrintedHeaders.length > 0) {
    rawHeaders = matchedPrintedHeaders;
    proposedColumns = undefined;
  } else if (options?.parsedHeaders && options.parsedHeaders.length > 0) {
    if (
      proposedPrintedHeaders.length > 0 &&
      proposedPrintedHeaders.length >= options.parsedHeaders.length &&
      checkHeaderFingerprint(options.parsedHeaders, proposedPrintedHeaders).matches
    ) {
      rawHeaders = proposedPrintedHeaders;
    } else {
      rawHeaders = options.parsedHeaders;
      if (rawProposedColumns && rawProposedColumns.length > 0) {
        const exactNormSet = new Set(rawHeaders.map(normalizeHeaderText).filter(Boolean));
        proposedColumns = rawProposedColumns.filter(
          (col) =>
            col.columnSource === 'VIRTUAL' ||
            !isStrictTokenSubsetOfMergedHeader(col.sourceHeader, rawHeaders, exactNormSet)
        );
      }
    }
  } else if (Array.isArray(raw.rawHeaders) && raw.rawHeaders.length > 0) {
    rawHeaders = raw.rawHeaders.flatMap((h) => {
      const clean = String(h).trim();
      if (/^vat\s+warto[śs][ćc]\s+netto$/i.test(clean)) {
        return ['VAT', 'Wartość netto'];
      }
      return clean ? [clean] : [];
    });
  } else {
    rawHeaders = [
      'Lp.',
      'Nazwa towaru/usługi',
      'Ilość',
      'J.m.',
      'VAT',
      'Cena netto',
      'Wartość netto',
    ];
  }

  const proposedMathProfile: ContractorMathProfile | undefined =
    raw.proposedMathProfile &&
    VALID_PRICING_BASIS.includes(raw.proposedMathProfile.pricingBasis as LinePricingBasis)
      ? {
          proposedByModel: options?.modelUsedForProfile || 'document-ai-mapper',
          pricingBasis: raw.proposedMathProfile.pricingBasis as LinePricingBasis,
          vatAggregationMode:
            raw.proposedMathProfile.vatAggregationMode === 'PER_LINE' ||
            raw.proposedMathProfile.vatAggregationMode === 'EXEMPT' ||
            raw.proposedMathProfile.vatAggregationMode === 'PER_BUCKET'
              ? raw.proposedMathProfile.vatAggregationMode
              : vatAggregationMode,
          roundingPolicy:
            raw.proposedMathProfile.roundingPolicy === 'GROSS_UNIT_ROUNDING_ALLOWED'
              ? 'GROSS_UNIT_ROUNDING_ALLOWED'
              : 'HALF_UP_2DP',
          scaledVatTolerancePerUnit:
            raw.proposedMathProfile.roundingPolicy === 'GROSS_UNIT_ROUNDING_ALLOWED' ? 0.005 : 0,
          ...(Array.isArray(raw.proposedMathProfile.auditSkillIds) &&
          sanitizeAuditSkillIds(raw.proposedMathProfile.auditSkillIds).length > 0
            ? { auditSkillIds: sanitizeAuditSkillIds(raw.proposedMathProfile.auditSkillIds) }
            : {}),
          hardInvariants: [
            'lineItems[].netValue + lineItems[].vatValue == lineItems[].grossValue',
            'SUM(lineItems[].netValue) == summary.totalNet',
            'SUM(lineItems[].vatValue) == summary.totalVat',
            'SUM(lineItems[].grossValue) == summary.totalGross',
            'summary.totalNet + summary.totalVat == summary.totalGross',
          ],
          lineFormulas: [],
          summaryFormulas: [],
          aiRationale: String(raw.proposedMathProfile.aiRationale ?? '').trim().slice(0, 1200),
        }
      : undefined;

  const classification: DocumentClassificationProfile | undefined =
    raw.documentClassification?.documentSubtype?.trim() &&
    raw.documentClassification?.accountingMeaning?.trim()
      ? {
          documentType: VALID_DOC_TYPES.includes(
            String(
              raw.documentClassification.documentType || documentType
            ).toUpperCase() as DocumentType
          )
            ? (String(
                raw.documentClassification.documentType || documentType
              ).toUpperCase() as DocumentType)
            : documentType,
          documentSubtype: raw.documentClassification.documentSubtype.trim().slice(0, 200),
          confidence: 92,
          evidencePhrases: Array.isArray(raw.documentClassification.evidencePhrases)
            ? raw.documentClassification.evidencePhrases.map((p) => String(p).trim()).filter(Boolean)
            : [],
          ...(raw.documentClassification.detectedErpSoftware?.trim()
            ? {
                detectedErpSoftware: raw.documentClassification.detectedErpSoftware
                  .trim()
                  .slice(0, 200),
              }
            : {}),
          accountingMeaning: raw.documentClassification.accountingMeaning.trim().slice(0, 1000),
        }
      : undefined;

  const wzList = Array.isArray(raw.relatedWzNumbers)
    ? raw.relatedWzNumbers.map((w) => String(w).trim()).filter(Boolean)
    : [];
  const customMetadata: Record<string, string | number | boolean | null> = {};

  if (Array.isArray(raw.extraMetadata)) {
    for (const entry of raw.extraMetadata) {
      const key = String(entry?.fieldKey ?? '').trim();
      if (!FIELD_KEY_RE.test(key) || key === 'ocrEngine') continue;
      if (entry.value === undefined) continue;
      if (typeof entry.value === 'string') {
        const cleanVal = entry.value.trim();
        if (cleanVal) customMetadata[key] = cleanVal;
      } else {
        customMetadata[key] = entry.value;
      }
    }
  }

  customMetadata.ocrEngine = options?.ocrEngineUsed || 'google-document-ai-layout';
  if (raw.ksefNumber?.trim()) customMetadata.numerKsef = raw.ksefNumber.trim();
  if (wzList.length > 0) customMetadata.powiazaneWz = wzList.join(', ');
  if (raw.paymentMethod?.trim()) customMetadata.formaPlatnosci = raw.paymentMethod.trim();
  if (raw.paymentDueDate?.trim()) customMetadata.terminPlatnosci = raw.paymentDueDate.trim();
  if (raw.bankAccount?.trim()) customMetadata.numerKonta = raw.bankAccount.trim();

  return {
    documentType,
    documentNumber: String(raw.documentNumber || '').trim() || fallbackFileName,
    issueDate: String(raw.issueDate || '').trim() || new Date().toISOString().slice(0, 10),
    ...(raw.deliveryDate ? { deliveryDate: String(raw.deliveryDate).trim() } : {}),
    currency: String(raw.currency || 'PLN').trim().toUpperCase() || 'PLN',
    seller: {
      name:
        String(raw.seller?.name || '').trim() ||
        effectiveTemplate?.contractorName ||
        'Nieznany sprzedawca',
      nip: normalizeNip(String(raw.seller?.nip || effectiveTemplate?.contractorNip || '')),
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
    ...(proposedColumns && proposedColumns.length > 0 ? { proposedColumns } : {}),
    ...(proposedMathProfile ? { proposedMathProfile } : {}),
    ...(classification ? { classification } : {}),
    customMetadata,
  };
}
