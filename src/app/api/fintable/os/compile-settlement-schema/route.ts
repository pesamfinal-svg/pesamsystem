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
  getContractProtocolPolicy,
  normalizeContractBlankFields,
  summarizeContextDocsForSettlement,
  type ContextDocumentRecord,
} from '@/lib/fintable/contextDocumentTypes';
import { getSiteDossierFromFirestore } from '@/lib/fintable/server/siteDossierServer';
import { normalizePolishKey } from '@/lib/fintable/siteDossierEngine';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import {
  DEFAULT_TRANSPORT_KEYWORDS,
  DEFAULT_WZ_REF_PATTERNS,
  buildDefaultPresetSchema,
  buildFallbackDiscoveryPlan,
  extractLineDescriptors,
  extractWzNumbersFromDocument,
  getEffectiveSchemaStreams,
  normalizeSettlementText,
  probeSupplierDocumentLandscape,
  runDeterministicSettlement,
} from '@/lib/fintable/settlementEngine';
import { normalizeNip } from '@/lib/fintable/mathEngine';
import type {
  ContractorTemplate,
  IncomingDocumentRecord,
  SettlementChatMessage,
  SettlementRunResult,
  SettlementSchema,
  SettlementSemanticPairHint,
  SettlementStreamKind,
  SettlementStreamRule,
  SettlementWizardQuestion,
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

function getDocSeriesPrefix(docNumber: string): string {
  const m = String(docNumber || '')
    .trim()
    .toUpperCase()
    .match(/^[A-ZĄĆĘŁŃÓŚŹŻ]{1,10}/);
  return m ? m[0] : 'INNA';
}

function pickRepresentativeSamples(
  docs: IncomingDocumentRecord[],
  maxTotal = 2
): IncomingDocumentRecord[] {
  const picked: IncomingDocumentRecord[] = [];
  const seenSeries = new Set<string>();
  for (const d of docs) {
    const key = `${d.dokument.typ}::${getDocSeriesPrefix(d.dokument.numer)}`;
    if (!seenSeries.has(key)) {
      seenSeries.add(key);
      picked.push(d);
      if (picked.length >= maxTotal) break;
    }
  }
  if (picked.length === 0 && docs.length > 0) {
    picked.push(docs[0]);
  }
  return picked;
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
    ...(d.meta?.klasyfikacjaBramkarza
      ? {
          klasyfikacjaBramkarza: {
            kategoria: d.meta.klasyfikacjaBramkarza.categoryLabel,
            tytulZDokumentu: d.meta.klasyfikacjaBramkarza.rawTitleFromDoc,
            pewnosc: d.meta.klasyfikacjaBramkarza.confidence,
            uzasadnienie: d.meta.klasyfikacjaBramkarza.rationalePl,
          },
        }
      : {}),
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
        wzRefPatterns: {
          type: Type.ARRAY,
          description: 'Opcjonalne wzorce regex numerów WZ do przetestowania w symulacji',
          items: { type: Type.STRING },
        },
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
  {
    name: 'list_documents_manifest',
    description:
      'Zwraca pełny spis (ID, typ, seria, numer, data, kwota netto, liczba pozycji, powiązane dokumenty) dokumentów tego dostawcy na budowie. Użyj, gdy chcesz sam zdecydować, które dodatkowe dokumenty otworzyć przez get_full_document_json lub get_context_document_json.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description: 'Opcjonalnie: ALL | FV | WZ | COMMERCIAL | CONTEXT',
        },
        query: {
          type: Type.STRING,
          description: 'Opcjonalny filtr po fragmencie numeru lub nazwy towaru',
        },
      },
    },
  },
  {
    name: 'get_context_document_json',
    description:
      'Pobiera pełny JSON wybranej umowy, aneksu lub protokołu odbioru (w tym wszystkie etapy/pozycje, protocolPolicy, niewypełnione pola wykropkowane, kaucję, gwarancję, kary umowne i zobowiązania).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        documentId: {
          type: Type.STRING,
          description: 'Dokładne documentId umowy/aneksu/protokołu z manifestu',
        },
      },
      required: ['documentId'],
    },
  },
  {
    name: 'get_site_dossier_and_links',
    description:
      'Pobiera kontekst z Księgi Budowy (site_dossiers: postęp umów, przypomnienia protokołów, uwagi kontraktowe/historyczne, sekcje dodatkowe, ostatnie wnioski AI), ręczne powiązania dokumentów (document_links) oraz podsumowanie drobnych wydatków z placu (site_expenses).',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
];

interface ArchitectToolContext {
  siteName: string;
  supplierNip: string;
  supplierName: string;
  invoices: IncomingDocumentRecord[];
  wzDocs: IncomingDocumentRecord[];
  commercialDocs: IncomingDocumentRecord[];
  contractDocs: ContextDocumentRecord[];
  supplierTemplates: ContractorTemplate[];
  existingSchema?: SettlementSchema | null;
  siteDossier?: Record<string, unknown> | null;
  manualLinks?: Array<Record<string, unknown>>;
  siteExpensesCount?: number;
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
            : name === 'list_documents_manifest'
              ? `Przeglądam spis dokumentów (${String(args.category || 'ALL')})`
              : name === 'get_context_document_json'
                ? `Pobieram pełny JSON umowy/protokołu (${String(args.documentId || '')})`
                : name === 'get_site_dossier_and_links'
                  ? 'Odczytuję Księgę Budowy (site_dossiers) i ręczne powiązania (document_links)'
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
          ...(Array.isArray(args.wzRefPatterns) && args.wzRefPatterns.length > 0
            ? { wzRefPatterns: args.wzRefPatterns }
            : {}),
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
        commercialDocs: ctx.commercialDocs,
        contractDocs: ctx.contractDocs,
        supplierTemplates: ctx.supplierTemplates,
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

