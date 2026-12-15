import { NextResponse } from 'next/server';
import { compileSitePurchaseRuleFromNaturalText } from '@/lib/fintable/server/agentEngine';

export async function POST(req: Request) {
  try {
    const { naturalText } = (await req.json()) as { naturalText?: string };
    if (!naturalText || !naturalText.trim()) {
      return NextResponse.json({ error: 'Wpisz treść zasady zakupowej.' }, { status: 400 });
    }
    const compiled = await compileSitePurchaseRuleFromNaturalText(naturalText);
    return NextResponse.json({ compiled });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Błąd kompilacji zasady zakupowej przez AI.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
