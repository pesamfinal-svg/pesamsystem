package pl.pesam.plac.ui.screens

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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AddAPhoto
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import pl.pesam.plac.domain.InventoryItem
import pl.pesam.plac.domain.ResidualCategoriesCatalog
import pl.pesam.plac.domain.StorageZone
import pl.pesam.plac.ui.components.CameraCaptureDialog
import pl.pesam.plac.ui.components.PesamBanner
import pl.pesam.plac.ui.components.PesamCard
import pl.pesam.plac.ui.components.PesamModuleTopBar
import pl.pesam.plac.ui.components.PesamPrimaryButton
import pl.pesam.plac.ui.components.PesamSecondaryButton
import pl.pesam.plac.ui.components.pesamTextFieldColors
import pl.pesam.plac.ui.theme.AccentResztki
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
import java.io.File

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ResztkiScreen(
    viewModel: ModulesViewModel,
    isOnline: Boolean,
    onBack: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()
    val context = LocalContext.current

    var activeTab by remember { mutableStateOf(0) } // 0 = Resztki, 1 = Strefy JPP
    var search by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("ALL") } // ALL, NO_PHOTO, LOW_STOCK
    var showAddDialog by remember { mutableStateOf(false) }
    var cameraTargetItemId by remember { mutableStateOf<String?>(null) }
    var newItemPhoto by remember { mutableStateOf<File?>(null) }
    var showNewItemCamera by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        viewModel.loadResidualsAndZones()
    }

    if (cameraTargetItemId != null) {
        CameraCaptureDialog(
            title = "Zdjęcie resztki",
            onDismiss = { cameraTargetItemId = null },
            onPhotoCaptured = { file ->
                val targetId = cameraTargetItemId!!
                cameraTargetItemId = null
                viewModel.attachResidualPhoto(context, targetId, file)
            }
        )
    }

    if (showNewItemCamera) {
        CameraCaptureDialog(
            title = "Zdjęcie nowego materiału",
            onDismiss = { showNewItemCamera = false },
            onPhotoCaptured = { file ->
                showNewItemCamera = false
                newItemPhoto = file
                viewModel.identifyResidualMaterial(context, file)
            }
        )
    }

    if (showAddDialog) {
        var name by remember(state.identifiedMaterial) {
            mutableStateOf(state.identifiedMaterial?.first ?: "")
        }
        var category by remember(state.identifiedMaterial) {
            mutableStateOf(state.identifiedMaterial?.second ?: "inne")
        }
        var qty by remember { mutableStateOf("1") }
        var unit by remember { mutableStateOf("szt.") }
        var location by remember { mutableStateOf(state.storageZones.firstOrNull()?.name ?: "Plac Zewnętrzny") }
        var notes by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showAddDialog = false },
            containerColor = Slate900,
            titleContentColor = Slate50,
            title = { Text("Nowa resztka budowlana") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    PesamSecondaryButton(
                        text = if (newItemPhoto != null) "Zdjęcie zrobione (powtórz AI)" else "Zrób zdjęcie i rozpoznaj AI",
                        onClick = { showNewItemCamera = true },
                        icon = Icons.Default.AutoAwesome
                    )
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it },
                        label = { Text("Nazwa materiału") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = pesamTextFieldColors()
                    )
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        ResidualCategoriesCatalog.DEFAULT.take(6).forEach { (id, label) ->
                            FilterChip(
                                selected = category == id,
                                onClick = { category = id },
                                label = { Text(label) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = AccentResztki,
                                    selectedLabelColor = Slate950,
                                    containerColor = Slate800,
                                    labelColor = Slate100
                                )
                            )
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = qty,
                            onValueChange = { qty = it },
                            label = { Text("Ilość") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                            colors = pesamTextFieldColors()
                        )
                        OutlinedTextField(
                            value = unit,
                            onValueChange = { unit = it },
                            label = { Text("Jedn.") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                            colors = pesamTextFieldColors()
                        )
                    }
                    OutlinedTextField(
                        value = location,
                        onValueChange = { location = it },
                        label = { Text("Miejsce składowania") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = pesamTextFieldColors()
                    )
                    OutlinedTextField(
                        value = notes,
                        onValueChange = { notes = it },
                        label = { Text("Uwagi / wymiary") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = pesamTextFieldColors()
                    )
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.createNewResidual(
                            context = context,
                            name = name,
                            category = category,
                            quantity = qty.replace(",", ".").toDoubleOrNull() ?: 1.0,
                            unit = unit,
                            location = location,
                            notes = notes,
                            rawPhoto = newItemPhoto
                        )
                        newItemPhoto = null
                        showAddDialog = false
                    }
                ) {
                    Text("Zapisz", color = AccentResztki)
                }
            },
            dismissButton = {
                TextButton(onClick = { showAddDialog = false }) {
                    Text("Anuluj", color = Slate300)
                }
            }
        )
    }

    val filteredResiduals = remember(state.residuals, search, filter) {
        val q = search.trim()
        state.residuals.filter { item ->
            val matchesQuery = q.isBlank() ||
                item.name.contains(q, ignoreCase = true) ||
                item.location.contains(q, ignoreCase = true) ||
                item.category.contains(q, ignoreCase = true)
            val matchesFilter = when (filter) {
                "NO_PHOTO" -> item.photoUrl.isBlank()
                "LOW_STOCK" -> item.quantity <= 2.0
                else -> true
            }
            matchesQuery && matchesFilter
        }
    }

    Scaffold(
        containerColor = Slate950,
        topBar = {
            PesamModuleTopBar(
                title = "Resztki i Odpady",
                subtitle = "Magazyn końcówek • Strefy JPP",
                isOnline = isOnline,
                onBack = onBack,
                accentColor = AccentResztki
            )
        },
        floatingActionButton = {
            if (activeTab == 0) {
                FloatingActionButton(
                    onClick = { showAddDialog = true },
                    containerColor = AccentResztki,
                    contentColor = Slate950
                ) {
                    Icon(Icons.Default.Add, contentDescription = "Dodaj resztkę")
                }
            }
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
                contentColor = AccentResztki
            ) {
                Tab(
                    selected = activeTab == 0,
                    onClick = { activeTab = 0 },
                    text = { Text("Resztki (${state.residuals.size})", color = if (activeTab == 0) AccentResztki else Slate400) }
                )
                Tab(
                    selected = activeTab == 1,
                    onClick = { activeTab = 1 },
                    text = { Text("Strefy JPP (${state.storageZones.size})", color = if (activeTab == 1) AccentResztki else Slate400) }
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

                if (activeTab == 0) {
                    item {
                        OutlinedTextField(
                            value = search,
                            onValueChange = { search = it },
                            placeholder = { Text("Szukaj resztki lub lokalizacji...", color = Slate400) },
                            leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = Slate400) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            colors = pesamTextFieldColors()
                        )
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("ALL" to "Wszystkie", "NO_PHOTO" to "Bez zdjęcia", "LOW_STOCK" to "Mały stan").forEach { (code, label) ->
                                FilterChip(
                                    selected = filter == code,
                                    onClick = { filter = code },
                                    label = { Text(label) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = AccentResztki,
                                        selectedLabelColor = Slate950,
                                        containerColor = Slate800,
                                        labelColor = Slate100
                                    )
                                )
                            }
                        }
                    }

                    if (state.isLoading) {
                        item {
                            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator(color = AccentResztki)
                            }
                        }
                    } else if (filteredResiduals.isEmpty()) {
                        item {
                            PesamCard { Text("Brak pozycji spełniających kryteria.", color = Slate300) }
                        }
                    } else {
                        items(filteredResiduals, key = { it.id }) { item ->
                            ResidualItemCard(
                                item = item,
                                onAddPhoto = { cameraTargetItemId = item.id }
                            )
                        }
                    }
                } else {
                    items(state.storageZones, key = { it.id }) { zone ->
                        StorageZoneCard(zone)
                    }
                }
            }
        }
    }
}

