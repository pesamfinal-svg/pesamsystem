package pl.pesam.plac.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.AssignmentReturn
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.Archive
import androidx.compose.material.icons.filled.Assignment
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.CloudQueue
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import pl.pesam.plac.domain.PermissionKeys
import pl.pesam.plac.domain.PlacRoute
import pl.pesam.plac.domain.PlacServerConfig
import pl.pesam.plac.domain.UserProfile
import pl.pesam.plac.ui.components.OnlineStatusPill
import pl.pesam.plac.ui.components.PesamBanner
import pl.pesam.plac.ui.components.PesamCard
import pl.pesam.plac.ui.theme.AccentInwentaryzacja
import pl.pesam.plac.ui.theme.AccentMeldunek
import pl.pesam.plac.ui.theme.AccentProtokol
import pl.pesam.plac.ui.theme.AccentResztki
import pl.pesam.plac.ui.theme.AccentTarnow
import pl.pesam.plac.ui.theme.AccentZamowienia
import pl.pesam.plac.ui.theme.AccentZwrotBez
import pl.pesam.plac.ui.theme.Slate100
import pl.pesam.plac.ui.theme.Slate300
import pl.pesam.plac.ui.theme.Slate400
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate800
import pl.pesam.plac.ui.theme.Slate900
import pl.pesam.plac.ui.theme.Slate950
import pl.pesam.plac.ui.theme.StatusWarning

