// src/lib/fintable/server/siteDossierServer.ts
//
// Serwerowy serwis „Żywej Teczki JSON Budowy” (`site_dossiers`)
// oraz Kanonicznego Rejestru Taksonomii (`site_dossier_taxonomy/default`).

import { adminDb } from '@/lib/firebase/admin';
import type { SiteExpenseLike } from '@/lib/fintable/reportToolsEngine';
import {
  appendAiReportToDossier,
  appendCustomEntryToDossier,
  mergeWithDefaultTaxonomy,
  rebuildSiteDossier,
  toSiteDossierId,
} from '@/lib/fintable/siteDossierEngine';
import type {
  ConstructionSite,
  GeneratedExecutiveReport,
  IncomingDocumentRecord,
  SettlementReportRecord,
  SiteDossierCustomEntry,
  SiteDossierRecord,
  SiteDossierTaxonomyEntry,
} from '@/lib/fintable/types';

export const SITE_DOSSIERS_COLLECTION = 'site_dossiers';
export const SITE_TAXONOMY_COLLECTION = 'site_dossier_taxonomy';
const TAXONOMY_DOC_ID = 'default';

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

  const [existingSnap, settlementsSnap, docsSnap, expensesSnap, aiSnap, sitesSnap, taxonomy] =
    await Promise.all([
      adminDb.collection(SITE_DOSSIERS_COLLECTION).doc(dossierId).get().catch(() => null),
      adminDb.collection('settlement_reports').limit(200).get().catch(() => null),
      adminDb.collection('fintable_documents').limit(450).get().catch(() => null),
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

  const documents: IncomingDocumentRecord[] = docsSnap
    ? docsSnap.docs.map((d) => {
        const raw = d.data() as IncomingDocumentRecord;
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

  await adminDb
    .collection(SITE_DOSSIERS_COLLECTION)
    .doc(dossierId)
    .set(dossier, { merge: true });

  return {
    dossier,
    taxonomy: nextTaxonomy,
    resolvedCustomKey,
    matchedExistingTaxonomy,
  };
}
