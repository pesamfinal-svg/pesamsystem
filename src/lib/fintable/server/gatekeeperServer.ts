// src/lib/fintable/server/gatekeeperServer.ts
//
// Serwerowy serwis Modułu „Bramkarze” (Gatekeepers):
// 1. Zawsze świeży odczyt `gatekeeper_categories` z Firestore (połączony z zamrożonymi SYSTEM).
// 2. Kompilator nowych kategorii na serii 4 (`gemini-4-hydrogen` / `gemini-4-argon`) + Google Search Grounding.
// 3. Codzienny Bramkarz Wejściowy — Krok 0 (`gemini-3.5-flash`, bez -lite i bez unpdf).
// 4. Ekstraktor Szuflady 3 (`site_dossiers` + Łańcuch Wiedzy Budowy SHA-256).
// 5. Powiadomienie OS Messenger do Biura przy niskiej pewności (`< 80%`) dla wgrań z telefonu.

import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { adminDb } from '@/lib/firebase/admin';
import {
  GATEKEEPER_COLLECTION,
  GATEKEEPER_CONFIDENCE_THRESHOLD,
  VALID_CONTEXT_DOC_TYPES,
  VALID_SYSTEM_DOC_TYPES,
  buildGatekeeperCatalogPrompt,
  buildSeries4CategoryCompilerPrompt,
  drawerLabelPl,
  mergeGatekeeperCategories,
  sanitizeDualDrawerAssignment,
} from '@/lib/fintable/gatekeeperEngine';
import { normalizePolishKey, toSnakeTaxonomyKey } from '@/lib/fintable/siteDossierEngine';
import {
  appendSiteKnowledgeBlockInFirestore,
  refreshSiteDossierInFirestore,
} from '@/lib/fintable/server/siteDossierServer';
import type {
  ConstructionSite,
  DocumentGatekeeperClassification,
  DocumentType,
  GatekeeperCategoryRecord,
  GatekeeperContextDocKind,
  GatekeeperDecisionRequiredPayload,
  GatekeeperDrawer,
  GatekeeperDrawer1Framework,
  GatekeeperDrawer2Framework,
  GatekeeperDrawer3Framework,
  GatekeeperDrawer3TargetField,
  GatekeeperFrameworkSpec,
  GatekeeperLowConfidenceProposal,
  GatekeeperSecondaryAssignment,
  SiteDossierCustomEntry,
} from '@/lib/fintable/types';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
}

function stripBase64Prefix(raw: string): string {
  const s = String(raw || '').trim();
  return s.includes('base64,') ? s.split('base64,')[1] : s;
}

function sanitizeId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = String(raw || '')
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

function extractWebSources(response: unknown): { title: string; uri: string }[] {
  const out: { title: string; uri: string }[] = [];
  const seen = new Set<string>();
  const r = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          web?: { title?: string; uri?: string };
        }>;
      };
    }>;
  };
  for (const cand of r?.candidates ?? []) {
    for (const chunk of cand?.groundingMetadata?.groundingChunks ?? []) {
      const uri = chunk?.web?.uri?.trim();
      if (!uri || seen.has(uri)) continue;
      seen.add(uri);
      out.push({
        title: (chunk?.web?.title || uri).trim().slice(0, 140),
        uri,
      });
      if (out.length >= 6) return out;
    }
  }
  return out;
}

function buildUserCategoryId(label: string): string {
  const slug = normalizePolishKey(label).replace(/\s+/g, '_').slice(0, 40) || 'kategoria';
  const shortHash = Math.random().toString(36).slice(2, 6);
  return sanitizeId(`custom_${slug}_${shortHash}`);
}

function normalizeStringArray(raw: unknown, fallback: string): string[] {
  if (!Array.isArray(raw)) return [fallback];
  const items = raw
    .map((x) => String(x ?? '').trim())
    .filter((s) => s.length > 0)
    .slice(0, 12);
  return items.length > 0 ? items : [fallback];
}

