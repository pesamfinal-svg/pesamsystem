package com.example.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.example.AppContainer
import com.example.data.remote.ZwrotDraftDto
import com.example.domain.ChatMessage
import com.example.domain.InventoryHistoryEntry
import com.example.domain.InventoryItem
import com.example.domain.OrderItem
import com.example.domain.ProtocolRecord
import com.example.domain.Site
import com.example.domain.TarnowRecord
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

data class ModulesUiState(
    val isLoading: Boolean = false,
    val message: String? = null,
    val error: String? = null,
    // Zamówienia Dzisiejsze + Wczorajsze + Historia
    val orders: List<OrderItem> = emptyList(),
    val yesterdayOrders: List<OrderItem> = emptyList(),
    val orderHistory: List<OrderItem> = emptyList(),
    // Sites shared across Protokół / Resztki
    val sites: List<Site> = emptyList(),
    // Protokół
    val protocols: List<ProtocolRecord> = emptyList(),
    val protocolSite: Site? = null,
    val protocolDirection: String = "ZWROT",
    val protocolNotes: String = "",
    val protocolAudioPath: String? = null,
    val protocolAudioDuration: Int = 0,
    // Zwrot Bez Protokołu (AI Voice)
    val zwrotMessages: List<ChatMessage> = listOf(
        ChatMessage(
            id = "welcome",
            isUser = false,
            text = "Cześć! Opisz zwrot bez protokołu — podaj budowę, kto przywiózł materiał i czy deski są pospinane."
        )
    ),
    val zwrotSite: String = "",
    val zwrotDriver: String = "",
    val zwrotBoardsStrapped: Boolean? = null,
    val zwrotViolation: Boolean = false,
    val zwrotBusy: Boolean = false,
    val zwrotDraft: ZwrotDraftDto = ZwrotDraftDto(),
    // Resztki i Inwentaryzacja
    val inventory: List<InventoryItem> = emptyList(),
    val selectedHistoryItem: InventoryItem? = null,
    val itemHistory: List<InventoryHistoryEntry> = emptyList(),
    val aiIdentifiedName: String = "",
    val aiIdentifiedCategory: String = "",
    val residualPhotoPath: String? = null,
    val residualCategories: List<String> = emptyList(),
    val warehouseLocations: List<String> = emptyList(),
    // Archiwum Tarnów
    val tarnowRecords: List<TarnowRecord> = emptyList(),
    val tarnowBusy: Boolean = false,
    val tarnowUploadProgress: Int = 0,
    val tarnowSummary: String? = null,
    val generatedDocxFile: File? = null
)

class ModulesViewModel(private val container: AppContainer) : ViewModel() {

    private val repo = container.repository
    val voiceAssistant = container.voiceAssistant

    private val _uiState = MutableStateFlow(ModulesUiState())
    val uiState: StateFlow<ModulesUiState> = _uiState.asStateFlow()

    fun clearNotices() {
        _uiState.value = _uiState.value.copy(message = null, error = null)
    }

