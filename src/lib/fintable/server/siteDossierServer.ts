// src/lib/fintable/server/siteDossierServer.ts
//
// Serwerowy serwis „Żywej Teczki JSON Budowy” (`site_dossiers`)
// oraz Kanonicznego Rejestru Taksonomii (`site_dossier_taxonomy/default`).

import { adminDb } from '@/lib/firebase/admin';
import type { ContextDocumentRecord } from '@/lib/fintable/contextDocumentTypes';
import { deduplicateIncomingDocuments } from '@/lib/fintable/documentDeduplication';
import type { SiteExpenseLike } from '@/lib/fintable/reportToolsEngine';
import {
  appendAiReportToDossier,
  appendCustomEntryToDossier,
  mergeWithDefaultTaxonomy,
  normalizePolishKey,
  rebuildSiteDossier,
  toSiteDossierId,
} from '@/lib/fintable/siteDossierEngine';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import {
  bootstrapHistoricalKnowledgeChain,
  buildChainHead,
  createNextSiteKnowledgeBlock,
  verifySiteKnowledgeChain,
  type SiteChainVerificationResult,
  type SiteKnowledgeBlockInput,
} from '@/lib/fintable/siteKnowledgeChain';
import type {
  ConstructionSite,
  GeneratedExecutiveReport,
  IncomingDocumentRecord,
  SettlementReportRecord,
  SiteDossierCustomEntry,
  SiteDossierRecord,
  SiteDossierTaxonomyEntry,
  SiteKnowledgeBlock,
} from '@/lib/fintable/types';

export const SITE_DOSSIERS_COLLECTION = 'site_dossiers';
export const SITE_DOSSIER_LEDGER_SUBCOL = 'ledger';
export const SITE_TAXONOMY_COLLECTION = 'site_dossier_taxonomy';
const TAXONOMY_DOC_ID = 'default';

function seqDocId(seq: number): string {
  return String(Math.max(1, seq)).padStart(6, '0');
}

export async function getSiteDossierTaxonomy(): Promise<SiteDossierTaxonomyEntry[]> {
  try {
    const snap = await adminDb
      .collection(SITE_TAXONOMY_COLLECTION)
      .doc(TAXONOMY_DOC_ID)
      .get();
    const raw = snap.exists
      ? ((snap.data() as { entries?: SiteDossierTaxonomyEntry[] })?.entries ?? [])
      : [];
    return mergeWithDefaultTaxonomy(raw);
  } catch {
    return mergeWithDefaultTaxonomy([]);
  }
}

export async function saveSiteDossierTaxonomy(
  entries: SiteDossierTaxonomyEntry[]
): Promise<SiteDossierTaxonomyEntry[]> {
  const merged = mergeWithDefaultTaxonomy(entries);
  await adminDb
    .collection(SITE_TAXONOMY_COLLECTION)
    .doc(TAXONOMY_DOC_ID)
    .set(
      {
        entries: merged,
        updatedAtIso: new Date().toISOString(),
      },
      { merge: true }
    );
  return merged;
}

export async function getSiteDossierFromFirestore(
  siteName: string
): Promise<SiteDossierRecord | null> {
  const id = toSiteDossierId(siteName);
  const snap = await adminDb.collection(SITE_DOSSIERS_COLLECTION).doc(id).get();
  if (!snap.exists) return null;
  return { ...(snap.data() as SiteDossierRecord), id: snap.id };
}

export async function getSiteKnowledgeLedgerFromFirestore(
  siteName: string,
  limit = 200
): Promise<{
  blocks: SiteKnowledgeBlock[];
  verification: SiteChainVerificationResult;
}> {
  const dossierId = toSiteDossierId(siteName);
  try {
    const snap = await adminDb
      .collection(SITE_DOSSIERS_COLLECTION)
      .doc(dossierId)
      .collection(SITE_DOSSIER_LEDGER_SUBCOL)
      .orderBy('seq', 'asc')
      .limit(Math.max(1, Math.min(500, limit)))
      .get();
    const blocks = snap.docs.map((d) => d.data() as SiteKnowledgeBlock);
    return {
      blocks,
      verification: verifySiteKnowledgeChain(blocks),
    };
  } catch {
    return { blocks: [], verification: { valid: true, checkedBlocks: 0 } };
  }
}

/**
 * Transakcyjnie dopisuje niekasowalny blok SHA-256 do podkolekcji `site_dossiers/{id}/ledger`
 * oraz aktualizuje głowicę `lancuchWiedzy` (ostatnie 50 bloków) w głównym JSON-ie Teczki Budowy.
 */
