package pl.pesam.plac.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import pl.pesam.plac.BuildConfig
import pl.pesam.plac.data.local.AppPreferences
import pl.pesam.plac.domain.PlacServerConfig
import pl.pesam.plac.ui.theme.AccentMeldunek
import pl.pesam.plac.ui.theme.Slate300
import pl.pesam.plac.ui.theme.Slate400
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate900
import pl.pesam.plac.ui.theme.StatusError

@Composable
fun SettingsDialog(
    currentUrl: String,
    autoEnhanceDocument: Boolean,
    serverConfig: PlacServerConfig,
    onSaveUrl: (String) -> Unit,
    onToggleAutoEnhance: (Boolean) -> Unit,
    onRefreshServerConfig: () -> Unit,
    onClearCache: () -> Unit,
    onDismiss: () -> Unit
) {
    var urlInput by remember(currentUrl) { mutableStateOf(currentUrl) }
    var urlError by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Slate900,
        titleContentColor = Slate50,
        textContentColor = Slate300,
        shape = RoundedCornerShape(18.dp),
        title = { Text("Ustawienia PESAM PLAC") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = urlInput,
                    onValueChange = {
                        urlInput = it
                        urlError = null
                    },
                    label = { Text("Adres backendu (HTTPS lub lokalny)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    colors = pesamTextFieldColors()
                )
                if (urlError != null) {
                    Text(urlError!!, color = StatusError, style = MaterialTheme.typography.bodySmall)
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Automatyczne wyostrzenie skanu", color = Slate50, style = MaterialTheme.typography.titleSmall)
                        Text("Poprawia czytelność druku WZ/FV", color = Slate400, style = MaterialTheme.typography.bodySmall)
                    }
                    Switch(checked = autoEnhanceDocument, onCheckedChange = onToggleAutoEnhance)
                }

                Text(
                    text = "Konfiguracja zdalna: v${serverConfig.version} (${serverConfig.source})\nWersja aplikacji: ${BuildConfig.VERSION_NAME}",
                    style = MaterialTheme.typography.bodySmall,
                    color = Slate400
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = onRefreshServerConfig) {
                        Text("Odśwież config", color = AccentMeldunek)
                    }
                    TextButton(onClick = onClearCache) {
                        Text("Wyczyść cache", color = StatusError)
                    }
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    if (!AppPreferences.isAllowedServerUrl(urlInput)) {
                        urlError = "Wymagany adres https:// (lub http://localhost / 10.0.2.2)."
                    } else {
                        onSaveUrl(urlInput)
                        onDismiss()
                    }
                }
            ) {
                Text("Zapisz", color = AccentMeldunek)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Zamknij", color = Slate300)
            }
        }
    )
}
