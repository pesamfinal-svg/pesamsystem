import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIncomingDocumentRecord } from './incomingDocumentBuilder';
import { verifyDocumentMath } from './mathEngine';
import { PRESET_CONTRACTOR_TEMPLATES } from './presetTemplates';
import { approveTemplateVersion, synthesizeContractorTemplate } from './templateSynthesizer';
import type { ExtractedFinancialDocument } from './types';

test('Module 2 buildIncomingDocumentRecord cleanly separates Flash printed columns vs JS virtual columns with zero AI', () => {
  const baseTemplate = PRESET_CONTRACTOR_TEMPLATES.find((t) => t.id === 'tpl_8722386467_INNY')!;
  const doc: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZP/1671/2026/D',
    issueDate: '27.11.2026',
    currency: 'PLN',
    seller: { name: 'OGRODNIK Ruciak i Wspólnicy Sp. J.', nip: '8722386467', address: 'Dębica' },
    buyer: { name: 'PESAM SP. Z O.O. SP. K.', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    rawHeaders: baseTemplate.columns
      .filter((c) => c.columnSource !== 'VIRTUAL')
      .map((c) => c.sourceHeader),
    lineItems: [
      {
        lineNo: 1,
        codePkwiu: '88669',
        productName: 'KOŁEK DO STYROPIANU 50MM',
        quantity: 10,
        unit: 'SZT',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 0.54,
        netValue: 5.4,
        unitGrossPrice: 0.67,
        grossValue: 6.7,
        vatValue: 1.3,
        virtualValues: { vatRate: '23%' },
      },
      {
        lineNo: 2,
        codePkwiu: '3575',
        productName: 'DRIVA 14X32MM (PLATISK)',
        quantity: 10,
        unit: 'szt.',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 0.24,
        netValue: 2.4,
        unitGrossPrice: 0.29,
        grossValue: 2.9,
        vatValue: 0.5,
        virtualValues: { vatRate: '23%' },
      },
    ],
    summary: { totalNet: 7.8, totalVat: 1.8, totalGross: 9.6, vatBuckets: [] },
    customMetadata: { komentarzMagazyn: 'MAGAZYN SOŁTYS' },
  };

  const report = verifyDocumentMath(doc, baseTemplate);
  assert.equal(report.isVerified, true);

  const record = buildIncomingDocumentRecord({
    document: doc,
    mathReport: report,
    template: baseTemplate,
    routingPath: 'FAST_PATH',
    modelStrategy: 'gemini-3.5-flash-lite',
    routerDiagnostics: {
      nipMatched: true,
      matchedNip: '8722386467',
      supplierSource: 'NIP_EXACT',
      docTypeStatus: 'MATCHED',
      docTypeMatchedVia: 'PREFIX_OCR',
      matchedPattern: 'WZP',
      titleEditDistance: 0,
      headerFingerprintMatched: true,
    },
  });

  assert.equal(record.meta.routingPath, 'FAST_PATH');
  assert.equal(record.meta.templateVersion, 1);
  assert.equal(record.dostawca.nip, '8722386467');
  assert.equal(record.dokument.numer, 'WZP/1671/2026/D');
  assert.equal(record.tabelaPozycji.length, 2);
  assert.equal(record.tabelaPozycji[0].zWydruku['Nazwa towaru'], 'KOŁEK DO STYROPIANU 50MM');
  assert.equal(record.tabelaPozycji[0].zWydruku['Wartość w cenach sprzed. brutto'], 6.7);
  assert.equal(record.tabelaPozycji[0].wirtualneWyliczone['Stawka VAT (wirtualna)'], '23%');
  assert.equal(record.podsumowanie.razemBrutto, 9.6);
  assert.equal(record.audytMatematyczny.status, 'SPÓJNY_MATEMATYCZNIE');
  assert.equal(record.polaDodatkowe.komentarzMagazyn, 'MAGAZYN SOŁTYS');
});

