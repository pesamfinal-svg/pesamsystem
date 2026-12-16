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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import pl.pesam.plac.domain.OrderItem
import pl.pesam.plac.domain.OrderLineItem
import pl.pesam.plac.ui.components.PesamCard
import pl.pesam.plac.ui.components.PesamModuleTopBar
import pl.pesam.plac.ui.theme.AccentResztki
import pl.pesam.plac.ui.theme.AccentZamowienia
import pl.pesam.plac.ui.theme.Slate100
import pl.pesam.plac.ui.theme.Slate300
import pl.pesam.plac.ui.theme.Slate400
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate700
import pl.pesam.plac.ui.theme.Slate800
import pl.pesam.plac.ui.theme.Slate900
import pl.pesam.plac.ui.theme.Slate950
import pl.pesam.plac.ui.theme.StatusOnline
import pl.pesam.plac.ui.theme.StatusWarning
import pl.pesam.plac.ui.viewmodel.ModulesViewModel
import kotlin.math.roundToInt

private fun pluralizeItemsPl(count: Int): String {
    if (count == 1) return "1 pozycja"
    val mod10 = count % 10
    val mod100 = count % 100
    return if (mod10 in 2..4 && (mod100 < 12 || mod100 > 14)) "$count pozycje" else "$count pozycji"
}

private fun formatQty(q: Double): String {
    val asInt = q.roundToInt()
    return if (kotlin.math.abs(q - asInt.toDouble()) < 0.001) asInt.toString() else q.toString()
}

