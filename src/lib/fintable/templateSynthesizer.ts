import { z } from 'zod';
import {
  evaluateRuleAgainstDocument,
  normalizeFormulaExpression,
  normalizeTargetField,
} from './formulaEvaluator';
import {
  checkHeaderFingerprint,
  computeHeaderFingerprint,
  extractDocumentNumberPrefix,
  getTemplateDocumentSignature,
  getTemplateLifecycleStatus,
  getTemplateSchemaVersion,
} from './incomingRouter';
import {
  deriveDefaultAuditSkills,
  enforceMandatoryHardInvariantSkills,
  sanitizeAuditSkillIds,
} from './mathAuditSkills';
import { fmtMoney, normalizeNip } from './mathEngine';
import type {
  CanonicalColumnField,
  ContractorMathProfile,
  ContractorTemplate,
  CustomMetadataRule,
  DocumentClassificationProfile,
  DocumentTypeSignature,
  ExtractedFinancialDocument,
  FormulaComparisonItem,
  LayoutBlueprint,
  LinePricingBasis,
  MathFormulaRule,
  MathVerificationReport,
  TemplateLifecycleStatus,
  TemplateVersioningMetadata,
  VirtualColumnMapping,
} from './types';

const VirtualColumnSchema = z.object({
  sourceHeader: z.string().min(1).max(120),
  canonicalField: z.enum([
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
  ]),
  dataType: z.enum(['integer', 'string', 'decimal', 'percent', 'currency']),
  required: z.boolean(),
  verbalRule: z.string().min(1).max(400),
  columnSource: z.enum(['PRINTED', 'VIRTUAL']).optional(),
  formulaExpression: z.string().max(300).optional(),
});

const MathFormulaRuleSchema = z.object({
  targetField: z.string().min(1).max(120),
  sourceHeader: z.string().max(120).optional(),
  expression: z.string().min(1).max(300),
  verbalExplanation: z.string().min(1).max(400),
});

const MathAuditSkillIdSchema = z.enum([
  'LINE_NET_QTY_X_PRICE',
  'LINE_NET_DISCOUNT_ON_UNIT_PRICE',
  'LINE_NET_HIDDEN_4DP_UNIT_PRICE',
  'LINE_GROSS_QTY_X_PRICE',
  'LINE_GROSS_HIDDEN_4DP_UNIT_PRICE',
  'LINE_IDENTITY_NET_PLUS_VAT_EQ_GROSS',
  'LINE_VAT_STRICT_NET_X_RATE',
  'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR',
  'LINE_REVERSE_NET_FROM_GROSS',
  'LINE_QUANTITY_NONZERO_AND_NAMED',
  'BUCKET_VAT_STRICT_PER_RATE',
  'DOC_SUM_NET_EQ_TOTAL_NET',
  'DOC_SUM_VAT_EQ_TOTAL_VAT',
  'DOC_SUM_GROSS_EQ_TOTAL_GROSS',
  'DOC_IDENTITY_TOTAL_NET_PLUS_VAT_EQ_GROSS',
]);

const ContractorMathProfileSchema = z.object({
  proposedByModel: z.string().min(1).max(120),
  pricingBasis: z.enum([
    'NET_UNIT_TO_NET_AND_VAT',
    'GROSS_UNIT_TO_GROSS_AND_NET',
    'GROSS_TOTAL_REVERSE_VAT',
    'QUANTITY_ONLY',
  ]),
  vatAggregationMode: z.enum(['PER_BUCKET', 'PER_LINE', 'EXEMPT']),
  roundingPolicy: z.enum(['HALF_UP_2DP', 'GROSS_UNIT_ROUNDING_ALLOWED']),
  scaledVatTolerancePerUnit: z.number().min(0).max(1),
  auditSkillIds: z.array(MathAuditSkillIdSchema).max(20).optional(),
  usesCustomFallbackFormula: z.boolean().optional(),
  hardInvariants: z.array(z.string()).max(16),
  lineFormulas: z.array(MathFormulaRuleSchema).max(16),
  summaryFormulas: z.array(MathFormulaRuleSchema).max(16),
  aiRationale: z.string().min(1).max(1500),
});

const LayoutBlueprintSchema = z.object({
  tableStartAnchor: z.string().min(1).max(400),
  tableEndAnchor: z.string().min(1).max(200),
  rowReadingOrder: z.string().min(1).max(1200),
  summaryReadingGuide: z.string().min(1).max(800),
  tableRegionHint: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  summaryRegionHint: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
});

const CustomMetadataRuleSchema = z.object({
  fieldKey: z.string().min(1).max(64).regex(/^[a-zA-Z][a-zA-Z0-9_]*$/),
  label: z.string().min(1).max(160),
  dataType: z.enum(['boolean', 'string', 'number', 'date']),
  verbalInstruction: z.string().min(1).max(600),
  regionHint: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
});

const DocumentClassificationProfileSchema = z.object({
  documentType: z.enum([
    'FAKTURA_VAT',
    'FAKTURA_ZALICZKOWA',
    'WZ',
    'PARAGON',
    'KOREKTA',
    'RACHUNEK',
    'PROFORMA',
    'INNY',
  ]),
  documentSubtype: z.string().min(1).max(200),
  confidence: z.number().min(0).max(100),
  evidencePhrases: z.array(z.string()).max(12),
  detectedErpSoftware: z.string().max(200).optional(),
  accountingMeaning: z.string().min(1).max(1000),
  titleBbox: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  webSources: z
    .array(
      z.object({
        title: z.string(),
        uri: z.string(),
      })
    )
    .max(10)
    .optional(),
});

const DocumentTypeSignatureSchema = z.object({
  documentType: z.enum([
    'FAKTURA_VAT',
    'FAKTURA_ZALICZKOWA',
    'WZ',
    'PARAGON',
    'KOREKTA',
    'RACHUNEK',
    'PROFORMA',
    'INNY',
  ]),
  titlePatterns: z.array(z.string()).max(16),
  numberPrefixes: z.array(z.string()).max(12),
  booleanFeatures: z.object({
    hasVatRateColumn: z.boolean(),
    hasGrossColumns: z.boolean(),
    hasVatSummaryTable: z.boolean(),
  }),
});

const TemplateSignaturePolicySchema = z.object({
  managerSignature: z.enum(['REQUIRED', 'NOT_REQUIRED']),
  reason: z.string().max(300).optional(),
  decidedByName: z.string().max(160),
  decidedByUid: z.string().max(128),
  decidedAtIso: z.string().max(64),
  decidedOnVersion: z.number().int().min(1).max(1000),
});

const TemplateVersioningSchema = z.object({
  schemaVersion: z.number().int().min(1).max(1000),
  lifecycleStatus: z.enum(['DRAFT', 'ACTIVE', 'DEPRECATED']),
  approvedByHuman: z.boolean(),
  verifiedDocumentCount: z.number().int().min(0).max(1000000),
  headerFingerprint: z.string().max(1000),
  documentSignature: DocumentTypeSignatureSchema,
  createdAtIso: z.string().max(64).optional(),
  replacedByVersion: z.number().int().min(1).max(1000).optional(),
  signaturePolicy: TemplateSignaturePolicySchema.optional(),
});

export const ContractorTemplateJsonSchema = z.object({
  id: z.string().min(1).max(128).optional(),
  contractorNip: z.string().min(2).max(20),
  contractorName: z.string().min(1).max(200),
  documentType: z.enum([
    'FAKTURA_VAT',
    'FAKTURA_ZALICZKOWA',
    'WZ',
    'PARAGON',
    'KOREKTA',
    'RACHUNEK',
    'PROFORMA',
    'INNY',
  ]),
  templateName: z.string().min(1).max(160),
  verbalDescription: z.string().min(1).max(2000),
  mathMode: z.enum(['NETTO_DRIVEN', 'BRUTTO_DRIVEN', 'QUANTITY_ONLY']),
  vatAggregationMode: z.enum(['PER_BUCKET', 'PER_LINE', 'EXEMPT']),
  columns: z.array(VirtualColumnSchema).min(1).max(24),
  mathProfile: ContractorMathProfileSchema.optional(),
  extractionRules: z.object({
    headerKeywords: z.array(z.string()).max(24),
    unitMultipliers: z.record(z.string(), z.number()),
    priceBasisPerUnit: z.enum(['PER_STATED_UNIT', 'PER_BASE_PIECE']),
    discountHandling: z.enum(['LINE_PERCENT', 'GLOBAL_PERCENT', 'NONE']),
    currencyDefault: z.string().min(1).max(8),
    summaryKeywords: z.array(z.string()).max(16),
    layoutBlueprint: LayoutBlueprintSchema.optional(),
    customMetadataRules: z.array(CustomMetadataRuleSchema).max(20).optional(),
    classificationProfile: DocumentClassificationProfileSchema.optional(),
    versioning: TemplateVersioningSchema.optional(),
  }),
});