export async function appendSiteKnowledgeBlockInFirestore(
  siteName: string,
  input: SiteKnowledgeBlockInput
): Promise<SiteKnowledgeBlock | null> {
  const trimmedName = String(siteName || '').trim();
  if (!trimmedName || trimmedName === 'Nieprzypisana') return null;

  const dossierId = toSiteDossierId(trimmedName);
  const dossierRef = adminDb.collection(SITE_DOSSIERS_COLLECTION).doc(dossierId);
  const ledgerRef = dossierRef.collection(SITE_DOSSIER_LEDGER_SUBCOL);

  return adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(dossierRef);
    const existing = snap.exists ? (snap.data() as Partial<SiteDossierRecord>) : null;
    const prevHead = existing?.lancuchWiedzy;

    let prevRef: Pick<SiteKnowledgeBlock, 'seq' | 'blockHash'> | null =
      prevHead && prevHead.lastSeq > 0 && prevHead.lastBlockHash
        ? { seq: prevHead.lastSeq, blockHash: prevHead.lastBlockHash }
        : null;
    let genesisHash = prevHead?.genesisHash || '';
    let recentBlocks: SiteKnowledgeBlock[] = Array.isArray(prevHead?.ostatnieBloki)
      ? [...prevHead!.ostatnieBloki]
      : [];
    let totalBlocks = prevHead?.totalBlocks || 0;

    if (!prevRef) {
      const genesisTs = input.timestampIso || new Date().toISOString();
      const genesis = createNextSiteKnowledgeBlock(null, {
        timestampIso: genesisTs,
        monthKey: genesisTs.slice(0, 7),
        eventType: 'SITE_GENESIS',
        actor: 'SYSTEM',
        summaryPl: `Utworzono niezmienny Łańcuch Wiedzy (SHA-256) dla budowy: ${trimmedName}.`,
        refs: {},
        payload: { siteName: trimmedName },
      });
      tx.set(ledgerRef.doc(seqDocId(genesis.seq)), genesis);
      prevRef = genesis;
      genesisHash = genesis.blockHash;
      recentBlocks = [genesis];
      totalBlocks = 1;
    }

    const nextBlock = createNextSiteKnowledgeBlock(prevRef, input);
    tx.set(ledgerRef.doc(seqDocId(nextBlock.seq)), nextBlock);

    const updatedRecent = [...recentBlocks, nextBlock].slice(-50);
    const updatedHead = {
      totalBlocks: totalBlocks + 1,
      lastSeq: nextBlock.seq,
      genesisHash: genesisHash || nextBlock.blockHash,
      lastBlockHash: nextBlock.blockHash,
      chainVerified: prevHead ? prevHead.chainVerified !== false : true,
      ostatnieBloki: updatedRecent,
    };

    tx.set(
      dossierRef,
      {
        id: dossierId,
        meta: {
          siteName: trimmedName,
          updatedAtIso: new Date().toISOString(),
        },
        lancuchWiedzy: updatedHead,
      },
      { merge: true }
    );

    return nextBlock;
  });
}

