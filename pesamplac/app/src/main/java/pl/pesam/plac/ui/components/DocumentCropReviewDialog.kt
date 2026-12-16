package pl.pesam.plac.ui.components

import android.graphics.Bitmap
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import pl.pesam.plac.data.media.DocumentFlattener
import pl.pesam.plac.data.media.DocumentQuad
import pl.pesam.plac.data.media.ImageProcessor
import pl.pesam.plac.data.media.PhotoQualityReport
import pl.pesam.plac.data.media.PointNorm
import pl.pesam.plac.domain.ServerCameraConfig
import pl.pesam.plac.ui.theme.AccentMeldunek
import pl.pesam.plac.ui.theme.Slate100
import pl.pesam.plac.ui.theme.Slate300
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate800
import pl.pesam.plac.ui.theme.Slate900
import pl.pesam.plac.ui.theme.Slate950
import pl.pesam.plac.ui.theme.StatusWarning
import java.io.File
import kotlin.math.hypot

/**
 * Interactive 4-corner document crop & perspective flattening review dialog.
 * Allows adjusting document corners, toggling perspective flattening and paper contrast enhancement,
 * and alerts the driver if the capture is blurry or dark before sending to Fintable AI.
 */
@Composable
fun DocumentCropReviewDialog(
    photoFile: File,
    cameraConfig: ServerCameraConfig,
    onRetake: () -> Unit,
    onConfirm: (quad: DocumentQuad, flatten: Boolean, enhancePaper: Boolean) -> Unit
) {
    var previewBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var quad by remember { mutableStateOf(DocumentQuad()) }
    var quality by remember { mutableStateOf<PhotoQualityReport?>(null) }
    var flattenEnabled by remember { mutableStateOf(cameraConfig.autoFlattenDocument) }
    var enhanceEnabled by remember { mutableStateOf(cameraConfig.enhanceContrast) }

    LaunchedEffect(photoFile) {
        withContext(Dispatchers.IO) {
            val bmp = ImageProcessor.decodeWithExifRotation(photoFile, maxDecodeEdge = 1600)
            val detected = if (cameraConfig.autoCropBackground) {
                DocumentFlattener.detectDocumentQuad(bmp)
            } else {
                DocumentQuad.FULL_FRAME
            }
            val qual = ImageProcessor.assessQuality(bmp, cameraConfig)
            previewBitmap = bmp
            quad = detected
            quality = qual
        }
    }

    Dialog(
        onDismissRequest = onRetake,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(Slate950)
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(
                text = "Wykadruj dokument (przeciągnij rogi)",
                style = MaterialTheme.typography.titleMedium,
                color = Slate50
            )

            quality?.let { q ->
                val warnings = buildList {
                    if (q.isBlurry) add("Zdjęcie może być rozmazane")
                    if (q.isDark) add("Za ciemne oświetlenie")
                    if (q.isOverexposed) add("Zbyt jasne / prześwietlone")
                }
                if (warnings.isNotEmpty()) {
                    Surface(
                        color = StatusWarning.copy(alpha = 0.18f),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text(
                            text = "Uwaga: ${warnings.joinToString(", ")}. Zalecamy powtórzenie zdjęcia.",
                            color = StatusWarning,
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.padding(10.dp)
                        )
                    }
                }
            }

            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .background(Slate900, RoundedCornerShape(14.dp)),
                contentAlignment = Alignment.Center
            ) {
                val bmp = previewBitmap
                if (bmp != null) {
                    var boxSize by remember { mutableStateOf(IntSize(1, 1)) }
                    var activeHandle by remember { mutableStateOf<Int?>(null) }

                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .onSizeChanged { boxSize = it }
                            .pointerInput(Unit) {
                                detectDragGestures(
                                    onDragStart = { offset ->
                                        val w = boxSize.width.toFloat().coerceAtLeast(1f)
                                        val h = boxSize.height.toFloat().coerceAtLeast(1f)
                                        val corners = listOf(
                                            Offset(quad.topLeft.x * w, quad.topLeft.y * h),
                                            Offset(quad.topRight.x * w, quad.topRight.y * h),
                                            Offset(quad.bottomRight.x * w, quad.bottomRight.y * h),
                                            Offset(quad.bottomLeft.x * w, quad.bottomLeft.y * h)
                                        )
                                        val nearest = corners.withIndex().minByOrNull { (_, c) ->
                                            hypot((c.x - offset.x).toDouble(), (c.y - offset.y).toDouble())
                                        }
                                        activeHandle = if (nearest != null &&
                                            hypot(
                                                (nearest.value.x - offset.x).toDouble(),
                                                (nearest.value.y - offset.y).toDouble()
                                            ) < 110.0
                                        ) nearest.index else null
                                    },
                                    onDragEnd = { activeHandle = null },
                                    onDragCancel = { activeHandle = null },
                                    onDrag = { change, dragAmount ->
                                        change.consume()
                                        val idx = activeHandle ?: return@detectDragGestures
                                        val w = boxSize.width.toFloat().coerceAtLeast(1f)
                                        val h = boxSize.height.toFloat().coerceAtLeast(1f)
                                        val dx = dragAmount.x / w
                                        val dy = dragAmount.y / h
                                        quad = when (idx) {
                                            0 -> quad.copy(topLeft = PointNorm(quad.topLeft.x + dx, quad.topLeft.y + dy))
                                            1 -> quad.copy(topRight = PointNorm(quad.topRight.x + dx, quad.topRight.y + dy))
                                            2 -> quad.copy(bottomRight = PointNorm(quad.bottomRight.x + dx, quad.bottomRight.y + dy))
                                            else -> quad.copy(bottomLeft = PointNorm(quad.bottomLeft.x + dx, quad.bottomLeft.y + dy))
                                        }.clamped()
                                    }
                                )
                            }
                    ) {
                        Image(
                            bitmap = bmp.asImageBitmap(),
                            contentDescription = "Podgląd zdjęcia",
                            contentScale = ContentScale.FillBounds,
                            modifier = Modifier.fillMaxSize()
                        )
                        Canvas(modifier = Modifier.fillMaxSize()) {
                            val w = size.width
                            val h = size.height
                            val p0 = Offset(quad.topLeft.x * w, quad.topLeft.y * h)
                            val p1 = Offset(quad.topRight.x * w, quad.topRight.y * h)
                            val p2 = Offset(quad.bottomRight.x * w, quad.bottomRight.y * h)
                            val p3 = Offset(quad.bottomLeft.x * w, quad.bottomLeft.y * h)

                            val path = Path().apply {
                                moveTo(p0.x, p0.y)
                                lineTo(p1.x, p1.y)
                                lineTo(p2.x, p2.y)
                                lineTo(p3.x, p3.y)
                                close()
                            }
                            drawPath(path, color = AccentMeldunek, style = Stroke(width = 5f))
                            listOf(p0, p1, p2, p3).forEach { pt ->
                                drawCircle(color = AccentMeldunek, radius = 20f, center = pt)
                                drawCircle(color = Slate950, radius = 10f, center = pt)
                            }
                        }
                    }
                } else {
                    Text("Wczytywanie podglądu...", color = Slate300)
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = flattenEnabled,
                    onClick = { flattenEnabled = !flattenEnabled },
                    label = { Text("Prostuj perspektywę") },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = AccentMeldunek,
                        selectedLabelColor = Slate950,
                        containerColor = Slate800,
                        labelColor = Slate100
                    )
                )
                FilterChip(
                    selected = enhanceEnabled,
                    onClick = { enhanceEnabled = !enhanceEnabled },
                    label = { Text("Popraw kontrast") },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = AccentMeldunek,
                        selectedLabelColor = Slate950,
                        containerColor = Slate800,
                        labelColor = Slate100
                    )
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = onRetake,
                    modifier = Modifier
                        .weight(1f)
                        .height(50.dp),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text("Powtórz", color = Slate100)
                }
                Button(
                    onClick = { onConfirm(quad, flattenEnabled, enhanceEnabled) },
                    modifier = Modifier
                        .weight(1.4f)
                        .height(50.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = AccentMeldunek,
                        contentColor = Slate950
                    )
                ) {
                    Text("Zatwierdź stronę")
                }
            }
        }
    }
}
