package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AssignmentReturn
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.RecordVoiceOver
import androidx.compose.material.icons.filled.Recycling
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.domain.PermissionKeys
import com.example.domain.PlacServerConfig
import com.example.domain.Screen
import com.example.domain.UserProfile
import com.example.ui.components.SectionCard
import com.example.ui.components.StatusPill
import com.example.ui.theme.AccentInwentaryzacja
import com.example.ui.theme.AccentMeldunek
import com.example.ui.theme.AccentProtokol
import com.example.ui.theme.AccentResztki
import com.example.ui.theme.AccentTarnow
import com.example.ui.theme.AccentZamowienia
import com.example.ui.theme.AccentZwrotBez
import com.example.ui.theme.Slate300
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate800
import com.example.ui.theme.Slate900
import com.example.ui.theme.Slate950
import com.example.ui.theme.StatusOffline

private data class HubTileSpec(
    val permissionKey: String,
    val title: String,
    val subtitle: String,
    val badge: String,
    val accent: Color,
    val icon: ImageVector,
    val screen: Screen,
    val testTag: String
)

private val ALL_HUB_TILES = listOf(
    HubTileSpec(
        permissionKey = PermissionKeys.MELDUNEK,
        title = "Meldunek Zakupu",
        subtitle = "WZ, Faktura / KSeF, Paragon + HD",
        badge = "PRIORYTET #1",
        accent = AccentMeldunek,
        icon = Icons.Filled.CameraAlt,
        screen = Screen.Meldunek,
        testTag = "tile_meldunek"
    ),
    HubTileSpec(
        permissionKey = PermissionKeys.ZAMOWIENIA,
        title = "Zamówienia Dzisiejsze",
        subtitle = "Zlecenia materiałowe i załadunek",
        badge = "DZIŚ",
        accent = AccentZamowienia,
        icon = Icons.Filled.LocalShipping,
        screen = Screen.Zamowienia,
        testTag = "tile_zamowienia"
    ),
    HubTileSpec(
        permissionKey = PermissionKeys.PROTOKOL,
        title = "Wypisz Protokół",
        subtitle = "Zwrot sprzętu z budowy + audio",
        badge = "ZWROT",
        accent = AccentProtokol,
        icon = Icons.Filled.AssignmentReturn,
        screen = Screen.Protokol,
        testTag = "tile_protokol"
    ),
    HubTileSpec(
        permissionKey = PermissionKeys.ZWROT_BEZ_PROTOKOLU,
        title = "Zwrot Bez Protokołu",
        subtitle = "Rozmowa AI głosowo (pl-PL)",
        badge = "VOICE AI",
        accent = AccentZwrotBez,
        icon = Icons.Filled.RecordVoiceOver,
        screen = Screen.ZwrotBezProtokolu,
        testTag = "tile_zwrot_bez"
    ),
    HubTileSpec(
        permissionKey = PermissionKeys.RESZTKI,
        title = "Resztki i Odpady",
        subtitle = "Aparat + rozpoznawanie AI",
        badge = "PLAC",
        accent = AccentResztki,
        icon = Icons.Filled.Recycling,
        screen = Screen.Resztki,
        testTag = "tile_resztki"
    ),
    HubTileSpec(
        permissionKey = PermissionKeys.INWENTARYZACJA,
        title = "Inwentaryzacja",
        subtitle = "Stany, serwis i korekty BULK",
        badge = "MAGAZYN",
        accent = AccentInwentaryzacja,
        icon = Icons.Filled.Inventory2,
        screen = Screen.Inwentaryzacja,
        testTag = "tile_inwentaryzacja"
    ),
    HubTileSpec(
        permissionKey = PermissionKeys.TARNOW,
        title = "Archiwum Tarnów",
        subtitle = "Wideo teczki + raport .docx",
        badge = "WIDEO",
        accent = AccentTarnow,
        icon = Icons.Filled.Videocam,
        screen = Screen.Tarnow,
        testTag = "tile_tarnow"
    )
)

