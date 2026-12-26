// src/app/api/fintable/os/execute-settlement/route.ts
//
// Szybki Wykonawca Rozliczeń ze Schematu w QDŁATY OS:
// 1. Uruchamia deterministyczne funkcje JS ze schematu dostawcy (0 zł, < 15 ms).
// 2. Jeśli zostały niesparowane pozycje na fakturze ORAZ wolne pozycje na WZ (np. skróty nazw),
//    budzi szybki i tani model `gemini-3.5-flash-lite`, który paruje semantycznie wyłącznie
//    te sporne wiersze i proponuje trwałe aliasy do zapisania w schemacie dostawcy.

import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  normalizeSettlementText,
  runDeterministicSettlement,
} from '@/lib/fintable/settlementEngine';
import type { ContextDocumentRecord } from '@/lib/fintable/contextDocumentTypes';
import type {
  ContractorTemplate,
  IncomingDocumentRecord,
  SettlementLearnedAlias,
  SettlementSchema,
  SettlementSemanticPairHint,
} from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
}

function extractJsonArrayOrObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

interface BrainStepEvent {
  id: string;
  tool: string;
  category: 'DATA' | 'TOOL' | 'MODEL' | 'JS_ENGINE' | 'SCHEMA';
  title: string;
  detail: string;
  status: 'running' | 'done' | 'warning' | 'error';
  model?: string;
  durationMs?: number;
  payload?: unknown;
  timestampIso: string;
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      stream?: boolean;
      siteName?: string;
      supplierNip?: string;
      supplierName?: string;
      invoices?: IncomingDocumentRecord[];
      wzDocs?: IncomingDocumentRecord[];
      commercialDocs?: IncomingDocumentRecord[];
      contractDocs?: ContextDocumentRecord[];
      supplierTemplates?: ContractorTemplate[];
      schema?: SettlementSchema;
      manualPairHints?: SettlementSemanticPairHint[];
    };

    if (!body.schema) {
      return NextResponse.json(
        { success: false, error: 'Brak schematu rozliczenia dla tego dostawcy.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const wantStream = body.stream === true;
    const siteName = String(body.siteName || 'Budowa');
    const supplierNip = String(body.supplierNip || body.schema.supplierNip || '');
    const supplierName = String(body.supplierName || body.schema.supplierName || 'Dostawca');
    const invoices = Array.isArray(body.invoices) ? body.invoices : [];
    const wzDocs = Array.isArray(body.wzDocs) ? body.wzDocs : [];
    const commercialDocs = Array.isArray(body.commercialDocs) ? body.commercialDocs : [];
    const contractDocs = Array.isArray(body.contractDocs) ? body.contractDocs : [];
    const supplierTemplates = Array.isArray(body.supplierTemplates) ? body.supplierTemplates : [];
    const schema = body.schema;
    const baseHints = Array.isArray(body.manualPairHints) ? body.manualPairHints : [];

    const executePipeline = async (emitStep: (step: BrainStepEvent) => void) => {
      emitStep({
        id: 'exec_load',
        tool: 'load_settlement_schema',
        category: 'SCHEMA',
        title: `Załadowano schemat: ${schema.schemaName} (v${schema.version})`,
        detail: `Faktury: ${invoices.length} · WZ: ${wzDocs.length} · Tryb łączenia: ${schema.documentLinking} · Polityka cen: ${schema.pricePolicy.mode} · Wyuczone aliasy: ${schema.learnedItemAliases.length}`,
        status: 'done',
        payload: {
          schemat: {
            nazwa: schema.schemaName,
            laczenie: schema.documentLinking,
            politykaCen: schema.pricePolicy,
            kompletnosc: schema.completenessPolicy,
            aliasy: schema.learnedItemAliases.length,
          },
          faktury: invoices.map((i) => ({ nr: i.dokument.numer, netto: i.podsumowanie.razemNetto })),
          wz: wzDocs.map((w) => ({ nr: w.dokument.numer, netto: w.podsumowanie.razemNetto })),
        },
        timestampIso: new Date().toISOString(),
      });

      // Pass 1: 100% deterministic JS execution (0 PLN)
      const tPass1 = Date.now();
      const pass1 = runDeterministicSettlement({
        siteName,
        supplierNip,
        supplierName,
        invoices,
        wzDocs,
        commercialDocs,
        contractDocs,
        supplierTemplates,
        schema,
        semanticHints: baseHints,
        executorModel: 'JS Deterministyczny (0 zł)',
      });

      const unmatchedInvLines = pass1.lineMatches.filter(
        (m) => m.status === 'EXTRA_ON_INVOICE_NO_WZ'
      );
      const openWzLines = pass1.openWzRemainders;

      emitStep({
        id: 'exec_pass1',
        tool: 'runDeterministicSettlement',
        category: 'JS_ENGINE',
        title: 'Przebieg 1: Deterministyczny silnik JS (0 zł)',
        detail: `Sparowano OK: ${pass1.summary.matchedLinesCount} · Rabat WZ>FV: ${pass1.summary.discountLinesCount} · Niesparowane na FV: ${unmatchedInvLines.length} · Wolne pozycje WZ: ${openWzLines.length}`,
        status: unmatchedInvLines.length > 0 ? 'warning' : 'done',
        model: 'JS Deterministyczny (0 zł)',
        durationMs: Math.max(1, Date.now() - tPass1),
        payload: {
          sladSilnikaJs: pass1.trace,
          podsumowanie: pass1.summary,
          niesparowanePozycjeFv: unmatchedInvLines.map((m) => ({
            lp: m.invoiceLineLp,
            nazwa: m.invoiceProductName,
            ilosc: m.invoiceQuantity,
            netto: m.invoiceNetValue,
          })),
          wolnePozycjeWz: openWzLines.map((w) => ({
            wz: w.wzNumber,
            lp: w.wzLineLp,
            nazwa: w.productName,
            pozostalo: w.remainingQuantity,
          })),
        },
        timestampIso: new Date().toISOString(),
      });

      if (
        !schema.itemMatching.useSmallModelSemanticFallback ||
        unmatchedInvLines.length === 0 ||
        openWzLines.length === 0
      ) {
        return {
          success: true,
          result: pass1,
          suggestedAliases: [] as SettlementLearnedAlias[],
          flashInvoked: false,
        };
      }

      // Pass 2: Small Flash-Lite model ONLY on remaining unmatched lines
      const tFlash = Date.now();
      const ai = createGeminiClient();
      const unmatchedSample = unmatchedInvLines.slice(0, 25).map((m) => ({
        invoiceDocumentId: m.invoiceDocumentId,
        invoiceLineLp: m.invoiceLineLp,
        name: m.invoiceProductName,
        qty: m.invoiceQuantity,
        unit: m.invoiceUnit,
        unitNet: m.invoiceUnitNetPrice,
        net: m.invoiceNetValue,
      }));
      const openWzSample = openWzLines.slice(0, 35).map((w) => ({
        wzDocumentId: w.wzDocumentId,
        wzLineLp: w.wzLineLp,
        wzNumber: w.wzNumber,
        name: w.productName,
        remainingQty: w.remainingQuantity,
        unit: w.unit,
        unitNet: w.unitNetPrice,
        net: w.remainingNetValue,
      }));

      emitStep({
        id: 'exec_flash',
        tool: 'SMALL_MODEL_SEMANTIC_MATCH',
        category: 'MODEL',
        title: 'Doparowanie semantyczne niesparowanych pozycji (Flash-Lite)',
        detail: `Wysyłam ${unmatchedSample.length} niesparowanych pozycji FV oraz ${openWzSample.length} wolnych pozycji WZ do szybkiego modelu...`,
        status: 'running',
        model: 'gemini-3.5-flash-lite',
        payload: {
          niesparowanePozycjeFv: unmatchedSample,
          wolnePozycjeWz: openWzSample,
        },
        timestampIso: new Date().toISOString(),
      });

      const flashPrompt = `Jesteś szybkim wykonawcą rozliczenia WZ ↔ Faktura w QDŁATY OS.
Dostawca: ${supplierName}. Zasady schematu: ${schema.verbalGuidelines}.
Poniżej masz WYŁĄCZNIE niesparowane pozycje z faktury oraz pozostałe wolne pozycje z WZ.
Sparuj ze sobą te pozycje, które oznaczają ten sam towar budowlany (np. skrót magazynowy na WZ vs pełna nazwa na FV, albo przeliczenie op./pal. na szt.). Jeśli pozycja na fakturze nie odpowiada żadnej z WZ, NIE wymyślaj dopasowania na siłę.

NIESPAROWANE POZYCJE Z FAKTURY:
${JSON.stringify(unmatchedSample)}

WOLNE POZYCJE Z WZ:
${JSON.stringify(openWzSample)}

Zwróć wyłącznie JSON:
{
  "pairs": [
    {
      "invoiceDocumentId": "...",
      "invoiceLineLp": 1,
      "wzDocumentId": "...",
      "wzLineLp": 2,
      "confidence": 0.94,
      "unitMultiplier": 1,
      "reasonPl": "Krótkie uzasadnienie dopasowania"
    }
  ],
  "summaryNotePl": "1 zdanie podsumowania co doparował Flash-Lite"
}`;

      let flashHints: SettlementSemanticPairHint[] = [];
      let flashSummary = '';
      let flashModelUsed = 'gemini-3.5-flash-lite';

      for (const model of ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-3.5-flash']) {
        try {
          const res = await ai.models.generateContent({
            model,
            contents: flashPrompt,
            config: {
              temperature: 0.1,
              responseMimeType: 'application/json',
            },
          });
          const parsed = extractJsonArrayOrObject(res.text || '');
          if (parsed && Array.isArray(parsed.pairs)) {
            flashModelUsed = model;
            flashHints = (parsed.pairs as SettlementSemanticPairHint[]).filter(
              (p) =>
                p &&
                typeof p.invoiceDocumentId === 'string' &&
                typeof p.wzDocumentId === 'string' &&
                typeof p.invoiceLineLp === 'number' &&
                typeof p.wzLineLp === 'number' &&
                Number(p.confidence ?? 0) >= 0.72
            );
            flashSummary =
              typeof parsed.summaryNotePl === 'string'
                ? parsed.summaryNotePl
                : `Doparowano semantycznie ${flashHints.length} pozycji.`;
            break;
          }
        } catch {
          // try next fallback flash model
        }
      }

      const flashDurationMs = Math.max(1, Date.now() - tFlash);

      emitStep({
        id: 'exec_flash',
        tool: 'SMALL_MODEL_SEMANTIC_MATCH',
        category: 'MODEL',
        title: `Doparowanie semantyczne (${flashModelUsed})`,
        detail:
          flashHints.length > 0
            ? `${flashSummary} (${flashHints.length} pewnych par)`
            : `Sprawdzono ${unmatchedInvLines.length} pozycji — brak pewnych dodatkowych dopasowań.`,
        status: 'done',
        model: flashModelUsed,
        durationMs: flashDurationMs,
        payload: {
          dopasowanePary: flashHints,
          podsumowanie: flashSummary,
        },
        timestampIso: new Date().toISOString(),
      });

      if (flashHints.length === 0) {
        pass1.trace.push({
          stepNo: pass1.trace.length + 1,
          engine: 'gemini-3.5-flash-lite',
          functionName: 'SMALL_MODEL_SEMANTIC_MATCH',
          title: `Weryfikacja semantyczna (${flashModelUsed})`,
          detail: `Sprawdzono ${unmatchedInvLines.length} niesparowanych pozycji — brak pewnych dodatkowych dopasowań.`,
          status: 'done',
          durationMs: flashDurationMs,
        });
        return {
          success: true,
          result: pass1,
          suggestedAliases: [] as SettlementLearnedAlias[],
          flashInvoked: true,
        };
      }

      const tPass2 = Date.now();
      const pass2 = runDeterministicSettlement({
        siteName,
        supplierNip,
        supplierName,
        invoices,
        wzDocs,
        commercialDocs,
        contractDocs,
        supplierTemplates,
        schema,
        semanticHints: [...baseHints, ...flashHints],
        executorModel: `JS + ${flashModelUsed}`,
      });

      pass2.trace.push({
        stepNo: pass2.trace.length + 1,
        engine: 'gemini-3.5-flash-lite',
        functionName: 'SMALL_MODEL_SEMANTIC_MATCH',
        title: `Doparowanie semantyczne (${flashModelUsed})`,
        detail: `${flashSummary} (${flashHints.length} par, proponowane aliasy do zapisu w schemacie dostawcy).`,
        status: 'done',
        durationMs: flashDurationMs,
      });

      // Build suggested learned aliases so next time these items match in JS for 0 PLN!
      const nowIso = new Date().toISOString();
      const suggestedAliases: SettlementLearnedAlias[] = [];
      for (const h of flashHints) {
        const invLine = unmatchedInvLines.find(
          (m) => m.invoiceDocumentId === h.invoiceDocumentId && m.invoiceLineLp === h.invoiceLineLp
        );
        const wzLine = openWzLines.find(
          (w) => w.wzDocumentId === h.wzDocumentId && w.wzLineLp === h.wzLineLp
        );
        if (invLine && wzLine) {
          suggestedAliases.push({
            wzNameNormalized: normalizeSettlementText(wzLine.productName),
            invoiceNameNormalized: normalizeSettlementText(invLine.invoiceProductName),
            wzSample: wzLine.productName,
            invoiceSample: invLine.invoiceProductName,
            ...(h.unitMultiplier && h.unitMultiplier !== 1 ? { unitMultiplier: h.unitMultiplier } : {}),
            createdAtIso: nowIso,
          });
        }
      }

      emitStep({
        id: 'exec_pass2',
        tool: 'runDeterministicSettlement_pass2',
        category: 'JS_ENGINE',
        title: 'Przebieg 2: Przeliczenie końcowe JS z podpowiedziami Flash',
        detail: `Wynik końcowy — Sparowane: ${pass2.summary.matchedLinesCount} · Rabat: ${pass2.summary.discountLinesCount} · Alerty cenowe: ${pass2.summary.priceAlertCount} · Proponowane nowe aliasy: ${suggestedAliases.length}`,
        status: 'done',
        model: `JS + ${flashModelUsed}`,
        durationMs: Math.max(1, Date.now() - tPass2),
        payload: {
          podsumowanieKoncowe: pass2.summary,
          proponowaneAliasy: suggestedAliases,
        },
        timestampIso: new Date().toISOString(),
      });

      return {
        success: true,
        result: pass2,
        suggestedAliases,
        flashInvoked: true,
      };
    };

    if (wantStream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          const writeEvent = (payload: unknown) => {
            try {
              controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
            } catch {
              // stream closed
            }
          };
          try {
            const result = await executePipeline((step) => writeEvent({ type: 'step', step }));
            writeEvent({ type: 'result', data: result });
          } catch (err) {
            console.error('[API /api/fintable/os/execute-settlement STREAM] Error:', err);
            writeEvent({
              type: 'error',
              error: err instanceof Error ? err.message : 'Błąd uruchamiania silnika rozliczeń.',
            });
          } finally {
            try {
              controller.close();
            } catch {
              // already closed
            }
          }
        },
      });
      return new Response(stream, {
        headers: {
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        },
      });
    }

    const result = await executePipeline(() => {});
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[API /api/fintable/os/execute-settlement POST] Error:', err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error ? err.message : 'Błąd uruchamiania silnika rozliczeń.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
