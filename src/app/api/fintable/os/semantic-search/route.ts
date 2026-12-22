import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { adminDb } from '@/lib/firebase/admin';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  CONTEXT_DOCUMENTS_COLLECTION,
  type ContextDocumentRecord,
} from '@/lib/fintable/contextDocumentTypes';
import { deduplicateIncomingDocuments } from '@/lib/fintable/documentDeduplication';
import { extractSiteLabel } from '@/lib/fintable/documentsDatabaseAnalytics';
import {
  buildSearchableTextForContextDoc,
  buildSearchableTextForFinancialDoc,
  rankSearchCandidates,
  type SemanticSearchCandidate,
} from '@/lib/fintable/semanticSearchEngine';
import type { IncomingDocumentRecord } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };
const MAX_CACHE_ENTRIES = 600;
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
      includeFinancial?: boolean;
      includeContext?: boolean;
      siteName?: string;
      useSemanticEmbeddings?: boolean;
      limit?: number;
    };

    const query = String(body.query || '').trim();
    if (query.length < 2) {
      return NextResponse.json(
        { success: false, error: 'Zapytanie musi mieć co najmniej 2 znaki.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const includeFinancial = body.includeFinancial !== false;
    const includeContext = body.includeContext !== false;
    const siteFilter = (body.siteName || '').trim().toLowerCase();

    const [ftSnap, ctxSnap] = await Promise.all([
      includeFinancial
        ? adminDb.collection('fintable_documents').limit(300).get().catch(() => null)
        : Promise.resolve(null),
      includeContext
        ? adminDb.collection(CONTEXT_DOCUMENTS_COLLECTION).limit(150).get().catch(() => null)
        : Promise.resolve(null),
    ]);

    const candidates: SemanticSearchCandidate[] = [];

    if (ftSnap) {
      const rawDocs: IncomingDocumentRecord[] = ftSnap.docs.map((d) => {
        const data = d.data() as IncomingDocumentRecord;
        return { ...data, meta: { ...data.meta, documentId: data.meta?.documentId || d.id } };
      });
      const deduped = deduplicateIncomingDocuments(rawDocs);
      for (const rec of deduped) {
        const site = extractSiteLabel(rec);
        if (siteFilter && site.trim().toLowerCase() !== siteFilter) continue;
        const text = buildSearchableTextForFinancialDoc(rec);
        candidates.push({
          kind: 'FINANCIAL_DOC',
          documentId: rec.meta.documentId,
          docType: rec.dokument?.typ || 'INNY',
          docNumber: rec.dokument?.numer || rec.meta.documentId,
          issueDate: rec.dokument?.dataWystawienia || '',
          supplierName: rec.dostawca?.nazwa || 'Nieznany dostawca',
          supplierNip: rec.dostawca?.nip || '',
          siteName: site,
          totalGross:
            typeof rec.podsumowanie?.razemBrutto === 'number'
              ? rec.podsumowanie.razemBrutto
              : null,
          matchedSnippet: `${rec.tabelaPozycji?.length ?? 0} poz. · ${text.slice(0, 140)}`,
          searchableText: text,
        });
      }
    }

    if (ctxSnap) {
      for (const d of ctxSnap.docs) {
        const rec = d.data() as ContextDocumentRecord;
        const site = rec.budowa?.przypisanaBudowa || rec.budowa?.surowyTekstZBudowy || 'Nieprzypisana';
        if (siteFilter && site.trim().toLowerCase() !== siteFilter) continue;
        const text = buildSearchableTextForContextDoc(rec);
        candidates.push({
          kind: 'CONTEXT_DOC',
          documentId: rec.meta?.documentId || d.id,
          docType: rec.dokument?.typ || 'UMOWA',
          docNumber: rec.dokument?.numer || d.id,
          issueDate: rec.dokument?.dataWystawienia || '',
          supplierName: rec.dostawca?.nazwa || 'Nieznany kontrahent',
          supplierNip: rec.dostawca?.nip || '',
          siteName: site,
          totalGross: rec.warunkiFinansowe?.limitKwotyBrutto ?? null,
          matchedSnippet: rec.streszczeniePl || text.slice(0, 140),
          searchableText: text,
        });
      }
    }

    let queryEmbedding: number[] | undefined;
    let usedEmbeddings = false;

    if (body.useSemanticEmbeddings !== false && query.length >= 3 && candidates.length > 0) {
      try {
        const ai = createGeminiClient();
        const missingKeys: string[] = [];
        const queryCacheKey = `q:${query.toLowerCase()}`;
        if (!embeddingCache.has(queryCacheKey)) {
          missingKeys.push(queryCacheKey);
        }
        const candKeys = candidates.map((c) => `d:${c.kind}:${c.documentId}`);
        const missingCandIdx: number[] = [];
        candKeys.forEach((k, idx) => {
          if (!embeddingCache.has(k)) {
            missingCandIdx.push(idx);
          }
        });

        const toEmbed: Array<{ key: string; text: string }> = [];
        if (missingKeys.length > 0) {
          toEmbed.push({ key: queryCacheKey, text: query });
        }
        for (const idx of missingCandIdx.slice(0, 96)) {
          toEmbed.push({
            key: candKeys[idx],
            text: candidates[idx].searchableText.slice(0, 1200),
          });
        }

        for (let i = 0; i < toEmbed.length; i += 32) {
          const chunk = toEmbed.slice(i, i + 32);
          const embRes = await ai.models.embedContent({
            model: 'gemini-embedding-2',
            contents: chunk.map((c) => c.text),
          });
          const vecs = embRes.embeddings ?? [];
          chunk.forEach((item, j) => {
            const vals = vecs[j]?.values;
            if (Array.isArray(vals) && vals.length > 0) {
              setCache(item.key, vals);
            }
          });
        }

        queryEmbedding = embeddingCache.get(queryCacheKey);
        if (queryEmbedding && queryEmbedding.length > 0) {
          usedEmbeddings = true;
          candidates.forEach((c, idx) => {
            const vec = embeddingCache.get(candKeys[idx]);
            if (vec) c.embedding = vec;
          });
        }
      } catch (embErr) {
        console.warn('[semantic-search] embedding fallback to lexical:', embErr);
      }
    }

    const hits = rankSearchCandidates(query, candidates, queryEmbedding, {
      limit: Math.min(50, Math.max(1, Number(body.limit) || 25)),
    });

    return NextResponse.json(
      {
        success: true,
        mode: usedEmbeddings ? 'HYBRID' : 'LEXICAL',
        totalScanned: candidates.length,
        hits,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[POST /api/fintable/os/semantic-search] Error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd wyszukiwania semantycznego.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
