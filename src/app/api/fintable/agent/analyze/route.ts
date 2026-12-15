import { NextResponse } from 'next/server';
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
  try {
    const {
      imageBase64,
      mimeType,
      localAssetPath,
      knownTemplates,
      constructionSites,
      strategy,
      uploadedBy,
      productCategoryMemory,
    } = (await req.json()) as {
      imageBase64?: string;
      mimeType?: string;
      localAssetPath?: string;
      knownTemplates?: ContractorTemplate[];
      constructionSites?: ConstructionSite[];
      strategy?: 'economical' | 'precise';
      uploadedBy?: OperatorProfile;
      productCategoryMemory?: ProductCategoryMemoryEntry[];
    };

    const result = await runFinancialDocumentAgent({
      imageBase64,
      mimeType,
      localAssetPath,
      knownTemplates: Array.isArray(knownTemplates) ? knownTemplates : [],
      constructionSites: Array.isArray(constructionSites) ? constructionSites : [],
      strategy,
      uploadedBy,
      productCategoryMemory: Array.isArray(productCategoryMemory) ? productCategoryMemory : [],
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error('[/api/fintable/agent/analyze] Error:', error);
    return NextResponse.json(
      { error: formatGeminiErrorMessage(error, 'Błąd wykonania agenta AI.') },
      { status: 500 }
    );
  }
}
