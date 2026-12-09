// src/app/api/biuro/cleanup/route.ts
//
// Bezpieczny endpoint czyszczenia wybranych kolekcji roboczych Biura (do testów i porządków):
// - deliveries      -> reconciled_deliveries (Dokumenty WZ)
// - invoices        -> reconciled_invoices (Wgrane Faktury)
// - driver_notes    -> driver_wz_notes (Meldunki kierowców)
// - ingest_history  -> biuro_ingest_history (Historia wgranych plików / duplikatów)
// - recovery_queue  -> biuro_recovery_queue (Kolejka „Sprawdź” — wyjątki i odrzucone skany)
// - site_expenses   -> site_expenses (Paragony i Naprawy)
// - e2e_sites       -> wyłącznie testowe rekordy (`is_e2e_test_seed == true`) w `sites` i `orders`
//
// NIGDY nie usuwa prawdziwych budów (`sites`), zamówień produkcyjnych (`orders`),
// użytkowników, ustawień Biura ani słownika aliasów hurtowni.

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export type BiuroCleanupScope =
  | 'deliveries'
  | 'invoices'
  | 'driver_notes'
  | 'ingest_history'
  | 'recovery_queue'
  | 'site_expenses'
  | 'e2e_sites';

const ALLOWED_SCOPES = new Set<BiuroCleanupScope>([
  'deliveries',
  'invoices',
  'driver_notes',
  'ingest_history',
  'recovery_queue',
  'site_expenses',
  'e2e_sites',
]);

async function deleteCollectionInBatches(
  collectionName: string,
  onlyE2eSeed = false
): Promise<number> {
  let totalDeleted = 0;
  const BATCH_LIMIT = 400;

  while (true) {
    const query = onlyE2eSeed
      ? adminDb.collection(collectionName).where('is_e2e_test_seed', '==', true).limit(BATCH_LIMIT)
      : adminDb.collection(collectionName).limit(BATCH_LIMIT);

    const snap = await query.get();
    if (snap.empty) break;

    const batch = adminDb.batch();
    for (const doc of snap.docs) {
      batch.delete(doc.ref);
    }
    await batch.commit();
    totalDeleted += snap.size;

    if (snap.size < BATCH_LIMIT) break;
  }

  return totalDeleted;
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json().catch(() => ({}))) as { scopes?: unknown };
    const rawScopes = Array.isArray(body.scopes) ? body.scopes : [];
    const scopes = Array.from(
      new Set(
        rawScopes
          .filter((s): s is BiuroCleanupScope => typeof s === 'string' && ALLOWED_SCOPES.has(s as BiuroCleanupScope))
      )
    );

    if (scopes.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Wybierz co najmniej jedną kategorię do wyczyszczenia.' },
        { status: 400 }
      );
    }

    const deletedCounts: Record<string, number> = {};

    for (const scope of scopes) {
      switch (scope) {
        case 'deliveries':
          deletedCounts.reconciled_deliveries = await deleteCollectionInBatches('reconciled_deliveries');
          break;
        case 'invoices':
          deletedCounts.reconciled_invoices = await deleteCollectionInBatches('reconciled_invoices');
          break;
        case 'driver_notes':
          deletedCounts.driver_wz_notes = await deleteCollectionInBatches('driver_wz_notes');
          break;
        case 'ingest_history':
          deletedCounts.biuro_ingest_history = await deleteCollectionInBatches('biuro_ingest_history');
          break;
        case 'recovery_queue':
          deletedCounts.biuro_recovery_queue = await deleteCollectionInBatches('biuro_recovery_queue');
          break;
        case 'site_expenses':
          deletedCounts.site_expenses = await deleteCollectionInBatches('site_expenses');
          break;
        case 'e2e_sites':
          deletedCounts.test_sites = await deleteCollectionInBatches('sites', true);
          deletedCounts.test_orders = await deleteCollectionInBatches('orders', true);
          break;
      }
    }

    const totalDeleted = Object.values(deletedCounts).reduce((sum, n) => sum + n, 0);

    return NextResponse.json({
      success: true,
      totalDeleted,
      deletedCounts,
    });
  } catch (err: unknown) {
    console.error('[API /api/biuro/cleanup POST] Error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd podczas czyszczenia danych Biura.',
      },
      { status: 500 }
    );
  }
}
