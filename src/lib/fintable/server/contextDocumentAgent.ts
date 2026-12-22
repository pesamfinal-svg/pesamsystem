// src/lib/fintable/server/contextDocumentAgent.ts
//
// Izolowany specjalista dokumentów umownych i kontekstowych (UMOWA, ANEKS, ZLECENIE, PROTOKOL_ODBIORU).
// Nie modyfikuje promptów, schematów Zod ani kolekcji `fintable_documents`.
// Wszystkie zapisy trafiają wyłącznie do `fintable_context_documents` z `ksiegujJakoKoszt: false`.

import { GoogleGenAI } from '@google/genai';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import {
  verifyContractTableMath,
  type ContextDocumentAnalysisResult,
  type ContextDocumentRecord,
  type ContextDocumentType,
  type ContractLineItem,
  type ContractSettlementModel,
} from '@/lib/fintable/contextDocumentTypes';
import { normalizeNip } from '@/lib/fintable/mathEngine';
import { classifySiteMatchFromScores } from '@/lib/fintable/siteMatcher';
import type { ConstructionSite } from '@/lib/fintable/types';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
}

const VALID_CONTEXT_TYPES = new Set<ContextDocumentType>([
  'UMOWA',
  'ANEKS',
  'ZLECENIE',
  'PROTOKOL_ODBIORU',
  'OFERTA_WARUNKI',
  'INNY_KONTEKSTOWY',
]);

const VALID_MODELS = new Set<ContractSettlementModel>([
  'RYCZALT',
  'ETAPOWY',
  'STAWKI_JEDNOSTKOWE',
  'KOSZTORYS_POWYKONAWCZY',
  'NIEOKRESLONY',
]);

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

