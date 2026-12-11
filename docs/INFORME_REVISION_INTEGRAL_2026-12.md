# NovaGest — informe integral de mejoras

**Fecha:** 2026-12-11 · **Base:** `567b1fe7117a19573d144dbe22ed2310f712a598` · **Tipo:** revisión estática orientada a planificación, no certificación contable ni auditoría de seguridad independiente.

## Alcance y límites

Se contrastaron selectivamente la arquitectura y las propuestas con `README.md`, `docs/MEJORAS_PROPUESTAS.md`, `docs/ROADMAP.md`, `docs/CIERRE_CICLO_FINANZAS_2026-12-10.md`, `docs/API.md`, `server/financiero.py`, el servidor principal, frontend, árbol Android y CI. Se examinaron rutas, esquemas, cálculos y pruebas representativas; **no se ha leído ni ejecutado exhaustivamente cada archivo ni cada flujo**. Por tanto, los puntos marcados como propuesta o por verificar no son prueba de ausencia y las estimaciones necesitan refinamiento. Los documentos de planificación contienen estados antiguos y a veces contradictorios: el código y las pruebas actuales prevalecen sobre una fila histórica.

Validación efectuada: `node tools/test_financiero.mjs` pasó 13/13 comprobaciones; estas cubren escape y enmascaramiento, no toda la contabilidad. `python3 tools/test_finanzas_ncif_niif.py` no arrancó porque falta `cryptography` en el entorno; al estar encadenadas las órdenes, no se ejecutó la suite de fuzz. No se ejecutaron CI completo, Android, pruebas de carga, auditoría de seguridad ni revisión normativa externa. No se usaron datos reales.

**Leyenda:** impacto A/M/B = alto/medio/bajo; esfuerzo B/M/A = bajo/medio/alto, orientativo para un equipo familiarizado. `Ext.` amplía una capacidad existente; `Plan` ya aparece en planificación; `Validar` requiere confirmar el comportamiento antes de desarrollar. Las rutas indican puntos de partida reales, no necesariamente la totalidad de archivos afectados. Los IDs de este informe son propios y no equivalen a los del roadmap.

## Correcciones importantes a la lista recibida

- El cierre mensual, reapertura y bloqueo ya tienen endpoints y asiento de cierre: `server/financiero.py:1315-1500`. Revisar UX y condiciones de negocio, no volver a implementarlos desde cero. El cierre anual y presentación posterior requieren análisis adicional.
- La reversión ya enlaza original y reverso (`server/financiero.py:1251`); el motivo tiene valor predeterminado, por lo que exigirlo expresamente sí sería una extensión.
- Ya existen razón corriente, prueba ácida, endeudamiento y días de cobro (`server/financiero.py:2573`); verificar fórmulas temporales, saldos promedio y umbrales antes de añadir indicadores.
- W-33 figura como hecho: antigüedad de cartera en Finanzas. W-03 y W-04 aparecen como hechos en sus filas; W-08 y A-08 también. W-27 incluye gastos del cuadre. No tratarlos como capacidades inexistentes.
- Ya hay presupuestos por cuenta/centro y sensibilidad de liquidez ilustrativa (`server/financiero.py:1984`, `web/js/financiero.js:1304`). Son ampliables, no desarrollos desde cero.
- El documento de cierre financiero reporta dossier ECDSA, conciliación POS, OpenAPI y pruebas de restauración en CI. Una conciliación **bancaria** es distinta de la POS; ampliar firma, contrato o restauración exige definir la brecha concreta.
- La lista afirma que Android carece de cifrado y que las devoluciones solo usan papelera: no se comprobó su ausencia. Hay `security/DatabaseKey.kt`, pruebas instrumentadas y dependencias relacionadas; confirmar configuración, migración y cobertura antes de concluir. Tampoco se presupone que exista o no un proceso de devoluciones completo.
- La conciliación bancaria normalmente **no genera asiento por cada cruce**: emparejar confirma partidas existentes; solo diferencias reales autorizadas, como comisiones, originan ajustes contables independientes.
- Las tasas fiscales, vencimientos, métodos de depreciación y exigencias NCIF/NIIF deben ser parametrizados y validados por un profesional competente según jurisdicción, fecha y régimen. No se presupone cumplimiento normativo solo por existir informes o firmas.

