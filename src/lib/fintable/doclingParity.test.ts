import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTemplateGuidancePrompt,
  countExpectedItemRows,
  deriveRequiredFieldsFromDoclingHeaders,
  normalizeDoclingDocument,
  validateDoclingTableCompleteness,
  validateMappedDoclingPayload,
} from './doclingNormalization';
import { detectDocumentShortage } from './documentEnrichmentJs';
import { buildIncomingDocumentRecord } from './incomingDocumentBuilder';
import {
  checkHeaderFingerprint,
  computeHeaderFingerprint,
  routeIncomingDocument,
} from './incomingRouter';
import { verifyDocumentMath } from './mathEngine';
import {
  approveTemplateVersion,
  synthesizeContractorTemplate,
} from './templateSynthesizer';
import type { ContractorTemplate } from './types';

function makeFvTemplate(): ContractorTemplate {
  const headers = ['Lp.', 'Nazwa towaru/usługi', 'Ilość', 'j.m.', 'Cena netto', 'VAT', 'Wartość netto'];
  return {
    id: 'tpl_8722410651_FAKTURA_VAT',
    contractorNip: '8722410651',
    contractorName: 'CMB DĘBICA',
    documentType: 'FAKTURA_VAT',
    templateName: 'CMB Dębica FV',
    verbalDescription: 'Faktura VAT CMB Dębica',
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    columns: headers.map((h) => ({
      sourceHeader: h,
      canonicalField:
        h === 'Lp.'
          ? 'lineNo'
          : h === 'Nazwa towaru/usługi'
            ? 'productName'
            : h === 'Ilość'
              ? 'quantity'
              : h === 'j.m.'
                ? 'unit'
                : h === 'Cena netto'
                  ? 'unitNetPrice'
                  : h === 'VAT'
                    ? 'vatRate'
                    : 'netValue',
      dataType: h === 'Lp.' ? 'integer' : h === 'Ilość' ? 'decimal' : 'string',
      required: true,
      verbalRule: h,
      columnSource: 'PRINTED',
    })),
    extractionRules: {
      headerKeywords: headers,
      unitMultipliers: { szt: 1 },
      priceBasisPerUnit: 'PER_STATED_UNIT',
      discountHandling: 'NONE',
      currencyDefault: 'PLN',
      summaryKeywords: ['Suma'],
      versioning: {
        schemaVersion: 1,
        lifecycleStatus: 'ACTIVE',
        approvedByHuman: true,
        verifiedDocumentCount: 3,
        headerFingerprint: computeHeaderFingerprint(headers),
        documentSignature: {
          documentType: 'FAKTURA_VAT',
          titlePatterns: ['FAKTURA VAT'],
          numberPrefixes: ['FV'],
          booleanFeatures: {
            hasVatRateColumn: true,
            hasGrossColumns: false,
            hasVatSummaryTable: true,
          },
        },
      },
    },
    sampleCount: 3,
  };
}

test('Document AI parity 1: extraFields Brak and GTIN flow into zWydruku and trigger detectDocumentShortage', () => {
  const doc = normalizeDoclingDocument(
    {
      documentType: 'WZ',
      documentNumber: 'WZP/123/2026',
      issueDate: '2026-12-20',
      currency: 'PLN',
      seller: { name: 'Ogrodnik Sp. J.', nip: '8722386467', address: 'Dębica' },
      buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
      rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'j.m.', 'Cena netto', 'VAT', 'Wartość netto', 'Brak', 'GTIN'],
      extraMetadata: [{ fieldKey: 'numerMagazynu', value: 'MAG-1' }],
      lineItems: [
        {
          lineNo: 1,
          productName: 'Pianka montażowa',
          quantity: 10,
          unit: 'szt.',
          vatRateLabel: '23%',
          unitNetPrice: 20,
          netValue: 200,
          extraFields: [
            { header: 'Brak', value: '3' },
            { header: 'GTIN', value: '05901234567890' },
          ],
        },
      ],
      summary: { totalNet: 200, totalVat: 46, totalGross: 246, vatBuckets: [] },
    },
    'WZP_123.pdf',
    null,
    { ocrEngineUsed: 'google-document-ai-layout' }
  );

  assert.equal(doc.lineItems[0].customFields?.['Brak'], 3);
  assert.equal(doc.lineItems[0].customFields?.['GTIN'], '05901234567890');
  assert.equal(doc.customMetadata?.numerMagazynu, 'MAG-1');

  const mathReport = verifyDocumentMath(doc, null);
  const template = synthesizeContractorTemplate(doc, null, mathReport);
  const record = buildIncomingDocumentRecord({
    document: doc,
    mathReport,
    template,
    routingPath: 'FIRST_SCAN_HEAVY',
    modelStrategy: 'Document AI',
    routerDiagnostics: {
      nipMatched: false,
      matchedNip: null,
      supplierSource: 'UNMATCHED',
      docTypeStatus: 'MATCHED',
      headerFingerprintMatched: false,
    },
  });

  assert.equal(record.tabelaPozycji[0].zWydruku['Brak'], 3);
  assert.equal(record.tabelaPozycji[0].zWydruku['GTIN'], '05901234567890');
  const shortage = detectDocumentShortage(record);
  assert.equal(shortage.hasShortage, true);
  assert.equal(shortage.shortageQty, 3);
});

