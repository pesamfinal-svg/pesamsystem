import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkHeaderFingerprint,
  computeHeaderFingerprint,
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
