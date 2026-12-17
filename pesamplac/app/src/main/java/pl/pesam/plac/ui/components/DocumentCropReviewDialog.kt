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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.statusBarsPadding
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
    var quality by remember { mutableStateOf<PhotoQualityReport?>(null) }

    LaunchedEffect(photoFile) {
        withContext(Dispatchers.IO) {
            val bmp = ImageProcessor.decodeWithExifRotation(photoFile, maxDecodeEdge = 1600)
            val qual = ImageProcessor.assessQuality(bmp, cameraConfig)
            previewBitmap = bmp
            quality = qual
        }
    }

    Dialog(
        onDismissRequest = onRetake,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            decorFitsSystemWindows = false
        )
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(Slate950)
                .safeDrawingPadding()
                .padding(horizontal = 14.dp, vertical = 12.dp)
                .padding(bottom = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "Sprawdź ostrość zdjęcia",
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
                    Image(
                        bitmap = bmp.asImageBitmap(),
                        contentDescription = "Podgląd zdjęcia",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(6.dp)
                    )
                } else {
                    Text("Wczytywanie podglądu...", color = Slate300)
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = onRetake,
                    modifier = Modifier
                        .weight(1f)
                        .height(54.dp),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text("Powtórz", color = Slate100)
                }
                Button(
                    onClick = { onConfirm(DocumentQuad.FULL_FRAME, false, false) },
                    modifier = Modifier
                        .weight(1.4f)
                        .height(54.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = AccentMeldunek,
                        contentColor = Slate950
                    )
                ) {
                    Text("✅ Użyj zdjęcia")
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}
