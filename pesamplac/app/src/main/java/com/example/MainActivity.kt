package com.example

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.domain.Screen
import com.example.ui.components.InlineBanner
import com.example.ui.components.PesamTopBar
import com.example.ui.components.PlacVoiceHubSheet
import com.example.ui.components.SettingsDialog
import com.example.ui.components.SyncQueueSheet
import com.example.ui.screens.HubScreen
import com.example.ui.screens.InwentaryzacjaScreen
import com.example.ui.screens.LoginScreen
import com.example.ui.screens.MeldunekScreen
import com.example.ui.screens.ProtokolScreen
import com.example.ui.screens.ResztkiScreen
import com.example.ui.screens.TarnowScreen
import com.example.ui.screens.ZamowieniaScreen
import com.example.ui.screens.ZwrotBezProtokoluScreen
import com.example.ui.theme.AccentMeldunek
import com.example.ui.theme.PesamTheme
import com.example.ui.theme.Slate950
import com.example.ui.viewmodel.MainViewModel
import com.example.ui.viewmodel.MeldunekViewModel
import com.example.ui.viewmodel.ModulesViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Slate950.toArgb()),
            navigationBarStyle = SystemBarStyle.dark(Slate950.toArgb())
        )
        val container = (application as PesamApplication).container
        setContent {
            PesamTheme {
                PesamAppRoot(container = container)
            }
        }
    }
}

