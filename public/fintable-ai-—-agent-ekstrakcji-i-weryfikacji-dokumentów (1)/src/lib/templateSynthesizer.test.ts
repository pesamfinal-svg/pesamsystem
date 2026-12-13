import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyDocumentMath } from './mathEngine';
import {
  buildCategorizedTemplateTree,
  compareTemplateFormulasWithMathReport,
  findMatchingContractorTemplate,
  formatTemplateAsJson,
  isValidTaxId,
  mapRawHeaderToCanonical,
  sanitizeTemplateClassificationProfile,
  synthesizeContractorTemplate,
  validateContractorTemplateJson,
} from './templateSynthesizer';
import type { ExtractedFinancialDocument } from './types';

import { PRESET_CONTRACTOR_TEMPLATES } from './presetTemplates';

test('mapRawHeaderToCanonical recognizes Polish invoice & WZ headers including Ogrodnik Ruciak layout', () => {
  assert.equal(mapRawHeaderToCanonical('Nazwa towaru/usługi').canonicalField, 'productName');
  assert.equal(mapRawHeaderToCanonical('Cena netto').canonicalField, 'unitNetPrice');
  assert.equal(mapRawHeaderToCanonical('Wartość netto').canonicalField, 'netValue');
  assert.equal(mapRawHeaderToCanonical('J.m.').canonicalField, 'unit');
  assert.equal(mapRawHeaderToCanonical('jm.').canonicalField, 'unit');
  assert.equal(mapRawHeaderToCanonical('PKWiU').canonicalField, 'codePkwiu');
  assert.equal(mapRawHeaderToCanonical('Cena sprzed. netto').canonicalField, 'unitNetPrice');
  assert.equal(mapRawHeaderToCanonical('Wartość w cenach sprzed. netto').canonicalField, 'netValue');
  assert.equal(mapRawHeaderToCanonical('Cena sprzed. brutto').canonicalField, 'unitGrossPrice');
  assert.equal(mapRawHeaderToCanonical('Wartość w cenach sprzed. brutto').canonicalField, 'grossValue');
  assert.equal(mapRawHeaderToCanonical('Odchyl. na VAT').canonicalField, 'vatValue');
});

test('PRESET_CONTRACTOR_TEMPLATES contains valid corrected Ogrodnik Ruciak template', () => {
  const tpl = PRESET_CONTRACTOR_TEMPLATES.find((t) => t.id === 'tpl_8722386467_INNY');
  assert.ok(tpl);
  const check = validateContractorTemplateJson(formatTemplateAsJson(tpl));
  assert.equal(check.valid, true);
  assert.equal(tpl.columns.find((c) => c.sourceHeader === 'jm.')?.canonicalField, 'unit');
  assert.equal(
    tpl.columns.find((c) => c.sourceHeader === 'Wartość w cenach sprzed. netto')?.canonicalField,
    'netValue'
  );
  assert.equal(
    tpl.columns.find((c) => c.sourceHeader === 'Wartość w cenach sprzed. brutto')?.canonicalField,
    'grossValue'
  );
  assert.equal(
    tpl.columns.find((c) => c.sourceHeader === 'Odchyl. na VAT')?.canonicalField,
    'vatValue'
  );
});

