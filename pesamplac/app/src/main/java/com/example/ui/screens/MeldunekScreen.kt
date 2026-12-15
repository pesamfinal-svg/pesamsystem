package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.AddAPhoto
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Send
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.TabRowDefaults.SecondaryIndicator
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import coil.compose.rememberAsyncImagePainter
import com.example.R
import com.example.data.media.ImageProcessor
import com.example.domain.MeldunekMode
import com.example.domain.MeldunekTrack
import com.example.domain.ParagonCategory
import com.example.domain.PhotoPage
import com.example.domain.QuickVendors
import com.example.ui.components.AudioRecorderCard
import com.example.ui.components.CameraCaptureDialog
import com.example.ui.components.EmptyStateCard
import com.example.ui.components.GloveButton
import com.example.ui.components.GloveOutlinedButton
import com.example.domain.PlacServerConfig
import com.example.ui.components.InlineBanner
import com.example.ui.components.ModuleHeader
import com.example.ui.components.SectionCard
import com.example.ui.components.StatusPill
import com.example.ui.theme.AccentMeldunek
import com.example.ui.theme.Slate300
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate800
import com.example.ui.theme.Slate900
import com.example.ui.theme.Slate950
import com.example.ui.theme.StatusError
import com.example.ui.theme.StatusOffline
import com.example.ui.theme.StatusOnline
import com.example.ui.viewmodel.MeldunekTab
import com.example.ui.viewmodel.MeldunekUiState
import com.example.ui.viewmodel.MeldunekViewModel
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

