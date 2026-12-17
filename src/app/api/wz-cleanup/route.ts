// src/app/api/wz-cleanup/route.ts
//
// Bezpieczne pojedyncze i masowe usuwanie starych dokumentów WZ przez Biuro / Szefa / Admina.
// - Tryb PREVIEW: zwraca dokładną listę WZ spełniających kryteria wraz z ostrzeżeniem,
//   jeśli dokument był już powiązany z fakturą.
// - Tryb EXECUTE: usuwa rekordy z Firestore (reconciled_deliveries, biuro_recovery_queue,
//   documentAudits, fintable_documents, driver_wz_notes), usuwa powiązaną miniaturkę
//   ze Storage (biuro_originals/...), zapisuje lekki ślad w deleted_documents_audit
//   oraz wysyła sygnał usunięcia oryginału HD z telefonu do mobile_photo_purge_signals.

import { NextResponse } from 'next/server';
import { adminDb, adminStorage } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { hasPermission } from '@/lib/auth/permissions';
import type { ReconciledDelivery } from '@/types/shared/reconciledDelivery.types';
import type { RecoveryQueueItem } from '@/types/shared/recoveryQueue.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

export type WzCleanupCollectionType =
  | 'WZ'
  | 'RECOVERY_QUEUE'
  | 'DOCUMENT_AUDIT'
  | 'FINTABLE_DOC';

export interface WzCleanupTarget {
  collectionType: WzCleanupCollectionType;
  docId: string;
}

export interface WzCleanupCandidate {
  collectionType: WzCleanupCollectionType;
  docId: string;
  docNumber: string;
  date: string;
  vendorName: string;
  siteId: string | null;
  siteName: string;
  amountNet: number;
  storagePath: string | null;
  isBilled: boolean;
  billingWarning: string | null;
}

interface CleanupRequestBody {
  mode?: 'PREVIEW' | 'EXECUTE';
  targets?: WzCleanupTarget[];
  beforeDate?: string; // YYYY-MM-DD
  olderThanDays?: number;
  siteId?: string;
  vendorQuery?: string;
  includeBilled?: boolean;
  reason?: string;
}

interface ResolvedAdminActor {
  uid: string;
  fullName: string;
  email: string;
  isBiuroOrBoss: boolean;
}

function isSafeDocId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.trim().length > 0 &&
    id.length <= 200 &&
    !id.includes('/') &&
    !id.includes('\\') &&
    !id.includes('..')
  );
}

function isSafeStoragePath(storagePath: string | null | undefined): storagePath is string {
  if (!storagePath || typeof storagePath !== 'string') return false;
  const trimmed = storagePath.trim();
  return (
    trimmed.startsWith('biuro_originals/') &&
    !trimmed.includes('..') &&
    !trimmed.includes('\\') &&
    trimmed.length <= 512
  );
}

