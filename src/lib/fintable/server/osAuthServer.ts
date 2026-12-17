import { NextResponse } from 'next/server';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { adminDb } from '@/lib/firebase/admin';
import {
  isOsAdmin,
  pesamUserToOperator,
  type OsAuthUserLike,
} from '@/lib/fintable/osAccess';
import type { OperatorProfile } from '@/lib/fintable/types';

export interface ResolvedServerOsActor {
  ok: true;
  uid: string;
  isAdmin: boolean;
  operator: OperatorProfile;
  userLike: OsAuthUserLike;
}

export async function resolveServerOsActor(
  req: Request
): Promise<ResolvedServerOsActor | { ok: false; response: NextResponse }> {
  const authResult = await verifyApiRequestAuth(req, { strict: true });
  if (!authResult.ok) {
    return { ok: false, response: authResult.response };
  }

  const uid = authResult.actor.uid;
  if (!uid) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Brak identyfikatora zalogowanego użytkownika.' },
        { status: 401 }
      ),
    };
  }

  const userSnap = await adminDb.collection('users').doc(uid).get();
  const userData = userSnap.exists ? (userSnap.data() as Record<string, unknown>) : {};
  const roleId = typeof userData.roleId === 'string' ? userData.roleId : '';

  let roleName = '';
  let rolePermissions: Record<string, boolean> = {};

  if (roleId) {
    const roleSnap = await adminDb.collection('roles').doc(roleId).get();
    if (roleSnap.exists) {
      const roleData = roleSnap.data() as Record<string, unknown>;
      roleName = typeof roleData.name === 'string' ? roleData.name : '';
      rolePermissions =
        roleData.permissions && typeof roleData.permissions === 'object'
          ? (roleData.permissions as Record<string, boolean>)
          : {};
    }
  }

  const userLike: OsAuthUserLike = {
    uid,
    email:
      (typeof userData.email === 'string' ? userData.email : null) ??
      authResult.actor.email ??
      null,
    firstName: typeof userData.firstName === 'string' ? userData.firstName : null,
    lastName: typeof userData.lastName === 'string' ? userData.lastName : null,
    roleId: roleId || null,
    roleName: roleName || null,
    rolePermissions,
    permissionOverrides:
      userData.permissionOverrides && typeof userData.permissionOverrides === 'object'
        ? (userData.permissionOverrides as Record<string, boolean>)
        : {},
  };

  return {
    ok: true,
    uid,
    isAdmin: isOsAdmin(userLike),
    operator: pesamUserToOperator(userLike),
    userLike,
  };
}