## 1. Estado financiero y contabilidad — prioridad principal

| ID | Mejora y problema / alcance | Impacto / esfuerzo | Dónde | Aceptación verificable |
|---|---|---|---|---|
| F-01 | Conciliación bancaria: importar CSV/OFX con formatos versionados y proponer cruces, sin contabilizar coincidencias. | A/A | `server/financiero.py`, `web/js/financiero.js` | Importación repetida no duplica; coincidencias ambiguas requieren aprobación; partidas pendientes visibles y exportables. |
| F-02 | Ajustes de conciliación por comisiones y diferencias reales, con aprobación y trazabilidad. Depende de F-01. | A/M | `server/financiero.py` | Cada ajuste autorizado genera un asiento equilibrado y enlazado; cancelar el cruce no borra el libro. |
| F-03 | Registro de activos y depreciación: costo, fecha disponible, vida útil, valor residual y método aprobado. | A/A | `server/financiero.py`, `web/js/financiero.js` | Calendario explicable; asiento mensual idempotente; baja, cambio de estimación y reversión probados. |
| F-04 | Proveedores y cuentas por pagar: documentos, vencimientos, pagos parciales y saldos. | A/A | `server/novagest_server.py`, `server/financiero.py`, `web/js/app.js` | Factura y dos pagos generan saldo coherente y concilian con mayor; duplicados rechazados. |
| F-05 | Devoluciones y notas de crédito con vínculo a venta, stock y cobro/fiado; verificar alcance existente. | A/A | `server/novagest_server.py`, `web/js/app.js`, `web/js/calc.js` | Parcial y total no superan original; stock, cartera, caja y asiento inverso concilian sin borrar venta. |
| F-06 | Política de valoración de inventario y costo de ventas; diseñar PEMP/FIFO según norma y política elegida. | A/A | `server/novagest_server.py`, `web/js/calc.js`, `server/financiero.py` | Entradas, salidas, devoluciones y ajustes producen kardex reproducible y concilian con balance y costo. |
| F-07 | Tasas históricas por fecha, fuente, moneda y aprobación; conversión y diferencias solo conforme a política. | A/A | `server/financiero.py`, `server/divisa.py` | Sin tasa aplicable se bloquea o señala; revaluación autorizada es reproducible e idempotente. |
| F-08 | Ext. cierre: checklist, conciliaciones, permisos, concurrencia y distinción mensual/anual. Ya existe cierre. | A/A | `server/financiero.py`, `web/js/financiero.js` | Cierre concurrente único; bloqueo retroactivo; reapertura autorizada con reversión y pruebas de resultados comparativos. |
| F-09 | Ext. reversión: motivo no vacío, autorización, fecha y vínculos visibles; conservar original. | A/B | `server/financiero.py`, `web/js/financiero.js` | API rechaza motivo vacío; auditoría identifica actor y ambos asientos; segunda reversión rechazada. |
| F-10 | Mayor e inventario valorado: saldo inicial, movimientos, saldo final y trazabilidad. | A/M | `server/financiero.py`, `web/js/financiero.js` | Exportación por cuenta/período coincide con diario y balance; inventario depende de F-06. |
| F-11 | Ext. ratios: validar bases, anualización y promedios; añadir autonomía y cobertura de caja si procede. | A/M | `server/financiero.py`, `web/js/financiero.js` | Ejemplos de 30/90/365 días y denominador cero; umbrales editables, no diagnóstico universal. |
| F-12 | Punto de equilibrio por categoría/producto con reparto explícito de costos fijos y mezcla de ventas. | M/M | `web/js/financiero.js`, `web/js/calc.js` | Supuestos y reparto visibles; no presentar solución única cuando margen es cero o negativo. |
| F-13 | Calendario fiscal configurable con procedencia normativa, vigencia y aprobación humana. | A/M | `server/finanzas_estandares.py`, `web/js/financiero.js` | Sin régimen/tasa validada no se contabiliza automáticamente; vencimiento y revisión documentados. |
| F-14 | Ext. exportación contable para terceros con formato, centros, moneda y versión de esquema. | M/M | `server/financiero.py`, `web/js/financiero.js`, `web/js/xlsx-export.js` | Archivo filtrado reconcilia debe/haber; importación de ejemplo y protección ante fórmulas CSV probadas. |
| F-15 | Ext. dossier firmado: contenido, política de claves, identidad, versión y verificación externa del paquete. Ya existe sello. | A/M | `server/financiero.py`, `server/tls_ecc.py`, `docs/API.md` | Alterar cualquier componente invalida firma; verificación offline documentada y límite de confianza explicado. |
| F-16 | Ext. escenarios de tesorería: supuestos editables y guardados, escenarios separados de hechos. | M/M | `web/js/financiero.js`, `web/js/forecast.js` | Tres escenarios reproducibles con moneda y fecha; no crean asientos ni confunden estimación con saldo real. |
| F-17 | Ext. antigüedad: añadir pasivos y definición de fecha de vencimiento; ya existe cartera. Depende de F-04. | A/M | `server/financiero.py`, `web/js/financiero.js` | Tramos mutuamente excluyentes concilian con auxiliares, incluidos pagos y créditos parciales. |
| F-18 | Días de caja con ventanas y gasto relevante configurables. | M/M | `server/financiero.py`, `web/js/financiero.js` | Fórmula, moneda, fechas y exclusiones visibles; denominador cero produce no disponible. |
| F-19 | Ext. POS→libro: idempotencia por origen y gestión transaccional de fallos parciales. | A/A | `server/financiero.py`, `server/novagest_server.py` | Reintentos y concurrencia no duplican; resultado por unidad y conciliación de totales. |
| F-20 | Ext. diario: filtros, paginación estable, búsqueda y exportación con autorización. | M/M | `server/financiero.py`, `web/js/financiero.js` | Consulta paginada y exportación coinciden bajo mismos filtros; prueba con miles de asientos. |
| F-21 | Precisión monetaria integral: revisar conversiones `float`, redondeos y serialización; existe `cuadra_cents`. | A/A | `server/financiero.py`, `web/js/calc.js` | Política decimal documentada y pruebas de bordes, importes grandes y migración sin alterar saldos históricos. |
| F-22 | Validación de presentación financiera: clasificación, saldos iniciales, comparativos y cierres. | A/A | `server/financiero.py`, `server/finanzas_estandares.py` | Casos de referencia aprobados por contador concilian diario, mayor, balance, resultados y flujo. |
| F-23 | Trazabilidad documental y separación de funciones para ajustes manuales y cierre. | A/M | `server/financiero.py`, `server/novagest_server.py` | Registro de autor/aprobador y referencia; matriz de roles prueba que la misma persona no aprueba cuando política lo exige. |
| F-24 | Ext. presupuestos existentes con umbrales y consolidación por centro/moneda. | M/M | `server/financiero.py`, `web/js/financiero.js` | Alertas configurables derivadas de real comparable; sin sumar monedas incompatibles; exportación reproduce pantalla. |

