import { hasPermission } from '@/lib/auth/permissions';
import type {
  OperatorPermissions,
  OperatorProfile,
  OperatorRole,
  OsFunctionalRole,
  OsVisibleTabs,
} from './types';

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

export const OS_FUNCTIONAL_ROLE_LABELS: Record<OsFunctionalRole, string> = {
  ADMIN: 'Admin OS',
  SZEF: 'Szef / Zarząd',
  DYREKTOR: 'Dyrektor',
  BIURO: 'Biuro / Księgowość',
  KIEROWNIK: 'Kierownik budowy',
  MAGAZYNIER: 'Magazynier',
  KIEROWCA: 'Kierowca / Zaopatrzenie',
};

export function deriveInitialOsRolesFromPesam(
  user: OsAuthUserLike | null | undefined
): OsFunctionalRole[] {
  if (!user) return ['KIEROWCA'];
  if (isOsAdmin(user)) return ['ADMIN'];

  const haystack = `${user.roleName ?? ''} ${user.roleId ?? ''}`
    .trim()
    .toLowerCase();

  const roles: OsFunctionalRole[] = [];
  if (
    haystack.includes('szef') ||
    haystack.includes('prezes') ||
    haystack.includes('zarząd') ||
    haystack.includes('zarzad') ||
    haystack.includes('boss')
  ) {
    roles.push('SZEF');
  }
  if (haystack.includes('dyrektor') || haystack.includes('director')) {
    roles.push('DYREKTOR');
  }
  if (
    haystack.includes('biuro') ||
    haystack.includes('księg') ||
    haystack.includes('ksieg') ||
    haystack.includes('office')
  ) {
    roles.push('BIURO');
  }
  if (haystack.includes('kierownik') || haystack.includes('manager')) {
    roles.push('KIEROWNIK');
  }
  if (haystack.includes('magazyn')) {
    roles.push('MAGAZYNIER');
  }
  if (
    haystack.includes('kierowc') ||
    haystack.includes('zaopatrzen') ||
    haystack.includes('plac')
  ) {
    roles.push('KIEROWCA');
  }

  return roles.length > 0 ? roles : ['KIEROWCA'];
}

export function deriveOsRolesFromOperatorRole(role: OperatorRole): OsFunctionalRole[] {
  switch (role) {
    case 'SZEF':
      return ['ADMIN'];
    case 'BIURO':
      return ['BIURO'];
    case 'KIEROWNIK':
      return ['KIEROWNIK'];
    case 'ZAOPATRZENIE':
      return ['MAGAZYNIER', 'KIEROWCA'];
    case 'PRACOWNIK':
    default:
      return ['KIEROWCA'];
  }
}

/**
 * Łączy uprawnienia dla wielu ról metodą sumy logicznej (OR) —
 * np. pracownik będący Kierowcą + Magazynierem + Adminem otrzymuje sumę ich uprawnień.
 */
export function computePermissionsFromOsRoles(
  roles: OsFunctionalRole[]
): OperatorPermissions {
  const result: OperatorPermissions = {
    canUploadDocuments: false,
    canSignDocuments: false,
    canApproveSignatures: false,
    canEditAmounts: false,
    canApproveCorrections: false,
    canSendToAccountingReview: false,
    canManageTemplates: false,
    canDeleteDocuments: false,
    canManagePermissions: false,
    canDecideManagerSignature: false,
  };

  for (const r of roles) {
    switch (r) {
      case 'ADMIN':
        result.canUploadDocuments = true;
        result.canSignDocuments = true;
        result.canApproveSignatures = true;
        result.canEditAmounts = true;
        result.canApproveCorrections = true;
        result.canSendToAccountingReview = true;
        result.canManageTemplates = true;
        result.canDeleteDocuments = true;
        result.canManagePermissions = true;
        result.canDecideManagerSignature = true;
        break;
      case 'SZEF':
      case 'DYREKTOR':
        result.canUploadDocuments = true;
        result.canSignDocuments = true;
        result.canApproveSignatures = true;
        result.canEditAmounts = true;
        result.canApproveCorrections = true;
        result.canSendToAccountingReview = true;
        result.canManageTemplates = true;
        break;
      case 'BIURO':
        result.canUploadDocuments = true;
        result.canSignDocuments = true;
        result.canApproveSignatures = true;
        result.canEditAmounts = true;
        result.canApproveCorrections = true;
        result.canSendToAccountingReview = true;
        result.canManageTemplates = true;
        result.canDeleteDocuments = true;
        result.canDecideManagerSignature = true;
        break;
      case 'KIEROWNIK':
        result.canUploadDocuments = true;
        result.canSignDocuments = true;
        result.canApproveSignatures = true;
        result.canSendToAccountingReview = true;
        break;
      case 'MAGAZYNIER':
      case 'KIEROWCA':
        result.canUploadDocuments = true;
        result.canSendToAccountingReview = true;
        break;
    }
  }

  return result;
}

/**
 * Zwraca domyślne ID budowy przy wgrywaniu dokumentu.
 * Dla Kierownika (lub nie-admina z dokładnie 1 przypisaną budową) automatycznie wybiera jego pierwszą budowę.
 */
export function resolveDefaultUploadSiteId(
  managedSiteIds: string[] | undefined,
  constructionSites: Array<{ id: string; name: string }>,
  isAdmin: boolean,
  operatorRole: OperatorRole
): string {
  if (!Array.isArray(managedSiteIds) || managedSiteIds.length === 0) return '';
  if (!Array.isArray(constructionSites) || constructionSites.length === 0) return '';

  const siteIdSet = new Set(constructionSites.map((s) => s.id));
  const matched = managedSiteIds.filter((id) => siteIdSet.has(id));
  if (matched.length === 0) return '';

  if (operatorRole === 'KIEROWNIK' || (!isAdmin && matched.length === 1)) {
    return matched[0];
  }
  return '';
}

/**
 * Zwraca true dla czysto terenowego operatora (Kierownik budowy / Kierowca / Magazynier / Pracownik),
 * który nie ma uprawnień do zarządzania wzorcami JSON ani podejmowania decyzji o wymogu podpisu.
 * Taki użytkownik wyłącznie wskazuje budowę i wgrywa dokument — bez modali administracyjnych.
 */
export function isFieldOnlyOperator(
  operator: OperatorProfile | null | undefined,
  permissions?: Partial<OperatorPermissions> | null
): boolean {
  if (permissions) {
    if (
      permissions.canManageTemplates ||
      permissions.canDecideManagerSignature ||
      permissions.canManagePermissions
    ) {
      return false;
    }
    return true;
  }
  if (!operator) return true;
  return (
    operator.role === 'KIEROWNIK' ||
    operator.role === 'PRACOWNIK'
  );
}
