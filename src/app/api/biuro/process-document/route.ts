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
import { findBestDriverNoteForWz } from '@/lib/biuro/normalization/driver-note-matcher';
import { reconcilePendingInvoicesForVendor } from '@/lib/biuro/normalization/reconcile-pending-invoices';
import {
  applyInvoiceAllocationsToDeliveries,
  resolveInvoiceSiteForAllocation,
  rollbackInvoiceAllocationsFromDeliveries,
} from '@/lib/biuro/normalization/delivery-allocations';
import { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import { BiuroMatchingPolicy, DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import type { VendorNaturalRule } from '@/types/biuro/vendorRule.types';
import type { VendorCatalogItem } from '@/types/biuro/vendorCatalog.types';
import { adminDb, adminStorage } from '@/lib/firebase/admin';
import { BiuroLogger } from '@/lib/biuro/biuro-logger';
import { splitPdfIntoPageBuffers, mergePdfPageBuffers } from '@/lib/pdf/pdf-page-splitter';
import { matchSiteFromHint, type SiteAliasRule, type SiteRecord } from '@/lib/biuro/site-matcher';
import { loadSiteAliases } from '@/lib/biuro/site-aliases';
import { SiteRepeaterAgent } from '@/lib/biuro/ingestion/workers/site-repeater.agent';
import { extractFullTextFromPdf } from '@/lib/pdf/pdf-fast-extractor';
import { cleanupExpiredBiuroOriginals } from '@/lib/biuro/storage-cleanup';
import { DeterministicMathEngine } from '@/lib/biuro/normalization/deterministic-math.engine';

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

    const storagePath = `biuro_originals/${yyyyMm}/${prefix}_${cleanId}.${ext}`;
    const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
    const effectiveMime =
      ext === 'png' ? 'image/png' : ext === 'jpg' ? 'image/jpeg' : 'application/pdf';

    await adminStorage.bucket(bucketName).file(storagePath).save(params.buffer, {
      contentType: effectiveMime,
      resumable: false,
    });

    return {
      storage_path: storagePath,
      file_name: params.fileName,
      mime_type: effectiveMime,
      uploaded_at: now.toISOString(),
      expires_at: expiresAt,
    };
  } catch (err: any) {
    console.warn('[uploadBiuroOriginal] Błąd zapisu oryginału do Storage:', err);
    await BiuroLogger.log({
      run_id: params.runId,
      file_name: params.fileName,
      step: 'STORAGE_UPLOAD_WARN',
      level: 'WARN',
      message: `Nie udało się zapisać oryginału w Storage (dokument zaksięgowano normalnie): ${err?.message || String(err)}`,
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
  } = opts;
  let reconciledDelivery: ReconciledDelivery | null = null;
  let invoiceReconciliation: KSeFMatchResult | null = null;

  if (payload.document?.type === 'FAKTURA') {
    const invStart = performance.now();
    const sanitizedNip = (payload.document.seller?.nip || '').replace(/\D/g, '');
    const sellerUpper = (payload.document.seller?.name || '').toUpperCase();
    const matchedVendorRule = vendorRules.find(r =>
      (r.vendor_nip && sanitizedNip && r.vendor_nip.replace(/\D/g, '') === sanitizedNip) ||
      (r.vendor_name_pattern && sellerUpper.includes(r.vendor_name_pattern.toUpperCase()))
    );
    const invoiceNumber = payload.document.number || `FV-${Date.now()}`;
    const cleanInvId = invoiceNumber.replace(/[^A-Za-z0-9]/g, '_');
    const invoiceCategory =
      matchedVendorRule?.wz_mode === 'SUBCONTRACTOR_SERVICE'
        ? 'SUBCONTRACTOR_SERVICE'
        : payload.document.invoice_category || 'MATERIAL_PURCHASE';

    const siteMatch = matchSiteFromHint(payload.document.target_site_hint, sites, siteAliases);
    let siteMatchConfidence = siteMatch.confidence ?? 0;
    let siteMatchMethod: string = siteMatch.match_method ?? 'UNMATCHED';
    if (usedSiteRepeater && siteMatch.status === 'MATCHED') {
      const repPct = Math.round((repeaterConfidence ?? 0.7) * 100);
      siteMatchConfidence = Math.min(siteMatchConfidence, repPct);
      siteMatchMethod = 'REPEATER';
    }
    const invDocRef = adminDb.collection('reconciled_invoices').doc(cleanInvId);
    let existingManagerSig: KSeFMatchResult['manager_signature'] | undefined;
    try {
      const existingInvSnap = await invDocRef.get();
      if (existingInvSnap.exists) {
        existingManagerSig = (existingInvSnap.data() as KSeFMatchResult)?.manager_signature;
      }
    } catch {
      existingManagerSig = undefined;
    }

    if (invoiceCategory === 'SUBCONTRACTOR_SERVICE') {
      const matchedSiteId = siteMatch.matchedSiteId;
      const matchedSiteName = matchedSiteId ? siteMatch.matchedSiteName : null;

      invoiceReconciliation = {
        invoice_number: invoiceNumber,
        invoice_date: payload.document.issue_date || new Date().toISOString().slice(0, 10),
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
          .catch(() => {});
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

      invoiceReconciliation = KSeFReconciler.reconcileWithTier2Fallback({
        ksefInvoice: {
          invoice_number: invoiceNumber,
          invoice_date: payload.document.issue_date || new Date().toISOString().slice(0, 10),
          vendor_nip: sanitizedNip,
          vendor_name: payload.document.seller?.name || undefined,
          ksef_id: payload.document.ksef_id || null,
          target_site_hint: payload.document.target_site_hint || null,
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
        },
        deliveries: openDeliveries,
        driverNotes,
        policy,
        vendorRuleMode: matchedVendorRule?.wz_mode,
        vendorAliases,
        hasVendorWzHistory: openDeliveries.length > 0,
      });
      invoiceReconciliation.invoice_category = 'MATERIAL_PURCHASE';
      invoiceReconciliation.site_match_status = siteMatch.status;
      invoiceReconciliation.suggested_site_id = siteMatch.matchedSiteId;
      invoiceReconciliation.suggested_site_name = siteMatch.matchedSiteId ? siteMatch.matchedSiteName : null;
      invoiceReconciliation.site_candidates = siteMatch.candidates;
      invoiceReconciliation.site_match_confidence = siteMatchConfidence;
      invoiceReconciliation.site_match_method = siteMatchMethod;
      if (sourceFile) {
        invoiceReconciliation.source_file = sourceFile;
      }
      invoiceReconciliation.manager_signature = existingManagerSig ?? { is_signed: false };
      if (
        !invoiceReconciliation.target_site_id &&
        invoiceReconciliation.site_match_status === 'MATCHED' &&
        invoiceReconciliation.suggested_site_id &&
        invoiceReconciliation.suggested_site_name
      ) {
        invoiceReconciliation.target_site_id = invoiceReconciliation.suggested_site_id;
        invoiceReconciliation.target_site = invoiceReconciliation.suggested_site_name;
      }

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
          .catch(() => {});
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
            driverName: undefined,
          }
        : autoMatchedNoteResult
        ? {
            text: autoMatchedNoteResult.verificationText,
            driverName: autoMatchedNoteResult.note.driver_name,
            siteId: autoMatchedNoteResult.note.site_id || autoMatchedNoteResult.resolvedSite?.siteId || null,
            siteHint: autoMatchedNoteResult.note.site_hint || autoMatchedNoteResult.resolvedSite?.siteName || null,
          }
        : undefined;

      reconciledDelivery = await Module2Orchestrator.process({
        canonicalPayload: payload,
        driverAudioNote: effectiveDriverAudioNote,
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
          .catch(() => {});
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
        await reconcilePendingInvoicesForVendor(reconciledDelivery.parties.vendor.nip).catch(() => {});
      }
    } catch (m2Error: any) {
      console.warn('[Process-Document] Module 2 Orchestrator non-fatal warning:', m2Error);
      await BiuroLogger.log({
        run_id: runId,
        file_name: fileNameForLog,
        step: 'MODULE2',
        level: 'WARN',
        duration_ms: Math.round(performance.now() - m2Start),
        message: `Ostrzeżenie Modułu 2 (${payload.document?.number || 'WZ'}): ${m2Error?.message || String(m2Error)}`,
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
  const runId = `RUN-${Date.now().toString(36).toUpperCase()}`;
  const runStart = performance.now();
  let fileNameForLog = 'nieznany_plik';

  void cleanupExpiredBiuroOriginals().catch(() => {});

  try {
    let finalPayload: CanonicalIngestPayload;
    let extraPayloads: CanonicalIngestPayload[] = [];
    let driverNoteText = '';
    let routeDecision: any = null;
    let gatekeeperVerdict: any = null;
    let fileHash: string | null = null;
    let fileSize = 0;
    let originalFileBuffer: Buffer | null = null;
    let originalMimeType = '';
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
      finalPayload = jsonBody.canonicalPayload || jsonBody;
      if (jsonBody.driverText) driverNoteText = jsonBody.driverText;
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
      // Obsługa multipart FormData (upload pliku)
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      const customDriverText = formData.get('driverText') as string | null;
      if (customDriverText) driverNoteText = customDriverText;

      if (!file) {
        return NextResponse.json(
          { error: 'Nie przesłano pliku (wymagane pole "file" w formularzu multipart).' },
          { status: 400 }
        );
      }

      const fileName = file.name || 'dokument.bin';
      fileNameForLog = fileName;
      const mimeType = file.type || '';
      const forceReprocess = formData.get('force') === 'true';
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      originalFileBuffer = buffer;
      originalMimeType = mimeType;
      fileSize = buffer.length;
      fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

      // ── KROK 0: Ochrona przed duplikatami (`biuro_ingest_history`) ─────────
      if (!forceReprocess) {
        try {
          const byHashSnap = await adminDb.collection('biuro_ingest_history').doc(fileHash).get();
          let existingDup: any = byHashSnap.exists ? { id: byHashSnap.id, ...byHashSnap.data() } : null;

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
        message: `Rozpoczęto przetwarzanie pliku (${(buffer.length / 1024).toFixed(1)} KB, MIME: ${mimeType || 'brak'})`,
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
        route: any;
        gatekeeper: any;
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
          // Na poziomie pojedynczej strony przed scaleniem sprawdzamy tylko pusty / technicznie błędny wynik FastPath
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
        const pageResults: Array<{ payload: CanonicalIngestPayload; route: any; gatekeeper: any }> = [];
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

        // Scal strony mające ten sam numer dokumentu LUB oznaczone jako kontynuacja (is_continuation / brak numeru),
        // ignorując puste strony techniczne (np. sama strona z kodem QR).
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

          // Ignoruj puste strony techniczne (np. sama strona z kodem QR bez pozycji i bez sum)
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

        // Walidacja kwotowa GatekeeperAgent dopiero po scaleniu stron dokumentu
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
          message: `Wybrano: ${routeDecision.targetAgent} (${routeDecision.sourceType})`,
          details: routeDecision.reason,
        });
        await BiuroLogger.log({
          run_id: runId,
          file_name: fileName,
          step: 'WORKER',
          level: 'INFO',
          duration_ms: Math.round(performance.now() - workerStart),
          message: `${routeDecision.targetAgent} wyekstrahował ${finalPayload.items?.length || 0} pozycji (Nr: ${finalPayload.document?.number || 'brak'})`,
        });
        await BiuroLogger.log({
          run_id: runId,
          file_name: fileName,
          step: 'GATEKEEPER',
          level: gatekeeperVerdict.isValid ? 'INFO' : 'WARN',
          message: gatekeeperVerdict.isValid
            ? 'Walidacja Gatekeeper: OK'
            : `Walidacja Gatekeeper: ${gatekeeperVerdict.reason}`,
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
      sitesList = sitesSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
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

        if (missingSiteHint) {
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

        const res = await processCanonicalDocument(docPayload, {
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
        });
        processedResults.push(res);
      } catch (docErr: any) {
        console.error(`[Process-Document] Błąd przetwarzania dokumentu #${docIdx + 1}:`, docErr);
        await BiuroLogger.log({
          run_id: runId,
          file_name: fileNameForLog,
          step: 'DOC_PROCESS_ERROR',
          level: 'ERROR',
          message: `Błąd przetwarzania dokumentu ${docPayload.document?.number || `#${docIdx + 1}`}: ${docErr?.message || String(docErr)}`,
        });
        processedResults.push({
          payload: docPayload,
          reconciledDelivery: null,
          invoiceReconciliation: null,
          documentNumber: docPayload.document?.number || null,
          documentType: docPayload.document?.type || 'NIEZNANY',
          documentCategory: docPayload.document?.invoice_category || 'MATERIAL_PURCHASE',
          status: 'ERROR',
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

    return NextResponse.json({
      success: true,
      run_id: runId,
      multi_document: processedResults.length > 1,
      processed_count: processedResults.length,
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
      })),
      a2a_meta: {
        route_decision: routeDecision,
        gatekeeper_verdict: gatekeeperVerdict,
        module2_status: module2Status,
        driver_audit: reconciledDelivery ? reconciledDelivery.driver_audit : null,
      }
    });

  } catch (error: any) {
    console.error('[Ingestion-Gateway-A2A] Błąd orkiestracji:', error);
    await BiuroLogger.log({
      run_id: runId,
      file_name: fileNameForLog,
      step: 'ERROR',
      level: 'ERROR',
      duration_ms: Math.round(performance.now() - runStart),
      message: error?.message || String(error),
      details: error?.stack?.slice(0, 800),
    });
    return NextResponse.json(
      {
        error: 'Błąd podczas przetwarzania dokumentu w bramie ingestji A2A.',
        details: error?.message || String(error),
        run_id: runId,
      },
      { status: 500 }
    );
  }
}
