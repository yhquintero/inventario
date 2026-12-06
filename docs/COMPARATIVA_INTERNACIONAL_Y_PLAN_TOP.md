# NovaGest · Comparativa internacional y plan hacia la excelencia

**Fecha de consulta:** 6 de diciembre de 2026. **Objetivo:** crear una cartera aplicable y medible para mejorar NovaGest Web/PWA, servidor, Android, Keygen y herramientas operativas. Este documento complementa, no sustituye, [`HOJA_DE_RUTA_MEJORA_CONTINUA.md`](HOJA_DE_RUTA_MEJORA_CONTINUA.md).

## 1. Alcance y lectura responsable

- La comparación utiliza documentación pública oficial y la evidencia del repositorio; **no** incluye pruebas pagadas de cada competidor, auditorías independientes ni una comparación de precios o cuotas de mercado.
- Las funciones citadas pueden variar por país, versión, hardware, suscripción o fecha. El catálogo cubre los referentes y recorridos identificados aquí; no pretende enumerar todas las aplicaciones ni todas sus funciones.
- Un puesto «Top 1» mundial **no puede garantizarse** por añadir funciones: exige definir mercado, categoría, competidores, metodología, resultados y evaluación independiente. La meta práctica es ser una opción excelente para negocios pequeños que necesitan inventario, venta, operación local y conectividad limitada.
- Estados de NovaGest: **Documentado** = existe referencia en el repositorio, no se ha verificado cada plataforma o instalación; **Parcial** = existe una base y la cobertura propuesta es mayor; **Por verificar** = no se concluye si existe o falta; **Propuesta** = no se afirma que ya esté implementada.
- No desplegar, borrar datos, importar bases reales, rotar llaves ni introducir conexiones bancarias sin aprobación, pruebas y plan de recuperación. Los pagos, bancos, impuestos y requisitos de privacidad dependen de jurisdicción y proveedores.

## 2. Referentes y qué aprender de ellos

| Referente | Ámbito consultado | Lección para NovaGest |
|---|---|---|
| **Shopify POS** [S1, S2] | Venta y manejo de inventario entre ubicaciones; transferencias con entregas parciales. | Estados claros de traslado, cantidades enviadas/recibidas y permisos. No suponer que todas las funciones están en todos los planes. |
| **Square** [S3] | Pagos offline compatibles, con restricciones de hardware y riesgos al reconectar. | Tratar «registrar venta offline» y «cobrar tarjeta offline» como problemas distintos; explicar pendiente, plazo y posible rechazo. |
| **Loyverse POS** [S4] | Ventas offline y límites explícitos de otras operaciones; recibos sin sincronizar. | Comunicar con precisión qué se puede hacer, qué queda pendiente y qué no se debe borrar. |
| **Odoo** [S5, S6] | Compra, inventario, lotes, reglas de reposición y fabricación. | Trazabilidad proveedor–recepción–inventario–venta y coste con fuentes revisables. |
| **Zoho Inventory** [S7] | Múltiples almacenes, umbrales, lotes y series; algunas funciones dependen del plan. | Diseñar por necesidad real, ubicación y compatibilidad; no forzar lotes a todos. |
| **Lightspeed Retail** [S8, S9] | Órdenes a proveedores e inventario entrante por estado. | Diferenciar lo pedido, en tránsito, recibido y disponible antes de sugerir compra. |
| **QuickBooks / Xero** [S10, S11] | Planificación separada de libros y conciliación con revisión. | No escribir asientos desde simulaciones; explicar moneda, origen, diferencias y responsable. |
| **W3C / Android / web.dev / OWASP** [S12–S15] | Accesibilidad, calidad adaptativa, métricas web y seguridad móvil. | Poner la calidad y seguridad bajo prueba; cumplir objetivos medidos, no copiar solo apariencias. |

### Referencias consultadas

