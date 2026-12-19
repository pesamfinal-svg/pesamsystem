import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIncomingDocumentRecord } from '@/lib/fintable/incomingDocumentBuilder';
import { verifyDocumentMath } from '@/lib/fintable/mathEngine';
import { PRESET_CONTRACTOR_TEMPLATES } from '@/lib/fintable/presetTemplates';
import { synthesizeContractorTemplate } from '@/lib/fintable/templateSynthesizer';
import {
  buildLineAndSummaryResponseSchema,
  buildNormalizedDocumentFromRaw,
  buildTemplateGuidancePrompt,
  getStageThinkingLevel,
  inferExactVatRateFromRow,
  resolveEffectiveDriftFromVerifiedHeaders,
  sanitizeCustomFieldKey,
  selectStage2Model,
  shouldReuseContractorMathProfile,
  shouldUseMiniTriage,
  validateTableCompleteness,
  type TableSkeleton,
} from './agentEngine';

test('buildNormalizedDocumentFromRaw recovers VAT via strict per-row proof when WZ prints Netto+Brutto without VAT% column', () => {
  const rawFromLiteModel = {
    documentType: 'WZ',
    documentNumber: 'WZ/100/2026',
    issueDate: '2026-12-10',
    currency: 'PLN',
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    seller: { name: 'DOSTAWCA', nip: '5213004050', address: '' },
    buyer: { name: 'PESAM', nip: '8720004013', address: '' },
    rawHeaders: ['Nazwa', 'Ilość', 'Jm', 'Cena netto', 'Wart. netto', 'Cena brutto', 'Wart. brutto'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'WKRET FARMERSKI 4,8/50',
        quantity: 76,
        unit: 'szt',
        vatRateLabel: 'zw',
        unitNetPrice: 0.31,
        netValue: 23.56,
        unitGrossPrice: 0.38,
        grossValue: 28.88,
      },
      {
        lineNo: 2,
        productName: 'WKRET FARMERSKI 4,8/50',
        quantity: 500,
        unit: 'szt',
        vatRateLabel: 'zw',
        unitNetPrice: 0.31,
        netValue: 155.0,
        unitGrossPrice: 0.38,
      },
      {
        lineNo: 3,
        productName: 'WKRET FARMERSKI 4,8/50',
        quantity: 424,
        unit: 'szt',
        vatRateLabel: 'zw',
        unitNetPrice: 0.31,
        netValue: 131.44,
        unitGrossPrice: 0.38,
        grossValue: 161.12,
      },
      {
        lineNo: 4,
        productName: 'NASADKA MAGNETYCZNA 8MM G15',
        quantity: 2,
        unit: 'szt',
        vatRateLabel: 'zw',
        unitNetPrice: 3.79,
        netValue: 7.58,
        unitGrossPrice: 4.66,
        grossValue: 9.32,
      },
    ],
    summary: {
      totalNet: 317.58,
      totalGross: 389.32,
      vatBuckets: [],
    },
  };

  const doc = buildNormalizedDocumentFromRaw(rawFromLiteModel);
  assert.equal(doc.lineItems[0].vatRateLabel, '23%');
  assert.equal(doc.lineItems[0].vatValue, 5.32);
  assert.equal(doc.lineItems[1].grossValue, 190);
  assert.equal(doc.lineItems[1].vatValue, 35);
  assert.equal(doc.summary.totalVat, 71.74);

  const report = verifyDocumentMath(doc);
  assert.equal(report.documentStatus, 'SPÓJNY_MATEMATYCZNIE');
  assert.equal(report.isVerified, true);
  assert.equal(report.hasRoundingAnnotation, true);
});

test('inferExactVatRateFromRow refuses to guess when row math has real discrepancy or foreign non-integer rate', () => {
  // Real error: 100 net + 15.42 cannot be proved by any exact VAT rate
  assert.equal(inferExactVatRateFromRow(100, 115.42, 1, 100, 115.42), null);
  // Foreign exact rate (19% German VAT) IS proven deterministically
  const deRate = inferExactVatRateFromRow(100, 119, 1, 100, 119);
  assert.equal(deRate?.label, '19%');
  assert.equal(deRate?.decimal, 0.19);
});

