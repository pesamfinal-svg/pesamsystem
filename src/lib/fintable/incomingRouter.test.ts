import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkHeaderFingerprint,
  computeHeaderFingerprint,
  extractDocumentNumberPrefix,
  extractSellerNipCandidates,
  matchDocTypeCalibrated,
  normalizeNip10,
  routeIncomingDocument,
} from './incomingRouter';
import { mergeWithPresetTemplates, PRESET_CONTRACTOR_TEMPLATES } from './presetTemplates';
import type { ContractorTemplate, DocumentTypeSignature } from './types';

const OGRODNIK_SIGNATURE: DocumentTypeSignature = {
  documentType: 'WZ',
  titlePatterns: ['WYDANIE - PRZELEW', 'WYDANIE ZEWNETRZNE'],
  numberPrefixes: ['WZP', 'WZ'],
  booleanFeatures: {
    hasVatRateColumn: false,
    hasGrossColumns: true,
    hasVatSummaryTable: false,
  },
};

const OGRODNIK_TEMPLATE: ContractorTemplate = {
  ...PRESET_CONTRACTOR_TEMPLATES.find((t) => t.id === 'tpl_8722386467_INNY')!,
  documentType: 'WZ',
  extractionRules: {
    ...PRESET_CONTRACTOR_TEMPLATES.find((t) => t.id === 'tpl_8722386467_INNY')!.extractionRules,
    versioning: {
      schemaVersion: 1,
      lifecycleStatus: 'ACTIVE',
      approvedByHuman: true,
      verifiedDocumentCount: 3,
      headerFingerprint: computeHeaderFingerprint(
        PRESET_CONTRACTOR_TEMPLATES.find((t) => t.id === 'tpl_8722386467_INNY')!
          .columns.filter((c) => c.columnSource !== 'VIRTUAL')
          .map((c) => c.sourceHeader)
      ),
      documentSignature: OGRODNIK_SIGNATURE,
    },
  },
};

test('Corpus 1: exact Ogrodnik Ruciak WZP/1671/2026/D matches via O(1) NIP + PREFIX_OCR and unlocks FAST_PATH', () => {
  const decision = routeIncomingDocument({
    sellerNip: '872-238-64-67',
    buyerNip: '8720004013',
    sellerName: 'OGRODNIK Ruciak i Wspólnicy Sp. J.',
    rawHeaderLine: 'WYDANIE - PRZELEW nr: WZP/1671/2026/D',
    documentNumber: 'WZP/1671/2026/D',
    detectedDocType: 'WZ',
    rawHeaders: OGRODNIK_TEMPLATE.columns
      .filter((c) => c.columnSource !== 'VIRTUAL')
      .map((c) => c.sourceHeader),
    knownTemplates: [OGRODNIK_TEMPLATE],
  });

  assert.equal(decision.allowFastPath, true);
  assert.equal(decision.matchedTemplate?.id, OGRODNIK_TEMPLATE.id);
  assert.equal(decision.diagnostics.nipMatched, true);
  assert.equal(decision.diagnostics.matchedNip, '8722386467');
  assert.equal(decision.diagnostics.docTypeMatchedVia, 'PREFIX_OCR');
  assert.equal(decision.diagnostics.headerFingerprintMatched, true);
});

test('Corpus 2: OCR confusable typo in short prefix W2P/1671/2026/D still matches WZ via OCR map', () => {
  const res = matchDocTypeCalibrated('WYDAN1E - PRZELEW nr: W2P/1671/2026/D', 'W2P/1671/2026/D', [
    OGRODNIK_SIGNATURE,
  ]);
  assert.equal(res.status, 'MATCHED');
  assert.equal(res.documentType, 'WZ');
  assert.equal(res.matchedVia, 'PREFIX_OCR');
});

test('Corpus 3: OCR typo in title phrase WYDAN1E - PRZELEW without prefix matches via capped Levenshtein (dist=1)', () => {
  const res = matchDocTypeCalibrated('WYDAN1E - PRZELEW nr: 1671/2026', '1671/2026', [
    OGRODNIK_SIGNATURE,
  ]);
  assert.equal(res.status, 'MATCHED');
  assert.equal(res.documentType, 'WZ');
  assert.equal(res.editDistance, 1);
  assert.equal(res.matchedVia, 'SUPPLIER_SIGNATURE');
});

