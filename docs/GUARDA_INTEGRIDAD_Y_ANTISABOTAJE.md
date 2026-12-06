# Guarda de integridad y defensa contra datos maliciosos

**NovaGest · diciembre de 2026** · Complementa `docs/AUDITORIA_SEGURIDAD_2026.md`,
`docs/INFORME_SEGURIDAD_Y_MEJORA_CONTINUA.md` y `docs/certificacion/C-OWASP-ASVS.md`.

> Resumen en una frase: el servidor ya no *cree* al cliente. Cada guardado se valida,
> las existencias se recalculan con el libro de movimientos, lo imposible se rechaza con
> explicación y lo descuadrado se repara dejando constancia.

---

## 1. El problema que resuelve

Toda la operación (Web y App) se guarda en un único documento JSON versionado
(`app_state.data`). Es un diseño deliberado y cómodo —un solo estado, conflictos por
versión, descarga incremental—, pero convierte `PUT /api/state` en la puerta más ancha
del sistema: **quien consigue una sesión válida puede enviar cualquier JSON**.

Antes de esta entrega, el servidor comprobaba *quién* podía escribir cada sección
(`WRITE`, día cerrado, rol VENDEDOR…) y *cuándo* (`version`), pero no **qué**. Con una
sesión válida (un cajero, un portátil prestado, un script con la cookie) se podía:

| Ataque posible antes | Efecto | Ahora |
|---|---|---|
| Subir `stockActual: 999999` sin movimientos | Inventario falso; la Web recalcula al vuelo y parece legítimo hasta el siguiente guardado | Reparado con el libro de movimientos + auditoría `STATE_REPAIRED` |
| `quantity: -50` en una venta | Dinero «recuperado» sin registrar una salida | **Rechazado (422)** |
| `precioVentaUsd: 1e308` o `NaN` | Rompe totales y gráficos de todos los clientes | **Rechazado (422)** |
| `"__proto__": {...}` en un producto | Contaminación de prototipo en el navegador de los demás | **Rechazado (422)** |
| Dos productos con el mismo `id`, o dos movimientos | Registros que se pisan al fusionar | **Rechazado (422)** |
| `"date": "2026-02-30"` | Cuadres y cierres de día incoherentes | **Rechazado (422)** |
| `{"state": null}` | Negocio entero borrado con una petición | **Rechazado (400)** |
| Texto de 1 MB y caracteres de control en una nota | Estado hinchado, registros ilegibles | **Rechazado (422)** |
| Copia manipulada con `NaN` | Restauración con datos imposibles | **Rechazado al abrir y al restaurar** |

La cadena de auditoría (`S-01`) y los anclajes firmados (`S-12`) ya detectan **después**
que algo se cambió. La guarda evita que entre **antes**.

---

## 2. Cómo funciona

```
Web / App ──PUT /api/state──►  route(): licencia → CSRF → Origin → rate limit
                                      │
                                      ▼
                       validate_change()  (¿puede este rol? ¿día cerrado?)
                                      │
                                      ▼
        guarda.validar(state) ──┬──► 422 STATE_REJECTED   (no se escribe nada)
                                │
                                ├──► reparación de existencias + avisos
                                │
                                ▼
                    compactar_estado() → SQLite (versión+1) → índice delta
                                      │
                                      ▼
                    200 { ok, version, integrity: { repaired, warnings } }
```

### 2.1 Rechazo duro (`422`)

`server/guarda.py` recorre el documento completo con límites explícitos:

| Comprobación | Límite |
|---|---|
| Registros totales / por sección | 250 000 / 120 000 |
| Cadena | 20 000 caracteres |
| Identificador | 200 caracteres |
| Importes | \|x\| ≤ 1·10¹² |
| Cantidades | 0 < q ≤ 1·10⁹ |
| Anidamiento | 12 niveles |
| Claves por objeto | 200 |
| Claves prohibidas | `__proto__`, `constructor`, `prototype` |
| Secciones | solo las conocidas (`products`, `movements`, …) |
| Fechas | `AAAA-MM-DD` y existente en el calendario |
| Caracteres | sin C0/C1 de control |
| Números | finitos (`NaN`/`Infinity` fuera) |

Cada rechazo devuelve hasta 10 motivos legibles y la versión vigente para que el cliente
recargue sin perder su trabajo:

```json
{ "error": "El estado contiene datos no válidos y no se ha guardado. Recargue la aplicación y repita la operación.",
  "code": "STATE_REJECTED",
  "motivos": ["movements[0].quantity: la cantidad debe ser mayor que cero"],
  "version": 412 }
```

### 2.2 Reparación blanda (auditada)

Lo que sí puede venir descuadrado de una versión anterior se corrige en vez de bloquear:

* **Existencias**: `stocks`, `stocksInicial`, `stockInicial` y `stockActual` se recalculan
  con la misma fórmula que `recalcProduct` de la Web y del servidor
  (`ENTRADA` suma, `VENTA`/`SALIDA` resta, por almacén, ordenado por fecha y `createdAt`).
* **Importes**: si `importeUsd ≠ cantidad × precio` (± 0,011), se informa en
  `integrity.warnings` y se audita `STATE_WARN`. Con `STATE_GUARD_MODE=estricto` se
  rechaza (útil en auditorías).
* **Movimientos sin almacén**: se informa y el cliente los asigna al principal.

La Web muestra el aviso: «El servidor comprobó los datos y corrigió las existencias de N
producto(s) con el libro de movimientos».

### 2.3 Informe de integridad (solo lectura)

`GET /api/integrity/verify` (Administrador, Jefe, Supervisor, Económico, Contador,
Auditor) responde sin modificar nada:

