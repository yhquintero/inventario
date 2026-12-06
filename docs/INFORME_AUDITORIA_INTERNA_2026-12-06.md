# Revisión integral de seguridad y producto — NovaGest

**Fecha:** 2026-12-06 · **Tipo:** revisión interna, basada en código y pruebas del repositorio · **Estado:** no es auditoría externa, certificación ni opinión legal.
**Alcance principal:** servidor/API Python + SQLite, Web/PWA, Android/Kotlin, importación Transfermóvil, CI, configuración de despliegue y documentación de seguridad.
**Evidencia:** rama de trabajo `arena/bf3ccd05-inventario`; los resultados son del checkout local en esta fecha y no acreditan el estado de un sistema desplegado.

## 1. Declaración de independencia y límites

El pedido solicitó una **auditoría externa completa**. No puedo atribuir independencia a esta revisión ni certificar una evaluación externa: no intervino un tercero, no se obtuvo acceso a producción, Play Console, DNS, proveedor cloud, dispositivos reales, repositorio de secretos ni Windows. Tampoco se realizó un pentest autorizado contra un objetivo publicado. Por tanto, este documento se denomina **revisión interna integral con pruebas reproducibles** y no debe usarse como informe de auditoría externa, sello de cumplimiento o garantía de seguridad.

Se revisaron las rutas y controles relevantes al backlog de `ROADMAP_CIBERSEGURIDAD_Y_PRODUCTO.md`, el escáner estático, las guías operativas y las pruebas de regresión disponibles. El trabajo no fue una verificación línea por línea de todo el producto ni una prueba adversaria de todos los flujos de negocio.

## 2. Resumen ejecutivo

- **Fortalezas verificadas en código/pruebas:** política de origen/CSRF, autenticación PBKDF2, TOTP y recuperación con límites, sesiones revocables, autorización por rutas/roles, límites por proceso, CSP, saneamiento de estado, auditoría encadenada, cifrado de base/backups y varias barreras de CI.
- **Remediación de esta revisión:** se retiró la IP completa de las respuestas API y UI del panel personal; se corrigió una interpolación Web ambigua para que el escape sea más evidente; se ajustó el SAST para detectar interpolaciones mixtas, no confundir CA de sistema con CA de usuario y no divulgar literales de código en el informe. Las excepciones legacy quedan visibles y justificadas.
- **SAST actual:** 0 hallazgos no exceptuados y 13 anotaciones `nosec` inventariadas. Esto **no** significa cero riesgos: se mantienen excepciones de compatibilidad, entre ellas el descifrado del formato legado Transfermóvil.
- **Dependencias en la ejecución:** `pip-audit` no encontró vulnerabilidades conocidas en `requirements.txt`; `npm audit` no encontró vulnerabilidades con el lockfile instalado. Es un resultado puntual, no una garantía futura.
- **Cobertura de autorización:** la prueba registró 127 rutas y verificó rechazos por rol en 99 rutas protegidas; no demuestra por sí sola aislamiento por objeto, almacén o tenant.
- **Lanzamiento Android:** no se construyó ni verificó un AAB en este entorno. El workflow de release estático parsea y pasa sus pruebas, pero no se ejecutó con secretos en GitHub; no hay evidencia de attestation real ni de envío a Play.
- **Riesgo residual de producto:** el importador TRM necesita interoperar con un formato antiguo basado en AES-ECB y una clave fija embebida. SHA-512 del formato no es un MAC/firma. El importador no debe describirse como cifrado moderno ni como prueba de autenticidad.

## 3. Hallazgos y disposiciones

Se usa severidad de priorización interna (P0 inmediata, P1 alta, P2 media, P3 mejora), no CVSS calculado. Los “pendientes” son brechas de evidencia o diseño, no necesariamente vulnerabilidades explotables demostradas.

