# Hoja de ruta de ciberseguridad y evolución de NovaGest

**Estado:** propuesta viva; no certifica cumplimiento. Una aplicación no puede incorporar «todas las ciberseguridades conocidas»: los riesgos cambian, dependen del despliegue y algunas protecciones se excluyen entre sí. Cada medida requiere modelado de amenazas, pruebas, operación segura y revisión periódica.

## Salvaguardas comprobables hoy

NovaGest ya dispone de permisos comprobados en el servidor, sesiones con expiración, PBKDF2, TOTP, limitación de intentos, protección CSRF y validación de origen, límites de peticiones, cabeceras de seguridad, validación de estado, bitácora de auditoría, copias cifradas y controles de dependencias. La guía de producción y los límites están en [SECURITY.md](../SECURITY.md) y [INSTALACION.md](INSTALACION.md).

**Añadido en esta iteración:** el servidor limita el tiempo de inactividad por conexión (`REQUEST_TIMEOUT_SECONDS`, por defecto 60 s) y el número de conexiones/hilos que procesa simultáneamente (`MAX_CONCURRENT_REQUESTS`, por defecto 64). El exceso recibe HTTP 503 y `Retry-After: 5`; la prueba `tools/test_request_hardening.py` cubre el timeout y la saturación. Estos controles mitigan agotamiento básico de recursos, pero no reemplazan un proxy inverso endurecido, firewall ni protección anti-DDoS.

## Registro de comparación — ciclo Play/Android y cadena de suministro (2026-12-06)

| Área comparada | Estado previo / brecha | Cambio de este ciclo | Evidencia y límite residual |
|---|---|---|---|
| Custodia de upload key | Había keystore local excluida de Git; no había camino CI descrito | Gradle acepta secretos de entorno como fuente exclusiva (sin mezclar silenciosamente con propiedades locales), rechaza configuración incompleta y permite exigir firma; flujo manual crea AAB firmado desde environment GitHub | Pruebas estáticas del workflow y del guard Gradle. No se provisionaron secretos ni se ejecutó en GitHub; titular aún debe proteger environment y cargar secretos |
| Procedencia de release Android | CI ya generaba SBOM CycloneDX npm/Python, no AAB Android | Flujo de subida atesta el AAB y fija Actions a SHA inmutables; no publica automáticamente a Play | Verificación estructural local solamente. Atestación real depende de GitHub Actions/plan/permissions y debe verificarse después |
| Credenciales demo Android | La pantalla de acceso mostraba cuentas demo también en release | Tarjeta completa queda dentro de `BuildConfig.DEBUG`; test estático nuevo incluido en CI | Revisado por guard estático; build Android no se pudo ejecutar en este entorno |
| Play App Signing / ficha / Data safety | Documentación existente, pero no evidencia de carga en consola ni validación de declaraciones | Se aclara flujo de AAB, firma y secrets, sin completar formularios ni publicar | Pendiente al titular: Play Console, inventario real de SDK/recopilación, Data safety, revisión legal y pre-launch report |
| Usuarios y privacidad | App es de acceso local/servidor; no existe flujo de creación/cuenta cloud confirmado | No se implementó eliminación de cuenta ni passkeys sin modelo de identidad y requisitos validados | Bloqueado por falta de backend de cuentas producto y por no inventar una eliminación destructiva |
| TLS / dominio | Política release/debug y guía mkcert existentes | Sin cambio de CA: aclarada la limitación de certificado público y dominio en la guía previa | Certificado público, ACME, renovación/alertas y ejercicio de rotación requieren dominio/operación externos |

