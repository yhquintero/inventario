package com.novagest.keygen

import java.math.BigInteger
import java.security.AlgorithmParameters
import java.security.interfaces.ECKey
import java.security.spec.ECParameterSpec
import java.security.KeyFactory
import java.security.KeyPair
import java.security.KeyPairGenerator
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.PublicKey
import java.security.SecureRandom
import java.security.Signature
import java.security.spec.ECGenParameterSpec
import java.security.spec.PKCS8EncodedKeySpec
import java.security.spec.X509EncodedKeySpec
import java.text.SimpleDateFormat
import java.util.Base64
import java.util.Date
import java.util.Locale
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** Plazo de licencia: mismos identificadores, etiquetas y días que tools/generate_license.py. */
data class LicenseTerm(val id: String, val label: String, val days: Int, val type: String)

/** Contenido que se firma dentro de la clave. */
data class LicensePayload(
    val licenseId: String,
    val clientName: String,
    val product: String,
    val type: String,
    val issuedAt: Long,
    val expiresAt: Long,
    val maxUsers: Int,
    val maxDevices: Int,
    val features: List<String>
) {
    val isPermanent: Boolean get() = expiresAt == 0L

    fun expiresText(): String =
        if (isPermanent) "Permanente" else FMT.format(Date(expiresAt * 1000))

    fun daysLeft(nowSec: Long = System.currentTimeMillis() / 1000): Long =
        if (isPermanent) -1 else (expiresAt - nowSec) / 86_400

    companion object {
        private val FMT = SimpleDateFormat("dd/MM/yyyy", Locale.getDefault())
    }
}

/**
 * Emisión y verificación de claves de licencia de NovaGest:
 *   1. Formato clásico `NG-<b64>.<sig>` (HMAC-SHA256 simétrico).
 *   2. Formato asimétrico `NG2-<b64>.<sig>` (Curva Elíptica ECDSA P-256 / secp256r1
 *      con firma IEEE P1363 `r||s` de 64 bytes, idéntico a `server/tls_ecc.py`).
 */
object LicenseKeyEngine {

    val TERMS = listOf(
        LicenseTerm("DIA", "1 día", 1, "FULL"),
        LicenseTerm("SEMANA", "1 semana", 7, "FULL"),
        LicenseTerm("MES", "1 mes", 30, "FULL"),
        LicenseTerm("TRIMESTRE", "3 meses", 90, "FULL"),
        LicenseTerm("SEMESTRE", "6 meses", 180, "FULL"),
        LicenseTerm("ANIO", "1 año", 365, "FULL"),
        LicenseTerm("DOS_ANIOS", "2 años", 730, "FULL"),
        LicenseTerm("PERMANENTE", "Permanente", 0, "LIFETIME")
    )

    val TYPES = listOf("TRIAL", "FULL", "ENTERPRISE", "LIFETIME")

    private val random = SecureRandom()

    fun newLicenseId(): String {
        val bytes = ByteArray(8)
        random.nextBytes(bytes)
        return bytes.joinToString("") { "%02X".format(it.toInt() and 0xFF) }
    }

    fun newPayload(
        clientName: String,
        product: String,
        term: LicenseTerm,
        type: String,
        maxUsers: Int,
        maxDevices: Int,
        features: List<String>,
        now: Long = System.currentTimeMillis() / 1000
    ): LicensePayload = LicensePayload(
        licenseId = newLicenseId(),
        clientName = clientName.trim().ifBlank { "NovaGest" },
        product = product.trim().ifBlank { "NovaGest" },
        type = type,
        issuedAt = now,
        expiresAt = if (term.days == 0) 0L else now + term.days * 86_400L,
        maxUsers = maxUsers,
        maxDevices = maxDevices,
        features = features.ifEmpty { listOf("*") }
    )

    fun secretBytes(input: String): ByteArray {
        val raw = input.trim()
        require(raw.isNotEmpty()) { "El secreto de firma está vacío." }
        val padded = if (raw.length % 4 == 0) raw else raw + "=".repeat(4 - raw.length % 4)
        val decoded = runCatching { Base64.getUrlDecoder().decode(padded) }.getOrNull()
        return if (decoded != null && decoded.size == 32) decoded else raw.toByteArray(Charsets.UTF_8)
    }