```json
{ "ok": false, "version": 412, "sello": "9f2c…",
  "resumen": { "alta": 1, "media": 2 },
  "hallazgos": [ { "severidad": "alta", "tipo": "existencias",
                   "detalle": "«SACO DE CEMENTO»: guardado 777, libro de movimientos 25" } ] }
```

Se usa **Auditoría → Seguridad → 🧮 Integridad de los datos → Comprobar ahora**. Detecta
exactamente lo que no detecta la cadena de auditoría: una edición hecha por detrás en el
archivo SQLite o una copia restaurada con datos retocados.

---

## 3. Otras capas añadidas en esta entrega

| Capa | Dónde | Qué evita |
|---|---|---|
| **JSON estricto** | `Api.body()` | `NaN`/`Infinity` (rompen `JSON.stringify` del cliente) |
| **`Content-Type` obligatorio** | `Api.body()` | cuerpos cruzados de formularios o texto |
| **Origin / Sec-Fetch-Site** | `Api.origen_propio()` | CSRF que esquiva la cabecera `X-CP` |
| **Estado nulo bloqueado** | `state_put` | borrado total con una petición |
| **Saneado al servir** | `guarda.sanear()` en `state_get` | una base corrupta no rompe a todos los clientes |
| **Copias sin `NaN`** | `abrir_copia`, `make_backup` | copias que no se pueden volver a leer |
| **Límite en licencias** | `RATE_LIMITS` | prueba de claves a ciegas |
| **CSP de diagnóstico** | `CSP_DIAGNOSTICO` | páginas de ayuda sin formato por herencia de la CSP de la app |
| **HSTS preload** | `headers_common()` | primer acceso por HTTP |
| **Defensas de navegador** | `web/js/defensas.js` | `<script>`/`<iframe>` inyectado y enlaces `javascript:` |
| **`uid()` criptográfico** | `web/js/store.js` | identificadores predecibles y colisiones |
| **Android tolerante** | `SyncManager` | un registro corrupto bloquea la sincronización para siempre |
| **HTTP solo en LAN** | `ServerAddress.kt` | sesión y datos por HTTP en claro hacia Internet |

### 3.1 Por qué la defensa es en capas

Ninguna capa basta sola:

* La **CSP** no impide que un dato corrupto llegue al servidor.
* La **guarda** no impide que un usuario con permiso borre sus propios datos.
* La **auditoría encadenada** no impide nada: solo prueba lo que pasó.
* El **anclaje firmado** detecta un borrado del final del registro, no un cambio de precio.

Juntas sí: la guarda define qué es un dato válido, la auditoría deja constancia de lo
rechazado/reparado, el anclaje sella el resultado y la UI lo muestra en lenguaje humano.

---

## 4. Verificación

```bash
python3 tools/test_guarda_estado.py       # 50 comprobaciones (unitarias + API real)
python3 tools/test_origen_mutaciones.py   # 11 comprobaciones
node    tools/test_defensas_navegador.mjs # 13 comprobaciones (jsdom)
```

Lo que demuestran (extracto):

1. `quantity: -50` → **422**, el estado guardado no cambia, la cantidad sigue en 2.
2. `NaN` crudo en el JSON → **400** al parsear.
3. `Content-Type: text/plain` → **400**.
4. `{"state": null}` → **400** y los productos siguen ahí.
5. `stocks.w1 = 1000` con un libro de 5−2 → **200** con `integrity.repaired: 1` y el
   estado guardado queda en 3.
6. Las acciones `STATE_REPAIRED` y `STATE_REJECTED` aparecen en el registro de seguridad.
7. Tras editar el SQLite por detrás, `/api/integrity/verify` devuelve `ok: false` con el
   hallazgo `existencias`.
8. Un `<script>` inyectado en `#app` se retira y su código **no** se ejecuta.
9. Un enlace `javascript:` se cancela; uno del propio sitio no.
10. `Origin: https://sitio-malicioso.example` → **403 BAD_ORIGIN**; mismo origen → 200.

---

## 5. Riesgos que siguen abiertos (honestidad)

| Riesgo | Por qué no se cierra aquí | Mitigación recomendada |
|---|---|---|
| **LWW por registro** | El estado es un documento; dos ediciones del mismo producto se resuelven por `updatedAt` | Operaciones por registro (ver `docs/INFORME_MEJORAS_DICIEMBRE_2026.md`, M1) |
| **Sin MFA para roles no administradores** | Un cajero con contraseña filtrada puede vender con su cuenta | Passkeys/TOTP obligatorio por rol (M2) |
| **Sin límite de intentos en el PIN local de Android** | El PIN es del propio dueño del teléfono; el Keystore ya lo protege del resto de apps | Añadir bloqueo progresivo local (M4) |
| **Reversión a una versión anterior del servidor** | No hay attestation de arranque | Manifiesto firmado y comprobación de huella ya existen; falta monitorizarlo |
| **Pinning vacío por defecto** | Instalación en LAN con mkcert | Rellenar `assets/pins.txt` en producción (documentado) |

Ninguno de estos riesgos permite sabotear datos de forma silenciosa: la guarda y la
auditoría lo impiden o lo dejan a la vista.

---

## 6. Variables de entorno nuevas

| Variable | Por defecto | Para qué |
|---|---|---|
| `STATE_GUARD_MODE` | `reparar` | `estricto` rechaza también importes descuadrados |
| `NOVAGEST_EXTRA_ORIGINS` | vacío | Orígenes adicionales permitidos en mutaciones (Web embebida) |
| `MAX_RECORDS` / `MAX_SECTION_RECORDS` | 250 000 / 120 000 | (en `guarda.py`) ajustar solo con datos medidos |