## 2. Inventario y almacenes

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| I-01 | Plan: etiquetas Code 128 con plantillas y prueba de lectura. | M/M | `web/js/app.js`, `web/css/` | A4 imprimible y códigos escaneables; pruebas con precios largos. |
| I-02 | Plan: escanear en alta y edición, con unicidad también en servidor. | M/M | `app/src/main/java/com/novagest/inventario/ui/`, `server/novagest_server.py` | Duplicados y carreras rechazados; permiso de cámara denegado tiene alternativa. |
| I-03 | Plan: conteos por operario y consolidación sin duplicar, con aprobación de ajustes. | A/A | `app/src/main/java/com/novagest/inventario/domain/count/`, `web/js/app.js` | Dos dispositivos offline fusionan conteos idempotentemente; acta y ajuste auditados. |
| I-04 | Plan: traspaso con escáner y transacción origen/destino. | A/M | `web/js/app.js`, `web/js/store.js` | Fallo parcial no cambia inventario; cantidad total se conserva. |
| I-05 | Plan: consolidado por almacén y moneda con exportación. | M/M | `web/js/app.js`, `web/js/store.js` | Totales coinciden con detalle; permisos impiden ver almacenes no autorizados. |
| I-06 | Ext. reposición existente: validación de ventas atípicas, faltantes y ventanas por producto. | M/M | `web/js/alerts.js`, `web/js/calc.js` | Pronóstico identifica datos insuficientes y explica supuestos; prueba de estacionalidad. |
| I-07 | Lotes, caducidad y FEFO; requiere modelo de trazabilidad y ajustes de F-06. | A/A | `server/novagest_server.py`, `web/js/store.js`, `app/src/main/` | Venta y devolución conservan lote; alerta y retiro son trazables; sin stock negativo. |
| I-08 | Detección de inmovilizado y mínimos por almacén; verificar configuración existente. | M/M | `web/js/calc.js`, `web/js/app.js` | Umbral configurable; productos sin historial se distinguen de los inactivos. |