export function mapRawHeaderToCanonical(header: string): {
  canonicalField: CanonicalColumnField;
  dataType: VirtualColumnMapping['dataType'];
  required: boolean;
  verbalRule: string;
} {
  const h = header.toLowerCase().trim();

  if (/^(lp\.?|poz\.?|nr)$/.test(h)) {
    return {
      canonicalField: 'lineNo',
      dataType: 'integer',
      required: false,
      verbalRule: 'Numer porządkowy pozycji w tabeli kosztowej.',
    };
  }
  if (h.includes('nazwa') || h.includes('towar') || h.includes('usług') || h.includes('opis') || h.includes('asortyment')) {
    return {
      canonicalField: 'productName',
      dataType: 'string',
      required: true,
      verbalRule: 'Pełna nazwa produktu, indeksu magazynowego lub usługi.',
    };
  }
  if (
    h.includes('gtin') ||
    /\bean(?:-?\d+)?\b/.test(h) ||
    h.includes('kod kreskow') ||
    h.includes('barcode')
  ) {
    return {
      canonicalField: 'custom',
      dataType: 'string',
      required: false,
      verbalRule: `Kod kreskowy produktu ${header} (np. GTIN / EAN-13) — przepisz dokładnie jako tekst do extraFields pod nagłówkiem "${header}".`,
    };
  }
  if (h.includes('pkwiu') || h.includes('symbol') || h.includes('kod') || h.includes('indeks') || h.includes('gtu')) {
    return {
      canonicalField: 'codePkwiu',
      dataType: 'string',
      required: false,
      verbalRule: 'Opcjonalny kod PKWiU, indeks towarowy lub oznaczenie GTU.',
    };
  }
  if (h.includes('ilość') || h.includes('ilosc') || h === 'il.' || h === 'qty') {
    return {
      canonicalField: 'quantity',
      dataType: 'decimal',
      required: true,
      verbalRule: 'Ilość rozliczeniowa pozycji (przecinek jako separator dziesiętny).',
    };
  }
  if (/^j\.?\s*m\.?$/.test(h) || h.includes('j.m') || h.includes('jedn')) {
    return {
      canonicalField: 'unit',
      dataType: 'string',
      required: true,
      verbalRule: 'Jednostka miary (np. szt, szt., S100, op, mb, kg).',
    };
  }
  if (h.includes('rabat') || h.includes('upust') || h.includes('zniżk')) {
    return {
      canonicalField: 'discountPercent',
      dataType: 'percent',
      required: false,
      verbalRule: 'Procentowy rabat liniowy pomniejszający cenę jednostkową.',
    };
  }
  // Check Wartość / Kwota BEFORE Cena so headers like "Wartość w cenach sprzed. netto/brutto" map to values, not unit prices!
  if ((h.includes('wartość') || h.includes('wartosc') || h.includes('wart.') || h.includes('kwota')) && h.includes('brutto')) {
    return {
      canonicalField: 'grossValue',
      dataType: 'currency',
      required: false,
      verbalRule: 'Wartość brutto pozycji (Netto + VAT lub Ilość × Cena brutto).',
    };
  }
  if (
    ((h.includes('wartość') || h.includes('wartosc') || h.includes('wart.') || h.includes('kwota') || h.includes('podatek') || h.includes('odchyl')) &&
      h.includes('vat'))
  ) {
    return {
      canonicalField: 'vatValue',
      dataType: 'currency',
      required: false,
      verbalRule: 'Kwota podatku VAT / odchylenie na VAT dla pozycji.',
    };
  }
  if ((h.includes('wartość') || h.includes('wartosc') || h.includes('wart.') || h.includes('kwota')) && h.includes('netto')) {
    return {
      canonicalField: 'netValue',
      dataType: 'currency',
      required: true,
      verbalRule: 'Wartość netto pozycji (Ilość × Cena netto po rabacie).',
    };
  }
  if (
    h.includes('cena') &&
    (h.includes('przed rab') || h.includes('cennik') || h.includes('katalog') || h.includes('bazow'))
  ) {
    return {
      canonicalField: 'custom',
      dataType: 'currency',
      required: false,
      verbalRule: `Cena cennikowa / przed rabatem (${header}) — przepisz informacyjnie do extraFields pod nagłówkiem "${header}".`,
    };
  }
  if (h.includes('cena') && h.includes('brutto')) {
    return {
      canonicalField: 'unitGrossPrice',
      dataType: 'currency',
      required: false,
      verbalRule: 'Cena jednostkowa brutto za zadeklarowaną jednostkę miary.',
    };
  }
  if (h.includes('cena') && (h.includes('netto') || !h.includes('brutto'))) {
    return {
      canonicalField: 'unitNetPrice',
      dataType: 'currency',
      required: true,
      verbalRule: 'Cena jednostkowa netto za zadeklarowaną jednostkę miary.',
    };
  }
  if (h.includes('wartość') || h.includes('wartosc') || h.includes('netto')) {
    return {
      canonicalField: 'netValue',
      dataType: 'currency',
      required: true,
      verbalRule: 'Wartość netto pozycji (Ilość × Cena netto po rabacie).',
    };
  }
  if (h.includes('vat') || h.includes('stawka') || h.includes('ptu')) {
    return {
      canonicalField: 'vatRate',
      dataType: 'percent',
      required: true,
      verbalRule: 'Stawka podatku VAT (np. 23%, 8%, 5%, 0%, zw).',
    };
  }

  return {
    canonicalField: 'custom',
    dataType: 'string',
    required: false,
    verbalRule: `Kolumna dodatkowa kontrahenta: "${header}".`,
  };
}

export function inferUnitMultipliers(doc: ExtractedFinancialDocument): Record<string, number> {
  const multipliers: Record<string, number> = { szt: 1 };
  for (const item of doc.lineItems) {
    const u = item.unit.trim();
    if (!u) continue;
    const matchS = /^S(\d+)$/i.exec(u);
    if (matchS) {
      multipliers[u] = Number(matchS[1]);
    } else if (!(u in multipliers)) {
      multipliers[u] = 1;
    }
  }
  return multipliers;
}

const STANDARD_HARD_INVARIANTS = [
  'lineItems[].netValue + lineItems[].vatValue == lineItems[].grossValue',
  'SUM(lineItems[].netValue) == summary.totalNet',
  'SUM(lineItems[].vatValue) == summary.totalVat',
  'SUM(lineItems[].grossValue) == summary.totalGross',
  'summary.totalNet + summary.totalVat == summary.totalGross',
];

function buildFallbackMathProfile(
  doc: ExtractedFinancialDocument,
  columns: VirtualColumnMapping[],
  mathReport?: MathVerificationReport | null,
  existing?: ContractorTemplate | null
): ContractorMathProfile {
  const findHeader = (field: CanonicalColumnField) =>
    columns.find((c) => c.canonicalField === field)?.sourceHeader;

  const hasDiscount = doc.lineItems.some((l) => (l.discountPercent ?? 0) > 0);
  const hasRounding = Boolean(mathReport?.hasRoundingAnnotation);
  const pricingBasis: LinePricingBasis =
    doc.mathMode === 'QUANTITY_ONLY'
      ? 'QUANTITY_ONLY'
      : hasRounding
        ? 'GROSS_UNIT_TO_GROSS_AND_NET'
        : doc.mathMode === 'BRUTTO_DRIVEN'
          ? 'GROSS_TOTAL_REVERSE_VAT'
          : 'NET_UNIT_TO_NET_AND_VAT';

  const lineFormulas: MathFormulaRule[] = [];
  if (pricingBasis === 'QUANTITY_ONLY') {
    lineFormulas.push({
      targetField: 'lineItems[].quantity',
      sourceHeader: findHeader('quantity'),
      expression: 'quantity != 0 && productName.length > 0',
      verbalExplanation: 'Dokument ilościowy — każda pozycja posiada niezerową ilość oraz nazwę.',
    });
  } else if (pricingBasis === 'GROSS_UNIT_TO_GROSS_AND_NET') {
    lineFormulas.push(
      {
        targetField: 'lineItems[].netValue',
        sourceHeader: findHeader('netValue'),
        expression: hasDiscount
          ? 'round2(quantity * unitNetPrice * (1 - discountPercent / 100))'
          : 'round2(quantity * unitNetPrice)',
        verbalExplanation: 'Wartość netto pozycji liczona z ceny jednostkowej netto i ilości.',
      },
      {
        targetField: 'lineItems[].grossValue',
        sourceHeader: findHeader('grossValue'),
        expression: 'round2(quantity * round2(unitNetPrice * (1 + vatRateDecimal)))',
        verbalExplanation:
          'Wartość brutto wyznaczana z zaokrąglonej jednostkowej ceny brutto; musi spełniać netValue + vatValue == grossValue.',
      },
      {
        targetField: 'lineItems[].vatValue',
        sourceHeader: findHeader('vatValue'),
        expression:
          'grossValue - netValue (test przyczyny: round2(netValue/quantity) == round2(round2(grossValue/quantity)/(1+vatRateDecimal)), tol: 0.005 * abs(quantity))',
        verbalExplanation:
          'Kwota VAT pozycji wynika z różnicy brutto minus netto (dozwolone odchylenie z zaokrąglenia ceny jednostkowej do 0,005 × ilość).',
      }
    );
  } else if (pricingBasis === 'GROSS_TOTAL_REVERSE_VAT') {
    lineFormulas.push(
      {
        targetField: 'lineItems[].grossValue',
        sourceHeader: findHeader('grossValue'),
        expression: hasDiscount
          ? 'round2(quantity * unitGrossPrice * (1 - discountPercent / 100))'
          : 'round2(quantity * unitGrossPrice)',
        verbalExplanation: 'Wartość brutto pozycji z ceny jednostkowej brutto.',
      },
      {
        targetField: 'lineItems[].netValue',
        sourceHeader: findHeader('netValue'),
        expression: 'round2(grossValue / (1 + vatRateDecimal))',
        verbalExplanation: 'Wartość netto wyliczana metodą „w stu” od wartości brutto.',
      }
    );
  } else {
    lineFormulas.push({
      targetField: 'lineItems[].netValue',
      sourceHeader: findHeader('netValue'),
      expression: hasDiscount
        ? 'round2(quantity * unitNetPrice * (1 - discountPercent / 100))'
        : 'round2(quantity * unitNetPrice)',
      verbalExplanation: 'Wartość netto pozycji = ilość × cena jednostkowa netto.',
    });
    if (doc.lineItems.some((l) => l.vatValue !== undefined)) {
      lineFormulas.push({
        targetField: 'lineItems[].vatValue',
        sourceHeader: findHeader('vatValue'),
        expression: 'round2(netValue * vatRateDecimal)',
        verbalExplanation: 'Kwota VAT pozycji = zaokrąglony iloczyn wartości netto i stawki VAT.',
      });
    }
    if (doc.lineItems.some((l) => l.grossValue !== undefined)) {
      lineFormulas.push({
        targetField: 'lineItems[].grossValue',
        sourceHeader: findHeader('grossValue'),
        expression: 'round2(netValue + vatValue)',
        verbalExplanation: 'Wartość brutto pozycji = wartość netto + kwota VAT.',
      });
    }
  }

  const effectiveVatMode = mathReport?.vatAggregationDetected ?? doc.vatAggregationMode;
  const summaryFormulas: MathFormulaRule[] =
    pricingBasis === 'QUANTITY_ONLY'
      ? []
      : [
          {
            targetField: 'summary.totalNet',
            expression: 'round2(SUM(lineItems[].netValue) - globalDiscountAmount)',
            verbalExplanation: 'Suma wartości netto wszystkich pozycji tabeli.',
          },
          {
            targetField: 'summary.totalVat',
            expression:
              effectiveVatMode === 'PER_LINE'
                ? 'round2(SUM(lineItems[].vatValue))'
                : 'round2(SUM(round2(bucketNet * vatRateDecimal)))',
            verbalExplanation:
              effectiveVatMode === 'PER_LINE'
                ? 'Suma VAT jako dokładna suma kwot VAT z poszczególnych pozycji.'
                : 'Suma VAT liczona zbiorczo dla każdej stawki VAT (Art. 106e).',
          },
          {
            targetField: 'summary.totalGross',
            expression: 'round2(summary.totalNet + summary.totalVat)',
            verbalExplanation: 'Suma końcowa brutto = Razem Netto + Razem VAT.',
          },
        ];

  const defaultAuditSkills = enforceMandatoryHardInvariantSkills(
    doc,
    sanitizeAuditSkillIds(
      existing?.mathProfile?.auditSkillIds ??
        mathReport?.activeAuditSkills ??
        deriveDefaultAuditSkills(doc, mathReport)
    )
  );

  return {
    proposedByModel:
      existing?.mathProfile?.proposedByModel ?? 'deterministic-math-synthesizer',
    pricingBasis,
    vatAggregationMode: effectiveVatMode,
    roundingPolicy: hasRounding ? 'GROSS_UNIT_ROUNDING_ALLOWED' : 'HALF_UP_2DP',
    scaledVatTolerancePerUnit: hasRounding ? 0.005 : 0,
    auditSkillIds: defaultAuditSkills,
    usesCustomFallbackFormula: existing?.mathProfile?.usesCustomFallbackFormula ?? false,
    hardInvariants: STANDARD_HARD_INVARIANTS,
    lineFormulas,
    summaryFormulas,
    aiRationale:
      existing?.mathProfile?.aiRationale ??
      (hasRounding
        ? 'Wykryto rozliczanie z zaokrąglonej ceny jednostkowej brutto przy zachowaniu wszystkich twardych sum co do grosza.'
        : `Standardowy schemat ${doc.mathMode} z agregacją VAT ${effectiveVatMode}.`),
  };
}