    if (name === 'list_documents_manifest') {
      const cat = String(args.category || 'ALL').trim().toUpperCase();
      const q = String(args.query || '').trim().toLowerCase();
      const mapDoc = (d: IncomingDocumentRecord, group: string) => {
        const lines = extractLineDescriptors(d, false);
        return {
          group,
          documentId: d.meta.documentId,
          typ: d.dokument.typ,
          series: getDocSeriesPrefix(d.dokument.numer),
          numer: d.dokument.numer,
          data: d.dokument.dataWystawienia,
          razemNetto: d.podsumowanie?.razemNetto ?? null,
          itemCount: lines.length,
          linkedDocs: d.stanRozliczenia?.powiazaneDokumenty ?? [],
          sampleNames: lines.slice(0, 3).map((l) => l.productName),
        };
      };
      const finItems: Array<Record<string, unknown>> = [];
      if (cat === 'ALL' || cat === 'FV') {
        finItems.push(...ctx.invoices.map((d) => mapDoc(d, 'FV')));
      }
      if (cat === 'ALL' || cat === 'WZ') {
        finItems.push(...ctx.wzDocs.map((d) => mapDoc(d, 'WZ')));
      }
      if (cat === 'ALL' || cat === 'COMMERCIAL') {
        finItems.push(...ctx.commercialDocs.map((d) => mapDoc(d, 'COMMERCIAL')));
      }
      const ctxItems =
        cat === 'ALL' || cat === 'CONTEXT'
          ? ctx.contractDocs.map((c) => {
              const blanks = normalizeContractBlankFields(c);
              return {
                group: 'CONTEXT',
                documentId: c.meta.documentId,
                typ: c.dokument.typ,
                numer: c.dokument.numer,
                data: c.dokument.dataWystawienia,
                limitNetto: c.warunkiFinansowe?.limitKwotyNetto ?? null,
                itemCount: c.tabelaPozycjiUmownych?.length ?? 0,
                protocolPolicy: getContractProtocolPolicy(c),
                niewypelnionePolaCount: blanks.filter((b) => !String(b.value ?? '').trim()).length,
              };
            })
          : [];

      const combined = [...finItems, ...ctxItems].filter((it) =>
        q ? JSON.stringify(it).toLowerCase().includes(q) : true
      );
      result = {
        category: cat,
        totalCount: combined.length,
        items: combined.slice(0, 60),
      };
      emitStep?.({
        id: callId,
        tool: name,
        category: 'TOOL',
        title: `Spis dokumentów (${cat}): ${combined.length} pozycji`,
        detail: 'Model może wybrać konkretne ID do pobrania pełnego JSON.',
        status: 'done',
        durationMs: Math.max(1, Date.now() - t0),
        payload: result,
        timestampIso: new Date().toISOString(),
      });
      return result;
    }

    if (name === 'get_context_document_json') {
      const targetId = String(args.documentId || '').trim();
      let found = ctx.contractDocs.find((c) => c.meta.documentId === targetId) ?? null;
      if (!found && targetId) {
        const snap = await adminDb
          .collection(CONTEXT_DOCUMENTS_COLLECTION)
          .doc(targetId)
          .get()
          .catch(() => null);
        if (snap?.exists) {
          found = snap.data() as ContextDocumentRecord;
        }
      }
      if (!found) {
        result = { found: false, error: `Nie znaleziono dokumentu kontekstowego ${targetId}.` };
      } else {
        const blanks = normalizeContractBlankFields(found);
        result = {
          found: true,
          documentId: found.meta.documentId,
          typ: found.dokument.typ,
          numer: found.dokument.numer,
          dataWystawienia: found.dokument.dataWystawienia,
          okresOd: found.dokument.okresOd ?? null,
          okresDo: found.dokument.okresDo ?? null,
          dostawca: found.dostawca,
          budowa: found.budowa,
          protocolPolicy: getContractProtocolPolicy(found),
          warunkiFinansowe: found.warunkiFinansowe,
          tabelaPozycjiUmownych: found.tabelaPozycjiUmownych,
          zobowiazaniaIAlertyDlaRozliczenia: found.zobowiazaniaIAlertyDlaRozliczenia,
          niewypelnionePolaCount: blanks.filter((b) => !String(b.value ?? '').trim()).length,
          polaWykropkowane: blanks.map((b) => ({
            label: b.label,
            paragraf: b.paragraf,
            value: b.value || null,
            requiredForSettlement: b.requiredForSettlement,
          })),
          streszczeniePl: found.streszczeniePl,
        };
      }
      emitStep?.({
        id: callId,
        tool: name,
        category: 'TOOL',
        title: result.found
          ? `Pobrano pełny JSON umowy/protokołu: ${String(result.numer || targetId)}`
          : `Nie znaleziono umowy ${targetId}`,
        detail: result.found
          ? 'Przekazano wszystkie etapy, protocolPolicy i pola formalne.'
          : String(result.error || 'Brak dokumentu'),
        status: result.found ? 'done' : 'warning',
        durationMs: Math.max(1, Date.now() - t0),
        payload: result,
        timestampIso: new Date().toISOString(),
      });
      return result;
    }

