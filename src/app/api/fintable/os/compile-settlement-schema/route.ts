// src/app/api/fintable/os/compile-settlement-schema/route.ts
//
// Architekt i Ekspert Rozliczeń w QDŁATY OS — napędzany przez `gemini-4-hydrogen`
// (ten sam mocny model, który w FinTable buduje wzorce WZ).
// Obsługuje 2 tryby:
// 1. `DESIGN_SCHEMA` — analiza JSON-ów WZ i Faktur dostawcy, wywiad z użytkownikiem o wskazówki
//    oraz kompilacja deklaratywnego `SettlementSchema` (zapisywanego dla całego dostawcy po NIP).
// 2. `ASK_EXPERT` — powrót do `gemini-4-hydrogen`, gdy użytkownik w trakcie rozliczenia
//    zada pytanie, poprosi o wyjaśnienie rozbieżności lub modyfikację zasad schematu.

import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  DEFAULT_TRANSPORT_KEYWORDS,
  DEFAULT_WZ_REF_PATTERNS,
  buildDefaultPresetSchema,
  extractLineDescriptors,
  extractWzNumbersFromDocument,
} from '@/lib/fintable/settlementEngine';
import { normalizeNip } from '@/lib/fintable/mathEngine';
import type {
  IncomingDocumentRecord,
  SettlementChatMessage,
  SettlementRunResult,
  SettlementSchema,
  SettlementSemanticPairHint,
} from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
}

