# Contrato de API NovaGest (resumen mantenido a mano)

La API vive bajo `/api/` y comparte sesión y estado entre el servidor Python, la Web y Android.
La autenticación de navegador usa la cookie `cp_session` (`HttpOnly`, `SameSite`); Android usa
`Authorization: Bearer`. Las mutaciones requieren `X-CP: 1`, sesión válida, rol permitido y la
licencia activa. Un error usa `{ "error": "…" }` y un código HTTP no exitoso.

## Endpoints operativos y de sesión

| Método y ruta | Acceso | Resultado / observaciones |
|---|---|---|
| `GET /api/health` | Público, mínimo | Disponibilidad, versión, latencia, uptime e ID efímero de arranque para correlacionar reinicios. No identifica clientes; detalles internos solo para Administrador/Jefe autenticados. |
| `POST /api/login` | Público | `{username,password,code?}`; crea cookie y devuelve perfil/estado 2FA. Solo con `X-CP-Client: android` incluye token Bearer en JSON. |
| `POST /api/logout` | Sesión | Revoca la sesión actual y limpia cookie. |
| `GET /api/me` | Sesión | Perfil público e intervalo de inactividad. |
| `GET /api/users` | Administrador/Jefe | Lista de perfiles de usuario. |
| `GET /api/state` | Sesión | Estado JSON completo, versión, días cerrados y metadatos. |
| `GET /api/state/version` | Sesión | Versión y metadatos para sondeo. |
| `GET /api/state?since=<versión>` | Sesión | Registros incrementales si el índice puede cubrir esa versión; si no, respuesta completa. |
| `PUT /api/state` | Sesión + rol | `{version,state}`. Control optimista: `409` si cambió la versión; `413` si excede tamaño; `423`/`403` por reglas de cierre/rol. |
| `POST /api/backups` / `POST /api/backups/:id` | Administrador | Crear o restaurar copia cifrada; incluye estado, usuarios, licencias y tablas financieras. Restaurar invalida todas las sesiones y se ejecuta en una transacción. Probar primero en un entorno separado. |

## Finanzas

`/api/fin/*` requiere sesión de Administrador, Jefe o Económico, salvo donde el registro de rutas
sea más restrictivo. `POST /api/fin/asientos` recibe `{fecha:"AAAA-MM-DD", descripcion, lineas:[{cuenta_id,centro_id?,debe,haber}]}`.
Cada asiento necesita dos o más líneas, importes finitos no negativos, una cuenta activa por línea y
`debe = haber` con igualdad exacta al céntimo. La creación es atómica y el libro es inmutable:
`DELETE /api/fin/asientos/:id` responde `409` y la corrección se hace con
`POST /api/fin/asientos/:id/reversar` (una sola vez por asiento). El cuerpo debe incluir
`motivo` como texto no vacío de hasta 500 caracteres (tras quitar espacios); `fecha` es opcional.
Sin motivo válido responde `400`; el motivo queda como descripción del asiento inverso. La comprobación de unicidad se repite dentro de la transacción.

| Método y ruta | Acceso | Resultado / observaciones |
|---|---|---|
| `GET /api/fin/asientos?desde=&hasta=&limit=&offset=&origen=&texto=&cuenta=&centro=` | Lectura financiera | Diario paginado con líneas y `cuadre` por asiento. |
| `GET /api/fin/libro/verificar` | Auditoría | Verifica la cadena `hash_prev`/`hash_libro` del libro; `{ok,total,roto_en?}`. |
| `GET /api/fin/periodos` | Lectura financiera | Estado de cada período: `ABIERTO`, `CERRANDO`, `CERRADO`, `REABIERTO` o `BLOQUEADO`. |
| `POST /api/fin/periodos/:periodo/cerrar` | Escritura financiera | Cierra el período (`AAAA-MM`) con asiento de cierre a `310301`; idempotente por período. |
| `POST /api/fin/periodos/:periodo/reabrir` | Solo Administrador | Reabre con asiento de reversión del cierre; un período `BLOQUEADO` no se reabre. |
| `POST /api/fin/periodos/:periodo/bloquear` | Solo Administrador | Bloqueo definitivo; impide nuevos asientos y reaperturas. |
| `GET /api/fin/conciliacion-pos?desde=&hasta=` | Lectura financiera | Cruza ventas POS, libro y tesorería por día: `dias`, `totales`, `cuadra`, `pendientes`. |
| `GET /api/fin/dossier/verificar?t=<token>&sha256=<hash>` | Público | Verifica el sello ECDSA-P256 del dossier y el SHA-256 del contenido. |
| `GET /api/fin/tributos/reglas` | Lectura financiera | Reglas tributarias por tipo de entidad, campos admitidos y fecha de cálculo. |
| `PUT /api/fin/tributos/reglas/:tipo` | Solo Administrador | Valida una regla con `referencia_legal`, vigencia y `parametros` explícitos; sin ellos el régimen TCP devuelve `null` en vez de una tasa inventada. |
| `GET /api/openapi.json` | Público | OpenAPI 3.0.3 generado desde las rutas reales, con `X-CP` en mutaciones. |

El libro se lleva en una única moneda funcional. Un asiento en otra moneda exige
`{moneda, tasa_cambio}` explícitos y distinta de `1`; no se inventan tasas ni se mezclan monedas.
Cambiar la moneda funcional con asientos registrados responde `409`. Los períodos cerrados,
bloqueados o en cierre y los días cerrados rechazan asientos con `423`.


## Estado compartido

`PUT /api/state` es un documento versionado; las secciones mutables se definen en
`server/novagest_server.py` (`WRITE`, `DELTA_SECTIONS`, `validate_change`). Clientes deben preservar
secciones desconocidas al editar el estado para evitar borrar datos de una versión nueva. Los cambios
de rol, día cerrado y limpieza municipal se validan en el servidor; las validaciones del cliente no
son una frontera de seguridad.

> Esta referencia enumera el contrato de las rutas principales, no sustituye OpenAPI. Al ampliar
> rutas, actualizar esta tabla y añadir pruebas de autorización, esquema, errores y sincronización.
