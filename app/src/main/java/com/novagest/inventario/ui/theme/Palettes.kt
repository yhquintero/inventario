package com.novagest.inventario.ui.theme

import androidx.compose.material3.ColorScheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.graphics.Color

/**
 * Paletas de la casa en Android — V-07.
 *
 * Las mismas cinco del proyecto Web: **Nebula** (la de siempre), **Quantum 🌌**,
 * **Aurora 🔮**, **Obsidian 🥂** y **Crystal 💎**, cada una con su pareja clara y
 * oscura. Los nombres y los iconos coinciden con `web/js/theme.js`, así que la
 * elección del negocio se lee igual en el móvil, en la tablet y en la Web.
 *
 * Solo se cambian los colores: la estructura, los tamaños y los componentes son
 * los mismos, de modo que ninguna pantalla necesita tocarse.
 */
enum class NovaPalette(val id: String, val label: String, val icon: String) {
    NEBULA("nebula", "Nebula", "✦"),
    QUANTUM("quantum", "Quantum", "🌌"),
    AURORA("aurora", "Aurora", "🔮"),
    OBSIDIAN("obsidian", "Obsidian", "🥂"),
    CRYSTAL("crystal", "Crystal", "💎");

    companion object {
        /** Cualquier valor desconocido (o vacío) cae en Nebula: nunca rompe el arranque. */
        fun from(id: String?): NovaPalette =
            entries.firstOrNull { it.id.equals(id?.trim(), ignoreCase = true) } ?: NEBULA
    }
}

private val NebulaLight = lightColorScheme(
    primary = Color(0xFF574BE0), onPrimary = Color.White,
    primaryContainer = Color(0xFFE9E8FF), onPrimaryContainer = Color(0xFF24205E),
    secondary = Color(0xFF0E7490), onSecondary = Color.White,
    secondaryContainer = Color(0xFFD9F6FE), onSecondaryContainer = Color(0xFF083344),
    tertiary = Color(0xFF047857), onTertiary = Color.White,
    tertiaryContainer = Color(0xFFD2FBE8), onTertiaryContainer = Color(0xFF053426),
    background = Color(0xFFF4F6FF), onBackground = Color(0xFF141A3D),
    surface = Color.White, onSurface = Color(0xFF141A3D),
    surfaceVariant = Color(0xFFE9ECFB), onSurfaceVariant = Color(0xFF4E5878),
    error = Color(0xFFB3261E), onError = Color.White,
    errorContainer = Color(0xFFFDE2E1), onErrorContainer = Color(0xFF410E0B),
    outline = Color(0xFFC9CCE8), outlineVariant = Color(0xFFE2E5F6)
)

private val NebulaDark = darkColorScheme(
    primary = Color(0xFF8F86FF), onPrimary = Color(0xFF201E57),
    primaryContainer = Color(0xFF2E2A63), onPrimaryContainer = Color(0xFFE7E6FF),
    secondary = Color(0xFF22D3EE), onSecondary = Color(0xFF05333D),
    secondaryContainer = Color(0xFF0F3448), onSecondaryContainer = Color(0xFFCFF6FF),
    tertiary = Color(0xFF2FE6A8), onTertiary = Color(0xFF04241A),
    tertiaryContainer = Color(0xFF0C3B2B), onTertiaryContainer = Color(0xFFCFFCE7),
    background = Color(0xFF070A1A), onBackground = Color(0xFFE9ECFB),
    surface = Color(0xFF0E1330), onSurface = Color(0xFFE9ECFB),
    surfaceVariant = Color(0xFF1C2347), onSurfaceVariant = Color(0xFFA6AFD8),
    error = Color(0xFFFFB4AB), onError = Color(0xFF690005),
    errorContainer = Color(0xFF4B1C19), onErrorContainer = Color(0xFFFFDAD6),
    outline = Color(0xFF38416F), outlineVariant = Color(0xFF232B52)
)

private val QuantumLight = lightColorScheme(
    primary = Color(0xFF0E7490), onPrimary = Color.White,
    primaryContainer = Color(0xFFD8F3FD), onPrimaryContainer = Color(0xFF052131),
    secondary = Color(0xFF7C3AED), onSecondary = Color.White,
    secondaryContainer = Color(0xFFEDE7FF), onSecondaryContainer = Color(0xFF3B1D7A),
    tertiary = Color(0xFF0F766E), onTertiary = Color.White,
    tertiaryContainer = Color(0xFFD5F5F0), onTertiaryContainer = Color(0xFF042F2A),
    background = Color(0xFFF1FBFF), onBackground = Color(0xFF052131),
    surface = Color.White, onSurface = Color(0xFF052131),
    surfaceVariant = Color(0xFFE6F6FD), onSurfaceVariant = Color(0xFF3F6076),
    error = Color(0xFFB3261E), onError = Color.White,
    errorContainer = Color(0xFFFDE2E1), onErrorContainer = Color(0xFF410E0B),
    outline = Color(0xFFBBDDEE), outlineVariant = Color(0xFFD3E9F5)
)