## 3. POS y operación diaria

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| P-01 | Cobro mixto, con desglose y conciliación por medio. | A/A | `web/js/app.js`, `web/js/calc.js`, `server/financiero.py` | Pagos suman total, fiado y caja concilian; reversión parcial conserva medios. |
| P-02 | Ext. ticket: reimpresión y verificación con distinción entre firma, anulación y conectividad. | M/M | `web/js/ticket.js`, `app/src/main/java/com/novagest/inventario/data/printer/` | Ticket alterado falla; anulación requiere fuente actualizada, no se promete comprobarla offline. |
| P-03 | Ext. mostrador: salida protegida si el negocio la exige; ya existe pantalla completa. | M/M | `web/js/kiosk.js`, `web/css/` | Salida autorizada y recuperación documentada; se explican limitaciones del navegador. |
| P-04 | Atajos seguros y descubribles, sin interferir con lectores ni campos. | M/B | `web/js/app.js` | Atajos con foco y confirmación adecuados; ayuda y pruebas de teclado. |
| P-05 | Comisión por vendedor y domicilio con políticas explícitas y privacidad. | M/M | `web/js/calc.js`, `web/js/app.js` | Cálculo reproducible por venta, ajustes auditados; ticket solo muestra datos autorizados. |

## 4. Clientes y cartera

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| C-01 | Ext. límite de crédito existente: política de bloqueo y excepción supervisada en servidor. | A/M | `web/js/app.js`, `web/js/store.js`, `server/novagest_server.py` | Dos ventas concurrentes no superan límite sin aprobación; excepción auditada. |
| C-02 | Ext. abonos y conciliación de cartera por documento con pagos parciales y reversión. | A/M | `web/js/calc.js`, `web/js/app.js`, `server/financiero.py` | Historial de pagos cuadra con saldo y mayor; reintentos no duplican. |
| C-03 | Ext. importación con vista previa, deduplicación y informe de rechazo. | M/M | `web/js/app.js`, `web/js/app.js` | Filas inválidas no se guardan silenciosamente; importación repetida no duplica. |
| C-04 | Consulta de saldo segura para cliente, con expiración y mínimo de datos. | M/A | `server/novagest_server.py`, `web/js/ticket.js` | Token revocable y alcance limitado; QR offline aclara que contiene una instantánea, no saldo actualizado. |

## 5. Caja y cuadre

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| Q-01 | Apertura con fondo y arqueo físico por moneda y denominación; verificar funciones existentes. | A/M | `web/js/app.js`, `web/js/store.js`, `app/src/main/` | Diferencias quedan justificadas y auditadas sin modificar ventas; coincide con caja. |
| Q-02 | Ext. categorías de gastos y conciliación con contabilidad; W-27 ya los considera. | A/M | `web/js/monthly.js`, `server/financiero.py` | Clasificación y moneda trazables; no se descuentan dos veces. |
| Q-03 | Cierre programado con política configurable para diferencias y reconexiones. | M/A | `server/novagest_server.py`, `app/src/main/java/com/novagest/inventario/worker/` | Zona horaria explícita; falta de cuadre no cierra silenciosamente; reintentos seguros. |

