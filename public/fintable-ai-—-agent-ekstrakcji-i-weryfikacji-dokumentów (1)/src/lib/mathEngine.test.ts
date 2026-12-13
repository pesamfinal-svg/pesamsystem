import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeNip,
  parsePolishNumber,
  parseVatRate,
  verifyDocumentMath,
} from './mathEngine';
import {
  MATH_AUDIT_SKILLS_CATALOG,
  buildAuditSkillsCatalogPrompt,
  enforceMandatoryHardInvariantSkills,
} from './mathAuditSkills';
import type { ExtractedFinancialDocument } from './types';

test('parsePolishNumber handles Polish commas, spaces, currency and accounting negatives', () => {
  assert.equal(parsePolishNumber('18,50'), 18.5);
  assert.equal(parsePolishNumber('1 234,56 zł'), 1234.56);
  assert.equal(parsePolishNumber('(49,20)'), -49.2);
  assert.equal(parsePolishNumber('23 %'), 23);
  assert.equal(parsePolishNumber('invalid'), null);
});

test('parseVatRate handles Polish VAT rates and exempt notations', () => {
  assert.deepEqual(parseVatRate('23 %'), { label: '23%', decimal: 0.23, isExempt: false });
  assert.deepEqual(parseVatRate('8%'), { label: '8%', decimal: 0.08, isExempt: false });
  assert.deepEqual(parseVatRate('zw.'), { label: 'zw.', decimal: 0, isExempt: true });
});

test('normalizeNip strips dashes, spaces and PL prefix', () => {
  assert.equal(normalizeNip('PL 872-000-66-73'), '8720006673');
  assert.equal(normalizeNip('8720004013'), '8720004013');
});

test('verifyDocumentMath verifies ŚRUBTEX WZ nr WZ/56140/2026/MAG accurately', () => {
  const srubtexWz: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZ/56140/2026/MAG',
    issueDate: '10.12.2026',
    deliveryDate: '10.12.2026',
    currency: 'PLN',
    seller: {
      name: '"ŚRUBTEX" SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ',
      nip: '8720006673',
      address: 'Drogowców 12, 39-200 Dębica',
    },
    buyer: {
      name: 'PESAM SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ SPÓŁKA KOMANDYTOWA',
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
      {
        lineNo: 2,
        productName: 'Nasadka magn. do wkręt. 1/4" 8x48 YATO',
        quantity: 1,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 3.0,
        netValue: 3.0,
      },
    ],
    summary: {
      totalNet: 40.0,
      totalVat: 9.2,
      totalGross: 49.2,
      vatBuckets: [
        { vatRateLabel: '23%', vatRateDecimal: 0.23, netTotal: 40.0, vatTotal: 9.2, grossTotal: 49.2 },
      ],
    },
  };

  const report = verifyDocumentMath(srubtexWz);
  assert.equal(report.isVerified, true);
  assert.equal(report.computedTotalNet, 40.0);
  assert.equal(report.computedTotalVat, 9.2);
  assert.equal(report.computedTotalGross, 49.2);
  assert.equal(report.deltaNet, 0);
  assert.equal(report.deltaVat, 0);
  assert.equal(report.deltaGross, 0);
});

test('verifyDocumentMath verifies BRUTTO_DRIVEN receipt (Paragon) with reverse VAT', () => {
  const paragon: ExtractedFinancialDocument = {
    documentType: 'PARAGON',
    documentNumber: 'PAR/2026/1192',
    issueDate: '10.12.2026',
    currency: 'PLN',
    seller: { name: 'Hurtownia Alfa', nip: '1112223344', address: 'Warszawa' },
    buyer: { name: 'Klient detaliczny', nip: 'BRAK', address: '' },
    mathMode: 'BRUTTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: ['Nazwa', 'Ilość', 'Cena brutto', 'VAT', 'Wartość brutto'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Tarcza tnąca 125mm',
        quantity: 3,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitGrossPrice: 12.3,
        grossValue: 36.9,
      },
    ],
    summary: {
      totalNet: 30.0,
      totalVat: 6.9,
      totalGross: 36.9,
      vatBuckets: [],
    },
  };

  const report = verifyDocumentMath(paragon);
  assert.equal(report.isVerified, true);
  assert.equal(report.computedTotalNet, 30.0);
  assert.equal(report.computedTotalVat, 6.9);
  assert.equal(report.computedTotalGross, 36.9);
});