    /** Clave simétrica `NG-` (HMAC-SHA256). */
    fun createKey(payload: LicensePayload, secret: ByteArray): String = "NG-" + createToken(payload, secret)

    fun createToken(payload: LicensePayload, secret: ByteArray): String {
        val b64 = b64url(payload.toJson(version = 1).toByteArray(Charsets.UTF_8))
        return "$b64.${sign(b64, secret)}"
    }

    /** Reject any curve other than the exact P-256 parameters, not just a 256-bit key. */
    private fun requireP256(key: java.security.Key) {
        val actual = (key as? ECKey)?.params ?: error("Se requiere una clave EC P-256.")
        val parameters = AlgorithmParameters.getInstance("EC")
        parameters.init(ECGenParameterSpec("secp256r1"))
        val expected = parameters.getParameterSpec(ECParameterSpec::class.java)
        require(actual.curve == expected.curve && actual.generator == expected.generator &&
            actual.order == expected.order && actual.cofactor == expected.cofactor) {
            "La autoridad de firma debe usar exclusivamente P-256."
        }
    }

    /** Genera un nuevo par de claves ECDSA P-256 (secp256r1) para firmar licencias `NG2-`. */
    fun newEccKeyPair(): KeyPair {
        val kpg = KeyPairGenerator.getInstance("EC")
        kpg.initialize(ECGenParameterSpec("secp256r1"), random)
        return kpg.generateKeyPair()
    }

    fun parsePrivateKeyPem(pem: String): PrivateKey {
        val body = pem.lines().filterNot { it.startsWith("-----") }.joinToString("").trim()
        val der = Base64.getDecoder().decode(body)
        return KeyFactory.getInstance("EC").generatePrivate(PKCS8EncodedKeySpec(der)).also { requireP256(it) }
    }

