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

  // Drift (added Rabat %) -> creates v2 DRAFT with separate ID, preserving v1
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

  // Human approves v2 -> v2 becomes ACTIVE, v1 becomes DEPRECATED (replacedByVersion: 2)
  const { approved, deprecatedOthers } = approveTemplateVersion(v2Draft, [v1Active, v2Draft]);
  assert.equal(approved.extractionRules.versioning?.lifecycleStatus, 'ACTIVE');
  assert.equal(approved.extractionRules.versioning?.approvedByHuman, true);
  assert.equal(deprecatedOthers.length, 1);
  assert.equal(deprecatedOthers[0].id, v1Active.id);
  assert.equal(deprecatedOthers[0].extractionRules.versioning?.lifecycleStatus, 'DEPRECATED');
  assert.equal(deprecatedOthers[0].extractionRules.versioning?.replacedByVersion, 2);
});