function parseCompiledFramework(
  drawer: GatekeeperDrawer,
  parsed: Record<string, unknown>,
  fallbackLabel: string,
  fallbackPrompt: string
): {
  frameworkSpec: GatekeeperFrameworkSpec;
  mappedSystemDocType?: DocumentType;
  mappedContextDocType?: GatekeeperContextDocKind;
  mappedDossierTaxonomyKey?: string;
} {
  if (drawer === 'DRAWER_1_SETTLEMENT_COST') {
    const rawRec = String(parsed.recommendedSystemDocType || 'INNY')
      .trim()
      .toUpperCase() as DocumentType;
    const rec: DocumentType = VALID_SYSTEM_DOC_TYPES.includes(rawRec) ? rawRec : 'INNY';
    const spec: GatekeeperDrawer1Framework = {
      accountingAndOperationalPurposePl:
        String(parsed.accountingAndOperationalPurposePl || '').trim() ||
        `${fallbackLabel}: ${fallbackPrompt}`,
      settlementRelationshipPl:
        String(parsed.settlementRelationshipPl || '').trim() ||
        'Wchodzi do obiegu rozliczeniowego zgodnie z wyznaczonym typem bazowym.',
      identifyingSignals: normalizeStringArray(
        parsed.identifyingSignals,
        `Cechy charakterystyczne dla kategorii ${fallbackLabel}`
      ),
      boundaryDisambiguators: normalizeStringArray(
        parsed.boundaryDisambiguators,
        'Odróżniać od dokumentów należących do pozostałych kategorii i szuflad.'
      ),
      recommendedSystemDocType: rec,
    };
    return { frameworkSpec: spec, mappedSystemDocType: rec };
  }

  if (drawer === 'DRAWER_2_CONTRACTS_PROTOCOLS') {
    const rawRec = String(parsed.recommendedContextDocType || 'INNY_KONTEKSTOWY')
      .trim()
      .toUpperCase() as GatekeeperContextDocKind;
    const rec: GatekeeperContextDocKind = VALID_CONTEXT_DOC_TYPES.includes(rawRec)
      ? rawRec
      : 'INNY_KONTEKSTOWY';
    const spec: GatekeeperDrawer2Framework = {
      contractualConsequencesPl:
        String(parsed.contractualConsequencesPl || '').trim() ||
        `${fallbackLabel}: ${fallbackPrompt}`,
      verificationAndReportingGoalPl:
        String(parsed.verificationAndReportingGoalPl || '').trim() ||
        'Uwzględnić skutki tego dokumentu przy kontroli rozliczeń oraz raportowaniu ryzyk budowy.',
      identifyingSignals: normalizeStringArray(
        parsed.identifyingSignals,
        `Cechy charakterystyczne dla dokumentu ${fallbackLabel}`
      ),
      boundaryDisambiguators: normalizeStringArray(
        parsed.boundaryDisambiguators,
        'Odróżniać od dokumentów księgowych Szuflady 1 oraz korespondencji roboczej Szuflady 3.'
      ),
      recommendedContextDocType: rec,
    };
    return { frameworkSpec: spec, mappedContextDocType: rec };
  }

  const rawFields = Array.isArray(parsed.targetJsonFieldsSpec) ? parsed.targetJsonFieldsSpec : [];
  const targetJsonFieldsSpec: GatekeeperDrawer3TargetField[] = rawFields
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const key = String(obj.key || '')
        .trim()
        .replace(/[^a-zA-Z0-9_]/g, '')
        .slice(0, 48);
      const labelPl = String(obj.labelPl || key).trim().slice(0, 120);
      const extractionGoalPl = String(obj.extractionGoalPl || '').trim().slice(0, 400);
      if (!key || !labelPl) return null;
      return {
        key,
        labelPl,
        extractionGoalPl: extractionGoalPl || `Wyłuskać informację odpowiadającą polu ${labelPl}.`,
      };
    })
    .filter((f): f is GatekeeperDrawer3TargetField => f !== null)
    .slice(0, 12);

  if (targetJsonFieldsSpec.length === 0) {
    targetJsonFieldsSpec.push(
      {
        key: 'stronyUstalen',
        labelPl: 'Strony ustaleń',
        extractionGoalPl: 'Zidentyfikować uczestników oraz ich role w dokumencie.',
      },
      {
        key: 'przedmiot',
        labelPl: 'Przedmiot sprawy',
        extractionGoalPl: 'Określić główny temat lub zakres opisywany w dokumencie.',
      },
      {
        key: 'kluczoweWartosci',
        labelPl: 'Kluczowe wartości i warunki',
        extractionGoalPl: 'Wyłuskać istotne liczby, terminy oraz warunki istotne dla budowy.',
      },
      {
        key: 'dataZdarzenia',
        labelPl: 'Data dokumentu',
        extractionGoalPl: 'Ustalić datę źródłową zdarzenia w celu ułożenia chronologii.',
      }
    );
  }

  const taxKey = toSnakeTaxonomyKey(
    String(parsed.recommendedTaxonomyKey || fallbackLabel)
  );
  const spec: GatekeeperDrawer3Framework = {
    analyticalGoalForSiteDossierPl:
      String(parsed.analyticalGoalForSiteDossierPl || '').trim() ||
      `${fallbackLabel}: ${fallbackPrompt}`,
    targetJsonFieldsSpec,
    identifyingSignals: normalizeStringArray(
      parsed.identifyingSignals,
      `Cechy charakterystyczne dla kategorii ${fallbackLabel}`
    ),
    boundaryDisambiguators: normalizeStringArray(
      parsed.boundaryDisambiguators,
      'Odróżniać od dokumentów księgowych Szuflady 1 oraz formalnych kontraktów Szuflady 2.'
    ),
    recommendedTaxonomyKey: taxKey,
  };
  return { frameworkSpec: spec, mappedDossierTaxonomyKey: taxKey };
}