test('Module 1 versioning lifecycle: new template starts DRAFT, auto-promotes after 2 verified docs, drift creates v2 DRAFT and approval deprecates v1', () => {
  const doc: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZP/1671/2026/D',
    issueDate: '27.11.2026',
    currency: 'PLN',
    seller: { name: 'NOWA HURTOWNIA SP. Z O.O.', nip: '9998887766', address: 'Dębica' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'J.m.', 'Cena netto', 'VAT', 'Wartość netto'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Cement 25kg',
        quantity: 10,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 20,
        netValue: 200,
      },
    ],
    summary: {
      totalNet: 200,
      totalVat: 46,
      totalGross: 246,
      vatBuckets: [{ vatRateLabel: '23%', vatRateDecimal: 0.23, netTotal: 200, vatTotal: 46, grossTotal: 246 }],
    },
  };

  const report = verifyDocumentMath(doc);
  assert.equal(report.isVerified, true);

  // 1st scan -> v1 DRAFT
  const v1Draft = synthesizeContractorTemplate(doc, null, report, {
    rawTitleHeader: 'WYDANIE - PRZELEW nr: WZP/1671/2026/D',
  });
  assert.equal(v1Draft.extractionRules.versioning?.schemaVersion, 1);
  assert.equal(v1Draft.extractionRules.versioning?.lifecycleStatus, 'DRAFT');
  assert.equal(v1Draft.extractionRules.versioning?.verifiedDocumentCount, 1);
  assert.ok(v1Draft.extractionRules.versioning?.documentSignature.numberPrefixes.includes('WZP'));

  // 2nd consistent 100% PASS scan -> auto-promotes v1 to ACTIVE
  const v1Active = synthesizeContractorTemplate(doc, v1Draft, report);
  assert.equal(v1Active.extractionRules.versioning?.schemaVersion, 1);
  assert.equal(v1Active.extractionRules.versioning?.lifecycleStatus, 'ACTIVE');
  assert.equal(v1Active.extractionRules.versioning?.verifiedDocumentCount, 2);

  // Drift (added Rabat %) -> creates v2 DRAFT with separate ID and FRESH layoutBlueprint, preserving v1
  const driftedDoc: ExtractedFinancialDocument = {
    ...doc,
    rawHeaders: [...doc.rawHeaders, 'Rabat %'],
  };
  const v2Draft = synthesizeContractorTemplate(driftedDoc, v1Active, report, {
    isNewVersionFromDrift: true,
  });
  assert.equal(v2Draft.extractionRules.versioning?.schemaVersion, 2);
  assert.equal(v2Draft.extractionRules.versioning?.lifecycleStatus, 'DRAFT');
  assert.notEqual(v2Draft.id, v1Active.id);
  assert.ok(v2Draft.extractionRules.layoutBlueprint?.tableStartAnchor.includes('Rabat %'));
  assert.ok(!v1Active.extractionRules.layoutBlueprint?.tableStartAnchor.includes('Rabat %'));

  // Default KEEP_PARALLEL_ACTIVE: approving v2 (different headerFingerprint) keeps v1 ACTIVE
  const parallel = approveTemplateVersion(v2Draft, [v1Active, v2Draft]);
  assert.equal(parallel.approved.extractionRules.versioning?.lifecycleStatus, 'ACTIVE');
  assert.equal(parallel.approved.extractionRules.versioning?.approvedByHuman, true);
  assert.equal(parallel.deprecatedOthers.length, 0);

  // Explicit REPLACE_PREVIOUS: approving v2 deprecates v1 (replacedByVersion: 2)
  const replaced = approveTemplateVersion(v2Draft, [v1Active, v2Draft], 'REPLACE_PREVIOUS');
  assert.equal(replaced.approved.extractionRules.versioning?.lifecycleStatus, 'ACTIVE');
  assert.equal(replaced.deprecatedOthers.length, 1);
  assert.equal(replaced.deprecatedOthers[0].id, v1Active.id);
  assert.equal(replaced.deprecatedOthers[0].extractionRules.versioning?.lifecycleStatus, 'DEPRECATED');
  assert.equal(replaced.deprecatedOthers[0].extractionRules.versioning?.replacedByVersion, 2);

  // Same headerFingerprint in KEEP_PARALLEL_ACTIVE: still deprecates old version of the same layout
  const v1SameLayoutNew: typeof v1Active = {
    ...v1Active,
    id: `${v1Active.id}_rev2`,
    extractionRules: {
      ...v1Active.extractionRules,
      versioning: {
        ...v1Active.extractionRules.versioning!,
        schemaVersion: 2,
        lifecycleStatus: 'DRAFT',
        approvedByHuman: false,
      },
    },
  };
  const sameFpRes = approveTemplateVersion(v1SameLayoutNew, [v1Active, v1SameLayoutNew]);
  assert.equal(sameFpRes.deprecatedOthers.length, 1);
  assert.equal(sameFpRes.deprecatedOthers[0].id, v1Active.id);
  assert.equal(sameFpRes.deprecatedOthers[0].extractionRules.versioning?.lifecycleStatus, 'DEPRECATED');
});

