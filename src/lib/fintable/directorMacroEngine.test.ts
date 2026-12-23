import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUnifiedDirectorRows,
  executeDirectorMacro,
} from './directorMacroEngine';
import {
  DirectorMacroStepSchema,
  MacroAssistantResponseSchema,
} from './directorMacroSchema';
import type {
  DirectorStandaloneInvoiceRecord,
  SettlementReportRecord,
} from './types';

function makeMockReport(overrides?: Partial<SettlementReportRecord>): SettlementReportRecord {
  return {
    id: 'sr_1',
    formatVersion: 'QDLATY_SETTLEMENT_REPORT_V1',
    createdAtIso: '2026-11-15T10:00:00.000Z',
    updatedAtIso: '2026-11-15T10:00:00.000Z',
    meta: {
      runId: 'run_1',
      monthKey: '2026-11',
      siteName: 'TC DĘBICA',
      supplierNip: '1234567890',
      supplierName: 'Ogrodnik Sp.j.',
      schemaId: 'sch_1',
      schemaVersion: 1,
      schemaName: 'Standard',
      executorModel: 'test',
      invoiceIds: ['doc_1'],
      invoiceNumbers: ['FA/1/2026'],
      wzIdsMatched: ['wz_1'],
      wzNumbersMatched: ['WZ/1/2026'],
      wzIdsUnmatched: [],
      wzNumbersUnmatched: [],
    },
    kategoryzacja: {
      statusOgolny: 'GOTOWE',
      liczbaFaktur: 1,
      liczbaWzSparowanych: 1,
      liczbaWzNiepolaczonych: 0,
      liczbaPozycjiFv: 2,
      liczbaPozycjiSparowanych: 2,
      liczbaPozycjiZRabatem: 0,
      liczbaProblemow: 0,
      liczbaResztekWz: 0,
      kategorieMaterialow: [],
    },
    bilans: {
      sumaFakturNetto: 1200,
      sumaFakturBrutto: 1476,
      sumaSparowanychWzNetto: 1000,
      roznicaFvMinusWzNetto: 200,
      zaoszczedzonyRabatNetto: 0,
      sredniRabatProcent: null,
      iloscPozycjiLaczna: 2,
    },
    powiazaniaPozycji: [
      {
        id: 'line_1',
        invoiceId: 'doc_1',
        invoiceNumber: 'FA/1/2026',
        invoiceLineLp: 1,
        invoiceProductName: 'Płyta G-K 12,5',
        invoiceQuantity: 10,
        invoiceUnit: 'szt',
        invoiceNetValue: 1000,
        wzSources: [
          {
            wzId: 'wz_1',
            wzNumber: 'WZ/1/2026',
            wzLineLp: 1,
            wzProductName: 'Płyta G-K',
            wzQuantityAllocated: 10,
            wzUnit: 'szt',
            wzNetValueAllocated: 800,
          },
        ],
        wzTotalQtyMatched: 10,
        wzTotalNetMatched: 800,
        differenceNet: 200,
        status: 'PRICE_DIFFERENCE',
      },
      {
        id: 'line_2',
        invoiceId: 'doc_1',
        invoiceNumber: 'FA/1/2026',
        invoiceLineLp: 2,
        invoiceProductName: 'Wiadro budowlane',
        invoiceQuantity: 4,
        invoiceUnit: 'szt',
        invoiceNetValue: 200,
        wzSources: [
          {
            wzId: 'wz_1',
            wzNumber: 'WZ/1/2026',
            wzLineLp: 2,
            wzProductName: 'Wiadro',
            wzQuantityAllocated: 4,
            wzUnit: 'szt',
            wzNetValueAllocated: 200,
          },
        ],
        wzTotalQtyMatched: 4,
        wzTotalNetMatched: 200,
        differenceNet: 0,
        status: 'MATCHED',
      },
    ],
    problemyIAlerty: [],
    niewykorzystaneResztkiWz: [],
    kontekstRegulBudowy: [],
    obiegAkceptacji: {
      etap: 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA',
      pieczatki: [],
    },
    korektyDyrektora: {
      line_1: {
        category: 'Sucha zabudowa',
        customFields: { refaktura: true },
      },
    },
    ...overrides,
  } as unknown as SettlementReportRecord;
}

