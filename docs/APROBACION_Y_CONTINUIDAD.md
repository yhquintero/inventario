# NovaGest: aprobación, actualización y continuidad

## Solicitar aprobación de otro Administrador (guía breve completa)

Se necesitan **dos personas con cuentas distintas, activas y con rol Administrador**. Un Jefe no puede aprobar. La contraseña y el 2FA usados para ejecutar son **los del solicitante**, nunca los del aprobador. No comparta credenciales.

1. **Preparar:** sincronice todos los dispositivos, revise cambios offline y conserve una copia verificada. Coordine una pausa operativa para evitar que cambien los datos durante la revisión.
2. **Administrador A:** abra Inventario → Vaciar datos del proyecto. Revise las cantidades y lo que se conserva. Pulse **Solicitar aprobación de otro Administrador**. El ID se coloca en el campo del diálogo.
3. **Administrador B:** entre con su propia cuenta, en otro dispositivo o perfil de navegador. Abra **Centro de operaciones** y actualice los datos. Localice el mismo ID, solicitante y operación; revise las cantidades mostradas. Si los datos cambiaron, no se permite aprobar esa solicitud. Revise y pulse **Revisado: aprobar solicitud**. No apruebe una operación que no haya acordado con A.
4. **Administrador A:** vuelva al diálogo y pulse **Comprobar aprobación**. Esta comprobación no pide contraseña ni consume 2FA. Si cerró el diálogo, vuelva a abrirlo y solicite el ID: se reutiliza la solicitud vigente si los datos no cambiaron.
5. Cuando esté aprobada, escriba **su contraseña actual**, un **código TOTP nuevo de seis dígitos** y la frase exacta **VACIAR PROYECTO**. Pulse **Crear copia y vaciar** una sola vez.
6. Espere la confirmación. El servidor verifica una copia previa, vacía los datos operativos y cierra las sesiones. Se conservan usuarios y los demás elementos indicados en el diálogo. Vuelva a entrar y revise el resultado.

La aprobación dura **30 minutos desde la creación**, es de un solo uso y queda ligada al solicitante, operación y datos exactos. Una venta, edición u otro cambio relevante puede invalidarla. No es una autorización general para borrar en cualquier momento.

### Cómo resolver los dos mensajes

| Mensaje / situación | Qué hacer |
|---|---|
| Se requiere una solicitud aprobada… | Crear la solicitud no significa aprobarla. B debe aprobar **ese mismo ID** desde su cuenta. Luego A comprueba el estado. |
| Pendiente | B abre/actualiza Centro de operaciones y aprueba. |
| Caducada | A crea una nueva solicitud y B vuelve a aprobarla. |
| Los datos cambiaron | Cierre el diálogo, vuelva a revisar la vista previa y solicite otra aprobación. Coordine la pausa operativa. |
| Ya utilizada | Revise primero si la operación se completó; no repita el vaciado por una respuesta de red perdida. |
| Contraseña o código incorrecto o ya utilizado | Use la contraseña de **A**. En el autenticador seleccione la cuenta NovaGest de **A**. Espere al siguiente código si ya utilizó el actual para entrar o confirmar 2FA. Active hora automática en teléfono y servidor. |
| Demasiados intentos | Espere cinco minutos antes de volver a intentar; no siga probando códigos. |
| 2FA desactivado | Configure y confirme 2FA en Ajustes de A; después espere un código nuevo. |
| Solo hay un Administrador | Un Administrador debe crear otra cuenta para una persona autorizada; no hay autoaprobación ni bypass. |
| 404 / servidor antiguo | Actualice la carpeta completa y reinicie la instancia identificada; consulte `SEGURIDAD_Y_DIAGNOSTICO_RUNTIME.md`. |

Los TOTP suelen cambiar cada 30 segundos. Una comprobación exitosa de identidad seguida por un fallo de copia o un cambio concurrente puede consumir el código sin borrar datos: revise el estado y utilice otro código al reintentar. Nunca elimine SQLite ni el almacenamiento del navegador como solución.

## 1. Actualizador firmado con instalación administrada

`tools/managed_update.py` añade un modo **offline, optativo**. No modifica la instalación actual ni se conecta a descargar versiones por sí solo.

