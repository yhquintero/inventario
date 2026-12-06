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
**VACIAR PROYECTO**. No se ejecuta ninguna limpieza al instalar esta actualización.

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
