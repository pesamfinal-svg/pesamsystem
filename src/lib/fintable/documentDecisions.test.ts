import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDocumentDecisions,
  resolveSignatureStatus,
} from './documentDecisions';
import type { ContractorTemplate, IncomingDocumentRecord } from './types';

function makeInvoiceRecord(overrides?: Partial<IncomingDocumentRecord>): IncomingDocumentRecord {
  return {
    meta: {
      documentId: 'fv_testbud_1',
      processedAtIso: '2026-12-26T18:00:00Z',
      templateId: 'tpl_testbud',
      templateName: 'Testbud FV',
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FAST_PATH',
      modelStrategy: 'gemini-3.5-flash',
      matcherDiagnostics: {
        nipMatched: true,
        matchedNip: '1111111111',
        supplierSource: 'NIP_EXACT',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: true,
      },
    },
    dostawca: { nazwa: 'Testbud', nip: '1111111111' },
    nabywca: { nazwa: 'PESAM', nip: '8720004013' },
    dokument: {
      typ: 'FAKTURA_VAT',
      numer: 'mur /FA/001/12/2026',
      dataWystawienia: '2026-11-17',
      waluta: 'PLN',
    },
    tabelaPozycji: [
      {
        lp: 1,
        zWydruku: {
          productName: 'Usługa murarska',
          quantity: 500,
          unit: 'm2',
          unitNetPrice: 12.5,
          netValue: 6000,
          vatRate: '23%',
        },
        wirtualneWyliczone: {
          vatValue: 1380,
          grossValue: 7380,
        },
      },
    ],
    podsumowanie: {
      razemNetto: 6000,
      razemVat: 1380,
      razemBrutto: 7380,
      koszykiVat: [{ stawka: '23%', netto: 6000, vat: 1380, brutto: 7380 }],
    },
    audytMatematyczny: {
      status: 'BŁĄD_DO_WERYFIKACJI',
      zdaneTesty: 2,
      wszystkieTesty: 3,
      uzyteSkille: [],
      podsumowanie: 'Rozbieżność iloczynu',
    },
    obiegPodpisow: {
      status: 'NIE_WYMAGA_PODPISU',
      wprowadzil: { osoba: 'Admin', rola: 'ADMIN', czasIso: '2026-12-26T18:00:00Z' },
      powodStatusu: 'Nie wymaga podpisu kierownika — Dokument rozliczony umową / rezerwacją.',
    },
    polaDodatkowe: {},
    ...overrides,
  };
}

test('buildDocumentDecisions explains 500 x 12.50 != 6000 clearly and clears after Biuro approval', () => {
  const rec = makeInvoiceRecord();
  const d = buildDocumentDecisions({ record: rec });
  assert.equal(d.hasMathIssue, true);
  assert.equal(d.focusLineNo, 1);
  assert.equal(d.summaryTotalsConsistent, true);
  assert.match(d.primaryDetailPl, /6[\s\u00a0]?250,00/);
  assert.match(d.primaryDetailPl, /6[\s\u00a0]?000,00/);
  assert.equal(d.signature.status, 'NOT_REQUIRED');

  const approved = makeInvoiceRecord({
    obiegKorekty: {
      status: 'ZATWIERDZONY_PO_KOREKCIE',
      approvedByName: 'Monika',
      approvedAtIso: '2026-12-26T18:10:00Z',
    },
  });
  const dApproved = buildDocumentDecisions({ record: approved });
  assert.equal(dApproved.hasMathIssue, false);
  assert.equal(dApproved.mathAcceptedByBiuro, true);
  assert.equal(dApproved.needsAnyDecision, false);
});

test('resolveSignatureStatus handles NOT_REQUIRED, SIGNED, and REQUIRED_MISSING consistently', () => {
  assert.equal(resolveSignatureStatus(makeInvoiceRecord()).status, 'NOT_REQUIRED');

  const tplNoSig = {
    signaturePolicy: {
      managerSignature: 'NOT_REQUIRED',
      reason: 'Umowa',
      decidedByName: 'Admin',
      decidedByUid: 'u1',
      decidedAtIso: '2026-12-26T18:00:00Z',
      decidedOnVersion: 1,
    },
  } as unknown as ContractorTemplate;
  const waitingRec = makeInvoiceRecord({
    obiegPodpisow: {
      status: 'OCZEKUJE_NA_PODPIS',
      wprowadzil: { osoba: 'Admin', rola: 'ADMIN', czasIso: '2026-12-26T18:00:00Z' },
      powodStatusu: 'Oczekuje',
    },
  });
  assert.equal(resolveSignatureStatus(waitingRec, tplNoSig).status, 'NOT_REQUIRED');
  assert.equal(resolveSignatureStatus(waitingRec, null).status, 'REQUIRED_MISSING');

  const signedRec = makeInvoiceRecord({
    obiegPodpisow: {
      status: 'PODPISANY_RECZNIE',
      wprowadzil: { osoba: 'Admin', rola: 'ADMIN', czasIso: '2026-12-26T18:00:00Z' },
      podpisal: 'Jan Kierownik',
      powodStatusu: 'Podpisany',
    },
  });
  assert.equal(resolveSignatureStatus(signedRec).status, 'SIGNED');
});

test('buildDocumentDecisions adds contractHintPl when matching subcontractor UMOWA exists', () => {
  const d = buildDocumentDecisions({
    record: makeInvoiceRecord(),
    contextDocuments: [
      {
        meta: {
          documentId: 'ctx_hint',
          rodzinaDokumentu: 'KONTRAKTY_I_KONTEKST',
          ksiegujJakoKoszt: false,
          processedAtIso: '2026-11-01T10:00:00Z',
          modelUsed: 'gemini-4-hydrogen',
        },
        dostawca: { nazwa: 'Testbud', nip: '1111111111' },
        nabywca: { nazwa: 'PESAM', nip: '8720004013' },
        dokument: { typ: 'UMOWA', numer: 'UM/2026/1', dataWystawienia: '2026-11-01', waluta: 'PLN' },
        budowa: { przypisanaBudowa: 'SIM RYGLICE', budowaId: 's1', statusDopasowania: 'AUTO_MATCHED', surowyTekstZBudowy: 'Ryglice' },
        warunkiFinansowe: {
          modelRozliczenia: 'STAWKI_JEDNOSTKOWE',
          limitKwotyNetto: 25000,
          limitKwotyBrutto: null,
          terminPlatnosciDni: 30,
          formaPlatnosci: 'przelew',
          wymaganeDokumentyPrzedFaktura: [],
          kaucjaGwarancyjna: '5% na 36 mies.',
        },
        tabelaPozycjiUmownych: [
          { lp: 1, opis: 'Etap I', ilosc: 500, jm: 'm2', cenaJednNetto: 12.5, wartoscNetto: 6250 },
        ],
        audytMatematycznyKontraktu: { status: 'SPÓJNY_MATEMATYCZNIE', sumaPozycjiNetto: 6250, limitDeklarowanyNetto: 25000, roznicaNetto: null, bledneWierszeLp: [], podsumowanie: '' },
        zobowiazaniaIAlertyDlaRozliczenia: [],
        streszczeniePl: '',
      },
    ],
  });
  assert.ok(d.contractHintPl);
  assert.match(d.contractHintPl!, /UM\/2026\/1/);
  assert.match(d.contractHintPl!, /12,50/);
  assert.match(d.contractHintPl!, /30 dni/);
});
