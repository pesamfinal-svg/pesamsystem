// src/lib/fintable/server/contextDocumentAgent.ts
//
// Izolowany specjalista dokumentów umownych i kontekstowych (UMOWA, ANEKS, ZLECENIE, PROTOKOL_ODBIORU).
// Nie modyfikuje promptów, schematów Zod ani kolekcji `fintable_documents`.
// Wszystkie zapisy trafiają wyłącznie do `fintable_context_documents` z `ksiegujJakoKoszt: false`.

import { GoogleGenAI } from '@google/genai';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import {
  getContractProtocolPolicy,
  normalizeContractBlankFields,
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
  preselectedSite?: ConstructionSite | null;
}

export async function runContextDocumentAgent(
  input: RunContextDocumentAgentInput
): Promise<ContextDocumentAnalysisResult> {
  const configuredModel = process.env.BIURO_CONTRACT_MODEL?.trim();
  const modelCandidates = Array.from(
    new Set(
      [
        configuredModel,
        AI_MODELS.PRO_ARBITER || 'gemini-4-hydrogen',
        'gemini-4-hydrogen',
        'gemini-3.1-pro-preview',
        'gemini-3.5-flash',
      ].filter((m): m is string => Boolean(m && m.trim()))
    )
  );
  const ai = createGeminiClient();

  const rawBase64 = input.imageBase64.includes(',')
    ? input.imageBase64.slice(input.imageBase64.indexOf(',') + 1)
    : input.imageBase64;

  const prompt = `Jesteś Głównym Specjalistą ds. Umów Budowlanych, Aneksów, Zleceń i Protokołów Odbioru w firmie PESAM (NIP PESAM: 8720004013).
Twoim zadaniem jest dokładne przeczytanie całego dokumentu (wszystkich stron i paragrafów §) oraz uporządkowanie go w przejrzystą strukturę JSON pod przyszłe rozliczanie faktur.

KROK 1 (BEZPIECZNIK ZWROTNY):
Najpierw oceń, czy to w rzeczywistości NIE jest umowa/aneks/zlecenie/protokół/oferta, tylko zwykły dokument księgowo-magazynowy:
FAKTURA_VAT, FAKTURA_ZALICZKOWA, KOREKTA, PARAGON, RACHUNEK, PROFORMA, WZ, CMR, KWIT_WAGOWY, REZERWACJA_TOWARU.
Jeśli tak — zwróć WYŁĄCZNIE JSON:
{
  "isActuallyFinancialDocument": true,
  "suggestedFinancialDocType": "FAKTURA_VAT lub WZ itp.",
  "reason": "Krótkie uzasadnienie po polsku"
}

KROK 2 (JEŚLI TO UMOWA / ANEKS / ZLECENIE / PROTOKÓŁ ODBIORU / OFERTA):
Zasady krytyczne:
1. STRONY UMOWY: Firma PESAM (NIP 8720004013, Zamawiający / Inwestor / Generalny Wykonawca) to ZAWSZE "nabywca" — nawet jeśli jest wymieniona jako pierwsza na górze umowy! Druga strona (Wykonawca / Podwykonawca / Dostawca wykonujący roboty lub usługi dla PESAM) to ZAWSZE "dostawca"!
2. ROZPISANIE ETAPÓW I ZAKRESU DO "tabelaPozycjiUmownych": Nawet jeśli w umowie NIE MA narysowanej tabeli w ramkach, ale w paragrafach (§ Przedmiot umowy, § Terminy i etapy, § Wynagrodzenie, § Rozliczanie etapami) opisano etapy, obmiary lub stawki (np. 2000 m² robót murarskich podzielone na 4 etapy po 500 m² każdy), ROZPISZ JE ładnie jako osobne pozycje w "tabelaPozycjiUmownych" (np. Lp 1..4 dla Etapów I..IV z ilosc: 500, jm: "m2")! Jeśli cena/stawka jest wykropkowana ("......"), ustaw cenaJednNetto: null i wartoscNetto: null (NIE zmyślaj liczb!).
3. WZORY DO UZUPEŁNIENIA / WYKROPKOWANIA ("......"): Jeśli w dokumencie są niewypełnione miejsca ("......", "___", brak wpisanej stawki, numeru umowy, dat etapów, dni płatności, % kar lub miesięcy gwarancji), wypisz każde brakujące pole czytelnie po polsku w tablicy "polaDoUzupelnienia"! Jeśli numer umowy jest wykropkowany ("nr ......"), wpisz w "numer": "DO UZUPEŁNIENIA (wzór)".
4. BUDOWA / OBIEKT: Wyciągnij z treści (§ 1 itp.) dokładną nazwę obiektu lub miejscowości (np. "Ryglice") do pola "surowyTekstZBudowy".

Zwróć WYŁĄCZNIE poprawny obiekt JSON o poniższej strukturze:
{
  "isActuallyFinancialDocument": false,
  "typ": "UMOWA | ANEKS | ZLECENIE | PROTOKOL_ODBIORU | OFERTA_WARUNKI | INNY_KONTEKSTOWY",
  "podtypKod": "np. UMOWA_ROBOTY_MURARSKIE / UMOWA_PODWYKONAWCZA / UMOWA_DOSTAWY / PROTOKOL_CZESCIOWY",
  "numer": "numer dokumentu lub DO UZUPEŁNIENIA (wzór)",
  "dataWystawienia": "DD.MM.YYYY lub YYYY-MM-DD",
  "okresOd": "opcjonalnie data rozpoczęcia albo null",
  "okresDo": "opcjonalnie data zakończenia albo null",
  "nadrzednyDokumentNumer": "opcjonalnie numer umowy nadrzędnej dla aneksu/protokołu albo null",
  "waluta": "PLN",
  "dostawca": { "nazwa": "Nazwa Wykonawcy/Podwykonawcy (NIE PESAM!)", "nip": "10 cyfr lub BRAK", "rola": "PODWYKONAWCA/WYKONAWCA/DOSTAWCA", "adres": "..." },
  "nabywca": { "nazwa": "PESAM ...", "nip": "8720004013", "adres": "..." },
  "surowyTekstZBudowy": "nazwa/adres budowy lub obiektu z treści umowy (np. Ryglice) albo null",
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
      "opis": "np. Etap I — Roboty murarskie z bloczków z betonu komórkowego",
      "ilosc": 500,
      "jm": "m2",
      "cenaJednNetto": null,
      "wartoscNetto": null,
      "etapLubUwagi": "np. Etap I (wymagany protokół odbioru z obmiarem)"
    }
  ],
  "polaDoUzupelnienia": ["konkretne wykropkowane / brakujące pola w dokumencie, jeśli występują"],
  "zobowiazaniaIAlertyDlaRozliczenia": ["konkretne warunki wpływające na przyszłą weryfikację faktur (np. faktura częściowa wyłącznie za powierzchnię potwierdzoną podpisanym protokołem odbioru etapu z obmiarem)"],
  "streszczeniePl": "Krótkie 2-3 zdaniowe streszczenie umowy i zasad rozliczania po polsku"
}`;

  let parsed: Record<string, unknown> | null = null;
  let modelName = modelCandidates[0] || 'gemini-4-hydrogen';
  let lastErr: unknown = null;

  function unwrapCandidate(raw: Record<string, unknown>): Record<string, unknown> {
    if (
      raw.isActuallyFinancialDocument === true ||
      raw.typ !== undefined ||
      raw.dostawca !== undefined ||
      raw.tabelaPozycjiUmownych !== undefined ||
      raw.polaDoUzupelnienia !== undefined
    ) {
      return raw;
    }
    for (const key of ['data', 'result', 'record', 'contract']) {
      const nested = raw[key];
      if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
        return nested as Record<string, unknown>;
      }
    }
    return raw;
  }

  function isMeaningfulContextResult(obj: Record<string, unknown>): boolean {
    if (obj.isActuallyFinancialDocument === true) return true;
    const rawTyp = String(obj.typ || '').trim().toUpperCase() as ContextDocumentType;
    if (rawTyp && VALID_CONTEXT_TYPES.has(rawTyp) && rawTyp !== 'INNY_KONTEKSTOWY') return true;
    const sup = obj.dostawca as Record<string, unknown> | undefined;
    if (sup && typeof sup === 'object' && typeof sup.nazwa === 'string' && sup.nazwa.trim()) {
      return true;
    }
    if (Array.isArray(obj.tabelaPozycjiUmownych) && obj.tabelaPozycjiUmownych.length > 0) return true;
    if (Array.isArray(obj.polaDoUzupelnienia) && obj.polaDoUzupelnienia.length > 0) return true;
    if (typeof obj.streszczeniePl === 'string' && obj.streszczeniePl.trim().length >= 15) return true;
    return false;
  }

  for (const candidateModel of modelCandidates) {
    try {
      const response = await ai.models.generateContent({
        model: candidateModel,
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
      const rawObj = extractJsonObject(response.text || '');
      const obj = rawObj ? unwrapCandidate(rawObj) : null;
      if (obj && isMeaningfulContextResult(obj)) {
        parsed = obj;
        modelName = candidateModel;
        break;
      }
      lastErr = new Error(`Model ${candidateModel} zwrócił pusty lub niepełny JSON umowy.`);
    } catch (err) {
      lastErr = err;
    }
  }

  if (!parsed) {
    throw lastErr instanceof Error
      ? lastErr
      : new Error('Specjalista ds. umów nie zwrócił poprawnego JSON.');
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

  let budowa: ContextDocumentRecord['budowa'] = input.preselectedSite
    ? {
        przypisanaBudowa: input.preselectedSite.name,
        budowaId: input.preselectedSite.id,
        statusDopasowania: 'AUTO_MATCHED',
        surowyTekstZBudowy: rawSiteClue || input.preselectedSite.name,
      }
    : {
        przypisanaBudowa: null,
        budowaId: null,
        statusDopasowania: 'UNMATCHED',
        surowyTekstZBudowy: rawSiteClue,
      };

  if (!input.preselectedSite && rawSiteClue && (input.constructionSites?.length ?? 0) > 0) {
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
        przypisanaBudowa: match.matchedSiteName ?? null,
        budowaId: match.matchedSiteId ?? null,
        statusDopasowania: 'NEEDS_CONFIRMATION',
        surowyTekstZBudowy: rawSiteClue,
      };
    }
  }

  let rawSupplier = (parsed.dostawca ?? {}) as Record<string, unknown>;
  let rawBuyer = (parsed.nabywca ?? {}) as Record<string, unknown>;
  // Safety swap: if AI accidentally placed PESAM (8720004013) into dostawca and contractor into nabywca, swap them!
  const supNipNorm = normalizeNip(String(rawSupplier.nip || ''));
  const buyNipNorm = normalizeNip(String(rawBuyer.nip || ''));
  if (
    (supNipNorm === '8720004013' || /\bpesam\b/i.test(String(rawSupplier.nazwa || ''))) &&
    buyNipNorm !== '8720004013' &&
    !/\bpesam\b/i.test(String(rawBuyer.nazwa || ''))
  ) {
    const tmp = rawSupplier;
    rawSupplier = rawBuyer;
    rawBuyer = tmp;
  }
  const docNum = String(parsed.numer || 'BRAK-NR').trim();
  const polaDoUzupelnienia = Array.isArray(parsed.polaDoUzupelnienia)
    ? parsed.polaDoUzupelnienia.map(String).map((s) => s.trim()).filter(Boolean)
    : [];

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
    ...(polaDoUzupelnienia.length > 0 ? { polaDoUzupelnienia } : {}),
    streszczeniePl: String(parsed.streszczeniePl || '').trim(),
  };

  const polaWykropkowane = normalizeContractBlankFields(record);
  if (polaWykropkowane.length > 0) {
    record.polaWykropkowane = polaWykropkowane;
  }
  record.protocolPolicy = getContractProtocolPolicy(record);

  return {
    rerouteToFinancialAgent: false,
    record,
  };
}
