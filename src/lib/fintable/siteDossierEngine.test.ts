import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendAiReportToDossier,
  appendCustomEntryToDossier,
  DEFAULT_SITE_DOSSIER_TAXONOMY,
  rebuildSiteDossier,
  resolveOrRegisterTaxonomyKey,
  toSiteDossierId,
} from './siteDossierEngine';
import type { GeneratedExecutiveReport, IncomingDocumentRecord, SettlementReportRecord } from './types';

function makeSettlement(site: string, monthKey: string, net: number, product: string): SettlementReportRecord {
  return {
    id: `sr_${site}_${monthKey}`,
    formatVersion: 'QDLATY_SETTLEMENT_REPORT_V1',
    createdAtIso: `${monthKey}-10T10:00:00.000Z`,
    updatedAtIso: `${monthKey}-10T10:00:00.000Z`,
    meta: {
      runId: 'run_1',
      monthKey,
      siteName: site,
      supplierNip: '1234567890',
      supplierName: 'Ogrodnik Ruciak',
      schemaId: 's1',
      schemaVersion: 1,
      schemaName: 'Ogrodnik',
      executorModel: 'JS',
      invoiceIds: ['inv_1'],
      invoiceNumbers: ['FA/1/2026'],
      wzIdsMatched: ['wz_1'],
      wzNumbersMatched: ['WZP/1/2026'],
      wzIdsUnmatched: [],
      wzNumbersUnmatched: [],
    },
    kategoryzacja: {
      statusOgolny: 'GOTOWE',
      liczbaFaktur: 1,
      liczbaWzSparowanych: 1,
      liczbaWzNiepolaczonych: 0,
      liczbaPozycjiFv: 1,
      liczbaPozycjiSparowanych: 1,
      liczbaPozycjiZRabatem: 1,
      liczbaProblemow: 0,
      liczbaResztekWz: 0,
      kategorieMaterialow: [{ kategoria: 'Sucha zabudowa', sumaNetto: net, liczbaPozycji: 1 }],
    },
    schematMatematyczny: {
      schema: {} as SettlementReportRecord['schematMatematyczny']['schema'],
      funkcjeMatematyczne: [],
    },
    bilans: {
      sumaFakturNetto: net,
      sumaSparowanychWzNetto: net + 50,
      zaoszczedzonyRabatNetto: 50,
      sredniRabatProcent: 5,
      roznicaNetto: 50,
    },
    powiazaniaPozycji: [
      {
        id: 'lm_1',
        invoiceDocumentId: 'inv_1',
        invoiceNumber: 'FA/1/2026',
        invoiceLineLp: 1,
        invoiceProductName: product,
        invoiceQuantity: 20,
        invoiceUnit: 'szt.',
        invoiceUnitNetPrice: net / 20,
        invoiceNetValue: net,
        wzSources: [],
        matchedQuantityTotal: 20,
        wzWeightedUnitNetPrice: (net + 50) / 20,
        wzTotalNetMatched: net + 50,
        discountNetPln: 50,
        discountPct: 5,
        matchMethod: 'NAME_EXACT',
        matchConfidence: 1,
        status: 'MATCHED_WITH_DISCOUNT',
        explanationPl: 'OK',
      },
    ],
    pozostaleNiepolaczone: {
      brakujaceWzDokumenty: [],
      pozycjeFvBezWz: [],
      pozostalePozycjeWz: [],
      caleNiepolaczoneWz: [],
    },
    ocenaAi: { podsumowaniePl: 'OK', czyCzegosBrakuje: false, wnioskiPl: [], rekomendacjaPl: 'OK' },
    sladWykonania: [],
    obiegAkceptacji: {
      etap: 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA',
      pieczatki: [{ rola: 'BIURO', osoba: 'Monika', czasIso: `${monthKey}-10T11:00:00.000Z`, decyzja: 'ZAAKCEPTOWANO' }],
    },
  };
}

