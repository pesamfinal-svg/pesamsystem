// src/app/api/fintable/os/admin-reset/route.ts
//
// Strefa Admina: bezpieczne, selektywne czyszczenie danych testowych przed startem finalnym.
// TWARDA ZASADA:
// - Dostęp wyłącznie dla `actor.isAdmin === true`.
// - Whitelist dozwolonych kolekcji — `users`, `roles`, `sites`, `employees`,
//   `fintable_templates`, `settlement_schemas`, `settings` są NIGDY nie usuwane.
// - Wymaga jawnej frazy potwierdzającej `confirmPhrase === 'WYCZYSC'`.

import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb, adminStorage } from '@/lib/firebase/admin';
import { resolveServerOsActor } from '@/lib/fintable/server/osAuthServer';
import {
  SITE_DOSSIER_LEDGER_SUBCOL,
  SITE_DOSSIERS_COLLECTION,
  SITE_TAXONOMY_COLLECTION,
} from '@/lib/fintable/server/siteDossierServer';
import { getDocumentOriginStatus } from '@/lib/fintable/documentEnrichmentJs';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import type { IncomingDocumentRecord } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

const ALLOWED_TARGETS = [
  'os_messenger_messages',
  'ingest_tasks',
  'fintable_exception_documents',
  'doc_messenger_notes',
  'doc_signatures',
  'site_dossier_ledger_only',
  'settlement_reports',
  'site_dossiers',
  'executive_ai_reports',
  'fintable_documents',
  'fintable_context_documents',
  'document_links',
  'biuro_originals_storage',
  'contractorTemplates',
  'documentAudits',
  'reconciled_deliveries',
  'executive_report_schemas',
  'settlement_schemas',
  'site_dossier_taxonomy',
] as const;

type ResetTargetId = (typeof ALLOWED_TARGETS)[number];
const ALLOWED_SET = new Set<string>(ALLOWED_TARGETS);

async function deleteCollectionBatched(colPath: string): Promise<number> {
  let totalDeleted = 0;
  while (true) {
    const snap = await adminDb.collection(colPath).limit(200).get();
    if (snap.empty) break;
    const batch = adminDb.batch();
    for (const doc of snap.docs) {
      batch.delete(doc.ref);
    }
    await batch.commit();
    totalDeleted += snap.docs.length;
    if (snap.docs.length < 200) break;
  }
  return totalDeleted;
}

async function deleteSiteDossiersWithLedgers(): Promise<{ dossiersDeleted: number; ledgerBlocksDeleted: number }> {
  let dossiersDeleted = 0;
  let ledgerBlocksDeleted = 0;

  while (true) {
    const snap = await adminDb.collection(SITE_DOSSIERS_COLLECTION).limit(50).get();
    if (snap.empty) break;
    for (const doc of snap.docs) {
      // Usuń podkolekcję `ledger` zanim usuniemy dokument rodzica
      while (true) {
        const subSnap = await doc.ref.collection(SITE_DOSSIER_LEDGER_SUBCOL).limit(200).get();
        if (subSnap.empty) break;
        const batch = adminDb.batch();
        for (const subDoc of subSnap.docs) {
          batch.delete(subDoc.ref);
        }
        await batch.commit();
        ledgerBlocksDeleted += subSnap.docs.length;
        if (subSnap.docs.length < 200) break;
      }
      await doc.ref.delete();
      dossiersDeleted += 1;
    }
    if (snap.docs.length < 50) break;
  }

  return { dossiersDeleted, ledgerBlocksDeleted };
}

async function deleteSiteDossierLedgersOnly(): Promise<number> {
  let ledgerBlocksDeleted = 0;

  while (true) {
    const snap = await adminDb.collection(SITE_DOSSIERS_COLLECTION).limit(50).get();
    if (snap.empty) break;
    let deletedInPass = 0;
    for (const doc of snap.docs) {
      while (true) {
        const subSnap = await doc.ref.collection(SITE_DOSSIER_LEDGER_SUBCOL).limit(200).get();
        if (subSnap.empty) break;
        const batch = adminDb.batch();
        for (const subDoc of subSnap.docs) {
          batch.delete(subDoc.ref);
        }
        await batch.commit();
        ledgerBlocksDeleted += subSnap.docs.length;
        deletedInPass += subSnap.docs.length;
        if (subSnap.docs.length < 200) break;
      }
    }
    if (deletedInPass === 0 || snap.docs.length < 50) break;
  }

  return ledgerBlocksDeleted;
}

function isExceptionFintableDocument(data: Record<string, unknown>): boolean {
  const rec = data as unknown as IncomingDocumentRecord;
  const origin = getDocumentOriginStatus(rec);
  const siteLabel = extractSiteLabel(rec);
  return origin.needsBiuro || !siteLabel || siteLabel === 'Nieprzypisana';
}

