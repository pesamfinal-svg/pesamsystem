import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDocumentBusinessKey,
  deduplicateIncomingDocuments,
  hasSameDocumentContent,
} from './documentDeduplication';
import { computeDatabaseKpis } from './documentsDatabaseAnalytics';
import { buildDefaultPresetSchema, runDeterministicSettlement } from './settlementEngine';
import type { IncomingDocumentRecord } from './types';

function makeDoc(overrides: {
  id: string;
  typ?: IncomingDocumentRecord['dokument']['typ'];
  numer?: string;
  nip?: string;
  nazwa?: string;
  netto?: number;
  vat?: number;
  brutto?: number;
  qty?: number;
  unitNet?: number;
  verified?: boolean;
  processedAtIso?: string;
  obiegPodpisow?: IncomingDocumentRecord['obiegPodpisow'];
  obiegKorekty?: IncomingDocumentRecord['obiegKorekty'];
  stanRozliczenia?: IncomingDocumentRecord['stanRozliczenia'];
  notatkiKomunikatora?: IncomingDocumentRecord['notatkiKomunikatora'];
  siteName?: string;
}): IncomingDocumentRecord {
  const netto = overrides.netto ?? 19.94;
  const vat = overrides.vat ?? 4.58;
  const brutto = overrides.brutto ?? 24.52;
  const qty = overrides.qty ?? 2;
  const unitNet = overrides.unitNet ?? 9.97;

  return {
    meta: {
      documentId: overrides.id,
      processedAtIso: overrides.processedAtIso ?? '2026-11-27T10:00:00.000Z',
      templateId: 'tpl_test',
      templateName: 'Test Template',
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FAST_PATH',
      modelStrategy: 'gemini-3.5-flash-lite',
      matcherDiagnostics: {
        nipMatched: true,
        matchedNip: overrides.nip ?? '8722386467',
        supplierSource: 'NIP_EXACT',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: true,
      },
    },
    dostawca: {
      nazwa: overrides.nazwa ?? 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
      nip: overrides.nip ?? '8722386467',
    },
    nabywca: {
      nazwa: 'PESAM',
      nip: '8720004013',
    },
    dokument: {
      typ: overrides.typ ?? 'WZ',
      numer: overrides.numer ?? 'WZP/1669/2026/D',
      dataWystawienia: '27.11.2026',
      waluta: 'PLN',
    },
    tabelaPozycji: [
      {
        lp: 1,
        zWydruku: {
          'Nazwa towaru': 'PACA PCV 270MM',
          'Ilość': qty,
          'jm.': 'szt.',
          'Cena sprzed. netto': unitNet,
          'Wartość w cenach sprzed. netto': netto,
          'Wartość w cenach sprzed. brutto': brutto,
        },
        wirtualneWyliczone: {},
      },
    ],
    podsumowanie: {
      razemNetto: netto,
      razemVat: vat,
      razemBrutto: brutto,
      koszykiVat: [],
    },
    audytMatematyczny: {
      status: overrides.verified === false ? 'BŁĄD_DO_WERYFIKACJI' : 'SPÓJNY_MATEMATYCZNIE',
      zdaneTesty: overrides.verified === false ? 0 : 9,
      wszystkieTesty: 9,
      uzyteSkille: [],
      podsumowanie: 'Test',
    },
    ...(overrides.obiegPodpisow ? { obiegPodpisow: overrides.obiegPodpisow } : {}),
    ...(overrides.obiegKorekty ? { obiegKorekty: overrides.obiegKorekty } : {}),
    ...(overrides.stanRozliczenia ? { stanRozliczenia: overrides.stanRozliczenia } : {}),
    ...(overrides.notatkiKomunikatora ? { notatkiKomunikatora: overrides.notatkiKomunikatora } : {}),
    polaDodatkowe: {
      ...(overrides.siteName ? { przypisanaBudowa: overrides.siteName } : {}),
    },
  };
}

