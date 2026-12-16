package pl.pesam.plac.ui.screens

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import pl.pesam.plac.domain.InventoryItem
import pl.pesam.plac.ui.components.PesamBanner
import pl.pesam.plac.ui.components.PesamCard
import pl.pesam.plac.ui.components.PesamModuleTopBar
import pl.pesam.plac.ui.components.PesamPrimaryButton
import pl.pesam.plac.ui.components.pesamTextFieldColors
import pl.pesam.plac.ui.theme.AccentInwentaryzacja
import pl.pesam.plac.ui.theme.Slate100
import pl.pesam.plac.ui.theme.Slate300
import pl.pesam.plac.ui.theme.Slate400
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate800
import pl.pesam.plac.ui.theme.Slate900
import pl.pesam.plac.ui.theme.Slate950
import pl.pesam.plac.ui.theme.StatusError
import pl.pesam.plac.ui.theme.StatusOnline
import pl.pesam.plac.ui.theme.StatusWarning
import pl.pesam.plac.ui.viewmodel.ModulesViewModel
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun InwentaryzacjaScreen(
    viewModel: ModulesViewModel,
    isOnline: Boolean,
    onBack: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()
    var activeTab by remember { mutableStateOf(0) } // 0 = UNIQUE, 1 = BULK
    var search by remember { mutableStateOf("") }
    var serviceTarget by remember { mutableStateOf<InventoryItem?>(null) }
    var bulkTarget by remember { mutableStateOf<InventoryItem?>(null) }
    var historyTarget by remember { mutableStateOf<InventoryItem?>(null) }

    LaunchedEffect(Unit) {
        viewModel.loadInventory()
    }

    serviceTarget?.let { item ->
        val todayStr = remember { SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()) }
        var date by remember { mutableStateOf(todayStr) }
        var newStatus by remember { mutableStateOf(item.status.lowercase().ifBlank { "sprawne" }) }
        var description by remember { mutableStateOf("") }
        var cost by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { serviceTarget = null },
            containerColor = Slate900,
            titleContentColor = Slate50,
            title = { Text("Serwis / Status: ${item.name}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("sprawne", "serwis", "uszkodzone", "na budowie").forEach { st ->
                            FilterChip(
                                selected = newStatus == st,
                                onClick = { newStatus = st },
                                label = { Text(st) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = AccentInwentaryzacja,
                                    selectedLabelColor = Slate950,
                                    containerColor = Slate800,
                                    labelColor = Slate100
                                )
                            )
                        }
                    }
                    OutlinedTextField(
                        value = date,
                        onValueChange = { date = it },
                        label = { Text("Data wpisu (YYYY-MM-DD)") },
                        singleLine = true,
                        colors = pesamTextFieldColors()
                    )
                    OutlinedTextField(
                        value = description,
                        onValueChange = { description = it },
                        label = { Text("Opis usterki / przeglądu") },
                        colors = pesamTextFieldColors()
                    )
                    OutlinedTextField(
                        value = cost,
                        onValueChange = { cost = it },
                        label = { Text("Koszt (PLN, opcjonalnie)") },
                        singleLine = true,
                        colors = pesamTextFieldColors()
                    )
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.submitUniqueServiceEntry(item.id, date, newStatus, description, cost)
                        serviceTarget = null
                    }
                ) {
                    Text("Zapisz wpis", color = AccentInwentaryzacja)
                }
            },
            dismissButton = {
                TextButton(onClick = { serviceTarget = null }) {
                    Text("Anuluj", color = Slate300)
                }
            }
        )
    }

    bulkTarget?.let { item ->
        var isAbsoluteSet by remember { mutableStateOf(false) }
        var isAddition by remember { mutableStateOf(true) }
        var qtyInput by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { bulkTarget = null },
            containerColor = Slate900,
            titleContentColor = Slate50,
            title = { Text("Korekta stanu: ${item.name}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Aktualnie dostępne: ${item.quantity} / Suma: ${item.totalQuantity} ${item.unit}",
                        style = MaterialTheme.typography.bodySmall,
                        color = AccentInwentaryzacja
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = !isAbsoluteSet && isAddition,
                            onClick = { isAbsoluteSet = false; isAddition = true },
                            label = { Text("+ Dodaj") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = StatusOnline,
                                selectedLabelColor = Slate950,
                                containerColor = Slate800,
                                labelColor = Slate100
                            )
                        )
                        FilterChip(
                            selected = !isAbsoluteSet && !isAddition,
                            onClick = { isAbsoluteSet = false; isAddition = false },
                            label = { Text("- Odejmij") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = StatusError,
                                selectedLabelColor = Slate50,
                                containerColor = Slate800,
                                labelColor = Slate100
                            )
                        )
                        FilterChip(
                            selected = isAbsoluteSet,
                            onClick = { isAbsoluteSet = true },
                            label = { Text("Ustaw stan") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = AccentInwentaryzacja,
                                selectedLabelColor = Slate950,
                                containerColor = Slate800,
                                labelColor = Slate100
                            )
                        )
                    }
                    OutlinedTextField(
                        value = qtyInput,
                        onValueChange = { qtyInput = it },
                        label = { Text("Ilość (${item.unit})") },
                        singleLine = true,
                        colors = pesamTextFieldColors()
                    )
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        val qtyVal = qtyInput.replace(",", ".").toDoubleOrNull()
                        if (qtyVal != null && qtyVal >= 0.0) {
                            viewModel.submitBulkQuantityAdjustment(item.id, isAbsoluteSet, isAddition, qtyVal)
                            bulkTarget = null
                        }
                    }
                ) {
                    Text("Zastosuj", color = AccentInwentaryzacja)
                }
            },
            dismissButton = {
                TextButton(onClick = { bulkTarget = null }) {
                    Text("Anuluj", color = Slate300)
                }
            }
        )
    }

    historyTarget?.let { item ->
        AlertDialog(
            onDismissRequest = { historyTarget = null },
            containerColor = Slate900,
            titleContentColor = Slate50,
            title = { Text("Historia: ${item.name}") },
            text = {
                if (state.selectedItemHistory.isEmpty()) {
                    Text("Brak wpisów w historii.", color = Slate400)
                } else {
                    LazyColumn(modifier = Modifier.height(260.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(state.selectedItemHistory, key = { it.id }) { h ->
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = Slate800,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(10.dp)) {
                                    Text("${h.action} • ${h.timestampLabel}", style = MaterialTheme.typography.labelSmall, color = AccentInwentaryzacja)
                                    Text(h.details, style = MaterialTheme.typography.bodySmall, color = Slate100)
                                    if (h.author.isNotBlank()) {
                                        Text(h.author, style = MaterialTheme.typography.bodySmall, color = Slate400)
                                    }
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { historyTarget = null }) {
                    Text("Zamknij", color = AccentInwentaryzacja)
                }
            }
        )
    }

    val filtered = remember(state.inventory, activeTab, search) {
        val targetType = if (activeTab == 0) "UNIQUE" else "BULK"
        val q = search.trim()
        state.inventory.filter { item ->
            !item.isResidual &&
                item.type.equals(targetType, ignoreCase = true) &&
                (q.isBlank() ||
                    item.name.contains(q, ignoreCase = true) ||
                    item.inventoryNumber.contains(q, ignoreCase = true) ||
                    item.location.contains(q, ignoreCase = true))
        }
    }

    Scaffold(
        containerColor = Slate950,
        topBar = {
            PesamModuleTopBar(
                title = "Inwentaryzacja",
                subtitle = "Narzędzia UNIQUE i stany BULK",
                isOnline = isOnline,
                onBack = onBack,
                accentColor = AccentInwentaryzacja
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            TabRow(
                selectedTabIndex = activeTab,
                containerColor = Slate900,
                contentColor = AccentInwentaryzacja
            ) {
                Tab(
                    selected = activeTab == 0,
                    onClick = { activeTab = 0 },
                    text = { Text("Narzędzia (UNIQUE)", color = if (activeTab == 0) AccentInwentaryzacja else Slate400) }
                )
                Tab(
                    selected = activeTab == 1,
                    onClick = { activeTab = 1 },
                    text = { Text("Ilościowe (BULK)", color = if (activeTab == 1) AccentInwentaryzacja else Slate400) }
                )
            }

            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (!state.message.isNullOrBlank()) {
                    item { PesamBanner(message = state.message!!, onDismiss = { viewModel.clearNotices() }) }
                }
                if (!state.error.isNullOrBlank()) {
                    item { PesamBanner(message = state.error!!, isError = true, onDismiss = { viewModel.clearNotices() }) }
                }

                item {
                    OutlinedTextField(
                        value = search,
                        onValueChange = { search = it },
                        placeholder = { Text("Szukaj nazwy, numeru inw. lub lokalizacji...", color = Slate400) },
                        leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = Slate400) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = pesamTextFieldColors()
                    )
                }

                if (state.isLoading) {
                    item {
                        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator(color = AccentInwentaryzacja)
                        }
                    }
                } else {
                    items(filtered, key = { it.id }) { item ->
                        val statusColor = when (item.status.lowercase()) {
                            "serwis" -> StatusWarning
                            "uszkodzone" -> StatusError
                            else -> StatusOnline
                        }
                        PesamCard(borderColor = AccentInwentaryzacja.copy(alpha = 0.35f)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                if (item.photoUrl.isNotBlank()) {
                                    AsyncImage(
                                        model = item.photoUrl,
                                        contentDescription = item.name,
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier
                                            .size(56.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                    )
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(item.name, style = MaterialTheme.typography.titleMedium, color = Slate50)
                                    val sub = buildString {
                                        if (item.inventoryNumber.isNotBlank()) append("#${item.inventoryNumber} • ")
                                        append(item.location)
                                    }
                                    Text(sub, style = MaterialTheme.typography.bodySmall, color = Slate400)
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Surface(
                                            shape = RoundedCornerShape(999.dp),
                                            color = statusColor.copy(alpha = 0.16f),
                                            border = BorderStroke(1.dp, statusColor.copy(alpha = 0.45f))
                                        ) {
                                            Text(
                                                text = item.status,
                                                style = MaterialTheme.typography.labelSmall,
                                                color = statusColor,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                            )
                                        }
                                        if (item.type == "BULK") {
                                            Text(
                                                text = "${item.quantity} / ${item.totalQuantity} ${item.unit}",
                                                style = MaterialTheme.typography.labelLarge,
                                                color = AccentInwentaryzacja
                                            )
                                        }
                                    }
                                }
                                IconButton(
                                    onClick = {
                                        viewModel.loadItemHistory(item.id)
                                        historyTarget = item
                                    }
                                ) {
                                    Icon(Icons.Default.History, contentDescription = "Historia", tint = Slate300)
                                }
                            }
                            Spacer(Modifier.height(10.dp))
                            if (item.type == "UNIQUE") {
                                PesamPrimaryButton(
                                    text = "Wpis serwisowy / Zmień status",
                                    onClick = { serviceTarget = item },
                                    accentColor = AccentInwentaryzacja,
                                    icon = Icons.Default.Build
                                )
                            } else {
                                PesamPrimaryButton(
                                    text = "Korekta stanu ilościowego",
                                    onClick = { bulkTarget = item },
                                    accentColor = AccentInwentaryzacja,
                                    icon = Icons.Default.Edit
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
