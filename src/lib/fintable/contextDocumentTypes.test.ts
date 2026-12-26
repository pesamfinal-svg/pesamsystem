import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findDuplicateContextDocument,
  groupContextDocumentsForExplorer,
  normalizeContractBlankFields,
  shouldHandoffToContextDocumentSpecialist,
  summarizeContextDocsForSettlement,
  syncBlankFieldsIntoContractRecord,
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

test('shouldHandoffToContextDocumentSpecialist routes contracts/annexes/protocols to the Contract Specialist', () => {
  const positives = [
    { detectedDocType: 'INNY', rawTitleHeader: 'Umowa o wykonanie robót murarskich nr ......' },
    { detectedDocType: 'INNY', rawTitleHeader: 'Aneks nr 2 do umowy' },
    { detectedDocType: 'INNY', rawTitleHeader: 'Protokół odbioru etapu I' },
    { detectedDocType: 'INNY', rawTitleHeader: 'Dokument', isContractOrProtocolFlag: true },
  ];
  for (const p of positives) {
    assert.equal(shouldHandoffToContextDocumentSpecialist(p).shouldHandoff, true, p.rawTitleHeader);
  }
});

test('shouldHandoffToContextDocumentSpecialist never steals financial / WZ / reservation documents', () => {
  const negatives = [
    { detectedDocType: 'FAKTURA_VAT', rawTitleHeader: 'Faktura VAT' },
    { detectedDocType: 'INNY', rawTitleHeader: 'Rezerwacja towaru' },
    { detectedDocType: 'INNY', rawTitleHeader: 'WYDANIE - PRZELEW nr WZP/1671' },
    { detectedDocType: 'INNY', rawTitleHeader: 'Faktura VAT do umowy nr 5/2026' },
    { detectedDocType: 'INNY', rawTitleHeader: 'WZORZEC UMOWY' },
    { detectedDocType: 'WZ', rawTitleHeader: 'Umowa', isContractOrProtocolFlag: true },
  ];
  for (const n of negatives) {
    assert.equal(shouldHandoffToContextDocumentSpecialist(n).shouldHandoff, false, n.rawTitleHeader);
  }
});

test('normalizeContractBlankFields classifies all 13 masonry blanks into settlement-required vs formal', () => {
  const rec: ContextDocumentRecord = {
    meta: {
      documentId: 'ctx_umowa_1',
      rodzinaDokumentu: 'KONTRAKTY_I_KONTEKST',
      ksiegujJakoKoszt: false,
      processedAtIso: '2026-12-26T19:00:00Z',
      modelUsed: 'gemini-4-hydrogen',
    },
    dostawca: { nazwa: 'Testbud', nip: '1111111111' },
    nabywca: { nazwa: 'PESAM', nip: '8720004013' },
    dokument: { typ: 'UMOWA', numer: 'DO UZUPEŁNIENIA (wzór)', dataWystawienia: '2026-11-01', waluta: 'PLN' },
    budowa: { przypisanaBudowa: 'SIM RYGLICE', budowaId: 's1', statusDopasowania: 'AUTO_MATCHED', surowyTekstZBudowy: 'Ryglice' },
    warunkiFinansowe: {
      modelRozliczenia: 'STAWKI_JEDNOSTKOWE',
      limitKwotyNetto: null,
      limitKwotyBrutto: null,
      terminPlatnosciDni: null,
      formaPlatnosci: 'przelew',
      wymaganeDokumentyPrzedFaktura: ['PROTOKOL_ODBIORU'],
      kaucjaGwarancyjna: null,
    },
    tabelaPozycjiUmownych: [
      { lp: 1, opis: 'Etap I', ilosc: 500, jm: 'm2', cenaJednNetto: null, wartoscNetto: null },
    ],
    audytMatematycznyKontraktu: {
      status: 'BEZ_TABELI_KWOTOWEJ',
      sumaPozycjiNetto: null,
      limitDeklarowanyNetto: null,
      roznicaNetto: null,
      bledneWierszeLp: [],
      podsumowanie: '',
    },
    zobowiazaniaIAlertyDlaRozliczenia: [],
    polaDoUzupelnienia: [
      'Numer umowy',
      'Data rozpoczęcia robót (§ 2 pkt 1)',
      'Data zakończenia robót (§ 2 pkt 1)',
      'Termin etapu I (§ 2 pkt 2)',
      'Termin etapu II (§ 2 pkt 2)',
      'Termin etapu III (§ 2 pkt 2)',
      'Termin etapu IV (§ 2 pkt 2)',
      'Stawka za 1 m2 netto (§ 3 pkt 1)',
      'Termin płatności w dniach (§ 4 pkt 4)',
      'Okres gwarancji w miesiącach (§ 6 pkt 1)',
      'Wysokość kary umownej za dzień opóźnienia w % (§ 6 pkt 2)',
      'Maksymalna wysokość kary umownej w % (§ 6 pkt 2)',
      'Podpisy Zamawiającego i Wykonawcy',
    ],
    streszczeniePl: 'Wzór umowy murarskiej',
  };

  const fields = normalizeContractBlankFields(rec);
  assert.equal(fields.length, 13);
  const req = fields.filter((f) => f.requiredForSettlement);
  assert.deepEqual(
    req.map((f) => f.target),
    ['CONTRACT_NUMBER', 'UNIT_RATE_NET', 'PAYMENT_DAYS']
  );
  assert.equal(fields.find((f) => f.target === 'STAGE_DEADLINE' && f.stageLp === 4)?.paragraf, '§ 2 pkt 2');
});

