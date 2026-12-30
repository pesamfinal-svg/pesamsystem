import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyApprovedSettlementToRecords,
  auditContractCommercialTerms,
  auditSiteRulesAndHistoricalPrices,
  buildDefaultPresetSchema,
  buildFallbackDiscoveryPlan,
  buildSettlementReportRecord,
  detectSettlementSchemaDrift,
  extractWzNumbersFromDocument,
  probeSupplierDocumentLandscape,
  probeSupplierSettlementSample,
  runDeterministicSettlement,
  runSiteSettlementBatch,
} from './settlementEngine';
import type { ContextDocumentRecord } from './contextDocumentTypes';
import type { ContractorTemplate, IncomingDocumentRecord } from './types';

function makeDoc(params: {
  id: string;
  typ: 'WZ' | 'FAKTURA_VAT' | 'INNY' | 'PROFORMA';
  numer: string;
  data: string;
  supplierName: string;
  supplierNip: string;
  siteName: string;
  templateId?: string;
  templateName?: string;
  extra?: Record<string, string | number | boolean | null>;
  items: Array<{
    lp: number;
    code?: string;
    name: string;
    qty: number;
    unit: string;
    unitNet: number;
    net: number;
  }>;
}): IncomingDocumentRecord {
  const sumNet = Number(params.items.reduce((s, i) => s + i.net, 0).toFixed(2));
  return {
    meta: {
      documentId: params.id,
      processedAtIso: `${params.data}T10:00:00.000Z`,
      templateId: params.templateId ?? 'tpl_test',
      templateName: params.templateName ?? 'Test',
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FAST_PATH',
      modelStrategy: 'test',
      matcherDiagnostics: {
        nipMatched: true,
        matchedNip: params.supplierNip,
        supplierSource: 'NIP_EXACT',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: true,
      },
    },
    dostawca: { nazwa: params.supplierName, nip: params.supplierNip },
    nabywca: { nazwa: 'PESAM', nip: '8720000000' },
    dokument: {
      typ: params.typ,
      numer: params.numer,
      dataWystawienia: params.data,
      waluta: 'PLN',
    },
    tabelaPozycji: params.items.map((it) => ({
      lp: it.lp,
      zWydruku: {
        ...(it.code ? { Kod: it.code } : {}),
        'Nazwa towaru': it.name,
        Ilość: it.qty,
        'jm.': it.unit,
        'Cena sprzed. netto': it.unitNet,
        'Wartość w cenach sprzed. netto': it.net,
      },
      wirtualneWyliczone: {},
    })),
    podsumowanie: {
      razemNetto: sumNet,
      razemVat: Number((sumNet * 0.23).toFixed(2)),
      razemBrutto: Number((sumNet * 1.23).toFixed(2)),
      koszykiVat: [],
    },
    audytMatematyczny: {
      status: 'SPÓJNY_MATEMATYCZNIE',
      zdaneTesty: 5,
      wszystkieTesty: 5,
      uzyteSkille: [],
      podsumowanie: 'OK',
    },
    polaDodatkowe: {
      przypisanaBudowa: params.siteName,
      ...(params.extra || {}),
    },
  };
}

test('Ogrodnik (budowa Tuchów): parowanie po budowie, rabat WZ > FV = OK, FV > WZ = ALERT, saldo częściowe', () => {
  const schema = buildDefaultPresetSchema({
    supplierNip: '8722386467',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    preset: 'OGRODNIK_SITE_POOL',
  });

  const wz1 = makeDoc({
    id: 'wz_ogr_1',
    typ: 'WZ',
    numer: 'WZP/1621/2026/D',
    data: '2026-11-18',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    supplierNip: '8722386467',
    siteName: 'Tuchów',
    items: [
      { lp: 1, code: 'K001', name: 'Pianka montażowa 750ml', qty: 4, unit: 'szt.', unitNet: 30, net: 120 },
      { lp: 2, code: 'K002', name: 'Wkręty ciesielskie 8x180', qty: 10, unit: 'op.', unitNet: 50, net: 500 },
    ],
  });

  const wz2 = makeDoc({
    id: 'wz_ogr_2',
    typ: 'WZ',
    numer: 'WZP/1636/2026/D',
    data: '2026-11-20',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    supplierNip: '8722386467',
    siteName: 'Tuchów',
    items: [
      { lp: 1, code: 'K001', name: 'Pianka montażowa 750ml', qty: 6, unit: 'szt.', unitNet: 30, net: 180 },
      { lp: 2, code: 'K003', name: 'Silikon dekarski bezbarwny', qty: 5, unit: 'szt.', unitNet: 20, net: 100 },
    ],
  });

  const fv = makeDoc({
    id: 'fv_ogr_1',
    typ: 'FAKTURA_VAT',
    numer: 'FV/2026/11/889',
    data: '2026-11-30',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    supplierNip: '8722386467',
    siteName: 'Tuchów',
    items: [
      // Zbiorczo z 2 WZ (4 + 6 = 10 szt.) z rabatem: 25 zł zamiast 30 zł -> oszczędność 50 zł!
      { lp: 1, code: 'K001', name: 'Pianka montażowa 750ml', qty: 10, unit: 'szt.', unitNet: 25, net: 250 },
      // Częściowo zafakturowane (6 z 10 op.), ale cena na FV WYŻSZA niż na WZ (55 zł > 50 zł) -> ALERT!
      { lp: 2, code: 'K002', name: 'Wkręty ciesielskie 8x180', qty: 6, unit: 'op.', unitNet: 55, net: 330 },
    ],
  });

  const result = runDeterministicSettlement({
    siteName: 'Tuchów',
    supplierNip: '8722386467',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    invoices: [fv],
    wzDocs: [wz1, wz2],
    schema,
  });

  assert.equal(result.lineMatches.length, 2);
  const line1 = result.lineMatches[0];
  assert.equal(line1.status, 'MATCHED_WITH_DISCOUNT');
  assert.equal(line1.wzSources.length, 2);
  assert.equal(line1.discountNetPln, 50);

  const line2 = result.lineMatches[1];
  assert.equal(line2.status, 'PRICE_ALERT_HIGHER_ON_INVOICE');
  assert.equal(result.summary.priceAlertCount, 1);

  // Pozostałe otwarte WZ: 4 op. Wkrętów z wz1 + 5 szt. Silikonu z wz2
  assert.equal(result.openWzRemainders.length, 2);
  const updated = applyApprovedSettlementToRecords([wz1, wz2, fv], result, 'Monika');
  const updatedWz1 = updated.find((r) => r.meta.documentId === 'wz_ogr_1');
  assert.equal(updatedWz1?.stanRozliczenia?.status, 'CZESCIOWO_ROZLICZONA');
  assert.equal(updatedWz1?.stanRozliczenia?.pozostalaIloscWgLp?.[2], 4);
});

