package com.example.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.example.AppContainer
import com.example.data.local.OfflineRecordingEntity
import com.example.data.local.PendingHdUploadEntity
import com.example.data.local.PendingMeldunekEntity
import com.example.data.local.PendingPlacPhotoEntity
import com.example.domain.PermissionKeys
import com.example.domain.PlacServerConfig
import com.example.domain.Screen
import com.example.domain.UserProfile
import com.example.domain.VoiceReplyState
import com.example.domain.mapNavigateRoute
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class MainUiState(
    val isCheckingSession: Boolean = true,
    val user: UserProfile? = null,
    val currentScreen: Screen = Screen.Login,
    val isFirebaseConfigured: Boolean = false,
    val backendUrl: String = "",
    val lastEmail: String = "",
    val loginLoading: Boolean = false,
    val loginError: String? = null,
    val showSyncSheet: Boolean = false,
    val showVoiceHub: Boolean = false,
    val showSettingsDialog: Boolean = false,
    val voiceBusy: Boolean = false,
    val voiceInputText: String = "",
    val voiceReply: VoiceReplyState? = null,
    val voiceError: String? = null,
    val statusBanner: String? = null,
    val configRefreshing: Boolean = false
)

class MainViewModel(private val container: AppContainer) : ViewModel() {

    private val repo = container.repository
    private val firebase = container.firebaseGateway
    private val prefs = container.preferences
    val voiceAssistant = container.voiceAssistant

    private val _uiState = MutableStateFlow(
        MainUiState(isFirebaseConfigured = firebase.isFirebaseConfigured())
    )
    val uiState: StateFlow<MainUiState> = _uiState.asStateFlow()

    val isOnline: StateFlow<Boolean> = container.connectivityMonitor.isOnline

