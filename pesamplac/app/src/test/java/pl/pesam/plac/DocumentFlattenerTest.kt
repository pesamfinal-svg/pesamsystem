package pl.pesam.plac

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import pl.pesam.plac.data.media.DocumentFlattener
import pl.pesam.plac.data.media.DocumentQuad
import pl.pesam.plac.data.media.PointNorm

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class DocumentFlattenerTest {

    @Test
    fun `clamped keeps quad corners inside unit range`() {
        val raw = DocumentQuad(
            topLeft = PointNorm(-0.2f, -0.1f),
            topRight = PointNorm(1.4f, 0.0f),
            bottomRight = PointNorm(1.1f, 1.3f),
            bottomLeft = PointNorm(0.1f, 2.0f)
        ).clamped()
        assertEquals(0f, raw.topLeft.x, 0.001f)
        assertEquals(1f, raw.topRight.x, 0.001f)
        assertEquals(1f, raw.bottomRight.y, 0.001f)
        assertFalse(raw.isFullFrame())
    }

    @Test
    fun `flattenPerspective respects maxOutEdgePx`() {
        val src = Bitmap.createBitmap(800, 1200, Bitmap.Config.ARGB_8888)
        Canvas(src).drawColor(Color.WHITE)

        val flattened = DocumentFlattener.flattenPerspective(
            source = src,
            quad = DocumentQuad(
                PointNorm(0.1f, 0.1f),
                PointNorm(0.9f, 0.1f),
                PointNorm(0.9f, 0.9f),
                PointNorm(0.1f, 0.9f)
            ),
            maxOutEdgePx = 600
        )
        assertTrue(flattened.width <= 600)
        assertTrue(flattened.height <= 600)
        src.recycle()
        flattened.recycle()
    }
}
