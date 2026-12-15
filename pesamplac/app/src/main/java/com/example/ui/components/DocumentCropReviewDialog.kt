package com.example.ui.components

import android.graphics.Bitmap
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoFixHigh
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Crop
import androidx.compose.material.icons.filled.CropFree
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.data.media.DocumentFlattener
import com.example.data.media.DocumentQuad
import com.example.data.media.ImageProcessor
import com.example.data.media.NormalizedPoint
import com.example.domain.ServerCameraConfig
import com.example.ui.theme.AccentMeldunek
import com.example.ui.theme.Slate300
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate800
import com.example.ui.theme.Slate900
import com.example.ui.theme.Slate950
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.hypot
import kotlin.math.min

/**
 * Interactive document straightening & background-removal review screen:
 * - Auto-detects the 4 corners of the paper sheet on load
 * - Lets the driver drag any corner with glove-sized hit targets
 * - Live "Na płasko" preview showing the flattened, background-free, contrast-enhanced scan
 */
@Composable
fun DocumentCropReviewDialog(
    hdFile: File,
    cameraConfig: ServerCameraConfig,
    onConfirm: (quad: DocumentQuad, flatten: Boolean, enhancePaper: Boolean) -> Unit,
    onRetake: () -> Unit,
    onDismiss: () -> Unit
) {
    var previewBitmap by remember(hdFile) { mutableStateOf<Bitmap?>(null) }
    var flattenedPreview by remember { mutableStateOf<Bitmap?>(null) }
    var quad by remember(hdFile) { mutableStateOf(DocumentQuad.DEFAULT_INSET) }
    var autoDetectedQuad by remember(hdFile) { mutableStateOf(DocumentQuad.DEFAULT_INSET) }
    var flattenEnabled by remember { mutableStateOf(cameraConfig.autoFlattenDocument) }
    var enhanceEnabled by remember { mutableStateOf(cameraConfig.enhanceContrast) }
    var showFlattenedPreview by remember { mutableStateOf(false) }
    var isLoading by remember { mutableStateOf(true) }
    var isRenderingFlat by remember { mutableStateOf(false) }

    LaunchedEffect(hdFile) {
        isLoading = true
        val (scaled, detected) = withContext(Dispatchers.IO) {
            val full = ImageProcessor.loadOrientedBitmap(hdFile)
            val det = DocumentFlattener.detectDocumentQuad(full)
            val small = ImageProcessor.scaleDownToMaxLongEdge(full, 1280)
            if (small !== full) full.recycle()
            small to det
        }
        previewBitmap = scaled
        quad = if (cameraConfig.autoCropBackground) detected else DocumentQuad.FULL
        autoDetectedQuad = detected
        isLoading = false
    }

    LaunchedEffect(showFlattenedPreview, quad, flattenEnabled, enhanceEnabled, previewBitmap) {
        val src = previewBitmap ?: return@LaunchedEffect
        if (!showFlattenedPreview) return@LaunchedEffect
        isRenderingFlat = true
        val flat = withContext(Dispatchers.IO) {
            if (flattenEnabled) {
                DocumentFlattener.flattenAndCropDocument(src, quad, enhanceEnabled)
            } else if (enhanceEnabled) {
                DocumentFlattener.enhanceDocumentPaper(src)
            } else {
                src
            }
        }
        flattenedPreview = flat
        isRenderingFlat = false
    }

    DisposableEffect(Unit) {
        onDispose {
            val src = previewBitmap
            val flat = flattenedPreview
            if (flat != null && flat !== src) flat.recycle()
            src?.recycle()
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(Slate950)
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {
            // Top Header
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = if (showFlattenedPreview) "Podgląd: kartka na płasko" else "Wyznacz rogi kartki",
                        style = MaterialTheme.typography.titleLarge,
                        color = Slate50
                    )
                    Text(
                        text = if (showFlattenedPreview) "Sprawdź czy tekst jest prosty i czytelny bez tła"
                        else "Przeciągnij zielone punkty na rogi dokumentu",
                        style = MaterialTheme.typography.bodySmall,
                        color = Slate400
                    )
                }
            }

            // Canvas Preview Area
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp),
                contentAlignment = Alignment.Center
            ) {
                val bmp = previewBitmap
                if (isLoading || bmp == null) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        CircularProgressIndicator(color = AccentMeldunek)
                        Text("Wykrywam krawędzie kartki…", style = MaterialTheme.typography.bodySmall, color = Slate300)
                    }
                } else if (showFlattenedPreview) {
                    val flat = flattenedPreview
                    if (isRenderingFlat || flat == null) {
                        CircularProgressIndicator(color = AccentMeldunek)
                    } else {
                        Surface(
                            color = Slate900,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.padding(6.dp)
                        ) {
                            Image(
                                bitmap = flat.asImageBitmap(),
                                contentDescription = "Wyprostowana kartka",
                                contentScale = ContentScale.Fit,
                                modifier = Modifier.fillMaxSize()
                            )
                        }
                    }
                } else {
                    InteractiveQuadEditor(
                        bitmap = bmp,
                        quad = quad,
                        onQuadChanged = { quad = it }
                    )
                }
            }

            // Mode & Enhancement Controls
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Slate900)
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    FilterChip(
                        selected = !showFlattenedPreview,
                        onClick = { showFlattenedPreview = false },
                        leadingIcon = { Icon(Icons.Filled.Crop, contentDescription = null, modifier = Modifier.size(16.dp)) },
                        label = { Text("Narożniki") },
                        colors = chipColors()
                    )
                    FilterChip(
                        selected = showFlattenedPreview,
                        onClick = { showFlattenedPreview = true },
                        leadingIcon = { Icon(Icons.Filled.Check, contentDescription = null, modifier = Modifier.size(16.dp)) },
                        label = { Text("Podgląd na płasko") },
                        colors = chipColors()
                    )
                    FilterChip(
                        selected = flattenEnabled,
                        onClick = { flattenEnabled = !flattenEnabled },
                        label = { Text("Bez tła (prostowanie)") },
                        colors = chipColors()
                    )
                    FilterChip(
                        selected = enhanceEnabled,
                        onClick = { enhanceEnabled = !enhanceEnabled },
                        leadingIcon = { Icon(Icons.Filled.AutoFixHigh, contentDescription = null, modifier = Modifier.size(16.dp)) },
                        label = { Text("Czysta biel") },
                        colors = chipColors()
                    )
                    FilterChip(
                        selected = false,
                        onClick = { quad = autoDetectedQuad },
                        leadingIcon = { Icon(Icons.Filled.CropFree, contentDescription = null, modifier = Modifier.size(16.dp)) },
                        label = { Text("Auto-wykryj") },
                        colors = chipColors()
                    )
                    FilterChip(
                        selected = quad == DocumentQuad.FULL,
                        onClick = { quad = DocumentQuad.FULL },
                        label = { Text("Pełny kadr") },
                        colors = chipColors()
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    GloveOutlinedButton(
                        text = "Powtórz",
                        icon = Icons.Filled.Refresh,
                        onClick = onRetake,
                        modifier = Modifier.weight(0.42f)
                    )
                    GloveButton(
                        text = "Zapisz kartkę",
                        icon = Icons.Filled.Check,
                        containerColor = AccentMeldunek,
                        onClick = { onConfirm(quad, flattenEnabled, enhanceEnabled) },
                        modifier = Modifier
                            .weight(1f)
                            .testTag("crop_confirm_button")
                    )
                }
            }
        }
    }
}

