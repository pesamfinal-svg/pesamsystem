package com.example.data.media

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import androidx.compose.runtime.Immutable
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

@Immutable
data class NormalizedPoint(val x: Float, val y: Float) {
    fun clamped(): NormalizedPoint = NormalizedPoint(x.coerceIn(0f, 1f), y.coerceIn(0f, 1f))
}

/**
 * 4 corners of a document sheet in normalized coordinates (0..1):
 * top-left, top-right, bottom-right, bottom-left.
 */
@Immutable
data class DocumentQuad(
    val topLeft: NormalizedPoint,
    val topRight: NormalizedPoint,
    val bottomRight: NormalizedPoint,
    val bottomLeft: NormalizedPoint
) {
    fun withCorner(index: Int, point: NormalizedPoint): DocumentQuad {
        val p = point.clamped()
        return when (index) {
            0 -> copy(topLeft = p)
            1 -> copy(topRight = p)
            2 -> copy(bottomRight = p)
            3 -> copy(bottomLeft = p)
            else -> this
        }
    }

    fun areaFraction(): Float {
        // Shoelace formula
        val pts = listOf(topLeft, topRight, bottomRight, bottomLeft)
        var sum = 0f
        for (i in pts.indices) {
            val a = pts[i]
            val b = pts[(i + 1) % pts.size]
            sum += (a.x * b.y) - (b.x * a.y)
        }
        return abs(sum) * 0.5f
    }

    companion object {
        val FULL = DocumentQuad(
            topLeft = NormalizedPoint(0f, 0f),
            topRight = NormalizedPoint(1f, 0f),
            bottomRight = NormalizedPoint(1f, 1f),
            bottomLeft = NormalizedPoint(0f, 1f)
        )

        val DEFAULT_INSET = DocumentQuad(
            topLeft = NormalizedPoint(0.08f, 0.08f),
            topRight = NormalizedPoint(0.92f, 0.08f),
            bottomRight = NormalizedPoint(0.92f, 0.92f),
            bottomLeft = NormalizedPoint(0.08f, 0.92f)
        )
    }
}

/**
 * Pure-Kotlin document edge detector, 4-point projective perspective flattener,
 * and paper-contrast normalizer (zero external Play Services dependency so it works
 * 100% offline on sideloaded APK / USB installs).
 */
object DocumentFlattener {

    private const val DETECT_MAX_DIM = 320