async function resolveAdminActor(
  req: Request
): Promise<{ ok: true; actor: ResolvedAdminActor } | { ok: false; response: NextResponse }> {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth;

  if (!auth.actor.authenticated || !auth.actor.uid) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Wymagane zalogowanie.' },
        { status: 401, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const uid = auth.actor.uid;
  const userSnap = await adminDb.collection('users').doc(uid).get();
  if (!userSnap.exists) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Nie znaleziono profilu użytkownika.' },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const userData = userSnap.data() as Record<string, unknown>;
  const roleId = typeof userData.roleId === 'string' ? userData.roleId : '';
  let roleName = '';
  let rolePerms: Record<string, boolean> = {};

  if (roleId) {
    const roleSnap = await adminDb.collection('roles').doc(roleId).get();
    if (roleSnap.exists) {
      const roleData = roleSnap.data() as Record<string, unknown>;
      roleName = typeof roleData.name === 'string' ? roleData.name : '';
      if (roleData.permissions && typeof roleData.permissions === 'object') {
        rolePerms = roleData.permissions as Record<string, boolean>;
      }
    }
  }

  const overrides =
    userData.permissionOverrides && typeof userData.permissionOverrides === 'object'
      ? (userData.permissionOverrides as Record<string, boolean>)
      : {};

  const isBiuroOrBoss =
    roleId === 'admin' ||
    roleName.toLowerCase().includes('admin') ||
    hasPermission('manageUsers', rolePerms, overrides) ||
    hasPermission('manageRoles', rolePerms, overrides) ||
    hasPermission('wzCreateDelivery', rolePerms, overrides) ||
    hasPermission('viewDirectorDashboard', rolePerms, overrides) ||
    hasPermission('manageProjectCloseouts', rolePerms, overrides);

  if (!isBiuroOrBoss) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          error: 'Brak uprawnień. Usuwać dokumenty WZ mogą wyłącznie role Biuro / Szef / Admin.',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const firstName = typeof userData.firstName === 'string' ? userData.firstName.trim() : '';
  const lastName = typeof userData.lastName === 'string' ? userData.lastName.trim() : '';
  const fullName =
    [firstName, lastName].filter(Boolean).join(' ').trim() ||
    auth.actor.name ||
    auth.actor.email ||
    'Administrator';

  return {
    ok: true,
    actor: {
      uid,
      fullName,
      email: (typeof userData.email === 'string' ? userData.email : auth.actor.email) || '',
      isBiuroOrBoss,
    },
  };
}

function resolveCutoffDate(beforeDate?: string, olderThanDays?: number): string | null {
  if (beforeDate && /^\d{4}-\d{2}-\d{2}$/.test(beforeDate.trim())) {
    return beforeDate.trim();
  }
  if (typeof olderThanDays === 'number' && Number.isFinite(olderThanDays) && olderThanDays > 0) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - Math.floor(olderThanDays));
    return d.toISOString().slice(0, 10);
  }
  return null;
}

function getCollectionName(ct: WzCleanupCollectionType): string {
  switch (ct) {
    case 'WZ':
      return 'reconciled_deliveries';
    case 'RECOVERY_QUEUE':
      return 'biuro_recovery_queue';
    case 'DOCUMENT_AUDIT':
      return 'documentAudits';
    case 'FINTABLE_DOC':
      return 'fintable_documents';
  }
}

