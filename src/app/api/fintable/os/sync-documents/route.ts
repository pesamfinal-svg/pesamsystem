// src/app/api/fintable/os/sync-documents/route.ts
//
// Mostek JSON między Firestore (dokumenty z FinTable + WZ z aplikacji kierowców `pesamplac`
// w `documentAudits` i `reconciled_deliveries`) a QDŁATY OS.
// - GET: zwraca zunifikowane `IncomingDocumentRecord[]` oraz zapisane `SettlementSchema[]`.
// - POST: zapisuje dokument JSON, zapisuje schemat rozliczenia dostawcy (`settlement_schemas`)
//   lub zatwierdza rozliczenie budowy (oznaczając WZ jako ROZLICZONA i emitując sygnał do
//   `mobile_photo_purge_signals`, aby telefony Android `pesamplac` skasowały ciężkie zdjęcia HD,
//   przy jednoczesnym zachowaniu lekkich miniaturek ~200 KB i pełnej historii WZ na serwerze).

import { NextResponse } from 'next/server';
import { adminDb, adminStorage } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  buildDocumentBusinessKey,
  deduplicateIncomingDocuments,
  hasSameDocumentContent,
} from '@/lib/fintable/documentDeduplication';
import { normalizeNip } from '@/lib/fintable/mathEngine';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import {
  appendSiteKnowledgeBlockInFirestore,
  refreshSiteDossierInFirestore,
} from '@/lib/fintable/server/siteDossierServer';
import {
  notifyAccountantsDuplicateViaMessenger,
  notifyAccountantsNewDraftTemplateViaMessenger,
  notifyAccountantsSiteAliasViaMessenger,
  notifySiteManagersViaMessenger,
  resolveDuplicateAlertsViaMessenger,
  resolveSiteAliasAlertsViaMessenger,
} from '@/lib/fintable/server/messengerNotify';
import {
  UNREADABLE_DOCUMENT_DATE_LABEL,
  resolveDocumentMonthKey,
} from '@/lib/shared/date-utils';
import type {
  IncomingDocumentRecord,
  SettlementSchema,
} from '@/lib/fintable/types';
import type { ReconciledDelivery } from '@/types/shared/reconciledDelivery.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function sanitizeId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

function mapDriverAuditToIncomingRecord(
  docId: string,
  data: Record<string, unknown>,
  siteNameMap: Map<string, string>
): IncomingDocumentRecord {
  const siteId = typeof data.siteId === 'string' ? data.siteId : '';
  const siteName =
    (siteId && siteNameMap.get(siteId)) ||
    (typeof data.siteName === 'string' ? data.siteName : '') ||
    'Nieprzypisana';
  const rawItems = Array.isArray(data.items) ? (data.items as Array<Record<string, unknown>>) : [];
  const docNum = String(data.documentNumber || docId);
  const issueDate = String(data.eventDate || data.created_at_iso || '').slice(0, 10);
  const sf = data.source_file as { storage_path?: string; file_name?: string; mime_type?: string } | null | undefined;
  const docType = data.documentType === 'WZ' ? 'WZ' : 'FAKTURA_VAT';

  return {
    meta: {
      documentId: `audit_${docId}`,
      processedAtIso: String(data.created_at_iso || new Date().toISOString()),
      templateId: String(data.templateId || 'plac_driver_upload'),
      templateName: 'WZ z aplikacji kierowców (PESAM PLAC)',
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FAST_PATH',
      modelStrategy: 'plac-driver-bridge',
      matcherDiagnostics: {
        nipMatched: Boolean(data.contractorNip),
        matchedNip: typeof data.contractorNip === 'string' ? data.contractorNip : null,
        supplierSource: data.contractorNip ? 'NIP_EXACT' : 'NAME_FALLBACK',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: true,
      },
      originalFileName: sf?.file_name || docNum,
      originalMimeType: sf?.mime_type || 'image/jpeg',
    },
    dostawca: {
      nazwa: String(data.contractorName || 'Nieznany dostawca'),
      nip: normalizeNip(String(data.contractorNip || '')) || 'BRAK',
    },
    nabywca: {
      nazwa: 'PESAM',
      nip: '',
    },
    dokument: {
      typ: docType,
      numer: docNum,
      dataWystawienia: issueDate,
      waluta: String(data.currency || 'PLN'),
    },
    tabelaPozycji: rawItems.map((it, idx) => ({
      lp: Number(it.lp || idx + 1),
      zWydruku: {
        'Nazwa towaru': String(it.raw_name || it.name || `Pozycja #${idx + 1}`),
        'Ilość': Number(it.quantity ?? 0),
        'jm.': String(it.raw_unit || it.unit || 'szt.'),
        'Cena sprzed. netto': it.unit_price_net != null ? Number(it.unit_price_net) : null,
        'Wartość w cenach sprzed. netto': it.total_net != null ? Number(it.total_net) : null,
      },
      wirtualneWyliczone: {},
    })),
    podsumowanie: {
      razemNetto: data.totalNet != null ? Number(data.totalNet) : null,
      razemVat: data.totalVat != null ? Number(data.totalVat) : null,
      razemBrutto: data.totalGross != null ? Number(data.totalGross) : null,
      koszykiVat: [],
    },
    audytMatematyczny: {
      status: data.mathVerified ? 'SPÓJNY_MATEMATYCZNIE' : 'BŁĄD_DO_WERYFIKACJI',
      zdaneTesty: data.mathVerified ? 1 : 0,
      wszystkieTesty: 1,
      uzyteSkille: [],
      podsumowanie: String(data.mathSummary || 'Zaimportowano z PESAM PLAC'),
    },
    polaDodatkowe: {
      przypisanaBudowa: siteName,
      ...(siteId ? { budowaId: siteId } : {}),
      sourceAuditId: docId,
      zrodloTerenowe: 'DRIVER_APP',
      ...(sf?.storage_path ? { storagePath: sf.storage_path } : {}),
      ...(data.driverName ? { kierowca: String(data.driverName) } : {}),
    },
  };
}