    /**
     * Automatically detects the brightest sheet-like quadrilateral against a darker/textured background.
     * Uses adaptive luminance thresholding + extreme-corner projection search (min/max x+y and x-y)
     * on a fast <=320px sample. Falls back to [DocumentQuad.DEFAULT_INSET] when edges are ambiguous.
     */
    fun detectDocumentQuad(source: Bitmap): DocumentQuad {
        val sample = ImageProcessor.scaleDownToMaxLongEdge(source, DETECT_MAX_DIM)
        val w = sample.width
        val h = sample.height
        if (w < 20 || h < 20) {
            if (sample !== source) sample.recycle()
            return DocumentQuad.DEFAULT_INSET
        }

        val pixels = IntArray(w * h)
        sample.getPixels(pixels, 0, w, 0, 0, w, h)

        val luma = IntArray(w * h)
        val hist = IntArray(256)
        for (i in pixels.indices) {
            val p = pixels[i]
            val r = (p shr 16) and 0xFF
            val g = (p shr 8) and 0xFF
            val b = p and 0xFF
            // Favor bright low-saturation pixels (white/off-white paper sheets)
            val mx = max(r, max(g, b))
            val mn = min(r, min(g, b))
            val satPenalty = ((mx - mn) * 0.45f).roundToInt()
            val y = ((0.299 * r + 0.587 * g + 0.114 * b).roundToInt() - satPenalty).coerceIn(0, 255)
            luma[i] = y
            hist[y]++
        }

        // Otsu threshold to separate foreground paper sheet from background
        val threshold = computeOtsuThreshold(hist, pixels.size).coerceIn(75, 225)
        val mask = BooleanArray(w * h) { idx -> luma[idx] >= threshold }

        // Find the largest 4-connected-ish paper mask bounds by suppressing isolated single-pixel noise
        val clean = BooleanArray(w * h)
        for (y in 1 until h - 1) {
            val row = y * w
            for (x in 1 until w - 1) {
                if (!mask[row + x]) continue
                var neighbors = 0
                if (mask[row + x - 1]) neighbors++
                if (mask[row + x + 1]) neighbors++
                if (mask[row - w + x]) neighbors++
                if (mask[row + w + x]) neighbors++
                if (neighbors >= 3) clean[row + x] = true
            }
        }

        // Extreme corner search over bright boundary points
        var bestTL = Int.MAX_VALUE
        var bestTR = Int.MIN_VALUE
        var bestBR = Int.MIN_VALUE
        var bestBL = Int.MAX_VALUE
        var tlX = 0; var tlY = 0
        var trX = w - 1; var trY = 0
        var brX = w - 1; var brY = h - 1
        var blX = 0; var blY = h - 1
        var count = 0

        for (y in 1 until h - 1) {
            val row = y * w
            for (x in 1 until w - 1) {
                if (!clean[row + x]) continue
                count++
                val isBoundary = !clean[row + x - 1] || !clean[row + x + 1] ||
                    !clean[row - w + x] || !clean[row + w + x]
                if (!isBoundary) continue

                val sum = x + y
                val diff = x - y
                if (sum < bestTL) { bestTL = sum; tlX = x; tlY = y }
                if (diff > bestTR) { bestTR = diff; trX = x; trY = y }
                if (sum > bestBR) { bestBR = sum; brX = x; brY = y }
                if (diff < bestBL) { bestBL = diff; blX = x; blY = y }
            }
        }

        if (sample !== source) sample.recycle()

        val fillRatio = count.toFloat() / (w * h).toFloat()
        if (fillRatio < 0.08f || fillRatio > 0.96f || bestTL == Int.MAX_VALUE) {
            return DocumentQuad.DEFAULT_INSET
        }

        val quad = DocumentQuad(
            topLeft = NormalizedPoint(tlX.toFloat() / (w - 1), tlY.toFloat() / (h - 1)),
            topRight = NormalizedPoint(trX.toFloat() / (w - 1), trY.toFloat() / (h - 1)),
            bottomRight = NormalizedPoint(brX.toFloat() / (w - 1), brY.toFloat() / (h - 1)),
            bottomLeft = NormalizedPoint(blX.toFloat() / (w - 1), blY.toFloat() / (h - 1))
        )

        val area = quad.areaFraction()
        return if (area in 0.10f..0.97f) quad else DocumentQuad.DEFAULT_INSET
    }

