package com.example.data.media

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import com.example.domain.ImageQualityReport
import com.example.domain.PhotoPage
import com.example.domain.ServerCameraConfig
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import kotlin.math.max
import kotlin.math.roundToInt

enum class CompressionPreset(val maxLongEdgePx: Int, val jpegQuality: Int) {
    DOCUMENT(maxLongEdgePx = 2400, jpegQuality = 85),
    RECEIPT(maxLongEdgePx = 1800, jpegQuality = 84)
}

/**
 * Mirrors image-compress.ts from the web app and adds perspective flattening + paper cleanup:
 * - Saves 100% HD original to filesDir/hd_originals/ for pending_hd_uploads
 * - Optionally flattens the tilted sheet via 4-point homography (removing background)
 * - Optionally normalizes lighting/contrast for crisp black-on-white OCR
 * - Compresses per server-driven [ServerCameraConfig] (defaults: DOCUMENT 2400px Q85, RECEIPT 1800px Q84)
 * - Evaluates sharpness (discrete Laplacian variance) and exposure on 360px sample
 */
object ImageProcessor {

    const val BLUR_THRESHOLD = 95.0
    const val DARK_THRESHOLD = 55.0
    const val OVEREXPOSED_THRESHOLD = 218.0
    private const val ANALYSIS_MAX_DIM = 360

    fun loadOrientedBitmap(file: File): Bitmap {
        val orientationDegrees = readExifRotationDegrees(file)
        val rawBitmap = BitmapFactory.decodeFile(file.absolutePath)
            ?: throw IllegalStateException("Nie udało się odczytać zdjęcia: ${file.name}")
        val oriented = rotateIfNeeded(rawBitmap, orientationDegrees)
        if (oriented !== rawBitmap) rawBitmap.recycle()
        return oriented
    }

    fun detectQuadFromFile(file: File): DocumentQuad {
        val bmp = loadOrientedBitmap(file)
        return try {
            DocumentFlattener.detectDocumentQuad(bmp)
        } finally {
            bmp.recycle()
        }
    }