function summarizeDocsForPrompt(docs: IncomingDocumentRecord[], maxDocs = 8) {
  return docs.slice(0, maxDocs).map((d) => ({
    documentId: d.meta.documentId,
    typ: d.dokument.typ,
    numer: d.dokument.numer,
    data: d.dokument.dataWystawienia,
    dostawca: d.dostawca.nazwa,
    nip: d.dostawca.nip,
    razemNetto: d.podsumowanie.razemNetto,
    polaDodatkowe: d.polaDodatkowe,
    sampleItems: extractLineDescriptors(d, false)
      .slice(0, 8)
      .map((l) => ({
        lp: l.lp,
        code: l.code || undefined,
        name: l.productName,
        qty: l.quantity,
        unit: l.unit,
        unitNet: l.unitNetPrice,
        net: l.netValue,
      })),
  }));
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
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

async function generateWithHydrogenFallback(prompt: string): Promise<{ text: string; modelUsed: string }> {
  const ai = createGeminiClient();
  const candidates = ['gemini-4-hydrogen', 'gemini-3.1-pro-preview', 'gemini-3.5-flash'];
  let lastError: unknown = null;

  for (const model of candidates) {
    try {
      const res = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      });
      const text = res.text?.trim() || '';
      if (text) return { text, modelUsed: model };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Nie udało się wywołać modelu Gemini 4.');
}

function sanitizeCompiledSchema(
  raw: Record<string, unknown>,
  supplierNip: string,
  supplierName: string,
  existingSchema?: SettlementSchema | null,
  modelUsed = 'gemini-4-hydrogen'
): SettlementSchema {
  const linking =
    raw.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS' ||
    raw.documentLinking === 'BY_SITE_POOL' ||
    raw.documentLinking === 'HYBRID'
      ? raw.documentLinking
      : existingSchema?.documentLinking || 'BY_SITE_POOL';

  const base =
    existingSchema ||
    buildDefaultPresetSchema({
      supplierNip,
      supplierName,
      preset: linking === 'BY_EXPLICIT_WZ_NUMBERS' ? 'CMB_EXPLICIT_WZ' : 'OGRODNIK_SITE_POOL',
    });

  const priceRaw = (raw.pricePolicy || {}) as Record<string, unknown>;
  const itemRaw = (raw.itemMatching || {}) as Record<string, unknown>;
  const compRaw = (raw.completenessPolicy || {}) as Record<string, unknown>;
  const now = new Date().toISOString();
  const normNip = normalizeNip(supplierNip) || supplierNip;

  return {
    ...base,
    id: existingSchema?.id || `schema_${normNip || 'supplier'}_${Date.now().toString(36)}`,
    supplierNip: normNip,
    supplierName: supplierName || base.supplierName,
    scope: raw.scope === 'SUPPLIER_ON_SITE' ? 'SUPPLIER_ON_SITE' : 'SUPPLIER_GLOBAL',
    schemaName:
      typeof raw.schemaName === 'string' && raw.schemaName.trim()
        ? raw.schemaName.trim().slice(0, 140)
        : base.schemaName,
    verbalGuidelines:
      typeof raw.verbalGuidelines === 'string' && raw.verbalGuidelines.trim()
        ? raw.verbalGuidelines.trim().slice(0, 1200)
        : base.verbalGuidelines,
    aiRationale:
      typeof raw.aiRationale === 'string' ? raw.aiRationale.trim().slice(0, 800) : base.aiRationale,
    createdByModel: modelUsed,
    version: existingSchema ? existingSchema.version + 1 : 1,
    updatedAtIso: now,
    documentLinking: linking,
    wzRefPatterns:
      Array.isArray(raw.wzRefPatterns) && raw.wzRefPatterns.length > 0
        ? raw.wzRefPatterns.map(String).slice(0, 8)
        : base.wzRefPatterns.length > 0
          ? base.wzRefPatterns
          : DEFAULT_WZ_REF_PATTERNS,
    wzRefFieldKeys:
      Array.isArray(raw.wzRefFieldKeys) && raw.wzRefFieldKeys.length > 0
        ? raw.wzRefFieldKeys.map(String).slice(0, 12)
        : base.wzRefFieldKeys,
    dateWindowDays:
      typeof raw.dateWindowDays === 'number' && Number.isFinite(raw.dateWindowDays)
        ? Math.max(7, Math.min(365, Math.round(raw.dateWindowDays)))
        : base.dateWindowDays,
    itemMatching: {
      matchByCodeFirst:
        typeof itemRaw.matchByCodeFirst === 'boolean'
          ? itemRaw.matchByCodeFirst
          : base.itemMatching.matchByCodeFirst,
      allowMultiWzAggregation:
        typeof itemRaw.allowMultiWzAggregation === 'boolean'
          ? itemRaw.allowMultiWzAggregation
          : base.itemMatching.allowMultiWzAggregation,
      useSmallModelSemanticFallback:
        typeof itemRaw.useSmallModelSemanticFallback === 'boolean'
          ? itemRaw.useSmallModelSemanticFallback
          : base.itemMatching.useSmallModelSemanticFallback,
      allowUnitConversion:
        typeof itemRaw.allowUnitConversion === 'boolean'
          ? itemRaw.allowUnitConversion
          : base.itemMatching.allowUnitConversion,
    },
    pricePolicy: {
      mode:
        priceRaw.mode === 'STRICT_1_TO_1' ||
        priceRaw.mode === 'ALLOW_VARIANCE_PCT' ||
        priceRaw.mode === 'WZ_CAN_BE_HIGHER'
          ? priceRaw.mode
          : base.pricePolicy.mode,
      tolerancePln:
        typeof priceRaw.tolerancePln === 'number' && Number.isFinite(priceRaw.tolerancePln)
          ? Math.max(0, Math.min(5, priceRaw.tolerancePln))
          : base.pricePolicy.tolerancePln,
      ...(typeof priceRaw.maxVariancePct === 'number'
        ? { maxVariancePct: priceRaw.maxVariancePct }
        : {}),
      ...(typeof priceRaw.expectedDiscountAlertThresholdPct === 'number'
        ? { expectedDiscountAlertThresholdPct: priceRaw.expectedDiscountAlertThresholdPct }
        : {}),
    },
    completenessPolicy: {
      requireAllWzItemsOnInvoice:
        typeof compRaw.requireAllWzItemsOnInvoice === 'boolean'
          ? compRaw.requireAllWzItemsOnInvoice
          : base.completenessPolicy.requireAllWzItemsOnInvoice,
      allowPartialWzSettlement:
        typeof compRaw.allowPartialWzSettlement === 'boolean'
          ? compRaw.allowPartialWzSettlement
          : base.completenessPolicy.allowPartialWzSettlement,
      separateTransportAndPallets:
        typeof compRaw.separateTransportAndPallets === 'boolean'
          ? compRaw.separateTransportAndPallets
          : base.completenessPolicy.separateTransportAndPallets,
      transportKeywords:
        Array.isArray(compRaw.transportKeywords) && compRaw.transportKeywords.length > 0
          ? compRaw.transportKeywords.map(String).slice(0, 24)
          : base.completenessPolicy.transportKeywords.length > 0
            ? base.completenessPolicy.transportKeywords
            : DEFAULT_TRANSPORT_KEYWORDS,
    },
    learnedItemAliases: existingSchema?.learnedItemAliases || [],
  };
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      mode?: 'DESIGN_SCHEMA' | 'ASK_EXPERT';
      siteName?: string;
      supplierNip?: string;
      supplierName?: string;
      userPrompt?: string;
      invoices?: IncomingDocumentRecord[];
      wzDocs?: IncomingDocumentRecord[];
      existingSchema?: SettlementSchema | null;
      lastRunResult?: SettlementRunResult | null;
      chatHistory?: SettlementChatMessage[];
    };

    const mode = body.mode === 'ASK_EXPERT' ? 'ASK_EXPERT' : 'DESIGN_SCHEMA';
    const siteName = String(body.siteName || 'Budowa').trim();
    const supplierNip = normalizeNip(String(body.supplierNip || '')) || String(body.supplierNip || '');
    const supplierName = String(body.supplierName || 'Dostawca').trim();
    const userPrompt = String(body.userPrompt || '').trim();
    const invoices = Array.isArray(body.invoices) ? body.invoices : [];
    const wzDocs = Array.isArray(body.wzDocs) ? body.wzDocs : [];

    // Quick heuristic check: do invoices already contain printed WZ numbers?
    const probeSchema = buildDefaultPresetSchema({
      supplierNip,
      supplierName,
      preset: 'CMB_EXPLICIT_WZ',
    });
    const detectedWzRefsOnInvoices = invoices.flatMap((inv) =>
      extractWzNumbersFromDocument(inv, probeSchema)
    );

    const prompt = `Jesteś Głównym Architektem Rozliczeń Budowlanych (WZ ↔ Faktura) w systemie QDŁATY OS (firma PESAM).
Tryb pracy: ${mode}
Budowa: ${siteName}
Dostawca: ${supplierName} (NIP: ${supplierNip})
Liczba faktur do rozliczenia: ${invoices.length}, liczba otwartych WZ: ${wzDocs.length}
Wykryte automatycznie numery WZ w JSON-ach faktur: ${JSON.stringify(detectedWzRefsOnInvoices)}

AKTUALNY SCHEMAT DOSTAWCY (jeśli istnieje):
${JSON.stringify(body.existingSchema || null)}

PRÓBKA FAKTUR (JSON):
${JSON.stringify(summarizeDocsForPrompt(invoices, 5))}

PRÓBKA WZ (JSON):
${JSON.stringify(summarizeDocsForPrompt(wzDocs, 8))}

${
  body.lastRunResult
    ? `OSTATNI WYNIK ROZLICZENIA (do analizy pytań użytkownika):
${JSON.stringify({
  summary: body.lastRunResult.summary,
  missingWzAlerts: body.lastRunResult.missingWzAlerts,
  problemLines: body.lastRunResult.lineMatches.filter(
    (m) => m.status !== 'MATCHED_OK' && m.status !== 'MATCHED_WITH_DISCOUNT'
  ),
  openWzRemainders: body.lastRunResult.openWzRemainders.slice(0, 15),
})}`
    : ''
}

HISTORIA ROZMOWY:
${JSON.stringify((body.chatHistory || []).slice(-6).map((m) => ({ role: m.role, text: m.text })))}

WIADOMOŚĆ / WSKAZÓWKA UŻYTKOWNIKA:
${userPrompt || '(Użytkownik właśnie kliknął Rozlicz po raz pierwszy dla tego dostawcy — przeanalizuj dokumenty i zaproponuj schemat lub zadaj krótkie pytania doprecyzowujące!)'}

ZADANIE:
Zwróć wyłącznie poprawny obiekt JSON o następującej strukturze:
{
  "replyPl": "Krótka, konkretna odpowiedź po polsku dla użytkownika. Jeśli brakuje wskazówek, zadaj 1-2 celne pytania (np. czy faktura zawiera numery WZ, czy cena na WZ może być wyższa niż na FV). Jeśli użytkownik podał wytyczne — potwierdź jak skompilowano schemat i jakie funkcje uruchomi Flash.",
  "needsClarification": true/false,
  "clarificationChips": ["Opcja 1 do kliknięcia", "Opcja 2 do kliknięcia", "Opcja 3"],
  "proposedSchema": {
    "scope": "SUPPLIER_GLOBAL",
    "schemaName": "Nazwa schematu dostawcy",
    "verbalGuidelines": "Zwięzły opis reguł rozliczania tego dostawcy na każdej budowie",
    "aiRationale": "Dlaczego wybrano ten zestaw funkcji",
    "documentLinking": "BY_SITE_POOL" | "BY_EXPLICIT_WZ_NUMBERS" | "HYBRID",
    "wzRefPatterns": ["..."],
    "wzRefFieldKeys": ["powiazaneWz", "uwagi"],
    "dateWindowDays": 45,
    "itemMatching": {
      "matchByCodeFirst": true,
      "allowMultiWzAggregation": true,
      "useSmallModelSemanticFallback": true,
      "allowUnitConversion": true
    },
    "pricePolicy": {
      "mode": "WZ_CAN_BE_HIGHER" | "STRICT_1_TO_1" | "ALLOW_VARIANCE_PCT",
      "tolerancePln": 0.05,
      "expectedDiscountAlertThresholdPct": 3
    },
    "completenessPolicy": {
      "requireAllWzItemsOnInvoice": true,
      "allowPartialWzSettlement": true,
      "separateTransportAndPallets": true,
      "transportKeywords": ["transport", "hds", "paleta", "kaucja", "dowoz"]
    }
  },
  "overridePairHints": [
    {
      "invoiceDocumentId": "...",
      "invoiceLineLp": 1,
      "wzDocumentId": "...",
      "wzLineLp": 1,
      "confidence": 0.99,
      "unitMultiplier": 1,
      "reasonPl": "Wyjaśnienie powiązania"
    }
  ]
}
Uwaga: pole "overridePairHints" dołącz tylko w trybie ASK_EXPERT, jeśli użytkownik prosi o konkretne ręczne sparowanie spornych pozycji. Pole "proposedSchema" dołącz zawsze w DESIGN_SCHEMA (lub w ASK_EXPERT gdy użytkownik zmienia zasadę dostawcy).`;

    const { text, modelUsed } = await generateWithHydrogenFallback(prompt);
    const parsed = extractJsonObject(text);
    if (!parsed) {
      throw new Error('Model nie zwrócił poprawnego JSON ze schematem rozliczenia.');
    }

    const proposedSchema = parsed.proposedSchema
      ? sanitizeCompiledSchema(
          parsed.proposedSchema as Record<string, unknown>,
          supplierNip,
          supplierName,
          body.existingSchema,
          modelUsed
        )
      : undefined;

    const overridePairHints: SettlementSemanticPairHint[] = Array.isArray(parsed.overridePairHints)
      ? (parsed.overridePairHints as SettlementSemanticPairHint[]).filter(
          (h) =>
            h &&
            typeof h.invoiceDocumentId === 'string' &&
            typeof h.wzDocumentId === 'string' &&
            typeof h.invoiceLineLp === 'number' &&
            typeof h.wzLineLp === 'number'
        )
      : [];

    return NextResponse.json(
      {
        success: true,
        modelUsed,
        replyPl:
          typeof parsed.replyPl === 'string' && parsed.replyPl.trim()
            ? parsed.replyPl.trim()
            : 'Przygotowałem propozycję schematu rozliczenia dla tego dostawcy.',
        needsClarification: Boolean(parsed.needsClarification),
        clarificationChips: Array.isArray(parsed.clarificationChips)
          ? parsed.clarificationChips.map(String).slice(0, 4)
          : [],
        proposedSchema,
        overridePairHints,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/compile-settlement-schema POST] Error:', err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : 'Nie udało się skompilować schematu rozliczenia (Gemini 4).',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
