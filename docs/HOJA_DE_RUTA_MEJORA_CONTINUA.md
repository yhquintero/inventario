# NovaGest · Hoja de ruta profesional de mejora continua

**Fecha de referencia:** 6 de diciembre de 2026. **Ámbito:** Web/PWA, servidor, Android, Keygen, herramientas de Windows, datos, seguridad y operación. **Tipo:** cartera inicial de trabajo, no certificación ni promesa de entrega. Cada tarea puede ejecutarse por separado cuando sus dependencias estén satisfechas; los paquetes propuestos permiten agruparlas. Este documento no modifica una instalación ni sustituye la planificación del titular.

## 1. Cómo utilizar esta hoja

1. Identificar problema y evidencia, y escoger una tarea por ID o un paquete completo. Acordar responsable, alcance, datos y dispositivos de prueba, y condiciones de aceptación antes de desarrollar.
2. Revisar dependencias y riesgo. Para datos, permisos, licencias o cambios irreversibles, preparar copia ensayada, migración y reversión. No utilizar información productiva en pruebas sin autorización y protección.
3. Implementar en incrementos pequeños, documentar el cambio, añadir pruebas y ejecutar las suites afectadas. Hacer revisión de otra persona para seguridad/finanzas si es posible.
4. Verificar primero en entorno aislado y después, con autorización, en una instalación piloto. Conservar versiones compatibles de servidor y clientes. No cerrar por existir código: registrar evidencia funcional, pruebas, límites y aceptación humana.
5. Actualizar la tabla de seguimiento de la sección 9 y enlazar PR, versión, resultados y decisión. Si falla, registrar incidente, revertir o desactivar de forma controlada; volver a medir.

**Estados:** `Pendiente` (no iniciado o no verificado aquí), `En curso`, `Bloqueado`, `En revisión`, `En piloto`, `Terminado con evidencia`, `Descartado`. Una entrega anterior puede ser parcial; no se convierte automáticamente en «Terminado». **Prioridad:** P0 seguridad/continuidad o pérdida de datos; P1 operaciones esenciales; P2 experiencia/productividad; P3 exploración. **Tamaño:** S hasta varios días, M varias iteraciones, L proyecto grande; son órdenes de magnitud, no plazos ni compromisos.

## 2. Línea de partida y límites

- El repositorio documenta multialmacén, ventas, clientes/fiados, copias, control de roles, sincronización offline y planificación de caja. Su existencia no implica paridad completa entre plataformas. Ver `README.md`, `CENTRO_OPERACIONES.md` y `ENTREGA_MEJORAS_MAYOR_VALOR.md`.
- El flujo de vaciado requiere dos administradores, contraseña, TOTP y copia verificada. En esta rama hay cambios de interfaz y aviso de mantenimiento **sin evidencia de despliegue en el equipo del usuario**. Véase `VACIADO_Y_PENDIENTES.md`.
- Keygen continúa usando HMAC en su interfaz de emisión pese al soporte NG2 documentado; la migración a autoridad hardware y su recuperación siguen abiertas. No rotar o retirar legado sin compatibilidad.
- Hay una equivalencia semántica visual documentada, no una unificación completa. El benchmark sintético de inventario no es medición de interacción real. El FP&A existente incluye caja 13 semanas y escenarios ilustrativos, pero no conciliación integral ni escenarios versionados.
- En Room se observa versión 5 y migraciones 3→4 y 4→5. Las versiones históricas realmente distribuidas y sus esquemas necesitan verificarse antes de proponer migraciones anteriores. No usar borrado destructivo como solución para instalaciones reales.
- No se realizó aquí auditoría integral de todas las pantallas, prueba de producción, certificación ni prueba en dispositivos físicos. «Completo» significa un catálogo amplio y operativo de propuestas conocidas, no garantía de haber descubierto todos los problemas.

## 3. Comparación orientativa con referentes

Se comparan **prácticas documentadas**, no se han comprado planes ni probado todas las funcionalidades. La disponibilidad depende de producto, mercado y versión. No copiar marcas ni interfaces.

