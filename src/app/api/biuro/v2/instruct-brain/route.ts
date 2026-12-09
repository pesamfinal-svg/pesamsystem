// src/app/api/biuro/v2/instruct-brain/route.ts
//
// Bezpośrednie polecenie Moniki do Mózgu Koordynatora na otwartej fakturze w Messengerze:
// Monika pisze własnymi słowami (np. "to są pustaki z tamtego CMR-a od Marka",
// "rozlicz z umową Ryszarda", "Stomil to nasza budowa Dębica HB 400"),
// a Mózg rozsyła zadania subagentom, znajduje właściwe dokumenty, sprawdza matematykę
// w Krytyku 0 zł, zapisuje wyuczony kontekst i zwraca gotowe spięcie do 1-kliku.

import { NextResponse } from 'next/server';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { runInteractiveBrainWithMonikaInstruction } from '@/lib/biuro/v2/site-brain-coordinator.agent';

export const runtime = 'nodejs';
export const maxDuration = 180;

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      sourceCollection?: 'reconciled_invoices' | 'biuro_recovery_queue';
      sourceDocId?: string;
      monikaInstruction?: string;
    };

    const sourceCollection =
      body.sourceCollection === 'biuro_recovery_queue'
        ? 'biuro_recovery_queue'
        : 'reconciled_invoices';
    const sourceDocId = String(body.sourceDocId || '').trim();
    const monikaInstruction = String(body.monikaInstruction || '').trim();

    if (!sourceDocId || !monikaInstruction) {
      return NextResponse.json(
        {
          success: false,
          error: 'Podaj identyfikator dokumentu oraz wiadomość/wskazówkę dla Mózgu.',
        },
        { status: 400 }
      );
    }

    const res = await runInteractiveBrainWithMonikaInstruction({
      sourceCollection,
      sourceDocId,
      monikaInstruction,
    });

    if (!res.success) {
      return NextResponse.json(res, { status: 404 });
    }

    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd wykonania polecenia przez Mózg V2.',
      },
      { status: 500 }
    );
  }
}