@Composable
fun MeldunekScreen(
    state: MeldunekUiState,
    serverConfig: PlacServerConfig,
    viewModel: MeldunekViewModel,
    onBackToHub: () -> Unit
) {
    val context = LocalContext.current
    var showCamera by remember { mutableStateOf(false) }

    BackHandler {
        if (state.activeTab == MeldunekTab.WIZARD && state.step > 1) {
            viewModel.goPreviousStep()
        } else {
            onBackToHub()
        }
    }

    if (showCamera) {
        CameraCaptureDialog(
            title = "${state.selectedTrack.shortLabel} — Strona ${state.pages.size + 1}",
            outputFileFactory = { ImageProcessor.createHdOutputFile(context, state.selectedTrack.shortLabel.lowercase()) },
            cameraConfig = serverConfig.cameraConfig,
            onImageCaptured = { file ->
                showCamera = false
                viewModel.onPhotoCaptured(context, file, serverConfig.cameraConfig)
            },
            onDismiss = { showCamera = false }
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .navigationBarsPadding()
    ) {
        ModuleHeader(
            title = stringResource(R.string.module_meldunek),
            subtitle = "Tor szybki OCR + archiwum 100% HD",
            accent = AccentMeldunek,
            onBack = {
                if (state.activeTab == MeldunekTab.WIZARD && state.step > 1) viewModel.goPreviousStep()
                else onBackToHub()
            }
        )

        TabRow(
            selectedTabIndex = state.activeTab.ordinal,
            containerColor = Slate950,
            contentColor = AccentMeldunek,
            indicator = { positions ->
                SecondaryIndicator(
                    modifier = Modifier.tabIndicatorOffset(positions[state.activeTab.ordinal]),
                    color = AccentMeldunek
                )
            }
        ) {
            MeldunekTab.entries.forEach { tab ->
                Tab(
                    selected = state.activeTab == tab,
                    onClick = { viewModel.selectTab(tab) },
                    text = {
                        Text(
                            text = tab.label,
                            color = if (state.activeTab == tab) AccentMeldunek else Slate400,
                            maxLines = 1
                        )
                    }
                )
            }
        }

        when (state.activeTab) {
            MeldunekTab.WIZARD -> WizardContent(
                state = state,
                serverConfig = serverConfig,
                viewModel = viewModel,
                onOpenCamera = { showCamera = true }
            )
            MeldunekTab.MY_TODAY -> MyTodayContent(
                state = state,
                onRefresh = viewModel::refreshMyToday,
                onEditNote = viewModel::editDriverNote,
                onDeleteNote = viewModel::deleteDriverNote
            )
            MeldunekTab.RECOVERY -> RecoveryContent(
                state = state,
                onRefresh = viewModel::refreshRecoveryQueue,
                onResolve = viewModel::submitRecoveryCorrection
            )
        }
    }
}

@Composable
private fun WizardContent(
    state: MeldunekUiState,
    serverConfig: PlacServerConfig,
    viewModel: MeldunekViewModel,
    onOpenCamera: () -> Unit
) {
    Column(modifier = Modifier.fillMaxSize()) {
        // Step progress indicator (3 fast steps)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            listOf("1. Typ", "2. Zdjęcie i budowa", "3. Podgląd AI").forEachIndexed { idx, label ->
                val stepNum = idx + 1
                val active = state.step >= stepNum
                Column(
                    modifier = Modifier.weight(1f),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(5.dp)
                            .clip(RoundedCornerShape(4.dp))
                            .background(if (active) AccentMeldunek else Slate800)
                    )
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelSmall,
                        color = if (active) AccentMeldunek else Slate400
                    )
                }
            }
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            state.submitSuccessMessage?.let { msg ->
                InlineBanner(text = msg, isError = false, onDismiss = viewModel::dismissSuccess)
            }
            state.errorMessage?.let { err ->
                InlineBanner(text = err, isError = true, onDismiss = viewModel::clearError)
            }
            state.previewNotice?.let { notice ->
                InlineBanner(text = notice, isError = false, onDismiss = {})
            }

            when (state.step) {
                1 -> StepTrackSelection(state, viewModel)
                2 -> StepFastCaptureAndDetails(state, serverConfig, viewModel, onOpenCamera)
                else -> StepSummary(state, viewModel)
            }
        }

        // Fixed bottom navigation bar: hidden on Step 1 (tapping card advances immediately)
        if (state.step > 1) {
            val canSubmitNow = if (state.isVoiceMode) {
                state.audioFilePath != null || state.rawText.isNotBlank()
            } else {
                state.pages.isNotEmpty()
            }
            Surface(
                color = Slate900,
                border = BorderStroke(1.dp, Slate800),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    GloveOutlinedButton(
                        text = stringResource(R.string.btn_back),
                        icon = Icons.AutoMirrored.Filled.ArrowBack,
                        onClick = viewModel::goPreviousStep,
                        modifier = Modifier.weight(0.42f)
                    )
                    GloveButton(
                        text = if (state.isSubmitting) "Wysyłam…" else "Wyślij meldunek",
                        icon = Icons.Filled.Send,
                        containerColor = AccentMeldunek,
                        enabled = !state.isSubmitting && (state.step == 3 || canSubmitNow),
                        onClick = viewModel::submitMeldunek,
                        modifier = Modifier
                            .weight(1f)
                            .testTag("meldunek_submit_button")
                    )
                }
            }
        }
    }
}

@Composable
private fun StepTrackSelection(state: MeldunekUiState, viewModel: MeldunekViewModel) {
    Text(
        text = "Co dziś zgłaszasz?",
        style = MaterialTheme.typography.titleLarge,
        color = Slate50
    )
    Text(
        text = "Kliknij kartę, aby od razu zrobić zdjęcie lub nagrać głos",
        style = MaterialTheme.typography.bodySmall,
        color = Slate400
    )
    MeldunekTrack.entries.forEach { track ->
        val selected = state.selectedTrack == track
        Surface(
            color = if (selected) AccentMeldunek.copy(alpha = 0.14f) else Slate900,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(if (selected) 2.dp else 1.dp, if (selected) AccentMeldunek else Slate800),
            modifier = Modifier
                .fillMaxWidth()
                .clickable { viewModel.selectTrack(track, autoAdvance = true) }
                .testTag("track_${track.name.lowercase()}")
        ) {
            Row(
                modifier = Modifier.padding(18.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Icon(
                    imageVector = when (track) {
                        MeldunekTrack.WZ -> Icons.Filled.Description
                        MeldunekTrack.INVOICE -> Icons.Filled.ReceiptLong
                        MeldunekTrack.PARAGON -> Icons.Filled.AddAPhoto
                    },
                    contentDescription = null,
                    tint = if (selected) AccentMeldunek else Slate300,
                    modifier = Modifier.size(30.dp)
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(track.label, style = MaterialTheme.typography.titleMedium, color = Slate50)
                    Text(track.description, style = MaterialTheme.typography.bodySmall, color = Slate400)
                }
                if (selected) {
                    Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = AccentMeldunek)
                }
            }
        }
    }
}