test('verifyDocumentMath verifies KOREKTA with negative quantities', () => {
  const korekta: ExtractedFinancialDocument = {
    documentType: 'KOREKTA',
    documentNumber: 'FK/2026/088',
    issueDate: '10.12.2026',
    currency: 'PLN',
    seller: { name: 'Dostawca Sp. z o.o.', nip: '5556667788', address: 'Kraków' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: ['Poz', 'Towar', 'Ilość', 'Cena netto', 'Wartość netto', 'VAT'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Zwrot: Śruba M10x40',
        quantity: -5,
        unit: 'op',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 20.0,
        netValue: -100.0,
      },
    ],
    summary: {
      totalNet: -100.0,
      totalVat: -23.0,
      totalGross: -123.0,
      vatBuckets: [
        { vatRateLabel: '23%', vatRateDecimal: 0.23, netTotal: -100.0, vatTotal: -23.0, grossTotal: -123.0 },
      ],
    },
  };

  const report = verifyDocumentMath(korekta);
  assert.equal(report.isVerified, true);
});

test('verifyDocumentMath catches arithmetic mismatch on forged/OCR-corrupted invoice', () => {
  const brokenDoc: ExtractedFinancialDocument = {
    documentType: 'FAKTURA_VAT',
    documentNumber: 'FV/2026/ERR',
    issueDate: '10.12.2026',
    currency: 'PLN',
    seller: { name: 'Test Sp. z o.o.', nip: '9998887766', address: 'Poznań' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: ['Nazwa', 'Ilość', 'Cena netto', 'Wartość netto', 'VAT'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Klej montażowy',
        quantity: 4,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 15.0,
        netValue: 61.5, // Should be 60.00!
      },
    ],
    summary: {
      totalNet: 61.5,
      totalVat: 14.15,
      totalGross: 75.65,
      vatBuckets: [],
    },
  };

  const report = verifyDocumentMath(brokenDoc);
  assert.equal(report.isVerified, false);
  assert.equal(report.documentStatus, 'BŁĄD_DO_WERYFIKACJI');
  assert.ok(report.checks.some((c) => !c.passed && c.lineNo === 1));
});

test('verifyDocumentMath classifies vendor unit-price rounding (ROUNDING_AMPLIFIED_BY_QUANTITY) as SPÓJNY_MATEMATYCZNIE', () => {
  const docFromScreenshot: ExtractedFinancialDocument = {
    documentType: 'FAKTURA_VAT',
    documentNumber: 'FV/2026/ROUND-OK',
    issueDate: '10.12.2026',
    currency: 'PLN',
    seller: { name: 'Dostawca Paliw / Detal Sp. z o.o.', nip: '1234567890', address: 'Warszawa' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'J.m.', 'Cena netto', 'Wartość netto', 'VAT', 'Kwota VAT', 'Wartość brutto'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Pozycja 1 (0,38 brutto/szt)',
        quantity: 76,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 0.31,
        netValue: 23.56,
        vatValue: 5.32,
        grossValue: 28.88,
      },
      {
        lineNo: 2,
        productName: 'Pozycja 2 (0,38 brutto/szt)',
        quantity: 500,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 0.31,
        netValue: 155.0,
        vatValue: 35.0,
        grossValue: 190.0,
      },
      {
        lineNo: 3,
        productName: 'Pozycja 3 (0,38 brutto/szt)',
        quantity: 424,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 0.31,
        netValue: 131.44,
        vatValue: 29.68,
        grossValue: 161.12,
      },
      {
        lineNo: 4,
        productName: 'Pozycja 4 (dokładna)',
        quantity: 2,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 3.79,
        netValue: 7.58,
        vatValue: 1.74,
        grossValue: 9.32,
      },
    ],
    summary: {
      totalNet: 317.58,
      totalVat: 71.74,
      totalGross: 389.32,
      vatBuckets: [
        { vatRateLabel: '23%', vatRateDecimal: 0.23, netTotal: 317.58, vatTotal: 71.74, grossTotal: 389.32 },
      ],
    },
  };

  const report = verifyDocumentMath(docFromScreenshot);
  assert.equal(report.isVerified, true);
  assert.equal(report.documentStatus, 'SPÓJNY_MATEMATYCZNIE');
  assert.equal(report.hasRoundingAnnotation, true);
  assert.equal(report.roundingInfoCount, 4); // 3 lines + 1 VAT bucket
  const vat1 = report.checks.find((c) => c.id === 'line-vat-1');
  assert.equal(vat1?.severity, 'INFO');
  assert.equal(vat1?.reasonCode, 'ROUNDING_AMPLIFIED_BY_QUANTITY');
  assert.equal(vat1?.passed, true);
  const bucketVat = report.checks.find((c) => c.id === 'bucket-vat-0');
  assert.equal(bucketVat?.severity, 'INFO');
  assert.equal(bucketVat?.passed, true);
});