/**
 * Removes concrete per-document variable data (dates, buyer names, variable comment contents,
 * concrete invoice sequence numbers) from a contractor template's classificationProfile so the
 * saved JSON stays a clean, reusable blueprint for all future documents from that supplier.
 */
export function sanitizeTemplateClassificationProfile(
  profile: DocumentClassificationProfile
): DocumentClassificationProfile {
  const variableLabelPattern =
    /^\s*(data\s+(wystawienia|sprzedaży|sprzedazy|utworzenia|dostawy|płatności|platnosci)|odbiorca|nabywca|kupujący|kupujacy|komentarz|uwagi|adres|nip|regon|tel\.?|telefon|słownie|slownie|termin\s+płatności|termin\s+platnosci)\b/i;

  const cleanedPhrases: string[] = [];
  const seen = new Set<string>();

  for (const rawPhrase of profile.evidencePhrases ?? []) {
    const trimmed = String(rawPhrase ?? '').trim();
    if (!trimmed) continue;

    // Skip lines that are purely variable document fields (dates, buyer names, comments)
    if (variableLabelPattern.test(trimmed)) continue;

    // Generalize concrete Polish document numbers like "WZP/1646/2026/D" -> "WZP/<NR>/<ROK>"
    let generalized = trimmed
      .replace(
        /\b([A-ZŁŚŻŹĆŃÓ]{1,6})\/(\d{1,8})\/(20\d{2})(?:\/[A-Z0-9]{1,4})?\b/g,
        '$1/<NR>/<ROK>'
      )
      // Remove concrete dates (DD.MM.YYYY or YYYY-MM-DD)
      .replace(/\b\d{2}\.\d{2}\.20\d{2}\b/g, '<DATA>')
      .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, '<DATA>')
      .replace(/\s+/g, ' ')
      .trim();

    if (!generalized || generalized === '<DATA>') continue;
    const dedupKey = generalized.toLowerCase();
    if (!seen.has(dedupKey)) {
      seen.add(dedupKey);
      cleanedPhrases.push(generalized);
    }
  }

  return {
    ...profile,
    evidencePhrases:
      cleanedPhrases.length > 0
        ? cleanedPhrases
        : [profile.documentSubtype || profile.documentType],
  };
}