| ID | Prioridad / estado | Evidencia verificada | Impacto y disposición |
|---|---|---|---|
| A-01 | **P1 · residual conocido** | `app/src/main/java/com/novagest/inventario/data/backup/TransfermovilBackup.kt`; nota de compatibilidad en `docs/PALETA_FINANZAS_FECHAS_Y_LIMITES_2026-12.md` | El parser debe leer el formato TRM heredado con cifrado ECB y material fijo recuperable desde el APK. La huella SHA-512 detecta cambios respecto del digest incluido, pero no autentica el origen porque un tercero puede recalcularla. Se restringen tablas/campos y no se importan OTP/SMS/credenciales. Mantener solo lectura de legado; diseñar un formato nuevo autenticado/cifrado antes de ofrecer una nueva exportación segura. No cambiar el algoritmo del lector sin muestras legales y pruebas de compatibilidad.
| A-02 | **P1 · brecha de cobertura** | `tools/test_authorization_matrix.py`: 127 rutas registradas, 99 protegidas rechazan el rol no autorizado | La matriz negativa por rol no cubre sistemáticamente permisos positivos/negativos por dueño de objeto, almacén, lote y tenant. No se confirma un IDOR concreto en esta revisión; falta evidencia de aislamiento. Siguiente: matriz por recurso con dos negocios y dos almacenes, verificando GET, PUT, DELETE, exportaciones y operaciones por lote.
| A-03 | **P1 · release no validado** | `.github/workflows/android-play-release.yml`, `tools/test_google_play_release_workflow.py`, historial de bloqueo TLS de Gradle documentado en `docs/PLAY_STORE_FICHA.md` | El workflow pasó validaciones estáticas, no una ejecución real. Sin AAB no se puede confirmar firma final, R8, recursos, pruebas Android ni atestación. No habilitar subida/publicación hasta ejecutar en el environment protegido, comprobar signer y verificar la attestation.
| A-04 | **P1 · operación externa pendiente** | `deploy/Caddyfile`, `deploy/docker-compose.yml`, `tools/preflight_produccion.py` | La configuración declarativa no prueba DNS, puertos/firewall, TLS público, cabeceras desde Internet, renovación ni ausencia de exposición directa del backend. Requiere un operador autorizado y dominio real.
| A-05 | **P1 · privacidad/legal pendiente** | `docs/PLAY_STORE_FICHA.md` §4 marcada como borrador; `docs/REGISTRO_TRATAMIENTOS.md`; `docs/GUIA_DATOS_LEGALES.md` | Data safety, política/retención, responsabilidades de operador y mecanismos de eliminación dependen de los flujos y de la versión que se publique. No se encontró base para declarar cuentas cloud con registro/autoservicio; no añadir borrado de cuenta destructivo sin definir el modelo. Confirmar con titular y asesoría legal.
| A-06 | **P2 · corregido en este ciclo** | `server/novagest_server.py` rutas `/api/sessions` y `/api/security/overview`; `web/js/app.js`; `tools/test_security_review.py` | La UI y API personales exponían IP completa al titular de la cuenta. Se dejó de incluir en esas respuestas y se quitó del panel; la IP sigue registrada en la auditoría del servidor, con acceso sujeto a permisos. La prueba confirma la ausencia del campo. Revisar retención y acceso en cada despliegue.
| A-07 | **P2 · SAST corregido, límites conocidos** | `tools/escanear_seguridad.py`, `tools/test_escanear_seguridad.py`, `docs/ESCANER_SEGURIDAD.md` | El reporte anterior afirmaba “0 hallazgos”, pero el scanner marcaba crypto de formato legado, trust anchors del sistema y patrones XSS escapados. Ahora detecta interpolaciones mixtas, limita AND-002 a CA de usuario, redacta literales y enumera excepciones. 0 hallazgos no exceptuados no equivale a un pentest ni elimina los riesgos aprobados.
| A-08 | **P2 · residual de evidencia** | Encadenado y anclajes de auditoría en `server/novagest_server.py`; `tools/test_auditoria_encadenada.py` | La cadena detecta cambios/borrados no recalculados; un actor con control privilegiado sobre SQLite puede reescribirla y recalcularla si no hay anclaje externo confiable. Usar TSA/anclaje externo y exportación fuera del host para elevar la resistencia; no describir la BD local por sí sola como almacenamiento inmutable.
| A-09 | **P2 · límite de arquitectura** | `REQUEST_TIMEOUT_SECONDS`, `MAX_CONCURRENT_REQUESTS`, `RATE_MUT_MAX` en `server/novagest_server.py` | Límites de tiempo/concurrencia y rate limit son locales al proceso/SQLite. No sustituyen límites compartidos entre réplicas, WAF, firewall ni anti-DDoS del proveedor.
| A-10 | **P2 · dato del formato** | `app/src/main/assets/pins.txt` está vacío; `CertificatePinning.kt` tiene pinning opcional para hosts públicos y omite LAN | La validación TLS del sistema Android sigue siendo obligatoria en release; no hay pinning activo sin pins configurados. No es fallo por sí mismo en un producto self-hosted con dominios de clientes variables, pero no se debe anunciar pinning universalmente habilitado. Solo activar pins por host con pin de respaldo y procedimiento de rotación.
| A-11 | **P2 · corregido** | `server/novagest_server.py` define `PW_ITERS=600000` por defecto con rehash progresivo, pero el encabezado del servidor, `README.md`, `SECURITY.md` y traducciones aún decían 210 000 | Se actualizaron las afirmaciones vigentes a 600 000 y se marcó que es configurable. Referencias históricas de informes fechados no se cambiaron para preservar contexto. |