private data class HubTileDef(
    val permissionKey: String,
    val route: PlacRoute,
    val title: String,
    val description: String,
    val badge: String?,
    val accent: Color,
    val icon: ImageVector
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HubScreen(
    user: UserProfile,
    isOnline: Boolean,
    pendingSyncCount: Int,
    messengerUnreadCount: Int = 0,
    serverConfig: PlacServerConfig,
    toastMessage: String?,
    onClearToast: () -> Unit,
    onOpenRoute: (PlacRoute) -> Unit,
    onOpenVoiceHub: () -> Unit,
    onOpenSyncQueue: () -> Unit,
    onOpenSettings: () -> Unit,
    onSignOut: () -> Unit
) {
    val allTiles = listOf(
        HubTileDef(
            permissionKey = PermissionKeys.MELDUNEK,
            route = PlacRoute.MELDUNEK,
            title = serverConfig.labelFor(PermissionKeys.MELDUNEK, "Meldunek Zakupu (WZ / FV)"),
            description = "Zdjęcie WZ lub faktury dla Fintable AI, KSeF bez papieru i paragony",
            badge = "Fintable AI",
            accent = AccentMeldunek,
            icon = Icons.Default.CameraAlt
        ),
        HubTileDef(
            permissionKey = PermissionKeys.RESZTKI,
            route = PlacRoute.RESZTKI,
            title = serverConfig.labelFor(PermissionKeys.RESZTKI, "Resztki i Odpady"),
            description = "Magazyn końcówek, rozpoznawanie AI ze zdjęcia oraz strefy JPP",
            badge = null,
            accent = AccentResztki,
            icon = Icons.Default.Layers
        ),
        HubTileDef(
            permissionKey = PermissionKeys.ZAMOWIENIA,
            route = PlacRoute.ZAMOWIENIA,
            title = serverConfig.labelFor(PermissionKeys.ZAMOWIENIA, "Zamówienia Dzisiejsze"),
            description = "Zlecenia materiałowe z budów z lokalną checklistą załadunku",
            badge = null,
            accent = AccentZamowienia,
            icon = Icons.Default.LocalShipping
        ),
        HubTileDef(
            permissionKey = PermissionKeys.PROTOKOL,
            route = PlacRoute.PROTOKOL,
            title = serverConfig.labelFor(PermissionKeys.PROTOKOL, "Wypisz Protokół"),
            description = "Zwrot sprzętu z budowy, osprzęt, zdjęcia oraz nagrania głosowe resztek",
            badge = null,
            accent = AccentProtokol,
            icon = Icons.Default.Assignment
        ),
        HubTileDef(
            permissionKey = PermissionKeys.ZWROT_BEZ_PROTOKOLU,
            route = PlacRoute.ZWROT_BEZ_PROTOKOLU,
            title = serverConfig.labelFor(PermissionKeys.ZWROT_BEZ_PROTOKOLU, "Zgłoś Zwrot Bez Protokołu"),
            description = "Czat głosowy AI z magazynierem, kontrola pospinania i alert do biura",
            badge = "AI Głosowe",
            accent = AccentZwrotBez,
            icon = Icons.AutoMirrored.Filled.AssignmentReturn
        ),
        HubTileDef(
            permissionKey = PermissionKeys.INWENTARYZACJA,
            route = PlacRoute.INWENTARYZACJA,
            title = serverConfig.labelFor(PermissionKeys.INWENTARYZACJA, "Inwentaryzacja"),
            description = "Sprzęt UNIQUE (serwis i statusy) oraz korekty ilościowe BULK",
            badge = null,
            accent = AccentInwentaryzacja,
            icon = Icons.Default.Inventory2
        ),
        HubTileDef(
            permissionKey = PermissionKeys.TARNOW,
            route = PlacRoute.TARNOW,
            title = serverConfig.labelFor(PermissionKeys.TARNOW, "Archiwum Tarnów"),
            description = "Nagrywanie wideo teczki pracowniczej, analiza AI i dokument Word (.docx)",
            badge = null,
            accent = AccentTarnow,
            icon = Icons.Default.Archive
        )
    )

    val visibleTiles = allTiles.filter { tile ->
        user.hasPermission(tile.permissionKey) && serverConfig.isModuleEnabledByServer(tile.permissionKey)
    }

    Scaffold(
        containerColor = Slate950,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Slate900),
                title = {
                    Column {
                        Text(
                            text = "PESAM PLAC",
                            style = MaterialTheme.typography.titleLarge,
                            color = AccentResztki
                        )
                        Text(
                            text = "${user.displayName} • ${user.roleName}",
                            style = MaterialTheme.typography.bodySmall,
                            color = Slate400
                        )
                    }
                },
                actions = {
                    OnlineStatusPill(isOnline = isOnline)
                    IconButton(onClick = onOpenSyncQueue) {
                        BadgedBox(
                            badge = {
                                if (pendingSyncCount > 0) {
                                    Badge(containerColor = StatusWarning, contentColor = Slate950) {
                                        Text("$pendingSyncCount")
                                    }
                                }
                            }
                        ) {
                            Icon(Icons.Default.CloudQueue, contentDescription = "Kolejka", tint = Slate100)
                        }
                    }
                    IconButton(onClick = onOpenSettings) {
                        Icon(Icons.Default.Settings, contentDescription = "Ustawienia", tint = Slate100)
                    }
                    IconButton(onClick = onSignOut) {
                        Icon(Icons.AutoMirrored.Filled.ExitToApp, contentDescription = "Wyloguj", tint = Slate300)
                    }
                }
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (!toastMessage.isNullOrBlank()) {
                item {
                    PesamBanner(message = toastMessage, onDismiss = onClearToast)
                }
            }

            if (serverConfig.maintenanceMode && !serverConfig.maintenanceMessage.isNullOrBlank()) {
                item {
                    PesamBanner(message = serverConfig.maintenanceMessage, isError = true)
                }
            } else if (!serverConfig.announcement.isNullOrBlank()) {
                item {
                    PesamBanner(message = serverConfig.announcement)
                }
            }

            // Global A2A Voice Hub Card
            item {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(20.dp))
                        .clickable { onOpenVoiceHub() },
                    shape = RoundedCornerShape(20.dp),
                    color = Slate900,
                    border = BorderStroke(1.5.dp, AccentZwrotBez.copy(alpha = 0.65f))
                ) {
                    Row(
                        modifier = Modifier
                            .background(
                                Brush.horizontalGradient(
                                    listOf(AccentZwrotBez.copy(alpha = 0.22f), Slate900)
                                )
                            )
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(50.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(AccentZwrotBez),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Default.Mic,
                                contentDescription = "Asystent głosowy",
                                tint = Slate50,
                                modifier = Modifier.size(28.dp)
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Asystent Głosowy AI (A2A)",
                                style = MaterialTheme.typography.titleMedium,
                                color = Slate50
                            )
                            Text(
                                text = "Zapytaj o zamówienia, sprzęt lub wydaj polecenie głosowe",
                                style = MaterialTheme.typography.bodySmall,
                                color = Slate300
                            )
                        }
                    }
                }
            }

            // Messenger card (visible to everyone logged in)
            item {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(20.dp))
                        .clickable { onOpenRoute(PlacRoute.MESSENGER) },
                    shape = RoundedCornerShape(20.dp),
                    color = Slate900,
                    border = BorderStroke(1.dp, AccentMeldunek.copy(alpha = 0.6f))
                ) {
                    Row(
                        modifier = Modifier
                            .background(
                                Brush.horizontalGradient(
                                    listOf(AccentMeldunek.copy(alpha = 0.2f), Slate900)
                                )
                            )
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(50.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(AccentMeldunek),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Default.ChatBubbleOutline,
                                contentDescription = "Wiadomości z Biura",
                                tint = Slate50,
                                modifier = Modifier.size(26.dp)
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Wiadomości z Biura (Messenger)",
                                style = MaterialTheme.typography.titleMedium,
                                color = Slate50
                            )
                            Text(
                                text = if (messengerUnreadCount > 0) {
                                    "Masz $messengerUnreadCount nieprzeczytane wiadomości — dotknij, aby otworzyć"
                                } else {
                                    "Pytania o WZ/FV, ponaglenia o podpis i szybka odpowiedź"
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = if (messengerUnreadCount > 0) AccentZwrotBez else Slate300
                            )
                        }
                        if (messengerUnreadCount > 0) {
                            Badge(containerColor = AccentZwrotBez, contentColor = Slate50) {
                                Text("$messengerUnreadCount")
                            }
                        }
                    }
                }
            }

            if (visibleTiles.isEmpty()) {
                item {
                    PesamCard {
                        Text(
                            text = "Brak aktywnych modułów Placu",
                            style = MaterialTheme.typography.titleMedium,
                            color = Slate50
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "Poproś administratora w panelu Pracownicy i Uprawnienia o włączenie modułów (/plac) dla Twojej roli.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = Slate400
                        )
                    }
                }
            } else {
                items(visibleTiles.size) { idx ->
                    val tile = visibleTiles[idx]
                    HubModuleCard(tile = tile, onClick = { onOpenRoute(tile.route) })
                }
            }
        }
    }
}

@Composable
private fun HubModuleCard(tile: HubTileDef, onClick: () -> Unit) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .clickable { onClick() },
        shape = RoundedCornerShape(20.dp),
        color = Slate900,
        border = BorderStroke(1.dp, tile.accent.copy(alpha = 0.45f))
    ) {
        Row(
            modifier = Modifier
                .background(
                    Brush.horizontalGradient(
                        listOf(tile.accent.copy(alpha = 0.14f), Slate900)
                    )
                )
                .padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(52.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(tile.accent.copy(alpha = 0.2f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = tile.icon,
                    contentDescription = null,
                    tint = tile.accent,
                    modifier = Modifier.size(28.dp)
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = tile.title,
                        style = MaterialTheme.typography.titleMedium,
                        color = tile.accent,
                        modifier = Modifier.weight(1f, fill = false)
                    )
                    if (!tile.badge.isNullOrBlank()) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = tile.accent.copy(alpha = 0.22f)
                        ) {
                            Text(
                                text = tile.badge,
                                style = MaterialTheme.typography.labelSmall,
                                color = tile.accent,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                    }
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    text = tile.description,
                    style = MaterialTheme.typography.bodySmall,
                    color = Slate300
                )
            }
        }
    }
}
