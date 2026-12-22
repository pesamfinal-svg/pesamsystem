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
import { GoogleGenAI, Type, type Content, type FunctionDeclaration } from '@google/genai';
import { adminDb } from '@/lib/firebase/admin';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  CONTEXT_DOCUMENTS_COLLECTION,
  summarizeContextDocsForSettlement,
  type ContextDocumentRecord,
} from '@/lib/fintable/contextDocumentTypes';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import {
  DEFAULT_TRANSPORT_KEYWORDS,
  DEFAULT_WZ_REF_PATTERNS,
  buildDefaultPresetSchema,
  extractLineDescriptors,
  extractWzNumbersFromDocument,
  normalizeSettlementText,
  runDeterministicSettlement,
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

const ARCHITECT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'simulate_settlement_schema',
    description:
      'Uruchamia deterministyczny silnik JS (0 zł) na WSZYSTKICH fakturach i WZ tego dostawcy dla wybranego roboczego schematu, aby przetestować na żywo ile pozycji się spina, jakie są rabaty, alerty i resztki WZ.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        documentLinking: {
          type: Type.STRING,
          description: 'BY_SITE_POOL | BY_EXPLICIT_WZ_NUMBERS | HYBRID',
        },
        pricePolicyMode: {
          type: Type.STRING,
          description: 'WZ_CAN_BE_HIGHER | STRICT_1_TO_1 | ALLOW_VARIANCE_PCT',
        },
        allowMultiWzAggregation: { type: Type.BOOLEAN },
        matchByCodeFirst: { type: Type.BOOLEAN },
        separateTransportAndPallets: { type: Type.BOOLEAN },
        dateWindowDays: { type: Type.NUMBER },
        extraAliases: {
          type: Type.ARRAY,
          description: 'Opcjonalne pary aliasów nazw do przetestowania w symulacji',
          items: {
            type: Type.OBJECT,
            properties: {
              wzSample: { type: Type.STRING },
              invoiceSample: { type: Type.STRING },
              unitMultiplier: { type: Type.NUMBER },
            },
          },
        },
      },
    },
  },
  {
    name: 'get_full_document_json',
    description:
      'Pobiera PEŁNĄ listę wszystkich pozycji towarowych i metadanych konkretnego dokumentu (faktury lub WZ) po documentId bez ucinania do 8 pozycji.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        documentId: { type: Type.STRING, description: 'ID dokumentu (meta.documentId)' },
      },
      required: ['documentId'],
    },
  },
  {
    name: 'search_documents_across_sites',
    description:
      'Przeszukuje WSZYSTKIE budowy (w tym MAGAZYN) dla tego dostawcy w bazie Firestore, aby sprawdzić czy brakująca WZ lub faktura nie trafiła przypadkiem na inną budowę.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Opcjonalny fragment nazwy towaru lub numeru dokumentu (np. KOŁEK lub WZP/1671)',
        },
        docType: {
          type: Type.STRING,
          description: 'Opcjonalnie: WZ lub FAKTURA_VAT',
        },
      },
    },
  },
  {
    name: 'inspect_supplier_price_history',
    description:
      'Sprawdza historyczne raporty rozliczeń i faktury tego dostawcy w Firestore, aby poznać typowe rabaty (WZ vs FV) i wcześniejsze decyzje Biura.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        productKeyword: {
          type: Type.STRING,
          description: 'Opcjonalne słowo kluczowe nazwy produktu do sprawdzenia w historii',
        },
      },
    },
  },
];

interface ArchitectToolContext {
  siteName: string;
  supplierNip: string;
  supplierName: string;
  invoices: IncomingDocumentRecord[];
  wzDocs: IncomingDocumentRecord[];
  existingSchema?: SettlementSchema | null;
}

