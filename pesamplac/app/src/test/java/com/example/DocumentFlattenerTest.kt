package com.example

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import com.example.data.media.DocumentFlattener
import com.example.data.media.DocumentQuad
import com.example.data.media.NormalizedPoint
import com.example.data.remote.ApiClientFactory
import com.example.domain.PermissionKeys
import com.example.domain.PlacServerConfig
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class DocumentFlattenerTest {

    @Test
    fun `detectDocumentQuad isolates white sheet on dark background`() {
        val bmp = Bitmap.createBitmap(400, 300, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        canvas.drawColor(Color.rgb(25, 25, 30))

        val paperPath = Path().apply {
            moveTo(100f, 50f)
            lineTo(300f, 60f)
            lineTo(320f, 250f)
            lineTo(80f, 240f)
            close()
        }
        val paint = Paint().apply {
            color = Color.rgb(245, 245, 242)
            isAntiAlias = true
        }
        canvas.drawPath(paperPath, paint)

        val quad = DocumentFlattener.detectDocumentQuad(bmp)
        // Area of the sheet is ~0.35 of the frame; detected quad must exclude dark outer margin
        assertTrue("Expected quad area < 0.65 but was ${quad.areaFraction()}", quad.areaFraction() < 0.65f)
        assertTrue("Expected quad area > 0.20 but was ${quad.areaFraction()}", quad.areaFraction() > 0.20f)
        assertTrue(quad.topLeft.x in 0.12f..0.38f)
        assertTrue(quad.topRight.x in 0.62f..0.88f)
    }

    @Test
    fun `flattenAndCropDocument removes dark background and preserves sheet proportion`() {
        val bmp = Bitmap.createBitmap(400, 300, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        canvas.drawColor(Color.BLACK)

        val quad = DocumentQuad(
            topLeft = NormalizedPoint(0.25f, 0.20f),
            topRight = NormalizedPoint(0.75f, 0.20f),
            bottomRight = NormalizedPoint(0.75f, 0.80f),
            bottomLeft = NormalizedPoint(0.25f, 0.80f)
        )
        val paint = Paint().apply { color = Color.rgb(235, 235, 235) }
        canvas.drawRect(100f, 60f, 300f, 240f, paint)

        val flat = DocumentFlattener.flattenAndCropDocument(bmp, quad, enhancePaper = true)
        assertTrue(flat.width in 180..220)
        assertTrue(flat.height in 160..200)
        // Center pixel of the flattened sheet must be bright white, no black background remaining
        val center = flat.getPixel(flat.width / 2, flat.height / 2)
        val corner = flat.getPixel(4, 4)
        assertTrue(Color.red(center) > 220)
        assertTrue(Color.red(corner) > 200)
    }

    @Test
    fun `server config overrides enabled modules, labels, and vendors`() {
        val json = """
            {
              "version": 4,
              "announcement": "Uwaga: zamykamy plac o 16:00",
              "enabledModules": { "placTarnow": false, "placMeldunek": true },
              "moduleLabels": { "placMeldunek": "WZ / Faktura" },
              "vendors": ["SIG", "Nowy Dostawca"],
              "cameraConfig": {
                "documentMaxEdgePx": 2200,
                "blurThreshold": 120.0,
                "autoFlattenDocument": true,
                "autoShutterWhenFocused": true
              }
            }
        """.trimIndent()
        val adapter = ApiClientFactory.moshi.adapter(PlacServerConfig::class.java)
        val cfg = adapter.fromJson(json)!!
        assertEquals(4, cfg.version)
        assertEquals("Uwaga: zamykamy plac o 16:00", cfg.announcement)
        assertFalse(cfg.isModuleEnabledByServer(PermissionKeys.TARNOW))
        assertTrue(cfg.isModuleEnabledByServer(PermissionKeys.MELDUNEK))
        assertEquals("WZ / Faktura", cfg.labelFor(PermissionKeys.MELDUNEK, "Meldunek Zakupu"))
        assertEquals(listOf("SIG", "Nowy Dostawca"), cfg.effectiveVendors())
        assertEquals(2200, cfg.cameraConfig.documentMaxEdgePx)
        assertTrue(cfg.cameraConfig.autoShutterWhenFocused)
    }
}
