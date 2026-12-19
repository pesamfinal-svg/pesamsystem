// src/app/api/plac/fcm-token/route.ts
//
// Zapisuje i odświeża token FCM urządzenia Android kierowcy w dokumencie `users/{uid}.fcmTokens`,
// umożliwiając Biuru zdalne wywołanie cichej synchronizacji (Push „Pobierz dane”).

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface StoredFcmToken {
  token: string;
  deviceModel?: string;
  updatedAtIso: string;
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  const uid = auth.actor.uid;
  if (!uid) {
    return NextResponse.json(
      { success: false, error: 'Wymagane zalogowanie.' },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      token?: string;
      deviceModel?: string;
    };
    const token = String(body.token || '').trim();
    if (token.length < 20) {
      return NextResponse.json(
        { success: false, error: 'Nieprawidłowy token FCM.' },
        { status: 400 }
      );
    }

    const userRef = adminDb.collection('users').doc(uid);
    const snap = await userRef.get();
    const existingRaw = snap.exists ? snap.data()?.fcmTokens : [];
    const existing: StoredFcmToken[] = Array.isArray(existingRaw)
      ? existingRaw.filter(
          (t): t is StoredFcmToken =>
            Boolean(t && typeof t === 'object' && typeof (t as StoredFcmToken).token === 'string')
        )
      : [];

    const nowIso = new Date().toISOString();
    const filtered = existing.filter((item) => item.token !== token);
    const updated: StoredFcmToken[] = [
      {
        token,
        ...(body.deviceModel ? { deviceModel: String(body.deviceModel).slice(0, 80) } : {}),
        updatedAtIso: nowIso,
      },
      ...filtered,
    ].slice(0, 5);

    await userRef.set({ fcmTokens: updated, fcmUpdatedAtIso: nowIso }, { merge: true });
    return NextResponse.json({ success: true, tokenCount: updated.length });
  } catch (error) {
    console.error('[POST /api/plac/fcm-token] Error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Błąd zapisu tokenu FCM.' },
      { status: 500 }
    );
  }
}
