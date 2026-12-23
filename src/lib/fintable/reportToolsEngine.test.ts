import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDefaultReportSchema,
  buildDeterministicFallbackReport,
  toolAggregateCosts,
  toolAnalyzeWorkflowTelemetry,
  toolAuditSignatures,
  toolAuditSiteRules,
  toolBenchmarkAgainstHistory,
  toolQueryPobieracz,
  toolSummarizeSiteExpenses,
} from './reportToolsEngine';
import type { IncomingDocumentRecord, SettlementReportRecord } from './types';

function makeDoc(overrides: {
  id: string;
  num: string;
  type: 'FAKTURA_VAT' | 'WZ';
  date: string;
  site: string;
  supplier: string;
  net: number;
  productName: string;
  qty: number;
  digitalSigned?: boolean;
  physicalMatched?: boolean;
}): IncomingDocumentRecord {
  return {
    meta: {
      documentId: overrides.id,
      processedAtIso: `${overrides.date}T10:00:00.000Z`,
      templateId: 'tpl_1',
      templateName: 'Test',
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FAST_PATH',
      modelStrategy: 'test',
      matcherDiagnostics: {
        nipMatched: true,
        matchedNip: '1234567890',
        supplierSource: 'NIP_EXACT',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: true,
      },
      originalFileName: `${overrides.num}.pdf`,
      originalMimeType: 'application/pdf',
    },
    dostawca: { nazwa: overrides.supplier, nip: '1234567890' },
    nabywca: { nazwa: 'PESAM', nip: '9876543210' },
    dokument: {
      typ: overrides.type,
      numer: overrides.num,
      dataWystawienia: overrides.date,
      waluta: 'PLN',
    },
    tabelaPozycji: [
      {
        lp: 1,
        zWydruku: {
          'Nazwa towaru': overrides.productName,
          Ilość: overrides.qty,
          'jm.': 'szt.',
          'Cena netto': overrides.net / overrides.qty,
          'Wartość netto': overrides.net,
        },
        wirtualneWyliczone: {},
      },
    ],
    podsumowanie: {
      razemNetto: overrides.net,
      razemVat: Number((overrides.net * 0.23).toFixed(2)),
      razemBrutto: Number((overrides.net * 1.23).toFixed(2)),
      koszykiVat: [],
    },
    audytMatematyczny: {
      status: 'SPÓJNY_MATEMATYCZNIE',
      zdaneTesty: 1,
      wszystkieTesty: 1,
      uzyteSkille: [],
      podsumowanie: 'OK',
    },
    ...(overrides.digitalSigned
      ? {
          obiegPodpisow: {
            status: 'PODPISANY_RECZNIE' as const,
            wprowadzil: { osoba: 'Biuro', rola: 'BIURO', czasIso: `${overrides.date}T10:00:00.000Z` },
            podpisal: 'Jan Kierownik',
            podpisanoIso: `${overrides.date}T12:00:00.000Z`,
            powodStatusu: 'Podpisano',
          },
        }
      : {}),
    ...(overrides.physicalMatched
      ? {
          weryfikacjaPodpisuFizycznego: {
            status: 'DOPASOWANO_DO_PRACOWNIKA' as const,
            pracownikNazwa: 'Anna Nadzór',
            score: 0.94,
            skala: 1,
            obrotStopnie: 0,
            bladSredniPx: 1,
            bladProcentRozmiaru: 1,
            wycinekEtykieta: 'Podpis',
            zweryfikowanoIso: `${overrides.date}T12:00:00.000Z`,
          },
        }
      : {}),
    polaDodatkowe: {
      przypisanaBudowa: overrides.site,
    },
  } as IncomingDocumentRecord;
}

