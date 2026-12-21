import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import { resolveServerOsActor } from '@/lib/fintable/server/osAuthServer';
import { OS_DESKTOP_LAYOUT_VERSION } from '@/lib/fintable/osDesktopEngine';
import type {
  OperatorPermissions,
  OsDesktopPage,
  OsDesktopWidgetConfig,
  OsFunctionalRole,
  OsVisibleTabs,
  SignaturePolicyConfig,
  StoredOsDesktop,
} from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

export async function GET(
  req: Request,
  context: { params: Promise<{ uid: string }> }
) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;

  if (!actor.isAdmin) {
    return NextResponse.json(
      { success: false, error: 'Tylko administrator może przeglądać pulpity innych osób.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const { uid } = await context.params;
  const targetUid = decodeURIComponent(uid || '').trim();
  if (!targetUid) {
    return NextResponse.json(
      { success: false, error: 'Brak UID użytkownika.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const snap = await adminDb.collection('qdlaty_os_desktops').doc(targetUid).get();
    return NextResponse.json(
      {
        success: true,
        desktop: snap.exists ? (snap.data() as StoredOsDesktop) : null,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[os/desktop/[uid] GET] error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać pulpitu użytkownika.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ uid: string }> }
) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;

  if (!actor.isAdmin) {
    return NextResponse.json(
      { success: false, error: 'Tylko administrator może ustawiać pulpit startowy innych osób.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const { uid } = await context.params;
  const targetUid = decodeURIComponent(uid || '').trim();
  if (!targetUid) {
    return NextResponse.json(
      { success: false, error: 'Brak UID użytkownika.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body = (await req.json()) as {
      widgets?: OsDesktopWidgetConfig[];
      pages?: OsDesktopPage[];
      osRoles?: OsFunctionalRole[];
      permissions?: OperatorPermissions;
      visibleTabs?: OsVisibleTabs;
      locked?: boolean;
      resetPersonalWidgets?: boolean;
      signaturePolicy?: SignaturePolicyConfig;
    };

    const docRef = adminDb.collection('qdlaty_os_desktops').doc(targetUid);
    const existingSnap = await docRef.get();
    const existing = existingSnap.exists
      ? (existingSnap.data() as StoredOsDesktop)
      : null;

    const now = new Date().toISOString();

    if (body.signaturePolicy && typeof body.signaturePolicy === 'object') {
      await adminDb
        .collection('qdlaty_os_config')
        .doc('signaturePolicy')
        .set({
          ...body.signaturePolicy,
          updatedByUid: actor.uid,
          updatedAtIso: now,
        });
    }

    if (
      !Array.isArray(body.widgets) &&
      !Array.isArray(body.pages) &&
      !Array.isArray(body.osRoles) &&
      !body.permissions &&
      !body.visibleTabs &&
      typeof body.locked !== 'boolean'
    ) {
      return NextResponse.json(
        { success: true, desktop: existing },
        { headers: NO_STORE_HEADERS }
      );
    }

    const nextDoc: StoredOsDesktop = {
      uid: targetUid,
      widgets: Array.isArray(body.widgets)
        ? body.widgets
        : existing?.widgets ?? [],
      layoutVersion: OS_DESKTOP_LAYOUT_VERSION,
      ...(Array.isArray(body.pages)
        ? { pages: body.pages }
        : Array.isArray(existing?.pages)
          ? { pages: existing.pages }
          : {}),
      ...(Array.isArray(body.osRoles)
        ? { osRoles: body.osRoles }
        : Array.isArray(existing?.osRoles)
          ? { osRoles: existing.osRoles }
          : {}),
      permissions: body.permissions ?? existing?.permissions ?? ({} as OperatorPermissions),
      visibleTabs: body.visibleTabs ?? existing?.visibleTabs ?? { settlements: false },
      locked:
        typeof body.locked === 'boolean'
          ? body.locked
          : Boolean(existing?.locked),
      updatedByUid: actor.uid,
      updatedAtIso: now,
      ...(existing?.personalWidgets && !body.resetPersonalWidgets
        ? {
            personalWidgets: existing.personalWidgets,
            ...(existing.personalUpdatedAtIso
              ? { personalUpdatedAtIso: existing.personalUpdatedAtIso }
              : {}),
          }
        : {}),
      ...(existing?.personalPages && !body.resetPersonalWidgets
        ? {
            personalPages: existing.personalPages,
          }
        : {}),
    };

    await docRef.set(nextDoc);
    if (body.resetPersonalWidgets && (existing?.personalWidgets || existing?.personalPages)) {
      await docRef.update({
        personalWidgets: FieldValue.delete(),
        personalPages: FieldValue.delete(),
        personalUpdatedAtIso: FieldValue.delete(),
      });
    }

    return NextResponse.json(
      { success: true, desktop: nextDoc },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[os/desktop/[uid] PUT] error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zapisać pulpitu startowego.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