test('Corpus 4: similar invoice types (FAKTURA VAT KORYGUJACA vs FAKTURA VAT ZALICZKOWA) never misclassify', () => {
  const resKor = matchDocTypeCalibrated('FAKTURA VAT KORYGUJACA nr FK/1/2026', 'FK/1/2026', []);
  assert.equal(resKor.status, 'MATCHED');
  assert.equal(resKor.documentType, 'KOREKTA');

  const resZal = matchDocTypeCalibrated('FAKTURA VAT ZALICZKOWA nr FZ/2/2026', 'FZ/2/2026', []);
  assert.equal(resZal.status, 'MATCHED');
  assert.equal(resZal.documentType, 'FAKTURA_ZALICZKOWA');

  const resPro = matchDocTypeCalibrated('FAKTURA PRO FORMA nr PF/3/2026', 'PF/3/2026', []);
  assert.equal(resPro.status, 'MATCHED');
  assert.equal(resPro.documentType, 'PROFORMA');
});

test('Corpus 5: false embedded token "WZORZEC UMOWY" does NOT falsely match WZ', () => {
  const res = matchDocTypeCalibrated('WZORZEC UMOWY NAJMU 2026', 'UM/2026/1', [OGRODNIK_SIGNATURE]);
  assert.equal(res.status, 'UNMATCHED');
  assert.equal(res.documentType, null);
});

test('Corpus 6: extractSellerNipCandidates excludes own buyer NIP (PESAM 8720004013) and returns seller NIP', () => {
  const ownBuyerNips = new Set(['8720004013']);
  const text = 'NIP: 872-238-64-67 Odbiorca PESAM NIP 8720004013';
  const sellers = extractSellerNipCandidates(text, ownBuyerNips);
  assert.deepEqual(sellers, ['8722386467']);
});

test('Corpus 7: NIP: BRAK and MAGAZYN SOŁTYS are rejected and never match any template', () => {
  assert.equal(normalizeNip10('BRAK'), '');
  assert.equal(normalizeNip10('BRAKNIP'), '');

  const bogusTemplate: ContractorTemplate = {
    ...OGRODNIK_TEMPLATE,
    id: 'tpl_BRAK_WZ',
    contractorNip: 'BRAK',
    contractorName: 'MAGAZYN SOŁTYS',
  };

  const decision = routeIncomingDocument({
    sellerNip: 'BRAK',
    sellerName: 'MAGAZYN SOŁTYS',
    rawHeaderLine: 'WYDANIE - PRZELEW',
    documentNumber: 'WZP/1671/2026/D',
    knownTemplates: [bogusTemplate, OGRODNIK_TEMPLATE],
  });

  assert.equal(decision.matchedTemplate, null);
  assert.equal(decision.allowFastPath, false);
  assert.equal(decision.diagnostics.nipMatched, false);
});

test('Corpus 8: layout drift (extra Rabat % column) blocks FAST_PATH and flags driftedFromTemplate', () => {
  const baseHeaders = OGRODNIK_TEMPLATE.columns
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader);
  const driftedHeaders = [...baseHeaders, 'Rabat %'];

  const fp = checkHeaderFingerprint(driftedHeaders, baseHeaders);
  assert.equal(fp.matches, false);

  const decision = routeIncomingDocument({
    sellerNip: '8722386467',
    buyerNip: '8720004013',
    rawHeaderLine: 'WYDANIE - PRZELEW nr: WZP/1672/2026/D',
    documentNumber: 'WZP/1672/2026/D',
    detectedDocType: 'WZ',
    rawHeaders: driftedHeaders,
    knownTemplates: [OGRODNIK_TEMPLATE],
  });

  assert.equal(decision.allowFastPath, false);
  assert.equal(decision.matchedTemplate, null);
  assert.equal(decision.driftedFromTemplate?.id, OGRODNIK_TEMPLATE.id);
  assert.equal(decision.diagnostics.headerFingerprintMatched, false);
  assert.ok(decision.diagnostics.driftReason?.includes('Zmiana liczby kolumn'));
});

