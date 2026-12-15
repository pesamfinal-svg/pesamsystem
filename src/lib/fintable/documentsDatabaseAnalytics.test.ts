import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateProductCatalog,
  buildCostBreakdown,
  buildLedgerCsv,
  computeDatabaseKpis,
  flattenIncomingLineItems,
} from './documentsDatabaseAnalytics';
import type { IncomingDocumentRecord } from './types';

function makeRecord(overrides?: Partial<IncomingDocumentRecord>): IncomingDocumentRecord {
  return {
    meta: {
      documentId: 'doc_1',
      processedAtIso: '2026-12-12T10:00:00.000Z',
      templateId: 'tpl_ogrodnik_wz',
      templateName: 'OGRODNIK RUCIAK (WZ)',
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FAST_PATH',
      modelStrategy: 'gemini-3.5-flash-lite',
      matcherDiagnostics: {
        nipMatched: true,
        matchedNip: '8722386467',
        supplierSource: 'NIP_EXACT',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: true,
      },
    },
    dostawca: {
      nazwa: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
      nip: '8722386467',
    },
    nabywca: {
      nazwa: 'PESAM SP. Z O. O.',
      nip: '8720004013',
    },
    dokument: {
      typ: 'WZ',
      numer: 'WZP/1671/2026/D',
      dataWystawienia: '2026-11-27',
      waluta: 'PLN',
    },
    tabelaPozycji: [
      {
        lp: 1,
        zWydruku: {
          codePkwiu: '08669',
          productName: 'KOŁEK DO STYROPIANU 50MM',
          quantity: 10,
          unit: 'SZT',
          unitNetPrice: 0.54,
          netValue: 5.4,
          unitGrossPrice: 0.67,
          grossValue: 6.7,
          vatValue: 1.3,
        },
        wirtualneWyliczone: {
          vatRateLabel: '23%',
        },
      },
      {
        lp: 2,
        zWydruku: {
          codePkwiu: '3575',
          productName: 'DRIVA 14X32MM (PLATISK)',
          quantity: 10,
          unit: 'szt.',
          unitNetPrice: 0.24,
          netValue: 2.4,
          unitGrossPrice: 0.29,
          grossValue: 2.9,
          vatValue: 0.5,
        },
        wirtualneWyliczone: {
          vatRateLabel: '23%',
        },
      },
    ],
    podsumowanie: {
      razemNetto: 7.8,
      razemVat: 1.8,
      razemBrutto: 9.6,
      koszykiVat: [],
    },
    audytMatematyczny: {
      status: 'SPÓJNY_MATEMATYCZNIE',
      zdaneTesty: 9,
      wszystkieTesty: 9,
      uzyteSkille: ['LINE_NET_QTY_X_PRICE'],
      podsumowanie: 'OK',
    },
    polaDodatkowe: {
      budowa: 'Magazyn Sołtys',
    },
    ...overrides,
  };
}

test('computeDatabaseKpis and buildCostBreakdown compute exact big.js totals and supplier/site shares', () => {
  const r1 = makeRecord();
  const r2 = makeRecord({
    meta: {
      ...r1.meta,
      documentId: 'doc_2',
      routingPath: 'FIRST_SCAN_HEAVY',
    },
    dostawca: { nazwa: 'Hurtownia Stal-Bud', nip: '1112223344' },
    dokument: { typ: 'FAKTURA_VAT', numer: 'FV/2026/99', dataWystawienia: '2026-12-01', waluta: 'PLN' },
    tabelaPozycji: [
      {
        lp: 1,
        zWydruku: {
          productName: 'KOŁEK DO STYROPIANU 50MM',
          quantity: 100,
          unit: 'szt',
          unitNetPrice: 0.6,
          netValue: 60,
          vatRateLabel: '23%',
          vatValue: 13.8,
          grossValue: 73.8,
        },
        wirtualneWyliczone: {},
      },
    ],
    podsumowanie: { razemNetto: 60, razemVat: 13.8, razemBrutto: 73.8, koszykiVat: [] },
    audytMatematyczny: {
      status: 'BŁĄD_DO_WERYFIKACJI',
      zdaneTesty: 7,
      wszystkieTesty: 8,
      uzyteSkille: [],
      podsumowanie: 'Rozbieżność',
    },
    polaDodatkowe: {},
  });

  const kpis = computeDatabaseKpis([r1, r2]);
  assert.equal(kpis.documentCount, 2);
  assert.equal(kpis.verifiedCount, 1);
  assert.equal(kpis.errorCount, 1);
  assert.equal(kpis.verifiedPercent, 50);
  assert.equal(kpis.fastPathCount, 1);
  assert.equal(kpis.totalNet, 67.8);
  assert.equal(kpis.totalVat, 15.6);
  assert.equal(kpis.totalGross, 83.4);
  assert.equal(kpis.uniqueSuppliersCount, 2);
  assert.equal(kpis.uniqueSitesCount, 1);

  const bySupplier = buildCostBreakdown([r1, r2], 'supplier');
  assert.equal(bySupplier.length, 2);
  assert.equal(bySupplier[0].label, 'Hurtownia Stal-Bud');
  assert.equal(bySupplier[0].totalGross, 73.8);

  const bySite = buildCostBreakdown([r1, r2], 'site');
  assert.equal(bySite.length, 2);
  assert.ok(bySite.some((g) => g.label === 'Magazyn Sołtys' && g.totalGross === 9.6));
  assert.ok(bySite.some((g) => g.label === 'Nieprzypisana budowa' && g.totalGross === 73.8));
});

