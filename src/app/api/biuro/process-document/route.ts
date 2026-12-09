// src/app/api/biuro/process-document/route.ts
//
// Główny Endpoint Pełnej Orkiestracji A2A (Moduł 1 + Moduł 2 w Jednym Potoku)
//
// Schemat przepływu Agent-to-Agent (8 Agentów Wykonawczych):
// 1. IngestionRouterAgent   -> identyfikacja MIME i sygnatur, wybór agenta roboczego
// 2. Worker Agent           -> KSeF (XML) | FastPath (Digital PDF) | Vision (Skan) | Audio (STT)
// 3. GatekeeperAgent        -> walidacja syntaktyczna i matematyczna sum
// 4. A2A Handshake Fallback -> w razie potrzeby przekazanie FastPath do Vision
// 5. VendorMemoryAgent      -> dialekt NIP hurtowni (Fast Cache RAM: 0 ms)
// 6. DimensionalDiscovery   -> geometria fizyczna i pętla samouczenia
// 7. DeterministicMath      -> bankowe przeliczenia bez halucynacji LLM (Decimal.js)
// 8. DualUnitEngine         -> nienaruszalny stan Tor RAW + Tor NORMALIZED
// 9. VoiceAnchorMatcher     -> weryfikacja sumy kontrolnej wierszy i towaru kotwiczącego
// 10. ReconciledDelivery    -> utrwalenie w kolekcji Firestore `reconciled_deliveries`