/**
 * Always reads fresh categories from Firestore `gatekeeper_categories`
 * and merges them with immutable SYSTEM categories.
 */
export async function loadFreshGatekeeperCategoriesFromFirestore(): Promise<
  GatekeeperCategoryRecord[]
> {
  try {
    const snap = await adminDb.collection(GATEKEEPER_COLLECTION).limit(200).get();
    const docs = snap.docs.map((d) => {
      const data = d.data() as GatekeeperCategoryRecord;
      return {
        ...data,
        id: data.id || d.id,
      };
    });
    return mergeGatekeeperCategories(docs);
  } catch (err) {
    console.warn('[gatekeeperServer] Firestore load fallback:', err);
    return mergeGatekeeperCategories([]);
  }
}

/**
 * Compiles a new user-defined Gatekeeper category using 4th-generation reasoning models
 * (`gemini-4-hydrogen` / `gemini-4-argon`) paired with Google Search Grounding.
 *
 * Uses strictly Goal-Driven prompts (no anchoring examples).
 */
export async function compileNewGatekeeperCategoryWithSeries4(params: {
  label: string;
  shortUserPrompt: string;
  drawer: GatekeeperDrawer;
  existingCategories: GatekeeperCategoryRecord[];
  createdBy?: { uid: string; name: string };
}): Promise<GatekeeperCategoryRecord> {
  const ai = createGeminiClient();
  const prompt = buildSeries4CategoryCompilerPrompt({
    label: params.label,
    shortUserPrompt: params.shortUserPrompt,
    drawer: params.drawer,
    existingCategories: params.existingCategories,
  });

  const modelsToTry = Array.from(
    new Set(['gemini-4-hydrogen', 'gemini-4-argon', AI_MODELS.PRO_ARBITER])
  );

  let parsed: Record<string, unknown> | null = null;
  let modelUsed = modelsToTry[0];
  let usedGoogleSearch = false;
  let webSources: { title: string; uri: string }[] = [];
  let lastError: unknown = null;

  for (const model of modelsToTry) {
    // 1. Próba z Google Search Grounding (bez responseMimeType/responseSchema, zgodnie z ograniczeniem Vertex AI)
    try {
      const groundedRes = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          temperature: 0.1,
          maxOutputTokens: 4096,
          ...(model === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } }
            : {}),
        },
      });
      const candidateParsed = extractJsonObject(groundedRes.text ?? '');
      if (candidateParsed) {
        parsed = candidateParsed;
        modelUsed = model;
        usedGoogleSearch = true;
        webSources = extractWebSources(groundedRes);
        break;
      }
    } catch (groundedErr) {
      lastError = groundedErr;
    }

    // 2. Fallback na ten sam model bez googleSearch, ze ścisłym JSON output
    try {
      const plainRes = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.1,
          maxOutputTokens: 4096,
          ...(model === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } }
            : {}),
        },
      });
      const candidateParsed = extractJsonObject(plainRes.text ?? '');
      if (candidateParsed) {
        parsed = candidateParsed;
        modelUsed = model;
        usedGoogleSearch = false;
        break;
      }
    } catch (plainErr) {
      lastError = plainErr;
    }
  }

  if (!parsed) {
    throw lastError instanceof Error
      ? lastError
      : new Error('Nie udało się skompilować kategorii modelem serii 4.');
  }

  const normalized = parseCompiledFramework(
    params.drawer,
    parsed,
    params.label.trim(),
    params.shortUserPrompt.trim()
  );

  return {
    id: buildUserCategoryId(params.label),
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    origin: 'USER',
    locked: false,
    label: params.label.trim().slice(0, 120),
    shortUserPrompt: params.shortUserPrompt.trim().slice(0, 600),
    drawer: params.drawer,
    ...(normalized.mappedSystemDocType
      ? { mappedSystemDocType: normalized.mappedSystemDocType }
      : {}),
    ...(normalized.mappedContextDocType
      ? { mappedContextDocType: normalized.mappedContextDocType }
      : {}),
    ...(normalized.mappedDossierTaxonomyKey
      ? { mappedDossierTaxonomyKey: normalized.mappedDossierTaxonomyKey }
      : {}),
    compiledByModel: modelUsed,
    usedGoogleSearch,
    ...(webSources.length > 0 ? { webSources } : {}),
    frameworkSpec: normalized.frameworkSpec,
    createdAtIso: new Date().toISOString(),
    ...(params.createdBy ? { createdBy: params.createdBy } : {}),
  };
}

