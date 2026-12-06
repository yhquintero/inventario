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
