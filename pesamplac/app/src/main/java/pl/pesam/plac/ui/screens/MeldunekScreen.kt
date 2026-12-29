package pl.pesam.plac.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AddAPhoto
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.LocalGasStation
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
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
import kotlinx.coroutines.delay
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import pl.pesam.plac.domain.DriverSubmission
import pl.pesam.plac.domain.MeldunekTrack
import pl.pesam.plac.domain.ParagonCategory
import pl.pesam.plac.domain.PlacServerConfig
import pl.pesam.plac.domain.ReceiptPreviewDraft
import pl.pesam.plac.ui.components.DocumentScannerLauncher
import pl.pesam.plac.ui.components.DocumentCropReviewDialog
import pl.pesam.plac.ui.components.OnlineStatusPill
import pl.pesam.plac.ui.components.PesamBanner
import pl.pesam.plac.ui.components.PesamCard
import pl.pesam.plac.ui.components.PesamPrimaryButton
import pl.pesam.plac.ui.components.PesamSecondaryButton
import pl.pesam.plac.ui.components.pesamTextFieldColors
import pl.pesam.plac.ui.theme.AccentMeldunek
import pl.pesam.plac.ui.theme.AccentResztki
import pl.pesam.plac.ui.theme.AccentZamowienia
import pl.pesam.plac.ui.theme.Slate100
import pl.pesam.plac.ui.theme.Slate300
import pl.pesam.plac.ui.theme.Slate400
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate700
import pl.pesam.plac.ui.theme.Slate800
import pl.pesam.plac.ui.theme.Slate900
import pl.pesam.plac.ui.theme.Slate950
import pl.pesam.plac.ui.theme.StatusError
import pl.pesam.plac.ui.theme.StatusOnline
import pl.pesam.plac.ui.theme.StatusWarning
import pl.pesam.plac.ui.viewmodel.MeldunekViewModel
import pl.pesam.plac.ui.viewmodel.MeldunekWizardStep
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