    fun parsePublicKeyPem(pem: String): PublicKey {
        val body = pem.lines().filterNot { it.startsWith("-----") }.joinToString("").trim()
        val der = Base64.getDecoder().decode(body)
        return KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(der)).also { requireP256(it) }
    }

    /** Emite una licencia asimétrica `NG2-` firmada con ECDSA P-256 (IEEE P1363 `r||s` 64 bytes). */
    fun createEccKey(payload: LicensePayload, privateKey: PrivateKey): String {
        requireP256(privateKey)
        val b64 = b64url(payload.toJson(version = 2, sigAlg = "ECDSA-P256").toByteArray(Charsets.UTF_8))
        val signer = Signature.getInstance("SHA256withECDSA")
        signer.initSign(privateKey, random)
        signer.update(b64.toByteArray(Charsets.US_ASCII))
        val rawRs = derToP1363(signer.sign(), 32)
        return "NG2-$b64.${b64url(rawRs)}"
    }

    /** Verifica una clave `NG2-` usando únicamente la clave pública ECDSA P-256. */
    fun verifyEcc(rawKey: String, publicKey: PublicKey): Result<LicensePayload> = runCatching {
        requireP256(publicKey)
        var t = rawKey.filterNot { it.isWhitespace() }
        require(t.startsWith("NG2-", ignoreCase = true)) { "Se esperaba prefijo NG2- para verificación ECC." }
        t = t.substring(4)
        val dot = t.lastIndexOf('.')
        require(dot > 0) { "La clave ECC no contiene separador de firma." }
        val b64 = t.substring(0, dot).filter { it.isLetterOrDigit() || it == '-' || it == '_' }
        val sig = t.substring(dot + 1).filter { it.isLetterOrDigit() || it == '-' || it == '_' }
        val rawSig = b64urlDecode(sig)
        require(rawSig.size == 64) { "Firma ECDSA P-256 inválida (${rawSig.size} bytes; se esperaban 64)." }
        val verifier = Signature.getInstance("SHA256withECDSA")
        verifier.initVerify(publicKey)
        verifier.update(b64.toByteArray(Charsets.US_ASCII))
        require(verifier.verify(p1363ToDer(rawSig))) {
            "Firma ECDSA P-256 inválida: la clave no fue emitida por la autoridad autorizada."
        }
        parsePayloadJson(String(b64urlDecode(b64), Charsets.UTF_8))
    }

    /** Comprueba la firma HMAC-SHA256 y devuelve el contenido. */
    fun verify(rawKey: String, secret: ByteArray): Result<LicensePayload> = runCatching {
        var t = rawKey.filterNot { it.isWhitespace() }
        if (t.startsWith("NG-", ignoreCase = true)) t = t.substring(3)
        else if (t.startsWith("CP-", ignoreCase = true)) t = t.substring(3)

        val dot = t.lastIndexOf('.')
        require(dot > 0) { "La clave no tiene el formato esperado (falta el punto entre datos y firma)." }

        val b64 = t.substring(0, dot).filter { it.isLetterOrDigit() || it == '-' || it == '_' }
        val sig = t.substring(dot + 1).filter { it.isLetterOrDigit() || it == '-' || it == '_' }
        require(b64.isNotEmpty() && sig.isNotEmpty()) { "La clave está incompleta." }

        val expected = sign(b64, secret)
        require(MessageDigest.isEqual(expected.toByteArray(), sig.toByteArray())) {
            "La firma no coincide: esta clave no se emitió con el secreto cargado."
        }

        parsePayloadJson(String(b64urlDecode(b64), Charsets.UTF_8))
    }

    private fun parsePayloadJson(json: String): LicensePayload {
        fun str(key: String): String {
            val m = Regex("\"$key\"\\s*:\\s*\"((?:\\\\.|[^\"\\\\])*)\"").find(json) ?: return ""
            return unescapeJsonString(m.groupValues[1])
        }
        fun num(key: String, def: Long = 0L): Long {
            val m = Regex("\"$key\"\\s*:\\s*(-?\\d+)").find(json) ?: return def
            return m.groupValues[1].toLongOrNull() ?: def
        }
        val featBlock = Regex("\"features\"\\s*:\\s*\\[(.*?)]").find(json)?.groupValues?.get(1) ?: ""
        val feats = Regex("\"((?:\\\\.|[^\"\\\\])*)\"").findAll(featBlock)
            .map { unescapeJsonString(it.groupValues[1]) }
            .toList()
            .ifEmpty { listOf("*") }
        return LicensePayload(
            licenseId = str("license_id"),
            clientName = str("client_name"),
            product = str("product"),
            type = str("type"),
            issuedAt = num("issued_at"),
            expiresAt = num("expires_at"),
            maxUsers = num("max_users").toInt(),
            maxDevices = num("max_devices").toInt(),
            features = feats
        )
    }

    private fun unescapeJsonString(raw: String): String = buildString(raw.length) {
        var i = 0
        while (i < raw.length) {
            val c = raw[i]
            if (c == '\\' && i + 1 < raw.length) {
                when (val next = raw[i + 1]) {
                    '"', '\\', '/' -> { append(next); i += 2 }
                    'n' -> { append('\n'); i += 2 }
                    'r' -> { append('\r'); i += 2 }
                    't' -> { append('\t'); i += 2 }
                    'b' -> { append('\b'); i += 2 }
                    'f' -> { append('\u000C'); i += 2 }
                    'u' -> if (i + 5 < raw.length) {
                        append(raw.substring(i + 2, i + 6).toInt(16).toChar())
                        i += 6
                    } else { append(c); i++ }
                    else -> { append(next); i += 2 }
                }
            } else {
                append(c)
                i++
            }
        }
    }

    fun whatsappMessage(key: String, payload: LicensePayload, term: LicenseTerm): String = buildString {
        appendLine("🔐 Tu Licencia de NovaGest ya está lista.")
        appendLine()
        appendLine("👤 Usuario: ${payload.clientName}")
        appendLine("📅 Plan: ${term.label} · ${payload.type}")
        appendLine("⏳ Vigencia: ${payload.expiresText()}")
        appendLine()
        appendLine("Pega esta clave en la App en «Licencia de uso → Activar licencia»:")
        appendLine()
        append(key)
    }

    // ---------------------------------------------------------------- interno

    private fun LicensePayload.toJson(version: Int = 1, sigAlg: String? = null): String = buildString {
        append("{\"client_name\":").append(quote(clientName))
        append(",\"expires_at\":").append(expiresAt)
        append(",\"features\":[").append(features.joinToString(",") { quote(it) }).append(']')
        append(",\"issued_at\":").append(issuedAt)
        append(",\"license_id\":").append(quote(licenseId))
        append(",\"max_devices\":").append(maxDevices)
        append(",\"max_users\":").append(maxUsers)
        append(",\"product\":").append(quote(product))
        if (sigAlg != null) append(",\"sig_alg\":").append(quote(sigAlg))
        append(",\"type\":").append(quote(type))
        append(",\"version\":").append(version).append('}')
    }

    private fun derToP1363(der: ByteArray, partLen: Int): ByteArray {
        require(der.size >= 8 && der[0] == 0x30.toByte()) { "Firma DER inválida." }
        var idx = 2
        if (der[1].toInt() and 0x80 != 0) idx += (der[1].toInt() and 0x7F)
        require(der[idx] == 0x02.toByte()) { "Falta entero R en firma DER." }
        val rLen = der[idx + 1].toInt() and 0xFF
        val rBytes = der.copyOfRange(idx + 2, idx + 2 + rLen)
        idx += 2 + rLen
        require(der[idx] == 0x02.toByte()) { "Falta entero S en firma DER." }
        val sLen = der[idx + 1].toInt() and 0xFF
        val sBytes = der.copyOfRange(idx + 2, idx + 2 + sLen)
        val out = ByteArray(partLen * 2)
        copyUnsignedBigInt(rBytes, out, 0, partLen)
        copyUnsignedBigInt(sBytes, out, partLen, partLen)
        return out
    }

    private fun copyUnsignedBigInt(src: ByteArray, dst: ByteArray, dstOffset: Int, len: Int) {
        val clean = if (src.size > len && src[0] == 0.toByte()) src.copyOfRange(1, src.size) else src
        require(clean.size <= len) { "Componente ECDSA excede $len bytes." }
        System.arraycopy(clean, 0, dst, dstOffset + (len - clean.size), clean.size)
    }

    private fun p1363ToDer(raw: ByteArray): ByteArray {
        val half = raw.size / 2
        val rDer = BigInteger(1, raw.copyOfRange(0, half)).toByteArray()
        val sDer = BigInteger(1, raw.copyOfRange(half, raw.size)).toByteArray()
        val seqLen = 2 + rDer.size + 2 + sDer.size
        val out = ByteArray(2 + seqLen)
        out[0] = 0x30
        out[1] = seqLen.toByte()
        out[2] = 0x02
        out[3] = rDer.size.toByte()
        System.arraycopy(rDer, 0, out, 4, rDer.size)
        val sPos = 4 + rDer.size
        out[sPos] = 0x02
        out[sPos + 1] = sDer.size.toByte()
        System.arraycopy(sDer, 0, out, sPos + 2, sDer.size)
        return out
    }

    private fun quote(s: String): String = buildString {
        append('"')
        for (c in s) {
            when {
                c == '"' -> append("\\\"")
                c == '\\' -> append("\\\\")
                c == '\n' -> append("\\n")
                c == '\r' -> append("\\r")
                c == '\t' -> append("\\t")
                c == '\b' -> append("\\b")
                c == '\u000C' -> append("\\f")
                c < ' ' -> append("\\u%04x".format(c.code))
                else -> append(c)
            }
        }
        append('"')
    }

    private fun sign(b64: String, secret: ByteArray): String {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(secret, "HmacSHA256"))
        return b64url(mac.doFinal(b64.toByteArray(Charsets.UTF_8)))
    }

    private fun b64url(bytes: ByteArray): String =
        Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)

    private fun b64urlDecode(s: String): ByteArray {
        val padded = if (s.length % 4 == 0) s else s + "=".repeat(4 - s.length % 4)
        return Base64.getUrlDecoder().decode(padded)
    }
}
