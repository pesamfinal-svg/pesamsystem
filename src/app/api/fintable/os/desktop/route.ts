import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import {
  OS_DESKTOP_LAYOUT_VERSION,
  getDefaultOsWidgetsForRole,
  getDefaultPermissionsForRole,
} from '@/lib/fintable/osDesktopEngine';
import { resolveServerOsActor } from '@/lib/fintable/server/osAuthServer';
import { DirectorSheetPrefsSchema } from '@/lib/fintable/directorMacroSchema';
import type {
  DirectorSheetUserPreferences,
  OsDesktopPage,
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
      personalPages?: OsDesktopPage[] | null;
      directorSheetPrefs?: DirectorSheetUserPreferences | null;
      resetPersonal?: boolean;
    };

    const docRef = adminDb.collection('qdlaty_os_desktops').doc(actor.uid);
    const existingSnap = await docRef.get();
    const existing = existingSnap.exists
      ? (existingSnap.data() as StoredOsDesktop)
      : null;

    // Zapis preferencji rozmiaru / układu arkusza Dyrekcji działa niezależnie od blokady widgetów pulpitu
    if (body.directorSheetPrefs && !body.personalWidgets && !body.personalPages && !body.resetPersonal) {
      const prefsParsed = DirectorSheetPrefsSchema.safeParse(body.directorSheetPrefs);
      if (!prefsParsed.success) {
        return NextResponse.json(
          { success: false, error: 'Nieprawidłowe ustawienia arkusza Dyrekcji.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const mergedPrefs: DirectorSheetUserPreferences = {
        ...(existing?.directorSheetPrefs ?? {}),
        ...prefsParsed.data,
      };
      const nowPrefs = new Date().toISOString();
      if (!existing) {
        const initialDoc: StoredOsDesktop = {
          uid: actor.uid,
          widgets: getDefaultOsWidgetsForRole(actor.operator.role),
          layoutVersion: OS_DESKTOP_LAYOUT_VERSION,
          permissions: getDefaultPermissionsForRole(actor.operator.role),
          visibleTabs: { settlements: actor.isAdmin },
          locked: false,
          updatedByUid: actor.uid,
          updatedAtIso: nowPrefs,
          directorSheetPrefs: mergedPrefs,
        };
        await docRef.set(initialDoc);
        return NextResponse.json(
          { success: true, desktop: initialDoc },
          { headers: NO_STORE_HEADERS }
        );
      }
      await docRef.set({ directorSheetPrefs: mergedPrefs, personalUpdatedAtIso: nowPrefs }, { merge: true });
      return NextResponse.json(
        { success: true, desktop: { ...existing, directorSheetPrefs: mergedPrefs } },
        { headers: NO_STORE_HEADERS }
      );
    }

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
      body.resetPersonal === true ||
      (body.personalWidgets === null && body.personalPages == null);

    if (!existing) {
      const initialDoc: StoredOsDesktop = {
        uid: actor.uid,
        widgets: getDefaultOsWidgetsForRole(actor.operator.role),
        layoutVersion: OS_DESKTOP_LAYOUT_VERSION,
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
        ...(!resetPersonal && Array.isArray(body.personalPages)
          ? {
              personalPages: body.personalPages,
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
        personalPages: FieldValue.delete(),
        personalUpdatedAtIso: FieldValue.delete(),
      });
      const {
        personalWidgets: _pw,
        personalPages: _pp,
        personalUpdatedAtIso: _pu,
        ...rest
      } = existing;
      return NextResponse.json(
        { success: true, desktop: rest },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (!Array.isArray(body.personalWidgets) && !Array.isArray(body.personalPages)) {
      return NextResponse.json(
        { success: false, error: 'Nieprawidłowa lista okien lub pulpitów.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const patch: Record<string, unknown> = {
      personalUpdatedAtIso: now,
      layoutVersion: OS_DESKTOP_LAYOUT_VERSION,
    };
    if (Array.isArray(body.personalWidgets)) patch.personalWidgets = body.personalWidgets;
    if (Array.isArray(body.personalPages)) patch.personalPages = body.personalPages;

    await docRef.update(patch);

    const updated: StoredOsDesktop = {
      ...existing,
      layoutVersion: OS_DESKTOP_LAYOUT_VERSION,
      ...(Array.isArray(body.personalWidgets) ? { personalWidgets: body.personalWidgets } : {}),
      ...(Array.isArray(body.personalPages) ? { personalPages: body.personalPages } : {}),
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
