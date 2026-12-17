import { NextResponse } from 'next/server';
import { runModalLoupeDecisionAndInspect } from '@/lib/fintable/server/agentEngine';
import { formatGeminiErrorMessage } from '@/lib/fintable/server/apiHelpers';
import { resolveServerOsActor } from '@/lib/fintable/server/osAuthServer';
import type { BoundingBox } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const MAX_BATCH_ITEMS = 20;
const CONCURRENCY = 3;

interface BatchInspectItemInput {
  documentId: string;
  documentNumber: string;
  documentType?: string;
  supplierName?: string;
  supplierNip?: string;
  imageBase64: string;
  mimeType: string;
}

export interface BatchInspectItemResult {
  documentId: string;
  documentNumber: string;
  matched: boolean;
  answer: string;
  confidence: number;
  bboxes: BoundingBox[];
  error?: string;
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function next(): Promise<void> {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => next())
  );
  return results;
}

export async function POST(req: Request) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;

  try {
    const body = (await req.json()) as {
      prompt?: string;
      items?: BatchInspectItemInput[];
    };

    const prompt = String(body.prompt || '').trim();
    if (!prompt) {
      return NextResponse.json(
        { success: false, error: 'Wymagane pytanie inspekcyjne Vision.' },
        { status: 400 }
      );
    }

    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Brak skanów do prześwietlenia.' },
        { status: 400 }
      );
    }
    if (items.length > MAX_BATCH_ITEMS) {
      return NextResponse.json(
        {
          success: false,
          error: `Przekroczono limit bezpieczeństwa (${MAX_BATCH_ITEMS} dokumentów na jedno prześwietlenie). Zawęź filtry przed uruchomieniem Vision AI.`,
        },
        { status: 400 }
      );
    }

    const results = await runWithConcurrency(items, CONCURRENCY, async (item) => {
      try {
        const res = await runModalLoupeDecisionAndInspect({
          query: prompt,
          imageBase64: item.imageBase64,
          mimeType: item.mimeType || 'image/jpeg',
          candidates: [],
          forceVisionRescan: true,
          documentContext: {
            documentNumber: item.documentNumber,
            documentType: item.documentType,
            sellerName: item.supplierName,
            sellerNip: item.supplierNip,
          },
        });
        return {
          documentId: item.documentId,
          documentNumber: item.documentNumber,
          matched: Boolean(res.found),
          answer: res.answer,
          confidence: res.decisionConfidence,
          bboxes: (res.regions ?? []).map((r) => r.bbox),
        } satisfies BatchInspectItemResult;
      } catch (err) {
        return {
          documentId: item.documentId,
          documentNumber: item.documentNumber,
          matched: false,
          answer: 'Nie udało się prześwietlić tego skanu.',
          confidence: 0,
          bboxes: [],
          error: formatGeminiErrorMessage(err, 'Błąd Lupy AI'),
        } satisfies BatchInspectItemResult;
      }
    });

    return NextResponse.json({ success: true, results });
  } catch (error) {
    console.error('[/api/fintable/os/inspect-batch] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: formatGeminiErrorMessage(error, 'Błąd batchowego prześwietlania skanów.'),
      },
      { status: 500 }
    );
  }
}