test('resolveOrRegisterTaxonomyKey reuses existing canonical section instead of creating duplicates', () => {
  // Dopasowanie po aliasie / tokenach do istniejącego material_checks
  const r1 = resolveOrRegisterTaxonomyKey({
    taxonomy: DEFAULT_SITE_DOSSIER_TAXONOMY,
    candidateKeyOrLabel: 'Sprawdzenie regipsy płyty GK',
  });
  assert.equal(r1.matchedExisting, true);
  assert.equal(r1.entry.key, 'material_checks');

  // Całkowicie nowa domena (brak podobieństwa) -> tworzy jedną kanoniczną sekcję i rejestruje w słowniku
  const r2 = resolveOrRegisterTaxonomyKey({
    taxonomy: r1.updatedTaxonomy,
    candidateKeyOrLabel: 'Audyt BHP i kaski',
    description: 'Kontrole BHP na placu budowy',
    createdBy: 'Dyrektor',
  });
  assert.equal(r2.matchedExisting, false);
  assert.equal(r2.entry.key, 'audyt_bhp_i_kaski');

  // Kolejne podobne zapytanie musi już trafić do nowo zarejestrowanego klucza
  const r3 = resolveOrRegisterTaxonomyKey({
    taxonomy: r2.updatedTaxonomy,
    candidateKeyOrLabel: 'audyt bhp',
  });
  assert.equal(r3.matchedExisting, true);
  assert.equal(r3.entry.key, 'audyt_bhp_i_kaski');
});

test('rebuildSiteDossier aggregates months, suppliers, material index, AI insights and preserves custom sections', () => {
  const sDec = makeSettlement('TUCHÓW', '2026-12', 1000, 'Płyta G-K Rigips 12.5');
  const doc = {
    meta: { documentId: 'inv_1', processedAtIso: '2026-12-08T10:00:00.000Z' },
    dokument: { typ: 'FAKTURA_VAT', numer: 'FA/1/2026', dataWystawienia: '2026-12-08', waluta: 'PLN' },
    dostawca: { nazwa: 'Ogrodnik Ruciak', nip: '1234567890' },
    podsumowanie: { razemNetto: 1000, razemVat: 230, razemBrutto: 1230, koszykiVat: [] },
    obiegPodpisow: {
      status: 'PODPISANY_RECZNIE',
      wprowadzil: { osoba: 'Biuro', rola: 'BIURO', czasIso: '2026-12-08T10:00:00.000Z' },
      podpisal: 'Jan Kierownik',
      powodStatusu: 'OK',
    },
    polaDodatkowe: { przypisanaBudowa: 'TUCHÓW' },
  } as unknown as IncomingDocumentRecord;

  let dossier = rebuildSiteDossier({
    siteName: 'TUCHÓW',
    settlements: [sDec],
    documents: [doc],
    expenses: [{ id: 'e1', siteName: 'TUCHÓW', date: '2026-12-09', title: 'Paliwo', amount: 150 }],
  });

  assert.equal(dossier.id, toSiteDossierId('TUCHÓW'));
  assert.equal(dossier.bilansCalkowity.sumaFakturNetto, 1000);
  assert.equal(dossier.bilansCalkowity.zaoszczedzonyRabatNetto, 50);
  assert.equal(dossier.bilansCalkowity.sumaDrobnychWydatkow, 150);
  assert.equal(dossier.bilansCalkowity.procentPodpisanychFaktur, 100);
  assert.ok(dossier.miesiace['2026-12']);
  assert.equal(dossier.indeksMaterialow[0].productName, 'Płyta G-K Rigips 12.5');

  const added = appendCustomEntryToDossier({
    dossier,
    taxonomy: DEFAULT_SITE_DOSSIER_TAXONOMY,
    sectionKeyOrLabel: 'regipsy',
    entry: {
      source: 'AI_REPORT',
      title: 'Sprawdzenie regipsów (Grudzień)',
      summary: 'Kupiono 20 szt. Płyty G-K Rigips od Ogrodnik Ruciak.',
      evidenceDocs: ['FA/1/2026'],
    },
  });
  assert.equal(added.resolvedKey, 'material_checks');
  assert.equal(added.dossier.sekcjeDodatkowe.material_checks.entries.length, 1);

  const aiRep: GeneratedExecutiveReport = {
    id: 'exec_1',
    generatedAtIso: '2026-12-19T22:00:00.000Z',
    modelUsed: 'gemini-4-hydrogen',
    title: 'Raport Grudzień TUCHÓW',
    monthKey: '2026-12',
    siteNames: ['TUCHÓW'],
    reportIds: [sDec.id],
    blocks: [
      {
        id: 'b1',
        type: 'NARRATIVE',
        title: 'Podsumowanie',
        summary: 'Wszystko spójne, 100% faktur podpisanych.',
        recommendation: 'Zatwierdzić.',
      },
    ],
    agentTrace: [],
  };
  dossier = appendAiReportToDossier(added.dossier, aiRep);
  assert.equal(dossier.wiedzaZRaportowAi.length, 1);
  assert.equal(dossier.wiedzaZRaportowAi[0].reportId, 'exec_1');
});