test('Module 2 buildIncomingDocumentRecord does not assign przypisanaBudowa on NEEDS_CONFIRMATION and marks budowaDoPotwierdzenia', () => {
  const baseTemplate = PRESET_CONTRACTOR_TEMPLATES.find((t) => t.id === 'tpl_8722386467_INNY')!;
  const baseDoc: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZP/1653/2026/D',
    issueDate: '2026-11-25',
    currency: 'PLN',
    seller: { name: 'OGRODNIK Ruciak i Wspólnicy Sp. J.', nip: '8722386467', address: 'Dębica' },
    buyer: { name: 'PESAM SP. Z O.O. SP. K.', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    rawHeaders: baseTemplate.columns.filter((c) => c.columnSource !== 'VIRTUAL').map((c) => c.sourceHeader),
    lineItems: [
      {
        lineNo: 1,
        productName: 'PACA PCV',
        quantity: 2,
        unit: 'szt.',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 9.97,
        netValue: 19.94,
        unitGrossPrice: 12.26,
        grossValue: 24.52,
        vatValue: 4.58,
      },
    ],
    summary: { totalNet: 19.94, totalVat: 4.58, totalGross: 24.52, vatBuckets: [] },
  };
  const routerDiagnostics = {
    nipMatched: true,
    matchedNip: '8722386467',
    supplierSource: 'NIP_EXACT' as const,
    docTypeStatus: 'MATCHED' as const,
    docTypeMatchedVia: 'PREFIX_OCR' as const,
    matchedPattern: 'WZP',
    titleEditDistance: 0,
    headerFingerprintMatched: true,
  };

  const buildForSiteMatch = (siteMatch: ExtractedFinancialDocument['siteMatch']) => {
    const docWithMatch: ExtractedFinancialDocument = { ...baseDoc, siteMatch };
    const report = verifyDocumentMath(docWithMatch, baseTemplate);
    return buildIncomingDocumentRecord({
      document: docWithMatch,
      mathReport: report,
      template: baseTemplate,
      routingPath: 'FAST_PATH',
      modelStrategy: 'gemini-3.5-flash-lite',
      routerDiagnostics,
    });
  };

  // Weak/unmatched NEEDS_CONFIRMATION without matchedSiteId
  const recWeak = buildForSiteMatch({
    rawText: 'TC',
    sourceLabel: 'Komentarz',
    matchedVia: 'UNMATCHED',
    status: 'NEEDS_CONFIRMATION',
    similarityScore: 0,
  });
  assert.equal(recWeak.polaDodatkowe.przypisanaBudowa, undefined);
  assert.equal(recWeak.polaDodatkowe.budowaId, undefined);
  assert.equal(recWeak.polaDodatkowe.budowaDoPotwierdzenia, true);
  assert.equal(recWeak.polaDodatkowe.wykrytaLokalizacja, 'TC');

  // Single-candidate suggestion with NEEDS_CONFIRMATION must still NOT assign site until confirmed
  const recSuggested = buildForSiteMatch({
    rawText: 'TC',
    sourceLabel: 'Komentarz',
    matchedSiteId: 'site_tc_debica',
    matchedSiteName: 'TC DĘBICA H400 ŚCIANA',
    matchedVia: 'SEMANTIC_AMBIGUOUS',
    status: 'NEEDS_CONFIRMATION',
    similarityScore: 0.735,
  });
  assert.equal(recSuggested.polaDodatkowe.przypisanaBudowa, undefined);
  assert.equal(recSuggested.polaDodatkowe.budowaId, undefined);
  assert.equal(recSuggested.polaDodatkowe.budowaDoPotwierdzenia, true);
  assert.equal(recSuggested.polaDodatkowe.wykrytaLokalizacja, 'TC');

  // AUTO_MATCHED assigns site normally
  const recAuto = buildForSiteMatch({
    rawText: 'TC',
    sourceLabel: 'Komentarz',
    matchedSiteId: 'site_tc_debica',
    matchedSiteName: 'TC DĘBICA H400 ŚCIANA',
    matchedVia: 'ALIAS',
    status: 'AUTO_MATCHED',
    similarityScore: 1,
  });
  assert.equal(recAuto.polaDodatkowe.przypisanaBudowa, 'TC DĘBICA H400 ŚCIANA');
  assert.equal(recAuto.polaDodatkowe.budowaId, 'site_tc_debica');
  assert.equal(recAuto.polaDodatkowe.budowaDoPotwierdzenia, undefined);

  // CONFIRMED assigns site normally
  const recConfirmed = buildForSiteMatch({
    rawText: 'TC',
    sourceLabel: 'Komentarz',
    matchedSiteId: 'site_tc_debica',
    matchedSiteName: 'TC DĘBICA H400 ŚCIANA',
    matchedVia: 'ALIAS',
    status: 'CONFIRMED',
    similarityScore: 1,
  });
  assert.equal(recConfirmed.polaDodatkowe.przypisanaBudowa, 'TC DĘBICA H400 ŚCIANA');
  assert.equal(recConfirmed.polaDodatkowe.budowaId, 'site_tc_debica');
  assert.equal(recConfirmed.polaDodatkowe.budowaDoPotwierdzenia, undefined);
});

