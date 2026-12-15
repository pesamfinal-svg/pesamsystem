package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.CloudDownload
import androidx.compose.material.icons.filled.DeleteSweep
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.domain.PlacServerConfig
import com.example.domain.UserProfile
import com.example.ui.theme.AccentMeldunek
import com.example.ui.theme.AccentZamowienia
import com.example.ui.theme.Slate300
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate900
import com.example.ui.theme.StatusError
import com.example.ui.theme.StatusOffline
import com.example.ui.theme.StatusOnline

@Composable
fun SettingsDialog(
    backendUrl: String,
    isFirebaseConfigured: Boolean,
    serverConfig: PlacServerConfig,
    isRefreshingConfig: Boolean,
    user: UserProfile?,
    onSaveBackendUrl: (String) -> Unit,
    onRefreshServerConfig: () -> Unit,
    onTriggerSync: () -> Unit,
    onClearCache: () -> Unit,
    onSignOut: () -> Unit,
    onDismiss: () -> Unit
) {
    var urlDraft by remember(backendUrl) { mutableStateOf(backendUrl) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Slate900,
        title = {
            Text(
                text = stringResource(R.string.settings_title),
                style = MaterialTheme.typography.headlineSmall,
                color = Slate50
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatusPill(
                        label = if (isFirebaseConfigured) "Firebase OK" else "Brak google-services.json",
                        color = if (isFirebaseConfigured) StatusOnline else StatusOffline
                    )
                    StatusPill(
                        label = "Config: ${serverConfig.source} v${serverConfig.version}",
                        color = if (serverConfig.source == "default") StatusOffline else AccentZamowienia
                    )
                }

                if (user != null) {
                    Text(
                        text = "Zalogowano: ${user.displayName} (${user.roleName})",
                        style = MaterialTheme.typography.bodySmall,
                        color = Slate300
                    )
                }

                SectionCard {
                    Text(
                        text = "Parametry skanera z serwera:",
                        style = MaterialTheme.typography.labelLarge,
                        color = Slate50
                    )
                    Text(
                        text = "Firestore: sites, users, roles, settings/residual_categories, settings/warehouse_capacity",
                        style = MaterialTheme.typography.bodySmall,
                        color = Slate400
                    )
                    Text(
                        text = "WZ/FV: ${serverConfig.cameraConfig.documentMaxEdgePx}px (Q${serverConfig.cameraConfig.documentJpegQuality}) • " +
                            "Paragon: ${serverConfig.cameraConfig.receiptMaxEdgePx}px • " +
                            "Próg ostrości: ${serverConfig.cameraConfig.blurThreshold.toInt()} • " +
                            "Prostowanie: ${if (serverConfig.cameraConfig.autoFlattenDocument) "TAK" else "NIE"}",
                        style = MaterialTheme.typography.bodySmall,
                        color = Slate400
                    )
                    GloveOutlinedButton(
                        text = if (isRefreshingConfig) "Pobieram…" else "Pobierz konfigurację z serwera",
                        icon = Icons.Filled.CloudDownload,
                        borderColor = AccentZamowienia,
                        contentColor = AccentZamowienia,
                        onClick = onRefreshServerConfig,
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                Text(
                    text = "Adres serwera Next.js (pesam-system-81165):",
                    style = MaterialTheme.typography.bodySmall,
                    color = Slate400
                )
                OutlinedTextField(
                    value = urlDraft,
                    onValueChange = { urlDraft = it },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = AccentMeldunek,
                        unfocusedBorderColor = Slate700,
                        focusedTextColor = Slate50,
                        unfocusedTextColor = Slate50
                    ),
                    modifier = Modifier.fillMaxWidth()
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    GloveOutlinedButton(
                        text = "Synchronizuj",
                        icon = Icons.Filled.Sync,
                        onClick = {
                            onTriggerSync()
                            onDismiss()
                        },
                        modifier = Modifier.weight(1f)
                    )
                    GloveOutlinedButton(
                        text = "Cache",
                        icon = Icons.Filled.DeleteSweep,
                        onClick = onClearCache,
                        modifier = Modifier.weight(1f)
                    )
                }

                if (user != null) {
                    GloveOutlinedButton(
                        text = "Wyloguj się",
                        icon = Icons.AutoMirrored.Filled.Logout,
                        borderColor = StatusError.copy(alpha = 0.6f),
                        contentColor = StatusError,
                        onClick = onSignOut,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                onSaveBackendUrl(urlDraft)
                onDismiss()
            }) {
                Text(stringResource(R.string.btn_save), color = AccentMeldunek)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(stringResource(R.string.btn_cancel), color = Slate300)
            }
        }
    )
}
