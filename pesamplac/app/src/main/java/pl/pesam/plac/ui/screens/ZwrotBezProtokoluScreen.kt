package pl.pesam.plac.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.automirrored.filled.VolumeOff
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.AddAPhoto
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.core.content.ContextCompat
import pl.pesam.plac.ui.components.CameraCaptureDialog
import pl.pesam.plac.ui.components.PesamBanner
import pl.pesam.plac.ui.components.PesamCard
import pl.pesam.plac.ui.components.PesamModuleTopBar
import pl.pesam.plac.ui.components.PesamPrimaryButton
import pl.pesam.plac.ui.components.pesamTextFieldColors
import pl.pesam.plac.ui.theme.AccentZwrotBez
import pl.pesam.plac.ui.theme.Slate100
import pl.pesam.plac.ui.theme.Slate300
import pl.pesam.plac.ui.theme.Slate400
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate700
import pl.pesam.plac.ui.theme.Slate800
import pl.pesam.plac.ui.theme.Slate900
import pl.pesam.plac.ui.theme.Slate950
import pl.pesam.plac.ui.theme.StatusError
import pl.pesam.plac.ui.theme.StatusOnline
import pl.pesam.plac.ui.theme.StatusWarning
import pl.pesam.plac.ui.viewmodel.ModulesViewModel

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ZwrotBezProtokoluScreen(
    viewModel: ModulesViewModel,
    isOnline: Boolean,
    onBack: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()
    val context = LocalContext.current
    var inputText by remember { mutableStateOf("") }
    var showCamera by remember { mutableStateOf(false) }
    var showBypassModal by remember { mutableStateOf(false) }
    var bypassInput by remember { mutableStateOf("") }
    val listState = rememberLazyListState()

    val micPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) viewModel.startZwrotListening()
    }

    LaunchedEffect(state.zwrotMessages.size) {
        if (state.zwrotMessages.isNotEmpty()) {
            listState.animateScrollToItem(state.zwrotMessages.lastIndex)
        }
    }

    if (showCamera) {
        CameraCaptureDialog(
            title = "Zdjęcie zwrotu (pospinanie / stan)",
            onDismiss = { showCamera = false },
            onPhotoCaptured = { file ->
                showCamera = false
                viewModel.addZwrotPhoto(context, file)
            }
        )
    }

    if (showBypassModal) {
        AlertDialog(
            onDismissRequest = { showBypassModal = false },
            containerColor = Slate900,
            titleContentColor = Slate50,
            title = { Text("Kod obejścia (Szef / Kierownik)") },
            text = {
                OutlinedTextField(
                    value = bypassInput,
                    onValueChange = { bypassInput = it },
                    label = { Text("Wpisz kod obejścia") },
                    singleLine = true,
                    colors = pesamTextFieldColors()
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.finalizeZwrotBezProtokolu(bypassInput)
                        showBypassModal = false
                    }
                ) {
                    Text("Zapisz zwrot", color = AccentZwrotBez)
                }
            },
            dismissButton = {
                TextButton(onClick = { showBypassModal = false }) {
                    Text("Anuluj", color = Slate300)
                }
            }
        )
    }

    Scaffold(
        containerColor = Slate950,
        topBar = {
            PesamModuleTopBar(
                title = "Zwrot Bez Protokołu",
                subtitle = "Asystent AI dla magazyniera",
                isOnline = isOnline,
                onBack = onBack,
                accentColor = AccentZwrotBez,
                trailingActions = {
                    IconButton(onClick = { viewModel.setZwrotTtsEnabled(!state.zwrotTtsEnabled) }) {
                        Icon(
                            imageVector = if (state.zwrotTtsEnabled) Icons.AutoMirrored.Filled.VolumeUp else Icons.AutoMirrored.Filled.VolumeOff,
                            contentDescription = "TTS",
                            tint = Slate100
                        )
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            // Controls + Draft summary bar
            Surface(color = Slate900, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Budowa: ${state.zwrotDraft.siteName.ifBlank { "?" }} • Kierowca: ${state.zwrotDraft.driver.ifBlank { "?" }}",
                            style = MaterialTheme.typography.bodySmall,
                            color = Slate300,
                            modifier = Modifier.weight(1f)
                        )
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("Hands-free", style = MaterialTheme.typography.labelSmall, color = Slate400)
                            Spacer(Modifier.width(6.dp))
                            Switch(
                                checked = state.zwrotHandsFree,
                                onCheckedChange = { viewModel.setZwrotHandsFree(it) }
                            )
                        }
                    }
                    if (state.zwrotDraft.items.isNotEmpty()) {
                        Text(
                            text = "Pozycje (${state.zwrotDraft.items.size}) • Zdjęcia: ${state.zwrotPhotos.size}",
                            style = MaterialTheme.typography.labelSmall,
                            color = AccentZwrotBez
                        )
                    }
                }
            }

            if (!state.message.isNullOrBlank()) {
                Box(Modifier.padding(horizontal = 12.dp, vertical = 6.dp)) {
                    PesamBanner(message = state.message!!, onDismiss = { viewModel.clearNotices() })
                }
            }
            if (!state.error.isNullOrBlank()) {
                Box(Modifier.padding(horizontal = 12.dp, vertical = 6.dp)) {
                    PesamBanner(message = state.error!!, isError = true, onDismiss = { viewModel.clearNotices() })
                }
            }

            LazyColumn(
                state = listState,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentPadding = PaddingValues(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(state.zwrotMessages, key = { it.id }) { msg ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = if (msg.isUser) Arrangement.End else Arrangement.Start
                    ) {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = if (msg.isUser) AccentZwrotBez else Slate800,
                            border = if (msg.isUser) null else BorderStroke(1.dp, Slate700),
                            modifier = Modifier.fillMaxWidth(0.86f)
                        ) {
                            Text(
                                text = msg.text,
                                style = MaterialTheme.typography.bodyMedium,
                                color = Slate50,
                                modifier = Modifier.padding(12.dp)
                            )
                        }
                    }
                }
                if (state.zwrotThinking) {
                    item {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), color = AccentZwrotBez, strokeWidth = 2.dp)
                            Text("AI analizuje...", color = Slate400, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }

            if (state.zwrotQuickReplies.isNotEmpty()) {
                FlowRow(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    state.zwrotQuickReplies.forEach { qr ->
                        Surface(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .clickable { viewModel.sendZwrotMessage(qr) },
                            shape = RoundedCornerShape(10.dp),
                            color = Slate800,
                            border = BorderStroke(1.dp, AccentZwrotBez.copy(alpha = 0.5f))
                        ) {
                            Text(
                                text = qr,
                                style = MaterialTheme.typography.labelMedium,
                                color = Slate100,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                            )
                        }
                    }
                }
            }

            if (state.zwrotDraft.isReadyToSave) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    PesamPrimaryButton(
                        text = "Zapisz zwrot i wyślij alert",
                        onClick = { viewModel.finalizeZwrotBezProtokolu() },
                        accentColor = StatusOnline,
                        icon = Icons.Default.CheckCircle,
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(onClick = { showBypassModal = true }) {
                        Icon(Icons.Default.Key, contentDescription = "Kod obejścia", tint = StatusWarning)
                    }
                }
            }

            // Input bar
            Surface(color = Slate900, modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    IconButton(onClick = { showCamera = true }) {
                        Icon(Icons.Default.AddAPhoto, contentDescription = "Zdjęcie", tint = AccentZwrotBez)
                    }

                    Surface(
                        modifier = Modifier
                            .size(48.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                if (state.zwrotListening) {
                                    viewModel.stopZwrotListening()
                                } else {
                                    val granted = ContextCompat.checkSelfPermission(
                                        context,
                                        Manifest.permission.RECORD_AUDIO
                                    ) == PackageManager.PERMISSION_GRANTED
                                    if (granted) viewModel.startZwrotListening()
                                    else micPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                }
                            },
                        shape = RoundedCornerShape(12.dp),
                        color = if (state.zwrotListening) StatusError else AccentZwrotBez
                    ) {
                        Icon(
                            imageVector = if (state.zwrotListening) Icons.Default.Stop else Icons.Default.Mic,
                            contentDescription = "Mów",
                            tint = Slate50,
                            modifier = Modifier.padding(12.dp)
                        )
                    }

                    OutlinedTextField(
                        value = inputText,
                        onValueChange = { inputText = it },
                        placeholder = { Text("Odpowiedz...", color = Slate400) },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                        colors = pesamTextFieldColors(),
                        trailingIcon = {
                            IconButton(
                                onClick = {
                                    if (inputText.isNotBlank()) {
                                        viewModel.sendZwrotMessage(inputText)
                                        inputText = ""
                                    }
                                }
                            ) {
                                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Wyślij", tint = AccentZwrotBez)
                            }
                        }
                    )
                }
            }
        }
    }
}
