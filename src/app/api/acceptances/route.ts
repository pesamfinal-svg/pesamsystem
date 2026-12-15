// src/app/api/biuro/acceptances/route.ts
//
// Centrum Akceptacji PESAM:
// - GET: zwraca kolejkę dokumentów do podpisu dla Kierownika Budowy (ściśle z `managedSiteIds`)
//        oraz widok Biura/Szefa (⏳ Oczekuje u kierowników + 💬 Uwagi od kierowników).
//        Obsługuje `?countOnly=1` dla czerwonego licznika (N) w górnym pasku.
// - POST: obsługuje akcje `SIGN` (podpis kierownika), `DISPUTE` (uwaga/odrzucenie)
//         oraz `REPLY_DISPUTE` (odpowiedź Biura / zamknięcie sprawy).

import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { hasPermission } from '@/lib/auth/permissions';
import type {
  ReconciledDelivery,
  KSeFMatchResult,
  ManagerDisputeInfo,
  ManagerDisputeMessage,
} from '@/types/shared/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/shared/siteExpense.types';
import type { RecoveryQueueItem } from '@/types/shared/recoveryQueue.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export type AcceptanceDocType = 'WZ' | 'PARAGON' | 'DIRECT_INVOICE' | 'FINAL_INVOICE';
export type AcceptanceCollectionType = 'WZ' | 'PARAGON' | 'INVOICE' | 'RECOVERY_QUEUE';

export interface AcceptanceDocItem {
  docType: AcceptanceDocType;
  collectionType: AcceptanceCollectionType;
  docId: string;
  docNumber: string;
  date: string;
  vendorName: string;
  siteId: string | null;
  siteName: string;
  amountNet: number;
  amountGross?: number | null;
  driverReport?: {
    driverName?: string | null;
    text?: string | null;
  } | null;
  items: Array<{
    name: string;
    quantity?: number;
    unit?: string;
    unitPriceNet?: number | null;
    totalNet?: number | null;
  }>;
  sourceFile?: {
    storage_path: string;
    drive_file_id?: string | null;
    file_name: string;
    mime_type?: string;
  } | null;
  biuroVerified: boolean;
  biuroVerifiedBy?: string | null;
  awaitingBiuro?: boolean;
  managerSignature?: {
    is_signed: boolean;
    signed_at?: string;
    signed_by?: string;
    signed_by_uid?: string | null;
  } | null;
  dispute?: ManagerDisputeInfo | null;
}

interface ResolvedActor {
  uid: string;
  fullName: string;
  email: string;
  managedSiteIds: string[];
  isBiuroOrBoss: boolean;
}

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function isDirectInvoiceDoc(inv: KSeFMatchResult): boolean {
  return (
    inv.billing_bucket === 'DIRECT_NO_WZ' ||
    inv.overall_status === 'DIRECT_INVOICE_VOICE_CONFIRMED' ||
    inv.overall_status === 'DIRECT_INVOICE_APPROVED'
  );
}

async function resolveActor(
  req: Request
): Promise<{ ok: true; actor: ResolvedActor } | { ok: false; response: NextResponse }> {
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

  const managedSiteIds = Array.isArray(userData.managedSiteIds)
    ? userData.managedSiteIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];

  const isBiuroOrBoss =
    roleId === 'admin' ||
    roleName.toLowerCase().includes('admin') ||
    hasPermission('manageUsers', rolePerms, overrides) ||
    hasPermission('manageRoles', rolePerms, overrides) ||
    hasPermission('wzCreateDelivery', rolePerms, overrides) ||
    hasPermission('viewDirectorDashboard', rolePerms, overrides) ||
    hasPermission('manageProjectCloseouts', rolePerms, overrides);

  const firstName = typeof userData.firstName === 'string' ? userData.firstName.trim() : '';
  const lastName = typeof userData.lastName === 'string' ? userData.lastName.trim() : '';
  const fullName =
    [firstName, lastName].filter(Boolean).join(' ').trim() ||
    auth.actor.name ||
    auth.actor.email ||
    'Użytkownik';

  return {
    ok: true,
    actor: {
      uid,
      fullName,
      email: (typeof userData.email === 'string' ? userData.email : auth.actor.email) || '',
      managedSiteIds,
      isBiuroOrBoss,
    },
  };
}

