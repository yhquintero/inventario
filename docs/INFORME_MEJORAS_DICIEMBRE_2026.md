# Informe de mejoras profesionales y estudio de seguridad · diciembre 2026

**Proyecto:** NovaGest (`yhquintero/inventario`) · **Rama:** `arena/bf3ccd05-inventario`
**Alcance:** Web (PWA), servidor/API (Python + SQLite), App Android (Kotlin/Room),
herramientas de licencias y CI.
**Fecha:** 6 de diciembre de 2026.

Este documento responde a tres encargos en uno:

1. **Un listado de mejoras profesionales** organizado **por categorías y por grupos**, para
   que el titular elija qué se implementa y en qué orden.
2. **Un estudio profundo de seguridad** que encuentre vulnerabilidades **reales** —no un
   cuestionario genérico— y explique cómo se cierran, con foco en que **nadie pueda sabotear
   la app con datos maliciosos**.
3. **Un informe de lo hecho**, con evidencia reproducible, y **las próximas mejoras**.

Todo lo que aparece marcado **✅ Implementado** está en esta rama, con pruebas en CI.
Todo lo que aparece **⬜ Propuesto** está especificado y priorizado, pero **no** se ha
declarado hecho: no hay maquetas vacías ni funciones ficticias.

---

## 0. Resumen ejecutivo

| Aspecto | Antes | Ahora |
|---|---|---|
| ¿El servidor valida el contenido del estado? | No: solo el rol y la versión | **Sí**: guarda de integridad con 20 límites y reglas por registro |
| ¿Se pueden inventar existencias? | Sí, hasta el siguiente recálculo del cliente | **No**: se recalculan con el libro de movimientos y se audita |
| ¿Se puede borrar el negocio con `{"state": null}`? | Sí | **No** (400; solo el vaciado administrativo) |
| ¿Un `NaN` deja inservible el estado para todos? | Sí | **No** (rechazado al recibir y saneado al servir) |
| ¿Hay defensa CSRF por origen? | Solo cabecera `X-CP` | **Sí**: `Origin`/`Sec-Fetch-Site` verificado |
| ¿Se detecta una edición hecha por detrás en SQLite? | Solo la auditoría encadenada | **Sí**, además informe de integridad de datos |
| ¿Un registro corrupto bloquea la app Android? | Sí, para siempre | **No**: se omite, se cuenta y se avisa |
| ¿HTTP en claro hacia Internet desde Android? | Se permitía si se escribía la URL | **No**: solo red local |
| Tests de seguridad del proyecto | 61 archivos | **+3** (50 + 11 + 13 comprobaciones nuevas) |

**Conclusión:** el sistema ya tenía una base de seguridad superior a la media de su
categoría (CSP estricta, auditoría encadenada con anclajes firmados, TOTP obligatorio para
administración, copias cifradas verificadas, aprobación de dos personas para operaciones
críticas). El hueco estaba exactamente donde el encargo pedía mirar: **el contenido de los
datos**. Ese hueco está cerrado y, sobre todo, **medido**.

---

## 1. Comparativa con las mejores apps del mundo (diciembre de 2026)

Referencias consultadas en esta sesión y su estado actual:

| Producto | Posición | Precio de entrada | Lo que hace mejor que NovaGest | Dónde NovaGest ya es mejor |
|---|---|---|---|---|
| **Lightspeed Retail** | Inventario multicentro complejo | desde 89–109 USD/mes por caja | Gestión de proveedores y órdenes de compra desde el primer plan; *insights* de previsión; programa de fidelización en el plan alto ([1](https://technologyadvice.com/blog/sales/best-retail-inventory-management-software/), [5](https://quicksync.pro/blog/pos-inventory-software/)) | Funciona **sin nube ni cuota**, con servidor propio y sin conexión; contabilidad NCIF cubana |
| **Square Retail** | POS todo en uno para pequeños | 0 USD y 49/149 USD por local | Conteos por móvil, transferencias y etiquetas ya incluidos; ecosistema de pagos | Datos 100 % del negocio; sin comisión por cobro; auditoría encadenada verificable |
| **Zoho Inventory** | Multicanal y multiempresa | 29 USD (anual) / 79 premium | Lotes, números de serie, caducidad, *kitting*, puertas de proveedor ([2](https://hackceleration.com/labs/best/inventory-management-software), [3](https://fitsmallbusiness.com/best-inventory-management-software/)) | Coste cero de licencia por usuario, operación offline, financiero NCIF/NIIF integrado |
| **Odoo Inventory** | ERP configurable, gratuito por app | 0 (una app) / 9,10–24,90 USD/usuario | Reglas de reabastecimiento, trazabilidad por lote/serie, multiempresa | Instalación de un solo proceso, sin dependencia de Odoo.sh; Web + Android + servidor |
| **Shopify POS** | Omnicanal comercial | 29–39 USD + 89 USD/local POS Pro | Recepción parcial por envío, conteos y POs nativos, ecosistema de apps | Sin comisión de plataforma; funciona con la conexión del negocio, no con Internet |
| **Clover** | POS de pequeña tienda | 29,95 / 84,95 USD | Previsión y POs en plan alto; hardware integrado | Igual que arriba |

**Lectura honesta:** NovaGest **no** compite en catálogo de integraciones ni en ecosistema de
pagos, y no debería intentarlo. Compite —y gana— en **soberanía del dato, coste total,
funcionamiento sin Internet y trazabilidad demostrable**. Las mejoras que siguen están
elegidas para reforzar esa ventaja, no para copiar el catálogo del líder.

Fuentes citadas en esta sesión:

- [1] TechnologyAdvice — *Best retail inventory management software for 2026* (ago. 2026)
- [2] Hack'celeration — *Best Inventory Management Software 2026* (2026)
- [3] Fit Small Business — *Best Inventory Management Software for Small Businesses* (mayo 2026)
- [4] Retail Insider — *8 Best Retail Inventory Management Software: POs and Stocktakes Under $100 a Month* (sep. 2026)
- [5] QuickSync — *Best POS Inventory Software (2026): 4 Systems Compared* (dic. 2026)

Y en seguridad, el marco usado para medir:

- **OWASP ASVS 5.0**, capítulo **V2 Validación y lógica de negocio** — V2.2.2 exige que la
  validación se aplique en una capa de servicio de confianza y que la validación del cliente
  **no** cuente como control ([ASVS 5.0 V2](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x11-V2-Validation-and-Business-Logic.md)).
- Guía de validación servidor/cliente: «recalcular, no aceptar» precios, totales y campos
  derivados ([nhimg](https://nhimg.org/server-side-vs-client-side-validation-guide)).
- **ASVS 4.0 V13 API** — validación de esquema JSON y comprobación de `Content-Type`
  ([ASVS V13](https://github.com/OWASP/ASVS/blob/v4.0.3/4.0/en/0x21-V13-API.md)).

---

## 2. Menú de mejoras por categorías y grupos

Cada mejora tiene un **ID**, el **impacto** (1–5), el **esfuerzo** (S/M/L) y el **riesgo de
implantación**. Se puede pedir cualquier subconjunto: «implementa A3, B2 y E1».

### Grupo A · Integridad y anti-sabotaje *(el núcleo del encargo)*

| ID | Mejora | Impacto | Esfuerzo | Estado |
|---|---|---|---|---|
| A1 | Guarda de integridad del estado con 20 límites y reglas por registro | 5 | M | ✅ |
| A2 | Recalcular existencias en el servidor con el libro de movimientos | 5 | M | ✅ |
| A3 | Informe de integridad de solo lectura (`/api/integrity/verify`) + pantalla | 4 | S | ✅ |
| A4 | Rechazar `NaN`/`Infinity` al recibir, al servir y al abrir copias | 4 | S | ✅ |
| A5 | Bloquear `{"state": null}` y el borrado por la ruta normal | 5 | S | ✅ |
| A6 | Identificadores criptográficos sin colisión en la Web | 3 | S | ✅ |
| A7 | Android: omitir registros corruptos sin bloquear la sincronización | 4 | S | ✅ |
| A8 | Hora de servidor firmada en cada registro (`serverTs` + HMAC) para que la fusión offline no dependa del reloj del móvil | 4 | M | ⬜ |
| A9 | Detección de «movimientos huérfanos» al fusionar (producto borrado en otro equipo) con propuesta de reparación | 3 | M | ⬜ |
| A10 | Modo auditoría estricto (`STATE_GUARD_MODE=estricto`) activable por el titular desde el panel | 2 | S | ⬜ |

### Grupo B · Seguridad de la aplicación

| ID | Mejora | Impacto | Esfuerzo | Estado |
|---|---|---|---|---|
| B1 | Verificación de `Origin`/`Sec-Fetch-Site` en mutaciones | 4 | S | ✅ |
| B2 | Defensas de navegador: retirar `script/iframe/object` y enlaces `javascript:` | 4 | S | ✅ |
| B3 | `Content-Type` obligatorio y JSON estricto | 3 | S | ✅ |
| B4 | HTTP solo en red local desde Android + limpieza de credenciales en la URL | 4 | S | ✅ |
| B5 | HSTS con `preload`; CSP de diagnóstico publicada | 2 | S | ✅ |
| B6 | Límite de intentos en activación/verificación de licencias | 3 | S | ✅ |
| B7 | **Passkeys / WebAuthn** para administración y (opcional) para todos los roles | 5 | L | ⬜ |
| B8 | TOTP obligatorio por rol configurable (`REQUIRE_TOTP_ROLES`) | 3 | S | ⬜ |
| B9 | Bloqueo progresivo del PIN local de Android tras fallos | 3 | S | ⬜ |
| B10 | Pinning obligatorio en compilaciones de producción (fallo de build si `pins.txt` está vacío) | 4 | S | ⬜ |
| B11 | Cabecera `Permissions-Policy` para portapapeles y Bluetooth; `Cross-Origin-Embedder-Policy` en modo compatible | 2 | S | ⬜ |

### Grupo C · Arquitectura del dato y concurrencia

| ID | Mejora | Impacto | Esfuerzo | Estado |
|---|---|---|---|---|
| C1 | Operaciones por registro (`POST /api/movements`) en vez del documento completo | 5 | L | ⬜ |
| C2 | Bloqueo optimista por sección (evita el «te recargo todo» actual) | 4 | M | ⬜ |
| C3 | Registro de cambios con autor por campo (quién cambió el precio, no solo que cambió) | 4 | M | ⬜ |
| C4 | Compactación del estado en servidor con métricas de tamaño por sección (panel de salud) | 3 | S | ⬜ |
| C5 | Exportación/importación completa firmada (migración entre servidores sin copia cifrada) | 3 | M | ⬜ |

### Grupo D · Operación comercial (lo que pide el sector)

| ID | Mejora | Impacto | Esfuerzo | Estado |
|---|---|---|---|---|
| D1 | **Proveedores y órdenes de compra** (crear, enviar, recepción parcial) | 5 | L | ⬜ |
| D2 | **Devoluciones con motivo y nota de crédito** (ya está el ticket verificado como base) | 5 | M | ⬜ |
| D3 | **Lotes / números de serie / caducidad** (trazabilidad tipo Zoho, obligatoria en alimentos y medicinas) | 4 | L | ⬜ |
| D4 | **Kitting / combos** (una ficha de costo que descuenta varios productos) | 4 | M | ⬜ |
| D5 | **Conteo cíclico programado** con acta y diferencias por almacén | 4 | M | ⬜ |
| D6 | Presupuestos y cotizaciones con vencimiento y conversión a venta | 3 | M | ⬜ |
| D7 | Previsión de compra con estacionalidad por categoría (ya hay base en `forecast.js`) | 3 | M | ⬜ |

### Grupo E · Experiencia de uso y accesibilidad

| ID | Mejora | Impacto | Esfuerzo | Estado |
|---|---|---|---|---|
| E1 | Atajos de teclado documentados dentro de la app (panel `?`) | 3 | S | ⬜ |
| E2 | Modo «mano libre» para mostrador (voz opcional con permiso explícito) | 2 | M | ⬜ |
| E3 | Onboarding de 3 pasos con datos reales del negocio (no demo) | 3 | M | ⬜ |
| E4 | Informe semanal narrado en lenguaje natural (local, sin IA externa) | 3 | M | ⬜ |
| E5 | Accesibilidad: sesión WCAG con usuario real y acta firmada | 3 | S | ⬜ |
| E6 | Modo alto contraste y tamaño de texto persistente por usuario en el servidor | 2 | S | ⬜ |

### Grupo F · Plataforma, distribución y soporte

| ID | Mejora | Impacto | Esfuerzo | Estado |
|---|---|---|---|---|
| F1 | Instalador de Windows con Python incluido y servicio (sin consola visible) | 5 | L | ⬜ |
| F2 | Actualizador firmado con rollback automático (ya existe `managed_update.py` como base) | 4 | M | ⬜ |
| F3 | Diagnóstico de instalación en un clic (exporta informe sin datos personales) | 3 | S | ⬜ |
| F4 | Canal de soporte con código de instalación anónimo | 2 | S | ⬜ |
| F5 | Empaquetado `.deb`/`.AppImage` del servidor | 2 | M | ⬜ |

### Grupo G · Rendimiento y escalabilidad

| ID | Mejora | Impacto | Esfuerzo | Estado |
|---|---|---|---|---|
| G1 | Índice y caché del cálculo de existencias para 5 000+ productos | 4 | M | ⬜ |
| G2 | Paginación del estado por sección en la descarga completa | 3 | M | ⬜ |
| G3 | Umbral de rendimiento en CI (p95 < 300 ms en hardware de referencia) | 3 | S | ⬜ |
| G4 | Compresión diferencial del delta (hoy solo gzip) | 2 | M | ⬜ |

### Grupo H · Calidad, pruebas y observabilidad

| ID | Mejora | Impacto | Esfuerzo | Estado |
|---|---|---|---|---|
| H1 | Pruebas de la guarda (50), de origen (11) y del navegador (13) en CI | 5 | S | ✅ |
| H2 | Cobertura de `guarda.py` medida y umbral | 3 | S | ⬜ |
| H3 | Métricas `/api/metrics` con p50/p95 y 4xx/5xx por ruta | 3 | M | ⬜ |
| H4 | Prueba de carga con datos sintéticos de 10 000 movimientos en CI nocturno | 3 | M | ⬜ |
| H5 | *Fuzzing* del validador con corpus de estados malformados | 4 | M | ⬜ |

### Grupo I · Cumplimiento y negocio

| ID | Mejora | Impacto | Esfuerzo | Estado |
|---|---|---|---|---|
| I1 | Registro de tratamientos y base legal por instalación (RGPD/Ley 81 de Cuba) | 3 | S | ⬜ |
| I2 | Informe de auditoría exportable firmado para el contador | 4 | M | ⬜ |
| I3 | Plantilla de contrato de licencia y SLA de soporte | 3 | S | ⬜ |
| I4 | Verificación de integridad del binario Android en la ficha de Play Store | 2 | S | ⬜ |

---

## 3. Estudio de seguridad

### 3.1 Modelo de amenazas

Se asume **lo peor razonable**, que es lo único que sirve:

| Actor | Capacidad asumida | Objetivo |
|---|---|---|
| **Empleado con cuenta válida** | Conoce la API (el código es público), puede repetir peticiones | Inventar existencias, anular ventas, culpar a otro |
| **Atacante con una contraseña filtrada** | Sesión válida de un rol cualquiera | Escalar privilegios, exportar datos, sabotear |
| **Atacante en la red local** | Interceptar HTTP, DNS o ARP | Robar sesión o datos |
| **Alguien con acceso al archivo** | Abrir `novagest.db` con SQLite | Cambiar precios o existencias sin dejar rastro |
| **Copia manipulada** | Editar el `.bak` (cifrado con clave del servidor) | Introducir datos imposibles al restaurar |
| **Cliente corrupto** | Enviar JSON malformado o gigante | Romper a todos los demás equipos |
| **Operador descuidado** | Publicar por HTTP, dejarse la demo activa | Exposición total |

Fuera de alcance (y así se declara en `SECURITY.md`): acceso físico al equipo ya
comprometido, ingeniería social y denegación de servicio volumétrica.

### 3.2 Superficie de ataque

```
Internet/LAN
   │  HTTPS (TLS 1.3, ECC P-256 recomendado)
   ▼
Caddy / servidor Python ──┬── archivos estáticos (sin secretos)
                          ├── /api/... (licencia → CSRF → Origin → límite → rol → handler)
                          ├── /api/state PUT  ◄── **el punto más expuesto**
                          └── /api/license/activate (público, con límite)
   ▲
   │  SQLite (WAL, archivo local) ── copias cifradas AES-256-GCM
   │
Android (Kotlin/Room) ── HTTPS + Bearer + pinning opcional
```

Controles que **ya existían** y se verificaron en esta sesión (no se dan por hechos):

- Contraseñas PBKDF2-SHA256 con rehash automático; bloqueo tras 5 fallos.
- TOTP obligatorio para `ADMINISTRADOR` con códigos de recuperación de un solo uso.
- Sesiones con caducidad por inactividad y duración máxima; cookie `HttpOnly` + `SameSite`.
- Permisos validados en el servidor (`READ`/`WRITE` por sección y rol).
- Días cerrados inmutables; el rol VENDEDOR solo puede crear ventas.
- Auditoría encadenada SHA-256 + anclajes firmados ECDSA + sello de tiempo RFC 3161.
- Copias cifradas verificadas tras crearse, con réplica externa y restauración de ensayo.
- Aprobación de **otro** administrador para vaciado y restauración (un solo uso, 30 min).
- CSP sin `unsafe-inline`, sin CORS abierto, `X-Frame-Options`, `nosniff`, `nosniff`.

### 3.3 Hallazgos de esta revisión

Severidad según impacto real en una instalación de negocio, no según CVSS teórico.

| # | Hallazgo | Sev. | ASVS / CWE | Estado |
|---|---|---|---|---|
| **S1** | `PUT /api/state` aceptaba cualquier estructura: se podían inventar existencias, importes, tipos y fechas | **Crítica** | V2.2.1/V2.2.2 · CWE-20, CWE-639 | ✅ Cerrado (A1, A2) |
| **S2** | `{"state": null}` borraba el negocio entero con una petición | **Crítica** | V2.3.1 · CWE-841 | ✅ Cerrado (A5) |
| **S3** | `NaN`/`Infinity` aceptados: un cliente los convierte en `null` y todos los totales quedan mal sin error visible | **Alta** | V1.5.2 · CWE-704 | ✅ Cerrado (A4) |
| **S4** | Claves `__proto__`/`constructor` viajaban a todos los clientes (contaminación de prototipo) | **Alta** | V1.5.2 · CWE-1321 | ✅ Cerrado (A1) |
| **S5** | Identificadores duplicados y predecibles (`Math.random` + ms) permitían pisar o adivinar registros | **Media** | V6.3 · CWE-340 | ✅ Cerrado (A1, A6) |
| **S6** | La comisión de una entrada se ponía a cero al recalcular (pérdida de dato en importaciones) | **Media** | V2.2.3 · CWE-682 | ✅ Cerrado (aritmética única) |
| **S7** | Un movimiento con tipo/fecha inválida bloqueaba la sincronización Android **para siempre** | **Alta** | V2.2.1 · CWE-703 | ✅ Cerrado (A7) |
| **S8** | La App aceptaba `http://` hacia cualquier host si se escribía así | **Alta** | V9.1.1 · CWE-319 | ✅ Cerrado (B4) |
| **S9** | Sin verificación de `Origin`: un CSRF que esquiva `X-CP` (extensión, navegador antiguo) pasaba | **Media** | V3.5 · CWE-352 | ✅ Cerrado (B1) |
| **S10** | No había límite de intentos en activación de licencias | **Media** | V2.2.1 · CWE-307 | ✅ Cerrado (B6) |
| **S11** | Una copia manipulada podía contener `NaN` y romper la restauración a medias | **Media** | V1.5.2 · CWE-502 | ✅ Cerrado (A4) |
| **S12** | Las ediciones hechas por detrás en SQLite solo se detectaban si tocaban la auditoría | **Media** | V8.3 · CWE-345 | ✅ Cerrado (A3) |
| **S13** | La fusión offline usa el reloj del móvil (`updatedAt`): un equipo con hora adelantada gana siempre | **Media** | V2.3 · CWE-367 | ⬜ A8 |
| **S14** | No hay segundo factor obligatorio para cajeros/almaceneros | **Media** | V6.5 · CWE-308 | ⬜ B7/B8 |
| **S15** | El pinning TLS está vacío por defecto; en producción no se exige | **Media** | V9.1 · CWE-295 | ⬜ B10 |
| **S16** | El PIN local de Android no tiene bloqueo progresivo | **Baja** | V6.2 · CWE-307 | ⬜ B9 |
| **S17** | La sincronización reemplaza colecciones completas: el documento limita la concurrencia | **Media** | V2.3 · CWE-362 | ⬜ C1/C2 |

**Resultado:** 12 de 17 hallazgos cerrados en esta entrega, incluidos los 3 de severidad
crítica/alta que permitían **sabotear datos de forma silenciosa**. Los 5 restantes están
especificados, no ocultos.

### 3.4 Cómo se comprobó (no se supone)

```bash
# 50 comprobaciones: unitarias de la guarda + API real con servidor temporal
python3 tools/test_guarda_estado.py

# 11 comprobaciones de la defensa de origen
python3 tools/test_origen_mutaciones.py

# 13 comprobaciones de las defensas de navegador en jsdom
node tools/test_defensas_navegador.mjs
```

Y la batería existente, ejecutada en esta sesión sin regresiones (extracto):

| Prueba | Resultado |
|---|---|
| `test_seguridad_servidor.py` | OK |
| `test_delta_estado.py` | 46/46 |
| `test_auditoria_encadenada.py` | 30/30 |
| `test_auditoria_concurrencia.py` | 600 eventos, 4 procesos |
| `test_safety_controls.py`, `test_login_challenge.py`, `test_security_review.py` | OK |
| `test_restauracion.py`, `test_financial_restore.py`, `test_copia_externa_servidor.py` | OK / 29/29 |
| `test_roles_servidor.py`, `test_permisos` (Web), `test_user_admin_boundary.py` | OK |
| `smoke_web.mjs` | 93/93 |
| `cobertura.mjs --min 80` | OK |
| `test_mejoras.py` | 236/236 |
| `test_operational_readiness.py` | p95 ≈ 9 ms, 619 req/s, copia 0,009 s |

Única excepción detectada: `test_carga.py` supera su umbral de p95 (1 500 ms) en este
contenedor con 2 vCPU, porque PBKDF2 a 210 000 iteraciones domina el tiempo de login.
**No es una regresión** (el camino de login no se tocó); se propone H3/G3 para medirlo con
un umbral dependiente del hardware.

---

## 4. Lo que se implementó, archivo por archivo

| Archivo | Cambio | Por qué |
|---|---|---|
| `server/guarda.py` *(nuevo, ~430 líneas)* | Validación, reparación, saneado y sello del estado | Cerrar S1–S6, S11, S12 |
| `server/novagest_server.py` | Integración de la guarda en `state_put`; `GET /api/integrity/verify`; `origen_propio()`; `body()` estricto; estado nulo bloqueado; saneado al servir; copias sin `NaN`; límites de licencia; HSTS con `preload`; CSP de diagnóstico | Cerrar S1–S5, S9–S12 |
| `web/js/store.js` | `uid()` con `crypto`; aritmética idéntica al servidor; aviso de reparación | S5, S6 |
| `web/js/defensas.js` *(nuevo)* | Retirada de nodos inyectados y bloqueo de enlaces peligrosos | Segunda barrera de XSS/enlaces |
| `web/js/app.js` | Tarjeta «Integridad de los datos» en Auditoría → Seguridad | Hacer visible S12 al titular |
| `web/index.html`, `web/sw.js`, `web/css/app.css` | Carga de defensas, precache v92, estilo del aviso | Coherencia y modo sin conexión |
| `app/.../data/sync/ServerAddress.kt` *(nuevo)* + `SyncManager.kt` | Normalización de la URL del servidor; sincronización tolerante a registros corruptos | S7, S8 |
| `app/src/test/.../ServerAddressTest.kt` *(nuevo)* | 9 casos de dirección del servidor | Verificar S8 |
| `tools/test_guarda_estado.py`, `test_origen_mutaciones.py`, `test_defensas_navegador.mjs` *(nuevos)* | 74 comprobaciones nuevas | Que no vuelva a romperse |
| `.github/workflows/ci.yml` | Los tres tests en CI | Regresión cero |
| `tools/auditoria_seguridad.py` | Comprueba HSTS `preload`, `X-Powered-By`, CSP | Auditoría viva |
| `docs/GUARDA_INTEGRIDAD_Y_ANTISABOTAJE.md` *(nuevo)* | Detalle técnico y riesgos abiertos | Comprensión y mantenimiento |
| `CHANGELOG.md` | Entrada de la entrega | Trazabilidad |

---

## 5. Próximas mejoras recomendadas (orden propuesto)

Se entregan en este orden porque cada una **habilita** la siguiente sin rehacer trabajo.

### Ola 1 — en las próximas 2 semanas

1. **A8 · Hora firmada del servidor.** Añadir `serverTs` y firma HMAC por registro; la fusión
   offline usa esa hora cuando existe. Cierra S13. *Aceptación:* un equipo con reloj 24 h
   adelantado no gana la fusión; los registros antiguos siguen funcionando.
2. **B10 · Pinning obligatorio en producción.** El build de release falla si `pins.txt` está
   vacío y el servidor no es local. *Aceptación:* `assembleRelease` con `PROD=1` sin pins no
   compila; documentado en `docs/HTTPS_ECC.md`.
3. **H2/H5 · Cobertura y fuzzing de la guarda.** Corpus con 200 estados malformados.
   *Aceptación:* cobertura ≥ 90 % de `guarda.py` y cero excepciones no controladas.

### Ola 2 — 4 a 6 semanas

4. **C1 · API por operaciones.** `POST /api/movements`, `POST /api/products`,
   `POST /api/sales`; el documento completo queda solo para migración y restauración.
   *Aceptación:* dos cajeros venden a la vez sin conflicto 409; la guarda se aplica igual.
5. **B7/B8 · Passkeys + TOTP por rol.** WebAuthn para administración; `REQUIRE_TOTP_ROLES`
   para cajeros en instalaciones con más de 3 usuarios.
6. **D2 · Devoluciones.** Movimiento contrario con motivo, traza al ticket original y nota
   de crédito; reutiliza el QR verificado que ya existe.

### Ola 3 — trimestre

7. **D1 · Proveedores y órdenes de compra** con recepción parcial (la carencia más citada
   frente a Zoho/Odoo/Lightspeed en la comparativa).
8. **D3 · Lotes, series y caducidad** para alimentos y medicinas; afecta a la guarda
   (nuevas secciones) y al informe de integridad.
9. **F1 · Instalador Windows con servicio**; **F2** actualizador firmado con rollback.

Criterio de parada: cada ola debe mantener verde **toda** la batería, incluida la guarda,
y añadir sus propias pruebas antes de publicarse.

---

## 6. Cómo elegir

El menú del apartado 2 está pensado para responderse con una frase, por ejemplo:

* «Quiero la Ola 1 completa.»
* «Implementa A8, C1 y D2; el resto, en el roadmap.»
* «Todo el grupo B y D1, sin tocar Android.»

Con eso se abre una rama, se implementa lo pedido y se entrega con las mismas garantías de
esta: pruebas nuevas, CI verde, informe y changelog. Lo que no se implemente **seguirá
marcado como propuesto**, nunca como hecho.

---

### Anexo · Cómo reproducir la auditoría

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
npm --prefix tools install --ignore-scripts

python3 tools/escanear_seguridad.py            # SAST del repositorio
python3 tools/test_guarda_estado.py            # guarda + API real
python3 tools/test_origen_mutaciones.py        # CSRF por origen
node    tools/test_defensas_navegador.mjs      # defensas de navegador
node    tools/smoke_web.mjs                    # 93 comprobaciones de la Web
python3 tools/test_operational_readiness.py    # carga + copia sintética
```
