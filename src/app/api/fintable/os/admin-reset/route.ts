// src/app/api/fintable/os/admin-reset/route.ts
//
// Strefa Admina: bezpieczne, selektywne czyszczenie danych testowych przed startem finalnym.
// TWARDA ZASADA:
// - Dostęp wyłącznie dla `actor.isAdmin === true`.
// - Whitelist dozwolonych kolekcji — `users`, `roles`, `sites`, `employees`,
//   `fintable_templates`, `settlement_schemas`, `settings` są NIGDY nie usuwane.
// - Wymaga jawnej frazy potwierdzającej `confirmPhrase === 'WYCZYSC'`.

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { resolveServerOsActor } from '@/lib/fintable/server/osAuthServer';
import {
  SITE_DOSSIER_LEDGER_SUBCOL,
  SITE_DOSSIERS_COLLECTION,
  SITE_TAXONOMY_COLLECTION,
} from '@/lib/fintable/server/siteDossierServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

const ALLOWED_TARGETS = [
  'settlement_reports',
  'site_dossiers',
  'executive_ai_reports',
  'fintable_documents',
  'executive_report_schemas',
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
    const [sr, sd, ai, docs, schemas, tax] = await Promise.all([
      adminDb.collection('settlement_reports').select().limit(1000).get().catch(() => null),
      adminDb.collection(SITE_DOSSIERS_COLLECTION).select().limit(500).get().catch(() => null),
      adminDb.collection('executive_ai_reports').select().limit(500).get().catch(() => null),
      adminDb.collection('fintable_documents').select().limit(1000).get().catch(() => null),
      adminDb.collection('executive_report_schemas').select().limit(500).get().catch(() => null),
      adminDb.collection(SITE_TAXONOMY_COLLECTION).select().limit(50).get().catch(() => null),
    ]);

    const counts: Record<ResetTargetId, number> = {
      settlement_reports: sr?.size ?? 0,
      site_dossiers: sd?.size ?? 0,
      executive_ai_reports: ai?.size ?? 0,
      fintable_documents: docs?.size ?? 0,
      executive_report_schemas: schemas?.size ?? 0,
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
