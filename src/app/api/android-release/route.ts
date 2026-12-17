// src/app/api/android-release/route.ts
//
// Centrum dystrybucji aplikacji Android PESAM PLAC (.apk):
// - GET: zwraca metadane najnowszej opublikowanej wersji (versionCode, versionName, releaseNotes, downloadUrl)
//        dla auto-aktualizacji w aplikacji Android oraz modala w Biurze.
// - GET ?download=1: pobiera plik .apk bezpośrednio z Firebase Storage z nagłówkiem
//        application/vnd.android.package-archive.
// - POST: (tylko Biuro / Szef / Admin) wgrywa nowy plik .apk do Firebase Storage i aktualizuje
//        metadane wersji w Firestore (`system_settings/android_apk_release`).

import { NextResponse } from 'next/server';
import { adminDb, adminStorage } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { hasPermission } from '@/lib/auth/permissions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };
const RELEASE_DOC_PATH = 'system_settings/android_apk_release';
const MAX_APK_BYTES = 150 * 1024 * 1024; // 150 MB

export interface AndroidReleaseMetadata {
  versionCode: number;
  versionName: string;
  releaseNotes: string;
  fileName: string;
  fileSizeBytes: number;
  storagePath: string;
  updatedAtIso: string;
  uploadedByUid: string;
  uploadedByName: string;
}

async function resolveAdminActor(
  req: Request
): Promise<
  | { ok: true; actor: { uid: string; fullName: string; email: string } }
  | { ok: false; response: NextResponse }
