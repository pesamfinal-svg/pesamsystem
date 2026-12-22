import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bootstrapHistoricalKnowledgeChain,
  buildChainHead,
  createNextSiteKnowledgeBlock,
  verifySiteKnowledgeChain,
} from './siteKnowledgeChain';
import type {
  GeneratedExecutiveReport,
  IncomingDocumentRecord,
  SettlementReportRecord,
  SiteKnowledgeBlock,
} from './types';

test('createNextSiteKnowledgeBlock and verifySiteKnowledgeChain verify valid chain', () => {
  const b1 = createNextSiteKnowledgeBlock(null, {
    timestampIso: '2026-12-01T08:00:00.000Z',
    monthKey: '2026-12',
    eventType: 'SITE_GENESIS',
    actor: 'SYSTEM',
    summaryPl: 'Start budowy TUCHÓW',
    payload: { siteName: 'TUCHÓW' },
  });
  const b2 = createNextSiteKnowledgeBlock(b1, {
    timestampIso: '2026-12-02T10:00:00.000Z',
    monthKey: '2026-12',
    eventType: 'DOC_ASSIGNED',
    actor: 'Kierowca',
    summaryPl: 'Dodano WZ/1/2026',
    refs: { documentIds: ['wz_1'], documentNumbers: ['WZ/1/2026'] },
    payload: { totalNet: 450.5, b: 1, a: 2 },
  });
  const b3 = createNextSiteKnowledgeBlock(b2, {
    timestampIso: '2026-12-05T12:00:00.000Z',
    monthKey: '2026-12',
    eventType: 'WZ_FV_SETTLED',
    actor: 'Monika',
    summaryPl: 'Rozliczono FV/1 ↔ WZ/1',
    refs: { settlementReportId: 'sr_1' },
    payload: { sumaFvNetto: 420, rabatNetto: 30.5 },
  });

  assert.equal(b1.seq, 1);
  assert.equal(b1.prevHash, 'GENESIS');
  assert.equal(b2.prevHash, b1.blockHash);
  assert.equal(b3.prevHash, b2.blockHash);

  const check = verifySiteKnowledgeChain([b1, b2, b3]);
  assert.equal(check.valid, true);
  assert.equal(check.checkedBlocks, 3);

  const head = buildChainHead([b1, b2, b3]);
  assert.equal(head.totalBlocks, 3);
  assert.equal(head.lastSeq, 3);
  assert.equal(head.genesisHash, b1.blockHash);
  assert.equal(head.lastBlockHash, b3.blockHash);
  assert.equal(head.chainVerified, true);
});

test('verifySiteKnowledgeChain detects retroactive tampering in block payload', () => {
  const b1 = createNextSiteKnowledgeBlock(null, {
    timestampIso: '2026-12-01T08:00:00.000Z',
    monthKey: '2026-12',
    eventType: 'SITE_GENESIS',
    actor: 'SYSTEM',
    summaryPl: 'Start',
    payload: {},
  });
  const b2 = createNextSiteKnowledgeBlock(b1, {
    timestampIso: '2026-12-02T10:00:00.000Z',
    monthKey: '2026-12',
    eventType: 'WZ_FV_SETTLED',
    actor: 'Monika',
    summaryPl: 'Rozliczono FV/1',
    payload: { sumaFvNetto: 1000 },
  });
  const b3 = createNextSiteKnowledgeBlock(b2, {
    timestampIso: '2026-12-03T10:00:00.000Z',
    monthKey: '2026-12',
    eventType: 'SETTLEMENT_STAMPED',
    actor: 'Dyrektor',
    summaryPl: 'Zatwierdzono',
    payload: { decyzja: 'ZAAKCEPTOWANO' },
  });

  // Symulacja manipulacji kwoty wstecz w bloku #2
  const tampered: SiteKnowledgeBlock[] = [
    b1,
    { ...b2, payload: { sumaFvNetto: 9999 } },
    b3,
  ];
  const res = verifySiteKnowledgeChain(tampered);
  assert.equal(res.valid, false);
  assert.equal(res.brokenAtSeq, 2);
});