test('Corpus 9: DRAFT template does NOT unlock FAST_PATH until approved or promoted to ACTIVE', () => {
  const draftTemplate: ContractorTemplate = {
    ...OGRODNIK_TEMPLATE,
    extractionRules: {
      ...OGRODNIK_TEMPLATE.extractionRules,
      versioning: {
        ...OGRODNIK_TEMPLATE.extractionRules.versioning!,
        lifecycleStatus: 'DRAFT',
        approvedByHuman: false,
        verifiedDocumentCount: 1,
      },
    },
  };

  const decision = routeIncomingDocument({
    sellerNip: '8722386467',
    buyerNip: '8720004013',
    rawHeaderLine: 'WYDANIE - PRZELEW nr: WZP/1671/2026/D',
    documentNumber: 'WZP/1671/2026/D',
    detectedDocType: 'WZ',
    rawHeaders: draftTemplate.columns
      .filter((c) => c.columnSource !== 'VIRTUAL')
      .map((c) => c.sourceHeader),
    knownTemplates: [draftTemplate],
  });

  assert.equal(decision.matchedTemplate?.id, draftTemplate.id);
  assert.equal(decision.allowFastPath, false);
  assert.equal(decision.diagnostics.headerFingerprintMatched, true);
});

test('Corpus 10: OCR header abbreviations & merged "Ilość jm." still match Ogrodnik Ruciak ACTIVE template without false drift', () => {
  const presets = mergeWithPresetTemplates([]);
  const ocrHeadersAbbreviated = [
    'Lp.',
    'Kod',
    'Nazwa towaru',
    'Ilość jm.',
    'Cena netto',
    'Wart. w cenach sprzed. netto',
    'Cena brutto',
    'Wart. w cenach sprzed. brutto',
    'Odchyl. VAT',
  ];

  const decision = routeIncomingDocument({
    sellerNip: '8722386467',
    buyerNip: '8720004013',
    sellerName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    rawHeaderLine: 'WYDANIE - PRZELEW nr: WZP/1671/2026/D',
    documentNumber: 'WZP/1671/2026/D',
    detectedDocType: 'WZ',
    rawHeaders: ocrHeadersAbbreviated,
    knownTemplates: presets,
  });

  assert.equal(decision.allowFastPath, true);
  assert.equal(decision.matchedTemplate?.id, 'tpl_8722386467_INNY');
  assert.equal(decision.driftedFromTemplate, null);
  assert.equal(decision.diagnostics.headerFingerprintMatched, true);
  assert.equal(decision.diagnostics.docTypeMatchedVia, 'PREFIX_OCR');
});

test('Corpus 11: swapped NETTO vs BRUTTO column polarity is still rejected as layout drift', () => {
  const baseHeaders = OGRODNIK_TEMPLATE.columns
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader);
  const swapped = [...baseHeaders];
  swapped[5] = 'Cena sprzed. brutto';
  swapped[7] = 'Cena sprzed. netto';

  const fp = checkHeaderFingerprint(swapped, baseHeaders);
  assert.equal(fp.matches, false);
});

test('Corpus 12: empty incomingHeaders never match any template blindly', () => {
  const baseHeaders = OGRODNIK_TEMPLATE.columns
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader);
  const fp = checkHeaderFingerprint([], baseHeaders);
  assert.equal(fp.matches, false);

  const decision = routeIncomingDocument({
    sellerNip: '8722386467',
    buyerNip: '8720004013',
    rawHeaderLine: 'WYDANIE - PRZELEW nr: WZP/1671/2026/D',
    documentNumber: 'WZP/1671/2026/D',
    detectedDocType: 'WZ',
    rawHeaders: [],
    knownTemplates: [OGRODNIK_TEMPLATE],
  });

  assert.equal(decision.allowFastPath, false);
  assert.equal(decision.matchedTemplate, null);
});

