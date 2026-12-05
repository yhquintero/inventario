package com.novagest.inventario.security

import android.content.Context
import java.net.InetAddress
import java.net.Socket
import java.net.URL
import java.security.MessageDigest
import java.security.cert.X509Certificate
import java.security.interfaces.ECPublicKey
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLPeerUnverifiedException
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory

/**
 * Seguridad de transporte TLS con Criptografía de Curva Elíptica (ECC: ECDHE + ECDSA P-256/P-384)
 * y anclaje de clave pública SPKI SHA-256 (`sha256/<base64>`).
 *
 * - Prioriza TLS 1.3 y suites AEAD con intercambio efímero ECDHE (X25519 / secp256r1 / secp384r1)
 *   para confidencialidad hacia adelante (Perfect Forward Secrecy).
 * - Calcula el pin SPKI SHA-256 sobre `cert.publicKey.encoded` (idéntico a `tls_ecc.spki_sha256_pin`
 *   del servidor Python), funcionando tanto con claves ECDSA P-256/P-384 como RSA.
 */
object CertificatePinning {

    private val PREFERRED_PROTOCOLS = arrayOf("TLSv1.3", "TLSv1.2")

    private val PREFERRED_ECC_CIPHERS = listOf(
        "TLS_AES_256_GCM_SHA384",
        "TLS_CHACHA20_POLY1305_SHA256",
        "TLS_AES_128_GCM_SHA256",
        "TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384",
        "TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256",
        "TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256",
        "TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384",
        "TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256",
        "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256"
    )

    private val eccSocketFactory: SSLSocketFactory by lazy {
        val sslContext = SSLContext.getInstance("TLS")
        sslContext.init(null, null, null)
        EccTlsSocketFactory(sslContext.socketFactory)
    }

    private fun esLocal(host: String): Boolean {
        if (host == "localhost" || host.startsWith("127.") || host.startsWith("192.168.")) return true
        if (host.startsWith("10.") || host.startsWith("172.")) {
            val segundo = host.split('.').getOrNull(1)?.toIntOrNull() ?: return false
            return segundo in 16..31
        }
        return false
    }

    fun cargarPins(context: Context): Set<String> = try {
        context.assets.open("pins.txt").bufferedReader().useLines { lines ->
            lines.map { it.trim() }.filter { it.isNotEmpty() && !it.startsWith("#") }.toSet()
        }
    } catch (_: Exception) {
        emptySet()
    }

    fun pinDe(cert: X509Certificate): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(cert.publicKey.encoded)
        return "sha256/" + java.util.Base64.getEncoder().encodeToString(digest)
    }

    fun esCertificadoEcc(cert: X509Certificate): Boolean = cert.publicKey is ECPublicKey

    /** Endurece el socket TLS con preferencia ECDHE/TLS 1.3 antes del handshake. */
    fun configurarEcc(conn: HttpsURLConnection) {
        runCatching { conn.sslSocketFactory = eccSocketFactory }
    }

    /** Endurece TLS ECC y aplica pinning SPKI SHA-256 a hosts públicos si `assets/pins.txt` define pins. */
    fun aplicar(context: Context, conn: HttpsURLConnection): Boolean {
        configurarEcc(conn)
        val url = URL(conn.url.toString())
        if (esLocal(url.host)) return false
        val pins = cargarPins(context)
        if (pins.isEmpty()) return false
        val chain = try {
            conn.connect()
            conn.serverCertificates.filterIsInstance<X509Certificate>()
        } catch (_: SSLPeerUnverifiedException) {
            return false
        }
        check(chain.any { pinDe(it) in pins }) {
            "Certificado TLS no coincide con los pins SPKI SHA-256 configurados para ${url.host}"
        }
        return true
    }

    private class EccTlsSocketFactory(private val delegate: SSLSocketFactory) : SSLSocketFactory() {
        override fun getDefaultCipherSuites(): Array<String> = delegate.defaultCipherSuites
        override fun getSupportedCipherSuites(): Array<String> = delegate.supportedCipherSuites

        private fun harden(socket: Socket): Socket {
            if (socket is SSLSocket) {
                val supportedProtocols = socket.supportedProtocols.toSet()
                val protocols = PREFERRED_PROTOCOLS.filter { it in supportedProtocols }.toTypedArray()
                if (protocols.isNotEmpty()) socket.enabledProtocols = protocols

                val supportedCiphers = socket.supportedCipherSuites.toSet()
                val ciphers = PREFERRED_ECC_CIPHERS.filter { it in supportedCiphers }.toTypedArray()
                if (ciphers.isNotEmpty()) socket.enabledCipherSuites = ciphers
            }
            return socket
        }

        override fun createSocket(s: Socket?, host: String?, port: Int, autoClose: Boolean): Socket =
            harden(delegate.createSocket(s, host, port, autoClose))

        override fun createSocket(host: String?, port: Int): Socket =
            harden(delegate.createSocket(host, port))

        override fun createSocket(host: String?, port: Int, localHost: InetAddress?, localPort: Int): Socket =
            harden(delegate.createSocket(host, port, localHost, localPort))

        override fun createSocket(host: InetAddress?, port: Int): Socket =
            harden(delegate.createSocket(host, port))

        override fun createSocket(address: InetAddress?, port: Int, localAddress: InetAddress?, localPort: Int): Socket =
            harden(delegate.createSocket(address, port, localAddress, localPort))
    }
}