export function synthesizeContractorTemplate(
  doc: ExtractedFinancialDocument,
  existing?: ContractorTemplate | null,
  mathReport?: MathVerificationReport | null,
  options?: {
    isNewVersionFromDrift?: boolean;
    rawTitleHeader?: string;
    autoApproveThreshold?: number;
  }
): ContractorTemplate {
  const normalizedNip = normalizeNip(doc.seller.nip);
  const rawHeaders =
    doc.rawHeaders && doc.rawHeaders.length > 0
      ? doc.rawHeaders
      : ['Lp.', 'Nazwa towaru/usługi', 'Ilość', 'J.m.', 'VAT', 'Cena netto', 'Wartość netto'];

  const aiProfile = doc.proposedMathProfile;
  const aiHeaderFieldOverrides = new Map<string, CanonicalColumnField>();
  const validLineCanonicalFields: CanonicalColumnField[] = [
    'unitNetPrice',
    'unitGrossPrice',
    'netValue',
    'vatValue',
    'grossValue',
    'quantity',
    'discountPercent',
    'vatRate',
  ];
  for (const rule of aiProfile?.lineFormulas ?? []) {
    if (!rule.sourceHeader) continue;
    const stripped = normalizeTargetField(rule.targetField).replace(/^lineItems\[\]\./, '') as CanonicalColumnField;
    if (validLineCanonicalFields.includes(stripped)) {
      aiHeaderFieldOverrides.set(rule.sourceHeader.trim().toLowerCase(), stripped);
    }
  }

  // Prefer AI semantic column mapping from Stage 4 (e.g. "Liczba pozycji" -> lineNo) over static regex fallback
  const aiPrintedByHeader = new Map<string, VirtualColumnMapping>();
  const aiVirtualColumns: VirtualColumnMapping[] = [];
  for (const col of doc.proposedColumns ?? []) {
    if (!col?.sourceHeader?.trim()) continue;
    if (col.columnSource === 'VIRTUAL') {
      aiVirtualColumns.push({
        ...col,
        columnSource: 'VIRTUAL',
        required: false,
      });
    } else {
      aiPrintedByHeader.set(col.sourceHeader.trim().toLowerCase(), {
        ...col,
        columnSource: 'PRINTED',
      });
    }
  }

  const existingPrintedByHeader = new Map<string, VirtualColumnMapping>();
  const existingVirtualColumns: VirtualColumnMapping[] = [];
  for (const col of existing?.columns ?? []) {
    if (col.columnSource === 'VIRTUAL') {
      existingVirtualColumns.push(col);
    } else {
      existingPrintedByHeader.set(col.sourceHeader.trim().toLowerCase(), {
        ...col,
        columnSource: 'PRINTED',
      });
    }
  }

  const isBarcodeHeader = (header: string): boolean => {
    const h = header.trim().toLowerCase();
    return (
      h.includes('gtin') ||
      /\bean(?:-?\d+)?\b/.test(h) ||
      h.includes('kod kreskow') ||
      h.includes('barcode')
    );
  };

  // Merge rawHeaders with any extra PRINTED columns discovered in Stage 4 or lineItems[].customFields (e.g. GTIN)
  const mergedPrintedHeaders: string[] = [];
  const seenPrintedHeaderKeys = new Set<string>();
  const addPrintedHeader = (hdr: string) => {
    const trimmed = hdr.trim();
    if (!trimmed) return;
    const norm = trimmed.toLowerCase();
    if (seenPrintedHeaderKeys.has(norm)) return;
    seenPrintedHeaderKeys.add(norm);
    mergedPrintedHeaders.push(trimmed);
  };
  for (const h of rawHeaders) addPrintedHeader(h);
  for (const col of doc.proposedColumns ?? []) {
    if (col?.sourceHeader && col.columnSource !== 'VIRTUAL') {
      addPrintedHeader(col.sourceHeader);
    }
  }
  for (const line of doc.lineItems) {
    for (const key of Object.keys(line.customFields ?? {})) {
      addPrintedHeader(key);
    }
  }

  let hasAssignedCodePkwiu = false;
  const printedColumns: VirtualColumnMapping[] = mergedPrintedHeaders.slice(0, 20).map((header) => {
    const key = header.trim().toLowerCase();
    const aiMapped = aiPrintedByHeader.get(key) ?? existingPrintedByHeader.get(key);
    const barcodeCol = isBarcodeHeader(header);

    if (aiMapped) {
      // Never let GTIN/EAN collide with PKWiU (codePkwiu) — keep barcode columns as distinct custom columns
      let canonicalField = aiMapped.canonicalField;
      if (barcodeCol && canonicalField === 'codePkwiu') {
        canonicalField = 'custom';
      } else if (canonicalField === 'codePkwiu') {
        if (hasAssignedCodePkwiu) {
          canonicalField = 'custom';
        } else {
          hasAssignedCodePkwiu = true;
        }
      }
      return {
        sourceHeader: header,
        canonicalField,
        dataType: canonicalField === 'custom' && barcodeCol ? 'string' : aiMapped.dataType,
        required: aiMapped.required,
        verbalRule: aiMapped.verbalRule,
        columnSource: 'PRINTED',
      };
    }

    const mapped = mapRawHeaderToCanonical(header);
    const overrideField = aiHeaderFieldOverrides.get(key);
    if (overrideField && overrideField !== mapped.canonicalField && !barcodeCol) {
      const isPercent = overrideField === 'vatRate' || overrideField === 'discountPercent';
      const isCurrency =
        overrideField === 'unitNetPrice' ||
        overrideField === 'unitGrossPrice' ||
        overrideField === 'netValue' ||
        overrideField === 'vatValue' ||
        overrideField === 'grossValue';
      return {
        sourceHeader: header,
        canonicalField: overrideField,
        dataType: isPercent ? 'percent' : isCurrency ? 'currency' : mapped.dataType,
        required: mapped.required,
        verbalRule: mapped.verbalRule,
        columnSource: 'PRINTED',
      };
    }
    let finalCanonical = mapped.canonicalField;
    if (finalCanonical === 'codePkwiu') {
      if (hasAssignedCodePkwiu) {
        finalCanonical = 'custom';
      } else {
        hasAssignedCodePkwiu = true;
      }
    }
    return {
      sourceHeader: header,
      ...mapped,
      canonicalField: finalCanonical,
      columnSource: 'PRINTED',
    };
  });

  const columns: VirtualColumnMapping[] = [...printedColumns];

  const hasDiscount = doc.lineItems.some((l) => (l.discountPercent ?? 0) > 0);
  const hasGlobalDiscount = (doc.summary.globalDiscountAmount ?? 0) > 0;
  const discountHandling = hasDiscount
    ? 'LINE_PERCENT'
    : hasGlobalDiscount
      ? 'GLOBAL_PERCENT'
      : 'NONE';

  const unitMultipliers = inferUnitMultipliers(doc);
  const unitNotes = Object.entries(unitMultipliers)
    .filter(([, mult]) => mult > 1)
    .map(([u, mult]) => `${u} (opakowanie ${mult} szt., cena podana za 1 ${u})`)
    .join(', ');

  const fallbackProfile = buildFallbackMathProfile(doc, columns, mathReport, existing);
  const normalizeFormulaList = (rules: MathFormulaRule[]): MathFormulaRule[] =>
    rules.map((r) => ({
      ...r,
      targetField: normalizeTargetField(r.targetField),
    }));

  const mathProfile: ContractorMathProfile = aiProfile
    ? {
        proposedByModel: aiProfile.proposedByModel || fallbackProfile.proposedByModel,
        pricingBasis: aiProfile.pricingBasis || fallbackProfile.pricingBasis,
        vatAggregationMode: aiProfile.vatAggregationMode || fallbackProfile.vatAggregationMode,
        roundingPolicy:
          mathReport?.hasRoundingAnnotation
            ? 'GROSS_UNIT_ROUNDING_ALLOWED'
            : aiProfile.roundingPolicy || fallbackProfile.roundingPolicy,
        scaledVatTolerancePerUnit:
          mathReport?.hasRoundingAnnotation
            ? 0.005
            : aiProfile.scaledVatTolerancePerUnit ?? fallbackProfile.scaledVatTolerancePerUnit,
        auditSkillIds: enforceMandatoryHardInvariantSkills(
          doc,
          sanitizeAuditSkillIds(
            aiProfile.auditSkillIds && aiProfile.auditSkillIds.length > 0
              ? aiProfile.auditSkillIds
              : fallbackProfile.auditSkillIds ?? deriveDefaultAuditSkills(doc, mathReport)
          )
        ),
        usesCustomFallbackFormula: Boolean(aiProfile.usesCustomFallbackFormula),
        hardInvariants:
          aiProfile.hardInvariants && aiProfile.hardInvariants.length > 0
            ? aiProfile.hardInvariants
            : STANDARD_HARD_INVARIANTS,
        lineFormulas:
          aiProfile.lineFormulas && aiProfile.lineFormulas.length > 0
            ? normalizeFormulaList(aiProfile.lineFormulas)
            : fallbackProfile.lineFormulas,
        summaryFormulas:
          aiProfile.summaryFormulas && aiProfile.summaryFormulas.length > 0
            ? normalizeFormulaList(aiProfile.summaryFormulas)
            : fallbackProfile.summaryFormulas,
        aiRationale: aiProfile.aiRationale || fallbackProfile.aiRationale,
      }
    : fallbackProfile;

  const mathFormulaSummary =
    doc.mathMode === 'NETTO_DRIVEN'
      ? 'Tabela liczona od cen netto: Wartość netto = Ilość × Cena netto' +
        (hasDiscount ? ' × (1 - Rabat%)' : '') +
        ', następnie VAT liczony ' +
        (mathProfile.vatAggregationMode === 'PER_LINE'
          ? 'per pozycja'
          : 'zbiorczo w podsumowaniu wg stawek VAT') +
        '.'
      : doc.mathMode === 'BRUTTO_DRIVEN'
        ? 'Tabela liczona od cen brutto: Wartość brutto = Ilość × Cena brutto, a Netto oraz VAT wyliczane metodą „w stu”.'
        : 'Dokument ilościowy bez wyceny walutowej — weryfikowana jest spójność ilości oraz jednostek.';

  const verbalDescription = [
    `Wzorzec dla kontrahenta ${doc.seller.name} (NIP: ${normalizedNip}) dla dokumentów typu ${doc.documentType}.`,
    `Układ kolumn w tabeli: ${rawHeaders.join(' | ')}.`,
    mathFormulaSummary,
    mathProfile.aiRationale ? `Reguła AI: ${mathProfile.aiRationale}` : '',
    unitNotes ? `Wykryte jednostki zbiorcze: ${unitNotes}.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  // Append explicit VIRTUAL columns into template.columns so JSON schema records both PRINTED and VIRTUAL columns
  const printedFieldSet = new Set(printedColumns.map((c) => c.canonicalField));
  const virtualFieldSet = new Set<CanonicalColumnField>();
  const addVirtualColumn = (col: VirtualColumnMapping) => {
    if (col.canonicalField === 'custom') return;
    if (printedFieldSet.has(col.canonicalField) || virtualFieldSet.has(col.canonicalField)) return;
    virtualFieldSet.add(col.canonicalField);
    columns.push({
      ...col,
      required: false,
      columnSource: 'VIRTUAL',
    });
  };

  for (const vc of aiVirtualColumns) {
    addVirtualColumn(vc);
  }
  for (const vc of existingVirtualColumns) {
    addVirtualColumn(vc);
  }

  if (doc.mathMode !== 'QUANTITY_ONLY') {
    const findFormulaExpr = (field: CanonicalColumnField): string | undefined =>
      mathProfile.lineFormulas.find(
        (f) => normalizeTargetField(f.targetField) === `lineItems[].${field}`
      )?.expression;

    if (!printedFieldSet.has('vatRate')) {
      addVirtualColumn({
        sourceHeader: 'Stawka VAT (wirtualna)',
        canonicalField: 'vatRate',
        dataType: 'percent',
        required: false,
        verbalRule:
          'Kolumna wirtualna — brak stawki VAT na wydruku; wyznaczana deterministycznie w JS na podstawie relacji Netto/VAT/Brutto pozycji.',
        columnSource: 'VIRTUAL',
        formulaExpression: 'inferExactVatRateFromRow(netValue, grossValue, quantity)',
      });
    }

    const derivedCandidates: {
      field: CanonicalColumnField;
      header: string;
      defaultExpr: string;
      rule: string;
    }[] =
      doc.mathMode === 'BRUTTO_DRIVEN'
        ? [
            {
              field: 'netValue',
              header: 'Wartość netto (wirtualna)',
              defaultExpr: 'round2(grossValue / (1 + vatRateDecimal))',
              rule: 'Kolumna wirtualna wyliczana przez algorytm JS metodą „w stu” od wartości brutto.',
            },
            {
              field: 'vatValue',
              header: 'Kwota VAT (wirtualna)',
              defaultExpr: 'round2(grossValue - netValue)',
              rule: 'Kolumna wirtualna wyliczana przez algorytm JS jako różnica brutto i netto.',
            },
          ]
        : [
            {
              field: 'vatValue',
              header: 'Kwota VAT (wirtualna)',
              defaultExpr: 'round2(netValue * vatRateDecimal)',
              rule: 'Kolumna wirtualna wyliczana przez algorytm JS z wartości netto i stawki VAT (Flash jej nie czyta ani nie liczy).',
            },
            {
              field: 'grossValue',
              header: 'Wartość brutto (wirtualna)',
              defaultExpr: 'round2(netValue + vatValue)',
              rule: 'Kolumna wirtualna wyliczana przez algorytm JS jako suma wartości netto i kwoty VAT.',
            },
          ];

    for (const cand of derivedCandidates) {
      const expr = findFormulaExpr(cand.field) ?? cand.defaultExpr;
      if (!printedFieldSet.has(cand.field)) {
        addVirtualColumn({
          sourceHeader: cand.header,
          canonicalField: cand.field,
          dataType: 'currency',
          required: false,
          verbalRule: cand.rule,
          columnSource: 'VIRTUAL',
          formulaExpression: expr,
        });
      }
    }
  }

  const boundedTemplateColumns = columns.slice(0, 24);

  const safeIdSlug = `${normalizedNip}_${doc.documentType}`.replace(/[^a-zA-Z0-9_-]/g, '_');

  const rowOrderDescription = printedColumns
    .map((c, idx) => `${idx + 1}) "${c.sourceHeader}" -> ${c.canonicalField} (${c.dataType})`)
    .join(', ');

  const summaryGuide =
    doc.mathMode === 'QUANTITY_ONLY'
      ? 'Dokument ilościowy — pod tabelą nie ma kwot walutowych, zakończ odczyt na wierszu Razem/Suma.'
      : `Pod tabelą (wiersze "Razem", "Suma", "Wart. w cenach sprzed. brutto", "Do zapłaty") odczytaj dokładnie wszystkie trzy sumy: totalNet, totalVat oraz totalGross${
          mathProfile.vatAggregationMode === 'PER_BUCKET'
            ? ' wraz z tabelką rozbicia stawek VAT (vatBuckets).'
            : '.'
        }`;

  const isNewDriftVersion = Boolean(options?.isNewVersionFromDrift && existing);
  const headerFingerprint = computeHeaderFingerprint(
    printedColumns.map((c) => c.sourceHeader)
  );
  const existingFingerprint = existing
    ? existing.extractionRules.versioning?.headerFingerprint ||
      computeHeaderFingerprint(
        existing.columns.filter((c) => c.columnSource !== 'VIRTUAL').map((c) => c.sourceHeader)
      )
    : '';
  const canReuseExistingBlueprint = Boolean(
    !isNewDriftVersion && existing && existingFingerprint === headerFingerprint
  );

  const synthesizedBlueprint: LayoutBlueprint =
    (canReuseExistingBlueprint ? existing?.extractionRules?.layoutBlueprint : undefined) ??
    doc.proposedLayoutBlueprint ?? {
      tableStartAnchor: rawHeaders.join(' | '),
      tableEndAnchor: 'Razem / Suma / Do zapłaty',
      rowReadingOrder: `Każdy wiersz pozycji czytaj od lewej do prawej: ${rowOrderDescription}.`,
      summaryReadingGuide: summaryGuide,
      ...(doc.tableBbox ? { tableRegionHint: doc.tableBbox } : {}),
      ...(doc.summaryBbox ? { summaryRegionHint: doc.summaryBbox } : {}),
    };

  const rawClassification = doc.classification ?? existing?.extractionRules?.classificationProfile;
  const sanitizedClassification = rawClassification
    ? sanitizeTemplateClassificationProfile(rawClassification)
    : undefined;

  const existingCustomRules = existing?.extractionRules?.customMetadataRules ?? [];
  const proposedCustomRules = doc.proposedCustomMetadataRules ?? [];
  const mergedCustomRulesMap = new Map<string, CustomMetadataRule>();
  for (const r of proposedCustomRules) {
    if (r?.fieldKey) mergedCustomRulesMap.set(r.fieldKey, r);
  }
  for (const r of existingCustomRules) {
    if (r?.fieldKey) mergedCustomRulesMap.set(r.fieldKey, r);
  }
  const mergedCustomRules = Array.from(mergedCustomRulesMap.values()).slice(0, 20);

  const printedFields = new Set(printedColumns.map((c) => c.canonicalField));
  const prevVersioning = existing?.extractionRules?.versioning;
  const existingSig = existing ? getTemplateDocumentSignature(existing) : null;

  const titlePatternsSet = new Set<string>(existingSig?.titlePatterns ?? []);
  if (options?.rawTitleHeader) {
    const cleanedTitle = options.rawTitleHeader
      .replace(/\bnr[:\s].*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanedTitle.length >= 4) titlePatternsSet.add(cleanedTitle);
  }
  for (const phrase of sanitizedClassification?.evidencePhrases ?? []) {
    const cleaned = phrase.replace(/\bnr[:\s].*$/i, '').replace(/\s+/g, ' ').trim();
    if (cleaned.length >= 4 && cleaned.length <= 80) titlePatternsSet.add(cleaned);
  }
  if (titlePatternsSet.size === 0 && doc.documentType === 'WZ') {
    titlePatternsSet.add('WYDANIE - PRZELEW');
    titlePatternsSet.add('WYDANIE ZEWNETRZNE');
  }

  const numberPrefixesSet = new Set<string>(existingSig?.numberPrefixes ?? []);
  const detectedPrefix = extractDocumentNumberPrefix(doc.documentNumber || '');
  if (detectedPrefix) numberPrefixesSet.add(detectedPrefix);

  const documentSignature: DocumentTypeSignature = {
    documentType: doc.documentType,
    titlePatterns: Array.from(titlePatternsSet).slice(0, 16),
    numberPrefixes: Array.from(numberPrefixesSet).slice(0, 12),
    booleanFeatures: {
      hasVatRateColumn: printedFields.has('vatRate'),
      hasGrossColumns: printedFields.has('unitGrossPrice') || printedFields.has('grossValue'),
      hasVatSummaryTable: mathProfile.vatAggregationMode === 'PER_BUCKET',
    },
  };

  const isVerifiedPass = Boolean(mathReport?.isVerified);
  const promoteThreshold = options?.autoApproveThreshold ?? 2;

  let schemaVersion = 1;
  let lifecycleStatus: TemplateLifecycleStatus = 'DRAFT';
  let approvedByHuman = false;
  let verifiedDocumentCount = isVerifiedPass ? 1 : 0;

  if (isNewDriftVersion && existing) {
    schemaVersion = getTemplateSchemaVersion(existing) + 1;
    lifecycleStatus = 'DRAFT';
    approvedByHuman = false;
    verifiedDocumentCount = isVerifiedPass ? 1 : 0;
  } else if (existing) {
    schemaVersion = getTemplateSchemaVersion(existing);
    approvedByHuman = prevVersioning?.approvedByHuman ?? true;
    const prevCount = prevVersioning?.verifiedDocumentCount ?? existing.sampleCount ?? 1;
    verifiedDocumentCount = prevCount + (isVerifiedPass ? 1 : 0);
    const prevStatus = getTemplateLifecycleStatus(existing);
    lifecycleStatus =
      prevStatus === 'ACTIVE' || approvedByHuman || verifiedDocumentCount >= promoteThreshold
        ? 'ACTIVE'
        : 'DRAFT';
  }

  const inheritedSignaturePolicy =
    existing &&
    normalizeNip(existing.contractorNip) === normalizedNip &&
    existing.documentType === doc.documentType
      ? prevVersioning?.signaturePolicy ?? existing.signaturePolicy
      : undefined;

  const versioning: TemplateVersioningMetadata = {
    schemaVersion,
    lifecycleStatus,
    approvedByHuman,
    verifiedDocumentCount,
    headerFingerprint,
    documentSignature,
    createdAtIso: isNewDriftVersion
      ? new Date().toISOString()
      : prevVersioning?.createdAtIso ?? new Date().toISOString(),
    ...(inheritedSignaturePolicy ? { signaturePolicy: inheritedSignaturePolicy } : {}),
  };

  const templateId = isNewDriftVersion
    ? `tpl_${safeIdSlug}_v${schemaVersion}`
    : existing?.id ?? `tpl_${safeIdSlug}`;

  const baseName = `${doc.seller.name} (${doc.documentType})`;
  const templateName = isNewDriftVersion
    ? `${baseName} v${schemaVersion}`
    : existing?.templateName ?? baseName;

  return {
    id: templateId,
    contractorNip: normalizedNip,
    contractorName: doc.seller.name,
    documentType: doc.documentType,
    templateName,
    verbalDescription,
    mathMode: doc.mathMode,
    vatAggregationMode: mathProfile.vatAggregationMode,
    columns: boundedTemplateColumns,
    mathProfile,
    extractionRules: {
      headerKeywords: rawHeaders.slice(0, 12),
      unitMultipliers,
      priceBasisPerUnit: 'PER_STATED_UNIT',
      discountHandling,
      currencyDefault: doc.currency || 'PLN',
      summaryKeywords: ['Razem', 'W tym', 'Do zapłaty', 'Suma'],
      layoutBlueprint: synthesizedBlueprint,
      ...(mergedCustomRules.length > 0 ? { customMetadataRules: mergedCustomRules } : {}),
      ...(sanitizedClassification ? { classificationProfile: sanitizedClassification } : {}),
      versioning,
    },
    sampleCount: isNewDriftVersion ? 1 : (existing?.sampleCount ?? 0) + 1,
    source: isNewDriftVersion ? 'builtin' : existing?.source ?? 'builtin',
    ...(inheritedSignaturePolicy ? { signaturePolicy: inheritedSignaturePolicy } : {}),
  };
}

/**
 * Promotes a DRAFT/DEPRECATED template version to ACTIVE (approvedByHuman: true).
 * In KEEP_PARALLEL_ACTIVE mode (default), other ACTIVE layouts with a DIFFERENT headerFingerprint
 * stay ACTIVE so suppliers can maintain multiple layouts for the same (NIP, documentType).
 * In REPLACE_PREVIOUS mode (or when headerFingerprint matches), previous ACTIVE versions become DEPRECATED.
 */
export function approveTemplateVersion(
  target: ContractorTemplate,
  allTemplates: ContractorTemplate[],
  mode: 'KEEP_PARALLEL_ACTIVE' | 'REPLACE_PREVIOUS' = 'KEEP_PARALLEL_ACTIVE'
): { approved: ContractorTemplate; deprecatedOthers: ContractorTemplate[] } {
  const targetNip = normalizeNip(target.contractorNip);
  const targetVer = getTemplateSchemaVersion(target);
  const printedHeaders = target.columns
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader);
  const targetFingerprint =
    target.extractionRules.versioning?.headerFingerprint ||
    computeHeaderFingerprint(printedHeaders);

  const inheritedPolicyForApproval =
    target.extractionRules.versioning?.signaturePolicy ??
    target.signaturePolicy ??
    allTemplates
      .filter(
        (tpl) =>
          tpl.id !== target.id &&
          normalizeNip(tpl.contractorNip) === targetNip &&
          tpl.documentType === target.documentType &&
          (tpl.extractionRules.versioning?.signaturePolicy || tpl.signaturePolicy)
      )
      .sort((a, b) => getTemplateSchemaVersion(b) - getTemplateSchemaVersion(a))[0]
      ?.extractionRules.versioning?.signaturePolicy ??
    allTemplates
      .filter(
        (tpl) =>
          tpl.id !== target.id &&
          normalizeNip(tpl.contractorNip) === targetNip &&
          tpl.documentType === target.documentType &&
          tpl.signaturePolicy
      )
      .sort((a, b) => getTemplateSchemaVersion(b) - getTemplateSchemaVersion(a))[0]
      ?.signaturePolicy;

  const approved: ContractorTemplate = {
    ...target,
    ...(inheritedPolicyForApproval ? { signaturePolicy: inheritedPolicyForApproval } : {}),
    extractionRules: {
      ...target.extractionRules,
      versioning: {
        schemaVersion: targetVer,
        lifecycleStatus: 'ACTIVE',
        approvedByHuman: true,
        verifiedDocumentCount: Math.max(
          2,
          target.extractionRules.versioning?.verifiedDocumentCount ?? target.sampleCount ?? 1
        ),
        headerFingerprint: targetFingerprint,
        documentSignature: getTemplateDocumentSignature(target),
        createdAtIso: target.extractionRules.versioning?.createdAtIso ?? new Date().toISOString(),
        ...(inheritedPolicyForApproval ? { signaturePolicy: inheritedPolicyForApproval } : {}),
      },
    },
  };

  const deprecatedOthers: ContractorTemplate[] = [];
  for (const tpl of allTemplates) {
    if (tpl.id === target.id) continue;
    if (
      normalizeNip(tpl.contractorNip) === targetNip &&
      tpl.documentType === target.documentType &&
      getTemplateLifecycleStatus(tpl) === 'ACTIVE'
    ) {
      const otherHeaders = tpl.columns
        .filter((c) => c.columnSource !== 'VIRTUAL')
        .map((c) => c.sourceHeader);
      const otherFingerprint =
        tpl.extractionRules.versioning?.headerFingerprint ||
        computeHeaderFingerprint(otherHeaders);
      const shouldDeprecate = mode === 'REPLACE_PREVIOUS' || otherFingerprint === targetFingerprint;
      if (!shouldDeprecate) continue;

      deprecatedOthers.push({
        ...tpl,
        extractionRules: {
          ...tpl.extractionRules,
          versioning: {
            schemaVersion: getTemplateSchemaVersion(tpl),
            lifecycleStatus: 'DEPRECATED',
            approvedByHuman: tpl.extractionRules.versioning?.approvedByHuman ?? true,
            verifiedDocumentCount:
              tpl.extractionRules.versioning?.verifiedDocumentCount ?? tpl.sampleCount ?? 1,
            headerFingerprint: otherFingerprint,
            documentSignature: getTemplateDocumentSignature(tpl),
            createdAtIso: tpl.extractionRules.versioning?.createdAtIso,
            replacedByVersion: targetVer,
          },
        },
      });
    }
  }

  return { approved, deprecatedOthers };
}

/**
 * Compares every AI-proposed calculation formula in template.mathProfile directly
 * against the deterministic JS mathEngine.ts checks by canonical JSON targetField.
 */
export function compareTemplateFormulasWithMathReport(
  template: ContractorTemplate,
  report: MathVerificationReport,
  doc?: ExtractedFinancialDocument | null,
  baselineTemplate?: ContractorTemplate | null
): FormulaComparisonItem[] {
  const lineFormulas = template.mathProfile?.lineFormulas ?? [];
  const formulas = [
    ...lineFormulas,
    ...(template.mathProfile?.summaryFormulas ?? []),
  ];
  const allowedTol = template.mathProfile?.scaledVatTolerancePerUnit ?? 0;
  const baselineRules = [
    ...(baselineTemplate?.mathProfile?.lineFormulas ?? []),
    ...(baselineTemplate?.mathProfile?.summaryFormulas ?? []),
  ];

  return formulas.map((rule) => {
    const canonicalTarget = normalizeTargetField(rule.targetField);
    const matched = report.checks.filter(
      (c) => c.targetField && normalizeTargetField(c.targetField) === canonicalTarget
    );
    const evalSample = doc
      ? evaluateRuleAgainstDocument(canonicalTarget, rule.expression, doc, allowedTol, lineFormulas)
      : null;

    const baselineRule = baselineRules.find(
      (b) => normalizeTargetField(b.targetField) === canonicalTarget
    );
    const templateComparisonStatus: FormulaComparisonItem['templateComparisonStatus'] =
      !baselineTemplate
        ? 'NO_BASELINE'
        : baselineRule &&
            normalizeFormulaExpression(baselineRule.expression) ===
              normalizeFormulaExpression(rule.expression)
          ? 'MATCH'
          : 'DIFF';

    if (matched.length === 0) {
      return {
        targetField: canonicalTarget,
        expression: rule.expression,
        matchedJsChecksCount: 0,
        passedJsChecksCount: 0,
        infoJsChecksCount: 0,
        errorJsChecksCount: 0,
        status:
          evalSample && !evalSample.matchesAllRowsWithinTolerance ? 'MISMATCH_ERROR' : 'UNMAPPED',
        evaluatedSample: evalSample ? fmtMoney(evalSample.evaluatedValue) : undefined,
        documentSample: evalSample ? fmtMoney(evalSample.actualValue) : undefined,
        formulaDelta: evalSample?.maxDeltaAcrossRows,
        formulaMatchesDocument: evalSample?.matchesAllRowsWithinTolerance,
        rowBreakdown: evalSample?.rowBreakdown,
        templateExpression: baselineRule?.expression,
        templateComparisonStatus,
      };
    }

    const errorJsChecksCount = matched.filter(
      (c) => !c.passed || c.severity === 'ERROR'
    ).length;
    const infoJsChecksCount = matched.filter((c) => c.severity === 'INFO').length;
    const passedJsChecksCount = matched.filter(
      (c) => c.passed && c.severity !== 'INFO'
    ).length;

    const formulaFailed = Boolean(evalSample && !evalSample.matchesAllRowsWithinTolerance);
    const status =
      errorJsChecksCount > 0 || formulaFailed
        ? 'MISMATCH_ERROR'
        : infoJsChecksCount > 0
          ? 'MATCHED_INFO_ROUNDING'
          : 'MATCHED_PASS';

    return {
      targetField: canonicalTarget,
      expression: rule.expression,
      matchedJsChecksCount: matched.length,
      passedJsChecksCount,
      infoJsChecksCount,
      errorJsChecksCount,
      status,
      evaluatedSample: evalSample ? fmtMoney(evalSample.evaluatedValue) : undefined,
      documentSample: evalSample ? fmtMoney(evalSample.actualValue) : undefined,
      formulaDelta: evalSample?.maxDeltaAcrossRows,
      formulaMatchesDocument: evalSample?.matchesAllRowsWithinTolerance,
      rowBreakdown: evalSample?.rowBreakdown,
      templateExpression: baselineRule?.expression,
      templateComparisonStatus,
    };
  });
}

export const CANONICAL_FIELD_LABELS_PL: Record<CanonicalColumnField, string> = {
  lineNo: 'Liczba porządkowa (kolejność wierszy)',
  codePkwiu: 'Kod towaru / Indeks / PKWiU',
  productName: 'Nazwa towaru lub usługi',
  quantity: 'Ilość',
  unit: 'Jednostka miary',
  vatRate: 'Stawka podatku VAT (%)',
  unitNetPrice: 'Cena jednostkowa netto',
  unitGrossPrice: 'Cena jednostkowa brutto',
  discountPercent: 'Rabat (%)',
  netValue: 'Wartość netto pozycji',
  vatValue: 'Kwota podatku VAT pozycji',
  grossValue: 'Wartość brutto pozycji',
  custom: 'Kolumna dodatkowa',
};

export interface CategorizedPrintedColumnNode {
  pozycja: number;
  nazwaNaDokumencie: string;
  przypisanePole: CanonicalColumnField;
  etykietaKategorii: string;
  typDanych: VirtualColumnMapping['dataType'];
  wymagana: boolean;
  regulaOdczytu: string;
}

export interface CategorizedVirtualColumnNode {
  nazwa: string;
  przypisanePole: CanonicalColumnField;
  etykietaKategorii: string;
  typDanych: VirtualColumnMapping['dataType'];
  wzorWyliczenia?: string;
  regula: string;
}

export interface CategorizedTemplateTree {
  id: string;
  nazwaWzorca: string;
  opisSlowny: string;
  dostawca: {
    nazwa: string;
    nip: string;
    systemErp: string;
  };
  dokument: {
    typ: ContractorTemplate['documentType'];
    podtyp: string;
    waluta: string;
    znaczenieKsiegowe: string;
    cechyRozpoznawcze: string[];
    wersjonowanie: {
      wersjaSchematu: number;
      statusCykluZycia: TemplateLifecycleStatus;
      zatwierdzonyPrzezCzlowieka: boolean;
      liczbaZweryfikowanychDokumentow: number;
      odciskKolumn: string;
      wzorceTytulu: string[];
      prefiksyNumerow: string[];
      cechyLogiczne: {
        maKolumneStawkiVat: boolean;
        maKolumnyBrutto: boolean;
        maTabeleStawekVat: boolean;
      };
      zastapionyPrzezWersje?: number;
    };
    politykaPodpisu?: {
      wymaganyPodpisKierownika: 'REQUIRED' | 'NOT_REQUIRED';
      powod?: string;
      ustalil?: string;
      ustalilUid?: string;
      dataIso?: string;
      wersja?: number;
    };
  };
  tabela: {
    liczbaKolumnNaWydruku: number;
    liczbaKolumnWirtualnych: number;
    kotwicaStartu: string;
    kotwicaKonca: string;
    kolejnoscCzytaniaWiersza: string;
    obszarTabeli?: [number, number, number, number];
    kolumnyWydruku: CategorizedPrintedColumnNode[];
    kolumnyWirtualne: CategorizedVirtualColumnNode[];
    jednostkiMiary: Record<string, number>;
  };
  podsumowanie: {
    gdzieSzukacSum: string;
    slowaKluczowe: string[];
    obslugaRabatow: 'LINE_PERCENT' | 'GLOBAL_PERCENT' | 'NONE';
    obszarPodsumowania?: [number, number, number, number];
  };
  matematyka: {
    trybLiczenia: ContractorTemplate['mathMode'];
    agregacjaVat: ContractorTemplate['vatAggregationMode'];
    bazaWyceny: LinePricingBasis;
    politykaZaokraglen: 'HALF_UP_2DP' | 'GROSS_UNIT_ROUNDING_ALLOWED';
    tolerancjaVatJednostkowa: number;
    modelProponujacy: string;
    wymaganeSkilleAudytu100Proc: NonNullable<ContractorMathProfile['auditSkillIds']>;
    uzywaWzoruAwaryjnegoAi: boolean;
    niezmiennikiTwarde: string[];
    wzoryPozycji: MathFormulaRule[];
    wzoryPodsumowania: MathFormulaRule[];
    wyjasnienieAi: string;
  };
  polaDodatkoweLupaAi: {
    klucz: string;
    etykieta: string;
    typDanych: CustomMetadataRule['dataType'];
    instrukcjaOdczytu: string;
    obszarNaSkanie?: [number, number, number, number];
  }[];
}

export function isValidTaxId(rawNip: string | null | undefined): boolean {
  const norm = normalizeNip(rawNip);
  return norm.length >= 6 && !/^(BRAK|BRAKNIP|NONE|NULL)$/i.test(norm) && /\d{6,}/.test(norm);
}

/**
 * Projects a ContractorTemplate into a clean, categorized, hierarchical JSON tree
 * grouped by: dostawca -> dokument -> tabela (kolumnyWydruku + kolumnyWirtualne) -> podsumowanie -> matematyka -> polaDodatkoweLupaAi.
 */
export function buildCategorizedTemplateTree(
  template: ContractorTemplate
): CategorizedTemplateTree {
  const printedCols = template.columns.filter((c) => c.columnSource !== 'VIRTUAL');
  const virtualCols = template.columns.filter((c) => c.columnSource === 'VIRTUAL');
  const cls = template.extractionRules.classificationProfile;
  const bp = template.extractionRules.layoutBlueprint;
  const mp = template.mathProfile;
  const ver = template.extractionRules.versioning;
  const sigPolicy = template.signaturePolicy ?? ver?.signaturePolicy ?? null;
  const sig = getTemplateDocumentSignature(template);

  return {
    id: template.id,
    nazwaWzorca: template.templateName,
    opisSlowny: template.verbalDescription,
    dostawca: {
      nazwa: template.contractorName,
      nip: template.contractorNip,
      systemErp: cls?.detectedErpSoftware || 'Nieustalony',
    },
    dokument: {
      typ: template.documentType,
      podtyp: cls?.documentSubtype || template.documentType,
      waluta: template.extractionRules.currencyDefault || 'PLN',
      znaczenieKsiegowe: cls?.accountingMeaning || '',
      cechyRozpoznawcze: cls?.evidencePhrases ?? [],
      wersjonowanie: {
        wersjaSchematu: getTemplateSchemaVersion(template),
        statusCykluZycia: getTemplateLifecycleStatus(template),
        zatwierdzonyPrzezCzlowieka: ver?.approvedByHuman ?? true,
        liczbaZweryfikowanychDokumentow:
          ver?.verifiedDocumentCount ?? Math.max(1, template.sampleCount || 1),
        odciskKolumn:
          ver?.headerFingerprint ||
          computeHeaderFingerprint(printedCols.map((c) => c.sourceHeader)),
        wzorceTytulu: sig.titlePatterns,
        prefiksyNumerow: sig.numberPrefixes,
        cechyLogiczne: {
          maKolumneStawkiVat: sig.booleanFeatures.hasVatRateColumn,
          maKolumnyBrutto: sig.booleanFeatures.hasGrossColumns,
          maTabeleStawekVat: sig.booleanFeatures.hasVatSummaryTable,
        },
        ...(ver?.replacedByVersion ? { zastapionyPrzezWersje: ver.replacedByVersion } : {}),
      },
      ...(sigPolicy
        ? {
            politykaPodpisu: {
              wymaganyPodpisKierownika: sigPolicy.managerSignature,
              ...(sigPolicy.reason ? { powod: sigPolicy.reason } : {}),
              ustalil: sigPolicy.decidedByName,
              ustalilUid: sigPolicy.decidedByUid,
              dataIso: sigPolicy.decidedAtIso,
              wersja: sigPolicy.decidedOnVersion,
            },
          }
        : {}),
    },
    tabela: {
      liczbaKolumnNaWydruku: printedCols.length,
      liczbaKolumnWirtualnych: virtualCols.length,
      kotwicaStartu: bp?.tableStartAnchor || printedCols.map((c) => c.sourceHeader).join(' | '),
      kotwicaKonca: bp?.tableEndAnchor || 'Razem / Suma',
      kolejnoscCzytaniaWiersza:
        bp?.rowReadingOrder ||
        printedCols
          .map((c, idx) => `${idx + 1}) "${c.sourceHeader}" -> ${c.canonicalField}`)
          .join(', '),
      ...(bp?.tableRegionHint ? { obszarTabeli: bp.tableRegionHint } : {}),
      kolumnyWydruku: printedCols.map((c, idx) => ({
        pozycja: idx + 1,
        nazwaNaDokumencie: c.sourceHeader,
        przypisanePole: c.canonicalField,
        etykietaKategorii: CANONICAL_FIELD_LABELS_PL[c.canonicalField] ?? c.canonicalField,
        typDanych: c.dataType,
        wymagana: c.required,
        regulaOdczytu: c.verbalRule,
      })),
      kolumnyWirtualne: virtualCols.map((c) => ({
        nazwa: c.sourceHeader,
        przypisanePole: c.canonicalField,
        etykietaKategorii: CANONICAL_FIELD_LABELS_PL[c.canonicalField] ?? c.canonicalField,
        typDanych: c.dataType,
        ...(c.formulaExpression ? { wzorWyliczenia: c.formulaExpression } : {}),
        regula: c.verbalRule,
      })),
      jednostkiMiary: template.extractionRules.unitMultipliers ?? { szt: 1 },
    },
    podsumowanie: {
      gdzieSzukacSum: bp?.summaryReadingGuide || '',
      slowaKluczowe: template.extractionRules.summaryKeywords ?? [],
      obslugaRabatow: template.extractionRules.discountHandling ?? 'NONE',
      ...(bp?.summaryRegionHint ? { obszarPodsumowania: bp.summaryRegionHint } : {}),
    },
    matematyka: {
      trybLiczenia: template.mathMode,
      agregacjaVat: template.vatAggregationMode,
      bazaWyceny:
        mp?.pricingBasis ??
        (template.mathMode === 'QUANTITY_ONLY'
          ? 'QUANTITY_ONLY'
          : template.mathMode === 'BRUTTO_DRIVEN'
            ? 'GROSS_TOTAL_REVERSE_VAT'
            : 'NET_UNIT_TO_NET_AND_VAT'),
      politykaZaokraglen: mp?.roundingPolicy ?? 'HALF_UP_2DP',
      tolerancjaVatJednostkowa: mp?.scaledVatTolerancePerUnit ?? 0,
      modelProponujacy: mp?.proposedByModel ?? 'deterministic-math-synthesizer',
      wymaganeSkilleAudytu100Proc: mp?.auditSkillIds ?? [],
      uzywaWzoruAwaryjnegoAi: Boolean(mp?.usesCustomFallbackFormula),
      niezmiennikiTwarde: mp?.hardInvariants ?? STANDARD_HARD_INVARIANTS,
      wzoryPozycji: mp?.lineFormulas ?? [],
      wzoryPodsumowania: mp?.summaryFormulas ?? [],
      wyjasnienieAi: mp?.aiRationale ?? '',
    },
    polaDodatkoweLupaAi: (template.extractionRules.customMetadataRules ?? []).map((r) => ({
      klucz: r.fieldKey,
      etykieta: r.label,
      typDanych: r.dataType,
      instrukcjaOdczytu: r.verbalInstruction,
      ...(r.regionHint ? { obszarNaSkanie: r.regionHint } : {}),
    })),
  };
}

function convertCategorizedTreeToFlatCandidate(raw: Record<string, unknown>): Record<string, unknown> {
  const dostawca = (raw.dostawca ?? {}) as Record<string, unknown>;
  const dokument = (raw.dokument ?? {}) as Record<string, unknown>;
  const tabela = (raw.tabela ?? {}) as Record<string, unknown>;
  const podsumowanie = (raw.podsumowanie ?? {}) as Record<string, unknown>;
  const matematyka = (raw.matematyka ?? {}) as Record<string, unknown>;
  const lupaRules = Array.isArray(raw.polaDodatkoweLupaAi) ? raw.polaDodatkoweLupaAi : [];

  const rawPrinted = Array.isArray(tabela.kolumnyWydruku) ? tabela.kolumnyWydruku : [];
  const rawVirtual = Array.isArray(tabela.kolumnyWirtualne) ? tabela.kolumnyWirtualne : [];

  const printedColumns = rawPrinted.map((c) => {
    const col = (c ?? {}) as Record<string, unknown>;
    return {
      sourceHeader: String(col.nazwaNaDokumencie ?? col.sourceHeader ?? '').trim(),
      canonicalField: col.przypisanePole ?? col.canonicalField,
      dataType: col.typDanych ?? col.dataType ?? 'string',
      required: Boolean(col.wymagana ?? col.required ?? false),
      verbalRule: String(col.regulaOdczytu ?? col.verbalRule ?? 'Odczytaj wartość z kolumny.').trim(),
      columnSource: 'PRINTED' as const,
    };
  });

  const virtualColumns = rawVirtual.map((c) => {
    const col = (c ?? {}) as Record<string, unknown>;
    return {
      sourceHeader: String(col.nazwa ?? col.sourceHeader ?? '').trim(),
      canonicalField: col.przypisanePole ?? col.canonicalField,
      dataType: col.typDanych ?? col.dataType ?? 'currency',
      required: false,
      verbalRule: String(col.regula ?? col.verbalRule ?? 'Kolumna wirtualna wyliczana w JS.').trim(),
      columnSource: 'VIRTUAL' as const,
      ...(col.wzorWyliczenia || col.formulaExpression
        ? { formulaExpression: String(col.wzorWyliczenia ?? col.formulaExpression) }
        : {}),
    };
  });

  const columns = [...printedColumns, ...virtualColumns];
  const contractorName = String(dostawca.nazwa ?? '').trim();
  const contractorNip = String(dostawca.nip ?? '').trim();
  const documentType = String(dokument.typ ?? 'INNY').trim();
  const mathMode = String(matematyka.trybLiczenia ?? 'NETTO_DRIVEN').trim();
  const vatAggregationMode = String(matematyka.agregacjaVat ?? 'PER_BUCKET').trim();

  const layoutBlueprint =
    tabela.kotwicaStartu || tabela.kolejnoscCzytaniaWiersza || podsumowanie.gdzieSzukacSum
      ? {
          tableStartAnchor: String(
            tabela.kotwicaStartu ?? printedColumns.map((c) => c.sourceHeader).join(' | ')
          ),
          tableEndAnchor: String(tabela.kotwicaKonca ?? 'Razem / Suma'),
          rowReadingOrder: String(
            tabela.kolejnoscCzytaniaWiersza ??
              printedColumns.map((c, i) => `${i + 1}) ${c.sourceHeader}`).join(', ')
          ),
          summaryReadingGuide: String(
            podsumowanie.gdzieSzukacSum || 'Odczytaj sumy z wiersza Razem / Suma.'
          ),
          ...(Array.isArray(tabela.obszarTabeli) ? { tableRegionHint: tabela.obszarTabeli } : {}),
          ...(Array.isArray(podsumowanie.obszarPodsumowania)
            ? { summaryRegionHint: podsumowanie.obszarPodsumowania }
            : {}),
        }
      : undefined;

  const classificationProfile =
    dokument.podtyp || dokument.znaczenieKsiegowe || dostawca.systemErp
      ? {
          documentType,
          documentSubtype: String(dokument.podtyp || documentType),
          confidence: 95,
          evidencePhrases: Array.isArray(dokument.cechyRozpoznawcze)
            ? dokument.cechyRozpoznawcze.map(String)
            : [],
          ...(dostawca.systemErp ? { detectedErpSoftware: String(dostawca.systemErp) } : {}),
          accountingMeaning: String(
            dokument.znaczenieKsiegowe || `Dokument typu ${documentType}.`
          ),
        }
      : undefined;

  const customMetadataRules = lupaRules
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    .map((r) => ({
      fieldKey: String(r.klucz ?? r.fieldKey ?? ''),
      label: String(r.etykieta ?? r.label ?? ''),
      dataType: (r.typDanych ?? r.dataType ?? 'string') as CustomMetadataRule['dataType'],
      verbalInstruction: String(r.instrukcjaOdczytu ?? r.verbalInstruction ?? ''),
      ...(Array.isArray(r.obszarNaSkanie) ? { regionHint: r.obszarNaSkanie } : {}),
    }))
    .filter((r) => r.fieldKey && r.label && r.verbalInstruction);

  const mathProfile =
    Object.keys(matematyka).length > 0
      ? {
          proposedByModel: String(matematyka.modelProponujacy || 'deterministic-math-synthesizer'),
          pricingBasis: matematyka.bazaWyceny ?? 'NET_UNIT_TO_NET_AND_VAT',
          vatAggregationMode,
          roundingPolicy: matematyka.politykaZaokraglen ?? 'HALF_UP_2DP',
          scaledVatTolerancePerUnit: Number(matematyka.tolerancjaVatJednostkowa ?? 0),
          ...(Array.isArray(matematyka.wymaganeSkilleAudytu100Proc)
            ? { auditSkillIds: matematyka.wymaganeSkilleAudytu100Proc }
            : {}),
          usesCustomFallbackFormula: Boolean(matematyka.uzywaWzoruAwaryjnegoAi ?? false),
          hardInvariants: Array.isArray(matematyka.niezmiennikiTwarde)
            ? matematyka.niezmiennikiTwarde.map(String)
            : STANDARD_HARD_INVARIANTS,
          lineFormulas: Array.isArray(matematyka.wzoryPozycji) ? matematyka.wzoryPozycji : [],
          summaryFormulas: Array.isArray(matematyka.wzoryPodsumowania)
            ? matematyka.wzoryPodsumowania
            : [],
          aiRationale: String(
            matematyka.wyjasnienieAi || `Wzorzec dla ${contractorName} (${documentType}).`
          ),
        }
      : undefined;

  const rawVer =
    dokument.wersjonowanie && typeof dokument.wersjonowanie === 'object'
      ? (dokument.wersjonowanie as Record<string, unknown>)
      : null;
  const rawBoolFeats =
    rawVer?.cechyLogiczne && typeof rawVer.cechyLogiczne === 'object'
      ? (rawVer.cechyLogiczne as Record<string, unknown>)
      : null;
  const rawSigPolicy =
    dokument.politykaPodpisu && typeof dokument.politykaPodpisu === 'object'
      ? (dokument.politykaPodpisu as Record<string, unknown>)
      : null;
  const parsedSigPolicy =
    rawSigPolicy &&
    (rawSigPolicy.wymaganyPodpisKierownika === 'REQUIRED' ||
      rawSigPolicy.wymaganyPodpisKierownika === 'NOT_REQUIRED')
      ? {
          managerSignature: rawSigPolicy.wymaganyPodpisKierownika as 'REQUIRED' | 'NOT_REQUIRED',
          ...(rawSigPolicy.powod ? { reason: String(rawSigPolicy.powod) } : {}),
          decidedByName: String(rawSigPolicy.ustalil || 'Biuro'),
          decidedByUid: String(rawSigPolicy.ustalilUid || 'imported'),
          decidedAtIso: String(rawSigPolicy.dataIso || new Date().toISOString()),
          decidedOnVersion: Number(rawSigPolicy.wersja ?? rawVer?.wersjaSchematu ?? 1),
        }
      : undefined;

  const versioning = rawVer
    ? {
        schemaVersion: Number(rawVer.wersjaSchematu ?? 1),
        lifecycleStatus: (rawVer.statusCykluZycia ?? 'ACTIVE') as TemplateLifecycleStatus,
        approvedByHuman: Boolean(rawVer.zatwierdzonyPrzezCzlowieka ?? true),
        verifiedDocumentCount: Number(rawVer.liczbaZweryfikowanychDokumentow ?? 1),
        headerFingerprint: String(
          rawVer.odciskKolumn ?? computeHeaderFingerprint(printedColumns.map((c) => c.sourceHeader))
        ),
        documentSignature: {
          documentType,
          titlePatterns: Array.isArray(rawVer.wzorceTytulu) ? rawVer.wzorceTytulu.map(String) : [],
          numberPrefixes: Array.isArray(rawVer.prefiksyNumerow)
            ? rawVer.prefiksyNumerow.map(String)
            : [],
          booleanFeatures: {
            hasVatRateColumn: Boolean(rawBoolFeats?.maKolumneStawkiVat ?? false),
            hasGrossColumns: Boolean(rawBoolFeats?.maKolumnyBrutto ?? false),
            hasVatSummaryTable: Boolean(rawBoolFeats?.maTabeleStawekVat ?? false),
          },
        },
        ...(rawVer.zastapionyPrzezWersje
          ? { replacedByVersion: Number(rawVer.zastapionyPrzezWersje) }
          : {}),
        ...(parsedSigPolicy ? { signaturePolicy: parsedSigPolicy } : {}),
      }
    : undefined;

  return {
    ...(raw.id ? { id: String(raw.id) } : {}),
    contractorNip,
    contractorName,
    documentType,
    templateName: String(raw.nazwaWzorca || `${contractorName} (${documentType})`),
    verbalDescription: String(
      raw.opisSlowny ||
        `Wzorzec dla kontrahenta ${contractorName} (NIP: ${contractorNip}) dla dokumentów typu ${documentType}.`
    ),
    mathMode,
    vatAggregationMode,
    columns,
    ...(mathProfile ? { mathProfile } : {}),
    ...(parsedSigPolicy ? { signaturePolicy: parsedSigPolicy } : {}),
    extractionRules: {
      headerKeywords: printedColumns.map((c) => c.sourceHeader).slice(0, 12),
      unitMultipliers:
        tabela.jednostkiMiary && typeof tabela.jednostkiMiary === 'object'
          ? tabela.jednostkiMiary
          : { szt: 1 },
      priceBasisPerUnit: 'PER_STATED_UNIT',
      discountHandling: podsumowanie.obslugaRabatow ?? 'NONE',
      currencyDefault: String(dokument.waluta || 'PLN'),
      summaryKeywords: Array.isArray(podsumowanie.slowaKluczowe)
        ? podsumowanie.slowaKluczowe.map(String)
        : ['Razem', 'Suma'],
      ...(layoutBlueprint ? { layoutBlueprint } : {}),
      ...(customMetadataRules.length > 0 ? { customMetadataRules } : {}),
      ...(classificationProfile ? { classificationProfile } : {}),
      ...(versioning ? { versioning } : {}),
    },
  };
}

export function formatTemplateAsJson(template: ContractorTemplate): string {
  return JSON.stringify(buildCategorizedTemplateTree(template), null, 2);
}

export function validateContractorTemplateJson(jsonStr: string): {
  valid: boolean;
  data?: z.infer<typeof ContractorTemplateJsonSchema>;
  error?: string;
} {
  try {
    const parsed = JSON.parse(jsonStr);
    const isCategorizedTree =
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      ('dostawca' in parsed || 'dokument' in parsed || 'tabela' in parsed);
    const candidate = isCategorizedTree
      ? convertCategorizedTreeToFlatCandidate(parsed as Record<string, unknown>)
      : parsed;

    const res = ContractorTemplateJsonSchema.safeParse(candidate);
    if (!res.success) {
      return {
        valid: false,
        error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      };
    }
    return { valid: true, data: res.data };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Nieprawidłowa składnia JSON.',
    };
  }
}

/**
 * Finds an existing contractor template strictly matching BOTH contractor NIP (or full exact name
 * when NIP is missing) AND documentType (no 'INNY' wildcard). Optionally prefers an explicit
 * templateId or the layout variant whose headerFingerprint matches rawHeaders.
 */
export function findMatchingContractorTemplate(
  templates: ContractorTemplate[],
  sellerNip: string,
  documentType: ContractorTemplate['documentType'],
  sellerName?: string,
  options?: { templateId?: string; rawHeaders?: string[] }
): ContractorTemplate | null {
  if (options?.templateId) {
    const byId = templates.find((t) => t.id === options.templateId);
    if (byId) return byId;
  }

  if (documentType === 'INNY') return null;

  const normNip = normalizeNip(sellerNip);
  const normName = (sellerName ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

  let candidates: ContractorTemplate[] = [];
  if (isValidTaxId(normNip)) {
    candidates = templates.filter(
      (t) =>
        isValidTaxId(t.contractorNip) &&
        normalizeNip(t.contractorNip) === normNip &&
        t.documentType === documentType
    );
  } else if (
    normName.length >= 4 &&
    !/^(nieznany sprzedawca|brak|magazyn\b|budowa\b|komentarz\b)/i.test(normName)
  ) {
    candidates = templates.filter(
      (t) =>
        t.contractorName.trim().toLowerCase().replace(/\s+/g, ' ') === normName &&
        t.documentType === documentType
    );
  }

  if (candidates.length === 0) return null;

  const statusRank = (s: TemplateLifecycleStatus) => (s === 'ACTIVE' ? 3 : s === 'DRAFT' ? 2 : 1);
  candidates.sort((a, b) => {
    const statusDiff = statusRank(getTemplateLifecycleStatus(b)) - statusRank(getTemplateLifecycleStatus(a));
    if (statusDiff !== 0) return statusDiff;
    return getTemplateSchemaVersion(b) - getTemplateSchemaVersion(a);
  });

  if (options?.rawHeaders && options.rawHeaders.length > 0) {
    const tierRank = (tier?: 'STRICT' | 'OCR_TOLERANT') =>
      tier === 'STRICT' ? 2 : tier === 'OCR_TOLERANT' ? 1 : 0;
    const fpMatches = candidates
      .map((tpl) => {
        const printed = tpl.columns
          .filter((c) => c.columnSource !== 'VIRTUAL')
          .map((c) => c.sourceHeader);
        return { tpl, fp: checkHeaderFingerprint(options.rawHeaders!, printed) };
      })
      .filter((entry) => entry.fp.matches)
      .sort((a, b) => {
        const statusDiff =
          statusRank(getTemplateLifecycleStatus(b.tpl)) - statusRank(getTemplateLifecycleStatus(a.tpl));
        if (statusDiff !== 0) return statusDiff;
        const tierDiff = tierRank(b.fp.matchTier) - tierRank(a.fp.matchTier);
        if (tierDiff !== 0) return tierDiff;
        return getTemplateSchemaVersion(b.tpl) - getTemplateSchemaVersion(a.tpl);
      });
    if (fpMatches.length > 0) {
      return fpMatches[0].tpl;
    }
  }

  return candidates[0];
}


