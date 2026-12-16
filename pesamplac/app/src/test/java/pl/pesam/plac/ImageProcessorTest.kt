package pl.pesam.plac

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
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
        // Draw crisp dark lines directly into pixel buffer so Robolectric bitmap encodes real brightness & edges
        for (x in 100 until 700) {
            for (y in listOf(200, 201, 202, 400, 401, 402)) {
                pixels[y * w + x] = Color.BLACK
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

        tempCapture.delete()
        ocrFile.delete()
        hdFile.delete()
    }
}