test('synthesizeContractorTemplate builds valid verbal JSON pattern with unit multipliers', () => {
  const doc: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZ/56140/2026/MAG',
    issueDate: '10.12.2026',
    currency: 'PLN',
    seller: {
      name: '"ŚRUBTEX" SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ',
      nip: '872-000-66-73',
      address: 'Drogowców 12, 39-200 Dębica',
    },
    buyer: {
      name: 'PESAM SP. Z O.O. SP. K.',
      nip: '8720004013',
      address: 'ul. Tuwima 2, 39-200 Dębica',
    },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: ['Lp.', 'Nazwa towaru/usługi', 'PKWiU', 'Ilość', 'J.m.', 'VAT', 'Cena netto', 'Wartość netto'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Wkręt farmer 4,8x55 ocynk',
        quantity: 2,
        unit: 'S100',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 18.5,
        netValue: 37.0,
      },
    ],
    summary: { totalNet: 37, totalVat: 8.51, totalGross: 45.51, vatBuckets: [] },
  };

  const report = verifyDocumentMath(doc);
  const tpl = synthesizeContractorTemplate(doc, null, report);
  assert.equal(tpl.contractorNip, '8720006673');
  assert.equal(tpl.extractionRules.unitMultipliers.S100, 100);
  assert.ok(tpl.verbalDescription.includes('S100'));
  assert.ok(tpl.mathProfile);
  assert.equal(tpl.mathProfile.pricingBasis, 'NET_UNIT_TO_NET_AND_VAT');

  const comparison = compareTemplateFormulasWithMathReport(tpl, report, doc, tpl);
  const netRow = comparison.find((c) => c.targetField === 'lineItems[].netValue');
  assert.ok(netRow);
  assert.equal(netRow.status, 'MATCHED_PASS');
  assert.equal(netRow.evaluatedSample, '37,00');
  assert.equal(netRow.documentSample, '37,00');
  assert.equal(netRow.formulaMatchesDocument, true);
  assert.equal(netRow.templateComparisonStatus, 'MATCH');
  assert.ok(comparison.some((c) => c.targetField === 'summary.totalGross' && c.status === 'MATCHED_PASS'));

  assert.ok(tpl.extractionRules.layoutBlueprint);
  assert.ok(tpl.extractionRules.layoutBlueprint.tableStartAnchor.includes('Nazwa towaru/usługi'));
  assert.ok(tpl.extractionRules.layoutBlueprint.rowReadingOrder.includes('quantity'));
  assert.ok(tpl.extractionRules.layoutBlueprint.summaryReadingGuide.includes('totalGross'));

  const json = formatTemplateAsJson(tpl);
  const validation = validateContractorTemplateJson(json);
  assert.equal(validation.valid, true);
});

test('sanitizeTemplateClassificationProfile strips variable dates, buyer names, comments and concrete numbers from template anchors', () => {
  const cleaned = sanitizeTemplateClassificationProfile({
    documentType: 'WZ',
    documentSubtype: 'WZ — Wydanie Zewnętrzne (Przelew / WZP)',
    confidence: 99,
    evidencePhrases: [
      'WYDANIE - PRZELEW nr: WZP/1646/2026/D',
      'Data wystawienia: 27.11.2026',
      'Odbiorca : "PESAM" SP. Z O. O. SP. KOMANDYTOWA',
      'Komentarz : MAGAZYN SOŁTYS',
      'Towar wydał:',
      'Towar odebrał:',
    ],
    accountingMeaning: 'Wydanie zewnętrzne z magazynu.',
  });

  assert.deepEqual(cleaned.evidencePhrases, [
    'WYDANIE - PRZELEW nr: WZP/<NR>/<ROK>',
    'Towar wydał:',
    'Towar odebrał:',
  ]);
});

