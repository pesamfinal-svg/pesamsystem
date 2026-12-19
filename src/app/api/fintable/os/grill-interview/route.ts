import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  getModuleCodeBlueprint,
  SYSTEM_SHARED_DATA_MODEL,
} from '@/lib/fintable/osModuleCodeMap';
import type { OsDesktopWidgetKind } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 35;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
}

function parseJsonResponse(raw: string): Record<string, unknown> | null {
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

export interface GrillSpecDraft {
  title: string;
  summary: string;
  userProblem: string;
  proposedSolution: string;
  targetFiles: string[];
  dataFieldsUsed: string[];
  requiresDeploy: boolean;
  acceptanceCriteria: string[];
  developerPrompt: string;
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      widgetKind?: OsDesktopWidgetKind;
      widgetTitle?: string;
      userName?: string;
      userRole?: string;
      messages?: Array<{ role: 'user' | 'ai'; text: string }>;
      finalize?: boolean;
    };

    const widgetKind = body.widgetKind ?? 'APP_DATABASE';
    const widgetTitle = String(body.widgetTitle || widgetKind);
    const userName = String(body.userName || auth.actor.name || 'Użytkownik');
    const userRole = String(body.userRole || 'BIURO');
    const messages = Array.isArray(body.messages) ? body.messages.slice(-16) : [];
    const finalize = Boolean(body.finalize);

    const blueprint = getModuleCodeBlueprint(widgetKind, widgetTitle);
    const userTurns = messages.filter((m) => m.role === 'user').length;

    const systemPrompt = `Jesteś Agentem Wywiadu "GRILL" wbudowanym w system PESAM / QDŁATY OS.
Rozmawiasz z użytkownikiem biura/budowy (${userName}, rola: ${userRole}), który kliknął przycisk "Dostosuj" na karcie modułu: "${blueprint.moduleName}" (${blueprint.kind}).

TWOJA WIEDZA O KODZIE TEGO MODUŁU:
- Pliki źródłowe: ${blueprint.files.join(', ')}
- Kolekcje Firestore: ${blueprint.firestoreCollections.join(', ')}
- Aktualne możliwości: ${blueprint.currentCapabilities}
${SYSTEM_SHARED_DATA_MODEL}

ZASADY WYWIADU (GRILL):
1. Zadawaj JEDNO krótkie, konkretne pytanie naraz po polsku, w zrozumiałym języku biznesowym (nie zasypuj użytkownika żargonem programistycznym).
2. Zawsze podaj 2–4 gotowe opcje odpowiedzi ("options") — pierwszą oznacz jako "(Zalecane) ...", żeby użytkownik mógł szybko kliknąć lub dopisać własną odpowiedź.
3. Wykorzystuj swoją wiedzę o kodzie i modelu danych: jeśli dane, o które prosi użytkownik, JUŻ SĄ w bazie (np. termin, seria WZP, brak, podpis, rabat, budowa), dopytaj tylko jak i gdzie mają się wyświetlać; jeśli ich nie ma, dopytaj skąd mają pochodzić.
4. Po 2–4 konkretnych odpowiedziach użytkownika (lub natychmiast jeśli finalize=true), ustaw "status": "READY_TO_SAVE" i wygeneruj kompletną specyfikację zadania ("spec") dla programisty/Antigravity (z realnymi ścieżkami plików, wykorzystywanymi polami JSON, kryteriami akceptacji, flagą requiresDeploy oraz gotowym promptem do wklejenia "developerPrompt").

AKTUALNY STAN ROZMOWY (liczba odpowiedzi użytkownika: ${userTurns}, wymuszenie podsumowania finalize=${finalize}):
${JSON.stringify(messages)}

Zwróć WYŁĄCZNIE poprawny JSON w jednym z dwóch formatów:

GDY POTRZEBUJESZ DOPYTAĆ (i finalize === false):
{
  "status": "ASK",
  "message": "Krótkie 1-2 zdania komentarza + JEDNO konkretne pytanie",
  "options": ["(Zalecane) Opcja 1", "Opcja 2", "Opcja 3"]
}

GDY MASZ KOMPLET WYMAGAŃ (lub finalize === true):
{
  "status": "READY_TO_SAVE",
  "message": "Świetnie, mam już komplet informacji! Sprawdź poniższe podsumowanie i kliknij Zapisz zadanie dla programisty.",
  "spec": {
    "title": "Krótki tytuł zadania (max 80 znaków)",
    "summary": "2-3 zdania podsumowania biznesowego",
    "userProblem": "Co dzisiaj przeszkadza lub czego brakuje użytkownikowi",
    "proposedSolution": "Konkretny opis zmiany w interfejsie i danych",
    "targetFiles": ["src/..."],
    "dataFieldsUsed": ["pole1", "pole2"],
    "requiresDeploy": true,
    "acceptanceCriteria": ["Kryterium 1", "Kryterium 2"],
    "developerPrompt": "Kompletny, gotowy do wklejenia prompt wdrożeniowy dla Antigravity z dokładnym opisem co zmienić w jakich plikach bez psucia istniejących silników OCR/Math."
  }
}`;

    const ai = createGeminiClient();
    let parsed: Record<string, unknown> | null = null;

    for (const model of ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-3.5-flash']) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: systemPrompt,
          config: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        });
        const candidate = parseJsonResponse(res.text || '');
        if (candidate && (candidate.status === 'ASK' || candidate.status === 'READY_TO_SAVE')) {
          parsed = candidate;
          break;
        }
      } catch {
        // fallback do kolejnego modelu
      }
    }

    if (!parsed) {
      return NextResponse.json(
        { success: false, error: 'Agent wywiadu nie zwrócił poprawnej odpowiedzi.' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        status: parsed.status,
        message: String(parsed.message || ''),
        options: Array.isArray(parsed.options) ? parsed.options.map(String).slice(0, 4) : [],
        spec: parsed.spec ?? null,
        blueprint: {
          moduleName: blueprint.moduleName,
          files: blueprint.files,
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/grill-interview POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd działania Agenta Wywiadu Grill.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