async function writeBootstrapChainIfEmpty(params: {
  dossierId: string;
  siteName: string;
  documents: IncomingDocumentRecord[];
  settlements: SettlementReportRecord[];
  aiReports: GeneratedExecutiveReport[];
}): Promise<SiteKnowledgeBlock[] | null> {
  const ledgerRef = adminDb
    .collection(SITE_DOSSIERS_COLLECTION)
    .doc(params.dossierId)
    .collection(SITE_DOSSIER_LEDGER_SUBCOL);

  const probe = await ledgerRef.limit(1).get().catch(() => null);
  if (probe && !probe.empty) return null;

  const targetNorm = normalizePolishKey(params.siteName);
  const siteDocs = params.documents.filter(
    (d) => normalizePolishKey(extractSiteLabel(d)) === targetNorm
  );
  const siteSettlements = params.settlements.filter(
    (s) => normalizePolishKey(s.meta?.siteName || '') === targetNorm
  );
  const siteAiReports = params.aiReports.filter((r) =>
    (r.siteNames ?? []).some((sn) => normalizePolishKey(sn) === targetNorm)
  );

  const blocks = bootstrapHistoricalKnowledgeChain({
    siteName: params.siteName,
    documents: siteDocs,
    settlements: siteSettlements,
    aiReports: siteAiReports,
  });

  // Batch-zapis bloków historycznych poza transakcją (paczki po 400 — bez ryzyka limitu transakcji)
  for (let i = 0; i < blocks.length; i += 400) {
    const chunk = blocks.slice(i, i + 400);
    const batch = adminDb.batch();
    for (const block of chunk) {
      batch.set(ledgerRef.doc(seqDocId(block.seq)), block);
    }
    await batch.commit();
  }

  return blocks;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export async function refreshSiteDossierInFirestore(
  siteName: string,
  options?: {
    extraAiReport?: GeneratedExecutiveReport | null;
    customEntry?: {
      sectionKeyOrLabel: string;
      sectionDescription?: string;
      allowCreateNewSection?: boolean;
      entry: Omit<SiteDossierCustomEntry, 'id' | 'createdAtIso'>;
    };
  }
): Promise<{
  dossier: SiteDossierRecord;
  taxonomy: SiteDossierTaxonomyEntry[];
  resolvedCustomKey?: string;
  matchedExistingTaxonomy?: boolean;
}> {
  const trimmedName = String(siteName || '').trim();
  const dossierId = toSiteDossierId(trimmedName);

  const [
    existingSnap,
    settlementsSnap,
    docsSnap,
    contextDocsSnap,
    expensesSnap,
    aiSnap,
    sitesSnap,
    taxonomy,
  ] = await Promise.all([
    adminDb.collection(SITE_DOSSIERS_COLLECTION).doc(dossierId).get().catch(() => null),
    adminDb.collection('settlement_reports').limit(200).get().catch(() => null),
    adminDb.collection('fintable_documents').limit(450).get().catch(() => null),
    adminDb.collection('fintable_context_documents').limit(200).get().catch(() => null),
    adminDb.collection('site_expenses').limit(300).get().catch(() => null),
    adminDb.collection('executive_ai_reports').limit(60).get().catch(() => null),
    adminDb.collection('sites').limit(150).get().catch(() => null),
    getSiteDossierTaxonomy(),
  ]);

  const existingDossier = existingSnap?.exists
    ? ({ ...(existingSnap.data() as SiteDossierRecord), id: existingSnap.id } as SiteDossierRecord)
    : null;

  const settlements: SettlementReportRecord[] = settlementsSnap
    ? settlementsSnap.docs.map((d) => ({ ...(d.data() as SettlementReportRecord), id: d.id }))
    : [];

  const rawDocuments: IncomingDocumentRecord[] = docsSnap
    ? docsSnap.docs.map((d) => {
        const raw = d.data() as IncomingDocumentRecord;
        return { ...raw, meta: { ...raw.meta, documentId: raw.meta?.documentId || d.id } };
      })
    : [];
  const documents = deduplicateIncomingDocuments(rawDocuments);

  const contextDocuments: ContextDocumentRecord[] = contextDocsSnap
    ? contextDocsSnap.docs.map((d) => {
        const raw = d.data() as ContextDocumentRecord;
        return { ...raw, meta: { ...raw.meta, documentId: raw.meta?.documentId || d.id } };
      })
    : [];

  const expenses: SiteExpenseLike[] = expensesSnap
    ? expensesSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          siteName: String(data.siteName || ''),
          title: String(data.title || ''),
          category: String(data.category || 'INNE'),
          amount: Number(data.amount ?? 0),
          date: String(data.date || data.createdAt || ''),
          notes: String(data.notes || ''),
        };
      })
    : [];

  const aiReports: GeneratedExecutiveReport[] = aiSnap
    ? aiSnap.docs.map((d) => ({ ...(d.data() as GeneratedExecutiveReport), id: d.id }))
    : [];

  let siteMeta: Partial<ConstructionSite> | null = null;
  if (sitesSnap) {
    const matchedSiteDoc = sitesSnap.docs.find((d) => {
      const data = d.data() as { name?: string };
      return String(data.name || '').trim().toLowerCase() === trimmedName.toLowerCase();
    });
    if (matchedSiteDoc) {
      const data = matchedSiteDoc.data() as Partial<ConstructionSite>;
      siteMeta = { ...data, id: matchedSiteDoc.id };
    }
  }

  let dossier = rebuildSiteDossier({
    siteName: trimmedName,
    siteMeta,
    settlements,
    documents,
    contextDocuments,
    expenses,
    aiReports,
    existingDossier,
  });

  if (options?.extraAiReport) {
    dossier = appendAiReportToDossier(dossier, options.extraAiReport);
  }

  let nextTaxonomy = taxonomy;
  let resolvedCustomKey: string | undefined;
  let matchedExistingTaxonomy: boolean | undefined;

  if (options?.customEntry) {
    const res = appendCustomEntryToDossier({
      dossier,
      taxonomy: nextTaxonomy,
      sectionKeyOrLabel: options.customEntry.sectionKeyOrLabel,
      sectionDescription: options.customEntry.sectionDescription,
      allowCreateNewSection: options.customEntry.allowCreateNewSection,
      entry: options.customEntry.entry,
    });
    dossier = res.dossier;
    nextTaxonomy = res.taxonomy;
    resolvedCustomKey = res.resolvedKey;
    matchedExistingTaxonomy = res.matchedExisting;
    await saveSiteDossierTaxonomy(nextTaxonomy).catch(() => {});
  }

  if (!dossier.lancuchWiedzy || dossier.lancuchWiedzy.totalBlocks === 0) {
    const bootstrapped = await writeBootstrapChainIfEmpty({
      dossierId,
      siteName: trimmedName,
      documents,
      settlements,
      aiReports,
    }).catch(() => null);
    if (bootstrapped && bootstrapped.length > 0) {
      dossier.lancuchWiedzy = buildChainHead(bootstrapped);
    }
  }

  await adminDb
    .collection(SITE_DOSSIERS_COLLECTION)
    .doc(dossierId)
    .set(stripUndefinedDeep(dossier), { merge: true });

  return {
    dossier,
    taxonomy: nextTaxonomy,
    resolvedCustomKey,
    matchedExistingTaxonomy,
  };
}