test('verifyDocumentMath escalates to BŁĄD_DO_WERYFIKACJI when a hard invariant fails by 0.01 PLN', () => {
  const docWithHardError: ExtractedFinancialDocument = {
    documentType: 'FAKTURA_VAT',
    documentNumber: 'FV/2026/HARD-ERR',
    issueDate: '10.12.2026',
    currency: 'PLN',
    seller: { name: 'Dostawca', nip: '1234567890', address: 'Warszawa' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'Cena netto', 'Netto', 'VAT', 'Brutto'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Pozycja 1',
        quantity: 76,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 0.31,
        netValue: 23.56,
        vatValue: 5.32,
        grossValue: 28.89, // Hard invariant breach by 1 grosz! (23.56 + 5.32 = 28.88)
      },
    ],
    summary: {
      totalNet: 23.56,
      totalVat: 5.32,
      totalGross: 28.88,
      vatBuckets: [],
    },
  };

  const report = verifyDocumentMath(docWithHardError);
  assert.equal(report.isVerified, false);
  assert.equal(report.documentStatus, 'BŁĄD_DO_WERYFIKACJI');
});

test('verifyDocumentMath rejects VAT mismatch when exceeding 0.005 * qty or failing cause test', () => {
  const docCauseFail: ExtractedFinancialDocument = {
    documentType: 'FAKTURA_VAT',
    documentNumber: 'FV/2026/CAUSE-FAIL',
    issueDate: '10.12.2026',
    currency: 'PLN',
    seller: { name: 'Dostawca', nip: '1234567890', address: 'Warszawa' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'Cena netto', 'Netto', 'VAT', 'Brutto'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Pozycja z błędnym VAT',
        quantity: 100,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 1.0,
        netValue: 100.0,
        vatValue: 22.0, // Should be 23.00; 1.22 / 1.23 = 0.99 != 1.00 AND 1.00 > 0.50
        grossValue: 122.0,
      },
    ],
    summary: {
      totalNet: 100.0,
      totalVat: 22.0,
      totalGross: 122.0,
      vatBuckets: [],
    },
  };

  const report = verifyDocumentMath(docCauseFail);
  assert.equal(report.isVerified, false);
  assert.equal(report.documentStatus, 'BŁĄD_DO_WERYFIKACJI');
  const vatCheck = report.checks.find((c) => c.id === 'line-vat-1');
  assert.equal(vatCheck?.severity, 'ERROR');
  assert.equal(vatCheck?.reasonCode, 'CAUSE_TEST_FAILED');
});