function makeReport(overrides: {
  id: string;
  site: string;
  supplier: string;
  invoiceIds: string[];
  invoiceNumbers: string[];
  wzIdsMatched: string[];
  wzNumbersMatched: string[];
  invoiceNet: number;
  wzNet: number;
  discountNet: number;
  alerts: number;
  productName: string;
}): SettlementReportRecord {
  return {
    id: overrides.id,
    formatVersion: 'QDLATY_SETTLEMENT_REPORT_V1',
    createdAtIso: '2026-12-10T10:00:00.000Z',
    updatedAtIso: '2026-12-10T10:00:00.000Z',
    meta: {
      runId: 'run_1',
      monthKey: '2026-12',
      siteName: overrides.site,
      supplierNip: '1234567890',
      supplierName: overrides.supplier,
      schemaId: 'sch_1',
      schemaVersion: 1,
      schemaName: 'Schemat Test',
      executorModel: 'JS',
      invoiceIds: overrides.invoiceIds,
      invoiceNumbers: overrides.invoiceNumbers,
      wzIdsMatched: overrides.wzIdsMatched,
      wzNumbersMatched: overrides.wzNumbersMatched,
      wzIdsUnmatched: [],
      wzNumbersUnmatched: [],
    },
    kategoryzacja: {
      statusOgolny: overrides.alerts > 0 ? 'ALERTY' : 'GOTOWE',
      liczbaFaktur: overrides.invoiceIds.length,
      liczbaWzSparowanych: overrides.wzIdsMatched.length,
      liczbaWzNiepolaczonych: 0,
      liczbaPozycjiFv: 1,
      liczbaPozycjiSparowanych: 1,
      liczbaPozycjiZRabatem: overrides.discountNet > 0 ? 1 : 0,
      liczbaProblemow: overrides.alerts,
      liczbaResztekWz: 0,
      kategorieMaterialow: [
        { kategoria: 'Sucha zabudowa', sumaNetto: overrides.invoiceNet, liczbaPozycji: 1 },
      ],
    },
    schematMatematyczny: {
      schema: {} as SettlementReportRecord['schematMatematyczny']['schema'],
      funkcjeMatematyczne: [],
    },
    bilans: {
      sumaFakturNetto: overrides.invoiceNet,
      sumaSparowanychWzNetto: overrides.wzNet,
      zaoszczedzonyRabatNetto: overrides.discountNet,
      sredniRabatProcent: null,
      roznicaNetto: overrides.wzNet - overrides.invoiceNet,
    },
    powiazaniaPozycji: [
      {
        id: 'lm_1',
        invoiceDocumentId: overrides.invoiceIds[0],
        invoiceNumber: overrides.invoiceNumbers[0],
        invoiceLineLp: 1,
        invoiceProductName: overrides.productName,
        invoiceQuantity: 10,
        invoiceUnit: 'szt.',
        invoiceUnitNetPrice: overrides.invoiceNet / 10,
        invoiceNetValue: overrides.invoiceNet,
        wzSources: [],
        matchedQuantityTotal: 10,
        wzWeightedUnitNetPrice: overrides.wzNet / 10,
        wzTotalNetMatched: overrides.wzNet,
        discountNetPln: overrides.discountNet,
        discountPct: null,
        matchMethod: 'NAME_EXACT',
        matchConfidence: 1,
        status: 'MATCHED_OK',
        explanationPl: 'OK',
      },
    ],
    pozostaleNiepolaczone: {
      brakujaceWzDokumenty: [],
      pozycjeFvBezWz: [],
      pozostalePozycjeWz: [],
      caleNiepolaczoneWz: [],
    },
    ocenaAi: {
      podsumowaniePl: 'OK',
      czyCzegosBrakuje: overrides.alerts > 0,
      wnioskiPl: [],
      rekomendacjaPl: 'OK',
    },
    sladWykonania: [],
    obiegAkceptacji: {
      etap: 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA',
      pieczatki: [],
    },
  };
}