test('buildUnifiedDirectorRows merges FV↔WZ reports and standalone FV without WZ', () => {
  const standalone: DirectorStandaloneInvoiceRecord = {
    id: 'doc_no_wz',
    documentId: 'doc_no_wz',
    invoiceNumber: 'FA/USLUGA/9',
    issueDate: '2026-11-20',
    monthKey: '2026-11',
    siteName: 'TC DĘBICA',
    supplierName: 'Ekipa X',
    supplierNip: '9999999999',
    totalNet: 500,
    totalGross: 615,
    signed: true,
    docType: 'FAKTURA_VAT',
    lines: [
      {
        id: 'sl_1',
        lp: 1,
        productName: 'Usługa transportowa',
        quantity: 1,
        unit: 'usł',
        unitPriceNet: 500,
        netValue: 500,
      },
    ],
  };

  const rows = buildUnifiedDirectorRows({
    reports: [makeMockReport()],
    standaloneInvoices: [standalone],
  });

  assert.equal(rows.length, 3);
  assert.equal(rows[0].sourceType, 'FV_WZ');
  assert.equal(rows[0].category, 'Sucha zabudowa');
  assert.equal(rows[0].customFields.refaktura, true);
  assert.equal(rows[2].sourceType, 'FV_NO_WZ');
  assert.equal(rows[2].wzSummary, 'Bez WZ');
});

test('executeDirectorMacro supports computed columns, filter, highlight, sort, and group_by', () => {
  const rows = buildUnifiedDirectorRows({ reports: [makeMockReport()] });
  const result = executeDirectorMacro(rows, [
    {
      id: 'c1',
      type: 'computed_column',
      columnKey: 'marza10',
      label: 'Rezerwa 10%',
      format: 'currency',
      expression: 'ROUND(fvNet * 0.1, 2)',
    },
    {
      id: 'h1',
      type: 'highlight',
      field: 'diff',
      operator: 'gt',
      value: 100,
      color: 'rose',
    },
    {
      id: 'f1',
      type: 'filter',
      field: 'fvNet',
      operator: 'gte',
      value: 500,
    },
    {
      id: 'g1',
      type: 'group_by',
      groupFields: ['supplierName'],
      aggregations: [
        { field: 'fvNet', op: 'sum', as: 'suma_fv', label: 'Suma FV', format: 'currency' },
        { field: 'rowKey', op: 'count', as: 'ile', label: 'Pozycji' },
      ],
    },
  ]);

  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].computed.marza10, 100);
  assert.equal(result.rows[0].highlightColor, 'rose');
  assert.equal(result.grouped?.groups.length, 1);
  assert.equal(result.grouped?.groups[0].aggregations.suma_fv, 1000);
  assert.equal(result.grouped?.groups[0].aggregations.ile, 1);
  assert.equal(result.warnings.length, 0);
});

test('Zod schemas reject unsafe expressions in AI macro response', () => {
  const bad = DirectorMacroStepSchema.safeParse({
    id: 'bad',
    type: 'computed_column',
    columnKey: 'hack',
    label: 'Hack',
    format: 'number',
    expression: 'constructor.constructor("return 1")()',
  });
  assert.equal(bad.success, false);

  const good = MacroAssistantResponseSchema.safeParse({
    macroName: 'Różnice > 100 zł',
    description: 'Pokazuje większe różnice FV−WZ',
    explanationPl: 'Filtruje pozycje z różnicą powyżej 100 zł.',
    steps: [
      { id: 'f1', type: 'filter', field: 'diff', operator: 'gt', value: 100 },
    ],
  });
  assert.equal(good.success, true);
});
