import { NextResponse } from 'next/server';
import { compileVisualBookmarkFromText } from '@/lib/fintable/server/agentEngine';

export async function POST(req: Request) {
  try {
    const { naturalText } = (await req.json()) as { naturalText?: string };
    if (!naturalText || !naturalText.trim()) {
      return NextResponse.json({ error: 'Wpisz opis zakładki funkcji.' }, { status: 400 });
    }
    const compiled = await compileVisualBookmarkFromText(naturalText);
    return NextResponse.json({ compiled });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Błąd kompilacji zakładki funkcji przez AI.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