function toFiniteNumberOrNull(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const n = Number(val.replace(/\s+/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function buildContextDocId(docType: ContextDocumentType, docNum: string): string {
  const cleanNum = String(docNum || 'dok')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
  return `ctx_${docType.toLowerCase()}_${stamp}_${cleanNum || 'dok'}`;
}

export interface RunContextDocumentAgentInput {
  imageBase64: string;
  mimeType: string;
  fileName?: string;
  storagePath?: string;
  actorName?: string;
  constructionSites?: ConstructionSite[];
}

export async function runContextDocumentAgent(
  input: RunContextDocumentAgentInput
): Promise<ContextDocumentAnalysisResult> {
  const modelName =
    process.env.BIURO_CONTRACT_MODEL?.trim() || AI_MODELS.PRO_ARBITER || 'gemini-4-hydrogen';
  const ai = createGeminiClient();

  const rawBase64 = input.imageBase64.includes(',')
    ? input.imageBase64.slice(input.imageBase64.indexOf(',') + 1)
    : input.imageBase64;

  const prompt = `Jesteś specjalizowanym agentem do analizy dokumentów umownych i kontekstowych w firmie budowlanej PESAM (umowy, aneksy, zlecenia, protokoły odbioru, oferty/warunki handlowe).

KROK 1 (BEZPIECZNIK ZWROTNY):
Najpierw oceń, czy to w rzeczywistości NIE jest umowa/zlecenie/protokół, tylko dokument księgowo-magazynowy:
FAKTURA_VAT, FAKTURA_ZALICZKOWA, KOREKTA, PARAGON, RACHUNEK, PROFORMA, WZ, CMR, KWIT_WAGOWY.
Jeśli tak — zwróć WYŁĄCZNIE JSON:
{
  "isActuallyFinancialDocument": true,
  "suggestedFinancialDocType": "FAKTURA_VAT lub WZ itp.",
  "reason": "Krótkie uzasadnienie po polsku"
}

KROK 2 (JEŚLI TO DOKUMENT KONTEKSTOWY):
Zwróć WYŁĄCZNIE poprawny obiekt JSON o poniższej strukturze:
{
  "isActuallyFinancialDocument": false,
  "typ": "UMOWA | ANEKS | ZLECENIE | PROTOKOL_ODBIORU | OFERTA_WARUNKI | INNY_KONTEKSTOWY",
  "podtypKod": "np. UMOWA_PODWYKONAWCZA / UMOWA_DOSTAWY / PROTOKOL_CZESCIOWY",
  "numer": "numer dokumentu",
  "dataWystawienia": "DD.MM.YYYY lub YYYY-MM-DD",
  "okresOd": "opcjonalnie data początku",
  "okresDo": "opcjonalnie data końca",
  "nadrzednyDokumentNumer": "opcjonalnie numer umowy nadrzędnej dla aneksu/protokołu",
  "waluta": "PLN",
  "dostawca": { "nazwa": "...", "nip": "10 cyfr lub BRAK", "rola": "PODWYKONAWCA/DOSTAWCA/INNE", "adres": "..." },
  "nabywca": { "nazwa": "...", "nip": "10 cyfr lub BRAK", "adres": "..." },
  "surowyTekstZBudowy": "nazwa/adres budowy lub obiektu z treści umowy albo null",
  "warunkiFinansowe": {
    "modelRozliczenia": "RYCZALT | ETAPOWY | STAWKI_JEDNOSTKOWE | KOSZTORYS_POWYKONAWCZY | NIEOKRESLONY",
    "limitKwotyNetto": null,
    "limitKwotyBrutto": null,
    "terminPlatnosciDni": null,
    "formaPlatnosci": "przelew / gotówka / itp. lub null",
    "wymaganeDokumentyPrzedFaktura": ["np. PROTOKOL_ODBIORU"],
    "kaucjaGwarancyjna": "np. 5% na 36 mies. lub null"
  },
  "tabelaPozycjiUmownych": [
    {
      "lp": 1,
      "opis": "opis etapu / stawki jednostkowej / pozycji przerobu",
      "ilosc": null,
      "jm": null,
      "cenaJednNetto": null,
      "wartoscNetto": null,
      "etapLubUwagi": "opcjonalnie",
      "bbox": [ymin, xmin, ymax, xmax]
    }
  ],
  "zobowiazaniaIAlertyDlaRozliczenia": ["konkretne warunki wpływające na przyszłą weryfikację faktur"],
  "streszczeniePl": "Krótkie 1-3 zdaniowe streszczenie po polsku"
}`;

  const response = await ai.models.generateContent({
    model: modelName,
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          { inlineData: { data: rawBase64, mimeType: input.mimeType || 'image/jpeg' } },
        ],
      },
    ],
    config: {
      temperature: 0.1,
      responseMimeType: 'application/json',
    },
  });

  const parsed = extractJsonObject(response.text || '{}');
  if (!parsed) {
    throw new Error('Agent dokumentów kontekstowych zwrócił niepoprawny JSON.');
  }

  if (parsed.isActuallyFinancialDocument === true) {
    return {
      rerouteToFinancialAgent: true,
      suggestedFinancialDocType: String(parsed.suggestedFinancialDocType || 'WZ'),
      reason: String(
        parsed.reason || 'Dokument wygląda na dokument finansowy lub magazynowy (FV/WZ/CMR).'
      ),
    };
  }

  const rawType = String(parsed.typ || 'INNY_KONTEKSTOWY').trim().toUpperCase() as ContextDocumentType;
  const typ: ContextDocumentType = VALID_CONTEXT_TYPES.has(rawType) ? rawType : 'INNY_KONTEKSTOWY';
  const rawTerms = (parsed.warunkiFinansowe ?? {}) as Record<string, unknown>;
  const rawModel = String(rawTerms.modelRozliczenia || 'NIEOKRESLONY').trim().toUpperCase() as ContractSettlementModel;
  const modelRozliczenia: ContractSettlementModel = VALID_MODELS.has(rawModel)
    ? rawModel
    : 'NIEOKRESLONY';

  const rawItems = Array.isArray(parsed.tabelaPozycjiUmownych)
    ? (parsed.tabelaPozycjiUmownych as Array<Record<string, unknown>>)
    : [];
  const tabelaPozycjiUmownych: ContractLineItem[] = rawItems.map((it, idx) => ({
    lp: Number(it.lp || idx + 1),
    opis: String(it.opis || `Pozycja #${idx + 1}`).trim(),
    ilosc: toFiniteNumberOrNull(it.ilosc),
    jm: typeof it.jm === 'string' && it.jm.trim() ? it.jm.trim() : null,
    cenaJednNetto: toFiniteNumberOrNull(it.cenaJednNetto),
    wartoscNetto: toFiniteNumberOrNull(it.wartoscNetto),
    ...(typeof it.etapLubUwagi === 'string' && it.etapLubUwagi.trim()
      ? { etapLubUwagi: it.etapLubUwagi.trim() }
      : {}),
    ...(Array.isArray(it.bbox) && it.bbox.length === 4
      ? { bbox: it.bbox.map(Number) as [number, number, number, number] }
      : {}),
  }));

  const limitKwotyNetto = toFiniteNumberOrNull(rawTerms.limitKwotyNetto);
  const audytMatematycznyKontraktu = verifyContractTableMath(tabelaPozycjiUmownych, limitKwotyNetto);

  const rawSiteClue =
    typeof parsed.surowyTekstZBudowy === 'string' && parsed.surowyTekstZBudowy.trim()
      ? parsed.surowyTekstZBudowy.trim()
      : null;

  let budowa: ContextDocumentRecord['budowa'] = {
    przypisanaBudowa: null,
    budowaId: null,
    statusDopasowania: 'UNMATCHED',
    surowyTekstZBudowy: rawSiteClue,
  };

  if (rawSiteClue && (input.constructionSites?.length ?? 0) > 0) {
    const match = classifySiteMatchFromScores({
      rawText: rawSiteClue,
      sourceLabel: 'Treść umowy/protokołu',
      sites: input.constructionSites!,
      embeddingScoresBySiteId: {},
      aiLooksLikeSiteClue: true,
    });
    if (match.status === 'AUTO_MATCHED' && match.matchedSiteId && match.matchedSiteName) {
      budowa = {
        przypisanaBudowa: match.matchedSiteName,
        budowaId: match.matchedSiteId,
        statusDopasowania: 'AUTO_MATCHED',
        surowyTekstZBudowy: rawSiteClue,
      };
    } else if (match.status === 'NEEDS_CONFIRMATION') {
      budowa = {
        przypisanaBudowa: null,
        budowaId: null,
        statusDopasowania: 'NEEDS_CONFIRMATION',
        surowyTekstZBudowy: rawSiteClue,
      };
    }
  }

  const rawSupplier = (parsed.dostawca ?? {}) as Record<string, unknown>;
  const rawBuyer = (parsed.nabywca ?? {}) as Record<string, unknown>;
  const docNum = String(parsed.numer || 'BRAK-NR').trim();

  const record: ContextDocumentRecord = {
    meta: {
      documentId: buildContextDocId(typ, docNum),
      rodzinaDokumentu: 'KONTRAKTY_I_KONTEKST',
      ksiegujJakoKoszt: false,
      processedAtIso: new Date().toISOString(),
      modelUsed: modelName,
      ...(input.fileName ? { originalFileName: input.fileName } : {}),
      ...(input.mimeType ? { originalMimeType: input.mimeType } : {}),
      ...(input.storagePath ? { storagePath: input.storagePath } : {}),
      ...(input.actorName ? { actorName: input.actorName } : {}),
    },
    dostawca: {
      nazwa: String(rawSupplier.nazwa || 'Nieznany kontrahent').trim(),
      nip: normalizeNip(String(rawSupplier.nip || '')) || 'BRAK',
      ...(typeof rawSupplier.rola === 'string' && rawSupplier.rola.trim()
        ? { rola: rawSupplier.rola.trim() }
        : {}),
      ...(typeof rawSupplier.adres === 'string' && rawSupplier.adres.trim()
        ? { adres: rawSupplier.adres.trim() }
        : {}),
    },
    nabywca: {
      nazwa: String(rawBuyer.nazwa || 'PESAM').trim(),
      nip: normalizeNip(String(rawBuyer.nip || '')) || 'BRAK',
      ...(typeof rawBuyer.adres === 'string' && rawBuyer.adres.trim()
        ? { adres: rawBuyer.adres.trim() }
        : {}),
    },
    dokument: {
      typ,
      ...(typeof parsed.podtypKod === 'string' && parsed.podtypKod.trim()
        ? { podtypKod: parsed.podtypKod.trim() }
        : {}),
      numer: docNum,
      dataWystawienia: String(parsed.dataWystawienia || '').trim(),
      ...(typeof parsed.okresOd === 'string' && parsed.okresOd.trim()
        ? { okresOd: parsed.okresOd.trim() }
        : {}),
      ...(typeof parsed.okresDo === 'string' && parsed.okresDo.trim()
        ? { okresDo: parsed.okresDo.trim() }
        : {}),
      ...(typeof parsed.nadrzednyDokumentNumer === 'string' && parsed.nadrzednyDokumentNumer.trim()
        ? { nadrzednyDokumentNumer: parsed.nadrzednyDokumentNumer.trim() }
        : {}),
      waluta: String(parsed.waluta || 'PLN').trim() || 'PLN',
    },
    budowa,
    warunkiFinansowe: {
      modelRozliczenia,
      limitKwotyNetto,
      limitKwotyBrutto: toFiniteNumberOrNull(rawTerms.limitKwotyBrutto),
      terminPlatnosciDni: toFiniteNumberOrNull(rawTerms.terminPlatnosciDni),
      formaPlatnosci:
        typeof rawTerms.formaPlatnosci === 'string' && rawTerms.formaPlatnosci.trim()
          ? rawTerms.formaPlatnosci.trim()
          : null,
      wymaganeDokumentyPrzedFaktura: Array.isArray(rawTerms.wymaganeDokumentyPrzedFaktura)
        ? rawTerms.wymaganeDokumentyPrzedFaktura.map(String).filter(Boolean)
        : [],
      kaucjaGwarancyjna:
        typeof rawTerms.kaucjaGwarancyjna === 'string' && rawTerms.kaucjaGwarancyjna.trim()
          ? rawTerms.kaucjaGwarancyjna.trim()
          : null,
    },
    tabelaPozycjiUmownych,
    audytMatematycznyKontraktu,
    zobowiazaniaIAlertyDlaRozliczenia: Array.isArray(parsed.zobowiazaniaIAlertyDlaRozliczenia)
      ? parsed.zobowiazaniaIAlertyDlaRozliczenia.map(String).filter(Boolean)
      : [],
    streszczeniePl: String(parsed.streszczeniePl || '').trim(),
  };

  return {
    rerouteToFinancialAgent: false,
    record,
  };
}
