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
import { adminDb, adminMessaging } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { hasPermission } from '@/lib/auth/permissions';
import { cancelMessengerPushForRecipients } from '@/lib/fintable/server/messengerNotify';
import type {
  ReconciledDelivery,
  KSeFMatchResult,
  ManagerDisputeInfo,
  ManagerDisputeMessage,
} from '@/types/shared/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/shared/siteExpense.types';
import type { RecoveryQueueItem } from '@/types/shared/recoveryQueue.types';
import type { IncomingDocumentRecord, SettlementReportRecord } from '@/lib/fintable/types';
import {
  buildDocumentBusinessKey,
  deduplicateIncomingDocuments,
} from '@/lib/fintable/documentDeduplication';
import { normalizeNip } from '@/lib/fintable/mathEngine';
import { listIngestTasksWithStats } from '@/lib/shared/ingest-tasks-server';
import type { IngestTaskRecord } from '@/types/shared/ingestTask.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export type AcceptanceDocType = 'WZ' | 'PARAGON' | 'DIRECT_INVOICE' | 'FINAL_INVOICE';
export type AcceptanceCollectionType = 'WZ' | 'PARAGON' | 'INVOICE' | 'RECOVERY_QUEUE' | 'FINTABLE_DOC';

export interface AcceptanceDocItem {
  docType: AcceptanceDocType;
  collectionType: AcceptanceCollectionType;
  docId: string;
  docNumber: string;
  date: string;
  vendorName: string;
  vendorNip?: string;
  siteId: string | null;
  siteName: string;
  amountNet: number;
  amountGross?: number | null;
  driverReport?: {
    driverName?: string | null;
    text?: string | null;
  } | null;
  uploadedBy?: {
    name: string;
    role: string;
    at?: string;
  } | null;
  needsSchemaBuilding?: boolean;
  biuroNeedsConfirmation?: boolean;
  autoSigned?: boolean;
  isBilled?: boolean;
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

export interface AcceptanceSettlementItem {
  id: string;
  siteName: string;
  supplierName: string;
  monthKey: string;
  totalInvoiceNet: number;
  discountSavedNet: number;
  alertsCount: number;
  stage: string;
  assignedToUid: string | null;
  assignedToName: string | null;
  routedByName: string | null;
  routedAtIso: string | null;
  note: string | null;
  isAssignedToMe: boolean;
}

interface ResolvedActor {
  uid: string;
  fullName: string;
  email: string;
  managedSiteIds: string[];
  isBiuroOrBoss: boolean;
  isBossOrDirector: boolean;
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

  const rnLower = roleName.toLowerCase();
  const isBossOrDirector =
    roleId === 'admin' ||
    rnLower.includes('admin') ||
    rnLower.includes('prezes') ||
    rnLower.includes('szef') ||
    rnLower.includes('dyrektor') ||
    hasPermission('viewDirectorDashboard', rolePerms, overrides);

  const isBiuroOrBoss =
    isBossOrDirector ||
    hasPermission('manageUsers', rolePerms, overrides) ||
    hasPermission('manageRoles', rolePerms, overrides) ||
    hasPermission('wzCreateDelivery', rolePerms, overrides) ||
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
      isBossOrDirector,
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

  const isBilled = del.financial_summary?.billing_status === 'FULLY_BILLED';

