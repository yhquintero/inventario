# Centro de operaciones, ensayo y ayuda contextual

## Qué incorpora esta entrega

| Función | Acceso | Ubicación |
|---|---|---|
| Mantenimiento persistente | Administrador | Menú → Centro de operaciones |
| Centro de dispositivos/sesiones | Administrador | Centro de operaciones → Actualizar centro |
| Favoritos personales | Cualquier usuario, dentro de sus permisos | ☆/★ en la barra superior |
| Restauración de ensayo | Administrador | Copias → Ensayar restauración |
| Tutor contextual | Según permisos de la tarea | Tutor → guía → Mostrar sección / Señalar paso |

## 1. Mantenimiento

Indicar un motivo y confirmar **Activar mantenimiento**. El servidor espera a que terminen
las mutaciones API en curso antes de aceptar la activación. Mientras permanece activo,
rechaza las escrituras operativas con HTTP 423, incluso las de administradores. El estado
se conserva en SQLite tras un reinicio; no caduca automáticamente.

Se permiten lectura, entrada/salida de sesión y reportes de dispositivos. El Administrador
puede crear copias, ensayarlas, restaurarlas, vaciar el proyecto y finalizar mantenimiento.
Las demás operaciones quedan bloqueadas, incluidas las contables. Esto no pausa tareas
internas de respaldo ni impide editar archivos de la BD por herramientas externas.
La coordinación de mutaciones es por proceso; el servidor actual es de proceso único.

**Procedimiento recomendado:**

1. Avisar a todos los usuarios, especialmente quienes trabajen offline.
2. Guardar/sincronizar cambios y consultar el centro de dispositivos.
3. Tratar los reportes desconocidos o antiguos como pendientes de revisión, no como seguros.
4. Activar mantenimiento con un motivo y crear/descargar una copia.
5. Ensayar la restauración; revisar recuentos y advertencias.
6. Realizar la operación administrativa elegida. El vaciado conserva su contraseña + TOTP.
7. Finalizar mantenimiento explícitamente y comprobar las sesiones y la sincronización.

La Web conserva sus cambios rechazados en la cola local y pausa reintentos hasta conocer
el fin del mantenimiento. Android conserva Room ante un rechazo de mantenimiento y
no debe recargar sobre ese trabajo. Los clientes antiguos siguen sujetos al bloqueo del
servidor, pero deben actualizarse para disponer del tratamiento específico de pendientes.
Este modo no bloquea físicamente la edición offline: la coordinación humana es necesaria.

## 2. Dispositivos y sesiones

La tabla corresponde a **sesiones activas**, no a un inventario físico de equipos. Un mismo
navegador puede tener varias sesiones. Web y Android actualizados reportan periódicamente
su versión, versión de datos y si detectan cambios pendientes. Son datos declarados por
clientes, no pruebas independientes de integridad ni señales de autorización.

La tabla distingue la última actividad del servidor de la fecha del reporte. Después de
90 segundos sin reporte se muestra «Desconocidos / reporte antiguo». Clientes antiguos o
sin conectividad no pueden informar sus cambios locales. No se afirma que estén limpios.
Los reportes no contienen productos, importes, contraseñas o tokens. Solo Administrador
puede ver el conjunto de sesiones; las API existentes de sesiones personales no cambian.
Los reportes huérfanos se eliminan al recibir nuevos reportes. La tabla se actualiza mediante
el botón, sin prometer seguimiento instantáneo.

## 3. Favoritos por usuario

La estrella guarda/quita la sección actual; el lateral muestra hasta ocho accesos favoritos.
Se almacenan por identificador de usuario en `localStorage` de ese origen y navegador.
No se sincronizan entre dispositivos. Se filtran contra las rutas actuales y permisos cada
vez que se muestran, incluidos los cambios de rol. Una preferencia nunca concede acceso a
una API. Los datos corruptos o el almacenamiento bloqueado no deben romper la navegación.

## 4. Restauración de ensayo

**Ensayar restauración** descifra la copia y la restaura sobre una clonación SQLite temporal
en memoria, reutilizando la misma función de restauración que producción y una conexión
explícita para el índice de cambios. Se ejecutan `integrity_check` y `foreign_key_check`.
La conexión temporal se cierra tanto al completar como al fallar. El resultado muestra
recuentos; no devuelve hashes de contraseña ni el contenido completo de la copia.

No cambia datos operativos ni sesiones de producción. Sí registra el ensayo satisfactorio
en la auditoría de seguridad. Una copia inválida no se restaura en producción. El ensayo
**no ejecuta automáticamente una restauración real**, ni prueba recuperación en otro sistema,
compatibilidad de otra versión, disponibilidad futura de claves, enlaces externos o rendimiento.
La clonación consume memoria proporcional a la BD; programar ensayos en horario de baja carga.
Las mutaciones API esperan durante el ensayo para evitar carreras; las lecturas siguen disponibles.