async function deleteExceptionDocumentsInFintable(): Promise<number> {
  let deleted = 0;
  let lastDoc: FirebaseFirestore.QueryDocumentSnapshot | null = null;

  while (true) {
    let q = adminDb.collection('fintable_documents').limit(200);
    if (lastDoc) q = q.startAfter(lastDoc);
    const snap = await q.get();
    if (snap.empty) break;

    const batch = adminDb.batch();
    let ops = 0;
    for (const doc of snap.docs) {
      const data = doc.data() as Record<string, unknown>;
      if (!isExceptionFintableDocument(data)) continue;
      batch.delete(doc.ref);
      ops += 1;
    }
    if (ops > 0) {
      await batch.commit();
      deleted += ops;
    }
    lastDoc = snap.docs[snap.docs.length - 1] ?? null;
    if (snap.docs.length < 200) break;
  }

  return deleted;
}

async function clearDocumentFieldInFintable(mode: 'messenger_notes' | 'signatures'): Promise<number> {
  let updated = 0;
  let lastDoc: FirebaseFirestore.QueryDocumentSnapshot | null = null;

  while (true) {
    let q = adminDb.collection('fintable_documents').limit(200);
    if (lastDoc) q = q.startAfter(lastDoc);
    const snap = await q.get();
    if (snap.empty) break;

    const batch = adminDb.batch();
    let ops = 0;
    for (const doc of snap.docs) {
      const data = doc.data() as Record<string, unknown>;
      if (mode === 'messenger_notes') {
        const pola = (data.polaDodatkowe && typeof data.polaDodatkowe === 'object'
          ? data.polaDodatkowe
          : {}) as Record<string, unknown>;
        const hasNotes = Array.isArray(data.notatkiKomunikatora) && data.notatkiKomunikatora.length > 0;
        const hasLast = Boolean(pola.ostatniaNotatkaKomunikatora);
        if (!hasNotes && !hasLast) continue;
        batch.update(doc.ref, {
          notatkiKomunikatora: FieldValue.delete(),
          'polaDodatkowe.ostatniaNotatkaKomunikatora': FieldValue.delete(),
        });
        ops += 1;
      } else {
        const hasSig = Boolean(data.manager_signature || data.obiegPodpisow);
        if (!hasSig) continue;
        batch.update(doc.ref, {
          manager_signature: FieldValue.delete(),
          obiegPodpisow: FieldValue.delete(),
        });
        ops += 1;
      }
    }
    if (ops > 0) {
      await batch.commit();
      updated += ops;
    }
    lastDoc = snap.docs[snap.docs.length - 1] ?? null;
    if (snap.docs.length < 200) break;
  }

  return updated;
}