test('Document AI parity 2: prompt has no WYMUSZONY lock and AI contextual documentType overrides mismatched template', () => {
  const fvTemplate = makeFvTemplate();
  const promptText = buildTemplateGuidancePrompt(fvTemplate);
  assert.equal(promptText.includes('WYMUSZONY'), false);
  assert.ok(promptText.includes('ZWERYFIKUJ Z KONTEKSTU'));

  const parsedHeaders = ['Lp.', 'Nazwa towaru/usługi', 'PKWiU', 'Ilość', 'j.m.', 'Cena netto', 'Wartość netto'];
  const doc = normalizeDoclingDocument(
    {
      documentType: 'PROFORMA',
      documentNumber: 'PF/55/2026',
      issueDate: '2026-12-20',
      currency: 'PLN',
      seller: { name: 'CMB DĘBICA', nip: '8722410651' },
      buyer: { name: 'PESAM', nip: '8720004013' },
      lineItems: [
        {
          lineNo: 1,
          productName: 'Cement',
          quantity: 1,
          unit: 't',
          vatRateLabel: '23%',
          unitNetPrice: 500,
          netValue: 500,
        },
      ],
      summary: { totalNet: 500, totalVat: 115, totalGross: 615, vatBuckets: [] },
    },
    'pf_55.pdf',
    fvTemplate,
    { parsedHeaders, ocrEngineUsed: 'google-document-ai-layout' }
  );

  assert.equal(doc.documentType, 'PROFORMA');
  assert.deepEqual(doc.rawHeaders, parsedHeaders);
});

test('Document AI parity 3: NEEDS_CONFIRMATION site guard sets budowaDoPotwierdzenia without assigning site or auto-signing', () => {
  const doc = normalizeDoclingDocument(
    {
      documentType: 'WZ',
      documentNumber: 'WZT/99/2026',
      issueDate: '2026-12-20',
      currency: 'PLN',
      seller: { name: 'CMB DĘBICA', nip: '8722410651' },
      buyer: { name: 'PESAM', nip: '8720004013' },
      lineItems: [
        {
          lineNo: 1,
          productName: 'Papa',
          quantity: 2,
          unit: 'mkw',
          vatRateLabel: '23%',
          unitNetPrice: 50,
          netValue: 100,
        },
      ],
      summary: { totalNet: 100, totalVat: 23, totalGross: 123, vatBuckets: [] },
    },
    'wzt_99.pdf',
    null
  );
  doc.siteMatch = {
    rawText: 'Kielce',
    sourceLabel: 'Opis',
    matchedSiteId: 'site_kielce',
    matchedSiteName: 'Kielce przychodnia',
    matchedVia: 'EMBEDDING',
    similarityScore: 0.68,
    status: 'NEEDS_CONFIRMATION',
  };

  const mathReport = verifyDocumentMath(doc, null);
  const template = synthesizeContractorTemplate(doc, null, mathReport);
  const record = buildIncomingDocumentRecord({
    document: doc,
    mathReport,
    template,
    routingPath: 'FIRST_SCAN_HEAVY',
    modelStrategy: 'Document AI',
    routerDiagnostics: {
      nipMatched: false,
      matchedNip: null,
      supplierSource: 'UNMATCHED',
      docTypeStatus: 'MATCHED',
      headerFingerprintMatched: false,
    },
    uploadedBy: { id: 'u1', name: 'Jan', role: 'KIEROWNIK' },
    assignedSite: null,
  });

  assert.equal(record.polaDodatkowe.budowaDoPotwierdzenia, true);
  assert.equal(record.polaDodatkowe.przypisanaBudowa, undefined);
  assert.notEqual(record.obiegPodpisow?.status, 'PODPISANY_AUTOMATYCZNIE');
});