private val TELEPROMPTER_PROMPTS = listOf(
    Triple("1. Sklep / hurtownia", "Powiedz, gdzie robiłeś zakupy", "np. „Kupiłem w Ruciaku”, „CMB Dębica”, „Castorama”"),
    Triple("2. Pozycje i ilości", "Wymień kupione rzeczy i ilości", "np. „1 akryl biały, 1 pasek klinowy do zagęszczarki, 5 wiader”"),
    Triple("3. Naprawa sprzętu lub uwaga", "Czy coś jest częścią / naprawą sprzętu lub auta?", "np. „Pasek do zagęszczarki Wacker, bo stary pękł” albo „Pilne na dach”")
)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun MeldunekScreen(
    viewModel: MeldunekViewModel,
    isOnline: Boolean,
    serverConfig: PlacServerConfig,
    onBack: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()
    val context = LocalContext.current

    var showCamera by remember { mutableStateOf(false) }
    var pendingCropFile by remember { mutableStateOf<File?>(null) }

    val fmt = remember { SimpleDateFormat("yyyy-MM-dd", Locale.US) }
    val todayStr = remember { fmt.format(Calendar.getInstance().time) }
    val yesterdayStr = remember {
        fmt.format(Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, -1) }.time)
    }
    val twoDaysAgoStr = remember {
        fmt.format(Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, -2) }.time)
    }

    val dateChipText = remember(state.eventDate, todayStr) {
        if (state.eventDate == todayStr) "Dziś"
        else state.eventDate.split("-").let { p -> if (p.size == 3) "${p[2]}.${p[1]}" else state.eventDate }
    }

    val micPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) viewModel.startAudioRecording()
    }

    BackHandler(enabled = state.wizardStep != MeldunekWizardStep.START_MODES) {
        viewModel.navigateBack()
    }

    // Hard Auto-Reject: show short error message and automatically reopen scanner after blurry scan
    LaunchedEffect(state.blurryRejectEventId) {
        if (state.blurryRejectEventId > 0L) {
            val msg = state.blurryRejectMessage
                ?: "Skan odrzucony — zdjęcie jest rozmazane. Zrób ostre zdjęcie ponownie."
            Toast.makeText(context, msg, Toast.LENGTH_LONG).show()
            viewModel.consumeBlurryRejectEvent()
            delay(850L)
            showCamera = true
        }
    }

    if (showCamera) {
        DocumentScannerLauncher(
            maxPages = if (state.selectedTrack == MeldunekTrack.PARAGON) 3 else 10,
            onDismiss = { showCamera = false },
            onPagesScanned = { scannedFiles ->
                showCamera = false
                viewModel.onScannedPagesCaptured(context, scannedFiles, serverConfig.cameraConfig)
            }
        )
    }

    pendingCropFile?.let { fileToReview ->
        DocumentCropReviewDialog(
            photoFile = fileToReview,
            cameraConfig = serverConfig.cameraConfig,
            onRetake = {
                fileToReview.delete()
                pendingCropFile = null
                showCamera = true
            },
            onConfirm = { quad, flatten, enhancePaper ->
                pendingCropFile = null
                viewModel.onPhotoCapturedWithQuad(
                    context = context,
                    hdFile = fileToReview,
                    quad = quad,
                    flatten = flatten,
                    enhancePaper = enhancePaper,
                    cameraConfig = serverConfig.cameraConfig
                )
            }
        )
    }

    val accentColor = when (state.selectedTrack) {
        MeldunekTrack.WZ -> AccentMeldunek
        MeldunekTrack.INVOICE -> AccentZamowienia
        MeldunekTrack.PARAGON -> AccentResztki
    }
    val (stepNum, totalSteps) = state.stepProgress()
    val isStart = state.wizardStep == MeldunekWizardStep.START_MODES

    Scaffold(
        containerColor = Slate950,
        topBar = {
            Column(modifier = Modifier.background(Slate900)) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Surface(
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                if (!viewModel.navigateBack()) onBack()
                            },
                        shape = RoundedCornerShape(12.dp),
                        color = Slate800,
                        border = BorderStroke(1.dp, Slate700)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                Icons.AutoMirrored.Filled.ArrowBack,
                                contentDescription = "Wstecz",
                                tint = Slate100,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = if (isStart) "Wróć" else "Wstecz",
                                style = MaterialTheme.typography.labelMedium,
                                color = Slate100
                            )
                        }
                    }

                    Column(
                        modifier = Modifier.weight(1f),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = if (isStart) "Meldunek Zakupu" else state.trackLabel,
                            style = MaterialTheme.typography.titleSmall,
                            color = if (isStart) Slate50 else accentColor,
                            fontWeight = FontWeight.Bold
                        )
                        if (!isStart && totalSteps > 0) {
                            Text(
                                text = "Krok $stepNum z $totalSteps",
                                style = MaterialTheme.typography.labelSmall,
                                color = Slate400
                            )
                        }
                    }

                    Surface(
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable { viewModel.toggleDateEditor() },
                        shape = RoundedCornerShape(12.dp),
                        color = if (state.eventDate != todayStr) AccentResztki.copy(alpha = 0.2f) else Slate800,
                        border = BorderStroke(
                            1.dp,
                            if (state.eventDate != todayStr) AccentResztki else Slate700
                        )
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                Icons.Default.CalendarToday,
                                contentDescription = "Data",
                                tint = if (state.eventDate != todayStr) AccentResztki else Slate100,
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = dateChipText,
                                style = MaterialTheme.typography.labelMedium,
                                color = if (state.eventDate != todayStr) AccentResztki else Slate100
                            )
                        }
                    }
                }

                // Segmented step progress bar (exact PWA WizardShell)
                if (!isStart && totalSteps > 0) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        repeat(totalSteps) { idx ->
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .height(5.dp)
                                    .clip(RoundedCornerShape(999.dp))
                                    .background(if (idx < stepNum) accentColor else Slate800)
                            )
                        }
                    }
                }

                // Expandable quick date picker bar
                if (state.isDateEditorOpen) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Slate800)
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text("Data zakupu / dokumentu", style = MaterialTheme.typography.labelMedium, color = Slate300)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("Dzisiaj" to todayStr, "Wczoraj" to yesterdayStr, "-2 dni" to twoDaysAgoStr).forEach { (lbl, dt) ->
                                FilterChip(
                                    selected = state.eventDate == dt,
                                    onClick = { viewModel.updateEventDate(dt) },
                                    label = { Text(lbl) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = AccentResztki,
                                        selectedLabelColor = Slate950,
                                        containerColor = Slate900,
                                        labelColor = Slate100
                                    )
                                )
                            }
                        }
                        OutlinedTextField(
                            value = state.eventDate,
                            onValueChange = { if (it.length <= 10) viewModel.updateEventDate(it) },
                            label = { Text("Inna data (YYYY-MM-DD)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            colors = pesamTextFieldColors()
                        )
                    }
                }
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            // Selected site badge pill on inner wizard steps
            val showSitePill = !isStart &&
                state.wizardStep != MeldunekWizardStep.INVOICE_CHOICE &&
                state.wizardStep != MeldunekWizardStep.SITE_PICKER &&
                state.wizardStep != MeldunekWizardStep.DONE &&
                state.effectiveSite != null

            if (showSitePill) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Surface(
                        modifier = Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .clickable { viewModel.jumpToSitePicker() },
                        shape = RoundedCornerShape(999.dp),
                        color = AccentMeldunek.copy(alpha = 0.16f),
                        border = BorderStroke(1.dp, AccentMeldunek.copy(alpha = 0.5f))
                    ) {
                        Text(
                            text = "🏗️ ${state.effectiveSite?.name} • zmień",
                            style = MaterialTheme.typography.labelMedium,
                            color = AccentMeldunek,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                        )
                    }
                    OnlineStatusPill(isOnline = isOnline)
                }
            }

            if (!state.errorMessage.isNullOrBlank()) {
                Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
                    PesamBanner(
                        message = state.errorMessage!!,
                        isError = true,
                        onDismiss = { viewModel.clearError() }
                    )
                }
            }

            when (state.wizardStep) {
                MeldunekWizardStep.START_MODES -> {
                    val todaySubmissions = remember(state.myToday, todayStr) {
                        state.myToday.filter { it.timeLabel.startsWith(todayStr) }
                    }
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        item {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    text = "Co dziś zgłaszasz?",
                                    style = MaterialTheme.typography.displaySmall,
                                    color = Slate50
                                )
                                Text(
                                    text = "Zrób zdjęcie dokumentu — opis głosowy służy tylko jako dodatkowa uwaga",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = Slate400
                                )
                            }
                        }

                        // 3 big PWA start cards: WZ, Zakup bez WZ (Faktura/KSeF), Paragon
                        item {
                            BigStartModeCard(
                                emoji = "📦",
                                title = "WZ",
                                description = "Zdjęcie kwitu dostawy WZ (1 lub wiele stron) → Fintable AI + opcjonalny opis naprawy",
                                accent = AccentMeldunek,
                                onClick = { viewModel.startWzTrack() }
                            )
                        }
                        item {
                            BigStartModeCard(
                                emoji = "🧾",
                                title = "Zakup bez WZ",
                                description = "Faktura papierowa (zdjęcie → Fintable AI) albo faktura poszła na KSeF bez wydruku",
                                accent = AccentZamowienia,
                                onClick = { viewModel.startInvoiceTrack() }
                            )
                        }
                        item {
                            BigStartModeCard(
                                emoji = "🧾",
                                title = "Paragon",
                                description = "Drobny zakup gotówką lub kartą — zdjęcie paragonu + wybór kategorii wydatku",
                                accent = AccentResztki,
                                onClick = { viewModel.startParagonTrack() }
                            )
                        }

                        // "Wysłane dzisiaj" section right on start screen (exact PWA parity)
                        item {
                            Spacer(Modifier.height(6.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "WYSŁANE DZISIAJ (${todaySubmissions.size})",
                                    style = MaterialTheme.typography.labelLarge,
                                    color = Slate300
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Surface(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(10.dp))
                                            .clickable { viewModel.setHistorySheetOpen(true) },
                                        shape = RoundedCornerShape(10.dp),
                                        color = AccentZamowienia.copy(alpha = 0.16f),
                                        border = BorderStroke(1.dp, AccentZamowienia.copy(alpha = 0.45f))
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Icon(Icons.Default.History, contentDescription = null, tint = AccentZamowienia, modifier = Modifier.size(14.dp))
                                            Text("Historia / Korekty", style = MaterialTheme.typography.labelSmall, color = AccentZamowienia)
                                        }
                                    }
                                    IconButton(onClick = { viewModel.refreshMyToday() }) {
                                        Icon(Icons.Default.Refresh, contentDescription = "Odśwież", tint = Slate300)
                                    }
                                }
                            }
                        }

                        if (state.listsLoading) {
                            item {
                                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                                    CircularProgressIndicator(color = AccentMeldunek, modifier = Modifier.size(24.dp))
                                }
                            }
                        } else if (todaySubmissions.isEmpty()) {
                            item {
                                PesamCard {
                                    Text(
                                        text = "Brak wysłanych dokumentów dzisiaj. Po wysyłce zobaczysz tutaj status każdego dokumentu.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = Slate400
                                    )
                                }
                            }
                        } else {
                            items(todaySubmissions, key = { it.id }) { sub ->
                                SubmissionHistoryCard(
                                    sub = sub,
                                    onUpdate = { v, n -> viewModel.updateSubmissionNote(sub.id, v, n) },
                                    onDelete = { viewModel.deleteSubmissionNote(sub.id) }
                                )
                            }
                        }
                    }
                }

                MeldunekWizardStep.INVOICE_CHOICE -> {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        item {
                            Text("Jaką masz fakturę?", style = MaterialTheme.typography.displaySmall, color = Slate50)
                            Spacer(Modifier.height(4.dp))
                            Text(
                                "Wybierz, czy masz wydruk w ręku, czy poszła od razu na KSeF",
                                style = MaterialTheme.typography.bodyMedium,
                                color = Slate400
                            )
                        }
                        item {
                            BigStartModeCard(
                                emoji = "📄",
                                title = "Mam fakturę papierową",
                                description = "Uruchom aparat i zrób zdjęcie faktury (1 lub wiele stron) → odczyt Fintable AI.",
                                accent = AccentMeldunek,
                                onClick = { viewModel.choosePaperInvoice() }
                            )
                        }
                        item {
                            BigStartModeCard(
                                emoji = "📲",
                                title = "Faktura poszła na KSeF",
                                badge = "BEZ WYDRUKU",
                                description = "Podaj sklep i kupione pozycje ręcznie albo podyktuj głosem (Teleprompter) — Biuro zepnie to z KSeF.",
                                accent = AccentZamowienia,
                                onClick = { viewModel.chooseKsefNoPaper() }
                            )
                        }
                    }
                }

                MeldunekWizardStep.SITE_PICKER -> {
                    var siteQuery by remember { mutableStateOf("") }
                    LaunchedEffect(Unit) {
                        if (state.sites.isEmpty() && !state.isRefreshingSites) {
                            viewModel.refreshSites(forceRefresh = true)
                        }
                    }
                    val sortedFilteredSites = remember(state.sites, state.assignedSiteIds, siteQuery) {
                        val q = siteQuery.trim()
                        val assignedSet = state.assignedSiteIds.toSet()
                        val base = if (q.isBlank()) state.sites
                        else state.sites.filter {
                            it.name.contains(q, ignoreCase = true) || it.address.contains(q, ignoreCase = true)
                        }
                        base.sortedWith(
                            compareByDescending<pl.pesam.plac.domain.Site> { it.id in assignedSet }
                                .thenBy { it.name.lowercase() }
                        )
                    }

                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        item {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text("Na jaką budowę?", style = MaterialTheme.typography.displaySmall, color = Slate50)
                                    Text("Dotknij budowę, aby przejść dalej", style = MaterialTheme.typography.bodyMedium, color = Slate400)
                                }
                                Surface(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(12.dp))
                                        .clickable(enabled = !state.isRefreshingSites) {
                                            viewModel.refreshSites(forceRefresh = true)
                                        },
                                    shape = RoundedCornerShape(12.dp),
                                    color = Slate800,
                                    border = BorderStroke(1.dp, Slate700)
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        if (state.isRefreshingSites) {
                                            CircularProgressIndicator(
                                                modifier = Modifier.size(16.dp),
                                                strokeWidth = 2.dp,
                                                color = accentColor
                                            )
                                        } else {
                                            Icon(
                                                Icons.Default.Refresh,
                                                contentDescription = "Pobierz aktualne budowy",
                                                tint = accentColor,
                                                modifier = Modifier.size(18.dp)
                                            )
                                        }
                                        Text(
                                            text = if (state.isRefreshingSites) "Pobieranie..." else "Odśwież",
                                            style = MaterialTheme.typography.labelMedium,
                                            color = Slate100
                                        )
                                    }
                                }
                            }
                        }

                        if (state.selectedTrack == MeldunekTrack.PARAGON) {
                            item {
                                Surface(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(16.dp))
                                        .clickable { viewModel.selectUnassignedFuelAndAdvance() },
                                    shape = RoundedCornerShape(16.dp),
                                    color = AccentResztki.copy(alpha = 0.14f),
                                    border = BorderStroke(1.5.dp, AccentResztki.copy(alpha = 0.6f))
                                ) {
                                    Row(
                                        modifier = Modifier.padding(14.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Icon(Icons.Default.LocalGasStation, contentDescription = null, tint = AccentResztki)
                                        Column {
                                            Text("Paliwo na pojazd (bez budowy)", style = MaterialTheme.typography.titleMedium, color = AccentResztki)
                                            Text("Tankowanie auta firmowego bez przypisania do konkretnej budowy", style = MaterialTheme.typography.bodySmall, color = Slate300)
                                        }
                                    }
                                }
                            }
                        }

                        item {
                            OutlinedTextField(
                                value = siteQuery,
                                onValueChange = { siteQuery = it },
                                placeholder = { Text("Szukaj budowy...", color = Slate400) },
                                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = Slate400) },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(14.dp),
                                colors = pesamTextFieldColors()
                            )
                        }

                        if (!state.sitesError.isNullOrBlank()) {
                            item {
                                PesamBanner(
                                    message = state.sitesError!!,
                                    isError = state.sites.isEmpty()
                                )
                            }
                        }

                        if (sortedFilteredSites.isEmpty() && !state.isRefreshingSites) {
                            item {
                                PesamCard {
                                    Column(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalArrangement = Arrangement.spacedBy(10.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally
                                    ) {
                                        Text(
                                            text = if (state.sites.isEmpty()) "Brak pobranych budów" else "Brak budów pasujących do wyszukiwania",
                                            style = MaterialTheme.typography.titleMedium,
                                            color = Slate100
                                        )
                                        PesamPrimaryButton(
                                            text = "Pobierz aktualne budowy",
                                            onClick = { viewModel.refreshSites(forceRefresh = true) },
                                            accentColor = accentColor,
                                            icon = Icons.Default.Refresh
                                        )
                                    }
                                }
                            }
                        }

                        items(sortedFilteredSites, key = { it.id }) { site ->
                            val isAssigned = site.id in state.assignedSiteIds
                            Surface(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 58.dp)
                                    .clip(RoundedCornerShape(16.dp))
                                    .clickable { viewModel.selectSiteAndAdvance(site) },
                                shape = RoundedCornerShape(16.dp),
                                color = if (isAssigned) accentColor.copy(alpha = 0.12f) else Slate900,
                                border = BorderStroke(
                                    width = if (isAssigned) 1.5.dp else 1.dp,
                                    color = if (isAssigned) accentColor.copy(alpha = 0.7f) else Slate700
                                )
                            ) {
                                Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 14.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(
                                            text = "🏗️ ${site.name}",
                                            style = MaterialTheme.typography.titleMedium,
                                            color = Slate50,
                                            modifier = Modifier.weight(1f)
                                        )
                                        if (isAssigned) {
                                            Surface(
                                                shape = RoundedCornerShape(8.dp),
                                                color = accentColor.copy(alpha = 0.22f)
                                            ) {
                                                Text(
                                                    text = "Twoja budowa",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = accentColor,
                                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                                )
                                            }
                                        }
                                    }
                                    if (site.address.isNotBlank()) {
                                        Text(site.address, style = MaterialTheme.typography.bodySmall, color = Slate400)
                                    }
                                }
                            }
                        }

                        item {
                            PesamSecondaryButton(
                                text = if (state.isRefreshingSites) "Pobieranie aktualnych budów..." else "🔄 Pobierz aktualne budowy z systemu",
                                onClick = { viewModel.refreshSites(forceRefresh = true) },
                                enabled = !state.isRefreshingSites
                            )
                        }

                        item {
                            PesamCard {
                                OutlinedTextField(
                                    value = state.customSiteName,
                                    onValueChange = { viewModel.updateCustomSite(it) },
                                    label = { Text("Lub wpisz budowę ręcznie") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = pesamTextFieldColors()
                                )
                                if (state.customSiteName.isNotBlank()) {
                                    Spacer(Modifier.height(8.dp))
                                    PesamPrimaryButton(
                                        text = "Użyj tej budowy →",
                                        onClick = { viewModel.confirmCustomSiteAndAdvance() },
                                        accentColor = accentColor
                                    )
                                }
                            }
                        }
                    }
                }

                MeldunekWizardStep.PHOTO_CAPTURE -> {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        item {
                            Text(
                                text = when (state.selectedTrack) {
                                    MeldunekTrack.WZ -> "Zrób zdjęcie WZ"
                                    MeldunekTrack.INVOICE -> "Zrób zdjęcie faktury"
                                    MeldunekTrack.PARAGON -> "Zrób zdjęcie paragonu"
                                },
                                style = MaterialTheme.typography.displaySmall,
                                color = Slate50
                            )
                            Text(
                                text = "Możesz dodać jedną lub wiele stron. Aplikacja wyprostuje dokument i zapisze oryginał HD.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = Slate400
                            )
                        }

                        if (state.pages.isNotEmpty()) {
                            item {
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    items(state.pages, key = { it.pageIndex }) { page ->
                                        val bmp = remember(page.compressedPath) { BitmapFactory.decodeFile(page.compressedPath) }
                                        Box(
                                            modifier = Modifier
                                                .size(124.dp)
                                                .clip(RoundedCornerShape(14.dp))
                                        ) {
                                            if (bmp != null) {
                                                Image(
                                                    bitmap = bmp.asImageBitmap(),
                                                    contentDescription = "Strona ${page.pageIndex}",
                                                    contentScale = ContentScale.Crop,
                                                    modifier = Modifier.fillMaxSize()
                                                )
                                            }
                                            IconButton(
                                                onClick = { viewModel.removePhotoPage(page.pageIndex) },
                                                modifier = Modifier.align(Alignment.TopEnd)
                                            ) {
                                                Icon(Icons.Default.Delete, contentDescription = "Usuń", tint = StatusError)
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        item {
                            if (state.isProcessingImage) {
                                Box(Modifier.fillMaxWidth().padding(20.dp), contentAlignment = Alignment.Center) {
                                    CircularProgressIndicator(color = accentColor)
                                }
                            } else {
                                PesamPrimaryButton(
                                    text = if (state.pages.isEmpty()) "📷 Dodaj skan dokumentu" else "📷 Dodaj kolejną stronę (${state.pages.size})",
                                    onClick = { showCamera = true },
                                    accentColor = accentColor,
                                    icon = Icons.Default.AddAPhoto
                                )
                            }
                        }

                        if (state.isPreviewLoading) {
                            item {
                                PesamCard(borderColor = accentColor.copy(alpha = 0.5f)) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                                    ) {
                                        CircularProgressIndicator(color = accentColor, modifier = Modifier.size(24.dp))
                                        Text(
                                            text = if (state.selectedTrack == MeldunekTrack.PARAGON) "AI odczytuje paragon..." else "Fintable AI analizuje dokument...",
                                            style = MaterialTheme.typography.titleSmall,
                                            color = Slate50
                                        )
                                    }
                                }
                            }
                        } else {
                            val hasBlurryPages = state.pages.any { it.isBlurry }
                            item {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (!hasBlurryPages) {
                                        PesamPrimaryButton(
                                            text = if (state.selectedTrack == MeldunekTrack.PARAGON) "Odczytaj paragon (AI) →" else "Odczytaj przez Fintable AI →",
                                            onClick = { viewModel.runAiPreview() },
                                            enabled = state.pages.isNotEmpty() && !state.isProcessingImage,
                                            accentColor = accentColor,
                                            icon = Icons.Default.AutoAwesome
                                        )
                                    }
                                    PesamSecondaryButton(
                                        text = if (state.selectedTrack == MeldunekTrack.PARAGON) "Wpisz kwotę ręcznie (bez zdjęcia / bez AI)" else "Pomiń podgląd AI (wyślij w tle / offline)",
                                        onClick = { viewModel.skipAiPreviewToDocSummary() },
                                        enabled = (state.selectedTrack == MeldunekTrack.PARAGON || (state.pages.isNotEmpty() && !hasBlurryPages)) && !state.isProcessingImage
                                    )
                                }
                            }
                        }
                    }
                }

                MeldunekWizardStep.DOC_PREVIEW -> {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        item {
                            Text("Sprawdź dokument", style = MaterialTheme.typography.displaySmall, color = Slate50)
                        }
                        if (!state.previewNotice.isNullOrBlank()) {
                            item { PesamBanner(message = state.previewNotice!!) }
                        }
                        if (state.vendorWarnings.isNotEmpty()) {
                            item { VendorWarningsBlock(state.vendorWarnings) }
                        }
                        items(state.extractedDocs.size) { idx ->
                            val doc = state.extractedDocs[idx]
                            FintableExtractedDocCard(
                                doc = doc,
                                index = idx,
                                onUpdate = { transform -> viewModel.updateExtractedDoc(doc.id, transform) }
                            )
                        }
                        item {
                            PesamCard {
                                OutlinedTextField(
                                    value = state.driverNoteComment,
                                    onValueChange = { viewModel.updateDriverNoteComment(it) },
                                    label = { Text("Opcjonalna uwaga kierowcy (np. naprawa maszyny)") },
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = pesamTextFieldColors()
                                )
                            }
                        }
                        item {
                            if (state.isSubmitting) {
                                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                                    CircularProgressIndicator(color = accentColor)
                                }
                            } else {
                                PesamPrimaryButton(
                                    text = "Wyślij do Fintable (+ oryginał HD)",
                                    onClick = { viewModel.submitMeldunek() },
                                    accentColor = accentColor,
                                    icon = Icons.AutoMirrored.Filled.Send
                                )
                            }
                        }
                    }
                }

                MeldunekWizardStep.KSEF_MODE_SELECT -> {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        item {
                            Text("Faktura poszła na KSeF", style = MaterialTheme.typography.displaySmall, color = Slate50)
                            Text("Wybierz jak chcesz zgłosić zakupy bez wydruku", style = MaterialTheme.typography.bodyMedium, color = Slate400)
                        }
                        item {
                            BigStartModeCard(
                                emoji = "🎤",
                                title = "Nagrywam ciągiem (Teleprompter)",
                                description = "Mówisz raz, klikając „Dalej” między 3 kartami: sklep, pozycje i ewentualna naprawa sprzętu.",
                                accent = AccentZamowienia,
                                onClick = { viewModel.openKsefTeleprompter() }
                            )
                        }
                        item {
                            BigStartModeCard(
                                emoji = "✍️",
                                title = "Wpisuję ręcznie (krok po kroku)",
                                description = "Wybierasz sklep z kafelków, dodajesz pozycje punkt po punkcie i sprawdzasz podsumowanie.",
                                accent = Slate100,
                                onClick = { viewModel.openKsefManualVendor() }
                            )
                        }
                    }
                }

                MeldunekWizardStep.KSEF_TELEPROMPTER -> {
                    val idx = state.teleprompterCardIndex
                    val (title, prompt, examples) = TELEPROMPTER_PROMPTS[idx]
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        item {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column {
                                    Text("Teleprompter", style = MaterialTheme.typography.titleLarge, color = Slate50)
                                    Text("Karta ${idx + 1} z 3", style = MaterialTheme.typography.bodySmall, color = Slate400)
                                }
                                if (state.isRecordingAudio) {
                                    Surface(
                                        shape = RoundedCornerShape(999.dp),
                                        color = StatusError.copy(alpha = 0.2f),
                                        border = BorderStroke(1.dp, StatusError)
                                    ) {
                                        Text(
                                            text = "● Nagrywam...",
                                            color = StatusError,
                                            style = MaterialTheme.typography.labelMedium,
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                                        )
                                    }
                                }
                            }
                        }
                        item {
                            PesamCard(borderColor = AccentZamowienia.copy(alpha = 0.6f)) {
                                Text(title.uppercase(), style = MaterialTheme.typography.labelMedium, color = AccentZamowienia)
                                Spacer(Modifier.height(6.dp))
                                Text(prompt, style = MaterialTheme.typography.headlineSmall, color = Slate50)
                                Spacer(Modifier.height(10.dp))
                                Surface(shape = RoundedCornerShape(12.dp), color = Slate950, border = BorderStroke(1.dp, Slate700)) {
                                    Text(examples, style = MaterialTheme.typography.bodySmall, color = Slate300, modifier = Modifier.padding(12.dp))
                                }
                                Spacer(Modifier.height(12.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (idx > 0) {
                                        PesamSecondaryButton(
                                            text = "← Poprzednia",
                                            onClick = { viewModel.setTeleprompterCard(idx - 1) },
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                    if (idx < 2) {
                                        PesamPrimaryButton(
                                            text = "Następna karta →",
                                            onClick = { viewModel.setTeleprompterCard(idx + 1) },
                                            accentColor = AccentZamowienia,
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                }
                            }
                        }
                        item {
                            PesamPrimaryButton(
                                text = if (state.isRecordingAudio) "⏹ Stop i przejdź do podsumowania" else "🎤 Rozpocznij nagranie",
                                accentColor = if (state.isRecordingAudio) AccentResztki else AccentZamowienia,
                                icon = if (state.isRecordingAudio) Icons.Default.Stop else Icons.Default.Mic,
                                onClick = {
                                    if (state.isRecordingAudio) {
                                        viewModel.stopAudioRecording(advanceToKsefReview = true)
                                    } else {
                                        val granted = ContextCompat.checkSelfPermission(
                                            context,
                                            Manifest.permission.RECORD_AUDIO
                                        ) == PackageManager.PERMISSION_GRANTED
                                        if (granted) viewModel.startAudioRecording()
                                        else micPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                    }
                                }
                            )
                        }
                        item {
                            PesamSecondaryButton(
                                text = "Przejdź do trybu ręcznego",
                                onClick = { viewModel.openKsefManualVendor() }
                            )
                        }
                    }
                }

                MeldunekWizardStep.KSEF_MANUAL_VENDOR -> {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        item {
                            Text("Sklep / hurtownia", style = MaterialTheme.typography.displaySmall, color = Slate50)
                            Text("Krok 1 z 3 • Wybierz z listy lub wpisz", style = MaterialTheme.typography.bodyMedium, color = Slate400)
                        }
                        item {
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                serverConfig.effectiveVendors().forEach { v ->
                                    val selected = state.vendorHint == v && state.customVendor.isBlank()
                                    FilterChip(
                                        selected = selected,
                                        onClick = { viewModel.selectVendor(v) },
                                        label = { Text(v) },
                                        colors = FilterChipDefaults.filterChipColors(
                                            selectedContainerColor = AccentZamowienia,
                                            selectedLabelColor = Slate950,
                                            containerColor = Slate800,
                                            labelColor = Slate100
                                        )
                                    )
                                }
                            }
                        }
                        item {
                            OutlinedTextField(
                                value = state.customVendor,
                                onValueChange = { viewModel.updateCustomVendor(it) },
                                label = { Text("Lub wpisz inny sklep / hurtownię") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                                colors = pesamTextFieldColors()
                            )
                        }
                        item {
                            PesamPrimaryButton(
                                text = "Dalej: Kupione pozycje →",
                                onClick = { viewModel.openKsefManualItems() },
                                enabled = state.effectiveVendor.isNotBlank(),
                                accentColor = AccentZamowienia
                            )
                        }
                    }
                }

                MeldunekWizardStep.KSEF_MANUAL_ITEMS -> {
                    var itemName by remember { mutableStateOf("") }
                    var itemQty by remember { mutableStateOf("1") }
                    var itemUnit by remember { mutableStateOf("szt.") }

                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        item {
                            Text("Kupione pozycje", style = MaterialTheme.typography.displaySmall, color = Slate50)
                            Text("Sklep: ${state.effectiveVendor} • Dodaj pozycje punkt po punkcie", style = MaterialTheme.typography.bodyMedium, color = Slate400)
                        }
                        item {
                            PesamCard {
                                OutlinedTextField(
                                    value = itemName,
                                    onValueChange = { itemName = it },
                                    label = { Text("Nazwa produktu / materiału") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = pesamTextFieldColors()
                                )
                                Spacer(Modifier.height(8.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedTextField(
                                        value = itemQty,
                                        onValueChange = { itemQty = it },
                                        label = { Text("Ilość") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f),
                                        colors = pesamTextFieldColors()
                                    )
                                    OutlinedTextField(
                                        value = itemUnit,
                                        onValueChange = { itemUnit = it },
                                        label = { Text("Jedn.") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f),
                                        colors = pesamTextFieldColors()
                                    )
                                }
                                Spacer(Modifier.height(8.dp))
                                PesamSecondaryButton(
                                    text = "Dodaj pozycję do listy",
                                    icon = Icons.Default.Add,
                                    onClick = {
                                        if (itemName.isNotBlank()) {
                                            viewModel.addKsefManualItem(itemName, itemQty, itemUnit)
                                            itemName = ""
                                            itemQty = "1"
                                        }
                                    }
                                )
                            }
                        }

                        itemsIndexed(state.ksefItems) { idx, kItem ->
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = Slate900,
                                border = BorderStroke(1.dp, Slate700),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text("${idx + 1}. ${kItem.name} — ${kItem.quantity} ${kItem.unit}", color = Slate50, modifier = Modifier.weight(1f))
                                    IconButton(onClick = { viewModel.removeKsefManualItem(idx) }) {
                                        Icon(Icons.Default.Delete, contentDescription = "Usuń", tint = StatusError)
                                    }
                                }
                            }
                        }

                        item {
                            PesamPrimaryButton(
                                text = "Dalej: Podsumowanie →",
                                onClick = {
                                    if (itemName.isNotBlank()) {
                                        viewModel.addKsefManualItem(itemName, itemQty, itemUnit)
                                        itemName = ""
                                    }
                                    viewModel.openKsefReview()
                                },
                                enabled = state.ksefItems.isNotEmpty() || itemName.isNotBlank(),
                                accentColor = AccentZamowienia
                            )
                        }
                    }
                }

                MeldunekWizardStep.KSEF_REVIEW -> {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        item {
                            Text("Podsumowanie KSeF", style = MaterialTheme.typography.displaySmall, color = Slate50)
                        }
                        item {
                            PesamCard(borderColor = AccentZamowienia.copy(alpha = 0.5f)) {
                                Text("Budowa: ${state.effectiveSite?.name ?: "-"}", style = MaterialTheme.typography.titleSmall, color = Slate50)
                                Text("Sklep: ${state.effectiveVendor.ifBlank { "Z nagrania" }} • Data: ${state.eventDate}", style = MaterialTheme.typography.bodySmall, color = Slate300)
                                if (state.audioFilePath != null) {
                                    Spacer(Modifier.height(6.dp))
                                    Text("🎤 Nagranie Telepromptera (${state.audioDurationSec}s)", style = MaterialTheme.typography.labelMedium, color = StatusOnline)
                                }
                                if (state.ksefItems.isNotEmpty()) {
                                    Spacer(Modifier.height(8.dp))
                                    state.ksefItems.forEachIndexed { idx, it ->
                                        Text("${idx + 1}. ${it.name} (${it.quantity} ${it.unit})", style = MaterialTheme.typography.bodySmall, color = Slate100)
                                    }
                                }
                            }
                        }
                        item {
                            PesamCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Default.Build, contentDescription = null, tint = AccentResztki)
                                        Spacer(Modifier.width(6.dp))
                                        Text("Wydatek na naprawę sprzętu?", color = Slate100)
                                    }
                                    Switch(
                                        checked = state.isRepairExpense,
                                        onCheckedChange = { viewModel.setRepairExpense(it) }
                                    )
                                }
                                if (state.isRepairExpense && state.equipmentCatalog.isNotEmpty()) {
                                    Spacer(Modifier.height(8.dp))
                                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        state.equipmentCatalog.take(10).forEach { eq ->
                                            FilterChip(
                                                selected = state.selectedEquipment?.id == eq.id,
                                                onClick = { viewModel.selectEquipment(eq) },
                                                label = { Text(eq.name) },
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
                                Spacer(Modifier.height(8.dp))
                                OutlinedTextField(
                                    value = state.driverNoteComment,
                                    onValueChange = { viewModel.updateDriverNoteComment(it) },
                                    label = { Text("Dodatkowa uwaga dla Biura (opcjonalnie)") },
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = pesamTextFieldColors()
                                )
                            }
                        }
                        item {
                            PesamPrimaryButton(
                                text = "Wyślij zgłoszenie KSeF →",
                                onClick = { viewModel.submitMeldunek() },
                                enabled = !state.isSubmitting,
                                accentColor = AccentZamowienia,
                                icon = Icons.AutoMirrored.Filled.Send
                            )
                        }
                    }
                }

                MeldunekWizardStep.PARAGON_PREVIEW -> {
                    val draft = state.receiptDraft ?: ReceiptPreviewDraft(
                        vendor = state.effectiveVendor,
                        category = state.paragonCategory.code,
                        eventDate = state.eventDate
                    )
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        item {
                            Text("Sprawdź paragon", style = MaterialTheme.typography.displaySmall, color = Slate50)
                            Text("Popraw kwotę lub opis, jeśli trzeba", style = MaterialTheme.typography.bodyMedium, color = Slate400)
                        }
                        if (!state.previewNotice.isNullOrBlank()) {
                            item { PesamBanner(message = state.previewNotice!!) }
                        }
                        item {
                            PesamCard(borderColor = AccentResztki.copy(alpha = 0.6f)) {
                                Text("KWOTA BRUTTO (PLN)", style = MaterialTheme.typography.labelMedium, color = Slate400)
                                Spacer(Modifier.height(6.dp))
                                OutlinedTextField(
                                    value = draft.amount,
                                    onValueChange = { v -> viewModel.updateReceiptDraft { it.copy(amount = v) } },
                                    textStyle = MaterialTheme.typography.displaySmall.copy(fontSize = 32.sp, color = AccentResztki),
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = pesamTextFieldColors()
                                )
                            }
                        }
                        item {
                            PesamCard {
                                OutlinedTextField(
                                    value = draft.vendor,
                                    onValueChange = { v -> viewModel.updateReceiptDraft { it.copy(vendor = v) } },
                                    label = { Text("Sklep / Stacja") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = pesamTextFieldColors()
                                )
                                Spacer(Modifier.height(8.dp))
                                OutlinedTextField(
                                    value = draft.description,
                                    onValueChange = { v -> viewModel.updateReceiptDraft { it.copy(description = v) } },
                                    label = { Text("Opis (co kupiono)") },
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = pesamTextFieldColors()
                                )
                                Spacer(Modifier.height(8.dp))
                                OutlinedTextField(
                                    value = state.driverNoteComment,
                                    onValueChange = { viewModel.updateDriverNoteComment(it) },
                                    label = { Text("Dodatkowa notatka (opcjonalnie)") },
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = pesamTextFieldColors()
                                )
                            }
                        }
                        item {
                            PesamPrimaryButton(
                                text = "Dalej: Kategoria wydatku →",
                                onClick = { viewModel.openParagonCategoryStep() },
                                accentColor = AccentResztki
                            )
                        }
                    }
                }

                MeldunekWizardStep.PARAGON_CATEGORY -> {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        item {
                            Text("Co to za wydatek?", style = MaterialTheme.typography.displaySmall, color = Slate50)
                            Text("Wybierz jedną kategorię", style = MaterialTheme.typography.bodyMedium, color = Slate400)
                        }
                        items(ParagonCategory.entries) { cat ->
                            val active = state.paragonCategory == cat
                            Surface(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 60.dp)
                                    .clip(RoundedCornerShape(16.dp))
                                    .clickable { viewModel.selectParagonCategory(cat) },
                                shape = RoundedCornerShape(16.dp),
                                color = if (active) AccentResztki.copy(alpha = 0.2f) else Slate900,
                                border = BorderStroke(
                                    if (active) 2.dp else 1.dp,
                                    if (active) AccentResztki else Slate700
                                )
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 16.dp, vertical = 14.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = cat.label,
                                        style = MaterialTheme.typography.titleMedium,
                                        color = if (active) AccentResztki else Slate50
                                    )
                                    Text(
                                        text = if (active) "Wybrano ✓" else cat.code,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (active) AccentResztki else Slate400
                                    )
                                }
                            }
                        }
                        item {
                            Spacer(Modifier.height(6.dp))
                            PesamPrimaryButton(
                                text = if (state.isSubmitting) "Wysyłanie paragonu..." else "Wyślij paragon",
                                onClick = { viewModel.submitMeldunek() },
                                enabled = !state.isSubmitting,
                                accentColor = AccentResztki,
                                icon = Icons.AutoMirrored.Filled.Send
                            )
                        }
                    }
                }

                MeldunekWizardStep.DONE -> {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        Icon(
                            imageVector = Icons.Default.CheckCircle,
                            contentDescription = null,
                            tint = StatusOnline,
                            modifier = Modifier.size(72.dp)
                        )
                        Spacer(Modifier.height(14.dp))
                        Text("Wysłano!", style = MaterialTheme.typography.displaySmall, color = Slate50)
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = state.submitSuccessMessage ?: "Meldunek zapisany w kolejce.",
                            style = MaterialTheme.typography.bodyLarge,
                            color = Slate300
                        )
                        Spacer(Modifier.height(24.dp))
                        PesamPrimaryButton(
                            text = "Zgłoś kolejny dokument",
                            onClick = { viewModel.resetToStart() }
                        )
                        Spacer(Modifier.height(10.dp))
                        PesamSecondaryButton(
                            text = "Wróć do ekranu głównego",
                            onClick = onBack
                        )
                    }
                }
            }
        }
    }

    // History & Recovery modal sheet (accessible from START_MODES)
    if (state.showHistorySheet) {
        var sheetTab by remember { mutableStateOf(0) }
        ModalBottomSheet(
            onDismissRequest = { viewModel.setHistorySheetOpen(false) },
            containerColor = Slate900,
            contentColor = Slate50
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                TabRow(
                    selectedTabIndex = sheetTab,
                    containerColor = Slate900,
                    contentColor = AccentMeldunek
                ) {
                    Tab(
                        selected = sheetTab == 0,
                        onClick = { sheetTab = 0 },
                        text = { Text("Historia 30 dni (${state.myToday.size})") }
                    )
                    Tab(
                        selected = sheetTab == 1,
                        onClick = { sheetTab = 1 },
                        text = { Text("Korekty (${state.recoveryItems.size})") }
                    )
                }

                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 420.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (sheetTab == 0) {
                        items(state.myToday, key = { it.id }) { sub ->
                            SubmissionHistoryCard(
                                sub = sub,
                                onUpdate = { v, n -> viewModel.updateSubmissionNote(sub.id, v, n) },
                                onDelete = { viewModel.deleteSubmissionNote(sub.id) }
                            )
                        }
                    } else {
                        if (state.recoveryItems.isEmpty()) {
                            item {
                                Text("Brak dokumentów wymagających korekty.", color = Slate300, modifier = Modifier.padding(12.dp))
                            }
                        } else {
                            items(state.recoveryItems, key = { it.id }) { item ->
                                var fixNote by remember { mutableStateOf("") }
                                PesamCard(borderColor = StatusWarning.copy(alpha = 0.5f)) {
                                    Text("${item.docNumber} • ${item.siteName}", style = MaterialTheme.typography.titleMedium, color = StatusWarning)
                                    Text(item.reason, style = MaterialTheme.typography.bodySmall, color = Slate300)
                                    Spacer(Modifier.height(6.dp))
                                    OutlinedTextField(
                                        value = fixNote,
                                        onValueChange = { fixNote = it },
                                        label = { Text("Poprawiona budowa lub data (YYYY-MM-DD)") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth(),
                                        colors = pesamTextFieldColors()
                                    )
                                    Spacer(Modifier.height(6.dp))
                                    PesamPrimaryButton(
                                        text = "Wyślij korektę",
                                        onClick = {
                                            viewModel.resolveRecoveryItem(item.id, fixNote)
                                            fixNote = ""
                                        },
                                        accentColor = AccentResztki
                                    )
                                }
                            }
                        }
                    }
                }
                Spacer(Modifier.height(16.dp))
            }
        }
    }
}

