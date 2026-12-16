package pl.pesam.plac

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import pl.pesam.plac.domain.PlacRoute
import pl.pesam.plac.ui.components.PlacVoiceHubSheet
import pl.pesam.plac.ui.components.SettingsDialog
import pl.pesam.plac.ui.components.SyncQueueSheet
import pl.pesam.plac.ui.screens.HubScreen
import pl.pesam.plac.ui.screens.InwentaryzacjaScreen
import pl.pesam.plac.ui.screens.LoginScreen
import pl.pesam.plac.ui.screens.MeldunekScreen
import pl.pesam.plac.ui.screens.ProtokolScreen
import pl.pesam.plac.ui.screens.ResztkiScreen
import pl.pesam.plac.ui.screens.TarnowScreen
import pl.pesam.plac.ui.screens.ZamowieniaScreen
import pl.pesam.plac.ui.screens.ZwrotBezProtokoluScreen
import pl.pesam.plac.ui.theme.AccentMeldunek
import pl.pesam.plac.ui.theme.PesamPlacTheme
import pl.pesam.plac.ui.viewmodel.MainViewModel
import pl.pesam.plac.ui.viewmodel.MeldunekViewModel
import pl.pesam.plac.ui.viewmodel.ModulesViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as PesamApplication).container
        setContent {
            PesamPlacTheme {
                PesamPlacRoot(container = container)
            }
        }
    }
}

@Composable
private fun PesamPlacRoot(container: AppContainer) {
    val mainVm: MainViewModel = viewModel(factory = MainViewModel.Factory(container))
    val meldunekVm: MeldunekViewModel = viewModel(factory = MeldunekViewModel.Factory(container))
    val modulesVm: ModulesViewModel = viewModel(factory = ModulesViewModel.Factory(container))

    val authState by mainVm.authState.collectAsState()
    val isOnline by mainVm.isOnline.collectAsState()
    val lastEmail by mainVm.lastEmail.collectAsState()
    val serverUrl by mainVm.serverUrl.collectAsState()
    val autoEnhanceDoc by mainVm.autoEnhanceDoc.collectAsState()
    val serverConfig by mainVm.serverConfig.collectAsState()
    val pendingCount by mainVm.totalPendingCount.collectAsState()
    val pendingMeldunki by mainVm.pendingMeldunki.collectAsState()
    val pendingHdUploads by mainVm.pendingHdUploads.collectAsState()
    val pendingPlacPhotos by mainVm.pendingPlacPhotos.collectAsState()
    val offlineRecordings by mainVm.offlineRecordings.collectAsState()
    val toastMessage by mainVm.toastMessage.collectAsState()

    val voiceListening by mainVm.voiceListening.collectAsState()
    val voiceThinking by mainVm.voiceThinking.collectAsState()
    val voiceReply by mainVm.voiceReply.collectAsState()
    val voiceError by mainVm.voiceError.collectAsState()

    var showVoiceHub by remember { mutableStateOf(false) }
    var showSyncQueue by remember { mutableStateOf(false) }
    var showSettings by remember { mutableStateOf(false) }

    if (authState.isLoading && authState.user == null) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator(color = AccentMeldunek)
        }
        return
    }

    val user = authState.user
    if (user == null) {
        LoginScreen(
            lastEmail = lastEmail,
            isLoading = authState.isLoading,
            isOnline = isOnline,
            errorMessage = authState.error,
            onSignIn = { email, pass -> mainVm.signIn(email, pass) }
        )
        return
    }

    val navController = rememberNavController()

    NavHost(
        navController = navController,
        startDestination = PlacRoute.HUB.route
    ) {
        composable(PlacRoute.HUB.route) {
            HubScreen(
                user = user,
                isOnline = isOnline,
                pendingSyncCount = pendingCount,
                serverConfig = serverConfig,
                toastMessage = toastMessage,
                onClearToast = { mainVm.clearToast() },
                onOpenRoute = { route -> navController.navigate(route.route) },
                onOpenVoiceHub = { showVoiceHub = true },
                onOpenSyncQueue = { showSyncQueue = true },
                onOpenSettings = { showSettings = true },
                onSignOut = { mainVm.signOut() }
            )
        }

        composable(PlacRoute.MELDUNEK.route) {
            MeldunekScreen(
                viewModel = meldunekVm,
                isOnline = isOnline,
                serverConfig = serverConfig,
                onBack = { navController.popBackStack() }
            )
        }

        composable(PlacRoute.RESZTKI.route) {
            ResztkiScreen(
                viewModel = modulesVm,
                isOnline = isOnline,
                onBack = { navController.popBackStack() }
            )
        }

        composable(PlacRoute.ZAMOWIENIA.route) {
            ZamowieniaScreen(
                viewModel = modulesVm,
                isOnline = isOnline,
                onBack = { navController.popBackStack() }
            )
        }

        composable(PlacRoute.PROTOKOL.route) {
            ProtokolScreen(
                viewModel = modulesVm,
                isOnline = isOnline,
                onBack = { navController.popBackStack() }
            )
        }

        composable(PlacRoute.ZWROT_BEZ_PROTOKOLU.route) {
            ZwrotBezProtokoluScreen(
                viewModel = modulesVm,
                isOnline = isOnline,
                onBack = { navController.popBackStack() }
            )
        }

        composable(PlacRoute.INWENTARYZACJA.route) {
            InwentaryzacjaScreen(
                viewModel = modulesVm,
                isOnline = isOnline,
                onBack = { navController.popBackStack() }
            )
        }

        composable(PlacRoute.TARNOW.route) {
            TarnowScreen(
                viewModel = modulesVm,
                isOnline = isOnline,
                onBack = { navController.popBackStack() }
            )
        }
    }

    if (showVoiceHub) {
        val currentRoute = navController.currentDestination?.route ?: PlacRoute.HUB.route
        PlacVoiceHubSheet(
            isListening = voiceListening,
            isThinking = voiceThinking,
            replyState = voiceReply,
            errorMessage = voiceError,
            onStartVoice = { mainVm.startVoiceHubListening(currentRoute) },
            onStopVoice = { mainVm.stopVoiceHubListening() },
            onSendText = { txt -> mainVm.sendVoiceQuery(txt, currentRoute) },
            onNavigate = { rawPath ->
                showVoiceHub = false
                mainVm.mapNavigateToRoute(rawPath)?.let { target ->
                    navController.navigate(target.route)
                }
            },
            onDismiss = { showVoiceHub = false }
        )
    }

    if (showSyncQueue) {
        SyncQueueSheet(
            meldunki = pendingMeldunki,
            hdUploads = pendingHdUploads,
            residualPhotos = pendingPlacPhotos,
            recordings = offlineRecordings,
            onSyncNow = { mainVm.triggerManualSync() },
            onDismiss = { showSyncQueue = false }
        )
    }

    if (showSettings) {
        SettingsDialog(
            currentUrl = serverUrl,
            autoEnhanceDocument = autoEnhanceDoc,
            serverConfig = serverConfig,
            onSaveUrl = { mainVm.saveServerUrl(it) },
            onToggleAutoEnhance = { mainVm.setAutoEnhanceDoc(it) },
            onRefreshServerConfig = { mainVm.refreshConfig() },
            onClearCache = { mainVm.clearCache() },
            onDismiss = { showSettings = false }
        )
    }
}
