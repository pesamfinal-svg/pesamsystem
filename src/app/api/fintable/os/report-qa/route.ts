import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
}

function parseJsonObject(raw: string): { answer?: string; citedDocumentIds?: string[] } | null {
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as { answer?: string; citedDocumentIds?: string[] };
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as {
          answer?: string;
          citedDocumentIds?: string[];
        };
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
      question?: string;
      reportContextJson?: {
        title?: string;
        monthKey?: string;
        siteName?: string;
        contractorFilter?: string;
        summary?: Record<string, unknown>;
        documents?: Array<Record<string, unknown>>;
      };
      history?: Array<{ role: 'user' | 'ai'; text: string }>;
    };

    const question = String(body.question || '').trim();
    if (!question) {
      return NextResponse.json(
        { success: false, error: 'Brak pytania.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const ctx = body.reportContextJson ?? {};
    const validIds = new Set(
      (ctx.documents ?? [])
        .map((d) => String(d.documentId || ''))
        .filter(Boolean)
    );

    const prompt = `Jesteś analitykiem finansowym QDŁATY OS odpowiadającym Szefowi na pytania dotyczące konkretnego Raportu Miesięcznego.
ZASADY:
1. Odpowiadaj WYŁĄCZNIE na podstawie poniższych danych JSON (zero zgadywania, zero odwołań do obrazków).
2. Odpowiadaj zwięźle i rzeczowo po polsku, podając konkretne kwoty w PLN oraz numery dokumentów.
3. W polu "citedDocumentIds" zwróć wyłącznie prawdziwe documentId z listy poniżej, które uzasadniają odpowiedź.

PODSUMOWANIE RAPORTU:
${JSON.stringify({
  title: ctx.title,
  monthKey: ctx.monthKey,
  siteName: ctx.siteName,
  contractorFilter: ctx.contractorFilter,
  summary: ctx.summary,
})}

DOKUMENTY W RAPORCIE (JSON):
${JSON.stringify((ctx.documents ?? []).slice(0, 120))}

POPRZEDNIA ROZMOWA:
${JSON.stringify((body.history ?? []).slice(-6))}

PYTANIE SZEFA: ${question}

Zwróć wyłącznie JSON:
{
  "answer": "konkretna odpowiedź po polsku",
  "citedDocumentIds": ["id_1", "id_2"]
}`;

    const ai = createGeminiClient();
    let finalAnswer = '';
    let citedDocumentIds: string[] = [];

    for (const model of ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-3.5-flash']) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        });
        const parsed = parseJsonObject(res.text || '');
        if (parsed?.answer) {
          finalAnswer = parsed.answer;
          citedDocumentIds = (parsed.citedDocumentIds ?? []).filter((id) => validIds.has(id)).slice(0, 8);
          break;
        }
      } catch {
        // spróbuj kolejnego modelu fallback
      }
    }

    if (!finalAnswer) {
      return NextResponse.json(
        { success: false, error: 'Model AI nie zwrócił odpowiedzi.' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        answer: finalAnswer,
        citedDocumentIds,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/report-qa POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd podczas analizy danych raportu.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
