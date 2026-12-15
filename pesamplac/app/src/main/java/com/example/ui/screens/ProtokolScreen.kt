package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.material.icons.filled.AssignmentReturn
import androidx.compose.material.icons.filled.Save
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.ui.components.AudioRecorderCard
import com.example.ui.components.EmptyStateCard
import com.example.ui.components.GloveButton
import com.example.ui.components.InlineBanner
import com.example.ui.components.ModuleHeader
import com.example.ui.components.SectionCard
import com.example.ui.components.StatusPill
import com.example.ui.theme.AccentProtokol
import com.example.ui.theme.Slate300
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate950
import com.example.ui.viewmodel.ModulesUiState
import com.example.ui.viewmodel.ModulesViewModel

@Composable
fun ProtokolScreen(
    state: ModulesUiState,
    viewModel: ModulesViewModel,
    onBack: () -> Unit
) {
    BackHandler(onBack = onBack)
    LaunchedEffect(Unit) { viewModel.loadProtocolsAndSites() }
    var manualSite by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .navigationBarsPadding()
    ) {
        ModuleHeader(
            title = stringResource(R.string.module_protokol),
            subtitle = "Zwrot sprzętu z budowy • driver_drafts",
            accent = AccentProtokol,
            onBack = onBack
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

            SectionCard(borderColor = AccentProtokol.copy(alpha = 0.45f)) {
                Text("Nowy szkic protokołu", style = MaterialTheme.typography.titleMedium, color = Slate50)

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("ZWROT", "WYDANIE").forEach { dir ->
                        FilterChip(
                            selected = state.protocolDirection == dir,
                            onClick = { viewModel.setProtocolDirection(dir) },
                            label = { Text(dir) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = AccentProtokol,
                                selectedLabelColor = Slate950
                            )
                        )
                    }
                }

                if (state.sites.isNotEmpty()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        state.sites.forEach { site ->
                            FilterChip(
                                selected = state.protocolSite?.id == site.id && manualSite.isBlank(),
                                onClick = {
                                    manualSite = ""
                                    viewModel.setProtocolSite(site)
                                },
                                label = { Text(site.name) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = AccentProtokol,
                                    selectedLabelColor = Slate950
                                )
                            )
                        }
                    }
                }

                OutlinedTextField(
                    value = manualSite,
                    onValueChange = { manualSite = it },
                    label = { Text("Budowa (wpisz jeśli brak na liście)") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = AccentProtokol,
                        unfocusedBorderColor = Slate700,
                        focusedTextColor = Slate50,
                        unfocusedTextColor = Slate50
                    ),
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = state.protocolNotes,
                    onValueChange = viewModel::setProtocolNotes,
                    label = { Text("Uwagi / lista zwracanego sprzętu") },
                    minLines = 3,
                    shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = AccentProtokol,
                        unfocusedBorderColor = Slate700,
                        focusedTextColor = Slate50,
                        unfocusedTextColor = Slate50
                    ),
                    modifier = Modifier.fillMaxWidth()
                )
            }

            AudioRecorderCard(
                accent = AccentProtokol,
                recordedPath = state.protocolAudioPath,
                recordedDurationSec = state.protocolAudioDuration,
                onRecorded = viewModel::onProtocolAudioRecorded,
                onClear = { },
                prefix = "protocol_residuals"
            )

            GloveButton(
                text = "Zapisz szkic protokołu",
                icon = Icons.Filled.Save,
                containerColor = AccentProtokol,
                contentColor = Slate50,
                onClick = { viewModel.saveProtocolDraft(manualSite) },
                modifier = Modifier.fillMaxWidth()
            )

            Text("Ostatnie protokoły", style = MaterialTheme.typography.titleMedium, color = Slate50)
            if (state.protocols.isEmpty()) {
                EmptyStateCard(
                    icon = Icons.Filled.AssignmentReturn,
                    title = "Brak protokołów w cache",
                    description = "Zapisane szkice i protokoły z kolekcji protocols pojawią się tutaj.",
                    accent = AccentProtokol
                )
            } else {
                state.protocols.forEach { p ->
                    SectionCard {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(p.siteName, style = MaterialTheme.typography.titleSmall, color = Slate50)
                            StatusPill(label = p.status, color = AccentProtokol)
                        }
                        Text("${p.direction} • ${p.date} • ${p.author}", style = MaterialTheme.typography.bodySmall, color = Slate400)
                        if (p.notes.isNotBlank()) {
                            Text(p.notes, style = MaterialTheme.typography.bodySmall, color = Slate300)
                        }
                    }
                }
            }
        }
    }
}
