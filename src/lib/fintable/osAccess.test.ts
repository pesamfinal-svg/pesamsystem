import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_VISIBLE_TABS,
  isOsAdmin,
  mapPesamRoleToOperatorRole,
  pesamUserToOperator,
} from './osAccess';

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