test('CMB: parowanie po jawnych numerach WZ z faktury + wykrycie brakującej WZ + wydzielenie transportu', () => {
  const schema = buildDefaultPresetSchema({
    supplierNip: '8721112233',
    supplierName: 'CMB Dębica Sp. z o.o.',
    preset: 'CMB_EXPLICIT_WZ',
  });

  const wzPresent = makeDoc({
    id: 'wz_cmb_496',
    typ: 'WZ',
    numer: 'WZT/496/12/2026/DE',
    data: '2026-12-10',
    supplierName: 'CMB Dębica Sp. z o.o.',
    supplierNip: '8721112233',
    siteName: 'TC DĘBICA H400 ŚCIANA',
    items: [
      { lp: 1, name: 'Klej do płytek C2TE 25kg', qty: 10, unit: 'work.', unitNet: 35, net: 350 },
    ],
  });

  const fvCmb = makeDoc({
    id: 'fv_cmb_1',
    typ: 'FAKTURA_VAT',
    numer: 'FV/CMB/12/2026/901',
    data: '2026-12-15',
    supplierName: 'CMB Dębica Sp. z o.o.',
    supplierNip: '8721112233',
    siteName: 'TC DĘBICA H400 ŚCIANA',
    extra: {
      powiazaneWz: 'Dotyczy dokumentów: WZT/496/12/2026/DE oraz WZT/502/12/2026/DE',
    },
    items: [
      { lp: 1, name: 'Klej do płytek C2TE 25kg', qty: 10, unit: 'work.', unitNet: 32, net: 320 },
      { lp: 2, name: 'Usługa transportowa HDS', qty: 1, unit: 'usł.', unitNet: 180, net: 180 },
    ],
  });

  const refs = extractWzNumbersFromDocument(fvCmb, schema);
  assert.deepEqual(refs, ['WZT/496/12/2026/DE', 'WZT/502/12/2026/DE']);

  const result = runDeterministicSettlement({
    siteName: 'TC DĘBICA H400 ŚCIANA',
    supplierNip: '8721112233',
    supplierName: 'CMB Dębica Sp. z o.o.',
    invoices: [fvCmb],
    wzDocs: [wzPresent],
    schema,
  });

  assert.equal(result.missingWzAlerts.length, 1);
  assert.equal(result.missingWzAlerts[0].missingWzNumber, 'WZT/502/12/2026/DE');
  assert.equal(result.lineMatches[0].status, 'MATCHED_WITH_DISCOUNT');
  assert.equal(result.lineMatches[1].status, 'TRANSPORT_OR_PALLET');
  assert.equal(result.summary.overallStatus, 'HAS_ALERTS');
});

