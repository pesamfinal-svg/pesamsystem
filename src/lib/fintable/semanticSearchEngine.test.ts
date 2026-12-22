import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSearchableTextForContextDoc,
  buildSearchableTextForFinancialDoc,
  normalizePolishSearchTokens,
  polishRoughStem,
  rankSearchCandidates,
  type SemanticSearchCandidate,
} from './semanticSearchEngine';
import type { ContextDocumentRecord } from './contextDocumentTypes';
import type { IncomingDocumentRecord } from './types';

test('normalizePolishSearchTokens and polishRoughStem match inflected Polish queries and diacritics', () => {
  assert.deepEqual(normalizePolishSearchTokens('Paca z gąbką gęstą'), ['paca', 'gabka', 'gesta']);
  assert.equal(polishRoughStem('gwarancyjnej'), polishRoughStem('gwarancyjna'));
  assert.equal(polishRoughStem('kaucji'), polishRoughStem('kaucja'));

  const candidates: SemanticSearchCandidate[] = [
    {
      kind: 'FINANCIAL_DOC',
      documentId: 'wz_1669',
      docType: 'WZ',
      docNumber: 'WZP/1669/2026/D',
      issueDate: '27.11.2026',
      supplierName: 'Ogrodnik Sp.J.',
      supplierNip: '8722386467',
      siteName: 'TC DĘBICA H400 ŚCIANA',
      totalGross: 24.52,
      matchedSnippet: 'PACA PCV 270MM Z GĄBKĄ GĘSTĄ',
      searchableText: 'WZ WZP/1669/2026/D Ogrodnik PACA PCV 270MM Z GĄBKĄ GĘSTĄ',
    },
    {
      kind: 'CONTEXT_DOC',
      documentId: 'ctx_umowa_1',
      docType: 'UMOWA',
      docNumber: 'UM/12/2026',
      issueDate: '2026-12-01',
      supplierName: 'Ekipa ABC',
      supplierNip: '1112223344',
      siteName: 'TC DĘBICA H400 ŚCIANA',
      totalGross: 123000,
      matchedSnippet: 'kaucja gwarancyjna 5%',
      searchableText: 'UMOWA UM/12/2026 Ekipa ABC kaucja gwarancyjna 5% na 36 miesięcy',
    },
  ];

  const wzHits = rankSearchCandidates('paca z gąbką', candidates);
  assert.equal(wzHits.length, 1);
  assert.equal(wzHits[0].documentId, 'wz_1669');
  assert.equal(wzHits[0].matchSource, 'LEXICAL');

  const contractHits = rankSearchCandidates('kaucji gwarancyjnej', candidates);
  assert.equal(contractHits.length, 1);
  assert.equal(contractHits[0].documentId, 'ctx_umowa_1');
  assert.equal(contractHits[0].kind, 'CONTEXT_DOC');
});

test('rankSearchCandidates finds zero-lexical-overlap documents via semantic cosine similarity', () => {
  const candidates: SemanticSearchCandidate[] = [
    {
      kind: 'FINANCIAL_DOC',
      documentId: 'wz_foam',
      docType: 'WZ',
      docNumber: 'WZP/200/2026',
      issueDate: '2026-12-10',
      supplierName: 'Hurtownia',
      supplierNip: '1112223344',
      siteName: 'MAGAZYN',
      totalGross: 500,
      matchedSnippet: 'Pianka poliuretanowa',
      searchableText: 'Pianka poliuretanowa montażowa',
      embedding: [0.95, 0.1, 0],
    },
    {
      kind: 'FINANCIAL_DOC',
      documentId: 'wz_bricks',
      docType: 'WZ',
      docNumber: 'WZP/201/2026',
      issueDate: '2026-12-10',
      supplierName: 'Hurtownia',
      supplierNip: '1112223344',
      siteName: 'MAGAZYN',
      totalGross: 1200,
      matchedSnippet: 'Cegła klinkierowa',
      searchableText: 'Cegła klinkierowa czerwona',
      embedding: [0, 0.1, 0.99],
    },
  ];

  const hits = rankSearchCandidates('uszczelnienie okien', candidates, [0.96, 0.08, 0]);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].documentId, 'wz_foam');
  assert.equal(hits[0].matchSource, 'SEMANTIC');
  assert.ok((hits[0].semanticScore ?? 0) > 0.9);
});

