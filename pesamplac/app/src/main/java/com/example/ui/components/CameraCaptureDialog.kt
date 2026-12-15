package com.example.ui.components

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.CenterFocusStrong
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.FlashOff
import androidx.compose.material.icons.filled.FlashOn
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.example.R
import com.example.data.media.ImageProcessor
import com.example.domain.ServerCameraConfig
import com.example.ui.theme.AccentMeldunek
import com.example.ui.theme.Slate300
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate800
import com.example.ui.theme.Slate900
import com.example.ui.theme.Slate950
import com.example.ui.theme.StatusError
import com.example.ui.theme.StatusOffline
import com.example.ui.theme.StatusOnline
import kotlinx.coroutines.delay
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

/**
 * Full-screen CameraX document scanner dialog:
 * - Tap-to-focus + exposure metering with animated reticle
 * - Automatic center autofocus lock BEFORE taking the photo
 * - Live real-time sharpness meter (Laplacian variance from ImageAnalysis Y-plane)
 * - Optional Auto-Shutter when sharpness stays above server's blurThreshold
 * - Captures 100% full-sensor HD original for perspective flattening & Google Drive archive
 */
@Composable
fun CameraCaptureDialog(
    title: String,
    outputFileFactory: () -> File,
    cameraConfig: ServerCameraConfig = ServerCameraConfig(),
    onImageCaptured: (File) -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val density = LocalDensity.current

    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
        )
    }
    var captureError by remember { mutableStateOf<String?>(null) }
    var isCapturing by remember { mutableStateOf(false) }
    var isFocusing by remember { mutableStateOf(false) }
    var focusLocked by remember { mutableStateOf(false) }
    var torchOn by remember { mutableStateOf(false) }
    var autoShutter by remember { mutableStateOf(cameraConfig.autoShutterWhenFocused) }
    var liveSharpness by remember { mutableDoubleStateOf(0.0) }
    var sharpStreak by remember { mutableIntStateOf(0) }
    var lastAnalysisMs by remember { mutableLongStateOf(0L) }

    var cameraRef by remember { mutableStateOf<Camera?>(null) }
    var previewViewRef by remember { mutableStateOf<PreviewView?>(null) }
    var imageCaptureRef by remember { mutableStateOf<ImageCapture?>(null) }

    var focusTapOffset by remember { mutableStateOf<Offset?>(null) }
    val analysisExecutor = remember { Executors.newSingleThreadExecutor() }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasCameraPermission = granted
    }

    LaunchedEffect(Unit) {
        if (!hasCameraPermission) {
            permissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    // Hide tap-focus reticle shortly after lock
    LaunchedEffect(focusTapOffset) {
        if (focusTapOffset != null) {
            delay(1800)
            focusTapOffset = null
        }
    }

    fun executeCapture() {
        val capture = imageCaptureRef ?: return
        if (isCapturing) return
        isCapturing = true
        captureError = null
        val outFile = outputFileFactory()
        val options = ImageCapture.OutputFileOptions.Builder(outFile).build()
        capture.takePicture(
            options,
            ContextCompat.getMainExecutor(context),
            object : ImageCapture.OnImageSavedCallback {
                override fun onImageSaved(outputFileResults: ImageCapture.OutputFileResults) {
                    isCapturing = false
                    onImageCaptured(outFile)
                }

                override fun onError(exception: ImageCaptureException) {
                    isCapturing = false
                    captureError = "Błąd zapisu zdjęcia: ${exception.localizedMessage}"
                }
            }
        )
    }

    fun focusAtPointAndCapture(normX: Float, normY: Float, captureAfterFocus: Boolean) {
        val cam = cameraRef
        val pv = previewViewRef
        if (cam == null || pv == null) {
            if (captureAfterFocus) executeCapture()
            return
        }
        isFocusing = true
        focusLocked = false
        val point = pv.meteringPointFactory.createPoint(pv.width * normX, pv.height * normY)
        val action = FocusMeteringAction.Builder(point, FocusMeteringAction.FLAG_AF or FocusMeteringAction.FLAG_AE)
            .setAutoCancelDuration(3, TimeUnit.SECONDS)
            .build()
        val future = cam.cameraControl.startFocusAndMetering(action)
        future.addListener({
            isFocusing = false
            val ok = try { future.get().isFocusSuccessful } catch (_: Exception) { false }
            focusLocked = ok
            if (captureAfterFocus) {
                executeCapture()
            }
        }, ContextCompat.getMainExecutor(context))
    }

    val isSharpEnough = liveSharpness >= cameraConfig.blurThreshold

    // Auto-shutter trigger when sharpness stays above server threshold for 3 consecutive readings
    LaunchedEffect(sharpStreak, autoShutter, isCapturing) {
        if (autoShutter && !isCapturing && sharpStreak >= 3) {
            sharpStreak = 0
            focusAtPointAndCapture(0.5f, 0.5f, captureAfterFocus = true)
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            try {
                cameraRef?.cameraControl?.enableTorch(false)
            } catch (_: Exception) {
            }
            analysisExecutor.shutdown()
        }
    }

    val frameColor = when {
        focusLocked || isSharpEnough -> StatusOnline
        isFocusing -> AccentMeldunek
        else -> StatusOffline.copy(alpha = 0.8f)
    }
    val reticleScale by animateFloatAsState(targetValue = if (isFocusing) 1.2f else 0.95f, label = "reticle")

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Slate950)
        ) {
            if (!hasCameraPermission) {
                Column(
                    modifier = Modifier
                        .align(Alignment.Center)
                        .padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.CameraAlt,
                        contentDescription = null,
                        tint = AccentMeldunek,
                        modifier = Modifier.size(48.dp)
                    )
                    Text(
                        text = "Wymagany dostęp do aparatu",
                        style = MaterialTheme.typography.titleLarge,
                        color = Slate50
                    )
                    Text(
                        text = "Skaner CameraX łapie ostrość, prostuje kartkę na płasko i usuwa tło.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Slate400
                    )
                    GloveButton(
                        text = "Udziel uprawnień",
                        onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) }
                    )
                    GloveOutlinedButton(text = "Zamknij", onClick = onDismiss)
                }
            } else {
                AndroidView(
                    modifier = Modifier
                        .fillMaxSize()
                        .pointerInput(Unit) {
                            detectTapGestures { offset ->
                                focusTapOffset = offset
                                val nx = (offset.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                                val ny = (offset.y / size.height.coerceAtLeast(1)).coerceIn(0f, 1f)
                                focusAtPointAndCapture(nx, ny, captureAfterFocus = false)
                            }
                        },
                    factory = { ctx ->
                        val previewView = PreviewView(ctx).apply {
                            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                            scaleType = PreviewView.ScaleType.FILL_CENTER
                        }
                        previewViewRef = previewView
                        val future = ProcessCameraProvider.getInstance(ctx)
                        future.addListener({
                            try {
                                val provider = future.get()
                                val preview = Preview.Builder().build().also {
                                    it.surfaceProvider = previewView.surfaceProvider
                                }
                                val imageCapture = ImageCapture.Builder()
                                    .setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY)
                                    .build()
                                imageCaptureRef = imageCapture

                                val imageAnalysis = ImageAnalysis.Builder()
                                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                                    .build()
                                    .also { analysis ->
                                        analysis.setAnalyzer(analysisExecutor) { proxy ->
                                            val now = System.currentTimeMillis()
                                            if (now - lastAnalysisMs >= 320L) {
                                                lastAnalysisMs = now
                                                try {
                                                    val plane = proxy.planes[0]
                                                    val buf = plane.buffer
                                                    val bytes = ByteArray(buf.remaining())
                                                    buf.get(bytes)
                                                    val variance = ImageProcessor.computeLaplacianVarianceFromLuma(
                                                        yBytes = bytes,
                                                        width = proxy.width,
                                                        height = proxy.height,
                                                        rowStride = plane.rowStride,
                                                        sampleStep = 4
                                                    )
                                                    ContextCompat.getMainExecutor(ctx).execute {
                                                        liveSharpness = variance
                                                        sharpStreak = if (variance >= cameraConfig.blurThreshold) {
                                                            sharpStreak + 1
                                                        } else {
                                                            0
                                                        }
                                                    }
                                                } catch (_: Exception) {
                                                }
                                            }
                                            proxy.close()
                                        }
                                    }

                                provider.unbindAll()
                                val bound = provider.bindToLifecycle(
                                    lifecycleOwner,
                                    CameraSelector.DEFAULT_BACK_CAMERA,
                                    preview,
                                    imageCapture,
                                    imageAnalysis
                                )
                                cameraRef = bound
                                // Trigger initial center autofocus immediately
                                previewView.post {
                                    focusAtPointAndCapture(0.5f, 0.5f, captureAfterFocus = false)
                                }
                            } catch (e: Exception) {
                                captureError = "Nie można uruchomić aparatu: ${e.localizedMessage}"
                            }
                        }, ContextCompat.getMainExecutor(ctx))
                        previewView
                    }
                )

                // Document framing guide whose border turns green when sharp / focus locked
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 24.dp, vertical = 128.dp)
                        .align(Alignment.Center)
                        .border(
                            width = if (isSharpEnough || focusLocked) 3.dp else 2.dp,
                            color = frameColor,
                            shape = RoundedCornerShape(18.dp)
                        )
                        .padding(160.dp)
                )

                // Tap-to-focus reticle
                focusTapOffset?.let { offset ->
                    val halfPx = with(density) { 32.dp.toPx() }
                    Box(
                        modifier = Modifier
                            .offset { IntOffset((offset.x - halfPx).roundToInt(), (offset.y - halfPx).roundToInt()) }
                            .size(64.dp)
                            .scale(reticleScale)
                            .border(2.dp, frameColor, CircleShape)
                    )
                }

                // Top controls + live focus badge
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 16.dp, vertical = 12.dp)
                        .align(Alignment.TopCenter),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Surface(
                            color = Slate950.copy(alpha = 0.8f),
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, Slate300.copy(alpha = 0.25f))
                        ) {
                            Text(
                                text = title,
                                style = MaterialTheme.typography.titleSmall,
                                color = Slate50,
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)
                            )
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            IconButton(
                                onClick = { focusAtPointAndCapture(0.5f, 0.5f, captureAfterFocus = false) },
                                modifier = Modifier
                                    .size(48.dp)
                                    .clip(CircleShape)
                                    .background(Slate900.copy(alpha = 0.82f))
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.CenterFocusStrong,
                                    contentDescription = "Ustaw ostrość",
                                    tint = if (focusLocked) StatusOnline else Slate50
                                )
                            }
                            IconButton(
                                onClick = {
                                    torchOn = !torchOn
                                    cameraRef?.cameraControl?.enableTorch(torchOn)
                                },
                                modifier = Modifier
                                    .size(48.dp)
                                    .clip(CircleShape)
                                    .background(Slate900.copy(alpha = 0.82f))
                            ) {
                                Icon(
                                    imageVector = if (torchOn) Icons.Filled.FlashOn else Icons.Filled.FlashOff,
                                    contentDescription = "Latarka",
                                    tint = if (torchOn) AccentMeldunek else Slate50
                                )
                            }
                            IconButton(
                                onClick = onDismiss,
                                modifier = Modifier
                                    .size(48.dp)
                                    .clip(CircleShape)
                                    .background(Slate900.copy(alpha = 0.82f))
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Close,
                                    contentDescription = stringResource(R.string.cd_close),
                                    tint = Slate50
                                )
                            }
                        }
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Surface(
                            color = frameColor.copy(alpha = 0.2f),
                            shape = RoundedCornerShape(999.dp),
                            border = BorderStroke(1.dp, frameColor.copy(alpha = 0.6f))
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = if (isSharpEnough || focusLocked) Icons.Filled.CheckCircle else Icons.Filled.CenterFocusStrong,
                                    contentDescription = null,
                                    tint = frameColor,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = when {
                                        isFocusing -> "Łapię ostrość…"
                                        isSharpEnough -> "Ostrość OK (${liveSharpness.toInt()})"
                                        else -> "Zbliż / ustabilizuj (${liveSharpness.toInt()}/${cameraConfig.blurThreshold.toInt()})"
                                    },
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Slate50
                                )
                            }
                        }

                        FilterChip(
                            selected = autoShutter,
                            onClick = { autoShutter = !autoShutter },
                            leadingIcon = {
                                Icon(
                                    imageVector = Icons.Filled.AutoAwesome,
                                    contentDescription = null,
                                    modifier = Modifier.size(15.dp)
                                )
                            },
                            label = { Text(if (autoShutter) "Auto-migawka: WŁ" else "Auto-migawka") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = AccentMeldunek,
                                selectedLabelColor = Slate950,
                                selectedLeadingIconColor = Slate950,
                                containerColor = Slate900.copy(alpha = 0.85f),
                                labelColor = Slate300,
                                iconColor = Slate300
                            )
                        )
                    }
                }

                // Bottom shutter bar
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .align(Alignment.BottomCenter)
                        .background(Slate950.copy(alpha = 0.82f))
                        .navigationBarsPadding()
                        .padding(vertical = 18.dp, horizontal = 24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (captureError != null) {
                        Text(
                            text = captureError!!,
                            style = MaterialTheme.typography.bodySmall,
                            color = StatusError
                        )
                    } else {
                        Text(
                            text = "Dotknij kartki aby wyostrzyć • Po zdjęciu wyprostujemy ją na płasko bez tła",
                            style = MaterialTheme.typography.bodySmall,
                            color = Slate300
                        )
                    }

                    Box(
                        modifier = Modifier
                            .size(76.dp)
                            .clip(CircleShape)
                            .border(4.dp, if (isSharpEnough || focusLocked) StatusOnline else Slate50, CircleShape)
                            .background(if (isCapturing || isFocusing) Slate800 else AccentMeldunek)
                            .clickable(enabled = !isCapturing && !isFocusing) {
                                // Always lock center focus before snapping if not already locked sharp
                                if (isSharpEnough || focusLocked) {
                                    executeCapture()
                                } else {
                                    focusAtPointAndCapture(0.5f, 0.5f, captureAfterFocus = true)
                                }
                            }
                            .testTag("camera_shutter_button"),
                        contentAlignment = Alignment.Center
                    ) {
                        if (isCapturing || isFocusing) {
                            CircularProgressIndicator(
                                color = AccentMeldunek,
                                strokeWidth = 3.dp,
                                modifier = Modifier.size(32.dp)
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Filled.CameraAlt,
                                contentDescription = stringResource(R.string.cd_camera_capture),
                                tint = Slate950,
                                modifier = Modifier.size(32.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}