test('buildDocumentBusinessKey normalizes NIP, docType and whitespace and skips missing/BRAK numbers', () => {
  const a = makeDoc({ id: '1', nip: '872-238-64-67', numer: ' WZP / 1669 / 2026 / D ' });
  const b = makeDoc({ id: '2', nip: '8722386467', numer: 'wzp/1669/2026/d' });
  assert.equal(buildDocumentBusinessKey(a), 'WZ::8722386467::WZP/1669/2026/D');
  assert.equal(buildDocumentBusinessKey(a), buildDocumentBusinessKey(b));

  assert.equal(buildDocumentBusinessKey(makeDoc({ id: '3', numer: '' })), '');
  assert.equal(buildDocumentBusinessKey(makeDoc({ id: '4', numer: 'BRAK' })), '');
  assert.equal(buildDocumentBusinessKey(makeDoc({ id: '5', numer: 'BRAK-NR' })), '');
});

test('deduplicateIncomingDocuments merges notes, settlement and corrections without mutating inputs', () => {
  const copy1 = makeDoc({
    id: 'doc_1',
    verified: false,
    processedAtIso: '2026-11-27T10:00:00.000Z',
    notatkiKomunikatora: [
      {
        id: 'n1',
        createdAtIso: '2026-11-27T10:05:00.000Z',
        from: 'Kierowca',
        to: 'Biuro',
        kind: 'TEXT',
        text: 'Odebrano na bramie',
      },
    ],
    stanRozliczenia: {
      status: 'ROZLICZONA',
      powiazaneDokumenty: ['FA/1/2026'],
      powiazaneDokumentyIds: ['inv_1'],
    },
    obiegKorekty: {
      status: 'DO_WERYFIKACJI_KSIEGOWEJ',
      requestReason: 'Sprawdzić cenę',
      history: [
        {
          atIso: '2026-11-27T10:10:00.000Z',
          actorName: 'Monika',
          actorRole: 'BIURO',
          action: 'WYSLANO_DO_KOREKTY',
          note: 'Sprawdzić cenę',
          previousGross: 24.52,
          newGross: 24.52,
        },
      ],
    },
  });
  const copy2 = makeDoc({
    id: 'doc_2',
    verified: true,
    processedAtIso: '2026-11-27T11:00:00.000Z',
    notatkiKomunikatora: [
      {
        id: 'n2',
        createdAtIso: '2026-11-27T11:05:00.000Z',
        from: 'Monika',
        to: 'Księgowość',
        kind: 'TEXT',
        text: 'Zweryfikowano',
      },
    ],
    obiegKorekty: {
      status: 'ZATWIERDZONY_PO_KOREKCIE',
      approvedByName: 'Anna',
      history: [
        {
          atIso: '2026-11-27T11:10:00.000Z',
          actorName: 'Anna',
          actorRole: 'BIURO',
          action: 'ZATWIERDZONO_KOREKTE',
          note: 'OK',
          previousGross: 24.52,
          newGross: 24.52,
        },
      ],
    },
  });

  const out = deduplicateIncomingDocuments([copy1, copy2]);
  assert.equal(out.length, 1);
  assert.equal(out[0].meta.documentId, 'doc_2');
  assert.equal(out[0].notatkiKomunikatora?.length, 2);
  assert.equal(out[0].stanRozliczenia?.status, 'ROZLICZONA');
  assert.deepEqual(out[0].stanRozliczenia?.powiazaneDokumenty, ['FA/1/2026']);
  assert.equal(out[0].obiegKorekty?.status, 'ZATWIERDZONY_PO_KOREKCIE');
  assert.equal(out[0].obiegKorekty?.history?.length, 2);
  // Original input copy2 must remain unmutated
  assert.equal(copy2.notatkiKomunikatora?.length, 1);
  assert.equal(copy2.stanRozliczenia, undefined);
});

