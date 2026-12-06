# Política de seguridad · Security policy

🌐 **Español** · [English](#english)

La seguridad de NovaGest y de los datos de cada negocio es prioritaria. Gracias por ayudarnos a mantenerla.

## 📦 Versiones con soporte

| Versión | Soporte |
|---|---|
| NovaGest 1.0.x (rama `main`) | ✅ Recibe correcciones de seguridad |
| Versiones anteriores (CuadrePinar, `com.cuadrepinar.inventario`) | ❌ Sin soporte: actualiza a NovaGest 1.0 |

## 📣 Cómo reportar una vulnerabilidad

> [!CAUTION]
> **No abras un issue, una discusión ni un pull request público** para informar de una vulnerabilidad: los detalles quedarían a la vista de todos antes de que exista una corrección.

1. Usa el **reporte privado de GitHub**: pestaña **Security** → **Report a vulnerability**, o directamente [este formulario](https://github.com/yhquintero/inventario/security/advisories/new). Solo el titular del repositorio verá tu informe.
2. Si el formulario no está disponible, abre un issue titulado «Solicitud de contacto de seguridad» **sin ningún detalle técnico** y te indicaremos un canal privado.

Si la vulnerabilidad afecta a una **instalación concreta** de un negocio, avisa también a su responsable: cada servidor puede publicar su contacto en `/.well-known/security.txt` ([RFC 9116](https://www.rfc-editor.org/rfc/rfc9116)).

### Qué incluir

- Componente afectado: Web, Android, servidor/API, generador de licencias, Panel de Control Visual o herramientas.
- Versión o commit, sistema operativo y navegador si aplica.
- Pasos para reproducirla y, si es posible, una prueba de concepto.
- Impacto estimado: qué podría hacer un atacante.
- Si la tienes, una propuesta de corrección.

No incluyas datos personales reales, claves de licencia válidas, contraseñas ni copias de seguridad de un negocio.

## 🔄 Qué ocurre después

- Confirmaremos la recepción y evaluaremos el informe lo antes posible; te mantendremos al tanto del avance.
- Te pedimos que no publiques detalles hasta que haya una corrección disponible; acordaremos contigo el momento de la divulgación.
- Con tu permiso, reconoceremos tu aportación en el aviso de seguridad (GitHub Security Advisory) y en el [registro de cambios](CHANGELOG.md).
- Por ahora NovaGest no tiene un programa de recompensas económicas (bug bounty).

## 🎯 Alcance

**Dentro del alcance**

- Servidor y API (`server/`): autenticación, sesiones, verificación en dos pasos, permisos, verificación de licencias y copias cifradas.
- Aplicación Web (`web/`): XSS, CSRF, fugas de datos, *service worker* y almacenamiento local.
- Aplicación Android (`app/`).
- Generador y control de licencias (`tools/license_studio.py`, `tools/generate_license.py`) y lanzadores de Windows (`server/*.ps1`, `tools/*.ps1`).
- Falsificación de claves de licencia o elusión de su verificación.

**Fuera del alcance**

- Las cuentas de demostración de una instalación de prueba local: están documentadas y deben desactivarse en producción.
- Instalaciones que no siguen las [recomendaciones para producción](#-recomendaciones-para-producción), por ejemplo un servidor publicado por HTTP en Internet.
- Ataques que requieren acceso físico o un equipo ya comprometido, ingeniería social y denegación de servicio volumétrica.
- Vulnerabilidades de dependencias de terceros sin un impacto demostrable en NovaGest: repórtalas a su proyecto original.

## 🔐 Cómo protege NovaGest los datos

- **Contraseñas** con PBKDF2-SHA256 (600 000 iteraciones por defecto; configurable mediante `PW_ITERS`) y **bloqueo de 5 minutos tras 5 intentos fallidos**.
- **Verificación en dos pasos (TOTP)** con códigos de recuperación; obligatoria por defecto para el rol Administrador (`REQUIRE_ADMIN_TOTP=1`).
- **Sesiones con caducidad** por inactividad (20 min) y por duración máxima (12 h), configurables con `SESSION_IDLE_MIN` y `SESSION_MAX_HOURS`. El panel personal permite cerrar sesiones individuales y otras sesiones; sus respuestas ya no exponen IP completa al cliente, aunque se conserva en la auditoría del servidor para investigación de incidentes.
- **Permisos validados en el servidor**, cabecera **anti-CSRF** en toda petición que modifica datos y **límite de peticiones por IP** en acceso, recuperación y solicitudes de licencia. La matriz `tools/test_authorization_matrix.py` comprueba rechazos por rol para las rutas registradas (no sustituye pruebas de acceso por objeto).
- **Resistencia básica a agotamiento de conexiones**: timeout de inactividad por conexión (`REQUEST_TIMEOUT_SECONDS`, 60 s por defecto) y cupo de concurrencia por proceso (`MAX_CONCURRENT_REQUESTS`, 64); el exceso recibe 503 con `Retry-After`. No sustituye la protección anti-DDoS del proveedor o proxy.
- **Cabeceras de seguridad**: Content-Security-Policy, `X-Frame-Options`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` y HSTS cuando se sirve por HTTPS.
- **Confianza TLS Android**: las compilaciones `release` exigen TLS y confían solo en autoridades certificadoras del sistema; CA instaladas por el usuario y HTTP claro se permiten únicamente en `debug` para desarrollo local. Una release para Play debe usar un certificado reconocido por el almacén del sistema Android.
- **Cuentas demo Android**: las credenciales ficticias solo se muestran en compilaciones `debug`; el flujo CI comprueba que no aparezcan en la pantalla de acceso `release`.
- **Guarda de integridad del estado**: cada guardado se valida antes de escribirse. Se rechazan tipos imposibles, `NaN`/`Infinity`, claves de contaminación de prototipo, identificadores duplicados, fechas inválidas, cantidades no positivas y documentos con más de 250 000 registros; las existencias se recalculan con el libro de movimientos y cualquier reparación queda auditada (`STATE_REJECTED` / `STATE_REPAIRED`). Un informe de solo lectura (`GET /api/integrity/verify`) detecta ediciones hechas por detrás en la base. Detalle en [docs/GUARDA_INTEGRIDAD_Y_ANTISABOTAJE.md](docs/GUARDA_INTEGRIDAD_Y_ANTISABOTAJE.md).
- **Cabecera Origin verificada** en toda mutación, además de la cabecera anti-CSRF `X-CP`.
- **Licencias firmadas** con HMAC-SHA256 y un secreto propio de cada instalación.
- **Copias de seguridad cifradas** (Fernet) cada día, con rotación y réplica opcional fuera del equipo; **auditoría** de las acciones de cada usuario.
- **Dependencias vigiladas** con Dependabot y `pip-audit` en CI; la ejecución genera SBOM CycloneDX de Python/npm como artefactos temporales de 14 días. Aún no hay firma/provenance por release.

## 🧰 Recomendaciones para producción

1. El valor seguro predeterminado es `NOVAGEST_DEMO_USERS=0`; al crear la primera base configura `NOVAGEST_ADMIN_PASSWORD` con una clave propia de al menos 10 caracteres. Solo habilita `NOVAGEST_DEMO_USERS=1` en pruebas locales aisladas.
2. Mantén `REQUIRE_ADMIN_TOTP=1` (valor por defecto) y activa la verificación en dos pasos de todos los administradores.
3. Usa **solo HTTPS** (`server/iniciar-https.ps1` con mkcert, o `deploy/` con Caddy) y nunca publiques el servidor por HTTP en Internet. `TRUST_PROXY` está desactivado por defecto; actívalo solo si un proxy inverso de confianza es el único acceso al servidor.
4. Provisiona `LICENSE_SECRET` (compartido con el emisor) y una `BACKUP_KEY` independiente; conserva también `data/backup-aead.key` cuando se genere localmente, fuera del repositorio y bajo respaldo cifrado. Nunca subas `data/` ni `certs/`. `BACKUP_KEY` se conserva como compatibilidad histórica para instalaciones antiguas; no la uses como único secreto de licencia en instalaciones nuevas.
5. Replica las copias fuera del equipo con `BACKUP_MIRROR_DIRS` (carpeta de red) o `BACKUP_WEBDAV_URL` (WebDAV), con verificación de que la copia se abre (regla 3-2-1), y **prueba la restauración** con regularidad.
6. Mantén **privado el generador de licencias**: protégelo con su clave de acceso, ábrelo solo por HTTPS y no lo expongas en Internet.
7. Publica tu contacto de seguridad: `python3 tools/generar_security_txt.py --contact <tu correo o URL https>` genera `web/.well-known/security.txt`.
8. Mantén las dependencias al día y usa una versión de Python que todavía reciba parches de seguridad.

---

<a id="english"></a>

## 🇬🇧 English

The security of NovaGest and of every business's data is a priority. Thank you for helping us keep it safe.

### 📦 Supported versions

| Version | Supported |
|---|---|
| NovaGest 1.0.x (`main` branch) | ✅ Receives security fixes |
| Earlier versions (CuadrePinar, `com.cuadrepinar.inventario`) | ❌ Unsupported: upgrade to NovaGest 1.0 |

### 📣 Reporting a vulnerability

> [!CAUTION]
> **Do not open a public issue, discussion, or pull request** to report a vulnerability: the details would be visible to everyone before a fix exists.

1. Use **GitHub private vulnerability reporting**: **Security** tab → **Report a vulnerability**, or go directly to [this form](https://github.com/yhquintero/inventario/security/advisories/new). Only the repository owner will see your report.
2. If the form is not available, open an issue titled "Security contact request" **without any technical details** and we will provide a private channel.

If the vulnerability affects a **specific installation** run by a business, also notify its operator: each server can publish its contact at `/.well-known/security.txt` ([RFC 9116](https://www.rfc-editor.org/rfc/rfc9116)).

Please include the affected component (Web, Android, server/API, license generator, Visual Control Panel, or tools), the version or commit, steps to reproduce (ideally a proof of concept), the estimated impact, and a suggested fix if you have one. Do not include real personal data, valid license keys, passwords, or a business's backups.

### 🔄 What happens next

- We will acknowledge and assess your report as soon as possible and keep you informed of progress.
- Please do not disclose details until a fix is available; we will agree on the disclosure timing with you.
- With your permission, we will credit you in the security advisory (GitHub Security Advisory) and in the [changelog](CHANGELOG.md).
- NovaGest does not currently offer a paid bug bounty program.

### 🎯 Scope

**In scope:** the server and API (`server/`: authentication, sessions, two-step verification, permissions, license verification, encrypted backups); the Web application (`web/`: XSS, CSRF, data leaks, service worker, local storage); the Android application (`app/`); the license generator and manager (`tools/license_studio.py`, `tools/generate_license.py`) and the Windows launchers (`server/*.ps1`, `tools/*.ps1`); forging license keys or bypassing their verification.

**Out of scope:** demo accounts on a local test installation (documented, and they must be disabled in production); installations that do not follow the [production hardening](#-production-hardening) guidance (for example, a server exposed over plain HTTP on the Internet); attacks that require physical access or an already compromised device; social engineering; volumetric denial of service; vulnerabilities in third-party dependencies without a demonstrable impact on NovaGest (report them upstream).

### 🔐 How NovaGest protects data

- **Passwords** hashed with PBKDF2-SHA256 (210,000 iterations) and a **5-minute lockout after 5 failed attempts**.
- **Two-step verification (TOTP)** with recovery codes, required by default for the Administrator role (`REQUIRE_ADMIN_TOTP=1`).
- **Expiring sessions** after inactivity (20 min) and a maximum duration (12 h), configurable with `SESSION_IDLE_MIN` and `SESSION_MAX_HOURS`.
- **Server-side permission checks**, an **anti-CSRF** header on every state-changing request, an **Origin/Sec-Fetch-Site check**, and **per-IP rate limits** on sign-in, recovery, and license requests. `tools/test_authorization_matrix.py` checks role denials across registered routes; it does not replace object-level authorization tests.
- **Basic connection-exhaustion resistance**: per-connection inactivity timeout (`REQUEST_TIMEOUT_SECONDS`, 60 s by default) and per-process concurrency cap (`MAX_CONCURRENT_REQUESTS`, 64); excess requests receive 503 with `Retry-After`. This does not replace provider or reverse-proxy DDoS protection.
- **State integrity guard**: every save is validated before it is written. Impossible types, `NaN`/`Infinity`, prototype-pollution keys, duplicate identifiers, invalid dates, non-positive quantities, and documents over 250,000 records are rejected; stock levels are recomputed from the movement ledger and every repair is audited (`STATE_REJECTED` / `STATE_REPAIRED`). A read-only report (`GET /api/integrity/verify`) detects edits made behind the app's back. Details in [docs/GUARDA_INTEGRIDAD_Y_ANTISABOTAJE.md](docs/GUARDA_INTEGRIDAD_Y_ANTISABOTAJE.md).
- **Security headers**: Content-Security-Policy, `X-Frame-Options`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and HSTS when served over HTTPS.
- **Android TLS trust**: release builds require TLS and trust only system certificate authorities; user-installed CAs and cleartext are allowed only by the debug variant for local development. A Play-distributed release must use a certificate trusted by Android's system store.
- **Signed licenses** using HMAC-SHA256 with a per-installation secret.
- **Encrypted daily backups** (Fernet) with rotation and optional off-device replication, plus an **audit log** of every user's actions.
- **Monitored dependencies** with Dependabot and `pip-audit` in CI; each run also produces temporary Python/npm CycloneDX SBOM artifacts retained for 14 days. Release signing/provenance is not yet implemented.

### 🧰 Production hardening

1. Start the server **without demo accounts**: `NOVAGEST_DEMO_USERS=0 NOVAGEST_ADMIN_PASSWORD=<secret, min. 10 chars>`.
2. Keep `REQUIRE_ADMIN_TOTP=1` (the default) and enable two-step verification for every administrator.
3. Use **HTTPS only** (`server/iniciar-https.ps1` with mkcert, or `deploy/` with Caddy) and never expose the server over plain HTTP on the Internet.
4. Store `LICENSE_SECRET` and `BACKUP_KEY` outside the server and the repository; never commit `data/` or `certs/`.
5. Replicate backups off-device with `BACKUP_MIRROR_DIRS` (network folder) or `BACKUP_WEBDAV_URL` (WebDAV), verifying that each copy opens (3-2-1 rule), and **test restores** regularly.
6. Keep the **license generator private**: protect it with its access key, open it over HTTPS only, and never expose it to the Internet.
7. Publish your security contact: `python3 tools/generar_security_txt.py --contact <your email or https URL>` generates `web/.well-known/security.txt`.
8. Keep dependencies up to date and run a Python version that still receives security patches.