test('Document AI parity 4: added column (Rabat %) triggers drift and creates template v2 DRAFT', () => {
  const v1Template = makeFvTemplate();
  const v1Headers = v1Template.columns.filter((c) => c.columnSource !== 'VIRTUAL').map((c) => c.sourceHeader);
  const incomingHeaders = ['Lp.', 'Nazwa towaru/usługi', 'Ilość', 'j.m.', 'Cena netto', 'Rabat %', 'VAT', 'Wartość netto'];

  assert.equal(checkHeaderFingerprint(incomingHeaders, v1Headers).matches, false);

  const doc = normalizeDoclingDocument(
    {
      documentType: 'FAKTURA_VAT',
      documentNumber: 'FV/200/2026',
      issueDate: '2026-12-20',
      currency: 'PLN',
      seller: { name: 'CMB DĘBICA', nip: '8722410651' },
      buyer: { name: 'PESAM', nip: '8720004013' },
      rawHeaders: incomingHeaders,
      lineItems: [
        {
          lineNo: 1,
          productName: 'Bloczki',
          quantity: 10,
          unit: 'szt.',
          vatRateLabel: '23%',
          unitNetPrice: 10,
          discountPercent: 10,
          netValue: 90,
        },
      ],
      summary: { totalNet: 90, totalVat: 20.7, totalGross: 110.7, vatBuckets: [] },
    },
    'fv_200.pdf',
    null,
    { parsedHeaders: incomingHeaders }
  );

  const mathReport = verifyDocumentMath(doc, null);
  const v2Template = synthesizeContractorTemplate(doc, v1Template, mathReport, {
    isNewVersionFromDrift: true,
    rawTitleHeader: 'FAKTURA VAT',
  });

  assert.equal(v2Template.extractionRules.versioning?.schemaVersion, 2);
  assert.equal(v2Template.extractionRules.versioning?.lifecycleStatus, 'DRAFT');
});