test('rebuildSiteDossier normalizes 27.11.2026 and 2026-11-25 and labels unreadable dates without upload month fallback', () => {
  const docPl = {
    meta: { documentId: 'wz_1669', processedAtIso: '2026-12-01T10:00:00.000Z' },
    dokument: { typ: 'WZ', numer: 'WZP/1669/2026/D', dataWystawienia: '27.11.2026', waluta: 'PLN' },
    dostawca: { nazwa: 'Ogrodnik Ruciak', nip: '8722386467' },
    podsumowanie: { razemNetto: 19.94, razemVat: 4.58, razemBrutto: 24.52, koszykiVat: [] },
    polaDodatkowe: { przypisanaBudowa: 'MAGAZYN' },
  } as unknown as IncomingDocumentRecord;

  const docIso = {
    meta: { documentId: 'wz_1653', processedAtIso: '2026-12-02T10:00:00.000Z' },
    dokument: { typ: 'WZ', numer: 'WZP/1653/2026/D', dataWystawienia: '2026-11-25', waluta: 'PLN' },
    dostawca: { nazwa: 'Ogrodnik Ruciak', nip: '8722386467' },
    podsumowanie: { razemNetto: 31.68, razemVat: 7.28, razemBrutto: 38.96, koszykiVat: [] },
    polaDodatkowe: { przypisanaBudowa: 'MAGAZYN' },
  } as unknown as IncomingDocumentRecord;

  const docUnreadable = {
    meta: { documentId: 'wz_bad', processedAtIso: '2026-12-03T10:00:00.000Z' },
    dokument: { typ: 'WZ', numer: 'WZP/BAD/2026/D', dataWystawienia: 'nieczytelna', waluta: 'PLN' },
    dostawca: { nazwa: 'Ogrodnik Ruciak', nip: '8722386467' },
    podsumowanie: { razemNetto: 10, razemVat: 2.3, razemBrutto: 12.3, koszykiVat: [] },
    polaDodatkowe: { przypisanaBudowa: 'MAGAZYN' },
  } as unknown as IncomingDocumentRecord;

  const dossier = rebuildSiteDossier({
    siteName: 'MAGAZYN',
    settlements: [],
    documents: [docUnreadable, docIso, docPl],
  });

  assert.equal(dossier.meta.firstActivityDate, '2026-11-25');
  assert.equal(dossier.meta.lastActivityDate, '2026-11-27');
  assert.deepEqual(
    (dossier.rejestrDokumentow ?? []).map((d) => ({ id: d.documentId, date: d.issueDate, month: d.monthKey })),
    [
      { id: 'wz_1669', date: '2026-11-27', month: '2026-11' },
      { id: 'wz_1653', date: '2026-11-25', month: '2026-11' },
      { id: 'wz_bad', date: 'Data do sprawdzenia', month: 'Data do sprawdzenia' },
    ]
  );
});

