package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.domain.InventoryItem
import com.example.ui.components.EmptyStateCard
import com.example.ui.components.GloveOutlinedButton
import com.example.ui.components.InlineBanner
import com.example.ui.components.ModuleHeader
import com.example.ui.components.SectionCard
import com.example.ui.components.StatusPill
import com.example.ui.theme.AccentInwentaryzacja
import com.example.ui.theme.Slate300
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate900
import com.example.ui.theme.StatusOffline
import com.example.ui.theme.StatusOnline
import com.example.ui.viewmodel.ModulesUiState
import com.example.ui.viewmodel.ModulesViewModel

@Composable
fun InwentaryzacjaScreen(
    state: ModulesUiState,
    viewModel: ModulesViewModel,
    onBack: () -> Unit
) {
    BackHandler(onBack = onBack)
    LaunchedEffect(Unit) { viewModel.loadInventory() }

    var search by remember { mutableStateOf("") }
    var editingItem by remember { mutableStateOf<InventoryItem?>(null) }

    val filtered = state.inventory.filter {
        search.isBlank() || it.name.contains(search, ignoreCase = true) ||
            it.location.contains(search, ignoreCase = true)
    }

    editingItem?.let { item ->
        var status by remember(item) { mutableStateOf(item.status) }
        var service by remember(item) { mutableStateOf(item.needsService) }
        var qty by remember(item) { mutableStateOf(item.quantity.toString()) }
        AlertDialog(
            onDismissRequest = { editingItem = null },
            containerColor = Slate900,
            title = { Text("Edycja: ${item.name}", color = Slate50) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = status,
                        onValueChange = { status = it },
                        label = { Text("Status") },
                        singleLine = true,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = AccentInwentaryzacja,
                            unfocusedBorderColor = Slate700,
                            focusedTextColor = Slate50,
                            unfocusedTextColor = Slate50
                        )
                    )
                    OutlinedTextField(
                        value = qty,
                        onValueChange = { qty = it },
                        label = { Text("Ilość BULK (${item.unit})") },
                        singleLine = true,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = AccentInwentaryzacja,
                            unfocusedBorderColor = Slate700,
                            focusedTextColor = Slate50,
                            unfocusedTextColor = Slate50
                        )
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Oznacz do serwisu", color = Slate300)
                        Switch(checked = service, onCheckedChange = { service = it })
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    viewModel.updateInventoryStatus(item, status, service, qty.toDoubleOrNull() ?: item.quantity)
                    editingItem = null
                }) {
                    Text(stringResource(R.string.btn_save), color = AccentInwentaryzacja)
                }
            },
            dismissButton = {
                TextButton(onClick = { editingItem = null }) {
                    Text(stringResource(R.string.btn_cancel), color = Slate300)
                }
            }
        )
    }

    state.selectedHistoryItem?.let { item ->
        AlertDialog(
            onDismissRequest = viewModel::closeItemHistory,
            containerColor = Slate900,
            title = { Text("Historia: ${item.name}", color = Slate50) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.itemHistory.isEmpty()) {
                        Text("Brak wpisów w inventory/${item.id}/history.", color = Slate400)
                    } else {
                        state.itemHistory.forEach { entry ->
                            SectionCard {
                                Text(entry.action, style = MaterialTheme.typography.titleSmall, color = AccentInwentaryzacja)
                                Text(entry.details, style = MaterialTheme.typography.bodySmall, color = Slate50)
                                Text("${entry.author} • ${entry.timestampLabel}", style = MaterialTheme.typography.labelSmall, color = Slate400)
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = viewModel::closeItemHistory) {
                    Text("Zamknij", color = AccentInwentaryzacja)
                }
            }
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .navigationBarsPadding()
    ) {
        ModuleHeader(
            title = stringResource(R.string.module_inwentaryzacja),
            subtitle = "inventory + historia zmian BULK / serwis",
            accent = AccentInwentaryzacja,
            onBack = onBack,
            trailing = {
                IconButton(onClick = viewModel::loadInventory) {
                    Icon(Icons.Filled.Refresh, contentDescription = "Odśwież", tint = AccentInwentaryzacja)
                }
            }
        )

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            state.message?.let { InlineBanner(it, isError = false, onDismiss = viewModel::clearNotices) }
            state.error?.let { InlineBanner(it, isError = true, onDismiss = viewModel::clearNotices) }

            OutlinedTextField(
                value = search,
                onValueChange = { search = it },
                placeholder = { Text("Szukaj sprzętu lub lokalizacji…") },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null, tint = Slate400) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = AccentInwentaryzacja,
                    unfocusedBorderColor = Slate700,
                    focusedTextColor = Slate50,
                    unfocusedTextColor = Slate50
                ),
                modifier = Modifier.fillMaxWidth()
            )

            if (filtered.isEmpty()) {
                EmptyStateCard(
                    icon = Icons.Filled.Inventory2,
                    title = "Brak pozycji magazynowych",
                    description = "Po połączeniu z Firestore tutaj pojawią się pozycje z kolekcji inventory wraz z historią zmian.",
                    accent = AccentInwentaryzacja
                )
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(filtered, key = { it.id }) { item ->
                        SectionCard(borderColor = if (item.needsService) StatusOffline.copy(alpha = 0.6f) else AccentInwentaryzacja.copy(alpha = 0.35f)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(item.name, style = MaterialTheme.typography.titleMedium, color = Slate50)
                                StatusPill(
                                    label = if (item.needsService) "SERWIS" else item.status,
                                    color = if (item.needsService) StatusOffline else StatusOnline
                                )
                            }
                            Text(
                                text = "${item.category} • ${item.location} • Ilość: ${item.quantity} ${item.unit}",
                                style = MaterialTheme.typography.bodySmall,
                                color = Slate400
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                GloveOutlinedButton(
                                    text = "Edytuj",
                                    icon = Icons.Filled.Build,
                                    borderColor = AccentInwentaryzacja.copy(alpha = 0.7f),
                                    contentColor = AccentInwentaryzacja,
                                    onClick = { editingItem = item },
                                    modifier = Modifier.weight(1f)
                                )
                                GloveOutlinedButton(
                                    text = "Historia",
                                    icon = Icons.Filled.History,
                                    onClick = { viewModel.openItemHistory(item) },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
