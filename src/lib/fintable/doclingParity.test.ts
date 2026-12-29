import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTemplateGuidancePrompt,
  normalizeDoclingDocument,
} from './doclingNormalization';
import { detectDocumentShortage } from './documentEnrichmentJs';
import { buildIncomingDocumentRecord } from './incomingDocumentBuilder';
import { checkHeaderFingerprint, computeHeaderFingerprint } from './incomingRouter';
import { verifyDocumentMath } from './mathEngine';
import { synthesizeContractorTemplate } from './templateSynthesizer';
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