test('rebuildSiteDossier applies director category overrides, full reassignments, and virtual splits across sites', () => {
  const sA = makeSettlement('TUCHÓW', '2026-12', 1000, 'Stal zbrojeniowa');
  sA.korektyDyrektora = {
    lm_1: {
      category: 'Konstrukcja stalowa',
      virtualSplit: [
        { siteName: 'TUCHÓW', amountNet: 600, percent: 60, note: 'Część główna' },
        { siteName: 'DĘBICA', amountNet: 400, percent: 40, note: 'Transport na Dębicę' },
      ],
    },
  };

  const sB = makeSettlement('MAGAZYN', '2026-12', 300, 'Taśma malarska');
  sB.korektyDyrektora = {
    lm_1: {
      reassignedSiteName: 'DĘBICA',
      directorNote: 'Całość poszła na Dębicę',
    },
  };

  const dossierA = rebuildSiteDossier({
    siteName: 'TUCHÓW',
    settlements: [sA, sB],
    documents: [],
  });
  assert.equal(dossierA.bilansCalkowity.sumaFakturNetto, 1000);
  assert.equal(dossierA.kategorieMaterialow[0].kategoria, 'Konstrukcja stalowa');
  assert.equal(dossierA.korektyDyrektora?.przeniesieniaWychodzaceNetto, 400);
  assert.equal(dossierA.korektyDyrektora?.przeniesieniaPrzychodzaceNetto, 0);
  assert.equal(dossierA.korektyDyrektora?.bilansPoKorektachNetto, 600);

  const dossierDebica = rebuildSiteDossier({
    siteName: 'DĘBICA',
    settlements: [sA, sB],
    documents: [],
  });
  assert.equal(dossierDebica.bilansCalkowity.sumaFakturNetto, 0);
  assert.equal(dossierDebica.korektyDyrektora?.przeniesieniaPrzychodzaceNetto, 700);
  assert.equal(dossierDebica.korektyDyrektora?.bilansPoKorektachNetto, 700);
  assert.equal(dossierDebica.korektyDyrektora?.podzialyWirtualne.length, 2);
});

