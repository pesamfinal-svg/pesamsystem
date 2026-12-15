package com.example.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.example.AppContainer
import com.example.data.media.CompressionPreset
import com.example.data.media.DocumentQuad
import com.example.data.media.ImageProcessor
import com.example.domain.DriverSubmission
import com.example.domain.EquipmentItem
import com.example.domain.ExtractedDocDraft
import com.example.domain.MeldunekMode
import com.example.domain.MeldunekTrack
import com.example.domain.ParagonCategory
import com.example.domain.PhotoPage
import com.example.domain.ReceiptPreviewDraft
import com.example.domain.RecoveryQueueItem
import com.example.domain.ServerCameraConfig
import com.example.domain.Site
import com.example.domain.VendorCheckWarning
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

enum class MeldunekTab(val label: String) {
    WIZARD("Nowy meldunek"),
    MY_TODAY("Moje dzisiaj"),
    RECOVERY("Korekty")
}

data class MeldunekUiState(
    val activeTab: MeldunekTab = MeldunekTab.WIZARD,
    val step: Int = 1, // 1: Track, 2: Mode + Site + Vendor + Date, 3: Capture/Audio, 4: Summary/Preview
    val selectedTrack: MeldunekTrack = MeldunekTrack.WZ,
    val selectedMode: MeldunekMode = MeldunekMode.WZ_PHOTO,
    val sites: List<Site> = emptyList(),
    val selectedSite: Site? = null,
    val customSiteName: String = "",
    val eventDate: String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()),
    val wzRef: String = "",
    val vendorHint: String = "",
    val customVendor: String = "",
    val paragonCategory: ParagonCategory = ParagonCategory.MATERIAL,
    val rawText: String = "",
    val driverNoteComment: String = "",
    val isRepairExpense: Boolean = false,
    val selectedEquipment: EquipmentItem? = null,
    val pages: List<PhotoPage> = emptyList(),
    val audioFilePath: String? = null,
    val audioDurationSec: Int = 0,
    val isProcessingImage: Boolean = false,
    // Fintable AI preview state (/api/plac/ingest?previewOnly=true & /api/plac/parse-receipt)
    val isPreviewLoading: Boolean = false,
    val extractedDocs: List<ExtractedDocDraft> = emptyList(),
    val vendorWarnings: List<VendorCheckWarning> = emptyList(),
    val receiptDraft: ReceiptPreviewDraft? = null,
    val previewNotice: String? = null,
    val isSubmitting: Boolean = false,
    val submitSuccessMessage: String? = null,
    val errorMessage: String? = null,
    val equipmentQuery: String = "",
    val equipmentCatalog: List<EquipmentItem> = emptyList(),
    val myToday: List<DriverSubmission> = emptyList(),
    val recoveryItems: List<RecoveryQueueItem> = emptyList(),
    val listsLoading: Boolean = false
) {
    val isVoiceMode: Boolean
        get() = selectedMode == MeldunekMode.WZ_VOICE ||
            selectedMode == MeldunekMode.KSEF_VOICE ||
            selectedMode == MeldunekMode.PARAGON_VOICE

    val driverSubmissionMode: String
        get() = when (selectedTrack) {
            MeldunekTrack.WZ -> "WZ"
            MeldunekTrack.INVOICE -> "DIRECT_NO_WZ"
            MeldunekTrack.PARAGON -> "PARAGON"
        }

    val compressionPreset: CompressionPreset
        get() = if (selectedTrack == MeldunekTrack.PARAGON) CompressionPreset.RECEIPT else CompressionPreset.DOCUMENT

    val effectiveVendor: String
        get() = customVendor.trim().ifBlank { vendorHint.trim() }

    val effectiveSite: Site?
        get() = selectedSite ?: customSiteName.trim().takeIf { it.isNotEmpty() }?.let {
            Site(id = "manual-${it.lowercase().replace(" ", "-")}", name = it)
        }
}

class MeldunekViewModel(private val container: AppContainer) : ViewModel() {

