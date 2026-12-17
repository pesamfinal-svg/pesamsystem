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
import type {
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

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      siteName?: string;
      supplierNip?: string;
      supplierName?: string;
      invoices?: IncomingDocumentRecord[];
      wzDocs?: IncomingDocumentRecord[];
      schema?: SettlementSchema;
      manualPairHints?: SettlementSemanticPairHint[];
    };

    if (!body.schema) {
      return NextResponse.json(
        { success: false, error: 'Brak schematu rozliczenia dla tego dostawcy.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const siteName = String(body.siteName || 'Budowa');
    const supplierNip = String(body.supplierNip || body.schema.supplierNip || '');
    const supplierName = String(body.supplierName || body.schema.supplierName || 'Dostawca');
    const invoices = Array.isArray(body.invoices) ? body.invoices : [];
    const wzDocs = Array.isArray(body.wzDocs) ? body.wzDocs : [];
    const schema = body.schema;
    const baseHints = Array.isArray(body.manualPairHints) ? body.manualPairHints : [];

    // Pass 1: 100% deterministic JS execution (0 PLN)
    const pass1 = runDeterministicSettlement({
      siteName,
      supplierNip,
      supplierName,
      invoices,
      wzDocs,
      schema,
      semanticHints: baseHints,
      executorModel: 'JS Deterministyczny (0 zł)',
    });

    const unmatchedInvLines = pass1.lineMatches.filter(
      (m) => m.status === 'EXTRA_ON_INVOICE_NO_WZ'
    );
    const openWzLines = pass1.openWzRemainders;

    if (
      !schema.itemMatching.useSmallModelSemanticFallback ||
      unmatchedInvLines.length === 0 ||
      openWzLines.length === 0
    ) {
      return NextResponse.json(
        {
          success: true,
          result: pass1,
          suggestedAliases: [] as SettlementLearnedAlias[],
          flashInvoked: false,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // Pass 2: Small Flash-Lite model ONLY on remaining unmatched lines
    const tFlash = Date.now();
    const ai = createGeminiClient();
    const flashPrompt = `Jesteś szybkim wykonawcą rozliczenia WZ ↔ Faktura w QDŁATY OS.
Dostawca: ${supplierName}. Zasady schematu: ${schema.verbalGuidelines}.
Poniżej masz WYŁĄCZNIE niesparowane pozycje z faktury oraz pozostałe wolne pozycje z WZ.
Sparuj ze sobą te pozycje, które oznaczają ten sam towar budowlany (np. skrót magazynowy na WZ vs pełna nazwa na FV, albo przeliczenie op./pal. na szt.). Jeśli pozycja na fakturze nie odpowiada żadnej z WZ, NIE wymyślaj dopasowania na siłę.

NIESPAROWANE POZYCJE Z FAKTURY:
${JSON.stringify(
  unmatchedInvLines.slice(0, 25).map((m) => ({
    invoiceDocumentId: m.invoiceDocumentId,
    invoiceLineLp: m.invoiceLineLp,
    name: m.invoiceProductName,
    qty: m.invoiceQuantity,
    unit: m.invoiceUnit,
    unitNet: m.invoiceUnitNetPrice,
    net: m.invoiceNetValue,
  }))
)}

WOLNE POZYCJE Z WZ:
${JSON.stringify(
  openWzLines.slice(0, 35).map((w) => ({
    wzDocumentId: w.wzDocumentId,
    wzLineLp: w.wzLineLp,
    wzNumber: w.wzNumber,
    name: w.productName,
    remainingQty: w.remainingQuantity,
    unit: w.unit,
    unitNet: w.unitNetPrice,
    net: w.remainingNetValue,
  }))
)}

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
      return NextResponse.json(
        {
          success: true,
          result: pass1,
          suggestedAliases: [] as SettlementLearnedAlias[],
          flashInvoked: true,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const pass2 = runDeterministicSettlement({
      siteName,
      supplierNip,
      supplierName,
      invoices,
      wzDocs,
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

    return NextResponse.json(
      {
        success: true,
        result: pass2,
        suggestedAliases,
        flashInvoked: true,
      },
      { headers: NO_STORE_HEADERS }
    );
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
