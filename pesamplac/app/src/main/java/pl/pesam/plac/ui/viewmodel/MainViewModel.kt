package pl.pesam.plac.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import pl.pesam.plac.AppContainer
import pl.pesam.plac.data.local.AppPreferences
import pl.pesam.plac.data.local.OfflineRecordingEntity
import pl.pesam.plac.data.local.PendingHdUploadEntity
import pl.pesam.plac.data.local.PendingMeldunekEntity
import pl.pesam.plac.data.local.PendingPlacPhotoEntity
import pl.pesam.plac.data.media.VoiceAssistantManager
import pl.pesam.plac.data.remote.AppUpdateChecker
import pl.pesam.plac.data.remote.AvailableAppUpdate
import pl.pesam.plac.domain.PlacRoute
import pl.pesam.plac.domain.PlacServerConfig
import pl.pesam.plac.domain.UserProfile
import pl.pesam.plac.domain.VoiceReplyState

data class AuthUiState(
    val isLoading: Boolean = true,
    val user: UserProfile? = null,
    val error: String? = null
)

class MainViewModel(private val container: AppContainer) : ViewModel() {

    private val repo = container.repository
    private val firebase = container.firebaseGateway
    private val prefs = container.preferences
    private val voiceManager = VoiceAssistantManager(container.appContext)

    private val _authState = MutableStateFlow(AuthUiState())
    val authState: StateFlow<AuthUiState> = _authState.asStateFlow()

    val isOnline: StateFlow<Boolean> = container.connectivityMonitor.isOnline

