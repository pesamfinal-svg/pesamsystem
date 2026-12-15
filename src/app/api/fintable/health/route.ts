import { NextResponse } from 'next/server';
import { VERTEX_PROJECT_ID } from '@/lib/ai/ai-models.config';

export async function GET() {
  const hasGeminiKey = Boolean(
    (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') ||
      VERTEX_PROJECT_ID
  );
  return NextResponse.json({ ok: true, hasGeminiKey });
}
