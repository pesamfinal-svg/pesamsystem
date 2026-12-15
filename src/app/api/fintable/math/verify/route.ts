import { NextResponse } from 'next/server';
import { verifyDocumentMath } from '@/lib/fintable/mathEngine';
import { synthesizeContractorTemplate } from '@/lib/fintable/templateSynthesizer';
import type { ContractorTemplate, ExtractedFinancialDocument } from '@/lib/fintable/types';

export async function POST(req: Request) {
  try {
    const { document, existingTemplate } = (await req.json()) as {
      document?: ExtractedFinancialDocument;
      existingTemplate?: ContractorTemplate | null;
    };
    if (!document) {
      return NextResponse.json({ error: 'Brak obiektu dokumentu do weryfikacji.' }, { status: 400 });
    }
    const mathReport = verifyDocumentMath(document);
    const generatedTemplate = synthesizeContractorTemplate(document, existingTemplate);
    return NextResponse.json({ mathReport, generatedTemplate });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Błąd weryfikacji matematycznej.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
