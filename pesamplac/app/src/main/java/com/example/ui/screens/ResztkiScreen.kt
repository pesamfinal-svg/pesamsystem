package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AddAPhoto
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Recycling
import androidx.compose.material.icons.filled.Save
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import coil.compose.rememberAsyncImagePainter
import com.example.R
import com.example.data.media.ImageProcessor
import com.example.ui.components.CameraCaptureDialog
import com.example.ui.components.EmptyStateCard
import com.example.ui.components.GloveButton
import com.example.ui.components.GloveOutlinedButton
import com.example.ui.components.InlineBanner
import com.example.ui.components.ModuleHeader
import com.example.ui.components.SectionCard
import com.example.ui.components.StatusPill
import com.example.ui.theme.AccentResztki
import com.example.ui.theme.Slate400
import com.example.ui.theme.Slate50
import com.example.ui.theme.Slate700
import com.example.ui.viewmodel.ModulesUiState
import com.example.ui.viewmodel.ModulesViewModel
import java.io.File

@Composable
fun ResztkiScreen(
    state: ModulesUiState,
    viewModel: ModulesViewModel,
    onBack: () -> Unit
) {
    BackHandler(onBack = onBack)
    val context = LocalContext.current
    LaunchedEffect(Unit) { viewModel.loadInventory() }

    var showCamera by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("DREWNO / PŁYTA") }
    var location by remember { mutableStateOf("Plac główny") }
    var quantityText by remember { mutableStateOf("1") }

    LaunchedEffect(state.aiIdentifiedName, state.aiIdentifiedCategory) {
        if (state.aiIdentifiedName.isNotBlank()) name = state.aiIdentifiedName
        if (state.aiIdentifiedCategory.isNotBlank()) category = state.aiIdentifiedCategory
    }

    if (showCamera) {
        CameraCaptureDialog(
            title = "Zdjęcie resztki / odpadu",
            outputFileFactory = { ImageProcessor.createResidualPhotoFile(context) },
            onImageCaptured = { file ->
                showCamera = false
                viewModel.onResidualPhotoCaptured(file.absolutePath)
            },
            onDismiss = { showCamera = false }
        )
    }

    val residuals = state.inventory.filter { it.isResidual }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .navigationBarsPadding()
    ) {
        ModuleHeader(
            title = stringResource(R.string.module_resztki),
            subtitle = "Zdjęcie offline + rozpoznawanie AI materiału",
            accent = AccentResztki,
            onBack = onBack
        )

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            state.message?.let { InlineBanner(it, isError = false, onDismiss = viewModel::clearNotices) }
            state.error?.let { InlineBanner(it, isError = true, onDismiss = viewModel::clearNotices) }

            SectionCard(borderColor = AccentResztki.copy(alpha = 0.5f)) {
                Text("Dodaj nową resztkę", style = MaterialTheme.typography.titleMedium, color = Slate50)

                if (state.residualPhotoPath != null) {
                    Image(
                        painter = rememberAsyncImagePainter(File(state.residualPhotoPath)),
                        contentDescription = "Zdjęcie resztki",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(160.dp)
                            .clip(RoundedCornerShape(12.dp))
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        GloveOutlinedButton(
                            text = "Rozpoznaj AI",
                            icon = Icons.Filled.AutoAwesome,
                            borderColor = AccentResztki,
                            contentColor = AccentResztki,
                            onClick = viewModel::identifyResidualMaterial,
                            modifier = Modifier.weight(1f)
                        )
                        GloveOutlinedButton(
                            text = "Zmień zdjęcie",
                            icon = Icons.Filled.AddAPhoto,
                            onClick = { showCamera = true },
                            modifier = Modifier.weight(1f)
                        )
                    }
                } else {
                    GloveOutlinedButton(
                        text = "Zrób zdjęcie resztki (CameraX)",
                        icon = Icons.Filled.AddAPhoto,
                        borderColor = AccentResztki,
                        contentColor = AccentResztki,
                        onClick = { showCamera = true },
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Nazwa materiału / odpadu") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    colors = residualFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )
                if (state.residualCategories.isNotEmpty()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        state.residualCategories.forEach { cat ->
                            FilterChip(
                                selected = category == cat,
                                onClick = { category = cat },
                                label = { Text(cat) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = AccentResztki,
                                    selectedLabelColor = com.example.ui.theme.Slate950
                                )
                            )
                        }
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = category,
                        onValueChange = { category = it },
                        label = { Text("Kategoria") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        colors = residualFieldColors(),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = quantityText,
                        onValueChange = { quantityText = it },
                        label = { Text("Ilość") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        colors = residualFieldColors(),
                        modifier = Modifier.weight(0.5f)
                    )
                }
                if (state.warehouseLocations.isNotEmpty()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        state.warehouseLocations.forEach { loc ->
                            FilterChip(
                                selected = location == loc,
                                onClick = { location = loc },
                                label = { Text(loc) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = AccentResztki,
                                    selectedLabelColor = com.example.ui.theme.Slate950
                                )
                            )
                        }
                    }
                }
                OutlinedTextField(
                    value = location,
                    onValueChange = { location = it },
                    label = { Text("Lokalizacja na placu") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    colors = residualFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )

                GloveButton(
                    text = "Zapisz resztkę",
                    icon = Icons.Filled.Save,
                    containerColor = AccentResztki,
                    onClick = {
                        viewModel.saveNewResidual(
                            name = name,
                            category = category,
                            location = location,
                            quantity = quantityText.toDoubleOrNull() ?: 1.0
                        )
                        name = ""
                    },
                    modifier = Modifier.fillMaxWidth()
                )
            }

            Text("Lista resztek na placu (${residuals.size})", style = MaterialTheme.typography.titleMedium, color = Slate50)
            if (residuals.isEmpty()) {
                EmptyStateCard(
                    icon = Icons.Filled.Recycling,
                    title = "Brak zapisanych resztek",
                    description = "Pozycje z kolekcji inventory oznaczone jako resztki pojawią się tutaj.",
                    accent = AccentResztki
                )
            } else {
                residuals.forEach { item ->
                    SectionCard {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(item.name, style = MaterialTheme.typography.titleSmall, color = Slate50)
                            StatusPill(label = "${item.quantity} ${item.unit}", color = AccentResztki)
                        }
                        Text("${item.category} • ${item.location}", style = MaterialTheme.typography.bodySmall, color = Slate400)
                    }
                }
            }
        }
    }
}

@Composable
private fun residualFieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = AccentResztki,
    unfocusedBorderColor = Slate700,
    focusedTextColor = Slate50,
    unfocusedTextColor = Slate50
)