@Composable
private fun StepFastCaptureAndDetails(
    state: MeldunekUiState,
    serverConfig: PlacServerConfig,
    viewModel: MeldunekViewModel,
    onOpenCamera: () -> Unit
) {
    var showMoreOptions by remember { mutableStateOf(false) }

    // 1. Capture / Voice first (just like the old photo-first web app)
    StepCaptureOrVoice(state, serverConfig, viewModel, onOpenCamera)

    // 2. Compact Site & Date chips
    val fmt = remember { SimpleDateFormat("yyyy-MM-dd", Locale.US) }
    val todayStr = remember { fmt.format(Calendar.getInstance().time) }
    val yesterdayStr = remember {
        fmt.format(Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, -1) }.time)
    }
    val dayBeforeStr = remember {
        fmt.format(Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, -2) }.time)
    }

    SectionCard {
        Text("Budowa i data", style = MaterialTheme.typography.titleSmall, color = Slate50)
        if (state.sites.isNotEmpty()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                state.sites.forEach { site ->
                    val selected = state.selectedSite?.id == site.id && state.customSiteName.isBlank()
                    FilterChip(
                        selected = selected,
                        onClick = { viewModel.selectSite(site) },
                        label = { Text(site.name) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = AccentMeldunek,
                            selectedLabelColor = Slate950
                        )
                    )
                }
            }
        }
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            FilterChip(
                selected = state.eventDate == todayStr,
                onClick = { viewModel.updateEventDate(todayStr) },
                label = { Text("Dziś") },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = AccentMeldunek,
                    selectedLabelColor = Slate950
                )
            )
            FilterChip(
                selected = state.eventDate == yesterdayStr,
                onClick = { viewModel.updateEventDate(yesterdayStr) },
                label = { Text("Wczoraj") },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = AccentMeldunek,
                    selectedLabelColor = Slate950
                )
            )
            FilterChip(
                selected = state.eventDate == dayBeforeStr,
                onClick = { viewModel.updateEventDate(dayBeforeStr) },
                label = { Text("Przedwczoraj") },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = AccentMeldunek,
                    selectedLabelColor = Slate950
                )
            )
        }
    }

    if (state.selectedTrack == MeldunekTrack.PARAGON) {
        SectionCard {
            Text("Kategoria paragonu", style = MaterialTheme.typography.titleSmall, color = Slate50)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                ParagonCategory.entries.forEach { cat ->
                    FilterChip(
                        selected = state.paragonCategory == cat,
                        onClick = { viewModel.selectParagonCategory(cat) },
                        label = { Text(cat.label) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = AccentMeldunek,
                            selectedLabelColor = Slate950
                        )
                    )
                }
            }
        }
    }

    // 3. Compact mode switch (Photo vs Voice/KSeF)
    val modes = when (state.selectedTrack) {
        MeldunekTrack.WZ -> listOf(MeldunekMode.WZ_PHOTO, MeldunekMode.WZ_VOICE)
        MeldunekTrack.INVOICE -> listOf(MeldunekMode.INVOICE_PHOTO, MeldunekMode.KSEF_VOICE)
        MeldunekTrack.PARAGON -> listOf(MeldunekMode.PARAGON_PHOTO, MeldunekMode.PARAGON_VOICE)
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
        modes.forEach { mode ->
            val selected = state.selectedMode == mode
            FilterChip(
                selected = selected,
                onClick = { viewModel.selectMode(mode) },
                label = { Text(mode.label, maxLines = 1) },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = AccentMeldunek,
                    selectedLabelColor = Slate950,
                    containerColor = Slate800,
                    labelColor = Slate300
                ),
                modifier = Modifier.weight(1f)
            )
        }
    }

    // 4. Collapsible optional details (vendor, WZ ref, custom site, comment)
    GloveOutlinedButton(
        text = if (showMoreOptions) "Ukryj dodatkowe opcje" else "Więcej opcji (dostawca, nr WZ, komentarz)",
        icon = if (showMoreOptions) Icons.Filled.KeyboardArrowUp else Icons.Filled.KeyboardArrowDown,
        onClick = { showMoreOptions = !showMoreOptions },
        modifier = Modifier.fillMaxWidth()
    )

    if (showMoreOptions) {
        SectionCard {
            OutlinedTextField(
                value = state.customSiteName,
                onValueChange = viewModel::updateCustomSite,
                label = { Text("Inna budowa (wpisz ręcznie)") },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = fieldColors(),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("meldunek_site_input")
            )
            OutlinedTextField(
                value = state.wzRef,
                onValueChange = viewModel::updateWzRef,
                label = { Text("Numer WZ / Faktury (opcjonalnie)") },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = fieldColors(),
                modifier = Modifier.fillMaxWidth()
            )
            Text("Dostawca", style = MaterialTheme.typography.titleSmall, color = Slate50)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                serverConfig.effectiveVendors().forEach { vendor ->
                    val selected = state.vendorHint == vendor && state.customVendor.isBlank()
                    FilterChip(
                        selected = selected,
                        onClick = { viewModel.selectVendor(vendor) },
                        label = { Text(vendor) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = AccentMeldunek,
                            selectedLabelColor = Slate950
                        )
                    )
                }
            }
            OutlinedTextField(
                value = state.customVendor,
                onValueChange = viewModel::updateCustomVendor,
                label = { Text("Inny dostawca") },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = fieldColors(),
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = state.driverNoteComment,
                onValueChange = viewModel::updateDriverNoteComment,
                label = { Text("Komentarz kierowcy dla biura") },
                minLines = 2,
                shape = RoundedCornerShape(12.dp),
                colors = fieldColors(),
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

@Composable
private fun StepCaptureOrVoice(
    state: MeldunekUiState,
    serverConfig: PlacServerConfig,
    viewModel: MeldunekViewModel,
    onOpenCamera: () -> Unit
) {
    if (state.isVoiceMode) {
        AudioRecorderCard(
            accent = AccentMeldunek,
            recordedPath = state.audioFilePath,
            recordedDurationSec = state.audioDurationSec,
            onRecorded = viewModel::onAudioRecorded,
            onClear = viewModel::clearAudio,
            prefix = state.selectedMode.apiCode.lowercase()
        )

        OutlinedTextField(
            value = state.rawText,
            onValueChange = viewModel::updateRawText,
            label = { Text("Notatka tekstowa / opis pozycji") },
            minLines = 3,
            shape = RoundedCornerShape(12.dp),
            colors = fieldColors(),
            modifier = Modifier.fillMaxWidth()
        )

        if (state.selectedMode == MeldunekMode.KSEF_VOICE) {
            SectionCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Wydatek naprawczy", style = MaterialTheme.typography.titleSmall, color = Slate50)
                        Text("Zaznacz jeśli dotyczy naprawy sprzętu / maszyny", style = MaterialTheme.typography.bodySmall, color = Slate400)
                    }
                    Switch(
                        checked = state.isRepairExpense,
                        onCheckedChange = viewModel::setRepairExpense,
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = Slate950,
                            checkedTrackColor = AccentMeldunek
                        )
                    )
                }
                if (state.selectedEquipment != null) {
                    StatusPill(label = "Sprzęt: ${state.selectedEquipment.name}", color = AccentMeldunek)
                }
            }

            SectionCard {
                Text("Katalog sprzętu (/api/plac/equipment-catalog)", style = MaterialTheme.typography.titleSmall, color = Slate50)
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = state.equipmentQuery,
                        onValueChange = viewModel::searchEquipment,
                        placeholder = { Text("Szukaj sprzętu…") },
                        leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        colors = fieldColors(),
                        modifier = Modifier.weight(1f)
                    )
                }
                state.equipmentCatalog.take(6).forEach { eq ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(Slate800)
                            .clickable { viewModel.selectEquipment(eq) }
                            .padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(eq.name, style = MaterialTheme.typography.bodyMedium, color = Slate50)
                        StatusPill(label = "+ ${eq.unit}", color = AccentMeldunek)
                    }
                }
            }
        }
    } else {
        SectionCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Zdjęcia dokumentu (${state.pages.size})",
                        style = MaterialTheme.typography.titleMedium,
                        color = Slate50
                    )
                    val camMax = if (state.selectedTrack == MeldunekTrack.PARAGON) {
                        serverConfig.cameraConfig.receiptMaxEdgePx
                    } else {
                        serverConfig.cameraConfig.documentMaxEdgePx
                    }
                    val camQ = if (state.selectedTrack == MeldunekTrack.PARAGON) {
                        serverConfig.cameraConfig.receiptJpegQuality
                    } else {
                        serverConfig.cameraConfig.documentJpegQuality
                    }
                    Text(
                        text = "Skaner z serwera: prostowanie ${if (serverConfig.cameraConfig.autoFlattenDocument) "WŁ" else "WYŁ"} • max ${camMax}px Q$camQ • oryginał 100% HD",
                        style = MaterialTheme.typography.bodySmall,
                        color = Slate400
                    )
                }
                if (state.isProcessingImage) {
                    CircularProgressIndicator(color = AccentMeldunek, modifier = Modifier.size(26.dp))
                }
            }

            GloveButton(
                text = if (state.pages.isEmpty()) "Zrób zdjęcie strony 1" else "Dodaj kolejną stronę (${state.pages.size + 1})",
                icon = Icons.Filled.AddAPhoto,
                containerColor = AccentMeldunek,
                onClick = onOpenCamera,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("meldunek_add_photo_button")
            )
            if (state.pages.isNotEmpty()) {
                GloveOutlinedButton(
                    text = if (state.isPreviewLoading) "Analizuję w Fintable AI…" else "Odczytaj AI (podgląd przed wysyłką)",
                    icon = Icons.Filled.AutoAwesome,
                    borderColor = AccentMeldunek,
                    contentColor = AccentMeldunek,
                    onClick = { viewModel.runAiPreview(advanceToSummary = true) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("meldunek_ai_preview_button")
                )
            }
        }

        state.pages.forEach { page ->
            PhotoPageCard(
                page = page,
                onRetake = {
                    viewModel.removePage(page.id)
                    onOpenCamera()
                },
                onDelete = { viewModel.removePage(page.id) }
            )
        }
    }
}