## 6. Android

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| AN-01 | Validar cifrado Room, migraciones, respaldo y bloqueo; ampliar solo brechas demostradas. | A/A | `app/src/main/java/com/novagest/inventario/data/local/`, `security/`, `app/build.gradle.kts` | En dispositivo real BD ilegible sin clave; actualización conserva datos; recuperación documentada. |
| AN-02 | Plan: delta extremo a extremo con cursores, tombstones y conflictos; no confundir API `since` existente con sincronización completa. | A/A | `app/src/main/java/com/novagest/inventario/data/sync/`, `server/novagest_server.py` | Caída, repetición, borrado y cambios concurrentes convergen sin perder datos. |
| AN-03 | Plan: escáner sin Play Services y alternativa manual. | M/M | `app/src/main/java/com/novagest/inventario/ui/` | Prueba en móvil sin GMS y con cámara denegada. |
| AN-04 | Ext. sincronización en segundo plano: comprobar uso actual de WorkManager, restricciones y estado de cola. | A/M | `app/src/main/java/com/novagest/inventario/data/sync/`, `app/src/main/AndroidManifest.xml` | Reintentos bajo políticas reales de Android; indicador persistente cuando corresponda, sin prometer ejecución inmediata. |
| AN-05 | Plan: edición de fichas de costo/IPV y paridad, con permisos. | M/A | `app/src/main/java/com/novagest/inventario/ui/`, `data/repository/` | Crear/editar offline sincroniza sin pérdida y respeta reglas Web. |
| AN-06 | Ext. biometría/bloqueo y diseño tablet accesible; existen clases de seguridad. | M/M | `app/src/main/java/com/novagest/inventario/security/`, `ui/` | Política de inactividad y fallback probados; layouts útiles en apaisado. |
| AN-07 | Devoluciones desde móvil, dependientes de F-05. | M/M | `app/src/main/java/com/novagest/inventario/ui/`, `data/repository/` | Parcial y total concilian con venta y stock tras reconexión. |

## 7. Servidor y operaciones

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| B-01 | Plan: instalador Windows con entorno incluido; ya existen scripts, verificar experiencia en máquina limpia. | M/A | `deploy/`, `docs/INSTALACION.md` | Instalación, actualización y desinstalación reproducibles sin Python previo. |
| B-02 | Ext. restauración CI existente con aviso operativo y prueba de copia cifrada representativa. | A/M | `tools/test_restauracion.py`, `.github/workflows/ci.yml` | CI restaura datos sintéticos y detecta corrupción; fallo genera alerta verificable. |
| B-03 | Retención y antigüedad de copias con destino separado y prueba periódica. | A/M | `server/copias_externas.py`, `server/novagest_server.py` | Poda respeta política, última copia y restauración visibles; fallo no borra última copia válida. |
| B-04 | Versionado/migración de estado compartido y rechazo de versiones futuras. | A/A | `web/js/store.js`, `server/novagest_server.py` | Fixtures antiguas migran idempotentemente; versión desconocida no pierde datos. |
| B-05 | Rendimiento y concurrencia: ETag condicional y delta son mecanismos distintos. | A/A | `server/novagest_server.py`, `web/js/store.js` | 304 cuando procede; delta con cursor/tombstones consistente; carga de referencia documentada. |
| B-06 | Endurecer límites de petición, compresión y observabilidad sin filtrar información. | M/M | `server/novagest_server.py`, `deploy/` | Payload excesivo rechazado, gzip negociado, métricas sin secretos; pruebas de límite. |
| B-07 | Sesiones simultáneas y conflictos por equipo/usuario; validar modelo actual. | A/A | `server/novagest_server.py`, `web/js/store.js` | Dos clientes concurrentes no pierden ventas ni identidad; conflictos visibles. |

