# Bloqueo circular entre licencia y mantenimiento

## Síntoma

Al verificar o activar una licencia, aparece «Mantenimiento activo: no se admiten cambios». No es un diagnóstico de firma incorrecta ni de expiración: es una denegación de mantenimiento (HTTP 423).

## Causa corregida

La barrera de mantenimiento admitía login pero rechazaba los POST públicos de verificación, activación y solicitud de licencia. El cliente exige licencia antes de mostrar el acceso; por tanto, el Administrador podía quedar atrapado antes de identificarse.

Se exceptúan únicamente esas tres rutas. Conservan sus validaciones normales. La activación no desactiva mantenimiento; inventario y otras escrituras siguen bloqueados. La autorización administrativa y 2FA no se relajan.

## Recuperación de la instalación

1. Conservar los cambios pendientes. No limpiar almacenamiento del navegador, desinstalar ni vaciar la base.
2. En el equipo servidor, guardar una copia consistente mediante el procedimiento habitual antes de actualizar.
3. Instalar la versión que incluye esta corrección y reiniciar únicamente el servicio de NovaGest. Actualizar solo la Web o recargar no corrige el servidor antiguo. No sustituir la carpeta de datos ni regenerar llaves.
4. Verificar/activar la licencia válida y entrar con una cuenta Administrador y su segundo factor, si corresponde.
5. Abrir Centro de operaciones, revisar el estado y finalizar mantenimiento manualmente cuando sea seguro. Después revisar/sincronizar pendientes, sin borrar conflictos.
6. Si continúa: registrar versión instalada, ruta que devuelve el error y código HTTP. Nunca enviar la clave de licencia, contraseña o códigos 2FA. Un 402, 401 y 423 requieren diagnósticos distintos.

No se accedió a la instalación del usuario ni se apagó su mantenimiento desde esta sesión.

## Regresión

`tools/test_operations.py` verifica, con mantenimiento activo y base temporal: firma inválida rechazada, licencia expirada rechazada, licencia válida verificable y activable, mantenimiento conservado y escrituras operativas aún bloqueadas. También conserva las pruebas de entrada administrativa y denegación a otros roles.

## Mejoras recomendadas

- Mostrar licencia, sesión y mantenimiento como estados separados, con mensajes y acciones específicos.
- Panel local de diagnóstico: versión instalada, reloj del servidor, validez de licencia y estado de mantenimiento, sin secretos.
- Alertas de expiración anticipadas, sin cerrar operaciones por un error transitorio de conexión.
- Prueba integral por navegador del ciclo licencia expirada → renovación → login con 2FA → reapertura.
- Procedimiento de recuperación local autorizado y auditado; nunca una contraseña maestra o un desbloqueo público.

## Herramientas de asistencia añadidas

Desde la carpeta actualizada de NovaGest, en el mismo equipo servidor:

- `python tools/diagnose_runtime.py --url ORIGEN_REAL`: consulta revisión/instancia/reinicio pendiente, capacidad de renovación durante mantenimiento, reloj, licencia y mantenimiento. No imprime la clave de licencia. Sustituir ORIGEN_REAL por la dirección efectiva; para HTTP solo admite loopback. Para HTTPS privado utilizar `--ca ruta-al-certificado-CA.pem` cuando corresponda, sin desactivar TLS.
- `python tools/recover_local_access.py --url ORIGEN_LOOPBACK_REAL`: exige una dirección local explícita. Confirma licencia con el servidor, pide clave oculta solo si hace falta, verifica activación, autentica Administrador con contraseña y 2FA/código de recuperación, pide motivo y confirmación REABRIR. La reapertura se audita en el servidor. No modifica SQLite, no omite autenticación, no escribe secretos en archivos ni los admite por argumentos. Cierra su sesión al terminar.

La segunda herramienta también puede ayudar cuando la licencia ya es válida pero la interfaz antigua está atrapada: usa directamente la autenticación normal. Si necesita activar y el servidor antiguo devuelve 423, sigue siendo imprescindible actualizar/reiniciar el servidor. No garantiza acceso si las credenciales, licencia, segundo factor o configuración TLS no son válidos.

### Mejoras de interfaz y estado

- Un 423 de mantenimiento al activar tiene una explicación específica, no un diagnóstico falso de licencia inválida.
- Pantalla de licencia distingue sesión y licencia; mantenimiento se presenta como condición separada.
- Aviso de renovación hasta 30 días antes en el área autenticada, sin cerrar sesión por el aviso.
- El chequeo periódico no cierra sesión por respuesta transitoria no concluyente; el servidor sigue aplicando licencia y permisos en cada petición. Un resultado explícito de licencia inválida sí mantiene el bloqueo.

### Evidencia y límites

Pruebas del módulo Web para 423, indisponibilidad frente a licencia inválida y avisos; regresiones de operaciones/activación y desafíos 2FA; smoke Web 93/93 y diagnóstico de instancia. La herramienta local requiere validación en la instalación real. La prueba integral **en navegador con servidor real**, renovación, 2FA y reapertura en un solo recorrido todavía está pendiente; no sustituirla por pruebas de funciones. Tampoco se ha verificado la clave concreta del usuario ni accedido a su equipo.

## Continuación cuando el servidor ya tiene licencia válida

Si la activación recibe 423 de mantenimiento, la Web consulta de nuevo `/api/license/status` con `cache: no-store`. Solo un HTTP correcto con `valid: true` permite continuar al login usando la licencia **ya activa**. No afirma que la clave recién pegada haya sido activada; tampoco utiliza caché offline para autorizar esta salida. La contraseña, 2FA y restricciones de mantenimiento siguen aplicándose. Si no hay licencia válida, hay que corregir el servidor y completar la activación normal.

### Diagnóstico visual y Panel Windows

`/access-diagnostics.html` funciona como página independiente sin inicio de sesión. El botón **Diagnosticar acceso** del Panel abre esta página en el puerto del servidor gestionado. También hay un enlace en la pantalla de licencia. Presenta servidor compatible/antiguo o no confirmado, reinicio pendiente, reloj, licencia y mantenimiento. Exporta únicamente campos seleccionados; no exporta respuestas completas de API. Si la página no existe en la instalación, hay que actualizar los archivos Web del servidor correcto.

### Reapertura comprobada por el servidor

Todas las reaperturas, incluida la herramienta local, ejecutan `preparation_checklist()` dentro de la operación del servidor y registran resultado y motivo en `MAINTENANCE_PREFLIGHT`. Si falla esa comprobación, no se ejecuta el cambio de estado. Los puntos incompletos quedan registrados, pero **no se exige que todos estén en verde**: se conserva la decisión administrativa para evitar otro bloqueo circular con dispositivos desconectados. El checklist Web muestra las advertencias antes de confirmar.

Pruebas nuevas: salida por licencia activa consultada en línea, rechazo si inválida o sin conexión aunque haya caché, y evidencia de preflight al reabrir. Panel Windows y página de diagnóstico pendientes de validación visual real; no se ha inspeccionado el servidor del usuario.
