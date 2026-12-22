// src/lib/fintable/siteKnowledgeChain.ts
//
// Kryptograficzny „Blockchain Wiedzy Budowy” (append-only SHA-256 hash chain).
// Czyste funkcje bez zależności od Firebase — w 100% testowalne jednostkowo.

import { createHash } from 'node:crypto';
import {
  UNREADABLE_DOCUMENT_DATE_LABEL,
  resolveDocumentDateKey,
  resolveDocumentMonthKey,
} from '../shared/date-utils';
import type {
  GeneratedExecutiveReport,
  IncomingDocumentRecord,
  SettlementReportRecord,
  SiteDossierChainHead,
  SiteKnowledgeBlock,
  SiteKnowledgeEventType,
} from './types';

export interface SiteKnowledgeBlockInput {
  timestampIso: string;
  monthKey: string;
  eventType: SiteKnowledgeEventType;
  actor: string;
  summaryPl: string;
  refs?: SiteKnowledgeBlock['refs'];
  payload?: Record<string, unknown>;
}

/**
 * Deterministyczna serializacja JSON z posortowanymi kluczami obiektów,
 * aby skrót SHA-256 był identyczny po zapisie i odczycie z Firestore.
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? JSON.stringify(value) : 'null';
  }
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`).join(',')}}`;
}

export function computeSiteBlockHash(
  blockWithoutHash: Omit<SiteKnowledgeBlock, 'blockHash'>
): string {
  const canonical = canonicalStringify({
    seq: blockWithoutHash.seq,
    timestampIso: blockWithoutHash.timestampIso,
    monthKey: blockWithoutHash.monthKey,
    eventType: blockWithoutHash.eventType,
    actor: blockWithoutHash.actor,
    summaryPl: blockWithoutHash.summaryPl,
    refs: blockWithoutHash.refs ?? {},
    payload: blockWithoutHash.payload ?? {},
    prevHash: blockWithoutHash.prevHash,
  });
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export function createNextSiteKnowledgeBlock(
  prevBlock: Pick<SiteKnowledgeBlock, 'seq' | 'blockHash'> | null,
  input: SiteKnowledgeBlockInput
): SiteKnowledgeBlock {
  const seq = prevBlock ? prevBlock.seq + 1 : 1;
  const prevHash = prevBlock ? prevBlock.blockHash : 'GENESIS';
  const monthKey =
    input.monthKey && /^\d{4}-\d{2}$/.test(input.monthKey)
      ? input.monthKey
      : String(input.timestampIso || new Date().toISOString()).slice(0, 7);

  const withoutHash: Omit<SiteKnowledgeBlock, 'blockHash'> = {
    seq,
    timestampIso: input.timestampIso || new Date().toISOString(),
    monthKey,
    eventType: input.eventType,
    actor: String(input.actor || 'SYSTEM').slice(0, 120),
    summaryPl: String(input.summaryPl || '').slice(0, 500),
    refs: input.refs ?? {},
    payload: input.payload ?? {},
    prevHash,
  };

  return {
    ...withoutHash,
    blockHash: computeSiteBlockHash(withoutHash),
  };
}

export interface SiteChainVerificationResult {
  valid: boolean;
  checkedBlocks: number;
  brokenAtSeq?: number;
  error?: string;
}

export function verifySiteKnowledgeChain(
  blocks: SiteKnowledgeBlock[]
): SiteChainVerificationResult {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return { valid: true, checkedBlocks: 0 };
  }

  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i];
    const expectedSeq = i + 1;
    if (b.seq !== expectedSeq) {
      return {
        valid: false,
        checkedBlocks: i,
        brokenAtSeq: b.seq,
        error: `Przerwana ciągłość numeracji: oczekiwano bloku #${expectedSeq}, znaleziono #${b.seq}.`,
      };
    }

    const expectedPrev = i === 0 ? 'GENESIS' : blocks[i - 1].blockHash;
    if (b.prevHash !== expectedPrev) {
      return {
        valid: false,
        checkedBlocks: i,
        brokenAtSeq: b.seq,
        error: `Niezgodny prevHash w bloku #${b.seq} — łańcuch został naruszony.`,
      };
    }

    const { blockHash, ...rest } = b;
    const recomputed = computeSiteBlockHash(rest);
    if (recomputed !== blockHash) {
      return {
        valid: false,
        checkedBlocks: i,
        brokenAtSeq: b.seq,
        error: `Niezgodny skrót SHA-256 w bloku #${b.seq} — treść bloku została zmieniona.`,
      };
    }
  }

  return { valid: true, checkedBlocks: blocks.length };
}

export function buildChainHead(blocks: SiteKnowledgeBlock[]): SiteDossierChainHead {
  const verification = verifySiteKnowledgeChain(blocks);
  const first = blocks[0];
  const last = blocks[blocks.length - 1];
  return {
    totalBlocks: blocks.length,
    lastSeq: last ? last.seq : 0,
    genesisHash: first ? first.blockHash : '',
    lastBlockHash: last ? last.blockHash : '',
    chainVerified: verification.valid,
    ostatnieBloki: blocks.slice(-50),
  };
}

/**
 * Buduje początkowy, chronologiczny łańcuch SHA-256 dla istniejącej budowy,
 * która nie miała jeszcze zapisanych bloków w podkolekcji `ledger`.
 */
