# Reposición, modales y vaciado administrativo

## Reposición al iniciar sesión

El aviso de entrada y la campana usan el mismo diálogo centrado de «Reposición sugerida».
Se mantienen sus cabeceras y acciones visibles; solo se desplaza la tabla. El aviso automático
respeta la configuración de alertas, el permiso de inventario y la preferencia diaria del usuario.
El tutor no se superpone a los diálogos. Los demás modales de la aplicación reciben un contenedor
de contenido desplazable, conservando sus nodos de formulario y sus barras de título/acciones.

## Vaciar datos del proyecto

Solo el rol **ADMINISTRADOR** puede acceder al botón en Inventario o ejecutar
`POST /api/project/reset`. Se exige sincronización, versión vigente y escribir
**VACIAR PROYECTO**, contraseña, TOTP y aprobación vigente de otro Administrador. No se ejecuta ninguna limpieza al instalar esta actualización.

La operación:

1. Crea y lee una copia previa; si falla o los datos cambiaron, no borra nada.
2. Vacía productos, movimientos, cuadres, tasas, historiales de precios, almacenes,
   entradas, clientes, créditos, fichas, controles IPV, encuestas y resúmenes semanales.
3. Vacía asientos/líneas contables, métricas, gastos recurrentes, presupuestos y cierres.
4. Conserva **usuarios, licencias, ajustes, información legal, catálogo de cuentas,
   centros, perfil financiero/QR y trazabilidad de seguridad/impresión**. Las copias
   de respaldo tampoco se borran por esta operación (siguen su política de retención).
5. Crea únicamente el almacén principal vacío; no carga productos de ejemplo.
6. Cierra todas las sesiones y registra la operación en la auditoría encadenada.

No es un borrado físico irreversible del disco: los datos permanecen en copias y registros
retenidos. Descarga la copia previa desde Copias y custodia su clave antes de realizar otras
operaciones; la retención normal de backups puede eliminarla posteriormente.

La marca `resetEpoch` impide que clientes con datos anteriores repueblen automáticamente
el servidor. Los cambios offline se conservan para revisión/exportación, no se fusionan.
Un cliente antiguo que no preserve la marca debe actualizarse antes de volver a escribir.
Coordina el vaciado con todos los usuarios y dispositivos. Para recuperar datos, usa el
procedimiento de restauración de Copias, teniendo en cuenta su alcance sobre usuarios.

## elTOQUE

Se distinguen HTTP 403 (acceso bloqueado), 429 (límite de consultas) y 503 (servicio no
 disponible). Las consultas se comparten y se espacian cinco minutos por proceso, tanto
tras éxito como tras fallo. No se usan proxies para evadir bloqueos, no se desactiva TLS,
no se inventan tasas y no se cambia a otra fuente sin intervención del usuario.

Cuando falla, el diálogo ofrece abrir elTOQUE en el navegador, registrar manualmente
las tasas o consultar Divisa. Una visita desde el navegador no garantiza acceso desde el
servidor. Para acceso automático garantizado hace falta un acuerdo/API autorizado por
el proveedor; esta entrega no afirma haber resuelto su restricción externa.

## Pruebas

- `python tools/test_project_reset.py`: base temporal, rol, confirmación, versión, fallo de copia,
  conflicto, preservación de usuarios, backup legible, barrera de sincronización y repetición.
- `node tools/test_modal_layout.mjs`: barras separadas, conservación del formulario, modal único
  de reposición y detección de cambios anteriores al vaciado.
- `python tools/test_eltoque.py`: formato, fecha, errores, caché defensiva y espera entre consultas.
- Permisos Web/servidor/Android: 1301 comprobaciones; precaché: 46 recursos y 35 imports.

Pendiente de validación manual: Edge/Windows con la base real, teclado virtual móvil y lectura
con lector de pantalla. No se ha borrado ni conectado la base local del propietario.


## Mejoras de control y presentación

### Vista previa y reautenticación del vaciado

Antes de confirmar, Inventario solicita `/api/project/reset-preview` (solo Administrador).
Muestra cantidades de productos, movimientos, almacenes, clientes, créditos, historiales,
cuadres, tasas, fichas, controles, encuestas, resúmenes y las tablas financieras afectadas.
La huella de la vista previa incluye versión, estado y datos financieros. Si cambian,
se exige revisar de nuevo, incluso si el cambio financiero no incrementó la versión del inventario.

El vaciado exige contraseña actual y **2FA TOTP activado**, con código de un solo uso.
Si se acaba de iniciar sesión usando un código, esperar al siguiente. Cinco fallos bloquean
la reautenticación del vaciado durante cinco minutos por cuenta. Las credenciales no se
almacenan en preferencias ni en la cola offline. Un fallo de copia consume el código validado:
el siguiente intento requiere un código nuevo. Las cuentas sin 2FA deben activarlo en Ajustes.
La protección nueva corresponde al vaciado total; no modifica la política de otras operaciones.

### Centro de estado de tasas

En Monedas, «Actualizar estado» consulta `/api/exchange/status` sin pedir nuevas tasas al proveedor.
Muestra elTOQUE/Divisa, último resultado, última consulta válida, fecha publicada y próximo momento
permitido por la espera local. La espera se muestra respecto a la hora observada, no como contador
en vivo. Actualizar estado permite revisarla. Consultas servidas desde caché también son consultas
válidas de la aplicación; no deben confundirse con nuevas mediciones del proveedor.

El historial de estado es **por proceso** y se reinicia con el servidor. No se presenta como
monitorización permanente. El éxito de una consulta tampoco significa que sus tasas se hayan
aplicado. Los valores guardados conservan su propia fecha/fuente.

### Reposición configurable

En Ajustes se elige incluir agotados sin ventas o considerar solo productos con ventas en
los últimos 30 días. Por compatibilidad se incluyen ambos por defecto. La tabla distingue
«Sin ventas recientes». El filtro se aplica tanto a la campana como a los avisos automáticos.
No se cambian existencias ni se generan compras al cambiar la preferencia.

### Menú de cristal

El lateral usa desenfoque progresivo, bordes y selección visible, con fondo opaco de respaldo.
En escritorio (>860 px), ☰ oculta/muestra el lateral y el contenido ocupa el espacio liberado;
en móvil sigue abriendo el cajón. `aria-controls` y `aria-expanded` describen el control.
La preferencia de ocultación dura la sesión de la página. Se contempla transparencia reducida
y colores forzados. Pendiente comprobar visualmente en Edge/Windows, tamaños móviles y lectores
de pantalla reales; las pruebas DOM/estáticas no sustituyen esa revisión.


## Operación coordinada

Consulta [Centro de operaciones](CENTRO_OPERACIONES.md) para mantenimiento, dispositivos,
favoritos, ensayos de restauración y tutor contextual.
