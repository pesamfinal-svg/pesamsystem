// src/app/api/biuro/google-drive/auth/route.ts
//
// Jednorazowe podpięcie zwykłego Google Drive (@gmail.com) przez OAuth2 w Ustawieniach Biura.
// - GET -> zwraca status połączenia lub obsługuje callback OAuth2 (?code=...)
// - POST -> zapisuje ID/link głównego folderu archiwum na Google Drive

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { extractDriveFolderId, loadGoogleDriveConfig } from '@/lib/biuro/google-drive-storage';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DRIVE_CONFIG_DOC = 'settings/biuro_google_drive';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const action = url.searchParams.get('action');

  const clientId = process.env.GOOGLE_DRIVE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_DRIVE_OAUTH_CLIENT_SECRET?.trim();
  const redirectUri = `${url.origin}/api/biuro/google-drive/auth`;

  // 1. Callback z Google OAuth2 (wymiana code -> refresh_token)
  if (code) {
    if (!clientId || !clientSecret) {
      return NextResponse.json(
        { success: false, error: 'Brak GOOGLE_DRIVE_OAUTH_CLIENT_ID / SECRET na serwerze.' },
        { status: 500 }
      );
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      return NextResponse.json(
        { success: false, error: tokenJson.error_description || tokenJson.error || 'Błąd OAuth2 Google Drive' },
        { status: 400 }
      );
    }

    let accountEmail: string | null = null;
    try {
      const aboutRes = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      if (aboutRes.ok) {
        const about = (await aboutRes.json()) as { user?: { emailAddress?: string } };
        accountEmail = about.user?.emailAddress || null;
      }
    } catch {
      // ignore
    }

    const nowIso = new Date().toISOString();
    await adminDb.doc(DRIVE_CONFIG_DOC).set(
      {
        enabled: true,
        ...(tokenJson.refresh_token ? { refresh_token: tokenJson.refresh_token } : {}),
        ...(accountEmail ? { account_email: accountEmail } : {}),
        connected_at: nowIso,
        updated_at: nowIso,
      },
      { merge: true }
    );

    return NextResponse.redirect(`${url.origin}/dashboard/biuro?driveConnected=1`);
  }

  // 2. Przekierowanie do ekranu zgody Google
  if (action === 'connect') {
    if (!clientId) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Ustaw zmienne GOOGLE_DRIVE_OAUTH_CLIENT_ID oraz GOOGLE_DRIVE_OAUTH_CLIENT_SECRET w konfiguracji projektu (Google Cloud Console -> API i usługi -> Dane logowania -> Identyfikator klienta OAuth 2.0).',
        },
        { status: 400 }
      );
    }

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'https://www.googleapis.com/auth/drive.file');
    authUrl.searchParams.set('access_type', 'offline');
    authUrl.searchParams.set('prompt', 'consent');
    return NextResponse.redirect(authUrl.toString());
  }

  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  const cfg = await loadGoogleDriveConfig();
  return NextResponse.json({
    success: true,
    oauth_configured: Boolean(clientId && clientSecret),
    connected: Boolean(cfg.enabled && cfg.refresh_token),
    account_email: cfg.account_email || null,
    root_folder_id: cfg.root_folder_id || null,
    connected_at: cfg.connected_at || null,
    connect_url: `${url.origin}/api/biuro/google-drive/auth?action=connect`,
  });
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as { root_folder_url_or_id?: string; disconnect?: boolean };

    if (body.disconnect) {
      await adminDb.doc(DRIVE_CONFIG_DOC).set(
        { enabled: false, refresh_token: null, updated_at: new Date().toISOString() },
        { merge: true }
      );
      return NextResponse.json({ success: true, connected: false });
    }

    const folderId = extractDriveFolderId(body.root_folder_url_or_id);
    if (!folderId) {
      return NextResponse.json(
        { success: false, error: 'Podaj poprawny link do folderu Google Drive lub jego ID.' },
        { status: 400 }
      );
    }

    await adminDb.doc(DRIVE_CONFIG_DOC).set(
      { root_folder_id: folderId, updated_at: new Date().toISOString() },
      { merge: true }
    );

    return NextResponse.json({ success: true, root_folder_id: folderId });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Błąd konfiguracji Google Drive.' },
      { status: 500 }
    );
  }
}
