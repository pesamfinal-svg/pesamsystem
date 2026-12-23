// src/app/api/fintable/os/director-macro-assistant/route.ts
//
// Asystent AI do tworzenia i edycji bezpiecznych receptur makr (JSON, nie surowy JS).
// Odpowiedź modelu Gemini jest walidowana przez Zod v4 (MacroAssistantResponseSchema).

import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { jsonrepair } from 'jsonrepair';
import { getVertexAiClient, AI_MODELS } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { describeAvailableDirectorFields } from '@/lib/fintable/directorMacroEngine';
import { MacroAssistantResponseSchema } from '@/lib/fintable/directorMacroSchema';
import { ALLOWED_EXPRESSION_FUNCTIONS } from '@/lib/fintable/safeExpressionEvaluator';
import type {
  DirectorCustomColumnDef,
  DirectorMacroRecord,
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

function parseJsonLoose(raw: string): unknown {
  const stripped = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(stripped);
  } catch {
    return JSON.parse(jsonrepair(stripped));
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      prompt?: string;
      currentMacro?: Partial<DirectorMacroRecord> | null;
      customColumns?: DirectorCustomColumnDef[];
      sampleRows?: Array<Record<string, unknown>>;
    };

    const prompt = String(body.prompt || '').trim();
    if (!prompt) {
      return NextResponse.json(
        { success: false, error: 'Opisz po polsku, co ma robić makro.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const customColumns = Array.isArray(body.customColumns) ? body.customColumns : [];
    const sampleRows = Array.isArray(body.sampleRows) ? body.sampleRows.slice(0, 5) : [];
    const fieldsDoc = describeAvailableDirectorFields(customColumns);

    const systemInstruction = `Jesteś Asystentem Makr Arkusza Dyrekcji w systemie PESAM.
NIE generujesz kodu JavaScript. Zwracasz WYŁĄCZNIE poprawny obiekt JSON zgodny ze schematem:
{
  "macroName": "krótka nazwa zakładki (np. Różnice > 500 zł)",
  "description": "krótki opis",
  "explanationPl": "wyjaśnienie po polsku, jakie kroki wykona makro",
  "unsupportedPl": "opcjonalnie: jeśli czegoś z polecenia NIE da się zrobić tym silnikiem makr, napisz wprost co i dlaczego",
  "steps": [ ...tablica kroków DirectorMacroStep... ],
  "suggestedNewColumns": [ ...opcjonalnie nowe kolumny użytkownika, jeśli użytkownik chce coś oznaczać ręcznie... ]
}

ZASADA SZCZEROŚCI (ZERO ŚCIEMY):
Jeśli użytkownik prosi o funkcję wykraczającą poza poniższe 6 typów kroków (np. wysyłanie maili, zapis do bazy danych, modyfikacja faktury, pobieranie danych z zewnątrz, porównywanie innych wierszy między sobą), NIE udawaj, że to zrobiłeś! Opisz szczerze w "unsupportedPl", czego dokładnie nie da się wykonać i dlaczego, a w "steps" umieść wyłącznie to, co faktycznie działa (albo pustą tablicę []).

Dostępne pola wiersza:
${fieldsDoc}

Dozwolone typy kroków w "steps":
1. filter:
   { "id": "f1", "type": "filter", "label": "...", "field": "fvNet", "operator": "eq|neq|gt|gte|lt|lte|contains|not_contains|is_empty|is_not_empty|in", "value": 500 }
2. computed_column:
   { "id": "c1", "type": "computed_column", "columnKey": "bez_spacji", "label": "Etykieta", "format": "currency|number|percent|text|boolean", "expression": "ROUND(fvNet * 0.95, 2)" }
   Dozwolone operatory w expression: + - * / ( ) > >= < <= == != AND OR NOT.
   Dozwolone funkcje w expression: ${ALLOWED_EXPRESSION_FUNCTIONS.join(', ')}.
   Dla własnych kolumn używaj prefiksu custom_<key> (np. custom_refaktura).
3. group_by:
   { "id": "g1", "type": "group_by", "groupFields": ["supplierName"], "aggregations": [{ "field": "fvNet", "op": "sum|avg|min|max|count", "as": "suma_fv", "label": "Suma FV", "format": "currency" }] }
4. sort:
   { "id": "s1", "type": "sort", "field": "diff", "direction": "asc|desc" }
5. highlight:
   { "id": "h1", "type": "highlight", "label": "...", "field": "diff", "operator": "gt|gte|lt|lte|eq|contains", "value": 500, "color": "amber|rose|emerald|indigo" }
6. select_columns:
   { "id": "sc1", "type": "select_columns", "visibleColumns": ["productName", "fvNet", "wzNet", "diff"] }

Jeśli użytkownik mówi, że chce ręcznie dopisywać/oznaczać nową informację (np. "Etap robót", "Refaktura na inwestora"), dodaj propozycję w "suggestedNewColumns":
[{ "key": "snake_case", "label": "Nazwa", "type": "text|number|currency|select|boolean|date", "options": ["..."], "syncToSiteDossier": true, "reasonPl": "..." }]

Jeśli przekazano "currentMacro", zmodyfikuj istniejącą recepturę zgodnie z poleceniem użytkownika (zachowuj niezmienione kroki).`;

    const userContent = JSON.stringify(
      {
        polecenieUzytkownika: prompt,
        currentMacro: body.currentMacro ?? null,
        przykladoweWiersze: sampleRows,
      },
      null,
      2
    );

    const ai = createGeminiClient();
    const modelName = AI_MODELS.VISION_PRIMARY || 'gemini-2.5-flash';

    const generate = async (extraFeedback?: string) => {
      const resp = await ai.models.generateContent({
        model: modelName,
        contents: extraFeedback ? `${userContent}\n\nPOPRAW POPRZEDNI BŁĄD WALIDACJI:\n${extraFeedback}` : userContent,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          temperature: 0.15,
        },
      });
      return resp.text || '';
    };

    let rawText = await generate();
    let parsedObj = parseJsonLoose(rawText);
    let validation = MacroAssistantResponseSchema.safeParse(parsedObj);

    if (!validation.success) {
      const errMsg = validation.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      rawText = await generate(errMsg);
      parsedObj = parseJsonLoose(rawText);
      validation = MacroAssistantResponseSchema.safeParse(parsedObj);
    }

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: `Asystent AI wygenerował nieprawidłową recepturę (${validation.error.issues[0]?.message || 'błąd schematu'}). Spróbuj doprecyzować polecenie.`,
        },
        { status: 422, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, proposal: validation.data, modelUsed: modelName },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/director-macro-assistant POST] Error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd połączenia z Asystentem Makr AI.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
