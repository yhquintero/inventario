# Ajustes de apariencia financiera, rangos y límites de integración

**Fecha:** 2026-12-06  
**Estado:** apariencia y límites de fechas ajustados; integraciones bancarias/modelos oficiales todavía requieren especificaciones autorizadas.

## Apariencia

- El módulo financiero Web ya no mantiene una paleta visual aparte: lee la selección global de NovaGest y sus dos modos (Claro/Oscuro). La vista previa de Apariencia también repinta sus gráficos.
- La selección de color y modo no cierra Apariencia; se cierra con la ✕ o al tocar fuera.
- Finanzas Android consume la paleta y los colores Material de la aplicación; ya no tiene chips de paleta locales. Los colores del menú se derivan del esquema elegido y el modo respeta Automático/Claro/Oscuro.
- En Obsidian Claro se conservan tokens de texto de alto contraste tanto en Web como en Android.

## Calendarios

- En rangos Web, «Desde» no admite una fecha posterior a «Hasta»; «Hasta» no admite una fecha anterior a «Desde» ni posterior a hoy.
- El informe financiero aplica los mismos límites y los mantiene al editar las fechas.
- La validación de la interfaz no reemplaza validaciones del servidor para las operaciones financieras.

## Tributación cubana

El módulo actual contiene estimaciones/configuración tributaria y referencias generales a NCIF/Ley 113, pero **no genera ni presenta declaraciones o modelos oficiales de ONAT** ni garantiza que las tasas, bases, epígrafes o vencimientos sean aplicables a cada contribuyente. Para el perfil TCP elegido, la liquidación cubana ahora queda «Sin base»/pendiente en vez de aplicar la anterior tasa plana no sustentada; el mismo estado se conserva en Web y Android, incluyendo el simulador y el waterfall para no mostrar una utilidad neta ficticia. La interfaz lo advierte junto a la estimación. No se debe tratar el resultado como declaración, certificación o instrucción de pago.

Para desarrollar modelos oficiales hacen falta: actor y régimen tributario concretos, actividad/municipio, período fiscal, modelo vigente y anexos publicados por la autoridad, reglas de validación y un ejemplo de prueba sin información personal. Antes de entregar una salida oficial se debe validar con un contador cubano y con las instrucciones vigentes de ONAT/MFP. No se extrapolan tasas por defecto entre TCP, MIPYME, CNA y entidades estatales.

## Transfermóvil / ENZONA y fichero adjunto

El QR existente firma datos emitidos por NovaGest con ECDSA P-256; la firma **no es una pasarela**, no crea una orden dentro del banco, no demuestra que el titular recibió fondos y no está conectada a Transfermóvil ni ENZONA. Si el firmador privado ECC no está disponible, el servidor ahora falla cerrado con 503 y no genera un QR alternativo sin firma ni pone la cuenta en una URL. La interfaz lo dice explícitamente y recomienda confirmar el abono en el canal bancario oficial. No se solicita ni se almacena aquí PIN, contraseña, OTP, clave privada o código de recuperación del banco.

El fichero adjunto `Transfermovil-20261206_132234.trm.txt` no está en texto legible: es un payload de una sola línea con aspecto Base64 y contenido binario al decodificarlo. No tiene una estructura JSON/CSV/ZIP reconocible para extraer de forma fiable cuentas, beneficiarios o gestiones. No se pudo determinar un esquema de exportación autorizado ni una clave/formato de descifrado, por lo que no se importaron ni copiaron datos a este repositorio. El adjunto tampoco se añadió al control de versiones.

Para una integración real se requiere documentación/API oficial del proveedor, habilitación de comercio/recibos, ambiente de pruebas, política de confirmación/conciliación, gestión de claves, idempotencia y procedimiento de reverso. Una firma propia de NovaGest no sustituye la firma o autorización del banco. Para un importador de cuentas/beneficiarios se necesita un formato documentado y un fichero de prueba redactado; no enviar PIN/OTP ni secretos de banca electrónica.

## Cuentas de demostración

El servidor conserva el modo explícito `NOVAGEST_DEMO_USERS=1` exclusivamente para pruebas locales; si se habilita en una BD de pruebas existente, agrega solo las cuentas faltantes. En Android, las cuatro cuentas nuevas se siembran únicamente en variantes `debug`, no en `release`. Se añadieron `supervisor`, `contador`, `auditor` y `vendedor` con claves de fixture documentadas en `README.md`; se validan en una base temporal aislada en `tools/test_cuentas_demo.py`. En instalaciones reales debe permanecer en `0`; las credenciales demo no deben usarse con datos reales ni quedar accesibles en red. Las contraseñas son públicas por diseño de fixture y no deben reutilizarse.

## Verificación

- `node tools/test_apariencia.mjs`
- `node tools/test_tema.mjs`
- `node tools/smoke_web.mjs`
- `node tools/test_analytics_ext.mjs`
- `python tools/test_finanzas_ncif_niif.py` (requiere `cryptography`)
