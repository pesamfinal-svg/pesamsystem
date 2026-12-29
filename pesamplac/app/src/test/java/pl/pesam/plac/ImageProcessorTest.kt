package pl.pesam.plac

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import pl.pesam.plac.data.media.BlurryScanException
import pl.pesam.plac.data.media.CompressionPreset
import pl.pesam.plac.data.media.DocumentQuad
import pl.pesam.plac.data.media.ImageProcessor
import pl.pesam.plac.domain.ServerCameraConfig
import java.io.File
import java.io.FileOutputStream

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ImageProcessorTest {

    @Test
    fun `processFileWithQuad produces compressed OCR file and untouched HD file`() {
        val ctx = ApplicationProvider.getApplicationContext<Context>()
        val w = 800
        val h = 1000
        val srcBmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val pixels = IntArray(w * h) { Color.rgb(240, 240, 240) }
        // Draw crisp dark table lines so bitmap has realistic document sharpness & edges
        for (x in 80 until 720) {
            for (y in (120..880 step 25)) {
                for (dy in 0..2) {
                    pixels[(y + dy) * w + x] = Color.BLACK
                }
            }
        }
        srcBmp.setPixels(pixels, 0, w, 0, 0, w, h)

        val tempCapture = File(ctx.cacheDir, "test_capture.jpg")
        FileOutputStream(tempCapture).use { fos ->
            srcBmp.compress(Bitmap.CompressFormat.JPEG, 95, fos)
        }
        srcBmp.recycle()

        val page = ImageProcessor.processFileWithQuad(
            context = ctx,
            hdOriginalFile = tempCapture,
            preset = CompressionPreset.DOCUMENT,
            pageIndex = 1,
            quad = DocumentQuad.FULL_FRAME,
            flatten = true,
            enhancePaper = true,
            cameraConfig = ServerCameraConfig(darkThreshold = 50.0, overexposedThreshold = 250.0)
        )

        val ocrFile = File(page.compressedPath)
        val hdFile = File(page.hdOriginalPath)

        assertTrue(ocrFile.exists() && ocrFile.length() > 0)
        assertTrue(hdFile.exists() && hdFile.length() > 0)
        assertFalse(page.isDark)
        assertFalse(page.isBlurry)

        tempCapture.delete()
        ocrFile.delete()
        hdFile.delete()
    }

    @Test
    fun `processScannedDocumentFile hard-rejects blurry scan without writing files`() {
        val ctx = ApplicationProvider.getApplicationContext<Context>()
        val w = 400
        val h = 500
        // Uniform low-gradient image simulates severely out-of-focus / motion-blurred photo
        val blurryBmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val pixels = IntArray(w * h) { idx ->
            val y = idx / w
            val v = 135 + ((y * 10) / h)
            Color.rgb(v, v, v)
        }
        blurryBmp.setPixels(pixels, 0, w, 0, 0, w, h)

        val tempBlur = File(ctx.cacheDir, "test_blurry.jpg")
        FileOutputStream(tempBlur).use { fos ->
            blurryBmp.compress(Bitmap.CompressFormat.JPEG, 90, fos)
        }
        blurryBmp.recycle()

        val hdDir = ImageProcessor.userHdArchiveDir(ctx, "blur_test_user")
        val beforeHdCount = hdDir.listFiles()?.size ?: 0

        try {
            ImageProcessor.processScannedDocumentFile(
                context = ctx,
                scannedFile = tempBlur,
                preset = CompressionPreset.DOCUMENT,
                pageIndex = 1,
                cameraConfig = ServerCameraConfig(blurThreshold = 95.0),
                userId = "blur_test_user",
                rejectBlurry = true
            )
            fail("Expected BlurryScanException for blurry image")
        } catch (expected: BlurryScanException) {
            assertTrue(expected.blurScore < expected.threshold)
        } finally {
            tempBlur.delete()
        }

        val afterHdCount = hdDir.listFiles()?.size ?: 0
        assertEquals("Blurry scan must not be saved to HD archive", beforeHdCount, afterHdCount)
    }

    @Test
    fun `enhanceDocumentForAi brightens dark paper, darkens print, and preserves colored stamp`() {
        val w = 320
        val h = 400
        val src = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        // Simulate dark/shadowed gray paper RGB(100, 100, 100)
        val pixels = IntArray(w * h) { Color.rgb(100, 100, 100) }

        // Dark printed text block
        for (y in 80 until 92) {
            for (x in 40 until 280) {
                pixels[y * w + x] = Color.rgb(22, 22, 22)
            }
        }
        // Blue ink stamp patch
        for (y in 240 until 265) {
            for (x in 180 until 250) {
                pixels[y * w + x] = Color.rgb(30, 50, 95)
            }
        }
        src.setPixels(pixels, 0, w, 0, 0, w, h)

        val quality = ImageProcessor.assessQuality(src)
        val enhanced = ImageProcessor.enhanceDocumentForAi(src, quality)

        // 1) Paper background far from text/stamp should be whitened
        val paperPx = enhanced.getPixel(20, 20)
        assertTrue("Paper R should be whitened (>230), was ${Color.red(paperPx)}", Color.red(paperPx) > 230)
        assertTrue("Paper G should be whitened (>230), was ${Color.green(paperPx)}", Color.green(paperPx) > 230)
        assertTrue("Paper B should be whitened (>230), was ${Color.blue(paperPx)}", Color.blue(paperPx) > 230)

        // 2) Printed text interior should stay deeply dark
        val textPx = enhanced.getPixel(160, 86)
        assertTrue("Print text should be dark (<65), was ${Color.red(textPx)}", Color.red(textPx) < 65)

        // 3) Blue stamp should remain visibly blue (B significantly higher than R)
        val stampPx = enhanced.getPixel(215, 252)
        assertTrue(
            "Blue stamp hue should be preserved (B > R + 50), got R=${Color.red(stampPx)} B=${Color.blue(stampPx)}",
            Color.blue(stampPx) > Color.red(stampPx) + 50
        )

        src.recycle()
        enhanced.recycle()
    }

    @Test
    fun `applyTextSharpeningInPlace increases edge contrast while preserving flat regions`() {
        val w = 7
        val h = 7
        // Left half light gray (200), right half dark gray (80)
        val pixels = IntArray(w * h) { idx ->
            val x = idx % w
            val v = if (x < 3) 200 else 80
            Color.rgb(v, v, v)
        }

        ImageProcessor.applyTextSharpeningInPlace(pixels, w, h)

        // Flat interior pixel (x=1, y=3) must stay unchanged (200)
        assertEquals(200, Color.red(pixels[3 * w + 1]))
        // Light side of edge (x=2, y=3) should boost brighter (>200)
        assertTrue(Color.red(pixels[3 * w + 2]) > 200)
        // Dark side of edge (x=3, y=3) should boost darker (<80)
        assertTrue(Color.red(pixels[3 * w + 3]) < 80)
    }
}