La guía `PLAY_STORE_FICHA.md` contiene las instrucciones operativas y los requisitos externos. Este registro no equivale a publicación, certificación ni auditoría. Las referencias consultadas incluyen [Play Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en), [Play account deletion](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en), [pruebas AAB](https://developer.android.com/guide/app-bundle/test), [firma Android](https://developer.android.com/studio/publish/app-signing), [OWASP ASVS](https://github.com/OWASP/ASVS), [OWASP MASVS](https://mas.owasp.org/MASVS/), [NIST CSF 2.0](https://nvlpubs.nist.gov/nistpubs/CSWP/NIST.CSWP.29.pdf) y [GitHub artifact attestations](https://docs.github.com/actions/security-for-github-actions/using-artifact-attestations/using-artifact-attestations-to-establish-provenance-for-builds).

## Backlog priorizado

### P0 — Operación segura y reducción inmediata de impacto

1. **Parcialmente implementado:** `tools/preflight_produccion.py` comprueba TLS/capa proxy declarada, demos desactivadas, TOTP, material de claves sin imprimirlo, permisos de `DATA_DIR`, espacio y estado de SQLite/administradores en modo solo lectura. No puede probar el HTTPS público, firewall, WAF ni salud de terceros; operador debe validarlos por separado.
2. **Secretos y rotación:** inventario sin valores secretos, versiones de claves para cifrado/licencias/copias y procedimiento de rotación sin pérdida; alertas por secreto débil o ausente.
3. **Despliegue en capas:** reverse proxy con límites de cuerpo/tiempo, rate-limit distribuido, WAF administrado cuando proceda, firewall de red y servicio sin privilegios. Mantener la aplicación no expuesta directamente a Internet si no es necesario.
4. **Recuperación ante incidentes:** guías para revocar sesiones, rotar credenciales, contener un equipo, preservar evidencia sin copiar datos de negocio y restaurar desde copia limpia.

### P1 — Identidad, autorización y privacidad

5. **MFA escalonada:** exigir reautenticación reciente y segundo factor al cambiar administradores, resetear MFA, exportar copias o alterar licencias; validar y auditar cada transición.
6. **Passkeys/WebAuthn:** ofrecer autenticación resistente al phishing como alternativa TOTP, con recuperación segura, revocación y pruebas de compatibilidad; no retirar TOTP hasta demostrar paridad.
7. **Parcialmente implementado:** `tools/test_authorization_matrix.py` recorre las 119 rutas registradas y comprueba que las rutas con roles explícitos rechacen un rol no autorizado; también protege una lista de mutaciones públicas esperadas. Aún falta cobertura de autorización por objeto/propietario/almacén/tenant, pruebas permitidas por cada rol, lotes e integraciones heredadas.
8. **Sesiones y dispositivos:** panel de sesiones con fecha aproximada, agente reducido y revocación individual; no exponer IP completa ni tokens. Rotar identificador de sesión tras login y cambios de privilegio.
9. **Minimización de datos:** clasificación por sensibilidad, retención y eliminación configurable; no guardar PIN, códigos SMS ni credenciales bancarias. Revisar exportaciones y logs para evitar PII y secretos.

### P1 — Web, Android y API

10. **CSP más estricta:** reducir gradualmente scripts inline y permitir nonces/hashes; activar primero `Content-Security-Policy-Report-Only`, medir violaciones sin enviar datos personales y luego hacerla cumplir. Mantener Trusted Types donde el soporte lo permita.
11. **Revisión XSS/CSRF/SSRF/IDOR:** catálogo de entradas y sinks, validación por esquema en límites HTTP, URLs salientes con allowlist y timeouts, y tests de regresión con payloads no destructivos.
12. **Android:** `Network Security Config` con cleartext deshabilitado en release, política de backup/extracción revisada, secretos fuera del APK, deep links validados, exportación segura y pruebas de almacenamiento local. Certificate pinning solo con plan de rotación/recuperación.
13. **Integridad de actualización:** firma verificable de artefactos, canal de actualización con rollback seguro, comprobación de hash/firma y protección contra downgrade. No usar “anti-tamper” como sustituto de autorización del servidor.

### P2 — Resiliencia, criptografía y cadena de suministro

14. **Criptografía versionada:** revisión criptográfica independiente, separación de claves, rotación y migraciones con versión/algoritmo explícitos; evaluar Argon2id para hashes nuevos con calibración en equipos reales y actualización progresiva de hashes antiguos.
15. **Copias más resilientes:** cuenta de destino separada, almacenamiento inmutable/retención bloqueada donde esté disponible, claves fuera de línea y simulacros automatizados de restauración; alertar por copia fallida o demasiado antigua.
16. **Abuso y límites:** cuotas configurables por usuario/tenant, presupuestos de CPU/memoria/archivos, rate limits compartidos cuando hay varias réplicas y métricas agregadas sin identificar clientes.
17. **Parcialmente implementado:** CI genera SBOM CycloneDX para Python y npm como artefacto temporal por ejecución y ya audita dependencias; todavía faltan SBOM vinculado a releases, escaneo dedicado de secretos, firma/provenance verificable y compilaciones reproducibles.
18. **Pruebas adversarias seguras:** fuzzing de parsers/importadores con datos sintéticos, pruebas de concurrencia/migración, análisis dinámico aislado, ejercicio de tabletop y revisión externa antes de afirmar niveles de cumplimiento.

### P3 — Modos de producto futurísticos, con privacidad por diseño

19. **Modo Bóveda offline:** cifrado local, desbloqueo con passkey/biometría del sistema, sincronización diferida con resolución de conflictos visible y borrado seguro de claves; no prometer protección ante dispositivo comprometido.
20. **Modo Cero Confianza:** verificación explícita por operación de usuario, dispositivo y contexto, sesiones breves, privilegio mínimo y reevaluación de permisos; no confiar en que una LAN sea segura.
21. **Detección de anomalías local:** alertas por patrones atípicos de cambios, exportación o sesiones, calculadas localmente o con telemetría opt-in minimizada; explicar por qué se alerta y permitir revisión humana.
22. **Modo operación segura/kiosco:** interfaz restringida de mostrador, sin revelar informes financieros, límites de tiempo, cierre de sesión automático y retorno visible a modo administrativo solo con reautenticación.
23. **Simulador de incidentes:** entorno de práctica con datos ficticios para probar restauración, cierre de sesión, rotación de claves y respuesta a incidente sin tocar producción.
24. **Recibos verificables sin datos sensibles:** comprobantes con identificador aleatorio y firma verificable; separar identidad de cliente, pago y registro comercial. Nunca afirmar que una firma QR confirma una transferencia bancaria.

## Criterio de aceptación para cada etapa

- Riesgo y activos afectados documentados, incluido el abuso interno y el error operacional.
- Cambio mínimo con pruebas positivas, negativas, de regresión y de compatibilidad.
- Telemetría sin secretos/PII, mensajes claros y reversión segura.
- Revisión de permisos y secretos; evidencia reproducible en CI.
- Revisión humana antes de activar en producción; auditoría externa para cualquier declaración de certificación.

## Siguiente lote recomendado

El pre-vuelo de producción y la matriz negativa por rol ya tienen una primera implementación y pruebas; no cubren la verificación pública del borde ni permisos por objeto. Siguientes: completar matriz por objeto/rol, MFA escalonada con interfaz y recuperación segura, y SBOM/provenance de releases. Después abordar passkeys y una CSP estricta por etapas. Mantener esta lista como backlog sujeto a análisis de impacto, no como promesa de invulnerabilidad.