test('toolAuditSignatures detects digital, physical and unsigned documents', () => {
  const docs = [
    makeDoc({
      id: 'inv_1',
      num: 'FV/1/12',
      type: 'FAKTURA_VAT',
      date: '2026-12-05',
      site: 'TUCHÓW',
      supplier: 'Rigips Dystrybucja',
      net: 1000,
      productName: 'Płyta G-K Rigips 12.5mm',
      qty: 10,
      digitalSigned: true,
    }),
    makeDoc({
      id: 'inv_2',
      num: 'FV/2/12',
      type: 'FAKTURA_VAT',
      date: '2026-12-07',
      site: 'TUCHÓW',
      supplier: 'Betonex',
      net: 500,
      productName: 'Cement CEM I',
      qty: 20,
      digitalSigned: false,
    }),
    makeDoc({
      id: 'wz_1',
      num: 'WZ/1/12',
      type: 'WZ',
      date: '2026-12-04',
      site: 'TUCHÓW',
      supplier: 'Rigips Dystrybucja',
      net: 1050,
      productName: 'Płyta G-K Rigips 12.5mm',
      qty: 10,
      physicalMatched: true,
    }),
  ];
  const reports = [
    makeReport({
      id: 'sr_1',
      site: 'TUCHÓW',
      supplier: 'Rigips Dystrybucja',
      invoiceIds: ['inv_1', 'inv_2'],
      invoiceNumbers: ['FV/1/12', 'FV/2/12'],
      wzIdsMatched: ['wz_1'],
      wzNumbersMatched: ['WZ/1/12'],
      invoiceNet: 1500,
      wzNet: 1550,
      discountNet: 50,
      alerts: 0,
      productName: 'Płyta G-K Rigips 12.5mm',
    }),
  ];

  const audit = toolAuditSignatures(reports, docs);
  assert.equal(audit.totalInvoices, 2);
  assert.equal(audit.signedInvoices, 1);
  assert.equal(audit.unsignedInvoices, 1);
  assert.equal(audit.totalWz, 1);
  assert.equal(audit.signedWz, 1);
  assert.equal(audit.signedPercentInvoices, 50);
  assert.equal(audit.allSigned, false);
  assert.equal(audit.unsignedDocs[0].documentNumber, 'FV/2/12');
});

test('toolAggregateCosts aggregates suppliers, sites, categories and top items', () => {
  const reports = [
    makeReport({
      id: 'sr_1',
      site: 'TUCHÓW',
      supplier: 'Dostawca A',
      invoiceIds: ['inv_1'],
      invoiceNumbers: ['FV/1'],
      wzIdsMatched: [],
      wzNumbersMatched: [],
      invoiceNet: 2000,
      wzNet: 2100,
      discountNet: 100,
      alerts: 0,
      productName: 'Płyta gipsowo-kartonowa',
    }),
    makeReport({
      id: 'sr_2',
      site: 'MAGAZYN',
      supplier: 'Dostawca B',
      invoiceIds: ['inv_2'],
      invoiceNumbers: ['FV/2'],
      wzIdsMatched: [],
      wzNumbersMatched: [],
      invoiceNet: 3500,
      wzNet: 3500,
      discountNet: 0,
      alerts: 1,
      productName: 'Cement 25kg',
    }),
  ];

  const agg = toolAggregateCosts(reports);
  assert.equal(agg.totals.totalInvoiceNet, 5500);
  assert.equal(agg.totals.totalDiscountSavedNet, 100);
  assert.equal(agg.totals.totalAlerts, 1);
  assert.equal(agg.bySupplier[0].supplierName, 'Dostawca B');
  assert.equal(agg.bySupplier[1].supplierName, 'Dostawca A');
  assert.equal(agg.topItems[0].productName, 'Cement 25kg');
});

