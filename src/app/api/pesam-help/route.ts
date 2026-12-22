import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import {
  buildFallbackHelpResponse,
  PESAM_HELP_SYSTEM_MANUAL,
  type HelpAssistantResponse,
  type HelpBiuroAction,
  type HelpNavigationAction,
  type HelpVisualId,
} from '@/lib/help/pesamHelpManual';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
  location: 'global',
});

const VALID_VISUAL_IDS: ReadonlySet<HelpVisualId> = new Set([
  'ocr-upload-site',
  'lupa-template',
  'metadane-wzorzec',
  'budowy-aliasy',
  'obieg-podpisy',
  'nawigacja-pesam',
]);

function sanitizeHelpResponse(
  raw: unknown,
  question: string
): HelpAssistantResponse {
  if (!raw || typeof raw !== 'object') {
    return buildFallbackHelpResponse(question);
  }
  const obj = raw as Record<string, unknown>;
  const answer =
    typeof obj.answer === 'string' && obj.answer.trim()
      ? obj.answer.trim()
      : buildFallbackHelpResponse(question).answer;

  const steps = Array.isArray(obj.steps)
    ? obj.steps
        .map((s) => {
          if (!s || typeof s !== 'object') return null;
          const st = s as Record<string, unknown>;
          const title = typeof st.title === 'string' ? st.title.trim() : '';
          const detail = typeof st.detail === 'string' ? st.detail.trim() : '';
          if (!title || !detail) return null;
          return { title, detail };
        })
        .filter((x): x is { title: string; detail: string } => x !== null)
        .slice(0, 6)
    : [];

  const visualId: HelpVisualId | null =
    typeof obj.visualId === 'string' &&
    VALID_VISUAL_IDS.has(obj.visualId as HelpVisualId)
      ? (obj.visualId as HelpVisualId)
      : null;

  const actions: HelpNavigationAction[] = Array.isArray(obj.actions)
    ? obj.actions
        .map((a): HelpNavigationAction | null => {
          if (!a || typeof a !== 'object') return null;
          const ac = a as Record<string, unknown>;
          const label = typeof ac.label === 'string' ? ac.label.trim() : '';
          const route = typeof ac.route === 'string' ? ac.route.trim() : '';
          if (!label || !route.startsWith('/')) return null;
          const ba =
            ac.biuroAction && typeof ac.biuroAction === 'object'
              ? (ac.biuroAction as Record<string, unknown>)
              : null;
          let biuroAction: HelpBiuroAction | undefined;
          if (ba) {
            biuroAction = {};
            if (ba.workspace === 'os' || ba.workspace === 'upload' || ba.workspace === 'sites') {
              biuroAction.workspace = ba.workspace;
            }
            if (
              ba.fiszka === 'items' ||
              ba.fiszka === 'math' ||
              ba.fiszka === 'parties' ||
              ba.fiszka === 'magnifier' ||
              ba.fiszka === 'trace'
            ) {
              biuroAction.fiszka = ba.fiszka;
            }
            if (typeof ba.closeModals === 'boolean') {
              biuroAction.closeModals = ba.closeModals;
            }
          }
          return { label, route, ...(biuroAction ? { biuroAction } : {}) };
        })
        .filter((x): x is HelpNavigationAction => x !== null)
        .slice(0, 3)
    : [];

  return {
    answer,
    steps: steps.length > 0 ? steps : buildFallbackHelpResponse(question).steps,
    visualId: visualId ?? buildFallbackHelpResponse(question).visualId,
    actions: actions.length > 0 ? actions : buildFallbackHelpResponse(question).actions,
  };
}

export async function POST(req: Request) {
  let question = '';
  try {
    const body = (await req.json()) as {
      question?: string;
      currentPath?: string;
      history?: { role: 'user' | 'assistant'; text: string }[];
    };
    question = String(body.question ?? '').trim();
    if (!question) {
      return NextResponse.json(buildFallbackHelpResponse(''), { status: 200 });
    }

    const currentPath = String(body.currentPath ?? '/dashboard').trim();
    const historyLines = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map((h) => `${h.role === 'user' ? 'Użytkownik' : 'Pomoc'}: ${String(h.text ?? '').slice(0, 300)}`)
          .join('\n')
      : '';

    const systemInstruction = `Jesteś dedykowanym Asystentem Pomocy i Instrukcji Obsługi systemu PESAM + QDŁATY OS.
Twoje jedyne zadanie: prostym, konkretnym polskim językiem wytłumaczyć użytkownikowi jak wykonać zadanie w systemie, dobrać pasujący podgląd ekranu ("visualId") i podać przyciski nawigacji ("actions"), które przeniosą użytkownika dokładnie we właściwe miejsce.

BAZA WIEDZY:
${PESAM_HELP_SYSTEM_MANUAL}

Zwróć WYŁĄCZNIE poprawny JSON w dokładnie tym formacie:
{
  "answer": "krótka odpowiedź (2-3 zdania, po polsku)",
  "steps": [
    { "title": "Krótki tytuł kroku", "detail": "Co dokładnie kliknąć / wpisać" }
  ],
  "visualId": "ocr-upload-site" | "lupa-template" | "metadane-wzorzec" | "budowy-aliasy" | "obieg-podpisy" | "nawigacja-pesam",
  "actions": [
    {
      "label": "Tekst na przycisku, np. Otwórz fiszkę Lupa AI",
      "route": "/dashboard/biuro",
      "biuroAction": { "workspace": "upload", "fiszka": "magnifier", "closeModals": true }
    }
  ]
}
Dostępne wartości biuroAction.workspace: "os", "upload", "sites".
Dostępne wartości biuroAction.fiszka: "items", "math", "parties", "magnifier", "trace".
Jeśli akcja prowadzi poza /dashboard/biuro (np. /dashboard/akceptacje, /dashboard/sites, /dashboard/shop), pomiń biuroAction.`;

    const prompt = `Aktualna strona użytkownika: ${currentPath}
${historyLines ? `Poprzednia rozmowa:\n${historyLines}\n` : ''}
Pytanie użytkownika: ${question}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        systemInstruction,
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    });

    const parsed = response.text ? JSON.parse(response.text) : null;
    return NextResponse.json(sanitizeHelpResponse(parsed, question), { status: 200 });
  } catch (err) {
    console.error('[/api/pesam-help] Error, using fallback manual:', err);
    return NextResponse.json(buildFallbackHelpResponse(question), { status: 200 });
  }
}
