import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { cosineSimilarity } from '@/lib/fintable/siteMatcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };
const MAX_CACHE_ENTRIES = 1200;
const MAX_ROWS_PER_REQUEST = 250;
const embeddingCache = new Map<string, number[]>();

function setCache(key: string, vec: number[]) {
  if (embeddingCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = embeddingCache.keys().next().value;
    if (oldest) embeddingCache.delete(oldest);
  }
  embeddingCache.set(key, vec);
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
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
    if (query.length < 3) {
      return NextResponse.json(
        { success: false, error: 'Zapytanie musi mieć co najmniej 3 znaki.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const inputRows = Array.isArray(body.rows) ? body.rows : [];
    const rows = inputRows
      .slice(0, MAX_ROWS_PER_REQUEST)
      .map((r) => ({
        rowKey: String(r.rowKey || '').trim(),
        text: String(r.text || '').trim().slice(0, 600),
      }))
      .filter((r) => r.rowKey && r.text);

    if (rows.length === 0) {
      return NextResponse.json(
        { success: true, matches: [], model: 'gemini-embedding-2' },
        { headers: NO_STORE_HEADERS }
      );
    }

    const ai = createGeminiClient();
    const queryCacheKey = `q:${query.toLowerCase()}`;
    const toEmbed: Array<{ key: string; text: string }> = [];

    if (!embeddingCache.has(queryCacheKey)) {
      toEmbed.push({ key: queryCacheKey, text: query });
    }

    for (const row of rows) {
      const cacheKey = `r:${row.rowKey}:${row.text.slice(0, 120)}`;
      if (!embeddingCache.has(cacheKey)) {
        toEmbed.push({ key: cacheKey, text: row.text });
      }
    }

    for (let i = 0; i < toEmbed.length; i += 32) {
      const chunk = toEmbed.slice(i, i + 32);
      const embRes = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: chunk.map((c) => c.text),
      });
      const vecs = embRes.embeddings ?? [];
      chunk.forEach((item, idx) => {
        const vals = vecs[idx]?.values;
        if (Array.isArray(vals) && vals.length > 0) {
          setCache(item.key, vals);
        }
      });
    }

    const qVec = embeddingCache.get(queryCacheKey);
    if (!qVec || qVec.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Nie udało się wygenerować embeddingu zapytania.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const minScore =
      typeof body.minScore === 'number' && Number.isFinite(body.minScore)
        ? body.minScore
        : 0.48;

    const matches = rows
      .map((row) => {
        const cacheKey = `r:${row.rowKey}:${row.text.slice(0, 120)}`;
        const vec = embeddingCache.get(cacheKey);
        if (!vec || vec.length === 0) return null;
        const score = Math.round(cosineSimilarity(qVec, vec) * 1000) / 1000;
        return { rowKey: row.rowKey, score };
      })
      .filter((m): m is { rowKey: string; score: number } => m !== null && m.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, 40);

    return NextResponse.json(
      { success: true, matches, model: 'gemini-embedding-2' },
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
