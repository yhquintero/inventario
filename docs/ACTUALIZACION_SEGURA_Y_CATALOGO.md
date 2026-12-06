# Catálogo limpio, provincias y operación segura

## Resolver «No encontrado» al vaciar

Existencia cero **no** significa catálogo vacío. Los productos con precio o historial siguen
existiendo y aparecen en «Catálogo completo». Vaciar un almacén tampoco equivale a borrar
el catálogo de todo el negocio.

Si al abrir el vaciado aparece HTTP 404 / «No encontrado», la ruta no está disponible en
el servidor que atiende la Web. Una causa probable es haber actualizado `web/` sin reiniciar
el Python anterior, o ejecutar el servidor desde otra carpeta. No se puede confirmar qué
proceso atiende `https://localhost:8443` en el equipo del propietario desde este entorno.

1. Descargar/guardar una copia y coordinar los cambios offline.
2. Actualizar **todo** NovaGest desde una revisión que incluya estos cambios.
3. Detener el servidor desde el Panel de Control y arrancarlo desde esa misma carpeta.
4. Comprobar que no queda otra instancia en el puerto 8443. No matar procesos desconocidos.
5. Recargar la Web; `/api/health` anuncia las capacidades y el identificador de instancia.
6. Abrir Inventario → Vaciar datos del proyecto. Revisar cantidades de productos y movimientos.
7. Solicitar aprobación; otro Administrador debe aprobarla en Centro de operaciones.
8. Introducir ID de aprobación, contraseña, TOTP nuevo y `VACIAR PROYECTO`.
9. Tras el éxito, volver a iniciar sesión: catálogo y movimientos deben estar vacíos;
   permanece un almacén principal vacío, usuarios, configuración y registros de seguridad.

No borrar manualmente la BD ni limpiar el almacenamiento del navegador para intentar resolver
un 404. Puede contener operaciones pendientes. La aplicación ahora explica el desfase en un
modal; no simula un borrado cuando el servidor no lo confirmó.

La migración de municipios respeta `resetEpoch`: no vuelve a crear los 168 municipios después
de un vaciado. Las pruebas comprueban esta condición y preservación de usuarios en una BD temporal.

## Provincias y tutor

- «Importar valores»: directorio plegable por provincia, con cantidad de almacenes, selección
  visible y apertura inicial de la provincia activa. Ya no se muestran 168 botones juntos.
- Selector superior: grupos provinciales y nombres ordenados alfabéticamente.
- Almacenes: encabezados por provincia, filtro existente y tarjetas ordenadas.
- Se reconocen provincia explícita, ubicación municipal con provincia y nombre provincial exacto,
  sin adivinar la provincia a partir de municipios ambiguos. Los demás aparecen en «Otros almacenes».
- El tutor utiliza el avatar vectorial local `web/public/tutor-orbit.svg`, sin recursos externos,
  animaciones constantes ni afirmaciones de IA. Conserva texto, teclado y ayudas por permisos.

## Doble aprobación: cambio importante

**Ahora se necesitan dos cuentas activas con rol Administrador para vaciar o restaurar.**
No hay autoaprobación ni excepción automática para instalaciones con una sola cuenta.
Configurar una segunda cuenta de una persona autorizada antes de planificar estas operaciones.

El solicitante crea una solicitud; el segundo administrador la revisa y aprueba desde su propia
sesión. Caduca a los 30 minutos y solo puede consumirse una vez. El vaciado queda ligado a la
huella de su vista previa; la restauración, al contenido exacto de la copia. Cambios de datos,
revocación del aprobador, caducidad, solicitud de otro usuario o reutilización se rechazan.
El vaciado sigue exigiendo contraseña y TOTP. La aprobación se basa en la sesión autenticada del
segundo administrador: no constituye una firma legal ni prueba de que sean personas físicas distintas.

## Lista de preparación y alertas persistentes

El Centro de operaciones muestra:

- copia local de menos de 24 horas;
- ensayo satisfactorio de la última copia, con comprobación de su huella;
- sesiones que reportan pendientes y sesiones sin reporte reciente;
- historial de alertas y recuperación: copia antigua/ausente, fallo de verificación o copia
  automática, disco bajo 10%, certificado local con menos de 30 días o no inspeccionable y
  pendientes de sincronización reportados.