    if (name === 'get_site_dossier_and_links') {
      result = {
        siteName: ctx.siteName,
        siteDossier: ctx.siteDossier ?? null,
        manualDocumentLinks: (ctx.manualLinks ?? []).slice(0, 30),
        siteExpensesCount: ctx.siteExpensesCount ?? 0,
      };
      emitStep?.({
        id: callId,
        tool: name,
        category: 'TOOL',
        title: `Pobrano Księgę Budowy i ręczne powiązania (${(ctx.manualLinks ?? []).length} linków)`,
        detail: ctx.siteDossier
          ? 'Przekazano podsumowanie Księgi Budowy (site_dossiers) oraz document_links.'
          : 'Brak zapisanej Księgi Budowy; przekazano ręczne document_links.',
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
      title: idx === 0 ? `Wywołuję mózg AI (${model}) z 7 narzędziami` : `Fallback na model zapasowy (${model})`,
      detail:
        idx === 0
          ? 'Mózg ma dostęp do: simulate_settlement_schema, list_documents_manifest, get_full_document_json, get_context_document_json, get_site_dossier_and_links, search_documents_across_sites, inspect_supplier_price_history.'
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
    ...(Array.isArray(raw.streams) && raw.streams.length > 0
      ? {
          streams: (() => {
            const existingList = existingSchema ? getEffectiveSchemaStreams(existingSchema) : [];
            const merged = new Map<SettlementStreamKind, SettlementStreamRule>(
              existingList.map((s) => [s.kind, s])
            );
            for (const item of raw.streams as Array<Record<string, unknown>>) {
              if (!item || typeof item !== 'object') continue;
              const kindRaw = String(item.kind || '');
              if (
                kindRaw !== 'WZ_DELIVERY' &&
                kindRaw !== 'COMMERCIAL_POOL' &&
                kindRaw !== 'CONTRACT_SERVICE'
              ) {
                continue;
              }
              const kind = kindRaw as SettlementStreamKind;
              const rule: SettlementStreamRule = {
                id:
                  typeof item.id === 'string' && item.id.trim()
                    ? item.id.trim()
                    : `stream_${kind.toLowerCase()}_${normNip || 'sup'}`,
                kind,
                label:
                  typeof item.label === 'string' && item.label.trim()
                    ? item.label.trim().slice(0, 120)
                    : kind === 'WZ_DELIVERY'
                      ? 'Dostawy WZ ↔ Faktury'
                      : kind === 'COMMERCIAL_POOL'
                        ? 'Rezerwacje / Proformy / Inne ↔ Faktury'
                        : 'Umowy / Zlecenia ↔ Faktury',
                enabled: item.enabled !== false,
                supportingDocTypes: Array.isArray(item.supportingDocTypes)
                  ? (item.supportingDocTypes.map(String) as SettlementStreamRule['supportingDocTypes'])
                  : kind === 'WZ_DELIVERY'
                    ? ['WZ']
                    : kind === 'COMMERCIAL_POOL'
                      ? ['INNY', 'PROFORMA', 'PARAGON']
                      : [],
                ...(Array.isArray(item.contextDocTypes)
                  ? {
                      contextDocTypes: item.contextDocTypes.map(
                        String
                      ) as SettlementStreamRule['contextDocTypes'],
                    }
                  : {}),
                linkingMode:
                  item.linkingMode === 'BY_EXPLICIT_REFS' ||
                  item.linkingMode === 'HYBRID' ||
                  item.linkingMode === 'CASCADE_VIA_WZ'
                    ? item.linkingMode
                    : 'BY_SITE_POOL',
                allowPartialConsumption: item.allowPartialConsumption !== false,
                ...(typeof item.requireSignedProtocol === 'boolean'
                  ? { requireSignedProtocol: item.requireSignedProtocol }
                  : {}),
                pricePolicyMode:
                  item.pricePolicyMode === 'STRICT_1_TO_1' ||
                  item.pricePolicyMode === 'ALLOW_VARIANCE_PCT'
                    ? item.pricePolicyMode
                    : 'BASE_CAN_BE_HIGHER',
                createdAtIso: now,
                verbalRulePl:
                  typeof item.verbalRulePl === 'string' && item.verbalRulePl.trim()
                    ? item.verbalRulePl.trim().slice(0, 400)
                    : '',
              };
              merged.set(kind, rule);
            }
            return Array.from(merged.values());
          })(),
        }
      : existingSchema?.streams
        ? { streams: existingSchema.streams }
        : {}),
  };
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      mode?: 'DESIGN_SCHEMA' | 'EXTEND_NEW_STREAM' | 'ASK_EXPERT';
      stream?: boolean;
      siteName?: string;
      supplierNip?: string;
      supplierName?: string;
      userPrompt?: string;
      invoices?: IncomingDocumentRecord[];
      wzDocs?: IncomingDocumentRecord[];
      commercialDocs?: IncomingDocumentRecord[];
      contractDocs?: ContextDocumentRecord[];
      supplierTemplates?: ContractorTemplate[];
      wizardAnswers?: Record<string, string>;
      existingSchema?: SettlementSchema | null;
      lastRunResult?: SettlementRunResult | null;
      chatHistory?: SettlementChatMessage[];
    };

    const mode =
      body.mode === 'ASK_EXPERT'
        ? 'ASK_EXPERT'
        : body.mode === 'EXTEND_NEW_STREAM'
          ? 'EXTEND_NEW_STREAM'
          : 'DESIGN_SCHEMA';
    const wantStream = body.stream === true;
    const siteName = String(body.siteName || 'Budowa').trim();
    const supplierNip = normalizeNip(String(body.supplierNip || '')) || String(body.supplierNip || '');
    const supplierName = String(body.supplierName || 'Dostawca').trim();
    const userPrompt = String(body.userPrompt || '').trim();
    const invoices = Array.isArray(body.invoices) ? body.invoices : [];
    const wzDocs = Array.isArray(body.wzDocs) ? body.wzDocs : [];
    const commercialDocs = Array.isArray(body.commercialDocs) ? body.commercialDocs : [];
    const clientContractDocs = Array.isArray(body.contractDocs) ? body.contractDocs : [];
    const clientTemplates = Array.isArray(body.supplierTemplates) ? body.supplierTemplates : [];
    const wizardAnswers =
      body.wizardAnswers && typeof body.wizardAnswers === 'object' ? body.wizardAnswers : {};

    const executePipeline = async (emitStep: (step: BrainStepEvent) => void) => {
      const tContext = Date.now();
      const invSummary = summarizeDocsForPrompt(pickRepresentativeSamples(invoices, 2), 2);
      const wzSummary = summarizeDocsForPrompt(pickRepresentativeSamples(wzDocs, 2), 2);
      const commercialSummary = summarizeDocsForPrompt(pickRepresentativeSamples(commercialDocs, 2), 2);
      const totalInvItems = invoices.reduce((acc, d) => acc + extractLineDescriptors(d, false).length, 0);
      const totalWzItems = wzDocs.reduce((acc, d) => acc + extractLineDescriptors(d, false).length, 0);

      const normSupplierNip = normalizeNip(supplierNip || '');
      const normSiteName = normalizePolishKey(siteName);
      const allSiteDocIds = new Set<string>([
        ...invoices.map((d) => d.meta.documentId),
        ...wzDocs.map((d) => d.meta.documentId),
        ...commercialDocs.map((d) => d.meta.documentId),
      ]);
      let contextDocs: ContextDocumentRecord[] = [...clientContractDocs];
      let supplierTemplates: ContractorTemplate[] = [...clientTemplates];
      const [ctxSnap, tplSnap, siteDossierRaw, linksSnap, expensesSnap] = await Promise.all([
        normSupplierNip.length >= 6 && clientContractDocs.length === 0
          ? adminDb
              .collection(CONTEXT_DOCUMENTS_COLLECTION)
              .where('dostawca.nip', '==', normSupplierNip)
              .limit(10)
              .get()
              .catch(() => null)
          : Promise.resolve(null),
        normSupplierNip.length >= 6
          ? adminDb
              .collection('contractorTemplates')
              .where('contractorNip', '==', normSupplierNip)
              .limit(20)
              .get()
              .catch(() => null)
          : Promise.resolve(null),
        getSiteDossierFromFirestore(siteName).catch(() => null),
        adminDb.collection('document_links').limit(200).get().catch(() => null),
        adminDb.collection('site_expenses').limit(150).get().catch(() => null),
      ]);
      if (ctxSnap) {
        contextDocs = ctxSnap.docs.map((d) => d.data() as ContextDocumentRecord);
      }
      if (tplSnap && !tplSnap.empty) {
        const byId = new Map<string, ContractorTemplate>(
          supplierTemplates.map((t) => [t.id, t])
        );
        for (const d of tplSnap.docs) {
          byId.set(d.id, { ...(d.data() as ContractorTemplate), id: d.id });
        }
        supplierTemplates = Array.from(byId.values());
      }

      const manualLinks: Array<Record<string, unknown>> = [];
      if (linksSnap) {
        for (const lDoc of linksSnap.docs) {
          const lData = lDoc.data() as {
            invoiceDocumentId?: string;
            linkedDocs?: Array<{
              documentId?: string;
              linkedByName?: string;
              linkedAtIso?: string;
              note?: string;
            }>;
          };
          const invId = String(lData?.invoiceDocumentId || lDoc.id);
          const linked = Array.isArray(lData?.linkedDocs) ? lData.linkedDocs : [];
          const matchesSupplier =
            allSiteDocIds.has(invId) ||
            linked.some((e) => e?.documentId && allSiteDocIds.has(e.documentId));
          if (matchesSupplier) {
            manualLinks.push({
              invoiceDocumentId: invId,
              linkedDocs: linked.slice(0, 10).map((e) => ({
                documentId: e.documentId,
                linkedByName: e.linkedByName,
                ...(e.note ? { note: e.note } : {}),
              })),
            });
          }
        }
      }

      const siteExpensesCount = expensesSnap
        ? expensesSnap.docs.filter((d) => {
            const data = d.data() as { siteName?: string };
            return normalizePolishKey(String(data.siteName || '')) === normSiteName;
          }).length
        : 0;

      const siteDossierSummary: Record<string, unknown> | null = siteDossierRaw
        ? {
            bilansCalkowity: siteDossierRaw.bilansCalkowity,
            umowyIProtokoly: (siteDossierRaw.umowyIProtokoly ?? []).slice(0, 10),
            podsumowanieAudytowIRozliczen: siteDossierRaw.podsumowanieAudytowIRozliczen ?? null,
            sekcjeDodatkowe: Object.values(siteDossierRaw.sekcjeDodatkowe ?? {}).map((s) => ({
              label: s.label,
              count: s.entries.length,
              ostatnieWpisy: (s.entries ?? []).slice(0, 6).map((e) => ({
                tytul: e.title,
                podsumowanie: e.summary,
                ...(e.klasyfikacjaBramkarza
                  ? { kategoriaBramkarza: e.klasyfikacjaBramkarza.categoryLabel }
                  : {}),
                ...(e.extractedFields ? { dane: e.extractedFields } : {}),
              })),
            })),
            wiedzaZRaportowAi: (siteDossierRaw.wiedzaZRaportowAi ?? [])
              .slice(0, 3)
              .map((w) => w.title),
          }
        : null;

      const contextSummary = summarizeContextDocsForSettlement(contextDocs, 2);
      const manifestOverview = {
        counts: {
          fv: invoices.length,
          wz: wzDocs.length,
          commercial: commercialDocs.length,
          contextDocs: contextDocs.length,
          manualLinks: manualLinks.length,
          siteExpenses: siteExpensesCount,
        },
        distinctSeries: {
          fv: Array.from(new Set(invoices.map((d) => getDocSeriesPrefix(d.dokument.numer)))),
          wz: Array.from(new Set(wzDocs.map((d) => getDocSeriesPrefix(d.dokument.numer)))),
          commercial: Array.from(
            new Set(commercialDocs.map((d) => getDocSeriesPrefix(d.dokument.numer)))
          ),
        },
        siteDossierAvailable: Boolean(siteDossierSummary),
        contractsIndex: contextDocs.map((c) => {
          const blanks = normalizeContractBlankFields(c);
          return {
            documentId: c.meta.documentId,
            typ: c.dokument.typ,
            numer: c.dokument.numer,
            protocolPolicy: getContractProtocolPolicy(c),
            niewypelnionePolaCount: blanks.filter((b) => !String(b.value ?? '').trim()).length,
          };
        }),
      };
      const landscape = probeSupplierDocumentLandscape({
        siteName,
        supplierNip,
        supplierName,
        invoices,
        wzDocs,
        commercialDocs,
        contractDocs: contextDocs,
        supplierTemplates,
        existingSchema: body.existingSchema,
      });
      const fallbackPlan = buildFallbackDiscoveryPlan({
        siteName,
        supplierNip,
        supplierName,
        landscape,
        existingSchema: body.existingSchema,
        wizardAnswers,
      });

      emitStep({
        id: 'load_context',
        tool: 'load_settlement_context',
        category: 'DATA',
        title: `Pobrano kontekst budowy i dostawcy: ${supplierName}`,
        detail: `Budowa: ${siteName} · NIP: ${supplierNip || 'brak'} · FV: ${invoices.length} (${totalInvItems} poz.) · WZ: ${wzDocs.length} (${totalWzItems} poz.) · Rezerwacje/Inne: ${commercialDocs.length} · Umowy/Prot.: ${contextDocs.length} · Wzorce JSON: ${supplierTemplates.length}`,
        status: 'done',
        durationMs: Math.max(1, Date.now() - tContext),
        payload: {
          tryb: mode,
          budowa: siteName,
          dostawca: { nazwa: supplierName, nip: supplierNip },
          wskazowkaUzytkownika: userPrompt || '(automatyczna analiza struktury budowy)',
          odpowiedziKreatora: wizardAnswers,
          faktury: invSummary,
          dokumentyWz: wzSummary,
          dokumentyHandloweInne: commercialSummary,
          wzorceJsonDostawcy: landscape.templatesOverview,
          wykrytePowiazania: landscape.detectedPairPreviews.slice(0, 8),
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

      const prompt = `Jesteś Głównym Architektem Rozliczeń Budowlanych (WZ / Rezerwacja / Proforma / Umowa ↔ Faktura) w systemie QDŁATY OS (firma PESAM).
Tryb pracy: ${mode} (${mode === 'EXTEND_NEW_STREAM' ? 'DOPISANIE NOWEJ ŚCIEŻKI do istniejącego schematu — zachowaj poprzednie ścieżki w streams!' : mode === 'DESIGN_SCHEMA' ? 'NOWY WIELOŚCIEŻKOWY SCHEMAT' : 'KONSULTACJA EKSPERTA'})
Budowa: ${siteName}
Dostawca: ${supplierName} (NIP: ${supplierNip})
Struktura dokumentów na budowie: FV=${invoices.length}, WZ=${wzDocs.length}, Rezerwacje/Proformy/Inne=${commercialDocs.length}, Umowy/Protokoły=${contextDocs.length}
Wykryte automatycznie numery WZ w JSON-ach faktur: ${JSON.stringify(detectedWzRefsOnInvoices)}
Odpowiedzi użytkownika z kreatora: ${JSON.stringify(wizardAnswers)}

WZORCE JSON DOSTAWCY (kolekcja contractorTemplates — struktura kolumn i ról):
${JSON.stringify(landscape.templatesOverview)}

WSTĘPNA MAPA POWIĄZAŃ POZYCJI I KWOT (0 zł JS):
${JSON.stringify(landscape.detectedPairPreviews.slice(0, 10))}

AKTUALNY SCHEMAT DOSTAWCY (jeśli istnieje — NIE USUWAJ istniejących ścieżek w EXTEND_NEW_STREAM):
${JSON.stringify(body.existingSchema || null)}

PRÓBKA REPREZENTATYWNA (po 1 dok. na serię/typ — resztę możesz dociągnąć narzędziami):
MANIFEST (spis treści paczki budowy i dostawcy):
${JSON.stringify(manifestOverview)}

PRÓBKA FAKTUR (JSON):
${JSON.stringify(invSummary)}

PRÓBKA WZ (JSON):
${JSON.stringify(wzSummary)}

PRÓBKA DOKUMENTÓW HANDLOWYCH (Rezerwacje towaru / Proformy / Inne / Paragony):
${JSON.stringify(commercialSummary)}
${
  siteDossierSummary
    ? `
TECZKA WIEDZY BUDOWY I NEGOCJACJE (Szuflada 3 — ksiegujJakoKoszt: false; wykorzystaj wynegocjowane stawki, ustalenia i alerty do wykrywania odchyleń cen):
${JSON.stringify(siteDossierSummary)}
`
    : ''
}
${
  contextSummary.length > 0
    ? `
UMOWY, ANEKSY I PROTOKOŁY DOSTAWCY (ksiegujJakoKoszt: false — wykorzystaj uzgodnione stawki, limity, kaucje i wymagane protokoły przy kompilacji ścieżki CONTRACT_SERVICE):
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
${userPrompt || '(Przeanalizuj dokładnie strukturę wszystkich dokumentów na tej budowie, wzorców JSON i kontraktów. NIE zakładaj z góry WZ jeśli WZ nie ma!)'}

ZADANIE:
Zacznij od MANIFESTU i reprezentatywnych próbek powyżej (po 1 na serię/typ). Jeśli układ jest prosty i \`simulate_settlement_schema\` (0 zł JS) spina wszystko w 100%, nie dociągaj zbędnych dokumentów — zakończ od razu. Gdy widzisz wiele serii, niesparowane pozycje, >2 umowy/protokoły, ręczne powiązania (\`manualLinks > 0\`) lub potrzebujesz historii budowy, sam wywołaj odpowiednie narzędzia:
- \`simulate_settlement_schema\` — OBOWIĄZKOWE przed zakończeniem, gdy firma ma WZ/Rezerwacje/Umowy: przetestuj proponowany schemat w JS (0 zł) i upewnij się, że realnie spina pozycje.
- KRYTYCZNA ZASADA ŁĄCZENIA (\`documentLinking\`): Jeśli \`Wykryte automatycznie numery WZ w JSON-ach faktur\` to pusta lista \`[]\`, NIE WOLNO ustawiać \`"documentLinking": "BY_EXPLICIT_WZ_NUMBERS"\` ani \`"linkingMode": "BY_EXPLICIT_REFS"\` — użyj \`"BY_SITE_POOL"\` albo \`"HYBRID"\`. Sam prefiks serii WZ (np. \`WZP\`, \`WZT\`) NIE oznacza, że faktura zawiera numery WZ.
- \`list_documents_manifest\` — pobierz pełny spis dokumentów (ID, serie, kwoty, powiązania) i wybierz te odstające.
- \`get_full_document_json\` — użyj, aby dociągnąć pełny JSON konkretnego dokumentu (np. >8 poz. lub inna seria).
- \`get_context_document_json\` — pobierz pełną umowę/aneks/protokół (etapy, \`protocolPolicy\`, kaucję, gwarancję, kary, puste pola).
- \`get_site_dossier_and_links\` — odczytaj Księgę Budowy (\`site_dossiers\`), ręczne powiązania (\`document_links\`) i wydatki z placu.
- \`search_documents_across_sites\` — użyj, jeśli brakuje dokumentu bazowego na tej budowie.
- \`inspect_supplier_price_history\` — użyj, jeśli chcesz sprawdzić historię rabatów dostawcy.

ZASADA JĘZYKA DLA UŻYTKOWNIKA (KRYTYCZNA):
W polach czytanych przez człowieka (\`landscapeSummaryPl\`, \`replyPl\`, \`wizardQuestions[*].title\`, \`wizardQuestions[*].explanationPl\`, \`wizardQuestions[*].options[*].label\`, \`proposedSchema.aiRationale\`) NIGDY nie używaj nazw technicznych z kodu ani żargonu programistycznego (ZAKAZANE słowa: \`JSON\`, \`HYBRID\`, \`BY_EXPLICIT_WZ_NUMBERS\`, \`BY_SITE_POOL\`, \`WZ_DELIVERY\`, \`CONTRACT_SERVICE\`, \`COMMERCIAL_POOL\`, \`STRICT_1_TO_1\`, \`WZ_CAN_BE_HIGHER\`, \`[]\`, \`null\`, \`schema\`). Pisz prostym, codziennym językiem biura budowy (np. „najpierw po numerach WZ z faktury, a gdy ich brak — z dokumentów tej budowy”, „odczyt faktury nie znalazł jeszcze numerów WZ”).

ZASADA PYTAŃ KREATORA (\`wizardQuestions\`):
ZAWSZE zwróć od 2 do 3 krótkich, konkretnych pytań w \`wizardQuestions\` dopasowanych WYŁĄCZNIE do dokumentów TEJ firmy i wskazówki użytkownika (nigdy nie zostawiaj pustej tablicy \`[]\`, nie pytaj o WZ gdy firma ma 0 WZ!). W każdym pytaniu podaj 2–3 klikalne opcje i zaznacz \`"recommended": true\` przy opcji odpowiadającej Twojemu proponowanemu schematowi.

Gdy zakończysz sprawdzanie, zwróć WYŁĄCZNIE poprawny obiekt JSON:
{
  "landscapeSummaryPl": "1-2 zdania po polsku wprost opisujące CO znalazłeś na tej budowie i CO z czym się łączy (wymień konkretne numery dokumentów, typy i różnice cen jeśli są!).",
  "replyPl": "Konkretna odpowiedź po polsku dla użytkownika.",
  "needsClarification": true/false,
  "clarificationChips": ["Opcja 1", "Opcja 2"],
  "wizardQuestions": [
    {
      "id": "unikalny_id_pytania",
      "title": "Krótkie pytanie dopasowane do TEGO zestawu dokumentów",
      "explanationPl": "Dlaczego o to pytasz (z odniesieniem do konkretnego dokumentu/wzorca)",
      "options": [
        { "label": "Konkretna opcja A", "value": "VAL_A", "recommended": true },
        { "label": "Konkretna opcja B", "value": "VAL_B" }
      ]
    }
  ],
  "proposedSchema": {
    "scope": "SUPPLIER_GLOBAL",
    "schemaName": "Nazwa schematu dostawcy",
    "verbalGuidelines": "Zwięzły opis reguł rozliczania tego dostawcy",
    "aiRationale": "Dlaczego dobrano te ścieżki",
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
    },
    "streams": [
      {
        "kind": "WZ_DELIVERY" | "COMMERCIAL_POOL" | "CONTRACT_SERVICE",
        "label": "Czytelna nazwa ścieżki (np. Rezerwacje towaru ↔ Faktury)",
        "enabled": true,
        "supportingDocTypes": ["INNY", "PROFORMA"],
        "linkingMode": "BY_SITE_POOL" | "BY_EXPLICIT_REFS" | "HYBRID" | "CASCADE_VIA_WZ",
        "allowPartialConsumption": true,
        "requireSignedProtocol": false,
        "pricePolicyMode": "BASE_CAN_BE_HIGHER" | "STRICT_1_TO_1" | "ALLOW_VARIANCE_PCT",
        "verbalRulePl": "Krótki opis działania tej ścieżki"
      }
    ]
  },
  "overridePairHints": []
}`;

      let text = '';
      let modelUsed = 'deterministic-fallback';
      let parsed: Record<string, unknown> | null = null;
      try {
        const resModel = await generateWithHydrogenFallback(
          prompt,
          {
            siteName,
            supplierNip,
            supplierName,
            invoices,
            wzDocs,
            commercialDocs,
            contractDocs: contextDocs,
            supplierTemplates,
            existingSchema: body.existingSchema,
            siteDossier: siteDossierSummary,
            manualLinks,
            siteExpensesCount,
          },
          emitStep
        );
        text = resModel.text;
        modelUsed = resModel.modelUsed;
        parsed = extractJsonObject(text);
      } catch (modelErr) {
        emitStep({
          id: 'model_fallback_det',
          tool: 'buildFallbackDiscoveryPlan',
          category: 'SCHEMA',
          title: 'Użyto deterministycznego analizatora struktury (fallback 0 zł)',
          detail:
            modelErr instanceof Error
              ? `Model AI chwilowo niedostępny (${modelErr.message.slice(0, 120)}) — wygenerowano pytania i schemat z analizy wzorców JS.`
              : 'Model AI chwilowo niedostępny — użyto deterministycznego planu JS.',
          status: 'warning',
          durationMs: 1,
          timestampIso: new Date().toISOString(),
        });
      }

      const tParse = Date.now();

      const proposedSchema = parsed?.proposedSchema
        ? sanitizeCompiledSchema(
            parsed.proposedSchema as Record<string, unknown>,
            supplierNip,
            supplierName,
            body.existingSchema,
            modelUsed
          )
        : fallbackPlan.proposedSchema;

      // Ensure fallback streams are never dropped if the model omitted streams while commercial/contract docs exist
      if (
        (!proposedSchema.streams || proposedSchema.streams.length === 0) &&
        fallbackPlan.proposedSchema.streams?.length
      ) {
        proposedSchema.streams = fallbackPlan.proposedSchema.streams;
      }

      // Deterministic 0 zł self-test on the final proposedSchema:
      // 1) never allow AI to lock BY_EXPLICIT_WZ_NUMBERS when invoices have 0 WZ refs or pool/hybrid matches more lines
      // 2) never return an untested AI wzRefPatterns regex that triggers false missingWzAlerts
      if (invoices.length > 0 && (wzDocs.length > 0 || commercialDocs.length > 0 || contextDocs.length > 0)) {
        let finalRun = runDeterministicSettlement({
          siteName,
          supplierNip,
          supplierName,
          schema: proposedSchema,
          invoices,
          wzDocs,
          commercialDocs,
          contractDocs: contextDocs,
          supplierTemplates,
          executorModel: 'JS Final Guard (0 zł)',
        });

        if (
          wzDocs.length > 0 &&
          proposedSchema.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS' &&
          (detectedWzRefsOnInvoices.length === 0 || finalRun.summary.matchedLinesCount === 0)
        ) {
          const saferLinking: SettlementSchema['documentLinking'] =
            detectedWzRefsOnInvoices.length === 0 ? 'BY_SITE_POOL' : 'HYBRID';
          const saferStreamLinking =
            saferLinking === 'BY_SITE_POOL' ? ('BY_SITE_POOL' as const) : ('HYBRID' as const);
          const saferCandidate: SettlementSchema = {
            ...proposedSchema,
            documentLinking: saferLinking,
            ...(proposedSchema.streams?.length
              ? {
                  streams: proposedSchema.streams.map((st) =>
                    st.kind === 'WZ_DELIVERY' && st.linkingMode === 'BY_EXPLICIT_REFS'
                      ? { ...st, linkingMode: saferStreamLinking }
                      : st
                  ),
                }
              : {}),
          };
          const saferRun = runDeterministicSettlement({
            siteName,
            supplierNip,
            supplierName,
            schema: saferCandidate,
            invoices,
            wzDocs,
            commercialDocs,
            contractDocs: contextDocs,
            supplierTemplates,
            executorModel: 'JS Final Guard (0 zł)',
          });
          if (
            saferRun.summary.matchedLinesCount > finalRun.summary.matchedLinesCount ||
            (detectedWzRefsOnInvoices.length === 0 &&
              saferRun.summary.matchedLinesCount >= finalRun.summary.matchedLinesCount)
          ) {
            const prevMatched = finalRun.summary.matchedLinesCount;
            proposedSchema.documentLinking = saferCandidate.documentLinking;
            if (saferCandidate.streams) proposedSchema.streams = saferCandidate.streams;
            finalRun = saferRun;
            emitStep({
              id: 'verify_final_schema_linking_guard',
              tool: 'runDeterministicSettlement',
              category: 'JS_ENGINE',
              title: 'Auto-weryfikacja łączenia WZ (poprawiono tryb z numerów na pulę budowy)',
              detail: `Propozycja AI po samych numerach WZ spinała ${prevMatched} poz. (wykrytych referencji WZ na FV: ${detectedWzRefsOnInvoices.length}) — przełączono na bezpieczne łączenie (${saferLinking}), które spina ${saferRun.summary.matchedLinesCount} poz.`,
              status: 'done',
              durationMs: 1,
              timestampIso: new Date().toISOString(),
            });
          }
        }

        if (finalRun.missingWzAlerts.length > 0 && (proposedSchema.wzRefPatterns?.length ?? 0) > 0) {
          const schemaWithDefaultPatterns: SettlementSchema = {
            ...proposedSchema,
            wzRefPatterns: [],
          };
          const defaultPatRun = runDeterministicSettlement({
            siteName,
            supplierNip,
            supplierName,
            schema: schemaWithDefaultPatterns,
            invoices,
            wzDocs,
            commercialDocs,
            contractDocs: contextDocs,
            supplierTemplates,
            executorModel: 'JS Final Guard (0 zł)',
          });
          if (
            defaultPatRun.missingWzAlerts.length < finalRun.missingWzAlerts.length &&
            defaultPatRun.summary.matchedLinesCount >= finalRun.summary.matchedLinesCount
          ) {
            proposedSchema.wzRefPatterns = [];
            emitStep({
              id: 'verify_final_schema_guard',
              tool: 'runDeterministicSettlement',
              category: 'JS_ENGINE',
              title: 'Auto-weryfikacja końcowego schematu (poprawiono wzorzec numerów WZ)',
              detail: `Wzorzec AI generował ${finalRun.missingWzAlerts.length} fałszywych alertów braku WZ (domyślny: ${defaultPatRun.missingWzAlerts.length}) — użyto bezpiecznego wzorca domyślnego.`,
              status: 'done',
              durationMs: 1,
              timestampIso: new Date().toISOString(),
            });
          }
        }
      }

      const wizardQuestions: SettlementWizardQuestion[] =
        Array.isArray(parsed?.wizardQuestions) && parsed.wizardQuestions.length > 0
          ? (parsed.wizardQuestions as SettlementWizardQuestion[])
              .filter(
                (q) =>
                  q &&
                  typeof q.id === 'string' &&
                  typeof q.title === 'string' &&
                  Array.isArray(q.options) &&
                  q.options.length > 0
              )
              .slice(0, 4)
          : fallbackPlan.wizardQuestions;

      const landscapeSummaryPl =
        typeof parsed?.landscapeSummaryPl === 'string' && parsed.landscapeSummaryPl.trim()
          ? parsed.landscapeSummaryPl.trim()
          : landscape.summaryPl;

      const overridePairHints: SettlementSemanticPairHint[] = Array.isArray(parsed?.overridePairHints)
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
        title: `Skompilowano plan: ${proposedSchema.schemaName} (v${proposedSchema.version})`,
        detail: `Ścieżki: ${(proposedSchema.streams ?? []).map((s) => s.label).join(' · ') || proposedSchema.documentLinking} · Pytania kreatora: ${wizardQuestions.length}`,
        status: 'done',
        model: modelUsed,
        durationMs: Math.max(1, Date.now() - tParse),
        payload: {
          mapaStruktury: landscapeSummaryPl,
          odpowiedzPl: parsed?.replyPl || fallbackPlan.replyPl,
          pytaniaKreatora: wizardQuestions,
          proponowanySchemat: proposedSchema,
          podpowiedziParowania: overridePairHints,
        },
        timestampIso: new Date().toISOString(),
      });

      return {
        success: true,
        modelUsed,
        landscapeSummaryPl,
        replyPl:
          typeof parsed?.replyPl === 'string' && parsed.replyPl.trim()
            ? parsed.replyPl.trim()
            : fallbackPlan.replyPl,
        needsClarification: Boolean(parsed?.needsClarification ?? wizardQuestions.length > 0),
        clarificationChips: Array.isArray(parsed?.clarificationChips)
          ? parsed.clarificationChips.map(String).slice(0, 4)
          : [],
        wizardQuestions,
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
