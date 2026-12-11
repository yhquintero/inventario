# Comparativa de ejecución y mejoras adicionales — NovaGest

**Fecha:** 2026-12-11 · Base comparada: `docs/INFORME_REVISION_INTEGRAL_2026-12.md` y cambios actuales en la rama.

Esta tabla es un seguimiento del informe, no una certificación de ausencia o presencia de funcionalidades previas. «Pendiente» significa que no se ha completado la propuesta indicada en esta ejecución; varias incluyen extensiones de funciones que ya existían. No se han ejecutado pruebas integrales de navegador, Android ni auditoría normativa.

## Comparativa por mejora

| ID | Antes / alcance propuesto | Ahora | Evidencia o brecha pendiente |
|---|---|---|---|
| F-01 | Conciliación bancaria: importar CSV/OFX con formatos versionados y proponer cruces, sin contabilizar coincidencias. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-02 | Ajustes de conciliación por comisiones y diferencias reales, con aprobación y trazabilidad. Depende de F-01. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-03 | Registro de activos y depreciación: costo, fecha disponible, vida útil, valor residual y método aprobado. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-04 | Proveedores y cuentas por pagar: documentos, vencimientos, pagos parciales y saldos. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-05 | Devoluciones y notas de crédito con vínculo a venta, stock y cobro/fiado; verificar alcance existente. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-06 | Política de valoración de inventario y costo de ventas; diseñar PEMP/FIFO según norma y política elegida. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-07 | Tasas históricas por fecha, fuente, moneda y aprobación; conversión y diferencias solo conforme a política. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-08 | Ext. cierre: checklist, conciliaciones, permisos, concurrencia y distinción mensual/anual. Ya existe cierre. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-09 | Ext. reversión: motivo no vacío, autorización, fecha y vínculos visibles; conservar original. | Aplicada parcialmente | Motivo obligatorio, vínculo visible y unicidad transaccional; probado en API, sin prueba automatizada del flujo de navegador. |
| F-10 | Mayor e inventario valorado: saldo inicial, movimientos, saldo final y trazabilidad. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-11 | Ext. ratios: validar bases, anualización y promedios; añadir autonomía y cobertura de caja si procede. | Aplicada parcialmente | Aproximación de días de cobro usa días reales, valida fechas y explica límites; quedan saldos promedio, ventas a crédito y demás indicadores. |
| F-12 | Punto de equilibrio por categoría/producto con reparto explícito de costos fijos y mezcla de ventas. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-13 | Calendario fiscal configurable con procedencia normativa, vigencia y aprobación humana. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-14 | Ext. exportación contable para terceros con formato, centros, moneda y versión de esquema. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-15 | Ext. dossier firmado: contenido, política de claves, identidad, versión y verificación externa del paquete. Ya existe sello. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-16 | Ext. escenarios de tesorería: supuestos editables y guardados, escenarios separados de hechos. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-17 | Ext. antigüedad: añadir pasivos y definición de fecha de vencimiento; ya existe cartera. Depende de F-04. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-18 | Días de caja con ventanas y gasto relevante configurables. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-19 | Ext. POS→libro: idempotencia por origen y gestión transaccional de fallos parciales. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-20 | Ext. diario: filtros, paginación estable, búsqueda y exportación con autorización. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-21 | Precisión monetaria integral: revisar conversiones `float`, redondeos y serialización; existe `cuadra_cents`. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-22 | Validación de presentación financiera: clasificación, saldos iniciales, comparativos y cierres. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-23 | Trazabilidad documental y separación de funciones para ajustes manuales y cierre. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| F-24 | Ext. presupuestos existentes con umbrales y consolidación por centro/moneda. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| I-01 | Plan: etiquetas Code 128 con plantillas y prueba de lectura. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| I-02 | Plan: escanear en alta y edición, con unicidad también en servidor. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| I-03 | Plan: conteos por operario y consolidación sin duplicar, con aprobación de ajustes. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| I-04 | Plan: traspaso con escáner y transacción origen/destino. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| I-05 | Plan: consolidado por almacén y moneda con exportación. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| I-06 | Ext. reposición existente: validación de ventas atípicas, faltantes y ventanas por producto. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| I-07 | Lotes, caducidad y FEFO; requiere modelo de trazabilidad y ajustes de F-06. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| I-08 | Detección de inmovilizado y mínimos por almacén; verificar configuración existente. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| P-01 | Cobro mixto, con desglose y conciliación por medio. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| P-02 | Ext. ticket: reimpresión y verificación con distinción entre firma, anulación y conectividad. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| P-03 | Ext. mostrador: salida protegida si el negocio la exige; ya existe pantalla completa. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| P-04 | Atajos seguros y descubribles, sin interferir con lectores ni campos. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| P-05 | Comisión por vendedor y domicilio con políticas explícitas y privacidad. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| C-01 | Ext. límite de crédito existente: política de bloqueo y excepción supervisada en servidor. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| C-02 | Ext. abonos y conciliación de cartera por documento con pagos parciales y reversión. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| C-03 | Ext. importación con vista previa, deduplicación y informe de rechazo. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| C-04 | Consulta de saldo segura para cliente, con expiración y mínimo de datos. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| Q-01 | Apertura con fondo y arqueo físico por moneda y denominación; verificar funciones existentes. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| Q-02 | Ext. categorías de gastos y conciliación con contabilidad; W-27 ya los considera. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| Q-03 | Cierre programado con política configurable para diferencias y reconexiones. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| AN-01 | Validar cifrado Room, migraciones, respaldo y bloqueo; ampliar solo brechas demostradas. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| AN-02 | Plan: delta extremo a extremo con cursores, tombstones y conflictos; no confundir API `since` existente con sincronización completa. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| AN-03 | Plan: escáner sin Play Services y alternativa manual. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| AN-04 | Ext. sincronización en segundo plano: comprobar uso actual de WorkManager, restricciones y estado de cola. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| AN-05 | Plan: edición de fichas de costo/IPV y paridad, con permisos. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| AN-06 | Ext. biometría/bloqueo y diseño tablet accesible; existen clases de seguridad. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| AN-07 | Devoluciones desde móvil, dependientes de F-05. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| B-01 | Plan: instalador Windows con entorno incluido; ya existen scripts, verificar experiencia en máquina limpia. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| B-02 | Ext. restauración CI existente con aviso operativo y prueba de copia cifrada representativa. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| B-03 | Retención y antigüedad de copias con destino separado y prueba periódica. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| B-04 | Versionado/migración de estado compartido y rechazo de versiones futuras. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| B-05 | Rendimiento y concurrencia: ETag condicional y delta son mecanismos distintos. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| B-06 | Endurecer límites de petición, compresión y observabilidad sin filtrar información. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| B-07 | Sesiones simultáneas y conflictos por equipo/usuario; validar modelo actual. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| W-01 | Plan: extraer `app.js` por vistas mediante cambios incrementales sin regresiones. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| W-02 | Ext. análisis comparativo, distinguiendo lo ya existente en Informes. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| W-03 | Ext. modo offline con pruebas de actualización, caché y resolución de conflictos. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| W-04 | Rendimiento de catálogos grandes con presupuesto medido y reproducible. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| W-05 | Informe imprimible accesible con formatos consistentes. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| S-01 | Ext. sesiones por dispositivo y revocación; comprobar lo existente. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| S-02 | Límites progresivos por identidad y origen, sin facilitar bloqueo deliberado de cuentas. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| S-03 | Ext. MFA o passkeys para funciones críticas según compatibilidad y recuperación segura. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| S-04 | Inventario de datos sensibles y cifrado con separación de claves. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| S-05 | Ext. exportación verificable de auditoría y anclaje externo. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| S-06 | Gestión de secretos históricos y rotación coordinada, sin reescritura unilateral del repositorio. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| R-01 | Informes programados con destino, permisos, reintentos y consentimiento. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| R-02 | Plantillas versionadas con columnas, moneda, corte y filtros. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| R-03 | Tablero de solo lectura con token revocable, expiración y mínimos privilegios. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| L-01 | Despliegue seguro: healthcheck, copia previa, migraciones y rollback. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| L-02 | Alta disponibilidad solo tras diseñar SQLite, almacenamiento compartido y coordinación; no prometer rolling sin caída. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| L-03 | Evaluar aislamiento por negocio antes de multiinquilino. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| L-04 | Ciclo de vida de licencias y recuperación de claves verificable. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| T-01 | Pruebas de carga con datos sintéticos y perfil de referencia acordado. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| T-02 | Ext. recuperación ante desastre para copia cifrada, llaves y restauración operativa. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| T-03 | Cobertura financiera por rama y propiedades contables, no solo porcentaje de líneas. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| T-04 | Accesibilidad automatizada y manual de Finanzas en ambos temas. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| T-05 | Pruebas multiplataforma y migraciones Android reales. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| D-01 | Ext. contrato OpenAPI existente con ejemplos, errores y verificación contra rutas. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| D-02 | Guía de migración Excel con datos sintéticos, capturas y plan de reversión. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| D-03 | Manual versionado de instalación, operación, respaldo y recuperación. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| D-04 | Ext. documentación inglesa existente; verificar cobertura antes de redactar manual nuevo. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| U-01 | Tamaño de texto adaptable y reflujo sin pérdida de funciones. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| U-02 | Ayuda contextual y tour opcional con progreso local. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| U-03 | Notificaciones: diferenciar locales de push real con suscripción y servidor. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| M-01 | Externalizar textos y pluralización es/en/pt progresivamente. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |
| M-02 | Formato y entrada de moneda/fecha por localidad, sin confundir formato con moneda funcional. | Pendiente | Sin implementación completa nueva verificada en esta ejecución. |

