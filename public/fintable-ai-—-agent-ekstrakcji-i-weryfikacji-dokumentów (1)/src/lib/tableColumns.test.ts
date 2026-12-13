import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOrderedTableColumns } from './tableColumns';
import type { ExtractedFinancialDocument } from './types';

test('buildOrderedTableColumns keeps Ogrodnik WZ physical columns in exact paper order and puts virtual Stawka VAT at the end', () => {
  const doc: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZP/1601/2026/D',
    issueDate: '2026-11-12',
    currency: 'PLN',
    seller: { name: 'Ogrodnik Ruciak i Wspólnicy Sp.J.', nip: '8722386467', address: '' },
    buyer: { name: 'PESAM', nip: '8720004013', address: '' },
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
        codePkwiu: '53578',
        productName: 'KŁÓDKA GERDA KSW S40',
        quantity: 1,
        unit: 'szt.',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 30.05,
        netValue: 30.05,
        unitGrossPrice: 36.96,
        grossValue: 36.96,
        vatValue: 6.91,
      },
    ],
    summary: {
      totalNet: 30.05,
      totalVat: 6.91,
      totalGross: 36.96,
      vatBuckets: [],
    },
  };

  const cols = buildOrderedTableColumns(doc);
  assert.deepEqual(
    cols.map((c) => c.field),
    [
      'lineNo',
      'codePkwiu',
      'productName',
      'quantity',
      'unit',
      'unitNetPrice',
      'netValue',
      'unitGrossPrice',
      'grossValue',
      'vatValue',
      'vatRate',
    ]
  );

  // First 10 columns come from physical document, last column (vatRate) is virtual
  assert.equal(
    cols.slice(0, 10).every((c) => !c.isVirtual),
    true
  );
  assert.equal(cols[10].field, 'vatRate');
  assert.equal(cols[10].isVirtual, true);
  assert.ok(cols[10].virtualFormulaHint?.includes('6,91 ÷ 30,05 = 23%'));
});

test('buildOrderedTableColumns keeps physical columns first and adds virtual net/vat columns at end for BRUTTO_DRIVEN receipt', () => {
  const receipt: ExtractedFinancialDocument = {
    documentType: 'PARAGON',
    documentNumber: 'PAR/10/2026',
    issueDate: '2026-11-12',
    currency: 'PLN',
    seller: { name: 'Sklep', nip: '1111111111', address: '' },
    buyer: { name: '', nip: '', address: '' },
    mathMode: 'BRUTTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: ['Nazwa', 'Ilość', 'Cena brutto', 'Wartość brutto', 'PTU'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Wkręty',
        quantity: 2,
        unit: 'op',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitGrossPrice: 12.3,
        grossValue: 24.6,
        netValue: 20.0,
        vatValue: 4.6,
      },
    ],
    summary: { totalNet: 20, totalVat: 4.6, totalGross: 24.6, vatBuckets: [] },
  };

  const cols = buildOrderedTableColumns(receipt);
  assert.deepEqual(
    cols.map((c) => c.field),
    ['lineNo', 'productName', 'quantity', 'unitGrossPrice', 'grossValue', 'vatRate', 'unit', 'netValue', 'vatValue']
  );
  assert.equal(cols.find((c) => c.field === 'vatRate')?.isVirtual, false);
  assert.equal(cols.find((c) => c.field === 'netValue')?.isVirtual, true);
  assert.equal(cols.find((c) => c.field === 'vatValue')?.isVirtual, true);
});

test('buildOrderedTableColumns preserves arbitrary non-standard document columns in exact paper order', () => {
  const customDoc: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZ/CUSTOM/1',
    issueDate: '2026-12-11',
    currency: 'PLN',
    seller: { name: 'Dostawca', nip: '1234567890', address: '' },
    buyer: { name: 'PESAM', nip: '8720004013', address: '' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: ['Lp.', 'Nazwa', 'Nr partii', 'Ilość', 'j.m.', 'Cena netto', 'Wartość netto', 'Kaucja'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Zaprawa',
        quantity: 10,
        unit: 'work.',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 20,
        netValue: 200,
        customFields: { 'Nr partii': 'A-99', Kaucja: '50,00' },
      },
    ],
    summary: { totalNet: 200, totalVat: 46, totalGross: 246, vatBuckets: [] },
  };

  const cols = buildOrderedTableColumns(customDoc);
  assert.deepEqual(
    cols.map((c) => (c.field === 'custom' ? `custom:${c.customKey}` : c.field)),
    [
      'lineNo',
      'productName',
      'custom:Nr partii',
      'quantity',
      'unit',
      'unitNetPrice',
      'netValue',
      'custom:Kaucja',
      'vatRate',
    ]
  );
  assert.equal(cols.find((c) => c.customKey === 'Nr partii')?.isVirtual, false);
  assert.equal(cols.find((c) => c.customKey === 'Kaucja')?.isVirtual, false);
  assert.equal(cols.find((c) => c.field === 'vatRate')?.isVirtual, true);
});

test('buildOrderedTableColumns uses AI-mapped printed headers and explicit VIRTUAL columns from template JSON', () => {
  const doc: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZT/330/11/2026/DE',
    issueDate: '2026-11-06',
    currency: 'PLN',
    seller: { name: 'CMB DĘBICA', nip: '8722410651', address: '' },
    buyer: { name: 'PESAM', nip: '8720004013', address: '' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: ['Liczba pozycji', 'Nazwa', 'Ilość', 'j.m.', 'Cena netto', 'VAT', 'Wartość netto'],
    proposedColumns: [
      {
        sourceHeader: 'Liczba pozycji',
        canonicalField: 'lineNo',
        dataType: 'integer',
        required: true,
        verbalRule: 'Numer wiersza na wydruku',
        columnSource: 'PRINTED',
      },
      {
        sourceHeader: 'Kwota VAT (wirtualna)',
        canonicalField: 'vatValue',
        dataType: 'currency',
        required: false,
        verbalRule: 'Kwota VAT wyliczona przez JS',
        columnSource: 'VIRTUAL',
        formulaExpression: 'round2(netValue * vatRateDecimal)',
      },
      {
        sourceHeader: 'Wartość brutto (wirtualna)',
        canonicalField: 'grossValue',
        dataType: 'currency',
        required: false,
        verbalRule: 'Wartość brutto wyliczona przez JS',
        columnSource: 'VIRTUAL',
        formulaExpression: 'round2(netValue + vatValue)',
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
        virtualValues: { vatValue: 33.45, grossValue: 178.88 },
      },
    ],
    summary: { totalNet: 145.43, totalVat: 33.45, totalGross: 178.88, vatBuckets: [] },
  };

  const cols = buildOrderedTableColumns(doc);
  assert.deepEqual(
    cols.map((c) => c.field),
    ['lineNo', 'productName', 'quantity', 'unit', 'unitNetPrice', 'vatRate', 'netValue', 'vatValue', 'grossValue']
  );
  assert.equal(cols[0].sourceHeader, 'Liczba pozycji');
  assert.equal(cols[0].isVirtual, false);
  assert.equal(cols[7].field, 'vatValue');
  assert.equal(cols[7].isVirtual, true);
  assert.equal(cols[7].virtualFormulaHint, 'round2(netValue * vatRateDecimal)');
  assert.equal(cols[8].field, 'grossValue');
  assert.equal(cols[8].isVirtual, true);
  assert.equal(cols[8].virtualFormulaHint, 'round2(netValue + vatValue)');
});

