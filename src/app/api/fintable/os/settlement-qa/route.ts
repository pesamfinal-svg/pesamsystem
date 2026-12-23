import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getVertexAiClient } from '@/lib/ai/ai-models.config';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
}

type QaVerdict = 'ROUNDING' | 'OCR_CHECK' | 'PRICE_DIFF' | 'OK' | 'INFO';

function parseJsonObject(raw: string): {
  answer?: string;
  verdict?: QaVerdict;
  mathBreakdown?: string[];
} | null {
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as {
      answer?: string;
      verdict?: QaVerdict;
      mathBreakdown?: string[];
    };
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as {
          answer?: string;
          verdict?: QaVerdict;
          mathBreakdown?: string[];
        };
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      question?: string;
      siteName?: string;
      supplierName?: string;
      schemaName?: string;
      focusLineId?: string | null;
      runSummary?: Record<string, unknown>;
      lineMatches?: Array<Record<string, unknown>>;
      trace?: Array<Record<string, unknown>>;
      rawDocuments?: Array<{
        documentId: string;
        documentNumber: string;
        docType: string;
        totalNet: number | null;
        totalGross: number | null;
        rows: Array<{
          lp: number;
          zWydruku: Record<string, unknown>;
          wirtualneWyliczone: Record<string, unknown>;
        }>;
      }>;
      history?: Array<{ role: 'user' | 'ai'; text: string }>;
    };

    const question = String(body.question || '').trim();
    if (!question) {
      return NextResponse.json(
        { success: false, error: 'Brak pytania.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const lineMatches = Array.isArray(body.lineMatches) ? body.lineMatches : [];
    const focusedLine = body.focusLineId
      ? lineMatches.find((m) => String(m.id ?? '') === body.focusLineId) ?? null
      : null;

    const contextPayload = {
      budowa: body.siteName || '',
      dostawca: body.supplierName || '',
      schemat: body.schemaName || '',
      podsumowanieSilnika: body.runSummary ?? {},
      wybranaPozycjaDoAudytu: focusedLine,
      dopasowaniaPozycji: lineMatches.slice(0, 60),
      sladSilnikaParowania: (body.trace ?? []).slice(0, 40),
      suroweWierszeOcr: (body.rawDocuments ?? []).slice(0, 20),
    };

    const historyText = (body.history ?? [])
      .slice(-6)
      .map((h) => `${h.role === 'user' ? 'Użytkownik' : 'Audytor AI'}: ${h.text}`)
      .join('\n');

    const prompt = `Jesteś precyzyjnym audytorem finansowym Gemini 4 w systemie PESAM / QDŁATY OS.
Twoim zadaniem jest wyjaśnić użytkownikowi, skąd dokładnie wynika każda różnica (nawet 0,01–0,04 zł) w poniższym rozliczeniu FV ↔ WZ i zweryfikować ją krok po kroku na surowych danych OCR oraz wyniku silnika parowania.

ŻELAZNE ZASADY:
1. ZAWSZE sprawdzaj OBA źródła:
   - surowe wiersze z OCR (\`suroweWierszeOcr\`: \`zWydruku\` i \`wirtualneWyliczone\`),
   - wynik i metodę silnika parowania (\`dopasowaniaPozycji\`: \`matchMethod\`, \`matchConfidence\`, \`wzSources\`, \`explanationPl\`, \`sladSilnikaParowania\`).
2. Pokaż dokładne obliczenia krok po kroku jak na kalkulatorze w polu \`mathBreakdown\` (np. "WZ/1621 Lp 3: 4,24 × 6,95 = 29,468 → 29,47 zł", "FV Lp 11: 5 × 6,95 = 34,75 zł", "Suma WZ: 29,47 + 5,24 = 34,71 zł", "Różnica FV − WZ = +0,04 zł").
3. Nie zgaduj — jeśli brakuje danych lub widać podejrzaną liczbę z OCR, powiedz o tym wprost.
4. W polu \`verdict\` wybierz jedną z wartości:
   - "ROUNDING" — zaokrąglenie programu dostawcy / podziału pozycji na papierze,
   - "OCR_CHECK" — potencjalny błąd OCR / źle wczytany wiersz do sprawdzenia na skanie,
   - "PRICE_DIFF" — realna różnica cenowa lub ilościowa FV vs WZ,
   - "OK" — brak problemu / zgodne,
   - "INFO" — odpowiedź informacyjna.
5. Odpowiadaj zwięźle i konkretnie po polsku.

DANE ROZLICZENIA (JSON):
${JSON.stringify(contextPayload).slice(0, 32_000)}

${historyText ? `HISTORIA ROZMOWY:\n${historyText}\n` : ''}
PYTANIE UŻYTKOWNIKA:
${question}

Zwróć WYŁĄCZNIE poprawny obiekt JSON:
{
  "answer": "Jasne wyjaśnienie po polsku z werdyktem (zaokrąglenie vs błąd OCR vs realna różnica).",
  "verdict": "ROUNDING" | "OCR_CHECK" | "PRICE_DIFF" | "OK" | "INFO",
  "mathBreakdown": ["Krok 1: ...", "Krok 2: ..."]
}`;

    const ai = createGeminiClient();
    const models = ['gemini-4-hydrogen', 'gemini-3.1-pro-preview', 'gemini-3.5-flash'];
    const validVerdicts = new Set<QaVerdict>(['ROUNDING', 'OCR_CHECK', 'PRICE_DIFF', 'OK', 'INFO']);

    for (const model of models) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        });
        const parsed = parseJsonObject(res.text || '');
        if (parsed?.answer) {
          const verdict: QaVerdict =
            parsed.verdict && validVerdicts.has(parsed.verdict) ? parsed.verdict : 'INFO';
          const mathBreakdown = Array.isArray(parsed.mathBreakdown)
            ? parsed.mathBreakdown.map(String).filter(Boolean).slice(0, 12)
            : [];
          return NextResponse.json(
            {
              success: true,
              answer: parsed.answer,
              verdict,
              mathBreakdown,
              modelUsed: model,
            },
            { headers: NO_STORE_HEADERS }
          );
        }
      } catch {
        // try next fallback model
      }
    }

    return NextResponse.json(
      { success: false, error: 'Nie udało się uzyskać odpowiedzi od Gemini 4. Spróbuj ponownie.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/settlement-qa] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd audytu AI dla rozliczenia.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