- **S1** [Shopify POS](https://www.shopify.com/pos); **S2** [transferencias y envíos](https://help.shopify.com/en/manual/sell-in-person/shopify-pos/inventory-management/transfers-between-locations).
- **S3** [Square: pagos offline, Estados Unidos](https://squareup.com/help/us/en/article/7777-process-card-payments-with-offline-mode); **S4** [Loyverse: uso sin conexión](https://help.loyverse.com/help/offline-work-of-pos).
- **S5** [Odoo: funciones para comercios](https://www.odoo.com/industries/grocery-store-features); **S6** [fabricación](https://www.odoo.com/app/manufacturing-features).
- **S7** [Zoho Inventory: preguntas frecuentes](https://www.zoho.com/us/inventory/inventory-faq/); **S8** [Lightspeed: órdenes de compra](https://retail-support.lightspeedhq.com/hc/en-us/articles/228840747-Creating-purchase-orders); **S9** [inventario entrante](https://x-series-support.lightspeedhq.com/hc/en-us/articles/25534201128475-Tracking-inbound-inventory-in-Retail-POS-X-Series).
- **S10** [QuickBooks: planificador de caja](https://quickbooks.intuit.com/learn-support/en-us/help-article/budget-forecast-reports/use-cash-flow-planner-quickbooks-online/L2l59mIqe_US_en_US); **S11** [Xero: conciliación bancaria](https://www.xero.com/ae/accounting-software/reconcile-bank-transactions/).
- **S12** [W3C: WCAG 2.2](https://www.w3.org/TR/WCAG22/); **S13** [Android: calidad adaptativa](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality); **S14** [web.dev: Web Vitals](https://web.dev/articles/vitals); **S15** [OWASP MASVS](https://mas.owasp.org/MASVS/).

Estas fuentes son información de producto o estándares, no instrucciones para operar la instalación del usuario.

## 3. Punto de partida de NovaGest

| Área | Evidencia local | Estado y límite |
|---|---|---|
| Inventario y venta | `README.md`, rutas de `web/js/app.js`, `docs/ALMACENES.md`. | **Documentado:** multialmacén, traspasos, POS, códigos, fiados y tickets. No se ha demostrado paridad total Web/Android ni comparación de todos los escenarios. |
| Sin conexión y seguridad del vaciado | `web/js/merge.js`, `web/js/store.js`, `docs/VACIADO_Y_PENDIENTES.md`. | **Parcial:** existe gestión de pendientes y barrera de vaciado; faltan más pruebas entre dispositivos y recuperación real. No equivale a procesamiento de tarjetas sin conexión. |
| Seguridad / Keygen | `docs/ENTREGA_MEJORAS_MAYOR_VALOR.md`, `docs/INFORME_ENDURECIMIENTO_LOCAL.md`. | **Parcial:** la interfaz de emisión Keygen sigue usando HMAC según la documentación; migración hardware y recuperación real no terminadas. |
| Finanzas | `docs/ENTREGA_MEJORAS_MAYOR_VALOR.md`, `server/financiero.py`. | **Parcial:** proyección de caja y escenarios ilustrativos. No se declara conciliación bancaria integral ni cumplimiento contable. |
| Tutor y mantenimiento | `web/js/coach.js`, `docs/CENTRO_OPERACIONES.md`. | **Documentado:** guías por rol y controles de mantenimiento; validación humana, accesibilidad y despliegue requieren evidencia. |
| Android y Windows | `app/src/main/java/com/novagest/inventario/data/local/AppDatabase.kt`, `deploy/`. | **Por verificar:** esquemas realmente distribuidos, actualización, hardware y rollback en equipos reales; Room declara v5 y migraciones 3→4 y 4→5. |

## 4. Matriz de comparación por capacidad

«Verificar» significa revisar una capacidad antes de construir o afirmar que falta; no implica ausencia.

| Capacidad | Referencia | NovaGest / evidencia | Próxima mejora aplicable | Prioridad / hoja existente |
|---|---|---|---|---|
| Venta y escaneo | S1, S4 | POS y escáner documentados. | Medir venta de 1 y 10 artículos; verificar duplicación, errores y lector real. | P1 · POS-01/03 |
| Tickets e impresión | S4 | Tickets Web y Bluetooth Android documentados. | Matriz de impresoras, anulación, reimpresión y error de papel. | P1 · POS-01/03 |
| Devoluciones y anulaciones | S1, S4 | Movimientos y auditoría existentes; cobertura integral por plataforma por verificar. | Flujo con motivo, permisos, reversión de stock y conciliación de dinero. | P1 · POS-01 |
| Ventas offline | S4 | Cola local y sincronización documentadas. | Matriz por acción; cortes en escritura, reintentos, sesión y conflictos. | P0 · DATA-03 |
| Tarjeta offline | S3 | Integración/pago offline no verificado; no asumir soporte. | Solo estudiar con proveedor autorizado, riesgo, certificaciones y región; nunca almacenar datos sensibles de tarjeta por cuenta propia. | P2 · decisión externa |
| Existencia multialmacén | S2, S7 | Multialmacén documentado. | Probar invariantes por ubicación y permisos tras concurrencia o reconexión. | P1 · INV-01 |
| Traslados parciales | S2, S9 | Traspasos documentados; tránsito/recepción parcial por verificar. | Modelo borrador → enviado → recibido/parcial; diferencias auditables. | P1 · INV-01 |
| Conteo cíclico | S1, S5 | Revisar alcance actual de conteo en Web/Android. | Guardar conteo parcial y aprobar diferencias contra versión revisada. | P1 · INV-02 |
| Proveedores y compras | S8 | Previsión documentada; orden/recepción completas por verificar. | Proveedor, borrador, recepción parcial e idempotencia. | P2 · INV-03 |
| Entrada en tránsito | S9 | Verificar si la previsión considera compras y transferencias abiertas. | Mostrar disponible y entrante por separado; evitar doble pedido. | P2 · INV-03/04 |
| Lotes y series | S5, S7 | Cobertura por verificar, no asumir inexistencia. | Diseño opcional por producto, caducidad, trazabilidad y migración segura. | P3 · INV-06 |
| Reposición | S5, S9 | Predicción de compra y alertas documentadas. | Hacer visibles demanda, plazo, stock y supuestos; no automatizar compra sin aprobación. | P2 · INV-04 |
| Clientes y crédito | S4 | Clientes, límite, fiados y abonos documentados. | Conciliar saldo por cliente, moneda y movimientos con fuente verificable. | P1 · POS-02 |
| Caja diaria | S4 | Cuadre documentado. | Pruebas de cierre/reapertura, diferencias, efectivo y permisos. | P1 · POS-02 / FIN-04 |
| Conciliación | S11 | Previsión parcial; conciliación integral pendiente según informe local. | Importar extracto, sugerir coincidencias, revisión explícita y auditoría. | P1 · FIN-01/02 |
| Pronóstico | S10 | Caja 13 semanas con hipótesis ilustrativas. | Escenarios editables/versionados sin alterar asientos reales. | P1 · FIN-03 |
| Seguridad móvil | S15 | Roles, sesiones y parte de Keygen documentados. | Revisar almacenamiento, autenticación, red y release por riesgo. | P0/P1 · SEC-01–07 |
| Uso en móvil/tablet | S13 | Android y Web existen; adaptación completa por verificar. | Rotación, tamaños, cambios de configuración, teclado y estado persistente. | P1 · AND-02/03 |
| Accesibilidad | S12 | Hay mecanismos y pruebas parciales; no se afirma conformidad. | Teclado, foco no oculto, alternativas a arrastre, zoom y lector humano. | P1 · UX-04 |
| Rendimiento | S14 | Benchmark sintético local; experiencia de campo no medida. | Definir equipos, muestra, consentimiento y medir antes de optimizar. | P1 · PERF-01–04 |
| Copias y continuidad | Requisito transversal | Copias y ensayo documentados. | Restaurar con clave en entorno independiente y medir pérdida/tiempo. | P0 · DATA-02/04 |
| Onboarding / ayuda | S12 | Tutor Nova y manual documentados. | Guías por rol, resultados inciertos y prueba con usuarios sin secretos. | P2 · UX-05 |
| Actualizaciones | Android S13 | Actualizador y herramientas documentados; Windows real por verificar. | Matriz de compatibilidad, rollback y preservación de datos. | P1 · QA-04 / WIN-01 |

## 5. Paquetes aplicables, uno por uno

Todos son **pendientes o parciales** hasta que haya evidencia en el tablero. Antes de cada paquete: crear rama de trabajo en el flujo permitido, datos ficticios, plan de pruebas y autorización para piloto. No confundir propuesta con funcionalidad entregada.

### A. Operación confiable y continuidad — primero

1. **A1 · Estado y actualización:** comprobar versión Web/servidor, aviso de mantenimiento y conservación de formularios en una instalación piloto. Probar móvil, escritorio y pérdida de red. Referencias: OPS-01/03, QA-01/02.
2. **A2 · Venta sin duplicados:** crear pruebas de doble clic, timeout después de enviar y reconexión; distinguir «pendiente», «confirmado» y «resultado incierto». Validar que un reintento no genere dos ventas. POS-01, DATA-03.
3. **A3 · Cola offline segura:** documentar acciones permitidas/prohibidas, origen y antigüedad de pendientes; simular dos dispositivos y un vaciado. Nunca borrar cola silenciosamente. DATA-01/03.
4. **A4 · Copia y recuperación:** ensayar copia cifrada y restauración en entorno distinto con llave custodiada; revisar integridad, usuarios y datos, registrar tiempo y pérdida recuperable. DATA-02/04.
5. **Cierre del paquete:** resultados reproducibles, revisión humana y recuperación demostrada. Una prueba sintética no equivale al RTO/RPO del negocio.

### B. Seguridad e identidad

1. **B1:** inventariar emisores, formatos, verificadores y versiones de licencias sin publicar secretos. SEC-01.
2. **B2:** diseñar convivencia de claves públicas y NG/NG2, rotación y revocación sin romper clientes desconectados. SEC-02.
3. **B3:** evaluar hardware real y emisión no exportable; diseñar autoridad sucesora y simulacro de pérdida antes de migrar. No confundir Android Keystore software con hardware ni retirar HMAC antes de tiempo. SEC-03/04.
4. **B4:** revisar roles, recuperación, sesiones, proxy y seguridad móvil; definir origen HTTPS y recuperación antes de passkeys. SEC-05/06.
5. **Cierre:** pruebas de compatibilidad, abuso y recuperación; revisión independiente. OWASP es referencia, no certificación automática.

### C. Inventario y compras

1. **C1:** reconciliar existencias por almacén, movimientos, transferencias y devoluciones; permitir explicación de diferencias. INV-01.
2. **C2:** conteos cíclicos y aprobación de ajustes con versión revisada; probar concurrencia y recuentos parciales. INV-02.
3. **C3:** diseñar proveedor/orden/recepción parcial y stock entrante; confirmaciones idempotentes, auditoría y costes explícitos. INV-03.
4. **C4:** mejorar reposición con plazo, demanda, tránsito y excepciones; solo recomendar, salvo decisión expresa. INV-04.
5. **C5:** evaluar lotes, series y vencimientos por negocio, no como requisito universal. INV-06.
6. **Cierre:** prueba por almacén, permisos, datos antiguos, marcha atrás y validación de un operador.

### D. Finanzas confiables

1. **D1:** con especialista definir moneda funcional, tasas, fecha, precisión y fuentes. FIN-01.
2. **D2:** importar extractos de prueba con vista previa, evitar duplicados, asociar movimientos y revisar excepciones; no asumir integración automática con ningún banco. FIN-02.
3. **D3:** escenarios guardados/versionados con autor, hipótesis, fecha y fuente; la simulación no modifica libros. FIN-03.
4. **D4:** comprobar cierres, presupuestos y rentabilidad por canal mediante reglas documentadas. FIN-04–06.
5. **Cierre:** escenarios de prueba firmados por responsable contable y trazabilidad de diferencias; sin afirmar certificación normativa.

### E. Experiencia y accesibilidad

1. **E1:** inventario de componentes Web/Android/Windows, contrastes y estados. UX-01.
2. **E2:** definir tokens semánticos, mensajes, navegación y patrones nativos; migrar pantalla por pantalla. UX-02/03.
3. **E3:** pruebas humanas de teclado, lector de pantalla, zoom, movimiento reducido y alternativa al arrastre de Nova. UX-04/05.
4. **E4:** diseñar estados vacíos, errores recuperables y tutoriales según rol; no pedir códigos ni contraseñas en el tutor. UX-05/06.
5. **Cierre:** registro por navegador/dispositivo, evidencia antes/después y revisión de personas usuarias; no declarar WCAG conforme solo por pasar herramientas automáticas.

### F. Android, Windows, calidad y rendimiento

1. **F1:** recopilar esquemas Room que realmente llegaron a usuarios y probar migraciones desde cada versión; no inventar versiones ni borrar bases. AND-01.
2. **F2:** probar rotación, tablet, teclado y vuelta de red; validar release y actualización sobre versión real. AND-02–04.
3. **F3:** probar Panel/actualizador en Windows real con copia ficticia, fallo de actualización y rollback. WIN-01 / QA-04.
4. **F4:** medir interacciones reales con consentimiento, dataset representativo y equipos documentados; perfilar antes de optimizar. PERF-01–04.
5. **F5:** ejecutar CI, pruebas de navegador, concurrencia, backups, roles y accesibilidad; registrar omitidas y entorno. QA-01–05.
6. **Cierre:** evidencia de antes/después comparable y validación en dispositivos reales, no solo emulador.

## 6. Cómo medir la aspiración «Top 1»

Primero acordar **mercado**, tipo de negocio, país, tamaño, canales, competidores y período. Sin ese marco no hay ranking objetivo. No recopilar datos personales o financieros reales sin consentimiento, control de acceso y política de retención.

| Categoría | Medición propuesta | Línea base y objetivo |
|---|---|---|
| Exactitud | Casos de inventario, devoluciones, conciliación y colas que mantienen invariantes | Sin línea base en esta revisión. **Cero pérdidas inesperadas** es criterio funcional, medido en escenarios y equipos definidos. |
| Facilidad | Porcentaje de usuarios que completa una venta, conteo, copia y consulta sin ayuda; tiempo y errores | Medir con participantes voluntarios; acordar objetivo tras línea base, no extrapolar de capturas. |
| Continuidad | Recuperación de un corte, restauración de copia, tiempo de recuperación y datos perdidos | Medir con simulacro independiente; el titular acuerda RTO/RPO. |
| Web | LCP, INP y CLS p75 separados por móvil/escritorio y entorno | S14 usa como buenas referencias LCP ≤2,5 s, INP ≤200 ms, CLS ≤0,1. Son objetivos orientativos de campo, no resultados medidos de NovaGest. |
| Android | Crash/ANR, conservación de formulario y cola en rotación, actualización y corte | Medir con versiones y dispositivos reales; métricas, muestra y consentimiento a acordar. |
| Seguridad | Hallazgos, gravedad, tiempo de corrección y recuperación de acceso | Revisiones con alcance definido; cero hallazgos no demuestra seguridad absoluta. |
| Financiero | Diferencias abiertas, duplicados de extractos y trazabilidad de cada ajuste | Conciliación contra fuente de prueba aprobada; importes desconocidos no equivalen a cero. |
| Soporte | Tiempo para diagnosticar y resolver incidencias frecuentes | Definir horario, muestras y responsable; no prometer disponibilidad sin capacidad. |
| Comparación | Mismo guion, roles, hardware y datos ficticios en cada producto | Registrar edición, país y fecha; revisión independiente si se pretende publicar ranking. |

**Experimento comparativo reproducible:** elegir tres a cinco negocios representativos; usar datos ficticios equivalentes; ejecutar los mismos recorridos: alta de producto, venta, devolución, conteo, traslado, corte de red y recuperación. Registrar versión/plan, configuración, tiempo, errores y dificultades, sin forzar coincidencia de modelos contables. Obtener permiso antes de grabar. Repetir tras cada entrega significativa; documentar selección, muestra pequeña, costos y limitaciones. Los competidores pueden no estar disponibles en la región: anotar «no probado», no inventar resultados.

## 7. Orden y seguimiento

1. **Priorizar A y B:** continuidad y seguridad son condiciones previas a nuevas funciones financieras o automatizaciones.
2. **Elegir C, D o E por necesidad del negocio**, con responsables y datos de prueba. Finanzas requiere criterio contable; hardware requiere equipos y custodia reales.
3. **F acompaña cada entrega:** pruebas y compatibilidad no se dejan al final. Evitar modificar esquemas, claves y libros productivos simultáneamente.
4. Para cada trabajo copiar la ficha de `HOJA_DE_RUTA_MEJORA_CONTINUA.md` y registrar ID, responsable, dependencia, evidencia, PR, fecha, estado y reversión. Los IDs de esta comparación enlazan con los existentes para **no duplicar** el conteo de avances.

| Paquete | Estado al crear esta comparación | Próximo paso | Responsable |
|---|---|---|---|
| A | Parcial / validación pendiente | Simular venta y recuperación en dos clientes; probar piloto autorizado. | Por asignar |
| B | Parcial / hardware pendiente | Inventariar emisores y verificadores. | Por asignar |
| C | Parcial / cobertura por verificar | Reconciliar traspasos y conteos con datos ficticios. | Por asignar |
| D | Parcial / conciliación pendiente | Acordar moneda y fuentes con especialista. | Por asignar |
| E | Parcial / evaluación humana pendiente | Inventariar componentes y probar lector. | Por asignar |
| F | Parcial / pruebas reales pendientes | Recuperar esquemas distribuidos y definir equipos. | Por asignar |

### Decisiones necesarias del titular

- Mercado y tipo de negocio objetivo; prioridad entre tienda, almacén, fabricación y servicios.
- Versiones instaladas, equipos, impresoras y lectores disponibles; política de soporte y actualización.
- Responsables de seguridad, recuperación y llaves; presupuesto para hardware y auditoría externa.
- Moneda funcional, fuentes financieras, reglas de cierres e intervención de especialista.
- Política de privacidad, telemetría y consentimiento; criterios de recuperación y horarios de soporte.

**Resultado de esta entrega:** comparación y plan, no implementación de A–F ni despliegue. Volver a consultar los enlaces y el estado del código antes de cada decisión: planes, productos y capacidades cambian.

### Registro de avance · continuidad y venta (A2 / A3)

- La cola conserva la versión más reciente si se producen cambios durante una solicitud de guardado y se pierde la respuesta, o si se confirma un envío anterior mientras hay cambios nuevos. Si el almacenamiento local falla, se informa de que no pudo conservarse la cola y se pide no cerrar la página.
- Un fallo de comunicación no demuestra si el servidor aplicó la solicitud: la interfaz advierte que se compruebe antes de repetir una venta. El mensaje inicial del POS distingue el registro en el equipo de la confirmación de sincronización.
- El POS valida permisos de creación, almacén y todas las líneas antes de modificar movimientos; un producto ausente/borrado, cantidad inválida o precio inválido no deja una venta parcial. Estas son comprobaciones del cliente y no sustituyen autorización/validación del servidor.
- Evidencia en esta rama: `tools/test_cola_concurrente.mjs`, `tools/test_customers_credits.mjs`, `tools/test_merge.mjs` y smoke Web. **No** se ha demostrado idempotencia completa de ventas entre dispositivos, respuesta perdida después de una escritura real, ni recuperación en producción. El paquete A permanece parcial; se requiere servidor aislado, dos clientes y navegador real.

### Próximas mejoras propuestas

1. Ensayar respuesta perdida **después** de que el servidor haya confirmado la escritura y comprobar fusión por ID, sin duplicar ventas.
2. Diseñar idempotencia de extremo a extremo con identificador de operación y política de reintentos; validar compatibilidad Web/Android y persistencia antes de implantarla.
3. Ofrecer detalle de cambios pendientes y resultado de sincronización por operación sin exponer datos de otras cuentas.
4. Ensayar cuotas agotadas, pestañas simultáneas y cierre inesperado en navegadores reales, con datos ficticios.
5. Añadir validación equivalente de carrito y autorización en el servidor bajo los contratos existentes y probar clientes antiguos.
6. Medir con usuarios cuándo interpretan una venta como completada y mejorar los estados según evidencia, sin registrar datos sensibles.