function mapLegacyDeliveryToIncomingRecord(
  docId: string,
  del: ReconciledDelivery,
  siteNameMap: Map<string, string>
): IncomingDocumentRecord {
  const siteId = del.parties?.target_site_id || '';
  const siteName =
    (siteId && siteNameMap.get(siteId)) || del.parties?.target_site || 'Nieprzypisana';
  const docNum = del.metadata?.source_wz_id || docId;
  const issueDate = String(del.metadata?.document_date || del.metadata?.created_at || '').slice(0, 10);
  const sf = del.metadata?.source_file;
  const isBilled = del.financial_summary?.billing_status === 'FULLY_BILLED';

  return {
    meta: {
      documentId: `del_${docId}`,
      processedAtIso: del.metadata?.created_at || new Date().toISOString(),
      templateId: 'legacy_reconciled_delivery',
      templateName: 'WZ z systemu PESAM (reconciled_deliveries)',
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FAST_PATH',
      modelStrategy: 'pesam-delivery-bridge',
      matcherDiagnostics: {
        nipMatched: Boolean(del.parties?.vendor?.nip),
        matchedNip: del.parties?.vendor?.nip || null,
        supplierSource: del.parties?.vendor?.nip ? 'NIP_EXACT' : 'NAME_FALLBACK',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: true,
      },
      originalFileName: sf?.file_name || docNum,
      originalMimeType: sf?.mime_type || 'image/jpeg',
    },
    dostawca: {
      nazwa: del.parties?.vendor?.name || 'Dostawca',
      nip: normalizeNip(del.parties?.vendor?.nip || '') || 'BRAK',
    },
    nabywca: {
      nazwa: del.parties?.buyer?.name || 'PESAM',
      nip: normalizeNip(del.parties?.buyer?.nip || '') || '',
    },
    dokument: {
      typ: 'WZ',
      numer: docNum,
      dataWystawienia: issueDate,
      waluta: 'PLN',
    },
    tabelaPozycji: (del.items || []).map((it, idx) => ({
      lp: it.lp || idx + 1,
      zWydruku: {
        'Nazwa towaru': it.raw?.name || it.normalized?.standard_name || `Pozycja #${idx + 1}`,
        'Ilość': Number(it.raw?.quantity ?? 0),
        'jm.': it.raw?.unit || 'szt.',
        'Cena sprzed. netto': it.raw?.unit_price_net ?? null,
        'Wartość w cenach sprzed. netto': it.raw?.total_net ?? null,
      },
      wirtualneWyliczone: {},
    })),
    podsumowanie: {
      razemNetto: Number(del.financial_summary?.total_net_wz ?? 0),
      razemVat: Number(del.financial_summary?.total_vat_wz ?? 0),
      razemBrutto: Number(del.financial_summary?.total_gross_wz ?? 0),
      koszykiVat: [],
    },
    audytMatematyczny: {
      status: 'SPÓJNY_MATEMATYCZNIE',
      zdaneTesty: 1,
      wszystkieTesty: 1,
      uzyteSkille: [],
      podsumowanie: 'Zaimportowano z kolejki dostaw WZ',
    },
    ...(isBilled
      ? {
          stanRozliczenia: {
            status: 'ROZLICZONA' as const,
            powiazaneDokumenty: del.financial_summary?.ksef_matched_invoice_no
              ? [del.financial_summary.ksef_matched_invoice_no]
              : [],
            powiazaneDokumentyIds: [],
          },
        }
      : {}),
    polaDodatkowe: {
      przypisanaBudowa: siteName,
      ...(siteId ? { budowaId: siteId } : {}),
      sourceDeliveryId: docId,
      zrodloTerenowe: 'RECONCILED_DELIVERY',
      ...(sf?.storage_path ? { storagePath: sf.storage_path } : {}),
    },
  };
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const [sitesSnap, ftDocsSnap, auditsSnap, delSnap, schemasSnap, contextDocsSnap] = await Promise.all([
      adminDb.collection('sites').limit(200).get().catch(() => null),
      adminDb.collection('fintable_documents').limit(400).get().catch(() => null),
      adminDb.collection('documentAudits').limit(300).get().catch(() => null),
      adminDb.collection('reconciled_deliveries').limit(300).get().catch(() => null),
      adminDb.collection('settlement_schemas').limit(200).get().catch(() => null),
      adminDb.collection('fintable_context_documents').limit(150).get().catch(() => null),
    ]);

    const siteNameMap = new Map<string, string>();
    const sitesList: Array<{ id: string; name: string; aliases: string[] }> = [];
    if (sitesSnap) {
      for (const s of sitesSnap.docs) {
        const d = s.data() as { name?: string; aliases?: string[] };
        if (d.name) {
          siteNameMap.set(s.id, d.name);
          sitesList.push({
            id: s.id,
            name: d.name,
            aliases: Array.isArray(d.aliases) ? d.aliases.map(String) : [],
          });
        }
      }
    }

    const byId = new Map<string, IncomingDocumentRecord>();
    const seenDocKey = new Set<string>();

    // 1. Primary FinTable synced JSON documents (deduplicated non-destructively on read)
    const rawFtDocs: IncomingDocumentRecord[] = [];
    if (ftDocsSnap) {
      for (const d of ftDocsSnap.docs) {
        const rec = d.data() as IncomingDocumentRecord;
        if (!rec?.meta?.documentId || !rec?.dokument?.numer) continue;
        rawFtDocs.push(rec);
      }
    }
    const dedupedFtDocs = deduplicateIncomingDocuments(rawFtDocs);
    for (const rec of dedupedFtDocs) {
      byId.set(rec.meta.documentId, rec);
      const docKey = buildDocumentBusinessKey(rec);
      if (docKey) seenDocKey.add(docKey);
    }

    // 2. Driver-app uploaded WZ / invoices from documentAudits
    if (auditsSnap) {
      for (const d of auditsSnap.docs) {
        const raw = d.data() as Record<string, unknown>;
        if (!raw.documentNumber) continue;
        const mapped = mapDriverAuditToIncomingRecord(d.id, raw, siteNameMap);
        const dedupKey = buildDocumentBusinessKey(mapped);
        if (!byId.has(mapped.meta.documentId) && (!dedupKey || !seenDocKey.has(dedupKey))) {
          byId.set(mapped.meta.documentId, mapped);
          if (dedupKey) seenDocKey.add(dedupKey);
        }
      }
    }

    // 3. Legacy WZ deliveries from reconciled_deliveries
    if (delSnap) {
      for (const d of delSnap.docs) {
        const mapped = mapLegacyDeliveryToIncomingRecord(
          d.id,
          d.data() as ReconciledDelivery,
          siteNameMap
        );
        const dedupKey = buildDocumentBusinessKey(mapped);
        if (!byId.has(mapped.meta.documentId) && (!dedupKey || !seenDocKey.has(dedupKey))) {
          byId.set(mapped.meta.documentId, mapped);
          if (dedupKey) seenDocKey.add(dedupKey);
        }
      }
    }

    const settlementSchemas: SettlementSchema[] = [];
    if (schemasSnap) {
      for (const s of schemasSnap.docs) {
        settlementSchemas.push(s.data() as SettlementSchema);
      }
    }

    const documents = Array.from(byId.values()).sort((a, b) =>
      (b.meta?.processedAtIso || b.dokument.dataWystawienia || '').localeCompare(
        a.meta?.processedAtIso || a.dokument.dataWystawienia || ''
      )
    );

    const contextDocuments = contextDocsSnap
      ? contextDocsSnap.docs.map((d) => d.data())
      : [];

    return NextResponse.json(
      {
        success: true,
        documents,
        settlementSchemas,
        sites: sitesList,
        contextDocuments,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/sync-documents GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zsynchronizować dokumentów JSON z Firestore.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      action?:
        | 'UPSERT_DOCUMENT'
        | 'DELETE_DOCUMENT'
        | 'DELETE_DOCUMENTS_BULK'
        | 'UPSERT_SCHEMA'
        | 'DELETE_SCHEMA'
        | 'CLEAR_ALL_SCHEMAS'
        | 'APPROVE_SETTLEMENT'
        | 'ROLLBACK_SETTLEMENT'
        | 'REASSIGN_DOCUMENT_SITE'
        | 'NOTIFY_DRAFT_TEMPLATE'
        | 'NOTIFY_SITE_ALIAS_PROPOSAL'
        | 'RESOLVE_SITE_ALIAS_PROPOSAL'
        | 'RESOLVE_DUPLICATE_ALERT'
        | 'UPLOAD_ORIGINAL_SCAN'
        | 'REQUEST_SITE_MANAGER_SIGNATURE';
      proposalKey?: string;
      decision?: 'ADD_ALIAS' | 'DISMISS';
      proposedAlias?: string;
      aiSuggestedSiteId?: string;
      aiSuggestedSiteName?: string;
      supplierName?: string;
      documentNumber?: string;
      documentType?: string;
      reportId?: string;
      resetSchemaToo?: boolean;
      document?: IncomingDocumentRecord;
      documentId?: string;
      documentIds?: string[];
      targetCollection?: 'fintable_documents' | 'fintable_context_documents';
      targetRecipientUids?: string[];
      customNote?: string;
      kind?: 'SIGN_REMINDER' | 'DOC_QUESTION' | 'TEXT';
      category?:
        | 'MISSING_SIGNATURE'
        | 'MISSING_SCAN'
        | 'QTY_ITEMS_CHECK'
        | 'PRICE_DISCOUNT_CHECK'
        | 'SITE_ASSIGNMENT'
        | 'GENERAL_NOTE';
      originalFileBase64?: string;
      originalFileMimeType?: string;
      originalFileName?: string;
      schema?: SettlementSchema;
      schemaId?: string;
      allowUpdateExisting?: boolean;
      notifyAccountantsOnDuplicate?: boolean;
      sourceChannel?: string;
      existingDocumentId?: string;
      targetSiteId?: string;
      targetSiteName?: string;
      addAliasText?: string;
      templateInfo?: {
        templateId: string;
        templateName: string;
        documentType: string;
        supplierName: string;
        schemaVersion: number;
        documentId?: string;
        documentNumber?: string;
        reason?: string;
      };
      settledDocuments?: IncomingDocumentRecord[];
      settlementReport?: Record<string, unknown>;
    };

    const deleteSingleDocumentById = async (rawId: string): Promise<boolean> => {
      const id = String(rawId || '').trim();
      if (!id || id.includes('/') || id.includes('..')) return false;
      const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
      const tryDeleteStorage = async (storagePath: unknown) => {
        if (
          typeof storagePath === 'string' &&
          storagePath.startsWith('biuro_originals/') &&
          !storagePath.includes('..')
        ) {
          await adminStorage
            .bucket(bucketName)
            .file(storagePath)
            .delete({ ignoreNotFound: true })
            .catch(() => {});
        }
      };

      if (id.startsWith('del_')) {
        const legacyId = id.slice(4);
        const snap = await adminDb.collection('reconciled_deliveries').doc(legacyId).get().catch(() => null);
        if (snap?.exists) {
          const data = snap.data() as { metadata?: { source_file?: { storage_path?: string } } };
          await tryDeleteStorage(data?.metadata?.source_file?.storage_path);
        }
        await adminDb.collection('reconciled_deliveries').doc(legacyId).delete().catch(() => {});
        return true;
      }

      if (id.startsWith('audit_')) {
        const auditId = id.slice(6);
        const snap = await adminDb.collection('documentAudits').doc(auditId).get().catch(() => null);
        if (snap?.exists) {
          const data = snap.data() as Record<string, unknown>;
          const sf = data.source_file as { storage_path?: string } | undefined;
          await tryDeleteStorage(sf?.storage_path);
          if (typeof data.fintableDocId === 'string' && data.fintableDocId) {
            await adminDb.collection('fintable_documents').doc(data.fintableDocId).delete().catch(() => {});
          }
        }
        await adminDb.collection('documentAudits').doc(auditId).delete().catch(() => {});
        return true;
      }

      const safeId = sanitizeId(id);
      const snap = await adminDb.collection('fintable_documents').doc(safeId).get().catch(() => null);
      if (snap?.exists) {
        const data = snap.data() as Record<string, unknown>;
        const pola = data.polaDodatkowe as
          | { sourceAuditId?: string; sourceDeliveryId?: string; storagePath?: string }
          | undefined;
        await tryDeleteStorage(pola?.storagePath);
        if (typeof pola?.sourceAuditId === 'string' && pola.sourceAuditId) {
          await adminDb.collection('documentAudits').doc(pola.sourceAuditId).delete().catch(() => {});
        }
        if (typeof pola?.sourceDeliveryId === 'string' && pola.sourceDeliveryId) {
          await adminDb
            .collection('reconciled_deliveries')
            .doc(pola.sourceDeliveryId)
            .delete()
            .catch(() => {});
        }
      }
      await adminDb.collection('fintable_documents').doc(safeId).delete().catch(() => {});
      return true;
    };

    if (body.action === 'DELETE_DOCUMENT' && body.documentId) {
      await deleteSingleDocumentById(body.documentId);
      return NextResponse.json({ success: true, deletedCount: 1 }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'DELETE_DOCUMENTS_BULK' && Array.isArray(body.documentIds)) {
      let deletedCount = 0;
      for (const id of body.documentIds.slice(0, 300)) {
        if (await deleteSingleDocumentById(id)) deletedCount++;
      }
      return NextResponse.json({ success: true, deletedCount }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'UPLOAD_ORIGINAL_SCAN' && body.documentId && body.originalFileBase64) {
      const safeId = sanitizeId(body.documentId);
      const rawBase64 = String(body.originalFileBase64).trim();
      const commaIdx = rawBase64.indexOf(',');
      const pureBase64 = commaIdx >= 0 ? rawBase64.slice(commaIdx + 1) : rawBase64;
      const mimeMatch =
        commaIdx >= 0 ? /^data:([^;]+);base64,/i.exec(rawBase64.slice(0, commaIdx + 1)) : null;
      const mimeType = String(body.originalFileMimeType || mimeMatch?.[1] || 'image/jpeg').trim();
      const ext = mimeType.includes('pdf')
        ? 'pdf'
        : mimeType.includes('png')
          ? 'png'
          : mimeType.includes('webp')
            ? 'webp'
            : 'jpg';
      const storagePath = `biuro_originals/${safeId}.${ext}`;
      const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
      const buffer = Buffer.from(pureBase64, 'base64');
      if (buffer.length > 0 && buffer.length <= 20 * 1024 * 1024) {
        await adminStorage.bucket(bucketName).file(storagePath).save(buffer, {
          contentType: mimeType,
          metadata: {
            originalFileName: String(body.originalFileName || `${safeId}.${ext}`).slice(0, 180),
          },
        });
        const isContextDoc =
          body.targetCollection === 'fintable_context_documents' || safeId.startsWith('ctx_');
        if (isContextDoc) {
          await adminDb
            .collection('fintable_context_documents')
            .doc(safeId)
            .set(
              {
                meta: {
                  storagePath,
                  originalMimeType: mimeType,
                  ...(body.originalFileName
                    ? { originalFileName: String(body.originalFileName).slice(0, 180) }
                    : {}),
                },
              },
              { merge: true }
            );
        } else {
          await adminDb
            .collection('fintable_documents')
            .doc(safeId)
            .set(
              {
                polaDodatkowe: {
                  storagePath,
                },
                meta: {
                  originalMimeType: mimeType,
                  ...(body.originalFileName
                    ? { originalFileName: String(body.originalFileName).slice(0, 180) }
                    : {}),
                },
              },
              { merge: true }
            );
        }
        return NextResponse.json(
          { success: true, storagePath, sizeBytes: buffer.length },
          { headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { success: false, error: 'Nieprawidłowy lub zbyt duży plik skanu (max 20 MB).' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === 'REQUEST_SITE_MANAGER_SIGNATURE' && body.documentId) {
      const safeId = sanitizeId(body.documentId);
      const snap = await adminDb.collection('fintable_documents').doc(safeId).get().catch(() => null);
      if (!snap?.exists) {
        return NextResponse.json(
          { success: false, error: 'Nie znaleziono dokumentu.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      const docData = snap.data() as IncomingDocumentRecord;
      const docSite = extractSiteLabel(docData);
      const docSiteId =
        typeof docData.polaDodatkowe?.budowaId === 'string'
          ? docData.polaDodatkowe.budowaId
          : null;
      const notifyRes = await notifySiteManagersViaMessenger({
        siteId: docSiteId,
        siteName: docSite,
        documentId: safeId,
        documentNumber: docData.dokument?.numer || safeId,
        documentType: docData.dokument?.typ || 'WZ',
        supplierName: docData.dostawca?.nazwa || undefined,
        senderUid: auth.actor.uid || 'biuro',
        senderName: auth.actor.name || auth.actor.email || 'Biuro',
        senderRole: auth.actor.role || 'Biuro',
        targetRecipientUids: body.targetRecipientUids,
        customNote: body.customNote,
        kind: body.kind,
        category: body.category,
        includeSelf: true,
      });
      return NextResponse.json(
        { success: true, ...notifyRes, siteName: docSite },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === 'RESOLVE_DUPLICATE_ALERT' && body.existingDocumentId) {
      const safeDupId = sanitizeId(body.existingDocumentId);
      const { deletedCount } = await resolveDuplicateAlertsViaMessenger(safeDupId);
      return NextResponse.json({ success: true, deletedCount }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'UPSERT_DOCUMENT' && body.document?.meta?.documentId) {
      const safeId = sanitizeId(body.document.meta.documentId);
      const docRef = adminDb.collection('fintable_documents').doc(safeId);
      const existingSnap = await docRef.get().catch(() => null);
      const isNewDocument = !existingSnap?.exists;
      const incomingKey = buildDocumentBusinessKey(body.document);

      // Block creating a duplicate document with the same (type, seller NIP/name, number)
      if (isNewDocument && incomingKey && body.document.dokument?.numer) {
        const dupSnap = await adminDb
          .collection('fintable_documents')
          .where('dokument.numer', '==', body.document.dokument.numer)
          .limit(10)
          .get()
          .catch(() => null);
        if (dupSnap) {
          const existingDup = dupSnap.docs.find((d) => {
            const existingRec = d.data() as IncomingDocumentRecord;
            return buildDocumentBusinessKey(existingRec) === incomingKey;
          });
          if (existingDup) {
            const dupData = existingDup.data() as IncomingDocumentRecord;
            const existingDocId = dupData.meta?.documentId || existingDup.id;
            const uploaderRole = String(auth.actor?.role || '').toUpperCase();
            const isAccountantActor = /ADMIN|BIURO|KSIEG|KSIĘG|SZEF/.test(uploaderRole);
            if (!isAccountantActor || body.notifyAccountantsOnDuplicate) {
              await notifyAccountantsDuplicateViaMessenger({
                existingDocumentId: existingDocId,
                documentNumber: body.document.dokument?.numer || dupData.dokument?.numer || existingDocId,
                documentType: body.document.dokument?.typ || dupData.dokument?.typ || 'WZ',
                supplierName: body.document.dostawca?.nazwa || dupData.dostawca?.nazwa || 'Dostawca',
                siteName:
                  String(
                    body.document.polaDodatkowe?.przypisanaBudowa ||
                      dupData.polaDodatkowe?.przypisanaBudowa ||
                      ''
                  ).trim() || undefined,
                totalGross: body.document.podsumowanie?.razemBrutto ?? null,
                senderUid: auth.actor?.uid || undefined,
                senderName: auth.actor?.name || auth.actor?.email || 'Kierownik',
                senderRole: uploaderRole || 'KIEROWNIK',
                sourceChannel: body.sourceChannel || 'WWW',
              }).catch(() => {});
            }
            return NextResponse.json(
              {
                success: false,
                duplicate: true,
                existingDocumentId: existingDocId,
                existingSummary: {
                  documentId: existingDocId,
                  numer: dupData.dokument?.numer || '',
                  typ: dupData.dokument?.typ || '',
                  dataWystawienia: dupData.dokument?.dataWystawienia || '',
                  dostawca: dupData.dostawca?.nazwa || '',
                  budowa: dupData.polaDodatkowe?.przypisanaBudowa || 'Nieprzypisana',
                  razemNetto: dupData.podsumowanie?.razemNetto ?? null,
                  razemBrutto: dupData.podsumowanie?.razemBrutto ?? null,
                  statusPodpisu: dupData.obiegPodpisow?.status || 'OCZEKUJE_NA_PODPIS',
                  savedAtIso: dupData.meta?.originalSavedAtIso || dupData.meta?.processedAtIso || '',
                },
                error: 'Dokument o tym numerze i NIP dostawcy już istnieje w bazie.',
              },
              { status: 409, headers: NO_STORE_HEADERS }
            );
          }
        }
      }

      const hasPhysicalSignature =
        body.document.polaDodatkowe?.podpisFizycznyNaSkanie === true ||
        body.document.obiegPodpisow?.status === 'PODPISANY_AUTOMATYCZNIE' ||
        body.document.obiegPodpisow?.status === 'PODPISANY_RECZNIE';

      const docTs = new Date().toISOString();
      const uploaderName = auth.actor.name || auth.actor.email || 'Biuro';
      const docPayload: Record<string, unknown> = { ...body.document };

      // Strict signature guard on updating an existing document: never keep old signature on modified content
      if (!isNewDocument && existingSnap?.exists && body.document.polaDodatkowe?.podpisFizycznyNaSkanie !== true) {
        const existingRec = existingSnap.data() as IncomingDocumentRecord;
        const wasSigned =
          existingRec.obiegPodpisow?.status === 'PODPISANY_RECZNIE' ||
          existingRec.obiegPodpisow?.status === 'PODPISANY_AUTOMATYCZNIE';
        const preserveNotRequired =
          existingRec.obiegPodpisow?.status === 'NIE_WYMAGA_PODPISU' &&
          hasSameDocumentContent(existingRec, body.document);
        if (preserveNotRequired) {
          docPayload.obiegPodpisow = existingRec.obiegPodpisow;
        }
        if (wasSigned && !hasSameDocumentContent(existingRec, body.document)) {
          docPayload.obiegPodpisow = {
            ...(body.document.obiegPodpisow ?? existingRec.obiegPodpisow ?? {}),
            status: 'OCZEKUJE_NA_PODPIS',
            wprowadzil: existingRec.obiegPodpisow?.wprowadzil ?? {
              osoba: uploaderName,
              rola: 'BIURO',
              czasIso: docTs,
            },
            powodStatusu: 'Treść dokumentu uległa zmianie po podpisaniu — wymagany ponowny podpis.',
          };
          docPayload.manager_signature = { is_signed: false };
        }
      }

      if (hasPhysicalSignature && body.document.polaDodatkowe?.podpisFizycznyNaSkanie === true) {
        docPayload.manager_signature = {
          is_signed: true,
          signed_at: docTs,
          signed_by: uploaderName,
          signed_by_uid: auth.actor.uid || 'biuro',
          physical_signature_on_scan: true,
        };
        docPayload.obiegPodpisow = {
          ...(body.document.obiegPodpisow ?? {}),
          status: 'PODPISANY_AUTOMATYCZNIE',
          wprowadzil: {
            osoba: uploaderName,
            rola: 'BIURO',
            ...(auth.actor.email ? { email: auth.actor.email } : {}),
            czasIso: docTs,
          },
          podpisal: `${uploaderName} (podpis fizyczny na skanie)`,
          podpisanoIso: docTs,
          powodStatusu: 'Na skanie jest już podpis fizyczny — podpis cyfrowy nie jest wymagany.',
        };
      }

      await docRef.set(docPayload, { merge: true });
      const docSite = extractSiteLabel(body.document);
      const docSiteId =
        typeof body.document.polaDodatkowe?.budowaId === 'string'
          ? body.document.polaDodatkowe.budowaId
          : null;

      if (docSite && docSite !== 'Nieprzypisana') {
        const docMonth = resolveDocumentMonthKey(body.document.dokument?.dataWystawienia);
        await appendSiteKnowledgeBlockInFirestore(docSite, {
          timestampIso: docTs,
          monthKey: docMonth || UNREADABLE_DOCUMENT_DATE_LABEL,
          eventType: 'DOC_ASSIGNED',
          actor: uploaderName,
          summaryPl: `Zapisano dokument ${body.document.dokument?.typ || 'DOK'} ${body.document.dokument?.numer || safeId} od ${body.document.dostawca?.nazwa || 'Dostawca'} (${Number(body.document.podsumowanie?.razemNetto ?? 0).toFixed(2)} zł netto)${docMonth ? '' : ` (${UNREADABLE_DOCUMENT_DATE_LABEL})`}.`,
          refs: {
            documentIds: [safeId],
            documentNumbers: [body.document.dokument?.numer || safeId],
          },
          payload: {
            docType: body.document.dokument?.typ,
            supplierName: body.document.dostawca?.nazwa,
            totalNet: Number(body.document.podsumowanie?.razemNetto ?? 0),
          },
        }).catch(() => {});
        await refreshSiteDossierInFirestore(docSite).catch(() => {});

        // Automatyczny push + Messenger do Kierownika Budowy (tylko dla NOWYCH dokumentów bez podpisu fizycznego)
        if (isNewDocument && !hasPhysicalSignature) {
          await notifySiteManagersViaMessenger({
            siteId: docSiteId,
            siteName: docSite,
            documentId: safeId,
            documentNumber: body.document.dokument?.numer || safeId,
            documentType: body.document.dokument?.typ || 'WZ',
            supplierName: body.document.dostawca?.nazwa || undefined,
            senderUid: auth.actor.uid || 'biuro',
            senderName: uploaderName,
            senderRole: auth.actor.role || 'Biuro',
          }).catch(() => {});
        }
      }
      if (body.allowUpdateExisting) {
        await resolveDuplicateAlertsViaMessenger(safeId).catch(() => {});
      }
      return NextResponse.json({ success: true, id: safeId }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'NOTIFY_DRAFT_TEMPLATE' && body.templateInfo?.templateId) {
      const notifyRes = await notifyAccountantsNewDraftTemplateViaMessenger({
        ...body.templateInfo,
        senderUid: auth.actor.uid || 'biuro',
        senderName: auth.actor.name || auth.actor.email || 'Biuro',
        senderRole: auth.actor.role || 'Biuro',
      });
      return NextResponse.json({ success: true, ...notifyRes }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'REASSIGN_DOCUMENT_SITE') {
      const rawDocId = String(body.documentId || '').trim();
      const nextSiteName = String(body.targetSiteName || '').trim();
      const nextSiteId = String(body.targetSiteId || '').trim();
      const cleanAlias = String(body.addAliasText || '').trim();

      if (!rawDocId || !nextSiteName) {
        return NextResponse.json(
          { success: false, error: 'Wymagane pola documentId oraz targetSiteName.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const safeId = sanitizeId(rawDocId);
      const docRef = adminDb.collection('fintable_documents').doc(safeId);
      const snap = await docRef.get().catch(() => null);
      if (!snap?.exists) {
        return NextResponse.json(
          { success: false, error: 'Nie znaleziono dokumentu w bazie.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const existingDoc = snap.data() as IncomingDocumentRecord;
      const previousSiteName = extractSiteLabel(existingDoc);
      const nowIso = new Date().toISOString();
      const actorName = auth.actor.name || auth.actor.email || 'Biuro';

      // Minimal JSON change: update ONLY current assigned site fields, keep audit trail in Księga Budowy ledger!
      const nextPolaDodatkowe: Record<string, string | number | boolean | null> = {
        ...(existingDoc.polaDodatkowe ?? {}),
        przypisanaBudowa: nextSiteName,
        budowaId: nextSiteId || null,
        budowaDopasowanie: 'MANUAL_REASSIGNED',
        budowaDoPotwierdzenia: false,
      };
      await docRef.set({ polaDodatkowe: nextPolaDodatkowe }, { merge: true });

      const updatedDoc: IncomingDocumentRecord = {
        ...existingDoc,
        polaDodatkowe: nextPolaDodatkowe,
      };

      // Cascade-update linked mirrors (fail-soft)
      const sourceAuditId =
        typeof existingDoc.polaDodatkowe?.sourceAuditId === 'string'
          ? existingDoc.polaDodatkowe.sourceAuditId
          : null;
      if (sourceAuditId) {
        await adminDb
          .collection('documentAudits')
          .doc(sourceAuditId)
          .set({ siteId: nextSiteId || null, siteName: nextSiteName }, { merge: true })
          .catch(() => {});
      }

      const sourceDeliveryId =
        typeof existingDoc.polaDodatkowe?.sourceDeliveryId === 'string'
          ? existingDoc.polaDodatkowe.sourceDeliveryId
          : null;
      if (sourceDeliveryId) {
        await adminDb
          .collection('reconciled_deliveries')
          .doc(sourceDeliveryId)
          .update({
            'parties.target_site': nextSiteName,
            'parties.target_site_id': nextSiteId || null,
          })
          .catch(() => {});
      }

      // Optional 1-click alias learning on target site
      let addedAlias: string | null = null;
      if (cleanAlias && nextSiteId) {
        const siteRef = adminDb.collection('sites').doc(nextSiteId);
        const siteSnap = await siteRef.get().catch(() => null);
        if (siteSnap?.exists) {
          const siteData = siteSnap.data() as { aliases?: string[] };
          const curAliases = Array.isArray(siteData.aliases) ? siteData.aliases.map(String) : [];
          if (!curAliases.some((a) => a.trim().toLowerCase() === cleanAlias.toLowerCase())) {
            await siteRef.set({ aliases: [...curAliases, cleanAlias] }, { merge: true }).catch(() => {});
            addedAlias = cleanAlias;
          }
        }
      }

      // Immutable SHA-256 audit block(s) in Księga Budowy (`site_dossiers/{id}/ledger`)
      const docMonth = resolveDocumentMonthKey(existingDoc.dokument?.dataWystawienia);
      const docNumber = existingDoc.dokument?.numer || safeId;
      const prevIsRealSite =
        previousSiteName &&
        previousSiteName !== 'Nieprzypisana' &&
        previousSiteName !== 'Nieprzypisana budowa';

      if (prevIsRealSite && previousSiteName.toLowerCase() !== nextSiteName.toLowerCase()) {
        await appendSiteKnowledgeBlockInFirestore(previousSiteName, {
          timestampIso: nowIso,
          monthKey: docMonth || UNREADABLE_DOCUMENT_DATE_LABEL,
          eventType: 'DOC_SITE_REASSIGNED',
          actor: actorName,
          summaryPl: `Przepisano dokument ${docNumber} z budowy „${previousSiteName}” na „${nextSiteName}”.`,
          refs: { documentIds: [safeId], documentNumbers: [docNumber] },
          payload: {
            direction: 'REMOVED',
            previousSiteName,
            nextSiteName,
            ...(addedAlias ? { addedAlias } : {}),
          },
        }).catch(() => {});
        await refreshSiteDossierInFirestore(previousSiteName).catch(() => {});
      }

      await appendSiteKnowledgeBlockInFirestore(nextSiteName, {
        timestampIso: nowIso,
        monthKey: docMonth || UNREADABLE_DOCUMENT_DATE_LABEL,
        eventType: 'DOC_SITE_REASSIGNED',
        actor: actorName,
        summaryPl: `Przypisano dokument ${docNumber} do budowy „${nextSiteName}” (poprzednio: „${prevIsRealSite ? previousSiteName : 'Nieprzypisana'}”)${addedAlias ? ` + dodano alias „${addedAlias}”` : ''}.`,
        refs: { documentIds: [safeId], documentNumbers: [docNumber] },
        payload: {
          direction: 'ASSIGNED',
          previousSiteName: prevIsRealSite ? previousSiteName : null,
          nextSiteName,
          ...(addedAlias ? { addedAlias } : {}),
        },
      }).catch(() => {});
      await refreshSiteDossierInFirestore(nextSiteName).catch(() => {});

      return NextResponse.json(
        {
          success: true,
          document: updatedDoc,
          previousSiteName,
          nextSiteName,
          addedAlias,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === 'NOTIFY_SITE_ALIAS_PROPOSAL') {
      const targetSiteId = String(body.targetSiteId || '').trim();
      const targetSiteName = String(body.targetSiteName || '').trim();
      const proposedAlias = String(body.proposedAlias || '').trim();
      if (!targetSiteId || !targetSiteName || !proposedAlias) {
        return NextResponse.json(
          { success: false, error: 'Brak targetSiteId, targetSiteName lub proposedAlias.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const res = await notifyAccountantsSiteAliasViaMessenger({
        targetSiteId,
        targetSiteName,
        proposedAlias,
        aiSuggestedSiteId: body.aiSuggestedSiteId,
        aiSuggestedSiteName: body.aiSuggestedSiteName,
        documentId: body.documentId,
        documentNumber: body.documentNumber,
        documentType: body.documentType,
        supplierName: body.supplierName,
        senderUid: auth.actor.uid || 'system',
        senderName: auth.actor.name || auth.actor.email || 'Użytkownik',
        senderRole: auth.actor.role || 'PRACOWNIK',
        sourceChannel: body.sourceChannel === 'Android' ? 'Android' : 'WWW',
      });
      return NextResponse.json({ success: true, ...res }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'RESOLVE_SITE_ALIAS_PROPOSAL') {
      const proposalKey = String(body.proposalKey || '').trim();
      const decision = body.decision === 'ADD_ALIAS' ? 'ADD_ALIAS' : 'DISMISS';
      const targetSiteId = String(body.targetSiteId || '').trim();
      const proposedAlias = String(body.proposedAlias || '').trim();
      let addedAlias: string | null = null;
      if (decision === 'ADD_ALIAS' && targetSiteId && proposedAlias) {
        const siteRef = adminDb.collection('sites').doc(targetSiteId);
        const siteSnap = await siteRef.get().catch(() => null);
        if (siteSnap?.exists) {
          const siteData = siteSnap.data() as { aliases?: string[] };
          const curAliases = Array.isArray(siteData.aliases) ? siteData.aliases.map(String) : [];
          if (!curAliases.some((a) => a.trim().toLowerCase() === proposedAlias.toLowerCase())) {
            await siteRef.set({ aliases: [...curAliases, proposedAlias] }, { merge: true }).catch(() => {});
            addedAlias = proposedAlias;
          }
        }
      }
      const resolved = proposalKey
        ? await resolveSiteAliasAlertsViaMessenger(proposalKey)
        : { deletedCount: 0 };
      return NextResponse.json(
        { success: true, decision, addedAlias, ...resolved },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === 'UPSERT_SCHEMA' && body.schema?.id) {
      const safeId = sanitizeId(body.schema.id);
      const nextSchema: SettlementSchema = {
        ...body.schema,
        id: safeId,
        updatedAtIso: new Date().toISOString(),
      };
      await adminDb.collection('settlement_schemas').doc(safeId).set(nextSchema, { merge: true });
      return NextResponse.json({ success: true, schema: nextSchema }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'DELETE_SCHEMA' && body.schemaId) {
      const safeId = sanitizeId(body.schemaId);
      await adminDb.collection('settlement_schemas').doc(safeId).delete();
      return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'CLEAR_ALL_SCHEMAS') {
      let deletedCount = 0;
      while (true) {
        const snap = await adminDb.collection('settlement_schemas').limit(200).get();
        if (snap.empty) break;
        const batch = adminDb.batch();
        for (const doc of snap.docs) {
          batch.delete(doc.ref);
        }
        await batch.commit();
        deletedCount += snap.docs.length;
        if (snap.docs.length < 200) break;
      }
      return NextResponse.json({ success: true, deletedCount }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'APPROVE_SETTLEMENT' && Array.isArray(body.settledDocuments)) {
      const nowIso = new Date().toISOString();
      let purgeSignalsCount = 0;

      for (const doc of body.settledDocuments.slice(0, 100)) {
        if (!doc?.meta?.documentId) continue;
        const safeId = sanitizeId(doc.meta.documentId);
        await adminDb.collection('fintable_documents').doc(safeId).set(doc, { merge: true });

        // If a WZ is now fully settled, emit mobile_photo_purge_signals so Android pesamplac
        // deletes heavy HD original from the phone, while keeping ~200 KB thumbnail & JSON on server!
        if (doc.dokument.typ === 'WZ' && doc.stanRozliczenia?.status === 'ROZLICZONA') {
          const sourceAuditId =
            typeof doc.polaDodatkowe?.sourceAuditId === 'string'
              ? doc.polaDodatkowe.sourceAuditId
              : null;
          const sourceDeliveryId =
            typeof doc.polaDodatkowe?.sourceDeliveryId === 'string'
              ? doc.polaDodatkowe.sourceDeliveryId
              : null;

          const signalId = sanitizeId(`settled_${safeId}`);
          await adminDb.collection('mobile_photo_purge_signals').doc(signalId).set(
            {
              docId: sourceAuditId || sourceDeliveryId || safeId,
              docNumber: doc.dokument.numer,
              eventDate: doc.dokument.dataWystawienia,
              reason: 'WZ_SETTLED',
              createdAtIso: nowIso,
            },
            { merge: true }
          );
          purgeSignalsCount++;

          if (sourceAuditId) {
            await adminDb
              .collection('documentAudits')
              .doc(sourceAuditId)
              .set({ settlementStatus: 'SETTLED', settledAtIso: nowIso }, { merge: true })
              .catch(() => {});
          }
          if (sourceDeliveryId) {
            await adminDb
              .collection('reconciled_deliveries')
              .doc(sourceDeliveryId)
              .set(
                {
                  financial_summary: {
                    billing_status: 'FULLY_BILLED',
                    ksef_matched_invoice_no: doc.stanRozliczenia.powiazaneDokumenty[0] || null,
                  },
                },
                { merge: true }
              )
              .catch(() => {});
          }
        }
      }

      let savedReportId: string | null = null;
      if (body.settlementReport && typeof body.settlementReport === 'object') {
        const rawReportId = String((body.settlementReport as { id?: string }).id || `sr_${Date.now().toString(36)}`);
        const safeReportId = sanitizeId(rawReportId);
        await adminDb
          .collection('settlement_reports')
          .doc(safeReportId)
          .set(
            {
              ...body.settlementReport,
              id: safeReportId,
              updatedAtIso: nowIso,
            },
            { merge: true }
          );
        savedReportId = safeReportId;
        const settledSiteName = String(
          (body.settlementReport as { meta?: { siteName?: string } }).meta?.siteName || ''
        ).trim();
        if (settledSiteName) {
          const repMeta = (body.settlementReport as {
            meta?: { monthKey?: string; supplierName?: string; invoiceNumbers?: string[]; wzNumbersMatched?: string[] };
            bilans?: { sumaFakturNetto?: number; zaoszczedzonyRabatNetto?: number };
          });
          const invNums = repMeta.meta?.invoiceNumbers ?? [];
          const wzNums = repMeta.meta?.wzNumbersMatched ?? [];
          await appendSiteKnowledgeBlockInFirestore(settledSiteName, {
            timestampIso: nowIso,
            monthKey: repMeta.meta?.monthKey || nowIso.slice(0, 7),
            eventType: 'WZ_FV_SETTLED',
            actor: auth.actor.name || auth.actor.email || 'Biuro',
            summaryPl: `Rozliczono FV [${invNums.join(', ') || 'brak'}] ↔ WZ [${wzNums.join(', ') || 'brak'}] (${Number(repMeta.bilans?.sumaFakturNetto ?? 0).toFixed(2)} zł netto, rabat: ${Number(repMeta.bilans?.zaoszczedzonyRabatNetto ?? 0).toFixed(2)} zł).`,
            refs: {
              settlementReportId: safeReportId,
              documentNumbers: [...invNums, ...wzNums],
            },
            payload: {
              supplierName: repMeta.meta?.supplierName || '',
              sumaFakturNetto: Number(repMeta.bilans?.sumaFakturNetto ?? 0),
              rabatNetto: Number(repMeta.bilans?.zaoszczedzonyRabatNetto ?? 0),
            },
          }).catch(() => {});
          await refreshSiteDossierInFirestore(settledSiteName).catch((e) =>
            console.warn('[sync-documents APPROVE_SETTLEMENT] Dossier refresh skipped:', e)
          );
        }
      }

      return NextResponse.json(
        {
          success: true,
          updatedCount: body.settledDocuments.length,
          purgeSignalsCount,
          savedReportId,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === 'ROLLBACK_SETTLEMENT' && body.reportId) {
      const safeReportId = sanitizeId(body.reportId);
      const reportRef = adminDb.collection('settlement_reports').doc(safeReportId);
      const reportSnap = await reportRef.get();
      if (!reportSnap.exists) {
        return NextResponse.json(
          { success: false, error: 'Nie znaleziono wskazanego rozliczenia do cofnięcia.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const reportData = reportSnap.data() as {
        meta?: {
          invoiceIds?: string[];
          wzIdsMatched?: string[];
          wzIdsUnmatched?: string[];
          schemaId?: string;
        };
      };
      const docIdsToUnlock = Array.from(
        new Set([
          ...(reportData.meta?.invoiceIds ?? []),
          ...(reportData.meta?.wzIdsMatched ?? []),
        ])
      ).filter(Boolean);

      let unlockedDocsCount = 0;
      for (const rawDocId of docIdsToUnlock) {
        const safeDocId = sanitizeId(rawDocId);
        const dRef = adminDb.collection('fintable_documents').doc(safeDocId);
        const dSnap = await dRef.get();
        if (!dSnap.exists) continue;
        const dData = (dSnap.data() ?? {}) as Record<string, unknown>;
        const nextDoc = { ...dData };
        delete nextDoc.stanRozliczenia;
        await dRef.set(nextDoc);
        unlockedDocsCount += 1;
      }

      await reportRef.delete();

      // Remove linked executive AI reports referencing only/this reportId (best effort)
      try {
        const aiSnap = await adminDb
          .collection('executive_ai_reports')
          .where('reportIds', 'array-contains', safeReportId)
          .limit(20)
          .get();
        for (const aiDoc of aiSnap.docs) {
          await aiDoc.ref.delete();
        }
      } catch {
        // non-blocking
      }

      let deletedSchemaId: string | null = null;
      if (body.resetSchemaToo && reportData.meta?.schemaId) {
        const safeSchemaId = sanitizeId(reportData.meta.schemaId);
        await adminDb
          .collection('settlement_schemas')
          .doc(safeSchemaId)
          .delete()
          .catch(() => {});
        deletedSchemaId = safeSchemaId;
      }

      return NextResponse.json(
        {
          success: true,
          unlockedDocsCount,
          deletedReportId: safeReportId,
          deletedSchemaId,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Nieprawidłowa akcja synchronizacji.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/sync-documents POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd zapisu synchronizacji w Firestore.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