const INGEST_GATEKEEPER_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    rawTitleFromDoc: { type: Type.STRING },
    primaryCategoryId: { type: Type.STRING },
    primaryConfidence: { type: Type.INTEGER },
    primaryRationalePl: { type: Type.STRING },
    hasSecondaryDrawerMatch: { type: Type.BOOLEAN },
    secondaryCategoryId: { type: Type.STRING },
    secondaryConfidence: { type: Type.INTEGER },
    secondaryRationalePl: { type: Type.STRING },
    proposedNewLabel: { type: Type.STRING },
    proposedNewDrawer: { type: Type.STRING },
    proposedNewShortPrompt: { type: Type.STRING },
    proposedSystemDocType: { type: Type.STRING },
  },
  required: [
    'rawTitleFromDoc',
    'primaryCategoryId',
    'primaryConfidence',
    'primaryRationalePl',
    'hasSecondaryDrawerMatch',
  ],
};

function categoryToAssignment(
  cat: GatekeeperCategoryRecord,
  confidence: number,
  rationalePl: string
): GatekeeperSecondaryAssignment {
  return {
    categoryId: cat.id,
    categoryLabel: cat.label,
    drawer: cat.drawer,
    ...(cat.mappedSystemDocType ? { mappedSystemDocType: cat.mappedSystemDocType } : {}),
    ...(cat.mappedContextDocType ? { mappedContextDocType: cat.mappedContextDocType } : {}),
    ...(cat.mappedDossierTaxonomyKey
      ? { mappedDossierTaxonomyKey: cat.mappedDossierTaxonomyKey }
      : {}),
    confidence: Math.max(0, Math.min(100, Math.round(confidence))),
    rationalePl: rationalePl.trim().slice(0, 500),
  };
}

export interface IngestGatekeeperResult {
  classification: DocumentGatekeeperClassification;
  needsHumanDecision: boolean;
  decisionPayload: GatekeeperDecisionRequiredPayload | null;
  modelUsed: string;
  durationMs: number;
}

/**
 * Shared Step 0 Gatekeeper (`gemini-3.5-flash`) running BEFORE Google Layout Parser and Standard OCR.
 * Works identically on PDFs, phone photos, handwritten scans, contracts, and email printouts.
 */