    val pendingCount: StateFlow<Int> = repo.totalPendingCountFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), 0)

    val pendingMeldunki: StateFlow<List<PendingMeldunekEntity>> = repo.pendingMeldunkiFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val pendingHdUploads: StateFlow<List<PendingHdUploadEntity>> = repo.pendingHdUploadsFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val pendingPlacPhotos: StateFlow<List<PendingPlacPhotoEntity>> = repo.pendingPlacPhotosFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val offlineRecordings: StateFlow<List<OfflineRecordingEntity>> = repo.offlineRecordingsFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val serverConfig: StateFlow<PlacServerConfig> = repo.serverConfigFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), PlacServerConfig())

    init {
        viewModelScope.launch {
            prefs.backendUrlFlow.collect { url ->
                container.updateCachedBackendUrl(url)
                _uiState.value = _uiState.value.copy(backendUrl = url)
            }
        }
        viewModelScope.launch {
            prefs.lastEmailFlow.collect { email ->
                _uiState.value = _uiState.value.copy(lastEmail = email)
            }
        }
        viewModelScope.launch {
            val existing = firebase.loadCurrentUserProfile()
            _uiState.value = if (existing != null) {
                _uiState.value.copy(
                    isCheckingSession = false,
                    user = existing,
                    currentScreen = Screen.Hub,
                    isFirebaseConfigured = firebase.isFirebaseConfigured()
                )
            } else {
                _uiState.value.copy(
                    isCheckingSession = false,
                    isFirebaseConfigured = firebase.isFirebaseConfigured()
                )
            }
            // Pull latest server-driven settings quietly on startup
            repo.refreshServerConfig()
            if (existing != null) {
                repo.loadSites(forceRefresh = true)
                repo.loadResidualCategories(forceRefresh = true)
                repo.loadWarehouseLocations(forceRefresh = true)
            }
        }
    }

    fun signIn(email: String, password: String) {
        if (email.isBlank() || password.isBlank()) {
            _uiState.value = _uiState.value.copy(loginError = "Podaj adres e-mail oraz hasło.")
            return
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(loginLoading = true, loginError = null)
            prefs.setLastEmail(email)
            val result = firebase.signInWithEmailPassword(email, password)
            result.fold(
                onSuccess = { profile ->
                    prefs.setLocalPreview(false)
                    _uiState.value = _uiState.value.copy(
                        loginLoading = false,
                        user = profile,
                        currentScreen = Screen.Hub,
                        loginError = null
                    )
                    repo.triggerManualSync()
                    repo.refreshServerConfig()
                    repo.loadSites(forceRefresh = true)
                    repo.loadResidualCategories(forceRefresh = true)
                    repo.loadWarehouseLocations(forceRefresh = true)
                },
                onFailure = { error ->
                    _uiState.value = _uiState.value.copy(
                        loginLoading = false,
                        loginError = error.localizedMessage ?: "Błąd logowania."
                    )
                }
            )
        }
    }

    /**
     * Explicit offline/local workspace entry when google-services.json is not yet attached.
     * Clearly flagged via UserProfile.isLocalPreview = true so the user always sees it's local mode.
     */
    fun enterLocalPreview() {
        viewModelScope.launch {
            prefs.setLocalPreview(true)
            val localUser = UserProfile(
                uid = "local-device",
                email = "tryb.lokalny@offline",
                displayName = "Tryb lokalny (offline)",
                roleName = "Podgląd terenowy",
                permissions = PermissionKeys.ALL,
                isLocalPreview = true
            )
            _uiState.value = _uiState.value.copy(
                user = localUser,
                currentScreen = Screen.Hub,
                loginError = null
            )
        }
    }

    fun signOut() {
        firebase.signOut()
        viewModelScope.launch { prefs.setLocalPreview(false) }
        _uiState.value = _uiState.value.copy(
            user = null,
            currentScreen = Screen.Login,
            showSettingsDialog = false,
            showSyncSheet = false,
            showVoiceHub = false
        )
    }

    fun navigateTo(screen: Screen) {
        _uiState.value = _uiState.value.copy(currentScreen = screen, showVoiceHub = false)
    }

    fun navigateBackToHub() {
        _uiState.value = _uiState.value.copy(currentScreen = Screen.Hub)
    }

    fun setSyncSheetVisible(visible: Boolean) {
        _uiState.value = _uiState.value.copy(showSyncSheet = visible)
    }

    fun setVoiceHubVisible(visible: Boolean) {
        if (!visible) {
            voiceAssistant.stopListening()
            voiceAssistant.stopSpeaking()
        }
        _uiState.value = _uiState.value.copy(
            showVoiceHub = visible,
            voiceError = if (visible) null else _uiState.value.voiceError
        )
    }

    fun setSettingsVisible(visible: Boolean) {
        _uiState.value = _uiState.value.copy(showSettingsDialog = visible)
    }

    fun updateBackendUrl(newUrl: String) {
        viewModelScope.launch {
            prefs.setBackendUrl(newUrl)
            container.updateCachedBackendUrl(newUrl)
            refreshServerConfig()
            showBanner("Zapisano adres backendu API i odświeżono konfigurację.")
        }
    }

    fun refreshServerConfig() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(configRefreshing = true)
            val res = repo.refreshServerConfig()
            val sites = repo.loadSites(forceRefresh = true)
            val categories = repo.loadResidualCategories(forceRefresh = true)
            val locations = repo.loadWarehouseLocations(forceRefresh = true)
            _uiState.value = _uiState.value.copy(configRefreshing = false)
            val fsSummary = "Firestore: budowy (${sites.size}), kategorie resztek (${categories.size}), lokalizacje (${locations.size})"
            res.fold(
                onSuccess = { cfg ->
                    showBanner("Konfiguracja pobrana (${cfg.source}, v${cfg.version}). $fsSummary.")
                },
                onFailure = {
                    if (sites.isNotEmpty() || categories.isNotEmpty() || locations.isNotEmpty()) {
                        showBanner("Odświeżono z $fsSummary.")
                    } else {
                        showBanner("Używam lokalnej konfiguracji (brak połączenia z serwerem).")
                    }
                }
            )
        }
    }

    fun triggerManualSync() {
        repo.triggerManualSync()
        showBanner("Uruchomiono synchronizację kolejki w tle.")
    }

    fun clearCache() {
        viewModelScope.launch {
            repo.clearOfflineCache()
            showBanner("Wyczyszczono lokalny cache offline.")
        }
    }

    fun clearBanner() {
        _uiState.value = _uiState.value.copy(statusBanner = null)
    }

    private fun showBanner(message: String) {
        _uiState.value = _uiState.value.copy(statusBanner = message)
    }

    fun startVoiceHubListening() {
        voiceAssistant.startListening { finalText ->
            _uiState.value = _uiState.value.copy(voiceInputText = finalText)
            submitVoiceCommand(finalText)
        }
    }

    fun stopVoiceHubListening() {
        voiceAssistant.stopListening()
    }

    fun submitVoiceCommand(text: String) {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return
        val currentRoute = when (_uiState.value.currentScreen) {
            Screen.Meldunek -> "/plac/meldunek"
            Screen.Zamowienia -> "/plac/zamowienia"
            Screen.Protokol -> "/plac/protokol"
            Screen.ZwrotBezProtokolu -> "/plac/zwrot-bez-protokolu"
            Screen.Resztki -> "/plac/resztki"
            Screen.Inwentaryzacja -> "/plac/inwentaryzacja"
            Screen.Tarnow -> "/plac/tarnow"
            else -> "/plac"
        }

        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(voiceBusy = true, voiceError = null, voiceInputText = trimmed)
            val result = repo.sendVoiceOrchestrator(trimmed, currentRoute)
            result.fold(
                onSuccess = { reply ->
                    _uiState.value = _uiState.value.copy(voiceBusy = false, voiceReply = reply)
                    if (reply.speechReply.isNotBlank()) {
                        voiceAssistant.speak(reply.speechReply)
                    }
                    val target = mapNavigateRoute(reply.navigateTo)
                    if (target != null && target != Screen.Login) {
                        navigateTo(target)
                    }
                },
                onFailure = { err ->
                    // Check direct Polish keyword routing so driver can still navigate hands-free when backend is unreachable
                    val localTarget = mapNavigateRoute(trimmed)
                    if (localTarget != null) {
                        val fallbackMsg = "Przechodzę do wybranego modułu."
                        voiceAssistant.speak(fallbackMsg)
                        _uiState.value = _uiState.value.copy(
                            voiceBusy = false,
                            voiceReply = VoiceReplyState(
                                speechReply = fallbackMsg,
                                navigateTo = trimmed
                            ),
                            voiceError = "Backend AI niedostępny — wykonano nawigację lokalną."
                        )
                        navigateTo(localTarget)
                    } else {
                        _uiState.value = _uiState.value.copy(
                            voiceBusy = false,
                            voiceError = err.localizedMessage ?: "Nie udało się połączyć z asystentem AI."
                        )
                    }
                }
            )
        }
    }

    override fun onCleared() {
        super.onCleared()
        voiceAssistant.stopListening()
        voiceAssistant.stopSpeaking()
    }

    class Factory(private val container: AppContainer) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return MainViewModel(container) as T
        }
    }
}
