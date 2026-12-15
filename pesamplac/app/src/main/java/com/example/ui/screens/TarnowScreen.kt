package com.example.ui.screens

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.VideoLibrary
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.example.R
import com.example.ui.components.EmptyStateCard
import com.example.ui.components.GloveButton
import com.example.ui.components.GloveOutlinedButton
import com.example.ui.components.InlineBanner
import com.example.ui.components.ModuleHeader
import com.example.ui.components.SectionCard
import com.example.ui.components.StatusPill
import com.example.ui.theme.AccentTarnow
import com.example.ui.theme.Slate300
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate700
import com.example.ui.theme.StatusOffline
import com.example.ui.theme.StatusOnline
import com.example.ui.viewmodel.ModulesUiState
import com.example.ui.viewmodel.ModulesViewModel
import java.io.File
import java.io.FileOutputStream
import java.util.Locale

@Composable
fun TarnowScreen(
    state: ModulesUiState,
    viewModel: ModulesViewModel,
    onBack: () -> Unit
) {
    BackHandler(onBack = onBack)
    val context = LocalContext.current
    LaunchedEffect(Unit) { viewModel.loadTarnowArchive() }

    LaunchedEffect(state.generatedDocxFile) {
        val file = state.generatedDocxFile ?: return@LaunchedEffect
        try {
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                putExtra(Intent.EXTRA_STREAM, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            context.startActivity(Intent.createChooser(intent, "Otwórz lub udostępnij .docx"))
        } catch (_: Exception) {
        } finally {
            viewModel.clearGeneratedDocx()
        }
    }

    var pracownikLabel by remember { mutableStateOf("") }
    var failedVideoFile by remember { mutableStateOf<File?>(null) }
    var pendingCaptureFile by remember { mutableStateOf<File?>(null) }

    val captureVideoLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CaptureVideo()
    ) { saved ->
        val f = pendingCaptureFile
        if (saved && f != null && f.exists() && f.length() > 0L) {
            failedVideoFile = f
            viewModel.uploadTarnowVideo(pracownikLabel, f) {
                failedVideoFile = null
                pracownikLabel = ""
            }
        }
    }

    fun launchVideoCamera() {
        val dir = File(context.filesDir, "tarnow_videos").apply { mkdirs() }
        val file = File(dir, "tarnow_${System.currentTimeMillis()}.mp4")
        pendingCaptureFile = file
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        captureVideoLauncher.launch(uri)
    }

    val cameraPermLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) launchVideoCamera()
    }

    // Zero-permission Android Photo Picker for selecting video from gallery
    val videoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri: Uri? ->
        if (uri != null) {
            try {
                val dir = File(context.filesDir, "tarnow_videos").apply { mkdirs() }
                val dest = File(dir, "tarnow_${System.currentTimeMillis()}.mp4")
                context.contentResolver.openInputStream(uri)?.use { input ->
                    FileOutputStream(dest).use { output -> input.copyTo(output) }
                }
                if (dest.exists() && dest.length() > 0L) {
                    failedVideoFile = dest
                    viewModel.uploadTarnowVideo(pracownikLabel, dest) {
                        failedVideoFile = null
                        pracownikLabel = ""
                    }
                }
            } catch (_: Exception) {
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .navigationBarsPadding()
    ) {
        ModuleHeader(
            title = stringResource(R.string.module_tarnow),
            subtitle = "Nagraj teczkę → Analiza w biurze na komputerze",
            accent = AccentTarnow,
            onBack = onBack,
            trailing = {
                IconButton(onClick = viewModel::loadTarnowArchive) {
                    Icon(Icons.Filled.Refresh, contentDescription = "Odśwież", tint = AccentTarnow)
                }
            }
        )

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            state.message?.let { InlineBanner(it, isError = false, onDismiss = viewModel::clearNotices) }
            state.error?.let { InlineBanner(it, isError = true, onDismiss = viewModel::clearNotices) }

            SectionCard(borderColor = AccentTarnow.copy(alpha = 0.5f)) {
                Text("Nagraj teczkę", style = MaterialTheme.typography.titleMedium, color = Slate50)
                Text(
                    "Kliknij i nagraj filmik — po zatwierdzeniu wideo od razu wyśle się do biura.",
                    style = MaterialTheme.typography.bodySmall,
                    color = Slate400
                )

                if (state.tarnowBusy) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        LinearProgressIndicator(
                            progress = { (state.tarnowUploadProgress.coerceIn(0, 100)) / 100f },
                            color = AccentTarnow,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Text(
                            text = "Wysyłanie nagrania do biura… ${state.tarnowUploadProgress}%",
                            style = MaterialTheme.typography.bodySmall,
                            color = Slate300
                        )
                    }
                } else {
                    GloveButton(
                        text = "Nagraj aparatem telefonu",
                        icon = Icons.Filled.Videocam,
                        containerColor = AccentTarnow,
                        contentColor = Slate50,
                        onClick = {
                            val granted = ContextCompat.checkSelfPermission(
                                context,
                                Manifest.permission.CAMERA
                            ) == PackageManager.PERMISSION_GRANTED
                            if (granted) launchVideoCamera()
                            else cameraPermLauncher.launch(Manifest.permission.CAMERA)
                        },
                        modifier = Modifier.fillMaxWidth()
                    )

                    GloveOutlinedButton(
                        text = "Wybierz gotowe wideo z galerii",
                        icon = Icons.Filled.VideoLibrary,
                        borderColor = AccentTarnow,
                        contentColor = AccentTarnow,
                        onClick = {
                            videoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.VideoOnly))
                        },
                        modifier = Modifier.fillMaxWidth()
                    )

                    failedVideoFile?.let { retryFile ->
                        val mb = retryFile.length().toDouble() / (1024.0 * 1024.0)
                        GloveButton(
                            text = "Wyślij ponownie (${String.format(Locale.US, "%.1f", mb)} MB)",
                            icon = Icons.Filled.CloudUpload,
                            containerColor = StatusOnline,
                            contentColor = Slate50,
                            onClick = {
                                viewModel.uploadTarnowVideo(pracownikLabel, retryFile) {
                                    failedVideoFile = null
                                    pracownikLabel = ""
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                OutlinedTextField(
                    value = pracownikLabel,
                    onValueChange = { pracownikLabel = it },
                    label = { Text("Opcjonalnie: nazwisko (można zostawić puste)") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = AccentTarnow,
                        unfocusedBorderColor = Slate700,
                        focusedTextColor = Slate50,
                        unfocusedTextColor = Slate50
                    ),
                    modifier = Modifier.fillMaxWidth()
                )

                state.tarnowSummary?.let { summary ->
                    Text(summary, style = MaterialTheme.typography.bodyMedium, color = Slate300)
                }
            }

            Text("Archiwum (tarnow_archive)", style = MaterialTheme.typography.titleMedium, color = Slate50)
            if (state.tarnowRecords.isEmpty()) {
                EmptyStateCard(
                    icon = Icons.Filled.Videocam,
                    title = "Brak zapisanych teczek",
                    description = "Wysłane nagrania z kolekcji tarnow_archive pojawią się tutaj ze statusem i opcją eksportu .docx.",
                    accent = AccentTarnow
                )
            } else {
                state.tarnowRecords.forEach { rec ->
                    val statusColor = if (rec.status == "PRZEANALIZOWANO") StatusOnline else StatusOffline
                    SectionCard {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(rec.title, style = MaterialTheme.typography.titleSmall, color = Slate50, modifier = Modifier.weight(1f))
                            StatusPill(label = rec.status, color = statusColor)
                        }
                        if (rec.summary.isNotBlank()) {
                            Text(rec.summary, style = MaterialTheme.typography.bodySmall, color = Slate300)
                        }
                        Text(
                            text = buildString {
                                append("Data: ${rec.date.ifBlank { "—" }}")
                                if (rec.videoSizeMb > 0) append(" • ${rec.videoSizeMb} MB")
                                if (rec.createdBy.isNotBlank()) append(" • ${rec.createdBy}")
                            },
                            style = MaterialTheme.typography.labelSmall,
                            color = Slate400
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (rec.videoUrl.isNotBlank() && rec.status != "PRZEANALIZOWANO") {
                                GloveOutlinedButton(
                                    text = "Analizuj AI",
                                    icon = Icons.Filled.AutoAwesome,
                                    borderColor = AccentTarnow,
                                    contentColor = AccentTarnow,
                                    enabled = !state.tarnowBusy,
                                    onClick = { viewModel.analyzeTarnowVideo(rec) },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            GloveOutlinedButton(
                                text = "Pobierz .docx",
                                icon = Icons.Filled.Description,
                                enabled = !state.tarnowBusy,
                                onClick = { viewModel.generateTarnowDocx(rec) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }
        }
    }
}