function mapWzToItem(
  docId: string,
  del: ReconciledDelivery,
  siteNameMap: Map<string, string>
): AcceptanceDocItem {
  const siteId = del.parties?.target_site_id || null;
  const siteName =
    (siteId && siteNameMap.get(siteId)) || del.parties?.target_site || 'Nie przypisano';
  const driverText =
    del.driver_audit?.driver_audio_text ||
    del.driver_audit?.driver_note_comment ||
    null;

  return {
    docType: 'WZ',
    collectionType: 'WZ',
    docId: del.reconciliation_id || docId,
    docNumber: del.metadata?.source_wz_id || docId,
    date: del.metadata?.document_date || (del.metadata?.created_at || '').slice(0, 10) || '-',
    vendorName: del.parties?.vendor?.name || del.parties?.vendor?.nip || 'Dostawca',
    siteId,
    siteName,
    amountNet: Number(del.financial_summary?.total_net_wz || 0),
    amountGross:
      del.financial_summary?.total_gross_wz !== undefined
        ? Number(del.financial_summary.total_gross_wz)
        : null,
    driverReport: driverText
      ? {
          driverName: del.driver_audit?.driver_name || null,
          text: driverText,
        }
      : null,
    items: (del.items || []).map((it) => ({
      name: it.raw?.name || it.normalized?.standard_name || 'Pozycja',
      quantity: it.raw?.quantity,
      unit: it.raw?.unit,
      unitPriceNet: it.raw?.unit_price_net ?? null,
      totalNet: it.raw?.total_net ?? null,
    })),
    sourceFile: del.metadata?.source_file
      ? {
          storage_path: del.metadata.source_file.storage_path,
          drive_file_id: del.metadata.source_file.drive_file_id || null,
          file_name: del.metadata.source_file.file_name,
          mime_type: del.metadata.source_file.mime_type,
        }
      : null,
    biuroVerified: Boolean(del.biuro_verified?.is_verified),
    biuroVerifiedBy: del.biuro_verified?.verified_by || null,
    managerSignature: del.manager_signature || null,
    dispute: del.manager_dispute || null,
  };
}

function mapExpenseToItem(
  docId: string,
  exp: SiteExpenseRecord,
  siteNameMap: Map<string, string>
): AcceptanceDocItem {
  const siteId = exp.siteId || null;
  const siteName = (siteId && siteNameMap.get(siteId)) || exp.siteName || 'Nie przypisano';

  return {
    docType: 'PARAGON',
    collectionType: 'PARAGON',
    docId,
    docNumber: exp.linked_doc_no || exp.title || docId,
    date: exp.date || (exp.createdAt || '').slice(0, 10) || '-',
    vendorName: exp.vendor_name || exp.title || 'Paragon',
    siteId,
    siteName,
    amountNet: Number(exp.amount || 0),
    amountGross: Number(exp.amount || 0),
    driverReport: exp.notes
      ? {
          driverName: exp.reportedByName || null,
          text: exp.notes,
        }
      : null,
    items:
      exp.items_preview && exp.items_preview.length > 0
        ? exp.items_preview.map((it) => ({
            name: it.name,
            quantity: it.quantity,
            unit: it.unit,
            totalNet: it.total_net ?? null,
          }))
        : [
            {
              name: exp.title || 'Zakup paragonowy',
              quantity: 1,
              unit: 'szt.',
              totalNet: Number(exp.amount || 0),
            },
          ],
    sourceFile: exp.source_file
      ? {
          storage_path: exp.source_file.storage_path,
          file_name: exp.source_file.file_name,
          mime_type: exp.source_file.mime_type,
        }
      : null,
    biuroVerified: Boolean(exp.biuro_verified?.is_verified),
    biuroVerifiedBy: exp.biuro_verified?.verified_by || null,
    managerSignature: exp.manager_signature || null,
    dispute: exp.manager_dispute || null,
  };
}

