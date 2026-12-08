// src/lib/auth/api-auth.ts
//
// Wspólny helper weryfikacji tożsamości (Firebase Auth ID Token) dla endpointów API Biura i Placu.
// Obsługuje nagłówek `Authorization: Bearer <idToken>` oraz parametr/cookie `pesam_id_token`
// (dla podglądu plików w <iframe> / <img> w `/api/biuro/document-preview`).
// Tryb wymuszania: gdy `BIURO_STRICT_API_AUTH=true` odrzuca niezalogowane żądania kodem 401;
// w trybie domyślnym weryfikuje każdy przesłany token i loguje brak nagłówka, żeby nie zerwać
// starszych klientów przed pełną aktualizacją sesji.

import { NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';

export interface VerifiedApiActor {
  authenticated: boolean;
  uid: string | null;
  email: string | null;
  name: string | null;
  role: string | null;
}

function extractTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookieHeader = req.headers.get('cookie') || '';
  if (cookieHeader) {
    const match = cookieHeader.match(/(?:^|;\s*)pesam_id_token=([^;]+)/);
    if (match?.[1]) {
      return decodeURIComponent(match[1]);
    }
  }

  return null;
}

export async function verifyApiRequestAuth(
  req: Request,
  options?: { strict?: boolean }
): Promise<{ ok: true; actor: VerifiedApiActor } | { ok: false; response: NextResponse }> {
  const strictMode = options?.strict ?? process.env.BIURO_STRICT_API_AUTH === 'true';
  const token = extractTokenFromRequest(req);

  if (!token) {
    if (strictMode) {
      return {
        ok: false,
        response: NextResponse.json(
          { success: false, error: 'Brak autoryzacji (wymagany token Firebase Auth).' },
          { status: 401 }
        ),
      };
    }
    return {
      ok: true,
      actor: {
        authenticated: false,
        uid: null,
        email: null,
        name: null,
        role: null,
      },
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      ok: true,
      actor: {
        authenticated: true,
        uid: decoded.uid,
        email: decoded.email || null,
        name: (decoded.name as string | undefined) || decoded.email || null,
        role: (decoded.role as string | undefined) || null,
      },
    };
  } catch (err) {
    console.warn('[api-auth] Niepoprawny lub wygasły token Firebase Auth:', err instanceof Error ? err.message : err);
    if (strictMode) {
      return {
        ok: false,
        response: NextResponse.json(
          { success: false, error: 'Niepoprawny lub wygasły token sesji.' },
          { status: 401 }
        ),
      };
    }
    return {
      ok: true,
      actor: {
        authenticated: false,
        uid: null,
        email: null,
        name: null,
        role: null,
      },
    };
  }
}
