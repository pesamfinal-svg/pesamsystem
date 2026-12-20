// src/app/api/fintable/os/messenger/transcribe/route.ts
//
// Transkrypcja notatki głosowej nagranej w pulpicie Messenger (Web MediaRecorder -> czysty polski tekst).

import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 40;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      audioBase64?: string;
      mimeType?: string;
    };

    const audioBase64 = String(body.audioBase64 || '').trim();
    if (!audioBase64) {
      return NextResponse.json(
        { success: false, error: 'Brak danych nagrania audio.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    if (audioBase64.length > 8_500_000) {
      return NextResponse.json(
        { success: false, error: 'Nagranie jest zbyt długie (maks. ok. 6 MB).' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const mimeType = String(body.mimeType || 'audio/webm').split(';')[0] || 'audio/webm';
    const ai = createGeminiClient();
    let transcript = '';
    let modelUsed = 'gemini-2.5-flash';

    for (const model of ['gemini-2.5-flash', 'gemini-3.5-flash']) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: 'Dokładnie przepisz poniższą notatkę głosową po polsku (wiadomość służbowa w firmie budowlanej — np. prośba o podpis na WZ, pytanie o fakturę, budowę lub dostawę). Zwróć WYŁĄCZNIE czysty, poprawny interpunkcyjnie tekst transkrypcji, bez żadnych komentarzy, cudzysłowów ani prefiksów.',
                },
                {
                  inlineData: {
                    mimeType,
                    data: audioBase64,
                  },
                },
              ],
            },
          ],
          config: { temperature: 0.1 },
        });
        const text = (res.text || '').trim();
        if (text) {
          transcript = text;
          modelUsed = model;
          break;
        }
      } catch {
        // spróbuj kolejnego modelu
      }
    }

    if (!transcript) {
      return NextResponse.json(
        { success: false, error: 'Nie udało się rozpoznać mowy z nagrania.' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, text: transcript, modelUsed },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/messenger/transcribe POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd transkrypcji notatki głosowej.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