test('Document AI parity 5: merged 6-col Layout Parser + split 8-col AI proposedColumns produce clean 8-col template matching both 6-col and 8-col FAST_PATH', () => {
  const mergedParsedHeaders = [
    'Lp. Nazwa towaru/usługi',
    'Kod CN/ PKWiU',
    'Ilość j.m.',
    'Cena netto',
    'VAT',
    'Wartość netto',
  ];
  const splitAiCols = [
    { sourceHeader: 'Lp.', canonicalField: 'lineNo', dataType: 'integer', required: true, verbalRule: 'Lp.', columnSource: 'PRINTED' },
    { sourceHeader: 'Nazwa towaru/usługi', canonicalField: 'productName', dataType: 'string', required: true, verbalRule: 'Nazwa', columnSource: 'PRINTED' },
    { sourceHeader: 'Kod CN/ PKWiU', canonicalField: 'codePkwiu', dataType: 'string', required: false, verbalRule: 'Kod', columnSource: 'PRINTED' },
    { sourceHeader: 'Ilość', canonicalField: 'quantity', dataType: 'decimal', required: true, verbalRule: 'Ilość', columnSource: 'PRINTED' },
    { sourceHeader: 'j.m.', canonicalField: 'unit', dataType: 'string', required: true, verbalRule: 'j.m.', columnSource: 'PRINTED' },
    { sourceHeader: 'Cena netto', canonicalField: 'unitNetPrice', dataType: 'currency', required: true, verbalRule: 'Cena netto', columnSource: 'PRINTED' },
    { sourceHeader: 'VAT', canonicalField: 'vatRate', dataType: 'percent', required: true, verbalRule: 'VAT', columnSource: 'PRINTED' },
    { sourceHeader: 'Wartość netto', canonicalField: 'netValue', dataType: 'currency', required: true, verbalRule: 'Wartość netto', columnSource: 'PRINTED' },
  ];

  const doc = normalizeDoclingDocument(
    {
      documentType: 'FAKTURA_VAT',
      documentNumber: 'FA/350/11/2026/DE',
      issueDate: '2026-11-17',
      currency: 'PLN',
      seller: { name: 'CMB DĘBICA SP. Z O.O.', nip: '8722410651' },
      buyer: { name: 'PESAM', nip: '8720004013' },
      rawHeaders: splitAiCols.map((c) => c.sourceHeader),
      proposedColumns: splitAiCols,
      lineItems: [
        {
          lineNo: 1,
          productName: 'PAPA PODKŁADOWA NEXLER PYE G40',
          quantity: 22.5,
          unit: 'mkw',
          vatRateLabel: '23%',
          unitNetPrice: 15.51,
          netValue: 348.98,
        },
      ],
      summary: {
        totalNet: 348.98,
        totalVat: 80.27,
        totalGross: 429.25,
        vatBuckets: [
          { vatRateLabel: '23%', netTotal: 348.98, vatTotal: 80.27, grossTotal: 429.25 },
        ],
      },
    },
    'FA_350_11_2026_DE_Wzór_standard.PDF',
    null,
    { parsedHeaders: mergedParsedHeaders }
  );

  assert.equal(doc.rawHeaders.length, 8);
  const mathReport = verifyDocumentMath(doc, null);
  const draftTemplate = synthesizeContractorTemplate(doc, null, mathReport, {
    rawTitleHeader: 'Faktura VAT',
  });
  const printedCols = draftTemplate.columns.filter((c) => c.columnSource !== 'VIRTUAL');
  assert.equal(printedCols.length, 8);

  const { approved } = approveTemplateVersion(draftTemplate, []);

  // Future Document AI scan with 6 merged headers
  const routeDocAi = routeIncomingDocument({
    sellerNip: '8722410651',
    buyerNip: '8720004013',
    rawHeaderLine: 'Faktura VAT',
    documentNumber: 'FA/351/11/2026/DE',
    rawHeaders: mergedParsedHeaders,
    knownTemplates: [approved],
  });
  assert.equal(routeDocAi.allowFastPath, true);
  assert.equal(routeDocAi.matchedTemplate?.id, approved.id);

  // Future Standard scan with 8 split headers
  const routeStandard = routeIncomingDocument({
    sellerNip: '8722410651',
    buyerNip: '8720004013',
    rawHeaderLine: 'Faktura VAT',
    documentNumber: 'FA/352/11/2026/DE',
    rawHeaders: splitAiCols.map((c) => c.sourceHeader),
    knownTemplates: [approved],
  });
  assert.equal(routeStandard.allowFastPath, true);
  assert.equal(routeStandard.matchedTemplate?.id, approved.id);
});

test('Document AI parity 6: QUANTITY_ONLY reservation (INNY) without prices passes validation and math audit', () => {
  const payload = {
    isContractOrProtocol: false,
    documentType: 'INNY',
    documentNumber: 'REZ/44/2026',
    issueDate: '2026-12-29',
    currency: 'PLN',
    mathMode: 'QUANTITY_ONLY',
    seller: { name: 'Hurtownia Budowlana', nip: '8721112233' },
    buyer: { name: 'PESAM', nip: '8720004013' },
    rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'j.m.'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Styropian EPS 100',
        quantity: 40,
        unit: 'op.',
      },
    ],
    summary: { vatBuckets: [] },
  };

  assert.equal(
    validateMappedDoclingPayload(payload, { hasItemsTable: true, hasMonetaryTotals: false }).valid,
    true
  );

  const doc = normalizeDoclingDocument(payload, 'rez_44.pdf', null, {
    ocrEngineUsed: 'google-document-ai-layout',
  });
  assert.equal(doc.documentType, 'INNY');
  assert.equal(doc.mathMode, 'QUANTITY_ONLY');
  const report = verifyDocumentMath(doc, null);
  assert.equal(report.isVerified, true);
});