test('synthesizeContractorTemplate prefers AI proposedColumns over static regex and persists explicit VIRTUAL columns', () => {
  const doc: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZT/330/11/2026/DE',
    issueDate: '2026-11-06',
    currency: 'PLN',
    seller: { name: 'CMB DĘBICA SP. Z O.O.', nip: '8722410651', address: 'Dębica' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: [
      'Liczba pozycji',
      'Nazwa towaru/usługi',
      'Ilość',
      'j.m.',
      'Cena netto',
      'VAT',
      'Wartość netto',
    ],
    proposedColumns: [
      {
        sourceHeader: 'Liczba pozycji',
        canonicalField: 'lineNo',
        dataType: 'integer',
        required: true,
        verbalRule: 'Numer porządkowy wiersza na dokumencie (wydrukowany jako "Liczba pozycji").',
        columnSource: 'PRINTED',
      },
      {
        sourceHeader: 'Nazwa towaru/usługi',
        canonicalField: 'productName',
        dataType: 'string',
        required: true,
        verbalRule: 'Nazwa asortymentu',
        columnSource: 'PRINTED',
      },
    ],
    lineItems: [
      {
        lineNo: 1,
        productName: 'PAPA PODKŁADOWA',
        quantity: 7.5,
        unit: 'mkw',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 19.39,
        netValue: 145.43,
      },
    ],
    summary: {
      totalNet: 145.43,
      totalVat: 33.45,
      totalGross: 178.88,
      vatBuckets: [
        { vatRateLabel: '23%', vatRateDecimal: 0.23, netTotal: 145.43, vatTotal: 33.45, grossTotal: 178.88 },
      ],
    },
  };

  const report = verifyDocumentMath(doc);
  const tpl = synthesizeContractorTemplate(doc, null, report);

  // Static regex does NOT map "Liczba pozycji" -> lineNo, so AI proposedColumns must win
  assert.equal(mapRawHeaderToCanonical('Liczba pozycji').canonicalField, 'custom');
  const lineNoCol = tpl.columns.find((c) => c.sourceHeader === 'Liczba pozycji');
  assert.equal(lineNoCol?.canonicalField, 'lineNo');
  assert.equal(lineNoCol?.columnSource, 'PRINTED');

  // Virtual columns missing from paper (vatValue, grossValue) must be persisted explicitly with formulaExpression
  const virtualCols = tpl.columns.filter((c) => c.columnSource === 'VIRTUAL');
  assert.ok(virtualCols.some((c) => c.canonicalField === 'vatValue' && Boolean(c.formulaExpression)));
  assert.ok(virtualCols.some((c) => c.canonicalField === 'grossValue' && Boolean(c.formulaExpression)));

  // JSON schema validation must accept columnSource and formulaExpression
  const check = validateContractorTemplateJson(formatTemplateAsJson(tpl));
  assert.equal(check.valid, true);
});

test('synthesizeContractorTemplate persists enforced auditSkillIds and JSON validator rejects unknown skills', () => {
  const doc: ExtractedFinancialDocument = {
    documentType: 'FAKTURA_VAT',
    documentNumber: 'FV/2026/SKILLS',
    issueDate: '2026-12-01',
    currency: 'PLN',
    seller: { name: 'Dostawca ERP Sp. z o.o.', nip: '4445556677', address: 'Kraków' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'Cena netto', 'Wartość netto', 'VAT'],
    proposedMathProfile: {
      proposedByModel: 'gemini-4-hydrogen',
      pricingBasis: 'NET_UNIT_TO_NET_AND_VAT',
      vatAggregationMode: 'PER_BUCKET',
      roundingPolicy: 'HALF_UP_2DP',
      scaledVatTolerancePerUnit: 0,
      auditSkillIds: ['LINE_NET_HIDDEN_4DP_UNIT_PRICE'],
      usesCustomFallbackFormula: false,
      hardInvariants: [],
      lineFormulas: [],
      summaryFormulas: [],
      aiRationale: 'ERP z ukrytą ceną 4-cyfrową.',
    },
    lineItems: [
      {
        lineNo: 1,
        productName: 'Wkręt 3,5x25',
        quantity: 100,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 0.54,
        netValue: 54.47,
      },
    ],
    summary: {
      totalNet: 54.47,
      totalVat: 12.53,
      totalGross: 67.0,
      vatBuckets: [
        { vatRateLabel: '23%', vatRateDecimal: 0.23, netTotal: 54.47, vatTotal: 12.53, grossTotal: 67.0 },
      ],
    },
  };

  const report = verifyDocumentMath(doc);
  assert.equal(report.isVerified, true);
  const tpl = synthesizeContractorTemplate(doc, null, report);

  assert.ok(tpl.mathProfile?.auditSkillIds?.includes('LINE_NET_HIDDEN_4DP_UNIT_PRICE'));
  assert.ok(tpl.mathProfile?.auditSkillIds?.includes('DOC_IDENTITY_TOTAL_NET_PLUS_VAT_EQ_GROSS'));
  assert.equal(tpl.mathProfile?.usesCustomFallbackFormula, false);

  const validJson = formatTemplateAsJson(tpl);
  assert.equal(validateContractorTemplateJson(validJson).valid, true);

  // Unknown skill ID must fail Zod validation (in categorized tree JSON)
  const broken = JSON.parse(validJson);
  broken.matematyka.wymaganeSkilleAudytu100Proc.push('NON_EXISTENT_SKILL');
  assert.equal(validateContractorTemplateJson(JSON.stringify(broken)).valid, false);
});

