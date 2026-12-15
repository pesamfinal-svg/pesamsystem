import { runFinancialDocumentAgent } from '@/lib/fintable/server/agentEngine';
import { formatGeminiErrorMessage } from '@/lib/fintable/server/apiHelpers';
import type {
  ConstructionSite,
  ContractorTemplate,
  OperatorProfile,
  ProductCategoryMemoryEntry,
} from '@/lib/fintable/types';

export const maxDuration = 120;

export async function POST(req: Request) {
  const body = (await req.json()) as {
    imageBase64?: string;
    mimeType?: string;
    localAssetPath?: string;
    knownTemplates?: ContractorTemplate[];
    constructionSites?: ConstructionSite[];
    strategy?: 'economical' | 'precise';
    uploadedBy?: OperatorProfile;
    productCategoryMemory?: ProductCategoryMemoryEntry[];
  };

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const writeEvent = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
        } catch {
          // stream closed
        }
      };

      try {
        const result = await runFinancialDocumentAgent({
          imageBase64: body.imageBase64,
          mimeType: body.mimeType,
          localAssetPath: body.localAssetPath,
          knownTemplates: Array.isArray(body.knownTemplates) ? body.knownTemplates : [],
          constructionSites: Array.isArray(body.constructionSites) ? body.constructionSites : [],
          strategy: body.strategy,
          uploadedBy: body.uploadedBy,
          productCategoryMemory: Array.isArray(body.productCategoryMemory)
            ? body.productCategoryMemory
            : [],
          onProgress: (progressEvent) => {
            writeEvent(progressEvent);
          },
        });

        writeEvent({ type: 'result', data: result });
      } catch (error) {
        console.error('[/api/fintable/agent/analyze-stream] Error:', error);
        writeEvent({
          type: 'error',
          error: formatGeminiErrorMessage(error, 'Błąd wykonania agenta AI.'),
        });
      } finally {
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
