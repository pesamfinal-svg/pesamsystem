// src/app/api/biuro/e2e-seed/route.ts
//
// Endpoint szybkiego generowania i czyszczenia deterministycznego pakietu testowego E2E w Firestore:
// - POST { monthKey?: 'YYYY-MM' } -> wgrywa 10 scenariuszy przez prawdziwe silniki PESAM i zwraca wynik Wyroczni
// - DELETE -> usuwa wyłącznie rekordy z flagą `is_e2e_test_seed === true`

import { NextResponse } from 'next/server';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { clearE2eSeedData, runE2eSeedAndVerify } from '@/lib/biuro/e2e-db-seeder';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    let monthKey: string | undefined;
    let mode: 'DETERMINISTIC' | 'AI_GEMINI' = 'DETERMINISTIC';
    let customPrompt: string | undefined;
    try {
      const text = await req.text();
      if (text) {
        const body = JSON.parse(text);
        if (typeof body?.monthKey === 'string') {
          monthKey = body.monthKey.trim();
        }
        if (body?.mode === 'AI_GEMINI') {
          mode = 'AI_GEMINI';
        }
        if (typeof body?.customPrompt === 'string') {
          customPrompt = body.customPrompt.trim();
        }
      }
    } catch {
      // empty body -> default month
    }

    const summary = await runE2eSeedAndVerify({ monthKey, mode, customPrompt });
    return NextResponse.json({ success: true, summary });
  } catch (err: unknown) {
    console.error('[API /api/biuro/e2e-seed POST] Error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd generowania danych testowych E2E.',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const deletedCounts = await clearE2eSeedData();
    return NextResponse.json({ success: true, deletedCounts });
  } catch (err: unknown) {
    console.error('[API /api/biuro/e2e-seed DELETE] Error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd usuwania danych testowych E2E.',
      },
      { status: 500 }
    );
  }
}
