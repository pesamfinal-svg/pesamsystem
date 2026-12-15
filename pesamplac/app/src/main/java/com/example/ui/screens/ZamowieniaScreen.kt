package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.domain.OrderItem
import com.example.ui.components.EmptyStateCard
import com.example.ui.components.ModuleHeader
import com.example.ui.components.StatusPill
import com.example.ui.theme.AccentZamowienia
import com.example.ui.theme.Slate300
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate800
import com.example.ui.theme.Slate900
import com.example.ui.theme.StatusOffline
import com.example.ui.theme.StatusOnline
import com.example.ui.viewmodel.ModulesUiState

@Composable
fun ZamowieniaScreen(
    state: ModulesUiState,
    onLoadOrders: () -> Unit,
    onBack: () -> Unit
) {
    BackHandler(onBack = onBack)
    LaunchedEffect(Unit) { onLoadOrders() }

    val todayIds = remember(state.orders) { state.orders.map { it.id }.toSet() }
    val yesterdayIds = remember(state.yesterdayOrders) { state.yesterdayOrders.map { it.id }.toSet() }
    val historyOrders = remember(state.orderHistory, todayIds, yesterdayIds) {
        state.orderHistory.filterNot { it.id in todayIds || it.id in yesterdayIds }
    }

    var historyExpanded by remember { mutableStateOf(false) }
    var searchVisible by remember { mutableStateOf(false) }
    var searchQuery by remember { mutableStateOf("") }
    var expandedOrderIds by remember { mutableStateOf(setOf<String>()) }
    var collapsedDateGroups by remember { mutableStateOf(setOf<String>()) }

    // Auto-expand history only if there are no orders for today or yesterday so user sees data right away
    LaunchedEffect(state.orders.size, state.yesterdayOrders.size, historyOrders.size, state.isLoading) {
        if (!state.isLoading && state.orders.isEmpty() && state.yesterdayOrders.isEmpty() && historyOrders.isNotEmpty()) {
            historyExpanded = true
        }
    }

    val filteredHistory = remember(historyOrders, searchQuery) {
        val q = searchQuery.trim().lowercase()
        if (q.isEmpty()) historyOrders
        else historyOrders.filter { order ->
            order.siteName.lowercase().contains(q) ||
                order.itemsSummary.lowercase().contains(q) ||
                order.description.lowercase().contains(q) ||
                order.assignedDriver.lowercase().contains(q) ||
                order.status.lowercase().contains(q) ||
                order.date.lowercase().contains(q)
        }
    }

    val groupedHistory = remember(filteredHistory) {
        filteredHistory.groupBy { it.date.ifBlank { "Bez daty" } }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .navigationBarsPadding()
    ) {
        ModuleHeader(
            title = stringResource(R.string.module_zamowienia),
            subtitle = "Kolekcja orders — bieżące i rozwijana historia",
            accent = AccentZamowienia,
            onBack = onBack,
            trailing = {
                IconButton(
                    onClick = onLoadOrders,
                    modifier = Modifier.testTag("orders_refresh_button")
                ) {
                    Icon(Icons.Filled.Refresh, contentDescription = "Odśwież", tint = AccentZamowienia)
                }
            }
        )

        if (state.isLoading) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(32.dp),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator(color = AccentZamowienia)
            }
        } else if (state.orders.isEmpty() && state.yesterdayOrders.isEmpty() && historyOrders.isEmpty()) {
            Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp)) {
                EmptyStateCard(
                    icon = Icons.Filled.LocalShipping,
                    title = "Brak zamówień",
                    description = "Po połączeniu z Firebase (pesam-system-81165) tutaj pojawią się dzisiejsze oraz archiwalne zlecenia z kolekcji orders.",
                    accent = AccentZamowienia
                )
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // --- DZISIEJSZE ---
                item(key = "header_today") {
                    Text(
                        text = "Dzisiejsze (${state.orders.size})",
                        style = MaterialTheme.typography.titleSmall,
                        color = Slate300,
                        modifier = Modifier.padding(vertical = 4.dp)
                    )
                }

                if (state.orders.isEmpty()) {
                    item(key = "empty_today") {
                        Surface(
                            color = Slate900,
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, Slate800),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.LocalShipping,
                                    contentDescription = null,
                                    tint = AccentZamowienia,
                                    modifier = Modifier.size(20.dp)
                                )
                                Text(
                                    text = "Brak zamówień zaplanowanych na dziś.",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = Slate400
                                )
                            }
                        }
                    }
                } else {
                    items(state.orders, key = { "today_${it.id}" }) { order ->
                        ExpandableOrderRow(
                            order = order,
                            expanded = order.id in expandedOrderIds,
                            defaultShowSummary = true,
                            onToggle = {
                                expandedOrderIds = if (order.id in expandedOrderIds) {
                                    expandedOrderIds - order.id
                                } else {
                                    expandedOrderIds + order.id
                                }
                            }
                        )
                    }
                }

                // --- WCZORAJSZE ---
                if (state.yesterdayOrders.isNotEmpty()) {
                    item(key = "header_yesterday") {
                        Text(
                            text = "Wczorajsze (${state.yesterdayOrders.size})",
                            style = MaterialTheme.typography.titleSmall,
                            color = Slate300,
                            modifier = Modifier.padding(top = 6.dp, bottom = 4.dp)
                        )
                    }
                    items(state.yesterdayOrders, key = { "yesterday_${it.id}" }) { order ->
                        ExpandableOrderRow(
                            order = order,
                            expanded = order.id in expandedOrderIds,
                            defaultShowSummary = true,
                            onToggle = {
                                expandedOrderIds = if (order.id in expandedOrderIds) {
                                    expandedOrderIds - order.id
                                } else {
                                    expandedOrderIds + order.id
                                }
                            }
                        )
                    }
                }

                // --- ROZWIJANA HISTORIA ZAMÓWIEŃ ---
                if (historyOrders.isNotEmpty()) {
                    item(key = "spacer_history") { Spacer(Modifier.height(6.dp)) }

                    item(key = "history_accordion_header") {
                        Surface(
                            color = Slate900,
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(
                                1.dp,
                                if (historyExpanded) AccentZamowienia.copy(alpha = 0.6f) else Slate700
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("orders_history_toggle")
                                .clickable { historyExpanded = !historyExpanded }
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 14.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.History,
                                        contentDescription = null,
                                        tint = AccentZamowienia,
                                        modifier = Modifier.size(20.dp)
                                    )
                                    Text(
                                        text = "Historia zamówień (${historyOrders.size})",
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.SemiBold,
                                        color = Slate50
                                    )
                                }
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    if (historyExpanded) {
                                        IconButton(
                                            onClick = {
                                                searchVisible = !searchVisible
                                                if (!searchVisible) searchQuery = ""
                                            },
                                            modifier = Modifier.size(36.dp)
                                        ) {
                                            Icon(
                                                imageVector = if (searchVisible) Icons.Filled.Close else Icons.Filled.Search,
                                                contentDescription = "Szukaj w historii",
                                                tint = Slate300,
                                                modifier = Modifier.size(20.dp)
                                            )
                                        }
                                    }
                                    Icon(
                                        imageVector = if (historyExpanded) {
                                            Icons.Filled.KeyboardArrowUp
                                        } else {
                                            Icons.Filled.KeyboardArrowDown
                                        },
                                        contentDescription = if (historyExpanded) "Zwiń historię" else "Rozwiń historię",
                                        tint = AccentZamowienia
                                    )
                                }
                            }
                        }
                    }

                    if (historyExpanded) {
                        if (searchVisible) {
                            item(key = "history_search_box") {
                                OutlinedTextField(
                                    value = searchQuery,
                                    onValueChange = { searchQuery = it },
                                    placeholder = { Text("Szukaj budowy, pozycji, kierowcy…") },
                                    leadingIcon = {
                                        Icon(Icons.Filled.Search, contentDescription = null, tint = Slate400)
                                    },
                                    trailingIcon = {
                                        if (searchQuery.isNotEmpty()) {
                                            IconButton(onClick = { searchQuery = "" }) {
                                                Icon(Icons.Filled.Close, contentDescription = "Wyczyść", tint = Slate400)
                                            }
                                        }
                                    },
                                    singleLine = true,
                                    shape = RoundedCornerShape(12.dp),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = AccentZamowienia,
                                        unfocusedBorderColor = Slate700,
                                        focusedTextColor = Slate50,
                                        unfocusedTextColor = Slate50
                                    ),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .testTag("orders_history_search")
                                )
                            }
                        }

                        if (groupedHistory.isEmpty()) {
                            item(key = "history_empty_filter") {
                                Text(
                                    text = "Brak zamówień pasujących do frazy „$searchQuery”.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = Slate400,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 12.dp)
                                )
                            }
                        } else {
                            groupedHistory.forEach { (dateLabel, ordersForDay) ->
                                val isDayExpanded = dateLabel !in collapsedDateGroups
                                item(key = "date_hdr_$dateLabel") {
                                    DateGroupHeader(
                                        dateLabel = dateLabel,
                                        count = ordersForDay.size,
                                        expanded = isDayExpanded,
                                        onToggle = {
                                            collapsedDateGroups = if (isDayExpanded) {
                                                collapsedDateGroups + dateLabel
                                            } else {
                                                collapsedDateGroups - dateLabel
                                            }
                                        }
                                    )
                                }

                                if (isDayExpanded) {
                                    items(ordersForDay, key = { "hist_${it.id}" }) { order ->
                                        ExpandableOrderRow(
                                            order = order,
                                            expanded = order.id in expandedOrderIds,
                                            defaultShowSummary = false,
                                            onToggle = {
                                                expandedOrderIds = if (order.id in expandedOrderIds) {
                                                    expandedOrderIds - order.id
                                                } else {
                                                    expandedOrderIds + order.id
                                                }
                                            }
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
}

@Composable
private fun DateGroupHeader(
    dateLabel: String,
    count: Int,
    expanded: Boolean,
    onToggle: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onToggle)
            .padding(horizontal = 4.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(
            text = "$dateLabel  •  $count",
            style = MaterialTheme.typography.labelLarge,
            color = AccentZamowienia
        )
        Icon(
            imageVector = if (expanded) Icons.Filled.KeyboardArrowUp else Icons.Filled.KeyboardArrowDown,
            contentDescription = if (expanded) "Zwiń dzień" else "Rozwiń dzień",
            tint = Slate400,
            modifier = Modifier.size(18.dp)
        )
    }
}

@Composable
private fun ExpandableOrderRow(
    order: OrderItem,
    expanded: Boolean,
    defaultShowSummary: Boolean,
    onToggle: () -> Unit
) {
    val statusColor = when (order.status.uppercase()) {
        "GOTOWE", "DOSTARCZONE", "ZAKOŃCZONE", "ZAKONCZONE" -> StatusOnline
        "PILNE" -> StatusOffline
        else -> AccentZamowienia
    }

    Surface(
        color = Slate900,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(
            width = 1.dp,
            color = if (expanded) AccentZamowienia.copy(alpha = 0.55f) else Slate800
        ),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("order_row_${order.id}")
            .clickable(onClick = onToggle)
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            // Compact summary header — always scannable in 1 line
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = order.siteName,
                        style = MaterialTheme.typography.titleSmall,
                        color = Slate50,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (!expanded && (defaultShowSummary && order.itemsSummary.isNotBlank())) {
                        Text(
                            text = order.itemsSummary,
                            style = MaterialTheme.typography.bodySmall,
                            color = Slate400,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    } else if (!expanded && order.assignedDriver.isNotBlank()) {
                        Text(
                            text = order.assignedDriver,
                            style = MaterialTheme.typography.labelSmall,
                            color = Slate400,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
                Spacer(Modifier.width(8.dp))
                StatusPill(label = order.status, color = statusColor)
                Spacer(Modifier.width(4.dp))
                Icon(
                    imageVector = if (expanded) Icons.Filled.KeyboardArrowUp else Icons.Filled.KeyboardArrowDown,
                    contentDescription = if (expanded) "Zwiń szczegóły" else "Rozwiń szczegóły",
                    tint = Slate400,
                    modifier = Modifier.size(20.dp)
                )
            }

            // Expandable detail drawer
            AnimatedVisibility(
                visible = expanded,
                enter = expandVertically(),
                exit = shrinkVertically()
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 12.dp, end = 12.dp, bottom = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    HorizontalDivider(color = Slate800)

                    if (order.itemsSummary.isNotBlank()) {
                        val lines = order.itemsSummary
                            .split(",")
                            .map { it.trim() }
                            .filter { it.isNotEmpty() }
                        Text(
                            text = "Pozycje:",
                            style = MaterialTheme.typography.labelSmall,
                            color = Slate400
                        )
                        lines.forEach { line ->
                            Text(
                                text = "• $line",
                                style = MaterialTheme.typography.bodySmall,
                                color = Slate300
                            )
                        }
                    }

                    if (order.description.isNotBlank()) {
                        Text(
                            text = "Uwagi:",
                            style = MaterialTheme.typography.labelSmall,
                            color = Slate400
                        )
                        Text(
                            text = order.description,
                            style = MaterialTheme.typography.bodySmall,
                            color = Slate300
                        )
                    }

                    Text(
                        text = buildString {
                            append("Data: ")
                            append(order.date.ifBlank { "—" })
                            if (order.assignedDriver.isNotBlank()) {
                                append(" • Kierowca: ")
                                append(order.assignedDriver)
                            }
                            if (order.priority.equals("HIGH", ignoreCase = true) ||
                                order.priority.equals("PILNE", ignoreCase = true)
                            ) {
                                append(" • PILNE")
                            }
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = Slate400
                    )
                }
            }
        }
    }
}
