import crypto from 'node:crypto';
import { after, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb, adminStorage } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { runFinancialDocumentAgent } from '@/lib/fintable/server/agentEngine';
import { runDoclingFinancialDocumentAgent } from '@/lib/fintable/server/doclingAgent';
import { GATEKEEPER_CONFIDENCE_THRESHOLD } from '@/lib/fintable/gatekeeperEngine';
import {
  loadFreshGatekeeperCategoriesFromFirestore,
  notifyBiuroLowConfidenceViaMessenger,
  runIngestGatekeeper,
} from '@/lib/fintable/server/gatekeeperServer';
import { verifyDocumentMath, normalizeNip } from '@/lib/fintable/mathEngine';
import { synthesizeContractorTemplate } from '@/lib/fintable/templateSynthesizer';
import { buildDocumentBusinessKey } from '@/lib/fintable/documentDeduplication';
import { buildIncomingDocumentRecord } from '@/lib/fintable/incomingDocumentBuilder';
import {
  notifyAccountantsNewDraftTemplateViaMessenger,
  notifyAccountantsSiteAliasViaMessenger,
  notifySiteManagersViaMessenger,
} from '@/lib/fintable/server/messengerNotify';
import { getTodayWarsaw, getYearMonth } from '@/lib/shared/date-utils';
import { createPendingSiteExpense, detectRepairIntentFromNote } from '@/lib/shared/site-expense-sync';
import {
  getIngestTask,
  markIngestTaskAttemptError,
  markIngestTaskCompleted,
  markIngestTaskProcessing,
  sanitizeTaskId,
} from '@/lib/shared/ingest-tasks-server';
import type { CanonicalIngestPayload } from '@/types/shared/canonicalDocument';
import type {
  AgentAnalysisResult,
  ConstructionSite,
  ContractorTemplate,
  ExtractedFinancialDocument,
  IncomingDocumentRecord,
  OperatorProfile,
} from '@/lib/fintable/types';

export const maxDuration = 120;

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function sanitizeDocId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `doc_${Date.now()}`;
}