  return {
    docType: 'WZ',
    collectionType: 'WZ',
    docId: del.reconciliation_id || docId,
    docNumber: del.metadata?.source_wz_id || docId,
    date: del.metadata?.document_date || (del.metadata?.created_at || '').slice(0, 10) || '-',
    vendorName: del.parties?.vendor?.name || del.parties?.vendor?.nip || 'Dostawca',
    vendorNip: normalizeNip(del.parties?.vendor?.nip || ''),
    siteId,
    siteName,
    amountNet: Number(del.financial_summary?.total_net_wz || 0),
    amountGross:
      del.financial_summary?.total_gross_wz !== undefined
        ? Number(del.financial_summary.total_gross_wz)
        : null,
    isBilled,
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

function mapFintableDocToItem(
  docId: string,
  raw: IncomingDocumentRecord & {
    manager_signature?: AcceptanceDocItem['managerSignature'];
    manager_dispute?: ManagerDisputeInfo | null;
  },
  siteNameMap: Map<string, string>
): AcceptanceDocItem | null {
  if (!raw?.dokument?.numer) return null;
  const pola = (raw.polaDodatkowe || {}) as Record<string, unknown>;
  const siteId = typeof pola.budowaId === 'string' && pola.budowaId.trim() ? pola.budowaId.trim() : null;
  const siteName =
    (siteId && siteNameMap.get(siteId)) ||
    (typeof pola.przypisanaBudowa === 'string' && pola.przypisanaBudowa.trim()) ||
    'Nie przypisano';

  const rawTyp = raw.dokument.typ;
  const docType: AcceptanceDocType =
    rawTyp === 'WZ'
      ? 'WZ'
      : rawTyp === 'PARAGON'
        ? 'PARAGON'
        : pola.zrodloTerenowe === 'DRIVER_APP'
          ? 'DIRECT_INVOICE'
          : 'FINAL_INVOICE';

  const obieg = raw.obiegPodpisow;
  if (obieg?.status === 'NIE_WYMAGA_PODPISU' || obieg?.status === 'DO_DECYZJI_BIURA') {
    return null;
  }
  const isAutoSigned = obieg?.status === 'PODPISANY_AUTOMATYCZNIE';
  const isSignedFromWorkflow =
    obieg?.status === 'PODPISANY_AUTOMATYCZNIE' || obieg?.status === 'PODPISANY_RECZNIE';
  const isSigned = Boolean(raw.manager_signature?.is_signed || isSignedFromWorkflow);

  const managerSignature: AcceptanceDocItem['managerSignature'] = isSigned
    ? {
        is_signed: true,
        signed_at: raw.manager_signature?.signed_at || obieg?.podpisanoIso,
        signed_by: raw.manager_signature?.signed_by || obieg?.podpisal,
        signed_by_uid: raw.manager_signature?.signed_by_uid || null,
      }
    : null;

  const storagePath = typeof pola.storagePath === 'string' ? pola.storagePath : null;
  const needsSchemaBuilding = Boolean(pola.needsSchemaBuilding);
  const biuroNeedsConfirmation =
    Boolean(pola.biuroNeedsConfirmation) || pola.aiProcessingStatus === 'NEEDS_BIURO_CONFIRMATION';
  const driverComment =
    typeof pola.driverNoteComment === 'string' && pola.driverNoteComment.trim()
      ? pola.driverNoteComment.trim()
      : null;
  const kierowca =
    typeof pola.kierowca === 'string' && pola.kierowca.trim()
      ? pola.kierowca.trim()
      : obieg?.wprowadzil?.osoba || null;

  const isBilled = raw.stanRozliczenia?.status === 'ROZLICZONA';

  const items = (raw.tabelaPozycji || []).map((row) => {
    const z = row.zWydruku || {};
    const v = row.wirtualneWyliczone || {};
    const pickStr = (keys: string[]) => {
      for (const k of keys) {
        for (const [rk, rv] of Object.entries(z)) {
          if (rk.toLowerCase().includes(k) && rv != null && String(rv).trim() !== '') {
            return String(rv);
          }
        }
      }
      return '';
    };
    const pickNum = (keys: string[]) => {
      for (const k of keys) {
        for (const src of [z, v]) {
          for (const [rk, rv] of Object.entries(src)) {
            if (rk.toLowerCase().includes(k) && typeof rv === 'number' && Number.isFinite(rv)) {
              return rv;
            }
          }
        }
      }
      return null;
    };
    return {
      name: pickStr(['nazwa', 'towar', 'usług', 'opis']) || `Pozycja #${row.lp}`,
      quantity: pickNum(['ilość', 'ilosc', 'il.']) ?? undefined,
      unit: pickStr(['j.m', 'jm', 'jedn']) || undefined,
      unitPriceNet: pickNum(['cena']),
      totalNet: pickNum(['wartość', 'wartosc', 'netto']),
    };
  });

  return {
    docType,
    collectionType: 'FINTABLE_DOC',
    docId,
    docNumber: raw.dokument.numer,
    date: String(raw.dokument.dataWystawienia || raw.meta?.processedAtIso || '').slice(0, 10) || '-',
    vendorName: raw.dostawca?.nazwa || raw.dostawca?.nip || 'Dostawca',
    vendorNip: normalizeNip(raw.dostawca?.nip || ''),
    siteId,
    siteName,
    amountNet: Number(raw.podsumowanie?.razemNetto ?? 0),
    amountGross:
      raw.podsumowanie?.razemBrutto !== undefined && raw.podsumowanie?.razemBrutto !== null
        ? Number(raw.podsumowanie.razemBrutto)
        : null,
    driverReport: driverComment
      ? {
          driverName: kierowca,
          text: driverComment,
        }
      : null,
    uploadedBy: obieg?.wprowadzil
      ? {
          name: obieg.wprowadzil.osoba,
          role: obieg.wprowadzil.rola,
          at: obieg.wprowadzil.czasIso,
        }
      : kierowca
        ? { name: kierowca, role: pola.zrodloTerenowe === 'DRIVER_APP' ? 'KIEROWCA' : 'BIURO' }
        : null,
    needsSchemaBuilding,
    biuroNeedsConfirmation,
    autoSigned: isAutoSigned,
    isBilled,
    items,
    sourceFile: storagePath
      ? {
          storage_path: storagePath,
          file_name: raw.meta?.originalFileName || `${raw.dokument.numer}.jpg`,
          mime_type: raw.meta?.originalMimeType || 'image/jpeg',
        }
      : null,
    biuroVerified:
      !needsSchemaBuilding &&
      !biuroNeedsConfirmation &&
      raw.audytMatematyczny?.status === 'SPÓJNY_MATEMATYCZNIE',
    biuroVerifiedBy: null,
    awaitingBiuro: needsSchemaBuilding || biuroNeedsConfirmation,
    managerSignature,
    dispute: raw.manager_dispute || null,
  };
}

export async function GET(req: Request) {
  const resolved = await resolveActor(req);
  if (!resolved.ok) return resolved.response;

  const { actor } = resolved;

  try {
    const { searchParams } = new URL(req.url);
    const countOnly = searchParams.get('countOnly') === '1';

    const [ftSnap, delSnap, invSnap, expSnap, recSnap, sitesSnap, usersSnap, srSnap] = await Promise.all([
      adminDb.collection('fintable_documents').limit(400).get().catch(() => null),
      adminDb.collection('reconciled_deliveries').limit(400).get(),
      adminDb.collection('reconciled_invoices').limit(400).get(),
      adminDb.collection('site_expenses').limit(400).get(),
      adminDb.collection('biuro_recovery_queue').where('status', '==', 'PENDING').limit(300).get(),
      adminDb.collection('sites').get(),
      actor.isBiuroOrBoss && !countOnly ? adminDb.collection('users').get() : Promise.resolve(null),
      adminDb.collection('settlement_reports').limit(120).get().catch(() => null),
    ]);

    const siteNameMap = new Map<string, string>();
    for (const sDoc of sitesSnap.docs) {
      const data = sDoc.data() as { name?: string };
      if (data.name) siteNameMap.set(sDoc.id, data.name);
    }

    const allDocs: AcceptanceDocItem[] = [];
    const seenExpenseIds = new Set<string>();
    const seenFtKeys = new Set<string>();

    if (ftSnap) {
      type FtAcceptDoc = IncomingDocumentRecord & {
        _firestoreDocId: string;
        manager_signature?: AcceptanceDocItem['managerSignature'];
        manager_dispute?: ManagerDisputeInfo | null;
      };
      const rawFt: FtAcceptDoc[] = ftSnap.docs.map((d) => {
        const raw = d.data() as IncomingDocumentRecord & {
          manager_signature?: AcceptanceDocItem['managerSignature'];
          manager_dispute?: ManagerDisputeInfo | null;
        };
        return {
          ...raw,
          _firestoreDocId: d.id,
          meta: {
            ...raw.meta,
            documentId: raw.meta?.documentId || d.id,
          },
        };
      });
      const dedupedFt = deduplicateIncomingDocuments(rawFt);
      for (const ftDoc of dedupedFt) {
        const mapped = mapFintableDocToItem(ftDoc._firestoreDocId, ftDoc, siteNameMap);
        if (mapped) {
          allDocs.push(mapped);
          const bizKey = buildDocumentBusinessKey(ftDoc);
          if (bizKey) seenFtKeys.add(bizKey);
          seenFtKeys.add(
            `${mapped.docType}::${mapped.vendorNip || ''}::${mapped.docNumber.trim().toUpperCase()}`
          );
        }
      }
    }

    for (const d of delSnap.docs) {
      const mapped = mapWzToItem(d.id, d.data() as ReconciledDelivery, siteNameMap);
      const dedupKey = `${mapped.docType}::${mapped.vendorNip || ''}::${mapped.docNumber.trim().toUpperCase()}`;
      if (!seenFtKeys.has(dedupKey)) {
        allDocs.push(mapped);
      }
    }

    for (const d of expSnap.docs) {
      const exp = d.data() as SiteExpenseRecord;
      if (exp.source_type === 'PARAGON' || exp.linked_doc_type === 'PARAGON') {
        seenExpenseIds.add(d.id);
        allDocs.push(mapExpenseToItem(d.id, exp, siteNameMap));
      }
    }

    for (const d of invSnap.docs) {
      const mapped = mapInvoiceToItem(d.id, d.data() as KSeFMatchResult, siteNameMap);
      const dedupKey = `${mapped.docType}::${mapped.vendorNip || ''}::${mapped.docNumber.trim().toUpperCase()}`;
      if (!seenFtKeys.has(dedupKey)) {
        allDocs.push(mapped);
      }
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
      (doc) =>
        Boolean(doc.siteId && managedSet.has(doc.siteId)) &&
        !doc.managerSignature?.is_signed &&
        !(doc.collectionType === 'WZ' && doc.isBilled)
    );

    const recentlySigned = allDocs
      .filter(
        (doc) =>
          Boolean(doc.siteId && managedSet.has(doc.siteId)) &&
          Boolean(doc.managerSignature?.is_signed)
      )
      .slice(0, 30);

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
    const biuroConfirmDocs = allDocs.filter(
      (d) =>
        Boolean(d.biuroNeedsConfirmation) &&
        !d.managerSignature?.is_signed &&
        !(d.collectionType === 'WZ' && d.isBilled)
    );
    const biuroConfirmCount = biuroConfirmDocs.length;

    let staleIngestTasks: IngestTaskRecord[] = [];
    if (actor.isBiuroOrBoss) {
      const taskRes = await listIngestTasksWithStats({
        limit: 120,
        staleMinutes: 15,
        onlyEscalated: true,
      }).catch(() => ({ tasks: [] as IngestTaskRecord[] }));
      staleIngestTasks = taskRes.tasks;
    }
    const staleTasksCount = staleIngestTasks.length;

    // Kolejka rozliczeń budów (WZ ↔ FV) filtrowana ściśle per zalogowany użytkownik
    const settlementQueue: AcceptanceSettlementItem[] = [];
    if (srSnap) {
      for (const sDoc of srSnap.docs) {
        const rep = sDoc.data() as SettlementReportRecord;
        const stage = rep.obiegAkceptacji?.etap || 'DO_AKCEPTACJI_BIURA';
        if (stage === 'ZATWIERDZONE_PREZES') continue;

        const routing = rep.obiegAkceptacji?.routing;
        const isAssignedToMe = Boolean(routing?.assignedToUid && routing.assignedToUid === actor.uid);
        const visibleToBoss = Boolean(routing?.visibleToBoss && actor.isBossOrDirector);
        const legacyVisible = !routing && actor.isBossOrDirector && stage !== 'DO_AKCEPTACJI_BIURA';

        if (!isAssignedToMe && !visibleToBoss && !legacyVisible) continue;

        settlementQueue.push({
          id: sDoc.id,
          siteName: rep.meta?.siteName || 'Budowa',
          supplierName: rep.meta?.supplierName || 'Dostawca',
          monthKey: rep.meta?.monthKey || String(rep.createdAtIso || '').slice(0, 7),
          totalInvoiceNet: Number(rep.bilans?.sumaFakturNetto ?? 0),
          discountSavedNet: Number(rep.bilans?.zaoszczedzonyRabatNetto ?? 0),
          alertsCount: Number(rep.kategoryzacja?.liczbaProblemow ?? 0),
          stage,
          assignedToUid: routing?.assignedToUid ?? null,
          assignedToName: routing?.assignedToName ?? null,
          routedByName: routing?.routedByName ?? null,
          routedAtIso: routing?.routedAtIso ?? rep.updatedAtIso ?? rep.createdAtIso ?? null,
          note: routing?.note ?? null,
          isAssignedToMe,
        });
      }
      settlementQueue.sort((a, b) =>
        String(b.routedAtIso || '').localeCompare(String(a.routedAtIso || ''))
      );
    }
    const settlementPendingCount = settlementQueue.length;

    const badgeCount =
      (actor.managedSiteIds.length > 0
        ? managerPendingCount +
          (actor.isBiuroOrBoss ? openDisputesCount + biuroConfirmCount + staleTasksCount : 0)
        : actor.isBiuroOrBoss
        ? openDisputesCount + biuroConfirmCount + staleTasksCount
        : 0) + settlementPendingCount;

    if (countOnly) {
      return NextResponse.json(
        {
          success: true,
          badgeCount,
          managerPendingCount,
          openDisputesCount,
          biuroConfirmCount,
          staleTasksCount,
          settlementPendingCount,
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
      needsBiuroConfirmation: AcceptanceDocItem[];
      staleIngestTasks: IngestTaskRecord[];
      unassignedSitePendingCount: number;
    } | null = null;

    if (actor.isBiuroOrBoss && usersSnap) {
      const unsignedAll = allDocs.filter(
        (d) => !d.managerSignature?.is_signed && !(d.collectionType === 'WZ' && d.isBilled)
      );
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
        needsBiuroConfirmation: biuroConfirmDocs,
        staleIngestTasks,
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
          biuroConfirmCount,
          staleTasksCount,
          settlementPendingCount,
        },
        managerQueue,
        settlementQueue,
        recentlySigned,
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
      action?: 'SIGN' | 'DISPUTE' | 'REPLY_DISPUTE' | 'CONFIRM_BIURO';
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
      !['SIGN', 'DISPUTE', 'REPLY_DISPUTE', 'CONFIRM_BIURO'].includes(action) ||
      !collectionType ||
      !['WZ', 'PARAGON', 'INVOICE', 'RECOVERY_QUEUE', 'FINTABLE_DOC'].includes(collectionType) ||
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
        : collectionType === 'FINTABLE_DOC'
        ? 'fintable_documents'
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
    } else if (collectionType === 'FINTABLE_DOC') {
      const pola = docData.polaDodatkowe as { budowaId?: string | null } | undefined;
      siteId = typeof pola?.budowaId === 'string' ? pola.budowaId : null;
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

    if (action === 'CONFIRM_BIURO') {
      if (!actor.isBiuroOrBoss) {
        return NextResponse.json(
          { success: false, error: 'Tylko Biuro / Szef może potwierdzić wyliczenia.' },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      const existingPola = (docData.polaDodatkowe as Record<string, unknown> | undefined) || {};
      await docRef.set(
        {
          biuro_verified: {
            is_verified: true,
            verified_by: actor.fullName,
            verified_by_uid: actor.uid,
            verified_at: nowIso,
          },
          ...(collectionType === 'FINTABLE_DOC'
            ? {
                polaDodatkowe: {
                  ...existingPola,
                  biuroNeedsConfirmation: false,
                  needsSchemaBuilding: false,
                  aiProcessingStatus: 'READY',
                },
              }
            : {}),
          updated_at: nowIso,
        },
        { merge: true }
      );
      return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
    }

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

      if (collectionType === 'FINTABLE_DOC') {
        const existingObieg =
          (docData.obiegPodpisow as Record<string, unknown> | undefined) || {};
        updates.obiegPodpisow = {
          ...existingObieg,
          status: 'PODPISANY_RECZNIE',
          podpisal: actor.fullName,
          podpisanoIso: nowIso,
          powodStatusu: 'Podpisano przez Kierownika Budowy w Centrum Akceptacji.',
        };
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

      // Jeśli dokument wysłano wcześniej do kilku kierowników przez Messenger,
      // zamknij otwarte prośby u pozostałych kierowników i zdejmij Push z ich telefonów.
      try {
        const msgSnap = await adminDb
          .collection('os_messenger_messages')
          .where('context.documentId', '==', docId)
          .limit(50)
          .get();
        if (!msgSnap.empty) {
          const batch = adminDb.batch();
          let touched = 0;
          const otherManagerUids = new Set<string>();
          const cancelledMsgIds: string[] = [];
          const requesters = new Map<
            string,
            { name: string; role: string; siteName?: string; docNumber?: string; docType?: string }
          >();
          for (const mDoc of msgSnap.docs) {
            const mData = mDoc.data() as {
              kind?: string;
              category?: string;
              categories?: string[];
              readAtIso?: string | null;
              resolvedAtIso?: string;
              senderUid?: string;
              senderName?: string;
              senderRole?: string;
              recipientUid?: string;
              context?: {
                siteName?: string;
                documentNumber?: string;
                documentType?: string;
              };
            };
            const hasExtraQuestion =
              mData.kind === 'DOC_QUESTION' ||
              (Array.isArray(mData.categories) &&
                mData.categories.some((c) => c !== 'MISSING_SIGNATURE')) ||
              Boolean(mData.category && mData.category !== 'MISSING_SIGNATURE');
            if (
              (mData.kind === 'SIGN_REMINDER' || mData.kind === 'DOC_QUESTION') &&
              mData.senderUid &&
              mData.senderUid !== 'system'
            ) {
              requesters.set(mData.senderUid, {
                name: mData.senderName || 'Biuro',
                role: mData.senderRole || 'BIURO',
                siteName: mData.context?.siteName,
                docNumber: mData.context?.documentNumber,
                docType: mData.context?.documentType,
              });
            }
            // Zamykaj przy podpisie tylko czyste prośby o podpis; jeśli wiadomość zawiera też pytanie,
            // zostaw ją otwartą jako DO WYJAŚNIENIA dopóki ktoś nie odpowie!
            if (!hasExtraQuestion && (mData.kind === 'SIGN_REMINDER' || !mData.readAtIso)) {
              batch.set(
                mDoc.ref,
                {
                  readAtIso: mData.readAtIso || nowIso,
                  resolvedByUid: actor.uid,
                  resolvedByName: actor.fullName,
                  resolvedAction: 'SIGNED',
                  resolvedAtIso: nowIso,
                },
                { merge: true }
              );
              touched += 1;
              if (mData.recipientUid && mData.recipientUid !== actor.uid) {
                otherManagerUids.add(mData.recipientUid);
                cancelledMsgIds.push(mDoc.id);
              }
            }
          }
          const docMeta = (docData.dokument as Record<string, unknown> | undefined) || {};
          const fallbackDocNum = String(docMeta.numer || docId).trim();
          const fallbackDocType = String(docMeta.typ || collectionType || 'WZ').trim();
          const fallbackSite = String(
            (docData.polaDodatkowe as Record<string, unknown> | undefined)?.przypisanaBudowa || ''
          ).trim();
          for (const [reqUid, reqMeta] of requesters.entries()) {
            const sysId = `msg_sys_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
            const threadId = [actor.uid, reqUid].sort((a, b) => a.localeCompare(b)).join('__');
            const dNum = reqMeta.docNumber || fallbackDocNum;
            batch.set(adminDb.collection('os_messenger_messages').doc(sysId), {
              id: sysId,
              threadId,
              participantUids: Array.from(new Set([actor.uid, reqUid])),
              senderUid: actor.uid,
              senderName: actor.fullName,
              senderRole: 'KIEROWNIK',
              recipientUid: reqUid,
              recipientName: reqMeta.name,
              recipientRole: reqMeta.role,
              kind: 'SYSTEM_ACTION',
              category: 'MISSING_SIGNATURE',
              text: `✅ ${actor.fullName} podpisał(a) dokument ${dNum}.`,
              context: {
                documentId: docId,
                documentNumber: dNum,
                documentType: reqMeta.docType || fallbackDocType,
                ...(reqMeta.siteName || fallbackSite
                  ? { siteName: reqMeta.siteName || fallbackSite }
                  : {}),
              },
              readAtIso: reqUid === actor.uid ? nowIso : null,
              createdAtIso: nowIso,
            });
            touched += 1;
          }
          if (touched > 0) await batch.commit();

          if (otherManagerUids.size > 0) {
            await cancelMessengerPushForRecipients({
              recipientUids: Array.from(otherManagerUids),
              documentId: docId,
              messageIds: cancelledMsgIds,
              reason: 'SIGNED',
              resolvedByName: actor.fullName,
            });
          }
        }
      } catch (resolveErr) {
        console.warn('[acceptances SIGN] messenger auto-resolve warning:', resolveErr);
      }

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

      const disputeUpdates: Record<string, unknown> = {
        manager_dispute: nextDispute,
        updated_at: nowIso,
      };
      if (collectionType === 'FINTABLE_DOC') {
        const existingObieg =
          (docData.obiegPodpisow as Record<string, unknown> | undefined) || {};
        disputeUpdates.obiegPodpisow = {
          ...existingObieg,
          status: 'ZAKWESTIONOWANY',
          komentarz: trimmedComment,
          powodStatusu: `Zakwestionowano przez ${actor.fullName}: ${trimmedComment.slice(0, 120)}`,
        };
      }
      await docRef.set(disputeUpdates, { merge: true });

      try {
        const msgSnap = await adminDb
          .collection('os_messenger_messages')
          .where('context.documentId', '==', docId)
          .limit(50)
          .get();
        if (!msgSnap.empty) {
          const batch = adminDb.batch();
          let touched = 0;
          const otherManagerUids = new Set<string>();
          const cancelledMsgIds: string[] = [];
          const requesters = new Map<
            string,
            { name: string; role: string; siteName?: string; docNumber?: string; docType?: string }
          >();
          for (const mDoc of msgSnap.docs) {
            const mData = mDoc.data() as {
              kind?: string;
              readAtIso?: string | null;
              senderUid?: string;
              senderName?: string;
              senderRole?: string;
              recipientUid?: string;
              context?: {
                siteName?: string;
                documentNumber?: string;
                documentType?: string;
              };
            };
            if (
              (mData.kind === 'SIGN_REMINDER' || mData.kind === 'DOC_QUESTION') &&
              mData.senderUid &&
              mData.senderUid !== 'system'
            ) {
              requesters.set(mData.senderUid, {
                name: mData.senderName || 'Biuro',
                role: mData.senderRole || 'BIURO',
                siteName: mData.context?.siteName,
                docNumber: mData.context?.documentNumber,
                docType: mData.context?.documentType,
              });
            }
            if (mData.kind === 'SIGN_REMINDER' || mData.kind === 'DOC_QUESTION' || !mData.readAtIso) {
              batch.set(
                mDoc.ref,
                {
                  readAtIso: mData.readAtIso || nowIso,
                  resolvedByUid: actor.uid,
                  resolvedByName: actor.fullName,
                  resolvedAction: 'DISPUTED',
                  resolvedAtIso: nowIso,
                },
                { merge: true }
              );
              touched += 1;
              if (mData.recipientUid && mData.recipientUid !== actor.uid) {
                otherManagerUids.add(mData.recipientUid);
                cancelledMsgIds.push(mDoc.id);
              }
            }
          }
          const docMeta = (docData.dokument as Record<string, unknown> | undefined) || {};
          const fallbackDocNum = String(docMeta.numer || docId).trim();
          const fallbackDocType = String(docMeta.typ || collectionType || 'WZ').trim();
          const fallbackSite = String(
            (docData.polaDodatkowe as Record<string, unknown> | undefined)?.przypisanaBudowa || ''
          ).trim();
          for (const [reqUid, reqMeta] of requesters.entries()) {
            const sysId = `msg_sys_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
            const threadId = [actor.uid, reqUid].sort((a, b) => a.localeCompare(b)).join('__');
            const dNum = reqMeta.docNumber || fallbackDocNum;
            batch.set(adminDb.collection('os_messenger_messages').doc(sysId), {
              id: sysId,
              threadId,
              participantUids: Array.from(new Set([actor.uid, reqUid])),
              senderUid: actor.uid,
              senderName: actor.fullName,
              senderRole: 'KIEROWNIK',
              recipientUid: reqUid,
              recipientName: reqMeta.name,
              recipientRole: reqMeta.role,
              kind: 'SYSTEM_ACTION',
              category: 'QTY_ITEMS_CHECK',
              text: `⚠️ ${actor.fullName} zgłosił(a) uwagę / odrzucił(a) dokument ${dNum}: ${trimmedComment}`,
              context: {
                documentId: docId,
                documentNumber: dNum,
                documentType: reqMeta.docType || fallbackDocType,
                ...(reqMeta.siteName || fallbackSite
                  ? { siteName: reqMeta.siteName || fallbackSite }
                  : {}),
              },
              readAtIso: reqUid === actor.uid ? nowIso : null,
              createdAtIso: nowIso,
            });
            touched += 1;
          }
          if (touched > 0) await batch.commit();

          if (otherManagerUids.size > 0) {
            await cancelMessengerPushForRecipients({
              recipientUids: Array.from(otherManagerUids),
              documentId: docId,
              messageIds: cancelledMsgIds,
              reason: 'DISPUTED',
              resolvedByName: actor.fullName,
            });
          }
        }
      } catch (resolveErr) {
        console.warn('[acceptances DISPUTE] messenger auto-resolve warning:', resolveErr);
      }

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

    // Most Centrum Akceptacji → Messenger + Push FCM:
    // gdy Biuro odpowiada kierownikowi (lub zamyka uwagę), wyślij wpis do Messengera i Push na telefon.
    try {
      let targetUid = existingDispute?.opened_by_uid || '';
      let targetName = existingDispute?.opened_by || 'Kierownik Budowy';
      if (actor.isBiuroOrBoss && !targetUid && siteId) {
        const mgrSnap = await adminDb
          .collection('users')
          .where('managedSiteIds', 'array-contains', siteId)
          .limit(1)
          .get()
          .catch(() => null);
        if (mgrSnap && !mgrSnap.empty) {
          const m = mgrSnap.docs[0].data() as Record<string, unknown>;
          targetUid = mgrSnap.docs[0].id;
          const fn = typeof m.firstName === 'string' ? m.firstName.trim() : '';
          const ln = typeof m.lastName === 'string' ? m.lastName.trim() : '';
          targetName = [fn, ln].filter(Boolean).join(' ').trim() || String(m.email || 'Kierownik Budowy');
        }
      }

      const docMeta = (docData.dokument as Record<string, unknown> | undefined) || {};
      const docNum =
        String(
          docMeta.numer ||
            (docData.metadata as { source_wz_id?: string } | undefined)?.source_wz_id ||
            docData.invoice_number ||
            docData.linked_doc_no ||
            docId
        ).trim();
      const docTypeLabel = String(docMeta.typ || collectionType || 'WZ').trim();
      const siteName = String(
        (docData.polaDodatkowe as Record<string, unknown> | undefined)?.przypisanaBudowa ||
          (docData.parties as { target_site?: string } | undefined)?.target_site ||
          docData.target_site ||
          docData.siteName ||
          ''
      ).trim();

      if (actor.isBiuroOrBoss && targetUid) {
        const replyMsgId = `msg_rep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const threadId = [actor.uid, targetUid].sort((a, b) => a.localeCompare(b)).join('__');
        const replyText = trimmedComment || 'Biuro zamknęło zgłoszoną uwagę do dokumentu.';
        const kind = closeCase ? 'SYSTEM_ACTION' : 'DOC_QUESTION';

        await adminDb.collection('os_messenger_messages').doc(replyMsgId).set({
          id: replyMsgId,
          threadId,
          participantUids: Array.from(new Set([actor.uid, targetUid])),
          senderUid: actor.uid,
          senderName: actor.fullName,
          senderRole: 'BIURO',
          recipientUid: targetUid,
          recipientName: targetName,
          recipientRole: 'KIEROWNIK',
          kind,
          category: 'QTY_ITEMS_CHECK',
          text: replyText,
          context: {
            documentId: docId,
            documentNumber: docNum,
            documentType: docTypeLabel,
            ...(siteName ? { siteName } : {}),
          },
          readAtIso: targetUid === actor.uid ? nowIso : null,
          createdAtIso: nowIso,
        });

        // Push FCM na telefon kierownika (fail-soft)
        const targetUserSnap = await adminDb.collection('users').doc(targetUid).get().catch(() => null);
        const rawTokens = (targetUserSnap?.data() as { fcmTokens?: unknown } | undefined)?.fcmTokens;
        const tokens = Array.isArray(rawTokens)
          ? Array.from(
              new Set(
                rawTokens
                  .map((t) =>
                    typeof t === 'string'
                      ? t.trim()
                      : t && typeof t === 'object' && typeof (t as { token?: unknown }).token === 'string'
                        ? (t as { token: string }).token.trim()
                        : ''
                  )
                  .filter((t) => t.length >= 20)
              )
            )
          : [];
        if (tokens.length > 0 && targetUid !== actor.uid) {
          await adminMessaging
            .sendEachForMulticast({
              tokens,
              notification: {
                title: `${actor.fullName} · Odpowiedź (${docNum})`,
                body: replyText.slice(0, 180),
              },
              data: {
                type: 'OS_MESSENGER',
                threadId,
                messageId: replyMsgId,
                kind,
                category: 'QTY_ITEMS_CHECK',
                senderName: actor.fullName,
                title: `${actor.fullName} · Odpowiedź (${docNum})`,
                body: replyText.slice(0, 180),
                documentId: docId,
                documentNumber: docNum,
                ...(siteName ? { siteName } : {}),
              },
            })
            .catch(() => {});
        }
      }

      if (closeCase) {
        const openSnap = await adminDb
          .collection('os_messenger_messages')
          .where('context.documentId', '==', docId)
          .limit(50)
          .get()
          .catch(() => null);
        if (openSnap && !openSnap.empty) {
          const batch = adminDb.batch();
          let touched = 0;
          for (const mDoc of openSnap.docs) {
            const mData = mDoc.data() as { resolvedAtIso?: string; kind?: string };
            if (!mData.resolvedAtIso && (mData.kind === 'DOC_QUESTION' || mData.kind === 'SYSTEM_ACTION')) {
              batch.set(
                mDoc.ref,
                {
                  resolvedAtIso: nowIso,
                  resolvedByUid: actor.uid,
                  resolvedByName: actor.fullName,
                  resolvedAction: 'REPLIED',
                },
                { merge: true }
              );
              touched += 1;
            }
          }
          if (touched > 0) await batch.commit();
        }
      }
    } catch (bridgeErr) {
      console.warn('[acceptances REPLY_DISPUTE] messenger bridge warning:', bridgeErr);
    }

    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[API /api/biuro/acceptances POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zapisać decyzji.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