test('validateTableCompleteness catches missing Gross columns & refuses to fake VAT from summary', () => {
  const skeleton: TableSkeleton = {
    documentType: 'WZ',
    documentNumber: 'WZ/101/2026',
    issueDate: '2026-12-10',
    currency: 'PLN',
    seller: { name: 'DOSTAWCA', nip: '5213004050', address: '' },
    buyer: { name: 'PESAM', nip: '8720004013', address: '' },
    rawHeaders: ['Nazwa', 'Ilość', 'Jm', 'Cena netto', 'Wart. netto', 'Cena brutto', 'Wart. brutto'],
    expectedItemCount: 2,
    lineSkeletons: [
      { lineNo: 1, productName: 'Wkręt farmer 4,8x55', unit: 'S100' },
      { lineNo: 2, productName: 'Nasadka magn.', unit: 'szt' },
    ],
    hasVatRateColumn: false,
    hasNetColumns: true,
    hasGrossColumns: true,
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
  };

  // Simulate incomplete OCR that skipped Gross columns completely
  const incompleteDoc = buildNormalizedDocumentFromRaw({
    documentType: 'WZ',
    documentNumber: 'WZ/101/2026',
    seller: skeleton.seller,
    buyer: skeleton.buyer,
    rawHeaders: skeleton.rawHeaders,
    lineItems: [
      { lineNo: 1, productName: 'Wkręt farmer 4,8x55', quantity: 2, unit: 'S100', vatRateLabel: 'zw', unitNetPrice: 18.5, netValue: 37.0 },
      { lineNo: 2, productName: 'Nasadka magn.', quantity: 1, unit: 'szt', vatRateLabel: 'zw', unitNetPrice: 3.0, netValue: 3.0 },
    ],
    summary: { totalNet: 40.0, totalGross: 49.2 },
  });

  // Must NOT guess 23% from summary when line grossValue is missing!
  assert.equal(incompleteDoc.lineItems[0].vatRateLabel, 'zw');

  // Completeness validator must flag the missing Gross columns so Stage 3 triggers re-read
  const completeness = validateTableCompleteness(skeleton, incompleteDoc);
  assert.equal(completeness.isComplete, false);
  assert.equal(completeness.missingIssues.length, 2);

  // Ruthless math check must fail rather than hide missing data
  const mathReport = verifyDocumentMath(incompleteDoc);
  assert.equal(mathReport.documentStatus, 'BŁĄD_DO_WERYFIKACJI');
  assert.equal(mathReport.isVerified, false);
});

test('buildNormalizedDocumentFromRaw reconstructs grossValue from netValue+vatValue and proves 23% VAT when grossValue/unitGrossPrice omitted', () => {
  const rawNetAndVatOnly = {
    documentType: 'WZ',
    documentNumber: 'WZ/2026/04',
    issueDate: '2026-12-10',
    currency: 'PLN',
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    seller: { name: 'DOSTAWCA', nip: '5213004050', address: '' },
    buyer: { name: 'PESAM', nip: '8720004013', address: '' },
    lineItems: [
      { lineNo: 1, productName: 'WKRET FARMERSKI 4,8/50', quantity: 76, unit: 'szt', vatRateLabel: '0%', unitNetPrice: 0.31, netValue: 23.56, vatValue: 5.32 },
      { lineNo: 2, productName: 'WKRET FARMERSKI 4,8/50', quantity: 500, unit: 'szt', vatRateLabel: '0%', unitNetPrice: 0.31, netValue: 155.0, vatValue: 35.0 },
      { lineNo: 3, productName: 'WKRET FARMERSKI 4,8/50', quantity: 424, unit: 'szt', vatRateLabel: '0%', unitNetPrice: 0.31, netValue: 131.44, vatValue: 29.68 },
      { lineNo: 4, productName: 'NASADKA MAGNETYCZNA 8MM G15', quantity: 2, unit: 'szt', vatRateLabel: '0%', unitNetPrice: 3.79, netValue: 7.58, vatValue: 1.74 },
    ],
    summary: {
      totalNet: 317.58,
      totalVat: 71.74,
      totalGross: 389.32,
    },
  };

  const doc = buildNormalizedDocumentFromRaw(rawNetAndVatOnly);
  assert.equal(doc.lineItems[0].grossValue, 28.88);
  assert.equal(doc.lineItems[0].vatRateLabel, '23%');
  assert.equal(doc.lineItems[1].vatRateLabel, '23%');
  assert.equal(doc.lineItems[2].vatRateLabel, '23%');
  assert.equal(doc.lineItems[3].vatRateLabel, '23%');

  const report = verifyDocumentMath(doc);
  assert.equal(report.documentStatus, 'SPÓJNY_MATEMATYCZNIE');
  assert.equal(report.isVerified, true);
  assert.equal(report.hasRoundingAnnotation, true);
});

test('selectStage2Model downscales to gemini-3.5-flash-lite when a contractor template is matched in economical mode', () => {
  const tpl = PRESET_CONTRACTOR_TEMPLATES[0];
  const knownEcon = selectStage2Model('economical', tpl);
  assert.equal(knownEcon.model, 'gemini-3.5-flash-lite');
  assert.equal(knownEcon.isLiteTemplateFastPath, true);

  const unknownEcon = selectStage2Model('economical', null);
  assert.equal(unknownEcon.model, 'gemini-4-hydrogen');
  assert.equal(unknownEcon.isLiteTemplateFastPath, false);

  const knownPrecise = selectStage2Model('precise', tpl);
  assert.equal(knownPrecise.model, 'gemini-4-hydrogen');
  assert.equal(knownPrecise.isLiteTemplateFastPath, false);

  const guidance = buildTemplateGuidancePrompt(tpl);
  assert.ok(guidance.includes('Wartość w cenach sprzed. netto'));
  assert.ok(guidance.includes('netValue'));
  assert.ok(guidance.includes('Odchyl. na VAT'));
  assert.ok(guidance.includes('vatValue'));
  assert.ok(guidance.includes('round2(unitNetPrice * (1 + vatRateDecimal))'));
});

