package pl.pesam.plac.data.media

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

data class PointNorm(val x: Float, val y: Float)

/**
 * Four corners of a document in normalized [0..1] image coordinates:
 * top-left, top-right, bottom-right, bottom-left.
 */
data class DocumentQuad(
    val topLeft: PointNorm = PointNorm(0.05f, 0.05f),
    val topRight: PointNorm = PointNorm(0.95f, 0.05f),
    val bottomRight: PointNorm = PointNorm(0.95f, 0.95f),
    val bottomLeft: PointNorm = PointNorm(0.05f, 0.95f)
) {
    fun clamped(): DocumentQuad = DocumentQuad(
        topLeft = PointNorm(topLeft.x.coerceIn(0f, 1f), topLeft.y.coerceIn(0f, 1f)),
        topRight = PointNorm(topRight.x.coerceIn(0f, 1f), topRight.y.coerceIn(0f, 1f)),
        bottomRight = PointNorm(bottomRight.x.coerceIn(0f, 1f), bottomRight.y.coerceIn(0f, 1f)),
        bottomLeft = PointNorm(bottomLeft.x.coerceIn(0f, 1f), bottomLeft.y.coerceIn(0f, 1f))
    )

    fun isFullFrame(): Boolean {
        val c = clamped()
        return abs(c.topLeft.x) < 0.02f && abs(c.topLeft.y) < 0.02f &&
            abs(c.topRight.x - 1f) < 0.02f && abs(c.topRight.y) < 0.02f &&
            abs(c.bottomRight.x - 1f) < 0.02f && abs(c.bottomRight.y - 1f) < 0.02f &&
            abs(c.bottomLeft.x) < 0.02f && abs(c.bottomLeft.y - 1f) < 0.02f
    }

    companion object {
        val FULL_FRAME = DocumentQuad(
            PointNorm(0f, 0f),
            PointNorm(1f, 0f),
            PointNorm(1f, 1f),
            PointNorm(0f, 1f)
        )
    }
}

/**
 * Pure Android Graphics document perspective flattener & paper contrast enhancer.
 * Projects a trapezoidal quad onto a crisp rectangular bitmap suitable for Fintable OCR/AI.
 */
object DocumentFlattener {

    fun detectDocumentQuad(bitmap: Bitmap): DocumentQuad {
        val targetW = 160
        val scale = targetW.toFloat() / bitmap.width.coerceAtLeast(1)
        val targetH = (bitmap.height * scale).roundToInt().coerceAtLeast(16)
        val thumb = Bitmap.createScaledBitmap(bitmap, targetW, targetH, true)
        val pixels = IntArray(targetW * targetH)
        thumb.getPixels(pixels, 0, targetW, 0, 0, targetW, targetH)
        if (thumb != bitmap) thumb.recycle()

        val luma = FloatArray(targetW * targetH)
        var sumLuma = 0.0
        for (i in pixels.indices) {
            val c = pixels[i]
            val r = (c shr 16) and 0xFF
            val g = (c shr 8) and 0xFF
            val b = c and 0xFF
            val y = 0.299f * r + 0.587f * g + 0.114f * b
            luma[i] = y
            sumLuma += y
        }
        val avgLuma = (sumLuma / luma.size).toFloat()
        val threshold = (avgLuma * 1.05f).coerceIn(115f, 205f)

        var minX = targetW
        var maxX = 0
        var minY = targetH
        var maxY = 0
        var brightCount = 0

        for (y in 2 until targetH - 2) {
            for (x in 2 until targetW - 2) {
                if (luma[y * targetW + x] >= threshold) {
                    brightCount++
                    if (x < minX) minX = x
                    if (x > maxX) maxX = x
                    if (y < minY) minY = y
                    if (y > maxY) maxY = y
                }
            }
        }

        val coverage = brightCount.toFloat() / (targetW * targetH).toFloat()
        if (coverage < 0.18f || coverage > 0.92f || maxX - minX < targetW / 4 || maxY - minY < targetH / 4) {
            return DocumentQuad()
        }

        val left = ((minX.toFloat() / targetW) - 0.02f).coerceIn(0.01f, 0.4f)
        val right = ((maxX.toFloat() / targetW) + 0.02f).coerceIn(0.6f, 0.99f)
        val top = ((minY.toFloat() / targetH) - 0.02f).coerceIn(0.01f, 0.4f)
        val bottom = ((maxY.toFloat() / targetH) + 0.02f).coerceIn(0.6f, 0.99f)

        return DocumentQuad(
            topLeft = PointNorm(left, top),
            topRight = PointNorm(right, top),
            bottomRight = PointNorm(right, bottom),
            bottomLeft = PointNorm(left, bottom)
        )
    }

