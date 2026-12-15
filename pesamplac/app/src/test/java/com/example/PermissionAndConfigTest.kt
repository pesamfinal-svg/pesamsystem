package com.example

import com.example.data.local.AppPreferences
import com.example.domain.Screen
import com.example.domain.mapNavigateRoute
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PermissionAndConfigTest {

    @Test
    fun `mapNavigateRoute maps all Polish and web route names`() {
        assertEquals(Screen.Meldunek, mapNavigateRoute("/plac/meldunek"))
        assertEquals(Screen.Zamowienia, mapNavigateRoute("zamówienia dzisiejsze"))
        assertEquals(Screen.ZwrotBezProtokolu, mapNavigateRoute("/plac/zwrot-bez-protokolu"))
        assertEquals(Screen.Protokol, mapNavigateRoute("/plac/protokol"))
        assertEquals(Screen.Resztki, mapNavigateRoute("resztki"))
        assertEquals(Screen.Inwentaryzacja, mapNavigateRoute("/plac/inwentaryzacja"))
        assertEquals(Screen.Tarnow, mapNavigateRoute("Archiwum Tarnów"))
        assertEquals(Screen.Hub, mapNavigateRoute("/plac"))
        assertNull(mapNavigateRoute("nieznana trasa"))
    }

    @Test
    fun `normalizeBaseUrl adds https and trailing slash`() {
        assertEquals("https://pesam-system.vercel.app/", AppPreferences.normalizeBaseUrl("pesam-system.vercel.app"))
        assertEquals("http://192.168.1.10:3000/", AppPreferences.normalizeBaseUrl("http://192.168.1.10:3000"))
        assertEquals(AppPreferences.DEFAULT_BACKEND_URL, AppPreferences.normalizeBaseUrl("   "))
    }
}
