package pl.pesam.plac.ui.viewmodel

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import pl.pesam.plac.AppContainer
import pl.pesam.plac.data.media.AudioRecorderHelper
import pl.pesam.plac.data.media.BlurryScanException
import pl.pesam.plac.data.media.CompressionPreset
import pl.pesam.plac.data.media.DocumentQuad
import pl.pesam.plac.data.media.ImageProcessor
import pl.pesam.plac.domain.DriverSubmission
import pl.pesam.plac.domain.EquipmentItem
import pl.pesam.plac.domain.ExtractedDocDraft
import pl.pesam.plac.domain.MeldunekMode
import pl.pesam.plac.domain.MeldunekTrack
import pl.pesam.plac.domain.ParagonCategory
import pl.pesam.plac.domain.PhotoPage
import pl.pesam.plac.domain.ReceiptPreviewDraft
import pl.pesam.plac.domain.RecoveryQueueItem
import pl.pesam.plac.domain.ServerCameraConfig
import pl.pesam.plac.domain.Site
import pl.pesam.plac.domain.VendorCheckWarning
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

enum class MeldunekWizardStep {
    START_MODES,
    INVOICE_CHOICE,
    SITE_PICKER,
    PHOTO_CAPTURE,
    DOC_PREVIEW,
    KSEF_MODE_SELECT,
    KSEF_TELEPROMPTER,
    KSEF_MANUAL_VENDOR,
    KSEF_MANUAL_ITEMS,
    KSEF_REVIEW,
    PARAGON_PREVIEW,
    PARAGON_CATEGORY,
    DONE
}

data class KsefManualItem(
    val name: String,
    val quantity: String = "1",
    val unit: String = "szt."
)

data class MeldunekUiState(
    val wizardStep: MeldunekWizardStep = MeldunekWizardStep.START_MODES,
    val stepHistory: List<MeldunekWizardStep> = emptyList(),
    val selectedTrack: MeldunekTrack = MeldunekTrack.WZ,
    val selectedMode: MeldunekMode = MeldunekMode.WZ_PHOTO,
    val sites: List<Site> = emptyList(),
    val assignedSiteIds: List<String> = emptyList(),
    val isRefreshingSites: Boolean = false,
    val sitesError: String? = null,
    val selectedSite: Site? = null,
    val customSiteName: String = "",
    val eventDate: String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()),
    val isDateEditorOpen: Boolean = false,
    val wzRef: String = "",
    val vendorHint: String = "",
    val customVendor: String = "",
    val paragonCategory: ParagonCategory = ParagonCategory.MATERIAL,
    val rawText: String = "",
    val driverNoteComment: String = "",
    val isRepairExpense: Boolean = false,
    val selectedEquipment: EquipmentItem? = null,
    val ksefItems: List<KsefManualItem> = emptyList(),
    val teleprompterCardIndex: Int = 0,
    val pages: List<PhotoPage> = emptyList(),
    val audioFilePath: String? = null,
    val audioDurationSec: Int = 0,
    val isRecordingAudio: Boolean = false,
    val isProcessingImage: Boolean = false,
    val isPreviewLoading: Boolean = false,
    val extractedDocs: List<ExtractedDocDraft> = emptyList(),
    val vendorWarnings: List<VendorCheckWarning> = emptyList(),
    val receiptDraft: ReceiptPreviewDraft? = null,
    val previewNotice: String? = null,
    val isSubmitting: Boolean = false,
    val submitSuccessMessage: String? = null,
    val errorMessage: String? = null,
    val blurryRejectEventId: Long = 0L,
    val blurryRejectMessage: String? = null,
    val equipmentQuery: String = "",
    val equipmentCatalog: List<EquipmentItem> = emptyList(),
    val myToday: List<DriverSubmission> = emptyList(),
    val recoveryItems: List<RecoveryQueueItem> = emptyList(),
    val listsLoading: Boolean = false,
    val showHistorySheet: Boolean = false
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

    val trackLabel: String
        get() = when {
            selectedMode == MeldunekMode.KSEF_VOICE -> "Faktura KSeF"
            selectedTrack == MeldunekTrack.WZ -> "WZ"
            selectedTrack == MeldunekTrack.INVOICE -> "Zakup bez WZ"
            else -> "Paragon"
        }

    fun stepProgress(): Pair<Int, Int> = when (wizardStep) {
        MeldunekWizardStep.START_MODES, MeldunekWizardStep.DONE -> 0 to 0
        MeldunekWizardStep.INVOICE_CHOICE -> 1 to 4
        MeldunekWizardStep.SITE_PICKER -> when (selectedTrack) {
            MeldunekTrack.WZ -> 1 to 3
            MeldunekTrack.INVOICE -> 2 to 4
            MeldunekTrack.PARAGON -> 1 to 4
        }
        MeldunekWizardStep.PHOTO_CAPTURE -> when (selectedTrack) {
            MeldunekTrack.WZ -> 2 to 3
            MeldunekTrack.INVOICE -> 3 to 4
            MeldunekTrack.PARAGON -> 2 to 4
        }
        MeldunekWizardStep.DOC_PREVIEW -> when (selectedTrack) {
            MeldunekTrack.WZ -> 3 to 3
            else -> 4 to 4
        }
        MeldunekWizardStep.KSEF_MODE_SELECT -> 3 to 5
        MeldunekWizardStep.KSEF_TELEPROMPTER -> 4 to 5
        MeldunekWizardStep.KSEF_MANUAL_VENDOR -> 3 to 5
        MeldunekWizardStep.KSEF_MANUAL_ITEMS -> 4 to 5
        MeldunekWizardStep.KSEF_REVIEW -> 5 to 5
        MeldunekWizardStep.PARAGON_PREVIEW -> 3 to 4
        MeldunekWizardStep.PARAGON_CATEGORY -> 4 to 4
    }
}

