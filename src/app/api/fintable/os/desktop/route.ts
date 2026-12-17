import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import {
  getDefaultOsWidgetsForRole,
  getDefaultPermissionsForRole,
} from '@/lib/fintable/osDesktopEngine';
import { resolveServerOsActor } from '@/lib/fintable/server/osAuthServer';
import type {
  OsDesktopWidgetConfig,
  SignaturePolicyConfig,
  StoredOsDesktop,
} from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

export async function GET(req: Request) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;

  try {
    const [desktopSnap, policySnap] = await Promise.all([
      adminDb.collection('qdlaty_os_desktops').doc(actor.uid).get(),
      adminDb.collection('qdlaty_os_config').doc('signaturePolicy').get(),
    ]);

    const desktop = desktopSnap.exists
      ? (desktopSnap.data() as StoredOsDesktop)
      : null;
    const signaturePolicy = policySnap.exists
      ? (policySnap.data() as SignaturePolicyConfig)
      : null;

    return NextResponse.json(
      {
        success: true,
        desktop,
        signaturePolicy,
        isAdmin: actor.isAdmin,
        operator: actor.operator,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[os/desktop GET] error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać pulpitu QDŁATY OS.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PUT(req: Request) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;

  try {
    const body = (await req.json()) as {
      personalWidgets?: OsDesktopWidgetConfig[] | null;
      resetPersonal?: boolean;
    };

    const docRef = adminDb.collection('qdlaty_os_desktops').doc(actor.uid);
    const existingSnap = await docRef.get();
    const existing = existingSnap.exists
      ? (existingSnap.data() as StoredOsDesktop)
      : null;

    if (existing?.locked && !actor.isAdmin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Układ pulpitu został zablokowany przez administratora.',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const now = new Date().toISOString();
    const resetPersonal =
      body.resetPersonal === true || body.personalWidgets === null;

    if (!existing) {
      const initialDoc: StoredOsDesktop = {
        uid: actor.uid,
        widgets: getDefaultOsWidgetsForRole(actor.operator.role),
        permissions: getDefaultPermissionsForRole(actor.operator.role),
        visibleTabs: { settlements: actor.isAdmin },
        locked: false,
        updatedByUid: actor.uid,
        updatedAtIso: now,
        ...(!resetPersonal && Array.isArray(body.personalWidgets)
          ? {
              personalWidgets: body.personalWidgets,
              personalUpdatedAtIso: now,
            }
          : {}),
      };
      await docRef.set(initialDoc);
      return NextResponse.json(
        { success: true, desktop: initialDoc },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (resetPersonal) {
      await docRef.update({
        personalWidgets: FieldValue.delete(),
        personalUpdatedAtIso: FieldValue.delete(),
      });
      const { personalWidgets: _pw, personalUpdatedAtIso: _pu, ...rest } = existing;
      return NextResponse.json(
        { success: true, desktop: rest },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (!Array.isArray(body.personalWidgets)) {
      return NextResponse.json(
        { success: false, error: 'Nieprawidłowa lista okien pulpitu.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    await docRef.update({
      personalWidgets: body.personalWidgets,
      personalUpdatedAtIso: now,
    });

    const updated: StoredOsDesktop = {
      ...existing,
      personalWidgets: body.personalWidgets,
      personalUpdatedAtIso: now,
    };

    return NextResponse.json(
      { success: true, desktop: updated },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[os/desktop PUT] error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zapisać układu pulpitu.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