@Composable
private fun InteractiveQuadEditor(
    bitmap: Bitmap,
    quad: DocumentQuad,
    onQuadChanged: (DocumentQuad) -> Unit
) {
    var activeCorner by remember { mutableIntStateOf(-1) }

    BoxWithConstraints(
        modifier = Modifier.fillMaxSize(),
        contentAlignment = Alignment.Center
    ) {
        val containerW = constraints.maxWidth.toFloat()
        val containerH = constraints.maxHeight.toFloat()
        if (containerW <= 0f || containerH <= 0f) return@BoxWithConstraints

        val scale = min(containerW / bitmap.width.toFloat(), containerH / bitmap.height.toFloat())
        val drawW = bitmap.width * scale
        val drawH = bitmap.height * scale
        val offsetX = (containerW - drawW) / 2f
        val offsetY = (containerH - drawH) / 2f

        fun toScreen(p: NormalizedPoint) = Offset(offsetX + p.x * drawW, offsetY + p.y * drawH)
        fun toNorm(o: Offset) = NormalizedPoint(
            ((o.x - offsetX) / drawW).coerceIn(0f, 1f),
            ((o.y - offsetY) / drawH).coerceIn(0f, 1f)
        )

        var currentQuad by remember(quad) { mutableStateOf(quad) }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .pointerInput(drawW, drawH, offsetX, offsetY) {
                    detectDragGestures(
                        onDragStart = { start ->
                            val pts = listOf(
                                toScreen(currentQuad.topLeft),
                                toScreen(currentQuad.topRight),
                                toScreen(currentQuad.bottomRight),
                                toScreen(currentQuad.bottomLeft)
                            )
                            var closest = -1
                            var bestDist = 140f
                            pts.forEachIndexed { idx, pt ->
                                val d = hypot(pt.x - start.x, pt.y - start.y)
                                if (d < bestDist) {
                                    bestDist = d
                                    closest = idx
                                }
                            }
                            activeCorner = closest
                        },
                        onDragEnd = { activeCorner = -1 },
                        onDragCancel = { activeCorner = -1 },
                        onDrag = { change, _ ->
                            if (activeCorner in 0..3) {
                                change.consume()
                                val updated = currentQuad.withCorner(activeCorner, toNorm(change.position))
                                currentQuad = updated
                                onQuadChanged(updated)
                            }
                        }
                    )
                }
        ) {
            Image(
                bitmap = bitmap.asImageBitmap(),
                contentDescription = "Zdjęcie dokumentu",
                contentScale = ContentScale.Fit,
                modifier = Modifier.fillMaxSize()
            )

            Canvas(modifier = Modifier.fillMaxSize()) {
                val tl = toScreen(currentQuad.topLeft)
                val tr = toScreen(currentQuad.topRight)
                val br = toScreen(currentQuad.bottomRight)
                val bl = toScreen(currentQuad.bottomLeft)

                val poly = Path().apply {
                    moveTo(tl.x, tl.y)
                    lineTo(tr.x, tr.y)
                    lineTo(br.x, br.y)
                    lineTo(bl.x, bl.y)
                    close()
                }

                // Bright emerald outline around detected sheet
                drawPath(
                    path = poly,
                    color = AccentMeldunek.copy(alpha = 0.14f)
                )
                drawPath(
                    path = poly,
                    color = AccentMeldunek,
                    style = Stroke(width = 6f)
                )

                // Large glove-friendly corner handles
                listOf(tl, tr, br, bl).forEachIndexed { idx, pt ->
                    val isActive = idx == activeCorner
                    drawCircle(
                        color = if (isActive) Slate50 else AccentMeldunek,
                        radius = if (isActive) 28f else 22f,
                        center = pt
                    )
                    drawCircle(
                        color = Slate950,
                        radius = if (isActive) 12f else 9f,
                        center = pt
                    )
                }
            }
        }
    }
}

@Composable
private fun chipColors() = FilterChipDefaults.filterChipColors(
    selectedContainerColor = AccentMeldunek,
    selectedLabelColor = Slate950,
    selectedLeadingIconColor = Slate950,
    containerColor = Slate800,
    labelColor = Slate300,
    iconColor = Slate300
)
