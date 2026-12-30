package pl.pesam.plac

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.ui.unit.dp
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import pl.pesam.plac.data.sync.PesamFirebaseMessagingService
import pl.pesam.plac.domain.PlacRoute
import pl.pesam.plac.ui.components.PlacVoiceHubSheet
import pl.pesam.plac.ui.components.SettingsDialog
import pl.pesam.plac.ui.components.SyncQueueSheet
import pl.pesam.plac.ui.screens.HubScreen
import pl.pesam.plac.ui.screens.InwentaryzacjaScreen
import pl.pesam.plac.ui.screens.LoginScreen
import pl.pesam.plac.ui.screens.MeldunekScreen
import pl.pesam.plac.ui.screens.MessengerScreen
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

data class MessengerPushTarget(
    val openMessenger: Boolean = false,
    val documentId: String? = null,
    val threadId: String? = null,
    val nonce: Long = 0L
)

class MainActivity : ComponentActivity() {
    private var openSyncQueueState by mutableStateOf(false)
    private var pushTargetState by mutableStateOf(MessengerPushTarget())

    private fun handleIntentExtras(intent: Intent?) {
        if (intent == null) return
        if (intent.getBooleanExtra(PesamFirebaseMessagingService.EXTRA_OPEN_SYNC_QUEUE, false)) {
            openSyncQueueState = true
        }
        if (intent.getBooleanExtra(PesamFirebaseMessagingService.EXTRA_OPEN_MESSENGER, false)) {
            pushTargetState = MessengerPushTarget(
                openMessenger = true,
                documentId = intent.getStringExtra(PesamFirebaseMessagingService.EXTRA_DOCUMENT_ID)
                    ?.takeIf { it.isNotBlank() },
                threadId = intent.getStringExtra(PesamFirebaseMessagingService.EXTRA_THREAD_ID)
                    ?.takeIf { it.isNotBlank() },
                nonce = System.currentTimeMillis()
            )
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as PesamApplication).container
        handleIntentExtras(intent)
        setContent {
            PesamPlacTheme {
                PesamPlacRoot(
                    container = container,
                    initialOpenSyncQueue = openSyncQueueState,
                    pushTarget = pushTargetState,
                    onConsumePushTarget = {
                        pushTargetState = MessengerPushTarget()
                    }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntentExtras(intent)
    }
}

@Composable
private fun PesamPlacRoot(
    container: AppContainer,
    initialOpenSyncQueue: Boolean = false,
    pushTarget: MessengerPushTarget = MessengerPushTarget(),
    onConsumePushTarget: () -> Unit = {}
) {
    val context = LocalContext.current
    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { /* wynik nie blokuje działania aplikacji */ }

    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }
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
    val availableUpdate by mainVm.availableUpdate.collectAsState()
    val isDownloadingUpdate by mainVm.isDownloadingUpdate.collectAsState()
    val updateError by mainVm.updateError.collectAsState()

    var showVoiceHub by remember { mutableStateOf(false) }
    var showSyncQueue by remember { mutableStateOf(initialOpenSyncQueue) }
    var showSettings by remember { mutableStateOf(false) }
    var messengerUnreadCount by remember { mutableStateOf(0) }

    LaunchedEffect(authState.user?.uid) {
        val currentUser = authState.user
        if (currentUser != null) {
            meldunekVm.onUserAuthenticated(currentUser.assignedSites)
            container.repository.syncFcmToken()
            try {
                val res = container.apiService.getMessengerMessages()
                val total = res.body()?.contacts?.sumOf { it.unreadCount } ?: 0
                messengerUnreadCount = total
            } catch (_: Exception) {
                // fail-soft
            }
        }
    }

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

    LaunchedEffect(pushTarget.nonce) {
        if (pushTarget.openMessenger) {
            navController.navigate(PlacRoute.MESSENGER.route) {
                launchSingleTop = true
            }
        }
    }

    NavHost(
        navController = navController,
        startDestination = PlacRoute.HUB.route
    ) {
        composable(PlacRoute.HUB.route) {
            HubScreen(
                user = user,
                isOnline = isOnline,
                pendingSyncCount = pendingCount,
                messengerUnreadCount = messengerUnreadCount,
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

        composable(PlacRoute.MESSENGER.route) {
            MessengerScreen(
                apiService = container.apiService,
                serverUrl = serverUrl,
                isOnline = isOnline,
                initialDocumentId = pushTarget.documentId,
                initialThreadId = pushTarget.threadId,
                onConsumeInitialTarget = onConsumePushTarget,
                onUnreadChanged = { count -> messengerUnreadCount = count },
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
            onClearCache = {
                mainVm.clearCache()
                meldunekVm.refreshSites(forceRefresh = true)
            },
            onDismiss = { showSettings = false }
        )
    }

    val pendingUpdate = availableUpdate
    if (pendingUpdate != null) {
        AlertDialog(
            onDismissRequest = { if (!isDownloadingUpdate) mainVm.dismissUpdate() },
            title = {
                Text("Nowa wersja PESAM PLAC v${pendingUpdate.versionName}")
            },
            text = {
                Column {
                    Text(
                        if (pendingUpdate.releaseNotes.isNotBlank()) {
                            pendingUpdate.releaseNotes
                        } else {
                            "Dostępna jest nowa wersja aplikacji PESAM PLAC (kod ${pendingUpdate.versionCode})."
                        }
                    )
                    if (isDownloadingUpdate) {
                        Spacer(modifier = Modifier.height(12.dp))
                        Text("⏳ Pobieranie pliku APK...")
                    }
                    if (!updateError.isNullOrBlank()) {
                        Spacer(modifier = Modifier.height(8.dp))
                        Text("❌ $updateError")
                    }
                }
            },
            confirmButton = {
                Button(
                    enabled = !isDownloadingUpdate,
                    onClick = { mainVm.downloadAndInstallUpdate() }
                ) {
                    Text(if (isDownloadingUpdate) "Pobieranie..." else "Pobierz i zainstaluj")
                }
            },
            dismissButton = {
                TextButton(
                    enabled = !isDownloadingUpdate,
                    onClick = { mainVm.dismissUpdate() }
                ) {
                    Text("Później")
                }
            }
        )
    }
}