    fun flattenPerspective(source: Bitmap, quad: DocumentQuad, maxOutEdgePx: Int): Bitmap {
        val c = quad.clamped()
        val sw = source.width.toFloat()
        val sh = source.height.toFloat()

        val tlX = c.topLeft.x * sw
        val tlY = c.topLeft.y * sh
        val trX = c.topRight.x * sw
        val trY = c.topRight.y * sh
        val brX = c.bottomRight.x * sw
        val brY = c.bottomRight.y * sh
        val blX = c.bottomLeft.x * sw
        val blY = c.bottomLeft.y * sh

        val widthTop = hypot((trX - tlX).toDouble(), (trY - tlY).toDouble())
        val widthBottom = hypot((brX - blX).toDouble(), (brY - blY).toDouble())
        val heightLeft = hypot((blX - tlX).toDouble(), (blY - tlY).toDouble())
        val heightRight = hypot((brX - trX).toDouble(), (brY - trY).toDouble())

        var outW = max(widthTop, widthBottom).roundToInt().coerceAtLeast(200)
        var outH = max(heightLeft, heightRight).roundToInt().coerceAtLeast(200)

        val longest = max(outW, outH)
        if (longest > maxOutEdgePx) {
            val ratio = maxOutEdgePx.toFloat() / longest.toFloat()
            outW = (outW * ratio).roundToInt().coerceAtLeast(200)
            outH = (outH * ratio).roundToInt().coerceAtLeast(200)
        }

        val srcPts = floatArrayOf(
            tlX, tlY,
            trX, trY,
            brX, brY,
            blX, blY
        )
        val dstPts = floatArrayOf(
            0f, 0f,
            outW.toFloat(), 0f,
            outW.toFloat(), outH.toFloat(),
            0f, outH.toFloat()
        )

        val matrix = Matrix()
        val ok = matrix.setPolyToPoly(srcPts, 0, dstPts, 0, 4)
        if (!ok) {
            val minX = min(min(tlX, blX), min(trX, brX)).roundToInt().coerceIn(0, source.width - 1)
            val minY = min(min(tlY, trY), min(blY, brY)).roundToInt().coerceIn(0, source.height - 1)
            val cw = (max(max(trX, brX), max(tlX, blX)) - minX).roundToInt().coerceIn(1, source.width - minX)
            val ch = (max(max(blY, brY), max(tlY, trY)) - minY).roundToInt().coerceIn(1, source.height - minY)
            val cropped = Bitmap.createBitmap(source, minX, minY, cw, ch)
            return Bitmap.createScaledBitmap(cropped, outW, outH, true)
        }

        val output = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(output)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        canvas.drawBitmap(source, matrix, paint)
        return output
    }

    fun enhanceDocumentContrast(source: Bitmap): Bitmap {
        val out = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        val contrast = 1.24f
        val brightness = -12f
        val cm = ColorMatrix(
            floatArrayOf(
                contrast, 0f, 0f, 0f, brightness,
                0f, contrast, 0f, 0f, brightness,
                0f, 0f, contrast, 0f, brightness,
                0f, 0f, 0f, 1f, 0f
            )
        )
        val sat = ColorMatrix().apply { setSaturation(0.7f) }
        cm.preConcat(sat)
        paint.colorFilter = ColorMatrixColorFilter(cm)
        canvas.drawBitmap(source, 0f, 0f, paint)
        return out
    }
}
