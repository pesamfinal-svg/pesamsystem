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
import { IngestionRouterAgent } from '@/lib/biuro/ingestion/router.agent';
import { KsefWorkerAgent } from '@/lib/biuro/ingestion/workers/ksef.agent';
import { FastPathWorkerAgent } from '@/lib/biuro/ingestion/workers/fast-path.agent';
import { VisionWorkerAgent } from '@/lib/biuro/ingestion/workers/vision.agent';
import { AudioWorkerAgent } from '@/lib/biuro/ingestion/workers/audio.agent';
import { GatekeeperAgent } from '@/lib/biuro/ingestion/gatekeeper.agent';
import { Module2Orchestrator } from '@/lib/biuro/normalization/module2-orchestrator';
import { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import { ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import { BiuroLogger } from '@/lib/biuro/biuro-logger';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  const runId = `RUN-${Date.now().toString(36).toUpperCase()}`;
  const runStart = performance.now();
  let fileNameForLog = 'nieznany_plik';

  try {
    let finalPayload: CanonicalIngestPayload;
    let driverNoteText = '';
    let routeDecision: any = null;
    let gatekeeperVerdict: any = null;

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
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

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
          finalPayload = await FastPathWorkerAgent.process(buffer, fileName);
          break;

        case 'Agent-Vision':
        default:
          finalPayload = await VisionWorkerAgent.process(buffer, fileName, mimeType);
          break;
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
          fallbackReason: gatekeeperVerdict.reason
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

    // ── KROK 5-10: NATYCHMIASTOWA AUTOMATYCZNA ORKIESTRACJA MODUŁU 2 ─────────
    let reconciledDelivery: ReconciledDelivery | null = null;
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

    return NextResponse.json({
      success: true,
      run_id: runId,
      data: finalPayload,
      reconciled_delivery: reconciledDelivery,
      a2a_meta: {
        route_decision: routeDecision,
        gatekeeper_verdict: gatekeeperVerdict,
        module2_status: reconciledDelivery ? reconciledDelivery.metadata.status : 'SKIPPED',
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