## 8. Web y PWA

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| W-01 | Plan: extraer `app.js` por vistas mediante cambios incrementales sin regresiones. | M/A | `web/js/app.js`, `web/js/views/` | Pruebas de flujos críticos antes/después; sin cambio de contrato. |
| W-02 | Ext. análisis comparativo, distinguiendo lo ya existente en Informes. | M/M | `web/js/charts.js`, `web/js/app.js` | Períodos equivalentes y serie accesible en tabla; fechas explícitas. |
| W-03 | Ext. modo offline con pruebas de actualización, caché y resolución de conflictos. | A/A | `web/sw.js`, `web/js/store.js` | Tras primera carga, flujos admitidos funcionan offline; actualización no pierde cola; limitaciones visibles. |
| W-04 | Rendimiento de catálogos grandes con presupuesto medido y reproducible. | M/M | `tools/benchmark_inventory.mjs`, `web/js/store.js` | Umbrales acordados por dispositivo y percentiles; CI falla solo bajo condiciones controladas. |
| W-05 | Informe imprimible accesible con formatos consistentes. | M/M | `web/css/`, `web/js/monthly.js` | Vista A4 sin navegación, sin truncar y con equivalencia textual. |

## 9. Seguridad y auditoría

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| S-01 | Ext. sesiones por dispositivo y revocación; comprobar lo existente. | A/A | `server/novagest_server.py`, `web/js/app.js` | Revocación invalida siguiente petición y no revela identificadores sensibles. |
| S-02 | Límites progresivos por identidad y origen, sin facilitar bloqueo deliberado de cuentas. | A/M | `server/novagest_server.py` | Pruebas de concurrencia, recuperación y `Retry-After`; auditoría sin credenciales. |
| S-03 | Ext. MFA o passkeys para funciones críticas según compatibilidad y recuperación segura. | A/A | `server/novagest_server.py`, `web/js/app.js` | Registro, pérdida y revocación probados; sin degradación silenciosa. |
| S-04 | Inventario de datos sensibles y cifrado con separación de claves. | A/A | `server/`, `server/copias_externas.py`, `docs/` | Modelo de amenazas y restauración con clave separada; no almacenar datos de tarjetas innecesarios. |
| S-05 | Ext. exportación verificable de auditoría y anclaje externo. | M/M | `server/novagest_server.py`, `docs/API.md` | Verificador detecta alteración y truncamiento si se dispone de ancla confiable. |
| S-06 | Gestión de secretos históricos y rotación coordinada, sin reescritura unilateral del repositorio. | A/A | `tools/purgar_historial_secretos.py`, `docs/ROTACION_SECRETO.md` | Credenciales expuestas rotadas primero; autorización expresa y plan para colaboradores antes de reescribir historia. |

## 10. Reportes e informes

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| R-01 | Informes programados con destino, permisos, reintentos y consentimiento. | M/A | `server/novagest_server.py`, `web/js/monthly.js` | Entrega auditable; fallo reintentable sin duplicados; datos protegidos. |
| R-02 | Plantillas versionadas con columnas, moneda, corte y filtros. | M/M | `web/js/app.js`, `web/js/xlsx-export.js` | Misma plantilla y datos producen totales reproducibles; permisos aplican a exportación. |
| R-03 | Tablero de solo lectura con token revocable, expiración y mínimos privilegios. | M/A | `server/novagest_server.py`, `web/` | Sin rutas de escritura; acceso revocado y fuga en referer/log mitigada. |

## 11. Licencias y despliegue

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| L-01 | Despliegue seguro: healthcheck, copia previa, migraciones y rollback. | A/A | `deploy/docker-compose.yml`, `Dockerfile`, `docs/INSTALACION.md` | Fallo de migración recuperable; salud comprueba dependencias sin exponer secretos. |
| L-02 | Alta disponibilidad solo tras diseñar SQLite, almacenamiento compartido y coordinación; no prometer rolling sin caída. | M/A | `deploy/`, `server/` | Prueba de actualización bajo carga con integridad y ventana de indisponibilidad medida. |
| L-03 | Evaluar aislamiento por negocio antes de multiinquilino. | M/A | `server/novagest_server.py`, `docs/` | Modelo de amenaza y pruebas cruzadas demuestran aislamiento en API, copias y logs. |
| L-04 | Ciclo de vida de licencias y recuperación de claves verificable. | A/M | `keygen/`, `server/`, `docs/LICENCIAS.md` | Rotación y revocación documentadas; pruebas offline y sin incluir claves privadas en distribución. |