> {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth;

  if (!auth.actor.authenticated || !auth.actor.uid) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Wymagane zalogowanie.' },
        { status: 401, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const uid = auth.actor.uid;
  const userSnap = await adminDb.collection('users').doc(uid).get();
  if (!userSnap.exists) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Nie znaleziono profilu użytkownika.' },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const userData = userSnap.data() as Record<string, unknown>;
  const roleId = typeof userData.roleId === 'string' ? userData.roleId : '';
  let roleName = '';
  let rolePerms: Record<string, boolean> = {};

  if (roleId) {
    const roleSnap = await adminDb.collection('roles').doc(roleId).get();
    if (roleSnap.exists) {
      const roleData = roleSnap.data() as Record<string, unknown>;
      roleName = typeof roleData.name === 'string' ? roleData.name : '';
      if (roleData.permissions && typeof roleData.permissions === 'object') {
        rolePerms = roleData.permissions as Record<string, boolean>;
      }
    }
  }

  const overrides =
    userData.permissionOverrides && typeof userData.permissionOverrides === 'object'
      ? (userData.permissionOverrides as Record<string, boolean>)
      : {};

  const isBiuroOrBoss =
    roleId === 'admin' ||
    roleName.toLowerCase().includes('admin') ||
    hasPermission('manageUsers', rolePerms, overrides) ||
    hasPermission('manageRoles', rolePerms, overrides) ||
    hasPermission('wzCreateDelivery', rolePerms, overrides) ||
    hasPermission('viewDirectorDashboard', rolePerms, overrides) ||
    hasPermission('manageProjectCloseouts', rolePerms, overrides);

  if (!isBiuroOrBoss) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          error: 'Brak uprawnień. Publikować nowe wersje APK mogą wyłącznie Biuro / Szef / Admin.',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const firstName = typeof userData.firstName === 'string' ? userData.firstName.trim() : '';
  const lastName = typeof userData.lastName === 'string' ? userData.lastName.trim() : '';
  const fullName =
    [firstName, lastName].filter(Boolean).join(' ').trim() ||
    auth.actor.name ||
    auth.actor.email ||
    'Administrator';

  return {
    ok: true,
    actor: {
      uid,
      fullName,
      email: (typeof userData.email === 'string' ? userData.email : auth.actor.email) || '',
    },
  };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const wantDownload = searchParams.get('download') === '1';

    const snap = await adminDb.doc(RELEASE_DOC_PATH).get();
    const release = snap.exists ? (snap.data() as AndroidReleaseMetadata) : null;

    if (wantDownload) {
      if (!release?.storagePath || !release.storagePath.startsWith('android_releases/')) {
        return NextResponse.json(
          { success: false, error: 'Brak opublikowanego pliku APK.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
      const file = adminStorage.bucket(bucketName).file(release.storagePath);
      const [exists] = await file.exists();
      if (!exists) {
        return NextResponse.json(
          { success: false, error: 'Plik APK nie został odnaleziony w Storage.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const [buffer] = await file.download();
      const safeDownloadName = `pesamplac-v${String(release.versionName || release.versionCode).replace(/[^a-zA-Z0-9._-]/g, '_')}.apk`;

      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.android.package-archive',
          'Content-Disposition': `attachment; filename="${safeDownloadName}"`,
          'Content-Length': String(buffer.length),
          'Cache-Control': 'no-store, max-age=0',
        },
      });
    }

    if (!release) {
      return NextResponse.json(
        {
          success: true,
          release: null,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        release: {
          versionCode: Number(release.versionCode || 0),
          versionName: String(release.versionName || ''),
          releaseNotes: String(release.releaseNotes || ''),
          fileName: String(release.fileName || 'pesamplac.apk'),
          fileSizeBytes: Number(release.fileSizeBytes || 0),
          updatedAtIso: String(release.updatedAtIso || ''),
          uploadedByName: String(release.uploadedByName || ''),
          downloadUrl: '/api/android-release?download=1',
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/android-release GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać informacji o wersji APK.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const resolved = await resolveAdminActor(req);
  if (!resolved.ok) return resolved.response;
  const { actor } = resolved;

  try {
    const contentType = req.headers.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      return NextResponse.json(
        { success: false, error: 'Wymagane żądanie multipart/form-data z plikiem .apk.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const rawVersionCode = String(formData.get('versionCode') || '').trim();
    const versionName = String(formData.get('versionName') || '').trim().slice(0, 40);
    const releaseNotes = String(formData.get('releaseNotes') || '').trim().slice(0, 1500);

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { success: false, error: 'Wybierz plik .apk do wgrania.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    if (!file.name.toLowerCase().endsWith('.apk')) {
      return NextResponse.json(
        { success: false, error: 'Dozwolone są wyłącznie pliki z rozszerzeniem .apk.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    if (file.size > MAX_APK_BYTES) {
      return NextResponse.json(
        { success: false, error: 'Plik APK jest zbyt duży (maksymalnie 150 MB).' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const versionCode = Number.parseInt(rawVersionCode, 10);
    if (!Number.isFinite(versionCode) || versionCode < 1 || versionCode > 999999) {
      return NextResponse.json(
        { success: false, error: 'Podaj poprawny numer wersji (versionCode, np. 3).' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    if (!versionName) {
      return NextResponse.json(
        { success: false, error: 'Podaj nazwę wersji (versionName, np. 2.1.0).' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
    const bucket = adminStorage.bucket(bucketName);
    const safeVersion = versionName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `android_releases/pesamplac_v${versionCode}_${safeVersion}_${Date.now()}.apk`;
    const buffer = Buffer.from(await file.arrayBuffer());

    await bucket.file(storagePath).save(buffer, {
      contentType: 'application/vnd.android.package-archive',
      resumable: false,
    });

    const nowIso = new Date().toISOString();
    const metadata: AndroidReleaseMetadata = {
      versionCode,
      versionName,
      releaseNotes,
      fileName: file.name,
      fileSizeBytes: buffer.length,
      storagePath,
      updatedAtIso: nowIso,
      uploadedByUid: actor.uid,
      uploadedByName: actor.fullName,
    };

    await adminDb.doc(RELEASE_DOC_PATH).set(metadata, { merge: true });

    return NextResponse.json(
      {
        success: true,
        release: {
          versionCode: metadata.versionCode,
          versionName: metadata.versionName,
          releaseNotes: metadata.releaseNotes,
          fileName: metadata.fileName,
          fileSizeBytes: metadata.fileSizeBytes,
          updatedAtIso: metadata.updatedAtIso,
          uploadedByName: metadata.uploadedByName,
          downloadUrl: '/api/android-release?download=1',
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/android-release POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zapisać nowej wersji APK.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
