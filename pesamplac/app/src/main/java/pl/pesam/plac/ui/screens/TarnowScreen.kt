package pl.pesam.plac.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.VideoFile
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import pl.pesam.plac.ui.components.PesamBanner
import pl.pesam.plac.ui.components.PesamCard
import pl.pesam.plac.ui.components.PesamModuleTopBar
import pl.pesam.plac.ui.components.PesamPrimaryButton
import pl.pesam.plac.ui.components.PesamSecondaryButton
import pl.pesam.plac.ui.components.pesamTextFieldColors
import pl.pesam.plac.ui.theme.AccentTarnow
import pl.pesam.plac.ui.theme.Slate300
import pl.pesam.plac.ui.theme.Slate400
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate800
import pl.pesam.plac.ui.theme.Slate950
import pl.pesam.plac.ui.theme.StatusOnline
import pl.pesam.plac.ui.viewmodel.ModulesViewModel
import java.io.File
import java.util.UUID

@Composable
fun TarnowScreen(
    viewModel: ModulesViewModel,
    isOnline: Boolean,
    onBack: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()
    val context = LocalContext.current

    var pracownikLabel by remember { mutableStateOf("") }
    var pendingVideoFile by remember { mutableStateOf<File?>(null) }

    LaunchedEffect(Unit) {
        viewModel.loadTarnowArchive()
    }

    LaunchedEffect(state.generatedDocxFile) {
        val file = state.generatedDocxFile ?: return@LaunchedEffect
        try {
            val uri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                file
            )
            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                putExtra(Intent.EXTRA_STREAM, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            context.startActivity(Intent.createChooser(shareIntent, "Otwórz lub udostępnij oświadczenie DOCX"))
        } catch (_: Exception) {
        } finally {
            viewModel.clearGeneratedDocx()
        }
    }

    val captureVideoLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.CaptureVideo()
    ) { success ->
        val file = pendingVideoFile
        if (success && file != null && file.exists()) {
            viewModel.uploadTarnowVideo(pracownikLabel, file)
        }
    }

    val pickVideoLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        if (uri != null) {
            val outDir = File(context.filesDir, "tarnow_videos").apply { mkdirs() }
            val dest = File(outDir, "TARNOW_${UUID.randomUUID()}.mp4")
            context.contentResolver.openInputStream(uri)?.use { input ->
                dest.outputStream().use { output -> input.copyTo(output) }
            }
            if (dest.exists() && dest.length() > 0L) {
                viewModel.uploadTarnowVideo(pracownikLabel, dest)
            }
        }
    }

    Scaffold(
        containerColor = Slate950,
        topBar = {
            PesamModuleTopBar(
                title = "Archiwum Tarnów",
                subtitle = "Teczki osobowe • Wideo AI → DOCX",
                isOnline = isOnline,
                onBack = onBack,
                accentColor = AccentTarnow
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (!state.message.isNullOrBlank()) {
                item { PesamBanner(message = state.message!!, onDismiss = { viewModel.clearNotices() }) }
            }
            if (!state.error.isNullOrBlank()) {
                item { PesamBanner(message = state.error!!, isError = true, onDismiss = { viewModel.clearNotices() }) }
            }

            item {
                PesamCard(borderColor = AccentTarnow.copy(alpha = 0.5f)) {
                    Text("Nagraj nową teczkę pracownika", style = MaterialTheme.typography.titleMedium, color = AccentTarnow)
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = pracownikLabel,
                        onValueChange = { pracownikLabel = it },
                        label = { Text("Imię i nazwisko pracownika z okładki") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = pesamTextFieldColors()
                    )
                    Spacer(Modifier.height(10.dp))

                    val uploadPct = state.tarnowUploadProgress
                    if (uploadPct != null) {
                        Text("Wysyłanie wideo: $uploadPct%", color = AccentTarnow, style = MaterialTheme.typography.labelLarge)
                        Spacer(Modifier.height(6.dp))
                        LinearProgressIndicator(
                            progress = { uploadPct / 100f },
                            color = AccentTarnow,
                            trackColor = Slate800,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(8.dp)
                                .clip(RoundedCornerShape(999.dp))
                        )
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            PesamPrimaryButton(
                                text = "Nagraj teczkę aparatem",
                                accentColor = AccentTarnow,
                                icon = Icons.Default.Videocam,
                                enabled = pracownikLabel.isNotBlank(),
                                onClick = {
                                    val dir = File(context.filesDir, "tarnow_videos").apply { mkdirs() }
                                    val file = File(dir, "TARNOW_${UUID.randomUUID()}.mp4")
                                    pendingVideoFile = file
                                    val uri = FileProvider.getUriForFile(
                                        context,
                                        "${context.packageName}.fileprovider",
                                        file
                                    )
                                    captureVideoLauncher.launch(uri)
                                }
                            )
                            PesamSecondaryButton(
                                text = "Wybierz wideo z galerii",
                                icon = Icons.Default.VideoFile,
                                enabled = pracownikLabel.isNotBlank(),
                                onClick = { pickVideoLauncher.launch("video/*") }
                            )
                        }
                    }
                }
            }

            item {
                Text("Nagrane teczki (${state.tarnowRecords.size})", style = MaterialTheme.typography.titleMedium, color = Slate50)
            }

            if (state.isLoading) {
                item {
                    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = AccentTarnow)
                    }
                }
            } else {
                items(state.tarnowRecords, key = { it.id }) { rec ->
                    val statusColor = if (rec.status == "PRZEANALIZOWANO") StatusOnline else AccentTarnow
                    PesamCard(borderColor = AccentTarnow.copy(alpha = 0.35f)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(rec.title, style = MaterialTheme.typography.titleMedium, color = Slate50, modifier = Modifier.weight(1f))
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = statusColor.copy(alpha = 0.16f)
                            ) {
                                Text(
                                    text = rec.status,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = statusColor,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                )
                            }
                        }
                        Text("${rec.date} • ${rec.videoSizeMb} MB", style = MaterialTheme.typography.bodySmall, color = Slate400)
                        if (rec.summary.isNotBlank()) {
                            Spacer(Modifier.height(6.dp))
                            Text(rec.summary, style = MaterialTheme.typography.bodySmall, color = Slate300)
                        }
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (rec.videoUrl.isNotBlank()) {
                                PesamSecondaryButton(
                                    text = "Analizuj AI",
                                    onClick = { viewModel.analyzeTarnowRecord(rec) },
                                    icon = Icons.Default.AutoAwesome,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            PesamPrimaryButton(
                                text = "Pobierz DOCX",
                                onClick = { viewModel.generateTarnowDocx(rec) },
                                accentColor = AccentTarnow,
                                icon = Icons.Default.Description,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }
        }
    }
}