@Composable
private fun PhotoPageCard(
    page: PhotoPage,
    onRetake: () -> Unit,
    onDelete: () -> Unit
) {
    val q = page.quality
    val borderColor = if (q.hasWarning) StatusOffline else StatusOnline
    SectionCard(borderColor = borderColor.copy(alpha = 0.65f), contentPadding = PaddingValues(12.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Image(
                painter = rememberAsyncImagePainter(File(page.compressedPath)),
                contentDescription = "Strona ${page.pageIndex}",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(72.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .border(1.dp, Slate700, RoundedCornerShape(10.dp))
            )
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = "Strona ${page.pageIndex} (${q.width}×${q.height})",
                    style = MaterialTheme.typography.titleSmall,
                    color = Slate50
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = if (q.hasWarning) Icons.Filled.Warning else Icons.Filled.CheckCircle,
                        contentDescription = null,
                        tint = borderColor,
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = q.summaryWarning(),
                        style = MaterialTheme.typography.bodySmall,
                        color = borderColor
                    )
                }
                Text(
                    text = "Ostrość (Laplasjan): ${q.laplacianVariance.toInt()} • Jasność: ${q.meanBrightness.toInt()}",
                    style = MaterialTheme.typography.labelSmall,
                    color = Slate400
                )
            }
            IconButton(onClick = onDelete, modifier = Modifier.size(44.dp)) {
                Icon(Icons.Filled.Delete, contentDescription = "Usuń stronę", tint = StatusError)
            }
        }
        if (q.hasWarning) {
            GloveOutlinedButton(
                text = "Powtórz zdjęcie",
                icon = Icons.Filled.Refresh,
                borderColor = StatusOffline,
                contentColor = StatusOffline,
                onClick = onRetake,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

@Composable
private fun StepSummary(state: MeldunekUiState, viewModel: MeldunekViewModel) {
    if (state.vendorWarnings.isNotEmpty()) {
        VendorWarningsSection(state.vendorWarnings)
    }

    if (state.selectedTrack == MeldunekTrack.PARAGON && state.receiptDraft != null) {
        ReceiptPreviewCard(
            draft = state.receiptDraft,
            onUpdate = viewModel::updateReceiptDraft
        )
    } else if (state.extractedDocs.isNotEmpty()) {
        state.extractedDocs.forEachIndexed { idx, doc ->
            ExtractedDocPreviewCard(
                doc = doc,
                index = idx,
                onUpdate = { transform -> viewModel.updateExtractedDoc(doc.id, transform) }
            )
        }
    }

    SectionCard(borderColor = AccentMeldunek.copy(alpha = 0.6f)) {
        Text("Podsumowanie przed wysyłką", style = MaterialTheme.typography.titleLarge, color = Slate50)
        SummaryRow("Typ", "${state.selectedTrack.label} (${state.driverSubmissionMode})")
        SummaryRow("Budowa", state.effectiveSite?.name ?: "—")
        SummaryRow("Data", state.extractedDocs.firstOrNull()?.eventDate?.ifBlank { state.eventDate } ?: state.eventDate)
        SummaryRow("Dostawca", state.receiptDraft?.vendor?.ifBlank { state.effectiveVendor } ?: state.extractedDocs.firstOrNull()?.vendorName?.ifBlank { state.effectiveVendor } ?: "Nie wybrano")
        if (state.wzRef.isNotBlank()) SummaryRow("Nr dokumentu", state.wzRef)
        if (state.selectedTrack == MeldunekTrack.PARAGON) SummaryRow("Kategoria", state.paragonCategory.label)
        if (state.isRepairExpense) SummaryRow("Wydatek naprawczy", state.selectedEquipment?.name ?: "TAK")
        SummaryRow(
            "Tor szybki (Fintable)",
            if (state.isVoiceMode) "Audio .m4a (${state.audioDurationSec}s) → /api/plac/driver-note"
            else "${state.pages.size} str. → /api/plac/ingest"
        )
        if (state.pages.isNotEmpty()) {
            SummaryRow("Tor HD (Archiwum)", "${state.pages.size} str. 100% oryginał → pending_hd_uploads")
        }
    }

    OutlinedTextField(
        value = state.driverNoteComment,
        onValueChange = viewModel::updateDriverNoteComment,
        label = { Text("Komentarz kierowcy dla biura (opcjonalnie)") },
        minLines = 2,
        shape = RoundedCornerShape(12.dp),
        colors = fieldColors(),
        modifier = Modifier.fillMaxWidth()
    )

    Text(
        text = "Zasada bezpieczeństwa: pliki HD 100% pozostaną w telefonie, dopóki serwer nie zwróci { confirmed_saved: true }.",
        style = MaterialTheme.typography.bodySmall,
        color = Slate400
    )
}

@Composable
private fun SummaryRow(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = Slate400)
        Text(value, style = MaterialTheme.typography.bodyMedium, color = Slate50)
    }
}

