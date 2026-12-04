// src/lib/biuro/storage-cleanup.ts
//
// Moduł retencji oryginalnych plików PDF/skanów w Firebase Storage (`biuro_originals/`).
// Po 60 dniach (2 miesiącach) usuwa ciężkie pliki binarne ze Storage,
// zachowując w całości rekordy księgowe (pozycje, kwoty, powiązania WZ<->FV, logi) w Firestore.
//
// Opcjonalna reguła GCP Storage Lifecycle dla bucketu (dodatkowe zabezpieczenie po stronie GCS):
// {
//   "lifecycle": {
//     "rule": [
//       {
//         "action": { "type": "Delete" },
//         "condition": { "age": 60, "matchesPrefix": ["biuro_originals/"] }
//       }
//     ]
//   }
// }

import { adminDb, adminStorage } from '@/lib/firebase/admin';
import { BiuroLogger } from '@/lib/biuro/biuro-logger';

export interface StorageCleanupResult {
  skipped: boolean;
  reason?: string;
  deletedDeliveriesCount: number;
  deletedInvoicesCount: number;
  deletedOrphansCount: number;
  ranAt: string;
}

export async function cleanupExpiredBiuroOriginals(
  retentionDays = 60,
  force = false
): Promise<StorageCleanupResult> {
  const now = new Date();
  const nowIso = now.toISOString();
  const settingsRef = adminDb.doc('settings/biuro_storage_retention');

  if (!force) {
    try {
      const settingsSnap = await settingsRef.get();
      if (settingsSnap.exists) {
        const lastRun = settingsSnap.data()?.last_run_at;
        if (lastRun) {
          const diffMs = now.getTime() - Date.parse(lastRun);
          if (!Number.isNaN(diffMs) && diffMs < 24 * 60 * 60 * 1000) {
            return {
              skipped: true,
              reason: 'Ostatnie czyszczenie wykonano mniej niż 24h temu.',
              deletedDeliveriesCount: 0,
              deletedInvoicesCount: 0,
              deletedOrphansCount: 0,
              ranAt: nowIso,
            };
          }
        }
      }
    } catch {
      // kontynuuj jeśli odczyt ustawień zawiedzie
    }
  }

  const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
  const bucket = adminStorage.bucket(bucketName);
  let deletedDeliveriesCount = 0;
  let deletedInvoicesCount = 0;
  let deletedOrphansCount = 0;

  // 1. Wygasłe pliki z reconciled_deliveries
  try {
    const expiredDelSnap = await adminDb
      .collection('reconciled_deliveries')
      .where('metadata.source_file.expires_at', '<', nowIso)
      .limit(200)
      .get();

    for (const docSnap of expiredDelSnap.docs) {
      const data = docSnap.data();
      const sf = data?.metadata?.source_file;
      if (!sf || sf.deleted_at || !sf.storage_path) continue;
      try {
        await bucket.file(sf.storage_path).delete({ ignoreNotFound: true });
        await docSnap.ref.update({
          'metadata.source_file.deleted_at': nowIso,
        });
        deletedDeliveriesCount++;
      } catch (err) {
        console.warn(`[storage-cleanup] Błąd usuwania WZ ${docSnap.id}:`, err);
      }
    }
  } catch (err) {
    console.warn('[storage-cleanup] Query reconciled_deliveries warning:', err);
  }

  // 2. Wygasłe pliki z reconciled_invoices
  try {
    const expiredInvSnap = await adminDb
      .collection('reconciled_invoices')
      .where('source_file.expires_at', '<', nowIso)
      .limit(200)
      .get();

    for (const docSnap of expiredInvSnap.docs) {
      const data = docSnap.data();
      const sf = data?.source_file;
      if (!sf || sf.deleted_at || !sf.storage_path) continue;
      try {
        await bucket.file(sf.storage_path).delete({ ignoreNotFound: true });
        await docSnap.ref.update({
          'source_file.deleted_at': nowIso,
        });
        deletedInvoicesCount++;
      } catch (err) {
        console.warn(`[storage-cleanup] Błąd usuwania FV ${docSnap.id}:`, err);
      }
    }
  } catch (err) {
    console.warn('[storage-cleanup] Query reconciled_invoices warning:', err);
  }

  // 3. Osierocone obiekty w biuro_originals/ starsze niż retentionDays
  try {
    const cutoffMs = now.getTime() - retentionDays * 24 * 60 * 60 * 1000;
    const [files] = await bucket.getFiles({ prefix: 'biuro_originals/', maxResults: 300 });
    for (const f of files) {
      const createdStr = f.metadata?.timeCreated;
      if (!createdStr) continue;
      const createdMs = Date.parse(createdStr);
      if (!Number.isNaN(createdMs) && createdMs < cutoffMs) {
        await f.delete({ ignoreNotFound: true });
        deletedOrphansCount++;
      }
    }
  } catch (err) {
    console.warn('[storage-cleanup] Orphan cleanup warning:', err);
  }

  try {
    await settingsRef.set(
      {
        last_run_at: nowIso,
        retention_days: retentionDays,
        last_deleted_deliveries: deletedDeliveriesCount,
        last_deleted_invoices: deletedInvoicesCount,
        last_deleted_orphans: deletedOrphansCount,
      },
      { merge: true }
    );
  } catch {
    // ignore
  }

  const totalDeleted = deletedDeliveriesCount + deletedInvoicesCount + deletedOrphansCount;
  if (totalDeleted > 0 || force) {
    await BiuroLogger.log({
      run_id: `CLEANUP-${nowIso.slice(0, 10)}`,
      file_name: 'biuro_originals/',
      step: 'STORAGE_RETENTION_CLEANUP',
      level: 'INFO',
      message: `Retencja 60 dni: usunięto ${deletedDeliveriesCount} skanów WZ, ${deletedInvoicesCount} skanów FV oraz ${deletedOrphansCount} osieroconych plików.`,
    });
  }

  return {
    skipped: false,
    deletedDeliveriesCount,
    deletedInvoicesCount,
    deletedOrphansCount,
    ranAt: nowIso,
  };
}