- Verifica el manifiesto ECDSA P-256 y la integridad del ZIP antes de extraer.
- Rechaza rutas de escape, enlaces, archivos especiales, nombres Windows peligrosos, duplicados, claves/bases de datos incluidas y límites excesivos.
- Prueba el código firmado con una base temporal y credenciales aleatorias; no hereda secretos de producción en esa prueba. Es aislamiento de **datos**, no una sandbox para ejecutar código no confiable.
- Instala en directorios versionados, inventaría los archivos y activa mediante reemplazo atómico del puntero.
- Una prueba fallida conserva la versión anterior. El arranque administrado comprueba salud/huella y, si falla, intenta arrancar la versión anterior verificada; solo cambia el puntero si esta supera la comprobación.
- Reversión únicamente de **código compatible con el mismo esquema**. No restaura ni sobrescribe datos automáticamente. No resuelve migraciones destructivas ni fallos después del período inicial de arranque.
- Bloquea dos gestores concurrentes y cambios mientras el servidor administrado está ejecutándose. Un apagado forzado puede dejar `.manager-lock`: identifique y detenga los procesos antes de retirarlo manualmente.

### Preparación y comandos

Un responsable de versiones debe crear un ZIP cuya raíz contenga `server/`, `web/` y, opcionalmente, `tools/` y `requirements.txt`, sin datos, claves, cachés ni enlaces. Fírmelo con `release_manifest.py`. Distribuya la **clave pública de confianza por un canal separado**; no confíe en una clave incluida junto al ZIP. No se ha emitido aquí un paquete de producción ni una clave de firma.

Instale las dependencias revisadas en un entorno Python dedicado. El gestor no ejecuta `pip` ni modifica dependencias automáticamente. Haga copia verificable, ensaye restauración y detenga el servidor antiguo. Use un directorio administrado nuevo, fuera del checkout y separado de los datos.

```powershell
python tools/managed_update.py install --root C:\NovaGest-managed --artifact C:\releases\novagest.zip --manifest C:\releases\manifest.json --key C:\trust\release-public.pem --current 0.0.0 --schema 1
```

`0.0.0` es solo para **primera instalación administrada**; después use la versión realmente instalada. `--schema` es una revisión de compatibilidad mantenida por el responsable, no un número que deba adivinarse.

Con `PORT`, `SSL_CERT`, `SSL_KEY` y demás configuración de producción ya establecidos:

```powershell
python tools/managed_update.py run --root C:\NovaGest-managed --data C:\NovaGest-data --health-url https://localhost:8443 --ca C:\trust\local-ca.pem
```

El puerto de la URL debe coincidir con `PORT`; el certificado debe ser válido para ese origen. No se desactiva TLS. El servidor necesita conservar su configuración de licencias y claves de copias. Si se usa HTTP loopback detrás de un proxy, proteja además la interfaz del servidor con firewall: el servidor existente escucha en todas las interfaces.

Con el servidor administrado detenido, la reversión explícita comprueba archivos y prueba la versión anterior:

```powershell
python tools/managed_update.py rollback --root C:\NovaGest-managed
```

No mezcle el iniciador antiguo con este supervisor. Es una vía de despliegue nueva, no una actualización silenciosa del Panel de Windows. El control de hashes locales no protege contra un atacante que ya pueda modificar el gestor y sus registros.

## 2. Seguridad: preparación de una auditoría independiente

La auditoría independiente sigue pendiente de un tercero. Esta revisión aporta pruebas reproducibles y una lista de alcance para contratarla:

- Autorización de cada ruta y acceso entre roles; doble aprobación, caducidad, consumo y cambios concurrentes.
- Contraseñas, sesión, CSRF, límites de intentos, TOTP y recuperación; no compartir cuentas entre aprobadores.
- ZIP firmado, ancla de confianza, sustitución de artefactos, reversión y migraciones.
- XSS/importación/CSV, modo offline y reenvío de operaciones antiguas después de un vaciado.
- Restauración real de copias cifradas, custodia de claves y aislamiento de producción.
- Dependencias, transporte TLS y configuración real del proxy/firewall.

Pruebas relevantes: `test_user_admin_boundary.py`, `test_safety_controls.py`, `test_project_reset.py`, `test_seguridad_servidor.py`, `test_managed_update.py`. No son una certificación ni sustituyen pruebas de penetración autorizadas en un entorno de ensayo.

## 3. Referencias visuales y accesibilidad

La matriz incorpora reloj fijo, capturas sin animación, prueba de Tab/Shift+Tab dentro del modal de reposición y cierre con Escape. Los diálogos genéricos reciben nombre accesible. Se mantienen los controles de geometría, JS y contraste en 80 vistas.