## 5. Tutor contextual

Cada guía permite navegar a su sección, señalar un paso, avanzar, retroceder y pausar.
El elemento correspondiente recibe un contorno visible y se desplaza al área visible;
no se pulsa, no se cambia su valor ni se envía ningún formulario. La explicación permanece
escrita y se puede escuchar con las voces locales ya disponibles.

Si un elemento no existe, el tutor informa y mantiene la instrucción escrita. Algunas guías
señalan una región (por ejemplo el cockpit financiero) en vez de un campo concreto. Cerrar,
pausar, buscar otra guía o cambiar de contexto retira el resaltado. No hay progresión ni
acciones automáticas, micrófono o proveedor externo de IA. El progreso no se persiste.

## Verificación y pendientes

Pruebas locales añadidas: permisos de mantenimiento/dispositivos/ensayo; bloqueo de escrituras;
reporte de pendientes; ensayo válido e inválido; invariancia de datos/sesiones originales;
restauración real en una BD desechable; favoritos por cuenta y cambio de rol; resaltado sin clics.
Se mantienen pruebas de permisos, copias, finanzas, tutor, precaché y accesibilidad estática.

Pendientes: compilación/CI Android, pruebas instrumentadas de reintento en Room y revisión
manual en Edge, móvil, teclado y lector de pantalla. Ninguna base real del propietario se
ha vaciado o restaurado para validar esta entrega.


## Controles ampliados

Vaciado y restauración requieren ahora doble aprobación de Administradores distintos.
La lista de preparación, historial de salud y firma de paquetes se documentan en
[Actualización segura y catálogo](ACTUALIZACION_SEGURA_Y_CATALOGO.md).


## Acceso durante mantenimiento

La pantalla de entrada anuncia **Mantenimiento activo** y reserva el acceso a cuentas Administrador. El servidor rechaza el inicio de sesión de los demás roles y sus consultas protegidas, incluso con una sesión previa. Los Administradores conservan su autenticación y 2FA; las escrituras operativas siguen pausadas, mientras están disponibles los controles de recuperación autorizados.

La Web consulta la disponibilidad al arrancar y cada 15 segundos. Los equipos desconectados no conocen necesariamente un cambio de estado: coordine antes con los usuarios. No se borra el almacenamiento ni el trabajo pendiente. Al finalizar mantenimiento se recupera el inicio habitual. Actualice Web y servidor juntos para aplicar esta política.

En la pantalla de entrada, **Gestionar licencia** muestra la gestión sin el formulario **Entrar a la tienda**; **Cerrar** restaura ambos paneles. La licencia válida continúa siendo un requisito: el modo mantenimiento no omite licenciamiento ni autenticación.


## Pantalla completa y acceso seguro (revisión actual)

Con mantenimiento activo, el inicio muestra «Web en modo Mantenimiento» con diseño oscuro, indicador orbital y respeto por la preferencia de movimiento reducido. Una sesión Administrador restaurada también muestra esta pantalla; **Continuar a la administración** permite acceder a los controles autorizados, sin desactivar mantenimiento. Las operaciones normales permanecen pausadas. El motivo interno (por ejemplo, «Seguir») no reemplaza el título público.

El acceso incluye mostrar/ocultar contraseña y aviso de Bloq Mayús cuando el navegador lo informa. En 2FA aparecen **Usuario**, **Cambiar de usuario** y **¿El código no funciona?**. No se solicita compartir códigos.

La Web actualizada solicita un desafío tras verificar la contraseña. Para el segundo paso conserva en memoria de la aplicación solo usuario e identificador temporal; no guarda la contraseña en el estado pendiente ni vuelve a enviarla con el código. El servidor guarda únicamente el hash del identificador y metadatos de verificación, con caducidad de cinco minutos, vinculación a IP y estado de la cuenta, uso único y bloqueo por intentos. Un cambio de contraseña/rol/2FA invalida el desafío; una cuenta desactivada no puede completarlo. Una nueva solicitud para la misma cuenta sustituye la anterior.

El reinicio del proceso o un cambio de IP obliga a empezar de nuevo. El diseño es para el servidor de proceso único actual; no se ha añadido un almacén distribuido de desafíos. Android conserva su protocolo anterior por compatibilidad. La Web no vuelve al mecanismo anterior si el servidor carece de desafíos: pide actualizar ambos componentes. No se ha modificado la instalación del usuario.