test('Corpus 18: explicit thermal receipt template (THERMAL_NO_HEADERS_FINGERPRINT) unlocks FAST_PATH without opening table templates', () => {
  const thermalFp = checkHeaderFingerprint([], ['__THERMAL_NO_HEADERS__']);
  assert.equal(thermalFp.matches, true);
  assert.equal(thermalFp.matchTier, 'STRICT');

  const bpTemplate: ContractorTemplate = {
    ...OGRODNIK_TEMPLATE,
    id: 'tpl_bp_wz_thermal',
    contractorNip: '8721045231',
    contractorName: 'PETRO-TRANS Sp. z o.o.',
    documentType: 'WZ',
    templateName: 'PETRO-TRANS bp (WZ termiczna)',
    columns: [
      {
        sourceHeader: '__THERMAL_NO_HEADERS__',
        canonicalField: 'custom',
        dataType: 'string',
        required: false,
        verbalRule: 'Paragon termiczny bez wiersza nagłówków kolumn',
        columnSource: 'PRINTED',
      },
    ],
    extractionRules: {
      ...OGRODNIK_TEMPLATE.extractionRules,
      versioning: {
        schemaVersion: 1,
        lifecycleStatus: 'ACTIVE',
        approvedByHuman: true,
        verifiedDocumentCount: 2,
        headerFingerprint: '__THERMAL_NO_HEADERS__',
        documentSignature: {
          documentType: 'WZ',
          titlePatterns: ['DOKUMENT WZ', 'WYDANIE ZEWNETRZNE'],
          numberPrefixes: ['WZ'],
          booleanFeatures: {
            hasVatRateColumn: false,
            hasGrossColumns: true,
            hasVatSummaryTable: false,
          },
        },
      },
    },
  };

  const decision = routeIncomingDocument({
    sellerNip: '872-10-45-231',
    rawHeaderLine: 'DOKUMENT WZ WYDANIE ZEWNETRZNE',
    documentNumber: 'WZ/2026/12/00848',
    detectedDocType: 'WZ',
    rawHeaders: [],
    knownTemplates: [bpTemplate],
  });
  assert.equal(decision.allowFastPath, true);
  assert.equal(decision.matchedTemplate?.id, 'tpl_bp_wz_thermal');
});

test('Corpus 13: INNY wildcard is disabled in FAST_PATH both for docType and templateType', () => {
  const baseHeaders = OGRODNIK_TEMPLATE.columns
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader);

  const incomingInny = routeIncomingDocument({
    sellerNip: '8722386467',
    buyerNip: '8720004013',
    rawHeaderLine: 'UMOWA DOSTAWY 1/2026',
    documentNumber: '1/2026',
    detectedDocType: 'INNY',
    rawHeaders: baseHeaders,
    knownTemplates: [OGRODNIK_TEMPLATE],
  });
  assert.equal(incomingInny.allowFastPath, false);
  assert.equal(incomingInny.matchedTemplate, null);

  const innyTemplate: ContractorTemplate = {
    ...OGRODNIK_TEMPLATE,
    id: 'tpl_8722386467_LEGACY_INNY',
    documentType: 'INNY',
  };
  const wzAgainstInny = routeIncomingDocument({
    sellerNip: '8722386467',
    buyerNip: '8720004013',
    rawHeaderLine: 'WYDANIE - PRZELEW nr: WZP/1671/2026/D',
    documentNumber: 'WZP/1671/2026/D',
    detectedDocType: 'WZ',
    rawHeaders: baseHeaders,
    knownTemplates: [innyTemplate],
  });
  assert.equal(wzAgainstInny.allowFastPath, false);
  assert.equal(wzAgainstInny.matchedTemplate, null);

  const fvAgainstInny = routeIncomingDocument({
    sellerNip: '8722386467',
    buyerNip: '8720004013',
    rawHeaderLine: 'FAKTURA VAT nr FV/1/2026',
    documentNumber: 'FV/1/2026',
    detectedDocType: 'FAKTURA_VAT',
    rawHeaders: baseHeaders,
    knownTemplates: [innyTemplate],
  });
  assert.equal(fvAgainstInny.allowFastPath, false);
  assert.equal(fvAgainstInny.matchedTemplate, null);
});