test('findDuplicateContextDocument detects re-uploaded template contract for same contractor/site/date', () => {
  const base: ContextDocumentRecord = {
    meta: {
      documentId: 'ctx_umowa_old',
      rodzinaDokumentu: 'KONTRAKTY_I_KONTEKST',
      ksiegujJakoKoszt: false,
      processedAtIso: '2026-12-26T18:00:00Z',
      modelUsed: 'gemini-4-hydrogen',
    },
    dostawca: { nazwa: 'Testbud', nip: '1111111111' },
    nabywca: { nazwa: 'PESAM', nip: '8720004013' },
    dokument: { typ: 'UMOWA', numer: 'DO UZUPEŁNIENIA', dataWystawienia: '2026-11-01', waluta: 'PLN' },
    budowa: { przypisanaBudowa: 'SIM RYGLICE', budowaId: 's1', statusDopasowania: 'AUTO_MATCHED', surowyTekstZBudowy: 'Ryglice' },
    warunkiFinansowe: {
      modelRozliczenia: 'ETAPOWY',
      limitKwotyNetto: null,
      limitKwotyBrutto: null,
      terminPlatnosciDni: null,
      formaPlatnosci: null,
      wymaganeDokumentyPrzedFaktura: [],
      kaucjaGwarancyjna: null,
    },
    tabelaPozycjiUmownych: [
      { lp: 1, opis: 'Etap I', ilosc: 500, jm: 'm2', cenaJednNetto: null, wartoscNetto: null },
      { lp: 2, opis: 'Etap II', ilosc: 500, jm: 'm2', cenaJednNetto: null, wartoscNetto: null },
      { lp: 3, opis: 'Etap III', ilosc: 500, jm: 'm2', cenaJednNetto: null, wartoscNetto: null },
      { lp: 4, opis: 'Etap IV', ilosc: 500, jm: 'm2', cenaJednNetto: null, wartoscNetto: null },
    ],
    audytMatematycznyKontraktu: { status: 'BEZ_TABELI_KWOTOWEJ', sumaPozycjiNetto: null, limitDeklarowanyNetto: null, roznicaNetto: null, bledneWierszeLp: [], podsumowanie: '' },
    zobowiazaniaIAlertyDlaRozliczenia: [],
    streszczeniePl: '',
  };
  const reupload: ContextDocumentRecord = {
    ...base,
    meta: { ...base.meta, documentId: 'ctx_umowa_new' },
  };
  const hit = findDuplicateContextDocument(reupload, [base]);
  assert.equal(hit?.meta.documentId, 'ctx_umowa_old');
});