test('toolQueryPobieracz respects CURRENT_SETTLEMENT vs MONTH_ALL_DOCS vs SITE_FULL_HISTORY for regipsy', () => {
  const docs = [
    makeDoc({
      id: 'inv_dec_curr',
      num: 'FV/DEC/1',
      type: 'FAKTURA_VAT',
      date: '2026-12-08',
      site: 'TUCHÓW',
      supplier: 'Ogrodnik',
      net: 400,
      productName: 'Wkręty budowlane',
      qty: 5,
    }),
    makeDoc({
      id: 'wz_dec_other',
      num: 'WZ/DEC/99',
      type: 'WZ',
      date: '2026-12-11',
      site: 'TUCHÓW',
      supplier: 'Rigips',
      net: 900,
      productName: 'Płyta G-K Rigips 12.5',
      qty: 30,
    }),
    makeDoc({
      id: 'inv_nov_hist',
      num: 'FV/NOV/5',
      type: 'FAKTURA_VAT',
      date: '2026-11-15',
      site: 'TUCHÓW',
      supplier: 'Hurtownia GK',
      net: 1200,
      productName: 'Regips akustyczny 2m',
      qty: 40,
    }),
  ];

  const keywords = ['regips', 'rigips', 'plyta g-k'];

  const currRes = toolQueryPobieracz(docs, {
    siteName: 'TUCHÓW',
    monthKey: '2026-12',
    dataScope: 'CURRENT_SETTLEMENT',
    itemKeywords: keywords,
    settlementDocIds: new Set(['inv_dec_curr']),
  });
  assert.equal(currRes.matchedLineCount, 0);

  const monthRes = toolQueryPobieracz(docs, {
    siteName: 'TUCHÓW',
    monthKey: '2026-12',
    dataScope: 'MONTH_ALL_DOCS',
    itemKeywords: keywords,
  });
  assert.equal(monthRes.matchedLineCount, 1);
  assert.equal(monthRes.lineItems?.[0].documentNumber, 'WZ/DEC/99');

  const histRes = toolQueryPobieracz(docs, {
    siteName: 'TUCHÓW',
    monthKey: '2026-12',
    dataScope: 'SITE_FULL_HISTORY',
    itemKeywords: keywords,
  });
  assert.equal(histRes.matchedLineCount, 2);
});

test('toolSummarizeSiteExpenses and buildDeterministicFallbackReport produce valid blocks', () => {
  const expenses = [
    { id: 'e1', siteName: 'TUCHÓW', date: '2026-12-03', title: 'Płyta regips 1 szt', category: 'MATERIAL', amount: 45 },
    { id: 'e2', siteName: 'MAGAZYN', date: '2026-12-04', title: 'Paliwo', category: 'PALIWO', amount: 200 },
  ];
  const expSummary = toolSummarizeSiteExpenses(expenses, {
    siteNames: ['TUCHÓW'],
    monthKey: '2026-12',
    dataScope: 'MONTH_ALL_DOCS',
    keywords: ['regips'],
  });
  assert.equal(expSummary.matchedCount, 1);
  assert.equal(expSummary.totalAmount, 45);

  const rep = makeReport({
    id: 'sr_fb',
    site: 'TUCHÓW',
    supplier: 'Ogrodnik',
    invoiceIds: ['inv_1'],
    invoiceNumbers: ['FV/1'],
    wzIdsMatched: [],
    wzNumbersMatched: [],
    invoiceNet: 1200,
    wzNet: 1200,
    discountNet: 0,
    alerts: 0,
    productName: 'Bloczki',
  });
  const doc = makeDoc({
    id: 'inv_1',
    num: 'FV/1',
    type: 'FAKTURA_VAT',
    date: '2026-12-05',
    site: 'TUCHÓW',
    supplier: 'Ogrodnik',
    net: 1200,
    productName: 'Bloczki',
    qty: 100,
    digitalSigned: true,
  });

  const fallback = buildDeterministicFallbackReport({
    reports: [rep],
    signatures: toolAuditSignatures([rep], [doc]),
    costs: toolAggregateCosts([rep]),
    pobieraczFindings: [],
    expensesFindings: expSummary,
    schema: buildDefaultReportSchema('u1', 'Dyrektor'),
    monthKey: '2026-12',
    agentTrace: [],
  });
  assert.ok(fallback.blocks.some((b) => b.type === 'KPI_GRID'));
  assert.ok(fallback.blocks.some((b) => b.type === 'CHECKLIST_AUDIT'));
  assert.ok(fallback.blocks.some((b) => b.type === 'BAR_CHART'));
  assert.ok(fallback.blocks.some((b) => b.type === 'DATA_TABLE'));
});

