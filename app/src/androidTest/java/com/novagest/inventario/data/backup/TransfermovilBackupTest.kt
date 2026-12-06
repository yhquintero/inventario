package com.novagest.inventario.data.backup

import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.spec.SecretKeySpec

@RunWith(AndroidJUnit4::class)
class TransfermovilBackupTest {
    private fun digest(algorithm: String, bytes: ByteArray) = MessageDigest.getInstance(algorithm).digest(bytes)
    private fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it) }
    private fun encrypt(value: String, key: ByteArray): ByteArray {
        val cipher = Cipher.getInstance("AES/ECB/PKCS5Padding")
        cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key, "AES"))
        return cipher.doFinal(value.toByteArray(Charsets.UTF_8))
    }
    private fun encryptedField(value: String): String {
        val key = digest("SHA-256", "708091521823824654864548452244".toByteArray(Charsets.US_ASCII))
        return Base64.encodeToString(encrypt(value, key), Base64.NO_WRAP)
    }

    private fun fixture(): String {
        val keyPart = "K".repeat(128)
        val json = JSONObject()
            .put("version_apk", "fixture")
            .put("fecha_exp", "2026-12-06")
            .put("datos", JSONArray()
                .put(JSONObject().put("tabla", "MCBank").put("dataJSON", JSONArray()
                    .put(JSONObject().put("alias", "Cuenta fixture").put("cuenta", encryptedField("1234567890123456"))
                        .put("tipo_moneda", "CUP").put("agencia", "01").put("movil_notificar", "5551111")))
                .put(JSONObject().put("tabla", "CuentaBanco").put("dataJSON", JSONArray()
                    .put(JSONObject().put("descripcion", "Proveedor fixture").put("cuenta", encryptedField("987654321098"))
                        .put("movil", "5552222")))
                .put(JSONObject().put("tabla", "RecordSMS").put("dataJSON", JSONArray().put("OTP MUST NOT EXPORT"))))
            .toString()
        val hash = hex(digest("SHA-512", json.toByteArray(Charsets.UTF_8)))
        val outerKey = digest("SHA-256", keyPart.toByteArray(Charsets.US_ASCII))
        val ciphertext = encrypt(json, outerKey)
        return keyPart + hash + Base64.encodeToString(ciphertext, Base64.NO_WRAP)
    }

    @Test fun `parses verified transfermovil envelope and ignores SMS`() {
        val result = TransfermovilImport.parse(fixture().toByteArray(Charsets.UTF_8))
        assertEquals(1, result.ownAccounts.size)
        assertEquals("1234567890123456", result.ownAccounts.single().accountNumber)
        assertEquals(1, result.beneficiaries.size)
        assertEquals("987654321098", result.beneficiaries.single().accountNumber)
        val exported = result.toJson().toString()
        assertTrue(!exported.contains("OTP MUST NOT EXPORT"))
        assertEquals(TRANSFERMOVIL_SCHEMA, JSONObject(exported).getString("schema"))
        val roundTrip = TransfermovilImport.parse(exported.toByteArray(Charsets.UTF_8))
        assertEquals(result.ownAccounts, roundTrip.ownAccounts)
        assertEquals(result.beneficiaries, roundTrip.beneficiaries)
    }

    @Test fun `rejects tampering and unrelated json`() {
        val original = fixture()
        val damaged = original.dropLast(4) + "AAAA"
        assertThrows(IllegalArgumentException::class.java) { TransfermovilImport.parse(damaged.toByteArray()) }
        assertThrows(IllegalArgumentException::class.java) {
            TransfermovilImport.parse("{\"schema\":\"wrong\"}".toByteArray())
        }
    }
}
