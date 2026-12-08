// src/lib/ai/ai-models.config.ts
//
// Centralny rejestr aktywnych modeli Vertex AI dla projektu PESAM (`pesam-system-81165`).
// Wszystkie modele działają przez IAM Service Account (vertexai: true) na regionie `global`.
// Zweryfikowane czasy na żywo w projekcie pesam-system-81165:
// - gemini-3.5-flash         (~920 ms)  -> główny codzienny Vision / OCR / ekstrakcja
// - gemini-2.5-flash         (~542 ms)  -> szybki fallback dla Vision / ekstrakcji
// - gemini-3.1-pro-preview   (~3038 ms) -> mocny mózg: Ślepy Re-OCR HD, Arbiter AI, Audyt Miesiąca
// - gemini-2.5-flash-lite    (~477 ms)  -> mikro-klasyfikacje (np. intencja naprawy w notatce)
// - gemini-4-argon / carbon  (9-21 s)   -> wyłącznie ręczna ostateczność w Głębokim Audycie
// - gemini-embedding-001     (~984 ms)  -> aktywne embeddingi (wspierane do 2028)

import { GoogleGenAI } from '@google/genai';

export const VERTEX_PROJECT_ID =
  process.env.GCP_PROJECT_ID?.trim() ||
  process.env.FIREBASE_ADMIN_PROJECT_ID?.trim() ||
  'pesam-system-81165';

export const VERTEX_LOCATION = process.env.VERTEX_AI_LOCATION?.trim() || 'global';

export const AI_MODELS = {
  /** Codzienny odczyt Vision (PDF + zdjęcia) i ekstrakcja strukturalna */
  VISION_PRIMARY: process.env.BIURO_VISION_MODEL?.trim() || 'gemini-3.5-flash',
  /** Szybki pewny fallback dla Vision / ekstrakcji */
  VISION_FALLBACK: process.env.BIURO_VISION_FALLBACK_MODEL?.trim() || 'gemini-2.5-flash',

  /** Mocny model rozumujący: Ślepy Re-OCR HD, Autonomiczny Arbiter AI, Audyt Miesiąca */
  PRO_ARBITER: process.env.BIURO_PRO_MODEL?.trim() || 'gemini-3.1-pro-preview',
  /** Fallback dla zadań Pro */
  PRO_FALLBACK: process.env.BIURO_PRO_FALLBACK_MODEL?.trim() || 'gemini-3.5-flash',

  /** Ultralekki model do prostych klasyfikacji (np. czy notatka dotyczy naprawy) */
  LITE_CLASSIFIER: process.env.BIURO_LITE_MODEL?.trim() || 'gemini-2.5-flash-lite',

  /** Opcjonalna ostateczność (wyłącznie ręczny Głęboki Audyt Python Sandbox) */
  DEEP_SOLVER_PRIMARY: process.env.BIURO_DEEP_SOLVE_MODEL?.trim() || 'gemini-3.1-pro-preview',
  DEEP_SOLVER_ULTIMATE: process.env.BIURO_DEEP_SOLVE_ULTIMATE_MODEL?.trim() || 'gemini-4-argon',

  /** Embeddingi nazw materiałów (wersjonowane w Firestore) */
  EMBEDDING_MODEL: process.env.BIURO_EMBEDDING_MODEL?.trim() || 'gemini-embedding-001',
  EMBEDDING_FALLBACK: 'text-embedding-004',
  EMBEDDING_VERSION: 'gemini-embedding-001-256d',
} as const;

export interface HealthProbeModelSpec {
  id: string;
  kind: 'generate' | 'embed';
  role: string;
  recommendedFor: string;
}

export const VERTEX_HEALTH_PROBE_MODELS: HealthProbeModelSpec[] = [
  {
    id: 'gemini-3.5-flash',
    kind: 'generate',
    role: 'Codzienny Vision / OCR',
    recommendedFor: 'Główny odczyt zdjęć WZ i PDF (szybki, wysoka celność)',
  },
  {
    id: 'gemini-2.5-flash',
    kind: 'generate',
    role: 'Szybki Fallback Flash',
    recommendedFor: 'Awaryjny zapas dla codziennego Vision / OCR',
  },
  {
    id: 'gemini-3.1-pro-preview',
    kind: 'generate',
    role: 'Mocny Mózg (Pro)',
    recommendedFor: 'Ślepy Re-OCR HD, Autonomiczny Arbiter AI, Audyt Miesiąca',
  },
  {
    id: 'gemini-2.5-flash-lite',
    kind: 'generate',
    role: 'Mikro-klasyfikator',
    recommendedFor: 'Szybkie klasyfikacje tekstu (intencja naprawy, notatki)',
  },
  {
    id: 'gemini-4-argon',
    kind: 'generate',
    role: 'Głęboka logika (4. gen)',
    recommendedFor: 'Opcjonalna ostateczność w ręcznym Głębokim Audycie',
  },
  {
    id: 'gemini-4-carbon',
    kind: 'generate',
    role: 'Ostateczność (4. gen)',
    recommendedFor: 'Najcięższe spory na ręczne żądanie',
  },
  {
    id: 'gemini-embedding-001',
    kind: 'embed',
    role: 'Embeddingi (aktywne do 2028)',
    recommendedFor: 'Wektory nazw materiałów i pamięci kontrahentów',
  },
  {
    id: 'text-embedding-004',
    kind: 'embed',
    role: 'Embeddingi (wygasają 04.2027)',
    recommendedFor: 'Fallback kompatybilności wstecznej',
  },
];

let cachedVertexClient: GoogleGenAI | null = null;

/**
 * Zwraca współdzielonego klienta Vertex AI skonfigurowanego na `location: 'global'`
 * z autoryzacją IAM Service Account projektu `pesam-system-81165`.
 */
export function getVertexAiClient(locationOverride?: string): GoogleGenAI {
  const effectiveLocation = locationOverride || VERTEX_LOCATION;
  if (!locationOverride && cachedVertexClient) {
    return cachedVertexClient;
  }
  const client = new GoogleGenAI({
    vertexai: true,
    project: VERTEX_PROJECT_ID,
    location: effectiveLocation,
  });
  if (!locationOverride) {
    cachedVertexClient = client;
  }
  return client;
}
