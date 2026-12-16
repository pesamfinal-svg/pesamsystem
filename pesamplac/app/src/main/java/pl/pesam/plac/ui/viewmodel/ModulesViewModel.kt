package pl.pesam.plac.ui.viewmodel

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.squareup.moshi.Types
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import pl.pesam.plac.AppContainer
import pl.pesam.plac.data.media.AudioRecorderHelper
import pl.pesam.plac.data.media.ImageProcessor
import pl.pesam.plac.data.media.VoiceAssistantManager
import pl.pesam.plac.data.remote.ZwrotDraftDto
import pl.pesam.plac.domain.InventoryHistoryEntry
import pl.pesam.plac.domain.InventoryItem
import pl.pesam.plac.domain.OrderItem
import pl.pesam.plac.domain.ProtocolRecord
import pl.pesam.plac.domain.Site
import pl.pesam.plac.domain.StorageZone
import pl.pesam.plac.domain.TarnowRecord
import java.io.File

data class ZwrotChatMsg(
    val id: String,
    val isUser: Boolean,
    val text: String
)

data class ModulesUiState(
    val isLoading: Boolean = false,
    val message: String? = null,
    val error: String? = null,

    // Zamówienia
    val orders: List<OrderItem> = emptyList(),
    val checkedOrderLines: Map<String, Set<String>> = emptyMap(),

    // Resztki & Strefy JPP
    val residuals: List<InventoryItem> = emptyList(),
    val residualCategories: List<String> = emptyList(),
    val storageZones: List<StorageZone> = emptyList(),
    val identifiedMaterial: Pair<String, String>? = null,

    // Inwentaryzacja
    val inventory: List<InventoryItem> = emptyList(),
    val selectedItemHistory: List<InventoryHistoryEntry> = emptyList(),

    // Protokół
    val sites: List<Site> = emptyList(),
    val protocols: List<ProtocolRecord> = emptyList(),
    val isRecordingProtocolAudio: Boolean = false,
    val protocolAudioClips: List<Pair<File, Int>> = emptyList(),
    val protocolPhotos: List<File> = emptyList(),

    // Zwrot bez protokołu
    val zwrotMessages: List<ZwrotChatMsg> = listOf(
        ZwrotChatMsg("open", false, "Podaj nazwę budowy, z której przyjechał zwrot.")
    ),
    val zwrotDraft: ZwrotDraftDto = ZwrotDraftDto(),
    val zwrotQuickReplies: List<String> = listOf("Budowa Tuchów", "Budowa Wielicka", "Budowa CZP", "Budowa Tarnów"),
    val zwrotPhotos: List<File> = emptyList(),
    val zwrotListening: Boolean = false,
    val zwrotThinking: Boolean = false,
    val zwrotHandsFree: Boolean = false,
    val zwrotTtsEnabled: Boolean = true,

    // Tarnów
    val tarnowRecords: List<TarnowRecord> = emptyList(),
    val tarnowUploadProgress: Int? = null,
    val generatedDocxFile: File? = null
)

class ModulesViewModel(private val container: AppContainer) : ViewModel() {

    private val repo = container.repository
    private val prefs = container.preferences
    private val moshi = container.moshi
    private val audioRecorder = AudioRecorderHelper(container.appContext)
    private val voiceManager = VoiceAssistantManager(container.appContext)

    private val _uiState = MutableStateFlow(ModulesUiState())
    val uiState: StateFlow<ModulesUiState> = _uiState.asStateFlow()

    init {
        loadCheckedOrderLines()
    }

    fun clearNotices() {
        _uiState.value = _uiState.value.copy(message = null, error = null)
    }

    // ── Zamówienia ────────────────────────────────────────────────────────────
    private fun loadCheckedOrderLines() {
        viewModelScope.launch {
            try {
                val raw = prefs.checkedOrdersJsonFlow.first()
                val type = Types.newParameterizedType(Map::class.java, String::class.java, List::class.java)
                val parsed = moshi.adapter<Map<String, List<String>>>(type).fromJson(raw).orEmpty()
                _uiState.value = _uiState.value.copy(
                    checkedOrderLines = parsed.mapValues { it.value.toSet() }
                )
            } catch (_: Exception) {
            }
        }
    }