@Composable
private fun MyTodayContent(
    state: MeldunekUiState,
    onRefresh: () -> Unit,
    onEditNote: (id: String, docNumber: String, vendor: String, rawText: String) -> Unit,
    onDeleteNote: (id: String) -> Unit
) {
    var editingItem by remember { mutableStateOf<com.example.domain.DriverSubmission?>(null) }

    editingItem?.let { item ->
        EditDriverNoteDialog(
            item = item,
            onSave = { docNum, vendor, note ->
                editingItem = null
                onEditNote(item.id, docNum, vendor, note)
            },
            onDelete = {
                editingItem = null
                onDeleteNote(item.id)
            },
            onDismiss = { editingItem = null }
        )
    }

    Column(modifier = Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        GloveOutlinedButton(text = "Odśwież historię (30 dni)", icon = Icons.Filled.Refresh, onClick = onRefresh, modifier = Modifier.fillMaxWidth())
        if (state.listsLoading) {
            Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = AccentMeldunek)
            }
        } else if (state.myToday.isEmpty()) {
            EmptyStateCard(
                icon = Icons.Filled.Description,
                title = "Brak zgłoszeń",
                description = "Wysłane meldunki z endpointu /api/plac/my-today (documentAudits + notatki) pojawią się w tym miejscu.",
                accent = AccentMeldunek
            )
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(state.myToday, key = { it.id }) { item ->
                    SectionCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "${item.docType} ${item.docNumber}".trim(),
                                style = MaterialTheme.typography.titleSmall,
                                color = Slate50,
                                modifier = Modifier.weight(1f)
                            )
                            StatusPill(
                                label = driverStatusLabel(item.driverStatus),
                                color = driverStatusColor(item.driverStatus)
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "${item.siteName} • ${item.vendor} • ${item.timeLabel}",
                                style = MaterialTheme.typography.bodySmall,
                                color = Slate400,
                                modifier = Modifier.weight(1f)
                            )
                            if (item.hdArchived) {
                                StatusPill(label = "HD OK", color = StatusOnline)
                            }
                            if (item.isEditable) {
                                IconButton(
                                    onClick = { editingItem = item },
                                    modifier = Modifier.size(36.dp)
                                ) {
                                    Icon(Icons.Filled.Edit, contentDescription = "Edytuj", tint = AccentMeldunek)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RecoveryContent(
    state: MeldunekUiState,
    onRefresh: () -> Unit,
    onResolve: (id: String, note: String) -> Unit
) {
    var selectedItem by remember { mutableStateOf<com.example.domain.RecoveryQueueItem?>(null) }

    selectedItem?.let { item ->
        RecoveryCorrectionDialog(
            item = item,
            onSend = { note ->
                selectedItem = null
                onResolve(item.id, note)
            },
            onDismiss = { selectedItem = null }
        )
    }

    Column(modifier = Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        GloveOutlinedButton(text = "Sprawdź kolejkę korekt", icon = Icons.Filled.Refresh, onClick = onRefresh, modifier = Modifier.fillMaxWidth())
        if (state.recoveryItems.isEmpty()) {
            EmptyStateCard(
                icon = Icons.Filled.CheckCircle,
                title = "Brak dokumentów do korekty",
                description = "Lista z /api/plac/recovery-queue (Fintable DocumentApprovalWorkflow) jest pusta.",
                accent = StatusOnline
            )
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(state.recoveryItems, key = { it.id }) { item ->
                    SectionCard(borderColor = StatusOffline.copy(alpha = 0.5f)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(item.docNumber, style = MaterialTheme.typography.titleSmall, color = Slate50)
                            StatusPill(label = item.status, color = StatusOffline)
                        }
                        Text(item.siteName, style = MaterialTheme.typography.bodySmall, color = Slate300)
                        Text(item.reason, style = MaterialTheme.typography.bodySmall, color = Slate400)
                        GloveOutlinedButton(
                            text = "Wyślij korektę",
                            icon = Icons.Filled.Edit,
                            borderColor = AccentMeldunek,
                            contentColor = AccentMeldunek,
                            onClick = { selectedItem = item },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun fieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = AccentMeldunek,
    unfocusedBorderColor = Slate700,
    focusedTextColor = Slate50,
    unfocusedTextColor = Slate50,
    focusedLabelColor = AccentMeldunek,
    unfocusedLabelColor = Slate400
)
