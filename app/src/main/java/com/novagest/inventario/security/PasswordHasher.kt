package com.novagest.inventario.security

import java.security.SecureRandom
import java.util.Base64
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/**
 * PBKDF2-HMAC-SHA256 endurecido a 600 000 iteraciones (OWASP 2026),
 * alineado con `server/novagest_server.py`. Mantiene verificación compatible
 * con hashes locales anteriores de 120 000 iteraciones.
 */
object PasswordHasher {
    const val ITERATIONS = 600_000
    private const val LEGACY_ITERATIONS = 120_000
    private const val KEY_LENGTH = 256
    private val random = SecureRandom()

    fun newSalt(): String {
        val bytes = ByteArray(16)
        random.nextBytes(bytes)
        return Base64.getEncoder().encodeToString(bytes)
    }

    fun hash(password: String, salt: String, iterations: Int = ITERATIONS): String {
        val spec = PBEKeySpec(
            password.toCharArray(),
            Base64.getDecoder().decode(salt),
            iterations,
            KEY_LENGTH
        )
        val skf = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        val derived = skf.generateSecret(spec).encoded
        spec.clearPassword()
        return Base64.getEncoder().encodeToString(derived)
    }

    fun verify(password: String, salt: String, expectedHash: String): Boolean {
        val current = hash(password, salt, ITERATIONS)
        if (constantTimeEquals(current, expectedHash)) return true
        val legacy = hash(password, salt, LEGACY_ITERATIONS)
        return constantTimeEquals(legacy, expectedHash)
    }

    private fun constantTimeEquals(a: String, b: String): Boolean {
        val x = a.toByteArray()
        val y = b.toByteArray()
        if (x.size != y.size) return false
        var r = 0
        for (i in x.indices) r = r or (x[i].toInt() xor y[i].toInt())
        return r == 0
    }
}