    fun processCapturedFile(
        context: Context,
        hdOriginalFile: File,
        preset: CompressionPreset,
        pageIndex: Int,
        cameraConfig: ServerCameraConfig = ServerCameraConfig()
    ): PhotoPage {
        val oriented = loadOrientedBitmap(hdOriginalFile)
        val quad = if (cameraConfig.autoFlattenDocument && cameraConfig.autoCropBackground) {
            DocumentFlattener.detectDocumentQuad(oriented)
        } else {
            DocumentQuad.FULL
        }
        return try {
            processBitmapWithQuad(
                context = context,
                orientedSource = oriented,
                hdOriginalFile = hdOriginalFile,
                preset = preset,
                pageIndex = pageIndex,
                quad = quad,
                flatten = cameraConfig.autoFlattenDocument,
                enhancePaper = cameraConfig.enhanceContrast,
                cameraConfig = cameraConfig
            )
        } finally {
            oriented.recycle()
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
        cameraConfig: ServerCameraConfig = ServerCameraConfig()
    ): PhotoPage {
        val oriented = loadOrientedBitmap(hdOriginalFile)
        return try {
            processBitmapWithQuad(
                context = context,
                orientedSource = oriented,
                hdOriginalFile = hdOriginalFile,
                preset = preset,
                pageIndex = pageIndex,
                quad = quad,
                flatten = flatten,
                enhancePaper = enhancePaper,
                cameraConfig = cameraConfig
            )
        } finally {
            oriented.recycle()
        }
    }

    private fun processBitmapWithQuad(
        context: Context,
        orientedSource: Bitmap,
        hdOriginalFile: File,
        preset: CompressionPreset,
        pageIndex: Int,
        quad: DocumentQuad,
        flatten: Boolean,
        enhancePaper: Boolean,
        cameraConfig: ServerCameraConfig
    ): PhotoPage {
        val compressedDir = File(context.filesDir, "ocr_compressed").apply { mkdirs() }
        val compressedFile = File(compressedDir, "ocr_${UUID.randomUUID()}.jpg")

        val maxEdge = when (preset) {
            CompressionPreset.DOCUMENT -> cameraConfig.documentMaxEdgePx.coerceIn(1000, 4096)
            CompressionPreset.RECEIPT -> cameraConfig.receiptMaxEdgePx.coerceIn(800, 3200)
        }
        val jpegQuality = when (preset) {
            CompressionPreset.DOCUMENT -> cameraConfig.documentJpegQuality.coerceIn(60, 98)
            CompressionPreset.RECEIPT -> cameraConfig.receiptJpegQuality.coerceIn(60, 98)
        }

        val working = if (flatten) {
            DocumentFlattener.flattenAndCropDocument(
                source = orientedSource,
                quad = quad,
                enhancePaper = enhancePaper
            )
        } else if (enhancePaper) {
            DocumentFlattener.enhanceDocumentPaper(orientedSource)
        } else {
            orientedSource
        }

        val scaled = scaleDownToMaxLongEdge(working, maxEdge)
        FileOutputStream(compressedFile).use { out ->
            scaled.compress(Bitmap.CompressFormat.JPEG, jpegQuality, out)
        }

        val quality = analyzeBitmapQuality(
            bitmap = scaled,
            blurThreshold = cameraConfig.blurThreshold,
            darkThreshold = cameraConfig.darkThreshold,
            overexposedThreshold = cameraConfig.overexposedThreshold
        )

        if (scaled !== working) scaled.recycle()
        if (working !== orientedSource) working.recycle()

        return PhotoPage(
            id = UUID.randomUUID().toString(),
            compressedPath = compressedFile.absolutePath,
            hdOriginalPath = hdOriginalFile.absolutePath,
            quality = quality,
            pageIndex = pageIndex
        )
    }

    fun scaleDownToMaxLongEdge(source: Bitmap, maxLongEdgePx: Int): Bitmap {
        val longEdge = max(source.width, source.height)
        if (longEdge <= maxLongEdgePx) return source
        val scale = maxLongEdgePx.toFloat() / longEdge.toFloat()
        val newW = max(1, (source.width * scale).roundToInt())
        val newH = max(1, (source.height * scale).roundToInt())
        return Bitmap.createScaledBitmap(source, newW, newH, true)
    }

    /**
     * Computes discrete 3x3 Laplacian variance and mean grayscale luminance on a <=360px sample.
     */
    fun analyzeBitmapQuality(
        bitmap: Bitmap,
        blurThreshold: Double = BLUR_THRESHOLD,
        darkThreshold: Double = DARK_THRESHOLD,
        overexposedThreshold: Double = OVEREXPOSED_THRESHOLD
    ): ImageQualityReport {
        val sample = scaleDownToMaxLongEdge(bitmap, ANALYSIS_MAX_DIM)
        val w = sample.width
        val h = sample.height
        val pixels = IntArray(w * h)
        sample.getPixels(pixels, 0, w, 0, 0, w, h)

        val gray = DoubleArray(w * h)
        var lumSum = 0.0
        for (i in pixels.indices) {
            val p = pixels[i]
            val r = (p shr 16) and 0xFF
            val g = (p shr 8) and 0xFF
            val b = p and 0xFF
            val luma = 0.299 * r + 0.587 * g + 0.114 * b
            gray[i] = luma
            lumSum += luma
        }
        val meanBrightness = if (pixels.isNotEmpty()) lumSum / pixels.size else 0.0

        val laplacianVariance = computeLaplacianVariance(gray, w, h)

        if (sample !== bitmap) sample.recycle()

        return ImageQualityReport(
            width = bitmap.width,
            height = bitmap.height,
            laplacianVariance = laplacianVariance,
            meanBrightness = meanBrightness,
            isBlurry = laplacianVariance < blurThreshold,
            isTooDark = meanBrightness < darkThreshold,
            isOverexposed = meanBrightness > overexposedThreshold
        )
    }

    /**
     * Fast Y-plane Laplacian variance for real-time CameraX ImageAnalysis focus metering.
     */
    fun computeLaplacianVarianceFromLuma(
        yBytes: ByteArray,
        width: Int,
        height: Int,
        rowStride: Int,
        sampleStep: Int = 4
    ): Double {
        if (width < sampleStep * 3 || height < sampleStep * 3) return 0.0
        val sw = width / sampleStep
        val sh = height / sampleStep
        val gray = DoubleArray(sw * sh)
        for (sy in 0 until sh) {
            val yRow = sy * sampleStep * rowStride
            for (sx in 0 until sw) {
                val idx = yRow + sx * sampleStep
                if (idx < yBytes.size) {
                    gray[sy * sw + sx] = (yBytes[idx].toInt() and 0xFF).toDouble()
                }
            }
        }
        return computeLaplacianVariance(gray, sw, sh)
    }

    private fun computeLaplacianVariance(gray: DoubleArray, w: Int, h: Int): Double {
        if (w < 3 || h < 3) return 0.0
        var sum = 0.0
        var sumSq = 0.0
        var count = 0
        for (y in 1 until h - 1) {
            val row = y * w
            for (x in 1 until w - 1) {
                val c = gray[row + x]
                val lap = gray[row - w + x] + gray[row + w + x] +
                    gray[row + x - 1] + gray[row + x + 1] - (4.0 * c)
                sum += lap
                sumSq += lap * lap
                count++
            }
        }
        if (count == 0) return 0.0
        val meanLap = sum / count
        return (sumSq / count) - (meanLap * meanLap)
    }

    fun createHdOutputFile(context: Context, prefix: String = "hd"): File {
        val dir = File(context.filesDir, "hd_originals").apply { mkdirs() }
        return File(dir, "${prefix}_${System.currentTimeMillis()}_${UUID.randomUUID().toString().take(6)}.jpg")
    }

    fun createResidualPhotoFile(context: Context): File {
        val dir = File(context.filesDir, "residual_photos").apply { mkdirs() }
        return File(dir, "residual_${System.currentTimeMillis()}_${UUID.randomUUID().toString().take(6)}.jpg")
    }

    private fun readExifRotationDegrees(file: File): Float {
        return try {
            val exif = ExifInterface(file.absolutePath)
            when (exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
        } catch (_: Exception) {
            0f
        }
    }

    private fun rotateIfNeeded(bitmap: Bitmap, degrees: Float): Bitmap {
        if (degrees == 0f) return bitmap
        val matrix = Matrix().apply { postRotate(degrees) }
        return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
    }
}
