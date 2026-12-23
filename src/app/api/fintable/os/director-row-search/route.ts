import { NextResponse } from 'next/server';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };
const MAX_ROWS_PER_REQUEST = 200;
const MAX_CACHE_ENTRIES = 300;

interface RowSearchMatch {
  rowKey: string;
  score: number;
  reason?: string;
}

const searchCache = new Map<string, RowSearchMatch[]>();

function setCache(key: string, val: RowSearchMatch[]) {
  if (searchCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = searchCache.keys().next().value;
    if (oldest) searchCache.delete(oldest);
  }
  searchCache.set(key, val);
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      query?: string;
      rows?: Array<{ rowKey?: string; text?: string }>;
      minScore?: number;
    };

    const query = String(body.query || '').trim();
    if (query.length < 2) {
      return NextResponse.json(
        { success: false, error: 'Zapytanie musi mieć co najmniej 2 znaki.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const inputRows = Array.isArray(body.rows) ? body.rows : [];
    const rows = inputRows
      .slice(0, MAX_ROWS_PER_REQUEST)
      .map((r) => ({
        rowKey: String(r.rowKey || '').trim(),
        text: String(r.text || '').trim().slice(0, 220),
      }))
      .filter((r) => r.rowKey && r.text);

    if (rows.length === 0) {
      return NextResponse.json(
        { success: true, matches: [], model: AI_MODELS.LITE_CLASSIFIER },
        { headers: NO_STORE_HEADERS }
      );
    }

    const minScore =
      typeof body.minScore === 'number' && Number.isFinite(body.minScore)
        ? body.minScore
        : 0.48;

    const cacheKey = `${query.toLowerCase()}::${rows.map((r) => `${r.rowKey}=${r.text}`).join('|').slice(0, 1500)}`;
    const cached = searchCache.get(cacheKey);
    if (cached) {
      return NextResponse.json(
        {
          success: true,
          matches: cached.filter((m) => m.score >= minScore),
          model: AI_MODELS.LITE_CLASSIFIER,
          cached: true,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const numberedList = rows.map((r, idx) => `[${idx}] ${r.text}`).join('\n');
    const prompt = `Jesteś asystentem wyszukiwania pozycji magazynowych i budowlanych na fakturach/WZ w Polsce.
Użytkownik wpisał zapytanie: "${query}"

Poniżej masz ponumerowaną listę pozycji z arkusza:
${numberedList}

ZASADY:
1. Rozpoznawaj polskie skróty budowlane i magazynowe (np. "OPASKA-3,6*370" = opaska zaciskowa / trytytka, "OSTRZA BI-METAL" = ostrza do nożyka, "WKŁADKA GERDA" = zamek/wkładka drzwiowa, "KOŁEK ROZP." = kołek rozporowy, "TAŚMA" = taśma malarska/tynkarska/klejąca).
2. Wybierz WYŁĄCZNIE pozycje, które realnie pasują znaczeniowo, funkcjonalnie lub jako synonim do zapytania "${query}".
3. NIE dopasowuj na siłę niezwiązanych produktów (np. okularów ochronnych do "zacisk", wiadra do "śruba"). Jeśli nic nie pasuje, zwróć pustą tablicę [].
4. Dla każdej pasującej pozycji podaj uczciwy wynik "score" z przedziału 0.35–1.00 (0.85–1.00 = dokładny synonim/typ produktu, 0.55–0.84 = bliskie powiązanie użytkowe, 0.35–0.54 = luźne powiązanie) oraz bardzo krótki powód po polsku "reason" (2–5 słów).

Zwróć wyłącznie poprawny JSON w formacie:
{"matches":[{"index":0,"score":0.9,"reason":"opaska zaciskowa"}]}`;

    const ai = getVertexAiClient();
    const modelsToTry = Array.from(
      new Set([AI_MODELS.LITE_CLASSIFIER, AI_MODELS.VISION_FALLBACK].filter(Boolean))
    );

    let rawJsonText = '';
    let usedModel: string = AI_MODELS.LITE_CLASSIFIER;
    for (const model of modelsToTry) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            temperature: 0,
            responseMimeType: 'application/json',
          },
        });
        rawJsonText = res.text ?? '';
        usedModel = model;
        if (rawJsonText.trim()) break;
      } catch (err) {
        console.warn(`[director-row-search] model ${model} failed:`, err);
      }
    }

    let parsedMatches: Array<{ index?: number; score?: number; reason?: string }> = [];
    try {
      const parsed = JSON.parse(rawJsonText) as {
        matches?: Array<{ index?: number; score?: number; reason?: string }>;
      };
      if (Array.isArray(parsed.matches)) {
        parsedMatches = parsed.matches;
      }
    } catch {
      parsedMatches = [];
    }

    const dedup = new Map<string, RowSearchMatch>();
    for (const item of parsedMatches) {
      const idx = Number(item.index);
      const score = Number(item.score);
      if (!Number.isInteger(idx) || idx < 0 || idx >= rows.length) continue;
      if (!Number.isFinite(score) || score < 0.35) continue;
      const clamped = Math.max(0, Math.min(1, Math.round(score * 100) / 100));
      const rowKey = rows[idx].rowKey;
      const prev = dedup.get(rowKey);
      if (!prev || clamped > prev.score) {
        dedup.set(rowKey, {
          rowKey,
          score: clamped,
          ...(item.reason ? { reason: String(item.reason).trim().slice(0, 80) } : {}),
        });
      }
    }

    const allMatches = Array.from(dedup.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 40);

    setCache(cacheKey, allMatches);

    return NextResponse.json(
      {
        success: true,
        matches: allMatches.filter((m) => m.score >= minScore),
        model: usedModel,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[director-row-search] error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd wyszukiwania kontekstowego.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