## 4. Registro de estado de las 24 medidas del roadmap

| # | Medida | Estado comprobable hoy | Próximo criterio de aceptación |
|---:|---|---|---|
| 1 | Preflight de producción | **Parcial**: checks locales, lectura sin mutación y pruebas; no mide borde público | Ejecutar con configuración real y validar desde red externa, sin incluir secretos en salida |
| 2 | Inventario y rotación de secretos | **Parcial**: guías/acta existen; ningún gestor del titular está conectado | Rotación ensayada con rollback, custodia separada, owner/fecha y sin registrar valores |
| 3 | Despliegue en capas | **Parcial**: Caddy, Docker/servicio y guías versionados | Despliegue real comprobado; backend inaccesible desde Internet salvo proxy, mínimo privilegio y firewall confirmado |
| 4 | Respuesta y recuperación de incidentes | **Parcial**: `docs/PLAN_INCIDENTES.md`, sesiones revocables y rehearsals | Simulacro tabletop con responsables/contactos reales, evidencia y restauración desde copia fuera del host |
| 5 | MFA escalonada | **Parcial**: cambios de 2FA requieren reautenticación; reset/restore tienen aprobación dual; faltan todos los cambios privilegiados | Definir política común y pruebas de antigüedad de reautenticación por acción sensible |
| 6 | Passkeys/WebAuthn | **No implementado** | Modelo de credenciales, recuperación, revocación, UX Android/Web y pruebas de seguridad antes de habilitar |
| 7 | Autorización por objeto/almacén/tenant | **Parcial**: gates por rutas/roles; no hay matriz completa de recursos | Suite de aislamiento entre objetos, almacenes y dos tenants en cada método/API de exportación |
| 8 | Panel y revocación de sesiones | **Parcial/funcional**: listar/cerrar individual/cerrar otras; IP quitada de panel personal | Probar rotación/invalidación ante elevación de privilegio y revisar retención de IP/UA |
| 9 | Minimización, retención y eliminación | **Parcial**: `RETENTION_DAYS` y límites de importación; política legal en documentación | Clasificar campos, fijar retención por tipo/backup y probar borrado/exportación con trazabilidad |
| 10 | CSP gradual/Trusted Types | **Parcial**: CSP estricta por defecto, página diagnóstica tiene `connect-src` más permisivo; no hay programa de report-only | Inventariar inline/sinks, activar report-only con endpoint que no recolecte PII y evaluar Trusted Types |
| 11 | Revisión XSS/CSRF/SSRF/IDOR | **Parcial**: tests de origen, CSRF, saneamiento y SAST; faltan abuso por objeto y revisión manual completa | Catálogo de entradas/sinks y casos de abuso que fallen de forma reproducible |
| 12 | Android storage/network/deep links/export | **Parcial**: release TLS/system CA, cleartext restringido, DB cifrada, backup revisado; pinning depende de configuración | Build AAB real, MASVS checklist versionada, pruebas de extracción/export y deep links por dispositivo |
| 13 | Integridad de actualización/downgrade | **Parcial**: signing/provenance propuestos para subida Play; no se ejecutaron ni hay verificación de actualización Android propia | AAB firmado, attestation verificada desde consumer y prueba de downgrade/rollback conforme canal escogido |
| 14 | Versionado/rotación criptográfica | **Parcial**: PBKDF2 actual con rehash, AES-GCM para backups nuevos y runbooks; legacy compatible persiste | Inventario de todas las claves/formatos, migración de formatos versionada, pruebas de recuperación y benchmark Argon2id antes de adoptarlo |
| 15 | Backups resilientes | **Parcial**: backups cifrados, destinos externos opcionales y ensayo de restauración | Cuenta separada, retención inmutable/offline donde proceda, alerta y simulacro con RPO/RTO acordados |
| 16 | Límites/cuotas | **Parcial**: timeout, concurrencia y límites por IP/proceso | Rate limit compartido, cuotas por usuario/tenant y límites de CPU/archivo probados con carga controlada |
| 17 | SBOM/provenance | **Parcial**: CycloneDX npm/Python en CI; workflow Android atesta AAB cuando se ejecuta | Añadir SBOM Android vinculado al AAB, verificar attestation, escaneo de secretos y retención de artefactos |
| 18 | Fuzzing y revisión adversaria | **Parcial**: regresiones sintéticas, migración/restore y concurrencia; no hay fuzzing sistemático ni pentest | Fuzz de parsers/migraciones con corpus no sensible, límites, seeds reproducibles y sandbox; contratar evaluación independiente |
| 19 | Bóveda offline | **Parcial**: modo local y base cifrada; sin passkey/wipe criptográfico integral | Threat model offline, claves de un solo propósito, eliminación de claves probada y sincronización/conflictos explícitos |
| 20 | Zero Trust | **No implementado como arquitectura** | Acordar tenant/device/contexto y modelo de reevaluación; no añadir controles cosméticos de “confianza LAN” |
| 21 | Anomalías con privacidad | **No implementado como detección**: existen salud/avisos operacionales, no un detector validado | Definir señales, minimización, opt-in, falsos positivos, explicación y revisión humana antes de recolectar telemetría |
| 22 | Kiosco seguro | **Parcial**: modo mostrador Web cubierto por smoke test; sin equivalencia Android completa | Timeout, ocultación de datos financieros, reautenticación de salida y pruebas de roles en Android y Web |
| 23 | Simulador de incidentes | **Parcial**: rehearse de restore temporal; no sustituye a un simulador/ejercicio de respuesta | Dataset ficticio separado, rotación/revocación/restauración sin acceso a producción y guion de tabletop |
| 24 | Recibos verificables | **No implementado** | Especificar valor comercial, firma, expiración y no confundir evidencia de recibo con confirmación bancaria |