@Composable
fun ZamowieniaScreen(
    viewModel: ModulesViewModel,
    isOnline: Boolean,
    onBack: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()
    var activeTab by remember { mutableStateOf(0) } // 0 = Aktualne (Dziś/Wczoraj), 1 = Wszystkie
    // Track explicit collapse/expand overrides; TODAY & YESTERDAY default to expanded so items show point-by-point immediately
    val expandedOverrides = remember { mutableStateMapOf<String, Boolean>() }

    LaunchedEffect(Unit) {
        viewModel.loadOrders()
    }

    val currentOrders = remember(state.orders) {
        state.orders.filter { it.dayType == "TODAY" || it.dayType == "YESTERDAY" }
    }
    val displayedOrders = remember(state.orders, currentOrders, activeTab) {
        if (activeTab == 0) currentOrders else state.orders
    }

    Scaffold(
        containerColor = Slate950,
        topBar = {
            PesamModuleTopBar(
                title = "Zamówienia Dzisiejsze",
                subtitle = "Zlecenia materiałowe punkt po punkcie",
                isOnline = isOnline,
                onBack = onBack,
                accentColor = AccentZamowienia,
                trailingActions = {
                    IconButton(onClick = { viewModel.loadOrders() }) {
                        Icon(Icons.Default.Refresh, contentDescription = "Odśwież", tint = Slate100)
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            TabRow(
                selectedTabIndex = activeTab,
                containerColor = Slate900,
                contentColor = AccentZamowienia
            ) {
                Tab(
                    selected = activeTab == 0,
                    onClick = { activeTab = 0 },
                    text = {
                        Text(
                            "Aktualne (${currentOrders.size})",
                            color = if (activeTab == 0) AccentZamowienia else Slate400
                        )
                    }
                )
                Tab(
                    selected = activeTab == 1,
                    onClick = { activeTab = 1 },
                    text = {
                        Text(
                            "Wszystkie (${state.orders.size})",
                            color = if (activeTab == 1) AccentZamowienia else Slate400
                        )
                    }
                )
            }

            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (state.isLoading) {
                    item {
                        Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator(color = AccentZamowienia)
                        }
                    }
                } else if (displayedOrders.isEmpty()) {
                    item {
                        PesamCard {
                            Text(
                                text = if (activeTab == 0) "Brak zamówień z dzisiaj ani z wczoraj." else "Brak zamówień w systemie.",
                                color = Slate300
                            )
                        }
                    }
                } else {
                    itemsIndexed(displayedOrders, key = { _, o -> o.id }) { idx, order ->
                        val prevDayType = if (idx > 0) displayedOrders[idx - 1].dayType else null
                        val showTodayHeader = idx == 0 && order.dayType == "TODAY"
                        val showYesterdayHeader = order.dayType == "YESTERDAY" && (prevDayType == null || prevDayType == "TODAY")
                        val showOlderHeader = activeTab == 1 && order.dayType == "OLDER" && (prevDayType == null || prevDayType != "OLDER")

                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (showTodayHeader) {
                                DaySectionHeader("⚡ ZAMÓWIENIA Z DZISIAJ (${order.date})", StatusOnline)
                            } else if (showYesterdayHeader) {
                                DaySectionHeader("⏮️ ZAMÓWIENIA Z WCZORAJ (${order.date})", AccentZamowienia)
                            } else if (showOlderHeader) {
                                DaySectionHeader("📁 STARSZE ZAMÓWIENIA", Slate400)
                            }

                            val defaultExpanded = order.dayType == "TODAY" || order.dayType == "YESTERDAY"
                            val isExpanded = expandedOverrides[order.id] ?: defaultExpanded

                            OrderPointByPointCard(
                                order = order,
                                expanded = isExpanded,
                                checkedLines = state.checkedOrderLines[order.id].orEmpty(),
                                onToggleExpand = { expandedOverrides[order.id] = !isExpanded },
                                onToggleLine = { lineKey -> viewModel.toggleOrderLineChecked(order.id, lineKey) }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DaySectionHeader(label: String, color: Color) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Surface(
            shape = RoundedCornerShape(999.dp),
            color = color.copy(alpha = 0.16f),
            border = BorderStroke(1.dp, color.copy(alpha = 0.45f))
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = color,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
            )
        }
        HorizontalDivider(modifier = Modifier.weight(1f), color = Slate800)
    }
}

@Composable
private fun OrderPointByPointCard(
    order: OrderItem,
    expanded: Boolean,
    checkedLines: Set<String>,
    onToggleExpand: () -> Unit,
    onToggleLine: (String) -> Unit
) {
    // Guarantee point-by-point list even if legacy cache only had itemsSummary
    val effectiveLines: List<OrderLineItem> = remember(order.lineItems, order.itemsSummary) {
        if (order.lineItems.isNotEmpty()) {
            order.lineItems
        } else if (order.itemsSummary.isNotBlank()) {
            order.itemsSummary.split(Regex("[\r\n,;]+"))
                .map { it.trim() }
                .filter { it.isNotBlank() }
                .mapIndexed { i, text -> OrderLineItem(id = "sum_$i", name = text, quantity = 1.0, unit = "szt.") }
        } else {
            emptyList()
        }
    }

    val checkedCount = effectiveLines.indices.count { idx ->
        val key = effectiveLines[idx].id.ifBlank { "idx_$idx" }
        key in checkedLines
    }
    val isAllChecked = effectiveLines.isNotEmpty() && checkedCount == effectiveLines.size

    val dayBadgeColor = when (order.dayType) {
        "TODAY" -> StatusOnline
        "YESTERDAY" -> AccentZamowienia
        else -> Slate400
    }
    val dayLabel = when (order.dayType) {
        "TODAY" -> "⚡ DZISIAJ"
        "YESTERDAY" -> "⏮️ WCZORAJ"
        else -> "📁 STARSZE"
    }
    val cardBorder = when {
        isAllChecked -> StatusOnline.copy(alpha = 0.7f)
        order.dayType == "TODAY" -> StatusOnline.copy(alpha = 0.5f)
        order.dayType == "YESTERDAY" -> AccentZamowienia.copy(alpha = 0.45f)
        else -> Slate700
    }

    PesamCard(borderColor = cardBorder) {
        // Top row: #orderId + day badge + date/time
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = "#${order.orderId.ifBlank { order.id.take(8).uppercase() }}",
                    style = MaterialTheme.typography.labelSmall,
                    color = AccentResztki,
                    fontWeight = FontWeight.Bold
                )
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = dayBadgeColor.copy(alpha = 0.18f),
                    border = BorderStroke(1.dp, dayBadgeColor.copy(alpha = 0.5f))
                ) {
                    Text(
                        text = dayLabel,
                        style = MaterialTheme.typography.labelSmall,
                        color = dayBadgeColor,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                    )
                }
            }
            Text(
                text = "${order.date} • ${order.timeLabel}",
                style = MaterialTheme.typography.labelSmall,
                color = Slate300
            )
        }

        Spacer(Modifier.height(6.dp))

        // Site name
        Text(
            text = "🏗️ ${order.siteName}",
            style = MaterialTheme.typography.titleLarge,
            color = Slate50
        )

        Spacer(Modifier.height(6.dp))

        // Ordered by + progress badge
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "👤 ${order.assignedDriver.ifBlank { "Kierownik" }} • ${order.status}",
                style = MaterialTheme.typography.bodySmall,
                color = Slate300,
                modifier = Modifier.weight(1f)
            )
            if (effectiveLines.isNotEmpty()) {
                val progColor = when {
                    isAllChecked -> StatusOnline
                    checkedCount > 0 -> StatusWarning
                    else -> Slate300
                }
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = progColor.copy(alpha = 0.16f),
                    border = BorderStroke(1.dp, progColor.copy(alpha = 0.45f))
                ) {
                    Text(
                        text = if (isAllChecked) "✅ Skompletowane" else "Kupiono: $checkedCount / ${effectiveLines.size}",
                        style = MaterialTheme.typography.labelSmall,
                        color = progColor,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }
        }

        // Manager notes
        if (order.description.isNotBlank()) {
            Spacer(Modifier.height(10.dp))
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = AccentResztki.copy(alpha = 0.12f),
                border = BorderStroke(1.dp, AccentResztki.copy(alpha = 0.5f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(10.dp)) {
                    Text(
                        text = "⚠️ UWAGI KIEROWNIKA:",
                        style = MaterialTheme.typography.labelSmall,
                        color = AccentResztki,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = order.description,
                        style = MaterialTheme.typography.bodySmall,
                        color = Slate100
                    )
                }
            }
        }

        Spacer(Modifier.height(10.dp))

        // Collapsible items header button
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .clickable { onToggleExpand() },
            shape = RoundedCornerShape(12.dp),
            color = Slate800,
            border = BorderStroke(1.dp, Slate700)
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "📋 ${pluralizeItemsPl(effectiveLines.size)} (dotknij, aby odhaczyć)",
                    style = MaterialTheme.typography.labelMedium,
                    color = AccentZamowienia
                )
                Icon(
                    imageVector = if (expanded) Icons.Default.KeyboardArrowUp else Icons.Default.KeyboardArrowDown,
                    contentDescription = null,
                    tint = Slate300
                )
            }
        }

        // Point-by-point list of items
        if (expanded) {
            Spacer(Modifier.height(8.dp))
            if (effectiveLines.isEmpty()) {
                Text(
                    text = "Brak sprecyzowanych pozycji.",
                    style = MaterialTheme.typography.bodySmall,
                    color = Slate400
                )
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    effectiveLines.forEachIndexed { idx, line ->
                        val lineKey = line.id.ifBlank { "idx_$idx" }
                        val checked = lineKey in checkedLines
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .clickable { onToggleLine(lineKey) },
                            shape = RoundedCornerShape(12.dp),
                            color = if (checked) StatusOnline.copy(alpha = 0.14f) else Slate950,
                            border = BorderStroke(
                                1.dp,
                                if (checked) StatusOnline.copy(alpha = 0.5f) else Slate800
                            )
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 11.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                // Large touch checkbox
                                Box(
                                    modifier = Modifier
                                        .size(24.dp)
                                        .clip(RoundedCornerShape(7.dp))
                                        .background(if (checked) StatusOnline else Slate900)
                                        .then(
                                            if (!checked) Modifier else Modifier
                                        ),
                                    contentAlignment = Alignment.Center
                                ) {
                                    if (checked) {
                                        Icon(
                                            imageVector = Icons.Default.Check,
                                            contentDescription = null,
                                            tint = Slate950,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    } else {
                                        Surface(
                                            modifier = Modifier.size(24.dp),
                                            shape = RoundedCornerShape(7.dp),
                                            color = Color.Transparent,
                                            border = BorderStroke(1.5.dp, Slate400)
                                        ) {}
                                    }
                                }

                                // Numbered item name
                                Text(
                                    text = "${idx + 1}. ${line.name}",
                                    style = MaterialTheme.typography.bodyMedium.copy(
                                        fontWeight = FontWeight.SemiBold,
                                        textDecoration = if (checked) TextDecoration.LineThrough else TextDecoration.None
                                    ),
                                    color = if (checked) Slate400 else Slate50,
                                    modifier = Modifier.weight(1f)
                                )

                                // Quantity badge on right
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = if (checked) StatusOnline.copy(alpha = 0.18f) else AccentResztki.copy(alpha = 0.16f),
                                    border = BorderStroke(
                                        1.dp,
                                        if (checked) StatusOnline.copy(alpha = 0.45f) else AccentResztki.copy(alpha = 0.45f)
                                    )
                                ) {
                                    Text(
                                        text = "${formatQty(line.quantity)} ${line.unit}",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = if (checked) StatusOnline else AccentResztki,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
