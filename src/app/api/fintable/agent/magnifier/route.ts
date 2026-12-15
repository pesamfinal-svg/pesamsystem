import { NextResponse } from 'next/server';
import { runAiMagnifierAgent } from '@/lib/fintable/server/agentEngine';
import { formatGeminiErrorMessage } from '@/lib/fintable/server/apiHelpers';

export async function POST(req: Request) {
  try {
    const { imageBase64, mimeType, query, useWebSearch, documentContext } = (await req.json()) as {
      imageBase64?: string;
      mimeType?: string;
      query?: string;
      useWebSearch?: boolean;
      documentContext?: {
        documentNumber?: string;
        documentType?: string;
        sellerName?: string;
        sellerNip?: string;
        existingFieldKeys?: string[];
      };
    };
    if (!imageBase64 || !query) {
      return NextResponse.json({ error: 'Wymagane pola: imageBase64 oraz query.' }, { status: 400 });
    }
    const result = await runAiMagnifierAgent({
      imageBase64,
      mimeType: mimeType || 'image/png',
      query,
      useWebSearch: Boolean(useWebSearch),
      documentContext,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error('[/api/fintable/agent/magnifier] Error:', error);
    return NextResponse.json(
      { error: formatGeminiErrorMessage(error, 'Błąd wykonania Lupy AI.') },
      { status: 500 }
    );
  }
}
