import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import {
  buildPesamDisplayName,
  isOsAdmin,
  mapPesamRoleToOperatorRole,
  type OsAuthUserLike,
} from '@/lib/fintable/osAccess';
import { resolveServerOsActor } from '@/lib/fintable/server/osAuthServer';
import type { PesamOsUserSummary } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

export async function GET(req: Request) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;

  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('mode');
  const isRecipientsMode = mode === 'recipients';

  if (!isRecipientsMode && !actor.isAdmin) {
    return NextResponse.json(
      { success: false, error: 'Brak uprawnień do listy użytkowników PESAM.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const [usersSnap, rolesSnap, desktopsSnap, sitesSnap] = await Promise.all([
      adminDb.collection('users').get(),
      adminDb.collection('roles').get(),
      isRecipientsMode
        ? Promise.resolve(null)
        : adminDb.collection('qdlaty_os_desktops').select().get(),
      isRecipientsMode
        ? Promise.resolve(null)
        : adminDb.collection('sites').get(),
    ]);

    const siteNameMap = new Map<string, string>();
    const availableSites: Array<{ id: string; name: string }> = [];
    if (sitesSnap) {
      for (const s of sitesSnap.docs) {
        const sData = s.data() as { name?: string };
        const name = typeof sData.name === 'string' && sData.name.trim() ? sData.name.trim() : s.id;
        siteNameMap.set(s.id, name);
        availableSites.push({ id: s.id, name });
      }
      availableSites.sort((a, b) => a.name.localeCompare(b.name, 'pl'));
    }

    const rolesMap = new Map<
      string,
      { name: string; permissions: Record<string, boolean> }
    >();
    for (const d of rolesSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      rolesMap.set(d.id, {
        name: typeof data.name === 'string' ? data.name : d.id,
        permissions:
          data.permissions && typeof data.permissions === 'object'
            ? (data.permissions as Record<string, boolean>)
            : {},
      });
    }

    const desktopUids = new Set(desktopsSnap ? desktopsSnap.docs.map((d) => d.id) : []);

    const users: PesamOsUserSummary[] = usersSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const roleId = typeof data.roleId === 'string' ? data.roleId : '';
      const roleMeta = roleId ? rolesMap.get(roleId) : undefined;
      const roleName = roleMeta?.name ?? (roleId || 'Brak roli');

      const userLike: OsAuthUserLike = {
        uid: d.id,
        email: typeof data.email === 'string' ? data.email : '',
        firstName: typeof data.firstName === 'string' ? data.firstName : '',
        lastName: typeof data.lastName === 'string' ? data.lastName : '',
        roleId,
        roleName,
        rolePermissions: roleMeta?.permissions ?? {},
        permissionOverrides:
          data.permissionOverrides && typeof data.permissionOverrides === 'object'
            ? (data.permissionOverrides as Record<string, boolean>)
            : {},
      };

      const managedSiteIds = Array.isArray(data.managedSiteIds)
        ? Array.from(new Set(data.managedSiteIds.map(String).filter(Boolean)))
        : [];
      const managedSiteNames = managedSiteIds.map((id) => siteNameMap.get(id) ?? id);
      const assignedSitesArr = Array.isArray(data.assignedSites)
        ? data.assignedSites.map(String)
        : [];
      const fullSiteAccess = assignedSitesArr.includes('ALL');
      const rawFcmTokens = Array.isArray(data.fcmTokens) ? data.fcmTokens : [];
      const registeredDevices = rawFcmTokens
        .slice(0, 8)
        .map((entry, idx) => {
          if (typeof entry === 'string') {
            return { label: `Urządzenie Push #${idx + 1}`, platform: 'PUSH' };
          }
          if (entry && typeof entry === 'object') {
            const obj = entry as Record<string, unknown>;
            const platform =
              typeof obj.platform === 'string' && obj.platform.trim()
                ? obj.platform.trim()
                : typeof obj.os === 'string' && obj.os.trim()
                  ? obj.os.trim()
                  : 'Android / Push';
            const devName =
              typeof obj.deviceName === 'string' && obj.deviceName.trim()
                ? obj.deviceName.trim()
                : typeof obj.label === 'string' && obj.label.trim()
                  ? obj.label.trim()
                  : typeof obj.model === 'string' && obj.model.trim()
                    ? obj.model.trim()
                    : `Urządzenie ${platform}`;
            const updatedAtIso =
              typeof obj.updatedAt === 'string'
                ? obj.updatedAt
                : typeof obj.createdAt === 'string'
                  ? obj.createdAt
                  : undefined;
            return { label: devName, platform, ...(updatedAtIso ? { updatedAtIso } : {}) };
          }
          return null;
        })
        .filter((d): d is { label: string; platform: string; updatedAtIso?: string } => Boolean(d));

      return {
        uid: d.id,
        email: userLike.email ?? '',
        firstName: userLike.firstName ?? '',
        lastName: userLike.lastName ?? '',
        displayName: buildPesamDisplayName(userLike),
        roleId,
        roleName,
        operatorRole: mapPesamRoleToOperatorRole(userLike),
        isAdmin: isOsAdmin(userLike),
        hasDesktop: desktopUids.has(d.id),
        managedSiteIds,
        managedSiteNames,
        assignedSitesCount: assignedSitesArr.length,
        fullSiteAccess,
        registeredDevices,
      };
    });

    users.sort((a, b) => a.displayName.localeCompare(b.displayName, 'pl'));

    return NextResponse.json(
      { success: true, users, availableSites },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[os/users GET] error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać listy użytkowników PESAM.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Punktowa, bezpieczna aktualizacja WYŁĄCZNIE pola `managedSiteIds`
 * („Faktycznie zarządza budowami — podpisy i dokumenty”) w dokumencie użytkownika PESAM.
 * Role, wyjątki uprawnień i assignedSites pozostają w 100% nienaruszone.
 */
export async function PATCH(req: Request) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;

  if (!actor.isAdmin) {
    return NextResponse.json(
      { success: false, error: 'Tylko administrator może zmieniać przypisane budowy kierowników.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body = (await req.json()) as {
      uid?: unknown;
      managedSiteIds?: unknown;
    };

    const uid = typeof body.uid === 'string' ? body.uid.trim() : '';
    if (!uid) {
      return NextResponse.json(
        { success: false, error: 'Brak identyfikatora użytkownika (uid).' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!Array.isArray(body.managedSiteIds)) {
      return NextResponse.json(
        { success: false, error: 'Pole managedSiteIds musi być tablicą identyfikatorów budów.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const userRef = adminDb.collection('users').doc(uid);
    const [userSnap, sitesSnap] = await Promise.all([
      userRef.get(),
      adminDb.collection('sites').get(),
    ]);

    if (!userSnap.exists) {
      return NextResponse.json(
        { success: false, error: 'Nie znaleziono użytkownika w systemie PESAM.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const siteNameMap = new Map<string, string>();
    for (const s of sitesSnap.docs) {
      const sData = s.data() as { name?: string };
      siteNameMap.set(s.id, typeof sData.name === 'string' && sData.name.trim() ? sData.name.trim() : s.id);
    }

    const requestedIds = Array.from(
      new Set(body.managedSiteIds.map((v) => String(v ?? '').trim()).filter(Boolean))
    );
    const validIds = requestedIds.filter((id) => siteNameMap.has(id));
    const managedSiteNames = validIds.map((id) => siteNameMap.get(id) ?? id);

    // Punktowy zapis wyłącznie pola managedSiteIds — bez ruszania ról ani uprawnień PESAM!
    await userRef.update({ managedSiteIds: validIds });

    return NextResponse.json(
      { success: true, uid, managedSiteIds: validIds, managedSiteNames },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[os/users PATCH] error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zaktualizować przypisanych budów.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