test('validateTableCompleteness accepts dynamic item count when big.js proves vertical sums match printed totals', () => {
  const skeleton: TableSkeleton = {
    documentType: 'INNY',
    documentNumber: 'FS/2026/99',
    issueDate: '2026-12-10',
    currency: 'PLN',
    seller: { name: 'Ogrodnik Ruciak i Wspólnicy Sp.J.', nip: '8722386467', address: '' },
    buyer: { name: 'PESAM', nip: '8720004013', address: '' },
    rawHeaders: ['Lp', 'Kod', 'Nazwa towaru', 'Ilość', 'jm.', 'Cena sprzed. netto', 'Wartość w cenach sprzed. netto', 'Cena sprzed. brutto', 'Wartość w cenach sprzed. brutto', 'Odchyl. na VAT'],
    expectedItemCount: 3, // e.g., Stage 1 miscounted a wrapped line as 3rd row
    lineSkeletons: [],
    hasVatRateColumn: false,
    hasNetColumns: true,
    hasGrossColumns: true,
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
  };

  const docWithTwoRealRows = buildNormalizedDocumentFromRaw({
    documentType: 'INNY',
    documentNumber: 'FS/2026/99',
    seller: skeleton.seller,
    buyer: skeleton.buyer,
    rawHeaders: skeleton.rawHeaders,
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    lineItems: [
      { lineNo: 1, productName: 'Wkręt A', quantity: 10, unit: 'szt.', unitNetPrice: 1.0, netValue: 10.0, unitGrossPrice: 1.23, grossValue: 12.3, vatValue: 2.3 },
      { lineNo: 2, productName: 'Wkręt B', quantity: 5, unit: 'szt.', unitNetPrice: 2.0, netValue: 10.0, unitGrossPrice: 2.46, grossValue: 12.3, vatValue: 2.3 },
    ],
    summary: { totalNet: 20.0, totalVat: 4.6, totalGross: 24.6 },
  });

  const report = verifyDocumentMath(docWithTwoRealRows);
  assert.equal(report.isVerified, true);
  const comp = validateTableCompleteness(skeleton, docWithTwoRealRows, report);
  assert.equal(comp.isComplete, true);
});

test('Ogrodnik Ruciak WZP/1646/2026/D (qty=1 with 61.72 netto / 75.91 brutto / 14.19 VAT) proves 23% VAT and SPÓJNY_MATEMATYCZNIE', () => {
  const rawWzp = {
    documentType: 'INNY',
    documentNumber: 'WZP/1646/2026/D',
    issueDate: '2026-11-24',
    currency: 'PLN',
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    seller: { name: 'Ogrodnik Ruciak i Wspólnicy Sp.J.', nip: '8722386467', address: '' },
    buyer: { name: 'PESAM', nip: '8720004013', address: '' },
    rawHeaders: [
      'Lp',
      'Kod',
      'Nazwa towaru',
      'Ilość',
      'jm.',
      'Cena sprzed. netto',
      'Wartość w cenach sprzed. netto',
      'Cena sprzed. brutto',
      'Wartość w cenach sprzed. brutto',
      'Odchyl. na VAT',
    ],
    lineItems: [
      {
        lineNo: 1,
        codePkwiu: '89038',
        productName: 'WORKI NA ŚMIECI STYROPIAN B',
        quantity: 1,
        unit: 'szt.',
        vatRateLabel: '0%',
        unitNetPrice: 20.78,
        netValue: 20.78,
        unitGrossPrice: 25.56,
        grossValue: 25.56,
        vatValue: 4.78,
      },
      {
        lineNo: 2,
        codePkwiu: '72276',
        productName: 'CHLOREK MAGNEZU 25KG',
        quantity: 1,
        unit: 'szt.',
        vatRateLabel: '0%',
        unitNetPrice: 61.72,
        netValue: 61.72,
        unitGrossPrice: 75.91,
        grossValue: 75.91,
        vatValue: 14.19,
      },
    ],
    summary: {
      totalNet: 82.5,
      totalVat: 18.97,
      totalGross: 101.47,
    },
  };

  const doc = buildNormalizedDocumentFromRaw(rawWzp);
  assert.equal(doc.lineItems[0].vatRateLabel, '23%');
  assert.equal(doc.lineItems[1].vatRateLabel, '23%');

  const report = verifyDocumentMath(doc);
  assert.equal(report.isVerified, true);
  assert.equal(report.documentStatus, 'SPÓJNY_MATEMATYCZNIE');
  assert.equal(report.hasRoundingAnnotation, true);
  assert.equal(report.deltaNet, 0);
  assert.equal(report.deltaVat, 0);
  assert.equal(report.deltaGross, 0);
});

test('shouldReuseContractorMathProfile skips Stage 4 AI call for known contractors unless layout changed', () => {
  const tpl = PRESET_CONTRACTOR_TEMPLATES[0];
  const sameHeaders = tpl.columns
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader);

  // Known contractor + verified -> always skip Stage 4 LLM
  assert.equal(shouldReuseContractorMathProfile(tpl, sameHeaders, true), true);
  // Known contractor + same headers even if invoice has typo -> keep saved formula, do not hallucinate new one
  assert.equal(shouldReuseContractorMathProfile(tpl, sameHeaders, false), true);
  // Unknown contractor -> must run Stage 4 LLM to learn formulas
  assert.equal(shouldReuseContractorMathProfile(null, sameHeaders, true), false);
  // Known contractor but supplier completely changed headers AND math failed -> re-learn formulas
  assert.equal(
    shouldReuseContractorMathProfile(tpl, ['Lp', 'Towar', 'Cena brutto', 'Wartość brutto'], false),
    false
  );
});