    fun toggleOrderLineChecked(orderId: String, lineKey: String) {
        val currentMap = _uiState.value.checkedOrderLines.toMutableMap()
        val currentSet = currentMap[orderId].orEmpty().toMutableSet()
        if (!currentSet.add(lineKey)) currentSet.remove(lineKey)
        currentMap[orderId] = currentSet
        _uiState.value = _uiState.value.copy(checkedOrderLines = currentMap)

        viewModelScope.launch {
            val type = Types.newParameterizedType(Map::class.java, String::class.java, List::class.java)
            val json = moshi.adapter<Map<String, List<String>>>(type)
                .toJson(currentMap.mapValues { it.value.toList() })
            prefs.setCheckedOrdersJson(json)
        }
    }

    fun loadOrders() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val list = repo.loadAllOrders()
            _uiState.value = _uiState.value.copy(isLoading = false, orders = list)
        }
    }

    // ── Resztki & Strefy JPP ──────────────────────────────────────────────────
    fun loadResidualsAndZones() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val inv = repo.loadInventory()
            val cats = repo.loadResidualCategories()
            val zones = repo.loadStorageZones()
            _uiState.value = _uiState.value.copy(
                isLoading = false,
                residuals = inv.filter { it.isResidual || it.category.contains("resztk", ignoreCase = true) },
                residualCategories = cats,
                storageZones = zones
            )
        }
    }

    fun identifyResidualMaterial(context: Context, rawPhoto: File) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            val compressed = withContext(Dispatchers.IO) {
                ImageProcessor.compressResidualPhoto(context, rawPhoto)
            }
            val res = repo.identifyMaterialFromPhoto(compressed)
            res.fold(
                onSuccess = { (name, cat) ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        identifiedMaterial = name to cat,
                        message = "AI rozpoznało: $name ($cat)"
                    )
                },
                onFailure = { e ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = e.localizedMessage ?: "Nie udało się rozpoznać materiału."
                    )
                }
            )
        }
    }

    fun attachResidualPhoto(context: Context, itemId: String, rawPhoto: File) {
        viewModelScope.launch {
            val compressed = withContext(Dispatchers.IO) {
                ImageProcessor.compressResidualPhoto(context, rawPhoto)
            }
            repo.queueResidualPhoto(
                itemId = itemId,
                isNewItem = false,
                newItemData = emptyMap(),
                photoFilePath = compressed.absolutePath
            )
            _uiState.value = _uiState.value.copy(message = "Zdjęcie dodane do kolejki wysyłki.")
        }
    }

    fun createNewResidual(
        context: Context,
        name: String,
        category: String,
        quantity: Double,
        unit: String,
        location: String,
        notes: String,
        rawPhoto: File?
    ) {
        if (name.isBlank()) {
            _uiState.value = _uiState.value.copy(error = "Podaj nazwę resztki.")
            return
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val data = mapOf<String, Any>(
                "name" to name.trim(),
                "category" to category.ifBlank { "inne" },
                "type" to "BULK",
                "availableQuantity" to quantity,
                "totalQuantity" to quantity,
                "unit" to unit.ifBlank { "szt." },
                "currentLocation" to location.ifBlank { "Plac Zewnętrzny" },
                "status" to "sprawne",
                "isResidual" to true,
                "additionalInfo" to notes.trim()
            )
            if (rawPhoto != null && rawPhoto.exists()) {
                val compressed = withContext(Dispatchers.IO) {
                    ImageProcessor.compressResidualPhoto(context, rawPhoto)
                }
                repo.queueResidualPhoto(
                    itemId = "",
                    isNewItem = true,
                    newItemData = data,
                    photoFilePath = compressed.absolutePath
                )
                _uiState.value = _uiState.value.copy(
                    isLoading = false,
                    identifiedMaterial = null,
                    message = "Nowa resztka ze zdjęciem zapisana w kolejce synchronizacji."
                )
            } else {
                val savedId = repo.saveResidualItemDirect(data)
                _uiState.value = _uiState.value.copy(
                    isLoading = false,
                    identifiedMaterial = null,
                    message = if (savedId != null) "Dodano resztkę do magazynu." else "Brak połączenia — spróbuj ponownie.",
                    error = if (savedId == null) "Nie udało się zapisać resztki bez sieci." else null
                )
                if (savedId != null) loadResidualsAndZones()
            }
        }
    }

    // ── Inwentaryzacja ────────────────────────────────────────────────────────
    fun loadInventory() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val list = repo.loadInventory()
            _uiState.value = _uiState.value.copy(isLoading = false, inventory = list)
        }
    }

    fun loadItemHistory(itemId: String) {
        viewModelScope.launch {
            val hist = repo.loadInventoryHistory(itemId)
            _uiState.value = _uiState.value.copy(selectedItemHistory = hist)
        }
    }

    fun submitUniqueServiceEntry(
        itemId: String,
        date: String,
        newStatus: String,
        description: String,
        costPln: String
    ) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            val res = repo.addInventoryServiceEntry(itemId, date, newStatus, description, costPln)
            res.fold(
                onSuccess = {
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        message = "Zapisano wpis serwisowy i zaktualizowano status."
                    )
                    loadInventory()
                },
                onFailure = { e ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = e.localizedMessage ?: "Błąd zapisu wpisu serwisowego."
                    )
                }
            )
        }
    }

    fun submitBulkQuantityAdjustment(
        itemId: String,
        isAbsoluteSet: Boolean,
        isAddition: Boolean,
        qtyValue: Double
    ) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            val res = repo.adjustBulkInventoryQuantity(itemId, isAbsoluteSet, isAddition, qtyValue)
            res.fold(
                onSuccess = { (avail, total) ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        message = "Stan zaktualizowany: $avail / $total"
                    )
                    loadInventory()
                },
                onFailure = { e ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = e.localizedMessage ?: "Błąd korekty stanu."
                    )
                }
            )
        }
    }

    // ── Protokół zwrotu ───────────────────────────────────────────────────────
    fun loadProtocolData() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val sites = repo.loadSites()
            val inv = repo.loadInventory()
            val prot = repo.loadProtocols()
            _uiState.value = _uiState.value.copy(
                isLoading = false,
                sites = sites,
                inventory = inv,
                protocols = prot
            )
        }
    }

    fun addProtocolPhoto(context: Context, rawFile: File) {
        viewModelScope.launch {
            val compressed = withContext(Dispatchers.IO) {
                ImageProcessor.compressResidualPhoto(context, rawFile, maxEdgePx = 1600, quality = 82)
            }
            _uiState.value = _uiState.value.copy(
                protocolPhotos = _uiState.value.protocolPhotos + compressed
            )
        }
    }

    fun removeProtocolPhoto(idx: Int) {
        val list = _uiState.value.protocolPhotos.toMutableList()
        if (idx in list.indices) {
            list[idx].delete()
            list.removeAt(idx)
            _uiState.value = _uiState.value.copy(protocolPhotos = list)
        }
    }

    fun startProtocolAudio() {
        val res = audioRecorder.startRecording()
        if (res.isSuccess) {
            _uiState.value = _uiState.value.copy(isRecordingProtocolAudio = true, error = null)
        } else {
            _uiState.value = _uiState.value.copy(
                error = res.exceptionOrNull()?.localizedMessage ?: "Błąd nagrywania audio."
            )
        }
    }

    fun stopProtocolAudio() {
        val (file, sec) = audioRecorder.stopRecording()
        if (file != null) {
            _uiState.value = _uiState.value.copy(
                isRecordingProtocolAudio = false,
                protocolAudioClips = _uiState.value.protocolAudioClips + (file to sec)
            )
        } else {
            _uiState.value = _uiState.value.copy(isRecordingProtocolAudio = false)
        }
    }

    fun removeProtocolAudioClip(idx: Int) {
        val list = _uiState.value.protocolAudioClips.toMutableList()
        if (idx in list.indices) {
            list[idx].first.delete()
            list.removeAt(idx)
            _uiState.value = _uiState.value.copy(protocolAudioClips = list)
        }
    }

    fun queueAudioOfflineOnly(site: Site) {
        val clips = _uiState.value.protocolAudioClips
        if (clips.isEmpty()) return
        viewModelScope.launch {
            clips.forEach { (file, sec) ->
                repo.queueProtocolRecording(site.id, site.name, file.absolutePath, sec)
            }
            _uiState.value = _uiState.value.copy(
                protocolAudioClips = emptyList(),
                message = "Nagrania (${clips.size}) zapisane w kolejce offline."
            )
        }
    }

    fun submitProtocolDraft(
        site: Site,
        notes: String,
        selectedEquipmentItems: List<Map<String, Any>>
    ) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            val res = repo.saveProtocolDraft(
                site = site,
                notes = notes,
                selectedEquipmentItems = selectedEquipmentItems,
                photoFiles = _uiState.value.protocolPhotos,
                audioFiles = _uiState.value.protocolAudioClips
            )
            res.fold(
                onSuccess = { draftId ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        protocolPhotos = emptyList(),
                        protocolAudioClips = emptyList(),
                        message = "Wysłano szkic protokołu zwrotu (ID: $draftId) do magazynu."
                    )
                    loadProtocolData()
                },
                onFailure = { e ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = e.localizedMessage ?: "Błąd wysyłania protokołu. Możesz zapisać audio offline."
                    )
                }
            )
        }
    }

    // ── Zwrot bez protokołu (Czat Głosowy AI) ─────────────────────────────────
    fun setZwrotHandsFree(enabled: Boolean) {
        _uiState.value = _uiState.value.copy(zwrotHandsFree = enabled)
    }

    fun setZwrotTtsEnabled(enabled: Boolean) {
        _uiState.value = _uiState.value.copy(zwrotTtsEnabled = enabled)
        if (!enabled) voiceManager.stopSpeaking()
    }

    fun addZwrotPhoto(context: Context, rawFile: File) {
        viewModelScope.launch {
            val compressed = withContext(Dispatchers.IO) {
                ImageProcessor.compressResidualPhoto(context, rawFile, maxEdgePx = 1400, quality = 80)
            }
            _uiState.value = _uiState.value.copy(
                zwrotPhotos = _uiState.value.zwrotPhotos + compressed
            )
        }
    }

    fun startZwrotListening() {
        voiceManager.startListening(
            onResult = { spoken -> sendZwrotMessage(spoken) },
            onError = { err -> _uiState.value = _uiState.value.copy(error = err) },
            onListeningChanged = { active -> _uiState.value = _uiState.value.copy(zwrotListening = active) }
        )
    }

    fun stopZwrotListening() {
        voiceManager.stopListening()
        _uiState.value = _uiState.value.copy(zwrotListening = false)
    }

    fun sendZwrotMessage(text: String, bypassCode: String = "") {
        if (text.isBlank()) return
        val currentState = _uiState.value
        val userMsg = ZwrotChatMsg("u_${System.currentTimeMillis()}", true, text.trim())
        val updatedMessages = currentState.zwrotMessages + userMsg
        val draftToSend = if (bypassCode.isNotBlank()) {
            currentState.zwrotDraft.copy(bypassCode = bypassCode.trim())
        } else {
            currentState.zwrotDraft
        }

        _uiState.value = currentState.copy(
            zwrotMessages = updatedMessages,
            zwrotThinking = true,
            error = null
        )

        val historyPayload = updatedMessages.map {
            mapOf("role" to if (it.isUser) "user" else "assistant", "content" to it.text)
        }

        viewModelScope.launch {
            val res = repo.sendZwrotChat(
                message = text.trim(),
                history = historyPayload,
                photosCount = _uiState.value.zwrotPhotos.size,
                currentDraft = draftToSend
            )
            res.fold(
                onSuccess = { resp ->
                    val aiMsg = ZwrotChatMsg("a_${System.currentTimeMillis()}", false, resp.speechReply)
                    _uiState.value = _uiState.value.copy(
                        zwrotThinking = false,
                        zwrotMessages = _uiState.value.zwrotMessages + aiMsg,
                        zwrotDraft = resp.draft ?: _uiState.value.zwrotDraft,
                        zwrotQuickReplies = resp.quickReplies
                    )
                    if (_uiState.value.zwrotTtsEnabled && resp.speechReply.isNotBlank()) {
                        voiceManager.speak(resp.speechReply) {
                            if (_uiState.value.zwrotHandsFree && !_uiState.value.zwrotDraft.isReadyToSave) {
                                startZwrotListening()
                            }
                        }
                    }
                },
                onFailure = { e ->
                    _uiState.value = _uiState.value.copy(
                        zwrotThinking = false,
                        error = e.localizedMessage ?: "Błąd połączenia z asystentem zwrotu."
                    )
                }
            )
        }
    }

    fun finalizeZwrotBezProtokolu(bypassCode: String = "") {
        val state = _uiState.value
        val draft = if (bypassCode.isNotBlank()) {
            state.zwrotDraft.copy(bypassCode = bypassCode.trim())
        } else {
            state.zwrotDraft
        }
        val transcript = state.zwrotMessages.joinToString("\n") {
            "${if (it.isUser) "Magazynier" else "AI"}: ${it.text}"
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            val res = repo.saveZwrotProtocolAndSendAlert(draft, transcript, state.zwrotPhotos)
            res.fold(
                onSuccess = { msg ->
                    _uiState.value = ModulesUiState(
                        sites = state.sites,
                        message = msg
                    )
                },
                onFailure = { e ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = e.localizedMessage ?: "Błąd zapisu zwrotu bez protokołu."
                    )
                }
            )
        }
    }

    // ── Archiwum Tarnów ───────────────────────────────────────────────────────
    fun loadTarnowArchive() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val list = repo.loadTarnowArchive()
            _uiState.value = _uiState.value.copy(isLoading = false, tarnowRecords = list)
        }
    }

    fun uploadTarnowVideo(pracownikLabel: String, videoFile: File) {
        if (pracownikLabel.isBlank()) {
            _uiState.value = _uiState.value.copy(error = "Wpisz imię i nazwisko pracownika z teczki.")
            return
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(tarnowUploadProgress = 0, error = null)
            val res = repo.uploadTarnowVideo(pracownikLabel, videoFile) { pct ->
                _uiState.value = _uiState.value.copy(tarnowUploadProgress = pct)
            }
            res.fold(
                onSuccess = {
                    _uiState.value = _uiState.value.copy(
                        tarnowUploadProgress = null,
                        message = "Wysłano nagranie teczki do archiwum Tarnów."
                    )
                    loadTarnowArchive()
                },
                onFailure = { e ->
                    _uiState.value = _uiState.value.copy(
                        tarnowUploadProgress = null,
                        error = e.localizedMessage ?: "Błąd wysyłania wideo."
                    )
                }
            )
        }
    }

    fun analyzeTarnowRecord(record: TarnowRecord) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            val res = repo.analyzeTarnowVideo(record)
            res.fold(
                onSuccess = { summary ->
                    _uiState.value = _uiState.value.copy(isLoading = false, message = summary)
                    loadTarnowArchive()
                },
                onFailure = { e ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = e.localizedMessage ?: "Błąd analizy AI wideo."
                    )
                }
            )
        }
    }

    fun generateTarnowDocx(record: TarnowRecord) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            val res = repo.generateTarnowDocx(record)
            res.fold(
                onSuccess = { file ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        generatedDocxFile = file,
                        message = "Wygenerowano oświadczenie Word (.docx)."
                    )
                },
                onFailure = { e ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = e.localizedMessage ?: "Błąd generowania DOCX."
                    )
                }
            )
        }
    }

    fun clearGeneratedDocx() {
        _uiState.value = _uiState.value.copy(generatedDocxFile = null)
    }

    override fun onCleared() {
        super.onCleared()
        audioRecorder.stopAndDiscard()
        voiceManager.release()
    }

    class Factory(private val container: AppContainer) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return ModulesViewModel(container) as T
        }
    }
}
