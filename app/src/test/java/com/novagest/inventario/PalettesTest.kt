package com.novagest.inventario

import androidx.compose.ui.graphics.Color
import com.novagest.inventario.ui.theme.NovaPalette
import com.novagest.inventario.ui.theme.novaColorScheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Pruebas de las paletas de la casa (V-07).
 *
 * Lo que no puede fallar: que un identificador viejo o desconocido no deje la app
 * sin colores, que cada paleta cambie de verdad el color de fondo, y que el
 * contraste mínimo entre texto y fondo se mantenga (una paleta «bonita» pero
 * ilegible es un fallo, no un gusto).
 */
class PalettesTest {

    @Test
    fun `hay cinco paletas y Nebula es la de siempre`() {
        assertEquals(5, NovaPalette.entries.size)
        assertEquals(NovaPalette.NEBULA, NovaPalette.from("nebula"))
        assertEquals(NovaPalette.NEBULA, NovaPalette.from(null))
        assertEquals(NovaPalette.NEBULA, NovaPalette.from(""))
        assertEquals(NovaPalette.NEBULA, NovaPalette.from("neon-rosa"))
    }

    @Test
    fun `cada identificador y su icono son los de la Web`() {
        assertEquals(listOf("nebula", "quantum", "aurora", "obsidian", "crystal"), NovaPalette.entries.map { it.id })
        assertEquals(listOf("✦", "🌌", "🔮", "🥂", "💎"), NovaPalette.entries.map { it.icon })
    }

    @Test
    fun `el identificador se lee sin importar mayusculas ni espacios`() {
        assertEquals(NovaPalette.QUANTUM, NovaPalette.from(" Quantum "))
        assertEquals(NovaPalette.CRYSTAL, NovaPalette.from("CRYSTAL"))
    }

    @Test
    fun `cada paleta cambia el fondo en claro y en oscuro`() {
        val claros = NovaPalette.entries.map { novaColorScheme(it, false).background }
        val oscuros = NovaPalette.entries.map { novaColorScheme(it, true).background }
        assertEquals("los fondos claros deben ser distintos entre sí", claros.size, claros.toSet().size)
        assertEquals("los fondos oscuros deben ser distintos entre sí", oscuros.size, oscuros.toSet().size)
        NovaPalette.entries.forEach { pal ->
            assertNotEquals("${pal.id} debe tener claro y oscuro diferentes",
                novaColorScheme(pal, false).background, novaColorScheme(pal, true).background)
        }
    }

    @Test
    fun `obsidian oscuro es de verdad oscuro y aurora claro de verdad claro`() {
        assertTrue(luminancia(novaColorScheme(NovaPalette.OBSIDIAN, true).background) < 0.1f)
        assertTrue(luminancia(novaColorScheme(NovaPalette.AURORA, false).background) > 0.85f)
    }

    @Test
    fun `todas las paletas mantienen un contraste legible`() {
        NovaPalette.entries.forEach { pal ->
            listOf(false, true).forEach { dark ->
                val c = novaColorScheme(pal, dark)
                val razon = contraste(c.onBackground, c.background)
                assertTrue("${pal.id} ${if (dark) "oscuro" else "claro"}: contraste texto/fondo $razon < 4.5",
                    razon >= 4.5)
                val razonPrimario = contraste(c.onPrimary, c.primary)
                assertTrue("${pal.id} ${if (dark) "oscuro" else "claro"}: botón primario ilegible ($razonPrimario)",
                    razonPrimario >= 4.5)
                val razonMenu = contraste(c.onSurface, c.surface)
                assertTrue("${pal.id} ${if (dark) "oscuro" else "claro"}: texto del menú ilegible ($razonMenu)",
                    razonMenu >= 4.5)
                val razonMenuSecundario = contraste(c.onSurfaceVariant, c.surface)
                assertTrue("${pal.id} ${if (dark) "oscuro" else "claro"}: texto secundario del menú ilegible ($razonMenuSecundario)",
                    razonMenuSecundario >= 4.5)
            }
        }
    }

    // --- utilidades de color (fórmula WCAG 2.x) ---
    private fun luminancia(c: Color): Float {
        fun canal(v: Float) = if (v <= 0.03928f) v / 12.92f else Math.pow(((v + 0.055f) / 1.055f).toDouble(), 2.4).toFloat()
        return 0.2126f * canal(c.red) + 0.7152f * canal(c.green) + 0.0722f * canal(c.blue)
    }

    private fun contraste(a: Color, b: Color): Float {
        val la = luminancia(a)
        val lb = luminancia(b)
        val (claro, oscuro) = if (la > lb) la to lb else lb to la
        return (claro + 0.05f) / (oscuro + 0.05f)
    }
}