private val QuantumDark = darkColorScheme(
    primary = Color(0xFF38BDF8), onPrimary = Color(0xFF04121F),
    primaryContainer = Color(0xFF0B3145), onPrimaryContainer = Color(0xFFD6F4FF),
    secondary = Color(0xFFA78BFA), onSecondary = Color(0xFF1B1140),
    secondaryContainer = Color(0xFF2A1C5C), onSecondaryContainer = Color(0xFFE8E0FF),
    tertiary = Color(0xFF2DD4BF), onTertiary = Color(0xFF04201C),
    tertiaryContainer = Color(0xFF063A33), onTertiaryContainer = Color(0xFFCFFBF1),
    background = Color(0xFF04121F), onBackground = Color(0xFFE6F7FF),
    surface = Color(0xFF08202F), onSurface = Color(0xFFE6F7FF),
    surfaceVariant = Color(0xFF0D2C3F), onSurfaceVariant = Color(0xFF9DC4D8),
    error = Color(0xFFFFB4AB), onError = Color(0xFF690005),
    errorContainer = Color(0xFF4B1C19), onErrorContainer = Color(0xFFFFDAD6),
    outline = Color(0xFF1B4A63), outlineVariant = Color(0xFF15374B)
)

private val AuroraLight = lightColorScheme(
    primary = Color(0xFF0F766E), onPrimary = Color.White,
    primaryContainer = Color(0xFFD5F7EE), onPrimaryContainer = Color(0xFF06281D),
    secondary = Color(0xFFDB2777), onSecondary = Color.White,
    secondaryContainer = Color(0xFFFFE4EF), onSecondaryContainer = Color(0xFF5C0B33),
    tertiary = Color(0xFF047857), onTertiary = Color.White,
    tertiaryContainer = Color(0xFFD2FBE8), onTertiaryContainer = Color(0xFF053426),
    background = Color(0xFFF4FFF9), onBackground = Color(0xFF06281D),
    surface = Color.White, onSurface = Color(0xFF06281D),
    surfaceVariant = Color(0xFFE8FBF1), onSurfaceVariant = Color(0xFF3F6A58),
    error = Color(0xFFB3261E), onError = Color.White,
    errorContainer = Color(0xFFFDE2E1), onErrorContainer = Color(0xFF410E0B),
    outline = Color(0xFFB9E4D2), outlineVariant = Color(0xFFCFEEE0)
)

private val AuroraDark = darkColorScheme(
    primary = Color(0xFF34D399), onPrimary = Color(0xFF06281D),
    primaryContainer = Color(0xFF0D3A28), onPrimaryContainer = Color(0xFFD6FFEF),
    secondary = Color(0xFFF472B6), onSecondary = Color(0xFF3B0A22),
    secondaryContainer = Color(0xFF551534), onSecondaryContainer = Color(0xFFFFE1EE),
    tertiary = Color(0xFF6EE7B7), onTertiary = Color(0xFF04241A),
    tertiaryContainer = Color(0xFF0C3B2B), onTertiaryContainer = Color(0xFFCFFCE7),
    background = Color(0xFF07160F), onBackground = Color(0xFFE7FFF4),
    surface = Color(0xFF0B2418), onSurface = Color(0xFFE7FFF4),
    surfaceVariant = Color(0xFF103322), onSurfaceVariant = Color(0xFFA4CFB9),
    error = Color(0xFFFFB4AB), onError = Color(0xFF690005),
    errorContainer = Color(0xFF4B1C19), onErrorContainer = Color(0xFFFFDAD6),
    outline = Color(0xFF1F5138), outlineVariant = Color(0xFF1B4530)
)

private val ObsidianLight = lightColorScheme(
    primary = Color(0xFF92400E), onPrimary = Color.White,
    primaryContainer = Color(0xFFFBEEDD), onPrimaryContainer = Color(0xFF1C1917),
    secondary = Color(0xFFA16207), onSecondary = Color.White,
    secondaryContainer = Color(0xFFFEF3C7), onSecondaryContainer = Color(0xFF422006),
    tertiary = Color(0xFF4D7C0F), onTertiary = Color.White,
    tertiaryContainer = Color(0xFFEAF5D3), onTertiaryContainer = Color(0xFF1F2B06),
    background = Color(0xFFFAF7F1), onBackground = Color(0xFF1C1917),
    surface = Color.White, onSurface = Color(0xFF1C1917),
    surfaceVariant = Color(0xFFF4EEE2), onSurfaceVariant = Color(0xFF6B6156),
    error = Color(0xFFB3261E), onError = Color.White,
    errorContainer = Color(0xFFFDE2E1), onErrorContainer = Color(0xFF410E0B),
    outline = Color(0xFFD8CBB4), outlineVariant = Color(0xFFE6DCCB)
)