    private val repo = container.repository
    private val _uiState = MutableStateFlow(MeldunekUiState())
    val uiState: StateFlow<MeldunekUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            val sites = repo.loadSites()
            _uiState.value = _uiState.value.copy(
                sites = sites,
                selectedSite = sites.firstOrNull()
            )
        }
    }

    fun selectTab(tab: MeldunekTab) {
        _uiState.value = _uiState.value.copy(activeTab = tab)
        if (tab == MeldunekTab.MY_TODAY) refreshMyToday()
        if (tab == MeldunekTab.RECOVERY) refreshRecoveryQueue()
    }

    fun selectTrack(track: MeldunekTrack, autoAdvance: Boolean = true) {
        val defaultMode = when (track) {
            MeldunekTrack.WZ -> MeldunekMode.WZ_PHOTO
            MeldunekTrack.INVOICE -> MeldunekMode.INVOICE_PHOTO
            MeldunekTrack.PARAGON -> MeldunekMode.PARAGON_PHOTO
        }
        _uiState.value = _uiState.value.copy(
            selectedTrack = track,
            selectedMode = defaultMode,
            step = if (autoAdvance) 2 else _uiState.value.step,
            pages = emptyList(),
            audioFilePath = null,
            extractedDocs = emptyList(),
            vendorWarnings = emptyList(),
            receiptDraft = null,
            previewNotice = null,
            isRepairExpense = false,
            selectedEquipment = null,
            errorMessage = null
        )
    }

    fun selectMode(mode: MeldunekMode) {
        _uiState.value = _uiState.value.copy(
            selectedMode = mode,
            extractedDocs = emptyList(),
            vendorWarnings = emptyList(),
            receiptDraft = null,
            previewNotice = null,
            errorMessage = null
        )
        if (mode == MeldunekMode.KSEF_VOICE && _uiState.value.equipmentCatalog.isEmpty()) {
            searchEquipment("")
        }
    }

    fun selectSite(site: Site) {
        _uiState.value = _uiState.value.copy(selectedSite = site, customSiteName = "")
    }

    fun updateCustomSite(name: String) {
        _uiState.value = _uiState.value.copy(customSiteName = name)
    }

    fun updateEventDate(date: String) {
        _uiState.value = _uiState.value.copy(eventDate = date)
    }

    fun updateWzRef(ref: String) {
        _uiState.value = _uiState.value.copy(wzRef = ref)
    }

    fun selectVendor(vendor: String) {
        _uiState.value = _uiState.value.copy(vendorHint = vendor, customVendor = "")
    }

    fun updateCustomVendor(vendor: String) {
        _uiState.value = _uiState.value.copy(customVendor = vendor)
    }

    fun selectParagonCategory(category: ParagonCategory) {
        _uiState.value = _uiState.value.copy(
            paragonCategory = category,
            receiptDraft = _uiState.value.receiptDraft?.copy(category = category.code)
        )
    }

    fun updateRawText(text: String) {
        _uiState.value = _uiState.value.copy(rawText = text, errorMessage = null)
    }

    fun updateDriverNoteComment(comment: String) {
        _uiState.value = _uiState.value.copy(driverNoteComment = comment)
    }

    fun setRepairExpense(isRepair: Boolean) {
        _uiState.value = _uiState.value.copy(
            isRepairExpense = isRepair,
            selectedEquipment = if (isRepair) _uiState.value.selectedEquipment else null
        )
        if (isRepair && _uiState.value.equipmentCatalog.isEmpty()) {
            searchEquipment("")
        }
    }

    fun selectEquipment(item: EquipmentItem) {
        _uiState.value = _uiState.value.copy(selectedEquipment = item)
        appendEquipmentToRawText(item)
    }

    fun clearError() {
        _uiState.value = _uiState.value.copy(errorMessage = null)
    }

    fun searchEquipment(query: String) {
        _uiState.value = _uiState.value.copy(equipmentQuery = query)
        viewModelScope.launch {
            val items = repo.loadEquipmentCatalog(query.ifBlank { null })
            _uiState.value = _uiState.value.copy(equipmentCatalog = items)
        }
    }

    fun appendEquipmentToRawText(item: EquipmentItem) {
        val current = _uiState.value.rawText
        val line = "${item.name} (${item.unit})"
        val next = if (current.isBlank()) line else "$current\n$line"
        _uiState.value = _uiState.value.copy(rawText = next)
    }

    fun updateExtractedDoc(id: String, transform: (ExtractedDocDraft) -> ExtractedDocDraft) {
        _uiState.value = _uiState.value.copy(
            extractedDocs = _uiState.value.extractedDocs.map { doc ->
                if (doc.id == id) transform(doc) else doc
            }
        )
    }

    fun updateReceiptDraft(transform: (ReceiptPreviewDraft) -> ReceiptPreviewDraft) {
        val current = _uiState.value.receiptDraft ?: ReceiptPreviewDraft(
            vendor = _uiState.value.effectiveVendor,
            category = _uiState.value.paragonCategory.code,
            eventDate = _uiState.value.eventDate
        )
        _uiState.value = _uiState.value.copy(receiptDraft = transform(current))
    }

    fun runAiPreview(advanceToSummary: Boolean = false) {
        val state = _uiState.value
        val site = state.effectiveSite ?: return
        if (state.pages.isEmpty() || state.isVoiceMode) return

        viewModelScope.launch {
            _uiState.value = state.copy(isPreviewLoading = true, previewNotice = null, errorMessage = null)
            if (state.selectedTrack == MeldunekTrack.PARAGON) {
                val res = repo.previewReceipt(
                    site = site,
                    category = state.paragonCategory.code,
                    vendorHint = state.effectiveVendor,
                    eventDate = state.eventDate,
                    pages = state.pages
                )
                res.fold(
                    onSuccess = { draft ->
                        _uiState.value = _uiState.value.copy(
                            isPreviewLoading = false,
                            receiptDraft = draft,
                            previewNotice = "Odczytano dane paragonu — sprawdź przed wysyłką.",
                            step = if (advanceToSummary) 3 else _uiState.value.step
                        )
                    },
                    onFailure = {
                        _uiState.value = _uiState.value.copy(
                            isPreviewLoading = false,
                            previewNotice = "Brak podglądu AI (tryb offline lub niedostępny serwer). Dokument zostanie odczytany po synchronizacji.",
                            step = if (advanceToSummary) 3 else _uiState.value.step
                        )
                    }
                )
            } else {
                val res = repo.previewMeldunekIngest(
                    mode = state.selectedMode,
                    site = site,
                    eventDate = state.eventDate,
                    vendorHint = state.effectiveVendor,
                    wzRef = state.wzRef,
                    pages = state.pages
                )
                res.fold(
                    onSuccess = { (drafts, warnings) ->
                        val first = drafts.firstOrNull()
                        _uiState.value = _uiState.value.copy(
                            isPreviewLoading = false,
                            extractedDocs = drafts,
                            vendorWarnings = warnings,
                            wzRef = _uiState.value.wzRef.ifBlank { first?.docNumber.orEmpty() },
                            previewNotice = if (drafts.size > 1) {
                                "Fintable AI wykrył ${drafts.size} dokumenty w paczce — zweryfikuj pola przed zapisem."
                            } else {
                                "Odczytano przez Fintable AI (/api/plac/ingest) — możesz poprawić pola."
                            },
                            step = if (advanceToSummary) 3 else _uiState.value.step
                        )
                    },
                    onFailure = {
                        _uiState.value = _uiState.value.copy(
                            isPreviewLoading = false,
                            previewNotice = "Brak podglądu AI (tryb offline lub niedostępny serwer). Zdjęcia trafią do kolejki i zostaną przetworzone po synchronizacji.",
                            step = if (advanceToSummary) 3 else _uiState.value.step
                        )
                    }
                )
            }
        }
    }

    fun goNextStep() {
        val state = _uiState.value
        val error = when (state.step) {
            2 -> {
                if (state.effectiveSite == null) {
                    "Wybierz budowę lub wpisz nazwę ręcznie."
                } else if (state.isVoiceMode) {
                    if (state.audioFilePath == null && state.rawText.isBlank()) {
                        "Nagraj meldunek głosowy (.m4a) lub wpisz notatkę tekstową."
                    } else null
                } else {
                    if (state.pages.isEmpty()) "Dodaj przynajmniej jedno zdjęcie dokumentu." else null
                }
            }
            else -> null
        }
        if (error != null) {
            _uiState.value = state.copy(errorMessage = error)
            return
        }
        _uiState.value = state.copy(
            step = (state.step + 1).coerceAtMost(3),
            errorMessage = null
        )
    }

    fun goPreviousStep() {
        val state = _uiState.value
        _uiState.value = state.copy(
            step = (state.step - 1).coerceAtLeast(1),
            errorMessage = null
        )
    }

    fun onPhotoCaptured(
        context: android.content.Context,
        hdFile: File,
        cameraConfig: ServerCameraConfig = ServerCameraConfig()
    ) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isProcessingImage = true, errorMessage = null)
            try {
                val preset = _uiState.value.compressionPreset
                val nextIndex = _uiState.value.pages.size + 1
                val page = withContext(Dispatchers.IO) {
                    ImageProcessor.processCapturedFile(context, hdFile, preset, nextIndex, cameraConfig)
                }
                _uiState.value = _uiState.value.copy(
                    pages = _uiState.value.pages + page,
                    isProcessingImage = false
                )
            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(
                    isProcessingImage = false,
                    errorMessage = e.localizedMessage ?: "Błąd przetwarzania zdjęcia."
                )
            }
        }
    }

    fun onPhotoCapturedWithQuad(
        context: android.content.Context,
        hdFile: File,
        quad: DocumentQuad,
        flatten: Boolean,
        enhancePaper: Boolean,
        cameraConfig: ServerCameraConfig
    ) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isProcessingImage = true, errorMessage = null)
            try {
                val preset = _uiState.value.compressionPreset
                val nextIndex = _uiState.value.pages.size + 1
                val page = withContext(Dispatchers.IO) {
                    ImageProcessor.processFileWithQuad(
                        context = context,
                        hdOriginalFile = hdFile,
                        preset = preset,
                        pageIndex = nextIndex,
                        quad = quad,
                        flatten = flatten,
                        enhancePaper = enhancePaper,
                        cameraConfig = cameraConfig
                    )
                }
                _uiState.value = _uiState.value.copy(
                    pages = _uiState.value.pages + page,
                    isProcessingImage = false
                )
            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(
                    isProcessingImage = false,
                    errorMessage = e.localizedMessage ?: "Błąd prostowania zdjęcia."
                )
            }
        }
    }

    fun removePage(pageId: String) {
        val target = _uiState.value.pages.find { it.id == pageId }
        if (target != null) {
            File(target.compressedPath).delete()
            File(target.hdOriginalPath).delete()
        }
        val remaining = _uiState.value.pages
            .filterNot { it.id == pageId }
            .mapIndexed { idx, p -> p.copy(pageIndex = idx + 1) }
        _uiState.value = _uiState.value.copy(pages = remaining)
    }

    fun onAudioRecorded(filePath: String, durationSec: Int) {
        _uiState.value = _uiState.value.copy(
            audioFilePath = filePath,
            audioDurationSec = durationSec,
            errorMessage = null
        )
    }

    fun clearAudio() {
        _uiState.value.audioFilePath?.let { File(it).delete() }
        _uiState.value = _uiState.value.copy(audioFilePath = null, audioDurationSec = 0)
    }

    fun submitMeldunek() {
        val state = _uiState.value
        val site = state.effectiveSite
        if (site == null) {
            _uiState.value = state.copy(errorMessage = "Wybierz budowę.")
            return
        }
        if (state.isVoiceMode && state.audioFilePath == null && state.rawText.isBlank()) {
            _uiState.value = state.copy(errorMessage = "Nagraj meldunek głosowy (.m4a) lub wpisz notatkę tekstową.")
            return
        }
        if (!state.isVoiceMode && state.pages.isEmpty()) {
            _uiState.value = state.copy(errorMessage = "Zrób przynajmniej jedno zdjęcie dokumentu.")
            return
        }
        viewModelScope.launch {
            _uiState.value = state.copy(isSubmitting = true, errorMessage = null)
            try {
                val preParsedJson = when {
                    state.selectedTrack == MeldunekTrack.PARAGON && state.receiptDraft != null ->
                        repo.serializeReceiptDraftToJson(state.receiptDraft)
                    state.extractedDocs.isNotEmpty() ->
                        repo.serializeDraftsToJson(state.extractedDocs)
                    else -> ""
                }
                val finalDocNumber = state.extractedDocs.firstOrNull()?.docNumber?.takeIf { it.isNotBlank() }
                    ?: state.wzRef.trim()
                val finalVendor = state.receiptDraft?.vendor?.takeIf { it.isNotBlank() }
                    ?: state.extractedDocs.firstOrNull()?.vendorName?.takeIf { it.isNotBlank() }
                    ?: state.effectiveVendor
                val finalEventDate = state.extractedDocs.firstOrNull()?.eventDate?.takeIf { it.isNotBlank() }
                    ?: state.receiptDraft?.eventDate?.takeIf { it.isNotBlank() }
                    ?: state.eventDate

                val id = repo.queueMeldunekSubmission(
                    mode = state.selectedMode,
                    site = site,
                    eventDate = finalEventDate,
                    wzRef = finalDocNumber,
                    vendorHint = finalVendor,
                    paragonCategory = if (state.selectedTrack == MeldunekTrack.PARAGON) {
                        state.receiptDraft?.category?.ifBlank { state.paragonCategory.code } ?: state.paragonCategory.code
                    } else "",
                    rawText = state.rawText.trim(),
                    pages = state.pages,
                    audioFilePath = state.audioFilePath,
                    driverSubmissionMode = state.driverSubmissionMode,
                    driverNoteComment = state.driverNoteComment.trim(),
                    preParsedPayloadsJson = preParsedJson,
                    isRepairExpense = state.isRepairExpense,
                    equipmentId = state.selectedEquipment?.id.orEmpty(),
                    equipmentName = state.selectedEquipment?.name.orEmpty(),
                    receiptAmount = state.receiptDraft?.amount.orEmpty(),
                    receiptDescription = state.receiptDraft?.description.orEmpty()
                )
                val hdNote = if (state.pages.isNotEmpty()) {
                    " + ${state.pages.size} str. HD w kolejce archiwum"
                } else ""
                _uiState.value = MeldunekUiState(
                    sites = state.sites,
                    selectedSite = site,
                    submitSuccessMessage = "Zapisano meldunek #${id.take(6).uppercase()}$hdNote. Wysyłka do Fintable AI (/api/plac/ingest) ruszy automatycznie."
                )
            } catch (e: Exception) {
                _uiState.value = state.copy(
                    isSubmitting = false,
                    errorMessage = e.localizedMessage ?: "Błąd zapisu meldunku."
                )
            }
        }
    }

    fun dismissSuccess() {
        _uiState.value = _uiState.value.copy(submitSuccessMessage = null)
    }

    fun refreshMyToday() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(listsLoading = true)
            val res = repo.fetchMyToday(days = 30)
            res.fold(
                onSuccess = { list ->
                    _uiState.value = _uiState.value.copy(myToday = list, listsLoading = false)
                },
                onFailure = {
                    _uiState.value = _uiState.value.copy(listsLoading = false)
                }
            )
        }
    }

    fun editDriverNote(id: String, docNumber: String, vendor: String, rawText: String) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(listsLoading = true)
            val res = repo.updateDriverNote(id, docNumber.ifBlank { null }, vendor.ifBlank { null }, rawText.ifBlank { null })
            res.fold(
                onSuccess = { refreshMyToday() },
                onFailure = { err ->
                    _uiState.value = _uiState.value.copy(
                        listsLoading = false,
                        errorMessage = "Nie udało się zapisać zmian (${err.localizedMessage})."
                    )
                }
            )
        }
    }

    fun deleteDriverNote(id: String) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(listsLoading = true)
            val res = repo.deleteDriverNote(id)
            res.fold(
                onSuccess = { refreshMyToday() },
                onFailure = { err ->
                    _uiState.value = _uiState.value.copy(
                        listsLoading = false,
                        errorMessage = "Nie udało się usunąć wpisu (${err.localizedMessage})."
                    )
                }
            )
        }
    }

    fun refreshRecoveryQueue() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(listsLoading = true)
            val res = repo.fetchRecoveryQueue()
            res.fold(
                onSuccess = { list ->
                    _uiState.value = _uiState.value.copy(recoveryItems = list, listsLoading = false)
                },
                onFailure = {
                    _uiState.value = _uiState.value.copy(listsLoading = false)
                }
            )
        }
    }

    fun submitRecoveryCorrection(id: String, note: String) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(listsLoading = true)
            val res = repo.submitRecoveryCorrection(id, note)
            res.fold(
                onSuccess = { refreshRecoveryQueue() },
                onFailure = { err ->
                    _uiState.value = _uiState.value.copy(
                        listsLoading = false,
                        errorMessage = "Nie udało się wysłać korekty (${err.localizedMessage})."
                    )
                }
            )
        }
    }

    class Factory(private val container: AppContainer) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return MeldunekViewModel(container) as T
        }
    }
}