test('buildLineAndSummaryResponseSchema emits minimal strict schema with required summary totals for known contractor template', () => {
  const tpl = PRESET_CONTRACTOR_TEMPLATES[0];
  const schema = buildLineAndSummaryResponseSchema(tpl);
  const topProps = schema.properties as Record<string, unknown>;
  assert.equal('mathMode' in topProps, false);
  assert.equal('vatAggregationMode' in topProps, false);

  const lineItemsSchema = topProps.lineItems as { items: { properties: Record<string, unknown>; required: string[] } };
  const lineProps = lineItemsSchema.items.properties;
  assert.equal('unitNetPrice' in lineProps, true);
  assert.equal('netValue' in lineProps, true);
  assert.equal('unitGrossPrice' in lineProps, true);
  assert.equal('grossValue' in lineProps, true);
  assert.equal('vatValue' in lineProps, true);
  // Supplier does not print VAT % or discount columns -> excluded so lite model cannot hallucinate them
  assert.equal('vatRateLabel' in lineProps, false);
  assert.equal('discountPercent' in lineProps, false);
  assert.ok(lineItemsSchema.items.required.includes('vatValue'));
  assert.ok(lineItemsSchema.items.required.includes('grossValue'));

  const summarySchema = topProps.summary as { properties: Record<string, unknown>; required?: string[] };
  assert.ok(Array.isArray(summarySchema.required));
  assert.ok(summarySchema.required.includes('totalNet'));
  assert.ok(summarySchema.required.includes('totalVat'));
  assert.ok(summarySchema.required.includes('totalGross'));

  // Layout blueprint guidance must instruct the weak model on anchors, exact printed headers, and virtual exclusions
  const guidance = buildTemplateGuidancePrompt(tpl);
  assert.ok(guidance.includes('INSTRUKCJA CZYTANIA UKŁADU'));
  assert.ok(guidance.includes('Kolumna 1: Odczytaj z nagłówka na dokumencie "Lp"'));
  assert.ok(guidance.includes('Kolumny WIRTUALNE'));
  assert.ok(guidance.includes('Razem:'));
  assert.ok(guidance.includes('Wart. w cenach sprzed. brutto:'));
});

test('shouldUseMiniTriage skips full Stage 1 lineSkeletons in economical mode when templates exist', () => {
  assert.equal(shouldUseMiniTriage('economical', 1), true);
  assert.equal(shouldUseMiniTriage('economical', 0), false);
  assert.equal(shouldUseMiniTriage('precise', 3), false);
});

test('customMetadataRules from Lupa AI dynamically extend flash-lite responseSchema and prompt guidance', () => {
  const baseTpl = PRESET_CONTRACTOR_TEMPLATES[0];
  const tplWithSignatureRule = {
    ...baseTpl,
    extractionRules: {
      ...baseTpl.extractionRules,
      customMetadataRules: [
        {
          fieldKey: 'hasRecipientSignature',
          label: 'Podpis odbiorcy (Towar odebrał)',
          dataType: 'boolean' as const,
          verbalInstruction: 'Sprawdź pole Towar odebrał w prawym dolnym rogu — true jeśli widoczny jest podpis.',
          regionHint: [780, 620, 920, 960] as [number, number, number, number],
        },
      ],
    },
  };

  const schema = buildLineAndSummaryResponseSchema(tplWithSignatureRule);
  const topProps = schema.properties as Record<string, unknown>;
  assert.ok('customMetadata' in topProps);
  assert.ok((schema.required as string[]).includes('customMetadata'));

  const customSchema = topProps.customMetadata as {
    properties: Record<string, { type: string }>;
    required: string[];
  };
  assert.equal(customSchema.properties.hasRecipientSignature.type, 'BOOLEAN');
  assert.ok(customSchema.required.includes('hasRecipientSignature'));

  const guidance = buildTemplateGuidancePrompt(tplWithSignatureRule);
  assert.ok(guidance.includes('customMetadata.hasRecipientSignature'));
  assert.ok(guidance.includes('[780,620,920,960]'));

  const normalized = buildNormalizedDocumentFromRaw({
    documentType: 'FAKTURA_ZALICZKOWA',
    documentNumber: 'FZ/10/2026',
    seller: { name: 'ABC', nip: '8722386467' },
    buyer: { name: 'PESAM', nip: '8720004013' },
    lineItems: [],
    summary: {},
    customMetadata: { hasRecipientSignature: false },
  });
  assert.equal(normalized.documentType, 'FAKTURA_ZALICZKOWA');
  assert.equal(normalized.customMetadata?.hasRecipientSignature, false);
  assert.equal(sanitizeCustomFieldKey('Podpis odbiorcy (WZP)'), 'podpisOdbiorcyWZP');
});

test('getStageThinkingLevel assigns differentiated reasoning per stage (LOW OCR, MEDIUM repair & first-scan, HIGH blueprint)', () => {
  assert.equal(getStageThinkingLevel('stage1_skeleton', 'economical'), 'LOW');
  assert.equal(getStageThinkingLevel('stage2_table_ocr', 'economical'), 'LOW');
  assert.equal(getStageThinkingLevel('stage2_table_ocr', 'economical', true), 'MEDIUM');
  assert.equal(getStageThinkingLevel('stage2_table_ocr', 'precise'), 'MEDIUM');
  assert.equal(getStageThinkingLevel('stage3_math_repair', 'economical'), 'MEDIUM');
  assert.equal(getStageThinkingLevel('stage4_first_scan_blueprint', 'economical'), 'HIGH');
});

