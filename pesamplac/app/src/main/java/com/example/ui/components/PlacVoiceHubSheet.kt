package com.example.ui.components

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.SuggestionChip
import androidx.compose.material3.SuggestionChipDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.example.R
import com.example.domain.VoiceReplyState
import com.example.ui.theme.AccentZwrotBez
import com.example.ui.theme.Slate300
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate800
import com.example.ui.theme.Slate900
import com.example.ui.theme.StatusError

/**
 * Global PlacVoiceHub sheet: STT (pl-PL) or text command -> POST /api/plac/ai-orchestrator -> TTS + quickReplies + navigateTo.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlacVoiceHubSheet(
    isListening: Boolean,
    partialText: String,
    isBusy: Boolean,
    reply: VoiceReplyState?,
    errorMessage: String?,
    sttError: String?,
    onStartListening: () -> Unit,
    onStopListening: () -> Unit,
    onSubmitCommand: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    var manualInput by remember { mutableStateOf("") }
    val pulse = rememberInfiniteTransition(label = "mic_pulse")
    val scale by pulse.animateFloat(
        initialValue = 1f,
        targetValue = if (isListening) 1.16f else 1f,
        animationSpec = infiniteRepeatable(tween(650), RepeatMode.Reverse),
        label = "scale"
    )

    val micPermission = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) onStartListening()
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = Slate900
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = 20.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text(
                text = stringResource(R.string.voice_assistant_title),
                style = MaterialTheme.typography.headlineSmall,
                color = Slate50
            )
            Text(
                text = "Powiedz np. „Otwórz meldunek”, „Zamówienia dzisiejsze” lub „Zgłoś zwrot bez protokołu”",
                style = MaterialTheme.typography.bodySmall,
                color = Slate400
            )

            // Large glove-friendly mic button
            Box(
                modifier = Modifier
                    .size(92.dp)
                    .scale(scale)
                    .clip(CircleShape)
                    .background(if (isListening) StatusError else AccentZwrotBez)
                    .clickable {
                        if (isListening) {
                            onStopListening()
                        } else {
                            val granted = ContextCompat.checkSelfPermission(
                                context,
                                Manifest.permission.RECORD_AUDIO
                            ) == PackageManager.PERMISSION_GRANTED
                            if (granted) onStartListening() else micPermission.launch(Manifest.permission.RECORD_AUDIO)
                        }
                    }
                    .testTag("voice_hub_mic_button"),
                contentAlignment = Alignment.Center
            ) {
                if (isBusy) {
                    CircularProgressIndicator(color = Slate50, modifier = Modifier.size(34.dp))
                } else {
                    Icon(
                        imageVector = if (isListening) Icons.Filled.Stop else Icons.Filled.Mic,
                        contentDescription = "Mikrofon pl-PL",
                        tint = Slate50,
                        modifier = Modifier.size(38.dp)
                    )
                }
            }

            Text(
                text = when {
                    isListening -> if (partialText.isBlank()) "Słucham (pl-PL)…" else "„$partialText”"
                    isBusy -> "Wysyłam do AI Orchestrator…"
                    else -> "Dotknij mikrofonu lub wpisz polecenie poniżej"
                },
                style = MaterialTheme.typography.bodyMedium,
                color = Slate300
            )

            if (!reply?.speechReply.isNullOrBlank()) {
                SectionCard(borderColor = AccentZwrotBez.copy(alpha = 0.6f)) {
                    Text(
                        text = reply!!.speechReply,
                        style = MaterialTheme.typography.bodyLarge,
                        color = Slate50
                    )
                }
            }

            val suggestions = reply?.quickReplies?.takeIf { it.isNotEmpty() }
                ?: listOf("Meldunek zakupu", "Zamówienia", "Protokół", "Resztki", "Inwentaryzacja")

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                suggestions.forEach { chip ->
                    SuggestionChip(
                        onClick = { onSubmitCommand(chip) },
                        label = { Text(chip, color = Slate50) },
                        colors = SuggestionChipDefaults.suggestionChipColors(containerColor = Slate800)
                    )
                }
            }

            val shownError = errorMessage ?: sttError
            if (!shownError.isNullOrBlank()) {
                Text(text = shownError, style = MaterialTheme.typography.bodySmall, color = StatusError)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = manualInput,
                    onValueChange = { manualInput = it },
                    placeholder = { Text("Wpisz polecenie…", color = Slate400) },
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
                        if (manualInput.isNotBlank()) {
                            onSubmitCommand(manualInput)
                            manualInput = ""
                        }
                    },
                    modifier = Modifier
                        .size(52.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(AccentZwrotBez)
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.Send,
                        contentDescription = "Wyślij polecenie",
                        tint = Slate50
                    )
                }
            }
            Spacer(Modifier.height(10.dp))
        }
    }
}