function mapFintableToCanonical(
  doc: ExtractedFinancialDocument,
  opts: {
    explicitDocType?: string | null;
    explicitSiteId?: string | null;
    explicitSiteName?: string | null;
    explicitEventDate?: string | null;
    explicitWzRef?: string | null;
    driverSubmissionMode?: string | null;
    executionTimeMs: number;
  }
): CanonicalIngestPayload {
  const mappedType: CanonicalIngestPayload['document']['type'] =
    opts.explicitDocType === 'WZ' || doc.documentType === 'WZ'
      ? 'WZ'
      : doc.documentType === 'KOREKTA'
        ? 'FAKTURA_KORYGUJACA'
        : 'FAKTURA';

  return {
    meta: {
      ingest_id: `FT-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      source_type: 'SCAN_VISION',
      processed_by_agent: 'FinTable-AI',
      fallback_occurred: false,
      cost_usd: 0,
      confidence_score: 0.92,
      execution_time_ms: opts.executionTimeMs,
    },
    document: {
      type: mappedType,
      number: opts.explicitWzRef || doc.documentNumber || null,
      issue_date: doc.issueDate || opts.explicitEventDate || getTodayWarsaw(),
      delivery_date: doc.deliveryDate || doc.issueDate || null,
      is_correction: doc.documentType === 'KOREKTA',
      seller: {
        name: doc.seller?.name || null,
        nip: doc.seller?.nip || null,
      },
      buyer: {
        name: doc.buyer?.name || null,
        nip: doc.buyer?.nip || null,
      },
      target_site_hint:
        opts.explicitSiteName || doc.siteMatch?.matchedSiteName || doc.siteMatch?.rawText || null,
      printed_site_hint: doc.siteMatch?.rawText || null,
      declared_site_id: opts.explicitSiteId || null,
      declared_site_name: opts.explicitSiteName || null,
      site_hint_source: opts.explicitSiteId ? 'MANUAL' : 'DOCUMENT_TEXT',
      invoice_category:
        opts.driverSubmissionMode === 'DIRECT_NO_WZ' ? 'MATERIAL_PURCHASE' : 'UNKNOWN',
    },
    items: (doc.lineItems || []).map((item, idx) => ({
      lp: item.lineNo || idx + 1,
      raw_name: item.productName || '',
      quantity: Number(item.quantity ?? 0),
      raw_unit: item.unit || 'szt',
      unit_price_net: item.unitNetPrice ?? null,
      total_net: item.netValue ?? null,
      vat_rate: item.vatRateDecimal ?? null,
      discount_pct: item.discountPercent ?? null,
    })),
    totals: {
      total_net: Number(doc.summary?.totalNet ?? 0),
      total_vat: Number(doc.summary?.totalVat ?? 0),
      total_gross: Number(doc.summary?.totalGross ?? 0),
      currency: doc.currency === 'EUR' ? 'EUR' : 'PLN',
    },
  };
}

async function loadDefaultOcrEngine(): Promise<'standard' | 'docling'> {
  try {
    const snap = await adminDb.collection('qdlaty_os_config').doc('ocrSettings').get();
    if (snap.exists) {
      const data = snap.data() as { defaultEngine?: string } | undefined;
      if (data?.defaultEngine === 'docling' || data?.defaultEngine === 'document_ai') {
        return 'docling';
      }
    }
  } catch {
    // Fallback to standard engine if config cannot be read
  }
  return 'standard';
}

async function loadActiveSites(): Promise<ConstructionSite[]> {
  try {
    const snap = await adminDb.collection('sites').limit(150).get();
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || data.siteName || d.id),
        aliases: Array.isArray(data.aliases) ? data.aliases.map(String) : [],
      };
    });
  } catch {
    return [];
  }
}

async function loadKnownTemplates(): Promise<ContractorTemplate[]> {
  try {
    const snap = await adminDb.collection('contractorTemplates').limit(200).get();
    const firestoreTemplates: ContractorTemplate[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const rules = (data.extractionRules || {}) as Record<string, unknown>;
      const clsProfile = rules.classificationProfile as { documentType?: string } | undefined;
      return {
        id: d.id,
        ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
        contractorNip: String(data.contractorNip ?? ''),
        contractorName: String(data.contractorName ?? ''),
        documentType:
          clsProfile?.documentType === 'FAKTURA_ZALICZKOWA'
            ? 'FAKTURA_ZALICZKOWA'
            : ((data.documentType as ContractorTemplate['documentType']) || 'FAKTURA_VAT'),
        templateName: String(data.templateName ?? ''),
        verbalDescription: String(data.verbalDescription ?? ''),
        mathMode: (data.mathMode as ContractorTemplate['mathMode']) || 'NETTO_DRIVEN',
        vatAggregationMode:
          (data.vatAggregationMode as ContractorTemplate['vatAggregationMode']) || 'PER_BUCKET',
        columns: Array.isArray(data.columns)
          ? (data.columns as ContractorTemplate['columns'])
          : [],
        mathProfile:
          (rules.mathProfile as ContractorTemplate['mathProfile']) ??
          (data.mathProfile as ContractorTemplate['mathProfile']) ??
          undefined,
        extractionRules: {
          headerKeywords: Array.isArray(rules.headerKeywords)
            ? rules.headerKeywords.map(String)
            : [],
          unitMultipliers:
            rules.unitMultipliers && typeof rules.unitMultipliers === 'object'
              ? (rules.unitMultipliers as Record<string, number>)
              : {},
          priceBasisPerUnit:
            (rules.priceBasisPerUnit as ContractorTemplate['extractionRules']['priceBasisPerUnit']) ||
            'PER_STATED_UNIT',
          discountHandling:
            (rules.discountHandling as ContractorTemplate['extractionRules']['discountHandling']) ||
            'NONE',
          currencyDefault: String(rules.currencyDefault ?? 'PLN'),
          summaryKeywords: Array.isArray(rules.summaryKeywords)
            ? rules.summaryKeywords.map(String)
            : [],
          ...(rules.layoutBlueprint
            ? {
                layoutBlueprint:
                  rules.layoutBlueprint as ContractorTemplate['extractionRules']['layoutBlueprint'],
              }
            : {}),
          ...(Array.isArray(rules.customMetadataRules)
            ? {
                customMetadataRules:
                  rules.customMetadataRules as ContractorTemplate['extractionRules']['customMetadataRules'],
              }
            : {}),
          ...(rules.classificationProfile
            ? {
                classificationProfile:
                  rules.classificationProfile as ContractorTemplate['extractionRules']['classificationProfile'],
              }
            : {}),
          ...(rules.versioning
            ? {
                versioning:
                  rules.versioning as ContractorTemplate['extractionRules']['versioning'],
              }
            : {}),
        },
        sampleCount: Number(data.sampleCount ?? 1),
        source: 'firestore',
      };
    });
    return firestoreTemplates;
  } catch (err) {
    console.warn('[plac/ingest] Failed to load contractorTemplates:', err);
    return [];
  }
}

interface ResolvedUploader {
  uid: string | null;
  fullName: string;
  email?: string;
  isAssignedSiteManager: boolean;
  assignedSiteManagerName?: string;
  operatorProfile: OperatorProfile;
}

async function resolveUploaderAndManager(
  uid: string | null,
  explicitSiteId: string | null,
  fallbackName: string
): Promise<ResolvedUploader> {
  let fullName = fallbackName || 'Kierowca';
  let email: string | undefined;
  let managedSiteIds: string[] = [];

  if (uid) {
    try {
      const userSnap = await adminDb.collection('users').doc(uid).get();
      if (userSnap.exists) {
        const u = userSnap.data() as Record<string, unknown>;
        const fn = typeof u.firstName === 'string' ? u.firstName.trim() : '';
        const ln = typeof u.lastName === 'string' ? u.lastName.trim() : '';
        const resolved = [fn, ln].filter(Boolean).join(' ').trim();
        if (resolved) fullName = resolved;
        if (typeof u.email === 'string' && u.email.trim()) email = u.email.trim();
        if (Array.isArray(u.managedSiteIds)) {
          managedSiteIds = u.managedSiteIds.filter(
            (x): x is string => typeof x === 'string' && x.trim().length > 0
          );
        }
      }
    } catch (err) {
      console.warn('[plac/ingest] resolveUploader user lookup warning:', err);
    }
  }

  const isAssignedSiteManager = Boolean(explicitSiteId && managedSiteIds.includes(explicitSiteId));
  let assignedSiteManagerName: string | undefined = isAssignedSiteManager ? fullName : undefined;

  if (explicitSiteId && !isAssignedSiteManager) {
    try {
      const mgrSnap = await adminDb
        .collection('users')
        .where('managedSiteIds', 'array-contains', explicitSiteId)
        .limit(1)
        .get();
      if (!mgrSnap.empty) {
        const m = mgrSnap.docs[0].data() as Record<string, unknown>;
        const mFn = typeof m.firstName === 'string' ? m.firstName.trim() : '';
        const mLn = typeof m.lastName === 'string' ? m.lastName.trim() : '';
        const mName = [mFn, mLn].filter(Boolean).join(' ').trim();
        if (mName) assignedSiteManagerName = mName;
        else if (typeof m.email === 'string' && m.email.trim()) assignedSiteManagerName = m.email.trim();
      }
    } catch (err) {
      console.warn('[plac/ingest] resolveSiteManager lookup warning:', err);
    }
  }

  const operatorProfile: OperatorProfile = {
    id: uid || 'driver',
    name: fullName,
    role: isAssignedSiteManager ? 'KIEROWNIK' : 'PRACOWNIK',
    ...(email ? { email } : {}),
  };

  return {
    uid,
    fullName,
    email,
    isAssignedSiteManager,
    assignedSiteManagerName,
    operatorProfile,
  };
}

async function uploadPrimaryFileToStorage(
  files: File[],
  explicitDocType: string | null,
  explicitEventDate: string | null,
  docRefHint: string | null
): Promise<{ storagePath: string; fileName: string; mimeType: string } | null> {
  if (files.length === 0) return null;
  const firstFile = files[0];
  const buf = Buffer.from(await firstFile.arrayBuffer());
  const ym = getYearMonth(explicitEventDate || getTodayWarsaw());
  const prefix = explicitDocType === 'WZ' ? 'WZ' : 'FV';
  const safeRef = (docRefHint || `DOC_${Date.now()}`)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 60);
  const ext = firstFile.name.split('.').pop() || 'jpg';
  const storagePath = `biuro_originals/${ym}/${prefix}_${safeRef}_${Date.now()}.${ext}`;
  const fileName = firstFile.name;
  const mimeType = firstFile.type || 'image/jpeg';

  try {
    const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
    const bucket = adminStorage.bucket(bucketName);
    await bucket.file(storagePath).save(buf, {
      contentType: mimeType,
      resumable: false,
    });
    return { storagePath, fileName, mimeType };
  } catch (storageErr) {
    console.warn('[plac/ingest] Storage upload warning:', storageErr);
    return null;
  }
}

async function persistDocuments(opts: {
  payloads: CanonicalIngestPayload[];
  extractedDocs: ExtractedFinancialDocument[];
  agentResults: AgentAnalysisResult[];
  isDeferredSchema: boolean;
  uploader: ResolvedUploader;
  storageInfo: { storagePath: string; fileName: string; mimeType: string } | null;
  explicitSiteId: string | null;
  explicitSiteName: string | null;
  explicitEventDate: string | null;
  driverSubmissionMode: string | null;
  driverNoteComment: string;
  driverAudioTranscript: string;
}) {
  const {
    payloads,
    extractedDocs,
    agentResults,
    isDeferredSchema,
    uploader,
    storageInfo,
    explicitSiteId,
    explicitSiteName,
    explicitEventDate,
    driverSubmissionMode,
    driverNoteComment,
    driverAudioTranscript,
  } = opts;

  const nowIso = new Date().toISOString();
  const createdDocIds: string[] = [];
  const createdAuditIds: string[] = [];
  const extractedNumbers: string[] = [];
  let queuedForBiuroCount = 0;

  for (let i = 0; i < payloads.length; i++) {
    const p = payloads[i];
    const agentRes = agentResults[i];
    const docNum = p.document.number || `DOC-${Date.now()}-${i + 1}`;
    extractedNumbers.push(docNum);

    const docTypeResolved: ExtractedFinancialDocument['documentType'] =
      p.document.type === 'WZ' ? 'WZ' : 'FAKTURA_VAT';

    const syntheticDoc: ExtractedFinancialDocument =
      extractedDocs[i] ||
      (() => {
        const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
        const lineItems = p.items.map((it, idx) => {
          const qty = Number(it.quantity ?? 0);
          const unitNet = Number(it.unit_price_net ?? 0);
          const netValue =
            it.total_net != null ? round2(Number(it.total_net)) : round2(qty * unitNet);
          const rawVat = it.vat_rate;
          const vatRateDecimal =
            rawVat != null && Number.isFinite(Number(rawVat))
              ? Number(rawVat) > 1
                ? Number(rawVat) / 100
                : Number(rawVat)
              : 0.23;
          const vatPct = Math.round(vatRateDecimal * 100);
          const vatRateLabel = `${vatPct}%`;
          const vatValue = round2(netValue * vatRateDecimal);
          const grossValue = round2(netValue + vatValue);
          return {
            lineNo: it.lp || idx + 1,
            productName: it.raw_name,
            unit: it.raw_unit || 'szt',
            quantity: qty,
            unitNetPrice: unitNet,
            netValue,
            vatRateLabel,
            vatRateDecimal,
            vatValue,
            grossValue,
          };
        });

        const bucketMap = new Map<
          string,
          { vatRateLabel: string; vatRateDecimal: number; netTotal: number; vatTotal: number; grossTotal: number }
        >();
        for (const li of lineItems) {
          const prev = bucketMap.get(li.vatRateLabel) || {
            vatRateLabel: li.vatRateLabel,
            vatRateDecimal: li.vatRateDecimal,
            netTotal: 0,
            vatTotal: 0,
            grossTotal: 0,
          };
          prev.netTotal = round2(prev.netTotal + li.netValue);
          prev.vatTotal = round2(prev.vatTotal + li.vatValue);
          prev.grossTotal = round2(prev.grossTotal + li.grossValue);
          bucketMap.set(li.vatRateLabel, prev);
        }
        const vatBuckets = Array.from(bucketMap.values());
        const computedNet = round2(vatBuckets.reduce((s, b) => s + b.netTotal, 0));
        const computedVat = round2(vatBuckets.reduce((s, b) => s + b.vatTotal, 0));
        const computedGross = round2(vatBuckets.reduce((s, b) => s + b.grossTotal, 0));

        return {
          documentNumber: docNum,
          documentType: docTypeResolved,
          issueDate: p.document.issue_date || explicitEventDate || getTodayWarsaw(),
          currency: p.totals.currency || 'PLN',
          mathMode: 'NETTO_DRIVEN',
          vatAggregationMode: 'PER_BUCKET',
          rawHeaders: [],
          seller: {
            name: p.document.seller?.name || 'Nieznany dostawca',
            nip: p.document.seller?.nip || '',
            address: '',
          },
          buyer: {
            name: p.document.buyer?.name || 'PESAM',
            nip: p.document.buyer?.nip || '',
            address: '',
          },
          lineItems,
          summary: {
            totalNet: p.totals.total_net || computedNet,
            totalVat: p.totals.total_vat || computedVat,
            totalGross: p.totals.total_gross || computedGross,
            vatBuckets,
          },
        };
      })();

    const mathReport = agentRes?.mathReport || verifyDocumentMath(syntheticDoc);
    const needsBiuroReview = isDeferredSchema || !mathReport.isVerified || !p.document.seller?.nip;
    if (needsBiuroReview) queuedForBiuroCount++;

    const auditId = `aud_plac_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    createdAuditIds.push(auditId);

    let matchedStoredTemplate: ContractorTemplate | null = null;
    if (!agentRes?.generatedTemplate) {
      const sellerNipNorm = normalizeNip(syntheticDoc.seller.nip || '');
      if (sellerNipNorm.length === 10) {
        const storedTemplates = await loadKnownTemplates();
        matchedStoredTemplate =
          storedTemplates.find(
            (t) =>
              normalizeNip(t.contractorNip) === sellerNipNorm &&
              t.documentType === syntheticDoc.documentType
          ) || null;
      }
    }
    const template =
      agentRes?.generatedTemplate ||
      matchedStoredTemplate ||
      synthesizeContractorTemplate(syntheticDoc, null);
    const assignedSite: ConstructionSite | null = explicitSiteId
      ? {
          id: explicitSiteId,
          name: explicitSiteName || explicitSiteId,
          aliases: [],
          ...(uploader.assignedSiteManagerName
            ? { managerName: uploader.assignedSiteManagerName }
            : {}),
        }
      : null;

    const record: IncomingDocumentRecord = buildIncomingDocumentRecord({
      document: syntheticDoc,
      mathReport,
      template,
      routingPath: isDeferredSchema ? 'FIRST_SCAN_HEAVY' : (agentRes?.routingPath ?? 'FAST_PATH'),
      modelStrategy: isDeferredSchema
        ? 'plac-deferred-schema'
        : (agentRes?.modelStrategy ?? 'plac-fast-path'),
      routerDiagnostics: agentRes?.routerDiagnostics ?? {
        nipMatched: Boolean(syntheticDoc.seller.nip),
        matchedNip: syntheticDoc.seller.nip || null,
        supplierSource: syntheticDoc.seller.nip ? 'NIP_EXACT' : 'NAME_FALLBACK',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: !isDeferredSchema,
      },
      processedAtIso: nowIso,
      uploadedBy: uploader.operatorProfile,
      assignedSite,
      agentTrace: agentRes?.trace,
      totalDurationMs: agentRes?.totalDurationMs,
    });

    // Enforce exact site-manager vs driver signature workflow
    if (uploader.isAssignedSiteManager) {
      record.obiegPodpisow = {
        status: 'PODPISANY_AUTOMATYCZNIE',
        wprowadzil: {
          osoba: uploader.fullName,
          rola: 'KIEROWNIK',
          ...(uploader.email ? { email: uploader.email } : {}),
          czasIso: nowIso,
        },
        przypisanyKierownikBudowy: uploader.fullName,
        podpisal: uploader.fullName,
        podpisanoIso: nowIso,
        powodStatusu: isDeferredSchema
          ? 'Wgrano przez Kierownika Budowy (nowy wzór — Biuro zbuduje schemat i potwierdzi kwoty).'
          : 'Wgrano i potwierdzono bezpośrednio przez Kierownika Budowy.',
      };
    } else {
      record.obiegPodpisow = {
        status: 'OCZEKUJE_NA_PODPIS',
        wprowadzil: {
          osoba: uploader.fullName,
          rola: 'KIEROWCA',
          ...(uploader.email ? { email: uploader.email } : {}),
          czasIso: nowIso,
        },
        ...(uploader.assignedSiteManagerName
          ? { przypisanyKierownikBudowy: uploader.assignedSiteManagerName }
          : {}),
        powodStatusu: isDeferredSchema
          ? 'Wgrano przez kierowcę (nowy wzór — Biuro zbuduje schemat, Kierownik podpisze).'
          : 'Wgrano przez kierowcę — oczekuje na podpis Kierownika Budowy.',
      };
    }

    const effectiveSiteId = explicitSiteId || p.document.declared_site_id || null;
    const effectiveSiteName =
      explicitSiteName || p.document.declared_site_name || 'Nieprzypisana';

    record.polaDodatkowe = {
      ...(record.polaDodatkowe || {}),
      przypisanaBudowa: effectiveSiteName,
      ...(effectiveSiteId ? { budowaId: effectiveSiteId } : {}),
      zrodloTerenowe: 'DRIVER_APP',
      kierowca: uploader.fullName,
      sourceAuditId: auditId,
      needsSchemaBuilding: isDeferredSchema,
      aiProcessingStatus: isDeferredSchema ? 'PROCESSING_BACKGROUND' : 'READY',
      ...(storageInfo?.storagePath ? { storagePath: storageInfo.storagePath } : {}),
      ...(driverNoteComment ? { driverNoteComment } : {}),
    };

    if (storageInfo) {
      record.meta.originalFileName = storageInfo.fileName;
      record.meta.originalMimeType = storageInfo.mimeType;
    }

    const safeFtId = sanitizeDocId(record.meta.documentId);
    record.meta.documentId = safeFtId;

    // Duplicate guard: never overwrite an existing Firestore JSON or create a second copy
    const incomingKey = buildDocumentBusinessKey(record);
    let reusedExistingFtId: string | null = null;
    if (incomingKey && docNum) {
      const dupSnap = await adminDb
        .collection('fintable_documents')
        .where('dokument.numer', '==', docNum)
        .limit(10)
        .get()
        .catch(() => null);
      if (dupSnap) {
        const existingDup = dupSnap.docs.find((d) => {
          const existingRec = d.data() as IncomingDocumentRecord;
          return buildDocumentBusinessKey(existingRec) === incomingKey;
        });
        if (existingDup) {
          reusedExistingFtId = existingDup.id;
        }
      }
    }

    const effectiveFtId = reusedExistingFtId || safeFtId;
    record.meta.documentId = effectiveFtId;
    createdDocIds.push(effectiveFtId);

    if (!reusedExistingFtId) {
      const ftPayload = stripUndefinedDeep({
        ...record,
        manager_signature: uploader.isAssignedSiteManager
          ? {
              is_signed: true,
              signed_at: nowIso,
              signed_by: uploader.fullName,
              signed_by_uid: uploader.uid,
              auto_signed_on_upload: true,
            }
          : {
              is_signed: false,
            },
        updated_at: nowIso,
      });

      await adminDb.collection('fintable_documents').doc(effectiveFtId).set(ftPayload, { merge: true });
    }

    // Automatyczne powiadomienie Kierownika Budowy (Messenger + Push FCM), gdy dokument wymaga podpisu
    if (!reusedExistingFtId && !uploader.isAssignedSiteManager && (effectiveSiteId || (effectiveSiteName && effectiveSiteName !== 'Nieprzypisana'))) {
      await notifySiteManagersViaMessenger({
        siteId: effectiveSiteId,
        siteName: effectiveSiteName,
        documentId: effectiveFtId,
        documentNumber: docNum,
        documentType: record.dokument?.typ || 'WZ',
        supplierName: record.dostawca?.nazwa || undefined,
        senderUid: uploader.uid || 'driver',
        senderName: uploader.fullName,
        senderRole: 'Kierowca',
      }).catch((err) => {
        console.warn('[plac/ingest] auto notify site manager warning:', err);
      });
    }

    // Automatyczne powiadomienie Księgowości (Messenger) o nowym aliasie budowy wykrytym na dokumencie
    const printedSiteHint = String(
      syntheticDoc.siteMatch?.rawText || p.document.printed_site_hint || ''
    ).trim();
    if (!reusedExistingFtId && effectiveSiteId && effectiveSiteName && printedSiteHint) {
      const sitesForAliasCheck = await loadActiveSites().catch(() => []);
      const targetSiteMeta = sitesForAliasCheck.find((s) => s.id === effectiveSiteId);
      if (targetSiteMeta) {
        const knownLower = new Set(
          [targetSiteMeta.name, ...(targetSiteMeta.aliases ?? [])]
            .map((x) => x.trim().toLowerCase())
            .filter(Boolean)
        );
        if (!knownLower.has(printedSiteHint.toLowerCase())) {
          await notifyAccountantsSiteAliasViaMessenger({
            targetSiteId: effectiveSiteId,
            targetSiteName: effectiveSiteName,
            proposedAlias: printedSiteHint,
            aiSuggestedSiteId: syntheticDoc.siteMatch?.matchedSiteId,
            aiSuggestedSiteName: syntheticDoc.siteMatch?.matchedSiteName,
            documentId: effectiveFtId,
            documentNumber: docNum,
            documentType: record.dokument?.typ || 'WZ',
            supplierName: record.dostawca?.nazwa || undefined,
            senderUid: uploader.uid || 'driver',
            senderName: uploader.fullName,
            senderRole: uploader.isAssignedSiteManager ? 'Kierownik' : 'Kierowca',
            sourceChannel: 'Android',
          }).catch((err) => {
            console.warn('[plac/ingest] auto notify site alias warning:', err);
          });
        }
      }
    }

    // Automatyczne powiadomienie Księgowości (Messenger) gdy wgranie przez Kierownika/Kierowcę tworzy nowy wzorzec DRAFT
    const isDraftTplAndroid =
      isDeferredSchema ||
      agentRes?.routingPath === 'FIRST_SCAN_HEAVY' ||
      agentRes?.generatedTemplate?.extractionRules?.versioning?.lifecycleStatus === 'DRAFT';
    if (!reusedExistingFtId && isDraftTplAndroid && template?.id) {
      await notifyAccountantsNewDraftTemplateViaMessenger({
        templateId: template.id,
        templateName: template.templateName || `${record.dostawca?.nazwa || 'Dostawca'} (${record.dokument?.typ || 'WZ'})`,
        documentType: record.dokument?.typ || 'WZ',
        supplierName: record.dostawca?.nazwa || 'Nieznany dostawca',
        schemaVersion: template.extractionRules?.versioning?.schemaVersion ?? 1,
        documentId: effectiveFtId,
        documentNumber: docNum,
        reason: isDeferredSchema
          ? 'Nowy wzór dokumentu wgrany z aplikacji Android — wymaga zatwierdzenia przez Biuro.'
          : 'Nowy wzorzec DRAFT z wgrania mobilnego.',
        senderUid: uploader.uid || 'driver',
        senderName: uploader.fullName,
        senderRole: uploader.isAssignedSiteManager ? 'Kierownik' : 'Kierowca',
      }).catch((err) => {
        console.warn('[plac/ingest] auto notify draft template warning:', err);
      });
    }

    await adminDb
      .collection('documentAudits')
      .doc(auditId)
      .set(
        stripUndefinedDeep({
          ownerId: uploader.uid || 'driver',
          fintableDocId: effectiveFtId,
          documentNumber: docNum,
          documentType: p.document.type === 'WZ' ? 'WZ' : 'FAKTURA_VAT',
          contractorNip: normalizeNip(p.document.seller?.nip || '').slice(0, 20),
          contractorName: (p.document.seller?.name || 'Nieznany').slice(0, 200),
          templateId: isDeferredSchema ? 'plac_pending_schema' : template.id || 'plac_driver_upload',
          mathVerified: mathReport.isVerified,
          mathSummary: mathReport.summaryMessage.slice(0, 600),
          totalNet: mathReport.computedTotalNet || p.totals.total_net,
          totalVat: mathReport.computedTotalVat || p.totals.total_vat,
          totalGross: mathReport.computedTotalGross || p.totals.total_gross,
          currency: p.totals.currency || 'PLN',
          lineItemCount: p.items.length,
          sourceOrigin: 'DRIVER_APP',
          driverSubmissionMode:
            driverSubmissionMode || (p.document.type === 'WZ' ? 'WZ' : 'DIRECT_NO_WZ'),
          submittedByUid: uploader.uid || null,
          driverName: uploader.fullName,
          driverNoteComment: driverNoteComment || null,
          driverAudioTranscript: driverAudioTranscript || null,
          siteId: effectiveSiteId,
          siteName: effectiveSiteName,
          eventDate: explicitEventDate || p.document.issue_date || getTodayWarsaw(),
          approvalStatus: needsBiuroReview ? 'WAITING_BIURO' : 'BOOKED',
          needsSchemaBuilding: isDeferredSchema,
          autoSignedByManager: uploader.isAssignedSiteManager,
          obiegPodpisow: record.obiegPodpisow,
          source_file: storageInfo
            ? {
                storage_path: storageInfo.storagePath,
                file_name: storageInfo.fileName,
                mime_type: storageInfo.mimeType,
                uploaded_at: nowIso,
              }
            : null,
          items: p.items,
          createdAt: FieldValue.serverTimestamp(),
          created_at_iso: nowIso,
        })
      );

    // Keep driver_wz_notes synced for WZ submissions
    if (p.document.type === 'WZ') {
      const noteText =
        driverNoteComment ||
        driverAudioTranscript ||
        `WZ ${docNum} (${p.document.seller?.name || 'dostawca'})`;
      await adminDb.collection('driver_wz_notes').add({
        wz_ref: docNum,
        purchase_mode: 'WZ_DELIVERY',
        declared_line_count: p.items.length,
        raw_text: noteText,
        vendor_hint: p.document.seller?.name || null,
        vendor_nip_hint: p.document.seller?.nip || null,
        site_hint: effectiveSiteName,
        site_id: effectiveSiteId,
        items: p.items.map((it) => ({
          name: it.raw_name,
          quantity: it.quantity,
          unit: it.raw_unit,
        })),
        driver_name: uploader.fullName,
        submitted_by_uid: uploader.uid || null,
        source: 'DRIVER_APP_PHOTO',
        event_date: explicitEventDate || p.document.issue_date || getTodayWarsaw(),
        matched_document_no: docNum,
        matched_document_type: 'WZ',
        fintable_doc_id: safeFtId,
        created_at_iso: nowIso,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    // Check repair expense intent
    const repairDetected =
      driverNoteComment && (await detectRepairIntentFromNote(driverNoteComment));
    if (repairDetected && effectiveSiteId) {
      await createPendingSiteExpense({
        siteId: effectiveSiteId,
        siteName: effectiveSiteName,
        title: `Naprawa: ${p.document.seller?.name || docNum}`,
        category: 'NAPRAWA',
        sourceType: p.document.type === 'WZ' ? 'WZ_REPAIR' : 'FV_REPAIR',
        linkedDocType: p.document.type === 'WZ' ? 'WZ' : 'FAKTURA',
        linkedDocId: auditId,
        linkedDocNo: docNum,
        vendorName: p.document.seller?.name || null,
        vendorNip: p.document.seller?.nip || null,
        date: explicitEventDate || getTodayWarsaw(),
        notes: driverNoteComment,
        reportedByUid: uploader.uid || undefined,
        reportedByName: uploader.fullName,
        amount: p.totals.total_net || 0,
      });
    }
  }

  return {
    createdDocIds,
    createdAuditIds,
    extractedNumbers,
    queuedForBiuroCount,
  };
}

export async function POST(req: Request) {
  const startedAt = Date.now();
  let activeTaskId = '';
  let activeReprocessTrigger = 'INITIAL_CAPTURE';
  try {
    const authResult = await verifyApiRequestAuth(req);
    if (!authResult.ok) {
      return authResult.response;
    }

    const contentType = req.headers.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      return NextResponse.json(
        { error: 'Wymagane żądanie multipart/form-data z plikami.' },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const previewOnly = formData.get('previewOnly') === 'true';
    const rawTaskId = (formData.get('taskId') as string | null)?.trim() || '';
    const taskId = sanitizeTaskId(rawTaskId);
    const reprocessTrigger =
      (formData.get('reprocessTrigger') as string | null)?.trim() || 'INITIAL_CAPTURE';
    activeTaskId = !previewOnly ? taskId : '';
    activeReprocessTrigger = reprocessTrigger;
    const explicitSiteId = (formData.get('explicitSiteId') as string | null)?.trim() || null;
    const explicitSiteName = (formData.get('explicitSiteName') as string | null)?.trim() || null;
    const explicitDocType = (formData.get('explicitDocType') as string | null)?.trim() || null;
    const driverSubmissionMode =
      (formData.get('driverSubmissionMode') as string | null)?.trim() || null;
    const explicitEventDate = (formData.get('explicitEventDate') as string | null)?.trim() || null;
    const explicitWzRef = (formData.get('explicitWzRef') as string | null)?.trim() || null;
    const submittedByUid =
      (formData.get('submittedByUid') as string | null)?.trim() || authResult.actor?.uid || null;
    const driverName = (formData.get('driverName') as string | null)?.trim() || 'Kierowca';
    const driverNoteComment =
      (formData.get('driverNoteComment') as string | null)?.trim() || '';
    const driverAudioTranscript =
      (formData.get('driverAudioTranscript') as string | null)?.trim() || '';
    const preParsedPayloadsRaw = formData.get('preParsedPayloads') as string | null;

    const files = formData
      .getAll('files')
      .concat(formData.getAll('file'))
      .filter((f): f is File => f instanceof File && f.size > 0);

    // Idempotentność: jeśli zadanie `taskId` zakończyło się już wcześniej, zwróć zapisany wynik bez ponownego OCR
    if (!previewOnly && taskId && reprocessTrigger !== 'BIURO_CLOUD_REPROCESS') {
      const existingTask = await getIngestTask(taskId).catch(() => null);
      if (
        existingTask &&
        (existingTask.status === 'COMPLETED' || existingTask.status === 'NEEDS_BIURO_REVIEW') &&
        existingTask.cachedIngestResponse
      ) {
        return NextResponse.json({
          ...existingTask.cachedIngestResponse,
          idempotent_replay: true,
        });
      }
    }

    const uploader = await resolveUploaderAndManager(submittedByUid, explicitSiteId, driverName);

    // Storage-First: przed uruchomieniem ciężkiego OCR zapisz surowy plik w Storage i podepnij do `ingest_tasks/{taskId}`
    let preUploadedStorageInfo: { storagePath: string; fileName: string; mimeType: string } | null = null;
    if (!previewOnly && files.length > 0 && taskId) {
      preUploadedStorageInfo = await uploadPrimaryFileToStorage(
        files,
        explicitDocType,
        explicitEventDate,
        explicitWzRef || taskId
      );
      await markIngestTaskProcessing(taskId, {
        source: reprocessTrigger === 'BIURO_CLOUD_REPROCESS' ? undefined : 'ANDROID_APP',
        mode: explicitDocType === 'WZ' ? 'WZ' : 'FAKTURA',
        submittedByUid: uploader.uid,
        submittedByName: uploader.fullName,
        siteId: explicitSiteId,
        siteName: explicitSiteName,
        eventDate: explicitEventDate,
        wzRef: explicitWzRef,
        driverSubmissionMode,
        driverNoteComment,
        pageCount: files.length,
        fileNames: files.map((f) => f.name),
        stagedFiles: preUploadedStorageInfo ? [preUploadedStorageInfo] : [],
        trigger: reprocessTrigger,
        stage: 'OCR_PIPELINE',
      }).catch(() => {});
    } else if (!previewOnly && taskId) {
      await markIngestTaskProcessing(taskId, {
        mode: explicitDocType === 'WZ' ? 'WZ' : 'FAKTURA',
        submittedByUid: uploader.uid,
        submittedByName: uploader.fullName,
        siteId: explicitSiteId,
        siteName: explicitSiteName,
        eventDate: explicitEventDate,
        wzRef: explicitWzRef,
        driverSubmissionMode,
        driverNoteComment,
        trigger: reprocessTrigger,
        stage: 'OCR_PIPELINE',
      }).catch(() => {});
    }

    let payloads: CanonicalIngestPayload[] = [];
    const extractedDocs: ExtractedFinancialDocument[] = [];
    const agentResults: AgentAnalysisResult[] = [];
    const fileBuffersForBackground: Array<{ base64: string; mimeType: string; fileName: string }> = [];
    let cachedSites: ConstructionSite[] = [];
    let cachedTemplates: ContractorTemplate[] = [];
    let resolvedDefaultOcrEngine: 'standard' | 'docling' = 'standard';
    let anyDeferredSchema = false;

    if (preParsedPayloadsRaw) {
      try {
        const parsed = JSON.parse(preParsedPayloadsRaw);
        if (Array.isArray(parsed)) {
          payloads = parsed;
        }
      } catch {
        // fallback to AI extraction below
      }
    }

    // Jeśli telefon przysłał preParsedPayloads po podglądzie (DOC_PREVIEW), odzyskaj 100% oryginalny
    // wynik FinTable (document, mathReport, generatedTemplate, vatBuckets, kolumny wirtualne) z plac_preview_cache,
    // aby nie zgadywać VAT/trybu liczenia i zachować dokładnie ten sam wynik co "Wgraj dokument" na stronie!
    if (!previewOnly && payloads.length > 0) {
      for (let i = 0; i < payloads.length; i++) {
        const p = payloads[i];
        const ingestId = typeof p?.meta?.ingest_id === 'string' ? p.meta.ingest_id.trim() : '';
        const normDocNo = String(p?.document?.number || explicitWzRef || '')
          .trim()
          .toUpperCase();
        let cachedData: Record<string, unknown> | null = null;
        let cachedDocIdToDelete: string | null = null;

        if (ingestId) {
          const safeCacheId = sanitizeDocId(ingestId);
          const snap = await adminDb
            .collection('plac_preview_cache')
            .doc(safeCacheId)
            .get()
            .catch(() => null);
          if (snap?.exists) {
            cachedData = snap.data() as Record<string, unknown>;
            cachedDocIdToDelete = safeCacheId;
          }
        }

        if (!cachedData && normDocNo) {
          const qSnap = await adminDb
            .collection('plac_preview_cache')
            .where('docNumberNormalized', '==', normDocNo)
            .limit(5)
            .get()
            .catch(() => null);
          if (qSnap && !qSnap.empty) {
            const sorted = qSnap.docs
              .map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
              .sort((a, b) =>
                String(b.data.createdAtIso || '').localeCompare(String(a.data.createdAtIso || ''))
              );
            const best =
              sorted.find((x) => !uploader.uid || x.data.submittedByUid === uploader.uid) ||
              sorted[0];
            if (best) {
              cachedData = best.data;
              cachedDocIdToDelete = best.id;
            }
          }
        }

        if (cachedData?.document && cachedData?.mathReport && cachedData?.generatedTemplate) {
          const restoredDoc = cachedData.document as ExtractedFinancialDocument;
          // Zachowaj ewentualną ręczną korektę numeru dokumentu wpisaną przez użytkownika na telefonie
          if (p.document?.number && p.document.number.trim()) {
            restoredDoc.documentNumber = p.document.number.trim();
          }
          extractedDocs[i] = restoredDoc;
          agentResults[i] = {
            document: restoredDoc,
            mathReport: cachedData.mathReport as AgentAnalysisResult['mathReport'],
            generatedTemplate: cachedData.generatedTemplate as ContractorTemplate,
            matchedExistingTemplateId:
              (cachedData.matchedExistingTemplateId as string | null) ?? null,
            trace: Array.isArray(cachedData.trace)
              ? (cachedData.trace as AgentAnalysisResult['trace'])
              : [],
            modelStrategy: String(cachedData.modelStrategy || 'plac-fast-path'),
            totalDurationMs:
              typeof cachedData.totalDurationMs === 'number' ? cachedData.totalDurationMs : 0,
            routingPath:
              (cachedData.routingPath as AgentAnalysisResult['routingPath']) || 'FAST_PATH',
            routerDiagnostics:
              cachedData.routerDiagnostics as AgentAnalysisResult['routerDiagnostics'],
          };
          if (cachedDocIdToDelete) {
            void adminDb
              .collection('plac_preview_cache')
              .doc(cachedDocIdToDelete)
              .delete()
              .catch(() => {});
          }
        }
      }
    }

    if (payloads.length === 0) {
      if (files.length === 0) {
        return NextResponse.json({ error: 'Brak plików do analizy.' }, { status: 400 });
      }
      const [sites, knownTemplates, defaultOcrEngine, gatekeeperCategories] = await Promise.all([
        loadActiveSites(),
        loadKnownTemplates(),
        loadDefaultOcrEngine(),
        loadFreshGatekeeperCategoriesFromFirestore(),
      ]);
      cachedSites = sites;
      cachedTemplates = knownTemplates;
      resolvedDefaultOcrEngine = defaultOcrEngine;

      for (const file of files) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const base64 = buffer.toString('base64');
        const mimeType = file.type || 'image/jpeg';
        const fileName = file.name || 'dokument.jpg';
        fileBuffersForBackground.push({ base64, mimeType, fileName });

        let mobileGkClassification = null;
        try {
          const gkRes = await runIngestGatekeeper({
            imageBase64: base64,
            mimeType,
            fileName,
            categories: gatekeeperCategories,
          });
          mobileGkClassification = gkRes.classification;
          if (gkRes.classification.confidence < GATEKEEPER_CONFIDENCE_THRESHOLD) {
            await notifyBiuroLowConfidenceViaMessenger({
              senderUid: uploader.operatorProfile.id,
              senderName: uploader.operatorProfile.name,
              senderRole: uploader.operatorProfile.role,
              fileName,
              rawTitleFromDoc: gkRes.classification.rawTitleFromDoc,
              primaryLabel: gkRes.classification.categoryLabel,
              confidence: gkRes.classification.confidence,
              proposedDrawer:
                gkRes.decisionPayload?.lowConfidenceProposal?.proposedDrawer ||
                gkRes.classification.drawer,
              siteName: explicitSiteName || undefined,
            }).catch(() => {});
          }
        } catch (gkErr) {
          console.warn('[/api/plac/ingest] Gatekeeper fallback:', gkErr);
        }

        const agentRes =
          defaultOcrEngine === 'docling'
            ? await runDoclingFinancialDocumentAgent({
                imageBase64: base64,
                mimeType,
                fileName,
                knownTemplates,
                constructionSites: sites,
                preselectedSiteId: explicitSiteId || undefined,
                strategy: 'economical',
                uploadedBy: uploader.operatorProfile,
                allowContextSpecialistHandoff: false,
                fastPathOnly: previewOnly,
              })
            : await runFinancialDocumentAgent({
                imageBase64: base64,
                mimeType,
                knownTemplates,
                constructionSites: sites,
                strategy: 'economical',
                uploadedBy: uploader.operatorProfile,
                fastPathOnly: previewOnly,
              });

        if (mobileGkClassification) {
          agentRes.document.gatekeeperClassification = mobileGkClassification;
          if (agentRes.incomingDocumentRecord) {
            agentRes.incomingDocumentRecord.meta.klasyfikacjaBramkarza = mobileGkClassification;
          }
        }

        agentResults.push(agentRes);
        extractedDocs.push(agentRes.document);
        if (agentRes.deferredToBiuroSchema) {
          anyDeferredSchema = true;
        }
        payloads.push(
          mapFintableToCanonical(agentRes.document, {
            explicitDocType,
            explicitSiteId,
            explicitSiteName,
            explicitEventDate,
            explicitWzRef,
            driverSubmissionMode,
            executionTimeMs: Date.now() - startedAt,
          })
        );
      }
    }

    if (previewOnly) {
      // Unknown / new schema -> immediately save to Storage & Firestore so phone doesn't wait 60s!
      if (anyDeferredSchema) {
        const storageInfo = await uploadPrimaryFileToStorage(
          files,
          explicitDocType,
          explicitEventDate,
          payloads[0]?.document?.number || explicitWzRef
        );
        const persisted = await persistDocuments({
          payloads,
          extractedDocs,
          agentResults,
          isDeferredSchema: true,
          uploader,
          storageInfo,
          explicitSiteId,
          explicitSiteName,
          explicitEventDate,
          driverSubmissionMode,
          driverNoteComment,
          driverAudioTranscript,
        });

        // Uruchom pełną analizę FinTable (budowanie schematu + wyliczenie wszystkich pozycji i kwot)
        // automatycznie w tle po wysłaniu odpowiedzi na telefon (zero czekania na budowie!).
        after(async () => {
          for (let idx = 0; idx < fileBuffersForBackground.length; idx++) {
            const targetFtId = persisted.createdDocIds[idx];
            const targetAuditId = persisted.createdAuditIds[idx];
            const fb = fileBuffersForBackground[idx];
            if (!targetFtId || !fb) continue;

            try {
              const fullRes =
                resolvedDefaultOcrEngine === 'docling'
                  ? await runDoclingFinancialDocumentAgent({
                      imageBase64: fb.base64,
                      mimeType: fb.mimeType,
                      fileName: fb.fileName,
                      knownTemplates: cachedTemplates,
                      constructionSites: cachedSites,
                      preselectedSiteId: explicitSiteId || undefined,
                      strategy: 'economical',
                      uploadedBy: uploader.operatorProfile,
                      allowContextSpecialistHandoff: false,
                      fastPathOnly: false,
                    })
                  : await runFinancialDocumentAgent({
                      imageBase64: fb.base64,
                      mimeType: fb.mimeType,
                      knownTemplates: cachedTemplates,
                      constructionSites: cachedSites,
                      strategy: 'economical',
                      uploadedBy: uploader.operatorProfile,
                      fastPathOnly: false,
                    });

              const doneIso = new Date().toISOString();
              const existingSnap = await adminDb
                .collection('fintable_documents')
                .doc(targetFtId)
                .get()
                .catch(() => null);
              const existingData = existingSnap?.exists
                ? (existingSnap.data() as Record<string, unknown>)
                : null;
              const existingObieg = existingData?.obiegPodpisow as
                | IncomingDocumentRecord['obiegPodpisow']
                | undefined;
              const existingPola = (existingData?.polaDodatkowe || {}) as Record<
                string,
                string | number | boolean | null
              >;

              const fullRecord = buildIncomingDocumentRecord({
                document: fullRes.document,
                mathReport: fullRes.mathReport,
                template: fullRes.generatedTemplate,
                routingPath: fullRes.routingPath ?? 'FIRST_SCAN_HEAVY',
                modelStrategy: fullRes.modelStrategy,
                routerDiagnostics: fullRes.routerDiagnostics ?? {
                  nipMatched: Boolean(fullRes.document.seller.nip),
                  matchedNip: fullRes.document.seller.nip || null,
                  supplierSource: fullRes.document.seller.nip ? 'NIP_EXACT' : 'NAME_FALLBACK',
                  docTypeStatus: 'MATCHED',
                  headerFingerprintMatched: false,
                },
                processedAtIso: doneIso,
                uploadedBy: uploader.operatorProfile,
                assignedSite: explicitSiteId
                  ? {
                      id: explicitSiteId,
                      name: explicitSiteName || explicitSiteId,
                      aliases: [],
                      ...(uploader.assignedSiteManagerName
                        ? { managerName: uploader.assignedSiteManagerName }
                        : {}),
                    }
                  : null,
                agentTrace: fullRes.trace,
                totalDurationMs: fullRes.totalDurationMs,
              });

              fullRecord.meta.documentId = targetFtId;
              if (storageInfo) {
                fullRecord.meta.originalFileName = storageInfo.fileName;
                fullRecord.meta.originalMimeType = storageInfo.mimeType;
              }
              if (
                existingObieg &&
                (existingPola?.zrodloTerenowe === 'DRIVER_APP' ||
                  existingObieg.status === 'PODPISANY_AUTOMATYCZNIE' ||
                  existingObieg.status === 'PODPISANY_RECZNIE' ||
                  existingObieg.status === 'NIE_WYMAGA_PODPISU' ||
                  existingObieg.status === 'ZAKWESTIONOWANY')
              ) {
                fullRecord.obiegPodpisow = existingObieg;
              } else if (existingObieg) {
                fullRecord.obiegPodpisow = existingObieg;
              }
              fullRecord.polaDodatkowe = {
                ...fullRecord.polaDodatkowe,
                ...existingPola,
                needsSchemaBuilding: false,
                biuroNeedsConfirmation: true,
                aiProcessingStatus: 'NEEDS_BIURO_CONFIRMATION',
                backgroundCompletedAtIso: doneIso,
              };

              await adminDb
                .collection('fintable_documents')
                .doc(targetFtId)
                .set(
                  stripUndefinedDeep({
                    ...fullRecord,
                    updated_at: doneIso,
                  }),
                  { merge: true }
                );

              if (targetAuditId) {
                await adminDb
                  .collection('documentAudits')
                  .doc(targetAuditId)
                  .set(
                    stripUndefinedDeep({
                      documentNumber: fullRes.document.documentNumber || targetFtId,
                      contractorNip: normalizeNip(fullRes.document.seller.nip || '').slice(0, 20),
                      contractorName: (fullRes.document.seller.name || 'Nieznany').slice(0, 200),
                      templateId: fullRes.generatedTemplate.id || 'plac_auto_schema',
                      mathVerified: fullRes.mathReport.isVerified,
                      mathSummary: fullRes.mathReport.summaryMessage.slice(0, 600),
                      totalNet: fullRes.mathReport.computedTotalNet || fullRes.document.summary.totalNet,
                      totalVat: fullRes.mathReport.computedTotalVat || fullRes.document.summary.totalVat,
                      totalGross: fullRes.mathReport.computedTotalGross || fullRes.document.summary.totalGross,
                      lineItemCount: fullRes.document.lineItems.length,
                      needsSchemaBuilding: false,
                      biuroNeedsConfirmation: true,
                      approvalStatus: 'WAITING_BIURO',
                      items: fullRes.document.lineItems.map((it, li) => ({
                        lp: it.lineNo || li + 1,
                        raw_name: it.productName,
                        quantity: it.quantity,
                        raw_unit: it.unit || 'szt',
                        unit_price_net: it.unitNetPrice ?? null,
                        total_net: it.netValue ?? null,
                        vat_rate: it.vatRateDecimal ?? null,
                      })),
                      updated_at_iso: doneIso,
                    }),
                    { merge: true }
                  );
              }

              // Zapisz lub zaktualizuj wzorzec w contractorTemplates (w tym promocję DRAFT -> ACTIVE po weryfikacji!)
              const tpl = fullRes.generatedTemplate;
              const tplNip = normalizeNip(tpl?.contractorNip || fullRes.document.seller.nip || '');
              if (tpl && tplNip.length === 10 && tpl.columns.length > 0) {
                const safeTplId = sanitizeDocId(tpl.id || `tpl_${tplNip}_${tpl.documentType}`);
                const existingTpl = await adminDb
                  .collection('contractorTemplates')
                  .doc(safeTplId)
                  .get()
                  .catch(() => null);
                const existingData = existingTpl?.exists
                  ? (existingTpl.data() as Record<string, unknown>)
                  : null;
                const existingVersioning = (
                  (existingData?.extractionRules as Record<string, unknown> | undefined)?.versioning ??
                  {}
                ) as { lifecycleStatus?: string; verifiedDocumentCount?: number };
                const newStatus = tpl.extractionRules?.versioning?.lifecycleStatus ?? 'DRAFT';
                const newVerifiedCount = tpl.extractionRules?.versioning?.verifiedDocumentCount ?? 1;
                const shouldUpsertTemplate =
                  !existingTpl?.exists ||
                  (existingVersioning.lifecycleStatus === 'DRAFT' &&
                    (newStatus === 'ACTIVE' ||
                      newVerifiedCount > Number(existingVersioning.verifiedDocumentCount ?? 0)));

                if (shouldUpsertTemplate) {
                  await adminDb
                    .collection('contractorTemplates')
                    .doc(safeTplId)
                    .set(
                      stripUndefinedDeep({
                        ownerId: uploader.uid || 'system',
                        contractorNip: tplNip,
                        contractorName: (tpl.contractorName || fullRes.document.seller.name || '').slice(0, 200),
                        documentType:
                          tpl.documentType === 'FAKTURA_ZALICZKOWA' ? 'FAKTURA_VAT' : tpl.documentType,
                        templateName: (tpl.templateName || `${fullRes.document.seller.name} (${tpl.documentType})`).slice(0, 160),
                        verbalDescription: (tpl.verbalDescription || '').slice(0, 2000),
                        mathMode: tpl.mathMode,
                        vatAggregationMode: tpl.vatAggregationMode,
                        columns: tpl.columns.slice(0, 24),
                        extractionRules: {
                          ...tpl.extractionRules,
                          ...(tpl.mathProfile ? { mathProfile: tpl.mathProfile } : {}),
                        },
                        sampleCount: Math.max(Number(existingData?.sampleCount ?? 0) + 1, tpl.sampleCount ?? 1),
                        ...(!existingTpl?.exists ? { createdAt: FieldValue.serverTimestamp() } : {}),
                        updatedAt: FieldValue.serverTimestamp(),
                      }),
                      { merge: true }
                    )
                    .catch(() => {});
                }
              }
            } catch (bgErr) {
              console.error('[plac/ingest background analysis] Error:', bgErr);
              await adminDb
                .collection('fintable_documents')
                .doc(targetFtId)
                .set(
                  {
                    polaDodatkowe: {
                      aiProcessingStatus: 'BACKGROUND_ERROR',
                      needsSchemaBuilding: true,
                      biuroNeedsConfirmation: true,
                    },
                  },
                  { merge: true }
                )
                .catch(() => {});
            }
          }
        });

        return NextResponse.json({
          success: true,
          deferred_to_biuro_schema: true,
          fast_path: false,
          auto_signed: uploader.isAssignedSiteManager,
          assigned_manager_name: uploader.assignedSiteManagerName || null,
          data: payloads[0] || null,
          extra_payloads: payloads.slice(1),
          queued_for_biuro_count: persisted.queuedForBiuroCount,
          reconciled_delivery: {
            reconciliation_id: persisted.createdDocIds[0] || null,
          },
          recovery_queue_id: persisted.createdAuditIds[0] || null,
          extracted_numbers: persisted.extractedNumbers,
          a2a_meta: { vendor_checks: [] },
        });
      }

      // Known schema -> Fast-Path succeeded in Flash (~3-5s), cache full FinTable result
      // so final confirmation (previewOnly=false) persists the EXACT FinTable document/math/template!
      for (let i = 0; i < payloads.length; i++) {
        const p = payloads[i];
        const aRes = agentResults[i];
        if (!p || !aRes) continue;
        const safeCacheId = sanitizeDocId(p.meta.ingest_id);
        const normDocNo = String(aRes.document.documentNumber || p.document.number || '')
          .trim()
          .toUpperCase();
        await adminDb
          .collection('plac_preview_cache')
          .doc(safeCacheId)
          .set(
            stripUndefinedDeep({
              submittedByUid: uploader.uid || null,
              docNumberNormalized: normDocNo,
              document: aRes.document,
              mathReport: aRes.mathReport,
              generatedTemplate: aRes.generatedTemplate,
              matchedExistingTemplateId: aRes.matchedExistingTemplateId ?? null,
              trace: aRes.trace ?? [],
              totalDurationMs: aRes.totalDurationMs ?? 0,
              routingPath: aRes.routingPath ?? 'FAST_PATH',
              modelStrategy: aRes.modelStrategy,
              routerDiagnostics: aRes.routerDiagnostics,
              createdAtIso: new Date().toISOString(),
            })
          )
          .catch(() => {});
      }

      return NextResponse.json({
        success: true,
        deferred_to_biuro_schema: false,
        fast_path: true,
        auto_signed: uploader.isAssignedSiteManager,
        assigned_manager_name: uploader.assignedSiteManagerName || null,
        data: payloads[0] || null,
        extra_payloads: payloads.slice(1),
        a2a_meta: { vendor_checks: [] },
      });
    }

    // Final submission (after DOC_PREVIEW confirmation or offline queue sync)
    const storageInfo =
      preUploadedStorageInfo ??
      (await uploadPrimaryFileToStorage(
        files,
        explicitDocType,
        explicitEventDate,
        payloads[0]?.document?.number || explicitWzRef
      ));
    const persisted = await persistDocuments({
      payloads,
      extractedDocs,
      agentResults,
      isDeferredSchema: anyDeferredSchema,
      uploader,
      storageInfo,
      explicitSiteId,
      explicitSiteName,
      explicitEventDate,
      driverSubmissionMode,
      driverNoteComment,
      driverAudioTranscript,
    });

    const responsePayload: Record<string, unknown> = {
      success: true,
      deferred_to_biuro_schema: anyDeferredSchema,
      auto_signed: uploader.isAssignedSiteManager,
      assigned_manager_name: uploader.assignedSiteManagerName || null,
      data: payloads[0] || null,
      extra_payloads: payloads.slice(1),
      queued_for_biuro_count: persisted.queuedForBiuroCount,
      reconciled_delivery: {
        reconciliation_id: persisted.createdDocIds[0] || null,
      },
      recovery_queue_id: persisted.queuedForBiuroCount > 0 ? persisted.createdAuditIds[0] : null,
      extracted_numbers: persisted.extractedNumbers,
    };

    if (activeTaskId) {
      await markIngestTaskCompleted(activeTaskId, {
        status: persisted.queuedForBiuroCount > 0 ? 'NEEDS_BIURO_REVIEW' : 'COMPLETED',
        trigger: activeReprocessTrigger,
        resultDocumentId: persisted.createdDocIds[0] || null,
        resultAuditId: persisted.createdAuditIds[0] || null,
        extractedDocNumber: persisted.extractedNumbers[0] || null,
        contractorName: payloads[0]?.document?.seller?.name || null,
        totalGross:
          typeof payloads[0]?.totals?.total_gross === 'number'
            ? payloads[0].totals.total_gross
            : null,
        durationMs: Date.now() - startedAt,
        cachedIngestResponse: responsePayload,
      }).catch(() => {});
    }

    return NextResponse.json(responsePayload);
  } catch (error) {
    console.error('[/api/plac/ingest] Error:', error);
    const errMsg = error instanceof Error ? error.message : 'Błąd przetwarzania dokumentu.';
    if (activeTaskId) {
      await markIngestTaskAttemptError(activeTaskId, {
        status: 'FAILED',
        trigger: activeReprocessTrigger,
        stage: 'OCR_PIPELINE',
        errorMessage: errMsg,
        httpStatus: 500,
        durationMs: Date.now() - startedAt,
      }).catch(() => {});
    }
    return NextResponse.json({ error: errMsg }, { status: 500 });
  }
}
