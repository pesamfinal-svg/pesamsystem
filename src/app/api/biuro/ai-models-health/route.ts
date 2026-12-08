// src/app/api/biuro/ai-models-health/route.ts
//
// Endpoint diagnostyczny "🔍 Testuj dostępne modele Vertex AI na żywo" dla projektu PESAM.
// Odpytuje modele w `location: 'global'` przez IAM Service Account (bez klucza API),
// mierzy czas odpowiedzi w ms i zwraca gotowy raport dostępności.

import { NextResponse } from 'next/server';
import {
  AI_MODELS,
  VERTEX_HEALTH_PROBE_MODELS,
  VERTEX_LOCATION,
  VERTEX_PROJECT_ID,
  getVertexAiClient,
} from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export interface ModelHealthResult {
  id: string;
  kind: 'generate' | 'embed';
  role: string;
  recommendedFor: string;
  status: 'OK' | 'RATE_LIMITED' | 'NOT_FOUND' | 'ERROR';
  httpCode?: number | string;
  latencyMs: number;
  error?: string;
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const runLiveProbe = searchParams.get('probe') === '1';

  if (!runLiveProbe) {
    return NextResponse.json({
      success: true,
      project: VERTEX_PROJECT_ID,
      location: VERTEX_LOCATION,
      active_config: AI_MODELS,
      models: VERTEX_HEALTH_PROBE_MODELS,
    });
  }

  const ai = getVertexAiClient(VERTEX_LOCATION);

  const results: ModelHealthResult[] = await Promise.all(
    VERTEX_HEALTH_PROBE_MODELS.map(async (spec): Promise<ModelHealthResult> => {
      const t0 = Date.now();
      try {
        if (spec.kind === 'embed') {
          await ai.models.embedContent({
            model: spec.id,
            contents: ['test'],
            config: { outputDimensionality: 256 },
          });
        } else {
          await ai.models.generateContent({
            model: spec.id,
            contents: 'OK',
            config: { maxOutputTokens: 5 },
          });
        }
        return {
          ...spec,
          status: 'OK',
          httpCode: 200,
          latencyMs: Date.now() - t0,
        };
      } catch (err: unknown) {
        const e = err as { status?: number; code?: number; message?: string };
        const code = e?.status ?? e?.code;
        const msg = String(e?.message || err || '');
        const upper = msg.toUpperCase();
        const status: ModelHealthResult['status'] =
          code === 404 || upper.includes('404') || upper.includes('NOT_FOUND')
            ? 'NOT_FOUND'
            : code === 429 || upper.includes('429') || upper.includes('RESOURCE_EXHAUSTED')
            ? 'RATE_LIMITED'
            : 'ERROR';
        return {
          ...spec,
          status,
          httpCode: code || status,
          latencyMs: Date.now() - t0,
          error: msg.slice(0, 180),
        };
      }
    })
  );

  return NextResponse.json(
    {
      success: true,
      tested_at: new Date().toISOString(),
      project: VERTEX_PROJECT_ID,
      location: VERTEX_LOCATION,
      active_config: AI_MODELS,
      results,
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}