export function bootstrapHistoricalKnowledgeChain(params: {
  siteName: string;
  documents: IncomingDocumentRecord[];
  settlements: SettlementReportRecord[];
  aiReports?: GeneratedExecutiveReport[];
}): SiteKnowledgeBlock[] {
  const events: SiteKnowledgeBlockInput[] = [];

  for (const doc of params.documents) {
    const issueDate = resolveDocumentDateKey(doc.dokument?.dataWystawienia);
    const monthKey = resolveDocumentMonthKey(doc.dokument?.dataWystawienia) || UNREADABLE_DOCUMENT_DATE_LABEL;
    const ts = issueDate
      ? `${issueDate}T08:00:00.000Z`
      : doc.meta?.processedAtIso || new Date().toISOString();
    const num = doc.dokument?.numer || doc.meta?.documentId || 'Dokument';
    const net = Number(doc.podsumowanie?.razemNetto ?? 0);
    events.push({
      timestampIso: ts,
      monthKey,
      eventType: 'DOC_ASSIGNED',
      actor: doc.obiegPodpisow?.wprowadzil?.osoba || 'System OCR / Kierowca',
      summaryPl: `Przypisano ${doc.dokument?.typ || 'DOK'} ${num} od ${doc.dostawca?.nazwa || 'Dostawca'} (${net.toFixed(2)} zł netto)${issueDate ? '' : ` (${UNREADABLE_DOCUMENT_DATE_LABEL})`}.`,
      refs: {
        documentIds: [doc.meta.documentId],
        documentNumbers: [num],
      },
      payload: {
        docType: doc.dokument?.typ,
        supplierName: doc.dostawca?.nazwa,
        totalNet: net,
      },
    });
  }

  for (const sr of params.settlements) {
    const ts = sr.createdAtIso || new Date().toISOString();
    const invList = sr.meta.invoiceNumbers?.join(', ') || 'brak';
    const wzList = sr.meta.wzNumbersMatched?.join(', ') || 'brak';
    events.push({
      timestampIso: ts,
      monthKey: sr.meta.monthKey || ts.slice(0, 7),
      eventType: 'WZ_FV_SETTLED',
      actor: sr.obiegAkceptacji?.pieczatki?.[0]?.osoba || 'Biuro',
      summaryPl: `Sparowano FV [${invList}] ↔ WZ [${wzList}] (${Number(sr.bilans?.sumaFakturNetto ?? 0).toFixed(2)} zł netto, rabat: ${Number(sr.bilans?.zaoszczedzonyRabatNetto ?? 0).toFixed(2)} zł).`,
      refs: {
        settlementReportId: sr.id,
        documentIds: [...(sr.meta.invoiceIds ?? []), ...(sr.meta.wzIdsMatched ?? [])],
        documentNumbers: [...(sr.meta.invoiceNumbers ?? []), ...(sr.meta.wzNumbersMatched ?? [])],
      },
      payload: {
        supplierName: sr.meta.supplierName,
        sumaFvNetto: Number(sr.bilans?.sumaFakturNetto ?? 0),
        sumaWzNetto: Number(sr.bilans?.sumaSparowanychWzNetto ?? 0),
        rabatNetto: Number(sr.bilans?.zaoszczedzonyRabatNetto ?? 0),
      },
    });

    for (const stamp of sr.obiegAkceptacji?.pieczatki ?? []) {
      if (stamp.rola === 'BIURO') continue;
      events.push({
        timestampIso: stamp.czasIso || sr.updatedAtIso || ts,
        monthKey: sr.meta.monthKey || ts.slice(0, 7),
        eventType: 'SETTLEMENT_STAMPED',
        actor: `${stamp.osoba} (${stamp.rola})`,
        summaryPl: `Pieczątka ${stamp.rola}: ${stamp.decyzja}${stamp.komentarz ? ` — „${stamp.komentarz}”` : ''}.`,
        refs: { settlementReportId: sr.id },
        payload: {
          rola: stamp.rola,
          decyzja: stamp.decyzja,
          ...(stamp.komentarz ? { komentarz: stamp.komentarz } : {}),
        },
      });
    }
  }

  for (const rep of params.aiReports ?? []) {
    const ts = rep.generatedAtIso || new Date().toISOString();
    events.push({
      timestampIso: ts,
      monthKey: rep.monthKey || ts.slice(0, 7),
      eventType: 'AI_REPORT_GENERATED',
      actor: rep.generatedByName || 'Agent Raportowiec',
      summaryPl: `Wygenerowano raport AI „${rep.title}”${rep.adHocPrompt ? ` (pytanie: „${rep.adHocPrompt}”)` : ''}.`,
      refs: { aiReportId: rep.id },
      payload: {
        modelUsed: rep.modelUsed,
        blocksCount: rep.blocks.length,
        ...(rep.adHocPrompt ? { adHocPrompt: rep.adHocPrompt } : {}),
      },
    });
  }

  events.sort((a, b) => a.timestampIso.localeCompare(b.timestampIso));

  const genesisTs =
    events.length > 0 ? events[0].timestampIso : new Date().toISOString();
  const blocks: SiteKnowledgeBlock[] = [];
  blocks.push(
    createNextSiteKnowledgeBlock(null, {
      timestampIso: genesisTs,
      monthKey: genesisTs.slice(0, 7),
      eventType: 'SITE_GENESIS',
      actor: 'SYSTEM',
      summaryPl: `Utworzono niezmienny Łańcuch Wiedzy (SHA-256) dla budowy: ${params.siteName}.`,
      refs: {},
      payload: { siteName: params.siteName },
    })
  );

  for (const ev of events) {
    blocks.push(createNextSiteKnowledgeBlock(blocks[blocks.length - 1], ev));
  }

  return blocks;
}