test('Corpus 14: parallel ACTIVE layouts for same (NIP, WZ) route added, removed, and renamed columns accurately', () => {
  const makeWzVariant = (id: string, name: string, headers: string[], version: number): ContractorTemplate => ({
    ...OGRODNIK_TEMPLATE,
    id,
    templateName: name,
    columns: headers.map((h) => ({
      sourceHeader: h,
      canonicalField: 'custom' as const,
      dataType: 'string' as const,
      required: false,
      verbalRule: h,
      columnSource: 'PRINTED' as const,
    })),
    extractionRules: {
      ...OGRODNIK_TEMPLATE.extractionRules,
      versioning: {
        ...OGRODNIK_TEMPLATE.extractionRules.versioning!,
        schemaVersion: version,
        lifecycleStatus: 'ACTIVE',
        headerFingerprint: computeHeaderFingerprint(headers),
      },
    },
  });

  const headers10 = [
    'Lp', 'Kod', 'Nazwa towaru', 'Ilość', 'jm.',
    'Cena sprzed. netto', 'Wartość w cenach sprzed. netto',
    'Cena sprzed. brutto', 'Wartość w cenach sprzed. brutto', 'Odchyl. na VAT',
  ];
  const headers11 = [...headers10, 'Brak'];
  const headers5 = ['Lp', 'Kod', 'Nazwa towaru', 'Ilość', 'jm.'];
  const headersRenamed = [
    'Lp', 'Indeks', 'Asortyment', 'Ilość', 'jm.',
    'Cena sprzed. netto', 'Wartość w cenach sprzed. netto',
    'Cena sprzed. brutto', 'Wartość w cenach sprzed. brutto', 'Odchyl. na VAT',
  ];

  const vOrig = makeWzVariant('tpl_wz_10', 'Ogrodnik WZ Oryginał 10 kol.', headers10, 1);
  const vKopia = makeWzVariant('tpl_wz_11', 'Ogrodnik WZ Kopia 11 kol.', headers11, 2);
  const vQty = makeWzVariant('tpl_wz_5', 'Ogrodnik WZ Ilościowa 5 kol.', headers5, 3);
  const vRen = makeWzVariant('tpl_wz_ren', 'Ogrodnik WZ Inny oddział', headersRenamed, 4);
  const library = [vOrig, vKopia, vQty, vRen];

  for (const [headers, expectedId] of [
    [headers10, 'tpl_wz_10'],
    [headers11, 'tpl_wz_11'],
    [headers5, 'tpl_wz_5'],
    [headersRenamed, 'tpl_wz_ren'],
  ] as const) {
    const decision = routeIncomingDocument({
      sellerNip: '8722386467',
      buyerNip: '8720004013',
      rawHeaderLine: 'WYDANIE - PRZELEW nr: WZP/1671/2026/D',
      documentNumber: 'WZP/1671/2026/D',
      detectedDocType: 'WZ',
      rawHeaders: headers,
      knownTemplates: library,
    });
    assert.equal(decision.allowFastPath, true);
    assert.equal(decision.matchedTemplate?.id, expectedId);
  }
});

test('Corpus 15: parallel ACTIVE layouts for same (NIP, FAKTURA_VAT) route ERP vs KSeF layouts cleanly', () => {
  const erpHeaders = ['Lp.', 'Nazwa', 'Ilość', 'J.m.', 'Cena netto', 'Wartość netto', 'Stawka VAT', 'Wartość brutto'];
  const ksefHeaders = ['Lp.', 'Nazwa', 'PKWiU', 'Ilość', 'J.m.', 'Cena netto', 'Wartość netto', 'Stawka VAT'];

  const makeFvVariant = (id: string, name: string, headers: string[], ver: number): ContractorTemplate => ({
    ...OGRODNIK_TEMPLATE,
    id,
    contractorNip: '5250001009',
    contractorName: 'CMB SA',
    documentType: 'FAKTURA_VAT',
    templateName: name,
    columns: headers.map((h) => ({
      sourceHeader: h,
      canonicalField: 'custom' as const,
      dataType: 'string' as const,
      required: false,
      verbalRule: h,
      columnSource: 'PRINTED' as const,
    })),
    extractionRules: {
      ...OGRODNIK_TEMPLATE.extractionRules,
      versioning: {
        schemaVersion: ver,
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
            hasGrossColumns: headers.includes('Wartość brutto'),
            hasVatSummaryTable: true,
          },
        },
      },
    },
  });

  const vErp = makeFvVariant('tpl_cmb_fv_erp', 'CMB FV ERP', erpHeaders, 1);
  const vKsef = makeFvVariant('tpl_cmb_fv_ksef', 'CMB FV KSeF', ksefHeaders, 2);

  const resErp = routeIncomingDocument({
    sellerNip: '5250001009',
    rawHeaderLine: 'FAKTURA VAT nr FV/1/2026',
    documentNumber: 'FV/1/2026',
    detectedDocType: 'FAKTURA_VAT',
    rawHeaders: erpHeaders,
    knownTemplates: [vErp, vKsef],
  });
  assert.equal(resErp.allowFastPath, true);
  assert.equal(resErp.matchedTemplate?.id, 'tpl_cmb_fv_erp');

  const resKsef = routeIncomingDocument({
    sellerNip: '5250001009',
    rawHeaderLine: 'FAKTURA VAT nr FV/2/2026',
    documentNumber: 'FV/2/2026',
    detectedDocType: 'FAKTURA_VAT',
    rawHeaders: ksefHeaders,
    knownTemplates: [vErp, vKsef],
  });
  assert.equal(resKsef.allowFastPath, true);
  assert.equal(resKsef.matchedTemplate?.id, 'tpl_cmb_fv_ksef');
});

