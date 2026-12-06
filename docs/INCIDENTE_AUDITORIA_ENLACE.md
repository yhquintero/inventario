# Incidente: enlace roto en el registro de seguridad

## Qué significa

El número indicado por «la línea no apunta al hash de la anterior» es el **ID de la primera fila que falla**, no necesariamente la fila causante. La fila anterior presente podría no ser la original. Puede haber concurrencia entre procesos, cambios o eliminación de filas, restauración parcial u otras causas; el mensaje no demuestra cuál ocurrió ni implica por sí solo manipulación. Una cadena que coincide tampoco prueba que el final no se haya truncado; revisar anclajes existentes.

En esta rama se protegió la lectura de la última huella y la inserción de eventos nuevos con una transacción SQLite, también entre procesos. Esto previene una carrera concreta en `audit()`; **no reconstruye ni autentica registros antiguos**, ni demuestra que esa fuera la causa del ID 303. No elimina la advertencia de una cadena ya rota. Se debe desplegar solo siguiendo el procedimiento de cambios, tras preservar la evidencia.

## Contención y preservación (administrador)

1. Detener las operaciones sensibles y avisar al responsable. Registrar fecha/hora, instalación y mensaje exacto. No borrar filas, recalcular hashes, crear un nuevo anclaje como si validara el historial ni restaurar sobre la base en producción.
2. Preservar la base completa y sus archivos SQLite asociados de forma consistente, con ayuda de un administrador: idealmente detener limpiamente **todos** los procesos que escriben, luego copiar el directorio de datos completo, incluyendo `novagest.db` o la base antigua `cuadre.db` y cualquier `-wal` y `-shm` presente, además de anclajes, configuraciones y claves necesarias, con acceso restringido. No copiar solamente el `.db` mientras el servidor esté activo: puede haber cambios en WAL. Conservar la copia original sin modificar y registrar sus hashes SHA-256 y la hora; trabajar sobre otra copia. Si no se puede detener, usar un procedimiento de instantánea SQLite coherente por personal cualificado, sin alterar ni descartar los archivos originales.
3. Conservar por separado las copias y anclajes anteriores al incidente, junto a sus fechas y hashes. **Las copias `.bak` normales de NovaGest no incluyen la tabla de auditoría de seguridad `audit` ni `audit_anchors`; no bastan para recuperar esta evidencia.** Pueden servir para los datos operativos, no para probar la cadena de seguridad. No subir bases, claves ni información privada a servicios externos.
4. En un entorno aislado y sobre una copia, comprobar la cadena completa y los anclajes existentes. Localizar por ID las filas anterior y 303, cotejar `prev` y `hash`, horas y eventos con una copia anterior confiable y los registros de operación. Las vistas parciales `from`/`to` no prueban la integridad del prefijo omitido. No divulgar los detalles sensibles de auditoría innecesariamente.
5. Documentar el diagnóstico, comparaciones, tiempos y cambios. Si una copia independiente confiable contiene la información ausente, un especialista debe evaluar cómo recuperar evidencia y documentar las diferencias y consecuencias de cualquier restauración sobre datos posteriores. No sustituir automáticamente el registro actual; nunca hacer pasar un recálculo por integridad histórica. Reanudar solo tras autorización del responsable y con controles adecuados.

## Mejoras adicionales propuestas

- Monitorizar periódicamente verificación completa y anclajes, con alerta externa protegida y política de respuesta.
- Crear copias consistentes de la base completa y ensayar su restauración aislada, con permisos, cifrado y retención aprobados.
- Detectar instancias adicionales y evitar instalaciones no soportadas compartiendo datos; probar bloqueo y recuperación tras apagones en el sistema de archivos real.
- Evaluar una migración explícita y verificable de auditorías antiguas: nunca recalcular silenciosamente entradas ya encadenadas; conservar prueba del estado previo.
- Diseñar exportación verificable y anclaje externo independiente con control de acceso, sin exportar datos sensibles por defecto.

## Ficha de actuación para el ID 303

| Momento | Acción y dato que se anota | Responsable / resultado |
|---|---|---|
| Detección | Hora con zona horaria, mensaje completo, ID 303, versión del servidor y cuándo fue la última comprobación correcta. | Administrador |
| Contención | Qué operaciones se pausaron, quién autorizó y hora. Registrar instancias y equipos que acceden a la base. | Responsable operativo |
| Preservación | Ubicación protegida de la copia coherente; hora, origen, método y SHA-256 de cada archivo conservado. Custodiar claves por separado. | Administrador |
| Análisis aislado | Resultado de verificación completa y de anclajes existentes; ID anterior presente, ID 303 y comparación con respaldos históricos. | Técnico autorizado |
| Decisión | Hipótesis, evidencia que la apoya o contradice, riesgos, aprobación explícita y plan de recuperación. | Responsable de seguridad |
| Cierre | Pruebas, diferencias de datos posteriores, responsable que autoriza la reanudación y seguimiento. No declarar íntegro el historial sin evidencia independiente. | Responsable del negocio |

Un apagado limpio puede modificar los archivos SQLite (por ejemplo, incorporar WAL). Si se necesita preservar el estado físico exacto para peritaje, recurra primero a personal especializado: valore una captura forense coordinada y después obtenga una copia lógica coherente. No intente copiar archivos individualmente mientras se escriben y asumir que forman una instantánea. Mantenga el original y el resultado de cada captura con cadena de custodia; una copia coherente no demuestra por sí misma que su contenido sea auténtico.

### Consulta orientativa, solo en una copia coherente aislada

Un técnico puede abrir la **copia**, no la base activa, con un cliente SQLite en modo de solo lectura. Las consultas siguientes no cambian datos. El ID anterior presente no tiene por qué ser 302: los IDs pueden tener huecos legítimos, que no prueban una eliminación. Los hashes completos, usuarios y detalles son sensibles; conserve los resultados en lugar protegido, no los publique.

```sql
SELECT id, ts, user, action, prev, hash
FROM audit WHERE id = 303 OR id = (SELECT MAX(id) FROM audit WHERE id < 303)
ORDER BY id;
SELECT id, ts, head, lineas, user FROM audit_anchors ORDER BY id;
```

Compare el `prev` del ID 303 con el `hash` de la fila anterior presente, y ambos con los de una copia confiable anterior y sus anclajes, si existen. Use también la verificación completa implementada por el servidor **solo en un entorno de análisis aislado**, con los secretos y la configuración apropiados. No ejecute rutinas de arranque o migración sobre la evidencia original: `encadenar_auditoria()` puede calcular huellas en una tabla identificada como antigua sin columnas de cadena; otras versiones pueden tener reglas distintas. Si no existe copia independiente, una reconstrucción matemática no demuestra qué ocurrió.

### Información útil para solicitar ayuda

Comparta primero solo: versión, fecha/hora y zona, ID y motivo, si hay anclajes y copia completa anterior, y si hubo más de una instancia. No envíe contraseñas, claves, base, hashes completos ni datos personales por chat. Un administrador puede facilitar evidencia adicional únicamente mediante un canal seguro y autorizado.