test('verifyDocumentMath preserves declared PER_BUCKET mode on 1-row NETTO_DRIVEN WZ (CMB Dębica)', () => {
  const cmbWz: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZT/330/11/2026/DE',
    issueDate: '2026-11-06',
    currency: 'PLN',
    seller: { name: 'CMB DĘBICA SP. Z O.O.', nip: '8722410651', address: 'Dębica' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: ['Lp.', 'Nazwa towaru/usługi', 'PKWiU', 'Ilość', 'j.m.', 'Cena netto', 'VAT', 'Wartość netto'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'PAPA PODKŁADOWA NEXLER PYE G40',
        quantity: 7.5,
        unit: 'mkw',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 19.39,
        netValue: 145.43,
        vatValue: 33.45,
        grossValue: 178.88,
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

  const report = verifyDocumentMath(cmbWz);
  assert.equal(report.isVerified, true);
  assert.equal(report.vatAggregationDetected, 'PER_BUCKET');
});

test('verifyDocumentMath verifies Ogrodnik WZP/1671/2026/D where 10 x 0.54 netto / 0.67 brutto yields 0.06 VAT diff within exact 0.005*(1+r)*qty+0.005 bound', () => {
  const wzp1671: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZP/1671/2026/D',
    issueDate: '2026-11-27',
    currency: 'PLN',
    seller: { name: 'Ogrodnik Ruciak i Wspólnicy Sp.J.', nip: '8722386467', address: 'Dębica' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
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
      },
    ],
    summary: {
      totalNet: 7.8,
      totalVat: 1.8,
      totalGross: 9.6,
      vatBuckets: [],
    },
  };

  const report = verifyDocumentMath(wzp1671);
  assert.equal(report.isVerified, true);
  assert.equal(report.documentStatus, 'SPÓJNY_MATEMATYCZNIE');
  assert.equal(report.hasRoundingAnnotation, true);
  assert.equal(report.deltaNet, 0);
  assert.equal(report.deltaVat, 0);
  assert.equal(report.deltaGross, 0);
  const vat1 = report.checks.find((c) => c.id === 'line-vat-1');
  assert.equal(vat1?.passed, true);
  assert.equal(vat1?.severity, 'INFO');
  assert.equal(vat1?.reasonCode, 'ROUNDING_AMPLIFIED_BY_QUANTITY');
});

test('LINE_NET_DISCOUNT_ON_UNIT_PRICE verifies ERP unit-rounded discounts while default LINE_NET_QTY_X_PRICE rejects them', () => {
  // qty=10, unitNetPrice=1.33, discount=7%
  // Unit-rounded ERP: round2(1.33 * 0.93) = 1.24 -> 10 * 1.24 = 12.40
  // Standard line-level: round2(10 * 1.33 * 0.93) = 12.37 (diff 0.03)
  const doc: ExtractedFinancialDocument = {
    documentType: 'FAKTURA_VAT',
    documentNumber: 'FV/2026/DISC-UNIT',
    issueDate: '2026-12-01',
    currency: 'PLN',
    seller: { name: 'Hurtownia Rabatowa Sp. z o.o.', nip: '1112223344', address: 'Kraków' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'Cena netto', 'Rabat %', 'Wartość netto', 'VAT'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Kołek rozporowy 8x60',
        quantity: 10,
        unit: 'op',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 1.33,
        discountPercent: 7,
        netValue: 12.4,
      },
    ],
    summary: {
      totalNet: 12.4,
      totalVat: 2.85,
      totalGross: 15.25,
      vatBuckets: [
        { vatRateLabel: '23%', vatRateDecimal: 0.23, netTotal: 12.4, vatTotal: 2.85, grossTotal: 15.25 },
      ],
    },
  };

  // Default strict line-level discount must FAIL (no silent global loosening)
  const defaultReport = verifyDocumentMath(doc);
  assert.equal(defaultReport.isVerified, false);
  assert.equal(defaultReport.checks.find((c) => c.id === 'line-net-1')?.skillId, 'LINE_NET_QTY_X_PRICE');

  // Contractor-specific LINE_NET_DISCOUNT_ON_UNIT_PRICE must PASS 100%
  const skillReport = verifyDocumentMath(doc, ['LINE_NET_DISCOUNT_ON_UNIT_PRICE']);
  assert.equal(skillReport.isVerified, true);
  assert.equal(skillReport.documentStatus, 'SPÓJNY_MATEMATYCZNIE');
  assert.equal(
    skillReport.checks.find((c) => c.id === 'line-net-1')?.skillId,
    'LINE_NET_DISCOUNT_ON_UNIT_PRICE'
  );
  assert.ok(skillReport.activeAuditSkills?.includes('LINE_NET_DISCOUNT_ON_UNIT_PRICE'));
});

