package com.example

import android.graphics.Bitmap
import android.graphics.Color
import com.example.data.media.CompressionPreset
import com.example.data.media.ImageProcessor
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ImageProcessorTest {

    @Test
    fun `scaleDownToMaxLongEdge clamps DOCUMENT to 2400px and preserves aspect ratio`() {
        val wide = Bitmap.createBitmap(4000, 2000, Bitmap.Config.ARGB_8888)
        val scaled = ImageProcessor.scaleDownToMaxLongEdge(wide, CompressionPreset.DOCUMENT.maxLongEdgePx)
        assertEquals(2400, scaled.width)
        assertEquals(1200, scaled.height)
    }

    @Test
    fun `scaleDownToMaxLongEdge clamps RECEIPT to 1800px`() {
        val tall = Bitmap.createBitmap(1500, 3000, Bitmap.Config.ARGB_8888)
        val scaled = ImageProcessor.scaleDownToMaxLongEdge(tall, CompressionPreset.RECEIPT.maxLongEdgePx)
        assertEquals(900, scaled.width)
        assertEquals(1800, scaled.height)
    }

    @Test
    fun `flat gray image is detected as blurry`() {
        val flat = Bitmap.createBitmap(120, 120, Bitmap.Config.ARGB_8888)
        flat.eraseColor(Color.rgb(128, 128, 128))
        val report = ImageProcessor.analyzeBitmapQuality(flat)
        assertTrue(report.isBlurry)
        assertFalse(report.isTooDark)
        assertFalse(report.isOverexposed)
    }

    @Test
    fun `dark image triggers isTooDark warning`() {
        val dark = Bitmap.createBitmap(120, 120, Bitmap.Config.ARGB_8888)
        dark.eraseColor(Color.rgb(15, 15, 15))
        val report = ImageProcessor.analyzeBitmapQuality(dark)
        assertTrue(report.isTooDark)
    }

    @Test
    fun `white image triggers isOverexposed warning`() {
        val bright = Bitmap.createBitmap(120, 120, Bitmap.Config.ARGB_8888)
        bright.eraseColor(Color.rgb(250, 250, 250))
        val report = ImageProcessor.analyzeBitmapQuality(bright)
        assertTrue(report.isOverexposed)
    }

    @Test
    fun `high contrast checkerboard is sharp`() {
        val bmp = Bitmap.createBitmap(120, 120, Bitmap.Config.ARGB_8888)
        for (y in 0 until 120) {
            for (x in 0 until 120) {
                val c = if (((x / 4) + (y / 4)) % 2 == 0) Color.BLACK else Color.WHITE
                bmp.setPixel(x, y, c)
            }
        }
        val report = ImageProcessor.analyzeBitmapQuality(bmp)
        assertFalse(report.isBlurry)
        assertTrue(report.laplacianVariance > ImageProcessor.BLUR_THRESHOLD)
    }
}