test('bootstrapHistoricalKnowledgeChain builds valid chronological chain from WZ, FV, settlements and AI reports', () => {
  const docs = [
    {
      meta: { documentId: 'wz_1', processedAtIso: '2026-12-02T09:00:00.000Z' },
      dokument: { typ: 'WZ', numer: 'WZP/1/2026', dataWystawienia: '2026-12-02', waluta: 'PLN' },
      dostawca: { nazwa: 'Ogrodnik', nip: '111' },
      podsumowanie: { razemNetto: 500, razemVat: 115, razemBrutto: 615, koszykiVat: [] },
      polaDodatkowe: { przypisanaBudowa: 'MAGAZYN' },
    } as unknown as IncomingDocumentRecord,
    {
      meta: { documentId: 'inv_1', processedAtIso: '2026-12-05T09:00:00.000Z' },
      dokument: { typ: 'FAKTURA_VAT', numer: 'FA/1/2026', dataWystawienia: '2026-12-05', waluta: 'PLN' },
      dostawca: { nazwa: 'Ogrodnik', nip: '111' },
      podsumowanie: { razemNetto: 470, razemVat: 108.1, razemBrutto: 578.1, koszykiVat: [] },
      polaDodatkowe: { przypisanaBudowa: 'MAGAZYN' },
    } as unknown as IncomingDocumentRecord,
  ];

  const settlements = [
    {
      id: 'sr_1',
      formatVersion: 'QDLATY_SETTLEMENT_REPORT_V1',
      createdAtIso: '2026-12-06T11:00:00.000Z',
      updatedAtIso: '2026-12-07T11:00:00.000Z',
      meta: {
        runId: 'r1',
        monthKey: '2026-12',
        siteName: 'MAGAZYN',
        supplierNip: '111',
        supplierName: 'Ogrodnik',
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
      bilans: {
        sumaFakturNetto: 470,
        sumaSparowanychWzNetto: 500,
        zaoszczedzonyRabatNetto: 30,
        sredniRabatProcent: 6,
        roznicaNetto: 30,
      },
      obiegAkceptacji: {
        etap: 'PODPISANE_DYREKTOR_DO_PREZESA',
        pieczatki: [
          { rola: 'BIURO', osoba: 'Monika', czasIso: '2026-12-06T11:00:00.000Z', decyzja: 'ZAAKCEPTOWANO' },
          { rola: 'DYREKTOR', osoba: 'Jan', czasIso: '2026-12-07T11:00:00.000Z', decyzja: 'ZAAKCEPTOWANO' },
        ],
      },
    } as unknown as SettlementReportRecord,
  ];

  const aiReports = [
    {
      id: 'exec_1',
      generatedAtIso: '2026-12-08T14:00:00.000Z',
      modelUsed: 'gemini-4-hydrogen',
      title: 'Raport MAGAZYN',
      monthKey: '2026-12',
      siteNames: ['MAGAZYN'],
      reportIds: ['sr_1'],
      blocks: [],
      agentTrace: [],
    } as unknown as GeneratedExecutiveReport,
  ];

  const chain = bootstrapHistoricalKnowledgeChain({
    siteName: 'MAGAZYN',
    documents: docs,
    settlements,
    aiReports,
  });

  // 1 genesis + 2 docs + 1 settled + 1 director stamp + 1 ai report = 6 blocks
  assert.equal(chain.length, 6);
  assert.equal(chain[0].eventType, 'SITE_GENESIS');
  assert.equal(chain[5].eventType, 'AI_REPORT_GENERATED');
  assert.equal(verifySiteKnowledgeChain(chain).valid, true);
});

test('DOC_SITE_REASSIGNED blocks chain cleanly and pass verifySiteKnowledgeChain', () => {
  const b1 = createNextSiteKnowledgeBlock(null, {
    timestampIso: '2026-12-01T08:00:00.000Z',
    monthKey: '2026-12',
    eventType: 'SITE_GENESIS',
    actor: 'SYSTEM',
    summaryPl: 'Utworzenie księgi budowy TC DĘBICA H400 ŚCIANA',
  });
  const b2 = createNextSiteKnowledgeBlock(b1, {
    timestampIso: '2026-12-02T10:30:00.000Z',
    monthKey: '2026-12',
    eventType: 'DOC_SITE_REASSIGNED',
    actor: 'Monika',
    summaryPl: 'Przepisano dokument WZP/1653/2026/D z „Kielce przychodnia” na „TC DĘBICA H400 ŚCIANA”',
    refs: { documentIds: ['doc_1653'], documentNumbers: ['WZP/1653/2026/D'] },
    payload: {
      direction: 'ASSIGNED',
      previousSiteName: 'Kielce przychodnia',
      nextSiteName: 'TC DĘBICA H400 ŚCIANA',
      addedAlias: 'TC',
    },
  });

  assert.equal(b2.eventType, 'DOC_SITE_REASSIGNED');
  assert.equal(b2.prevHash, b1.blockHash);
  const verification = verifySiteKnowledgeChain([b1, b2]);
  assert.equal(verification.valid, true);
});
