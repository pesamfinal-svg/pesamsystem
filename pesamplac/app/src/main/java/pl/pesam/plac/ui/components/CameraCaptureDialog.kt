package pl.pesam.plac.ui.components

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import pl.pesam.plac.data.media.SystemTorchController
import java.io.File
import java.io.FileOutputStream
import java.util.UUID

/**
 * Launches Google ML Kit Document Scanner (live edge detection, perspective flattening,
 * multi-page scan, and manual corner adjustment) and returns scanned JPEG files in `cacheDir`.
 * Falls back automatically to the native Android system camera ([CameraCaptureDialog]) if
 * Google Play Services document scanner is unavailable.
 */
@Composable
fun DocumentScannerLauncher(
    maxPages: Int = 10,
    onDismiss: () -> Unit,
    onPagesScanned: (List<File>) -> Unit
) {
    val context = LocalContext.current
    var fallbackToSystemCamera by remember { mutableStateOf(false) }
    var launched by remember { mutableStateOf(false) }

    DisposableEffect(Unit) {
        onDispose {
            SystemTorchController.turnOff(context)
        }
    }

    if (fallbackToSystemCamera) {
        CameraCaptureDialog(
            onDismiss = onDismiss,
            onPhotoCaptured = { file -> onPagesScanned(listOf(file)) }
        )
        return
    }

    val scannerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartIntentSenderForResult()
    ) { result ->
        SystemTorchController.turnOff(context)
        if (result.resultCode == Activity.RESULT_OK) {
            val scanResult = GmsDocumentScanningResult.fromActivityResultIntent(result.data)
            val files = scanResult?.pages.orEmpty().mapNotNull { page ->
                try {
                    val dest = File(context.cacheDir, "SCAN_${UUID.randomUUID()}.jpg")
                    context.contentResolver.openInputStream(page.imageUri)?.use { input ->
                        FileOutputStream(dest).use { output -> input.copyTo(output) }
                    }
                    dest.takeIf { it.exists() && it.length() > 0L }
                } catch (_: Exception) {
                    null
                }
            }
            if (files.isNotEmpty()) {
                onPagesScanned(files)
            } else {
                onDismiss()
            }
        } else {
            onDismiss()
        }
    }

    LaunchedEffect(Unit) {
        if (launched) return@LaunchedEffect
        launched = true
        val activity = context.findActivity()
        if (activity == null) {
            fallbackToSystemCamera = true
            return@LaunchedEffect
        }
        try {
            val options = GmsDocumentScannerOptions.Builder()
                .setGalleryImportAllowed(true)
                .setPageLimit(maxPages.coerceIn(1, 20))
                .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
                .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
                .build()
            val scanner = GmsDocumentScanning.getClient(options)
            scanner.getStartScanIntent(activity)
                .addOnSuccessListener { intentSender ->
                    try {
                        SystemTorchController.turnOn(context)
                        scannerLauncher.launch(IntentSenderRequest.Builder(intentSender).build())
                    } catch (_: Exception) {
                        SystemTorchController.turnOff(context)
                        fallbackToSystemCamera = true
                    }
                }
                .addOnFailureListener {
                    SystemTorchController.turnOff(context)
                    fallbackToSystemCamera = true
                }
        } catch (_: Exception) {
            SystemTorchController.turnOff(context)
            fallbackToSystemCamera = true
        }
    }
}

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

/**
 * Launches the native Android system camera via [ActivityResultContracts.TakePicture]
 * and returns the full-resolution JPEG stored in `cacheDir`.
 * Replaces the custom CameraX overlay so users get native autofocus, wide-angle framing,
 * flash, and proper system navigation bar handling.
 */
@Composable
fun CameraCaptureDialog(
    @Suppress("UNUSED_PARAMETER") title: String = "Zrób zdjęcie dokumentu",
    onDismiss: () -> Unit,
    onPhotoCaptured: (File) -> Unit
) {
    val context = LocalContext.current

    var hasPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
        )
    }
    var launched by remember { mutableStateOf(false) }
    var pendingFile by remember { mutableStateOf<File?>(null) }

    DisposableEffect(Unit) {
        onDispose {
            SystemTorchController.turnOff(context)
        }
    }

    val takePictureLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicture()
    ) { saved ->
        SystemTorchController.turnOff(context)
        val file = pendingFile
        pendingFile = null
        if (saved && file != null && file.exists() && file.length() > 0L) {
            onPhotoCaptured(file)
        } else {
            file?.delete()
            onDismiss()
        }
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            hasPermission = true
        } else {
            onDismiss()
        }
    }

    LaunchedEffect(hasPermission) {
        if (!hasPermission) {
            permissionLauncher.launch(Manifest.permission.CAMERA)
        } else if (!launched) {
            launched = true
            try {
                val outFile = File(context.cacheDir, "CAP_${UUID.randomUUID()}.jpg")
                pendingFile = outFile
                val uri = FileProvider.getUriForFile(
                    context,
                    "${context.packageName}.fileprovider",
                    outFile
                )
                SystemTorchController.turnOn(context)
                takePictureLauncher.launch(uri)
            } catch (_: Exception) {
                SystemTorchController.turnOff(context)
                pendingFile?.delete()
                pendingFile = null
                onDismiss()
            }
        }
    }
}
