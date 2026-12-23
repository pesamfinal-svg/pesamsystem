import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyApprovedSettlementToRecords,
  buildDefaultPresetSchema,
  buildSettlementReportRecord,
  detectSettlementSchemaDrift,
  extractWzNumbersFromDocument,
  probeSupplierSettlementSample,
  runDeterministicSettlement,
} from './settlementEngine';
import type { IncomingDocumentRecord } from './types';

function makeDoc(params: {
  id: string;
  typ: 'WZ' | 'FAKTURA_VAT';
  numer: string;
  data: string;
  supplierName: string;
  supplierNip: string;
  siteName: string;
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
      templateId: 'tpl_test',
      templateName: 'Test',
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
