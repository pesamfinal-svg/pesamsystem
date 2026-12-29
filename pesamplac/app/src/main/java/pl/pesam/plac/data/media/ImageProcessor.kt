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
 * Handles dual-tier image capture processing:
 * 1) Keeps untouched 100% HD original JPEG in `filesDir/hd_originals/` for archive upload.
 * 2) Produces perspective-flattened, contrast-enhanced compressed JPEG in `filesDir/ocr_compressed/`
 *    for fast Fintable AI extraction.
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
        userId: String? = null
    ): PhotoPage {
        val source = decodeWithExifRotation(hdOriginalFile)
        val detectedQuad = if (cameraConfig.autoCropBackground) {
            DocumentFlattener.detectDocumentQuad(source)
        } else {
            DocumentQuad.FULL_FRAME
        }
        val result = processBitmapInternal(
            context = context,
            sourceBitmap = source,
            hdOriginalFile = hdOriginalFile,
            preset = preset,
            pageIndex = pageIndex,
            quad = detectedQuad,
            flatten = cameraConfig.autoFlattenDocument,
            enhancePaper = cameraConfig.enhanceContrast,
            cameraConfig = cameraConfig,
            userId = userId
        )
        source.recycle()
        return result
    }

    /**
     * Processes a page already cropped & flattened by Google ML Kit Document Scanner:
     * 1) Saves untouched HD scan to `filesDir/hd_originals/<uid>/`.
     * 2) Produces a crisp ~200-300 KB JPEG in `filesDir/ocr_compressed/` for fast AI OCR.
     */
    fun processScannedDocumentFile(
        context: Context,
        scannedFile: File,
        preset: CompressionPreset,
        pageIndex: Int,
        cameraConfig: ServerCameraConfig = ServerCameraConfig(),
        userId: String? = null
    ): PhotoPage {
        val source = decodeWithExifRotation(scannedFile)
        val result = processBitmapInternal(
            context = context,
            sourceBitmap = source,
            hdOriginalFile = scannedFile,
            preset = preset,
            pageIndex = pageIndex,
            quad = DocumentQuad.FULL_FRAME,
            flatten = false,
            enhancePaper = false,
            cameraConfig = cameraConfig,
            userId = userId
        )
        source.recycle()
        return result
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
        userId: String? = null
    ): PhotoPage {
        val source = decodeWithExifRotation(hdOriginalFile)
        val result = processBitmapInternal(
            context = context,
            sourceBitmap = source,
            hdOriginalFile = hdOriginalFile,
            preset = preset,
            pageIndex = pageIndex,
            quad = quad,
            flatten = flatten,
            enhancePaper = enhancePaper,
            cameraConfig = cameraConfig,
            userId = userId
        )
        source.recycle()
        return result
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
        userId: String?
    ): PhotoPage {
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

        val quality = assessQuality(sourceBitmap, cameraConfig)

        val flattened = if (flatten && !quad.isFullFrame()) {
            DocumentFlattener.flattenPerspective(sourceBitmap, quad, ocrMaxEdge)
        } else {
            scaleDownToMaxEdge(sourceBitmap, ocrMaxEdge)
        }

        val finalBitmap = if (enhancePaper) {
            DocumentFlattener.enhanceDocumentContrast(flattened).also {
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