## 12. Calidad y CI/CD

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| T-01 | Pruebas de carga con datos sintéticos y perfil de referencia acordado. | A/M | `tools/`, `.github/workflows/ci.yml` | Concurrencia, percentiles, errores y hardware registrados; umbral definido tras línea base. |
| T-02 | Ext. recuperación ante desastre para copia cifrada, llaves y restauración operativa. | A/M | `tools/test_restauracion.py`, `tools/test_financial_restore.py` | Integridad, permisos y reconciliación comprobados; RTO/RPO medidos, no supuestos. |
| T-03 | Cobertura financiera por rama y propiedades contables, no solo porcentaje de líneas. | A/A | `tools/test_finanzas_ncif_niif.py`, `tools/test_fin_asientos_fuzz.py` | Umbral gradual acordado; propiedades balance, reversión, cierre e idempotencia cubiertas. |
| T-04 | Accesibilidad automatizada y manual de Finanzas en ambos temas. | M/M | `tools/test_accesibilidad.mjs`, `web/js/financiero.js` | Sin infracciones automatizadas críticas; teclado, lector y contraste revisados manualmente. |
| T-05 | Pruebas multiplataforma y migraciones Android reales. | A/A | `app/src/androidTest/`, `.github/workflows/ci.yml` | Emulador verifica migración Room desde versiones soportadas, cola offline y flujos POS. |

## 13. Documentación y soporte

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| D-01 | Ext. contrato OpenAPI existente con ejemplos, errores y verificación contra rutas. | M/M | `docs/API.md`, `server/novagest_server.py` | CI detecta divergencias entre contrato y endpoints protegidos. |
| D-02 | Guía de migración Excel con datos sintéticos, capturas y plan de reversión. | M/M | `docs/`, `web/js/app.js` | Operador reproduce importación y explica rechazos sin datos reales. |
| D-03 | Manual versionado de instalación, operación, respaldo y recuperación. | M/M | `docs/MANUAL_USUARIO.md`, `docs/INSTALACION.md` | Enlaces comprobados y versión documentada; ejercicio de recuperación reproducible. |
| D-04 | Ext. documentación inglesa existente; verificar cobertura antes de redactar manual nuevo. | B/M | `docs/readme/`, `docs/` | Glosario y procedimientos coinciden con versión y comportamiento actuales. |

## 14. UX y accesibilidad

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| U-01 | Tamaño de texto adaptable y reflujo sin pérdida de funciones. | M/M | `web/css/`, `web/js/theme.js` | Escala al 200 % y teclado funcional en pantallas críticas. |
| U-02 | Ayuda contextual y tour opcional con progreso local. | M/M | `web/js/ux.js`, `web/js/app.js` | Se puede omitir/repetir; no tapa controles ni bloquea lector de pantalla. |
| U-03 | Notificaciones: diferenciar locales de push real con suscripción y servidor. | M/A | `web/sw.js`, `server/novagest_server.py` | Consentimiento, expiración y revocación; sin exponer saldos en pantalla bloqueada. |

## 15. Internacionalización

| ID | Mejora y alcance | Impacto / esfuerzo | Dónde | Aceptación |
|---|---|---|---|---|
| M-01 | Externalizar textos y pluralización es/en/pt progresivamente. | M/A | `web/js/`, `app/src/main/res/` | Flujos priorizados traducidos y sin claves faltantes; fallback probado. |
| M-02 | Formato y entrada de moneda/fecha por localidad, sin confundir formato con moneda funcional. | A/A | `web/js/calc.js`, `web/js/app.js`, `server/financiero.py` | Importes ambiguos se rechazan; round-trip y zona horaria probados en varias localidades. |

## Secuencia sugerida y dependencias