function mapDocToCandidate(
  collectionType: WzCleanupCollectionType,
  docId: string,
  data: Record<string, unknown>,
  siteNameMap: Map<string, string>
): WzCleanupCandidate | null {
  if (collectionType === 'WZ') {
    const del = data as unknown as ReconciledDelivery;
    const siteId = del.parties?.target_site_id || null;
    const siteName =
      (siteId && siteNameMap.get(siteId)) || del.parties?.target_site || 'Nie przypisano';
    const isBilled =
      del.financial_summary?.billing_status === 'FULLY_BILLED' ||
      del.financial_summary?.billing_status === 'PARTIALLY_BILLED' ||
      Boolean(del.financial_summary?.ksef_matched_invoice_no);
    return {
      collectionType,
      docId,
      docNumber: del.metadata?.source_wz_id || docId,
      date: (del.metadata?.document_date || del.metadata?.created_at || '').slice(0, 10) || '-',
      vendorName: del.parties?.vendor?.name || del.parties?.vendor?.nip || 'Dostawca',
      siteId,
      siteName,
      amountNet: Number(del.financial_summary?.total_net_wz || 0),
      storagePath: del.metadata?.source_file?.storage_path || null,
      isBilled,
      billingWarning: isBilled
        ? `WZ powiązana z fakturą (${del.financial_summary?.ksef_matched_invoice_no || del.financial_summary?.billing_status})`
        : null,
    };
  }

  if (collectionType === 'RECOVERY_QUEUE') {
    const rec = data as unknown as RecoveryQueueItem;
    if (rec.draft_contract?.doc_kind && rec.draft_contract.doc_kind !== 'WZ') {
      return null;
    }
    const siteId = rec.draft_contract?.target_site_id || null;
    const siteName =
      (siteId && siteNameMap.get(siteId)) || rec.draft_contract?.target_site_name || 'Nie przypisano';
    return {
      collectionType,
      docId,
      docNumber: rec.draft_contract?.document_number || rec.source_file?.file_name || docId,
      date: (rec.draft_contract?.issue_date || rec.created_at || '').slice(0, 10) || '-',
      vendorName: rec.draft_contract?.vendor_name || rec.draft_contract?.vendor_nip || 'Dostawca',
      siteId,
      siteName,
      amountNet: Number(rec.draft_contract?.total_net || 0),
      storagePath: rec.source_file?.storage_path || null,
      isBilled: false,
      billingWarning: null,
    };
  }

  if (collectionType === 'DOCUMENT_AUDIT') {
    if (data.documentType && data.documentType !== 'WZ') {
      return null;
    }
    const sf = data.source_file as { storage_path?: string } | null | undefined;
    const siteId = typeof data.siteId === 'string' ? data.siteId : null;
    const siteName =
      (siteId && siteNameMap.get(siteId)) ||
      (typeof data.siteName === 'string' ? data.siteName : 'Nie przypisano');
    const isBilled = data.settlementStatus === 'SETTLED';
    return {
      collectionType,
      docId,
      docNumber: typeof data.documentNumber === 'string' ? data.documentNumber : docId,
      date: String(data.eventDate || data.created_at_iso || '').slice(0, 10) || '-',
      vendorName: typeof data.contractorName === 'string' ? data.contractorName : 'Dostawca',
      siteId,
      siteName,
      amountNet: Number(data.totalNet || 0),
      storagePath: sf?.storage_path || null,
      isBilled,
      billingWarning: isBilled ? 'Dokument oznaczony jako rozliczony w QDŁATY OS' : null,
    };
  }

  // FINTABLE_DOC
  const dokument = data.dokument as { typ?: string; numer?: string; dataWystawienia?: string } | undefined;
  if (dokument?.typ && dokument.typ !== 'WZ') {
    return null;
  }
  const dostawca = data.dostawca as { nazwa?: string; nip?: string } | undefined;
  const podsumowanie = data.podsumowanie as { razemNetto?: number | null } | undefined;
  const polaDodatkowe = data.polaDodatkowe as Record<string, unknown> | undefined;
  const stanRozliczenia = data.stanRozliczenia as { status?: string; powiazaneFaktury?: string[] } | undefined;
  const siteId = typeof polaDodatkowe?.budowaId === 'string' ? polaDodatkowe.budowaId : null;
  const siteName =
    (siteId && siteNameMap.get(siteId)) ||
    (typeof polaDodatkowe?.przypisanaBudowa === 'string' ? polaDodatkowe.przypisanaBudowa : 'Nie przypisano');
  const isBilled = stanRozliczenia?.status === 'ROZLICZONA' || stanRozliczenia?.status === 'CZESCIOWO_ROZLICZONA';
  const storagePath =
    typeof polaDodatkowe?.storagePath === 'string' ? polaDodatkowe.storagePath : null;

  return {
    collectionType,
    docId,
    docNumber: dokument?.numer || docId,
    date: String(dokument?.dataWystawienia || '').slice(0, 10) || '-',
    vendorName: dostawca?.nazwa || dostawca?.nip || 'Dostawca',
    siteId,
    siteName,
    amountNet: Number(podsumowanie?.razemNetto || 0),
    storagePath,
    isBilled,
    billingWarning: isBilled
      ? `WZ rozliczona w QDŁATY OS (${(stanRozliczenia?.powiazaneFaktury || []).join(', ') || stanRozliczenia?.status})`
      : null,
  };
}