export async function runIngestGatekeeper(params: {
  imageBase64: string;
  mimeType: string;
  fileName?: string;
  categories: GatekeeperCategoryRecord[];
}): Promise<IngestGatekeeperResult> {
  const startMs = Date.now();
  const ai = createGeminiClient();
  const cleanBase64 = stripBase64Prefix(params.imageBase64);
  const catalogPrompt = buildGatekeeperCatalogPrompt(params.categories);
  const catById = new Map(params.categories.map((c) => [c.id, c]));

  const prompt = [
    'Jesteś Bramkarzem Wejściowym (Krok 0) w systemie budowlanym i księgowym PESAM (NIP PESAM: 8720004013).',
    'Obejrzyj cały załączony dokument (również ewentualne ręczne dopiski, pieczątki, paragrafy lub układ wiadomości mailowej) i przypisz go całościowo oraz kontekstowo do najlepszej kategorii z poniższego aktualnego katalogu.',
    'Zasady:',
    '1. Wybierz `primaryCategoryId` wyłącznie spośród identyfikatorów `ID` z katalogu poniżej.',
    '2. `rawTitleFromDoc`: przepisz rzeczywisty tytuł / nagłówek / temat widoczny na dokumencie.',
    '3. `primaryConfidence`: uczciwa pewność w skali 0–100. Jeśli dokument wyraźnie nie pasuje do żadnej kategorii lub jest nietypowy/hybrydowy, obniż pewność poniżej 80.',
    '4. `primaryRationalePl`: 1 zwięzłe zdanie po polsku wyjaśniające kontekst decyzji.',
    '5. `hasSecondaryDrawerMatch`: ustaw true WYŁĄCZNIE wtedy, gdy ten sam plik realnie zawiera lub pełni role z DWÓCH RÓŻNYCH SZUFLAD (np. dokument rozliczeniowy z Szuflady 1 połączony z protokołem z Szuflady 2 albo informacją cenową do Teczki Budowy z Szuflady 3). Nigdy nie łącz dwóch kategorii z Szuflady 1!',
    '6. Gdy `primaryConfidence < 80`, wypełnij propozycję nowej kategorii: `proposedNewLabel`, `proposedNewDrawer` (`DRAWER_1_SETTLEMENT_COST` | `DRAWER_2_CONTRACTS_PROTOCOLS` | `DRAWER_3_SITE_KNOWLEDGE`), `proposedNewShortPrompt`, `proposedSystemDocType`.',
    params.fileName ? `Nazwa pliku: ${params.fileName}` : '',
    '',
    '=== AKTUALNY KATALOG KATEGORII BRAMKARZA ===',
    catalogPrompt,
  ]
    .filter(Boolean)
    .join('\n');

  const models = [AI_MODELS.VISION_PRIMARY, AI_MODELS.VISION_FALLBACK];
  let parsed: Record<string, unknown> | null = null;
  let modelUsed = models[0];
  let lastError: unknown = null;

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: params.mimeType || 'image/jpeg',
                  data: cleanBase64,
                },
              },
              { text: prompt },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: INGEST_GATEKEEPER_SCHEMA,
          temperature: 0,
          maxOutputTokens: 1024,
        },
      });
      const candidate = extractJsonObject(response.text ?? '');
      if (!candidate) throw new Error('Bramkarz zwrócił pusty lub niepoprawny JSON.');
      parsed = candidate;
      modelUsed = model;
      break;
    } catch (err) {
      lastError = err;
    }
  }

  if (!parsed) {
    throw lastError instanceof Error
      ? lastError
      : new Error('Nie udało się uruchomić Bramkarza Wejściowego.');
  }

  const rawPrimaryId = String(parsed.primaryCategoryId || '').trim();
  const primaryCat =
    catById.get(rawPrimaryId) ??
    catById.get('sys_rezerwacja_towaru') ??
    params.categories[0];

  const primaryConfRaw = Number(parsed.primaryConfidence);
  const primaryConf = Number.isFinite(primaryConfRaw)
    ? Math.max(0, Math.min(100, Math.round(primaryConfRaw)))
    : 50;
  const rawTitleFromDoc =
    String(parsed.rawTitleFromDoc || '').trim() || params.fileName || primaryCat.label;
  const primaryRationalePl =
    String(parsed.primaryRationalePl || '').trim() ||
    `Rozpoznano na podstawie kontekstu jako ${primaryCat.label}.`;

  const primaryMatch = categoryToAssignment(primaryCat, primaryConf, primaryRationalePl);

  let secondaryCandidate: GatekeeperSecondaryAssignment | null = null;
  if (parsed.hasSecondaryDrawerMatch === true) {
    const rawSecId = String(parsed.secondaryCategoryId || '').trim();
    const secCat = catById.get(rawSecId);
    if (secCat) {
      const secConfRaw = Number(parsed.secondaryConfidence);
      const secConf = Number.isFinite(secConfRaw)
        ? Math.max(0, Math.min(100, Math.round(secConfRaw)))
        : 0;
      const secRationale =
        String(parsed.secondaryRationalePl || '').trim() ||
        `Dodatkowa rola dokumentu pasująca do ${secCat.label}.`;
      secondaryCandidate = categoryToAssignment(secCat, secConf, secRationale);
    }
  }

  const sanitized = sanitizeDualDrawerAssignment({
    primary: primaryMatch,
    secondary: secondaryCandidate,
    threshold: GATEKEEPER_CONFIDENCE_THRESHOLD,
  });

  const classification: DocumentGatekeeperClassification = {
    gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
    rawTitleFromDoc,
    categoryId: sanitized.primary.categoryId,
    categoryLabel: sanitized.primary.categoryLabel,
    drawer: sanitized.primary.drawer,
    ...(sanitized.primary.mappedSystemDocType
      ? { mappedSystemDocType: sanitized.primary.mappedSystemDocType }
      : {}),
    ...(sanitized.primary.mappedContextDocType
      ? { mappedContextDocType: sanitized.primary.mappedContextDocType }
      : {}),
    ...(sanitized.primary.mappedDossierTaxonomyKey
      ? { mappedDossierTaxonomyKey: sanitized.primary.mappedDossierTaxonomyKey }
      : {}),
    confidence: sanitized.primary.confidence,
    rationalePl: sanitized.primary.rationalePl,
    decidedBy: 'AI_AUTO',
    secondaryAssignment: sanitized.secondary,
  };

  let lowConfidenceProposal: GatekeeperLowConfidenceProposal | null = null;
  if (sanitized.primary.confidence < GATEKEEPER_CONFIDENCE_THRESHOLD) {
    const rawDrawer = String(parsed.proposedNewDrawer || '').trim() as GatekeeperDrawer;
    const proposedDrawer: GatekeeperDrawer = [
      'DRAWER_1_SETTLEMENT_COST',
      'DRAWER_2_CONTRACTS_PROTOCOLS',
      'DRAWER_3_SITE_KNOWLEDGE',
    ].includes(rawDrawer)
      ? rawDrawer
      : sanitized.primary.drawer;
    const rawSysType = String(parsed.proposedSystemDocType || '')
      .trim()
      .toUpperCase() as DocumentType;
    lowConfidenceProposal = {
      proposedLabel:
        String(parsed.proposedNewLabel || '').trim().slice(0, 100) ||
        rawTitleFromDoc.slice(0, 80),
      proposedDrawer,
      proposedShortPrompt:
        String(parsed.proposedNewShortPrompt || '').trim().slice(0, 300) ||
        primaryRationalePl,
      ...(VALID_SYSTEM_DOC_TYPES.includes(rawSysType)
        ? { proposedSystemDocType: rawSysType }
        : {}),
    };
  }

  const decisionPayload: GatekeeperDecisionRequiredPayload | null = sanitized.needsHumanDecision
    ? {
        rawTitleFromDoc,
        primaryMatch: sanitized.primary,
        secondaryMatch: sanitized.secondary,
        lowConfidenceProposal,
        reason: sanitized.decisionReason,
        categoriesSnapshot: params.categories,
      }
    : null;

  return {
    classification,
    needsHumanDecision: sanitized.needsHumanDecision,
    decisionPayload,
    modelUsed,
    durationMs: Math.max(1, Date.now() - startMs),
  };
}

