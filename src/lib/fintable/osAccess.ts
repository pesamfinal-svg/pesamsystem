import { hasPermission } from '@/lib/auth/permissions';
import type { OperatorProfile, OperatorRole, OsVisibleTabs } from './types';

export interface OsAuthUserLike {
  uid: string;
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  roleId?: string | null;
  roleName?: string | null;
  rolePermissions?: Record<string, boolean>;
  permissionOverrides?: Record<string, boolean>;
}

export const DEFAULT_VISIBLE_TABS: OsVisibleTabs = {
  settlements: false,
};

/**
 * Określa, czy zalogowany użytkownik PESAM ma pełne uprawnienia administratora QDŁATY OS.
 * Zgodnie z ustaleniami: rola `admin` lub dowolna rola/nadpisanie z uprawnieniem `manageRoles`.
 */
export function isOsAdmin(user: OsAuthUserLike | null | undefined): boolean {
  if (!user) return false;
  const roleIdNorm = (user.roleId ?? '').trim().toLowerCase();
  const roleNameNorm = (user.roleName ?? '').trim().toLowerCase();
  if (roleIdNorm === 'admin' || roleNameNorm.includes('admin')) {
    return true;
  }
  return hasPermission(
    'manageRoles',
    user.rolePermissions ?? {},
    user.permissionOverrides ?? {}
  );
}

/**
 * Mapuje rolę z głównego systemu PESAM na rolę roboczą w QDŁATY OS.
 */
export function mapPesamRoleToOperatorRole(
  user: OsAuthUserLike | null | undefined
): OperatorRole {
  if (!user) return 'PRACOWNIK';
  if (isOsAdmin(user)) return 'SZEF';

  const haystack = `${user.roleName ?? ''} ${user.roleId ?? ''}`
    .trim()
    .toLowerCase();

  if (
    haystack.includes('biuro') ||
    haystack.includes('księg') ||
    haystack.includes('ksieg') ||
    haystack.includes('office')
  ) {
    return 'BIURO';
  }
  if (haystack.includes('kierownik') || haystack.includes('manager')) {
    return 'KIEROWNIK';
  }
  if (
    haystack.includes('zaopatrzen') ||
    haystack.includes('magazyn') ||
    haystack.includes('kierowc') ||
    haystack.includes('plac')
  ) {
    return 'ZAOPATRZENIE';
  }
  return 'PRACOWNIK';
}

export function buildPesamDisplayName(user: OsAuthUserLike): string {
  const first = (user.firstName ?? '').trim();
  const last = (user.lastName ?? '').trim();
  const full = [first, last].filter(Boolean).join(' ').trim();
  if (full) return full;
  if (user.email?.trim()) return user.email.trim();
  return 'Użytkownik PESAM';
}

export function pesamUserToOperator(user: OsAuthUserLike): OperatorProfile {
  return {
    id: user.uid,
    name: buildPesamDisplayName(user),
    role: mapPesamRoleToOperatorRole(user),
    ...(user.email ? { email: user.email } : {}),
  };
}
