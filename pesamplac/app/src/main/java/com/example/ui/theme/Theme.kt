package com.example.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp

private val ColorMixEmeraldContainer = androidx.compose.ui.graphics.Color(0xFF064E3B)

private val PesamDarkColorScheme = darkColorScheme(
    primary = AccentMeldunek,
    onPrimary = Slate950,
    primaryContainer = ColorMixEmeraldContainer,
    onPrimaryContainer = Slate50,
    secondary = AccentZamowienia,
    onSecondary = Slate50,
    secondaryContainer = Slate800,
    onSecondaryContainer = Slate100,
    tertiary = AccentResztki,
    onTertiary = Slate950,
    background = Slate950,
    onBackground = Slate50,
    surface = Slate900,
    onSurface = Slate50,
    surfaceVariant = Slate800,
    onSurfaceVariant = Slate300,
    surfaceContainerLowest = Slate950,
    surfaceContainerLow = Slate900,
    surfaceContainer = Slate900,
    surfaceContainerHigh = Slate800,
    surfaceContainerHighest = Slate700,
    outline = Slate700,
    outlineVariant = Slate800,
    error = StatusError,
    onError = Slate50
)

val PesamShapes = Shapes(
    extraSmall = RoundedCornerShape(6.dp),
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(14.dp),
    large = RoundedCornerShape(18.dp),
    extraLarge = RoundedCornerShape(24.dp)
)

/**
 * High-contrast dark-mode-only theme optimized for outdoor construction sites and truck cabs.
 */
@Composable
fun PesamTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = PesamDarkColorScheme,
        typography = PesamTypography,
        shapes = PesamShapes,
        content = content
    )
}
