# Escáner de seguridad NovaGest — 0 hallazgos sin excepción; 13 excepciones anotadas

## Excepciones documentadas (`nosec`)

Son excepciones visibles, no declaraciones de seguridad ni supresiones silenciosas; revisar con cada cambio y retirar cuando desaparezca la necesidad.

- `app/src/main/java/com/novagest/inventario/MainActivity.kt:52` — bandera de UI, sin datos
- `app/src/main/java/com/novagest/inventario/MainActivity.kt:63` — preferencia de color, sin datos
- `app/src/main/java/com/novagest/inventario/data/backup/TransfermovilBackup.kt:12` — clave fija heredada, solo para descifrar formato TRM importado; nunca cifrar datos nuevos con ella.
- `app/src/main/java/com/novagest/inventario/data/backup/TransfermovilBackup.kt:159` — requerido por formato legado; solo descifrado de importación, no usar para escrituras nuevas.
- `app/src/main/java/com/novagest/inventario/data/printer/BluetoothPrinter.kt:32` — preferencias de UI (impresora/recordatorios/widget), sin datos personales
- `app/src/main/java/com/novagest/inventario/security/AppLock.kt:17` — solo un booleano de bloqueo, sin datos sensibles
- `app/src/main/java/com/novagest/inventario/security/DatabaseKey.kt:29` — solo guarda AES-GCM ciphertext e IV; la clave vive en Android Keystore.
- `app/src/main/java/com/novagest/inventario/ui/settings/SettingsScreen.kt:65` — preferencias de UI (impresora/recordatorios/widget), sin datos personales
- `app/src/main/java/com/novagest/inventario/widget/WidgetPrefs.kt:24` — preferencias de UI (impresora/recordatorios/widget), sin datos personales
- `app/src/main/java/com/novagest/inventario/widget/WidgetPrefs.kt:38` — preferencias de UI (impresora/recordatorios/widget), sin datos personales
- `app/src/main/java/com/novagest/inventario/widget/WidgetPrefs.kt:54` — preferencias de UI (impresora/recordatorios/widget), sin datos personales.edit().clear().apply()
- `keygen/src/main/java/com/novagest/keygen/Lock.kt:60` — solo un booleano de bloqueo, sin datos sensibles
- `server/novagest_server.py:4380` — columnas de migración internas, no entrada de usuario
