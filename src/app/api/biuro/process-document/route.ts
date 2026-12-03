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
import { reconcilePendingInvoicesForVendor } from '@/lib/biuro/normalization/reconcile-pending-invoices';
import { applyInvoiceAllocationsToDeliveries } from '@/lib/biuro/normalization/delivery-allocations';
import { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import { BiuroMatchingPolicy, DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import type { VendorNaturalRule } from '@/types/biuro/vendorRule.types';
import type { VendorCatalogItem } from '@/types/biuro/vendorCatalog.types';
import { adminDb } from '@/lib/firebase/admin';
import { BiuroLogger } from '@/lib/biuro/biuro-logger';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  const runId = `RUN-${Date.now().toString(36).toUpperCase()}`;
  const runStart = performance.now();
  let fileNameForLog = 'nieznany_plik';

  try {
    let finalPayload: CanonicalIngestPayload;
    let extraPayloads: CanonicalIngestPayload[] = [];
    let driverNoteText = '';
    let routeDecision: any = null;
    let gatekeeperVerdict: any = null;
    let fileHash: string | null = null;
    let fileSize = 0;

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

      // ── KROK 1: Dyspozytor (Ingestion Router Agent) ──────────────────────────
      routeDecision = IngestionRouterAgent.inspect(buffer, fileName, mimeType);
      await BiuroLogger.log({
        run_id: runId,
        file_name: fileName,
        step: 'ROUTER',
        level: 'INFO',
        message: `Wybrano: ${routeDecision.targetAgent} (${routeDecision.sourceType})`,
        details: routeDecision.reason,
      });

      // ── KROK 2: Uruchomienie wyznaczonego Agenta Roboczego ──────────────────
      const workerStart = performance.now();
      switch (routeDecision.targetAgent) {
        case 'Agent-KSeF':
          finalPayload = await KsefWorkerAgent.process(buffer, fileName);
          break;

        case 'Agent-Audio':
          finalPayload = await AudioWorkerAgent.process(buffer, fileName, mimeType);
          break;

        case 'Agent-FastPath':
          finalPayload = await FastPathWorkerAgent.process(buffer, fileName, vendorRulesContext);
          break;

        case 'Agent-Vision':
        default: {
          const visionDocs = await VisionWorkerAgent.processMulti(buffer, fileName, mimeType, { vendorRulesContext });
          finalPayload = visionDocs[0];
          extraPayloads = visionDocs.slice(1);
          break;
        }
      }

      await BiuroLogger.log({
        run_id: runId,
        file_name: fileName,
        step: 'WORKER',
        level: 'INFO',
        duration_ms: Math.round(performance.now() - workerStart),
        message: `${routeDecision.targetAgent} wyekstrahował ${finalPayload.items?.length || 0} pozycji (Nr: ${finalPayload.document?.number || 'brak'})`,
      });

      // ── KROK 3: Walidacja Syntaktyczna (Gatekeeper Agent) ────────────────────
      gatekeeperVerdict = GatekeeperAgent.validate(finalPayload);
      await BiuroLogger.log({
        run_id: runId,
        file_name: fileName,
        step: 'GATEKEEPER',
        level: gatekeeperVerdict.isValid ? 'INFO' : 'WARN',
        message: gatekeeperVerdict.isValid
          ? 'Walidacja Gatekeeper: OK'
          : `Walidacja Gatekeeper: ${gatekeeperVerdict.reason}`,
      });

      // ── KROK 4: A2A Handshake Fallback (Siatka bezpieczeństwa) ───────────────
      if (!gatekeeperVerdict.isValid && gatekeeperVerdict.requiresFallback && routeDecision.targetAgent === 'Agent-FastPath') {
        const fbStart = performance.now();
        const fallbackPayload = await VisionWorkerAgent.process(buffer, fileName, mimeType, {
          fallbackFrom: 'Agent-FastPath',
          fallbackReason: gatekeeperVerdict.reason,
          vendorRulesContext,
        });
        const fallbackVerdict = GatekeeperAgent.validate(fallbackPayload);
        finalPayload = fallbackPayload;
        gatekeeperVerdict = fallbackVerdict;

        await BiuroLogger.log({
          run_id: runId,
          file_name: fileName,
          step: 'FALLBACK_VISION',
          level: fallbackVerdict.isValid ? 'WARN' : 'ERROR',
          duration_ms: Math.round(performance.now() - fbStart),
          message: `Przełączono FastPath → Vision. Wynik: ${fallbackVerdict.isValid ? 'OK' : fallbackVerdict.reason}`,
        });
      }
    }

    // ── KROK 5-10: ROZLICZENIE FAKTURY (N-do-1) LUB ORKIESTRACJA WZ (MODUŁ 2) ──
    let reconciledDelivery: ReconciledDelivery | null = null;
    let invoiceReconciliation: KSeFMatchResult | null = null;

    if (finalPayload.document?.type === 'FAKTURA') {
      const invStart = performance.now();
      const sanitizedNip = (finalPayload.document.seller?.nip || '').replace(/\D/g, '');
      const sellerUpper = (finalPayload.document.seller?.name || '').toUpperCase();
      const matchedVendorRule = vendorRules.find(r =>
        (r.vendor_nip && sanitizedNip && r.vendor_nip.replace(/\D/g, '') === sanitizedNip) ||
        (r.vendor_name_pattern && sellerUpper.includes(r.vendor_name_pattern.toUpperCase()))
      );
      const invoiceNumber = finalPayload.document.number || `FV-${Date.now()}`;
      const cleanInvId = invoiceNumber.replace(/[^A-Za-z0-9]/g, '_');
      const invoiceCategory =
        matchedVendorRule?.wz_mode === 'SUBCONTRACTOR_SERVICE'
          ? 'SUBCONTRACTOR_SERVICE'
          : finalPayload.document.invoice_category || 'MATERIAL_PURCHASE';

      if (invoiceCategory === 'SUBCONTRACTOR_SERVICE') {
        // Faktura usługowa podwykonawcy — nie wymaga WZ
        let matchedSiteId: string | null = null;
        let matchedSiteName: string | null = finalPayload.document.target_site_hint || null;
        if (matchedSiteName) {
          try {
            const sitesSnap = await adminDb.collection('sites').get();
            const hintTokens = matchedSiteName.toUpperCase().split(/[\s,/-]+/).filter(t => t.length > 2);
            let bestScore = 0;
            for (const sDoc of sitesSnap.docs) {
              const sData = sDoc.data() as any;
              const siteText = `${sData.name || ''} ${sData.location || ''}`.toUpperCase();
              const score = hintTokens.filter(t => siteText.includes(t)).length;
              if (score > bestScore) {
                bestScore = score;
                matchedSiteId = sDoc.id;
                matchedSiteName = sData.name || sData.location;
              }
            }
          } catch {
            // ignore
          }
        }

        invoiceReconciliation = {
          invoice_number: invoiceNumber,
          invoice_date: finalPayload.document.issue_date || new Date().toISOString().slice(0, 10),
          vendor_nip: sanitizedNip,
          vendor_name: finalPayload.document.seller?.name || undefined,
          ksef_id: finalPayload.document.ksef_id || null,
          invoice_category: 'SUBCONTRACTOR_SERVICE',
          item_matches: finalPayload.items.map(it => ({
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
          total_net_ksef: finalPayload.totals?.total_net ?? 0,
          total_net_wz_matched: 0,
          overall_status: 'SUBCONTRACTOR_SERVICE_PENDING',
          target_site: matchedSiteName,
          target_site_id: matchedSiteId,
        };

        await adminDb.collection('reconciled_invoices').doc(cleanInvId).set(
          {
            ...invoiceReconciliation,
            updated_at: new Date().toISOString(),
          },
          { merge: true }
        );

        await BiuroLogger.log({
          run_id: runId,
          file_name: fileNameForLog,
          step: 'SUBCONTRACTOR_INVOICE',
          level: 'INFO',
          duration_ms: Math.round(performance.now() - invStart),
          message: `Rozpoznano fakturę usługową podwykonawcy ${invoiceNumber} (nie wymaga WZ). Budowa: ${matchedSiteName || 'Do przypisania'}`,
        });
      } else {
        let policy = DEFAULT_BIURO_MATCHING_POLICY;
        try {
          const policySnap = await adminDb.doc('settings/biuro_matching_policy').get();
          if (policySnap.exists) policy = policySnap.data() as BiuroMatchingPolicy;
        } catch {
          // fallback to default
        }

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

        let driverNotes: DriverNoteCandidate[] = [];
        try {
          const notesSnap = await adminDb.collection('driver_wz_notes').limit(50).get();
          driverNotes = notesSnap.docs.map(d => ({
            id: d.id,
            ...(d.data() as Omit<DriverNoteCandidate, 'id'>),
          }));
        } catch {
          // ignore
        }

        invoiceReconciliation = KSeFReconciler.reconcileWithTier2Fallback({
          ksefInvoice: {
            invoice_number: invoiceNumber,
            invoice_date: finalPayload.document.issue_date || new Date().toISOString().slice(0, 10),
            vendor_nip: sanitizedNip,
            vendor_name: finalPayload.document.seller?.name || undefined,
            ksef_id: finalPayload.document.ksef_id || null,
            target_site_hint: finalPayload.document.target_site_hint || null,
            referenced_wz_numbers: finalPayload.document.referenced_wz_numbers || [],
            items: finalPayload.items.map(it => ({
              name: it.raw_name,
              quantity: it.quantity,
              unit: it.raw_unit,
              unit_price_net: it.unit_price_net ?? 0,
              total_net: it.total_net ?? 0,
              vat_rate: it.vat_rate ?? undefined,
            })),
            total_net: finalPayload.totals?.total_net ?? 0,
          },
          deliveries: openDeliveries,
          driverNotes,
          policy,
          vendorRuleMode: matchedVendorRule?.wz_mode,
          vendorAliases,
        });
        invoiceReconciliation.invoice_category = 'MATERIAL_PURCHASE';

        await adminDb.collection('reconciled_invoices').doc(cleanInvId).set(
          {
            ...invoiceReconciliation,
            updated_at: new Date().toISOString(),
          },
          { merge: true }
        );

        await applyInvoiceAllocationsToDeliveries(invoiceNumber, invoiceReconciliation.item_matches);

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
        reconciledDelivery = await Module2Orchestrator.process({
          canonicalPayload: finalPayload,
          driverAudioNote: driverNoteText ? {
            text: driverNoteText,
            driverName: undefined,
          } : undefined,
          persistToFirestore: true,
        });

        await BiuroLogger.log({
          run_id: runId,
          file_name: fileNameForLog,
          step: 'MODULE2',
          level: 'SUCCESS',
          duration_ms: Math.round(performance.now() - m2Start),
          message: `Zakończono (${reconciledDelivery.metadata.status}), budowa: ${reconciledDelivery.parties.target_site}, ID: ${reconciledDelivery.reconciliation_id}`,
          details: reconciledDelivery.driver_audit?.verdict_reason,
        });

        // Przelicz ponownie oczekujące faktury tego dostawcy (np. brakujące WZ właśnie wpłynęło)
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
          message: `Ostrzeżenie Modułu 2: ${m2Error?.message || String(m2Error)}`,
        });
      }
    }

    const module2Status = invoiceReconciliation
      ? invoiceReconciliation.overall_status
      : reconciledDelivery
      ? reconciledDelivery.metadata.status
      : 'SKIPPED';

    // Zapisz w historii przetworzonych plików (`biuro_ingest_history`)
    try {
      const historyId = fileHash || `JSON-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const docCategory =
        invoiceReconciliation?.invoice_category ||
        reconciledDelivery?.metadata?.document_category ||
        finalPayload.document?.invoice_category ||
        'MATERIAL_PURCHASE';

      await adminDb.collection('biuro_ingest_history').doc(historyId).set(
        {
          file_name: fileNameForLog,
          file_size: fileSize,
          sha256: fileHash,
          document_type: finalPayload.document?.type || 'NIEZNANY',
          document_number: finalPayload.document?.number || null,
          document_category: docCategory,
          vendor_name: finalPayload.document?.seller?.name || null,
          status: module2Status,
          processed_at: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (histErr) {
      console.warn('[Process-Document] History save warning:', histErr);
    }

    // Jeśli wielostronicowy skan PDF zawierał kolejne dokumenty (np. 7 WZ w jednym pliku), przetwórz pozostałe
    const extraProcessedNumbers: string[] = [];
    if (extraPayloads.length > 0) {
      for (const extra of extraPayloads) {
        try {
          if (extra.document?.type === 'WZ') {
            const extraDel = await Module2Orchestrator.process({
              canonicalPayload: extra,
              driverAudioNote: driverNoteText ? { text: driverNoteText, driverName: undefined } : undefined,
              persistToFirestore: true,
            });
            extraProcessedNumbers.push(extra.document?.number || extraDel.reconciliation_id);
            if (extraDel.parties?.vendor?.nip) {
              await reconcilePendingInvoicesForVendor(extraDel.parties.vendor.nip).catch(() => {});
            }
          }
        } catch (extraErr) {
          console.warn('[Process-Document] Extra multi-doc item warning:', extraErr);
        }
      }
      await BiuroLogger.log({
        run_id: runId,
        file_name: fileNameForLog,
        step: 'MULTI_DOC_PDF',
        level: 'SUCCESS',
        message: `Rozpoznano i zapisano ${1 + extraProcessedNumbers.length} oddzielnych dokumentów z wielostronicowego PDF: ${[
          finalPayload.document?.number || '1',
          ...extraProcessedNumbers,
        ].join(', ')}`,
      });
    }

    return NextResponse.json({
      success: true,
      run_id: runId,
      multi_document: extraProcessedNumbers.length > 0,
      processed_count: 1 + extraProcessedNumbers.length,
      extracted_numbers: [
        finalPayload.document?.number || 'Dokument 1',
        ...extraProcessedNumbers,
      ],
      data: finalPayload,
      reconciled_delivery: reconciledDelivery,
      invoice_reconciliation: invoiceReconciliation,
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
