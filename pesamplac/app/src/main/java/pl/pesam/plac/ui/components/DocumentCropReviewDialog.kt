package pl.pesam.plac.ui.components

import android.graphics.Bitmap
import android.widget.Toast
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import pl.pesam.plac.data.media.DocumentQuad
import pl.pesam.plac.data.media.ImageProcessor
import pl.pesam.plac.data.media.PhotoQualityReport
import pl.pesam.plac.domain.ServerCameraConfig
import pl.pesam.plac.ui.theme.AccentMeldunek
import pl.pesam.plac.ui.theme.Slate100
import pl.pesam.plac.ui.theme.Slate300
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate900
import pl.pesam.plac.ui.theme.Slate950
import pl.pesam.plac.ui.theme.StatusError
import pl.pesam.plac.ui.theme.StatusWarning
import java.io.File

/**
 * Sharpness & quality gate review dialog.
 * Enforces Hard Auto-Reject: blurry captures hide the confirm button, delete the file,
 * display an error message, and automatically reopen the scanner.
 */
@Composable
fun DocumentCropReviewDialog(
    photoFile: File,
    cameraConfig: ServerCameraConfig,
    onRetake: () -> Unit,
    onConfirm: (quad: DocumentQuad, flatten: Boolean, enhancePaper: Boolean) -> Unit
) {
    val context = LocalContext.current
    var previewBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var quality by remember { mutableStateOf<PhotoQualityReport?>(null) }
    var autoRetakeTriggered by remember(photoFile) { mutableStateOf(false) }

    LaunchedEffect(photoFile) {
        withContext(Dispatchers.IO) {
            val bmp = ImageProcessor.decodeWithExifRotation(photoFile, maxDecodeEdge = 1600)
            val qual = ImageProcessor.assessQuality(bmp, cameraConfig)
            previewBitmap = bmp
            quality = qual
        }
    }

    val isBlurry = quality?.isBlurry == true

    // Hard Auto-Reject: immediately reject blurry file and reopen scanner automatically
    LaunchedEffect(isBlurry, photoFile) {
        if (isBlurry && !autoRetakeTriggered) {
            autoRetakeTriggered = true
            Toast.makeText(
                context,
                "Skan rozmazany — odrzucono! Zrób wyraźne zdjęcie ponownie.",
                Toast.LENGTH_LONG
            ).show()
            withContext(Dispatchers.IO) {
                photoFile.delete()
            }
            delay(900L)
            onRetake()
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
                text = if (isBlurry) "Zdjęcie rozmazane — odrzucono" else "Sprawdź ostrość zdjęcia",
                style = MaterialTheme.typography.titleMedium,
                color = if (isBlurry) StatusError else Slate50
            )

            quality?.let { q ->
                if (q.isBlurry) {
                    Surface(
                        color = StatusError.copy(alpha = 0.20f),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text(
                            text = "Zdjęcie jest nieczytelne (rozmazane) i nie może zostać wysłane. Skaner otworzy się ponownie automatycznie...",
                            color = StatusError,
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.padding(10.dp)
                        )
                    }
                } else {
                    val warnings = buildList {
                        if (q.isDark) add("Ciemne oświetlenie (zostanie automatycznie rozjaśnione)")
                        if (q.isOverexposed) add("Zbyt jasne / prześwietlone")
                    }
                    if (warnings.isNotEmpty()) {
                        Surface(
                            color = StatusWarning.copy(alpha = 0.18f),
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Text(
                                text = "Uwaga: ${warnings.joinToString(", ")}.",
                                color = StatusWarning,
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(10.dp)
                            )
                        }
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
                    Text("Sprawdzanie ostrości zdjęcia...", color = Slate300)
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = {
                        photoFile.delete()
                        onRetake()
                    },
                    modifier = Modifier
                        .weight(1f)
                        .height(54.dp),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text(if (isBlurry) "Otwórz skaner teraz" else "Powtórz", color = Slate100)
                }
                // Confirm button is completely hidden when the scan is blurry (Hard Auto-Reject)
                if (!isBlurry) {
                    Button(
                        onClick = { onConfirm(DocumentQuad.FULL_FRAME, false, true) },
                        enabled = quality != null,
                        modifier = Modifier
                            .weight(1.4f)
                            .height(54.dp),
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = AccentMeldunek,
                            contentColor = Slate950
                        )
                    ) {
                        Text(if (quality == null) "Sprawdzanie..." else "✅ Użyj zdjęcia")
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}
