import { NextResponse } from 'next/server';
import { rankContractorTemplatesByEmbedding } from '@/lib/fintable/server/agentEngine';
import type { ContractorTemplate } from '@/lib/fintable/types';

export async function POST(req: Request) {
  try {
    const { headersText, templates } = (await req.json()) as {
      headersText?: string;
      templates?: ContractorTemplate[];
    };
    if (!headersText || !Array.isArray(templates)) {
      return NextResponse.json(
        { error: 'Wymagane pola: headersText oraz templates.' },
        { status: 400 }
      );
    }
    const ranked = await rankContractorTemplatesByEmbedding(headersText, templates);
    return NextResponse.json({ ranked });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Błąd dopasowania embeddingów.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