function mapInvoiceToItem(
  docId: string,
  inv: KSeFMatchResult,
  siteNameMap: Map<string, string>
): AcceptanceDocItem {
  const siteId = inv.target_site_id || null;
  const siteName = (siteId && siteNameMap.get(siteId)) || inv.target_site || 'Nie przypisano';
  const direct = isDirectInvoiceDoc(inv);

  return {
    docType: direct ? 'DIRECT_INVOICE' : 'FINAL_INVOICE',
    collectionType: 'INVOICE',
    docId,
    docNumber: inv.invoice_number || docId,
    date: inv.invoice_date || '-',
    vendorName: inv.vendor_name || inv.vendor_nip || 'Dostawca',
    siteId,
    siteName,
    amountNet: Number(inv.total_net_ksef || 0),
    amountGross: null,
    driverReport: inv.matched_driver_note?.raw_text
      ? {
          driverName: inv.matched_driver_note.driver_name || null,
          text: inv.matched_driver_note.raw_text,
        }
      : null,
    items: (inv.item_matches || []).map((m) => ({
      name: m.ksef_item_name,
      quantity: m.ksef_quantity,
      unit: m.ksef_unit,
      unitPriceNet: m.ksef_price_net ?? null,
      totalNet: m.ksef_total_net ?? null,
    })),
    sourceFile: inv.source_file
      ? {
          storage_path: inv.source_file.storage_path,
          file_name: inv.source_file.file_name,
          mime_type: inv.source_file.mime_type,
        }
      : null,
    biuroVerified: Boolean(inv.biuro_verified?.is_verified),
    biuroVerifiedBy: inv.biuro_verified?.verified_by || null,
    managerSignature: inv.manager_signature || null,
    dispute: inv.manager_dispute || null,
  };
}

function mapRecoveryToItem(
  docId: string,
  item: RecoveryQueueItem,
  siteNameMap: Map<string, string>
): AcceptanceDocItem {
  const draft = item.draft_contract;
  const siteId = draft?.target_site_id || null;
  const siteName =
    (siteId && siteNameMap.get(siteId)) || draft?.target_site_name || 'Nie przypisano';
  const docType: AcceptanceDocType =
    draft?.doc_kind === 'PARAGON'
      ? 'PARAGON'
      : draft?.doc_kind === 'FAKTURA_BEZ_WZ'
      ? 'DIRECT_INVOICE'
      : draft?.doc_kind === 'FAKTURA_KONCOWA'
      ? 'FINAL_INVOICE'
      : 'WZ';

  const driverText =
    draft?.driver_comment ||
    item.driver_audio_transcript ||
    item.driver_note_text ||
    draft?.purpose_note ||
    null;

  const netSum =
    draft?.total_net ??
    (draft?.items || []).reduce((acc, it) => acc + Number(it.total_net || 0), 0);

  return {
    docType,
    collectionType: 'RECOVERY_QUEUE',
    docId,
    docNumber: draft?.document_number || item.source_file?.file_name || docId,
    date: draft?.issue_date || (item.created_at || '').slice(0, 10) || '-',
    vendorName: draft?.vendor_name || draft?.vendor_nip || 'Dostawca (w kolejce Biura)',
    siteId,
    siteName,
    amountNet: Number(netSum || 0),
    amountGross:
      draft?.total_gross !== null && draft?.total_gross !== undefined
        ? Number(draft.total_gross)
        : null,
    driverReport: driverText
      ? {
          driverName: item.submitted_by_name || null,
          text: driverText,
        }
      : null,
    items: (draft?.items || []).map((it) => ({
      name: it.raw_name || 'Pozycja',
      quantity: it.quantity,
      unit: it.raw_unit,
      unitPriceNet: it.unit_price_net ?? null,
      totalNet: it.total_net ?? null,
    })),
    sourceFile: item.source_file
      ? {
          storage_path: item.source_file.storage_path,
          file_name: item.source_file.file_name,
          mime_type: item.source_file.mime_type,
        }
      : null,
    biuroVerified: false,
    biuroVerifiedBy: null,
    awaitingBiuro: true,
    managerSignature: item.manager_signature || null,
    dispute: item.manager_dispute || null,
  };
}

