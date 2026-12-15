package com.example.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.domain.DriverSubmission
import com.example.domain.ExtractedDocDraft
import com.example.domain.ReceiptPreviewDraft
import com.example.domain.RecoveryQueueItem
import com.example.domain.VendorCheckWarning
import com.example.ui.components.SectionCard
import com.example.ui.components.StatusPill
import com.example.ui.theme.AccentMeldunek
import com.example.ui.theme.Slate300
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate900
import com.example.ui.theme.StatusError
import com.example.ui.theme.StatusOffline
import com.example.ui.theme.StatusOnline

@Composable
fun VendorWarningsSection(warnings: List<VendorCheckWarning>) {
    if (warnings.isEmpty()) return
    SectionCard(borderColor = StatusOffline.copy(alpha = 0.7f)) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(Icons.Filled.Warning, contentDescription = null, tint = StatusOffline)
            Text(
                text = "Ostrzeżenia weryfikacji kontrahenta (${warnings.size})",
                style = MaterialTheme.typography.titleSmall,
                color = StatusOffline
            )
        }
        warnings.forEach { w ->
            Text(
                text = "• ${w.message.ifBlank { w.code }}",
                style = MaterialTheme.typography.bodySmall,
                color = Slate300
            )
        }
    }
}

@Composable
fun ExtractedDocPreviewCard(
    doc: ExtractedDocDraft,
    index: Int,
    onUpdate: ((ExtractedDocDraft) -> ExtractedDocDraft) -> Unit
) {
    val label = if (doc.isExtraPayload) "Dokument dodatkowy #${index + 1} (${doc.docType})"
    else "Odczyt Fintable AI (${doc.docType})"

    SectionCard(borderColor = AccentMeldunek.copy(alpha = 0.6f)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(label, style = MaterialTheme.typography.titleSmall, color = Slate50)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (doc.mathVerified) {
                    StatusPill(label = "Matematyka OK", color = StatusOnline)
                }
                StatusPill(
                    label = driverStatusLabel(doc.driverStatus),
                    color = driverStatusColor(doc.driverStatus)
                )
            }
        }

        OutlinedTextField(
            value = doc.docNumber,
            onValueChange = { v -> onUpdate { it.copy(docNumber = v) } },
            label = { Text("Numer dokumentu") },
            singleLine = true,
            shape = RoundedCornerShape(12.dp),
            colors = previewFieldColors(),
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedTextField(
            value = doc.vendorName,
            onValueChange = { v -> onUpdate { it.copy(vendorName = v) } },
            label = { Text("Sprzedawca") },
            singleLine = true,
            shape = RoundedCornerShape(12.dp),
            colors = previewFieldColors(),
            modifier = Modifier.fillMaxWidth()
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = doc.eventDate,
                onValueChange = { v -> onUpdate { it.copy(eventDate = v) } },
                label = { Text("Data") },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = previewFieldColors(),
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = doc.netAmount,
                onValueChange = { v -> onUpdate { it.copy(netAmount = v) } },
                label = { Text("Netto (PLN)") },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = previewFieldColors(),
                modifier = Modifier.weight(1f)
            )
        }
        OutlinedTextField(
            value = doc.itemsSummary,
            onValueChange = { v -> onUpdate { it.copy(itemsSummary = v) } },
            label = { Text("Pozycje / asortyment") },
            minLines = 2,
            shape = RoundedCornerShape(12.dp),
            colors = previewFieldColors(),
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@Composable
fun ReceiptPreviewCard(
    draft: ReceiptPreviewDraft,
    onUpdate: ((ReceiptPreviewDraft) -> ReceiptPreviewDraft) -> Unit
) {
    SectionCard(borderColor = AccentMeldunek.copy(alpha = 0.6f)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Podgląd paragonu", style = MaterialTheme.typography.titleSmall, color = Slate50)
            Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = AccentMeldunek)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = draft.amount,
                onValueChange = { v -> onUpdate { it.copy(amount = v) } },
                label = { Text("Kwota (PLN)") },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = previewFieldColors(),
                modifier = Modifier.weight(0.9f)
            )
            OutlinedTextField(
                value = draft.eventDate,
                onValueChange = { v -> onUpdate { it.copy(eventDate = v) } },
                label = { Text("Data") },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = previewFieldColors(),
                modifier = Modifier.weight(1.1f)
            )
        }
        OutlinedTextField(
            value = draft.vendor,
            onValueChange = { v -> onUpdate { it.copy(vendor = v) } },
            label = { Text("Sprzedawca") },
            singleLine = true,
            shape = RoundedCornerShape(12.dp),
            colors = previewFieldColors(),
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedTextField(
            value = draft.description,
            onValueChange = { v -> onUpdate { it.copy(description = v) } },
            label = { Text("Opis zakupu") },
            minLines = 2,
            shape = RoundedCornerShape(12.dp),
            colors = previewFieldColors(),
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@Composable
fun EditDriverNoteDialog(
    item: DriverSubmission,
    onSave: (docNumber: String, vendor: String, rawText: String) -> Unit,
    onDelete: () -> Unit,
    onDismiss: () -> Unit
) {
    var docNumber by remember(item.id) { mutableStateOf(item.docNumber) }
    var vendor by remember(item.id) { mutableStateOf(item.vendor) }
    var note by remember(item.id) { mutableStateOf(item.rawText) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Slate900,
        title = { Text("Edytuj wpis (${item.docType})", color = Slate50) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = docNumber,
                    onValueChange = { docNumber = it },
                    label = { Text("Numer dokumentu") },
                    singleLine = true,
                    colors = previewFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = vendor,
                    onValueChange = { vendor = it },
                    label = { Text("Dostawca") },
                    singleLine = true,
                    colors = previewFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = note,
                    onValueChange = { note = it },
                    label = { Text("Notatka / pozycje") },
                    minLines = 2,
                    colors = previewFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )
                TextButton(onClick = onDelete) {
                    Text("Usuń wpis", color = StatusError)
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { onSave(docNumber, vendor, note) }) {
                Text("Zapisz", color = AccentMeldunek)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Anuluj", color = Slate400)
            }
        }
    )
}

@Composable
fun RecoveryCorrectionDialog(
    item: RecoveryQueueItem,
    onSend: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var note by remember(item.id) { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Slate900,
        title = { Text("Korekta: ${item.docNumber}", color = Slate50) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(item.reason, style = MaterialTheme.typography.bodySmall, color = Slate400)
                OutlinedTextField(
                    value = note,
                    onValueChange = { note = it },
                    label = { Text("Wyjaśnienie / poprawka dla biura") },
                    minLines = 3,
                    colors = previewFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onSend(note.trim()) }, enabled = note.isNotBlank()) {
                Text("Wyślij korektę", color = AccentMeldunek)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Anuluj", color = Slate400)
            }
        }
    )
}

fun driverStatusLabel(driverStatus: String): String = when (driverStatus.uppercase()) {
    "BOOKED" -> "ZAKSIĘGOWANY"
    "REJECTED_BIURO" -> "ODRZUCONY"
    else -> "CZEKA NA BIURO"
}

fun driverStatusColor(driverStatus: String) = when (driverStatus.uppercase()) {
    "BOOKED" -> StatusOnline
    "REJECTED_BIURO" -> StatusError
    else -> StatusOffline
}

@Composable
private fun previewFieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = AccentMeldunek,
    unfocusedBorderColor = Slate700,
    focusedTextColor = Slate50,
    unfocusedTextColor = Slate50,
    focusedLabelColor = AccentMeldunek,
    unfocusedLabelColor = Slate400
)