test('rankSearchCandidates searches across both FINANCIAL_DOC and CONTEXT_DOC builders', () => {
  const finDoc = {
    meta: { documentId: 'doc_1' },
    dokument: { typ: 'WZ', numer: 'WZP/1/2026', dataWystawienia: '2026-12-01', waluta: 'PLN' },
    dostawca: { nazwa: 'Betoniarnia Dębica', nip: '8720001111' },
    nabywca: { nazwa: 'PESAM', nip: '8720004013' },
    tabelaPozycji: [
      { lp: 1, zWydruku: { 'Nazwa towaru': 'Beton C25/30' }, wirtualneWyliczone: {} },
    ],
    podsumowanie: { razemNetto: 1000, razemVat: 230, razemBrutto: 1230, koszykiVat: [] },
    polaDodatkowe: { przypisanaBudowa: 'Dębica szkoła' },
  } as unknown as IncomingDocumentRecord;

  const ctxDoc: ContextDocumentRecord = {
    meta: {
      documentId: 'ctx_1',
      rodzinaDokumentu: 'KONTRAKTY_I_KONTEKST',
      ksiegujJakoKoszt: false,
      processedAtIso: '2026-12-01T10:00:00.000Z',
      modelUsed: 'gemini-4-hydrogen',
    },
    dostawca: { nazwa: 'Betoniarnia Dębica', nip: '8720001111' },
    nabywca: { nazwa: 'PESAM', nip: '8720004013' },
    dokument: { typ: 'UMOWA', numer: 'UM/BET/2026', dataWystawienia: '2026-11-15', waluta: 'PLN' },
    budowa: {
      przypisanaBudowa: 'Dębica szkoła',
      budowaId: 's1',
      statusDopasowania: 'AUTO_MATCHED',
      surowyTekstZBudowy: 'Dębica szkoła',
    },
    warunkiFinansowe: {
      modelRozliczenia: 'STAWKI_JEDNOSTKOWE',
      limitKwotyNetto: 50000,
      limitKwotyBrutto: 61500,
      terminPlatnosciDni: 14,
      formaPlatnosci: 'przelew',
      wymaganeDokumentyPrzedFaktura: [],
      kaucjaGwarancyjna: null,
    },
    tabelaPozycjiUmownych: [
      { lp: 1, opis: 'Dostawa betonu C25/30', ilosc: null, jm: 'm3', cenaJednNetto: 350, wartoscNetto: null },
    ],
    audytMatematycznyKontraktu: {
      status: 'BEZ_TABELI_KWOTOWEJ',
      sumaPozycjiNetto: null,
      limitDeklarowanyNetto: 50000,
      roznicaNetto: null,
      bledneWierszeLp: [],
      podsumowanie: 'Brak',
    },
    zobowiazaniaIAlertyDlaRozliczenia: [],
    streszczeniePl: 'Umowa ramowa na beton C25/30.',
  };

  const candidates: SemanticSearchCandidate[] = [
    {
      kind: 'FINANCIAL_DOC',
      documentId: 'doc_1',
      docType: 'WZ',
      docNumber: 'WZP/1/2026',
      issueDate: '2026-12-01',
      supplierName: 'Betoniarnia Dębica',
      supplierNip: '8720001111',
      siteName: 'Dębica szkoła',
      totalGross: 1230,
      matchedSnippet: 'Beton C25/30',
      searchableText: buildSearchableTextForFinancialDoc(finDoc),
    },
    {
      kind: 'CONTEXT_DOC',
      documentId: 'ctx_1',
      docType: 'UMOWA',
      docNumber: 'UM/BET/2026',
      issueDate: '2026-11-15',
      supplierName: 'Betoniarnia Dębica',
      supplierNip: '8720001111',
      siteName: 'Dębica szkoła',
      totalGross: 61500,
      matchedSnippet: 'Umowa ramowa na beton C25/30.',
      searchableText: buildSearchableTextForContextDoc(ctxDoc),
    },
  ];

  const hits = rankSearchCandidates('beton C25/30', candidates);
  assert.equal(hits.length, 2);
  const kinds = new Set(hits.map((h) => h.kind));
  assert.equal(kinds.has('FINANCIAL_DOC'), true);
  assert.equal(kinds.has('CONTEXT_DOC'), true);
});
