package pl.pesam.plac.ui.components

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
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
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import pl.pesam.plac.domain.VoiceReplyState
import pl.pesam.plac.ui.theme.AccentMeldunek
import pl.pesam.plac.ui.theme.AccentZwrotBez
import pl.pesam.plac.ui.theme.Slate100
import pl.pesam.plac.ui.theme.Slate400
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate700
import pl.pesam.plac.ui.theme.Slate800
import pl.pesam.plac.ui.theme.Slate900
import pl.pesam.plac.ui.theme.Slate950
import pl.pesam.plac.ui.theme.StatusError

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun PlacVoiceHubSheet(
    isListening: Boolean,
    isThinking: Boolean,
    replyState: VoiceReplyState?,
    errorMessage: String?,
    onStartVoice: () -> Unit,
    onStopVoice: () -> Unit,
    onSendText: (String) -> Unit,
    onNavigate: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    var textQuery by remember { mutableStateOf("") }

    val micPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) onStartVoice()
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = Slate900,
        contentColor = Slate50
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 18.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "Asystent Głosowy AI (A2A)",
                style = MaterialTheme.typography.titleLarge,
                color = AccentMeldunek
            )
            Text(
                text = "Zapytaj o dzisiejsze zamówienia, wydatki, sprzęt lub powiedz dokąd przejść (np. „Otwórz resztki”, „Zgłoś zwrot bez protokołu”).",
                style = MaterialTheme.typography.bodySmall,
                color = Slate400
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Surface(
                    modifier = Modifier
                        .size(54.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .clickable {
                            if (isListening) {
                                onStopVoice()
                            } else {
                                val granted = ContextCompat.checkSelfPermission(
                                    context,
                                    Manifest.permission.RECORD_AUDIO
                                ) == PackageManager.PERMISSION_GRANTED
                                if (granted) onStartVoice()
                                else micPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                            }
                        },
                    shape = RoundedCornerShape(14.dp),
                    color = if (isListening) StatusError else AccentZwrotBez
                ) {
                    Icon(
                        imageVector = if (isListening) Icons.Default.Stop else Icons.Default.Mic,
                        contentDescription = "Mikrofon",
                        tint = Slate50,
                        modifier = Modifier.padding(14.dp)
                    )
                }

                OutlinedTextField(
                    value = textQuery,
                    onValueChange = { textQuery = it },
                    placeholder = { Text("Wpisz polecenie lub pytanie...", color = Slate400) },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(14.dp),
                    colors = pesamTextFieldColors(),
                    trailingIcon = {
                        IconButton(
                            onClick = {
                                if (textQuery.isNotBlank()) {
                                    onSendText(textQuery)
                                    textQuery = ""
                                }
                            }
                        ) {
                            Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Wyślij", tint = AccentMeldunek)
                        }
                    }
                )
            }

            if (isListening) {
                Text("Słucham... powiedz pytanie po polsku.", color = AccentMeldunek, style = MaterialTheme.typography.labelLarge)
            }

            if (isThinking) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), color = AccentMeldunek, strokeWidth = 2.dp)
                    Text("Agent A2A analizuje...", style = MaterialTheme.typography.bodyMedium, color = Slate100)
                }
            }

            if (!errorMessage.isNullOrBlank()) {
                PesamBanner(message = errorMessage, isError = true)
            }

            if (replyState != null && replyState.speechReply.isNotBlank()) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = Slate800,
                    border = BorderStroke(1.dp, Slate700),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = replyState.speechReply,
                            style = MaterialTheme.typography.bodyLarge,
                            color = Slate50
                        )
                        if (!replyState.navigateTo.isNullOrBlank()) {
                            PesamPrimaryButton(
                                text = "Otwórz: ${replyState.navigateTo}",
                                onClick = { onNavigate(replyState.navigateTo) }
                            )
                        }
                        if (replyState.quickReplies.isNotEmpty()) {
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                replyState.quickReplies.forEach { qr ->
                                    Surface(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(10.dp))
                                            .clickable { onSendText(qr) },
                                        shape = RoundedCornerShape(10.dp),
                                        color = Slate950,
                                        border = BorderStroke(1.dp, AccentMeldunek.copy(alpha = 0.5f))
                                    ) {
                                        Text(
                                            text = qr,
                                            style = MaterialTheme.typography.labelMedium,
                                            color = AccentMeldunek,
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(16.dp))
        }
    }
}
