package pl.pesam.plac.data.media

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import androidx.exifinterface.media.ExifInterface
import pl.pesam.plac.domain.PhotoPage
import pl.pesam.plac.domain.ServerCameraConfig
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

enum class CompressionPreset(val defaultMaxEdgePx: Int, val defaultJpegQuality: Int) {
    DOCUMENT(2400, 88),
    RECEIPT(1600, 80)
}

data class PhotoQualityReport(
    val blurScore: Double,
    val brightness: Double,
    val isBlurry: Boolean,
    val isDark: Boolean,
    val isOverexposed: Boolean
)

/**
 * Thrown when a scanned/captured document fails the hard blur quality gate
 * so unreadable scans can never be persisted or sent to AI/server.
 */
class BlurryScanException(
    val blurScore: Double,
    val threshold: Double
) : IllegalArgumentException(
    "Skan odrzucony — zdjęcie jest rozmazane (ostrość ${blurScore.roundToInt()}/${threshold.roundToInt()}). Zrób wyraźne zdjęcie."
)

/**
 * Handles dual-tier image capture processing:
 * 1) Runs hard sharpness gate (`assessQuality`) on the raw capture BEFORE saving anything.
 * 2) Keeps untouched 100% HD original JPEG in `filesDir/hd_originals/` for archive upload.
 * 3) Produces auto-enhanced (gamma brightening, local paper whitening + contrast, text sharpening)
 *    compressed JPEG in `filesDir/ocr_compressed/` for fast, accurate Fintable AI extraction.
 */
object ImageProcessor {