test('vatBuckets schema is flexible for 2/3/4-column VAT tables, discovers rawHeaders & extraFields, and catches zeroed buckets', () => {
  const firstScanSchema = buildLineAndSummaryResponseSchema();
  const firstProps = firstScanSchema.properties as Record<string, unknown>;
  assert.ok('rawHeaders' in firstProps);
  assert.ok((firstScanSchema.required as string[]).includes('rawHeaders'));
  const firstSummary = firstProps.summary as {
    properties: { vatBuckets: { items: { required?: string[] } } };
  };
  assert.deepEqual(firstSummary.properties.vatBuckets.items.required, ['vatRateLabel']);

  const variantDoc = buildNormalizedDocumentFromRaw({
    documentType: 'WZ',
    documentNumber: 'WZT/330/11/2026/DE',
    seller: { name: 'CMB DĘBICA', nip: '8722410651' },
    buyer: { name: 'PESAM', nip: '8720004013' },
    rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'j.m.', 'Cena netto', 'VAT', 'Wartość netto', 'Nr partii'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'PAPA PODKŁADOWA',
        quantity: 7.5,
        unit: 'mkw',
        vatRateLabel: '23%',
        unitNetPrice: 19.39,
        netValue: 145.43,
        extraFields: [{ header: 'Nr partii', value: 'P-2026-11' }],
      },
    ],
    summary: {
      totalNet: 145.43,
      totalVat: 33.45,
      totalGross: 178.88,
      // Simulate a 3-column VAT table (only Stawka + Netto + VAT printed, no Brutto column)
      vatBuckets: [{ vatRateLabel: '23%', netValue: 145.43, vatValue: 33.45 }],
    },
  });
  assert.equal(variantDoc.summary.vatBuckets[0].netTotal, 145.43);
  assert.equal(variantDoc.summary.vatBuckets[0].grossTotal, 178.88);
  assert.equal(variantDoc.lineItems[0].customFields?.['Nr partii'], 'P-2026-11');
  assert.equal(verifyDocumentMath(variantDoc).isVerified, true);

  const skeleton: TableSkeleton = {
    documentType: 'WZ',
    documentNumber: 'WZT/330/11/2026/DE',
    issueDate: '2026-11-06',
    currency: 'PLN',
    seller: { name: 'CMB DĘBICA', nip: '8722410651', address: '' },
    buyer: { name: 'PESAM', nip: '8720004013', address: '' },
    rawHeaders: ['Lp.', 'Nazwa towaru/usługi', 'PKWiU', 'Ilość', 'j.m.', 'Cena netto', 'VAT', 'Wartość netto'],
    expectedItemCount: 1,
    lineSkeletons: [{ lineNo: 1, productName: 'PAPA PODKŁADOWA', unit: 'mkw' }],
    hasVatRateColumn: true,
    hasNetColumns: true,
    hasGrossColumns: false,
    hasSummaryGross: true,
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
  };

  const zeroedBucketDoc = buildNormalizedDocumentFromRaw({
    documentType: 'WZ',
    documentNumber: 'WZT/330/11/2026/DE',
    seller: skeleton.seller,
    buyer: skeleton.buyer,
    lineItems: variantDoc.lineItems,
    summary: {
      totalNet: 145.43,
      totalVat: 33.45,
      totalGross: 178.88,
      vatBuckets: [{ vatRateLabel: '23%', vatTotal: 33.45 }],
    },
  });
  const completeness = validateTableCompleteness(skeleton, zeroedBucketDoc);
  assert.equal(completeness.isComplete, false);
  assert.ok(completeness.missingIssues.some((m) => m.includes('vatBuckets') || m.includes('netTotal/grossTotal')));
});