test('groupContextDocumentsForExplorer collapses 5 Testbud contract copies into 1 dossier with inherited scan and attached protocol', () => {
  const mk = (
    id: string,
    typ: 'UMOWA' | 'PROTOKOL_ODBIORU',
    numer: string,
    name: string,
    opts?: { limit?: number | null; storagePath?: string }
  ): ContextDocumentRecord => ({
    meta: {
      documentId: id,
      rodzinaDokumentu: 'KONTRAKTY_I_KONTEKST',
      ksiegujJakoKoszt: false,
      processedAtIso: '2026-12-26T20:00:00Z',
      modelUsed: 'gemini-4-hydrogen',
      ...(opts?.storagePath ? { storagePath: opts.storagePath } : {}),
    },
    dostawca: { nazwa: name, nip: '1111111111' },
    nabywca: { nazwa: 'PESAM', nip: '8720004013' },
    dokument: { typ, numer, dataWystawienia: '2026-11-01', waluta: 'PLN' },
    budowa: { przypisanaBudowa: 'SIM RYGLICE', budowaId: 's1', statusDopasowania: 'AUTO_MATCHED', surowyTekstZBudowy: 'Ryglice' },
    warunkiFinansowe: {
      modelRozliczenia: 'ETAPOWY',
      limitKwotyNetto: opts?.limit ?? null,
      limitKwotyBrutto: null,
      terminPlatnosciDni: null,
      formaPlatnosci: null,
      wymaganeDokumentyPrzedFaktura: [],
      kaucjaGwarancyjna: null,
    },
    tabelaPozycjiUmownych: [
      { lp: 1, opis: 'Etap I', ilosc: 500, jm: 'm2', cenaJednNetto: opts?.limit ? 12.5 : null, wartoscNetto: opts?.limit ? 6250 : null },
    ],
    audytMatematycznyKontraktu: { status: 'BEZ_TABELI_KWOTOWEJ', sumaPozycjiNetto: null, limitDeklarowanyNetto: null, roznicaNetto: null, bledneWierszeLp: [], podsumowanie: '' },
    zobowiazaniaIAlertyDlaRozliczenia: [],
    streszczeniePl: '',
  });

  const docs: ContextDocumentRecord[] = [
    mk('c1', 'UMOWA', 'DO UZUPEŁNIENIA (wzór)', 'Przykładowa Firma Murarska Testbud', { storagePath: 'biuro_originals/c1.png' }),
    mk('c2', 'UMOWA', 'DO UZUPEŁNIENIA (wzór)', 'Przykładowa Firma Murarska Testbud', { storagePath: 'biuro_originals/c2.png' }),
    mk('c3', 'UMOWA', 'DO UZUPEŁNIENIA (wzór)', 'Przykładowa Firma Murarska Testbud (dane fikcyjne)'),
    mk('c4', 'UMOWA', '23123131', 'Przykładowa Firma Murarska Testbud', { limit: 25000 }),
    mk('c5', 'UMOWA', 'DO UZUPEŁNIENIA (wzór)', 'Przykładowa Firma Murarska Testbud'),
    mk('p1', 'PROTOKOL_ODBIORU', 'PROT/1/2026', 'Przykładowa Firma Murarska Testbud'),
  ];

  const dossiers = groupContextDocumentsForExplorer(docs);
  assert.equal(dossiers.length, 1);
  assert.equal(dossiers[0].primary.meta.documentId, 'c4');
  assert.equal(dossiers[0].primary.dokument.numer, '23123131');
  assert.equal(dossiers[0].effectiveStoragePath, 'biuro_originals/c1.png');
  assert.equal(dossiers[0].duplicateRecords.length, 4);
  assert.equal(dossiers[0].relatedDocs.length, 1);
  assert.equal(dossiers[0].relatedDocs[0].meta.documentId, 'p1');
});

