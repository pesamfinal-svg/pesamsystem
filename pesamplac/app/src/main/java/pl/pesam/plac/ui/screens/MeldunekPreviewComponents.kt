package pl.pesam.plac.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import pl.pesam.plac.domain.ExtractedDocDraft
import pl.pesam.plac.domain.ReceiptPreviewDraft
import pl.pesam.plac.domain.VendorCheckWarning
import pl.pesam.plac.ui.components.PesamCard
import pl.pesam.plac.ui.components.pesamTextFieldColors
import pl.pesam.plac.ui.theme.AccentMeldunek
import pl.pesam.plac.ui.theme.AccentResztki
import pl.pesam.plac.ui.theme.Slate100
import pl.pesam.plac.ui.theme.Slate300
import pl.pesam.plac.ui.theme.Slate400
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate700
import pl.pesam.plac.ui.theme.Slate800
import pl.pesam.plac.ui.theme.StatusError
import pl.pesam.plac.ui.theme.StatusOnline
import pl.pesam.plac.ui.theme.StatusWarning

/**
 * Editable preview card for Fintable AI extracted WZ / Invoice documents (`/api/plac/ingest`),
 * including full read-only/editable inspection of extracted line items so nothing is lost on save.
 */
@Composable
fun FintableExtractedDocCard(
    doc: ExtractedDocDraft,
    index: Int,
    onUpdate: ((ExtractedDocDraft) -> ExtractedDocDraft) -> Unit
) {
    PesamCard(
        borderColor = if (doc.mathVerified) StatusOnline.copy(alpha = 0.55f) else StatusWarning.copy(alpha = 0.55f)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Dokument #${index + 1} (${doc.docType})",
                    style = MaterialTheme.typography.titleMedium,
                    color = AccentMeldunek
                )
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = if (doc.mathVerified) StatusOnline.copy(alpha = 0.16f) else StatusWarning.copy(alpha = 0.16f)
                ) {
                    Text(
                        text = if (doc.mathVerified) "Matematyka OK" else "Do weryfikacji Biura",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (doc.mathVerified) StatusOnline else StatusWarning,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }

            OutlinedTextField(
                value = doc.docNumber,
                onValueChange = { v -> onUpdate { it.copy(docNumber = v) } },
                label = { Text("Numer dokumentu (WZ / FV)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                colors = pesamTextFieldColors()
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = doc.vendorName,
                    onValueChange = { v -> onUpdate { it.copy(vendorName = v) } },
                    label = { Text("Dostawca") },
                    singleLine = true,
                    modifier = Modifier.weight(1.3f),
                    colors = pesamTextFieldColors()
                )
                OutlinedTextField(
                    value = doc.vendorNip,
                    onValueChange = { v -> onUpdate { it.copy(vendorNip = v) } },
                    label = { Text("NIP") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                    colors = pesamTextFieldColors()
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = doc.eventDate,
                    onValueChange = { v -> onUpdate { it.copy(eventDate = v) } },
                    label = { Text("Data") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                    colors = pesamTextFieldColors()
                )
                OutlinedTextField(
                    value = doc.netAmount,
                    onValueChange = { v -> onUpdate { it.copy(netAmount = v) } },
                    label = { Text("Netto (${doc.currency})") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                    colors = pesamTextFieldColors()
                )
                OutlinedTextField(
                    value = doc.grossAmount,
                    onValueChange = { v -> onUpdate { it.copy(grossAmount = v) } },
                    label = { Text("Brutto") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                    colors = pesamTextFieldColors()
                )
            }

            if (doc.items.isNotEmpty()) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = Slate800.copy(alpha = 0.7f),
                    border = BorderStroke(1.dp, Slate700),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(10.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = "Pozycje odczytane przez Fintable AI (${doc.items.size}):",
                            style = MaterialTheme.typography.labelMedium,
                            color = AccentMeldunek
                        )
                        doc.items.take(12).forEach { line ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = "${line.lp}. ${line.rawName}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = Slate50,
                                    modifier = Modifier.weight(1f)
                                )
                                Text(
                                    text = "${line.quantity} ${line.rawUnit}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Slate300
                                )
                            }
                        }
                        if (doc.items.size > 12) {
                            Text(
                                text = "...oraz jeszcze ${doc.items.size - 12} pozycji (zostaną zapisane w całości).",
                                style = MaterialTheme.typography.bodySmall,
                                color = Slate400
                            )
                        }
                    }
                }
            } else if (doc.itemsSummary.isNotBlank()) {
                Text(
                    text = "Pozycje: ${doc.itemsSummary}",
                    style = MaterialTheme.typography.bodySmall,
                    color = Slate300
                )
            }
        }
    }
}

@Composable
fun VendorWarningsBlock(warnings: List<VendorCheckWarning>) {
    if (warnings.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        warnings.forEach { w ->
            val color = if (w.severity.equals("ERROR", ignoreCase = true)) StatusError else StatusWarning
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = color.copy(alpha = 0.14f),
                border = BorderStroke(1.dp, color.copy(alpha = 0.5f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "${w.code}: ${w.message}",
                    style = MaterialTheme.typography.bodySmall,
                    color = Slate100,
                    modifier = Modifier.padding(10.dp)
                )
            }
        }
    }
}

@Composable
fun ReceiptPreviewCard(
    draft: ReceiptPreviewDraft,
    onUpdate: ((ReceiptPreviewDraft) -> ReceiptPreviewDraft) -> Unit
) {
    PesamCard(borderColor = AccentResztki.copy(alpha = 0.5f)) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
                text = "Odczyt paragonu (AI)",
                style = MaterialTheme.typography.titleMedium,
                color = AccentResztki
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = draft.amount,
                    onValueChange = { v -> onUpdate { it.copy(amount = v) } },
                    label = { Text("Kwota brutto (PLN)") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                    colors = pesamTextFieldColors()
                )
                OutlinedTextField(
                    value = draft.eventDate,
                    onValueChange = { v -> onUpdate { it.copy(eventDate = v) } },
                    label = { Text("Data") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                    colors = pesamTextFieldColors()
                )
            }
            OutlinedTextField(
                value = draft.vendor,
                onValueChange = { v -> onUpdate { it.copy(vendor = v) } },
                label = { Text("Sklep / Stacja") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                colors = pesamTextFieldColors()
            )
            OutlinedTextField(
                value = draft.description,
                onValueChange = { v -> onUpdate { it.copy(description = v) } },
                label = { Text("Opis zakupu") },
                modifier = Modifier.fillMaxWidth(),
                colors = pesamTextFieldColors()
            )
        }
    }
}