test('toolAnalyzeWorkflowTelemetry aggregates mobile vs web channels, uploaders and SLA hours', () => {
  const mobileDoc = makeDoc({
    id: 'wz_mob',
    num: 'WZ/10',
    type: 'WZ',
    date: '2026-12-08',
    site: 'TUCHÓW',
    supplier: 'Ogrodnik',
    net: 500,
    productName: 'Gwoździe',
    qty: 10,
    digitalSigned: true,
  });
  mobileDoc.meta.processedAtIso = '2026-12-08T10:00:00.000Z';
  mobileDoc.meta.zrodloUrzadzenia = {
    deviceId: 'dev_1',
    deviceLabel: 'Samsung A54',
    deviceType: 'MOBILE',
    platform: 'Android',
    browser: 'Chrome',
    capturedAtIso: '2026-12-08T10:00:00.000Z',
  };
  mobileDoc.obiegPodpisow = {
    status: 'PODPISANY_RECZNIE',
    wprowadzil: { osoba: 'Marek Plac', rola: 'PRACOWNIK', czasIso: '2026-12-08T10:00:00.000Z' },
    podpisal: 'Jan Kierownik',
    podpisanoIso: '2026-12-08T16:00:00.000Z',
    powodStatusu: 'OK',
  };

  const webDoc = makeDoc({
    id: 'fv_web',
    num: 'FV/10',
    type: 'FAKTURA_VAT',
    date: '2026-12-09',
    site: 'TUCHÓW',
    supplier: 'Ogrodnik',
    net: 500,
    productName: 'Gwoździe',
    qty: 10,
    digitalSigned: true,
  });
  webDoc.meta.processedAtIso = '2026-12-09T12:00:00.000Z';
  webDoc.meta.zrodloUrzadzenia = {
    deviceId: 'dev_2',
    deviceLabel: 'Biuro PC',
    deviceType: 'DESKTOP',
    platform: 'Windows',
    browser: 'Chrome',
    capturedAtIso: '2026-12-09T12:00:00.000Z',
  };
  webDoc.obiegPodpisow = {
    status: 'PODPISANY_RECZNIE',
    wprowadzil: { osoba: 'Kasia Biuro', rola: 'BIURO', czasIso: '2026-12-09T12:00:00.000Z' },
    podpisal: 'Kasia Biuro',
    podpisanoIso: '2026-12-09T14:00:00.000Z',
    powodStatusu: 'OK',
  };

  const rep = makeReport({
    id: 'sr_tel',
    site: 'TUCHÓW',
    supplier: 'Ogrodnik',
    invoiceIds: ['fv_web'],
    invoiceNumbers: ['FV/10'],
    wzIdsMatched: ['wz_mob'],
    wzNumbersMatched: ['WZ/10'],
    invoiceNet: 500,
    wzNet: 500,
    discountNet: 0,
    alerts: 0,
    productName: 'Gwoździe',
  });

  const telemetry = toolAnalyzeWorkflowTelemetry([rep], [mobileDoc, webDoc]);
  assert.equal(telemetry.totalDocsInBundle, 2);
  assert.equal(telemetry.channels.mobileCount, 1);
  assert.equal(telemetry.channels.webCount, 1);
  assert.equal(telemetry.uploaders.length, 2);
  assert.equal(telemetry.sla.avgHoursUploadToSign, 4);
  assert.equal(telemetry.sla.slowestToSignDocs[0].documentNumber, 'WZ/10');
  assert.equal(telemetry.sla.slowestToSignDocs[0].hours, 6);
});