## Comparativa funcional de los cambios realizados

| Aspecto | Antes | Ahora | Verificación |
|---|---|---|---|
| Reversión | El servidor admitía un motivo predeterminado y la web no lo solicitaba. | Motivo explícito de 1 a 500 caracteres y enlace visible al original. | `tools/test_fin_asientos_fuzz.py`: motivos inválidos, trazabilidad y reversión única. |
| Concurrencia | La consulta previa de reversión no se repetía al entrar en la transacción. | Revalidación en la transacción financiera antes de insertar. | Prueba con dos solicitudes simultáneas: una crea y otra recibe conflicto. |
| Días de cobro | Se multiplicaba por 365 aunque el filtro fuese mensual. | Se multiplica por los días naturales inclusivos del rango; no se etiqueta como DSO clásico. | `tools/test_financial_restore.py`: 30, 90 y 365 días, datos insuficientes y fechas inválidas. |
| Ratios en pantalla | Se mostraba interpretación sin la fórmula. | Se muestra también la fórmula entregada por el servidor. | Inspección estática y `tools/test_financiero.mjs`; falta prueba de navegador de esta vista. |

## Cambios de navegación y experiencia

| Área | Antes | Ahora | Verificación / límite |
|---|---|---|---|
| Marca NovaGest | El logotipo no era un enlace de navegación. | Lleva al Panel general y tiene nombre accesible. | Inspección del marcado; falta ensayo de extremo a extremo en dispositivos. |
| Menú lateral | La posición se conservaba pero no se ajustaba a la sección elegida. | Se desplaza únicamente el menú para mostrar el elemento activo; también al abrirlo. | `tools/test_navegacion_ayuda.mjs` prueba los límites del desplazamiento en DOM simulado. |
| Guía paso a paso | Atrás podía atascarse al saltar elementos ausentes; pasos incluían objetivos no visibles. | Omite objetivos invisibles o sin permiso, permite avanzar y retroceder, y añade secciones disponibles de Operación, Análisis y Sistema. | `tools/test_navegacion_ayuda.mjs`; no se ha comprobado cada pestaña y rol en navegador real. |
| Accesibilidad de la guía | No había cierre con Escape ni gestión explícita del foco. | Dialog con foco en botones, navegación por teclado, Escape y devolución del foco. | Prueba DOM de Escape y foco; pendiente lector de pantalla y dispositivos reales. |
| Estética | Las tarjetas tenían estilos comunes. | Acabado Nebula discreto en Operación, Análisis y Sistema; foco visible y respeto de movimiento reducido en la guía. | Inspección CSS; falta revisión visual en todos los temas y tamaños. |
| PWA / CI | Versión de caché anterior y sin esta regresión. | Caché actualizada y prueba de navegación añadida a CI. | `tools/test_sw_precache.mjs` y prueba DOM; falta probar actualización offline entre versiones reales. |