## 5. Pruebas ejecutadas en esta revisión

Todas son pruebas locales con fixtures/datos sintéticos; no se usaron cuentas de negocio ni datos de clientes.

- SAST: `python3 tools/test_escanear_seguridad.py` — **28/28**; `python3 tools/escanear_seguridad.py --md docs/ESCANER_SEGURIDAD.md` — **0 hallazgos no exceptuados, 13 anotaciones documentadas**; se ejecutó junto a pip-audit.
- Backend: `tools/test_authorization_matrix.py` (127 rutas; 99 rechazos por rol), `test_request_hardening.py`, `test_security_review.py`, `test_guarda_estado.py` (**51/51**), `test_origen_mutaciones.py` (**11/11**), `test_preflight_produccion.py`, `test_safety_controls.py`, `test_auditoria_encadenada.py` (**30/30**).
- Transporte/Android estático: `test_tls_ecc.py`, `test_android_network_security.py`, `test_android_release_safety.py`, `test_google_play_release_workflow.py`.
- Web/importación/dependencias: smoke Web **97/97**, `test_transfermovil_import.mjs`, `npm audit` (**0 vulnerabilidades conocidas**) y `pip-audit -r requirements.txt` (**ninguna vulnerabilidad conocida**).
- Configuración: ambos workflows YAML parsean; `git diff --check` pasó.