La lista es orientativa: no bloquea activar mantenimiento, que puede ser necesario precisamente
para detener nuevas escrituras mientras se resuelve un problema. No confirma equipos sin sesión.
Las alertas se muestrean cada diez minutos en el bucle del servidor y al actualizar el centro.
Se guardan transiciones en SQLite, reteniendo hasta 500 eventos. No hay correo/push/SMS.
No se inspecciona desde fuera el certificado de un proxy: ese control requiere monitor externo.
Si el disco o la BD no permiten escribir, tampoco se puede garantizar persistir la alerta.

## Actualizaciones firmadas: herramientas, no instalador automático

`tools/release_manifest.py` firma un manifiesto de un artefacto con una **clave de publicación
ECDSA P-256 dedicada**, separada de TLS y licencias. Contiene producto, versión, revisión de
esquema declarada, nombre, tamaño y SHA-256 del archivo. La verificación usa una pública de
confianza proporcionada por el operador, nunca una pública incluida sin autenticar en el paquete.

Ejemplo de publicación (rutas ilustrativas, no claves incluidas):

```sh
git archive --format=zip --output=novagest-release.zip HEAD
python tools/release_manifest.py sign --artifact novagest-release.zip --manifest release.json --key /ruta-segura/publicacion-privada.pem --version 1.2.0 --schema 1
```

En el equipo receptor:

```sh
python tools/release_manifest.py verify --artifact novagest-release.zip --manifest release.json --key /ruta-confiable/publicacion-publica.pem --version 1.1.0 --schema 1
```

Las versiones y revisiones anteriores son ejemplos, **no** una declaración de lanzamiento o
compatibilidad real. El mantenedor debe asignar la revisión del esquema y probar las migraciones.
La herramienta rechaza firmas incorrectas, alteraciones, producto/formato/esquema incompatible
y versiones no superiores. `--allow-rollback` permite una vuelta atrás explícita, pero no omite
la firma ni la comprobación de esquema. Nunca descarga, descomprime, instala ni ejecuta el paquete.
No se han creado claves de producción ni firmado/publicado una distribución en esta entrega.

### Procedimiento reversible

1. Verificar firma con una pública recibida por un canal autenticado y comparar versión/esquema.
2. Activar mantenimiento, registrar revisión actual y crear/ensayar copia de la BD y sus claves.
3. Conservar el paquete anterior firmado y la copia en ubicación distinta al directorio de actualización.
4. Probar el paquete nuevo en una instalación de ensayo, con copia de datos y misma configuración.
5. Detener servicios y desplegar en un directorio nuevo; no sobrescribir claves ni datos.
6. Arrancar, comprobar salud/capacidades, roles, datos y sincronización antes de reabrir operación.
7. Si falla, detener, verificar el paquete anterior con autorización explícita de rollback y
   recuperar su copia de BD compatible. Nunca abrir una BD migrada con código antiguo sin comprobarlo.
8. Documentar cambios posteriores al respaldo: volver atrás puede perderlos. Coordinar clientes offline.

## Pruebas visuales automáticas

`tools/test_visual_matrix.mjs` sirve la Web real con API simulada y datos ficticios, recorre
los ocho roles, temas claro/oscuro, escritorio de 1440 px y móvil de 390 px. Captura Panel,
Inventario e Importar valores donde el rol tiene permiso, comprueba desbordamiento de página,
tutor y modal, comprueba el plegado de menú y recoge errores JS y un informe de contraste axe.

CI instala Chromium y publica las capturas/reportes durante 14 días. Las capturas no contienen
la base real del negocio. Los informes de contraste requieren revisión; todavía no existe una
línea base visual aprobada ni comparación píxel a píxel. La geometría y los errores JS sí hacen
fallar la prueba. No sustituye inspección manual ni pruebas en Edge/Windows.

**Estado local:** no se ejecutó la matriz completa por ausencia de Chromium en el entorno.
Sí pasaron pruebas de firma, doble aprobación, alertas, vaciado, restauración de ensayo, tutor,
permisos, precaché y las 93 comprobaciones de humo Web. CI remoto queda pendiente.
