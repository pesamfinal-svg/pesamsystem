import { NextResponse } from 'next/server';
import { runModalLoupeDecisionAndInspect } from '@/lib/fintable/server/agentEngine';
import { formatGeminiErrorMessage } from '@/lib/fintable/server/apiHelpers';
import type { VisualSchemaCandidate } from '@/lib/fintable/types';

export async function POST(req: Request) {
  try {
    const {
      query,
      imageBase64,
      mimeType,
      candidates,
      forceVisionRescan,
      directCandidateId,
      previousQuery,
      previousRoute,
      documentContext,
    } = (await req.json()) as {
      query?: string;
      imageBase64?: string;
      mimeType?: string;
      candidates?: VisualSchemaCandidate[];
      forceVisionRescan?: boolean;
      directCandidateId?: string;
      previousQuery?: string;
      previousRoute?: 'CUT_FROM_SCHEMA' | 'VISION_SCAN_FLASH_LITE';
      documentContext?: {
        documentNumber?: string;
        documentType?: string;
        sellerName?: string;
        sellerNip?: string;
      };
    };
    if (!query || !query.trim()) {
      return NextResponse.json(
        { error: 'Wymagane pole: query (polecenie dla Lupy AI).' },
        { status: 400 }
      );
    }
    const result = await runModalLoupeDecisionAndInspect({
      query,
      imageBase64,
      mimeType,
      candidates: Array.isArray(candidates) ? candidates : [],
      forceVisionRescan: Boolean(forceVisionRescan),
      directCandidateId,
      previousQuery,
      previousRoute,
      documentContext,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error('[/api/fintable/loupe/inspect] Error:', error);
    return NextResponse.json(
      { error: formatGeminiErrorMessage(error, 'Błąd inspekcji w Lupie AI.') },
      { status: 500 }
    );
  }
}