test('KSeF FA/3063/2026/D: resolves "23% lub 22%", drops phantom gross-only bucket, and preserves GTIN in template + document JSON', () => {
  const ksefHeaders = [
    'Lp.',
    'Nazwa towaru lub usługi',
    'Cena jedn. netto',
    'Ilość',
    'Jedn.',
    'Stawka podatku',
    'Wartość sprzedaży netto',
    'GTIN',
    'PKWiU',
  ];

  // 1) Schema for first scan with GTIN column must require extraFields
  const firstScanSkeleton: TableSkeleton = {
    documentType: 'FAKTURA_VAT',
    documentNumber: 'FA/3063/2026/D',
    issueDate: '2026-11-24',
    currency: 'PLN',
    seller: { name: 'Ogrodnik Ruciak i Wspólnicy Sp.J.', nip: '8722386467', address: 'Dębica' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    rawHeaders: ksefHeaders,
    expectedItemCount: 4,
    lineSkeletons: [{ lineNo: 1, productName: 'TAŚMA TYNKARSKA', unit: 'szt.' }],
    hasVatRateColumn: true,
    hasNetColumns: true,
    hasGrossColumns: false,
    hasSummaryGross: true,
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
  };
  const firstScanSchema = buildLineAndSummaryResponseSchema(null, firstScanSkeleton);
  const firstLineItemsSchema = (
    firstScanSchema.properties as { lineItems: { items: { required: string[] } } }
  ).lineItems.items;
  assert.ok(firstLineItemsSchema.required.includes('extraFields'));

  // 2) Normalize raw AI output containing KSeF "23% lub 22%" + bogus gross-only bucket + GTIN both via extraFields and via misplaced codePkwiu
  const normalized = buildNormalizedDocumentFromRaw({
    documentType: 'FAKTURA_VAT',
    documentNumber: 'FA/3063/2026/D',
    issueDate: '2026-11-24',
    currency: 'PLN',
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    seller: { name: 'Ogrodnik Ruciak i Wspólnicy Sp.J.', nip: '8722386467', address: 'Dębica' },
    buyer: { name: '"PESAM" SP. Z O. O. SP. KOMANDYTOWA', nip: '8720004013', address: 'Dębica' },
    rawHeaders: ksefHeaders,
    lineItems: [
      {
        lineNo: 1,
        productName: 'TAŚMA TYNKARSKA POMARAŃCZOWA 48x50',
        quantity: 2,
        unit: 'szt.',
        vatRateLabel: '23%',
        unitNetPrice: 12.6,
        netValue: 25.2,
        extraFields: [{ header: 'GTIN', value: '5903418304638' }],
      },
      {
        lineNo: 2,
        productName: 'RĘKAWICE OCIEPLANE POMARAŃCZOWE R10',
        quantity: 6,
        unit: 'par',
        vatRateLabel: '23%',
        unitNetPrice: 3.17,
        netValue: 19.02,
        // Even if a weaker model put 13-digit GTIN into codePkwiu, it gets deterministically relocated into customFields.GTIN
        codePkwiu: '4260051751146',
      },
      {
        lineNo: 3,
        productName: 'SZCZOTKA ULICÓWKA 30cm',
        quantity: 1,
        unit: 'szt.',
        vatRateLabel: '23%',
        unitNetPrice: 12.19,
        netValue: 12.19,
        extraFields: [{ header: 'GTIN', value: '5906775150344' }],
      },
      {
        lineNo: 4,
        productName: 'PŁYN DO SPRYSKIWACZY ZIMOWY 5L',
        quantity: 2,
        unit: 'szt.',
        vatRateLabel: '23%',
        unitNetPrice: 16.945,
        netValue: 33.89,
        extraFields: [{ header: 'GTIN', value: '2000000035758' }],
      },
    ],
    summary: {
      totalNet: 90.3,
      totalVat: 20.77,
      totalGross: 111.07,
      vatBuckets: [
        { vatRateLabel: '23% lub 22%', netTotal: 90.3, vatTotal: 20.77, grossTotal: 111.07 },
        // Stray KSeF "Kwota należności ogółem" accidentally emitted as a second gross-only bucket
        { vatRateLabel: '23% lub 22%', grossTotal: 111.07 },
      ],
    },
  });

  // Phantom bucket must be dropped and real bucket resolved to 23% (0.23)
  assert.equal(normalized.summary.vatBuckets.length, 1);
  assert.equal(normalized.summary.vatBuckets[0].vatRateLabel, '23%');
  assert.equal(normalized.summary.vatBuckets[0].vatRateDecimal, 0.23);

  // Relocated GTIN must be in customFields.GTIN and NOT polluting codePkwiu
  assert.equal(normalized.lineItems[0].customFields?.GTIN, '5903418304638');
  assert.equal(normalized.lineItems[1].customFields?.GTIN, '4260051751146');
  assert.equal(normalized.lineItems[1].codePkwiu, '');

  // Full math audit MUST pass 100%
  const report = verifyDocumentMath(normalized);
  assert.equal(report.isVerified, true);
  assert.equal(report.documentStatus, 'SPÓJNY_MATEMATYCZNIE');

  // Synthesize contractor template -> GTIN is PRINTED 'custom', PKWiU is PRINTED 'codePkwiu' (no collision!)
  const template = synthesizeContractorTemplate(normalized, null, report);
  const gtinCol = template.columns.find((c) => c.sourceHeader === 'GTIN');
  const pkwiuCol = template.columns.find((c) => c.sourceHeader === 'PKWiU');
  assert.equal(gtinCol?.canonicalField, 'custom');
  assert.equal(gtinCol?.columnSource, 'PRINTED');
  assert.equal(pkwiuCol?.canonicalField, 'codePkwiu');

  // Template guidance prompt must instruct Flash to put GTIN into extraFields (not nonexistent 'custom' field)
  const guidance = buildTemplateGuidancePrompt(template);
  assert.ok(guidance.includes('extraFields'));
  assert.ok(guidance.includes('"header": "GTIN"'));

  // Subsequent scan schema with this template must require extraFields
  const tplSchema = buildLineAndSummaryResponseSchema(template);
  const tplLineRequired = (
    tplSchema.properties as { lineItems: { items: { required: string[] } } }
  ).lineItems.items.required;
  assert.ok(tplLineRequired.includes('extraFields'));

  // Final Incoming Document JSON must contain GTIN for every row under zWydruku
  const incomingRecord = buildIncomingDocumentRecord({
    document: normalized,
    mathReport: report,
    template,
    routingPath: 'FIRST_SCAN_HEAVY',
    modelStrategy: 'economical',
    routerDiagnostics: {
      nipMatched: false,
      matchedNip: null,
      supplierSource: 'UNMATCHED',
      docTypeStatus: 'MATCHED',
      headerFingerprintMatched: false,
    },
  });
  assert.equal(incomingRecord.tabelaPozycji[0].zWydruku.GTIN, '5903418304638');
  assert.equal(incomingRecord.tabelaPozycji[1].zWydruku.GTIN, '4260051751146');
  assert.equal(incomingRecord.tabelaPozycji[2].zWydruku.GTIN, '5906775150344');
  assert.equal(incomingRecord.tabelaPozycji[3].zWydruku.GTIN, '2000000035758');
  assert.equal(incomingRecord.audytMatematyczny.status, 'SPÓJNY_MATEMATYCZNIE');
});

test('Resilience against unusual Polish WZ formats: quantity-only, net-only, gratis 0.00 line, uniform summary VAT, and post-discount price', () => {
  // Case 1: Pure quantity-only WZ mistakenly tagged NETTO_DRIVEN -> auto-detects QUANTITY_ONLY and passes 100%
  const qtyOnlyWz = buildNormalizedDocumentFromRaw({
    documentType: 'WZ',
    documentNumber: 'WZ/ILO/2026/1',
    mathMode: 'NETTO_DRIVEN',
    seller: { name: 'Betoniarnia X', nip: '1112223344' },
    buyer: { name: 'PESAM', nip: '8720004013' },
    rawHeaders: ['Lp.', 'Towar', 'Ilość', 'J.m.', 'Nr rejestracyjny'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'BETON C20/25',
        quantity: 9.5,
        unit: 'm3',
        extraFields: [{ header: 'Nr rejestracyjny', value: 'RDE 12345' }],
      },
    ],
    summary: {},
  });
  assert.equal(qtyOnlyWz.mathMode, 'QUANTITY_ONLY');
  assert.equal(verifyDocumentMath(qtyOnlyWz).isVerified, true);

  // Case 2: Net-only WZ (no VAT, no Gross on paper) + gratis 0.00 pallet line
  const netOnlySkeleton: TableSkeleton = {
    documentType: 'WZ',
    documentNumber: 'WZ/NET/2026/2',
    issueDate: '2026-12-01',
    currency: 'PLN',
    seller: { name: 'Hurtownia Stali', nip: '5556667788', address: '' },
    buyer: { name: 'PESAM', nip: '8720004013', address: '' },
    rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'j.m.', 'Cena netto', 'Wartość netto'],
    expectedItemCount: 2,
    lineSkeletons: [
      { lineNo: 1, productName: 'PRĘT ŻEBROWANY FI12', unit: 'kg' },
      { lineNo: 2, productName: 'PALETA ZWROTNA GRATIS', unit: 'szt' },
    ],
    hasVatRateColumn: false,
    hasNetColumns: true,
    hasGrossColumns: false,
    hasSummaryGross: false,
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'EXEMPT',
  };
  const netOnlySchema = buildLineAndSummaryResponseSchema(null, netOnlySkeleton);
  const netOnlySummaryReq = (netOnlySchema.properties as { summary: { required?: string[] } })
    .summary.required ?? [];
  assert.ok(netOnlySummaryReq.includes('totalNet'));
  assert.equal(netOnlySummaryReq.includes('totalGross'), false);
  assert.equal(netOnlySummaryReq.includes('totalVat'), false);

  const netOnlyWz = buildNormalizedDocumentFromRaw({
    documentType: 'WZ',
    documentNumber: 'WZ/NET/2026/2',
    seller: netOnlySkeleton.seller,
    buyer: netOnlySkeleton.buyer,
    rawHeaders: netOnlySkeleton.rawHeaders,
    lineItems: [
      { lineNo: 1, productName: 'PRĘT ŻEBROWANY FI12', quantity: 500, unit: 'kg', unitNetPrice: 3.2, netValue: 1600.0 },
      { lineNo: 2, productName: 'PALETA ZWROTNA GRATIS', quantity: 2, unit: 'szt', unitNetPrice: 0, netValue: 0 },
    ],
    summary: { totalNet: 1600.0 },
  });
  const netOnlyReport = verifyDocumentMath(netOnlyWz);
  assert.equal(netOnlyReport.isVerified, true);
  assert.equal(validateTableCompleteness(netOnlySkeleton, netOnlyWz, netOnlyReport).isComplete, true);

  // Case 3: Net-table WZ without per-row VAT% column, uniform 23% VAT in summary
  const uniformSummaryVatWz = buildNormalizedDocumentFromRaw({
    documentType: 'WZ',
    documentNumber: 'WZ/UNIF/2026/3',
    seller: { name: 'Skład Budowlany Y', nip: '9998887766' },
    buyer: { name: 'PESAM', nip: '8720004013' },
    rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'j.m.', 'Cena netto', 'Wartość netto'],
    lineItems: [
      { lineNo: 1, productName: 'CEMENT 25KG', quantity: 10, unit: 'szt', unitNetPrice: 20.0, netValue: 200.0 },
    ],
    summary: { totalNet: 200.0, totalVat: 46.0, totalGross: 246.0 },
  });
  assert.equal(uniformSummaryVatWz.lineItems[0].vatRateLabel, '23%');
  assert.equal(verifyDocumentMath(uniformSummaryVatWz).isVerified, true);

  // Case 4: Hardware-store WZ printing post-discount unitNetPrice alongside informational Rabat % (must NOT double-discount)
  const postDiscountWz = buildNormalizedDocumentFromRaw({
    documentType: 'WZ',
    documentNumber: 'WZ/PSB/2026/4',
    seller: { name: 'PSB Hurtownia', nip: '4443332211' },
    buyer: { name: 'PESAM', nip: '8720004013' },
    rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'j.m.', 'Cena cennikowa', 'Rabat %', 'Cena po rabacie', 'VAT', 'Wartość netto'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'KLEJ DO PŁYTEK C2TE 25KG',
        quantity: 4,
        unit: 'szt',
        vatRateLabel: 'PTU A 23%',
        unitNetPrice: 34.0, // Already post-discount (40.00 - 15% = 34.00)
        discountPercent: 15, // Informational Rabat % printed next to post-discount price
        netValue: 136.0, // 4 * 34.00 = 136.00
        extraFields: [{ header: 'Cena cennikowa', value: '40.00' }],
      },
    ],
    summary: { totalNet: 136.0, totalVat: 31.28, totalGross: 167.28 },
  });
  assert.equal(postDiscountWz.lineItems[0].discountPercent, undefined);
  assert.equal(postDiscountWz.lineItems[0].customFields?.['Rabat % (info)'], '15%');
  assert.equal(postDiscountWz.lineItems[0].vatRateLabel, '23%');
  assert.equal(verifyDocumentMath(postDiscountWz).isVerified, true);
});

