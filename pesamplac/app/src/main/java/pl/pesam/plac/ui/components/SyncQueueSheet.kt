package pl.pesam.plac.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import pl.pesam.plac.data.local.OfflineRecordingEntity
import pl.pesam.plac.data.local.PendingHdUploadEntity
import pl.pesam.plac.data.local.PendingMeldunekEntity
import pl.pesam.plac.data.local.PendingPlacPhotoEntity
import pl.pesam.plac.domain.SyncStatus
import pl.pesam.plac.ui.theme.AccentMeldunek
import pl.pesam.plac.ui.theme.Slate300
import pl.pesam.plac.ui.theme.Slate400
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate700
import pl.pesam.plac.ui.theme.Slate800
import pl.pesam.plac.ui.theme.Slate900
import pl.pesam.plac.ui.theme.StatusError
import pl.pesam.plac.ui.theme.StatusInfo
import pl.pesam.plac.ui.theme.StatusWarning

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SyncQueueSheet(
    meldunki: List<PendingMeldunekEntity>,
    hdUploads: List<PendingHdUploadEntity>,
    residualPhotos: List<PendingPlacPhotoEntity>,
    recordings: List<OfflineRecordingEntity>,
    onSyncNow: () -> Unit,
    onDismiss: () -> Unit
) {
    val total = meldunki.size + hdUploads.size + residualPhotos.size + recordings.size

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = Slate900,
        contentColor = Slate50
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 18.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Kolejka offline ($total)",
                    style = MaterialTheme.typography.titleLarge,
                    color = Slate50
                )
            }

            if (total == 0) {
                Text(
                    text = "Wszystkie dokumenty, zdjęcia HD i nagrania zostały wysłane do chmury.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = AccentMeldunek
                )
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 340.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(meldunki, key = { it.id }) { m ->
                        QueueRow(
                            title = "Meldunek ${m.mode}: ${m.siteName}",
                            subtitle = m.wzRef.ifBlank { m.eventDate },
                            status = m.status,
                            error = m.lastError
                        )
                    }
                    items(hdUploads, key = { it.id }) { h ->
                        val label = if (h.status == SyncStatus.WAITING_FOR_INGEST) {
                            "Czeka na reconciliation_id z Fintable"
                        } else {
                            "ID: ${h.reconciliationId.take(18)}"
                        }
                        QueueRow(
                            title = "Oryginał HD (${h.docType}): ${h.docNumber}",
                            subtitle = label,
                            status = h.status,
                            error = h.lastError
                        )
                    }
                    items(residualPhotos, key = { it.id }) { r ->
                        QueueRow(
                            title = "Zdjęcie resztki (${if (r.isNewItem) "nowa" else r.itemId})",
                            subtitle = "Firebase Storage",
                            status = r.status,
                            error = r.lastError
                        )
                    }
                    items(recordings, key = { it.id }) { rec ->
                        QueueRow(
                            title = "Nagranie protokołu: ${rec.siteName}",
                            subtitle = "${rec.durationSec}s (.m4a)",
                            status = rec.status,
                            error = rec.lastError
                        )
                    }
                }

                PesamPrimaryButton(
                    text = "Synchronizuj teraz",
                    onClick = onSyncNow,
                    icon = Icons.Default.Sync
                )
            }

            Spacer(Modifier.height(14.dp))
        }
    }
}

@Composable
private fun QueueRow(
    title: String,
    subtitle: String,
    status: String,
    error: String?
) {
    val statusColor: Color = when (status) {
        SyncStatus.ERROR -> StatusError
        SyncStatus.SYNCING -> StatusInfo
        SyncStatus.WAITING_FOR_INGEST -> Slate400
        else -> StatusWarning
    }

    Surface(
        shape = RoundedCornerShape(12.dp),
        color = Slate800,
        border = BorderStroke(1.dp, Slate700),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    color = Slate50,
                    modifier = Modifier.weight(1f)
                )
                Text(
                    text = status,
                    style = MaterialTheme.typography.labelSmall,
                    color = statusColor
                )
            }
            Text(text = subtitle, style = MaterialTheme.typography.bodySmall, color = Slate300)
            if (!error.isNullOrBlank()) {
                Text(text = error, style = MaterialTheme.typography.bodySmall, color = StatusError)
            }
        }
    }
}
