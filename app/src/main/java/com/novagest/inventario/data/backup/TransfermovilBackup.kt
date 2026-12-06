package com.novagest.inventario.data.backup

import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.nio.charset.Charset
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.spec.SecretKeySpec

private const val MAX_BYTES = 5 * 1024 * 1024
private const val FIELD_KEY = "708091521823824654864548452244" // nosec: clave fija heredada, solo para descifrar formato TRM importado; nunca cifrar datos nuevos con ella.
const val TRANSFERMOVIL_SCHEMA = "novagest.transfermovil-import.v1"

internal data class TransfermovilOwnAccount(
    val alias: String,
    val accountNumber: String,
    val currency: String,
    val branch: String,
    val notificationMobile: String
)

internal data class TransfermovilBeneficiary(
    val displayName: String,
    val accountNumber: String,
    val mobile: String
)

internal data class TransfermovilImport(
    val ownAccounts: List<TransfermovilOwnAccount>,
    val beneficiaries: List<TransfermovilBeneficiary>,
    val unreadable: Int,
    val sourceAppVersion: String = "",
    val sourceExportedAt: String = ""
) {
    fun toJson(): JSONObject {
        val own = JSONArray()
        ownAccounts.forEach { own.put(JSONObject().put("type", "own_card").put("alias", it.alias)
            .put("account_number", it.accountNumber).put("currency", it.currency).put("branch", it.branch)
            .put("notification_mobile", it.notificationMobile)) }
        val people = JSONArray()
        beneficiaries.forEach { people.put(JSONObject().put("type", "beneficiary").put("display_name", it.displayName)
            .put("account_number", it.accountNumber).put("mobile", it.mobile)) }
        return JSONObject().put("schema", TRANSFERMOVIL_SCHEMA)
            .put("source", "Transfermóvil local backup; SHA-512 verified")
            .put("source_app_version", sourceAppVersion).put("source_exported_at", sourceExportedAt)
            .put("own_accounts", own).put("beneficiaries", people).put("unreadable", unreadable)
    }

    companion object {
        fun parse(bytes: ByteArray): TransfermovilImport {
            require(bytes.size <= MAX_BYTES) { "El archivo supera el límite de 5 MB." }
            val text = bytes.toString(Charsets.UTF_8).removePrefix("\uFEFF").trim()
            require(text.isNotEmpty()) { "Archivo vacío." }
            return if (text.startsWith("{")) parseInterchange(JSONObject(text)) else parseTrm(text)
        }

        private fun parseInterchange(doc: JSONObject): TransfermovilImport {
            require(doc.optString("schema") == TRANSFERMOVIL_SCHEMA) { "Formato JSON de NovaGest desconocido." }
            val ownJson = doc.optJSONArray("own_accounts") ?: throw IllegalArgumentException("Falta la lista de cuentas propias.")
            val beneficiariesJson = doc.optJSONArray("beneficiaries") ?: throw IllegalArgumentException("Falta la lista de beneficiarios.")
            require(ownJson.length() <= 500 && beneficiariesJson.length() <= 500) { "El archivo contiene demasiadas filas." }
            val own = mutableListOf<TransfermovilOwnAccount>()
            for (i in 0 until ownJson.length()) {
                val row = ownJson.optJSONObject(i) ?: throw IllegalArgumentException("Fila de cuenta inválida.")
                val account = row.optString("account_number")
                require(account.matches(Regex("\\d{16}"))) { "Número de cuenta propia inválido." }
                own += TransfermovilOwnAccount(row.safeText("alias"), account, row.safeText("currency", 8).uppercase(),
                    row.safeText("branch", 40), row.safeText("notification_mobile", 32))
            }
            val beneficiaries = mutableListOf<TransfermovilBeneficiary>()
            for (i in 0 until beneficiariesJson.length()) {
                val row = beneficiariesJson.optJSONObject(i) ?: throw IllegalArgumentException("Fila de beneficiario inválida.")
                val account = row.optString("account_number")
                require(account.matches(Regex("\\d{8,20}"))) { "Número de cuenta beneficiaria inválido." }
                beneficiaries += TransfermovilBeneficiary(row.safeText("display_name"), account, row.safeText("mobile", 32))
            }
            require(own.isNotEmpty() || beneficiaries.isNotEmpty()) { "El archivo no contiene cuentas reconocibles." }
            return TransfermovilImport(own, beneficiaries, doc.optInt("unreadable", 0).coerceIn(0, 1000),
                doc.safeText("source_app_version", 32), doc.safeText("source_exported_at", 80))
        }

        private fun parseTrm(text: String): TransfermovilImport {
            val packed = text.filterNot(Char::isWhitespace)
            require(packed.length > 256) { "Respaldo TRM incompleto." }
            val keyText = packed.substring(0, 128)
            val expectedHash = packed.substring(128, 256)
            require(keyText.all { it.code in 0x21..0x7e } && expectedHash.matches(Regex("[0-9a-f]{128}"))) {
                "La cabecera del respaldo TRM no es válida."
            }
            val encrypted = Base64.decode(packed.substring(256), Base64.DEFAULT)
            val clear = aesEcbDecrypt(encrypted, sha256(keyText.toByteArray(Charsets.US_ASCII)))
            val jsonText = clear.toString(Charsets.UTF_8)
            val actualHash = hex(MessageDigest.getInstance("SHA-512").digest(jsonText.toByteArray(Charsets.UTF_8)))
            require(MessageDigest.isEqual(expectedHash.toByteArray(Charsets.US_ASCII), actualHash.toByteArray(Charsets.US_ASCII))) {
                "La huella SHA-512 no coincide; no se importó nada."
            }
            val doc = JSONObject(jsonText)
            val tables = doc.optJSONArray("datos") ?: throw IllegalArgumentException("No se reconoce el respaldo de Transfermóvil.")
            val fieldKey = sha256(FIELD_KEY.toByteArray(Charsets.US_ASCII))
            fun rows(name: String): JSONArray {
                for (i in 0 until tables.length()) {
                    val table = tables.optJSONObject(i) ?: continue
                    if (table.optString("tabla") != name) continue
                    val data = table.opt("dataJSON")
                    return when (data) {
                        is JSONArray -> data
                        is String -> JSONArray(data)
                        else -> JSONArray()
                    }
                }
                return JSONArray()
            }
            fun decryptNumber(encoded: String, own: Boolean = false): String {
                val raw = Base64.decode(encoded, Base64.DEFAULT)
                val number = aesEcbDecrypt(raw, fieldKey).toString(Charsets.UTF_8)
                require(number.matches(if (own) Regex("\\d{16}") else Regex("\\d{8,20}")))
                return number
            }
            var unreadable = 0
            val ownAccounts = mutableListOf<TransfermovilOwnAccount>()
            val ownRows = rows("MCBank")
            require(ownRows.length() <= 500) { "Demasiadas filas en el respaldo." }
            for (i in 0 until ownRows.length()) {
                val row = ownRows.optJSONObject(i)
                if (row == null) { unreadable++; continue }
                try {
                    ownAccounts += TransfermovilOwnAccount(row.safeText("alias"), decryptNumber(row.optString("cuenta"), true),
                        row.safeText("tipo_moneda", 8).uppercase(), row.safeText("agencia", 40), row.safeText("movil_notificar", 32))
                } catch (_: Exception) { unreadable++ }
            }
            val plainCards = rows("TarjetaPropia")
            require(plainCards.length() <= 500) { "Demasiadas filas en el respaldo." }
            for (i in 0 until plainCards.length()) {
                val row = plainCards.optJSONObject(i)
                if (row == null) { unreadable++; continue }
                val pan = row.safeText("serie", 32).replace(Regex("[-\\s]"), "")
                if (pan.matches(Regex("\\d{16}"))) ownAccounts += TransfermovilOwnAccount(row.safeText("descripcion"), pan,
                    row.safeText("tipo_moneda", 8).uppercase(), "", "") else unreadable++
            }
            val beneficiaries = mutableListOf<TransfermovilBeneficiary>()
            val recipientRows = rows("CuentaBanco")
            require(recipientRows.length() <= 500) { "Demasiadas filas en el respaldo." }
            for (i in 0 until recipientRows.length()) {
                val row = recipientRows.optJSONObject(i)
                if (row == null) { unreadable++; continue }
                try {
                    beneficiaries += TransfermovilBeneficiary(row.safeText("descripcion"), decryptNumber(row.optString("cuenta")),
                        row.safeText("movil", 32))
                } catch (_: Exception) { unreadable++ }
            }
            require(ownAccounts.isNotEmpty() || beneficiaries.isNotEmpty()) { "No se encontraron cuentas propias ni beneficiarios." }
            return TransfermovilImport(ownAccounts, beneficiaries, unreadable.coerceAtMost(1000),
                doc.optString("version_apk"), doc.optString("fecha_exp"))
        }

        private fun aesEcbDecrypt(ciphertext: ByteArray, key: ByteArray): ByteArray {
            require(ciphertext.isNotEmpty() && ciphertext.size % 16 == 0) { "Bloques cifrados inválidos." }
            val cipher = Cipher.getInstance("AES/ECB/PKCS5Padding") // nosec: requerido por formato legado; solo descifrado de importación, no usar para escrituras nuevas.
            cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(key, "AES"))
            return cipher.doFinal(ciphertext)
        }

        private fun sha256(bytes: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").digest(bytes)
        private fun hex(bytes: ByteArray): String = bytes.joinToString("") { "%02x".format(it) }
    }
}

private fun JSONObject.safeText(key: String, max: Int = 160): String {
    val value = opt(key)
    if (value !is String && value !is Number) return ""
    return value.toString().trim().take(max)
}
