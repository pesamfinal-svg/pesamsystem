import assert from 'node:assert/strict';
import test from 'node:test';
import type { IncomingDocumentRecord, WorkspaceFunction } from './types';
import {
  DEFAULT_WORKSPACE_FUNCTIONS,
  executeWorkspaceFunction,
  getPinnedFunctionsForOperator,
  matchSavedFunctionOrInstantAction,
} from './workspaceFunctions';

const SAMPLE_RECORDS: IncomingDocumentRecord[] = [
  {
    meta: {
      documentId: 'doc_1',
      processedAtIso: '2026-11-24T10:00:00.000Z',
      templateId: 'tpl_1',
      templateName: 'Ogrodnik WZ',
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FAST_PATH',
      modelStrategy: 'economical',
      matcherDiagnostics: {
        nipMatched: true,
        matchedNip: '8722386467',
        supplierSource: 'NIP_EXACT',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: true,
      },
    },
    dostawca: { nazwa: 'Ogrodnik Ruciak Sp.J.', nip: '8722386467' },
    nabywca: { nazwa: 'BudMex Sp. z o.o.', nip: '1112223344' },
    dokument: {
      typ: 'WZ',
      numer: 'WZP/1671/2026/D',
      dataWystawienia: '2026-11-24',
      waluta: 'PLN',
    },
    tabelaPozycji: [
      {
        lp: 1,
        zWydruku: {
          Nazwa: 'Klej do styropianu ATLAS 25kg',
          Ilość: 10,
          'J.m.': 'szt',
          'Wartość netto': 240,
          'Wartość brutto': 295.2,
        },
        wirtualneWyliczone: {},
        klasyfikacja: {
          categoryId: '06.01',
          departmentId: '06',
          itemType: 'TOWAR',
          confidence: 0.95,
          source: 'MANUAL',
        },
      },
      {
        lp: 2,
        zWydruku: {
          Nazwa: 'Wkręty do drewna 4x40',
          Ilość: 2,
          'J.m.': 'op',
          'Wartość netto': 20,
          'Wartość brutto': 24.6,
        },
        wirtualneWyliczone: {},
      },
    ],
    podsumowanie: {
      razemNetto: 260,
      razemVat: 59.8,
      razemBrutto: 319.8,
      koszykiVat: [],
    },
    audytMatematyczny: {
      status: 'SPÓJNY_MATEMATYCZNIE',
      zdaneTesty: 5,
      wszystkieTesty: 5,
      uzyteSkille: [],
      podsumowanie: 'OK',
    },
    obiegPodpisow: {
      status: 'OCZEKUJE_NA_PODPIS',
      wprowadzil: { osoba: 'Monika', rola: 'BIURO', czasIso: '2026-11-24T10:00:00.000Z' },
      powodStatusu: 'Wprowadziła osoba z biura',
    },
    polaDodatkowe: { budowa: 'MAGAZYN' },
  },
  {
    meta: {
      documentId: 'doc_2',
      processedAtIso: '2026-11-25T10:00:00.000Z',
      templateId: 'tpl_2',
      templateName: 'Castorama FV',
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FAST_PATH',
      modelStrategy: 'economical',
      matcherDiagnostics: {
        nipMatched: true,
        matchedNip: '5261009959',
        supplierSource: 'NIP_EXACT',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: true,
      },
    },
    dostawca: { nazwa: 'Castorama Polska', nip: '5261009959' },
    nabywca: { nazwa: 'BudMex Sp. z o.o.', nip: '1112223344' },
    dokument: {
      typ: 'FAKTURA_VAT',
      numer: 'FV/99/2026',
      dataWystawienia: '2026-11-25',
      waluta: 'PLN',
    },
    tabelaPozycji: [
      {
        lp: 1,
        zWydruku: {
          Nazwa: 'Cement portlandzki 25kg',
          Ilość: 5,
          'J.m.': 'szt',
          'Wartość netto': 100,
          'Wartość brutto': 123,
        },
        wirtualneWyliczone: {},
      },
    ],
    podsumowanie: {
      razemNetto: 100,
      razemVat: 23,
      razemBrutto: 123,
      koszykiVat: [],
    },
    audytMatematyczny: {
      status: 'SPÓJNY_MATEMATYCZNIE',
      zdaneTesty: 3,
      wszystkieTesty: 3,
      uzyteSkille: [],
      podsumowanie: 'OK',
    },
    obiegPodpisow: {
      status: 'PODPISANY_AUTOMATYCZNIE',
      wprowadzil: { osoba: 'Jan', rola: 'KIEROWNIK', czasIso: '2026-11-25T10:00:00.000Z' },
      powodStatusu: 'Wprowadził kierownik',
    },
    polaDodatkowe: { budowa: 'Willa Zakopane' },
  },
];

