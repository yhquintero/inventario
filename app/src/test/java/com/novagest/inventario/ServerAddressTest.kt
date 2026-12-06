package com.novagest.inventario

import com.novagest.inventario.data.sync.ServerAddress
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Pruebas de la dirección del servidor (M-03).
 *
 * Lo importante: una dirección pública nunca queda en HTTP en claro y ninguna
 * credencial escrita por error acaba guardada en la configuración.
 */
class ServerAddressTest {

    @Test
    fun `una direccion sin esquema usa HTTPS`() {
        assertEquals("https://tienda.ejemplo.com", ServerAddress.normalizar("tienda.ejemplo.com"))
        assertEquals("https://192.168.1.20:8443", ServerAddress.normalizar("192.168.1.20:8443/"))
    }

    @Test
    fun `HTTPS se conserva tal cual`() {
        assertEquals("https://tienda.ejemplo.com", ServerAddress.normalizar("https://tienda.ejemplo.com/"))
        assertEquals("https://tienda.ejemplo.com:8443", ServerAddress.normalizar("https://tienda.ejemplo.com:8443/"))
    }

    @Test
    fun `HTTP en una direccion publica se eleva a HTTPS`() {
        assertEquals("https://tienda.ejemplo.com", ServerAddress.normalizar("http://tienda.ejemplo.com"))
        assertEquals("https://8.8.8.8", ServerAddress.normalizar("http://8.8.8.8"))
    }

    @Test
    fun `HTTP en la red local se respeta para pruebas con mkcert`() {
        assertEquals("http://192.168.1.50:8787", ServerAddress.normalizar("http://192.168.1.50:8787/"))
        assertEquals("http://10.0.0.7", ServerAddress.normalizar("http://10.0.0.7"))
        assertEquals("http://172.16.4.9", ServerAddress.normalizar("http://172.16.4.9"))
        assertEquals("http://172.31.0.2", ServerAddress.normalizar("http://172.31.0.2"))
        // Sin esquema se asume HTTPS: el instalador de NovaGest sirve HTTPS también en la LAN.
        assertEquals("https://localhost:8787", ServerAddress.normalizar("localhost:8787"))
        assertEquals("https://192.168.1.50:8787", ServerAddress.normalizar("192.168.1.50:8787"))
    }

    @Test
    fun `una IP publica que empieza por 172 pero no es privada no se acepta por HTTP`() {
        assertEquals("https://172.32.0.1", ServerAddress.normalizar("http://172.32.0.1"))
        assertEquals("https://172.15.0.1", ServerAddress.normalizar("http://172.15.0.1"))
    }

    @Test
    fun `las credenciales incrustadas se descartan`() {
        assertEquals("https://tienda.ejemplo.com", ServerAddress.normalizar("https://admin:secreto@tienda.ejemplo.com"))
    }

    @Test
    fun `la ruta y la consulta se descartan`() {
        assertEquals("https://tienda.ejemplo.com", ServerAddress.normalizar("https://tienda.ejemplo.com/api/state?x=1"))
    }

    @Test
    fun `una entrada vacia o invalida devuelve cadena vacia`() {
        assertEquals("", ServerAddress.normalizar("   "))
        assertEquals("", ServerAddress.normalizar("https://"))
        assertEquals("", ServerAddress.normalizar("http://"))
    }

    @Test
    fun `esLocal reconoce solo rangos privados`() {
        assertTrue(ServerAddress.esLocal("192.168.0.10"))
        assertTrue(ServerAddress.esLocal("10.1.2.3"))
        assertTrue(ServerAddress.esLocal("127.0.0.1"))
        assertTrue(ServerAddress.esLocal("::1"))
        assertFalse(ServerAddress.esLocal("tienda.ejemplo.com"))
        assertFalse(ServerAddress.esLocal("172.32.1.1"))
    }
}
