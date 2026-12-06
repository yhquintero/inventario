package com.novagest.inventario.data.sync

/**
 * Normalización de la dirección del servidor (función pura, sin Android).
 *
 * Reglas:
 *  - se acepta `http://` **solo** en equipos de la red local (localhost, 10/8,
 *    172.16–31, 192.168/16), donde puede convivir un servidor de pruebas con
 *    mkcert; en una dirección pública se fuerza `https://` porque por ahí viajan
 *    la sesión y los datos del negocio;
 *  - se descarta cualquier usuario/contraseña incrustado en la URL
 *    (`https://user:pass@host`), que acabaría en registros y copias;
 *  - se descarta cualquier ruta, consulta o fragmento: la base es solo el origen;
 *  - una entrada inválida devuelve cadena vacía (la pantalla de ajustes lo avisa).
 */
object ServerAddress {

    private val RED_PRIVADA_172 = Regex("^172\\.(1[6-9]|2\\d|3[01])\\.")

    fun esLocal(host: String): Boolean {
        val h = host.lowercase()
        return h == "localhost" || h.startsWith("127.") || h.startsWith("192.168.") ||
            h.startsWith("10.") || RED_PRIVADA_172.containsMatchIn(h) ||
            h == "::1" || h == "[::1]"
    }

    fun normalizar(url: String): String {
        val base = url.trim().trimEnd('/')
        if (base.isEmpty()) return ""
        val conEsquema = if (base.startsWith("http", ignoreCase = true)) base else "https://$base"
        return try {
            val parsed = java.net.URI(conEsquema)
            val host = parsed.host?.lowercase()?.takeIf { it.isNotBlank() } ?: return ""
            // Sin esquema se asume HTTPS (el instalador sirve HTTPS incluso en la LAN).
            // Un `http://` explícito solo sobrevive si el equipo es de la red local;
            // en una dirección pública se eleva a HTTPS porque por ahí viaja la sesión.
            val esquema = if (parsed.scheme.equals("https", true) || !esLocal(host)) "https" else "http"
            val puerto = if (parsed.port > 0) ":${parsed.port}" else ""
            "$esquema://$host$puerto"
        } catch (_: Exception) {
            ""
        }
    }
}