/**
 * Extracts structured Drawer 3 knowledge (`ksiegujJakoKoszt: false`) into `site_dossiers`
 * and appends an audit block to the SHA-256 site knowledge ledger.
 */
export async function runSiteKnowledgeExtractor(params: {
  imageBase64: string;
  mimeType: string;
  fileName?: string;
  category: GatekeeperCategoryRecord;
  classification: DocumentGatekeeperClassification;
  constructionSites: ConstructionSite[];
  preselectedSite?: ConstructionSite | null;
  actorName?: string;
}): Promise<{
  siteName: string;
  taxonomyKey: string;
  entry: SiteDossierCustomEntry;
  modelUsed: string;
}> {
  const ai = createGeminiClient();
  const cleanBase64 = stripBase64Prefix(params.imageBase64);
  const fw = params.category.frameworkSpec as GatekeeperDrawer3Framework;
  const targetFields = Array.isArray(fw?.targetJsonFieldsSpec) ? fw.targetJsonFieldsSpec : [];
  const taxonomyKey = params.category.mappedDossierTaxonomyKey || fw?.recommendedTaxonomyKey || 'site_knowledge';

  const fieldSchemaProps: Record<string, { type: Type; description?: string }> = {};
  for (const f of targetFields) {
    fieldSchemaProps[f.key] = {
      type: Type.STRING,
      description: `${f.labelPl}: ${f.extractionGoalPl}`,
    };
  }

  const siteListStr = params.constructionSites
    .map((s) => `- ${s.name}${s.addressHint ? ` (${s.addressHint})` : ''}`)
    .join('\n');

  const prompt = [
    `Jesteś ekstraktorem wiedzy budowy (Szuflada 3, ksiegujJakoKoszt: false) dla kategorii "${params.category.label}".`,
    `Cel analityczny: ${fw?.analyticalGoalForSiteDossierPl || params.category.shortUserPrompt}`,
    'Odczytaj wszystkie istotne fakty z załączonego dokumentu / zrzutu korespondencji (również odręczne dopiski).',
    siteListStr
      ? `Dostępne budowy w systemie PESAM:\n${siteListStr}\nJeśli w treści dokumentu pojawia się wskazanie konkretnej budowy, podaj jej nazwę w \`detectedSiteName\`.`
      : '',
    'Wypełnij obiekt `extractedFields` ściśle według opisanych celów pól JSON.',
  ]
    .filter(Boolean)
    .join('\n\n');

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      detectedSiteName: { type: Type.STRING },
      title: { type: Type.STRING },
      summaryPl: { type: Type.STRING },
      eventDate: { type: Type.STRING },
      representativeValueNumber: { type: Type.NUMBER },
      ...(Object.keys(fieldSchemaProps).length > 0
        ? {
            extractedFields: {
              type: Type.OBJECT,
              properties: fieldSchemaProps,
            },
          }
        : {}),
    },
    required: ['title', 'summaryPl'],
  };

  const response = await ai.models.generateContent({
    model: AI_MODELS.VISION_PRIMARY,
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType || 'image/jpeg',
              data: cleanBase64,
            },
          },
          { text: prompt },
        ],
      },
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema,
      temperature: 0,
      maxOutputTokens: 4096,
    },
  });

  const parsed = extractJsonObject(response.text ?? '') ?? {};
  const detectedRaw = String(parsed.detectedSiteName || '').trim();
  let resolvedSiteName = params.preselectedSite?.name || '';
  if (!resolvedSiteName && detectedRaw) {
    const detNorm = normalizePolishKey(detectedRaw);
    const matched = params.constructionSites.find((s) => {
      const sn = normalizePolishKey(s.name);
      return sn && (sn === detNorm || sn.includes(detNorm) || detNorm.includes(sn));
    });
    resolvedSiteName = matched?.name || detectedRaw;
  }
  if (!resolvedSiteName) {
    resolvedSiteName = params.constructionSites[0]?.name || 'Ogólna / Biuro';
  }

  const title =
    String(parsed.title || '').trim() ||
    params.classification.rawTitleFromDoc ||
    params.category.label;
  const summaryPl =
    String(parsed.summaryPl || '').trim() || params.classification.rationalePl;
  const eventDate = /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.eventDate || '').trim())
    ? String(parsed.eventDate).trim()
    : new Date().toISOString().slice(0, 10);
  const valNum =
    typeof parsed.representativeValueNumber === 'number' &&
    Number.isFinite(parsed.representativeValueNumber)
      ? parsed.representativeValueNumber
      : null;

  const rawExtracted =
    parsed.extractedFields && typeof parsed.extractedFields === 'object'
      ? (parsed.extractedFields as Record<string, unknown>)
      : {};
  const extractedFields: Record<string, string | number | null> = {};
  for (const [k, v] of Object.entries(rawExtracted)) {
    if (typeof v === 'string' && v.trim()) extractedFields[k] = v.trim();
    else if (typeof v === 'number' && Number.isFinite(v)) extractedFields[k] = v;
  }

  const entryInput: Omit<SiteDossierCustomEntry, 'id' | 'createdAtIso'> = {
    source: 'AI_REPORT',
    title,
    summary: summaryPl,
    monthKey: eventDate.slice(0, 7),
    evidenceDocs: [params.fileName || params.classification.rawTitleFromDoc],
    valueNumber: valNum,
    createdBy: params.actorName || 'Bramkarz AI',
    klasyfikacjaBramkarza: params.classification,
    ...(Object.keys(extractedFields).length > 0 ? { extractedFields } : {}),
  };

  const refreshed = await refreshSiteDossierInFirestore(resolvedSiteName, {
    customEntry: {
      sectionKeyOrLabel: taxonomyKey,
      sectionDescription: fw?.analyticalGoalForSiteDossierPl || params.category.shortUserPrompt,
      allowCreateNewSection: true,
      entry: entryInput,
    },
  });

  const savedSectionKey = refreshed.resolvedCustomKey || taxonomyKey;
  const savedSection = refreshed.dossier.sekcjeDodatkowe?.[savedSectionKey];
  const savedEntry: SiteDossierCustomEntry = savedSection?.entries?.[0] ?? {
    id: `entry_${Date.now().toString(36)}`,
    createdAtIso: new Date().toISOString(),
    ...entryInput,
  };

  await appendSiteKnowledgeBlockInFirestore(resolvedSiteName, {
    timestampIso: new Date().toISOString(),
    monthKey: eventDate.slice(0, 7),
    eventType: 'CUSTOM_ENTRY_ADDED',
    actor: params.actorName || 'Bramkarz AI',
    summaryPl: `[${params.category.label}] ${title}: ${summaryPl.slice(0, 200)}`,
    refs: {
      taxonomyKey: savedSectionKey,
    },
    payload: {
      drawer: 'DRAWER_3_SITE_KNOWLEDGE',
      ksiegujJakoKoszt: false,
      categoryLabel: params.category.label,
      extractedFields,
    },
  }).catch(() => {});

  return {
    siteName: resolvedSiteName,
    taxonomyKey: savedSectionKey,
    entry: savedEntry,
    modelUsed: AI_MODELS.VISION_PRIMARY,
  };
}