test('Corpus 16: two equally matching ACTIVE templates trigger AMBIGUOUS_TEMPLATES collision guard', () => {
  const baseHeaders = OGRODNIK_TEMPLATE.columns
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader);

  const vA: ContractorTemplate = {
    ...OGRODNIK_TEMPLATE,
    id: 'tpl_wz_dup_a',
    templateName: 'Ogrodnik WZ A',
    extractionRules: {
      ...OGRODNIK_TEMPLATE.extractionRules,
      versioning: {
        ...OGRODNIK_TEMPLATE.extractionRules.versioning!,
        schemaVersion: 1,
        lifecycleStatus: 'ACTIVE',
      },
    },
  };
  const vB: ContractorTemplate = {
    ...OGRODNIK_TEMPLATE,
    id: 'tpl_wz_dup_b',
    templateName: 'Ogrodnik WZ B',
    extractionRules: {
      ...OGRODNIK_TEMPLATE.extractionRules,
      versioning: {
        ...OGRODNIK_TEMPLATE.extractionRules.versioning!,
        schemaVersion: 2,
        lifecycleStatus: 'ACTIVE',
      },
    },
  };

  const decision = routeIncomingDocument({
    sellerNip: '8722386467',
    buyerNip: '8720004013',
    rawHeaderLine: 'WYDANIE - PRZELEW nr: WZP/1671/2026/D',
    documentNumber: 'WZP/1671/2026/D',
    detectedDocType: 'WZ',
    rawHeaders: baseHeaders,
    knownTemplates: [vA, vB],
  });

  assert.equal(decision.allowFastPath, false);
  assert.equal(decision.matchedTemplate, null);
  assert.equal(decision.diagnostics.headerFingerprintMatched, false);
  assert.deepEqual(
    [...(decision.diagnostics.ambiguousTemplateIds ?? [])].sort(),
    ['tpl_wz_dup_a', 'tpl_wz_dup_b']
  );
  assert.ok(decision.diagnostics.driftReason?.includes('Pasują równorzędnie 2 aktywne wzorce'));
});

test('Corpus 17: CMR, Dokument dostawy, and Kwit wagowy classify into WZ without changing DocumentType enum', () => {
  for (const title of [
    'LIST PRZEWOZOWY CMR nr 123',
    'DOKUMENT DOSTAWY nr 45/2026',
    'KWIT WAGOWY nr 99/2026',
    'POTWIERDZENIE WAGI nr 77/2026',
  ]) {
    const res = matchDocTypeCalibrated(title, '123/2026', []);
    assert.equal(res.status, 'MATCHED', `Expected MATCHED for ${title}`);
    assert.equal(res.documentType, 'WZ', `Expected WZ for ${title}`);
  }
});