test('Document AI parity 7: validateMappedDoclingPayload rejects empty/zero shells except contracts', () => {
  // 0 items when table exists -> invalid
  assert.equal(
    validateMappedDoclingPayload(
      { isContractOrProtocol: false, lineItems: [], summary: { vatBuckets: [] } },
      { hasItemsTable: true, hasMonetaryTotals: true }
    ).valid,
    false
  );

  // 0 items for contract/protocol -> valid (goes to ContextDocumentSpecialist)
  assert.equal(
    validateMappedDoclingPayload(
      { isContractOrProtocol: true, lineItems: [], summary: { vatBuckets: [] } },
      { hasItemsTable: true, hasMonetaryTotals: true }
    ).valid,
    true
  );

  // Non-empty lineItems but all zero/missing amounts when monetary totals exist -> invalid
  assert.equal(
    validateMappedDoclingPayload(
      {
        isContractOrProtocol: false,
        mathMode: 'NETTO_DRIVEN',
        lineItems: [{ lineNo: 1, productName: 'Papa', quantity: 22.5, unit: 'mkw' }],
        summary: { totalNet: 0, totalGross: 0, vatBuckets: [] },
      },
      { hasItemsTable: true, hasMonetaryTotals: true }
    ).valid,
    false
  );

  // Valid non-zero amount -> valid
  assert.equal(
    validateMappedDoclingPayload(
      {
        isContractOrProtocol: false,
        mathMode: 'NETTO_DRIVEN',
        lineItems: [{ lineNo: 1, productName: 'Papa', quantity: 22.5, unit: 'mkw', netValue: 348.98 }],
        summary: { totalNet: 348.98, totalGross: 429.25, vatBuckets: [] },
      },
      { hasItemsTable: true, hasMonetaryTotals: true }
    ).valid,
    true
  );
});

test('Document AI parity 8: validateDoclingTableCompleteness catches missing net/gross/totalGross/Brak on Ogrodnik WZP/1614/2026/D', () => {
  const headers = [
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
    'Brak',
  ];
  const incompleteDoc = normalizeDoclingDocument(
    {
      documentType: 'WZ',
      documentNumber: 'WZP/1614/2026/D',
      issueDate: '2026-11-16',
      currency: 'PLN',
      mathMode: 'NETTO_DRIVEN',
      seller: { name: 'Ogrodnik Ruciak i Wspólnicy Sp.J.', nip: '8722386467' },
      buyer: { name: 'PESAM', nip: '8720004013' },
      rawHeaders: headers,
      lineItems: [
        {
          lineNo: 1,
          productName: 'CZYŚCIK DO PIANY PU SILPAC 5',
          quantity: 1,
          unit: 'szt.',
          unitNetPrice: 19.24,
          vatValue: 4.42,
        },
      ],
      summary: { totalNet: 19.24, totalVat: 4.42, vatBuckets: [] },
    },
    'WZP_1614.png',
    null,
    { parsedHeaders: headers }
  );

  const badReport = validateDoclingTableCompleteness(incompleteDoc, {
    primaryTableHeaders: headers,
    primaryTableRows: [['1', '86888', 'CZYŚCIK', '1,000', 'szt.', '19,24', '19,24', '23,66', '23,66', '4,42', '1,00']],
    markdown: 'Wart. w cenach sprzed. brutto: 23,66',
  });
  assert.equal(badReport.isComplete, false);
  assert.ok(badReport.missingIssues.some((i) => i.includes('netValue')));
  assert.ok(badReport.missingIssues.some((i) => i.includes('unitGrossPrice')));
  assert.ok(badReport.missingIssues.some((i) => i.includes('grossValue')));
  assert.ok(badReport.missingIssues.some((i) => i.includes('totalGross')));
  assert.ok(badReport.missingIssues.some((i) => i.includes('Brak')));

  const completeDoc = normalizeDoclingDocument(
    {
      documentType: 'WZ',
      documentNumber: 'WZP/1614/2026/D',
      issueDate: '2026-11-16',
      currency: 'PLN',
      mathMode: 'NETTO_DRIVEN',
      seller: { name: 'Ogrodnik Ruciak i Wspólnicy Sp.J.', nip: '8722386467' },
      buyer: { name: 'PESAM', nip: '8720004013' },
      rawHeaders: headers,
      lineItems: [
        {
          lineNo: 1,
          productName: 'CZYŚCIK DO PIANY PU SILPAC 5',
          quantity: 1,
          unit: 'szt.',
          unitNetPrice: 19.24,
          netValue: 19.24,
          unitGrossPrice: 23.66,
          grossValue: 23.66,
          vatValue: 4.42,
          extraFields: [{ header: 'Brak', value: '1,00' }],
        },
      ],
      summary: { totalNet: 19.24, totalVat: 4.42, totalGross: 23.66, vatBuckets: [] },
    },
    'WZP_1614.png',
    null,
    { parsedHeaders: headers }
  );

  const okReport = validateDoclingTableCompleteness(completeDoc, {
    primaryTableHeaders: headers,
    primaryTableRows: [['1', '86888', 'CZYŚCIK', '1,000', 'szt.', '19,24', '19,24', '23,66', '23,66', '4,42', '1,00']],
    markdown: 'Wart. w cenach sprzed. brutto: 23,66',
  });
  assert.equal(okReport.isComplete, true);
  assert.equal(okReport.missingIssues.length, 0);
});

