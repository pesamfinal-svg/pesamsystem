package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.OfflineRecordingEntity
import com.example.data.local.PendingHdUploadEntity
import com.example.data.local.PendingMeldunekEntity
import com.example.data.local.PendingPlacPhotoEntity
import com.example.domain.SyncStatus
import com.example.ui.theme.AccentMeldunek
import com.example.ui.theme.AccentProtokol
import com.example.ui.theme.AccentResztki
import com.example.ui.theme.AccentZamowienia
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate900
import com.example.ui.theme.StatusError
import com.example.ui.theme.StatusOffline
import com.example.ui.theme.StatusOnline

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SyncQueueSheet(
    isOnline: Boolean,
    meldunki: List<PendingMeldunekEntity>,
    hdUploads: List<PendingHdUploadEntity>,
    residualPhotos: List<PendingPlacPhotoEntity>,
    recordings: List<OfflineRecordingEntity>,
    onTriggerSync: () -> Unit,
    onDismiss: () -> Unit
) {
    val total = meldunki.size + hdUploads.size + residualPhotos.size + recordings.size
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = Slate900
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(
                        text = stringResource(R.string.sync_queue_title),
                        style = MaterialTheme.typography.headlineSmall,
                        color = Slate50
                    )
                    Text(
                        text = if (isOnline) "Połączenie aktywne — WorkManager gotowy" else "Tryb offline — pliki czekają bezpiecznie lokalnie",
                        style = MaterialTheme.typography.bodySmall,
                        color = Slate400
                    )
                }
                StatusPill(
                    label = "$total zad.",
                    color = if (total == 0) StatusOnline else StatusOffline
                )
            }

            if (total == 0) {
                EmptyStateCard(
                    icon = Icons.Filled.CloudDone,
                    title = "Wszystko zsynchronizowane",
                    description = "Brak oczekujących meldunków, oryginałów HD, zdjęć resztek ani nagrań audio.",
                    accent = StatusOnline
                )
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(340.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    contentPadding = PaddingValues(vertical = 4.dp)
                ) {
                    items(meldunki, key = { "m_${it.id}" }) { item ->
                        QueueItemCard(
                            tag = "OCR/AI",
                            tagColor = AccentMeldunek,
                            title = "${item.mode} — ${item.siteName}",
                            subtitle = "Dostawca: ${item.vendorHint.ifBlank { "brak" }} • próby: ${item.attempts}",
                            status = item.status,
                            error = item.lastError
                        )
                    }
                    items(hdUploads, key = { "hd_${it.id}" }) { item ->
                        QueueItemCard(
                            tag = "HD 100%",
                            tagColor = AccentZamowienia,
                            title = "${item.docType} ${item.docNumber}",
                            subtitle = "Usuwane dopiero po confirmed_saved: true • próby: ${item.attempts}",
                            status = item.status,
                            error = item.lastError
                        )
                    }
                    items(residualPhotos, key = { "rp_${it.id}" }) { item ->
                        QueueItemCard(
                            tag = "RESZTKA",
                            tagColor = AccentResztki,
                            title = "Zdjęcie resztki #${item.id.take(6)}",
                            subtitle = "Firebase Storage • próby: ${item.attempts}",
                            status = item.status,
                            error = item.lastError
                        )
                    }
                    items(recordings, key = { "rec_${it.id}" }) { item ->
                        QueueItemCard(
                            tag = "AUDIO",
                            tagColor = AccentProtokol,
                            title = "Protokół — ${item.siteName} (${item.durationSec}s)",
                            subtitle = "protocol_audio_drafts • próby: ${item.attempts}",
                            status = item.status,
                            error = item.lastError
                        )
                    }
                }
            }

            GloveButton(
                text = stringResource(R.string.btn_sync_now),
                icon = Icons.Filled.Sync,
                enabled = total > 0 && isOnline,
                onClick = onTriggerSync,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
        }
    }
}

@Composable
private fun QueueItemCard(
    tag: String,
    tagColor: androidx.compose.ui.graphics.Color,
    title: String,
    subtitle: String,
    status: String,
    error: String?
) {
    val statusColor = when (status) {
        SyncStatus.ERROR -> StatusError
        SyncStatus.SYNCING -> AccentZamowienia
        else -> StatusOffline
    }
    SectionCard(contentPadding = PaddingValues(12.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            StatusPill(label = tag, color = tagColor)
            Text(
                text = title,
                style = MaterialTheme.typography.titleSmall,
                color = Slate50,
                modifier = Modifier.weight(1f)
            )
            StatusPill(label = status, color = statusColor)
        }
        Text(text = subtitle, style = MaterialTheme.typography.bodySmall, color = Slate400)
        if (!error.isNullOrBlank()) {
            Text(text = error, style = MaterialTheme.typography.bodySmall, color = StatusError)
        }
    }
}