test('flattenIncomingLineItems & aggregateProductCatalog detect unit price spread across deliveries and export valid CSV', () => {
  const r1 = makeRecord();
  const r2 = makeRecord({
    meta: { ...r1.meta, documentId: 'doc_2' },
    dokument: { typ: 'WZ', numer: 'WZP/1700/2026/D', dataWystawienia: '2026-12-02', waluta: 'PLN' },
    tabelaPozycji: [
      {
        lp: 1,
        zWydruku: {
          productName: 'KOŁEK DO STYROPIANU 50MM',
          quantity: 20,
          unit: 'SZT',
          unitNetPrice: 0.6,
          netValue: 12,
          grossValue: 14.76,
        },
        wirtualneWyliczone: { vatRateLabel: '23%' },
      },
    ],
  });

  const flat = flattenIncomingLineItems([r1, r2]);
  assert.equal(flat.length, 3);
  assert.equal(flat[0].vatRate, '23%');

  const catalog = aggregateProductCatalog(flat);
  const kolek = catalog.find((c) => c.productName.includes('KOŁEK'));
  assert.ok(kolek);
  assert.equal(kolek.deliveryCount, 2);
  assert.equal(kolek.totalQuantity, 30);
  assert.equal(kolek.minUnitNet, 0.54);
  assert.equal(kolek.maxUnitNet, 0.6);
  assert.ok((kolek.priceSpreadPercent ?? 0) > 10);

  const csv = buildLedgerCsv([r1, r2]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('WZP/1671/2026/D'));
  assert.ok(csv.includes('Magazyn Sołtys'));
});

test('extracts przypisanaBudowa from Module 2 polaDodatkowe and reads real Polish printed headers in Katalog Pozycji i Cen', () => {
  const realWzRecord = makeRecord({
    polaDodatkowe: {
      przypisanaBudowa: 'MAGAZYN',
      budowaDopasowanie: 'EXACT_NAME',
      budowaZDokumentu: 'MAGAZYN',
    },
    tabelaPozycji: [
      {
        lp: 1,
        zWydruku: {
          Kod: '89038',
          'Nazwa towaru': 'WORKI NA ŚMIECI STYROPIAN B',
          Ilość: 1,
          'jm.': 'szt.',
          'Cena sprzed. netto': 20.78,
          'Wartość w cenach sprzed. netto': 20.78,
          'Cena sprzed. brutto': 25.56,
          'Wartość w cenach sprzed. brutto': 25.56,
          'Odchyl. na VAT': 4.78,
        },
        wirtualneWyliczone: {
          'Stawka VAT': '23%',
        },
      },
    ],
  });

  const bySite = buildCostBreakdown([realWzRecord], 'site');
  assert.equal(bySite.length, 1);
  assert.equal(bySite[0].label, 'MAGAZYN');

  const flat = flattenIncomingLineItems([realWzRecord]);
  assert.equal(flat.length, 1);
  assert.equal(flat[0].siteName, 'MAGAZYN');
  assert.equal(flat[0].productName, 'WORKI NA ŚMIECI STYROPIAN B');
  assert.equal(flat[0].code, '89038');
  assert.equal(flat[0].quantity, 1);
  assert.equal(flat[0].unitNetPrice, 20.78);
  assert.equal(flat[0].netValue, 20.78);
  assert.equal(flat[0].grossValue, 25.56);
  assert.equal(flat[0].vatRate, '23%');
});