test('BP fuel thermal WZ (null net/vat) and FV (3-decimal net price with reverse-VAT gross rounding) verify cleanly', () => {
  const bpWz: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZ/2026/12/00847',
    issueDate: '22-12-2026',
    currency: 'PLN',
    seller: { name: 'PETRO-TRANS Sp. z o.o.', nip: '872-10-45-231', address: 'Dębica' },
    buyer: { name: 'PESAM Sp. z o.o. Sp.k.', nip: '', address: 'Dębica' },
    mathMode: 'BRUTTO_DRIVEN',
    vatAggregationMode: 'EXEMPT',
    rawHeaders: [],
    lineItems: [
      {
        lineNo: 1,
        productName: 'ON (Diesel)',
        quantity: 42.15,
        unit: 'l',
        vatRateLabel: '0%',
        vatRateDecimal: 0,
        unitNetPrice: 6.29,
        netValue: 265.12,
        unitGrossPrice: 6.29,
        grossValue: 265.12,
      },
    ],
    summary: {
      totalNet: null as unknown as undefined,
      totalVat: null as unknown as undefined,
      totalGross: 265.12,
      vatBuckets: [],
    },
  };
  const wzReport = verifyDocumentMath(bpWz);
  assert.equal(wzReport.isVerified, true);

  const bpFv: ExtractedFinancialDocument = {
    documentType: 'FAKTURA_VAT',
    documentNumber: 'FV/2026/12/03381',
    issueDate: '22-12-2026',
    deliveryDate: '22-12-2026',
    currency: 'PLN',
    seller: { name: 'PETRO-TRANS Sp. z o.o.', nip: '872-10-45-231', address: 'Dębica' },
    buyer: { name: 'PESAM Sp. z o.o. Sp.k.', nip: '', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    rawHeaders: [],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Olej napędowy (ON)',
        quantity: 42.15,
        unit: 'l',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 5.114,
        netValue: 215.55,
        vatValue: 49.57,
        grossValue: 265.12,
      },
    ],
    summary: {
      totalNet: 215.55,
      totalVat: 49.57,
      totalGross: 265.12,
      vatBuckets: [{ vatRateLabel: '23%', vatRateDecimal: 0.23, netTotal: 215.55, vatTotal: 49.57, grossTotal: 265.12 }],
    },
  };
  const fvReport = verifyDocumentMath(bpFv);
  assert.equal(fvReport.isVerified, true);
  assert.equal(fvReport.hasRoundingAnnotation, true);
});