    val serverUrl: StateFlow<String> = prefs.serverUrlFlow.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5000),
        AppPreferences.DEFAULT_BACKEND_URL
    )

    val lastEmail: StateFlow<String> = prefs.lastEmailFlow.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5000),
        ""
    )

    val autoEnhanceDoc: StateFlow<Boolean> = prefs.autoEnhanceDocFlow.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5000),
        true
    )

    val serverConfig: StateFlow<PlacServerConfig> = repo.serverConfigFlow.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5000),
        PlacServerConfig()
    )

    val totalPendingCount: StateFlow<Int> = repo.totalPendingCountFlow.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5000),
        0
    )

    val pendingMeldunki: StateFlow<List<PendingMeldunekEntity>> = repo.pendingMeldunkiFlow.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5000),
        emptyList()
    )

    val pendingHdUploads: StateFlow<List<PendingHdUploadEntity>> = repo.pendingHdUploadsFlow.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5000),
        emptyList()
    )

    val pendingPlacPhotos: StateFlow<List<PendingPlacPhotoEntity>> = repo.pendingPlacPhotosFlow.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5000),
        emptyList()
    )

    val offlineRecordings: StateFlow<List<OfflineRecordingEntity>> = repo.offlineRecordingsFlow.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5000),
        emptyList()
    )

    private val _voiceListening = MutableStateFlow(false)
    val voiceListening: StateFlow<Boolean> = _voiceListening.asStateFlow()

    private val _voiceThinking = MutableStateFlow(false)
    val voiceThinking: StateFlow<Boolean> = _voiceThinking.asStateFlow()

    private val _voiceReply = MutableStateFlow<VoiceReplyState?>(null)
    val voiceReply: StateFlow<VoiceReplyState?> = _voiceReply.asStateFlow()

    private val _voiceError = MutableStateFlow<String?>(null)
    val voiceError: StateFlow<String?> = _voiceError.asStateFlow()

    private val _toastMessage = MutableStateFlow<String?>(null)
    val toastMessage: StateFlow<String?> = _toastMessage.asStateFlow()

    private val _availableUpdate = MutableStateFlow<AvailableAppUpdate?>(null)
    val availableUpdate: StateFlow<AvailableAppUpdate?> = _availableUpdate.asStateFlow()

    private val _isDownloadingUpdate = MutableStateFlow(false)
    val isDownloadingUpdate: StateFlow<Boolean> = _isDownloadingUpdate.asStateFlow()

    private val _updateError = MutableStateFlow<String?>(null)
    val updateError: StateFlow<String?> = _updateError.asStateFlow()

    init {
        restoreSession()
        refreshConfig()
        checkForAppUpdate()
    }

    fun checkForAppUpdate() {
        viewModelScope.launch {
            val baseUrl = prefs.serverUrlFlow.first()
            val update = AppUpdateChecker.checkForUpdate(baseUrl)
            if (update != null) {
                _availableUpdate.value = update
            }
        }
    }

    fun downloadAndInstallUpdate() {
        val update = _availableUpdate.value ?: return
        if (_isDownloadingUpdate.value) return
        viewModelScope.launch {
            _isDownloadingUpdate.value = true
            _updateError.value = null
            val res = AppUpdateChecker.downloadAndLaunchInstaller(container.appContext, update)
            _isDownloadingUpdate.value = false
            res.fold(
                onSuccess = {
                    _availableUpdate.value = null
                },
                onFailure = { e ->
                    _updateError.value = e.localizedMessage ?: "Nie udało się pobrać aktualizacji."
                }
            )
        }
    }

    fun dismissUpdate() {
        _availableUpdate.value = null
        _updateError.value = null
    }

    private fun restoreSession() {
        viewModelScope.launch {
            val profile = firebase.loadCurrentUserProfile()
            _authState.value = AuthUiState(isLoading = false, user = profile, error = null)
        }
    }

    fun signIn(email: String, password: String) {
        if (email.isBlank() || password.isBlank()) {
            _authState.value = _authState.value.copy(error = "Podaj adres e-mail i hasło.")
            return
        }
        viewModelScope.launch {
            _authState.value = _authState.value.copy(isLoading = true, error = null)
            val result = firebase.signInWithEmailPassword(email, password)
            result.fold(
                onSuccess = { profile ->
                    prefs.setLastEmail(email)
                    _authState.value = AuthUiState(isLoading = false, user = profile, error = null)
                    refreshConfig()
                },
                onFailure = { err ->
                    _authState.value = AuthUiState(
                        isLoading = false,
                        user = null,
                        error = err.localizedMessage ?: "Błąd logowania. Sprawdź e-mail i hasło."
                    )
                }
            )
        }
    }

    fun signOut() {
        viewModelScope.launch {
            repo.signOutAndClearLocalState()
            _authState.value = AuthUiState(isLoading = false, user = null, error = null)
        }
    }

    fun refreshConfig() {
        viewModelScope.launch {
            repo.refreshServerConfig()
        }
    }

    fun saveServerUrl(url: String) {
        viewModelScope.launch {
            val ok = prefs.setServerUrl(url)
            _toastMessage.value = if (ok) "Zapisano adres serwera." else "Nieprawidłowy adres URL."
        }
    }

    fun setAutoEnhanceDoc(enabled: Boolean) {
        viewModelScope.launch {
            prefs.setAutoEnhanceDoc(enabled)
        }
    }

    fun clearCache() {
        viewModelScope.launch {
            repo.clearOfflineCache()
            val refreshed = try {
                repo.loadSites(forceRefresh = true)
            } catch (_: Exception) {
                emptyList()
            }
            _toastMessage.value = if (refreshed.isNotEmpty()) {
                "Wyczyszczono pamięć podręczną i pobrano ${refreshed.size} budów."
            } else {
                "Wyczyszczono pamięć podręczną."
            }
        }
    }

    fun triggerManualSync() {
        repo.triggerManualSync()
        _toastMessage.value = "Uruchomiono synchronizację w tle."
    }

    fun clearToast() {
        _toastMessage.value = null
    }

    fun startVoiceHubListening(currentRoute: String) {
        _voiceError.value = null
        voiceManager.startListening(
            onResult = { spoken -> sendVoiceQuery(spoken, currentRoute) },
            onError = { err -> _voiceError.value = err },
            onListeningChanged = { active -> _voiceListening.value = active }
        )
    }

    fun stopVoiceHubListening() {
        voiceManager.stopListening()
        _voiceListening.value = false
    }

    fun sendVoiceQuery(text: String, currentRoute: String) {
        if (text.isBlank()) return
        viewModelScope.launch {
            _voiceThinking.value = true
            _voiceError.value = null
            val res = repo.sendVoiceOrchestrator(text.trim(), currentRoute)
            res.fold(
                onSuccess = { reply ->
                    _voiceThinking.value = false
                    _voiceReply.value = reply
                    if (reply.speechReply.isNotBlank()) {
                        voiceManager.speak(reply.speechReply)
                    }
                },
                onFailure = { err ->
                    _voiceThinking.value = false
                    _voiceError.value = err.localizedMessage ?: "Błąd połączenia z asystentem AI."
                }
            )
        }
    }

    fun mapNavigateToRoute(rawPath: String?): PlacRoute? {
        if (rawPath.isNullOrBlank()) return null
        val norm = rawPath.trim().lowercase()
        return PlacRoute.entries.find { norm.contains(it.route) }
    }

    override fun onCleared() {
        super.onCleared()
        voiceManager.release()
    }

    class Factory(private val container: AppContainer) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return MainViewModel(container) as T
        }
    }
}