async function resolveCandidates(body: CleanupRequestBody): Promise<WzCleanupCandidate[]> {
  const sitesSnap = await adminDb.collection('sites').get();
  const siteNameMap = new Map<string, string>();
  for (const s of sitesSnap.docs) {
    const d = s.data() as { name?: string };
    if (d.name) siteNameMap.set(s.id, d.name);
  }

  // Case 1: Explicit target list
  if (Array.isArray(body.targets) && body.targets.length > 0) {
    const validTargets = body.targets
      .filter(
        (t): t is WzCleanupTarget =>
          Boolean(t) &&
          ['WZ', 'RECOVERY_QUEUE', 'DOCUMENT_AUDIT', 'FINTABLE_DOC'].includes(t.collectionType) &&
          isSafeDocId(t.docId)
      )
      .slice(0, 200);

    const results: WzCleanupCandidate[] = [];
    for (const target of validTargets) {
      const colName = getCollectionName(target.collectionType);
      const snap = await adminDb.collection(colName).doc(target.docId).get();
      if (!snap.exists) continue;
      const mapped = mapDocToCandidate(
        target.collectionType,
        snap.id,
        snap.data() as Record<string, unknown>,
        siteNameMap
      );
      if (mapped) results.push(mapped);
    }
    return results;
  }

  // Case 2: Bulk filter query (by cutoff date, siteId, vendorQuery)
  const cutoffDate = resolveCutoffDate(body.beforeDate, body.olderThanDays);
  const siteFilter = typeof body.siteId === 'string' && body.siteId !== 'ALL' ? body.siteId.trim() : null;
  const vendorQuery =
    typeof body.vendorQuery === 'string' && body.vendorQuery.trim()
      ? body.vendorQuery.trim().toLowerCase()
      : null;
  const includeBilled = Boolean(body.includeBilled);

  const [delSnap, recSnap, auditSnap, ftSnap] = await Promise.all([
    adminDb.collection('reconciled_deliveries').limit(400).get(),
    adminDb.collection('biuro_recovery_queue').where('status', '==', 'PENDING').limit(300).get(),
    adminDb.collection('documentAudits').where('documentType', '==', 'WZ').limit(300).get(),
    adminDb.collection('fintable_documents').limit(300).get().catch(() => null),
  ]);

  const rawList: WzCleanupCandidate[] = [];

  for (const d of delSnap.docs) {
    const c = mapDocToCandidate('WZ', d.id, d.data() as Record<string, unknown>, siteNameMap);
    if (c) rawList.push(c);
  }
  for (const d of recSnap.docs) {
    const c = mapDocToCandidate('RECOVERY_QUEUE', d.id, d.data() as Record<string, unknown>, siteNameMap);
    if (c) rawList.push(c);
  }
  for (const d of auditSnap.docs) {
    const c = mapDocToCandidate('DOCUMENT_AUDIT', d.id, d.data() as Record<string, unknown>, siteNameMap);
    if (c) rawList.push(c);
  }
  if (ftSnap) {
    for (const d of ftSnap.docs) {
      const c = mapDocToCandidate('FINTABLE_DOC', d.id, d.data() as Record<string, unknown>, siteNameMap);
      if (c) rawList.push(c);
    }
  }

  return rawList
    .filter((item) => {
      if (!includeBilled && item.isBilled) return false;
      if (cutoffDate) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date)) return false;
        if (item.date > cutoffDate) return false;
      }
      if (siteFilter && item.siteId !== siteFilter && item.siteName !== siteFilter) {
        return false;
      }
      if (vendorQuery) {
        const hay = `${item.vendorName} ${item.docNumber}`.toLowerCase();
        if (!hay.includes(vendorQuery)) return false;
      }
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function POST(req: Request) {
  const resolved = await resolveAdminActor(req);
  if (!resolved.ok) return resolved.response;
  const { actor } = resolved;

  try {
    const body = (await req.json()) as CleanupRequestBody;
    const mode = body.mode === 'EXECUTE' ? 'EXECUTE' : 'PREVIEW';

    const candidates = await resolveCandidates(body);

    if (mode === 'PREVIEW') {
      return NextResponse.json(
        {
          success: true,
          mode: 'PREVIEW',
          count: candidates.length,
          billedCount: candidates.filter((c) => c.isBilled).length,
          withStorageFileCount: candidates.filter((c) => isSafeStoragePath(c.storagePath)).length,
          candidates,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // EXECUTE: cascade delete Firestore docs + linked thumbnails in Firebase Storage + mobile purge signal
    const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
    const bucket = adminStorage.bucket(bucketName);
    const nowIso = new Date().toISOString();
    const reason =
      typeof body.reason === 'string' && body.reason.trim()
        ? body.reason.trim().slice(0, 300)
        : 'Ręczne usunięcie starej WZ przez Biuro/Szefa';

    let deletedCount = 0;
    let storageFilesDeletedCount = 0;
    let purgeSignalsCreated = 0;
    const errors: string[] = [];

    for (const item of candidates) {
      try {
        const colName = getCollectionName(item.collectionType);
        const targetSnap = await adminDb.collection(colName).doc(item.docId).get().catch(() => null);
        const targetData = targetSnap?.exists ? (targetSnap.data() as Record<string, unknown>) : null;
        await adminDb.collection(colName).doc(item.docId).delete();
        deletedCount++;

        // Cascade delete linked mirror record between fintable_documents <-> documentAudits
        if (item.collectionType === 'FINTABLE_DOC' && targetData) {
          const pola = targetData.polaDodatkowe as { sourceAuditId?: string; sourceDeliveryId?: string } | undefined;
          if (typeof pola?.sourceAuditId === 'string' && isSafeDocId(pola.sourceAuditId)) {
            await adminDb.collection('documentAudits').doc(pola.sourceAuditId).delete().catch(() => {});
          }
          if (typeof pola?.sourceDeliveryId === 'string' && isSafeDocId(pola.sourceDeliveryId)) {
            await adminDb.collection('reconciled_deliveries').doc(pola.sourceDeliveryId).delete().catch(() => {});
          }
        } else if (item.collectionType === 'DOCUMENT_AUDIT' && targetData) {
          if (typeof targetData.fintableDocId === 'string' && isSafeDocId(targetData.fintableDocId)) {
            await adminDb.collection('fintable_documents').doc(targetData.fintableDocId).delete().catch(() => {});
          }
        }

        // Delete corresponding lightweight preview in Firebase Storage if present
        if (isSafeStoragePath(item.storagePath)) {
          try {
            await bucket.file(item.storagePath).delete({ ignoreNotFound: true });
            storageFilesDeletedCount++;
          } catch (storageErr) {
            errors.push(
              `Storage (${item.docNumber}): ${storageErr instanceof Error ? storageErr.message : 'błąd usuwania pliku'}`
            );
          }
        }

        // Clean matching driver_wz_notes for this WZ number
        if (item.docNumber && item.docNumber !== item.docId) {
          try {
            const notesSnap = await adminDb
              .collection('driver_wz_notes')
              .where('matched_document_no', '==', item.docNumber)
              .limit(10)
              .get();
            for (const nDoc of notesSnap.docs) {
              await nDoc.ref.delete();
            }
          } catch {
            // Non-critical cleanup
          }
        }

        // Signal Android pesamplac app to purge local HD photo on driver's phone
        const signalId = `del_${item.collectionType}_${item.docId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
        await adminDb
          .collection('mobile_photo_purge_signals')
          .doc(signalId)
          .set(
            {
              docId: item.docId,
              docNumber: item.docNumber,
              eventDate: item.date,
              collectionType: item.collectionType,
              reason: 'WZ_DELETED',
              deletedByUid: actor.uid,
              deletedByName: actor.fullName,
              createdAtIso: nowIso,
            },
            { merge: true }
          );
        purgeSignalsCreated++;

        // Lightweight text-only audit trail
        await adminDb.collection('deleted_documents_audit').add({
          collectionType: item.collectionType,
          docId: item.docId,
          docNumber: item.docNumber,
          date: item.date,
          vendorName: item.vendorName,
          siteName: item.siteName,
          amountNet: item.amountNet,
          deletedStoragePath: item.storagePath || null,
          reason,
          deletedByUid: actor.uid,
          deletedByName: actor.fullName,
          deletedByEmail: actor.email,
          deletedAtIso: nowIso,
        });
      } catch (itemErr) {
        errors.push(
          `${item.docNumber}: ${itemErr instanceof Error ? itemErr.message : 'nieznany błąd'}`
        );
      }
    }

    return NextResponse.json(
      {
        success: true,
        mode: 'EXECUTE',
        deletedCount,
        storageFilesDeletedCount,
        purgeSignalsCreated,
        errors,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/wz-cleanup POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd przetwarzania żądania czyszczenia WZ.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