test('buildLineAndSummaryResponseSchema orders line item properties strictly left-to-right matching printed template columns', () => {
  const customOrderTemplate = {
    ...PRESET_CONTRACTOR_TEMPLATES[0],
    columns: [
      { sourceHeader: 'Lp.', canonicalField: 'lineNo' as const, dataType: 'integer' as const, required: true, verbalRule: '' },
      { sourceHeader: 'Kod', canonicalField: 'codePkwiu' as const, dataType: 'string' as const, required: false, verbalRule: '' },
      { sourceHeader: 'Nazwa', canonicalField: 'productName' as const, dataType: 'string' as const, required: true, verbalRule: '' },
      { sourceHeader: 'VAT', canonicalField: 'vatRate' as const, dataType: 'string' as const, required: true, verbalRule: '' },
      { sourceHeader: 'Wartość brutto', canonicalField: 'grossValue' as const, dataType: 'currency' as const, required: true, verbalRule: '' },
      { sourceHeader: 'Ilość', canonicalField: 'quantity' as const, dataType: 'decimal' as const, required: true, verbalRule: '' },
      { sourceHeader: 'j.m.', canonicalField: 'unit' as const, dataType: 'string' as const, required: true, verbalRule: '' },
      { sourceHeader: 'Cena netto', canonicalField: 'unitNetPrice' as const, dataType: 'currency' as const, required: true, verbalRule: '' },
      { sourceHeader: 'Wartość netto', canonicalField: 'netValue' as const, dataType: 'currency' as const, required: true, verbalRule: '' },
      { sourceHeader: 'Marża (fx)', canonicalField: 'custom' as const, dataType: 'currency' as const, required: false, verbalRule: '', columnSource: 'VIRTUAL' as const },
    ],
  };

  const schema = buildLineAndSummaryResponseSchema(customOrderTemplate) as unknown as {
    properties: {
      lineItems: {
        items: {
          properties: Record<string, unknown>;
        };
      };
    };
  };

  const keys = Object.keys(schema.properties.lineItems.items.properties);
  assert.deepEqual(keys, [
    'lineNo',
    'codePkwiu',
    'productName',
    'vatRateLabel',
    'grossValue',
    'quantity',
    'unit',
    'unitNetPrice',
    'netValue',
    'bbox',
  ]);
});