test('buildCategorizedTemplateTree outputs structured 6-branch tree and round-trips with validator (alongside legacy flat JSON)', () => {
  const tpl = PRESET_CONTRACTOR_TEMPLATES.find((t) => t.id === 'tpl_8722386467_INNY');
  assert.ok(tpl);

  const tree = buildCategorizedTemplateTree(tpl);
  assert.equal(tree.dostawca.nip, '8722386467');
  assert.ok(tree.dostawca.nazwa.toUpperCase().includes('OGRODNIK'));
  assert.equal(tree.dokument.typ, tpl.documentType);
  assert.equal(tree.tabela.liczbaKolumnNaWydruku, tree.tabela.kolumnyWydruku.length);
  assert.equal(tree.tabela.liczbaKolumnWirtualnych, tree.tabela.kolumnyWirtualne.length);

  const lpCol = tree.tabela.kolumnyWydruku.find((c) => c.przypisanePole === 'lineNo');
  assert.ok(lpCol);
  assert.equal(lpCol.nazwaNaDokumencie, 'Lp');
  assert.ok(lpCol.etykietaKategorii.includes('Liczba porządkowa'));

  // Categorized tree JSON round-trips through validateContractorTemplateJson
  const treeJson = formatTemplateAsJson(tpl);
  const parsedTree = validateContractorTemplateJson(treeJson);
  assert.equal(parsedTree.valid, true);
  assert.equal(parsedTree.data?.contractorNip, '8722386467');
  assert.equal(parsedTree.data?.columns.length, tpl.columns.length);

  // Legacy flat JSON format remains backward-compatible
  const legacyFlatJson = JSON.stringify(tpl, null, 2);
  const parsedLegacy = validateContractorTemplateJson(legacyFlatJson);
  assert.equal(parsedLegacy.valid, true);
  assert.equal(parsedLegacy.data?.contractorNip, '8722386467');
});

test('isValidTaxId and findMatchingContractorTemplate reject NIP: BRAK and bogus seller names like MAGAZYN SOŁTYS', () => {
  assert.equal(isValidTaxId('8722386467'), true);
  assert.equal(isValidTaxId('872-238-64-67'), true);
  assert.equal(isValidTaxId('BRAK'), false);
  assert.equal(isValidTaxId('BRAKNIP'), false);
  assert.equal(isValidTaxId(''), false);
  assert.equal(isValidTaxId('123'), false);

  const bogusTemplate = {
    ...PRESET_CONTRACTOR_TEMPLATES[0],
    id: 'tpl_BRAK_WZ',
    contractorName: 'MAGAZYN SOŁTYS',
    contractorNip: 'BRAK',
    documentType: 'WZ' as const,
  };

  // Must NEVER match another document just because both have NIP: BRAK or MAGAZYN name
  const matchByBrak = findMatchingContractorTemplate(
    [bogusTemplate],
    'BRAK',
    'WZ',
    'MAGAZYN SOŁTYS'
  );
  assert.equal(matchByBrak, null);

  const matchByEmpty = findMatchingContractorTemplate(
    [bogusTemplate],
    '',
    'WZ',
    'INNY DOSTAWCA SP. Z O.O.'
  );
  assert.equal(matchByEmpty, null);
});