## Avisos previos, disponibilidad y reapertura

En **Centro de operaciones → Horario estimado y aviso previo** indique inicio/fin en la hora local de este equipo y un mensaje público. Publicar no cambia el estado del servidor: activar y finalizar mantenimiento siguen siendo acciones manuales. Los equipos conectados consultan el aviso aproximadamente cada 15 segundos. Retirar aviso elimina la programación informativa, no finaliza el mantenimiento. No publique datos internos ni credenciales.

**Comprobar disponibilidad** informa aunque nada cambie: muestra la consulta, la hora y si sigue activo. Ante errores conserva el estado conocido y permite reintentar; no desactiva mantenimiento. Antes de **Finalizar mantenimiento**, se obtiene una lista actualizada de copia reciente/ensayo, pendientes y sesiones sin reporte. La confirmación es explícita; los avisos son informativos y no certifican la recuperación.

En **Ajustes → Seguridad**, **Actualizar seguridad** consulta los últimos eventos propios y el número de códigos de recuperación restantes, además de las sesiones. No vuelve a mostrar los valores de códigos ya emitidos.

### Cambio de confianza en proxies

Si usa `TRUST_PROXY=1`, configure `TRUSTED_PROXY_CIDRS` con las IP/redes reales del proxy. Por defecto solo se permite `127.0.0.1/32,::1/128`. Un proxy en otra máquina o contenedor debe declararse explícitamente. No use rangos universales. Mantenga el backend aislado y pruebe IP/HTTPS efectivos antes de reabrir.

### Configuración 2FA reforzada

Activar 2FA solicita la contraseña actual. Un autenticador activo no puede reemplazarse mediante una sesión: primero debe desactivarse con contraseña y código válido. El alta caduca en diez minutos, está ligada a la sesión que la inició y permite cinco intentos. Reiniciar el servidor obliga a generar un QR nuevo. Habilitar/deshabilitar revoca las otras sesiones. La recuperación de contraseña consume el TOTP utilizado.

Informe y trabajo pendiente, incluidas passkeys: [Revisión de seguridad y mejora continua](INFORME_SEGURIDAD_Y_MEJORA_CONTINUA.md).

### Aviso después de finalizar

Finalizar mantenimiento deja de mostrar el aviso publicado que ya había comenzado para esa fecha, aunque la hora estimada de fin todavía no haya llegado. Se conserva la bitácora; esto también oculta avisos anteriores identificables por la auditoría sin borrar datos. Un aviso de inicio futuro se conserva porque puede anunciar otra intervención. Para cancelarlo, use **Horario estimado y aviso previo → Retirar aviso**; retirar el aviso no activa ni desactiva mantenimiento. Si vuelve a publicarlo, se considera una decisión nueva. Equipos desconectados pueden seguir viendo el último estado conocido hasta volver a consultar el servidor.

Si la Web muestra un aviso tras la reapertura, actualice y reinicie Web y servidor juntos y recargue; compruebe que el aviso no tenga inicio futuro. En una instalación antigua cuya bitácora no permita identificar con seguridad la publicación, retírelo explícitamente desde el Centro de operaciones.

### Nova · tutor guiado

Nova aparece como un icono compacto. Al situar el puntero o enfocarlo con teclado muestra su nombre; pulsa el icono para abrir las guías. Arrástralo con ratón o pantalla táctil para moverlo. Si no puedes arrastrar, abre **Mover Nova** y elige una de las cuatro esquinas con el teclado o el puntero. La posición se guarda en este navegador; al cambiar el tamaño de la ventana se mantiene dentro de ella.

Las guías se filtran por permisos e incluyen clientes, almacenes, seguridad, mantenimiento y vaciado para quien corresponda. Nova muestra instrucciones y puede señalar elementos, pero no confirma operaciones. No escribas contraseñas, códigos ni datos sensibles en la búsqueda. La voz, si se usa, requiere una voz local disponible. Si un elemento no está disponible, usa la instrucción escrita; una guía no sustituye la revisión de la operación.

### Estado del aviso en el centro

En **Horario estimado y aviso previo**, pulse **Actualizar centro** para consultar el estado calculado por el servidor y la hora de esa consulta: sin aviso vigente, programado, publicado, horario terminado o fin estimado superado con mantenimiento aún activo. El horario es orientativo: nunca activa ni desactiva mantenimiento. La hora de consulta indica que es una muestra, no una garantía de conexión continua; si otra sesión cambia el estado conocido, se solicita actualizar de nuevo. Solo Administradores reciben este detalle operativo adicional. Si la Web y el servidor no son compatibles, se muestra la indicación de actualizar, no un estado inventado.