test('resolveEffectiveDriftFromVerifiedHeaders prevents duplicate v2 DRAFT when Stage 1 hallucinated drift', () => {
  const existing = {
    ...PRESET_CONTRACTOR_TEMPLATES[0],
    columns: [
      { sourceHeader: 'Lp.', canonicalField: 'lineNo' as const, dataType: 'integer' as const, required: true, verbalRule: '' },
      { sourceHeader: 'Nazwa', canonicalField: 'productName' as const, dataType: 'string' as const, required: true, verbalRule: '' },
      { sourceHeader: 'Ilość', canonicalField: 'quantity' as const, dataType: 'decimal' as const, required: true, verbalRule: '' },
      { sourceHeader: 'Wartość netto', canonicalField: 'netValue' as const, dataType: 'currency' as const, required: true, verbalRule: '' },
    ],
  };

  // False alarm from Stage 1 Flash-Lite: gemini-4-hydrogen confirmed identical headers
  assert.equal(
    resolveEffectiveDriftFromVerifiedHeaders(existing, ['Lp.', 'Nazwa', 'Ilość', 'Wartość netto']),
    false
  );

  // Real drift: gemini-4-hydrogen confirmed an extra "Rabat %" column
  assert.equal(
    resolveEffectiveDriftFromVerifiedHeaders(existing, ['Lp.', 'Nazwa', 'Ilość', 'Rabat %', 'Wartość netto']),
    true
  );

  // No drifted template at all
  assert.equal(
    resolveEffectiveDriftFromVerifiedHeaders(null, ['Lp.', 'Nazwa']),
    false
  );
});