test('Document AI parity 9: checkHeaderFingerprint symmetrically matches 8 split incoming vs 6 merged template headers', () => {
  const mergedTemplateHeaders = [
    'Lp. Nazwa towaru/usługi',
    'Kod CN/ PKWiU',
    'Ilość j.m.',
    'Cena netto',
    'VAT',
    'Wartość netto',
  ];
  const splitIncomingHeaders = [
    'Lp.',
    'Nazwa towaru/usługi',
    'Kod CN/ PKWiU',
    'Ilość',
    'j.m.',
    'Cena netto',
    'VAT',
    'Wartość netto',
  ];

  const matchRes = checkHeaderFingerprint(splitIncomingHeaders, mergedTemplateHeaders);
  assert.equal(matchRes.matches, true);
  assert.equal(matchRes.matchTier, 'OCR_TOLERANT');

  // Must still reject 2 genuinely new columns
  const genuineDriftHeaders = [...mergedTemplateHeaders, 'Rabat %', 'GTIN'];
  const driftRes = checkHeaderFingerprint(genuineDriftHeaders, mergedTemplateHeaders);
  assert.equal(driftRes.matches, false);
});

test('Document AI parity 10: deriveRequiredFieldsFromDoclingHeaders forces printed net/gross/extraFields on Ogrodnik WZ while keeping QUANTITY_ONLY free of prices', () => {
  const ogrodnikHeaders = [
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
    'Brak',
  ];
  const reqOgrodnik = deriveRequiredFieldsFromDoclingHeaders(ogrodnikHeaders, {
    hasMonetaryTotals: true,
  });
  for (const field of [
    'lineNo',
    'productName',
    'quantity',
    'unit',
    'unitNetPrice',
    'netValue',
    'unitGrossPrice',
    'grossValue',
    'vatValue',
    'extraFields',
  ]) {
    assert.ok(reqOgrodnik.lineRequired.includes(field), `Expected ${field} in lineRequired`);
  }
  assert.ok(reqOgrodnik.summaryRequired.includes('totalNet'));
  assert.ok(reqOgrodnik.summaryRequired.includes('totalGross'));

  const qtyOnly = deriveRequiredFieldsFromDoclingHeaders(['Lp.', 'Nazwa', 'Ilość', 'j.m.'], {
    hasMonetaryTotals: false,
  });
  assert.deepEqual(qtyOnly.lineRequired, ['lineNo', 'productName', 'quantity', 'unit']);
  assert.deepEqual(qtyOnly.summaryRequired, ['vatBuckets']);
});