@Composable
fun HubScreen(
    user: UserProfile,
    serverConfig: PlacServerConfig,
    pendingCount: Int,
    onNavigate: (Screen) -> Unit,
    onOpenSyncQueue: () -> Unit,
    onOpenVoiceHub: () -> Unit
) {
    val visibleTiles = ALL_HUB_TILES
        .filter { it.permissionKey in user.permissions && serverConfig.isModuleEnabledByServer(it.permissionKey) }
        .map { tile -> tile.copy(title = serverConfig.labelFor(tile.permissionKey, tile.title)) }

    Box(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 14.dp)
                .navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            if (!serverConfig.announcement.isNullOrBlank()) {
                SectionCard(
                    borderColor = AccentMeldunek.copy(alpha = 0.6f),
                    backgroundColor = AccentMeldunek.copy(alpha = 0.12f),
                    contentPadding = PaddingValues(14.dp)
                ) {
                    Text(
                        text = "Komunikat z serwera",
                        style = MaterialTheme.typography.labelSmall,
                        color = AccentMeldunek
                    )
                    Text(
                        text = serverConfig.announcement,
                        style = MaterialTheme.typography.bodyMedium,
                        color = Slate50
                    )
                }
            }
            // Driver Greeting Card
            Surface(
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, Slate800),
                color = Slate900,
                modifier = Modifier.fillMaxWidth()
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            Brush.horizontalGradient(
                                listOf(AccentMeldunek.copy(alpha = 0.16f), Color.Transparent)
                            )
                        )
                        .padding(16.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Witaj, ${user.displayName}",
                                style = MaterialTheme.typography.headlineSmall,
                                color = Slate50,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "${user.roleName} • ${visibleTiles.size}/7 aktywnych modułów",
                                style = MaterialTheme.typography.bodySmall,
                                color = Slate400
                            )
                        }
                        if (user.isLocalPreview) {
                            StatusPill(label = "TRYB LOKALNY", color = StatusOffline)
                        }
                    }
                }
            }

            if (pendingCount > 0) {
                SectionCard(
                    borderColor = StatusOffline.copy(alpha = 0.6f),
                    backgroundColor = StatusOffline.copy(alpha = 0.10f),
                    contentPadding = PaddingValues(14.dp),
                    modifier = Modifier.clickable(onClick = onOpenSyncQueue)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Sync,
                            contentDescription = null,
                            tint = StatusOffline,
                            modifier = Modifier.size(22.dp)
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Oczekuje w kolejce: $pendingCount",
                                style = MaterialTheme.typography.titleSmall,
                                color = Slate50
                            )
                            Text(
                                text = "Dotknij, aby sprawdzić status OCR i archiwum HD",
                                style = MaterialTheme.typography.bodySmall,
                                color = Slate300
                            )
                        }
                        StatusPill(label = "KOLEJKA", color = StatusOffline)
                    }
                }
            }

            // Adaptive RBAC Grid (2 columns on compact phone, 3 on tablet)
            BoxWithConstraints(modifier = Modifier.fillMaxWidth()) {
                val columns = if (maxWidth >= 680.dp) 3 else 2
                val rows = visibleTiles.chunked(columns)
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    rows.forEach { rowItems ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            rowItems.forEach { tile ->
                                HubModuleTile(
                                    spec = tile,
                                    onClick = { onNavigate(tile.screen) },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            repeat(columns - rowItems.size) {
                                Spacer(modifier = Modifier.weight(1f))
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(84.dp))
        }

        // Global PlacVoiceHub Floating Action Button
        FloatingActionButton(
            onClick = onOpenVoiceHub,
            containerColor = AccentZwrotBez,
            contentColor = Slate50,
            shape = CircleShape,
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .navigationBarsPadding()
                .padding(end = 20.dp, bottom = 20.dp)
                .size(64.dp)
                .testTag("voice_hub_fab")
        ) {
            Icon(
                imageVector = Icons.Filled.Mic,
                contentDescription = stringResource(R.string.cd_voice_hub),
                modifier = Modifier.size(30.dp)
            )
        }
    }
}

@Composable
private fun HubModuleTile(
    spec: HubTileSpec,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        color = Slate900,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, spec.accent.copy(alpha = 0.42f)),
        modifier = modifier
            .height(148.dp)
            .clickable(onClick = onClick)
            .testTag(spec.testTag)
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        listOf(spec.accent.copy(alpha = 0.14f), Color.Transparent)
                    )
                )
                .padding(14.dp)
        ) {
            Column(
                modifier = Modifier.fillMaxSize(),
                verticalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(spec.accent.copy(alpha = 0.2f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = spec.icon,
                            contentDescription = spec.title,
                            tint = spec.accent,
                            modifier = Modifier.size(24.dp)
                        )
                    }
                    StatusPill(label = spec.badge, color = spec.accent)
                }

                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = spec.title,
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = Slate50,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = spec.subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = Slate400,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}