@Composable
private fun ResidualItemCard(item: InventoryItem, onAddPhoto: () -> Unit) {
    PesamCard(borderColor = AccentResztki.copy(alpha = 0.35f)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (item.photoUrl.isNotBlank()) {
                AsyncImage(
                    model = item.photoUrl,
                    contentDescription = item.name,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(64.dp)
                        .clip(RoundedCornerShape(12.dp))
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(item.name, style = MaterialTheme.typography.titleMedium, color = Slate50)
                Text("${item.location} • ${item.category}", style = MaterialTheme.typography.bodySmall, color = Slate400)
                Text(
                    text = "${item.quantity} ${item.unit}",
                    style = MaterialTheme.typography.labelLarge,
                    color = AccentResztki
                )
            }
            Surface(
                modifier = Modifier
                    .clip(RoundedCornerShape(12.dp))
                    .clickable { onAddPhoto() },
                shape = RoundedCornerShape(12.dp),
                color = Slate800,
                border = BorderStroke(1.dp, AccentResztki.copy(alpha = 0.5f))
            ) {
                Icon(
                    imageVector = Icons.Default.AddAPhoto,
                    contentDescription = "Dodaj zdjęcie",
                    tint = AccentResztki,
                    modifier = Modifier.padding(10.dp)
                )
            }
        }
    }
}

@Composable
private fun StorageZoneCard(zone: StorageZone) {
    val pct = zone.occupancyPercent
    val color = when {
        pct >= 90 -> StatusError
        pct >= 70 -> StatusWarning
        else -> StatusOnline
    }
    PesamCard(borderColor = color.copy(alpha = 0.45f)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(zone.name, style = MaterialTheme.typography.titleMedium, color = Slate50)
            Text("$pct%", style = MaterialTheme.typography.titleMedium, color = color)
        }
        Spacer(Modifier.height(6.dp))
        LinearProgressIndicator(
            progress = { pct / 100f },
            color = color,
            trackColor = Slate800,
            modifier = Modifier
                .fillMaxWidth()
                .height(8.dp)
                .clip(RoundedCornerShape(999.dp))
        )
        Spacer(Modifier.height(6.dp))
        Text(
            text = "Zajęto: ${zone.currentOccupied} / ${zone.totalCapacity} JPP",
            style = MaterialTheme.typography.bodySmall,
            color = Slate300
        )
    }
}
