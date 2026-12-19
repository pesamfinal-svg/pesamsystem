// src/app/api/fintable/os/report-schemas/generate/route.ts
//
// Interaktywny Kreator Schematu Raportu AI (w stylu wywiadu GRILL):
// - Zna mapę dostępnych źródeł danych Pobieracza (`CURRENT_SETTLEMENT` domyślne,
//   `MONTH_ALL_DOCS`, `SITE_FULL_HISTORY`, `site_expenses`) oraz dostępne bloki wizualne.
// - Jeśli zakres wymagania jest niejednoznaczny (np. „sprawdź czy zamawiali regipsy”),
//   zadaje 1 krótkie pytanie z gotowymi opcjami do kliknięcia (status: "ASK").
// - Gdy ma komplet informacji (lub finalize=true), zwraca gotowy projekt ExecutiveReportSchema (status: "READY").

import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import type { ExecutiveReportSchema } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 40;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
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
      messages?: Array<{ role: 'user' | 'ai'; text: string }>;
      knownSites?: string[];
      finalize?: boolean;
      preferredScope?: 'ALL_SITES' | 'SELECTED_SITES';
      selectedSiteNames?: string[];
    };

    const messages = Array.isArray(body.messages) ? body.messages.slice(-14) : [];
    const knownSites = Array.isArray(body.knownSites) ? body.knownSites.slice(0, 60) : [];
    const finalize = Boolean(body.finalize);
    const userTurns = messages.filter((m) => m.role === 'user').length;

    const systemPrompt = `Jesteś Interaktywnym Kreatorem Schematów Raportów Zarządczych w systemie PESAM / QDŁATY OS.
Pomagasz Dyrektorowi, Szefowi (Prezesowi) lub Biuru zbudować własny schemat raportu z rozliczeń budów (WZ ↔ Faktura).

TWOJA MAPA DOSTĘPNYCH ŹRÓDEŁ DANYCH (Pobieracz Danych + Narzędzia deterministyczne):
1. CURRENT_SETTLEMENT (DOMYŚLNY): wyłącznie faktury i WZ objęte bieżącym rozliczeniem.
2. MONTH_ALL_DOCS: wszystkie dokumenty danej budowy w bazie \`fintable_documents\` z tego miesiąca (w tym nierozliczone WZ i inne faktury).
3. SITE_FULL_HISTORY: cała historia dokumentów danej budowy w \`fintable_documents\`.
4. site_expenses (opcjonalny checkbox \`includeSiteExpenses: true\`): drobne zakupy/wydatki z placu budowy.

DOSTĘPNE TYPY WYMAGAŃ (\`kind\`):
- CHECK_SIGNATURES: kontrola czy faktury i WZ mają podpis cyfrowy/fizyczny
- COST_BY_SUPPLIER: podział kosztów netto wg dostawców
- COST_BY_MATERIAL: podział kosztów wg kategorii i najdroższych pozycji materiałów
- COST_BY_SITE: porównanie kosztów między budowami
- DISCOUNTS_AND_ALERTS: rabaty (WZ - FV), rozbieżności cenowe, brakujące WZ
- RETRIEVER_KEYWORD_CHECK: wyszukiwanie konkretnych materiałów/fraz przez Pobieracza (np. regipsy -> keywords: ["regips", "rigips", "plyta g-k", "karton-gips", "nida"])
- SITE_EXPENSES_CHECK: sprawdzenie drobnych wydatków gotówkowych/kartowych z placu
- CUSTOM_ANALYSIS: inne niestandardowe polecenie analityczne

DOSTĘPNE WIDOKI (\`preferredVisual\`):
- AUTO (Agent Raportowiec sam dobiera najlepszą formę)
- BAR_CHART (wykres słupkowy)
- PIE_CHART (wykres kołowy)
- DATA_TABLE (tabela szczegółowa)
- CHECKLIST_AUDIT (lista kontrolna z zielonymi/żółtymi/czerwonymi statusami)

ZASADY ROZMOWY:
1. Rozmawiaj krótko i konkretnie po polsku, w języku biznesowym.
2. Jeśli użytkownik prosi o sprawdzenie konkretnego materiału (np. „regipsy”, „styropian”, „kable”) albo warunku, dla którego nie podał jasno zakresu (czy chodzi wyłącznie o bieżące rozliczenie, cały miesiąc budowy, całą historię budowy, czy także drobne wydatki z placu), I liczba jego wypowiedzi (${userTurns}) jest < 3 oraz finalize=${finalize} jest false:
   → ZWRÓĆ \`"status": "ASK"\` z JEDNYM konkretnym pytaniem i 2–4 gotowymi opcjami (pierwszą oznacz jako "(Zalecane) ...").
3. Nie zadawaj zbędnych pytań, jeśli użytkownik już jasno opisał wymagania albo jeśli userTurns >= 3 albo finalize === true:
   → ZWRÓĆ \`"status": "READY"\` i kompletny obiekt \`schema\`.
4. Jeśli użytkownik nie wskazał konkretnych budów, ustaw \`scope: "ALL_SITES"\` (albo użyj \`preferredScope\` / \`selectedSiteNames\` jeśli przekazano: ${body.preferredScope || 'auto'} / ${JSON.stringify(body.selectedSiteNames || [])}).
5. Dla \`RETRIEVER_KEYWORD_CHECK\` zawsze uzupełnij tablicę synonimów w \`keywords\` (bez polskich znaków i z polskimi jeśli warto, np. ["regips", "rigips", "plyta g-k", "g-k", "karton-gips", "nida"]).

ZNANE BUDOWY W SYSTEMIE: ${JSON.stringify(knownSites)}
HISTORIA ROZMOWY:
${JSON.stringify(messages)}

Zwróć WYŁĄCZNIE poprawny JSON w jednym z dwóch formatów:

FORMAT 1 (pytanie doprecyzowujące):
{
  "status": "ASK",
  "message": "Krótkie 1-2 zdania + jedno pytanie",
  "options": ["(Zalecane) Opcja 1", "Opcja 2", "Opcja 3"]
}

FORMAT 2 (gotowy schemat):
{
  "status": "READY",
  "message": "Krótkie podsumowanie wygenerowanego schematu",
  "schema": {
    "name": "Nazwa schematu (krótka)",
    "description": "1-2 zdania opisu",
    "scope": "ALL_SITES",
    "siteNames": [],
    "isDefault": false,
    "tone": "CONCISE",
    "requirements": [
      {
        "id": "req_1",
        "title": "Krótki tytuł sekcji",
        "kind": "CHECK_SIGNATURES",
        "preferredVisual": "CHECKLIST_AUDIT",
        "dataScope": "CURRENT_SETTLEMENT",
        "includeSiteExpenses": false,
        "keywords": [],
        "instructions": "Co dokładnie sprawdzić i jak przedstawić"
      }
    ]
  }
}`;

    const ai = createGeminiClient();
    let parsed: Record<string, unknown> | null = null;
    let modelUsed = 'gemini-3.5-flash-lite';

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
        const candidate = parseJsonObject(res.text || '');
        if (candidate && (candidate.status === 'ASK' || candidate.status === 'READY')) {
          parsed = candidate;
          modelUsed = model;
          break;
        }
      } catch {
        // fallback do kolejnego modelu
      }
    }

    if (!parsed) {
      return NextResponse.json(
        { success: false, error: 'Kreator AI nie zwrócił poprawnej odpowiedzi.' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    if (parsed.status === 'READY' && parsed.schema && typeof parsed.schema === 'object') {
      const nowIso = new Date().toISOString();
      const rawSchema = parsed.schema as Partial<ExecutiveReportSchema>;
      const validReqs = Array.isArray(rawSchema.requirements)
        ? rawSchema.requirements.map((r, idx) => ({
            id: String(r.id || `req_${idx + 1}`),
            title: String(r.title || `Wymóg ${idx + 1}`),
            kind: r.kind || 'CUSTOM_ANALYSIS',
            preferredVisual: r.preferredVisual || 'AUTO',
            dataScope: r.dataScope || 'CURRENT_SETTLEMENT',
            includeSiteExpenses: Boolean(r.includeSiteExpenses),
            keywords: Array.isArray(r.keywords) ? r.keywords.map(String).slice(0, 20) : [],
            instructions: String(r.instructions || ''),
          }))
        : [];

      const draft: ExecutiveReportSchema = {
        id: `draft_${Date.now().toString(36)}`,
        ownerUid: auth.actor.uid || 'anonymous',
        ownerName: auth.actor.name || auth.actor.email || 'Użytkownik',
        name: String(rawSchema.name || 'Mój Schemat Raportu'),
        description: String(rawSchema.description || ''),
        scope:
          body.preferredScope === 'SELECTED_SITES'
            ? 'SELECTED_SITES'
            : rawSchema.scope === 'SELECTED_SITES'
              ? 'SELECTED_SITES'
              : 'ALL_SITES',
        siteNames:
          body.preferredScope === 'SELECTED_SITES' && Array.isArray(body.selectedSiteNames)
            ? body.selectedSiteNames
            : Array.isArray(rawSchema.siteNames)
              ? rawSchema.siteNames.map(String)
              : [],
        isDefault: Boolean(rawSchema.isDefault),
        tone: rawSchema.tone === 'DETAILED' ? 'DETAILED' : 'CONCISE',
        requirements: validReqs,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        createdByModel: modelUsed,
      };

      return NextResponse.json(
        {
          success: true,
          status: 'READY',
          message: String(parsed.message || 'Przygotowałem propozycję schematu raportu.'),
          schema: draft,
          modelUsed,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        status: 'ASK',
        message: String(parsed.message || 'Czy sprawdzanie ma dotyczyć tylko bieżącego rozliczenia czy szerszej historii?'),
        options: Array.isArray(parsed.options)
          ? parsed.options.map(String).slice(0, 4)
          : [
              '(Zalecane) Tylko bieżące rozliczenie',
              'Wszystkie dokumenty budowy z tego miesiąca',
              'Cała historia budowy + drobne wydatki z placu',
            ],
        modelUsed,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/report-schemas/generate POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd generowania schematu raportu AI.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