async function runArchitectToolCall(
  name: string,
  args: Record<string, unknown>,
  ctx: ArchitectToolContext,
  emitStep?: (step: BrainStepEvent) => void
): Promise<Record<string, unknown>> {
  const callId = `tool_${name}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const t0 = Date.now();
  const normNip = normalizeNip(ctx.supplierNip) || ctx.supplierNip;

  emitStep?.({
    id: callId,
    tool: name,
    category: name === 'simulate_settlement_schema' ? 'JS_ENGINE' : 'TOOL',
    title:
      name === 'simulate_settlement_schema'
        ? 'Symulacja roboczego schematu w silniku JS (0 zł)'
        : name === 'search_documents_across_sites'
          ? 'Agent wyszukiwania: przeszukuję dokumenty ze wszystkich budów'
          : name === 'get_full_document_json'
            ? `Pobieram pełny JSON dokumentu (${String(args.documentId || '')})`
            : 'Sprawdzam historię cen i rabatów dostawcy w Firestore',
    detail: `Wywołanie narzędzia ${name} z argumentami: ${JSON.stringify(args).slice(0, 180)}`,
    status: 'running',
    timestampIso: new Date().toISOString(),
  });

  try {
    let result: Record<string, unknown> = {};

    if (name === 'simulate_settlement_schema') {
      const extraAliasesRaw = Array.isArray(args.extraAliases) ? args.extraAliases : [];
      const baseSchema = sanitizeCompiledSchema(
        {
          documentLinking: args.documentLinking,
          dateWindowDays: args.dateWindowDays,
          itemMatching: {
            allowMultiWzAggregation: args.allowMultiWzAggregation,
            matchByCodeFirst: args.matchByCodeFirst,
          },
          pricePolicy: {
            mode: args.pricePolicyMode,
          },
          completenessPolicy: {
            separateTransportAndPallets: args.separateTransportAndPallets,
          },
        },
        ctx.supplierNip,
        ctx.supplierName,
        ctx.existingSchema
      );
      const testAliases = extraAliasesRaw
        .filter(
          (a): a is { wzSample: string; invoiceSample: string; unitMultiplier?: number } =>
            Boolean(a && typeof (a as { wzSample?: unknown }).wzSample === 'string' && typeof (a as { invoiceSample?: unknown }).invoiceSample === 'string')
        )
        .map((a) => ({
          wzNameNormalized: normalizeSettlementText(a.wzSample),
          invoiceNameNormalized: normalizeSettlementText(a.invoiceSample),
          wzSample: a.wzSample,
          invoiceSample: a.invoiceSample,
          ...(typeof a.unitMultiplier === 'number' && a.unitMultiplier !== 1
            ? { unitMultiplier: a.unitMultiplier }
            : {}),
          createdAtIso: new Date().toISOString(),
        }));
      const simSchema: SettlementSchema = {
        ...baseSchema,
        learnedItemAliases: [...baseSchema.learnedItemAliases, ...testAliases],
      };

      const sim = runDeterministicSettlement({
        siteName: ctx.siteName,
        supplierNip: ctx.supplierNip,
        supplierName: ctx.supplierName,
        invoices: ctx.invoices,
        wzDocs: ctx.wzDocs,
        schema: simSchema,
        executorModel: 'JS Dry-Run (0 zł)',
      });

      result = {
        summary: sim.summary,
        wzMatchedCount: sim.wzIdsMatched.length,
        unmatchedInvoiceLines: sim.lineMatches
          .filter((m) => m.status !== 'MATCHED_OK' && m.status !== 'MATCHED_WITH_DISCOUNT')
          .slice(0, 15)
          .map((m) => ({
            invoiceNumber: m.invoiceNumber,
            lp: m.invoiceLineLp,
            name: m.invoiceProductName,
            qty: m.invoiceQuantity,
            unit: m.invoiceUnit,
            net: m.invoiceNetValue,
            status: m.status,
            explanation: m.explanationPl,
          })),
        missingWzAlerts: sim.missingWzAlerts.slice(0, 10),
        openWzRemainders: sim.openWzRemainders.slice(0, 15).map((r) => ({
          wzNumber: r.wzNumber,
          name: r.productName,
          remainingQty: r.remainingQuantity,
          unit: r.unit,
          remainingNet: r.remainingNetValue,
        })),
      };

      emitStep?.({
        id: callId,
        tool: name,
        category: 'JS_ENGINE',
        title: `Symulacja JS zakończona: ${sim.summary.matchedLinesCount}/${sim.lineMatches.length} poz. spiętych`,
        detail: `Rabat: ${sim.summary.totalDiscountSavedNet.toFixed(2)} zł · Alerty cenowe: ${sim.summary.priceAlertCount} · Brak na WZ: ${sim.summary.extraInvoiceLinesCount} · Resztki WZ: ${sim.summary.openWzRemaindersCount}`,
        status:
          sim.summary.priceAlertCount > 0 || sim.summary.extraInvoiceLinesCount > 0
            ? 'warning'
            : 'done',
        model: 'JS Deterministyczny (0 zł)',
        durationMs: Math.max(1, Date.now() - t0),
        payload: result,
        timestampIso: new Date().toISOString(),
      });
      return result;
    }

    if (name === 'get_full_document_json') {
      const targetId = String(args.documentId || '').trim();
      let doc =
        ctx.invoices.find((d) => d.meta.documentId === targetId) ||
        ctx.wzDocs.find((d) => d.meta.documentId === targetId) ||
        null;
      if (!doc && targetId) {
        const snap = await adminDb.collection('fintable_documents').doc(targetId).get().catch(() => null);
        if (snap?.exists) doc = snap.data() as IncomingDocumentRecord;
      }
      if (!doc) {
        result = { found: false, error: `Nie znaleziono dokumentu o ID ${targetId}.` };
      } else {
        const lines = extractLineDescriptors(doc, false);
        result = {
          found: true,
          documentId: doc.meta.documentId,
          typ: doc.dokument.typ,
          numer: doc.dokument.numer,
          dataWystawienia: doc.dokument.dataWystawienia,
          dostawca: doc.dostawca,
          podsumowanie: doc.podsumowanie,
          polaDodatkowe: doc.polaDodatkowe,
          totalItems: lines.length,
          items: lines.slice(0, 60).map((l) => ({
            lp: l.lp,
            code: l.code || undefined,
            name: l.productName,
            qty: l.quantity,
            unit: l.unit,
            unitNet: l.unitNetPrice,
            net: l.netValue,
          })),
        };
      }
      emitStep?.({
        id: callId,
        tool: name,
        category: 'TOOL',
        title: result.found
          ? `Pobrano pełny JSON: ${String(result.numer || targetId)} (${String(result.totalItems || 0)} poz.)`
          : `Nie znaleziono dokumentu ${targetId}`,
        detail: result.found
          ? `Wszystkie pozycje i pola dodatkowe przekazane do Mózgu.`
          : String(result.error || 'Brak dokumentu'),
        status: result.found ? 'done' : 'warning',
        durationMs: Math.max(1, Date.now() - t0),
        payload: result,
        timestampIso: new Date().toISOString(),
      });
      return result;
    }

    if (name === 'search_documents_across_sites') {
      const q = String(args.query || '').trim().toLowerCase();
      const docTypeFilter = String(args.docType || '').trim().toUpperCase();
      const snap = await adminDb
        .collection('fintable_documents')
        .where('dostawca.nip', '==', normNip)
        .limit(80)
        .get()
        .catch(() => null);

      const matches: Array<Record<string, unknown>> = [];
      for (const d of snap?.docs || []) {
        const rec = d.data() as IncomingDocumentRecord;
        if (docTypeFilter && rec.dokument?.typ !== docTypeFilter) continue;
        const lines = extractLineDescriptors(rec, false);
        const hay = `${rec.dokument?.numer || ''} ${JSON.stringify(rec.polaDodatkowe || {})} ${lines.map((l) => l.productName).join(' ')}`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        matches.push({
          documentId: rec.meta?.documentId || d.id,
          typ: rec.dokument?.typ,
          numer: rec.dokument?.numer,
          data: rec.dokument?.dataWystawienia,
          budowa: extractSiteLabel(rec) || 'Nieprzypisana',
          statusRozliczenia: rec.stanRozliczenia?.status || 'OTWARTA',
          razemNetto: rec.podsumowanie?.razemNetto ?? 0,
          itemCount: lines.length,
          sampleItems: lines.slice(0, 6).map((l) => `${l.productName} (${l.quantity} ${l.unit})`),
        });
      }
      result = {
        searchedNip: normNip,
        query: q || '(wszystkie)',
        totalFoundAcrossAllSites: matches.length,
        documents: matches.slice(0, 20),
      };
      emitStep?.({
        id: callId,
        tool: name,
        category: 'TOOL',
        title: `Przeszukano wszystkie budowy dla NIP ${normNip}: znaleziono ${matches.length} dok.`,
        detail:
          matches.length > 0
            ? `Budowy: ${Array.from(new Set(matches.map((m) => String(m.budowa)))).join(', ')}`
            : 'Brak dodatkowych dokumentów spełniających kryteria.',
        status: 'done',
        durationMs: Math.max(1, Date.now() - t0),
        payload: result,
        timestampIso: new Date().toISOString(),
      });
      return result;
    }

    if (name === 'inspect_supplier_price_history') {
      const kw = String(args.productKeyword || '').trim().toLowerCase();
      const repSnap = await adminDb
        .collection('settlement_reports')
        .where('meta.supplierNip', '==', normNip)
        .limit(15)
        .get()
        .catch(() => null);
      const reports = (repSnap?.docs || []).map((d) => {
        const r = d.data() as Record<string, unknown>;
        const bilans = (r.bilans || {}) as Record<string, unknown>;
        const meta = (r.meta || {}) as Record<string, unknown>;
        return {
          reportId: d.id,
          siteName: meta.siteName,
          schemaName: meta.schemaName,
          sumaFakturNetto: bilans.sumaFakturNetto,
          zaoszczedzonyRabatNetto: bilans.zaoszczedzonyRabatNetto,
          sredniRabatProcent: bilans.sredniRabatProcent,
        };
      });
      result = {
        supplierNip: normNip,
        productKeyword: kw || null,
        historicalSettlementReportsCount: reports.length,
        historicalReports: reports,
      };
      emitStep?.({
        id: callId,
        tool: name,
        category: 'TOOL',
        title: `Historia rozliczeń dostawcy: ${reports.length} zapisanych raportów`,
        detail:
          reports.length > 0
            ? `Znaleziono ${reports.length} wcześniejszych rozliczeń w bazie.`
            : 'Pierwsze rozliczenie tego dostawcy — brak wcześniejszych raportów w historii.',
        status: 'done',
        durationMs: Math.max(1, Date.now() - t0),
        payload: result,
        timestampIso: new Date().toISOString(),
      });
      return result;
    }

    result = { error: `Nieznane narzędzie: ${name}` };
    return result;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Błąd wykonania narzędzia.';
    emitStep?.({
      id: callId,
      tool: name,
      category: 'TOOL',
      title: `Błąd narzędzia ${name}`,
      detail: errMsg,
      status: 'warning',
      durationMs: Math.max(1, Date.now() - t0),
      timestampIso: new Date().toISOString(),
    });
    return { error: errMsg };
  }
}

async function generateWithHydrogenFallback(
  prompt: string,
  toolCtx: ArchitectToolContext,
  emitStep?: (step: BrainStepEvent) => void
): Promise<{ text: string; modelUsed: string }> {
  const ai = createGeminiClient();
  const candidates = ['gemini-4-hydrogen', 'gemini-3.1-pro-preview', 'gemini-3.5-flash'];
  let lastError: unknown = null;

  for (let idx = 0; idx < candidates.length; idx++) {
    const model = candidates[idx];
    const stepId = `model_${idx}_${model}`;
    const t0 = Date.now();
    emitStep?.({
      id: stepId,
      tool: 'ai.models.generateContent',
      category: 'MODEL',
      title: idx === 0 ? `Wywołuję mózg AI (${model}) z 4 narzędziami` : `Fallback na model zapasowy (${model})`,
      detail:
        idx === 0
          ? `Mózg ma dostęp do: simulate_settlement_schema, search_documents_across_sites, get_full_document_json, inspect_supplier_price_history.`
          : `Poprzedni model nie odpowiedział — próbuję ${model}...`,
      status: 'running',
      model,
      timestampIso: new Date().toISOString(),
    });
    try {
      const contents: Content[] = [{ role: 'user', parts: [{ text: prompt }] }];
      let finalText = '';
      let toolCallsExecuted = 0;

      for (let turn = 0; turn < 5; turn++) {
        const res = await ai.models.generateContent({
          model,
          contents,
          config: {
            temperature: 0.2,
            tools: [{ functionDeclarations: ARCHITECT_TOOL_DECLARATIONS }],
          },
        });

        const calls = res.functionCalls;
        if (calls && calls.length > 0 && turn < 4) {
          const modelContent = res.candidates?.[0]?.content;
          if (modelContent) {
            contents.push(modelContent);
          }
          const responseParts: Array<{ functionResponse: { name: string; response: Record<string, unknown> } }> = [];
          for (const call of calls) {
            toolCallsExecuted++;
            const toolName = call.name || '';
            const toolArgs = (call.args || {}) as Record<string, unknown>;
            const toolOutput = await runArchitectToolCall(toolName, toolArgs, toolCtx, emitStep);
            responseParts.push({
              functionResponse: {
                name: toolName,
                response: toolOutput,
              },
            });
          }
          contents.push({ role: 'user', parts: responseParts });
          continue;
        }

        finalText = res.text?.trim() || '';
        if (finalText) break;
      }

      if (finalText) {
        emitStep?.({
          id: stepId,
          tool: 'ai.models.generateContent',
          category: 'MODEL',
          title: `Odpowiedź z ${model}${toolCallsExecuted > 0 ? ` (po ${toolCallsExecuted} wywołaniach narzędzi)` : ''}`,
          detail: `Otrzymano końcowy JSON (${finalText.length} znaków).`,
          status: 'done',
          model,
          durationMs: Math.max(1, Date.now() - t0),
          timestampIso: new Date().toISOString(),
        });
        return { text: finalText, modelUsed: model };
      }
      throw new Error(`Model ${model} zwrócił pustą odpowiedź.`);
    } catch (err) {
      lastError = err;
      emitStep?.({
        id: stepId,
        tool: 'ai.models.generateContent',
        category: 'MODEL',
        title: `Model ${model} niedostępny / błąd`,
        detail: err instanceof Error ? err.message.slice(0, 220) : 'Nieudane wywołanie modelu.',
        status: idx < candidates.length - 1 ? 'warning' : 'error',
        model,
        durationMs: Math.max(1, Date.now() - t0),
        timestampIso: new Date().toISOString(),
      });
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
      stream?: boolean;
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
    const wantStream = body.stream === true;
    const siteName = String(body.siteName || 'Budowa').trim();
    const supplierNip = normalizeNip(String(body.supplierNip || '')) || String(body.supplierNip || '');
    const supplierName = String(body.supplierName || 'Dostawca').trim();
    const userPrompt = String(body.userPrompt || '').trim();
    const invoices = Array.isArray(body.invoices) ? body.invoices : [];
    const wzDocs = Array.isArray(body.wzDocs) ? body.wzDocs : [];

    const executePipeline = async (emitStep: (step: BrainStepEvent) => void) => {
      const tContext = Date.now();
      const invSummary = summarizeDocsForPrompt(invoices, 5);
      const wzSummary = summarizeDocsForPrompt(wzDocs, 8);
      const totalInvItems = invoices.reduce((acc, d) => acc + extractLineDescriptors(d, false).length, 0);
      const totalWzItems = wzDocs.reduce((acc, d) => acc + extractLineDescriptors(d, false).length, 0);

      const normSupplierNip = normalizeNip(supplierNip || '');
      let contextDocs: ContextDocumentRecord[] = [];
      if (normSupplierNip.length === 10) {
        const ctxSnap = await adminDb
          .collection(CONTEXT_DOCUMENTS_COLLECTION)
          .where('dostawca.nip', '==', normSupplierNip)
          .limit(10)
          .get()
          .catch(() => null);
        if (ctxSnap) {
          contextDocs = ctxSnap.docs.map((d) => d.data() as ContextDocumentRecord);
        }
      }
      const contextSummary = summarizeContextDocsForSettlement(contextDocs, 5);

      emitStep({
        id: 'load_context',
        tool: 'load_settlement_context',
        category: 'DATA',
        title: `Pobrano kontekst dostawcy: ${supplierName}`,
        detail: `Budowa: ${siteName} · NIP: ${supplierNip || 'brak'} · Faktury: ${invoices.length} (${totalInvItems} poz.) · WZ: ${wzDocs.length} (${totalWzItems} poz.)${contextDocs.length > 0 ? ` · Umowy/Protokoły: ${contextDocs.length}` : ''}${body.existingSchema ? ` · Aktywny schemat v${body.existingSchema.version}` : ' · Brak zapisanego schematu'}`,
        status: 'done',
        durationMs: Math.max(1, Date.now() - tContext),
        payload: {
          tryb: mode,
          budowa: siteName,
          dostawca: { nazwa: supplierName, nip: supplierNip },
          wskazowkaUzytkownika: userPrompt || '(automatyczna analiza pierwszego uruchomienia)',
          faktury: invSummary,
          dokumentyWz: wzSummary,
          aktywnySchemat: body.existingSchema || null,
        },
        timestampIso: new Date().toISOString(),
      });

      // Quick heuristic check: do invoices already contain printed WZ numbers?
      const tWzProbe = Date.now();
      const probeSchema = buildDefaultPresetSchema({
        supplierNip,
        supplierName,
        preset: 'CMB_EXPLICIT_WZ',
      });
      const detectedWzRefsOnInvoices = invoices.flatMap((inv) =>
        extractWzNumbersFromDocument(inv, probeSchema)
      );

      emitStep({
        id: 'probe_wz_refs',
        tool: 'extractWzNumbersFromDocument',
        category: 'TOOL',
        title: 'Skanowanie numerów WZ wewnątrz JSON-ów faktur',
        detail:
          detectedWzRefsOnInvoices.length > 0
            ? `Wykryto jawne numery WZ na fakturach (${detectedWzRefsOnInvoices.length}): ${detectedWzRefsOnInvoices.join(', ')}`
            : 'Brak jawnych numerów WZ w treści faktur — prawdopodobne parowanie z puli budowy (BY_SITE_POOL) lub 1:1 wg pozycji.',
        status: 'done',
        durationMs: Math.max(1, Date.now() - tWzProbe),
        payload: {
          wykryteNumeryWzNaFakturach: detectedWzRefsOnInvoices,
          sprawdzoneFaktury: invoices.map((i) => i.dokument.numer),
          dostepneWz: wzDocs.map((w) => w.dokument.numer),
        },
        timestampIso: new Date().toISOString(),
      });

      const prompt = `Jesteś Głównym Architektem Rozliczeń Budowlanych (WZ ↔ Faktura) w systemie QDŁATY OS (firma PESAM).
Tryb pracy: ${mode}
Budowa: ${siteName}
Dostawca: ${supplierName} (NIP: ${supplierNip})
Liczba faktur do rozliczenia: ${invoices.length}, liczba otwartych WZ: ${wzDocs.length}
Wykryte automatycznie numery WZ w JSON-ach faktur: ${JSON.stringify(detectedWzRefsOnInvoices)}

AKTUALNY SCHEMAT DOSTAWCY (jeśli istnieje):
${JSON.stringify(body.existingSchema || null)}

PRÓBKA FAKTUR (JSON):
${JSON.stringify(invSummary)}

PRÓBKA WZ (JSON):
${JSON.stringify(wzSummary)}
${
  contextSummary.length > 0
    ? `
UMOWY, ANEKSY I PROTOKOŁY DOSTAWCY (ksiegujJakoKoszt: false — wykorzystaj uzgodnione stawki, limity, kaucje i wymagane protokoły przy kompilacji SettlementSchema):
${JSON.stringify(contextSummary)}
`
    : ''
}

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
Masz do dyspozycji narzędzia (Function Calling):
- \`simulate_settlement_schema\` — ZALECANE: zanim oddasz końcowy schemat, uruchom symulację w JS (0 zł), aby zweryfikować czy Twój schemat spina pozycje i poprawić go jeśli wykryjesz braki!
- \`search_documents_across_sites\` — użyj, jeśli na fakturze są pozycje bez WZ (sprawdź czy brakująca WZ nie leży na MAGAZYN lub innej budowie).
- \`get_full_document_json\` — użyj, jeśli dokument ma > 8 pozycji i potrzebujesz pełnej listy.
- \`inspect_supplier_price_history\` — użyj, jeśli chcesz sprawdzić historyczne rabaty tego dostawcy.

Gdy zakończysz sprawdzanie narzędziami, zwróć wyłącznie poprawny obiekt JSON o następującej strukturze:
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

      const { text, modelUsed } = await generateWithHydrogenFallback(
        prompt,
        {
          siteName,
          supplierNip,
          supplierName,
          invoices,
          wzDocs,
          existingSchema: body.existingSchema,
        },
        emitStep
      );

      const tParse = Date.now();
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

      emitStep({
        id: 'compile_schema',
        tool: 'sanitizeCompiledSchema',
        category: 'SCHEMA',
        title: proposedSchema
          ? `Skompilowano schemat: ${proposedSchema.schemaName}`
          : 'Zakończono analizę odpowiedzi eksperta',
        detail: proposedSchema
          ? `Łączenie: ${proposedSchema.documentLinking} · Ceny: ${proposedSchema.pricePolicy.mode} · Okno dat: ${proposedSchema.dateWindowDays} dni · Transport osobno: ${proposedSchema.completenessPolicy.separateTransportAndPallets ? 'TAK' : 'NIE'}${overridePairHints.length > 0 ? ` · Ręczne pary: ${overridePairHints.length}` : ''}`
          : `Odpowiedź gotowa${overridePairHints.length > 0 ? ` · Wygenerowano ${overridePairHints.length} podpowiedzi parowania` : ''}.`,
        status: 'done',
        model: modelUsed,
        durationMs: Math.max(1, Date.now() - tParse),
        payload: {
          odpowiedzPl: parsed.replyPl,
          proponowanySchemat: proposedSchema || null,
          podpowiedziParowania: overridePairHints,
        },
        timestampIso: new Date().toISOString(),
      });

      return {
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
            console.error('[API /api/fintable/os/compile-settlement-schema STREAM] Error:', err);
            writeEvent({
              type: 'error',
              error:
                err instanceof Error
                  ? err.message
                  : 'Nie udało się skompilować schematu rozliczenia (Gemini 4).',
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
