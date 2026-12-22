import { adminDb } from '@/lib/firebase/admin';
import { runFinancialDocumentAgent } from '@/lib/fintable/server/agentEngine';
import { formatGeminiErrorMessage } from '@/lib/fintable/server/apiHelpers';
import type {
  ConstructionSite,
  ContractorTemplate,
  OperatorProfile,
  ProductCategoryMemoryEntry,
} from '@/lib/fintable/types';

async function loadFreshTemplatesFromFirestore(): Promise<ContractorTemplate[]> {
  try {
    const snap = await adminDb.collection('contractorTemplates').limit(200).get();
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const rules = (data.extractionRules || {}) as Record<string, unknown>;
      const clsProfile = rules.classificationProfile as { documentType?: string } | undefined;
      return {
        id: d.id,
        ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
        contractorNip: String(data.contractorNip ?? ''),
        contractorName: String(data.contractorName ?? ''),
        documentType:
          clsProfile?.documentType === 'FAKTURA_ZALICZKOWA'
            ? 'FAKTURA_ZALICZKOWA'
            : ((data.documentType as ContractorTemplate['documentType']) || 'FAKTURA_VAT'),
        templateName: String(data.templateName ?? ''),
        verbalDescription: String(data.verbalDescription ?? ''),
        mathMode: (data.mathMode as ContractorTemplate['mathMode']) || 'NETTO_DRIVEN',
        vatAggregationMode:
          (data.vatAggregationMode as ContractorTemplate['vatAggregationMode']) || 'PER_BUCKET',
        columns: Array.isArray(data.columns)
          ? (data.columns as ContractorTemplate['columns'])
          : [],
        mathProfile:
          (rules.mathProfile as ContractorTemplate['mathProfile']) ??
          (data.mathProfile as ContractorTemplate['mathProfile']) ??
          undefined,
        extractionRules: {
          headerKeywords: Array.isArray(rules.headerKeywords)
            ? rules.headerKeywords.map(String)
            : [],
          unitMultipliers:
            rules.unitMultipliers && typeof rules.unitMultipliers === 'object'
              ? (rules.unitMultipliers as Record<string, number>)
              : {},
          priceBasisPerUnit:
            (rules.priceBasisPerUnit as ContractorTemplate['extractionRules']['priceBasisPerUnit']) ||
            'PER_STATED_UNIT',
          discountHandling:
            (rules.discountHandling as ContractorTemplate['extractionRules']['discountHandling']) ||
            'NONE',
          currencyDefault: String(rules.currencyDefault ?? 'PLN'),
          summaryKeywords: Array.isArray(rules.summaryKeywords)
            ? rules.summaryKeywords.map(String)
            : [],
          ...(rules.layoutBlueprint
            ? {
                layoutBlueprint:
                  rules.layoutBlueprint as ContractorTemplate['extractionRules']['layoutBlueprint'],
              }
            : {}),
          ...(Array.isArray(rules.customMetadataRules)
            ? {
                customMetadataRules:
                  rules.customMetadataRules as ContractorTemplate['extractionRules']['customMetadataRules'],
              }
            : {}),
          ...(rules.classificationProfile
            ? {
                classificationProfile:
                  rules.classificationProfile as ContractorTemplate['extractionRules']['classificationProfile'],
              }
            : {}),
          ...(rules.versioning
            ? {
                versioning:
                  rules.versioning as ContractorTemplate['extractionRules']['versioning'],
              }
            : {}),
        },
        sampleCount: Number(data.sampleCount ?? 1),
        source: 'firestore',
      };
    });
  } catch (err) {
    console.warn('[/api/fintable/agent/analyze-stream] Firestore templates fallback:', err);
    return [];
  }
}

function mergeClientAndCloudTemplates(
  clientTemplates: ContractorTemplate[],
  cloudTemplates: ContractorTemplate[]
): ContractorTemplate[] {
  const byId = new Map<string, ContractorTemplate>();
  for (const tpl of clientTemplates) {
    if (tpl?.id) byId.set(tpl.id, tpl);
  }
  // Świeże wzorce z Firestore mają zawsze wyższy priorytet niż cache przeglądarki
  for (const cloudTpl of cloudTemplates) {
    if (cloudTpl?.id) byId.set(cloudTpl.id, cloudTpl);
  }
  return Array.from(byId.values());
}

export const maxDuration = 600;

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

      const heartbeat = setInterval(() => {
        writeEvent({ type: 'ping', ts: Date.now() });
      }, 15_000);

      try {
        const clientTemplates = Array.isArray(body.knownTemplates) ? body.knownTemplates : [];
        const cloudTemplates = await loadFreshTemplatesFromFirestore();
        const freshTemplates = mergeClientAndCloudTemplates(clientTemplates, cloudTemplates);

        const result = await runFinancialDocumentAgent({
          imageBase64: body.imageBase64,
          mimeType: body.mimeType,
          localAssetPath: body.localAssetPath,
          knownTemplates: freshTemplates,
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
        clearInterval(heartbeat);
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