@Composable
private fun PesamAppRoot(container: AppContainer) {
    val context = LocalContext.current
    val mainVm: MainViewModel = viewModel(factory = MainViewModel.Factory(container))
    val meldunekVm: MeldunekViewModel = viewModel(factory = MeldunekViewModel.Factory(container))
    val modulesVm: ModulesViewModel = viewModel(factory = ModulesViewModel.Factory(container))

    val mainState by mainVm.uiState.collectAsStateWithLifecycle()
    val isOnline by mainVm.isOnline.collectAsStateWithLifecycle()
    val pendingCount by mainVm.pendingCount.collectAsStateWithLifecycle()
    val pendingMeldunki by mainVm.pendingMeldunki.collectAsStateWithLifecycle()
    val pendingHd by mainVm.pendingHdUploads.collectAsStateWithLifecycle()
    val pendingPhotos by mainVm.pendingPlacPhotos.collectAsStateWithLifecycle()
    val offlineRecordings by mainVm.offlineRecordings.collectAsStateWithLifecycle()
    val serverConfig by mainVm.serverConfig.collectAsStateWithLifecycle()

    val meldunekState by meldunekVm.uiState.collectAsStateWithLifecycle()
    val modulesState by modulesVm.uiState.collectAsStateWithLifecycle()

    val isListening by mainVm.voiceAssistant.isListening.collectAsStateWithLifecycle()
    val partialVoice by mainVm.voiceAssistant.partialText.collectAsStateWithLifecycle()
    val sttError by mainVm.voiceAssistant.errorMessage.collectAsStateWithLifecycle()

    // Request POST_NOTIFICATIONS on Android 13+ for WorkManager sync notifications
    val notifLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) {}
    LaunchedEffect(mainState.user) {
        if (mainState.user != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    if (mainState.showSettingsDialog) {
        SettingsDialog(
            backendUrl = mainState.backendUrl,
            isFirebaseConfigured = mainState.isFirebaseConfigured,
            serverConfig = serverConfig,
            isRefreshingConfig = mainState.configRefreshing,
            user = mainState.user,
            onSaveBackendUrl = mainVm::updateBackendUrl,
            onRefreshServerConfig = mainVm::refreshServerConfig,
            onTriggerSync = mainVm::triggerManualSync,
            onClearCache = mainVm::clearCache,
            onSignOut = mainVm::signOut,
            onDismiss = { mainVm.setSettingsVisible(false) }
        )
    }

    if (mainState.showSyncSheet) {
        SyncQueueSheet(
            isOnline = isOnline,
            meldunki = pendingMeldunki,
            hdUploads = pendingHd,
            residualPhotos = pendingPhotos,
            recordings = offlineRecordings,
            onTriggerSync = mainVm::triggerManualSync,
            onDismiss = { mainVm.setSyncSheetVisible(false) }
        )
    }

    if (mainState.showVoiceHub) {
        PlacVoiceHubSheet(
            isListening = isListening,
            partialText = partialVoice,
            isBusy = mainState.voiceBusy,
            reply = mainState.voiceReply,
            errorMessage = mainState.voiceError,
            sttError = sttError,
            onStartListening = mainVm::startVoiceHubListening,
            onStopListening = mainVm::stopVoiceHubListening,
            onSubmitCommand = mainVm::submitVoiceCommand,
            onDismiss = { mainVm.setVoiceHubVisible(false) }
        )
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Slate950)
    ) {
        if (mainState.isCheckingSession) {
            CircularProgressIndicator(
                color = AccentMeldunek,
                modifier = Modifier.align(Alignment.Center)
            )
        } else if (mainState.currentScreen == Screen.Login || mainState.user == null) {
            LoginScreen(
                lastEmail = mainState.lastEmail,
                isFirebaseConfigured = mainState.isFirebaseConfigured,
                isLoading = mainState.loginLoading,
                errorMessage = mainState.loginError,
                onSignIn = mainVm::signIn,
                onEnterLocalPreview = mainVm::enterLocalPreview,
                onOpenSettings = { mainVm.setSettingsVisible(true) }
            )
        } else {
            Column(modifier = Modifier.fillMaxSize()) {
                PesamTopBar(
                    isOnline = isOnline,
                    pendingCount = pendingCount,
                    onOpenSyncQueue = { mainVm.setSyncSheetVisible(true) },
                    onOpenSettings = { mainVm.setSettingsVisible(true) }
                )

                mainState.statusBanner?.let { banner ->
                    Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
                        InlineBanner(text = banner, isError = false, onDismiss = mainVm::clearBanner)
                    }
                }

                if (serverConfig.maintenanceMode) {
                    Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
                        InlineBanner(
                            text = serverConfig.maintenanceMessage?.takeIf { it.isNotBlank() }
                                ?: "Tryb serwisowy serwera — zmiany kolejkowane lokalnie offline.",
                            isError = true,
                            onDismiss = {}
                        )
                    }
                }

                AnimatedContent(
                    targetState = mainState.currentScreen,
                    transitionSpec = { fadeIn() togetherWith fadeOut() },
                    label = "screen_transition",
                    modifier = Modifier.weight(1f)
                ) { screen ->
                    when (screen) {
                        Screen.Hub -> HubScreen(
                            user = mainState.user!!,
                            serverConfig = serverConfig,
                            pendingCount = pendingCount,
                            onNavigate = mainVm::navigateTo,
                            onOpenSyncQueue = { mainVm.setSyncSheetVisible(true) },
                            onOpenVoiceHub = { mainVm.setVoiceHubVisible(true) }
                        )
                        Screen.Meldunek -> MeldunekScreen(
                            state = meldunekState,
                            serverConfig = serverConfig,
                            viewModel = meldunekVm,
                            onBackToHub = mainVm::navigateBackToHub
                        )
                        Screen.Zamowienia -> ZamowieniaScreen(
                            state = modulesState,
                            onLoadOrders = modulesVm::loadOrders,
                            onBack = mainVm::navigateBackToHub
                        )
                        Screen.Protokol -> ProtokolScreen(
                            state = modulesState,
                            viewModel = modulesVm,
                            onBack = mainVm::navigateBackToHub
                        )
                        Screen.ZwrotBezProtokolu -> ZwrotBezProtokoluScreen(
                            state = modulesState,
                            viewModel = modulesVm,
                            onBack = mainVm::navigateBackToHub
                        )
                        Screen.Resztki -> ResztkiScreen(
                            state = modulesState,
                            viewModel = modulesVm,
                            onBack = mainVm::navigateBackToHub
                        )
                        Screen.Inwentaryzacja -> InwentaryzacjaScreen(
                            state = modulesState,
                            viewModel = modulesVm,
                            onBack = mainVm::navigateBackToHub
                        )
                        Screen.Tarnow -> TarnowScreen(
                            state = modulesState,
                            viewModel = modulesVm,
                            onBack = mainVm::navigateBackToHub
                        )
                        Screen.Login -> Unit
                    }
                }
            }
        }
    }
}