test('rebuildSiteDossier indexes context documents, contract progress, protocol reminders, warnings, and Biuro math approvals', () => {
  const s = makeSettlement('SIM RYGLICE', '2026-12', 6000, 'Usługa murarska');
  s.meta.contextDocIdsMatched = ['ctx_um_1'];
  s.postepUmow = [
    {
      contractDocumentId: 'ctx_um_1',
      contractNumber: 'UM/1/2026',
      supplierName: 'Testbud',
      supplierNip: '1111111111',
      totalStagesCount: 4,
      settledStagesCount: 1,
      remainingStagesCount: 3,
      totalContractNet: 25000,
      settledNet: 6000,
      remainingNet: 19000,
      remainingStages: [],
    },
  ];
  s.przypomnieniaProtokolow = [
    {
      invoiceDocumentId: 'inv_1',
      invoiceNumber: 'FA/1/2026',
      missingWzNumber: 'PROTOKÓŁ_1',
      messagePl: 'Zatwierdzono bez protokołu odbioru.',
      alertKind: 'MISSING_PROTOCOL',
      severity: 'INFO_REMINDER',
      contractDocumentId: 'ctx_um_1',
    },
  ];
  s.uwagiKontraktoweIHistoryczne = [
    {
      id: 'w_1',
      kind: 'HISTORICAL_PRICE_INCREASE',
      severity: 'WARNING',
      titlePl: 'Wzrost ceny +8%',
      detailPl: 'Wyższa stawka względem historii.',
      invoiceNumber: 'FA/1/2026',
    },
  ];

  const doc = {
    meta: { documentId: 'inv_1', processedAtIso: '2026-12-08T10:00:00.000Z' },
    dokument: { typ: 'FAKTURA_VAT', numer: 'FA/1/2026', dataWystawienia: '2026-12-08', waluta: 'PLN' },
    dostawca: { nazwa: 'Testbud', nip: '1111111111' },
    podsumowanie: { razemNetto: 6000, razemVat: 1380, razemBrutto: 7380, koszykiVat: [] },
    polaDodatkowe: { przypisanaBudowa: 'SIM RYGLICE' },
    audytMatematyczny: {
      status: 'BLAD_DO_WERYFIKACJI',
      bledneWierszeLp: [],
      zaakceptowanoPrzezBiuro: {
        osoba: 'Marzena',
        rola: 'BIURO',
        czasIso: '2026-12-09T10:00:00.000Z',
        notatka: 'Zgodne z załącznikiem',
      },
    },
  } as unknown as IncomingDocumentRecord;

  const dossier = rebuildSiteDossier({
    siteName: 'SIM RYGLICE',
    settlements: [s],
    documents: [doc],
    contextDocuments: [
      {
        meta: {
          documentId: 'ctx_um_1',
          rodzinaDokumentu: 'KONTRAKTY_I_KONTEKST',
          ksiegujJakoKoszt: false,
          processedAtIso: '2026-12-01T10:00:00.000Z',
          modelUsed: 'gemini-3.5-flash',
          storagePath: 'biuro_originals/ctx_um_1.png',
        },
        dostawca: { nazwa: 'Testbud', nip: '1111111111' },
        nabywca: { nazwa: 'PESAM', nip: '8720004013' },
        dokument: {
          typ: 'UMOWA',
          numer: 'UM/1/2026',
          dataWystawienia: '2026-11-01',
          okresOd: '2026-11-01',
          okresDo: '2027-03-31',
          waluta: 'PLN',
        },
        budowa: {
          przypisanaBudowa: 'SIM RYGLICE',
          budowaId: 's_1',
          statusDopasowania: 'AUTO_MATCHED',
          surowyTekstZBudowy: 'Ryglice',
        },
        warunkiFinansowe: {
          modelRozliczenia: 'ETAPOWY',
          limitKwotyNetto: 25000,
          limitKwotyBrutto: null,
          terminPlatnosciDni: 14,
          formaPlatnosci: 'przelew',
          wymaganeDokumentyPrzedFaktura: ['Protokół odbioru'],
          kaucjaGwarancyjna: '5%',
          gwarancjaMiesiace: 36,
          karaDziennaProcent: 0.2,
          karaMaksymalnaProcent: 10,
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
        protocolPolicy: 'WARN',
        streszczeniePl: 'Umowa na roboty murarskie.',
      },
    ],
  });

  assert.equal(dossier.umowyIProtokoly?.length, 1);
  assert.equal(dossier.umowyIProtokoly?.[0].numer, 'UM/1/2026');
  assert.equal(dossier.umowyIProtokoly?.[0].gwarancjaMiesiace, 36);
  assert.equal(dossier.umowyIProtokoly?.[0].kaucjaGwarancyjna, '5%');
  assert.equal(dossier.podsumowanieAudytowIRozliczen?.postepUmow.length, 1);
  assert.equal(dossier.podsumowanieAudytowIRozliczen?.postepUmow[0].remainingNet, 19000);
  assert.equal(dossier.podsumowanieAudytowIRozliczen?.liczbaPrzypomnienProtokolow, 1);
  assert.equal(dossier.podsumowanieAudytowIRozliczen?.liczbaUwagKontraktowychIHistorycznych, 1);
  assert.equal(dossier.podsumowanieAudytowIRozliczen?.akceptacjeMatematyczneBiura.length, 1);
  assert.equal(dossier.podsumowanieAudytowIRozliczen?.akceptacjeMatematyczneBiura[0].osoba, 'Marzena');
});
