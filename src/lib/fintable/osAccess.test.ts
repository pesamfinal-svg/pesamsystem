import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_VISIBLE_TABS,
  computePermissionsFromOsRoles,
  deriveInitialOsRolesFromPesam,
  isFieldOnlyOperator,
  isOsAdmin,
  mapPesamRoleToOperatorRole,
  pesamUserToOperator,
  resolveDefaultUploadSiteId,
} from './osAccess';
import { resolveUserOsSettings } from './osDesktopEngine';

test('isOsAdmin returns true for admin roleId, admin roleName, and manageRoles permission', () => {
  assert.equal(isOsAdmin(null), false);
  assert.equal(isOsAdmin(undefined), false);

  assert.equal(
    isOsAdmin({
      uid: 'u1',
      email: 'dareczek@dareczek.pl',
      roleId: 'admin',
      roleName: 'Admin',
    }),
    true
  );

  assert.equal(
    isOsAdmin({
      uid: 'u2',
      email: 'super@pesam.pl',
      roleId: 'custom_id',
      roleName: 'Super Admin',
    }),
    true
  );

  assert.equal(
    isOsAdmin({
      uid: 'u3',
      roleId: 'kierownik',
      roleName: 'Kierownik',
      rolePermissions: { manageRoles: true },
    }),
    true
  );

  assert.equal(
    isOsAdmin({
      uid: 'u4',
      roleId: 'biuro',
      roleName: 'Biuro',
      rolePermissions: { manageRoles: false },
      permissionOverrides: { manageRoles: true },
    }),
    true
  );

  assert.equal(
    isOsAdmin({
      uid: 'u5',
      roleId: 'biuro',
      roleName: 'Biuro',
      rolePermissions: { manageRoles: true },
      permissionOverrides: { manageRoles: false },
    }),
    false
  );
});

test('isOsAdmin returns false for Monika (Biuro), Kierownik, and Zaopatrzenie without manageRoles', () => {
  assert.equal(
    isOsAdmin({
      uid: 'monika',
      email: 'biuro@pesam.pl',
      firstName: 'Magdalena',
      lastName: 'Moskiewicz',
      roleId: 'biuro',
      roleName: 'Biuro',
      rolePermissions: { wzCreateDelivery: true, manageUsers: false },
    }),
    false
  );

  assert.equal(
    isOsAdmin({
      uid: 'lukasz',
      firstName: 'Łukasz',
      lastName: 'Sipior',
      roleId: 'kierownik',
      roleName: 'Kierownik',
      rolePermissions: { viewMySite: true },
    }),
    false
  );
});

test('mapPesamRoleToOperatorRole and pesamUserToOperator map PESAM roles correctly', () => {
  assert.equal(
    mapPesamRoleToOperatorRole({ uid: '1', roleId: 'admin', roleName: 'admin' }),
    'SZEF'
  );
  assert.equal(
    mapPesamRoleToOperatorRole({ uid: '2', roleId: 'biuro', roleName: 'Biuro' }),
    'BIURO'
  );
  assert.equal(
    mapPesamRoleToOperatorRole({ uid: '3', roleId: 'ksiegowosc', roleName: 'Księgowość' }),
    'BIURO'
  );
  assert.equal(
    mapPesamRoleToOperatorRole({ uid: '4', roleId: 'kier', roleName: 'Kierownik' }),
    'KIEROWNIK'
  );
  assert.equal(
    mapPesamRoleToOperatorRole({ uid: '5', roleId: 'mag', roleName: 'Magazyn / Zaopatrzenie' }),
    'ZAOPATRZENIE'
  );
  assert.equal(
    mapPesamRoleToOperatorRole({ uid: '6', roleId: 'prac', roleName: 'Pracownik' }),
    'PRACOWNIK'
  );

  const op = pesamUserToOperator({
    uid: 'uid_monika',
    email: 'biuro@pesam.pl',
    firstName: 'Magdalena',
    lastName: 'Moskiewicz',
    roleId: 'biuro',
    roleName: 'Biuro',
  });
  assert.deepEqual(op, {
    id: 'uid_monika',
    name: 'Magdalena Moskiewicz',
    role: 'BIURO',
    email: 'biuro@pesam.pl',
  });
  assert.deepEqual(DEFAULT_VISIBLE_TABS, { settlements: false });
});