test('buildSettlementReportRecord generuje skategoryzowany JSON z niepołączonymi WZ, oceną AI i pieczątką Biura', () => {
  const schema = buildDefaultPresetSchema({
    supplierNip: '8722386467',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    preset: 'OGRODNIK_SITE_POOL',
  });

  const wzMatched = makeDoc({
    id: 'wz_1',
    typ: 'WZ',
    numer: 'WZP/1671/2026/D',
    data: '2026-11-27',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    supplierNip: '8722386467',
    siteName: 'MAGAZYN',
    items: [{ lp: 1, name: 'KOŁEK DO STYROPIANU 50MM', qty: 10, unit: 'szt', unitNet: 0.6, net: 6 }],
  });

  const wzUnmatched = makeDoc({
    id: 'wz_2',
    typ: 'WZ',
    numer: 'WZP/1699/2026/D',
    data: '2026-11-29',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    supplierNip: '8722386467',
    siteName: 'MAGAZYN',
    items: [{ lp: 1, name: 'PIANKA MONTAŻOWA 750ML', qty: 5, unit: 'szt', unitNet: 20, net: 100 }],
  });

  const fv = makeDoc({
    id: 'fv_1',
    typ: 'FAKTURA_VAT',
    numer: 'FA/3063/2026/D',
    data: '2026-11-30',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    supplierNip: '8722386467',
    siteName: 'MAGAZYN',
    items: [{ lp: 1, name: 'KOŁEK DO STYROPIANU 50MM', qty: 10, unit: 'szt', unitNet: 0.54, net: 5.4 }],
  });

  const run = runDeterministicSettlement({
    siteName: 'MAGAZYN',
    supplierNip: '8722386467',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    invoices: [fv],
    wzDocs: [wzMatched, wzUnmatched],
    schema,
  });

  const report = buildSettlementReportRecord({
    run,
    schema,
    invoices: [fv],
    allSupplierWzDocs: [wzMatched, wzUnmatched],
    biuroStamp: {
      rola: 'BIURO',
      osoba: 'Monika',
      czasIso: '2026-12-19T21:50:00.000Z',
      decyzja: 'ZAAKCEPTOWANO',
      komentarz: 'Rabat 10% zgodny z umową',
    },
  });

  assert.equal(report.formatVersion, 'QDLATY_SETTLEMENT_REPORT_V1');
  assert.equal(report.kategoryzacja.statusOgolny, 'CZESCIOWE');
  assert.equal(report.pozostaleNiepolaczone.caleNiepolaczoneWz.length, 1);
  assert.equal(report.pozostaleNiepolaczone.caleNiepolaczoneWz[0].wzNumber, 'WZP/1699/2026/D');
  assert.equal(report.bilans.zaoszczedzonyRabatNetto, 0.6);
  assert.equal(report.ocenaAi.czyCzegosBrakuje, false);
  assert.equal(report.obiegAkceptacji.etap, 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA');
  assert.equal(report.obiegAkceptacji.pieczatki[0].rola, 'BIURO');
  assert.equal(report.obiegAkceptacji.pieczatki[0].osoba, 'Monika');
});

test('probeSupplierSettlementSample wykrywa numery WZ, rabat, kandydata na alias i transport', () => {
  const wz = makeDoc({
    id: 'wz_p1',
    typ: 'WZ',
    numer: 'WZP/100/2026/D',
    data: '2026-12-01',
    supplierName: 'Ogrodnik Sp.J.',
    supplierNip: '8722386467',
    siteName: 'Kielce przychodnia',
    items: [
      { lp: 1, name: 'PACA PCV 270MM Z GABKA HYDR', qty: 2, unit: 'szt', unitNet: 15.84, net: 31.68 },
      { lp: 2, name: 'SILIKON SANITARNY BEZB 300ML', qty: 1, unit: 'szt', unitNet: 22.0, net: 22.0 },
    ],
  });

  const fv = makeDoc({
    id: 'fv_p1',
    typ: 'FAKTURA_VAT',
    numer: 'FA/200/2026',
    data: '2026-12-05',
    supplierName: 'Ogrodnik Sp.J.',
    supplierNip: '8722386467',
    siteName: 'Kielce przychodnia',
    extra: { uwagi: 'Dotyczy dostawy WZP/100/2026/D' },
    items: [
      { lp: 1, name: 'PACA PCV 270MM Z GABKA HYDR', qty: 2, unit: 'szt', unitNet: 14.5, net: 29.0 },
      { lp: 2, name: 'USZCZELNIACZ SANITARNY TRANSP 300', qty: 1, unit: 'op.', unitNet: 22.0, net: 22.0 },
      { lp: 3, name: 'Transport HDS rozładunek', qty: 1, unit: 'usł.', unitNet: 150.0, net: 150.0 },
    ],
  });

  const probe = probeSupplierSettlementSample([fv], [wz]);
  assert.deepEqual(probe.detectedWzRefsOnInvoices, ['WZP/100/2026/D']);
  assert.equal(probe.suggestedLinking, 'BY_EXPLICIT_WZ_NUMBERS');
  assert.equal(probe.confidentPairsCount, 1);
  assert.equal(probe.priceDifferenceSamples.length, 1);
  assert.equal(probe.priceDifferenceSamples[0].cheaperOnInvoice, true);
  assert.equal(probe.ambiguousAliasCandidates.length, 1);
  assert.equal(probe.transportCandidates.length, 1);
});

test('detectSettlementSchemaDrift zgłasza CRITICAL gdy 0 pozycji spięło się mimo dostępnych WZ', () => {
  const schema = buildDefaultPresetSchema({
    supplierNip: '8722386467',
    supplierName: 'Test',
    preset: 'CMB_EXPLICIT_WZ',
  });

  const wz = makeDoc({
    id: 'wz_d1',
    typ: 'WZ',
    numer: 'WZP/999/2026',
    data: '2026-12-01',
    supplierName: 'Test',
    supplierNip: '8722386467',
    siteName: 'Budowa X',
    items: [{ lp: 1, name: 'Klej Atlas', qty: 5, unit: 'op.', unitNet: 30, net: 150 }],
  });

  // Faktura bez numeru WZ pod schemat CMB_EXPLICIT_WZ -> 0 sparowanych!
  const fvNoRef = makeDoc({
    id: 'fv_d1',
    typ: 'FAKTURA_VAT',
    numer: 'FA/999/2026',
    data: '2026-12-05',
    supplierName: 'Test',
    supplierNip: '8722386467',
    siteName: 'Budowa X',
    items: [{ lp: 1, name: 'Klej Atlas', qty: 5, unit: 'op.', unitNet: 30, net: 150 }],
  });

  const runUnmatched = runDeterministicSettlement({
    siteName: 'Budowa X',
    supplierNip: '8722386467',
    supplierName: 'Test',
    invoices: [fvNoRef],
    wzDocs: [wz],
    schema,
  });

  const drift = detectSettlementSchemaDrift(runUnmatched, 1);
  assert.equal(drift.hasDrift, true);
  assert.equal(drift.severity, 'CRITICAL');

  const poolSchema = buildDefaultPresetSchema({
    supplierNip: '8722386467',
    supplierName: 'Test',
    preset: 'OGRODNIK_SITE_POOL',
  });
  const runMatched = runDeterministicSettlement({
    siteName: 'Budowa X',
    supplierNip: '8722386467',
    supplierName: 'Test',
    invoices: [fvNoRef],
    wzDocs: [wz],
    schema: poolSchema,
  });
  const noDrift = detectSettlementSchemaDrift(runMatched, 1);
  assert.equal(noDrift.hasDrift, false);
  assert.equal(noDrift.severity, 'NONE');
});

test('Ogrodnik 3-decimal split quantities preserve exact 0.001 precision and printed WZ net values', () => {
  const schema = buildDefaultPresetSchema({
    supplierNip: '8722386467',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    preset: 'OGRODNIK_SITE_POOL',
  });

  const wz = makeDoc({
    id: 'wz_1621',
    typ: 'WZ',
    numer: 'WZP/1621/2026/D',
    data: '2026-11-17',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    supplierNip: '8722386467',
    siteName: 'TC DĘBICA H400 ŚCIANA',
    items: [
      {
        lp: 4,
        name: 'GWOŹDZIE BUD. 90,100MM',
        qty: 4.235,
        unit: 'kg',
        unitNet: 6.95,
        net: 29.43,
      },
      {
        lp: 5,
        name: 'GWOŹDZIE BUD. 90,100MM',
        qty: 0.765,
        unit: 'kg',
        unitNet: 6.95,
        net: 5.32,
      },
    ],
  });

  const fv = makeDoc({
    id: 'fv_3058',
    typ: 'FAKTURA_VAT',
    numer: 'FA/3058/2026/D',
    data: '2026-11-30',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    supplierNip: '8722386467',
    siteName: 'TC DĘBICA H400 ŚCIANA',
    items: [
      {
        lp: 11,
        name: 'GWOŹDZIE BUD. 90,100MM',
        qty: 5,
        unit: 'kg',
        unitNet: 6.95,
        net: 34.75,
      },
    ],
  });

  const res = runDeterministicSettlement({
    siteName: 'TC DĘBICA H400 ŚCIANA',
    supplierNip: '8722386467',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    invoices: [fv],
    wzDocs: [wz],
    schema,
  });

  assert.equal(res.lineMatches.length, 1);
  const m = res.lineMatches[0];
  assert.equal(m.matchedQuantityTotal, 5);
  assert.equal(m.wzSources.length, 2);
  assert.equal(m.wzSources[0].wzQuantityAllocated, 4.235);
  assert.equal(m.wzSources[1].wzQuantityAllocated, 0.765);
  assert.equal(m.wzTotalNetMatched, 34.75);
  assert.equal(m.discountNetPln, 0);
  assert.equal(m.status, 'MATCHED_OK');
  assert.equal(res.openWzRemainders.length, 0);
});

test('FIRMA TESTOWA ALFA (budowa testowa): FV + Rezerwacja towaru (INNY), 0 WZ — skaner wykrywa rabat 240 zł i spina 1/1', () => {
  const fv = makeDoc({
    id: 'fv_alfa_1',
    typ: 'FAKTURA_VAT',
    numer: 'TEST/FA/001/12/2026',
    data: '2026-12-26',
    supplierName: 'FIRMA TESTOWA ALFA SP. Z O.O.',
    supplierNip: '1234563218',
    siteName: 'testowa',
    templateId: 'tpl_alfa_fv',
    templateName: 'FIRMA TESTOWA ALFA SP. Z O.O. (FAKTURA_VAT)',
    items: [
      {
        lp: 1,
        name: 'BLOCZEK Z BETONU KOMÓRKOWEGO 24x24x59',
        qty: 480,
        unit: 'szt.',
        unitNet: 12.5,
        net: 6000,
      },
    ],
  });

  const rez = makeDoc({
    id: 'rez_alfa_1',
    typ: 'INNY',
    numer: 'TEST/REZ/001/12/2026',
    data: '2026-12-26',
    supplierName: 'FIRMA TESTOWA ALFA SP. Z O.O.',
    supplierNip: '1234563218',
    siteName: 'testowa',
    templateId: 'tpl_alfa_inny',
    templateName: 'FIRMA TESTOWA ALFA SP. Z O.O. (INNY)',
    items: [
      {
        lp: 1,
        name: 'BLOCZEK Z BETONU KOMÓRKOWEGO 24x24x59',
        qty: 480,
        unit: 'szt.',
        unitNet: 13.0,
        net: 6240,
      },
    ],
  });

  const supplierTemplates: ContractorTemplate[] = [
    {
      id: 'tpl_alfa_inny',
      contractorNip: '1234563218',
      contractorName: 'FIRMA TESTOWA ALFA SP. Z O.O.',
      documentType: 'INNY',
      templateName: 'FIRMA TESTOWA ALFA SP. Z O.O. (INNY)',
      verbalDescription: 'Rezerwacja towaru',
      mathMode: 'NETTO_DRIVEN',
      vatAggregationMode: 'PER_BUCKET',
      columns: [],
      extractionRules: {
        headerKeywords: [],
        unitMultipliers: {},
        priceBasisPerUnit: 'PER_STATED_UNIT',
        discountHandling: 'NONE',
        currencyDefault: 'PLN',
        summaryKeywords: [],
      },
      sampleCount: 1,
    },
  ];

  const landscape = probeSupplierDocumentLandscape({
    siteName: 'testowa',
    supplierNip: '1234563218',
    supplierName: 'FIRMA TESTOWA ALFA SP. Z O.O.',
    invoices: [fv],
    wzDocs: [],
    commercialDocs: [rez],
    supplierTemplates,
    existingSchema: null,
  });

  assert.equal(landscape.needsDiscoveryWizard, true);
  assert.equal(landscape.triggerReason, 'FIRST_TIME_SUPPLIER');
  assert.equal(landscape.detectedPairPreviews.length, 1);
  assert.equal(landscape.detectedPairPreviews[0].streamKind, 'COMMERCIAL_POOL');
  assert.equal(landscape.detectedPairPreviews[0].baseDocRoleLabel, 'Rezerwacja towaru');
  assert.equal(landscape.detectedPairPreviews[0].priceDiffNet, 240);
  assert.equal(landscape.detectedPairPreviews[0].isDiscountOnInvoice, true);

  const plan = buildFallbackDiscoveryPlan({
    siteName: 'testowa',
    supplierNip: '1234563218',
    supplierName: 'FIRMA TESTOWA ALFA SP. Z O.O.',
    landscape,
  });

  const run = runDeterministicSettlement({
    siteName: 'testowa',
    supplierNip: '1234563218',
    supplierName: 'FIRMA TESTOWA ALFA SP. Z O.O.',
    invoices: [fv],
    wzDocs: [],
    commercialDocs: [rez],
    supplierTemplates,
    schema: plan.proposedSchema,
  });

  assert.equal(run.summary.matchedLinesCount, 1);
  assert.equal(run.summary.extraInvoiceLinesCount, 0);
  assert.equal(run.summary.totalDiscountSavedNet, 240);
  assert.equal(run.lineMatches[0].status, 'MATCHED_WITH_DISCOUNT');
  assert.equal(run.lineMatches[0].wzSources[0].sourceRoleLabel, 'Rezerwacja towaru');
});

test('Ewolucja wielomiesięczna CMB (v1 WZ_DELIVERY -> v2 WZ_DELIVERY + COMMERCIAL_POOL)', () => {
  const v1Schema = buildDefaultPresetSchema({
    supplierNip: '8720001122',
    supplierName: 'CMB',
    preset: 'OGRODNIK_SITE_POOL',
  });

  const fv1 = makeDoc({
    id: 'fv_cmb_1',
    typ: 'FAKTURA_VAT',
    numer: 'FV/01/2026',
    data: '2026-11-15',
    supplierName: 'CMB',
    supplierNip: '8720001122',
    siteName: 'SZERZYNY',
    items: [{ lp: 1, name: 'STAL ŻEBROWANA FI 12', qty: 1000, unit: 'kg', unitNet: 4.0, net: 4000 }],
  });
  const wz1 = makeDoc({
    id: 'wz_cmb_1',
    typ: 'WZ',
    numer: 'WZ/01/2026',
    data: '2026-11-10',
    supplierName: 'CMB',
    supplierNip: '8720001122',
    siteName: 'SZERZYNY',
    items: [{ lp: 1, name: 'STAL ŻEBROWANA FI 12', qty: 1000, unit: 'kg', unitNet: 4.0, net: 4000 }],
  });
  const fv2 = makeDoc({
    id: 'fv_cmb_2',
    typ: 'FAKTURA_VAT',
    numer: 'FV/02/2026',
    data: '2026-12-15',
    supplierName: 'CMB',
    supplierNip: '8720001122',
    siteName: 'SZERZYNY',
    items: [{ lp: 1, name: 'STYROPIAN EPS 100', qty: 50, unit: 'm3', unitNet: 200, net: 10000 }],
  });
  const rez2 = makeDoc({
    id: 'rez_cmb_2',
    typ: 'INNY',
    numer: 'REZ/02/2026',
    data: '2026-12-05',
    supplierName: 'CMB',
    supplierNip: '8720001122',
    siteName: 'SZERZYNY',
    items: [{ lp: 1, name: 'STYROPIAN EPS 100', qty: 50, unit: 'm3', unitNet: 200, net: 10000 }],
  });

  // v1 run matches only FV1 <-> WZ1
  const runV1 = runDeterministicSettlement({
    siteName: 'SZERZYNY',
    supplierNip: '8720001122',
    supplierName: 'CMB',
    invoices: [fv1, fv2],
    wzDocs: [wz1],
    commercialDocs: [rez2],
    schema: v1Schema,
  });
  assert.equal(runV1.summary.matchedLinesCount, 1);
  assert.equal(runV1.summary.extraInvoiceLinesCount, 1);

  // Landscape detects NEW_UNHANDLED_DOCUMENT_STREAM for COMMERCIAL_POOL
  const landscape = probeSupplierDocumentLandscape({
    siteName: 'SZERZYNY',
    supplierNip: '8720001122',
    supplierName: 'CMB',
    invoices: [fv1, fv2],
    wzDocs: [wz1],
    commercialDocs: [rez2],
    existingSchema: v1Schema,
  });
  assert.equal(landscape.needsDiscoveryWizard, true);
  assert.equal(landscape.triggerReason, 'NEW_UNHANDLED_DOCUMENT_STREAM');
  assert.ok(landscape.unhandledCandidateStreams.includes('COMMERCIAL_POOL'));

  // Extending schema to v2 matches BOTH FV1<->WZ1 and FV2<->REZ2
  const planV2 = buildFallbackDiscoveryPlan({
    siteName: 'SZERZYNY',
    supplierNip: '8720001122',
    supplierName: 'CMB',
    landscape,
    existingSchema: v1Schema,
  });
  assert.equal(planV2.proposedSchema.version, 2);
  const runV2 = runDeterministicSettlement({
    siteName: 'SZERZYNY',
    supplierNip: '8720001122',
    supplierName: 'CMB',
    invoices: [fv1, fv2],
    wzDocs: [wz1],
    commercialDocs: [rez2],
    schema: planV2.proposedSchema,
  });
  assert.equal(runV2.summary.matchedLinesCount, 2);
  assert.equal(runV2.summary.extraInvoiceLinesCount, 0);
});

test('CONTRACT_SERVICE: Umowa + Faktura za usługę + alert braku Protokołu Odbioru', () => {
  const umowa: ContextDocumentRecord = {
    meta: {
      documentId: 'ctx_umowa_1',
      rodzinaDokumentu: 'KONTRAKTY_I_KONTEKST',
      ksiegujJakoKoszt: false,
      processedAtIso: '2026-12-01T10:00:00.000Z',
      modelUsed: 'test',
    },
    dostawca: { nazwa: 'ELEKTRO BUD', nip: '5556667788' },
    nabywca: { nazwa: 'PESAM', nip: '8720004013' },
    dokument: {
      typ: 'UMOWA',
      numer: 'UM/10/2026',
      dataWystawienia: '2026-12-01',
      waluta: 'PLN',
    },
    budowa: {
      przypisanaBudowa: 'testowa',
      budowaId: 's_testowa',
      statusDopasowania: 'AUTO_MATCHED',
      surowyTekstZBudowy: 'testowa',
    },
    warunkiFinansowe: {
      modelRozliczenia: 'RYCZALT',
      limitKwotyNetto: 25000,
      limitKwotyBrutto: 30750,
      terminPlatnosciDni: 14,
      formaPlatnosci: 'przelew',
      wymaganeDokumentyPrzedFaktura: ['PROTOKOL_ODBIORU'],
      kaucjaGwarancyjna: null,
    },
    tabelaPozycjiUmownych: [],
    audytMatematycznyKontraktu: {
      status: 'BEZ_TABELI_KWOTOWEJ',
      sumaPozycjiNetto: null,
      limitDeklarowanyNetto: 25000,
      roznicaNetto: null,
      bledneWierszeLp: [],
      podsumowanie: 'OK',
    },
    zobowiazaniaIAlertyDlaRozliczenia: [],
    streszczeniePl: 'Instalacje elektryczne ryczałt 25 000 zł',
  };

  const protokol: ContextDocumentRecord = {
    ...umowa,
    meta: { ...umowa.meta, documentId: 'ctx_prot_1' },
    dokument: { ...umowa.dokument, typ: 'PROTOKOL_ODBIORU', numer: 'PROT/10/2026' },
  };

  const fv = makeDoc({
    id: 'fv_elec_1',
    typ: 'FAKTURA_VAT',
    numer: 'FV/ELEK/01/2026',
    data: '2026-12-20',
    supplierName: 'ELEKTRO BUD',
    supplierNip: '5556667788',
    siteName: 'testowa',
    items: [
      {
        lp: 1,
        name: 'Wykonanie robót budowlanych wg umowy',
        qty: 1,
        unit: 'kpl.',
        unitNet: 25000,
        net: 25000,
      },
    ],
  });

  const landscape = probeSupplierDocumentLandscape({
    siteName: 'testowa',
    supplierNip: '5556667788',
    supplierName: 'ELEKTRO BUD',
    invoices: [fv],
    wzDocs: [],
    commercialDocs: [],
    contractDocs: [umowa],
  });
  const plan = buildFallbackDiscoveryPlan({
    siteName: 'testowa',
    supplierNip: '5556667788',
    supplierName: 'ELEKTRO BUD',
    landscape,
  });

  // Without protocol under default WARN policy -> matched 1/1, non-blocking reminder (NOT blocking missingWzAlerts)
  const runNoProto = runDeterministicSettlement({
    siteName: 'testowa',
    supplierNip: '5556667788',
    supplierName: 'ELEKTRO BUD',
    invoices: [fv],
    wzDocs: [],
    contractDocs: [umowa],
    schema: plan.proposedSchema,
  });
  assert.equal(runNoProto.summary.matchedLinesCount, 1);
  assert.equal(runNoProto.summary.missingWzDocsCount, 0);
  assert.equal(runNoProto.protocolReminders?.length, 1);
  assert.match(runNoProto.protocolReminders![0].missingWzNumber, /PROTOKÓŁ ODBIORU/);

  // Explicit REQUIRED policy -> blocking alert
  const requiredSchema = {
    ...plan.proposedSchema,
    streams: plan.proposedSchema.streams?.map((st) =>
      st.kind === 'CONTRACT_SERVICE'
        ? { ...st, protocolPolicy: 'REQUIRED' as const, requireSignedProtocol: true }
        : st
    ),
  };
  const runReqProto = runDeterministicSettlement({
    siteName: 'testowa',
    supplierNip: '5556667788',
    supplierName: 'ELEKTRO BUD',
    invoices: [fv],
    wzDocs: [],
    contractDocs: [umowa],
    schema: requiredSchema,
  });
  assert.equal(runReqProto.summary.missingWzDocsCount, 1);
  assert.equal(runReqProto.missingWzAlerts[0].alertKind, 'MISSING_PROTOCOL');

  // Explicit NONE policy -> 0 alerts & 0 reminders
  const noneSchema = {
    ...plan.proposedSchema,
    streams: plan.proposedSchema.streams?.map((st) =>
      st.kind === 'CONTRACT_SERVICE'
        ? { ...st, protocolPolicy: 'NONE' as const, requireSignedProtocol: false }
        : st
    ),
  };
  const runNoneProto = runDeterministicSettlement({
    siteName: 'testowa',
    supplierNip: '5556667788',
    supplierName: 'ELEKTRO BUD',
    invoices: [fv],
    wzDocs: [],
    contractDocs: [umowa],
    schema: noneSchema,
  });
  assert.equal(runNoneProto.summary.missingWzDocsCount, 0);
  assert.equal(runNoneProto.protocolReminders?.length ?? 0, 0);

  // With protocol -> matched 1/1 and 0 missing protocol alerts or reminders
  const runWithProto = runDeterministicSettlement({
    siteName: 'testowa',
    supplierNip: '5556667788',
    supplierName: 'ELEKTRO BUD',
    invoices: [fv],
    wzDocs: [],
    contractDocs: [umowa, protokol],
    schema: requiredSchema,
  });
  assert.equal(runWithProto.summary.matchedLinesCount, 1);
  assert.equal(runWithProto.summary.missingWzDocsCount, 0);
  assert.equal(runWithProto.protocolReminders?.length ?? 0, 0);
});

test('4-stage contract puts future stages in contractProgress instead of openWzRemainders, and runSiteSettlementBatch scales to 20 firms', () => {
  const umowa4: ContextDocumentRecord = {
    meta: {
      documentId: 'ctx_mur_1',
      rodzinaDokumentu: 'KONTRAKTY_I_KONTEKST',
      ksiegujJakoKoszt: false,
      processedAtIso: '2026-11-01T10:00:00Z',
      modelUsed: 'gemini-4-hydrogen',
    },
    dostawca: { nazwa: 'Testbud', nip: '1111111111' },
    nabywca: { nazwa: 'PESAM', nip: '8720004013' },
    dokument: { typ: 'UMOWA', numer: 'UM/2026/1', dataWystawienia: '2026-11-01', waluta: 'PLN' },
    budowa: { przypisanaBudowa: 'SIM RYGLICE', budowaId: 'ryg', statusDopasowania: 'AUTO_MATCHED', surowyTekstZBudowy: 'Ryglice' },
    warunkiFinansowe: {
      modelRozliczenia: 'STAWKI_JEDNOSTKOWE',
      limitKwotyNetto: 25000,
      limitKwotyBrutto: null,
      terminPlatnosciDni: 30,
      formaPlatnosci: 'przelew',
      wymaganeDokumentyPrzedFaktura: ['PROTOKOL_ODBIORU'],
      kaucjaGwarancyjna: null,
    },
    tabelaPozycjiUmownych: [1, 2, 3, 4].map((lp) => ({
      lp,
      opis: `Etap ${lp} - Roboty murarskie`,
      ilosc: 500,
      jm: 'm2',
      cenaJednNetto: 12.5,
      wartoscNetto: 6250,
    })),
    audytMatematycznyKontraktu: {
      status: 'SPÓJNY_MATEMATYCZNIE',
      sumaPozycjiNetto: 25000,
      limitDeklarowanyNetto: 25000,
      roznicaNetto: 0,
      bledneWierszeLp: [],
      podsumowanie: 'OK',
    },
    zobowiazaniaIAlertyDlaRozliczenia: [],
    streszczeniePl: '4 etapy',
  };

  const fvEtap1 = makeDoc({
    id: 'fv_mur_1',
    typ: 'FAKTURA_VAT',
    numer: 'FA/MUR/1',
    data: '2026-11-17',
    supplierNip: '1111111111',
    supplierName: 'Testbud',
    siteName: 'SIM RYGLICE',
    items: [{ lp: 1, name: 'Etap 1 - Roboty murarskie', qty: 500, unit: 'm2', unitNet: 12.5, net: 6250 }],
  });

  // Add 19 material suppliers (FV + WZ) to verify 20-supplier batch scale
  const matRecords: IncomingDocumentRecord[] = [];
  for (let i = 1; i <= 19; i++) {
    const nip = `222000${String(i).padStart(4, '0')}`;
    const name = `Dostawca Mat ${i}`;
    matRecords.push(
      makeDoc({
        id: `fv_mat_${i}`,
        typ: 'FAKTURA_VAT',
        numer: `FV/MAT/${i}`,
        data: '2026-11-15',
        supplierNip: nip,
        supplierName: name,
        siteName: 'SIM RYGLICE',
        items: [{ lp: 1, name: 'Cement', qty: 10, unit: 'szt.', unitNet: 100, net: 1000 }],
      }),
      makeDoc({
        id: `wz_mat_${i}`,
        typ: 'WZ',
        numer: `WZ/MAT/${i}`,
        data: '2026-11-14',
        supplierNip: nip,
        supplierName: name,
        siteName: 'SIM RYGLICE',
        items: [{ lp: 1, name: 'Cement', qty: 10, unit: 'szt.', unitNet: 100, net: 1000 }],
      })
    );
  }

  const batch = runSiteSettlementBatch({
    siteName: 'SIM RYGLICE',
    siteRecords: [fvEtap1, ...matRecords],
    siteContextDocs: [umowa4],
    schemas: [],
    templates: [],
    monthKey: '2026-11',
  });

  assert.equal(batch.totals.suppliersCount, 20);
  assert.equal(batch.totals.servicesSuppliersCount, 1);
  assert.equal(batch.totals.materialsSuppliersCount, 19);
  assert.equal(batch.totals.totalInvoiceNet, 6250 + 19000);
  assert.equal(batch.totals.totalContractCount, 1);

  const testbud = batch.suppliers.find((s) => s.supplierNip === '1111111111')!;
  assert.equal(testbud.runResult.openWzRemainders.length, 0);
  assert.equal(testbud.runResult.contractProgress?.length, 1);
  assert.equal(testbud.runResult.contractProgress![0].remainingStagesCount, 3);
  assert.equal(testbud.runResult.contractProgress![0].remainingNet, 18750);
  assert.equal(testbud.runResult.summary.missingWzDocsCount, 0);
  assert.equal(testbud.runResult.protocolReminders?.length, 1);
});

test('auditContractCommercialTerms and auditSiteRulesAndHistoricalPrices detect terms, kaucja, limit, deadline, site rules, and >5% price hikes', () => {
  const contract: ContextDocumentRecord = {
    meta: {
      documentId: 'ctx_aud_1',
      rodzinaDokumentu: 'KONTRAKTY_I_KONTEKST',
      ksiegujJakoKoszt: false,
      processedAtIso: '2026-11-01T10:00:00Z',
      modelUsed: 'gemini-4-hydrogen',
    },
    dostawca: { nazwa: 'Testbud', nip: '1111111111' },
    nabywca: { nazwa: 'PESAM', nip: '8720004013' },
    dokument: {
      typ: 'UMOWA',
      numer: 'UM/AUD/1',
      dataWystawienia: '2026-11-01',
      okresOd: '2026-11-01',
      okresDo: '2026-12-30',
      waluta: 'PLN',
    },
    budowa: { przypisanaBudowa: 'SIM RYGLICE', budowaId: 's1', statusDopasowania: 'AUTO_MATCHED', surowyTekstZBudowy: 'Ryglice' },
    warunkiFinansowe: {
      modelRozliczenia: 'ETAPOWY',
      limitKwotyNetto: 10000,
      limitKwotyBrutto: null,
      terminPlatnosciDni: 30,
      formaPlatnosci: 'przelew',
      wymaganeDokumentyPrzedFaktura: [],
      kaucjaGwarancyjna: '5% na 36 mies.',
      karaDziennaProcent: 0.5,
    },
    tabelaPozycjiUmownych: [],
    audytMatematycznyKontraktu: { status: 'BEZ_TABELI_KWOTOWEJ', sumaPozycjiNetto: null, limitDeklarowanyNetto: 10000, roznicaNetto: null, bledneWierszeLp: [], podsumowanie: '' },
    zobowiazaniaIAlertyDlaRozliczenia: [],
    streszczeniePl: '',
  };

  const prevInv = makeDoc({
    id: 'fv_prev',
    typ: 'FAKTURA_VAT',
    numer: 'FV/PREV/1',
    data: '2026-11-10',
    supplierNip: '1111111111',
    supplierName: 'Testbud',
    siteName: 'SIM RYGLICE',
    items: [{ lp: 1, name: 'Cement', qty: 10, unit: 'szt.', unitNet: 100, net: 1000 }],
  });

  const curInv = makeDoc({
    id: 'fv_cur',
    typ: 'FAKTURA_VAT',
    numer: 'FV/CUR/2',
    data: '2026-12-20',
    supplierNip: '1111111111',
    supplierName: 'Testbud',
    siteName: 'SIM RYGLICE',
    extra: { terminPlatnosci: '2026-12-30' }, // 10 dni zamiast 30 dni
    items: [{ lp: 1, name: 'Cement', qty: 100, unit: 'szt.', unitNet: 112, net: 11200 }],
  });
  curInv.kontrolaZasadBudowy = {
    maNaruszenia: true,
    liczbaOstrzezen: 1,
    liczbaBlokad: 0,
    naruszenia: [
      {
        ruleId: 'r1',
        lineLp: 1,
        productName: 'Cement',
        categoryId: '01.01',
        severity: 'WARNING',
        reason: 'Zakaz zakupu z zewnątrz',
        naturalRuleText: 'Nie kupuj cementu',
        matchedBy: 'KEYWORD',
      },
    ],
  };

  const cWarns = auditContractCommercialTerms({
    invoices: [curInv],
    contractDocs: [contract],
    historicalInvoices: [prevInv],
    nowIso: '2026-12-26T10:00:00Z',
  });
  const kinds = new Set(cWarns.map((w) => w.kind));
  assert.ok(kinds.has('RETENTION_DEPOSIT_REMINDER'));
  assert.ok(kinds.has('CONTRACT_DEADLINE_SOON'));
  assert.ok(kinds.has('CONTRACT_LIMIT_WARNING'));
  assert.ok(kinds.has('PAYMENT_TERM_MISMATCH'));

  const hWarns = auditSiteRulesAndHistoricalPrices({
    invoices: [curInv],
    historicalSupplierInvoices: [prevInv],
  });
  assert.ok(hWarns.some((w) => w.kind === 'SITE_RULE_VIOLATION'));
  assert.ok(hWarns.some((w) => w.kind === 'HISTORICAL_PRICE_INCREASE'));
});

test('Ogrodnik: skrócona nazwa z wydruku WZ (prefiks) spina się 100% z pełną nazwą na FV', () => {
  const schema = buildDefaultPresetSchema({
    supplierNip: '8722386467',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    preset: 'OGRODNIK_SITE_POOL',
  });

  const wz1 = makeDoc({
    id: 'wz_ogr_1646',
    typ: 'WZ',
    numer: 'WZP/1646/2026/D',
    data: '2026-11-24',
    supplierNip: '8722386467',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    siteName: 'MAGAZYN',
    items: [
      { lp: 1, code: '89038', name: 'WORKI NA ŚMIECI STYROPIAN B', qty: 1, unit: 'szt.', unitNet: 20.78, net: 20.78 },
      { lp: 2, code: '72276', name: 'CHLOREK MAGNEZU 25KG', qty: 1, unit: 'szt.', unitNet: 61.72, net: 61.72 },
    ],
  });

  const fv = makeDoc({
    id: 'fv_ogr_3063',
    typ: 'FAKTURA_VAT',
    numer: 'FA/3063/2026/D',
    data: '2026-11-30',
    supplierNip: '8722386467',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    siteName: 'MAGAZYN',
    items: [
      {
        lp: 1,
        code: '5903418304638',
        name: 'WORKI NA ŚMIECI STYROPIAN BARDZO MOCNE 380L 10SZT TRANSPARENTNE G71269-1',
        qty: 1,
        unit: 'szt.',
        unitNet: 20.78,
        net: 20.78,
      },
      { lp: 2, code: '4260051751146', name: 'CHLOREK MAGNEZU 25KG', qty: 1, unit: 'szt.', unitNet: 61.72, net: 61.72 },
    ],
  });

  const res = runDeterministicSettlement({
    siteName: 'MAGAZYN',
    supplierNip: '8722386467',
    supplierName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    invoices: [fv],
    wzDocs: [wz1],
    schema,
  });

  assert.equal(res.summary.matchedLinesCount, 2);
  assert.equal(res.missingWzAlerts.length, 0);
  assert.equal(res.lineMatches.every((m) => m.status === 'MATCHED_OK'), true);
  assert.equal(res.summary.totalInvoiceNet, 82.5);
  assert.equal(res.summary.totalWzMatchedNet, 82.5);
});