    /**
     * Applies a true 4-point projective homography warp (`Matrix.setPolyToPoly`) so the tilted
     * document quadrilateral becomes a flat, rectangular sheet with background completely removed.
     */
    fun flattenAndCropDocument(
        source: Bitmap,
        quad: DocumentQuad,
        enhancePaper: Boolean = true
    ): Bitmap {
        val sw = source.width.toFloat()
        val sh = source.height.toFloat()

        val tlx = quad.topLeft.x * sw
        val tly = quad.topLeft.y * sh
        val trx = quad.topRight.x * sw
        val try_ = quad.topRight.y * sh
        val brx = quad.bottomRight.x * sw
        val bry = quad.bottomRight.y * sh
        val blx = quad.bottomLeft.x * sw
        val bly = quad.bottomLeft.y * sh

        val widthTop = hypot(trx - tlx, try_ - tly)
        val widthBottom = hypot(brx - blx, bry - bly)
        val heightLeft = hypot(blx - tlx, bly - tly)
        val heightRight = hypot(brx - trx, bry - try_)

        val dstW = max(64, max(widthTop, widthBottom).roundToInt())
        val dstH = max(64, max(heightLeft, heightRight).roundToInt())

        val srcPoints = floatArrayOf(tlx, tly, trx, try_, brx, bry, blx, bly)
        val dstPoints = floatArrayOf(0f, 0f, dstW.toFloat(), 0f, dstW.toFloat(), dstH.toFloat(), 0f, dstH.toFloat())

        val matrix = Matrix()
        val ok = matrix.setPolyToPoly(srcPoints, 0, dstPoints, 0, 4)
        if (!ok) {
            return Bitmap.createScaledBitmap(source, dstW, dstH, true)
        }

        val output = Bitmap.createBitmap(dstW, dstH, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(output)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        canvas.drawBitmap(source, matrix, paint)

        return if (enhancePaper) {
            val enhanced = enhanceDocumentPaper(output)
            if (enhanced !== output) output.recycle()
            enhanced
        } else {
            output
        }
    }

    /**
     * Normalizes lighting and boosts text-on-paper contrast (turns gray shadows/warm cab light
     * into crisp dark text on clean white paper for optimal OCR accuracy).
     */
    fun enhanceDocumentPaper(source: Bitmap): Bitmap {
        val w = source.width
        val h = source.height
        val pixels = IntArray(w * h)
        source.getPixels(pixels, 0, w, 0, 0, w, h)

        val hist = IntArray(256)
        for (p in pixels) {
            val r = (p shr 16) and 0xFF
            val g = (p shr 8) and 0xFF
            val b = p and 0xFF
            val y = ((0.299 * r + 0.587 * g + 0.114 * b).roundToInt()).coerceIn(0, 255)
            hist[y]++
        }

        // Find 5th percentile (dark ink) and 85th percentile (paper white)
        val total = pixels.size
        var acc = 0
        var blackPoint = 20
        for (i in 0..255) {
            acc += hist[i]
            if (acc >= total * 0.04) { blackPoint = i; break }
        }
        acc = 0
        var whitePoint = 220
        for (i in 255 downTo 0) {
            acc += hist[i]
            if (acc >= total * 0.14) { whitePoint = i; break }
        }
        if (whitePoint - blackPoint < 35) return source

        val range = (whitePoint - blackPoint).toFloat()
        val lut = IntArray(256) { v ->
            val norm = ((v - blackPoint) / range).coerceIn(0f, 1f)
            // Gentle S-curve pushing background toward crisp white while preserving ink readability
            val lifted = if (norm > 0.78f) 1f else norm
            (lifted * 255f).roundToInt().coerceIn(0, 255)
        }

        val outPixels = IntArray(total)
        for (i in pixels.indices) {
            val p = pixels[i]
            val r = lut[(p shr 16) and 0xFF]
            val g = lut[(p shr 8) and 0xFF]
            val b = lut[p and 0xFF]
            // Subtle warm-cast neutralization for bright paper pixels
            val lum = (r + g + b) / 3
            if (lum > 205 && abs(r - b) < 35) {
                val clean = min(255, lum + 12)
                outPixels[i] = (0xFF shl 24) or (clean shl 16) or (clean shl 8) or clean
            } else {
                outPixels[i] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
            }
        }

        return Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).apply {
            setPixels(outPixels, 0, w, 0, 0, w, h)
        }
    }

    private fun computeOtsuThreshold(hist: IntArray, total: Int): Int {
        var sum = 0.0
        for (t in 0..255) sum += t * hist[t]
        var sumB = 0.0
        var wB = 0
        var maxVar = 0.0
        var bestT = 140
        for (t in 0..255) {
            wB += hist[t]
            if (wB == 0) continue
            val wF = total - wB
            if (wF == 0) break
            sumB += t * hist[t]
            val mB = sumB / wB
            val mF = (sum - sumB) / wF
            val diff = mB - mF
            val between = wB.toDouble() * wF.toDouble() * diff * diff
            if (between > maxVar) {
                maxVar = between
                bestT = t
            }
        }
        return bestT
    }
}