## Mejoras adicionales propuestas (no implementadas)

| ID | Mejora | Impacto / esfuerzo | Dónde | Criterio de aceptación |
|---|---|---|---|---|
| X-01 | Catálogo de definiciones de indicadores, con versión y advertencias por calidad de datos. | Alto / medio | `server/financiero.py`, `web/js/financiero.js` | Cada KPI expone fórmula, período, moneda, insumos y motivo cuando no es calculable. |
| X-02 | Reconciliación automática entre auxiliares operativos y libro mayor, con incidencias trazables. | Alto / alto | `server/financiero.py`, `server/novagest_server.py` | Diferencias de cartera, inventario y caja quedan identificadas por corte y documento sin ajustes automáticos. |
| X-03 | Entorno de ensayo de cierre con copia sintética y comparación antes/después. | Alto / alto | `tools/`, `server/financiero.py` | La simulación no escribe en producción y permite revisar asientos, impactos y reapertura. |
| X-04 | Pruebas de contratos de clientes API ante cambios obligatorios como el motivo de reversión. | Alto / medio | `tools/`, `docs/API.md` | Web y clientes compatibles prueban solicitud válida y rechazo explícito de contratos anteriores. |
| X-06 | Pruebas de navegación de todas las secciones, roles, lectores de pantalla y móvil. | Alto / alto | `tools/`, `app/src/androidTest/` | Matriz de permisos y flujos esenciales en dispositivos reales con reporte de errores. |
| X-07 | Centros visuales responsivos con métricas verificables para Operaciones, Análisis y Sistema. | Medio / alto | `web/js/app.js`, `web/css/` | Prototipos accesibles, contraste y pruebas de usabilidad; ninguna métrica inventada. |
| X-08 | Paridad de navegación Web/Android y cola visible entre dispositivos. | Alto / alto | `app/src/main/`, `server/`, `web/js/` | Flujos críticos y conflictos probados offline y al reconectar. |
| X-05 | Registro de decisiones contables y normativas por versión de política, con aprobación y vigencia. | Alto / medio | `docs/`, `server/financiero.py` | Cada política aplicada tiene responsable, fecha, evidencia y vigencia; no modifica retroactivamente estados cerrados. |

## Pruebas y limitaciones

- Ejecutadas en entorno virtual con dependencias instaladas: `tools/test_financial_restore.py`, `tools/test_fin_asientos_fuzz.py`, `tools/test_finanzas_ncif_niif.py` y `node tools/test_financiero.mjs`; pasaron.
- Las pruebas JavaScript existentes no cubren la interacción de reversión ni el renderizado visual de ratios. No se probó Android ni CI completo.
- La aproximación de días de cobro usa el saldo final de la cuenta 1103 y los ingresos totales del período, no ventas a crédito ni saldo promedio. No debe interpretarse como DSO clásico.
- Cierre, fiscalidad, tasas, depreciación, conciliación y valoración requieren políticas y validación del profesional responsable antes de producción. No se han automatizado aquí.