test('deduplicateIncomingDocuments preserves signature only when content is identical and blocks it when content changed', () => {
  const signedSame = makeDoc({
    id: 'doc_old_signed',
    verified: false,
    netto: 19.94,
    vat: 4.58,
    brutto: 24.52,
    qty: 2,
    unitNet: 9.97,
    obiegPodpisow: {
      status: 'PODPISANY_RECZNIE',
      wprowadzil: { osoba: 'Jan', rola: 'KIEROWNIK_BUDOWY', czasIso: '2026-11-27T09:00:00.000Z' },
      podpisal: 'Jan',
      podpisanoIso: '2026-11-27T09:05:00.000Z',
      powodStatusu: 'Podpisano ręcznie',
    },
  });
  const unsignedWinnerSame = makeDoc({
    id: 'doc_new_verified',
    verified: true,
    netto: 19.94,
    vat: 4.58,
    brutto: 24.52,
    qty: 2,
    unitNet: 9.97,
  });

  assert.equal(hasSameDocumentContent(signedSame, unsignedWinnerSame), true);
  const resSame = deduplicateIncomingDocuments([signedSame, unsignedWinnerSame]);
  assert.equal(resSame.length, 1);
  assert.equal(resSame[0].meta.documentId, 'doc_new_verified');
  assert.equal(resSame[0].obiegPodpisow?.status, 'PODPISANY_RECZNIE');
  assert.equal(resSame[0].obiegPodpisow?.podpisal, 'Jan');

  // Now change quantity/total in the winning copy -> signature MUST NOT transfer!
  const unsignedWinnerModified = makeDoc({
    id: 'doc_new_modified',
    verified: true,
    netto: 29.91,
    vat: 6.88,
    brutto: 36.79,
    qty: 3,
    unitNet: 9.97,
  });

  assert.equal(hasSameDocumentContent(signedSame, unsignedWinnerModified), false);
  const resMod = deduplicateIncomingDocuments([signedSame, unsignedWinnerModified]);
  assert.equal(resMod.length, 1);
  assert.equal(resMod[0].meta.documentId, 'doc_new_modified');
  assert.notEqual(resMod[0].obiegPodpisow?.status, 'PODPISANY_RECZNIE');
  assert.notEqual(resMod[0].obiegPodpisow?.status, 'PODPISANY_AUTOMATYCZNIE');
});

test('computeDatabaseKpis and runDeterministicSettlement do not double-count duplicate WZ copies', () => {
  const wz1 = makeDoc({ id: 'wz_a', siteName: 'TC DĘBICA H400 ŚCIANA', netto: 100, vat: 23, brutto: 123, qty: 10, unitNet: 10 });
  const wz2 = makeDoc({ id: 'wz_b', siteName: 'TC DĘBICA H400 ŚCIANA', netto: 100, vat: 23, brutto: 123, qty: 10, unitNet: 10 });
  const inv = makeDoc({
    id: 'fv_1',
    typ: 'FAKTURA_VAT',
    numer: 'FA/100/2026',
    siteName: 'TC DĘBICA H400 ŚCIANA',
    netto: 100,
    vat: 23,
    brutto: 123,
    qty: 10,
    unitNet: 10,
  });

  const kpis = computeDatabaseKpis([wz1, wz2]);
  assert.equal(kpis.documentCount, 1);
  assert.equal(kpis.totalNet, 100);
  assert.equal(kpis.totalGross, 123);

  const schema = buildDefaultPresetSchema({
    supplierNip: '8722386467',
    supplierName: 'Ogrodnik',
    preset: 'OGRODNIK_SITE_POOL',
  });

  const settled = runDeterministicSettlement({
    siteName: 'TC DĘBICA H400 ŚCIANA',
    supplierNip: '8722386467',
    supplierName: 'Ogrodnik',
    invoices: [inv],
    wzDocs: [wz1, wz2],
    schema,
  });
  assert.equal(settled.wzIdsConsidered.length, 1);
  assert.equal(settled.wzIdsMatched.length, 1);
  assert.equal(settled.openWzRemainders.length, 0);
  assert.equal(settled.summary.totalWzMatchedNet, 100);
});
