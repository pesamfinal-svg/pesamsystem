package pl.pesam.plac.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AddAPhoto
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Send
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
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
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import pl.pesam.plac.domain.Site
import pl.pesam.plac.ui.components.CameraCaptureDialog
import pl.pesam.plac.ui.components.PesamBanner
import pl.pesam.plac.ui.components.PesamCard
import pl.pesam.plac.ui.components.PesamModuleTopBar
import pl.pesam.plac.ui.components.PesamPrimaryButton
import pl.pesam.plac.ui.components.PesamSecondaryButton
import pl.pesam.plac.ui.components.SiteSearchSelector
import pl.pesam.plac.ui.components.pesamTextFieldColors
import pl.pesam.plac.ui.theme.AccentProtokol
import pl.pesam.plac.ui.theme.Slate100
import pl.pesam.plac.ui.theme.Slate300
import pl.pesam.plac.ui.theme.Slate400
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate800
import pl.pesam.plac.ui.theme.Slate900
import pl.pesam.plac.ui.theme.Slate950
import pl.pesam.plac.ui.theme.StatusError
import pl.pesam.plac.ui.theme.StatusOnline
import pl.pesam.plac.ui.viewmodel.ModulesViewModel

@Composable
fun ProtokolScreen(
    viewModel: ModulesViewModel,
    isOnline: Boolean,
    onBack: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()
    val context = LocalContext.current

    var activeTab by remember { mutableStateOf(0) } // 0 = Nowy szkic, 1 = Historia
    var selectedSite by remember { mutableStateOf<Site?>(null) }
    var filterTab by remember { mutableStateOf("ALL") } // ALL, UNIQUE, BULK
    var notes by remember { mutableStateOf("") }
    var showCamera by remember { mutableStateOf(false) }

    val selectedUnique = remember { mutableStateMapOf<String, Boolean>() }
    val selectedBulkQty = remember { mutableStateMapOf<String, Int>() }

    val micPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) viewModel.startProtocolAudio()
    }

    LaunchedEffect(Unit) {
        viewModel.loadProtocolData()
    }
    LaunchedEffect(state.sites) {
        if (selectedSite == null && state.sites.isNotEmpty()) {
            selectedSite = state.sites.first()
        }
    }

    if (showCamera) {
        CameraCaptureDialog(
            title = "Zdjęcie zwrotu na protokół",
            onDismiss = { showCamera = false },
            onPhotoCaptured = { file ->
                showCamera = false
                viewModel.addProtocolPhoto(context, file)
            }
        )
    }

    val siteEquipment = remember(state.inventory, selectedSite, filterTab) {
        val sid = selectedSite?.id
        state.inventory.filter { item ->
            val onSite = sid == null || (item.allocations[sid] ?: 0) > 0
            val typeOk = filterTab == "ALL" || item.type.equals(filterTab, ignoreCase = true)
            onSite && typeOk && !item.isResidual
        }
    }

    Scaffold(
        containerColor = Slate950,
        topBar = {
            PesamModuleTopBar(
                title = "Wypisz Protokół",
                subtitle = "Zwrot sprzętu z budowy i resztki audio",
                isOnline = isOnline,
                onBack = onBack,
                accentColor = AccentProtokol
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
                contentColor = AccentProtokol
            ) {
                Tab(
                    selected = activeTab == 0,
                    onClick = { activeTab = 0 },
                    text = { Text("Nowy szkic zwrotu", color = if (activeTab == 0) AccentProtokol else Slate400) }
                )
                Tab(
                    selected = activeTab == 1,
                    onClick = { activeTab = 1 },
                    text = { Text("Historia (${state.protocols.size})", color = if (activeTab == 1) AccentProtokol else Slate400) }
                )
            }

            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (!state.message.isNullOrBlank()) {
                    item { PesamBanner(message = state.message!!, onDismiss = { viewModel.clearNotices() }) }
                }
                if (!state.error.isNullOrBlank()) {
                    item { PesamBanner(message = state.error!!, isError = true, onDismiss = { viewModel.clearNotices() }) }
                }

                if (activeTab == 0) {
                    item {
                        PesamCard {
                            Text("1. Wybierz budowę zwrotu", style = MaterialTheme.typography.titleMedium, color = AccentProtokol)
                            Spacer(Modifier.height(8.dp))
                            SiteSearchSelector(
                                sites = state.sites,
                                selectedSite = selectedSite,
                                onSelectSite = { selectedSite = it }
                            )
                        }
                    }

                    item {
                        PesamCard {
                            Text(
                                text = "2. Sprzęt na budowie (${siteEquipment.size})",
                                style = MaterialTheme.typography.titleMedium,
                                color = AccentProtokol
                            )
                            Spacer(Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                listOf("ALL" to "Wszystkie", "UNIQUE" to "Narzędzia", "BULK" to "Ilościowe").forEach { (code, label) ->
                                    FilterChip(
                                        selected = filterTab == code,
                                        onClick = { filterTab = code },
                                        label = { Text(label) },
                                        colors = FilterChipDefaults.filterChipColors(
                                            selectedContainerColor = AccentProtokol,
                                            selectedLabelColor = Slate950,
                                            containerColor = Slate800,
                                            labelColor = Slate100
                                        )
                                    )
                                }
                            }
                            Spacer(Modifier.height(8.dp))
                            if (siteEquipment.isEmpty()) {
                                Text("Brak przypisanego sprzętu na wybranej budowie.", color = Slate400, style = MaterialTheme.typography.bodySmall)
                            } else {
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    siteEquipment.take(30).forEach { eq ->
                                        val allocated = selectedSite?.let { eq.allocations[it.id] } ?: 0
                                        Surface(
                                            shape = RoundedCornerShape(10.dp),
                                            color = Slate800.copy(alpha = 0.6f),
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(10.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.SpaceBetween
                                            ) {
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Text(eq.name, style = MaterialTheme.typography.titleSmall, color = Slate50)
                                                    val meta = buildString {
                                                        if (eq.inventoryNumber.isNotBlank()) append("#${eq.inventoryNumber} • ")
                                                        append("Na budowie: $allocated ${eq.unit}")
                                                    }
                                                    Text(meta, style = MaterialTheme.typography.bodySmall, color = Slate400)
                                                    if (eq.accessories.isNotEmpty()) {
                                                        Text(
                                                            text = "Osprzęt: ${eq.accessories.joinToString { it.name }}",
                                                            style = MaterialTheme.typography.bodySmall,
                                                            color = AccentProtokol
                                                        )
                                                    }
                                                }
                                                if (eq.type == "UNIQUE") {
                                                    Checkbox(
                                                        checked = selectedUnique[eq.id] == true,
                                                        onCheckedChange = { checked -> selectedUnique[eq.id] = checked },
                                                        colors = CheckboxDefaults.colors(checkedColor = AccentProtokol)
                                                    )
                                                } else {
                                                    val cur = selectedBulkQty[eq.id] ?: 0
                                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                                        TextButton(onClick = { if (cur > 0) selectedBulkQty[eq.id] = cur - 1 }) {
                                                            Text("-", color = Slate100)
                                                        }
                                                        Text("$cur", color = AccentProtokol, style = MaterialTheme.typography.titleSmall)
                                                        TextButton(onClick = { selectedBulkQty[eq.id] = cur + 1 }) {
                                                            Text("+", color = Slate100)
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    item {
                        PesamCard {
                            Text("3. Zdjęcia i nagrania resztek (AI)", style = MaterialTheme.typography.titleMedium, color = AccentProtokol)
                            Spacer(Modifier.height(8.dp))
                            if (state.protocolPhotos.isNotEmpty()) {
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    itemsIndexed(state.protocolPhotos) { idx, file ->
                                        val bmp = remember(file.absolutePath) { BitmapFactory.decodeFile(file.absolutePath) }
                                        Box(
                                            modifier = Modifier
                                                .size(90.dp)
                                                .clip(RoundedCornerShape(10.dp))
                                        ) {
                                            if (bmp != null) {
                                                Image(
                                                    bitmap = bmp.asImageBitmap(),
                                                    contentDescription = null,
                                                    contentScale = ContentScale.Crop,
                                                    modifier = Modifier.fillMaxSize()
                                                )
                                            }
                                            IconButton(
                                                onClick = { viewModel.removeProtocolPhoto(idx) },
                                                modifier = Modifier.align(Alignment.TopEnd)
                                            ) {
                                                Icon(Icons.Default.Delete, contentDescription = "Usuń", tint = StatusError)
                                            }
                                        }
                                    }
                                }
                                Spacer(Modifier.height(8.dp))
                            }
                            PesamSecondaryButton(
                                text = "Dodaj zdjęcie zwrotu (${state.protocolPhotos.size})",
                                onClick = { showCamera = true },
                                icon = Icons.Default.AddAPhoto
                            )
                            Spacer(Modifier.height(8.dp))
                            PesamSecondaryButton(
                                text = if (state.isRecordingProtocolAudio) "Zatrzymaj nagranie resztek" else "Nagraj resztki głosowo (.m4a)",
                                onClick = {
                                    if (state.isRecordingProtocolAudio) {
                                        viewModel.stopProtocolAudio()
                                    } else {
                                        val granted = ContextCompat.checkSelfPermission(
                                            context,
                                            Manifest.permission.RECORD_AUDIO
                                        ) == PackageManager.PERMISSION_GRANTED
                                        if (granted) viewModel.startProtocolAudio()
                                        else micPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                    }
                                },
                                icon = if (state.isRecordingProtocolAudio) Icons.Default.Stop else Icons.Default.Mic
                            )

                            if (state.protocolAudioClips.isNotEmpty()) {
                                Spacer(Modifier.height(6.dp))
                                state.protocolAudioClips.forEachIndexed { idx, (_, sec) ->
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text("Nagranie #${idx + 1} (${sec}s)", color = StatusOnline, style = MaterialTheme.typography.bodySmall)
                                        IconButton(onClick = { viewModel.removeProtocolAudioClip(idx) }) {
                                            Icon(Icons.Default.Delete, contentDescription = "Usuń", tint = StatusError)
                                        }
                                    }
                                }
                            }

                            Spacer(Modifier.height(8.dp))
                            OutlinedTextField(
                                value = notes,
                                onValueChange = { notes = it },
                                label = { Text("Dodatkowe uwagi kierowcy") },
                                minLines = 2,
                                modifier = Modifier.fillMaxWidth(),
                                colors = pesamTextFieldColors()
                            )
                        }
                    }

                    item {
                        val site = selectedSite
                        if (state.isLoading) {
                            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator(color = AccentProtokol)
                            }
                        } else {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                PesamPrimaryButton(
                                    text = "Wyślij szkic protokołu do magazynu",
                                    enabled = site != null,
                                    accentColor = AccentProtokol,
                                    icon = Icons.Default.Send,
                                    onClick = {
                                        val s = site ?: return@PesamPrimaryButton
                                        val itemsPayload = buildList<Map<String, Any>> {
                                            state.inventory.forEach { eq ->
                                                if (eq.type == "UNIQUE" && selectedUnique[eq.id] == true) {
                                                    add(
                                                        mapOf(
                                                            "itemId" to eq.id,
                                                            "name" to eq.name,
                                                            "type" to "UNIQUE",
                                                            "quantity" to 1,
                                                            "inventoryNumber" to eq.inventoryNumber
                                                        )
                                                    )
                                                } else {
                                                    val q = selectedBulkQty[eq.id] ?: 0
                                                    if (q > 0) {
                                                        add(
                                                            mapOf(
                                                                "itemId" to eq.id,
                                                                "name" to eq.name,
                                                                "type" to "BULK",
                                                                "quantity" to q,
                                                                "unit" to eq.unit
                                                            )
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                        viewModel.submitProtocolDraft(s, notes, itemsPayload)
                                    }
                                )
                                if (state.protocolAudioClips.isNotEmpty() && site != null) {
                                    PesamSecondaryButton(
                                        text = "Zapisz nagrania w kolejce offline",
                                        onClick = { viewModel.queueAudioOfflineOnly(site) }
                                    )
                                }
                            }
                        }
                    }
                } else {
                    items(state.protocols, key = { it.id }) { p ->
                        PesamCard(borderColor = AccentProtokol.copy(alpha = 0.35f)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(p.siteName, style = MaterialTheme.typography.titleMedium, color = AccentProtokol)
                                Text(p.status, style = MaterialTheme.typography.labelSmall, color = Slate300)
                            }
                            Text("${p.direction} • ${p.date} • ${p.author}", style = MaterialTheme.typography.bodySmall, color = Slate400)
                            if (p.notes.isNotBlank()) {
                                Spacer(Modifier.height(4.dp))
                                Text(p.notes, style = MaterialTheme.typography.bodySmall, color = Slate100)
                            }
                        }
                    }
                }
            }
        }
    }
}
