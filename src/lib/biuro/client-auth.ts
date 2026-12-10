// src/lib/biuro/client-auth.ts
'use client';

import { auth } from '@/lib/firebase/config';

/**
 * Buduje nagłówki HTTP dla wywołań `/api/biuro/*` z aktualnym tokenem Firebase ID.
 * Zapobiega cichym błędom 401 w trybie `BIURO_STRICT_API_AUTH=true`.
 */
export async function getBiuroAuthHeaders(
  extra?: Record<string, string>
): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...(extra || {}) };
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Brak aktywnego tokenu w chwili wywołania — backend zadecyduje wg polityki auth
  }
  return headers;
}