`visual_reference.mjs` captura referencias sin sobrescribirlas y compara píxeles con presupuesto de cambio del 0,1 %, guardando diferencias. Exige misma versión de navegador, plataforma y fixture.

```bash
VISUAL_REFERENCE_DIR=artifacts/references CAPTURE_VISUAL_REFERENCE=1 node tools/test_visual_matrix.mjs
# Revisar y aprobar las imágenes antes de usarlas como referencia.
VISUAL_REFERENCE_DIR=artifacts/references node tools/test_visual_matrix.mjs
```

En PowerShell establezca esas variables con `$env:`. Las referencias generadas son candidatas, **no quedan aprobadas automáticamente**; archive las aprobadas fuera de los artefactos efímeros del CI. Sin `VISUAL_REFERENCE_DIR` la matriz no afirma haber hecho comparación de píxeles. La prueba unitaria valida coincidencia, diferencia, entorno y no sobrescritura.

Pendiente de revisión humana: NVDA/VoiceOver, lectura de formularios y errores, orden de foco, zoom 200–400 %, nombres de gráficos y recorrido completo por tarea. Las pruebas actuales no certifican toda la accesibilidad.

## 4. Carga y recuperación medidas

`python tools/test_operational_readiness.py` usa datos temporales: 100 solicitudes HTTP de salud, cuatro clientes concurrentes y copia cifrada/lectura verificada de 1.000 productos ficticios. Publica `artifacts/readiness/report.json`. Umbrales de regresión local: p95 < 2 s, copia/verificación < 30 s. Las pruebas existentes de restauración financiera y ensayo aislado complementan este ejercicio.

Esto **no mide ventas concurrentes en producción**, no equivale a una restauración completa cronometrada ni establece un SLA. Acuerde y ensaye objetivos reales de recuperación y pérdida máxima de datos con volumen, disco, red y copias externos representativos.

## 5. Monitor externo y alertas

`tools/monitor_external.py` puede ejecutarse cada cinco minutos desde el Programador de tareas/cron, independientemente del navegador. Supervisa salud HTTPS, cambios de instancia y vencimiento del certificado que presenta el origen consultado. Opcionalmente lee SQLite en modo solo lectura para alertas de copias, disco y sincronización ya registradas por el servidor.

```powershell
python tools/monitor_external.py --url https://servidor.example --ca C:\trust\local-ca.pem --db C:\NovaGest-data\novagest.db --state C:\NovaGest-monitor\state.json
```

Sin `--send` solo imprime el resultado y no actualiza la deduplicación. Para enviar, configure `NOVAGEST_ALERT_WEBHOOK` de forma protegida y añada `--send`. El receptor debe aceptar POST JSON. Solo se envían códigos de alerta, recuperación y reinicio, no clientes, inventario, contraseñas, rutas ni nombres de usuarios. HTTPS obligatorio, sin redirecciones. Si falla la entrega, no se marca como enviada: el siguiente ciclo reintenta. Ejecute una sola instancia por archivo de estado.

Salida 0: sin alertas; 1: alertas presentes (o error de ejecución; consulte el registro). El planificador debe conservar stderr y supervisar también sus propios fallos. No se ha configurado un destino real ni enviado notificaciones en esta sesión. Las alertas locales dependen del muestreo del servidor; no prueban por sí solas que una copia externa sea recuperable.

## Evidencia y límites de esta entrega

- SVG profesional con capturas reales de pruebas y datos ficticios: `assets/novagest-evolution.svg`.
- Matriz Chromium: 80 vistas, contraste/geometría/JS y teclado del modal aprobados. Captura de 80 referencias candidatas y segunda ejecución de comparación de píxeles aprobadas localmente; falta aprobación humana de las referencias.
- Smoke Web 93/93; permisos 1307/1307; Keygen 17/17 (fixture TLS corregida a ECDSA, sin relajar el servidor).
- Gestor firmado probado con código real y base temporal; fallo de arranque/reversión automática simulado mediante mocks, no desplegado en producción.
- Monitor validado con pruebas unitarias; envío real y planificación requieren configuración del operador.
- No se borraron datos de usuario ni se accedió a su instalación.

### Siguiente nivel propuesto

1. Paquetes de producción reproducibles, SBOM y firma custodiada fuera del servidor.
2. Ensayo del supervisor y reversión en Windows real, con cortes de energía y fallo de disco.
3. Auditoría externa con informe, responsables y fechas de corrección.
4. Pruebas de carga de ventas y sincronización offline con base representativa anonimizada.
5. Canales de notificación con acuse, escalamiento y prueba periódica de recepción.