| Referente | Práctica observada | Situación NovaGest y propuesta |
|---|---|---|
| [Square: inventario](https://squareup.com/us/en/point-of-sale/features/inventory-management) | Alertas, informes, transferencias, proveedores y órdenes de compra según producto/plan. | Existen multialmacén y alertas; verificar alcance de transferencias y conteo por plataforma. Priorizar diferencias, recepción y trazabilidad antes de automatizaciones (INV-01 a 06). |
| [QuickBooks: conciliación y caja](https://quickbooks.intuit.com/uk/get-started-tutorials/cash-flow-management/) y [planificador](https://quickbooks.intuit.com/learn-support/en-za/help-article/cash-flow/learn-cash-flow-menu/L3Y1Oxpvh_ZA_en_ZA) | Conciliación contra extractos y simulaciones diferenciadas de los libros. | NovaGest tiene previsión parcial; diseñar conciliación real y escenarios versionados, con origen y moneda explícitos (FIN-01 a 06). No asumir conexión bancaria disponible. |
| [Atlassian Design System](https://atlassian.design/foundations) | Tokens, fundamentos, componentes y accesibilidad compartidos. | Hay correspondencia documentada; falta inventario y migración Web/Android/Windows (UX-01 a 06). |
| [Android: calidad básica](https://developer.android.com/docs/quality-guidelines/core-app-quality) y [adaptativa](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality) | Continuidad, tamaños táctiles, accesibilidad, estabilidad y pantallas variadas. | Probar Android en equipos reales, rotación, tablet y actualizaciones; no afirmar conformidad sin evidencia (AND-01 a 05). |
| [web.dev: Web Vitals](https://web.dev/articles/vitals) | Medir carga, respuesta y estabilidad en experiencias reales. | Primero línea base y consentimiento; después optimizar interacciones concretas (PERF-01 a 04). |
| [OWASP MASVS](https://mas.owasp.org/MASVS/) | Controles de almacenamiento, criptografía, autenticación, red y privacidad para apps. | Aplicar controles por riesgo a Android/Keygen y evaluar el servidor por separado; OWASP no certifica productos (SEC-01 a 07). |

## 4. Paquetes recomendados y dependencias

| Paquete | Incluye | Resultado revisable / dependencia |
|---|---|---|
| A · Estabilización | OPS-01–04, QA-01–02 | Operaciones sin pérdida de formularios; aviso coherente; pruebas de reapertura/vaciado; Web+servidor desplegados juntos. |
| B · Continuidad | DATA-01–04, AND-01 | Inventario de esquemas, ensayo de copia y recuperación de colas; requiere dispositivos y copias ficticias. |
| C · Seguridad y Keygen | SEC-01–07 | Inventario, verificación de compatibilidad, transición firmada y recuperación ensayada. SEC-04 depende de SEC-01–03 y decisión del titular. |
| D · Diseño y accesibilidad | UX-01–06, AND-02 | Catálogo y migración gradual de componentes con revisión humana. UX-02 depende de UX-01. |
| E · Medición y rendimiento | PERF-01–04 | Base real y repetible antes de optimizar; no comparar dispositivos o datasets distintos sin aclararlo. |
| F · Operación comercial | INV-01–06, POS-01–03 | Inventario trazable, conteos y venta robusta; depende de DATA-01 y permisos. |
| G · Finanzas | FIN-01–06 | Reglas y conciliación revisadas por especialista, luego escenarios; FIN-02 depende de FIN-01. |
| H · Lanzamiento y mejora | QA-03–05, GOV-01–04 | Despliegue, seguimiento y decisiones registradas; se realiza continuamente con cada paquete. |

**Propuesta de orden, no fechas:** primero A; B y C en paralelo cuando haya responsables; D y E con muestras reales; F y G tras estabilizar datos; H desde el primer cambio. Un equipo pequeño puede entregar una tarea S por ciclo; no iniciar simultáneamente migraciones de llaves, datos y finanzas sin capacidad de recuperación. La duración y el coste deben estimarse tras inventariar instalación y recursos.

## 5. Cartera detallada de trabajo

Cada fila contiene qué hacer y la evidencia mínima para cerrarla. Estado inicial de todas las propuestas: **Pendiente**, salvo donde se indica parcial; asignación y fecha por decidir. P0 no significa permiso para actuar sobre producción sin autorización.

### Operación, mantenimiento y vaciado

| ID | Pri. / tamaño | Trabajo | Aceptación y evidencia |
|---|---|---|---|
| OPS-01 | P0 / S | Validar correcciones de refresco, borradores, orden de botones y aviso tras reapertura presentes en esta rama. | Web y servidor actualizados juntos en piloto; pruebas reales escritorio/móvil, fallo de red, 2FA y texto conservado; versión y resultado registrados. Parcial: cambios en rama, no despliegue confirmado. |
| OPS-02 | P0 / M | Ensayar vaciado con dos cuentas reales de prueba, aprobación, expiración, cambios concurrentes y copia. | Prueba desde UI en navegador y servidor aislados; copia legible, sesiones cerradas, barrera offline y rechazo de repetición; error sin pérdida. |
| OPS-03 | P1 / S | Mostrar estado de anuncio: publicado, iniciado, retirado o futuro, con fecha y responsable solo donde corresponda. | Estados coinciden con servidor, no exponen motivo privado; pruebas de inicio futuro, retiro, reapertura y desconexión. |
| OPS-04 | P1 / M | Guía de incidencias: versión del servidor, disponibilidad, dispositivo desconocido, copias y aviso. | Pasos claros sin contraseñas; diagnóstico de versión; un operador ejecuta el procedimiento y registra tiempo y dudas. |
| OPS-05 | P2 / M | Contacto de soporte configurable y horario público opcional. | Validar/escapar datos, acceso por teclado, no filtrar datos privados; retirar o cambiar sin publicar automáticamente. |

### Datos, sincronización y recuperación

| ID | Pri. / tamaño | Trabajo | Aceptación y evidencia |
|---|---|---|---|
| DATA-01 | P0 / M | Mapear contratos y versiones Web, servidor y Android: campos compartidos, exclusiones, `resetEpoch`, permisos y compatibilidad. | Matriz por versión y pruebas mixtas: cliente antiguo/nuevo, servidor antiguo/nuevo; no reintroducir datos borrados. |
| DATA-02 | P0 / M | Ensayar backup, descifrado y restauración en otro entorno aislado. | Recuperar datos, usuarios y tablas pertinentes con clave custodiada; integridad, medición de tiempo/pérdida y reporte firmado. No divulgar ni subir copias reales. |
| DATA-03 | P0 / L | Revisar colas offline, conflictos, caducidad, cierre de sesión y recuperación tras vaciado. | Pruebas de dos dispositivos, cortes y reinicios; no duplicar ni fusionar cambios prohibidos; exportación y descarte explícitos. |
| DATA-04 | P1 / M | Definir política de retención, integridad y capacidad de copias, con alertas sin datos sensibles. | Pruebas de disco lleno, copia corrupta, permisos y falta de clave; ensayo periódico registrado y restauración fuera del mismo equipo. |
| DATA-05 | P2 / M | Identificar/importar datos con vista previa y validación antes de escribir. | Archivo inválido, duplicados, codificación y permisos; resumen de rechazos, copia y reversión según el tipo de importación. |

### Seguridad, identidad y Keygen

| ID | Pri. / tamaño | Trabajo | Aceptación y evidencia |
|---|---|---|---|
| SEC-01 | P0 / M | Inventariar todos los emisores/verificadores de licencias y formatos HMAC/NG2, llaves públicas y clientes offline. | Matriz de versiones, fechas de caducidad y compatibilidad validada con licencias ficticias; custodios identificados, sin registrar secretos. |
| SEC-02 | P0 / L | Diseñar confianza de múltiples claves públicas identificadas y convivencia legada. | Modelo de amenazas, decisiones de firma, revocación, reloj y offline; pruebas de falsificación y compatibilidad antes de habilitar emisión nueva. |
| SEC-03 | P0 / L | Prototipar emisión con clave no exportable respaldada por hardware y autorización por operación. | Comprobar capacidad real de dispositivos; distinguir hardware de software y evitar exportación de clave privada; pruebas de autorización y fallo seguro. |
| SEC-04 | P0 / L | Diseñar recuperación mediante autoridad sucesora y rotación, no copia ficticia de clave no exportable. | Simular pérdida, reemplazo, cambio biométrico, revocación, clientes offline y recuperación física; aceptación del titular. No retirar HMAC hasta migrar y renovar licencias legadas. |
| SEC-05 | P1 / L | Diseñar passkeys / WebAuthn tras elegir dominio HTTPS estable, modo de uso y recuperación. | Biblioteca mantenida y pruebas de origen/RP, desafío, revocación, recuperación y dispositivos reales; no debilitar 2FA. Ver `INFORME_SEGURIDAD_Y_MEJORA_CONTINUA.md`. |
| SEC-06 | P1 / M | Revisión de roles, recuperación, sesiones, límites y proxy en Web, servidor y Android. | Matriz de permisos, pruebas de abuso y aislamiento; revisión del TLS/firewall del despliegue. No prometer ausencia de vulnerabilidades. |
| SEC-07 | P1 / M | Auditoría externa independiente y registro de hallazgos, más revisión MASVS en Android/Keygen. | Alcance acordado, evidencia, prioridades, responsable y verificación de correcciones; no anunciar certificación OWASP. |

### Experiencia, componentes y accesibilidad

| ID | Pri. / tamaño | Trabajo | Aceptación y evidencia |
|---|---|---|---|
| UX-01 | P1 / M | Inventariar pantallas, botones, diálogos, formularios, tablas y estados Web/Android/Windows. | Catálogo con capturas ficticias, versión, variaciones y problemas, sin asumir que una pantalla representa todas. |
| UX-02 | P1 / L | Definir tokens semánticos y componentes compartidos conceptualmente, respetando convenciones nativas. | Guía versionada de color, tipografía, espaciado, foco, error, carga, vacío y destructivos; contraste y escalado medidos. |
| UX-03 | P1 / L | Migrar por módulos empezando por acceso, mantenimiento, vaciado y sincronización. | Estados y texto preservados, temas, teclado, móvil y regresión visual; no migrar todo en un único cambio irreversible. |
| UX-04 | P1 / M | Pruebas manuales de teclado, lectores de pantalla, contraste, zoom y movimiento reducido. | Registro por plataforma y recorrido crítico, errores asignados y comprobados tras corregir; automatización no sustituye revisión humana. |
| UX-05 | P2 / M | Ayuda contextual y mensajes de error orientados a acciones seguras. | Usuario puede resolver sin compartir claves; distinguir fallo, demora y resultado incierto; probar con usuarios. |
| UX-06 | P2 / M | Panel de tareas y avisos priorizados, con filtros y accesos según rol. | Muestra origen y fecha, no concede permisos nuevos; estados vacíos, carga, error y revisión manual. |

### Android, Keygen y Windows

| ID | Pri. / tamaño | Trabajo | Aceptación y evidencia |
|---|---|---|---|
| AND-01 | P0 / L | Recuperar esquemas Room realmente distribuidos y establecer cadena de migraciones sin pérdida. | Copias representativas anonimizadas y pruebas instrumentadas de cada versión soportada; sin inventar esquemas ni borrado destructivo. |
| AND-02 | P1 / M | Continuidad en rotación, tablet, pantalla pequeña, teclado y escala de texto. | Pruebas en emulador y equipos reales; borradores, scroll y colas se conservan; capturas y configuración registradas. |
| AND-03 | P1 / M | Probar actualización de APK, sesión, 2FA, mantenimiento y cola sin conexión. | Versión anterior real → nueva, cortes/reintentos y vuelta a conexión; no perder Room ni duplicar operaciones. |
| AND-04 | P1 / M | Compilar y verificar release, dependencias, permisos y firma de APK/Keygen. | CI, análisis de paquetes y prueba en dispositivo; registrar firma pública, nunca publicar claves privadas. |
| AND-05 | P2 / M | Revisar consumo de batería, almacenamiento, red y accesibilidad en contexto real. | Mediciones antes/después en equipos acordados; límites de hardware y versión documentados. |
| WIN-01 | P1 / M | Validar Panel/actualizador en Windows real: instancia, puerto, TLS, actualización y reversión. | Copia de prueba, fallo de instalación y rollback; verificar que no sustituye datos. Registrar versión y entorno. |

### Rendimiento basado en mediciones

| ID | Pri. / tamaño | Trabajo | Aceptación y evidencia |
|---|---|---|---|
| PERF-01 | P1 / M | Elegir equipos, dataset ficticio, tareas y presupuesto; medir búsqueda, apertura, guardado y sincronización. | Repeticiones, distribución, hardware, tamaños y línea base; con usuarios, consentimiento y minimización de datos. |
| PERF-02 | P1 / M | Medir LCP, INP y CLS cuando sea viable; separar laboratorio y campo, móvil y escritorio. | Como referencia web.dev: p75 LCP ≤2,5 s, INP ≤200 ms, CLS ≤0,1; definir objetivos factibles para esta instalación. No inferir campo desde benchmark Node. |
| PERF-03 | P2 / M | Perfilar la interacción más lenta antes de optimizar render, consultas o índices. | Comparar antes/después con mismos datos/equipo; pruebas de invalidación tras editar/borrar, roles y resultados idénticos. |
| PERF-04 | P2 / M | Presupuesto de rendimiento y seguimiento de regresiones para Web y Android. | Umbrales acordados, repetibilidad y tendencias; no bloquear despliegues por variaciones no calibradas. |

### Inventario, ventas y clientes

| ID | Pri. / tamaño | Trabajo | Aceptación y evidencia |
|---|---|---|---|
| INV-01 | P1 / M | Auditar existencias por producto/almacén y trazabilidad de ajustes, transferencias y devoluciones. | Identidades de stock, permisos y prueba de concurrencia/offline; detectar y explicar discrepancias sin ajustes silenciosos. |
| INV-02 | P1 / M | Mejorar conteos cíclicos: progreso, captura y diferencias revisables. | No aplicar diferencia sin confirmación/autorización; pruebas de recuento parcial, concurrente y código duplicado. |
| INV-03 | P2 / L | Proveedores, órdenes y recepción parcial con trazabilidad de cantidades y costes. | Modelo aprobado y permisos; recepciones idempotentes, cancelación, diferencias y auditoría; no inventar costes. |
| INV-04 | P2 / M | Alertas por almacén y previsión de reposición explicable. | Mostrar ventana de demanda, existencia, plazo y ausencia de datos; usuario puede ajustar hipótesis. |
| INV-05 | P2 / M | Mejorar importación y etiquetas de códigos de barras. | Vista previa, duplicados, impresión y escaneo con hardware elegido; permisos y pruebas de codificación. |
| INV-06 | P3 / L | Lotes/caducidad y trazabilidad por producto si el negocio lo necesita. | Requisitos y política aprobados, migración compatible y reportes probados; no presupone regulación particular. |
| POS-01 | P1 / M | Validar ventas, anulación, devoluciones y tickets en interrupciones. | Prueba de doble clic, red caída, reintento, impresora ausente y permisos; sin venta duplicada. |
| POS-02 | P1 / M | Revisar fiados y abonos: trazabilidad, límites, vencimientos y conciliación con ventas. | Pagos parciales, saldo cero, monedas y redondeo; identidad contable y pruebas de concurrencia. |
| POS-03 | P2 / M | Atajos accesibles de mostrador y periféricos. | Prueba con teclado, lector y ticket físico; alternativas sin periféricos y con accesibilidad. |

### Finanzas y planificación

| ID | Pri. / tamaño | Trabajo | Aceptación y evidencia |
|---|---|---|---|
| FIN-01 | P0 / M | Definir moneda funcional, tasas, fecha, precisión y reglas contables con responsable. | Documento aprobado y ejemplos de redondeo y cierre; inventario de fuentes y límites. No afirmar cumplimiento normativo sin revisión. |
| FIN-02 | P1 / L | Conciliación de libro contra extractos importados, caja, ventas y créditos con diferencias identificables. | Saldo inicial/final y período, emparejamiento revisado, duplicados, excepciones, auditoría y bloqueo de doble aplicación; especialista valida casos. |
| FIN-03 | P1 / M | Escenarios de caja editables y versionados, separados de asientos. | Hipótesis, autor, fecha y fuentes visibles; no alteran libros, comparación reproducible, permisos y restauración. |
| FIN-04 | P1 / M | Reconciliar cuentas, movimientos y presupuestos; identificar datos faltantes. | Pruebas de saldos y asientos, moneda/tasa ausentes, inversión de signos y cierres; diferencias explicables. |
| FIN-05 | P2 / L | Rentabilidad por canal o almacén mediante reglas de asignación acordadas. | Gastos compartidos y exclusiones explícitas, trazabilidad a fuentes, sin tratar estimaciones como reales. |
| FIN-06 | P2 / M | Exportaciones verificables y revisión de cierre con especialista. | Trazabilidad, permisos, contenido mínimo, validación de totales, pruebas de redondeo y archivo de revisión. |

### Calidad, despliegue y gobernanza

| ID | Pri. / tamaño | Trabajo | Aceptación y evidencia |
|---|---|---|---|
| QA-01 | P0 / M | Completar pruebas de navegador para acceso, mantenimiento, aprobación y vaciado. | Chromium instalado en CI, dos contextos y cuentas ficticias, sesión expirada y fallo de red; sin afirmar que se ejecutó localmente si no ocurrió. |
| QA-02 | P1 / M | Matriz de regresión de temas, anchos, roles y acciones críticas. | Capturas con datos ficticios; controles de desbordamiento, teclado y texto, revisión manual de cambios. |
| QA-03 | P1 / M | CI reproducible para Web, Python, Android y Keygen; revisión de dependencias. | Registrar versión y resultado, pruebas por impacto, artefactos de release sin secretos; distinguir pruebas omitidas. |
| QA-04 | P1 / M | Actualización y rollback seguro de Web/servidor/clientes. | Prueba de versión incompatible, caché PWA, fallo a mitad de instalación y recuperación de datos; manifiesto de compatibilidad. |
| QA-05 | P2 / M | Carga, concurrencia y recuperación tras reinicio de servidor. | Dataset artificial, hardware, p95 y errores; validar pérdida cero de operaciones reconocidas y conflictos esperados. |
| GOV-01 | P1 / S | Acordar responsables de datos, seguridad, soporte y aceptación. | Nombres o cargos y sustitutos confirmados por el titular, sin inventarlos; registro de decisiones. |
| GOV-02 | P1 / M | Completar datos legales y política de privacidad según jurisdicción con asesor. | Aprobación humana y fecha; ejecutar `python tools/verificar_pendientes.py`, sin interpretar ausencia de marcadores como asesoría legal. |
| GOV-03 | P2 / S | Revisar accesos, dependencias, copias, incidentes y restauración periódicamente. | Calendario y responsable acordados; registro con fecha y acciones, sin información secreta. |
| GOV-04 | P2 / M | Recoger necesidades de usuarios y clasificar mejoras por impacto. | Consentimiento cuando corresponda; evidencia anonimizada, decisión de prioridad y seguimiento de resultados. |

## 6. Guía para ejecutar una tarea

**Ficha reutilizable:**

```text
ID / título:
Estado / prioridad / responsable:
Problema observado y a quién afecta:
Alcance y exclusiones:
Datos, versiones y dispositivos de prueba:
Dependencias / decisiones necesarias:
Riesgo de seguridad, datos y compatibilidad:
Pasos de implementación y migración:
Copia, recuperación, despliegue y reversión:
Pruebas automáticas y manuales:
Medición antes / después (mismo contexto):
Resultado, limitaciones y enlace a PR / versión:
Aprobación, fecha y próxima revisión:
```

**Definición de terminado:** código y documentación revisados; pruebas pertinentes con resultado registrado; control de permisos y accesibilidad acorde al cambio; migración y recuperación ensayadas cuando corresponda; impacto y límites comunicados; validación de la persona responsable. Para sistemas o equipos no disponibles, usar **Bloqueado** o **En piloto**, nunca rellenar evidencia ficticia.

## 7. Métricas de seguimiento propuestas

| Indicador | Método | Línea base / objetivo inicial |
|---|---|---|
| Vaciado y recuperación | Simulacro aislado: completar, verificar copia y restaurar | Sin medición real en esta revisión; cero pérdidas inesperadas es requisito, tiempo objetivo a pactar. |
| Conflictos offline | Casos reproducibles, incidentes y cola pendiente | Registrar tipo, versión y resultado sin datos personales; cero reintroducciones prohibidas. |
| UX | Porcentaje de tareas críticas completadas y tiempo con participantes voluntarios | Medir primero; segmentar por dispositivo/rol, sin inventar porcentaje. |
| Rendimiento | LCP/INP/CLS p75 y duración de tareas; laboratorio separado de campo | Referencias en PERF-02; determinar muestra y equipos antes de afirmar mejora. |
| Fiabilidad Android | Crashes, ANR, actualización y conservación de cola | Definir medición y consentimiento; validar en versión y dispositivo reales. |
| Finanzas | Diferencias conciliadas, excepciones abiertas y trazabilidad | Definir período/fuente; importe no conciliado nunca se presume cero. |
| Seguridad | Hallazgos por severidad y tiempo hasta resolución | Registrar alcance, responsable y excepciones; cantidad cero no prueba seguridad. |

## 8. Cadencia sugerida y decisiones del titular

- **Cada entrega:** revisar permisos, regresión, documentación, compatibilidad y rollback. Priorizar incidentes de pérdida o acceso antes de estética.
- **Semanal o por iteración:** revisar bloqueos, seleccionar siguiente paquete, actualizar tablero y pruebas; frecuencia ajustable al equipo.
- **Mensual:** revisar incidentes, necesidades de usuarios, dependencias, tendencias y restauración de prueba según recursos.
- **Trimestral o política acordada:** simulacro de pérdida/recuperación, revisión de cuentas y claves, accesibilidad humana y plan de continuidad; registrar resultados reales.
- **Decisiones requeridas:** plataformas y versiones distribuidas; equipos de prueba; dominio estable para passkeys; custodia y sucesión de llaves; moneda funcional y fuentes financieras; presupuesto, responsables, política de telemetría/consentimiento y objetivos de recuperación. Sin estas decisiones los paquetes afectados permanecen bloqueados o en diseño.

## 9. Tablero inicial y registro

| Paquete | Estado inicial | Responsable | Evidencia / siguiente paso |
|---|---|---|---|
| A · Estabilización | En revisión: código en rama; despliegue no confirmado | Por asignar | Ejecutar QA-01 en navegador y piloto con dos cuentas. |
| B · Continuidad | Pendiente | Por asignar | Inventariar versiones distribuidas y ensayar restauración. |
| C · Seguridad / Keygen | Parcial, migración pendiente | Por asignar | SEC-01: matriz de emisores y verificadores. |
| D · Diseño / accesibilidad | Parcial, migración pendiente | Por asignar | UX-01: inventario de componentes y recorridos. |
| E · Medición / rendimiento | Parcial: benchmark sintético | Por asignar | PERF-01: fijar dispositivos y muestra. |
| F · Comercial | Pendiente de revisión integral | Por asignar | INV-01: inventario de reglas y pruebas de discrepancia. |
| G · Finanzas | Parcial: escenarios ilustrativos | Por asignar | FIN-01: decisiones de moneda/fuentes con especialista. |
| H · Calidad / gobernanza | Continuo, evidencia parcial | Por asignar | Establecer responsables y registrar cada entrega. |

**Registro de cambios:** agregar una fila por decisión o entrega, no sobrescribir resultados anteriores.

| Fecha | ID | Estado anterior → nuevo | Evidencia / versión | Responsable / decisión |
|---|---|---|---|---|
| 2026-12-06 | Plan inicial | — → Pendiente / parcial según tabla | Revisión de repositorio y fuentes enlazadas; sin despliegue | Por asignar |

## 10. Documentos relacionados

- `COMPARATIVA_INTERNACIONAL_Y_PLAN_TOP.md`: matriz de referentes internacionales, paquetes ejecutables y criterios para medir la aspiración de liderazgo.

- `VACIADO_Y_PENDIENTES.md`, `CENTRO_OPERACIONES.md`: procedimiento y límites operativos.
- `ENTREGA_MEJORAS_MAYOR_VALOR.md`, `INFORME_ENDURECIMIENTO_LOCAL.md`, `INFORME_SEGURIDAD_Y_MEJORA_CONTINUA.md`: antecedentes, Keygen y seguridad.
- `PLAN_COMPARATIVO_TOP1_2026-11-20.md`, `PLAN_MAESTRO_EJECUCION.md`, `MEJORA_CONTINUA.md`: otros inventarios y propuestas; reconciliar IDs al ejecutar, no contar dos veces el mismo trabajo.
- `tools/verificar_pendientes.py`, `tools/benchmark_inventory.mjs` y pruebas `tools/test_*`: herramientas concretas. Su resultado depende de entorno y alcance y no equivale a certificación.

### Avance registrado · Nova (UX-05 / UX-03)

- Implementación parcial en esta rama: acceso compacto movible, alternativas de colocación sin arrastre y guías adicionales filtradas por permisos, incluidas tareas de mantenimiento y vaciado. Solo la posición se guarda localmente; Nova no ejecuta operaciones.
- Evidencia disponible: pruebas automáticas de permisos, búsqueda, posicionamiento persistente y guías; prueba visual con arrastre y teclado añadida a CI. La validación de navegador real, lectores de pantalla y usuarios en los dispositivos del negocio sigue pendiente. No se cierra UX-03 ni UX-05 ni se declaran terminados los otros paquetes de la hoja de ruta.
- Siguiente paso: ejecutar la matriz visual en Chromium, ensayar táctil/teclado y lector de pantalla, y recoger dudas reales sin datos sensibles antes de ampliar contenido.

### Avance registrado · estado de avisos (OPS-03 y OPS-01)

- En esta rama el Centro consulta una clasificación administrativa del aviso con hora del servidor y fechas; distingue anuncio futuro, en horario, vencido y mantenimiento activo con hora estimada superada. Si no hay aviso público vigente no afirma si se retiró manual o automáticamente. Si cambia el estado conocido, solicita una nueva consulta.
- Pruebas aisladas aprobadas: avisos y reapertura, permisos, dos Administradores, copia y restauración; rendimiento sintético local de salud y copia **no representa el equipo del negocio**. Sigue pendiente la validación por navegador real, despliegue y usuarios. No se cierra el paquete A ni la hoja de ruta completa.
- Se intentó ejecutar Chromium en este entorno: falta la biblioteca de sistema `libnspr4.so`; la descarga del ejecutable por sí sola no permite ejecutar la prueba. No se afirma que el recorrido visual haya pasado.

### Propuestas adicionales para próximas iteraciones

Estas ideas están pendientes de análisis y no reemplazan los criterios de la sección 5:

| ID | Propuesta | Comprobación necesaria antes de adoptarla |
|---|---|---|
| EXTRA-01 | Indicador de última consulta y conexión en otras pantallas administrativas. | Evitar confundir caché y resultado actual; probar cortes de red. |
| EXTRA-02 | Aviso previo a vencimiento de aprobación de vaciado. | Hora del servidor, expiración real y no revelar credenciales. |
| EXTRA-03 | Descargar informe mínimo del ensayo de restauración. | Sin secretos ni datos comerciales; permisos y privacidad. |
| EXTRA-04 | Lista de dispositivos que requieren revisión tras restauración o vaciado. | No tratar dispositivos desconectados como sincronizados. |
| EXTRA-05 | Diagnóstico de versiones Web/servidor más visible. | No exponer rutas, PID o información sensible públicamente. |
| EXTRA-06 | Guía de reversión por versión en el Panel de Windows. | Ensayo en Windows real con copia aislada y validación de firma. |
| EXTRA-07 | Historial de rotación de claves sin mostrar secretos. | Modelo de custodia y auditoría, con acceso restringido. |
| EXTRA-08 | Detección de importaciones repetidas antes de escribir. | Identidad de archivo, modificaciones legítimas y falsos positivos. |
| EXTRA-09 | Panel de inconsistencias inventario-finanzas por período. | Definir reglas y fuentes con especialista; no corregir automáticamente. |
| EXTRA-10 | Simulador de corte de red para las pruebas de venta y colas. | Base ficticia, verificación de idempotencia y restauración. |
| EXTRA-11 | Ensayo de accesibilidad del tutor con lector y dispositivos táctiles. | Usuarios voluntarios, consentimiento y reporte verificable. |
| EXTRA-12 | Alertas de caducidad de certificados y copias. | Política de notificación y destinatarios acordados; evitar exponer datos privados. |

### Avance registrado · cola y carrito (DATA-03 / POS-01)

Corrección parcial: se conserva el estado local más reciente ante cambios durante el envío, se informa de respuesta incierta o almacenamiento bloqueado y se valida el carrito completo antes de modificar movimientos. Pruebas de regresión aisladas añadidas a CI. Pendientes: idempotencia de extremo a extremo, dos dispositivos, pruebas con navegador y proceso real, y recuperación en el equipo del negocio. No se cierran DATA-03 ni POS-01.

### Revisión de seguridad de extremo a extremo

Ver [lista priorizada de perfeccionamiento](LISTA_PERFECCIONAMIENTO_SEGURIDAD_EXTREMO_A_EXTREMO.md) y [guía del incidente de auditoría](INCIDENTE_AUDITORIA_ENLACE.md). Incluye riesgos de copias sin auditoría, migración de hashes, exportación CSV, JSON descargado y salida; son pendientes de corrección y validación, no tareas cerradas.
