package com.altisignal.agent.ui.theme

import androidx.compose.material3.darkColorScheme
import androidx.compose.ui.graphics.Color

val SignalCyan = Color(0xFF00E5FF)
val SignalGreen = Color(0xFF00E676)
val SignalYellow = Color(0xFFFFD600)
val SignalRed = Color(0xFFFF1744)

val DarkSurface = Color(0xFF121820)
val DarkSurfaceVariant = Color(0xFF1B2430)
val DarkBackground = Color(0xFF0A0E14)
val DarkBorder = Color(0xFF2B3848)

val AltiColorScheme = darkColorScheme(
    primary = SignalCyan,
    onPrimary = Color.Black,
    secondary = SignalGreen,
    onSecondary = Color.Black,
    surface = DarkSurface,
    surfaceVariant = DarkSurfaceVariant,
    background = DarkBackground,
    error = SignalRed
)