test('LINE_NET_HIDDEN_4DP_UNIT_PRICE accepts true 4dp ERP prices (0.5447 printed as 0.54) and still rejects OCR typos', () => {
  const valid4dpDoc: ExtractedFinancialDocument = {
    documentType: 'FAKTURA_VAT',
    documentNumber: 'FV/2026/4DP-OK',
    issueDate: '2026-12-01',
    currency: 'PLN',
    seller: { name: 'ERP 4DP Sp. z o.o.', nip: '2223334455', address: 'Rzeszów' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'Cena netto', 'Wartość netto', 'VAT'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Wkręt G-K 3,5x25',
        quantity: 100,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 0.54, // Hidden ERP price: 0.5447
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

  // Strict default skill rejects 54.47 != 54.00
  const strictReport = verifyDocumentMath(valid4dpDoc);
  assert.equal(strictReport.isVerified, false);

  // Enabled LINE_NET_HIDDEN_4DP_UNIT_PRICE accepts with INFO because round2(54.47/100) == 0.54
  const hidden4dpReport = verifyDocumentMath(valid4dpDoc, ['LINE_NET_HIDDEN_4DP_UNIT_PRICE']);
  assert.equal(hidden4dpReport.isVerified, true);
  assert.equal(hidden4dpReport.documentStatus, 'SPÓJNY_MATEMATYCZNIE');
  const netChk = hidden4dpReport.checks.find((c) => c.id === 'line-net-1');
  assert.equal(netChk?.passed, true);
  assert.equal(netChk?.severity, 'INFO');
  assert.equal(netChk?.skillId, 'LINE_NET_HIDDEN_4DP_UNIT_PRICE');

  // OCR typo: netValue=56.00 -> implied unit price 0.56 != 0.54 -> MUST FAIL even with 4DP skill
  const typoDoc: ExtractedFinancialDocument = {
    ...valid4dpDoc,
    lineItems: [{ ...valid4dpDoc.lineItems[0], netValue: 56.0 }],
    summary: {
      totalNet: 56.0,
      totalVat: 12.88,
      totalGross: 68.88,
      vatBuckets: [
        { vatRateLabel: '23%', vatRateDecimal: 0.23, netTotal: 56.0, vatTotal: 12.88, grossTotal: 68.88 },
      ],
    },
  };
  const typoReport = verifyDocumentMath(typoDoc, ['LINE_NET_HIDDEN_4DP_UNIT_PRICE']);
  assert.equal(typoReport.isVerified, false);
  assert.equal(typoReport.documentStatus, 'BŁĄD_DO_WERYFIKACJI');
});

test('LINE_VAT_STRICT_NET_X_RATE explicitly rejects unit-price rounding unless LINE_VAT_ROUNDED_UNIT_GROSS_PAIR is active', () => {
  const doc: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZP/1671/2026/D',
    issueDate: '2026-11-27',
    currency: 'PLN',
    seller: { name: 'Ogrodnik Ruciak', nip: '8722386467', address: 'Dębica' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    rawHeaders: ['Lp', 'Nazwa', 'Ilość', 'Cena netto', 'Netto', 'Cena brutto', 'Brutto', 'VAT'],
    lineItems: [
      {
        lineNo: 1,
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
      },
    ],
    summary: { totalNet: 5.4, totalVat: 1.3, totalGross: 6.7, vatBuckets: [] },
  };

  // Explicit strict VAT template (without LINE_VAT_ROUNDED_UNIT_GROSS_PAIR) MUST reject 1.30 vs 1.24
  const strictVatReport = verifyDocumentMath(doc, [
    'LINE_NET_QTY_X_PRICE',
    'LINE_GROSS_QTY_X_PRICE',
    'LINE_VAT_STRICT_NET_X_RATE',
  ]);
  assert.equal(strictVatReport.isVerified, false);
  assert.equal(
    strictVatReport.checks.find((c) => c.id === 'line-vat-1')?.skillId,
    'LINE_VAT_STRICT_NET_X_RATE'
  );

  // Contractor template with LINE_VAT_ROUNDED_UNIT_GROSS_PAIR passes 100%
  const pairReport = verifyDocumentMath(doc, [
    'LINE_NET_QTY_X_PRICE',
    'LINE_GROSS_QTY_X_PRICE',
    'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR',
  ]);
  assert.equal(pairReport.isVerified, true);
  assert.equal(
    pairReport.checks.find((c) => c.id === 'line-vat-1')?.skillId,
    'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR'
  );
});

test('enforceMandatoryHardInvariantSkills prevents AI from disabling hard accounting invariants', () => {
  const docWithBrokenSum: ExtractedFinancialDocument = {
    documentType: 'FAKTURA_VAT',
    documentNumber: 'FV/2026/GUARD',
    issueDate: '2026-12-01',
    currency: 'PLN',
    seller: { name: 'Test', nip: '3334445566', address: 'Warszawa' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    rawHeaders: ['Lp', 'Nazwa', 'Ilość', 'Cena netto', 'Netto', 'VAT', 'Brutto'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Towar A',
        quantity: 2,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 10.0,
        netValue: 20.0,
        vatValue: 4.6,
        grossValue: 24.61, // 1 grosz hard invariant breach!
      },
    ],
    summary: { totalNet: 20.0, totalVat: 4.6, totalGross: 24.6, vatBuckets: [] },
  };

  // Even if AI passes ONLY ['LINE_NET_QTY_X_PRICE'], hard invariants are re-injected
  const enforced = enforceMandatoryHardInvariantSkills(docWithBrokenSum, ['LINE_NET_QTY_X_PRICE']);
  assert.ok(enforced.includes('LINE_IDENTITY_NET_PLUS_VAT_EQ_GROSS'));
  assert.ok(enforced.includes('DOC_IDENTITY_TOTAL_NET_PLUS_VAT_EQ_GROSS'));
  assert.ok(enforced.includes('DOC_SUM_GROSS_EQ_TOTAL_GROSS'));

  const report = verifyDocumentMath(docWithBrokenSum, ['LINE_NET_QTY_X_PRICE']);
  assert.equal(report.isVerified, false);
  assert.equal(report.documentStatus, 'BŁĄD_DO_WERYFIKACJI');
});

test('buildAuditSkillsCatalogPrompt exposes every catalog skill ID to the first-scan AI model', () => {
  const promptText = buildAuditSkillsCatalogPrompt();
  for (const skill of MATH_AUDIT_SKILLS_CATALOG) {
    assert.ok(promptText.includes(skill.id), `Missing ${skill.id} in catalog prompt`);
  }
});

test('missing row breaks vertical sums without falsely turning valid Poz. 1 unit-price rounding into HARD_INVARIANT_MISMATCH', () => {
  const partialWzp1671: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZP/1671/2026/D',
    issueDate: '2026-11-27',
    currency: 'PLN',
    seller: { name: 'Ogrodnik Ruciak', nip: '8722386467', address: 'Dębica' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    rawHeaders: ['Lp', 'Nazwa', 'Ilość', 'Cena netto', 'Netto', 'Cena brutto', 'Brutto', 'VAT'],
    lineItems: [
      {
        lineNo: 1,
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
      },
      // Poz. 2 (2.40 netto / 0.50 VAT / 2.90 brutto) intentionally omitted to simulate OCR skip
    ],
    summary: { totalNet: 7.8, totalVat: 1.8, totalGross: 9.6, vatBuckets: [] },
  };

  const report = verifyDocumentMath(partialWzp1671, [
    'LINE_NET_QTY_X_PRICE',
    'LINE_GROSS_QTY_X_PRICE',
    'LINE_IDENTITY_NET_PLUS_VAT_EQ_GROSS',
    'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR',
  ]);
  assert.equal(report.isVerified, false);
  assert.equal(report.documentStatus, 'BŁĄD_DO_WERYFIKACJI');
  // Poz. 1 itself is mathematically valid — must NOT be falsely marked HARD_INVARIANT_MISMATCH!
  const vat1 = report.checks.find((c) => c.id === 'line-vat-1');
  assert.equal(vat1?.passed, true);
  assert.equal(vat1?.severity, 'INFO');
  assert.equal(vat1?.reasonCode, 'ROUNDING_AMPLIFIED_BY_QUANTITY');
  // Real errors are strictly the vertical sums missing Row 2 (2.40 / 0.50 / 2.90)
  assert.equal(report.checks.find((c) => c.id === 'doc-total-net')?.passed, false);
  assert.equal(report.checks.find((c) => c.id === 'doc-total-vat')?.passed, false);
  assert.equal(report.checks.find((c) => c.id === 'doc-sum-line-gross')?.passed, false);
});

test('parseVatRate and verifyDocumentMath handle KSeF compound VAT labels ("23% lub 22%", "8% lub 7%") with 100% PASS', () => {
  assert.deepEqual(parseVatRate('23% lub 22%'), { label: '23%', decimal: 0.23, isExempt: false });
  assert.deepEqual(parseVatRate('8% lub 7%'), { label: '8%', decimal: 0.08, isExempt: false });
  assert.deepEqual(parseVatRate('5% lub 3%'), { label: '5%', decimal: 0.05, isExempt: false });
  assert.deepEqual(parseVatRate('zw'), { label: 'zw', decimal: 0, isExempt: true });

  const ksefFa3063: ExtractedFinancialDocument = {
    documentType: 'FAKTURA_VAT',
    documentNumber: 'FA/3063/2026/D',
    issueDate: '2026-11-24',
    currency: 'PLN',
    seller: { name: 'Ogrodnik Ruciak i Wspólnicy Sp.J.', nip: '8722386467', address: 'Dębica' },
    buyer: { name: '"PESAM" SP. Z O. O. SP. KOMANDYTOWA', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: [
      'Lp.',
      'Nazwa towaru lub usługi',
      'Cena jedn. netto',
      'Ilość',
      'Jedn.',
      'Stawka podatku',
      'Wartość sprzedaży netto',
      'GTIN',
      'PKWiU',
    ],
    lineItems: [
      {
        lineNo: 1,
        productName: 'TAŚMA TYNKARSKA POMARAŃCZOWA 48x50',
        quantity: 2,
        unit: 'szt.',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 12.6,
        netValue: 25.2,
        customFields: { GTIN: '5903418304638' },
      },
      {
        lineNo: 2,
        productName: 'RĘKAWICE OCIEPLANE POMARAŃCZOWE R10',
        quantity: 6,
        unit: 'par',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 3.17,
        netValue: 19.02,
        customFields: { GTIN: '4260051751146' },
      },
      {
        lineNo: 3,
        productName: 'SZCZOTKA ULICÓWKA 30cm WŁOSIE SYNT. Z UCHWYTEM',
        quantity: 1,
        unit: 'szt.',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 12.19,
        netValue: 12.19,
        customFields: { GTIN: '5906775150344' },
      },
      {
        lineNo: 4,
        productName: 'PŁYN DO SPRYSKIWACZY ZIMOWY 5L',
        quantity: 2,
        unit: 'szt.',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 16.945,
        netValue: 33.89,
        customFields: { GTIN: '2000000035758' },
      },
    ],
    summary: {
      totalNet: 90.3,
      totalVat: 20.77,
      totalGross: 111.07,
      vatBuckets: [
        {
          vatRateLabel: '23% lub 22%',
          vatRateDecimal: parseVatRate('23% lub 22%').decimal,
          netTotal: 90.3,
          vatTotal: 20.77,
          grossTotal: 111.07,
        },
      ],
    },
  };

  const report = verifyDocumentMath(ksefFa3063);
  assert.equal(report.isVerified, true);
  assert.equal(report.documentStatus, 'SPÓJNY_MATEMATYCZNIE');
  assert.equal(report.computedTotalNet, 90.3);
  assert.equal(report.computedTotalVat, 20.77);
  assert.equal(report.computedTotalGross, 111.07);
});