test('Corpus 19: optional column in columnInterpretations (e.g. Brak) matches both 10-col and 11-col WZ without drift', () => {
  const baseHeaders = OGRODNIK_TEMPLATE.columns
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader);

  const tplWithOptionalBrak: ContractorTemplate = {
    ...OGRODNIK_TEMPLATE,
    extractionRules: {
      ...OGRODNIK_TEMPLATE.extractionRules,
      columnInterpretations: [
        {
          columnKey: 'brak',
          sourceHeader: 'Brak',
          interpretation: 'IGNORE_INTERNAL',
          optional: true,
          decidedAtIso: '2026-12-22T23:00:00.000Z',
        },
      ],
    },
  };

  const decisionWithBrak = routeIncomingDocument({
    sellerNip: '8722386467',
    buyerNip: '8720004013',
    rawHeaderLine: 'WYDANIE - PRZELEW nr: WZP/1583/2026/D',
    documentNumber: 'WZP/1583/2026/D',
    detectedDocType: 'WZ',
    rawHeaders: [...baseHeaders, 'Brak'],
    knownTemplates: [tplWithOptionalBrak],
  });

  assert.equal(decisionWithBrak.allowFastPath, true);
  assert.equal(decisionWithBrak.matchedTemplate?.id, tplWithOptionalBrak.id);
  assert.equal(decisionWithBrak.driftedFromTemplate, null);
});

test('Corpus 20: WZT/330/11/2026/DE with title Wydanie zewnętrzne matches WZ', () => {
  const res = matchDocTypeCalibrated('Wydanie zewnętrzne', 'WZT/330/11/2026/DE', []);
  assert.equal(res.status, 'MATCHED');
  assert.equal(res.documentType, 'WZ');
});

test('Corpus 21: WZT_822_11_2026_DE with OCR-garbled title never misroutes to FAKTURA_VAT template', () => {
  const fvTemplate: ContractorTemplate = {
    ...OGRODNIK_TEMPLATE,
    id: 'tpl_cmb_fv_only',
    contractorNip: '8722410651',
    contractorName: 'PHU CMB DĘBICA SP. Z O.O.',
    documentType: 'FAKTURA_VAT',
    templateName: 'CMB Dębica FV',
    extractionRules: {
      ...OGRODNIK_TEMPLATE.extractionRules,
      versioning: {
        schemaVersion: 1,
        lifecycleStatus: 'ACTIVE',
        approvedByHuman: true,
        verifiedDocumentCount: 4,
        headerFingerprint: computeHeaderFingerprint([
          'Lp.',
          'Nazwa towaru/usługi',
          'PKWiU',
          'Ilość',
          'j.m.',
          'Cena netto',
          'VAT',
          'Wartość netto',
        ]),
        documentSignature: {
          documentType: 'FAKTURA_VAT',
          titlePatterns: ['FAKTURA VAT'],
          numberPrefixes: ['FV', 'FS'],
          booleanFeatures: {
            hasVatRateColumn: true,
            hasGrossColumns: false,
            hasVatSummaryTable: true,
          },
        },
      },
    },
  };

  assert.equal(extractDocumentNumberPrefix('WZT_822_11_2026_DE'), 'WZT');

  const decision = routeIncomingDocument({
    sellerNip: '8722410651',
    buyerNip: '8720004013',
    rawHeaderLine: 'Wydanie zewznze',
    documentNumber: 'WZT_822_11_2026_DE',
    rawHeaders: [
      'Lp.',
      'Nazwa towaru/usługi',
      'PKWiU',
      'Ilość',
      'j.m.',
      'Cena netto',
      'VAT',
      'Wartość netto',
    ],
    knownTemplates: [fvTemplate],
  });

  assert.equal(decision.resolvedDocType, 'WZ');
  assert.equal(decision.matchedTemplate, null);
  assert.equal(decision.allowFastPath, false);
  assert.equal(decision.diagnostics.docTypeStatus, 'MATCHED');
  assert.equal(decision.diagnostics.docTypeMatchedVia, 'PREFIX_OCR');
});

test('Corpus 22: extractDocumentNumberPrefix rejects prose words without separator (WZORZEC)', () => {
  assert.equal(extractDocumentNumberPrefix('WZORZEC'), '');
  assert.equal(extractDocumentNumberPrefix('WZT_822_11_2026_DE'), 'WZT');
  assert.equal(extractDocumentNumberPrefix('WZT/330/11/2026/DE'), 'WZT');
});
