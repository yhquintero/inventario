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

El fichero adjunto original `Transfermovil-20261206_132234.trm.txt` no se añadió al control de versiones ni se copia a la carpeta del proyecto. La aplicación sí incluye un lector de compatibilidad para el formato `.TRM` que cubren sus fixtures; procesa el archivo seleccionado localmente, limita tamaño/filas y extrae únicamente campos permitidos de cuentas y beneficiarios. No es una integración oficial de Transfermóvil ni procesa órdenes, pagos o SMS. El botón de exportación `.TRM` de NovaGest genera un fichero de intercambio JSON con esa extensión, reimportable por NovaGest; no genera un respaldo oficial de Transfermóvil.

**Limitación criptográfica del formato de origen:** el lector Android usa AES/ECB con una constante embebida en el parser de NovaGest para descifrar campos del export legado. Esa constante es recuperable desde la aplicación y no debe considerarse un secreto ni una protección criptográfica de los datos exportados; la forma de cifrado viene impuesta por compatibilidad. El SHA-512 del formato detecta diferencias respecto al digest declarado, pero no autentica al emisor si el digest puede ser recalculado. El escáner SAST lo reporta como riesgo residual. Mantener la importación local, no adjuntar respaldos a tickets/chats, borrar las copias temporales y no usar el JSON de intercambio sin cifrado de transporte/almacenamiento. PIN, contraseña, OTP, claves bancarias e historial SMS nunca son campos de importación admitidos.

Los registros importados se cifran en la base del servidor. El listado ordinario solo devuelve alias/metadatos y últimos cuatro dígitos; la consulta individual que revela el número completo y la exportación completa son endpoints separados, reservados a perfiles con edición financiera y auditados sin escribir el número en la bitácora. En Web y Android el número permanece oculto por defecto y se borra del estado visible al cerrar la pantalla/recargar.

### Investigación pública de contratación (consulta: 2026-12-06)

- **Transfermóvil:** la [FAQ oficial de ETECSA](https://www.etecsa.cu/es/preguntas-frecuentes?faq=3206) indica que el servicio Pago en Línea con QR se solicita para comercios (incluidos TCP), que la aprobación viene con un anexo contractual y credenciales de Bulevar MiTransfer, y que MiTransfer permite gestionar/visualizar pagos. Describe QR generado por el módulo vendedor para comercios contratados y QR predefinidos por el negocio. La FAQ menciona asistencia por `atencion.usuarios@etecsa.cu`. No publica en esa página especificación de API, endpoints, callbacks/webhooks, autenticación de servidor ni protocolo para que NovaGest verifique pagos automáticamente. La [nota de Granma de 2023](https://www.granma.cu/cuba/2023-08-13/como-los-comercios-estatales-y-privados-pueden-contratar-los-servicios-de-codigo-qr-para-pagos-electronicos-13-08-2023-19-08-56) habla de tiendas virtuales e integración a una API, pero tampoco proporciona una especificación técnica pública.
- **ENZONA:** la nota de Granma citada describe registro de comercio mediante Bulevar, asociación de cuentas y modalidades de pasarela/QR estático/QR dinámico/Bulevar virtual. En la búsqueda pública no se encontró documentación técnica oficial accesible que permita validar un contrato API, sandbox, callbacks o conciliación automatizada. El portal Bulevar no fue recuperable durante esta consulta; esto no prueba que el servicio o API no existan.

Conclusión de alcance: se puede solicitar el alta comercial por las vías oficiales, pero **no se implementa integración automática** hasta recibir del proveedor una especificación vigente, credenciales de sandbox y criterios documentados para estados, firmas, conciliación, idempotencia, devoluciones y notificaciones. Los flujos de pago de usuario en la app bancaria no equivalen por sí mismos a una API de servidor. La información de contratación/QR no autoriza inferir cómo leer exportaciones `.trm` ni extraer cuentas automáticamente.

Para una integración real de cobros se requiere documentación/API oficial del proveedor, habilitación de comercio/recibos, ambiente de pruebas, política de confirmación/conciliación, gestión de claves, idempotencia y procedimiento de reverso. Una firma propia de NovaGest no sustituye la firma o autorización del banco. El lector `.TRM` actual es solo compatibilidad local con el formato observado y no acredita que el fichero provenga del banco; cualquier nueva variante requiere fixtures redactados y revisión de seguridad. Nunca incluir PIN/OTP ni secretos de banca electrónica.

La opción «Copiar bloque para factura» prepara instrucciones de transferencia a partir de una cuenta propia seleccionada, con revelado auditado y referencia opcional. Es un texto auxiliar: no genera, numera, firma ni certifica una factura fiscal, y no confirma el pago. El portapapeles puede ser leído por otras aplicaciones; copia solo cuando vayas a pegar los datos y evita dejarlos en documentos compartidos.

El catálogo de servicios permite filtrar activos/borradores, asignar un trabajo a un cliente existente y anotar horas, estado, entregables e importe orientativo para imprimir una cotización. El trabajo guarda el identificador del cliente, no duplica teléfono/dirección, y esos registros respetan la lectura por rol del directorio de clientes. La cotización tampoco es una factura fiscal.

## Cuentas de demostración

El servidor conserva el modo explícito `NOVAGEST_DEMO_USERS=1` exclusivamente para pruebas locales; si se habilita en una BD de pruebas existente, agrega solo las cuentas faltantes. En Android, las cuatro cuentas nuevas se siembran únicamente en variantes `debug`, no en `release`. Se añadieron `supervisor`, `contador`, `auditor` y `vendedor` con claves de fixture documentadas en `README.md`; se validan en una base temporal aislada en `tools/test_cuentas_demo.py`. En instalaciones reales debe permanecer en `0`; las credenciales demo no deben usarse con datos reales ni quedar accesibles en red. Las contraseñas son públicas por diseño de fixture y no deben reutilizarse.

## Verificación

- `node tools/test_apariencia.mjs`
- `node tools/test_tema.mjs`
- `node tools/smoke_web.mjs`
- `node tools/test_analytics_ext.mjs`
- `python tools/test_finanzas_ncif_niif.py` (requiere `cryptography`)
