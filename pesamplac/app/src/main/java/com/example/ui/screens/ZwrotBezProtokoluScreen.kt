package com.example.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.R
import com.example.ui.components.GloveOutlinedButton
import com.example.ui.components.InlineBanner
import com.example.ui.components.ModuleHeader
import com.example.ui.components.StatusPill
import com.example.ui.theme.AccentZwrotBez
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate800
import com.example.ui.theme.Slate900
import com.example.ui.theme.StatusError
import com.example.ui.theme.StatusOffline
import com.example.ui.theme.StatusOnline
import com.example.ui.viewmodel.ModulesUiState
import com.example.ui.viewmodel.ModulesViewModel

@Composable
fun ZwrotBezProtokoluScreen(
    state: ModulesUiState,
    viewModel: ModulesViewModel,
    onBack: () -> Unit
) {
    BackHandler(onBack = onBack)
    val context = LocalContext.current
    val isListening by viewModel.voiceAssistant.isListening.collectAsStateWithLifecycle()
    val partialText by viewModel.voiceAssistant.partialText.collectAsStateWithLifecycle()
    var input by remember { mutableStateOf("") }

    val micPerm = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            viewModel.voiceAssistant.startListening { spoken ->
                viewModel.sendZwrotMessage(spoken)
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .navigationBarsPadding()
    ) {
        ModuleHeader(
            title = stringResource(R.string.module_zwrot_bez),
            subtitle = "Konwersacyjne AI głosowe (pl-PL)",
            accent = AccentZwrotBez,
            onBack = {
                viewModel.voiceAssistant.stopListening()
                viewModel.voiceAssistant.stopSpeaking()
                onBack()
            }
        )

        // Collected checklist chips
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            StatusPill(
                label = "Budowa: ${state.zwrotSite.ifBlank { "?" }}",
                color = if (state.zwrotSite.isNotBlank()) StatusOnline else Slate400
            )
            StatusPill(
                label = "Kierowca: ${state.zwrotDriver.ifBlank { "?" }}",
                color = if (state.zwrotDriver.isNotBlank()) StatusOnline else Slate400
            )
            StatusPill(
                label = "Deski spięte: ${when (state.zwrotBoardsStrapped) { true -> "TAK"; false -> "NIE"; null -> "?" }}",
                color = when (state.zwrotBoardsStrapped) { true -> StatusOnline; false -> StatusError; null -> Slate400 }
            )
            if (state.zwrotViolation) {
                StatusPill(label = "NARUSZENIE REGUŁ", color = StatusError)
            }
        }

        state.message?.let {
            Box(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                InlineBanner(it, isError = false, onDismiss = viewModel::clearNotices)
            }
        }
        state.error?.let {
            Box(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                InlineBanner(it, isError = true, onDismiss = viewModel::clearNotices)
            }
        }

        LazyColumn(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            items(state.zwrotMessages, key = { it.id }) { msg ->
                Box(
                    modifier = Modifier.fillMaxWidth(),
                    contentAlignment = if (msg.isUser) Alignment.CenterEnd else Alignment.CenterStart
                ) {
                    Surface(
                        color = if (msg.isUser) AccentZwrotBez else Slate900,
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier.widthIn(max = 310.dp)
                    ) {
                        Text(
                            text = msg.text,
                            style = MaterialTheme.typography.bodyMedium,
                            color = Slate50,
                            modifier = Modifier.padding(14.dp)
                        )
                    }
                }
            }
            if (isListening && partialText.isNotBlank()) {
                item {
                    Text(
                        text = "Słucham: „$partialText”",
                        style = MaterialTheme.typography.bodySmall,
                        color = AccentZwrotBez
                    )
                }
            }
        }

        // Send alert email action button
        Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
            GloveOutlinedButton(
                text = "Wyślij alert e-mail do biura",
                icon = Icons.Filled.Email,
                borderColor = if (state.zwrotViolation) StatusError else StatusOffline,
                contentColor = if (state.zwrotViolation) StatusError else StatusOffline,
                onClick = viewModel::triggerZwrotAlertEmail,
                modifier = Modifier.fillMaxWidth()
            )
        }

        // Bottom voice + text composer
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            IconButton(
                onClick = {
                    if (isListening) {
                        viewModel.voiceAssistant.stopListening()
                    } else {
                        val granted = ContextCompat.checkSelfPermission(
                            context,
                            Manifest.permission.RECORD_AUDIO
                        ) == PackageManager.PERMISSION_GRANTED
                        if (granted) {
                            viewModel.voiceAssistant.startListening { spoken ->
                                viewModel.sendZwrotMessage(spoken)
                            }
                        } else {
                            micPerm.launch(Manifest.permission.RECORD_AUDIO)
                        }
                    }
                },
                modifier = Modifier
                    .size(54.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(if (isListening) StatusError else AccentZwrotBez)
            ) {
                Icon(
                    imageVector = if (isListening) Icons.Filled.Stop else Icons.Filled.Mic,
                    contentDescription = "Mów (pl-PL)",
                    tint = Slate50
                )
            }

            OutlinedTextField(
                value = input,
                onValueChange = { input = it },
                placeholder = { Text("Opisz zwrot…", color = Slate400) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = AccentZwrotBez,
                    unfocusedBorderColor = Slate700,
                    focusedTextColor = Slate50,
                    unfocusedTextColor = Slate50
                ),
                modifier = Modifier.weight(1f)
            )

            IconButton(
                onClick = {
                    if (input.isNotBlank()) {
                        viewModel.sendZwrotMessage(input)
                        input = ""
                    }
                },
                enabled = !state.zwrotBusy,
                modifier = Modifier
                    .size(54.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(Slate800)
            ) {
                if (state.zwrotBusy) {
                    CircularProgressIndicator(color = AccentZwrotBez, modifier = Modifier.size(22.dp))
                } else {
                    Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Wyślij", tint = AccentZwrotBez)
                }
            }
        }
    }
}