@Composable
private fun BigStartModeCard(
    emoji: String,
    title: String,
    description: String,
    accent: Color,
    badge: String? = null,
    onClick: () -> Unit
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 104.dp)
            .clip(RoundedCornerShape(22.dp))
            .clickable { onClick() },
        shape = RoundedCornerShape(22.dp),
        color = Slate900,
        border = BorderStroke(1.8.dp, accent.copy(alpha = 0.65f))
    ) {
        Row(
            modifier = Modifier.padding(18.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text(text = emoji, fontSize = 34.sp)
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(text = title, style = MaterialTheme.typography.titleLarge, color = accent)
                    if (!badge.isNullOrBlank()) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = accent.copy(alpha = 0.18f),
                            border = BorderStroke(1.dp, accent.copy(alpha = 0.5f))
                        ) {
                            Text(
                                text = badge,
                                style = MaterialTheme.typography.labelSmall,
                                color = accent,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                    }
                }
                Text(text = description, style = MaterialTheme.typography.bodySmall, color = Slate300)
            }
        }
    }
}

@Composable
private fun SubmissionHistoryCard(
    sub: DriverSubmission,
    onUpdate: (vendor: String, note: String) -> Unit,
    onDelete: () -> Unit
) {
    val badgeColor = when (sub.driverStatus) {
        "BOOKED" -> StatusOnline
        "REJECTED_BIURO" -> StatusError
        else -> StatusWarning
    }
    var editing by remember { mutableStateOf(false) }
    var editVendor by remember(sub.id) { mutableStateOf(sub.vendor) }
    var editNote by remember(sub.id) { mutableStateOf(sub.rawText) }

    PesamCard(borderColor = badgeColor.copy(alpha = 0.45f)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Default.Receipt, contentDescription = null, tint = badgeColor, modifier = Modifier.size(18.dp))
                Text(
                    text = "${sub.docType} ${sub.docNumber.ifBlank { "" }}".trim(),
                    style = MaterialTheme.typography.titleSmall,
                    color = Slate50
                )
            }
            Surface(
                shape = RoundedCornerShape(999.dp),
                color = badgeColor.copy(alpha = 0.16f)
            ) {
                Text(
                    text = sub.status,
                    style = MaterialTheme.typography.labelSmall,
                    color = badgeColor,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                )
            }
        }
        Spacer(Modifier.height(4.dp))
        Text("${sub.siteName} • ${sub.vendor.ifBlank { "Dostawca" }} • ${sub.timeLabel}", style = MaterialTheme.typography.bodySmall, color = Slate300)
        if (sub.rawText.isNotBlank()) {
            Spacer(Modifier.height(4.dp))
            Text(sub.rawText, style = MaterialTheme.typography.bodySmall, color = Slate400)
        }

        if (sub.isEditable) {
            Spacer(Modifier.height(8.dp))
            if (!editing) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PesamSecondaryButton(
                        text = "Edytuj",
                        onClick = { editing = true },
                        modifier = Modifier.weight(1f)
                    )
                    if (sub.sourceType == "driver_wz_notes") {
                        PesamSecondaryButton(
                            text = "Usuń",
                            onClick = onDelete,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            } else {
                OutlinedTextField(
                    value = editVendor,
                    onValueChange = { editVendor = it },
                    label = { Text("Dostawca") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    colors = pesamTextFieldColors()
                )
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(
                    value = editNote,
                    onValueChange = { editNote = it },
                    label = { Text("Notatka / cel") },
                    modifier = Modifier.fillMaxWidth(),
                    colors = pesamTextFieldColors()
                )
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PesamPrimaryButton(
                        text = "Zapisz",
                        onClick = {
                            onUpdate(editVendor, editNote)
                            editing = false
                        },
                        modifier = Modifier.weight(1f)
                    )
                    PesamSecondaryButton(
                        text = "Anuluj",
                        onClick = { editing = false },
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    }
}