1. **Base segura:** T-02, T-03, F-21/F-22, B-04 y seguridad de claves; acordar políticas con contador y titular. Medir antes de prometer plazos o cobertura.
2. **Trazabilidad operativa:** F-05/F-06, P-01 y F-19; conciliación POS→existencias→libro, incluyendo errores y reintentos.
3. **Cierre confiable:** F-08/F-09/F-10 y F-01/F-02; verificar simultaneidad y conciliaciones antes de bloquear períodos.
4. **Ciclo de compras y activos:** F-04/F-17 y F-03; después tasas históricas F-07 y parámetros fiscales F-13.
5. **Escala y producto:** Android delta, reportes, UX, i18n y despliegue según adopción, dispositivos y recursos.

## Resumen ejecutivo

**Diez prioridades sugeridas:** F-22 validación integral de estados; F-21 precisión monetaria; F-06 valoración de inventario; F-05 devoluciones trazables; F-19 idempotencia POS; F-08 control de cierre; F-01 conciliación bancaria; F-04 cuentas por pagar; T-02 restauración comprobada; AN-02 sincronización segura. El orden definitivo depende de datos reales, riesgo y validación profesional.

**Cinco críticas financieras:** F-22, F-21, F-06, F-08 y F-01. No se recomienda declarar cumplimiento normativo ni automatizar liquidaciones o cierres de producción hasta validar políticas, saldos de apertura y pruebas con el contador responsable.

## Prompt reutilizable para una revisión futura

```text
Actúa como arquitecto senior de software, especialista en seguridad y analista de sistemas contables. Revisa el repositorio actual de NovaGest, en la rama activa, sin asumir que el estado anterior sigue vigente. No modifiques código ni datos salvo que se te autorice explícitamente; entrega un informe en Markdown en docs/ y un resumen al usuario.

1. Identifica commit, estructura, tecnologías, configuraciones y limitaciones del entorno. Revisa README, CHANGELOG, docs/MEJORAS_PROPUESTAS.md, docs/ROADMAP.md, informes de cierre recientes, CI, servidor Python/SQLite, módulo financiero y estándares, Web/PWA, Android/Room/sincronización, despliegue, licencias, seguridad, respaldo y pruebas. Prioriza código y pruebas sobre afirmaciones de documentos antiguos. No afirmes haber leído todos los archivos si no lo hiciste.
2. Contrasta cada propuesta con lo ya implementado y planeado; cita rutas y líneas o funciones concretas. Distingue implementado, parcial, pendiente, contradictorio y no verificado. No repitas capacidades ya hechas como si faltaran; identifica extensiones concretas y dependencias. No confundas conciliación bancaria con POS, firma con garantía de identidad, ETag con delta, ni instantáneas offline con datos actualizados.
3. Analiza como mínimo: Finanzas y contabilidad; Inventario y almacenes; POS; Clientes y fiados; Caja; Android; Servidor; Web/PWA; Seguridad y auditoría; Reportes; Licencias/despliegue; Calidad/CI; Documentación; UX/accesibilidad; e internacionalización. Trata también recuperación, migración, privacidad, concurrencia, permisos y observabilidad de forma transversal.
4. Propón al menos 20 mejoras específicas de Finanzas cuando existan brechas justificadas: conciliación, activos, proveedores, devoluciones, inventario, tipo de cambio, cierre, reversión, informes, métricas, impuestos y controles. Para cada propuesta de todas las áreas incluye ID único, problema y estado, impacto, esfuerzo estimado, rutas reales, dependencias y criterio de aceptación medible. Marca supuestos y evita inventar rutas o hallazgos. No inventes tasas, plazos ni obligaciones legales; exige validación del contador y asesor fiscal competente.
5. Ejecuta pruebas seguras pertinentes si el entorno lo permite; indica comandos, resultados y bloqueos, sin extrapolar una prueba a todo el sistema. No uses datos reales ni ejecutes acciones destructivas, reescritura de Git, publicación o cambios de producción sin autorización.
6. Cierra con correcciones a diagnósticos anteriores, matriz de prioridades, secuencia por dependencias, diez mejoras de mayor impacto, cinco financieras críticas, riesgos y preguntas para el titular. Incluye al final este prompt actualizado. Identifica claramente qué partes de la revisión fueron selectivas y qué falta verificar.
```
