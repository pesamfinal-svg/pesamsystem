package pl.pesam.plac

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import pl.pesam.plac.domain.PermissionKeys
import pl.pesam.plac.domain.UserProfile

class PermissionMatrixTest {

    @Test
    fun `missing key defaults to false fail-closed`() {
        val profile = UserProfile(
            uid = "u1",
            email = "kierowca@pesam.pl",
            displayName = "Jan Kowalski",
            rolePermissions = mapOf(PermissionKeys.MELDUNEK to true),
            permissionOverrides = emptyMap()
        )
        assertTrue(profile.hasPermission(PermissionKeys.MELDUNEK))
        assertFalse(profile.hasPermission(PermissionKeys.INWENTARYZACJA))
        assertFalse(profile.hasPermission(PermissionKeys.TARNOW))
    }

    @Test
    fun `permissionOverrides false overrides rolePermissions true`() {
        val profile = UserProfile(
            uid = "u2",
            email = "magazyn@pesam.pl",
            displayName = "Piotr Nowak",
            rolePermissions = mapOf(
                PermissionKeys.MELDUNEK to true,
                PermissionKeys.RESZTKI to true
            ),
            permissionOverrides = mapOf(
                PermissionKeys.RESZTKI to false
            )
        )
        assertTrue(profile.hasPermission(PermissionKeys.MELDUNEK))
        assertFalse(profile.hasPermission(PermissionKeys.RESZTKI))
    }

    @Test
    fun `permissionOverrides true grants module denied by role`() {
        val profile = UserProfile(
            uid = "u3",
            email = "archiwum@pesam.pl",
            displayName = "Anna Zielinska",
            rolePermissions = mapOf(PermissionKeys.TARNOW to false),
            permissionOverrides = mapOf(PermissionKeys.TARNOW to true)
        )
        assertTrue(profile.hasPermission(PermissionKeys.TARNOW))
        assertTrue(profile.hasAnyPlacPermission())
    }

    @Test
    fun `empty permissions yields no access`() {
        val profile = UserProfile(
            uid = "u4",
            email = "nowy@pesam.pl",
            displayName = "Nowy Pracownik"
        )
        assertFalse(profile.hasAnyPlacPermission())
    }
}
