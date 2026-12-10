// src/lib/biuro/normalization/item-embedding.service.ts
//
// Lekki serwis generowania wektorów semantycznych (256-wymiarowych) dla nazw materiałów.
// Wykorzystuje aktywny Vertex AI `gemini-embedding-001` (wspierany do 2028) z fallbackiem na `text-embedding-004`.
// Błąd wygenerowania embeddingu nigdy nie blokuje głównego potoku księgowego.

import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';

export const ACTIVE_EMBEDDING_VERSION = AI_MODELS.EMBEDDING_VERSION;

const memoryEmbeddingCache = new Map<string, number[]>();

export function cosineSimilarity(a?: number[] | null, b?: number[] | null): number {
  if (!a || !b || a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

/**
 * Generuje embeddingi batchowo dla listy nazw (pomija duplikaty i pozycje z cache RAM).
 */
export async function generateBatchEmbeddings(
  texts: string[]
): Promise<Map<string, number[]>> {
  const result = new Map<string, number[]>();
  const toFetch: string[] = [];

  for (const raw of texts) {
    const key = raw.trim();
    if (!key) continue;
    const cached = memoryEmbeddingCache.get(key);
    if (cached) {
      result.set(key, cached);
    } else if (!toFetch.includes(key)) {
      toFetch.push(key);
    }
  }

  if (toFetch.length === 0) return result;

  const ai = getVertexAiClient();
  const modelsToTry = Array.from(
    new Set([AI_MODELS.EMBEDDING_MODEL, AI_MODELS.EMBEDDING_FALLBACK].filter(Boolean))
  );

  for (const model of modelsToTry) {
    try {
      const CHUNK_SIZE = 50;
      for (let offset = 0; offset < toFetch.length; offset += CHUNK_SIZE) {
        const chunk = toFetch.slice(offset, offset + CHUNK_SIZE);
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`Embedding timeout (10s) on ${model}`)), 10000)
        );
        const response = await Promise.race([
          ai.models.embedContent({
            model,
            contents: chunk,
            config: {
              outputDimensionality: 256,
            },
          }),
          timeoutPromise,
        ]);

        const embeddings = response.embeddings || [];
        for (let i = 0; i < chunk.length; i++) {
          const values = embeddings[i]?.values;
          if (Array.isArray(values) && values.length > 0) {
            memoryEmbeddingCache.set(chunk[i], values);
            result.set(chunk[i], values);
          }
        }
      }
      if (result.size > 0) return result;
    } catch (err) {
      console.warn(`[ItemEmbeddingService] Model ${model} skipped:`, err instanceof Error ? err.message : err);
    }
  }

  return result;
}
