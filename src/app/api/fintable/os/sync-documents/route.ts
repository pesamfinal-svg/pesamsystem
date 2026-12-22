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
import { normalizeNip } from '@/lib/fintable/mathEngine';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import {
  appendSiteKnowledgeBlockInFirestore,
  refreshSiteDossierInFirestore,
} from '@/lib/fintable/server/siteDossierServer';
import { notifySiteManagersViaMessenger } from '@/lib/fintable/server/messengerNotify';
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
    const [sitesSnap, ftDocsSnap, auditsSnap, delSnap, schemasSnap] = await Promise.all([
      adminDb.collection('sites').limit(200).get().catch(() => null),
      adminDb.collection('fintable_documents').limit(400).get().catch(() => null),
      adminDb.collection('documentAudits').limit(300).get().catch(() => null),
      adminDb.collection('reconciled_deliveries').limit(300).get().catch(() => null),
      adminDb.collection('settlement_schemas').limit(200).get().catch(() => null),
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

    // 1. Primary FinTable synced JSON documents (deduplicated by typ::nip::numer, preferring verified/non-zero)
    const keyToDocId = new Map<string, string>();
    if (ftDocsSnap) {
      for (const d of ftDocsSnap.docs) {
        const rec = d.data() as IncomingDocumentRecord;
        if (!rec?.meta?.documentId || !rec?.dokument?.numer) continue;
        const docKey = `${rec.dokument.typ}::${normalizeNip(rec.dostawca?.nip || '')}::${rec.dokument.numer.trim().toUpperCase()}`;
        const existingId = keyToDocId.get(docKey);
        if (existingId) {
          const existing = byId.get(existingId);
          const existingScore =
            (existing?.audytMatematyczny?.status === 'SPÓJNY_MATEMATYCZNIE' ? 10 : 0) +
            (Number(existing?.podsumowanie?.razemBrutto || 0) > 0 ? 5 : 0);
          const newScore =
            (rec.audytMatematyczny?.status === 'SPÓJNY_MATEMATYCZNIE' ? 10 : 0) +
            (Number(rec.podsumowanie?.razemBrutto || 0) > 0 ? 5 : 0);
          if (
            newScore > existingScore ||
            (newScore === existingScore &&
              (rec.meta.processedAtIso || '').localeCompare(existing?.meta?.processedAtIso || '') > 0)
          ) {
            byId.delete(existingId);
            byId.set(rec.meta.documentId, rec);
            keyToDocId.set(docKey, rec.meta.documentId);
          }
        } else {
          byId.set(rec.meta.documentId, rec);
          keyToDocId.set(docKey, rec.meta.documentId);
          seenDocKey.add(docKey);
        }
      }
    }

    // 2. Driver-app uploaded WZ / invoices from documentAudits
    if (auditsSnap) {
      for (const d of auditsSnap.docs) {
        const raw = d.data() as Record<string, unknown>;
        if (!raw.documentNumber) continue;
        const mapped = mapDriverAuditToIncomingRecord(d.id, raw, siteNameMap);
        const dedupKey = `${mapped.dokument.typ}::${normalizeNip(mapped.dostawca.nip)}::${mapped.dokument.numer.trim().toUpperCase()}`;
        if (!byId.has(mapped.meta.documentId) && !seenDocKey.has(dedupKey)) {
          byId.set(mapped.meta.documentId, mapped);
          seenDocKey.add(dedupKey);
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
        const dedupKey = `${mapped.dokument.typ}::${normalizeNip(mapped.dostawca.nip)}::${mapped.dokument.numer.trim().toUpperCase()}`;
        if (!byId.has(mapped.meta.documentId) && !seenDocKey.has(dedupKey)) {
          byId.set(mapped.meta.documentId, mapped);
          seenDocKey.add(dedupKey);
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

    return NextResponse.json(
      {
        success: true,
        documents,
        settlementSchemas,
        sites: sitesList,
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
        | 'APPROVE_SETTLEMENT';
      document?: IncomingDocumentRecord;
      documentId?: string;
      documentIds?: string[];
      schema?: SettlementSchema;
      schemaId?: string;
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

    if (body.action === 'UPSERT_DOCUMENT' && body.document?.meta?.documentId) {
      const safeId = sanitizeId(body.document.meta.documentId);
      const docRef = adminDb.collection('fintable_documents').doc(safeId);
      const existingSnap = await docRef.get().catch(() => null);
      const isNewDocument = !existingSnap?.exists;

      const hasPhysicalSignature =
        body.document.polaDodatkowe?.podpisFizycznyNaSkanie === true ||
        body.document.obiegPodpisow?.status === 'PODPISANY_AUTOMATYCZNIE' ||
        body.document.obiegPodpisow?.status === 'PODPISANY_RECZNIE';

      const docTs = new Date().toISOString();
      const uploaderName = auth.actor.name || auth.actor.email || 'Biuro';
      const docPayload: Record<string, unknown> = { ...body.document };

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
      return NextResponse.json({ success: true, id: safeId }, { headers: NO_STORE_HEADERS });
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
