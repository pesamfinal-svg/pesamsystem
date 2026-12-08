// src/lib/biuro/google-drive-storage.ts
//
// Integracja ze zwykłym Google Drive (@gmail.com) przez OAuth2 Refresh Token
// zapisywany w Firestore (`settings/biuro_google_drive`) lub w zmiennych ENV.
// Struktura archiwum HD: `{RootFolder} / {YYYY-MM} / {WZ | FAKTURY} / {plik}`.
// Używa natywnego `fetch` (Node 20+) i Google Drive REST API v3 — zero ciężkich zależności.

import { adminDb } from '@/lib/firebase/admin';

export interface GoogleDriveConfigDoc {
  enabled: boolean;
  refresh_token?: string | null;
  root_folder_id?: string | null;
  account_email?: string | null;
  connected_at?: string | null;
  updated_at?: string | null;
}

export interface DriveUploadResult {
  driveFileId: string;
  webViewLink: string | null;
  folderId: string;
}

const DRIVE_CONFIG_DOC = 'settings/biuro_google_drive';
const folderIdCache = new Map<string, string>();

export function extractDriveFolderId(input: string | null | undefined): string | null {
  const raw = (input || '').trim();
  if (!raw) return null;
  const fromUrl = raw.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (fromUrl?.[1]) return fromUrl[1];
  const fromIdParam = raw.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (fromIdParam?.[1]) return fromIdParam[1];
  if (/^[a-zA-Z0-9_-]{10,}$/.test(raw)) return raw;
  return null;
}

export async function loadGoogleDriveConfig(): Promise<GoogleDriveConfigDoc> {
  const envRefresh = process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim() || null;
  const envFolder = extractDriveFolderId(process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID);

  try {
    const snap = await adminDb.doc(DRIVE_CONFIG_DOC).get();
    if (snap.exists) {
      const data = snap.data() as GoogleDriveConfigDoc;
      return {
        enabled: Boolean(data.enabled && (data.refresh_token || envRefresh)),
        refresh_token: data.refresh_token || envRefresh,
        root_folder_id: data.root_folder_id || envFolder,
        account_email: data.account_email || null,
        connected_at: data.connected_at || null,
        updated_at: data.updated_at || null,
      };
    }
  } catch {
    // fallback to ENV
  }

  return {
    enabled: Boolean(envRefresh),
    refresh_token: envRefresh,
    root_folder_id: envFolder,
    account_email: null,
  };
}

async function getAccessTokenFromRefresh(refreshToken: string): Promise<string> {
  const clientId = process.env.GOOGLE_DRIVE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_DRIVE_OAUTH_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error(
      'Brak zmiennych GOOGLE_DRIVE_OAUTH_CLIENT_ID / GOOGLE_DRIVE_OAUTH_CLIENT_SECRET w konfiguracji serwera.'
    );
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  const json = (await res.json()) as { access_token?: string; error?: string; error_description?: string };
  if (!res.ok || !json.access_token) {
    throw new Error(`OAuth2 Google Drive token error: ${json.error_description || json.error || res.status}`);
  }
  return json.access_token;
}

async function ensureSubfolder(
  accessToken: string,
  parentId: string,
  folderName: string
): Promise<string> {
  const cacheKey = `${parentId}::${folderName}`;
  const cached = folderIdCache.get(cacheKey);
  if (cached) return cached;

  const escapedName = folderName.replace(/'/g, "\\'");
  const q = encodeURIComponent(
    `name = '${escapedName}' and mimeType = 'application/vnd.google-apps.folder' and '${parentId}' in parents and trashed = false`
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=1`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (searchRes.ok) {
    const data = (await searchRes.json()) as { files?: Array<{ id: string }> };
    if (data.files && data.files[0]?.id) {
      folderIdCache.set(cacheKey, data.files[0].id);
      return data.files[0].id;
    }
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId],
    }),
  });
  const created = (await createRes.json()) as { id?: string; error?: { message?: string } };
  if (!createRes.ok || !created.id) {
    throw new Error(`Nie udało się utworzyć folderu "${folderName}" na Google Drive: ${created.error?.message || createRes.status}`);
  }
  folderIdCache.set(cacheKey, created.id);
  return created.id;
}

/**
 * Zapisuje pełny Oryginał HD w folderze `{Root} / {YYYY-MM} / {WZ|FAKTURY}` na Waszym Google Drive.
 * Zwraca `null`, jeśli integracja Google Drive nie została jeszcze podpięta.
 */
export async function uploadHdOriginalToGoogleDrive(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  docType: string;
  yyyyMm?: string;
}): Promise<DriveUploadResult | null> {
  const cfg = await loadGoogleDriveConfig();
  if (!cfg.enabled || !cfg.refresh_token) {
    return null;
  }

  const accessToken = await getAccessTokenFromRefresh(cfg.refresh_token);
  const rootParent = cfg.root_folder_id || 'root';
  const baseFolderId = cfg.root_folder_id
    ? rootParent
    : await ensureSubfolder(accessToken, 'root', 'PESAM_Dokumenty_HD');

  const monthFolder = await ensureSubfolder(
    accessToken,
    baseFolderId,
    params.yyyyMm || new Date().toISOString().slice(0, 7)
  );
  const kindFolder = await ensureSubfolder(
    accessToken,
    monthFolder,
    params.docType === 'FAKTURA' || params.docType === 'FAKTURA_KORYGUJACA' ? 'FAKTURY' : 'WZ'
  );

  const boundary = `pesam_hd_${Date.now().toString(36)}`;
  const metadata = JSON.stringify({
    name: params.fileName,
    parents: [kindFolder],
  });

  const head = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${params.mimeType || 'image/jpeg'}\r\n\r\n`,
    'utf-8'
  );
  const tail = Buffer.from(`\r\n--${boundary}--`, 'utf-8');
  const multipartBody = Buffer.concat([head, params.buffer, tail]);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
        'Content-Length': String(multipartBody.length),
      },
      body: multipartBody,
    }
  );

  const uploaded = (await uploadRes.json()) as {
    id?: string;
    webViewLink?: string;
    error?: { message?: string };
  };
  if (!uploadRes.ok || !uploaded.id) {
    throw new Error(`Błąd zapisu pliku na Google Drive: ${uploaded.error?.message || uploadRes.status}`);
  }

  return {
    driveFileId: uploaded.id,
    webViewLink: uploaded.webViewLink || null,
    folderId: kindFolder,
  };
}

/**
 * Pobiera oryginalny plik HD z Google Drive po `driveFileId` (do Split-View i Ślepego Re-OCR HD).
 */
export async function downloadHdOriginalFromGoogleDrive(
  driveFileId: string
): Promise<{ buffer: Buffer; mimeType: string; fileName: string } | null> {
  const cfg = await loadGoogleDriveConfig();
  if (!cfg.enabled || !cfg.refresh_token || !driveFileId) {
    return null;
  }

  const accessToken = await getAccessTokenFromRefresh(cfg.refresh_token);
  const [metaRes, mediaRes] = await Promise.all([
    fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?fields=name,mimeType`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
    fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
  ]);

  if (!mediaRes.ok) {
    return null;
  }

  const meta = metaRes.ok
    ? ((await metaRes.json()) as { name?: string; mimeType?: string })
    : {};
  const arrBuf = await mediaRes.arrayBuffer();

  return {
    buffer: Buffer.from(arrBuf),
    mimeType: meta.mimeType || mediaRes.headers.get('content-type') || 'image/jpeg',
    fileName: meta.name || `${driveFileId}.jpg`,
  };
}