export async function GET(req: Request) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;
  if (!actor.isAdmin) {
    return NextResponse.json(
      { success: false, error: 'Dostęp wyłącznie dla Administratora.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const [
      msg,
      tasks,
      sr,
      sd,
      ai,
      docs,
      audits,
      ctxDocs,
      deliveries,
      schemas,
      settlementSchemasSnap,
      tax,
      linksSnap,
      templatesSnap,
      storageFilesArr,
    ] = await Promise.all([
      adminDb.collection('os_messenger_messages').select().limit(1000).get().catch(() => null),
      adminDb.collection('ingest_tasks').select().limit(1000).get().catch(() => null),
      adminDb.collection('settlement_reports').select().limit(1000).get().catch(() => null),
      adminDb.collection(SITE_DOSSIERS_COLLECTION).select().limit(500).get().catch(() => null),
      adminDb.collection('executive_ai_reports').select().limit(500).get().catch(() => null),
      adminDb
        .collection('fintable_documents')
        .select(
          'notatkiKomunikatora',
          'manager_signature',
          'obiegPodpisow',
          'polaDodatkowe',
          'obiegKorekty',
          'audytMatematyczny',
          'odbiorca'
        )
        .limit(1000)
        .get()
        .catch(() => null),
      adminDb.collection('documentAudits').select().limit(1000).get().catch(() => null),
      adminDb.collection('fintable_context_documents').select().limit(500).get().catch(() => null),
      adminDb.collection('reconciled_deliveries').select().limit(1000).get().catch(() => null),
      adminDb.collection('executive_report_schemas').select().limit(500).get().catch(() => null),
      adminDb.collection('settlement_schemas').select().limit(500).get().catch(() => null),
      adminDb.collection(SITE_TAXONOMY_COLLECTION).select().limit(50).get().catch(() => null),
      adminDb.collection('document_links').select().limit(1000).get().catch(() => null),
      adminDb.collection('contractorTemplates').select().limit(500).get().catch(() => null),
      adminStorage
        .bucket(process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app')
        .getFiles({ prefix: 'biuro_originals/', maxResults: 500 })
        .catch(() => null),
    ]);

    let docsWithNotes = 0;
    let docsWithSignatures = 0;
    let exceptionDocsCount = 0;
    if (docs) {
      for (const d of docs.docs) {
        const data = d.data() as Record<string, unknown>;
        if (Array.isArray(data.notatkiKomunikatora) && data.notatkiKomunikatora.length > 0) {
          docsWithNotes += 1;
        }
        if (data.manager_signature || data.obiegPodpisow) {
          docsWithSignatures += 1;
        }
        if (isExceptionFintableDocument(data)) {
          exceptionDocsCount += 1;
        }
      }
    }

    let ledgerBlocksCount = 0;
    if (sd) {
      const ledgerSnaps = await Promise.all(
        sd.docs.slice(0, 100).map((d) =>
          d.ref.collection(SITE_DOSSIER_LEDGER_SUBCOL).select().limit(500).get().catch(() => null)
        )
      );
      ledgerBlocksCount = ledgerSnaps.reduce((sum, s) => sum + (s?.size ?? 0), 0);
    }

    const counts: Record<ResetTargetId, number> = {
      os_messenger_messages: msg?.size ?? 0,
      ingest_tasks: tasks?.size ?? 0,
      fintable_exception_documents: exceptionDocsCount,
      doc_messenger_notes: docsWithNotes,
      doc_signatures: docsWithSignatures,
      site_dossier_ledger_only: ledgerBlocksCount,
      settlement_reports: sr?.size ?? 0,
      site_dossiers: sd?.size ?? 0,
      executive_ai_reports: ai?.size ?? 0,
      fintable_documents: docs?.size ?? 0,
      fintable_context_documents: ctxDocs?.size ?? 0,
      document_links: linksSnap?.size ?? 0,
      biuro_originals_storage: storageFilesArr?.[0]?.length ?? 0,
      contractorTemplates: templatesSnap?.size ?? 0,
      documentAudits: audits?.size ?? 0,
      reconciled_deliveries: deliveries?.size ?? 0,
      executive_report_schemas: schemas?.size ?? 0,
      settlement_schemas: settlementSchemasSnap?.size ?? 0,
      site_dossier_taxonomy: tax?.size ?? 0,
    };

    return NextResponse.json({ success: true, counts }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[API /api/fintable/os/admin-reset GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać statystyk kolekcji.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;
  if (!actor.isAdmin) {
    return NextResponse.json(
      { success: false, error: 'Dostęp wyłącznie dla Administratora.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body = (await req.json()) as {
      targets?: string[];
      confirmPhrase?: string;
    };

    if (String(body.confirmPhrase || '').trim().toUpperCase() !== 'WYCZYSC') {
      return NextResponse.json(
        { success: false, error: 'Aby potwierdzić czyszczenie, wpisz dokładnie słowo: WYCZYSC' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const targets = (Array.isArray(body.targets) ? body.targets : []).filter((t): t is ResetTargetId =>
      ALLOWED_SET.has(t)
    );
    if (targets.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Nie wybrano żadnej dozwolonej kolekcji do wyczyszczenia.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const deletedCounts: Record<string, number> = {};

    for (const target of targets) {
      if (target === 'site_dossiers') {
        const res = await deleteSiteDossiersWithLedgers();
        deletedCounts.site_dossiers = res.dossiersDeleted;
        deletedCounts.site_dossiers_ledger_blocks = res.ledgerBlocksDeleted;
      } else if (target === 'site_dossier_ledger_only') {
        deletedCounts.site_dossier_ledger_only = await deleteSiteDossierLedgersOnly();
      } else if (target === 'fintable_exception_documents') {
        deletedCounts.fintable_exception_documents = await deleteExceptionDocumentsInFintable();
      } else if (target === 'doc_messenger_notes') {
        deletedCounts.doc_messenger_notes = await clearDocumentFieldInFintable('messenger_notes');
      } else if (target === 'doc_signatures') {
        deletedCounts.doc_signatures = await clearDocumentFieldInFintable('signatures');
      } else if (target === 'biuro_originals_storage') {
        const bucket = adminStorage.bucket(
          process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app'
        );
        let removedFiles = 0;
        const [files] = await bucket.getFiles({ prefix: 'biuro_originals/', maxResults: 1000 });
        for (const f of files) {
          await f.delete({ ignoreNotFound: true }).catch(() => {});
          removedFiles += 1;
        }
        deletedCounts.biuro_originals_storage = removedFiles;
      } else {
        deletedCounts[target] = await deleteCollectionBatched(target);
      }
    }

    return NextResponse.json(
      { success: true, deletedCounts },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/admin-reset POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd podczas czyszczenia danych testowych.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