/**
 * Sends a non-blocking OS Messenger alert to Biuro/Admin users when a mobile upload
 * falls below the Gatekeeper confidence threshold (`< 80%`).
 */
export async function notifyBiuroLowConfidenceViaMessenger(params: {
  senderUid: string;
  senderName: string;
  senderRole: string;
  documentId?: string;
  fileName: string;
  rawTitleFromDoc: string;
  primaryLabel: string;
  confidence: number;
  proposedDrawer: GatekeeperDrawer;
  siteName?: string;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const usersSnap = await adminDb.collection('users').limit(60).get().catch(() => null);
  const recipients: Array<{ uid: string; name: string; role: string }> = [];

  if (usersSnap) {
    for (const d of usersSnap.docs) {
      const u = d.data() as Record<string, unknown>;
      const roleStr = String(u.role || '').toLowerCase();
      const osRoles = Array.isArray(u.osRoles)
        ? u.osRoles.map((r) => String(r).toUpperCase())
        : [];
      const isOffice =
        ['admin', 'biuro', 'szef', 'dyrektor', 'ksiegowosc'].includes(roleStr) ||
        osRoles.some((r) => ['SZEF', 'DYREKTOR', 'BIURO', 'KSIEGOWA', 'ADMIN'].includes(r));
      if (!isOffice) continue;
      if (d.id === params.senderUid) continue;
      recipients.push({
        uid: d.id,
        name: String(u.displayName || u.name || u.email || 'Biuro').trim(),
        role: roleStr.toUpperCase() || 'BIURO',
      });
    }
  }

  const finalRecipients =
    recipients.length > 0
      ? recipients.slice(0, 5)
      : [{ uid: params.senderUid, name: params.senderName, role: params.senderRole }];

  const batch = adminDb.batch();
  for (const rec of finalRecipients) {
    const msgId = `msg_gk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const threadId = [params.senderUid, rec.uid].sort((a, b) => a.localeCompare(b)).join('__');
    batch.set(adminDb.collection('os_messenger_messages').doc(msgId), {
      id: msgId,
      threadId,
      senderUid: params.senderUid,
      senderName: params.senderName,
      senderRole: params.senderRole,
      recipientUid: rec.uid,
      recipientName: rec.name,
      recipientRole: rec.role,
      kind: 'SYSTEM_ACTION',
      category: 'GENERAL_NOTE',
      text: `⚠️ Bramkarz Wejściowy: niska pewność (${params.confidence}%) dla dokumentu „${params.rawTitleFromDoc}” (plik: ${params.fileName}). Najbliższa kategoria: ${params.primaryLabel} (${drawerLabelPl(params.proposedDrawer)}). Sprawdź w Biurze i zatwierdź lub dopisz nową kategorię.`,
      context: {
        ...(params.documentId ? { documentId: params.documentId } : {}),
        documentNumber: params.rawTitleFromDoc.slice(0, 100),
        ...(params.siteName ? { siteName: params.siteName } : {}),
      },
      readAtIso: null,
      createdAtIso: nowIso,
    });
  }
  await batch.commit();
}