import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { IngestionRouterAgent } from '@/lib/biuro/ingestion/router.agent';
import { KsefWorkerAgent } from '@/lib/biuro/ingestion/workers/ksef.agent';
import { FastPathWorkerAgent } from '@/lib/biuro/ingestion/workers/fast-path.agent';
import { VisionWorkerAgent } from '@/lib/biuro/ingestion/workers/vision.agent';
import { AudioWorkerAgent } from '@/lib/biuro/ingestion/workers/audio.agent';
import { GatekeeperAgent } from '@/lib/biuro/ingestion/gatekeeper.agent';
import { Module2Orchestrator } from '@/lib/biuro/normalization/module2-orchestrator';
import { KSeFReconciler, DriverNoteCandidate } from '@/lib/biuro/normalization/ksef-reconciler';
import { runAutonomousReconciliationOrchestrator } from '@/lib/biuro/normalization/reconciliation-orchestrator.agent';
import type { VendorBillingHints } from '@/types/biuro/recoveryQueue.types';
import { buildInvoiceDocId, resolveInvoiceDocRef } from '@/lib/biuro/normalization/invoice-id';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { findBestDriverNoteForWz } from '@/lib/biuro/normalization/driver-note-matcher';
import { reconcilePendingInvoicesForVendor } from '@/lib/biuro/normalization/reconcile-pending-invoices';
import {
  applyInvoiceAllocationsToDeliveries,
  resolveInvoiceSiteForAllocation,
  rollbackInvoiceAllocationsFromDeliveries,
} from '@/lib/biuro/normalization/delivery-allocations';
import { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import { getTodayWarsaw } from '@/lib/biuro/date-utils';
import { evaluatePostCloseImpact } from '@/lib/biuro/month-closing';
import { recordBlackboxEvent } from '@/lib/biuro/blackbox-ledger';
import { BiuroMatchingPolicy, DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import type { VendorNaturalRule } from '@/types/biuro/vendorRule.types';
import type { VendorCatalogItem } from '@/types/biuro/vendorCatalog.types';
import { adminDb, adminStorage } from '@/lib/firebase/admin';
import { BiuroLogger } from '@/lib/biuro/biuro-logger';
import { generateBatchEmbeddings } from '@/lib/biuro/normalization/item-embedding.service';
import { splitPdfIntoPageBuffers, mergePdfPageBuffers, mergeImagesToPdfBuffer } from '@/lib/pdf/pdf-page-splitter';
import {
  createPendingSiteExpense,
  detectRepairIntentFromNote,
  syncLinkedSiteExpensesAmount,
} from '@/lib/biuro/site-expense-sync';
import { matchSiteFromHint, type SiteAliasRule, type SiteRecord } from '@/lib/biuro/site-matcher';
import { loadSiteAliases } from '@/lib/biuro/site-aliases';
import { SiteRepeaterAgent } from '@/lib/biuro/ingestion/workers/site-repeater.agent';
import { extractFullTextFromPdf } from '@/lib/pdf/pdf-fast-extractor';
import { cleanupExpiredBiuroOriginals } from '@/lib/biuro/storage-cleanup';
import { uploadHdOriginalToGoogleDrive } from '@/lib/biuro/google-drive-storage';
import { DeterministicMathEngine } from '@/lib/biuro/normalization/deterministic-math.engine';
import { evaluateIngestionGate } from '@/lib/biuro/ingestion-gate';
import { buildDraftContractFromPayload, enqueueRecoveryItem } from '@/lib/biuro/recovery-queue.service';
import type { BiuroUploadMode, DriverSubmissionMode } from '@/types/biuro/recoveryQueue.types';
import { recordDriverWzVendorSiteHint } from '@/lib/biuro/vendor-site-aliases.service';
import { enqueueDocumentForV2Enrichment } from '@/lib/biuro/v2/enrichment-queue.service';

function resolveEffectiveTotalNet(payload: CanonicalIngestPayload): number {
  const rawTotal = payload.totals?.total_net;
  if (rawTotal !== null && rawTotal !== undefined && rawTotal > 0) {
    return DeterministicMathEngine.roundCurrency(rawTotal);
  }
  const sum = (payload.items || []).reduce((acc, it) => {
    const lineNet =
      it.total_net !== null && it.total_net !== undefined && it.total_net > 0
        ? it.total_net
        : (it.quantity || 0) * (it.unit_price_net || 0);
    return acc + (lineNet > 0 ? lineNet : 0);
  }, 0);
  return DeterministicMathEngine.roundCurrency(sum);
}

export const runtime = 'nodejs';
export const maxDuration = 300;

interface ProcessedDocResult {
  payload: CanonicalIngestPayload;
  reconciledDelivery: ReconciledDelivery | null;
  invoiceReconciliation: KSeFMatchResult | null;
  documentNumber: string | null;
  documentType: string;
  documentCategory: string;
  status: string;
  recoveryQueueId?: string | null;
  queueReasons?: string[];
  siteExpenseId?: string | null;
}

async function uploadBiuroOriginal(params: {
  buffer: Buffer;
  docType: string;
  docNumber: string;
  fileName: string;
  mimeType: string;
  runId: string;
}): Promise<ReconciledDelivery['metadata']['source_file'] | undefined> {
  try {
    const now = new Date();
    const yyyyMm = now.toISOString().slice(0, 7);
    const expiresAt = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000).toISOString();
    const prefix = params.docType === 'FAKTURA' ? 'FV' : 'WZ';
    const cleanId = (params.docNumber || `DOC-${Date.now()}`).replace(/[^A-Za-z0-9]/g, '_');
    const lowerName = (params.fileName || '').toLowerCase();
    let ext = 'pdf';
    if (params.mimeType === 'image/png' || lowerName.endsWith('.png')) ext = 'png';
    else if (params.mimeType?.startsWith('image/') || lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) ext = 'jpg';

    const uniqueSuffix = `${params.runId}_${Math.floor(Math.random() * 1000)}`;
    const storagePath = `biuro_originals/${yyyyMm}/${prefix}_${cleanId}_${uniqueSuffix}.${ext}`;
    const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
    const effectiveMime =
      ext === 'png' ? 'image/png' : ext === 'jpg' ? 'image/jpeg' : 'application/pdf';

    await adminStorage.bucket(bucketName).file(storagePath).save(params.buffer, {
      contentType: effectiveMime,
      resumable: false,
    });

    // Równoległy zapis oryginału do wieczystego archiwum na zwykłym Google Drive (jeśli podpięty w Ustawieniach)
    let driveFileId: string | null = null;
    let driveWebViewLink: string | null = null;
    try {
      const driveRes = await uploadHdOriginalToGoogleDrive({
        buffer: params.buffer,
        fileName: `${prefix}_${cleanId}.${ext}`,
        mimeType: effectiveMime,
        docType: params.docType,
        yyyyMm,
      });
      if (driveRes) {
        driveFileId = driveRes.driveFileId;
        driveWebViewLink = driveRes.webViewLink;
      }
    } catch (driveErr) {
      console.warn('[uploadBiuroOriginal] Google Drive archive warning (Storage OK):', driveErr);
    }

    return {
      storage_path: storagePath,
      file_name: params.fileName,
      mime_type: effectiveMime,
      uploaded_at: now.toISOString(),
      expires_at: expiresAt,
      hd_quality_status: driveFileId ? 'ORIGINAL_HD' : 'PREVIEW_2400',
      ...(driveFileId ? { drive_file_id: driveFileId } : {}),
      ...(driveWebViewLink ? { drive_web_view_link: driveWebViewLink } : {}),
    };
  } catch (err: unknown) {
    console.warn('[uploadBiuroOriginal] Błąd zapisu oryginału do Storage:', err);
    await BiuroLogger.log({
      run_id: params.runId,
      file_name: params.fileName,
      step: 'STORAGE_UPLOAD_WARN',
      level: 'WARN',
      message: `Nie udało się zapisać oryginału w Storage (dokument zaksięgowano normalnie): ${err instanceof Error ? err.message : String(err)}`,
    });
    return undefined;
  }
}

async function processCanonicalDocument(
  payload: CanonicalIngestPayload,
  opts: {
    runId: string;
    fileNameForLog: string;
    driverNoteText: string;
    vendorRules: VendorNaturalRule[];
    policy: BiuroMatchingPolicy;
    driverNotes: DriverNoteCandidate[];
    sites: SiteRecord[];
    siteAliases: SiteAliasRule[];
    usedSiteRepeater?: boolean;
    repeaterConfidence?: number;
    sourceFile?: ReconciledDelivery['metadata']['source_file'];
    explicitSiteId?: string | null;
    explicitSiteName?: string | null;
    driverConfirmedPhoto?: boolean;
    driverNoteComment?: string | null;
    driverName?: string | null;
    forcedDirectNoWz?: boolean;
    detectedDiscountOrTransportNet?: number | null;
  }
): Promise<ProcessedDocResult> {
  const {
    runId,
    fileNameForLog,
    driverNoteText,
    vendorRules,
    policy,
    driverNotes,
    sites,
    siteAliases,
    usedSiteRepeater,
    repeaterConfidence,
    sourceFile,
    explicitSiteId,
    explicitSiteName,
    driverConfirmedPhoto,
    driverNoteComment,
    driverName,
    forcedDirectNoWz,
    detectedDiscountOrTransportNet,
  } = opts;
  let reconciledDelivery: ReconciledDelivery | null = null;
  let invoiceReconciliation: KSeFMatchResult | null = null;

  if (payload.document?.type === 'FAKTURA' || payload.document?.type === 'FAKTURA_KORYGUJACA') {
    const invStart = performance.now();
    const sanitizedNip = (payload.document.seller?.nip || '').replace(/\D/g, '');
    const sellerUpper = (payload.document.seller?.name || '').toUpperCase();
    const matchedVendorRule = vendorRules.find(r =>
      (r.vendor_nip && sanitizedNip && r.vendor_nip.replace(/\D/g, '') === sanitizedNip) ||
      (r.vendor_name_pattern && sellerUpper.includes(r.vendor_name_pattern.toUpperCase()))
    );
    const invoiceNumber = payload.document.number || `FV-${Date.now()}`;
    const resolvedInvRef = await resolveInvoiceDocRef(sanitizedNip, invoiceNumber);
    const cleanInvId = resolvedInvRef.docId;
    const invDocRef = resolvedInvRef.ref;
    const invoiceCategory =
      matchedVendorRule?.wz_mode === 'SUBCONTRACTOR_SERVICE'
        ? 'SUBCONTRACTOR_SERVICE'
        : payload.document.invoice_category || 'MATERIAL_PURCHASE';

    const siteMatch =
      explicitSiteId && explicitSiteName
        ? {
          status: 'MATCHED' as const,
          rawSiteHint: explicitSiteName,
          matchedSiteId: explicitSiteId,
          matchedSiteName: explicitSiteName,
          candidates: [{ id: explicitSiteId, name: explicitSiteName }],
          confidence: 100,
          match_method: 'DRIVER_APP_SELECTED',
        }
        : matchSiteFromHint(payload.document.target_site_hint, sites, siteAliases);
    let siteMatchConfidence = siteMatch.confidence ?? 0;
    let siteMatchMethod: string = siteMatch.match_method ?? 'UNMATCHED';
    if (!explicitSiteId && usedSiteRepeater && siteMatch.status === 'MATCHED') {
      const repPct = Math.round((repeaterConfidence ?? 0.7) * 100);
      siteMatchConfidence = Math.min(siteMatchConfidence, repPct);
      siteMatchMethod = 'REPEATER';
    }
    let existingInvData: KSeFMatchResult | undefined;
    let existingManagerSig: KSeFMatchResult['manager_signature'] | undefined;
    try {
      const existingInvSnap = resolvedInvRef.snap;
      if (existingInvSnap.exists) {
        existingInvData = existingInvSnap.data() as KSeFMatchResult;
        existingManagerSig = existingInvData?.manager_signature;
      } else if (payload.document.ksef_id) {
        // D6: Idempotentny duplikat KSeF po ksef_id niezależnie od formatu pliku (XML/JSON vs PDF)
        const dupByKsef = await adminDb
          .collection('reconciled_invoices')
          .where('ksef_id', '==', payload.document.ksef_id)
          .limit(1)
          .get();
        if (!dupByKsef.empty) {
          existingInvData = dupByKsef.docs[0].data() as KSeFMatchResult;
          return {
            payload,
            reconciledDelivery: null,
            invoiceReconciliation: existingInvData,
            documentNumber: existingInvData.invoice_number || invoiceNumber,
            documentType: payload.document.type,
            documentCategory: existingInvData.invoice_category || invoiceCategory,
            status: 'DUPLICATE_SKIPPED',
          };
        }
      }
    } catch {
      existingManagerSig = undefined;
    }

    // D4/D5: Faktura korygująca (FAKTURA_KORYGUJACA)
    if (payload.document.is_correction || payload.document.type === 'FAKTURA_KORYGUJACA') {
      const corrNo = payload.document.corrected_invoice_number || null;
      let originalInvoice: KSeFMatchResult | null = null;
      if (corrNo) {
        try {
          const origSnap = await adminDb
            .collection('reconciled_invoices')
            .where('invoice_number', '==', corrNo)
            .limit(1)
            .get();
          if (!origSnap.empty) {
            originalInvoice = origSnap.docs[0].data() as KSeFMatchResult;
          }
        } catch {
          originalInvoice = null;
        }
      }
      const corrRes = KSeFReconciler.reconcileCorrectionInvoice({
        correctionInvoice: {
          invoice_number: invoiceNumber,
          invoice_date: payload.document.issue_date || getTodayWarsaw(),
          delivery_date: payload.document.delivery_date || null,
          vendor_nip: sanitizedNip,
          vendor_name: payload.document.seller?.name || undefined,
          buyer_nip: payload.document.buyer?.nip || null,
          is_correction: true,
          corrected_invoice_number: corrNo,
          items: payload.items.map(it => ({
            name: it.raw_name,
            quantity: it.quantity,
            unit: it.raw_unit,
            unit_price_net: it.unit_price_net ?? 0,
            total_net: it.total_net ?? 0,
            vat_rate: it.vat_rate ?? undefined,
          })),
          total_net: resolveEffectiveTotalNet(payload),
        },
        originalInvoice,
      });

      if (corrRes.is_full_reversal && originalInvoice) {
        await rollbackInvoiceAllocationsFromDeliveries(
          originalInvoice.invoice_number,
          corrRes.wz_ids_to_restore
        );
      }

      const corrRecord: KSeFMatchResult = {
        invoice_number: invoiceNumber,
        invoice_date: payload.document.issue_date || getTodayWarsaw(),
        delivery_date: payload.document.delivery_date || null,
        vendor_nip: sanitizedNip,
        vendor_name: payload.document.seller?.name || undefined,
        buyer_nip: payload.document.buyer?.nip || null,
        ksef_id: payload.document.ksef_id || null,
        is_correction: true,
        corrected_invoice_number: corrRes.corrected_invoice_number,
        item_matches: [],
        total_net_ksef: resolveEffectiveTotalNet(payload),
        total_net_wz_matched: 0,
        overall_status: 'DIRECT_INVOICE_APPROVED',
        billing_bucket: originalInvoice?.billing_bucket || 'WITH_WZ',
        target_site: originalInvoice?.target_site || siteMatch.matchedSiteName || null,
        target_site_id: originalInvoice?.target_site_id || siteMatch.matchedSiteId || null,
        alerts: corrRes.alerts,
      };
      await invDocRef.set({ ...corrRecord, updated_at: new Date().toISOString() });
      await recordBlackboxEvent({
        document_date: corrRecord.delivery_date || corrRecord.invoice_date,
        actor: 'SYSTEM',
        event_type: 'DOC_INGESTED',
        entity: { kind: 'INVOICE', id: cleanInvId, number: invoiceNumber, vendor_nip: sanitizedNip, site_id: corrRecord.target_site_id || null },
        reason_code: corrRes.is_full_reversal ? 'CORRECTION_FULL_REVERSAL' : 'CORRECTION_PARTIAL_ADJUSTMENT',
        after_snapshot: { total_net_ksef: corrRecord.total_net_ksef, corrected_invoice_number: corrRes.corrected_invoice_number },
      });
      return {
        payload,
        reconciledDelivery: null,
        invoiceReconciliation: corrRecord,
        documentNumber: invoiceNumber,
        documentType: payload.document.type,
        documentCategory: 'CORRECTION',
        status: 'CORRECTION_PROCESSED',
      };
    }

    if (invoiceCategory === 'SUBCONTRACTOR_SERVICE') {
      const matchedSiteId = siteMatch.matchedSiteId;
      const matchedSiteName = matchedSiteId ? siteMatch.matchedSiteName : null;

      invoiceReconciliation = {
        invoice_number: invoiceNumber,
        invoice_date: payload.document.issue_date || getTodayWarsaw(),
        vendor_nip: sanitizedNip,
        vendor_name: payload.document.seller?.name || undefined,
        ksef_id: payload.document.ksef_id || null,
        invoice_category: 'SUBCONTRACTOR_SERVICE',
        billing_bucket: 'SUBCONTRACTOR',
        item_matches: payload.items.map(it => ({
          ksef_item_name: it.raw_name,
          ksef_quantity: it.quantity,
          ksef_unit: it.raw_unit,
          ksef_price_net: it.unit_price_net ?? 0,
          ksef_total_net: it.total_net ?? 0,
          matched_quantity_total: it.quantity,
          missing_quantity: 0,
          matched_deliveries: [],
          match_track: 'RAW',
          wz_price_net: null,
          variance_pct: null,
          variance_amount: null,
          status: 'AUTO_APPROVED',
          alert_reason: 'Usługa podwykonawcy — nie wymaga dokumentu WZ.',
        })),
        total_net_ksef: resolveEffectiveTotalNet(payload),
        total_net_wz_matched: 0,
        overall_status: 'SUBCONTRACTOR_SERVICE_PENDING',
        target_site: matchedSiteName,
        target_site_id: matchedSiteId,
        target_site_hint: payload.document.target_site_hint || null,
        site_match_status: siteMatch.status,
        suggested_site_id: siteMatch.matchedSiteId,
        suggested_site_name: siteMatch.matchedSiteId ? siteMatch.matchedSiteName : null,
        site_candidates: siteMatch.candidates,
        site_match_confidence: siteMatchConfidence,
        site_match_method: siteMatchMethod,
        ...(sourceFile ? { source_file: sourceFile } : {}),
        manager_signature: existingManagerSig ?? { is_signed: false },
      };

      await rollbackInvoiceAllocationsFromDeliveries(invoiceNumber);

      await invDocRef.set({
        ...invoiceReconciliation,
        updated_at: new Date().toISOString(),
      });

      if (invoiceReconciliation.matched_driver_note?.note_id) {
        await adminDb
          .collection('driver_wz_notes')
          .doc(invoiceReconciliation.matched_driver_note.note_id)
          .set(
            {
              matched_document_no: invoiceNumber,
              matched_document_type: 'FAKTURA',
              matched_at: new Date().toISOString(),
            },
            { merge: true }
          )
          .catch(() => { });
      }

      await BiuroLogger.log({
        run_id: runId,
        file_name: fileNameForLog,
        step: 'SUBCONTRACTOR_INVOICE',
        level: 'INFO',
        duration_ms: Math.round(performance.now() - invStart),
        message: `Rozpoznano fakturę usługową podwykonawcy ${invoiceNumber} (nie wymaga WZ). Budowa: ${matchedSiteName || 'Do przypisania'}`,
      });
    } else {
      // Cofnij ewentualne stare alokacje przed ponownym wgraniem i przeliczeniem tej faktury
      await rollbackInvoiceAllocationsFromDeliveries(invoiceNumber);

      let openDeliveries: ReconciledDelivery[] = [];
      let vendorAliases: VendorCatalogItem[] = [];
      if (sanitizedNip) {
        const delSnap = await adminDb
          .collection('reconciled_deliveries')
          .where('parties.vendor.nip', '==', sanitizedNip)
          .limit(300)
          .get();
        openDeliveries = delSnap.docs.map(d => d.data() as ReconciledDelivery);

        try {
          const aliasSnap = await adminDb
            .collection(`vendor_catalogs/${sanitizedNip}/items`)
            .limit(200)
            .get();
          vendorAliases = aliasSnap.docs.map(d => d.data() as VendorCatalogItem);
        } catch {
          vendorAliases = [];
        }
      }

      const ksefInvoiceInput = {
        invoice_number: invoiceNumber,
        invoice_date: payload.document.issue_date || getTodayWarsaw(),
        delivery_date: payload.document.delivery_date || null,
        vendor_nip: sanitizedNip,
        vendor_name: payload.document.seller?.name || undefined,
        buyer_nip: payload.document.buyer?.nip || null,
        ksef_id: payload.document.ksef_id || null,
        target_site_hint: payload.document.target_site_hint || null,
        site_match_status: siteMatch.status,
        site_candidate_ids: siteMatch.candidates.map(c => c.id),
        referenced_wz_numbers: payload.document.referenced_wz_numbers || [],
        items: payload.items.map(it => ({
          name: it.raw_name,
          quantity: it.quantity,
          unit: it.raw_unit,
          unit_price_net: it.unit_price_net ?? 0,
          total_net: it.total_net ?? 0,
          vat_rate: it.vat_rate ?? undefined,
        })),
        total_net: resolveEffectiveTotalNet(payload),
      };

      invoiceReconciliation = KSeFReconciler.reconcileWithTier2Fallback({
        ksefInvoice: ksefInvoiceInput,
        deliveries: forcedDirectNoWz ? [] : openDeliveries,
        driverNotes,
        policy,
        vendorRuleMode: forcedDirectNoWz ? 'DIRECT_NO_WZ' : matchedVendorRule?.wz_mode,
        vendorAliases,
        hasVendorWzHistory: forcedDirectNoWz ? false : openDeliveries.length > 0,
      });

      // Pobierz miękkie wskazówki Moniki o tym kontrahencie z biuro_verified_vendors (jeśli istnieją)
      let vendorBillingHints: VendorBillingHints | null = null;
      if (sanitizedNip) {
        try {
          const vpSnap = await adminDb.collection('biuro_verified_vendors').doc(sanitizedNip).get();
          if (vpSnap.exists) {
            vendorBillingHints = (vpSnap.data() as { billing_hints?: VendorBillingHints | null })?.billing_hints ?? null;
          }
        } catch {
          vendorBillingHints = null;
        }
      }

      // Autonomiczny Orkiestrator Rozliczeń (0 ms dla 100% czystych faktur; narzędzia + Google + Python dla resztówki / zbiorczych / rezerwacji)
      if (!forcedDirectNoWz) {
        const orchOut = await runAutonomousReconciliationOrchestrator({
          initialResult: {
            ...invoiceReconciliation,
            target_site_id: explicitSiteId || invoiceReconciliation.target_site_id || siteMatch.matchedSiteId || null,
            target_site: explicitSiteName || invoiceReconciliation.target_site || siteMatch.matchedSiteName || null,
          },
          ksefInvoiceInput,
          deliveries: openDeliveries,
          driverNotes,
          vendorAliases,
          vendorBillingHints,
          policy,
          persistAliases: true,
        });
        invoiceReconciliation = orchOut.updatedResult;
      }

      // Wyznacz czytelne źródło przypisania budowy (oznaczenia dla Moniki)
      if (explicitSiteId && explicitSiteName) {
        invoiceReconciliation.site_assignment_origin = driverConfirmedPhoto ? 'DRIVER_APP' : 'MONIKA_MANUAL';
      } else if (siteMatch.status === 'MATCHED' && siteMatch.matchedSiteId) {
        invoiceReconciliation.site_assignment_origin = 'KSEF_DESCRIPTION';
      } else if (invoiceReconciliation.target_site_id) {
        invoiceReconciliation.site_assignment_origin = 'WZ_INHERITED';
      } else {
        invoiceReconciliation.site_assignment_origin = 'UNASSIGNED';
      }
      invoiceReconciliation.invoice_category = 'MATERIAL_PURCHASE';
      if (detectedDiscountOrTransportNet !== null && detectedDiscountOrTransportNet !== undefined) {
        invoiceReconciliation.invoice_discounts_net = detectedDiscountOrTransportNet;
      }
      invoiceReconciliation.site_match_status = siteMatch.status;
      invoiceReconciliation.suggested_site_id = siteMatch.matchedSiteId;
      invoiceReconciliation.suggested_site_name = siteMatch.matchedSiteId ? siteMatch.matchedSiteName : null;
      invoiceReconciliation.site_candidates = siteMatch.candidates;
      invoiceReconciliation.site_match_confidence = siteMatchConfidence;
      invoiceReconciliation.site_match_method = siteMatchMethod;
      if (sourceFile) {
        invoiceReconciliation.source_file = sourceFile;
      } else if (existingInvData?.source_file) {
        invoiceReconciliation.source_file = existingInvData.source_file;
      }
      invoiceReconciliation.manager_signature = existingManagerSig ?? { is_signed: false };
      if (explicitSiteId && explicitSiteName) {
        invoiceReconciliation.target_site_id = explicitSiteId;
        invoiceReconciliation.target_site = explicitSiteName;
        invoiceReconciliation.site_match_status = 'MATCHED';
        invoiceReconciliation.site_match_confidence = 100;
        invoiceReconciliation.site_match_method = 'DRIVER_APP_SELECTED';
      } else if (
        existingInvData?.site_match_method === 'DRIVER_APP_SELECTED' &&
        existingInvData?.target_site_id &&
        existingInvData?.target_site
      ) {
        invoiceReconciliation.target_site_id = existingInvData.target_site_id;
        invoiceReconciliation.target_site = existingInvData.target_site;
        invoiceReconciliation.site_match_status = 'MATCHED';
        invoiceReconciliation.site_match_confidence = 100;
        invoiceReconciliation.site_match_method = 'DRIVER_APP_SELECTED';
      } else if (
        !invoiceReconciliation.target_site_id &&
        invoiceReconciliation.site_match_status === 'MATCHED' &&
        invoiceReconciliation.suggested_site_id &&
        invoiceReconciliation.suggested_site_name
      ) {
        invoiceReconciliation.target_site_id = invoiceReconciliation.suggested_site_id;
        invoiceReconciliation.target_site = invoiceReconciliation.suggested_site_name;
      }

      if (forcedDirectNoWz) {
        invoiceReconciliation.overall_status =
          driverConfirmedPhoto || Boolean(invoiceReconciliation.matched_driver_note)
            ? 'DIRECT_INVOICE_VOICE_CONFIRMED'
            : 'DIRECT_INVOICE_APPROVED';
        invoiceReconciliation.billing_bucket = 'DIRECT_NO_WZ';
      } else if (driverConfirmedPhoto && invoiceReconciliation.overall_status === 'MISSING_WZ_ITEMS') {
        invoiceReconciliation.overall_status = 'DIRECT_INVOICE_VOICE_CONFIRMED';
        invoiceReconciliation.billing_bucket = 'DIRECT_NO_WZ';
      }

      // D2: Sprawdź czy faktura dotyczy zamkniętego miesiąca
      try {
        const closedSnap = await adminDb.collection('biuro_closed_months').get();
        const closedMonths = closedSnap.docs.map(d => d.id);
        const postClose = evaluatePostCloseImpact({
          documentDate: invoiceReconciliation.delivery_date || invoiceReconciliation.invoice_date,
          closedMonths,
        });
        if (postClose.post_close_adjustment) {
          invoiceReconciliation.post_close_adjustment = true;
          invoiceReconciliation.billing_month = postClose.effective_accounting_month;
          invoiceReconciliation.requires_hitl_review = true;
          invoiceReconciliation.alerts = [
            ...(invoiceReconciliation.alerts || []),
            {
              code: 'CLOSED_MONTH_DOCUMENT',
              severity: 'HIGH',
              message: postClose.alert_message || 'Dokument z zamkniętego miesiąca.',
            },
          ];
          await recordBlackboxEvent({
            month_key: postClose.effective_accounting_month,
            actor: 'SYSTEM',
            event_type: 'POST_CLOSE_ADJUSTMENT',
            entity: { kind: 'INVOICE', id: cleanInvId, number: invoiceNumber, vendor_nip: sanitizedNip, site_id: invoiceReconciliation.target_site_id || null },
            reason_code: 'CLOSED_MONTH_DOCUMENT',
            evidence: { document_month: postClose.document_month, effective_accounting_month: postClose.effective_accounting_month },
          });
        }
      } catch {
        // ignore closed-months lookup errors
      }

      await invDocRef.set({
        ...invoiceReconciliation,
        updated_at: new Date().toISOString(),
      });

      // Zapis w Czarnej Skrzynce miesiąca
      void recordBlackboxEvent({
        month_key: invoiceReconciliation.billing_month || undefined,
        document_date: invoiceReconciliation.delivery_date || invoiceReconciliation.invoice_date,
        actor: 'SYSTEM',
        event_type:
          invoiceReconciliation.requires_hitl_review ||
            invoiceReconciliation.site_match_status === 'AMBIGUOUS'
            ? 'AUTO_MATCH_BLOCKED_AMBIGUOUS'
            : invoiceReconciliation.overall_status === 'FULLY_MATCHED' ||
              invoiceReconciliation.overall_status === 'DIRECT_INVOICE_VOICE_CONFIRMED' ||
              invoiceReconciliation.overall_status === 'DIRECT_INVOICE_APPROVED'
              ? 'AUTO_MATCH_OK'
              : 'DOC_INGESTED',
        entity: {
          kind: 'INVOICE',
          id: cleanInvId,
          number: invoiceNumber,
          site_id: invoiceReconciliation.target_site_id || null,
          vendor_nip: sanitizedNip,
        },
        reason_code: invoiceReconciliation.overall_status,
        after_snapshot: {
          overall_status: invoiceReconciliation.overall_status,
          total_net_ksef: invoiceReconciliation.total_net_ksef,
          total_net_wz_matched: invoiceReconciliation.total_net_wz_matched,
        },
      });

      const matchedDeliveryIdsForExpenses = Array.from(
        new Set(
          (invoiceReconciliation.item_matches || [])
            .flatMap(m => (m.matched_deliveries || []).map(d => d.reconciliation_id))
            .filter(Boolean)
        )
      );
      const matchedWzNosForExpenses = Array.from(
        new Set([
          ...(invoiceReconciliation.found_wz_numbers || []),
          ...(invoiceReconciliation.item_matches || []).flatMap(m =>
            (m.matched_deliveries || []).map(d => d.wz_number)
          ),
        ])
      );
      const matchedNoteIdsForExpenses = invoiceReconciliation.matched_driver_note?.note_id
        ? [invoiceReconciliation.matched_driver_note.note_id]
        : [];
      if (
        (matchedDeliveryIdsForExpenses.length > 0 ||
          matchedWzNosForExpenses.length > 0 ||
          matchedNoteIdsForExpenses.length > 0) &&
        invoiceReconciliation.total_net_ksef > 0
      ) {
        void syncLinkedSiteExpensesAmount({
          linkedDocIds: matchedDeliveryIdsForExpenses,
          linkedDocNos: matchedWzNosForExpenses,
          linkedNoteIds: matchedNoteIdsForExpenses,
          amount: invoiceReconciliation.total_net_ksef,
          invoiceNo: invoiceNumber,
          invoiceItems: (invoiceReconciliation.item_matches || []).map(m => ({
            ksef_item_name: m.ksef_item_name,
            ksef_total_net: m.ksef_total_net,
            ksef_quantity: m.ksef_quantity,
            ksef_unit: m.ksef_unit,
          })),
        }).catch(() => { });
      }

      if (invoiceReconciliation.matched_driver_note?.note_id) {
        await adminDb
          .collection('driver_wz_notes')
          .doc(invoiceReconciliation.matched_driver_note.note_id)
          .set(
            {
              matched_document_no: invoiceNumber,
              matched_document_type: 'FAKTURA',
              matched_at: new Date().toISOString(),
            },
            { merge: true }
          )
          .catch(() => { });
      }

      const resolvedInvoiceSite = resolveInvoiceSiteForAllocation(invoiceReconciliation);
      await applyInvoiceAllocationsToDeliveries(
        invoiceNumber,
        invoiceReconciliation.item_matches,
        resolvedInvoiceSite
      );

      if (invoiceReconciliation.reconciliation_mode === 'TIER2_FALLBACK_BALANCE') {
        await BiuroLogger.log({
          run_id: runId,
          file_name: fileNameForLog,
          step: 'INVOICE_RECONCILE_TIER2',
          level: invoiceReconciliation.overall_status === 'FULLY_MATCHED' ? 'SUCCESS' : 'INFO',
          message: invoiceReconciliation.tier2_summary_note || `Tryb 2 przeliczył fakturę ${invoiceNumber}: ${invoiceReconciliation.overall_status}`,
        });
      }

      await BiuroLogger.log({
        run_id: runId,
        file_name: fileNameForLog,
        step: 'INVOICE_RECONCILE',
        level: invoiceReconciliation.overall_status === 'FULLY_MATCHED' || invoiceReconciliation.overall_status === 'DIRECT_INVOICE_VOICE_CONFIRMED' ? 'SUCCESS' : 'WARN',
        duration_ms: Math.round(performance.now() - invStart),
        message: `Rozliczono fakturę ${invoiceNumber}: ${invoiceReconciliation.overall_status} (otwartych WZ dostawcy: ${openDeliveries.length})`,
        details: [
          invoiceReconciliation.referenced_wz_numbers?.length
            ? `Wskazane WZ na fakturze: ${invoiceReconciliation.referenced_wz_numbers.join(', ')}`
            : 'Brak jawnych numerów WZ na fakturze — użyto agregacji ilościowej FIFO / meldunków kierowcy.',
          invoiceReconciliation.missing_wz_numbers?.length
            ? `Brakujące WZ w bazie: ${invoiceReconciliation.missing_wz_numbers.join(', ')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n'),
      });
    }
  } else {
    const m2Start = performance.now();
    try {
      let autoMatchedNoteResult: ReturnType<typeof findBestDriverNoteForWz> = null;
      if (!driverNoteText && driverNotes.length > 0) {
        const wzSiteMatch = matchSiteFromHint(payload.document?.target_site_hint, sites, siteAliases);
        autoMatchedNoteResult = findBestDriverNoteForWz({
          wzNumber: payload.document?.number,
          documentDate: payload.document?.issue_date,
          vendorName: payload.document?.seller?.name,
          vendorNip: payload.document?.seller?.nip,
          targetSiteId: wzSiteMatch.matchedSiteId,
          targetSiteName: wzSiteMatch.matchedSiteName,
          siteMatchStatus: wzSiteMatch.status,
          siteCandidates: wzSiteMatch.candidates,
          items: (payload.items || []).map((it, idx) => ({
            lp: it.lp || idx + 1,
            name: it.raw_name,
            quantity: it.quantity,
            unit: it.raw_unit,
            total_net: it.total_net,
          })),
          driverNotes,
          policy,
          activeSites: sites,
          siteAliases,
        });
      }

      const effectiveDriverAudioNote = driverNoteText
        ? {
          text: driverNoteText,
          driverName: driverName || undefined,
        }
        : autoMatchedNoteResult
          ? {
            text: autoMatchedNoteResult.verificationText,
            driverName: autoMatchedNoteResult.note.driver_name,
            siteId: autoMatchedNoteResult.note.site_id || autoMatchedNoteResult.resolvedSite?.siteId || null,
            siteHint: autoMatchedNoteResult.note.site_hint || autoMatchedNoteResult.resolvedSite?.siteName || null,
          }
          : driverConfirmedPhoto
            ? {
              text: driverNoteComment || '',
              driverName: driverName || 'Kierowca',
              siteId: explicitSiteId || null,
              siteHint: explicitSiteName || null,
            }
            : undefined;

      reconciledDelivery = await Module2Orchestrator.process({
        canonicalPayload: payload,
        driverAudioNote: effectiveDriverAudioNote,
        explicitSiteId,
        explicitSiteName,
        driverConfirmedPhoto,
        driverNoteComment,
        policy,
        persistToFirestore: true,
        siteAliases,
        usedSiteRepeater,
        repeaterConfidence,
        sourceFile,
      });

      if (autoMatchedNoteResult?.note.id) {
        await adminDb
          .collection('driver_wz_notes')
          .doc(autoMatchedNoteResult.note.id)
          .set(
            {
              matched_document_no: payload.document?.number || reconciledDelivery.metadata.source_wz_id,
              matched_document_type: 'WZ',
              matched_at: new Date().toISOString(),
            },
            { merge: true }
          )
          .catch(() => { });
      }

      await BiuroLogger.log({
        run_id: runId,
        file_name: fileNameForLog,
        step: 'MODULE2',
        level: 'SUCCESS',
        duration_ms: Math.round(performance.now() - m2Start),
        message: `Zakończono WZ ${payload.document?.number || reconciledDelivery.metadata.source_wz_id} (${reconciledDelivery.metadata.status}), budowa: ${reconciledDelivery.parties.target_site}, ID: ${reconciledDelivery.reconciliation_id}`,
        details: reconciledDelivery.driver_audit?.verdict_reason,
      });

      if (reconciledDelivery.parties?.vendor?.nip) {
        await reconcilePendingInvoicesForVendor(reconciledDelivery.parties.vendor.nip).catch(() => { });
      }
    } catch (m2Error: unknown) {
      console.warn('[Process-Document] Module 2 Orchestrator non-fatal warning:', m2Error);
      await BiuroLogger.log({
        run_id: runId,
        file_name: fileNameForLog,
        step: 'MODULE2',
        level: 'WARN',
        duration_ms: Math.round(performance.now() - m2Start),
        message: `Ostrzeżenie Modułu 2 (${payload.document?.number || 'WZ'}): ${m2Error instanceof Error ? m2Error.message : String(m2Error)}`,
      });
    }
  }

  const status = invoiceReconciliation
    ? invoiceReconciliation.overall_status
    : reconciledDelivery
      ? reconciledDelivery.metadata.status
      : 'SKIPPED';

  const documentCategory =
    invoiceReconciliation?.invoice_category ||
    reconciledDelivery?.metadata?.document_category ||
    payload.document?.invoice_category ||
    'MATERIAL_PURCHASE';

  return {
    payload,
    reconciledDelivery,
    invoiceReconciliation,
    documentNumber: payload.document?.number || reconciledDelivery?.metadata?.source_wz_id || null,
    documentType: payload.document?.type || 'NIEZNANY',
    documentCategory,
    status,
  };
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  const runId = `RUN-${Date.now().toString(36).toUpperCase()}`;
  const runStart = performance.now();
  let fileNameForLog = 'nieznany_plik';

  void cleanupExpiredBiuroOriginals().catch(() => { });

  try {
    let finalPayload: CanonicalIngestPayload;
    let extraPayloads: CanonicalIngestPayload[] = [];
    let driverNoteText = '';
    let routeDecision: { targetAgent?: string; sourceType?: string; reason?: string } | null = null;
    let gatekeeperVerdict: { isValid?: boolean; reason?: string } | null = null;
    let fileHash: string | null = null;
    let fileSize = 0;
    let originalFileBuffer: Buffer | null = null;
    let originalMimeType = '';
    let previewOnly = false;
    let explicitSiteId: string | null = null;
    let explicitSiteName: string | null = null;
    let explicitWzRef: string | null = null;
    let explicitDocType: 'WZ' | 'FAKTURA' | null = null;
    let explicitEventDate: string | null = null;
    let driverConfirmedPhoto = false;
    let driverNoteComment: string | null = null;
    let driverNoteTargetDocNo: string | null = null;
    let driverNameFromReq: string | null = null;
    let submittedByUidFromReq: string | null = null;
    let driverAudioTranscript: string | null = null;
    let explicitIsRepairExpense: boolean | null = null;
    let explicitPurposeNote: string | null = null;
    let driverSubmissionMode: DriverSubmissionMode | null = null;
    let biuroUploadMode: BiuroUploadMode | null = null;
    let usedPreParsedPayload = false;
    const docSourceBuffers = new Map<CanonicalIngestPayload, Buffer>();
    const docPageBuffers = new Map<CanonicalIngestPayload, Buffer[]>();

    let vendorRules: VendorNaturalRule[] = [];
    try {
      const vrSnap = await adminDb.collection('biuro_vendor_rules').limit(50).get();
      vendorRules = vrSnap.docs
        .map(d => ({ id: d.id, ...(d.data() as Omit<VendorNaturalRule, 'id'>) }))
        .filter(r => r.is_active !== false);
    } catch {
      vendorRules = [];
    }
    const vendorRulesContext = vendorRules
      .map(r => `- ${r.vendor_name_pattern}${r.vendor_nip ? ` (NIP: ${r.vendor_nip})` : ''}: ${r.rule_text_pl}`)
      .join('\n');

    const contentType = req.headers.get('content-type') || '';

    // Obsługa JSON (wklejanie lub wywołanie bezpośrednie)
    if (contentType.includes('application/json')) {
      const jsonBody = await req.json();
      finalPayload = jsonBody.canonicalPayload || jsonBody.preParsedPayload || jsonBody;
      if (jsonBody.preParsedPayload) usedPreParsedPayload = true;
      if (jsonBody.driverText) driverNoteText = jsonBody.driverText;
      if (jsonBody.explicitSiteId) explicitSiteId = String(jsonBody.explicitSiteId);
      if (jsonBody.explicitSiteName) explicitSiteName = String(jsonBody.explicitSiteName);
      if (jsonBody.explicitWzRef) explicitWzRef = String(jsonBody.explicitWzRef).trim();
      if (jsonBody.explicitDocType === 'WZ' || jsonBody.explicitDocType === 'FAKTURA') {
        explicitDocType = jsonBody.explicitDocType;
      }
      if (typeof jsonBody.explicitEventDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(jsonBody.explicitEventDate.trim())) {
        explicitEventDate = jsonBody.explicitEventDate.trim();
      }
      if (jsonBody.driverConfirmedPhoto) driverConfirmedPhoto = Boolean(jsonBody.driverConfirmedPhoto);
      if (jsonBody.driverNoteComment) driverNoteComment = String(jsonBody.driverNoteComment).trim();
      if (jsonBody.driverName) driverNameFromReq = String(jsonBody.driverName).trim();
      if (jsonBody.submittedByUid) submittedByUidFromReq = String(jsonBody.submittedByUid).trim();
      if (jsonBody.driverAudioTranscript) driverAudioTranscript = String(jsonBody.driverAudioTranscript).trim();
      if (typeof jsonBody.isRepairExpense === 'boolean') explicitIsRepairExpense = jsonBody.isRepairExpense;
      if (jsonBody.purposeNote) explicitPurposeNote = String(jsonBody.purposeNote).trim();
      if (
        jsonBody.driverSubmissionMode === 'WZ' ||
        jsonBody.driverSubmissionMode === 'DIRECT_NO_WZ' ||
        jsonBody.driverSubmissionMode === 'PARAGON'
      ) {
        driverSubmissionMode = jsonBody.driverSubmissionMode;
      }
      if (
        jsonBody.biuroUploadMode === 'FINAL_INVOICE_FOR_WZ' ||
        jsonBody.biuroUploadMode === 'DIRECT_DOCUMENT'
      ) {
        biuroUploadMode = jsonBody.biuroUploadMode;
      }
      if (finalPayload?.document && !finalPayload.document.printed_site_hint) {
        finalPayload.document.printed_site_hint = finalPayload.document.target_site_hint || null;
      }
      if (explicitSiteName && finalPayload?.document) {
        finalPayload.document.declared_site_id = explicitSiteId || null;
        finalPayload.document.declared_site_name = explicitSiteName;
        finalPayload.document.target_site_hint = explicitSiteName;
      }
      if (explicitWzRef && finalPayload?.document && !finalPayload.document.number) {
        finalPayload.document.number = explicitWzRef;
      }
      if (explicitDocType && finalPayload?.document) {
        finalPayload.document.type = explicitDocType;
      }
      if (explicitEventDate && finalPayload?.document && !finalPayload.document.issue_date) {
        finalPayload.document.issue_date = explicitEventDate;
      }
      for (const extra of extraPayloads) {
        if (explicitDocType && extra?.document) extra.document.type = explicitDocType;
        if (explicitEventDate && extra?.document && !extra.document.issue_date) {
          extra.document.issue_date = explicitEventDate;
        }
      }
      if (explicitDocType && finalPayload?.document) {
        finalPayload.document.type = explicitDocType;
      }
      if (explicitEventDate && finalPayload?.document && !finalPayload.document.issue_date) {
        finalPayload.document.issue_date = explicitEventDate;
      }
      fileNameForLog = finalPayload.document?.number || 'json_payload';
      routeDecision = {
        targetAgent: finalPayload.meta?.processed_by_agent || 'Agent-KSeF',
        sourceType: finalPayload.meta?.source_type || 'KSEF_JSON',
        reason: 'Bezpośredni import strumienia JSON / KSeF'
      };
      await BiuroLogger.log({
        run_id: runId,
        file_name: fileNameForLog,
        step: 'ROUTER',
        level: 'INFO',
        message: `Bezpośredni import JSON → ${routeDecision.targetAgent}`,
      });
      gatekeeperVerdict = GatekeeperAgent.validate(finalPayload);
    } else {
      // Obsługa multipart FormData (upload pliku lub wielu zdjęć z apki kierowcy)
      const formData = await req.formData();
      const multiFiles = formData.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
      const singleFile = formData.get('file') as File | null;
      const allUploadedFiles = multiFiles.length > 0 ? multiFiles : singleFile ? [singleFile] : [];

      const customDriverText = formData.get('driverText') as string | null;
      if (customDriverText) driverNoteText = customDriverText;
      previewOnly = formData.get('previewOnly') === 'true';
      explicitSiteId = ((formData.get('explicitSiteId') as string) || '').trim() || null;
      explicitSiteName = ((formData.get('explicitSiteName') as string) || '').trim() || null;
      explicitWzRef = ((formData.get('explicitWzRef') as string) || '').trim() || null;
      const explicitDocTypeRaw = ((formData.get('explicitDocType') as string) || '').trim();
      if (explicitDocTypeRaw === 'WZ' || explicitDocTypeRaw === 'FAKTURA') {
        explicitDocType = explicitDocTypeRaw;
      }
      const explicitEventDateRaw = ((formData.get('explicitEventDate') as string) || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(explicitEventDateRaw)) {
        explicitEventDate = explicitEventDateRaw;
      }
      driverConfirmedPhoto = formData.get('driverConfirmedPhoto') === 'true';
      driverNoteComment = ((formData.get('driverNoteComment') as string) || '').trim() || null;
      driverNoteTargetDocNo =
        ((formData.get('driverNoteTargetDocNo') as string) || '').trim() || null;
      driverNameFromReq = ((formData.get('driverName') as string) || '').trim() || null;
      submittedByUidFromReq = ((formData.get('submittedByUid') as string) || '').trim() || null;
      driverAudioTranscript = ((formData.get('driverAudioTranscript') as string) || '').trim() || null;
      const isRepairRaw = formData.get('isRepairExpense');
      if (isRepairRaw === 'true') explicitIsRepairExpense = true;
      else if (isRepairRaw === 'false') explicitIsRepairExpense = false;
      explicitPurposeNote = ((formData.get('purposeNote') as string) || '').trim() || null;
      const dModeRaw = ((formData.get('driverSubmissionMode') as string) || '').trim();
      if (dModeRaw === 'WZ' || dModeRaw === 'DIRECT_NO_WZ' || dModeRaw === 'PARAGON') {
        driverSubmissionMode = dModeRaw;
      }
      const bModeRaw = ((formData.get('biuroUploadMode') as string) || '').trim();
      if (bModeRaw === 'FINAL_INVOICE_FOR_WZ' || bModeRaw === 'DIRECT_DOCUMENT') {
        biuroUploadMode = bModeRaw;
      }

      const preParsedRaw = formData.get('preParsedPayload') as string | null;
      const preParsedListRaw = formData.get('preParsedPayloads') as string | null;

      if (allUploadedFiles.length === 0 && !preParsedRaw && !preParsedListRaw) {
        return NextResponse.json(
          { error: 'Nie przesłano pliku (wymagane pole "file" lub "files" w formularzu multipart).' },
          { status: 400 }
        );
      }

      if (allUploadedFiles.length > 1) {
        const imgBuffers = await Promise.all(
          allUploadedFiles.map(async f => ({
            buffer: Buffer.from(await f.arrayBuffer()),
            mimeType: f.type || 'image/jpeg',
          }))
        );
        const mergedPdf = await mergeImagesToPdfBuffer(imgBuffers);
        originalFileBuffer = mergedPdf;
        originalMimeType = 'application/pdf';
        fileNameForLog = `${(explicitWzRef || allUploadedFiles[0].name || 'dokument').replace(/\.[^.]+$/, '')}_wielostronicowy.pdf`;
        fileSize = mergedPdf.length;
        fileHash = crypto.createHash('sha256').update(mergedPdf).digest('hex');
      } else if (allUploadedFiles.length === 1) {
        const file = allUploadedFiles[0];
        fileNameForLog = file.name || 'dokument.jpg';
        originalMimeType = file.type || 'image/jpeg';
        const buffer = Buffer.from(await file.arrayBuffer());
        originalFileBuffer = buffer;
        fileSize = buffer.length;
        fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
      }

      if (preParsedListRaw || preParsedRaw) {
        usedPreParsedPayload = true;
        const parsedArray: CanonicalIngestPayload[] = preParsedListRaw
          ? (JSON.parse(preParsedListRaw) as CanonicalIngestPayload[])
          : [JSON.parse(preParsedRaw!) as CanonicalIngestPayload];

        const normalizedArray = parsedArray.map(p => {
          if (explicitSiteName && p?.document) {
            p.document.target_site_hint = explicitSiteName;
          }
          if (explicitWzRef && p?.document && !p.document.number && parsedArray.length === 1) {
            p.document.number = explicitWzRef;
          }
          return p;
        });

        finalPayload = normalizedArray[0];
        extraPayloads = normalizedArray.slice(1);
        if (!fileNameForLog || fileNameForLog === 'nieznany_plik') {
          fileNameForLog = finalPayload?.document?.number || 'driver_app_doc.jpg';
        }
        routeDecision = {
          targetAgent: 'DriverApp-PreParsed',
          sourceType: finalPayload?.meta?.source_type || 'SCAN_VISION',
          reason: `Zatwierdzony przez kierowcę odczyt dokumentów (${normalizedArray.length} szt., bez powtórnego OCR)`,
        };
        gatekeeperVerdict = GatekeeperAgent.validate(finalPayload);
      } else {
        const fileName = fileNameForLog;
        const mimeType = originalMimeType;
        const buffer = originalFileBuffer!;
        const forceReprocess = formData.get('force') === 'true' || previewOnly || driverConfirmedPhoto;

        // ── KROK 0: Ochrona przed duplikatami (`biuro_ingest_history`) ─────────
        if (!forceReprocess) {
          try {
            const byHashSnap = await adminDb.collection('biuro_ingest_history').doc(fileHash!).get();
            let existingDup: Record<string, unknown> | null = byHashSnap.exists ? { id: byHashSnap.id, ...byHashSnap.data() } : null;

            if (!existingDup) {
              const byNameSnap = await adminDb
                .collection('biuro_ingest_history')
                .where('file_name', '==', fileName)
                .limit(1)
                .get();
              if (!byNameSnap.empty) {
                const d = byNameSnap.docs[0];
                existingDup = { id: d.id, ...d.data() };
              }
            }

            if (existingDup) {
              await BiuroLogger.log({
                run_id: runId,
                file_name: fileName,
                step: 'DUPLICATE_SKIPPED',
                level: 'WARN',
                message: `Pominięto duplikat pliku "${fileName}" (przetworzono wcześniej: ${existingDup.processed_at || 'brak daty'}, nr: ${existingDup.document_number || 'brak'}).`,
              });
              return NextResponse.json({
                success: true,
                duplicate: true,
                run_id: runId,
                status: 'DUPLICATE_SKIPPED',
                existing: existingDup,
                message: `Plik "${fileName}" został już wcześniej przetworzony (${existingDup.document_number || 'dokument w bazie'}).`,
              });
            }
          } catch (dupErr) {
            console.warn('[Process-Document] Duplicate check warning:', dupErr);
          }
        }

        await BiuroLogger.log({
          run_id: runId,
          file_name: fileName,
          step: 'START',
          level: 'INFO',
          message: `Rozpoczęto przetwarzanie pliku (${(buffer.length / 1024).toFixed(1)} KB, MIME: ${mimeType || 'brak'}${previewOnly ? ', previewOnly' : ''})`,
        });

        // ── KROK 1-4: Jeśli to wielostronicowy PDF, podziel na strony za pomocą pdf-lib ──
        const isPdf = mimeType === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf');
        const pageBuffers = isPdf ? await splitPdfIntoPageBuffers(buffer) : [buffer];

        const extractSinglePage = async (
          pageBuf: Buffer,
          pageLabel: string,
          isMultiPage: boolean
        ): Promise<{
          payload: CanonicalIngestPayload;
          route: { targetAgent?: string; sourceType?: string; reason?: string } | null;
          gatekeeper: { isValid?: boolean; reason?: string } | null;
        }> => {
          const rd = await IngestionRouterAgent.inspect(pageBuf, fileName, mimeType);
          let p: CanonicalIngestPayload;
          switch (rd.targetAgent) {
            case 'Agent-KSeF':
              p = await KsefWorkerAgent.process(pageBuf, fileName);
              break;
            case 'Agent-Audio':
              p = await AudioWorkerAgent.process(pageBuf, fileName, mimeType);
              break;
            case 'Agent-FastPath':
              p = await FastPathWorkerAgent.process(pageBuf, pageLabel, vendorRulesContext);
              break;
            case 'Agent-Vision':
            default:
              p = await VisionWorkerAgent.process(pageBuf, pageLabel, mimeType, { vendorRulesContext });
              break;
          }

          if (isMultiPage) {
            const isEmptyTechnicalFastPath =
              rd.targetAgent === 'Agent-FastPath' &&
              !p.document?.is_continuation &&
              !p.document?.number &&
              (!p.items || p.items.length === 0) &&
              (p.totals?.total_net === null || p.totals?.total_net === undefined);

            if (isEmptyTechnicalFastPath) {
              p = await VisionWorkerAgent.process(pageBuf, pageLabel, mimeType, {
                fallbackFrom: 'Agent-FastPath',
                fallbackReason: 'Pusty lub niekompletny odczyt FastPath na pojedynczej stronie PDF.',
                vendorRulesContext,
              });
            }
            return { payload: p, route: rd, gatekeeper: null };
          }

          let gv = GatekeeperAgent.validate(p);
          if (!gv.isValid && gv.requiresFallback && rd.targetAgent === 'Agent-FastPath') {
            p = await VisionWorkerAgent.process(pageBuf, pageLabel, mimeType, {
              fallbackFrom: 'Agent-FastPath',
              fallbackReason: gv.reason,
              vendorRulesContext,
            });
            gv = GatekeeperAgent.validate(p);
          }
          return { payload: p, route: rd, gatekeeper: gv };
        };

        const workerStart = performance.now();
        if (pageBuffers.length > 1) {
          const pageResults: Array<{ payload: CanonicalIngestPayload; route: { targetAgent?: string; sourceType?: string; reason?: string } | null; gatekeeper: { isValid?: boolean; reason?: string } | null }> = [];
          const CONCURRENCY = pageBuffers.length > 5 ? 1 : 2;
          let idx = 0;
          const worker = async () => {
            while (idx < pageBuffers.length) {
              const pIdx = idx++;
              const res = await extractSinglePage(pageBuffers[pIdx], `${fileName}#str${pIdx + 1}`, true);
              pageResults[pIdx] = res;
            }
          };
          await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pageBuffers.length) }, () => worker()));

          const mergedDocs: CanonicalIngestPayload[] = [];
          const byDocKey = new Map<string, CanonicalIngestPayload>();

          for (let pIdx = 0; pIdx < pageResults.length; pIdx++) {
            const pr = pageResults[pIdx];
            const doc = pr.payload;
            const docNo = (doc.document?.number || '').trim().toUpperCase();
            const docType = doc.document?.type || 'WZ';
            const key = docNo ? `${docType}::${docNo}` : '';
            const hasItems = (doc.items?.length || 0) > 0;
            const hasTotals =
              (doc.totals?.total_net !== null && doc.totals?.total_net !== undefined && doc.totals.total_net > 0) ||
              (doc.totals?.total_gross !== null && doc.totals?.total_gross !== undefined && doc.totals.total_gross > 0);
            const isCont = Boolean(doc.document?.is_continuation);

            if (!hasItems && !hasTotals) {
              if (mergedDocs.length > 0 && doc.document?.ksef_id && !mergedDocs[mergedDocs.length - 1].document.ksef_id) {
                mergedDocs[mergedDocs.length - 1].document.ksef_id = doc.document.ksef_id;
              }
              continue;
            }

            let targetDoc: CanonicalIngestPayload | undefined;
            if (key && byDocKey.has(key)) {
              targetDoc = byDocKey.get(key);
            } else if ((isCont || (!docNo && (hasItems || hasTotals))) && mergedDocs.length > 0) {
              targetDoc = mergedDocs[mergedDocs.length - 1];
            }

            if (targetDoc) {
              const arr = docPageBuffers.get(targetDoc) || [];
              if (pageBuffers[pIdx]) arr.push(pageBuffers[pIdx]);
              docPageBuffers.set(targetDoc, arr);
              const offset = targetDoc.items.length;
              if (hasItems) {
                targetDoc.items.push(
                  ...doc.items.map((it, i) => ({ ...it, lp: offset + i + 1 }))
                );
              }
              if (doc.totals) {
                if (doc.totals.total_net !== null && doc.totals.total_net !== undefined && doc.totals.total_net > 0) {
                  targetDoc.totals.total_net = doc.totals.total_net;
                }
                if (doc.totals.total_vat !== null && doc.totals.total_vat !== undefined && doc.totals.total_vat > 0) {
                  targetDoc.totals.total_vat = doc.totals.total_vat;
                }
                if (doc.totals.total_gross !== null && doc.totals.total_gross !== undefined && doc.totals.total_gross > 0) {
                  targetDoc.totals.total_gross = doc.totals.total_gross;
                }
                if (doc.totals.currency) {
                  targetDoc.totals.currency = doc.totals.currency;
                }
              }
              if (!targetDoc.document.number && doc.document?.number) {
                targetDoc.document.number = doc.document.number;
                const newKey = `${targetDoc.document.type || 'WZ'}::${doc.document.number.trim().toUpperCase()}`;
                byDocKey.set(newKey, targetDoc);
              }
              if (!targetDoc.document.issue_date && doc.document?.issue_date) {
                targetDoc.document.issue_date = doc.document.issue_date;
              }
              if (!targetDoc.document.seller?.name && doc.document?.seller?.name) {
                targetDoc.document.seller.name = doc.document.seller.name;
              }
              if (!targetDoc.document.seller?.nip && doc.document?.seller?.nip) {
                targetDoc.document.seller.nip = doc.document.seller.nip;
              }
              if (!targetDoc.document.buyer?.name && doc.document?.buyer?.name) {
                targetDoc.document.buyer.name = doc.document.buyer.name;
              }
              if (!targetDoc.document.buyer?.nip && doc.document?.buyer?.nip) {
                targetDoc.document.buyer.nip = doc.document.buyer.nip;
              }
              if (!targetDoc.document.target_site_hint && doc.document?.target_site_hint) {
                targetDoc.document.target_site_hint = doc.document.target_site_hint;
              }
              if (!targetDoc.document.ksef_id && doc.document?.ksef_id) {
                targetDoc.document.ksef_id = doc.document.ksef_id;
              }
              if (doc.document?.referenced_wz_numbers?.length) {
                targetDoc.document.referenced_wz_numbers = Array.from(
                  new Set([...(targetDoc.document.referenced_wz_numbers || []), ...doc.document.referenced_wz_numbers])
                );
              }
            } else {
              const cloned: CanonicalIngestPayload = {
                ...doc,
                document: {
                  ...doc.document,
                  seller: { ...doc.document.seller },
                  buyer: { ...doc.document.buyer },
                  referenced_wz_numbers: [...(doc.document.referenced_wz_numbers || [])],
                },
                items: doc.items.map((it, i) => ({ ...it, lp: i + 1 })),
                totals: { ...doc.totals },
              };
              if (key) byDocKey.set(key, cloned);
              mergedDocs.push(cloned);
              if (pageBuffers[pIdx]) {
                docSourceBuffers.set(cloned, pageBuffers[pIdx]);
                docPageBuffers.set(cloned, [pageBuffers[pIdx]]);
              }
            }
          }

          if (mergedDocs.length === 0 && pageResults.length > 0) {
            mergedDocs.push(pageResults[0].payload);
            if (pageBuffers[0]) {
              docSourceBuffers.set(pageResults[0].payload, pageBuffers[0]);
              docPageBuffers.set(pageResults[0].payload, [pageBuffers[0]]);
            }
          }

          const gatekeeperVerdicts = mergedDocs.map(d => GatekeeperAgent.validate(d));
          routeDecision = pageResults[0]?.route || (await IngestionRouterAgent.inspect(buffer, fileName, mimeType));
          gatekeeperVerdict = gatekeeperVerdicts[0];
          finalPayload = mergedDocs[0];
          extraPayloads = mergedDocs.slice(1);

          await BiuroLogger.log({
            run_id: runId,
            file_name: fileName,
            step: 'MULTI_PAGE_PDF_SPLIT',
            level: 'INFO',
            duration_ms: Math.round(performance.now() - workerStart),
            message: `Podzielono PDF (${pageBuffers.length} str., równoległość=${CONCURRENCY}) i scalono do ${mergedDocs.length} dokument(ów): ${mergedDocs
              .map(d => d.document?.number || 'brak nr')
              .join(', ')}`,
          });
          await BiuroLogger.log({
            run_id: runId,
            file_name: fileName,
            step: 'GATEKEEPER',
            level: gatekeeperVerdicts.every(v => v.isValid) ? 'INFO' : 'WARN',
            message: gatekeeperVerdicts
              .map((v, i) => `${mergedDocs[i]?.document?.number || `Dok ${i + 1}`}: ${v.isValid ? 'OK' : v.reason}`)
              .join(' | '),
          });
        } else {
          const single = await extractSinglePage(buffer, fileName, false);
          routeDecision = single.route;
          finalPayload = single.payload;
          gatekeeperVerdict = single.gatekeeper;

          await BiuroLogger.log({
            run_id: runId,
            file_name: fileName,
            step: 'ROUTER',
            level: 'INFO',
            message: `Wybrano: ${routeDecision?.targetAgent} (${routeDecision?.sourceType})`,
            details: routeDecision?.reason,
          });
          await BiuroLogger.log({
            run_id: runId,
            file_name: fileName,
            step: 'WORKER',
            level: 'INFO',
            duration_ms: Math.round(performance.now() - workerStart),
            message: `${routeDecision?.targetAgent} wyekstrahował ${finalPayload.items?.length || 0} pozycji (Nr: ${finalPayload.document?.number || 'brak'})`,
          });
          await BiuroLogger.log({
            run_id: runId,
            file_name: fileName,
            step: 'GATEKEEPER',
            level: gatekeeperVerdict?.isValid ? 'INFO' : 'WARN',
            message: gatekeeperVerdict?.isValid
              ? 'Walidacja Gatekeeper: OK'
              : `Walidacja Gatekeeper: ${gatekeeperVerdict?.reason}`,
          });
        }
      }

      if (finalPayload?.document && !finalPayload.document.printed_site_hint) {
        finalPayload.document.printed_site_hint = finalPayload.document.target_site_hint || null;
      }
      if (explicitSiteName && finalPayload?.document) {
        finalPayload.document.declared_site_id = explicitSiteId || null;
        finalPayload.document.declared_site_name = explicitSiteName;
        finalPayload.document.target_site_hint = explicitSiteName;
      }
      if (explicitWzRef && finalPayload?.document && !finalPayload.document.number) {
        finalPayload.document.number = explicitWzRef;
      }
      if (explicitDocType && finalPayload?.document) {
        finalPayload.document.type = explicitDocType;
      }
      if (explicitEventDate && finalPayload?.document && !finalPayload.document.issue_date) {
        finalPayload.document.issue_date = explicitEventDate;
      }
      for (const extra of extraPayloads) {
        if (explicitDocType && extra?.document) extra.document.type = explicitDocType;
        if (explicitEventDate && extra?.document && !extra.document.issue_date) {
          extra.document.issue_date = explicitEventDate;
        }
      }

      if (previewOnly) {
        let previewSites: SiteRecord[] = [];
        try {
          const sitesSnap = await adminDb.collection('sites').get();
          previewSites = sitesSnap.docs.map(d => ({
            id: d.id,
            ...(d.data() as { sourceType?: string } & Record<string, unknown>),
          }));
        } catch {
          previewSites = [];
        }
        const previewAliases = await loadSiteAliases();
        const previewAll = [finalPayload, ...extraPayloads];
        const previewGates = await Promise.all(
          previewAll.map(p =>
            evaluateIngestionGate({
              payload: p,
              driverSubmissionMode,
              biuroUploadMode,
              explicitSiteId,
              explicitSiteName,
              driverNoteComment: driverNoteComment || driverAudioTranscript,
              fileBuffer: docSourceBuffers.get(p) || originalFileBuffer,
              mimeType: originalMimeType,
              fileName: fileNameForLog,
              sites: previewSites,
              siteAliases: previewAliases,
              isPreviewOnly: true,
            })
          )
        );

        const enrichedPrimary = previewGates[0]?.payload || finalPayload;
        const enrichedExtras = previewGates.slice(1).map(g => g.payload);

        return NextResponse.json({
          success: true,
          previewOnly: true,
          run_id: runId,
          page_count: allUploadedFiles.length,
          data: enrichedPrimary,
          extra_payloads: enrichedExtras,
          a2a_meta: {
            route_decision: routeDecision,
            gatekeeper_verdict: previewGates[0]?.gatekeeperVerdict || gatekeeperVerdict,
            vendor_checks: previewGates.map(g => g.vendorCheck),
            second_pass_reports: previewGates.map(g => g.secondPassReport),
          },
        });
      }
    }

    // ── KROK 5-10: JEDNOLITE PRZETWARZANIE WSZYSTKICH DOKUMENTÓW Z PACZKI (WZ + FAKTURA) ──
    let policy = DEFAULT_BIURO_MATCHING_POLICY;
    try {
      const policySnap = await adminDb.doc('settings/biuro_matching_policy').get();
      if (policySnap.exists) policy = policySnap.data() as BiuroMatchingPolicy;
    } catch {
      // fallback to default
    }

    let driverNotes: DriverNoteCandidate[] = [];
    try {
      const notesSnap = await adminDb
        .collection('driver_wz_notes')
        .orderBy('created_at_iso', 'desc')
        .limit(200)
        .get()
        .catch(() => adminDb.collection('driver_wz_notes').limit(200).get());
      driverNotes = notesSnap.docs.map(d => ({
        id: d.id,
        ...(d.data() as Omit<DriverNoteCandidate, 'id'>),
      }));
    } catch {
      // ignore
    }

    let sitesList: SiteRecord[] = [];
    try {
      const sitesSnap = await adminDb.collection('sites').get();
      sitesList = sitesSnap.docs.map(d => ({ id: d.id, ...(d.data() as { sourceType?: string } & Record<string, unknown>) }));
    } catch {
      // ignore
    }

    const siteAliases = await loadSiteAliases();

    const allPayloads = [finalPayload, ...extraPayloads];
    const processedResults: ProcessedDocResult[] = [];

    for (let docIdx = 0; docIdx < allPayloads.length; docIdx++) {
      const docPayload = allPayloads[docIdx];
      try {
        const currentHint = (docPayload.document?.target_site_hint || '').trim();
        const missingSiteHint = !currentHint || currentHint.toUpperCase() === 'NIE PRZYPISANO';
        let usedSiteRepeater = false;
        let repeaterConfidence = 0;
        const docBuf = docSourceBuffers.get(docPayload) || originalFileBuffer || undefined;

        if (missingSiteHint && !explicitSiteId && !usedPreParsedPayload) {
          let extractedText: string | undefined;
          if (routeDecision?.sourceType === 'KSEF_JSON' || !docBuf) {
            extractedText = JSON.stringify({
              document: docPayload.document,
              meta: docPayload.meta,
            });
          } else if (routeDecision?.sourceType === 'PDF_DIGITAL') {
            try {
              const txt = await extractFullTextFromPdf(docBuf);
              if (txt.fullText?.trim()) extractedText = txt.fullText;
            } catch {
              // fallback do bufora poniżej
            }
          }

          const repRes = await SiteRepeaterAgent.findSiteHint({
            buffer: extractedText ? undefined : docBuf,
            mimeType: originalMimeType || 'application/pdf',
            extractedText,
            documentNumber: docPayload.document?.number || null,
            documentType: docPayload.document?.type || 'WZ',
            activeSites: sitesList,
            siteAliases,
          });

          if (repRes.found && repRes.target_site_hint) {
            docPayload.document.target_site_hint = repRes.target_site_hint;
            usedSiteRepeater = true;
            repeaterConfidence = repRes.confidence;
            await BiuroLogger.log({
              run_id: runId,
              file_name: fileNameForLog,
              step: 'SITE_REPEATER',
              level: 'SUCCESS',
              message: `SiteRepeaterAgent odzyskał budowę dla ${docPayload.document?.number || `#${docIdx + 1}`}: "${repRes.target_site_hint}" (${Math.round(repRes.confidence * 100)}%)`,
              details: repRes.evidence || undefined,
            });
          } else {
            await BiuroLogger.log({
              run_id: runId,
              file_name: fileNameForLog,
              step: 'SITE_REPEATER',
              level: 'INFO',
              message: `SiteRepeaterAgent: brak dopisku budowy na dokumencie ${docPayload.document?.number || `#${docIdx + 1}`}.`,
            });
          }
        }

        let sourceFile: ReconciledDelivery['metadata']['source_file'] | undefined;
        if (originalFileBuffer) {
          const isInvoice = docPayload.document?.type === 'FAKTURA';
          let uploadBuf = originalFileBuffer;
          if (!isInvoice) {
            const pagesForDoc = docPageBuffers.get(docPayload);
            if (pagesForDoc && pagesForDoc.length > 1) {
              uploadBuf = await mergePdfPageBuffers(pagesForDoc);
            } else if (pagesForDoc && pagesForDoc.length === 1) {
              uploadBuf = pagesForDoc[0];
            } else if (docBuf) {
              uploadBuf = docBuf;
            }
          }
          sourceFile = await uploadBiuroOriginal({
            buffer: uploadBuf,
            docType: docPayload.document?.type || 'WZ',
            docNumber: docPayload.document?.number || `DOC-${docIdx + 1}`,
            fileName: fileNameForLog,
            mimeType: originalMimeType || 'application/pdf',
            runId,
          });
        }

        const thisDocNo = (docPayload.document?.number || '').trim();
        const noteAppliesToThisDoc =
          !driverNoteTargetDocNo ||
          (Boolean(thisDocNo) && thisDocNo.toUpperCase() === driverNoteTargetDocNo.toUpperCase());
        const effectiveDocComment = noteAppliesToThisDoc
          ? driverNoteComment || driverAudioTranscript
          : null;

        // Rozpoznanie intencji naprawy z notatki przed bramką przedksięgową (zasada nieutraconych napraw)
        let docIsRepair = false;
        let docPurposeNote: string | null = explicitPurposeNote || null;
        if (noteAppliesToThisDoc && (effectiveDocComment || explicitIsRepairExpense === true)) {
          const repairEval =
            explicitIsRepairExpense !== null
              ? {
                is_repair_expense: explicitIsRepairExpense,
                purpose_note: explicitPurposeNote || effectiveDocComment,
              }
              : await detectRepairIntentFromNote(effectiveDocComment || '');
          docIsRepair = Boolean(repairEval.is_repair_expense);
          docPurposeNote = repairEval.purpose_note || docPurposeNote;
        }

        // Bramka przedksięgowa: kontrahent + warunkowy 2. agent + duplikat biznesowy + kompletność kontraktu
        const gateOutcome = await evaluateIngestionGate({
          payload: docPayload,
          driverSubmissionMode,
          biuroUploadMode,
          explicitSiteId,
          explicitSiteName,
          driverNoteComment: effectiveDocComment,
          isRepairExpense: docIsRepair,
          purposeNote: docPurposeNote,
          fileBuffer: docBuf || originalFileBuffer,
          mimeType: originalMimeType,
          fileName: fileNameForLog,
          sites: sitesList,
          siteAliases,
          isPreviewOnly: false,
        });

        const gatedPayload = gateOutcome.payload;

        if (gateOutcome.shouldQueueForBiuro) {
          const queuedItem = await enqueueRecoveryItem({
            sourceOrigin: driverConfirmedPhoto || Boolean(driverSubmissionMode) ? 'DRIVER_APP' : 'BIURO_UPLOAD',
            driverSubmissionMode,
            biuroUploadMode,
            submittedByUid: submittedByUidFromReq || (driverConfirmedPhoto ? 'DRIVER_APP' : 'BIURO'),
            submittedByName: driverNameFromReq || (driverConfirmedPhoto ? 'Kierowca' : 'Biuro'),
            reasons: gateOutcome.queueReasons,
            sourceFile: sourceFile || null,
            driverNoteText: effectiveDocComment || driverNoteText || null,
            driverAudioTranscript: driverAudioTranscript || null,
            vendorCheck: gateOutcome.vendorCheck,
            secondPassReport: gateOutcome.secondPassReport,
            duplicateConflict: gateOutcome.duplicateConflict,
            extractedPayload: gatedPayload,
            draftContract: gateOutcome.draftContract,
          });

          await BiuroLogger.log({
            run_id: runId,
            file_name: fileNameForLog,
            step: 'RECOVERY_QUEUE',
            level: 'WARN',
            message: `Odłożono dokument ${gateOutcome.draftContract.document_number || `#${docIdx + 1}`} do kolejki Biura ("Sprawdź"): ${gateOutcome.queueReasons.join(', ')}`,
            details: queuedItem.human_summary_pl,
          });

          processedResults.push({
            payload: gatedPayload,
            reconciledDelivery: null,
            invoiceReconciliation: null,
            documentNumber: gateOutcome.draftContract.document_number || null,
            documentType: gatedPayload.document?.type || 'NIEZNANY',
            documentCategory: gateOutcome.draftContract.invoice_category,
            status: 'QUEUED_FOR_BIURO',
            recoveryQueueId: queuedItem.id,
            queueReasons: gateOutcome.queueReasons,
            siteExpenseId: queuedItem.linked_site_expense_id || null,
          });
          // V2: Zakolejkuj dokument w paczkowym 2. Toku bez opóźniania 1. strzału
          void enqueueDocumentForV2Enrichment({
            source_collection: 'biuro_recovery_queue',
            source_doc_id: queuedItem.id,
            document_number: gateOutcome.draftContract.document_number || null,
            vendor_nip: gateOutcome.draftContract.vendor_nip || null,
            vendor_name: gateOutcome.draftContract.vendor_name || null,
            declared_site_id: gateOutcome.resolvedSiteId || explicitSiteId || null,
            printed_site_hint: gatedPayload.document?.printed_site_hint || null,
            storage_path: sourceFile?.storage_path || null,
            mime_type: sourceFile?.mime_type || originalMimeType || null,
            driver_clicked_mode: driverSubmissionMode || null,
          }).catch(() => {});
          continue;
        }

        // Ścieżka czystego PARAGONU (bez zakładania WZ/faktury — bezpośredni wpis wydatku budowy)
        if (gateOutcome.docKind === 'PARAGON') {
          const amount =
            gateOutcome.draftContract.total_gross ??
            gateOutcome.draftContract.total_net ??
            0;
          const paragonTitle =
            gatedPayload.items.slice(0, 2).map(i => i.raw_name).filter(Boolean).join(', ') ||
            docPurposeNote ||
            `Paragon ${gateOutcome.draftContract.document_number}`;
          const paragonExpId = await createPendingSiteExpense({
            siteId: gateOutcome.resolvedSiteId || 'BAZA_NAPRAWY',
            siteName: gateOutcome.resolvedSiteName || 'Budowa',
            title: paragonTitle,
            category: docIsRepair ? 'NAPRAWA' : 'ZAKUP',
            amount,
            awaitingAmount: amount <= 0,
            date: gateOutcome.draftContract.issue_date || getTodayWarsaw(),
            notes: docPurposeNote || effectiveDocComment || '',
            sourceType: 'PARAGON',
            linkedDocType: 'PARAGON',
            linkedDocNo: gateOutcome.draftContract.document_number,
            vendorName: gateOutcome.draftContract.vendor_name,
            vendorNip: gateOutcome.draftContract.vendor_nip,
            sourceFile: sourceFile || null,
            itemsPreview: gatedPayload.items.map(it => ({
              name: it.raw_name,
              quantity: it.quantity,
              unit: it.raw_unit,
              total_net: it.total_net,
            })),
            reportedByUid: submittedByUidFromReq || 'DRIVER_APP',
            reportedByName: driverNameFromReq || 'Kierowca',
          });

          processedResults.push({
            payload: gatedPayload,
            reconciledDelivery: null,
            invoiceReconciliation: null,
            documentNumber: gateOutcome.draftContract.document_number || null,
            documentType: 'PARAGON',
            documentCategory: gateOutcome.draftContract.invoice_category,
            status: 'PARAGON_RECORDED',
            siteExpenseId: paragonExpId,
          });
          continue;
        }

        const res = await processCanonicalDocument(gatedPayload, {
          runId,
          fileNameForLog,
          driverNoteText,
          vendorRules,
          policy,
          driverNotes,
          sites: sitesList,
          siteAliases,
          usedSiteRepeater,
          repeaterConfidence,
          sourceFile,
          explicitSiteId: gateOutcome.resolvedSiteId || explicitSiteId,
          explicitSiteName: gateOutcome.resolvedSiteName || explicitSiteName,
          driverConfirmedPhoto,
          driverNoteComment: effectiveDocComment,
          driverName: driverNameFromReq,
          forcedDirectNoWz: gateOutcome.docKind === 'FAKTURA_BEZ_WZ',
          detectedDiscountOrTransportNet: gateOutcome.secondPassReport.detected_discount_or_transport_net ?? null,
        });
        processedResults.push(res);

        // V2: Zapisz alias budowy z WZ kierowcy (np. "TC", "ściana na Stomilu" -> wybrana z listy budowa)
        const v2SiteId = gateOutcome.resolvedSiteId || explicitSiteId || res.reconciledDelivery?.parties.target_site_id || null;
        const v2SiteName = gateOutcome.resolvedSiteName || explicitSiteName || res.reconciledDelivery?.parties.target_site || null;
        const v2PrintedHint = gatedPayload.document?.printed_site_hint || null;
        if (v2SiteId && v2SiteName && v2PrintedHint && res.reconciledDelivery) {
          void recordDriverWzVendorSiteHint({
            vendorNip: res.reconciledDelivery.parties?.vendor?.nip || gatedPayload.document?.seller?.nip || null,
            vendorName: res.reconciledDelivery.parties?.vendor?.name || gatedPayload.document?.seller?.name || null,
            printedSiteHint: v2PrintedHint,
            chosenSiteId: v2SiteId,
            chosenSiteName: v2SiteName,
            wzNumber: res.reconciledDelivery.metadata?.source_wz_id || res.documentNumber || null,
          }).catch(() => {});
        }

        // V2: Dopisz zapisany dokument do kolejki paczkowej 2. Toku (automatycznie rusza po 10 plikach)
        const v2SourceCollection = res.reconciledDelivery
          ? 'reconciled_deliveries'
          : res.invoiceReconciliation
          ? 'reconciled_invoices'
          : null;
        const v2SourceDocId = res.reconciledDelivery
          ? res.reconciledDelivery.reconciliation_id
          : res.invoiceReconciliation
          ? buildInvoiceDocId(
              res.invoiceReconciliation.vendor_nip || gatedPayload.document?.seller?.nip || '',
              res.invoiceReconciliation.invoice_number || res.documentNumber || ''
            )
          : null;
        if (v2SourceCollection && v2SourceDocId) {
          void enqueueDocumentForV2Enrichment({
            source_collection: v2SourceCollection,
            source_doc_id: v2SourceDocId,
            document_number: res.documentNumber || gatedPayload.document?.number || null,
            vendor_nip: gatedPayload.document?.seller?.nip || null,
            vendor_name: gatedPayload.document?.seller?.name || null,
            declared_site_id: v2SiteId,
            printed_site_hint: v2PrintedHint,
            storage_path: sourceFile?.storage_path || null,
            mime_type: sourceFile?.mime_type || originalMimeType || null,
            driver_clicked_mode: driverSubmissionMode || null,
          }).catch(() => {});
        }

        // Gdy kierowca zatwierdził dokument ze zdjęcia: zapisz powiązany wpis w driver_wz_notes (dla WZ)
        // oraz utwórz oczekujący wpis w site_expenses, jeśli notatka wskazuje na naprawę/wymianę sprzętu
        if (driverConfirmedPhoto) {
          const isInvoiceDoc = gatedPayload.document?.type === 'FAKTURA';
          const docNo = res.documentNumber || gatedPayload.document?.number || null;
          let createdNoteId: string | null = null;

          if (!isInvoiceDoc && res.reconciledDelivery) {
            try {
              const noteRawText =
                effectiveDocComment ||
                `Zdjęcie WZ ${docNo || ''} na ${explicitSiteName || res.reconciledDelivery.parties.target_site}`;
              const noteEmbMap = effectiveDocComment
                ? await generateBatchEmbeddings([noteRawText])
                : null;
              const noteEmbedding = noteEmbMap?.get(noteRawText.trim());

              const noteRef = await adminDb.collection('driver_wz_notes').add({
                wz_ref: docNo || res.reconciledDelivery.metadata.source_wz_id,
                purchase_mode: 'WZ_DELIVERY',
                declared_line_count: gatedPayload.items?.length || null,
                raw_text: noteRawText,
                ...(noteEmbedding ? { note_embedding: noteEmbedding } : {}),
                vendor_hint: gatedPayload.document?.seller?.name || null,
                vendor_nip_hint: (gatedPayload.document?.seller?.nip || '').replace(/\D/g, '') || null,
                site_hint: explicitSiteName || res.reconciledDelivery.parties.target_site || null,
                site_id: explicitSiteId || res.reconciledDelivery.parties.target_site_id || null,
                items: (gatedPayload.items || []).slice(0, 5).map(it => ({
                  name: it.raw_name,
                  quantity: it.quantity ?? null,
                  unit: it.raw_unit || null,
                })),
                driver_name: driverNameFromReq || 'Kierowca',
                source: 'DRIVER_APP_PHOTO',
                event_date:
                  gatedPayload.document?.issue_date || getTodayWarsaw(),
                matched_document_no: res.reconciledDelivery.metadata.source_wz_id,
                matched_document_type: 'WZ',
                matched_at: new Date().toISOString(),
                created_at_iso: new Date().toISOString(),
              });
              createdNoteId = noteRef.id;
            } catch {
              // ignore non-fatal note write error
            }
          }

          if (docIsRepair && (explicitSiteId || res.reconciledDelivery?.parties.target_site_id || res.invoiceReconciliation?.target_site_id)) {
            const expSiteId =
              explicitSiteId ||
              res.reconciledDelivery?.parties.target_site_id ||
              res.invoiceReconciliation?.target_site_id ||
              '';
            const expSiteName =
              explicitSiteName ||
              res.reconciledDelivery?.parties.target_site ||
              res.invoiceReconciliation?.target_site ||
              'Budowa';
            const grossOrNet =
              gatedPayload.totals?.total_gross ||
              gatedPayload.totals?.total_net ||
              res.reconciledDelivery?.financial_summary?.total_gross_wz ||
              res.invoiceReconciliation?.total_net_ksef ||
              0;
            const itemsTitle =
              (gatedPayload.items || []).slice(0, 2).map(i => i.raw_name).join(', ') ||
              docPurposeNote ||
              `Zakup naprawczy (${docNo || (isInvoiceDoc ? 'FV' : 'WZ')})`;

            // Dla WZ i Faktury w site_expenses wystarczy link do kontraktu (bez dublowania zdjęcia)
            const siteExpId = await createPendingSiteExpense({
              siteId: expSiteId,
              siteName: expSiteName,
              title: itemsTitle,
              category: 'NAPRAWA',
              amount: grossOrNet > 0 ? grossOrNet : 0,
              awaitingAmount: grossOrNet <= 0,
              date: gatedPayload.document?.issue_date || getTodayWarsaw(),
              notes: docPurposeNote || effectiveDocComment || '',
              sourceType: isInvoiceDoc ? 'FV_REPAIR' : 'WZ_REPAIR',
              linkedDocType: isInvoiceDoc ? 'FAKTURA' : 'WZ',
              linkedDocId: isInvoiceDoc
                ? (docNo || '').replace(/[^A-Za-z0-9]/g, '_')
                : res.reconciledDelivery?.reconciliation_id || null,
              linkedDocNo: docNo,
              linkedNoteId: createdNoteId,
              vendorName: gatedPayload.document?.seller?.name || null,
              vendorNip: gatedPayload.document?.seller?.nip || null,
              sourceFile: null,
              itemsPreview: (gatedPayload.items || []).map(it => ({
                name: it.raw_name,
                quantity: it.quantity,
                unit: it.raw_unit,
                total_net: it.total_net,
              })),
              reportedByUid: submittedByUidFromReq || 'DRIVER_APP',
              reportedByName: driverNameFromReq || 'Kierowca',
            }).catch(err => {
              console.warn('[Process-Document] Błąd zapisu site_expenses:', err);
              return null;
            });
            res.siteExpenseId = siteExpId;
          }
        }
      } catch (docErr: unknown) {
        console.error(`[Process-Document] Błąd przetwarzania dokumentu #${docIdx + 1}:`, docErr);
        await BiuroLogger.log({
          run_id: runId,
          file_name: fileNameForLog,
          step: 'DOC_PROCESS_ERROR',
          level: 'ERROR',
          message: `Błąd przetwarzania dokumentu ${docPayload.document?.number || `#${docIdx + 1}`}: ${docErr instanceof Error ? docErr.message : String(docErr)}`,
        });

        // Awaryjne uratowanie dokumentu w kolejce Biura ("Sprawdź"), żeby zdjęcie i zgłoszenie naprawy nigdy nie przepadły
        let rescueQueueId: string | null = null;
        let rescueExpenseId: string | null = null;
        try {
          let fallbackSource: ReconciledDelivery['metadata']['source_file'] | undefined;
          const rescueBuf = docSourceBuffers.get(docPayload) || originalFileBuffer;
          if (rescueBuf) {
            fallbackSource = await uploadBiuroOriginal({
              buffer: rescueBuf,
              docType: docPayload.document?.type || 'WZ',
              docNumber: docPayload.document?.number || `ERR-${docIdx + 1}`,
              fileName: fileNameForLog,
              mimeType: originalMimeType || 'image/jpeg',
              runId: `${runId}_ERR`,
            });
          }
          const rescueDraft = buildDraftContractFromPayload({
            payload: docPayload,
            docKind: driverSubmissionMode === 'PARAGON' ? 'PARAGON' : driverSubmissionMode === 'DIRECT_NO_WZ' ? 'FAKTURA_BEZ_WZ' : 'WZ',
            targetSiteId: explicitSiteId,
            targetSiteName: explicitSiteName,
            driverComment: driverNoteComment || driverAudioTranscript,
            isRepairExpense: explicitIsRepairExpense === true,
            purposeNote: explicitPurposeNote || driverNoteComment || driverAudioTranscript,
          });
          const rescued = await enqueueRecoveryItem({
            sourceOrigin: driverConfirmedPhoto || Boolean(driverSubmissionMode) ? 'DRIVER_APP' : 'BIURO_UPLOAD',
            driverSubmissionMode,
            biuroUploadMode,
            submittedByUid: submittedByUidFromReq || null,
            submittedByName: driverNameFromReq || null,
            reasons: ['PROCESSING_ERROR'],
            sourceFile: fallbackSource || null,
            driverNoteText: driverNoteComment || driverNoteText || null,
            driverAudioTranscript: driverAudioTranscript || null,
            extractedPayload: docPayload,
            draftContract: rescueDraft,
          });
          rescueQueueId = rescued.id;
          rescueExpenseId = rescued.linked_site_expense_id || null;
        } catch {
          // ignore secondary fallback error
        }

        processedResults.push({
          payload: docPayload,
          reconciledDelivery: null,
          invoiceReconciliation: null,
          documentNumber: docPayload.document?.number || null,
          documentType: docPayload.document?.type || 'NIEZNANY',
          documentCategory: docPayload.document?.invoice_category || 'MATERIAL_PURCHASE',
          status: rescueQueueId ? 'QUEUED_FOR_BIURO' : 'ERROR',
          recoveryQueueId: rescueQueueId,
          queueReasons: rescueQueueId ? ['PROCESSING_ERROR'] : undefined,
          siteExpenseId: rescueExpenseId,
        });
      }
    }

    const firstResult = processedResults[0];
    const reconciledDelivery = firstResult?.reconciledDelivery || null;
    const invoiceReconciliation = firstResult?.invoiceReconciliation || null;
    const module2Status = firstResult?.status || 'SKIPPED';
    const allDocNumbers = processedResults
      .map(r => r.documentNumber)
      .filter((n): n is string => Boolean(n));

    if (processedResults.length > 1) {
      await BiuroLogger.log({
        run_id: runId,
        file_name: fileNameForLog,
        step: 'MULTI_DOC_PDF',
        level: 'SUCCESS',
        message: `Rozpoznano i przetworzono ${processedResults.length} dokumentów z paczki PDF: ${allDocNumbers.join(', ')}`,
      });
    }

    // Zapisz w historii przetworzonych plików (`biuro_ingest_history`) z pełną tablicą numerów
    try {
      const historyId = fileHash || `JSON-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const docCategory = firstResult?.documentCategory || 'MATERIAL_PURCHASE';

      await adminDb.collection('biuro_ingest_history').doc(historyId).set(
        {
          file_name: fileNameForLog,
          file_size: fileSize,
          sha256: fileHash,
          document_type: finalPayload.document?.type || 'NIEZNANY',
          document_number: allDocNumbers[0] || finalPayload.document?.number || null,
          document_numbers: allDocNumbers,
          document_category: docCategory,
          vendor_name: finalPayload.document?.seller?.name || null,
          status: module2Status,
          processed_count: processedResults.length,
          processed_at: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (histErr) {
      console.warn('[Process-Document] History save warning:', histErr);
    }

    const queuedResults = processedResults.filter(r => r.status === 'QUEUED_FOR_BIURO');

    return NextResponse.json({
      success: true,
      run_id: runId,
      multi_document: processedResults.length > 1,
      processed_count: processedResults.length,
      queued_for_biuro_count: queuedResults.length,
      recovery_queue_id: firstResult?.recoveryQueueId || null,
      queue_reasons: firstResult?.queueReasons || [],
      site_expense_id: firstResult?.siteExpenseId || null,
      extracted_numbers: processedResults.map(
        (r, idx) => r.documentNumber || `Dokument ${idx + 1}`
      ),
      data: finalPayload,
      reconciled_delivery: reconciledDelivery,
      invoice_reconciliation: invoiceReconciliation,
      extra_results: processedResults.slice(1).map(r => ({
        document_type: r.documentType,
        document_number: r.documentNumber,
        status: r.status,
        recovery_queue_id: r.recoveryQueueId || null,
        queue_reasons: r.queueReasons || [],
      })),
      a2a_meta: {
        route_decision: routeDecision,
        gatekeeper_verdict: gatekeeperVerdict,
        module2_status: module2Status,
        driver_audit: reconciledDelivery ? reconciledDelivery.driver_audit : null,
      }
    });

  } catch (error: unknown) {
    console.error('[Ingestion-Gateway-A2A] Błąd orkiestracji:', error);
    await BiuroLogger.log({
      run_id: runId,
      file_name: fileNameForLog,
      step: 'ERROR',
      level: 'ERROR',
      duration_ms: Math.round(performance.now() - runStart),
      message: error instanceof Error ? error.message : String(error),
      details: error instanceof Error ? error.stack?.slice(0, 800) : undefined,
    });
    return NextResponse.json(
      {
        error: 'Błąd podczas przetwarzania dokumentu w bramie ingestji A2A.',
        details: error instanceof Error ? error.message : String(error),
        run_id: runId,
      },
      { status: 500 }
    );
  }
}