    // --- Zamówienia Dzisiejsze + Wczorajsze + Historia ---
    fun loadOrders() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            val all = repo.loadAllOrders()
            val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)
            val today = fmt.format(Date())
            val yesterday = fmt.format(Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, -1) }.time)
            val todayOrders = all.filter { it.date == today }
            val yesterdayList = all.filter { it.date == yesterday }
            _uiState.value = _uiState.value.copy(
                orders = todayOrders,
                yesterdayOrders = yesterdayList,
                orderHistory = all,
                isLoading = false
            )
        }
    }

    // --- Protokół ---
    fun loadProtocolsAndSites() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val sites = repo.loadSites()
            val protocols = repo.loadProtocols()
            _uiState.value = _uiState.value.copy(
                sites = sites,
                protocolSite = _uiState.value.protocolSite ?: sites.firstOrNull(),
                protocols = protocols,
                isLoading = false
            )
        }
    }

    fun setProtocolSite(site: Site) {
        _uiState.value = _uiState.value.copy(protocolSite = site)
    }

    fun setProtocolDirection(direction: String) {
        _uiState.value = _uiState.value.copy(protocolDirection = direction)
    }

    fun setProtocolNotes(notes: String) {
        _uiState.value = _uiState.value.copy(protocolNotes = notes)
    }

    fun onProtocolAudioRecorded(path: String, durationSec: Int) {
        _uiState.value = _uiState.value.copy(protocolAudioPath = path, protocolAudioDuration = durationSec)
    }

    fun saveProtocolDraft(manualSiteName: String) {
        val state = _uiState.value
        val site = state.protocolSite ?: manualSiteName.trim().takeIf { it.isNotEmpty() }?.let {
            Site("manual-${it.lowercase()}", it)
        }
        if (site == null) {
            _uiState.value = state.copy(error = "Wybierz lub wpisz budowę.")
            return
        }
        viewModelScope.launch {
            _uiState.value = state.copy(isLoading = true, error = null)
            if (state.protocolAudioPath != null) {
                repo.queueProtocolRecording(
                    siteId = site.id,
                    siteName = site.name,
                    audioFilePath = state.protocolAudioPath,
                    durationSec = state.protocolAudioDuration
                )
            }
            val savedRemote = repo.saveProtocolDraft(site, state.protocolNotes, state.protocolDirection)
            _uiState.value = _uiState.value.copy(
                isLoading = false,
                protocolNotes = "",
                protocolAudioPath = null,
                protocolAudioDuration = 0,
                message = if (savedRemote) {
                    "Szkic protokołu zapisany w Firestore (driver_drafts)."
                } else {
                    "Nagranie audio dodano do kolejki offline_recordings."
                }
            )
        }
    }

    // --- Zgłoś Zwrot Bez Protokołu ---
    fun sendZwrotMessage(text: String) {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return
        val userMsg = ChatMessage(UUID.randomUUID().toString(), true, trimmed)
        val updatedHistory = _uiState.value.zwrotMessages + userMsg
        val currentDraft = _uiState.value.zwrotDraft
        _uiState.value = _uiState.value.copy(zwrotMessages = updatedHistory, zwrotBusy = true, error = null)

        viewModelScope.launch {
            val apiHistory = updatedHistory.map {
                mapOf("role" to if (it.isUser) "user" else "assistant", "content" to it.text)
            }
            val result = repo.sendZwrotChat(trimmed, apiHistory, currentDraft)
            result.fold(
                onSuccess = { res ->
                    val aiMsg = ChatMessage(UUID.randomUUID().toString(), false, res.speechReply)
                    val nextDraft = res.draft ?: currentDraft
                    val hasViolation = nextDraft.items.any { item ->
                        item["rulesCompliant"] == false || item["isSecured"] == false || item["isSuspectedTransfer"] == true
                    }
                    val allSecured = if (nextDraft.items.isEmpty()) null else nextDraft.items.all { it["isSecured"] != false }
                    _uiState.value = _uiState.value.copy(
                        zwrotMessages = updatedHistory + aiMsg,
                        zwrotDraft = nextDraft,
                        zwrotSite = nextDraft.siteName.ifBlank { _uiState.value.zwrotSite },
                        zwrotDriver = nextDraft.driver.ifBlank { _uiState.value.zwrotDriver },
                        zwrotBoardsStrapped = allSecured ?: _uiState.value.zwrotBoardsStrapped,
                        zwrotViolation = hasViolation || _uiState.value.zwrotViolation,
                        zwrotBusy = false
                    )
                    if (res.speechReply.isNotBlank()) voiceAssistant.speak(res.speechReply)
                },
                onFailure = { err ->
                    _uiState.value = _uiState.value.copy(
                        zwrotBusy = false,
                        error = "Brak połączenia z /api/plac/zwrot-bez-protokolu/chat (${err.localizedMessage})"
                    )
                }
            )
        }
    }

    fun triggerZwrotAlertEmail() {
        val s = _uiState.value
        val transcript = s.zwrotMessages.joinToString("\n") {
            if (it.isUser) "Magazynier: ${it.text}" else "AI: ${it.text}"
        }
        viewModelScope.launch {
            _uiState.value = s.copy(zwrotBusy = true, error = null)
            val draft = s.zwrotDraft.copy(
                siteName = s.zwrotDraft.siteName.ifBlank { s.zwrotSite },
                driver = s.zwrotDraft.driver.ifBlank { s.zwrotDriver }
            )
            val res = repo.saveZwrotProtocolAndSendAlert(draft, transcript)
            res.fold(
                onSuccess = { msg -> _uiState.value = _uiState.value.copy(zwrotBusy = false, message = msg) },
                onFailure = { err -> _uiState.value = _uiState.value.copy(zwrotBusy = false, error = err.localizedMessage) }
            )
        }
    }

    // --- Resztki i Inwentaryzacja ---
    fun loadInventory() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val items = repo.loadInventory()
            val categories = repo.loadResidualCategories()
            val locations = repo.loadWarehouseLocations()
            _uiState.value = _uiState.value.copy(
                inventory = items,
                residualCategories = categories,
                warehouseLocations = locations,
                isLoading = false
            )
        }
    }

    fun onResidualPhotoCaptured(path: String) {
        _uiState.value = _uiState.value.copy(residualPhotoPath = path)
    }

    fun identifyResidualMaterial() {
        val path = _uiState.value.residualPhotoPath ?: return
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            val res = repo.identifyMaterialFromPhoto(File(path))
            res.fold(
                onSuccess = { (name, category) ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        aiIdentifiedName = name,
                        aiIdentifiedCategory = category,
                        message = "Rozpoznano materiał: $name ($category)"
                    )
                },
                onFailure = { err ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = "Nie udało się rozpoznać materiału online (${err.localizedMessage})."
                    )
                }
            )
        }
    }

    fun saveNewResidual(name: String, category: String, location: String, quantity: Double) {
        val photo = _uiState.value.residualPhotoPath
        if (name.isBlank()) {
            _uiState.value = _uiState.value.copy(error = "Podaj nazwę resztki / odpadu.")
            return
        }
        viewModelScope.launch {
            val nowUtc = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }.format(Date())
            val data = mapOf<String, Any>(
                "name" to name.trim(),
                "availableQuantity" to quantity,
                "totalQuantity" to quantity,
                "unit" to "szt.",
                "currentLocation" to location.ifBlank { "Plac Zewnętrzny" },
                "category" to category.ifBlank { "Pozostałości budowlane" },
                "subcategory" to "",
                "additionalInfo" to "",
                "imageUrl" to "",
                "inventoryNumber" to "RESZTKI",
                "isResidual" to true,
                "type" to "BULK",
                "subType" to "MANUAL",
                "status" to "DOSTĘPNY",
                "allocations" to emptyMap<String, Any>(),
                "createdAt" to nowUtc
            )
            val remoteId = if (!photo.isNullOrBlank()) {
                repo.queueResidualPhoto(
                    itemId = UUID.randomUUID().toString(),
                    isNewItem = true,
                    newItemData = data,
                    photoFilePath = photo
                )
                null
            } else {
                repo.saveResidualItemDirect(data)
            }
            val localItem = InventoryItem(
                id = remoteId ?: UUID.randomUUID().toString(),
                name = name.trim(),
                category = category.ifBlank { "Pozostałości budowlane" },
                location = location.ifBlank { "Plac Zewnętrzny" },
                status = "DOSTĘPNY",
                quantity = quantity,
                isResidual = true
            )
            _uiState.value = _uiState.value.copy(
                inventory = listOf(localItem) + _uiState.value.inventory,
                residualPhotoPath = null,
                aiIdentifiedName = "",
                aiIdentifiedCategory = "",
                message = when {
                    photo != null -> "Resztka zapisana — zdjęcie dodane do kolejki pending_plac_photos."
                    remoteId != null -> "Dodano resztkę do Firestore (inventory)."
                    else -> "Dodano resztkę lokalnie (offline)."
                }
            )
        }
    }

    fun openItemHistory(item: InventoryItem) {
        _uiState.value = _uiState.value.copy(selectedHistoryItem = item, itemHistory = emptyList())
        viewModelScope.launch {
            val history = repo.loadInventoryHistory(item.id)
            _uiState.value = _uiState.value.copy(itemHistory = history)
        }
    }

    fun closeItemHistory() {
        _uiState.value = _uiState.value.copy(selectedHistoryItem = null, itemHistory = emptyList())
    }

    fun updateInventoryStatus(item: InventoryItem, newStatus: String, needsService: Boolean, newQty: Double) {
        viewModelScope.launch {
            val note = "Status: $newStatus, serwis: ${if (needsService) "TAK" else "NIE"}, ilość: $newQty ${item.unit}"
            try {
                repo.updateInventoryItem(
                    itemId = item.id,
                    updates = mapOf(
                        "status" to newStatus,
                        "needsService" to needsService,
                        "quantity" to newQty
                    ),
                    note = note
                )
                _uiState.value = _uiState.value.copy(
                    inventory = _uiState.value.inventory.map {
                        if (it.id == item.id) it.copy(status = newStatus, needsService = needsService, quantity = newQty) else it
                    },
                    message = "Zaktualizowano pozycję: ${item.name}"
                )
            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(error = e.localizedMessage ?: "Błąd aktualizacji w Firestore.")
            }
        }
    }

    // --- Archiwum Tarnów ---
    fun loadTarnowArchive() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val list = repo.loadTarnowArchive()
            _uiState.value = _uiState.value.copy(tarnowRecords = list, isLoading = false)
        }
    }

    fun uploadTarnowVideo(pracownikLabel: String, videoFile: File, onDone: () -> Unit = {}) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(tarnowBusy = true, tarnowUploadProgress = 0, error = null)
            val res = repo.uploadTarnowVideo(pracownikLabel, videoFile) { pct ->
                _uiState.value = _uiState.value.copy(tarnowUploadProgress = pct)
            }
            res.fold(
                onSuccess = {
                    val refreshed = repo.loadTarnowArchive()
                    _uiState.value = _uiState.value.copy(
                        tarnowBusy = false,
                        tarnowUploadProgress = 100,
                        tarnowRecords = refreshed,
                        message = "Teczka wysłana! W biurze w zakładce Archiwum Tarnów -> Do przetworzenia pojawiło się nagranie."
                    )
                    onDone()
                },
                onFailure = { err ->
                    _uiState.value = _uiState.value.copy(
                        tarnowBusy = false,
                        tarnowUploadProgress = 0,
                        error = "Błąd wysyłania nagrania: ${err.localizedMessage}"
                    )
                }
            )
        }
    }

    fun analyzeTarnowVideo(record: TarnowRecord) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(tarnowBusy = true, error = null)
            val res = repo.analyzeTarnowVideo(record)
            res.fold(
                onSuccess = { summary ->
                    val refreshed = repo.loadTarnowArchive()
                    _uiState.value = _uiState.value.copy(
                        tarnowBusy = false,
                        tarnowRecords = refreshed,
                        tarnowSummary = summary,
                        message = "Analiza wideo zakończona."
                    )
                },
                onFailure = { err ->
                    _uiState.value = _uiState.value.copy(
                        tarnowBusy = false,
                        error = "Błąd analizy wideo: ${err.localizedMessage}"
                    )
                }
            )
        }
    }

    fun generateTarnowDocx(record: TarnowRecord) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(tarnowBusy = true, error = null)
            val res = repo.generateTarnowDocx(record)
            res.fold(
                onSuccess = { file ->
                    _uiState.value = _uiState.value.copy(
                        tarnowBusy = false,
                        generatedDocxFile = file,
                        message = "Wygenerowano plik Word: ${file.name}"
                    )
                },
                onFailure = { err ->
                    _uiState.value = _uiState.value.copy(tarnowBusy = false, error = err.localizedMessage)
                }
            )
        }
    }

    fun clearGeneratedDocx() {
        _uiState.value = _uiState.value.copy(generatedDocxFile = null)
    }

    class Factory(private val container: AppContainer) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return ModulesViewModel(container) as T
        }
    }
}