    fun decodeWithExifRotation(file: File, maxDecodeEdge: Int = 4096): Bitmap {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(file.absolutePath, bounds)

        var sampleSize = 1
        val maxDim = max(bounds.outWidth, bounds.outHeight)
        while (maxDim / sampleSize > maxDecodeEdge) {
            sampleSize *= 2
        }

        val opts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
        val raw = BitmapFactory.decodeFile(file.absolutePath, opts)
            ?: throw IllegalStateException("Nie udało się odczytać pliku obrazu: ${file.name}")

        val orientation = try {
            ExifInterface(file.absolutePath).getAttributeInt(
                ExifInterface.TAG_ORIENTATION,
                ExifInterface.ORIENTATION_NORMAL
            )
        } catch (_: Exception) {
            ExifInterface.ORIENTATION_NORMAL
        }

        val degrees = when (orientation) {
            ExifInterface.ORIENTATION_ROTATE_90 -> 90f
            ExifInterface.ORIENTATION_ROTATE_180 -> 180f
            ExifInterface.ORIENTATION_ROTATE_270 -> 270f
            else -> 0f
        }
        if (degrees == 0f) return raw

        val matrix = Matrix().apply { postRotate(degrees) }
        val rotated = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, matrix, true)
        if (rotated != raw) raw.recycle()
        return rotated
    }

    fun assessQuality(bitmap: Bitmap, cfg: ServerCameraConfig = ServerCameraConfig()): PhotoQualityReport {
        val w = 240
        val h = ((bitmap.height.toFloat() / bitmap.width.coerceAtLeast(1)) * w).roundToInt().coerceAtLeast(24)
        val thumb = Bitmap.createScaledBitmap(bitmap, w, h, true)
        val pixels = IntArray(w * h)
        thumb.getPixels(pixels, 0, w, 0, 0, w, h)
        if (thumb != bitmap) thumb.recycle()

        val luma = DoubleArray(w * h)
        var sumLuma = 0.0
        for (i in pixels.indices) {
            val c = pixels[i]
            val r = (c shr 16) and 0xFF
            val g = (c shr 8) and 0xFF
            val b = c and 0xFF
            val y = 0.299 * r + 0.587 * g + 0.114 * b
            luma[i] = y
            sumLuma += y
        }
        val meanBrightness = sumLuma / luma.size

        var lapSum = 0.0
        var lapSqSum = 0.0
        var lapCount = 0
        for (y in 1 until h - 1) {
            for (x in 1 until w - 1) {
                val idx = y * w + x
                val lap = 4.0 * luma[idx] - luma[idx - 1] - luma[idx + 1] - luma[idx - w] - luma[idx + w]
                lapSum += lap
                lapSqSum += lap * lap
                lapCount++
            }
        }
        val lapMean = if (lapCount > 0) lapSum / lapCount else 0.0
        val lapVar = if (lapCount > 0) (lapSqSum / lapCount) - (lapMean * lapMean) else 0.0

        return PhotoQualityReport(
            blurScore = lapVar,
            brightness = meanBrightness,
            isBlurry = lapVar < cfg.blurThreshold,
            isDark = meanBrightness < cfg.darkThreshold,
            isOverexposed = meanBrightness > cfg.overexposedThreshold
        )
    }

    /**
     * Runs the 3-stage automatic document enhancement pipeline before sending to AI:
     * 1. Auto-Brightening (Adaptive Gamma Correction) for dark/underexposed captures.
     * 2. Background Whitening & Contrast (local illumination normalization + black/white stretch
     *    that removes gray paper shadows while darkening black print and preserving colored stamps).
     * 3. Text Sharpening (3x3 convolution filter sharpening invoice/WZ table characters).
     */
    fun enhanceDocumentForAi(
        source: Bitmap,
        quality: PhotoQualityReport? = null
    ): Bitmap {
        val w = source.width
        val h = source.height
        if (w < 4 || h < 4) return source.copy(Bitmap.Config.ARGB_8888, false)

        val pixels = IntArray(w * h)
        source.getPixels(pixels, 0, w, 0, 0, w, h)

        // Stage 1: Auto-Rozjaśnianie (Adaptive Gamma Correction)
        applyAutoGammaCorrectionInPlace(pixels, quality)

        // Stage 2: Usuwanie szarego tła i podbicie kontrastu druku oraz pieczątek
        whitenBackgroundAndEnhanceContrastInPlace(pixels, w, h)

        // Stage 3: Wyostrzanie tekstu (3x3 sharpening matrix with low-RAM 3-row rolling buffer)
        applyTextSharpeningInPlace(pixels, w, h)

        val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        out.setPixels(pixels, 0, w, 0, 0, w, h)
        return out
    }

    /**
     * Stage 1: Measures image luminance distribution (mean & 85th percentile paper tone)
     * and applies a fast 256-entry gamma LUT when the capture is dark.
     */
    internal fun applyAutoGammaCorrectionInPlace(
        pixels: IntArray,
        quality: PhotoQualityReport? = null
    ) {
        if (pixels.isEmpty()) return

        val hist = IntArray(256)
        var sumLuma = 0L
        val stride = max(1, pixels.size / 65536)
        var sampled = 0
        var i = 0
        while (i < pixels.size) {
            val c = pixels[i]
            val r = (c shr 16) and 0xFF
            val g = (c shr 8) and 0xFF
            val b = c and 0xFF
            val y = ((77 * r + 150 * g + 29 * b) shr 8).coerceIn(0, 255)
            hist[y]++
            sumLuma += y
            sampled++
            i += stride
        }
        if (sampled == 0) return

        val meanLuma = sumLuma.toDouble() / sampled.toDouble()
        val p85Target = (sampled * 0.85).toInt()
        var acc = 0
        var p85 = 255
        for (v in 0..255) {
            acc += hist[v]
            if (acc >= p85Target) {
                p85 = v
                break
            }
        }

        val needsBrightening = (p85 < 200 || meanLuma < 150.0 || quality?.isDark == true) && p85 > 12
        if (!needsBrightening) return

        val ratio = p85.coerceIn(30, 200) / 200.0
        val gamma = (0.48 + 0.46 * ratio).coerceIn(0.50, 0.94)

        val lut = IntArray(256) { v ->
            ((v / 255.0).pow(gamma) * 255.0).roundToInt().coerceIn(0, 255)
        }

        for (idx in pixels.indices) {
            val c = pixels[idx]
            val r = lut[(c shr 16) and 0xFF]
            val g = lut[(c shr 8) and 0xFF]
            val b = lut[c and 0xFF]
            pixels[idx] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
        }
    }

    /**
     * Stage 2: Estimates local paper illumination via a downscaled morphological dilation +
     * smoothing grid, divides each pixel by its local background to whiten gray/shadowed paper,
     * and applies a soft contrast curve to darken black ink and keep colored stamps crisp.
     */
    internal fun whitenBackgroundAndEnhanceContrastInPlace(
        pixels: IntArray,
        w: Int,
        h: Int
    ) {
        val bgW = min(48, max(8, w / 24))
        val bgH = min(64, max(8, (h.toFloat() * bgW / w.coerceAtLeast(1)).roundToInt()))

        // Downsample pixels to low-res illumination grid
        val smallBmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        smallBmp.setPixels(pixels, 0, w, 0, 0, w, h)
        val lowRes = Bitmap.createScaledBitmap(smallBmp, bgW, bgH, true)
        smallBmp.recycle()

        val bgPixels = IntArray(bgW * bgH)
        lowRes.getPixels(bgPixels, 0, bgW, 0, 0, bgW, bgH)

        // Two passes of 3x3 morphological dilation (local max) remove text/lines, leaving paper illumination
        var dilated = dilate3x3(bgPixels, bgW, bgH)
        dilated = dilate3x3(dilated, bgW, bgH)
        // Smooth illumination map so there are no blocky transitions
        val smoothed = boxBlur3x3(dilated, bgW, bgH)

        val bgMapSmall = Bitmap.createBitmap(bgW, bgH, Bitmap.Config.ARGB_8888)
        bgMapSmall.setPixels(smoothed, 0, bgW, 0, 0, bgW, bgH)
        lowRes.recycle()

        val bgMapFull = Bitmap.createScaledBitmap(bgMapSmall, w, h, true)
        bgMapSmall.recycle()

        val bgRow = IntArray(w)
        // Contrast LUT: clip >= 228 to pure white (255), <= 28 to jet black (0), deepen mid-darks
        val blackPoint = 28.0
        val whitePoint = 228.0
        val span = whitePoint - blackPoint
        val contrastLut = IntArray(256) { v ->
            when {
                v <= blackPoint -> 0
                v >= whitePoint -> 255
                else -> {
                    val norm = (v - blackPoint) / span
                    (norm.pow(1.28) * 255.0).roundToInt().coerceIn(0, 255)
                }
            }
        }

        // Process row-by-row so we never allocate a second full-resolution IntArray
        for (y in 0 until h) {
            bgMapFull.getPixels(bgRow, 0, w, 0, y, w, 1)
            val rowOffset = y * w
            for (x in 0 until w) {
                val c = pixels[rowOffset + x]
                val bg = bgRow[x]

                val bgR = max((bg shr 16) and 0xFF, 64)
                val bgG = max((bg shr 8) and 0xFF, 64)
                val bgB = max(bg and 0xFF, 64)

                val nr = (((c shr 16) and 0xFF) * 255 / bgR).coerceIn(0, 255)
                val ng = (((c shr 8) and 0xFF) * 255 / bgG).coerceIn(0, 255)
                val nb = ((c and 0xFF) * 255 / bgB).coerceIn(0, 255)

                val outR = contrastLut[nr]
                val outG = contrastLut[ng]
                val outB = contrastLut[nb]
                pixels[rowOffset + x] = (0xFF shl 24) or (outR shl 16) or (outG shl 8) or outB
            }
        }
        bgMapFull.recycle()
    }

    /**
     * Stage 3: 3x3 sharpening convolution kernel [0,-0.35,0 / -0.35,2.40,-0.35 / 0,-0.35,0]
     * using a 3-row rolling buffer (~30 KB RAM) to sharpen invoice/WZ table fonts without halos.
     */
    internal fun applyTextSharpeningInPlace(
        pixels: IntArray,
        w: Int,
        h: Int
    ) {
        if (w < 3 || h < 3) return

        var prevRow = IntArray(w)
        var currRow = IntArray(w)
        var nextRow = IntArray(w)

        System.arraycopy(pixels, 0, prevRow, 0, w)
        System.arraycopy(pixels, w, currRow, 0, w)

        for (y in 1 until h - 1) {
            val nextOffset = (y + 1) * w
            System.arraycopy(pixels, nextOffset, nextRow, 0, w)
            val rowOffset = y * w

            for (x in 1 until w - 1) {
                val c = currRow[x]
                val l = currRow[x - 1]
                val r = currRow[x + 1]
                val t = prevRow[x]
                val b = nextRow[x]

                val cR = (c shr 16) and 0xFF
                val cG = (c shr 8) and 0xFF
                val cB = c and 0xFF

                val nR = ((l shr 16) and 0xFF) + ((r shr 16) and 0xFF) + ((t shr 16) and 0xFF) + ((b shr 16) and 0xFF)
                val nG = ((l shr 8) and 0xFF) + ((r shr 8) and 0xFF) + ((t shr 8) and 0xFF) + ((b shr 8) and 0xFF)
                val nB = (l and 0xFF) + (r and 0xFF) + (t and 0xFF) + (b and 0xFF)

                val outR = ((cR * 240 - nR * 35) / 100).coerceIn(0, 255)
                val outG = ((cG * 240 - nG * 35) / 100).coerceIn(0, 255)
                val outB = ((cB * 240 - nB * 35) / 100).coerceIn(0, 255)

                pixels[rowOffset + x] = (0xFF shl 24) or (outR shl 16) or (outG shl 8) or outB
            }

            // Rotate row buffers with zero allocations
            val tmp = prevRow
            prevRow = currRow
            currRow = nextRow
            nextRow = tmp
        }
    }

    private fun dilate3x3(src: IntArray, w: Int, h: Int): IntArray {
        val dst = IntArray(src.size)
        for (y in 0 until h) {
            val y0 = max(0, y - 1)
            val y1 = min(h - 1, y + 1)
            for (x in 0 until w) {
                val x0 = max(0, x - 1)
                val x1 = min(w - 1, x + 1)
                var maxR = 0
                var maxG = 0
                var maxB = 0
                for (yy in y0..y1) {
                    val rowOff = yy * w
                    for (xx in x0..x1) {
                        val c = src[rowOff + xx]
                        val r = (c shr 16) and 0xFF
                        val g = (c shr 8) and 0xFF
                        val b = c and 0xFF
                        if (r > maxR) maxR = r
                        if (g > maxG) maxG = g
                        if (b > maxB) maxB = b
                    }
                }
                dst[y * w + x] = (0xFF shl 24) or (maxR shl 16) or (maxG shl 8) or maxB
            }
        }
        return dst
    }

    private fun boxBlur3x3(src: IntArray, w: Int, h: Int): IntArray {
        val dst = IntArray(src.size)
        for (y in 0 until h) {
            val y0 = max(0, y - 1)
            val y1 = min(h - 1, y + 1)
            for (x in 0 until w) {
                val x0 = max(0, x - 1)
                val x1 = min(w - 1, x + 1)
                var sumR = 0
                var sumG = 0
                var sumB = 0
                var count = 0
                for (yy in y0..y1) {
                    val rowOff = yy * w
                    for (xx in x0..x1) {
                        val c = src[rowOff + xx]
                        sumR += (c shr 16) and 0xFF
                        sumG += (c shr 8) and 0xFF
                        sumB += c and 0xFF
                        count++
                    }
                }
                val r = sumR / count
                val g = sumG / count
                val b = sumB / count
                dst[y * w + x] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
            }
        }
        return dst
    }

    private const val DOC_TARGET_MAX_BYTES = 1050 * 1024 // ~1.05 MB crisp A4 quality for tables/fine print
    private const val DOC_HARD_CAP_BYTES = 1250 * 1024
    private const val DOC_FALLBACK_EDGE_PX = 1900
    private const val DOC_MIN_QUALITY = 72

    private const val RECEIPT_TARGET_MAX_BYTES = 750 * 1024 // ~750 KB crisp quality while staying safe under 4.5 MB payload for 5 pages
    private const val RECEIPT_HARD_CAP_BYTES = 850 * 1024
    private const val RECEIPT_FALLBACK_EDGE_PX = 1600
    private const val RECEIPT_MIN_QUALITY = 65

    fun userHdArchiveDir(context: Context, userId: String?): File {
        val safeUid = (userId ?: "anonymous")
            .trim()
            .replace(Regex("[^A-Za-z0-9_-]"), "_")
            .ifBlank { "anonymous" }
            .take(64)
        return File(context.filesDir, "hd_originals/$safeUid").apply { mkdirs() }
    }

    fun processCapturedFile(
        context: Context,
        hdOriginalFile: File,
        preset: CompressionPreset,
        pageIndex: Int,
        cameraConfig: ServerCameraConfig = ServerCameraConfig(),
        userId: String? = null,
        rejectBlurry: Boolean = true
    ): PhotoPage {
        val source = decodeWithExifRotation(hdOriginalFile)
        try {
            val detectedQuad = if (cameraConfig.autoCropBackground) {
                DocumentFlattener.detectDocumentQuad(source)
            } else {
                DocumentQuad.FULL_FRAME
            }
            return processBitmapInternal(
                context = context,
                sourceBitmap = source,
                hdOriginalFile = hdOriginalFile,
                preset = preset,
                pageIndex = pageIndex,
                quad = detectedQuad,
                flatten = cameraConfig.autoFlattenDocument,
                enhancePaper = cameraConfig.enhanceContrast,
                cameraConfig = cameraConfig,
                userId = userId,
                rejectBlurry = rejectBlurry
            )
        } finally {
            source.recycle()
        }
    }

    /**
     * Processes a page already cropped & flattened by Google ML Kit Document Scanner:
     * 1) Runs hard blur gate on the raw scan (throws [BlurryScanException] if unreadable).
     * 2) Saves untouched HD scan to `filesDir/hd_originals/<uid>/`.
     * 3) Runs automatic digital enhancement (gamma brightening, gray background whitening & contrast,
     *    text sharpening) and compresses to `filesDir/ocr_compressed/` for fast, accurate AI OCR.
     */
    fun processScannedDocumentFile(
        context: Context,
        scannedFile: File,
        preset: CompressionPreset,
        pageIndex: Int,
        cameraConfig: ServerCameraConfig = ServerCameraConfig(),
        userId: String? = null,
        rejectBlurry: Boolean = true
    ): PhotoPage {
        val source = decodeWithExifRotation(scannedFile)
        try {
            return processBitmapInternal(
                context = context,
                sourceBitmap = source,
                hdOriginalFile = scannedFile,
                preset = preset,
                pageIndex = pageIndex,
                quad = DocumentQuad.FULL_FRAME,
                flatten = false,
                enhancePaper = cameraConfig.enhanceContrast,
                cameraConfig = cameraConfig,
                userId = userId,
                rejectBlurry = rejectBlurry
            )
        } finally {
            source.recycle()
        }
    }

    fun processFileWithQuad(
        context: Context,
        hdOriginalFile: File,
        preset: CompressionPreset,
        pageIndex: Int,
        quad: DocumentQuad,
        flatten: Boolean,
        enhancePaper: Boolean,
        cameraConfig: ServerCameraConfig = ServerCameraConfig(),
        userId: String? = null,
        rejectBlurry: Boolean = true
    ): PhotoPage {
        val source = decodeWithExifRotation(hdOriginalFile)
        try {
            return processBitmapInternal(
                context = context,
                sourceBitmap = source,
                hdOriginalFile = hdOriginalFile,
                preset = preset,
                pageIndex = pageIndex,
                quad = quad,
                flatten = flatten,
                enhancePaper = enhancePaper || cameraConfig.enhanceContrast,
                cameraConfig = cameraConfig,
                userId = userId,
                rejectBlurry = rejectBlurry
            )
        } finally {
            source.recycle()
        }
    }

    private fun processBitmapInternal(
        context: Context,
        sourceBitmap: Bitmap,
        hdOriginalFile: File,
        preset: CompressionPreset,
        pageIndex: Int,
        quad: DocumentQuad,
        flatten: Boolean,
        enhancePaper: Boolean,
        cameraConfig: ServerCameraConfig,
        userId: String?,
        rejectBlurry: Boolean
    ): PhotoPage {
        // Hard Auto-Reject: assess raw sharpness BEFORE any sharpening or saving
        val quality = assessQuality(sourceBitmap, cameraConfig)
        if (rejectBlurry && quality.isBlurry) {
            throw BlurryScanException(quality.blurScore, cameraConfig.blurThreshold)
        }

        val ocrMaxEdge = if (preset == CompressionPreset.DOCUMENT) {
            min(cameraConfig.documentMaxEdgePx, 2400)
        } else {
            min(cameraConfig.receiptMaxEdgePx, 1600)
        }
        val jpegQuality = if (preset == CompressionPreset.DOCUMENT) {
            min(cameraConfig.documentJpegQuality, 88)
        } else {
            min(cameraConfig.receiptJpegQuality, 80)
        }

        val hdDir = userHdArchiveDir(context, userId)
        val ts = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        val permanentHd = File(hdDir, "HD_${ts}_${UUID.randomUUID().toString().take(6)}.jpg")
        if (hdOriginalFile.absolutePath != permanentHd.absolutePath) {
            hdOriginalFile.copyTo(permanentHd, overwrite = true)
        }

        val flattened = if (flatten && !quad.isFullFrame()) {
            DocumentFlattener.flattenPerspective(sourceBitmap, quad, ocrMaxEdge)
        } else {
            scaleDownToMaxEdge(sourceBitmap, ocrMaxEdge)
        }

        val finalBitmap = if (enhancePaper) {
            enhanceDocumentForAi(flattened, quality).also {
                if (flattened != sourceBitmap) flattened.recycle()
            }
        } else {
            flattened
        }

        val ocrDir = File(context.filesDir, "ocr_compressed").apply { mkdirs() }
        val compressedFile = File(ocrDir, "OCR_${pageIndex}_${UUID.randomUUID()}.jpg")
        val compressedBytes = compressBitmapToTargetBytes(finalBitmap, jpegQuality, preset)
        FileOutputStream(compressedFile).use { fos ->
            fos.write(compressedBytes)
        }
        if (finalBitmap != sourceBitmap) finalBitmap.recycle()

        return PhotoPage(
            pageIndex = pageIndex,
            compressedPath = compressedFile.absolutePath,
            hdOriginalPath = permanentHd.absolutePath,
            blurScore = quality.blurScore,
            brightness = quality.brightness,
            isBlurry = quality.isBlurry,
            isDark = quality.isDark,
            isOverexposed = quality.isOverexposed
        )
    }

    private fun compressBitmapToTargetBytes(
        bitmap: Bitmap,
        startQuality: Int,
        preset: CompressionPreset
    ): ByteArray {
        val targetMaxBytes = if (preset == CompressionPreset.DOCUMENT) DOC_TARGET_MAX_BYTES else RECEIPT_TARGET_MAX_BYTES
        val hardCapBytes = if (preset == CompressionPreset.DOCUMENT) DOC_HARD_CAP_BYTES else RECEIPT_HARD_CAP_BYTES
        val fallbackEdgePx = if (preset == CompressionPreset.DOCUMENT) DOC_FALLBACK_EDGE_PX else RECEIPT_FALLBACK_EDGE_PX
        val minQuality = if (preset == CompressionPreset.DOCUMENT) DOC_MIN_QUALITY else RECEIPT_MIN_QUALITY

        val baos = ByteArrayOutputStream()
        var q = startQuality.coerceIn(75, 88)
        while (q >= 75) {
            baos.reset()
            bitmap.compress(Bitmap.CompressFormat.JPEG, q, baos)
            if (baos.size() <= targetMaxBytes) {
                return baos.toByteArray()
            }
            q -= 4
        }
        if (baos.size() <= hardCapBytes) {
            return baos.toByteArray()
        }
        val smaller = scaleDownToMaxEdge(bitmap, fallbackEdgePx)
        try {
            var q2 = 78
            while (q2 >= minQuality) {
                baos.reset()
                smaller.compress(Bitmap.CompressFormat.JPEG, q2, baos)
                if (baos.size() <= targetMaxBytes) {
                    return baos.toByteArray()
                }
                q2 -= 3
            }
            return baos.toByteArray()
        } finally {
            if (smaller != bitmap) smaller.recycle()
        }
    }

    fun compressResidualPhoto(context: Context, sourceFile: File, maxEdgePx: Int = 1400, quality: Int = 82): File {
        val bmp = decodeWithExifRotation(sourceFile, maxDecodeEdge = 2400)
        val scaled = scaleDownToMaxEdge(bmp, maxEdgePx)
        val outDir = File(context.filesDir, "residual_photos").apply { mkdirs() }
        val outFile = File(outDir, "RES_${UUID.randomUUID()}.jpg")
        FileOutputStream(outFile).use { fos ->
            scaled.compress(Bitmap.CompressFormat.JPEG, quality, fos)
        }
        if (scaled != bmp) scaled.recycle()
        bmp.recycle()
        return outFile
    }

    private fun scaleDownToMaxEdge(bmp: Bitmap, maxEdge: Int): Bitmap {
        val longest = max(bmp.width, bmp.height)
        if (longest <= maxEdge) return bmp
        val ratio = maxEdge.toFloat() / longest.toFloat()
        val w = (bmp.width * ratio).roundToInt().coerceAtLeast(1)
        val h = (bmp.height * ratio).roundToInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(bmp, w, h, true)
    }
}
