import assert from 'node:assert/strict';
import test from 'node:test';
import {
  summarizeContextDocsForSettlement,
  verifyContractTableMath,
  type ContextDocumentRecord,
} from './contextDocumentTypes';

test('verifyContractTableMath validates matching table, row errors, limit mismatch, and contracts without amounts', () => {
  const valid = verifyContractTableMath(
    [
      { lp: 1, opis: 'Stan surowy', ilosc: 100, jm: 'm2', cenaJednNetto: 250, wartoscNetto: 25000 },
      { lp: 2, opis: 'Dach', ilosc: 1, jm: 'kpl', cenaJednNetto: 15000, wartoscNetto: 15000 },
    ],
    40000
  );
  assert.equal(valid.status, 'SPÓJNY_MATEMATYCZNIE');
  assert.equal(valid.sumaPozycjiNetto, 40000);
  assert.equal(valid.roznicaNetto, 0);
  assert.deepEqual(valid.bledneWierszeLp, []);

  const rowErr = verifyContractTableMath(
    [
      { lp: 1, opis: 'Tynki', ilosc: 10, jm: 'm2', cenaJednNetto: 50, wartoscNetto: 550 },
    ],
    550
  );
  assert.equal(rowErr.status, 'ROZBIEŻNOŚĆ_DO_WERYFIKACJI');
  assert.deepEqual(rowErr.bledneWierszeLp, [1]);

  const limitErr = verifyContractTableMath(
    [
      { lp: 1, opis: 'Etap 1', ilosc: 1, jm: 'kpl', cenaJednNetto: 10000, wartoscNetto: 10000 },
    ],
    12000
  );
  assert.equal(limitErr.status, 'ROZBIEŻNOŚĆ_DO_WERYFIKACJI');
  assert.equal(limitErr.roznicaNetto, -2000);

  const noAmounts = verifyContractTableMath([
    { lp: 1, opis: 'Harmonogram bez kwot', ilosc: null, jm: null, cenaJednNetto: null, wartoscNetto: null },
  ]);
  assert.equal(noAmounts.status, 'BEZ_TABELI_KWOTOWEJ');
  assert.equal(noAmounts.sumaPozycjiNetto, null);
});

test('summarizeContextDocsForSettlement enforces ksiegujJakoKoszt=false and preserves terms and obligations', () => {
  const doc: ContextDocumentRecord = {
    meta: {
      documentId: 'ctx_umowa_1',
      rodzinaDokumentu: 'KONTRAKTY_I_KONTEKST',
      ksiegujJakoKoszt: false,
      processedAtIso: '2026-12-22T12:00:00.000Z',
      modelUsed: 'gemini-4-hydrogen',
    },
    dostawca: { nazwa: 'EKIPA ABC SP. Z O.O.', nip: '1112223344', rola: 'PODWYKONAWCA' },
    nabywca: { nazwa: 'PESAM', nip: '8720004013' },
    dokument: {
      typ: 'UMOWA',
      numer: 'UM/12/2026',
      dataWystawienia: '2026-12-01',
      okresOd: '2026-12-01',
      okresDo: '2027-06-30',
      waluta: 'PLN',
    },
    budowa: {
      przypisanaBudowa: 'TC DĘBICA H400 ŚCIANA',
      budowaId: 'site_tc',
      statusDopasowania: 'AUTO_MATCHED',
      surowyTekstZBudowy: 'TC Dębica',
    },
    warunkiFinansowe: {
      modelRozliczenia: 'ETAPOWY',
      limitKwotyNetto: 100000,
      limitKwotyBrutto: 123000,
      terminPlatnosciDni: 30,
      formaPlatnosci: 'przelew',
      wymaganeDokumentyPrzedFaktura: ['PROTOKOL_ODBIORU'],
      kaucjaGwarancyjna: '5% na 36 mies.',
    },
    tabelaPozycjiUmownych: [
      { lp: 1, opis: 'Etap I', ilosc: 1, jm: 'kpl', cenaJednNetto: 100000, wartoscNetto: 100000 },
    ],
    audytMatematycznyKontraktu: verifyContractTableMath(
      [{ lp: 1, opis: 'Etap I', ilosc: 1, jm: 'kpl', cenaJednNetto: 100000, wartoscNetto: 100000 }],
      100000
    ),
    zobowiazaniaIAlertyDlaRozliczenia: ['Wymagany protokół odbioru przed płatnością'],
    streszczeniePl: 'Umowa etapowa z kaucją 5%.',
  };

  const summary = summarizeContextDocsForSettlement([doc]);
  assert.equal(summary.length, 1);
  assert.equal(summary[0].ksiegujJakoKoszt, false);
  assert.equal(summary[0].warunkiFinansowe.limitKwotyNetto, 100000);
  assert.equal(summary[0].warunkiFinansowe.kaucjaGwarancyjna, '5% na 36 mies.');
  assert.deepEqual(summary[0].warunkiFinansowe.wymaganeDokumentyPrzedFaktura, ['PROTOKOL_ODBIORU']);
  assert.deepEqual(summary[0].zobowiazaniaIAlertyDlaRozliczenia, ['Wymagany protokół odbioru przed płatnością']);
});