test('toolBenchmarkAgainstHistory detects unit price increases vs earlier supplier documents', () => {
  const earlierDoc = makeDoc({
    id: 'fv_old',
    num: 'FV/OLD/11',
    type: 'FAKTURA_VAT',
    date: '2026-11-10',
    site: 'TUCHÓW',
    supplier: 'Ogrodnik',
    net: 1000, // 100 zł/szt.
    productName: 'Cement CEM I',
    qty: 10,
  });
  const currentDoc = makeDoc({
    id: 'fv_new',
    num: 'FV/NEW/12',
    type: 'FAKTURA_VAT',
    date: '2026-12-10',
    site: 'TUCHÓW',
    supplier: 'Ogrodnik',
    net: 1150, // 115 zł/szt. (+15%)
    productName: 'Cement CEM I',
    qty: 10,
  });
  const rep = makeReport({
    id: 'sr_bench',
    site: 'TUCHÓW',
    supplier: 'Ogrodnik',
    invoiceIds: ['fv_new'],
    invoiceNumbers: ['FV/NEW/12'],
    wzIdsMatched: [],
    wzNumbersMatched: [],
    invoiceNet: 1150,
    wzNet: 1150,
    discountNet: 0,
    alerts: 0,
    productName: 'Cement CEM I',
  });

  const bench = toolBenchmarkAgainstHistory([rep], [earlierDoc, currentDoc]);
  assert.equal(bench.historicalDocsAnalyzed, 1);
  assert.equal(bench.comparedLinesCount, 1);
  assert.equal(bench.priceChanges.length, 1);
  assert.equal(bench.priceChanges[0].previousUnitNet, 100);
  assert.equal(bench.priceChanges[0].currentUnitNet, 115);
  assert.equal(bench.priceChanges[0].changePercent, 15);
  assert.equal(bench.priceChanges[0].direction, 'UP');
});

test('toolAuditSiteRules collects warnings and blocks from bundle documents', () => {
  const violatedDoc = makeDoc({
    id: 'wz_rule_1',
    num: 'WZ/99/12',
    type: 'WZ',
    date: '2026-12-10',
    site: 'TUCHÓW',
    supplier: 'Ogrodnik',
    net: 300,
    productName: 'Pianka montażowa',
    qty: 5,
  });
  violatedDoc.kontrolaZasadBudowy = {
    maNaruszenia: true,
    liczbaOstrzezen: 1,
    liczbaBlokad: 1,
    naruszenia: [
      {
        ruleId: 'rule_1',
        lineLp: 1,
        productName: 'Pianka montażowa',
        categoryId: 'CAT_CHEM',
        severity: 'BLOCK',
        reason: 'Zakaz kupowania pianki na tej budowie',
        naturalRuleText: 'Nie kupować pianki',
        matchedBy: 'KEYWORD',
      },
    ],
  };

  const rep = makeReport({
    id: 'sr_rules',
    site: 'TUCHÓW',
    supplier: 'Ogrodnik',
    invoiceIds: [],
    invoiceNumbers: [],
    wzIdsMatched: ['wz_rule_1'],
    wzNumbersMatched: ['WZ/99/12'],
    invoiceNet: 0,
    wzNet: 300,
    discountNet: 0,
    alerts: 0,
    productName: 'Pianka montażowa',
  });

  const audit = toolAuditSiteRules([rep], [violatedDoc]);
  assert.equal(audit.checkedDocsCount, 1);
  assert.equal(audit.docsWithViolationsCount, 1);
  assert.equal(audit.blocksCount, 1);
  assert.equal(audit.warningsCount, 1);
  assert.equal(audit.violations.length, 1);
  assert.equal(audit.violations[0].documentNumber, 'WZ/99/12');
  assert.equal(audit.violations[0].severity, 'BLOCK');
});