export async function GET(req: Request) {
  const resolved = await resolveActor(req);
  if (!resolved.ok) return resolved.response;

  const { actor } = resolved;

  try {
    const { searchParams } = new URL(req.url);
    const countOnly = searchParams.get('countOnly') === '1';

    const [delSnap, invSnap, expSnap, recSnap, sitesSnap, usersSnap] = await Promise.all([
      adminDb.collection('reconciled_deliveries').limit(400).get(),
      adminDb.collection('reconciled_invoices').limit(400).get(),
      adminDb.collection('site_expenses').limit(400).get(),
      adminDb.collection('biuro_recovery_queue').where('status', '==', 'PENDING').limit(300).get(),
      adminDb.collection('sites').get(),
      actor.isBiuroOrBoss && !countOnly ? adminDb.collection('users').get() : Promise.resolve(null),
    ]);

    const siteNameMap = new Map<string, string>();
    for (const sDoc of sitesSnap.docs) {
      const data = sDoc.data() as { name?: string };
      if (data.name) siteNameMap.set(sDoc.id, data.name);
    }

    const allDocs: AcceptanceDocItem[] = [];
    const seenExpenseIds = new Set<string>();

    for (const d of delSnap.docs) {
      allDocs.push(mapWzToItem(d.id, d.data() as ReconciledDelivery, siteNameMap));
    }

    for (const d of expSnap.docs) {
      const exp = d.data() as SiteExpenseRecord;
      if (exp.source_type === 'PARAGON' || exp.linked_doc_type === 'PARAGON') {
        seenExpenseIds.add(d.id);
        allDocs.push(mapExpenseToItem(d.id, exp, siteNameMap));
      }
    }

    for (const d of invSnap.docs) {
      allDocs.push(mapInvoiceToItem(d.id, d.data() as KSeFMatchResult, siteNameMap));
    }

    for (const d of recSnap.docs) {
      const rec = d.data() as RecoveryQueueItem;
      if (rec.linked_site_expense_id && seenExpenseIds.has(rec.linked_site_expense_id)) {
        continue;
      }
      allDocs.push(mapRecoveryToItem(d.id, rec, siteNameMap));
    }

    allDocs.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const managedSet = new Set(actor.managedSiteIds);
    const managerUnsigned = allDocs.filter(
      (doc) => Boolean(doc.siteId && managedSet.has(doc.siteId)) && !doc.managerSignature?.is_signed
    );

    const managerQueue = {
      wz: managerUnsigned.filter((d) => d.docType === 'WZ'),
      paragony: managerUnsigned.filter((d) => d.docType === 'PARAGON'),
      directInvoices: managerUnsigned.filter((d) => d.docType === 'DIRECT_INVOICE'),
      finalInvoices: managerUnsigned.filter((d) => d.docType === 'FINAL_INVOICE'),
    };

    const managerPendingCount = managerUnsigned.length;

    const disputes = allDocs
      .filter((d) => Boolean(d.dispute))
      .sort((a, b) => {
        const aOpen = a.dispute?.status === 'OPEN' ? 0 : 1;
        const bOpen = b.dispute?.status === 'OPEN' ? 0 : 1;
        if (aOpen !== bOpen) return aOpen - bOpen;
        return (b.dispute?.opened_at || '').localeCompare(a.dispute?.opened_at || '');
      });

    const openDisputesCount = disputes.filter((d) => d.dispute?.status === 'OPEN').length;

    const badgeCount =
      actor.managedSiteIds.length > 0
        ? managerPendingCount + (actor.isBiuroOrBoss ? openDisputesCount : 0)
        : actor.isBiuroOrBoss
        ? openDisputesCount
        : 0;

    if (countOnly) {
      return NextResponse.json(
        {
          success: true,
          badgeCount,
          managerPendingCount,
          openDisputesCount,
          isBiuroOrBoss: actor.isBiuroOrBoss,
          hasManagedSites: actor.managedSiteIds.length > 0,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    let biuroView: {
      pendingByManager: Array<{
        uid: string;
        fullName: string;
        email: string;
        totalPending: number;
        sites: Array<{
          siteId: string;
          siteName: string;
          wzCount: number;
          paragonCount: number;
          directInvoiceCount: number;
          finalInvoiceCount: number;
          totalCount: number;
          docs: AcceptanceDocItem[];
        }>;
      }>;
      disputes: AcceptanceDocItem[];
      unassignedSitePendingCount: number;
    } | null = null;

    if (actor.isBiuroOrBoss && usersSnap) {
      const unsignedAll = allDocs.filter((d) => !d.managerSignature?.is_signed);
      const managedSiteIdsCovered = new Set<string>();

      const pendingByManager = usersSnap.docs
        .map((uDoc) => {
          const u = uDoc.data() as Record<string, unknown>;
          const mSites = Array.isArray(u.managedSiteIds)
            ? u.managedSiteIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            : [];
          if (mSites.length === 0) return null;

          for (const sid of mSites) managedSiteIdsCovered.add(sid);

          const siteBuckets = mSites.map((siteId) => {
            const docs = unsignedAll.filter((doc) => doc.siteId === siteId);
            return {
              siteId,
              siteName: siteNameMap.get(siteId) || siteId,
              wzCount: docs.filter((doc) => doc.docType === 'WZ').length,
              paragonCount: docs.filter((doc) => doc.docType === 'PARAGON').length,
              directInvoiceCount: docs.filter((doc) => doc.docType === 'DIRECT_INVOICE').length,
              finalInvoiceCount: docs.filter((doc) => doc.docType === 'FINAL_INVOICE').length,
              totalCount: docs.length,
              docs,
            };
          });

          const totalPending = siteBuckets.reduce((sum, b) => sum + b.totalCount, 0);
          const fn = typeof u.firstName === 'string' ? u.firstName.trim() : '';
          const ln = typeof u.lastName === 'string' ? u.lastName.trim() : '';
          const fullName = [fn, ln].filter(Boolean).join(' ') || (typeof u.email === 'string' ? u.email : uDoc.id);

          return {
            uid: uDoc.id,
            fullName,
            email: typeof u.email === 'string' ? u.email : '',
            totalPending,
            sites: siteBuckets,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => b.totalPending - a.totalPending);

      const unassignedSitePendingCount = unsignedAll.filter(
        (doc) => !doc.siteId || !managedSiteIdsCovered.has(doc.siteId)
      ).length;

      biuroView = {
        pendingByManager,
        disputes,
        unassignedSitePendingCount,
      };
    }

    return NextResponse.json(
      {
        success: true,
        actor: {
          uid: actor.uid,
          fullName: actor.fullName,
          managedSiteIds: actor.managedSiteIds,
          isBiuroOrBoss: actor.isBiuroOrBoss,
        },
        counts: {
          badgeCount,
          managerPendingCount,
          openDisputesCount,
        },
        managerQueue,
        biuroView,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/biuro/acceptances GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać danych Centrum Akceptacji.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const resolved = await resolveActor(req);
  if (!resolved.ok) return resolved.response;

  const { actor } = resolved;

  try {
    const body = (await req.json()) as {
      action?: 'SIGN' | 'DISPUTE' | 'REPLY_DISPUTE';
      collectionType?: AcceptanceCollectionType;
      docId?: string;
      comment?: string;
      closeCase?: boolean;
    };

    const action = body.action;
    const collectionType = body.collectionType;
    const docId = typeof body.docId === 'string' ? body.docId.trim() : '';

    if (
      !action ||
      !['SIGN', 'DISPUTE', 'REPLY_DISPUTE'].includes(action) ||
      !collectionType ||
      !['WZ', 'PARAGON', 'INVOICE', 'RECOVERY_QUEUE'].includes(collectionType) ||
      !docId ||
      docId.includes('/') ||
      docId.includes('..')
    ) {
      return NextResponse.json(
        { success: false, error: 'Nieprawidłowe parametry żądania.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const colName =
      collectionType === 'WZ'
        ? 'reconciled_deliveries'
        : collectionType === 'PARAGON'
        ? 'site_expenses'
        : collectionType === 'RECOVERY_QUEUE'
        ? 'biuro_recovery_queue'
        : 'reconciled_invoices';

    const docRef = adminDb.collection(colName).doc(docId);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json(
        { success: false, error: 'Nie znaleziono dokumentu.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const docData = snap.data() as Record<string, unknown>;
    let siteId: string | null = null;
    if (collectionType === 'WZ') {
      const parties = docData.parties as { target_site_id?: string | null } | undefined;
      siteId = parties?.target_site_id || null;
    } else if (collectionType === 'PARAGON') {
      siteId = typeof docData.siteId === 'string' ? docData.siteId : null;
    } else if (collectionType === 'RECOVERY_QUEUE') {
      const draft = docData.draft_contract as { target_site_id?: string | null } | undefined;
      siteId = draft?.target_site_id || null;
    } else {
      siteId = typeof docData.target_site_id === 'string' ? docData.target_site_id : null;
    }

    const isSiteManager = Boolean(siteId && actor.managedSiteIds.includes(siteId));
    if (!isSiteManager && !actor.isBiuroOrBoss) {
      return NextResponse.json(
        { success: false, error: 'Brak uprawnień do tej budowy.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const nowIso = new Date().toISOString();
    const existingDispute = (docData.manager_dispute as ManagerDisputeInfo | null | undefined) || null;

    if (action === 'SIGN') {
      const updates: Record<string, unknown> = {
        manager_signature: {
          is_signed: true,
          signed_at: nowIso,
          signed_by: actor.fullName,
          signed_by_uid: actor.uid,
        },
        updated_at: nowIso,
      };

      if (collectionType === 'PARAGON') {
        updates.approval_status = 'APPROVED';
        updates.approvedByUid = actor.uid;
        updates.approvedByName = actor.fullName;
        updates.approvedAt = nowIso;
      }

      if (existingDispute && existingDispute.status === 'OPEN') {
        updates.manager_dispute = {
          ...existingDispute,
          status: 'RESOLVED',
          resolved_at: nowIso,
          resolved_by: actor.fullName,
        };
      }

      await docRef.set(updates, { merge: true });
      return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
    }

    const trimmedComment = typeof body.comment === 'string' ? body.comment.trim() : '';

    if (action === 'DISPUTE') {
      if (trimmedComment.length < 2 || trimmedComment.length > 1000) {
        return NextResponse.json(
          { success: false, error: 'Komentarz musi mieć od 2 do 1000 znaków.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const newMsg: ManagerDisputeMessage = {
        id: crypto.randomUUID(),
        author_uid: actor.uid,
        author_name: actor.fullName,
        author_role: 'MANAGER',
        text: trimmedComment,
        created_at: nowIso,
      };

      const nextDispute: ManagerDisputeInfo = {
        status: 'OPEN',
        opened_at: existingDispute?.opened_at || nowIso,
        opened_by: existingDispute?.opened_by || actor.fullName,
        opened_by_uid: existingDispute?.opened_by_uid || actor.uid,
        reason: trimmedComment,
        resolved_at: null,
        resolved_by: null,
        messages: [...(existingDispute?.messages || []), newMsg],
      };

      await docRef.set(
        {
          manager_dispute: nextDispute,
          updated_at: nowIso,
        },
        { merge: true }
      );
      return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
    }

    // REPLY_DISPUTE
    const closeCase = Boolean(body.closeCase);
    if (!trimmedComment && !closeCase) {
      return NextResponse.json(
        { success: false, error: 'Wpisz odpowiedź lub zamknij sprawę.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    if (trimmedComment.length > 1000) {
      return NextResponse.json(
        { success: false, error: 'Odpowiedź może mieć maksymalnie 1000 znaków.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const baseMessages = existingDispute?.messages || [];
    const nextMessages: ManagerDisputeMessage[] = trimmedComment
      ? [
          ...baseMessages,
          {
            id: crypto.randomUUID(),
            author_uid: actor.uid,
            author_name: actor.fullName,
            author_role: actor.isBiuroOrBoss ? 'BIURO' : 'MANAGER',
            text: trimmedComment,
            created_at: nowIso,
          },
        ]
      : baseMessages;

    const nextDispute: ManagerDisputeInfo = {
      status: closeCase ? 'RESOLVED' : existingDispute?.status || 'OPEN',
      opened_at: existingDispute?.opened_at || nowIso,
      opened_by: existingDispute?.opened_by || actor.fullName,
      opened_by_uid: existingDispute?.opened_by_uid || actor.uid,
      reason: existingDispute?.reason || trimmedComment,
      resolved_at: closeCase ? nowIso : existingDispute?.resolved_at || null,
      resolved_by: closeCase ? actor.fullName : existingDispute?.resolved_by || null,
      messages: nextMessages,
    };

    await docRef.set(
      {
        manager_dispute: nextDispute,
        updated_at: nowIso,
      },
      { merge: true }
    );
    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[API /api/biuro/acceptances POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zapisać decyzji.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
