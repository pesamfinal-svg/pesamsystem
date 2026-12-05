// src/lib/biuro/normalization/item-embedding.service.ts
//
// Lekki serwis generowania wektorów semantycznych (256-wymiarowych) dla nazw materiałów.
// Wykorzystuje Vertex AI `text-embedding-004` przez @google/genai.
// Błąd wygenerowania embeddingu nigdy nie blokuje głównego potoku księgowego.

import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
  location: 'global',
});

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

  try {
    const response = await ai.models.embedContent({
      model: 'text-embedding-004',
      contents: toFetch,
      config: {
        outputDimensionality: 256,
      },
    });

    const embeddings = response.embeddings || [];
    for (let i = 0; i < toFetch.length; i++) {
      const values = embeddings[i]?.values;
      if (Array.isArray(values) && values.length > 0) {
        memoryEmbeddingCache.set(toFetch[i], values);
        result.set(toFetch[i], values);
      }
    }
  } catch (err) {
    console.warn('[ItemEmbeddingService] Embedding generation skipped:', err);
  }

  return result;
}