private val ObsidianDark = darkColorScheme(
    primary = Color(0xFFEAB308), onPrimary = Color(0xFF1C1917),
    primaryContainer = Color(0xFF33290F), onPrimaryContainer = Color(0xFFFFF4D6),
    secondary = Color(0xFFC0B39C), onSecondary = Color(0xFF1C1917),
    secondaryContainer = Color(0xFF302B25), onSecondaryContainer = Color(0xFFEFE6D6),
    tertiary = Color(0xFFA3E635), onTertiary = Color(0xFF1A2A05),
    tertiaryContainer = Color(0xFF26330B), onTertiaryContainer = Color(0xFFE9FCC8),
    background = Color(0xFF0D0D10), onBackground = Color(0xFFF5EFE3),
    surface = Color(0xFF17161A), onSurface = Color(0xFFF5EFE3),
    surfaceVariant = Color(0xFF221F23), onSurfaceVariant = Color(0xFFC0B39C),
    error = Color(0xFFF87171), onError = Color(0xFF450A0A),
    errorContainer = Color(0xFF3D1717), onErrorContainer = Color(0xFFFFDAD6),
    outline = Color(0xFF453D31), outlineVariant = Color(0xFF302B25)
)

private val CrystalLight = lightColorScheme(
    primary = Color(0xFF1D4ED8), onPrimary = Color.White,
    primaryContainer = Color(0xFFE0EBFF), onPrimaryContainer = Color(0xFF0B1B3A),
    secondary = Color(0xFF0EA5E9), onSecondary = Color.White,
    secondaryContainer = Color(0xFFE0F2FE), onSecondaryContainer = Color(0xFF083344),
    tertiary = Color(0xFF0284C7), onTertiary = Color.White,
    tertiaryContainer = Color(0xFFDBEAFE), onTertiaryContainer = Color(0xFF0C2A4A),
    background = Color(0xFFF3F7FF), onBackground = Color(0xFF0B1B3A),
    surface = Color.White, onSurface = Color(0xFF0B1B3A),
    surfaceVariant = Color(0xFFECF2FF), onSurfaceVariant = Color(0xFF4A5F85),
    error = Color(0xFFB3261E), onError = Color.White,
    errorContainer = Color(0xFFFDE2E1), onErrorContainer = Color(0xFF410E0B),
    outline = Color(0xFFC3D4EE), outlineVariant = Color(0xFFDBE6F8)
)

private val CrystalDark = darkColorScheme(
    primary = Color(0xFF60A5FA), onPrimary = Color(0xFF061020),
    primaryContainer = Color(0xFF14294A), onPrimaryContainer = Color(0xFFDBEAFE),
    secondary = Color(0xFF22D3EE), onSecondary = Color(0xFF04212A),
    secondaryContainer = Color(0xFF0B3B49), onSecondaryContainer = Color(0xFFCFF9FF),
    tertiary = Color(0xFF93C5FD), onTertiary = Color(0xFF0B1B3A),
    tertiaryContainer = Color(0xFF1E3A5F), onTertiaryContainer = Color(0xFFE3EEFF),
    background = Color(0xFF0B1220), onBackground = Color(0xFFE8F1FF),
    surface = Color(0xFF111C30), onSurface = Color(0xFFE8F1FF),
    surfaceVariant = Color(0xFF16243C), onSurfaceVariant = Color(0xFFA3B8D9),
    error = Color(0xFFFFB4AB), onError = Color(0xFF690005),
    errorContainer = Color(0xFF4B1C19), onErrorContainer = Color(0xFFFFDAD6),
    outline = Color(0xFF2A4162), outlineVariant = Color(0xFF1F3352)
)

/** Esquema de color de la paleta elegida, en claro o en oscuro. */
fun novaColorScheme(palette: NovaPalette, dark: Boolean): ColorScheme = when (palette) {
    NovaPalette.NEBULA -> if (dark) NebulaDark else NebulaLight
    NovaPalette.QUANTUM -> if (dark) QuantumDark else QuantumLight
    NovaPalette.AURORA -> if (dark) AuroraDark else AuroraLight
    NovaPalette.OBSIDIAN -> if (dark) ObsidianDark else ObsidianLight
    NovaPalette.CRYSTAL -> if (dark) CrystalDark else CrystalLight
}