**No ejecutados:** Gradle build/lint/unit/instrumented Android, emulador o dispositivos físicos, ejecución del workflow de release, carga en Play Console, verificación real de la attestation, prueba de producción/dominio, Windows/PowerShell, análisis dinámico externo, fuzzing integral y pentest.

## 6. Plan de remediación propuesto

1. **Antes de publicar:** compilar AAB firmado en CI protegida, verificar firma/procedencia, revisar manifest/permisos y completar Data safety contra el AAB real. No publicar mientras la política y contacto legal tengan marcadores.
2. **Siguiente ciclo P1:** cubrir autorización por objeto/almacén/tenant; diseñar y probar operaciones privilegiadas con reautenticación reciente; revisión de todas las exportaciones y retención.
3. **Siguiente ciclo P2:** formato Transfermóvil de intercambio v2 con AES-GCM y envelope versionado; mantener v1 como lector de compatibilidad con aviso explícito. No usar la clave legada para cifrar nuevos datos.
4. **Cadena de suministro:** SBOM Android para release, verificación independiente de attestations y escaneo de secretos con baseline revisable y sin imprimir secretos.
5. **Operación:** ensayar Caddy/TLS, firewalls, renovación y recuperación; configurar alertas y hacer tabletop/restore con operadores del titular.
6. **Evaluación externa real:** contratar especialista independiente con autorización escrita, alcance, ventana, reglas de no destrucción, entorno de staging sintético, criterios de severidad, informe de evidencia y retest. Para cumplimiento normativo, revisión legal aparte.

## 7. Más mejoras sugeridas

- **Registro de excepciones de seguridad con caducidad:** cada `nosec`/riesgo aceptado con responsable, control compensatorio, fecha de revisión y condición de retirada; no permitir excepciones sin justificación.
- **Contrato ejecutable de autorización:** declarar capacidades por recurso y generar pruebas automáticas en ambos sentidos (permitir lo esperado y denegar lo demás), además de validar tenant y almacén en el servidor.
- **Reproducibilidad de release:** fijar toolchains, dependencias y versiones SDK, comparar hashes de builds independientes y verificar attestation desde un job separado.
- **Inventario de datos vivo:** derivar un mapa de campos → almacenamiento → exportación → retención → borrado para Web, Android, copias y logs; usarlo para Play Data safety y privacidad, no una respuesta genérica.
- **Pruebas de rollback de claves y datos:** restaurar copias de distintas generaciones, rotar clave actual/anterior con versión explícita y alertar ante pérdida del único material de descifrado.
- **Seguridad del propietario del dispositivo:** documentar backups externos, root/debugging, cifrado del almacenamiento del SO, lock-screen y exposición de notificaciones; no vender SQLCipher como protección frente a dispositivo desbloqueado/comprometido.
- **SLO de seguridad operacional:** indicadores de edad de backup verificado, certificados, dependencias, sesiones privilegiadas y hallazgos abiertos, con owners y umbrales; evitar telemetría central identificable por defecto.
- **Accesibilidad segura:** pruebas de lectores de pantalla/teclado y confirmaciones destructivas accesibles; la accesibilidad es parte de seguridad operativa para evitar errores de administración.

## Referencias técnicas de trabajo

Los marcos de referencia documentados por el proyecto son [OWASP ASVS](https://github.com/OWASP/ASVS), [OWASP MASVS](https://mas.owasp.org/MASVS/), [NIST CSF 2.0](https://nvlpubs.nist.gov/nistpubs/CSWP/NIST.CSWP.29.pdf), [Google Play Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en), [Android App Bundle testing](https://developer.android.com/guide/app-bundle/test), [Android App Signing](https://developer.android.com/studio/publish/app-signing) y [GitHub artifact attestations](https://docs.github.com/actions/security-for-github-actions/using-artifact-attestations/using-artifact-attestations-to-establish-provenance-for-builds). Su uso como guía no acredita cumplimiento ni certificación.