test('Document AI parity 11: countExpectedItemRows skips Razem/Suma and validateDoclingTableCompleteness catches missing rows and summary row leaks', () => {
  const rowsWithFooter = [
    ['1', 'Cement', '10', 'work.', '30', '300'],
    ['2', 'Piasek', '2', 't', '80', '160'],
    ['3', 'Wapno', '5', 'work.', '20', '100'],
    ['Razem:', '', '17', '', '', '560'],
  ];
  assert.equal(countExpectedItemRows(rowsWithFooter), 3);

  const qtyOnlyShort = normalizeDoclingDocument(
    {
      documentType: 'WZ',
      documentNumber: 'WZ/10/2026',
      issueDate: '2026-12-29',
      currency: 'PLN',
      mathMode: 'QUANTITY_ONLY',
      seller: { name: 'Dostawca', nip: '8721112233' },
      buyer: { name: 'PESAM', nip: '8720004013' },
      rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'j.m.'],
      lineItems: [
        { lineNo: 1, productName: 'Cement', quantity: 10, unit: 'work.' },
        { lineNo: 2, productName: 'Piasek', quantity: 2, unit: 't' },
      ],
      summary: { vatBuckets: [] },
    },
    'wz_10.pdf',
    null
  );
  const missingRowReport = validateDoclingTableCompleteness(qtyOnlyShort, {
    primaryTableRows: rowsWithFooter,
  });
  assert.equal(missingRowReport.isComplete, false);
  assert.ok(missingRowReport.missingIssues.some((i) => i.includes('3') && i.includes('2')));

  const leakedSummaryDoc = normalizeDoclingDocument(
    {
      documentType: 'WZ',
      documentNumber: 'WZP/1614/2026/D',
      issueDate: '2026-11-16',
      currency: 'PLN',
      mathMode: 'NETTO_DRIVEN',
      seller: { name: 'Ogrodnik', nip: '8722386467' },
      buyer: { name: 'PESAM', nip: '8720004013' },
      rawHeaders: ['Lp', 'Nazwa', 'Ilość', 'jm.', 'Cena netto', 'Wartość netto'],
      lineItems: [
        { lineNo: 1, productName: 'Czyścik', quantity: 1, unit: 'szt.', unitNetPrice: 19.24, netValue: 19.24 },
        { lineNo: 2, productName: 'Razem:', quantity: 1, unit: 'szt.', netValue: 19.24 },
      ],
      summary: { totalNet: 19.24, vatBuckets: [] },
    },
    'wzp.png',
    null
  );
  const leakedReport = validateDoclingTableCompleteness(leakedSummaryDoc, {
    primaryTableRows: [
      ['1', 'Czyścik', '1', 'szt.', '19,24', '19,24'],
      ['Razem:', '', '1', '', '', '19,24'],
    ],
  });
  assert.equal(leakedReport.isComplete, false);
  assert.ok(leakedReport.missingIssues.some((i) => i.includes('Razem / Suma')));
});

test('Document AI parity 12: normalizeDoclingDocument preserves sanitized auditSkillIds on proposedMathProfile', () => {
  const doc = normalizeDoclingDocument(
    {
      documentType: 'WZ',
      documentNumber: 'WZP/1614/2026/D',
      issueDate: '2026-11-16',
      currency: 'PLN',
      mathMode: 'NETTO_DRIVEN',
      seller: { name: 'Ogrodnik', nip: '8722386467' },
      buyer: { name: 'PESAM', nip: '8720004013' },
      rawHeaders: ['Lp', 'Nazwa', 'Ilość', 'jm.', 'Cena netto', 'Wartość netto'],
      lineItems: [
        { lineNo: 1, productName: 'Czyścik', quantity: 1, unit: 'szt.', unitNetPrice: 19.24, netValue: 19.24 },
      ],
      summary: { totalNet: 19.24, totalGross: 23.66, vatBuckets: [] },
      proposedMathProfile: {
        pricingBasis: 'GROSS_UNIT_TO_GROSS_AND_NET',
        vatAggregationMode: 'PER_LINE',
        roundingPolicy: 'GROSS_UNIT_ROUNDING_ALLOWED',
        auditSkillIds: [
          'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR',
          'NON_EXISTENT_FAKE_SKILL',
          'DOC_SUM_NET_EQ_TOTAL_NET',
        ],
        aiRationale: 'Ogrodnik zaokrągla jednostkową cenę brutto.',
      },
    },
    'wzp.png',
    null
  );

  assert.deepEqual(doc.proposedMathProfile?.auditSkillIds, [
    'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR',
    'DOC_SUM_NET_EQ_TOTAL_NET',
  ]);
});