class MeldunekViewModel(private val container: AppContainer) : ViewModel() {

    private val repo = container.repository
    private val audioRecorder = AudioRecorderHelper(container.appContext)
    private val _uiState = MutableStateFlow(MeldunekUiState())
    val uiState: StateFlow<MeldunekUiState> = _uiState.asStateFlow()

    init {
        refreshSites(forceRefresh = true)
        refreshMyToday()
        refreshRecoveryQueue()
    }

    fun onUserAuthenticated(assignedSiteIds: List<String>) {
        _uiState.value = _uiState.value.copy(assignedSiteIds = assignedSiteIds)
        refreshSites(forceRefresh = true)
    }

    fun refreshSites(forceRefresh: Boolean = true) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isRefreshingSites = true, sitesError = null)
            try {
                val sites = repo.loadSites(forceRefresh = forceRefresh)
                val assignedIds = _uiState.value.assignedSiteIds.ifEmpty {
                    try {
                        container.firebaseGateway.loadCurrentUserProfile()?.assignedSites.orEmpty()
                    } catch (_: Exception) {
                        emptyList()
                    }
                }
                _uiState.value = _uiState.value.copy(
                    sites = sites,
                    assignedSiteIds = assignedIds,
                    isRefreshingSites = false,
                    sitesError = if (sites.isEmpty()) {
                        "Nie udało się pobrać budów. Sprawdź połączenie i kliknij „Pobierz aktualne budowy”."
                    } else null
                )
            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(
                    isRefreshingSites = false,
                    sitesError = "Błąd pobierania budów: ${e.localizedMessage ?: "brak połączenia"}"
                )
            }
        }
    }

    private fun pushStep(next: MeldunekWizardStep, stateTransform: (MeldunekUiState) -> MeldunekUiState = { it }) {
        val cur = _uiState.value
        val updated = stateTransform(cur)
        _uiState.value = updated.copy(
            wizardStep = next,
            stepHistory = cur.stepHistory + cur.wizardStep,
            errorMessage = null
        )
    }

    fun navigateBack(): Boolean {
        val cur = _uiState.value
        if (cur.wizardStep == MeldunekWizardStep.START_MODES) return false
        if (cur.wizardStep == MeldunekWizardStep.DONE) {
            resetToStart()
            return true
        }
        val prev = cur.stepHistory.lastOrNull() ?: MeldunekWizardStep.START_MODES
        val remaining = if (cur.stepHistory.isNotEmpty()) cur.stepHistory.dropLast(1) else emptyList()
        _uiState.value = cur.copy(
            wizardStep = prev,
            stepHistory = remaining,
            errorMessage = null
        )
        return true
    }

    fun resetToStart() {
        val cur = _uiState.value
        _uiState.value = MeldunekUiState(
            sites = cur.sites,
            assignedSiteIds = cur.assignedSiteIds,
            myToday = cur.myToday,
            recoveryItems = cur.recoveryItems,
            equipmentCatalog = cur.equipmentCatalog
        )
        if (cur.sites.isEmpty()) {
            refreshSites(forceRefresh = true)
        }
        refreshMyToday()
        refreshRecoveryQueue()
    }

    // ── Start track selections (matching StartModesStep.tsx) ──────────────────
    fun startWzTrack() {
        pushStep(MeldunekWizardStep.SITE_PICKER) {
            it.copy(
                selectedTrack = MeldunekTrack.WZ,
                selectedMode = MeldunekMode.WZ_PHOTO,
                pages = emptyList(),
                extractedDocs = emptyList(),
                vendorWarnings = emptyList(),
                receiptDraft = null,
                previewNotice = null,
                submitSuccessMessage = null
            )
        }
    }

    fun startInvoiceTrack() {
        pushStep(MeldunekWizardStep.INVOICE_CHOICE) {
            it.copy(
                selectedTrack = MeldunekTrack.INVOICE,
                selectedMode = MeldunekMode.INVOICE_PHOTO,
                pages = emptyList(),
                extractedDocs = emptyList(),
                vendorWarnings = emptyList(),
                receiptDraft = null,
                previewNotice = null,
                submitSuccessMessage = null
            )
        }
    }

    fun startParagonTrack() {
        pushStep(MeldunekWizardStep.SITE_PICKER) {
            it.copy(
                selectedTrack = MeldunekTrack.PARAGON,
                selectedMode = MeldunekMode.PARAGON_PHOTO,
                pages = emptyList(),
                extractedDocs = emptyList(),
                vendorWarnings = emptyList(),
                receiptDraft = null,
                previewNotice = null,
                submitSuccessMessage = null
            )
        }
    }

    // ── Invoice choice (matching ChoiceSteps.tsx) ─────────────────────────────
    fun choosePaperInvoice() {
        pushStep(MeldunekWizardStep.SITE_PICKER) {
            it.copy(selectedMode = MeldunekMode.INVOICE_PHOTO)
        }
    }

    fun chooseKsefNoPaper() {
        if (_uiState.value.equipmentCatalog.isEmpty()) {
            searchEquipment("")
        }
        pushStep(MeldunekWizardStep.SITE_PICKER) {
            it.copy(selectedMode = MeldunekMode.KSEF_VOICE)
        }
    }

    // ── Site selection (tapping a site advances immediately like PWA) ─────────
    fun selectSiteAndAdvance(site: Site) {
        val nextStep = when (_uiState.value.selectedMode) {
            MeldunekMode.KSEF_VOICE -> MeldunekWizardStep.KSEF_MODE_SELECT
            else -> MeldunekWizardStep.PHOTO_CAPTURE
        }
        pushStep(nextStep) {
            it.copy(selectedSite = site, customSiteName = "")
        }
    }

    fun selectUnassignedFuelAndAdvance() {
        val fuelSite = Site(id = "UNASSIGNED_FUEL", name = "Paliwo (pojazd)")
        pushStep(MeldunekWizardStep.PHOTO_CAPTURE) {
            it.copy(
                selectedSite = fuelSite,
                customSiteName = "",
                paragonCategory = ParagonCategory.PALIWO
            )
        }
    }

    fun jumpToSitePicker() {
        pushStep(MeldunekWizardStep.SITE_PICKER)
    }

    fun updateCustomSite(name: String) {
        _uiState.value = _uiState.value.copy(customSiteName = name)
    }

    fun confirmCustomSiteAndAdvance() {
        val site = _uiState.value.effectiveSite ?: run {
            _uiState.value = _uiState.value.copy(errorMessage = "Wybierz budowę lub wpisz jej nazwę.")
            return
        }
        selectSiteAndAdvance(site)
    }

    // ── Date editor in top bar ────────────────────────────────────────────────
    fun toggleDateEditor() {
        _uiState.value = _uiState.value.copy(isDateEditorOpen = !_uiState.value.isDateEditorOpen)
    }

    fun updateEventDate(date: String) {
        _uiState.value = _uiState.value.copy(eventDate = date, isDateEditorOpen = false)
    }

    // ── KSeF sub-wizard (matching KsefNoPaperStep.tsx) ────────────────────────
    fun openKsefTeleprompter() {
        pushStep(MeldunekWizardStep.KSEF_TELEPROMPTER) {
            it.copy(teleprompterCardIndex = 0)
        }
    }

    fun setTeleprompterCard(index: Int) {
        _uiState.value = _uiState.value.copy(teleprompterCardIndex = index.coerceIn(0, 2))
    }

    fun openKsefManualVendor() {
        pushStep(MeldunekWizardStep.KSEF_MANUAL_VENDOR)
    }

    fun openKsefManualItems() {
        if (_uiState.value.effectiveVendor.isBlank()) {
            _uiState.value = _uiState.value.copy(errorMessage = "Wybierz lub wpisz sklep / hurtownię.")
            return
        }
        pushStep(MeldunekWizardStep.KSEF_MANUAL_ITEMS)
    }

    fun openKsefReview() {
        pushStep(MeldunekWizardStep.KSEF_REVIEW)
    }

    fun addKsefManualItem(name: String, qty: String, unit: String) {
        val cleanName = name.trim()
        if (cleanName.isBlank()) return
        val item = KsefManualItem(
            name = cleanName,
            quantity = qty.trim().ifBlank { "1" },
            unit = unit.trim().ifBlank { "szt." }
        )
        _uiState.value = _uiState.value.copy(
            ksefItems = _uiState.value.ksefItems + item,
            errorMessage = null
        )
    }

    fun removeKsefManualItem(index: Int) {
        val list = _uiState.value.ksefItems.toMutableList()
        if (index in list.indices) {
            list.removeAt(index)
            _uiState.value = _uiState.value.copy(ksefItems = list)
        }
    }

    // ── Common fields ─────────────────────────────────────────────────────────
    fun selectVendor(vendor: String) {
        _uiState.value = _uiState.value.copy(vendorHint = vendor, customVendor = "")
    }

    fun updateCustomVendor(vendor: String) {
        _uiState.value = _uiState.value.copy(customVendor = vendor)
    }

    fun updateWzRef(ref: String) {
        _uiState.value = _uiState.value.copy(wzRef = ref)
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
    }

    fun searchEquipment(query: String) {
        _uiState.value = _uiState.value.copy(equipmentQuery = query)
        viewModelScope.launch {
            val items = repo.loadEquipmentCatalog(query.ifBlank { null })
            _uiState.value = _uiState.value.copy(equipmentCatalog = items)
        }
    }

    fun selectParagonCategory(category: ParagonCategory) {
        _uiState.value = _uiState.value.copy(
            paragonCategory = category,
            receiptDraft = (_uiState.value.receiptDraft ?: ReceiptPreviewDraft(
                vendor = _uiState.value.effectiveVendor,
                eventDate = _uiState.value.eventDate
            )).copy(category = category.code)
        )
    }

    fun openParagonCategoryStep() {
        pushStep(MeldunekWizardStep.PARAGON_CATEGORY)
    }

    fun openParagonManualPreview() {
        pushStep(MeldunekWizardStep.PARAGON_PREVIEW) {
            it.copy(
                selectedMode = if (it.pages.isEmpty()) MeldunekMode.PARAGON_VOICE else MeldunekMode.PARAGON_PHOTO,
                receiptDraft = it.receiptDraft ?: ReceiptPreviewDraft(
                    vendor = it.effectiveVendor,
                    category = it.paragonCategory.code,
                    eventDate = it.eventDate
                )
            )
        }
    }

    fun skipAiPreviewToDocSummary() {
        if (_uiState.value.pages.any { it.isBlurry }) {
            _uiState.value = _uiState.value.copy(
                errorMessage = "Wykryto rozmazany skan — usuń go i zrób wyraźne zdjęcie."
            )
            return
        }
        if (_uiState.value.selectedTrack == MeldunekTrack.PARAGON) {
            openParagonManualPreview()
        } else {
            pushStep(MeldunekWizardStep.DOC_PREVIEW) {
                it.copy(previewNotice = "Tryb bez podglądu AI — dokument zostanie odczytany po wysłaniu do Fintable.")
            }
        }
    }

    fun setHistorySheetOpen(open: Boolean) {
        _uiState.value = _uiState.value.copy(showHistorySheet = open)
        if (open) {
            refreshMyToday()
            refreshRecoveryQueue()
        }
    }

    fun clearError() {
        _uiState.value = _uiState.value.copy(errorMessage = null)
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

    // ── Audio & Photos ────────────────────────────────────────────────────────
    fun startAudioRecording() {
        val res = audioRecorder.startRecording()
        res.fold(
            onSuccess = {
                _uiState.value = _uiState.value.copy(isRecordingAudio = true, errorMessage = null)
            },
            onFailure = { e ->
                _uiState.value = _uiState.value.copy(errorMessage = e.localizedMessage ?: "Błąd mikrofonu.")
            }
        )
    }

    fun stopAudioRecording(advanceToKsefReview: Boolean = false) {
        val (file, sec) = audioRecorder.stopRecording()
        _uiState.value = _uiState.value.copy(
            isRecordingAudio = false,
            audioFilePath = file?.absolutePath,
            audioDurationSec = sec
        )
        if (advanceToKsefReview && file != null) {
            pushStep(MeldunekWizardStep.KSEF_REVIEW)
        }
    }

    fun consumeBlurryRejectEvent() {
        _uiState.value = _uiState.value.copy(
            blurryRejectEventId = 0L,
            blurryRejectMessage = null
        )
    }

    fun onScannedPagesCaptured(
        context: Context,
        scannedFiles: List<File>,
        cameraConfig: ServerCameraConfig
    ) {
        if (scannedFiles.isEmpty()) return
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isProcessingImage = true, errorMessage = null)
            try {
                val preset = _uiState.value.compressionPreset
                val uid = container.firebaseGateway.currentUserUid()
                val startIndex = _uiState.value.pages.size + 1
                var rejectedBlurryCount = 0
                var lastBlurReason: String? = null

                val acceptedPages = withContext(Dispatchers.IO) {
                    val result = mutableListOf<PhotoPage>()
                    var nextPageIndex = startIndex
                    for (file in scannedFiles) {
                        try {
                            val page = ImageProcessor.processScannedDocumentFile(
                                context = context,
                                scannedFile = file,
                                preset = preset,
                                pageIndex = nextPageIndex,
                                cameraConfig = cameraConfig,
                                userId = uid,
                                rejectBlurry = true
                            )
                            // Remove temp cache file after permanent HD copy is safely written
                            if (file.absolutePath != page.hdOriginalPath) {
                                file.delete()
                            }
                            result.add(page)
                            nextPageIndex++
                        } catch (blur: BlurryScanException) {
                            // Hard Auto-Reject: delete blurry scan immediately so it can never be sent
                            file.delete()
                            rejectedBlurryCount++
                            lastBlurReason = blur.message
                        }
                    }
                    result
                }

                if (rejectedBlurryCount > 0) {
                    val msg = if (rejectedBlurryCount == 1 && acceptedPages.isEmpty()) {
                        lastBlurReason ?: "Skan odrzucony — zdjęcie jest rozmazane. Zrób ostre zdjęcie ponownie."
                    } else if (acceptedPages.isEmpty()) {
                        "Odrzucono $rejectedBlurryCount rozmazane skany. Zrób wyraźne zdjęcia ponownie."
                    } else {
                        "Dodano ${acceptedPages.size} wyraźne str., ale odrzucono $rejectedBlurryCount rozmazaną — zeskanuj ją ponownie."
                    }
                    _uiState.value = _uiState.value.copy(
                        pages = _uiState.value.pages + acceptedPages,
                        isProcessingImage = false,
                        errorMessage = msg,
                        blurryRejectMessage = msg,
                        blurryRejectEventId = System.currentTimeMillis()
                    )
                } else {
                    _uiState.value = _uiState.value.copy(
                        pages = _uiState.value.pages + acceptedPages,
                        isProcessingImage = false
                    )
                }
            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(
                    isProcessingImage = false,
                    errorMessage = e.localizedMessage ?: "Błąd przetwarzania zeskanowanego dokumentu."
                )
            }
        }
    }

    fun onPhotoCapturedWithQuad(
        context: Context,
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
                val uid = container.firebaseGateway.currentUserUid()
                val page = withContext(Dispatchers.IO) {
                    ImageProcessor.processFileWithQuad(
                        context = context,
                        hdOriginalFile = hdFile,
                        preset = preset,
                        pageIndex = nextIndex,
                        quad = quad,
                        flatten = flatten,
                        enhancePaper = enhancePaper,
                        cameraConfig = cameraConfig,
                        userId = uid,
                        rejectBlurry = true
                    )
                }
                _uiState.value = _uiState.value.copy(
                    pages = _uiState.value.pages + page,
                    isProcessingImage = false
                )
            } catch (blur: BlurryScanException) {
                withContext(Dispatchers.IO) { hdFile.delete() }
                val msg = blur.message ?: "Zdjęcie jest rozmazane — odrzucono. Zrób wyraźne zdjęcie."
                _uiState.value = _uiState.value.copy(
                    isProcessingImage = false,
                    errorMessage = msg,
                    blurryRejectMessage = msg,
                    blurryRejectEventId = System.currentTimeMillis()
                )
            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(
                    isProcessingImage = false,
                    errorMessage = e.localizedMessage ?: "Błąd przetwarzania zdjęcia."
                )
            }
        }
    }

    fun removePhotoPage(pageIndex: Int) {
        val target = _uiState.value.pages.find { it.pageIndex == pageIndex }
        target?.let {
            File(it.compressedPath).delete()
            File(it.hdOriginalPath).delete()
        }
        val remaining = _uiState.value.pages.filterNot { it.pageIndex == pageIndex }
            .mapIndexed { idx, p -> p.copy(pageIndex = idx + 1) }
        _uiState.value = _uiState.value.copy(pages = remaining)
    }

    // ── Fintable AI & Receipt AI Preview ──────────────────────────────────────
    fun runAiPreview() {
        val state = _uiState.value
        val site = state.effectiveSite ?: run {
            _uiState.value = state.copy(errorMessage = "Wybierz budowę.")
            return
        }
        if (state.pages.isEmpty()) return
        if (state.pages.any { it.isBlurry }) {
            _uiState.value = state.copy(
                errorMessage = "Wykryto rozmazany skan — usuń go i zrób wyraźne zdjęcie."
            )
            return
        }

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
                        val matchedCat = ParagonCategory.entries.find {
                            it.code.equals(draft.category, ignoreCase = true)
                        } ?: state.paragonCategory
                        pushStep(MeldunekWizardStep.PARAGON_PREVIEW) {
                            it.copy(
                                isPreviewLoading = false,
                                receiptDraft = draft,
                                paragonCategory = matchedCat,
                                previewNotice = "Odczytano paragon — sprawdź kwotę i opis."
                            )
                        }
                    },
                    onFailure = {
                        pushStep(MeldunekWizardStep.PARAGON_PREVIEW) {
                            it.copy(
                                isPreviewLoading = false,
                                receiptDraft = ReceiptPreviewDraft(
                                    vendor = state.effectiveVendor,
                                    category = state.paragonCategory.code,
                                    eventDate = state.eventDate
                                ),
                                previewNotice = "Brak podglądu AI (offline lub błąd sieci). Możesz wpisać kwotę ręcznie lub wysłać do kolejki."
                            )
                        }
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
                    onSuccess = { outcome ->
                        val drafts = outcome.drafts
                        val warnings = outcome.warnings
                        val first = drafts.firstOrNull()
                        if (outcome.deferredToBiuroSchema) {
                            val msg = if (outcome.autoSigned) {
                                "🟢 Nowy wzór — wysłano do Biura (podpisany automatycznie przez Kierownika Budowy). Biuro zbuduje schemat i potwierdzi kwoty."
                            } else {
                                val mgr = outcome.assignedManagerName?.takeIf { it.isNotBlank() }
                                if (mgr != null) {
                                    "🟡 Nowy wzór — wysłano do Biura oraz do podpisu Kierownika ($mgr)."
                                } else {
                                    "🟡 Nowy wzór — wysłano do Biura oraz do podpisu Kierownika Budowy."
                                }
                            }
                            pushStep(MeldunekWizardStep.DONE) {
                                it.copy(
                                    isPreviewLoading = false,
                                    extractedDocs = drafts,
                                    vendorWarnings = warnings,
                                    wzRef = it.wzRef.ifBlank { first?.docNumber.orEmpty() },
                                    submitSuccessMessage = msg
                                )
                            }
                            refreshMyToday()
                        } else {
                            pushStep(MeldunekWizardStep.DOC_PREVIEW) {
                                it.copy(
                                    isPreviewLoading = false,
                                    extractedDocs = drafts,
                                    vendorWarnings = warnings,
                                    wzRef = it.wzRef.ifBlank { first?.docNumber.orEmpty() },
                                    previewNotice = if (drafts.size > 1) {
                                        "Fintable AI wykrył ${drafts.size} dokumenty — zweryfikuj kwoty przed wysyłką."
                                    } else {
                                        "Odczytano przez Flash (znany schemat) — potwierdź kwoty i wyślij."
                                    }
                                )
                            }
                        }
                    },
                    onFailure = {
                        pushStep(MeldunekWizardStep.DOC_PREVIEW) {
                            it.copy(
                                isPreviewLoading = false,
                                previewNotice = "Brak podglądu AI (tryb offline lub serwer niedostępny). Zdjęcia trafią do kolejki Fintable i zostaną odczytane po synchronizacji."
                            )
                        }
                    }
                )
            }
        }
    }

    // ── Final submission ──────────────────────────────────────────────────────
    fun submitMeldunek() {
        val state = _uiState.value
        val site = state.effectiveSite ?: run {
            _uiState.value = state.copy(errorMessage = "Wybierz budowę przed wysyłką.")
            return
        }
        if (state.pages.any { it.isBlurry }) {
            _uiState.value = state.copy(
                errorMessage = "Nie można wysłać rozmazanego skanu — zrób wyraźne zdjęcie."
            )
            return
        }
        viewModelScope.launch {
            _uiState.value = state.copy(isSubmitting = true, errorMessage = null)
            try {
                val preParsedJson = when {
                    state.extractedDocs.isNotEmpty() -> repo.serializeDraftsToJson(
                        drafts = state.extractedDocs,
                        site = site,
                        driverSubmissionMode = state.driverSubmissionMode
                    )
                    state.receiptDraft != null -> repo.serializeReceiptDraftToJson(state.receiptDraft)
                    else -> ""
                }

                val ksefItemsSummary = state.ksefItems.joinToString(", ") { item ->
                    "${item.name} (${item.quantity} ${item.unit})"
                }
                val combinedRawText = listOfNotNull(
                    state.rawText.takeIf { it.isNotBlank() },
                    ksefItemsSummary.takeIf { it.isNotBlank() }
                ).joinToString("\n")

                val firstDoc = state.extractedDocs.firstOrNull()
                val effectiveWzRef = state.wzRef.ifBlank { firstDoc?.docNumber.orEmpty() }
                val effectiveVendor = state.effectiveVendor.ifBlank {
                    firstDoc?.vendorName ?: state.receiptDraft?.vendor.orEmpty()
                }
                val effectiveDate = firstDoc?.eventDate?.takeIf { it.isNotBlank() }
                    ?: state.receiptDraft?.eventDate?.takeIf { it.isNotBlank() }
                    ?: state.eventDate

                repo.queueMeldunekSubmission(
                    mode = state.selectedMode,
                    site = site,
                    eventDate = effectiveDate,
                    wzRef = effectiveWzRef,
                    vendorHint = effectiveVendor,
                    paragonCategory = state.receiptDraft?.category ?: state.paragonCategory.code,
                    rawText = combinedRawText,
                    pages = state.pages,
                    audioFilePath = state.audioFilePath,
                    driverSubmissionMode = state.driverSubmissionMode,
                    driverNoteComment = state.driverNoteComment,
                    preParsedPayloadsJson = preParsedJson,
                    isRepairExpense = state.isRepairExpense,
                    equipmentId = state.selectedEquipment?.id.orEmpty(),
                    equipmentName = state.selectedEquipment?.name.orEmpty(),
                    receiptAmount = state.receiptDraft?.amount.orEmpty(),
                    receiptDescription = state.receiptDraft?.description.orEmpty()
                )

                val summaryMsg = when (state.selectedMode) {
                    MeldunekMode.WZ_PHOTO -> "WZ wysłane do Fintable AI (${site.name}) + oryginał HD w kolejce."
                    MeldunekMode.INVOICE_PHOTO -> "Faktura bez WZ wysłana do Fintable AI (${site.name}) + oryginał HD w kolejce."
                    MeldunekMode.KSEF_VOICE -> "Zgłoszenie KSeF zapisane dla Biura (${site.name} • ${effectiveVendor.ifBlank { "dostawca" }})."
                    else -> "Paragon wysłany (${site.name} • ${state.paragonCategory.label})."
                }

                _uiState.value = state.copy(
                    isSubmitting = false,
                    wizardStep = MeldunekWizardStep.DONE,
                    stepHistory = emptyList(),
                    submitSuccessMessage = summaryMsg
                )
                refreshMyToday()
            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(
                    isSubmitting = false,
                    errorMessage = e.localizedMessage ?: "Błąd zapisu meldunku."
                )
            }
        }
    }

    // ── Today's submissions & Recovery queue ──────────────────────────────────
    fun refreshMyToday() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(listsLoading = true)
            val res = repo.fetchMyToday(days = 30)
            res.fold(
                onSuccess = { list ->
                    _uiState.value = _uiState.value.copy(listsLoading = false, myToday = list)
                },
                onFailure = {
                    _uiState.value = _uiState.value.copy(listsLoading = false)
                }
            )
        }
    }

    fun updateSubmissionNote(id: String, vendor: String, note: String) {
        viewModelScope.launch {
            val res = repo.updateDriverNote(id, vendor.ifBlank { null }, note.ifBlank { null })
            if (res.isSuccess) refreshMyToday()
            else _uiState.value = _uiState.value.copy(errorMessage = res.exceptionOrNull()?.localizedMessage)
        }
    }

    fun deleteSubmissionNote(id: String) {
        viewModelScope.launch {
            val res = repo.deleteDriverNote(id)
            if (res.isSuccess) refreshMyToday()
            else _uiState.value = _uiState.value.copy(errorMessage = res.exceptionOrNull()?.localizedMessage)
        }
    }

    fun refreshRecoveryQueue() {
        viewModelScope.launch {
            val res = repo.fetchRecoveryQueue()
            if (res.isSuccess) {
                _uiState.value = _uiState.value.copy(recoveryItems = res.getOrDefault(emptyList()))
            }
        }
    }

    fun resolveRecoveryItem(id: String, correctionNote: String) {
        if (correctionNote.isBlank()) return
        viewModelScope.launch {
            val res = repo.submitRecoveryCorrection(id, correctionNote)
            if (res.isSuccess) {
                refreshRecoveryQueue()
                refreshMyToday()
            } else {
                _uiState.value = _uiState.value.copy(errorMessage = res.exceptionOrNull()?.localizedMessage)
            }
        }
    }

    override fun onCleared() {
        super.onCleared()
        audioRecorder.stopAndDiscard()
    }

    class Factory(private val container: AppContainer) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return MeldunekViewModel(container) as T
        }
    }
}