test('syncBlankFieldsIntoContractRecord populates structured warranty, penalties, payment days, and stage deadlines', () => {
  const base: ContextDocumentRecord = {
    meta: {
      documentId: 'ctx_sync_1',
      rodzinaDokumentu: 'KONTRAKTY_I_KONTEKST',
      ksiegujJakoKoszt: false,
      processedAtIso: '2026-12-26T20:00:00Z',
      modelUsed: 'gemini-4-hydrogen',
    },
    dostawca: { nazwa: 'Testbud', nip: '1111111111' },
    nabywca: { nazwa: 'PESAM', nip: '8720004013' },
    dokument: { typ: 'UMOWA', numer: 'DO UZUPEŁNIENIA', dataWystawienia: '2026-11-01', waluta: 'PLN' },
    budowa: { przypisanaBudowa: 'SIM RYGLICE', budowaId: 's1', statusDopasowania: 'AUTO_MATCHED', surowyTekstZBudowy: 'Ryglice' },
    warunkiFinansowe: {
      modelRozliczenia: 'ETAPOWY',
      limitKwotyNetto: null,
      limitKwotyBrutto: null,
      terminPlatnosciDni: null,
      formaPlatnosci: 'przelew',
      wymaganeDokumentyPrzedFaktura: [],
      kaucjaGwarancyjna: null,
    },
    tabelaPozycjiUmownych: [
      { lp: 1, opis: 'Etap I', ilosc: 500, jm: 'm2', cenaJednNetto: 12.5, wartoscNetto: 6250 },
    ],
    audytMatematycznyKontraktu: { status: 'SPÓJNY_MATEMATYCZNIE', sumaPozycjiNetto: 6250, limitDeklarowanyNetto: null, roznicaNetto: null, bledneWierszeLp: [], podsumowanie: '' },
    zobowiazaniaIAlertyDlaRozliczenia: [],
    streszczeniePl: '',
  };

  const synced = syncBlankFieldsIntoContractRecord(base, [
    { id: 'b1', label: 'Numer umowy', target: 'CONTRACT_NUMBER', value: 'UM/10/2026', requiredForSettlement: true },
    { id: 'b2', label: 'Termin płatności', target: 'PAYMENT_DAYS', value: '30', requiredForSettlement: true },
    { id: 'b3', label: 'Gwarancja', target: 'WARRANTY_MONTHS', value: '36', requiredForSettlement: false },
    { id: 'b4', label: 'Kara dzienna', target: 'PENALTY_DAILY_PCT', value: '0,5', requiredForSettlement: false },
    { id: 'b5', label: 'Kara max', target: 'PENALTY_CAP_PCT', value: '10', requiredForSettlement: false },
    { id: 'b6', label: 'Termin etapu I', target: 'STAGE_DEADLINE', stageLp: 1, value: '2026-12-15', requiredForSettlement: false },
  ]);

  assert.equal(synced.dokument.numer, 'UM/10/2026');
  assert.equal(synced.warunkiFinansowe.terminPlatnosciDni, 30);
  assert.equal(synced.warunkiFinansowe.gwarancjaMiesiace, 36);
  assert.equal(synced.warunkiFinansowe.karaDziennaProcent, 0.5);
  assert.equal(synced.warunkiFinansowe.karaMaksymalnaProcent, 10);
  assert.match(synced.tabelaPozycjiUmownych[0].etapLubUwagi || '', /Termin: 2026-12-15/);
  assert.equal(synced.polaDoUzupelnienia?.length ?? 0, 0);
});