test('deriveInitialOsRolesFromPesam and computePermissionsFromOsRoles support multi-role OR union', () => {
  assert.deepEqual(
    deriveInitialOsRolesFromPesam({ uid: 'a', roleId: 'admin', roleName: 'Admin' }),
    ['ADMIN']
  );
  assert.deepEqual(
    deriveInitialOsRolesFromPesam({ uid: 'k', roleId: 'kier', roleName: 'Kierownik' }),
    ['KIEROWNIK']
  );
  assert.deepEqual(
    deriveInitialOsRolesFromPesam({ uid: 'mk', roleId: 'mp', roleName: 'Magazynier Kierowca' }),
    ['MAGAZYNIER', 'KIEROWCA']
  );

  // Multi-role employee: driver + warehouse + admin gets union of all permissions
  const unionPerms = computePermissionsFromOsRoles(['KIEROWCA', 'MAGAZYNIER', 'ADMIN']);
  assert.equal(unionPerms.canUploadDocuments, true);
  assert.equal(unionPerms.canSendToAccountingReview, true);
  assert.equal(unionPerms.canManagePermissions, true);
  assert.equal(unionPerms.canDeleteDocuments, true);
  assert.equal(unionPerms.canApproveCorrections, true);
  assert.equal(unionPerms.canDecideManagerSignature, true);

  // Driver only has upload + send to accounting review
  const driverPerms = computePermissionsFromOsRoles(['KIEROWCA']);
  assert.equal(driverPerms.canUploadDocuments, true);
  assert.equal(driverPerms.canSendToAccountingReview, true);
  assert.equal(driverPerms.canManagePermissions, false);
  assert.equal(driverPerms.canDeleteDocuments, false);
  assert.equal(driverPerms.canDecideManagerSignature, false);

  // Biuro can decide manager signature; Szef/Dyrektor and Kierownik cannot by default
  assert.equal(computePermissionsFromOsRoles(['BIURO']).canDecideManagerSignature, true);
  assert.equal(computePermissionsFromOsRoles(['DYREKTOR']).canDecideManagerSignature, false);
  assert.equal(computePermissionsFromOsRoles(['SZEF']).canDecideManagerSignature, false);
  assert.equal(computePermissionsFromOsRoles(['KIEROWNIK']).canDecideManagerSignature, false);
});

test('resolveDefaultUploadSiteId auto-selects Kierownik managed site and leaves Admin on auto', () => {
  const sites = [
    { id: 'site_1', name: 'Kielce przychodnia' },
    { id: 'site_2', name: 'SZERZYNY basen' },
  ];

  // Kierownik with managed sites gets their first matching site automatically
  assert.equal(
    resolveDefaultUploadSiteId(['site_2', 'site_1'], sites, false, 'KIEROWNIK'),
    'site_2'
  );
  // Non-admin with exactly 1 managed site also gets auto-selected
  assert.equal(
    resolveDefaultUploadSiteId(['site_1'], sites, false, 'PRACOWNIK'),
    'site_1'
  );
  // Admin stays on auto-detect
  assert.equal(
    resolveDefaultUploadSiteId(['site_1'], sites, true, 'SZEF'),
    ''
  );
  // Unknown site ID returns auto
  assert.equal(
    resolveDefaultUploadSiteId(['missing_site'], sites, false, 'KIEROWNIK'),
    ''
  );
});

test('isFieldOnlyOperator and resolveUserOsSettings separate Admin from field operators', () => {
  const driverPerms = computePermissionsFromOsRoles(['KIEROWCA']);
  const managerPerms = computePermissionsFromOsRoles(['KIEROWNIK']);
  const biuroPerms = computePermissionsFromOsRoles(['BIURO']);
  const adminPerms = computePermissionsFromOsRoles(['ADMIN']);

  assert.equal(isFieldOnlyOperator({ id: 'd1', name: 'Kierowca', role: 'PRACOWNIK' }, driverPerms), true);
  assert.equal(isFieldOnlyOperator({ id: 'k1', name: 'Kierownik', role: 'KIEROWNIK' }, managerPerms), true);
  assert.equal(isFieldOnlyOperator({ id: 'b1', name: 'Biuro', role: 'BIURO' }, biuroPerms), false);
  assert.equal(isFieldOnlyOperator({ id: 'a1', name: 'Admin', role: 'SZEF' }, adminPerms), false);
  assert.equal(
    isFieldOnlyOperator({ id: 'z1', name: 'Zaop', role: 'ZAOPATRZENIE' }, { canDecideManagerSignature: true }),
    false
  );

  // Admin mapped to operator role SZEF gets canDecideManagerSignature: true via resolveUserOsSettings({ isAdmin: true })
  const adminSettings = resolveUserOsSettings(
    { id: 'admin_1', name: 'Administrator', role: 'SZEF' },
    {},
    { isAdmin: true }
  );
  assert.equal(adminSettings.permissions.canDecideManagerSignature, true);
  assert.equal(adminSettings.permissions.canManageTemplates, true);
  assert.equal(adminSettings.permissions.canManagePermissions, true);
});