test('executeWorkspaceFunction searches Polish inflected product keywords across WZ items', () => {
  const fn: WorkspaceFunction = {
    id: 'fn_styropian',
    name: 'Wyszukaj styropian na WZ',
    summary: 'Pozycje ze styropianem na dokumentach WZ',
    sourcePrompt: 'Wyszukaj w WZ wszystko ze styropianem',
    commandTriggers: ['styropian na wz'],
    spec: {
      kind: 'SEARCH_ITEMS',
      docTypes: ['WZ'],
      keywords: ['styropianem'],
    },
    scope: 'PERSONAL',
    ownerOperatorId: 'op_office',
    pinnedByOperatorIds: ['op_office'],
    createdAtIso: '2026-11-26T00:00:00.000Z',
  };

  const res = executeWorkspaceFunction(fn, SAMPLE_RECORDS);
  assert.equal(res.items?.length, 1);
  assert.equal(res.items?.[0].productName, 'Klej do styropianu ATLAS 25kg');
  assert.equal(res.totalGross, 295.2);
});

test('executeWorkspaceFunction filters unsigned WZ documents and summarizes sites', () => {
  const unsignedFn = DEFAULT_WORKSPACE_FUNCTIONS.find((f) => f.id === 'fn_builtin_unsigned_wz')!;
  const resUnsigned = executeWorkspaceFunction(unsignedFn, SAMPLE_RECORDS);
  assert.equal(resUnsigned.documents?.length, 1);
  assert.equal(resUnsigned.documents?.[0].dokument.numer, 'WZP/1671/2026/D');

  const siteFn = DEFAULT_WORKSPACE_FUNCTIONS.find((f) => f.id === 'fn_builtin_site_costs')!;
  const resSites = executeWorkspaceFunction(siteFn, SAMPLE_RECORDS);
  assert.equal(resSites.summaryRows?.length, 2);
  assert.equal(resSites.summaryRows?.[0].label, 'MAGAZYN');
  assert.equal(resSites.totalGross, 442.8);
});

test('matchSavedFunctionOrInstantAction resolves instant upload and per-role default widgets differ for Szef vs Monika', () => {
  const uploadAct = matchSavedFunctionOrInstantAction('Wgraj nowy dokument WZ', [], 'op_boss');
  assert.equal(uploadAct?.spec.actionType, 'UPLOAD_DOCUMENT');

  const bossWidgets = getPinnedFunctionsForOperator(
    DEFAULT_WORKSPACE_FUNCTIONS,
    'op_boss',
    'SZEF',
    false
  );
  const monikaWidgets = getPinnedFunctionsForOperator(
    DEFAULT_WORKSPACE_FUNCTIONS,
    'emp_monika',
    'BIURO',
    false
  );

  assert.ok(bossWidgets.some((w) => w.id === 'fn_builtin_unsigned_wz'));
  assert.ok(monikaWidgets.some((w) => w.id === 'fn_builtin_all_recent_docs'));
  assert.notEqual(bossWidgets[0].id, monikaWidgets[0].id);
});
