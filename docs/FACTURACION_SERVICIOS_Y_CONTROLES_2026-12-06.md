# Facturación comercial de servicios y evaluación defensiva

**Fecha:** 6 de diciembre de 2026
**Alcance:** cambio en catálogo/trabajos de servicios de NovaGest, exportación PDF/XLSX y controles técnicos asociados.
**Estado jurídico:** jurisdicción fiscal del titular no confirmada. El documento implementado se etiqueta expresamente como **factura comercial, no fiscal**.

## Qué se implementó

- Crear una factura comercial vinculada a un trabajo existente y a su servicio/cliente, con referencia opaca `COM-AAAAMMDD-<12 hex>`, fecha, vencimiento, moneda, descripción, cantidad, precio, subtotal, descuento, base imponible informativa, tasa e importe de impuesto configurables, anticipo y saldo pendiente.
- Elegir una cuenta propia Transfermóvil desde el directorio cifrado. La lista que recibe el rol de inventario muestra alias/moneda y últimos cuatro dígitos únicamente; no revela ni copia el número completo. El servidor comprueba que la referencia seleccionada exista y sea una cuenta propia. La selección no inicia pagos ni acredita su recepción.
- Guardar una instantánea de factura dentro del trabajo; bloquear su sustitución/eliminación y la modificación del trabajo facturado en el servidor. El estado compartido conserva la facturación con sus trabajos y el control de versión evita que dos escrituras simultáneas sobrescriban silenciosamente la misma versión.
- Imprimir/guardar como PDF desde el diálogo de impresión del navegador y exportar `.xlsx`. Se escapan los textos en HTML y se escriben como texto neutralizado en la hoja. La exportación se genera localmente.
- Mejorar la legibilidad del botón «Nuevo servicio» con un icono más consistente, separado del texto accesible.
- Incorporar pruebas de desglose alterado, inmutabilidad, borrado, referencia bancaria no válida, rechazo de número bancario completo, rol de lectura enmascarada, XLSX y regresión visual/flujo.

### Límites del documento y del cálculo

El modelo comercial admite una línea de trabajo por factura en esta primera implementación; descuento, base y tasa se resumen a nivel de factura. Los porcentajes no son una recomendación tributaria. No hay firma electrónica fiscal, autoridad certificadora, transmisión estructurada, validación frente a autoridad tributaria, secuencia legal asignada por una autoridad, libro contable automático ni conciliación bancaria. El identificador aleatorio pretende reducir colisiones y no reemplaza una numeración exigida legalmente. El PDF es una representación imprimible, no un e-invoice estructurado. Revisar con asesoría local antes de emitir un comprobante con efecto tributario.

## Comparación con marcos internacionales

| Referencia | Práctica relevante | Aplicación/limitación en NovaGest |
|---|---|---|
| OASIS UBL 2.1 Invoice | Modelo electrónico con identificador, fecha, moneda, líneas, totales e impuestos. [Especificación Invoice](https://docs.oasis-open.org/ubl/os-UBL-2.1/xsd/maindoc/UBL-Invoice-2.1.xsd) | Este cambio toma como guía campos comerciales y relaciones de totales; no produce un XML UBL ni asegura conformidad UBL. |
| EN 16931 / Comisión Europea | Define semántica común y reglas para interoperabilidad de facturas electrónicas estructuradas; los perfiles y reglas locales pueden agregar condiciones. [Resumen de cumplimiento](https://ec.europa.eu/digital-building-blocks/sites/spaces/DIGITAL/pages/467108926/Compliance+with+eInvoicing+standard) · [eInvoicing](https://single-market-economy.ec.europa.eu/single-market/public-procurement/digital-procurement/einvoicing_en) | El export PDF/XLSX no es una factura electrónica estructurada, ni declara compatibilidad EN 16931. La jurisdicción y CIUS aplicable no están identificadas. |
| Peppol BIS Billing 3.0 | Define reglas de líneas, importes redondeados, base/impuesto, pagos previos y saldo; los importes deben reconciliarse con sus componentes. [Modelo y reglas](https://docs.peppol.eu/poacc/billing/3.0/bis/) · [Reglas UBL](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/) | El cliente y servidor vuelven a calcular importes y rechazan totales incoherentes. Las reglas implementadas son un subconjunto comercial y no una validación Peppol. |
| OWASP ASVS 5.0 | Catálogo verificable para requisitos y pruebas de seguridad de aplicaciones web/API. [OWASP ASVS](https://asvs.owasp.org/) | Se usan como referencia controles puntuales de validación, autorización y codificación. No se hizo evaluación de todos los requisitos ASVS ni se afirma nivel/certificación. |
| OWASP MASVS | Controles para almacenamiento, criptografía, autenticación, red, plataforma, código, resiliencia y privacidad móvil. [OWASP MASVS](https://mas.owasp.org/MASVS/) | La función vive en Web/API y no se hizo una evaluación MASVS del AAB/Android; tampoco cubre los riesgos del servidor por sí sola. |
| NIST CSF 2.0 / SSDF 1.1 | CSF organiza outcomes de gobernar, identificar, proteger, detectar, responder y recuperar; SSDF integra prácticas de desarrollo seguro al ciclo de vida. [CSF 2.0](https://nvlpubs.nist.gov/nistpubs/CSWP/NIST.CSWP.29.pdf) · [SSDF 1.1](https://csrc.nist.gov/pubs/sp/800/218/final) | Se propone un registro de amenazas y evidencia comprobable. Esta entrega no certifica implementación organizacional, despliegue ni ciclo de vida completo. |
| OWASP CSV Injection | Celdas no confiables pueden interpretarse como fórmulas en hojas de cálculo; la codificación CSV sola no es suficiente para todos los consumidores. [OWASP CSV Injection](https://owasp.org/www-community/attacks/CSV_Injection) | Para XLSX se mantiene contenido de usuario como texto neutralizado; faltan pruebas de apertura/guardado repetido en distintas versiones de Excel/LibreOffice y todo formato adicional debe probarse por separado. |

Estos mapeos son orientativos: no equivalen a cumplimiento, certificación ni auditoría independiente. Las facturas fiscales y el tratamiento tributario dependen de país, tipo de entidad, régimen, moneda y canal de emisión.

## Catálogo defensivo internacional de amenazas y daños

La lista identifica clases de daño (no instrucciones de ataque) y los controles/evidencias que deben existir. «Cubierto parcialmente» significa que hay un control acotado en este flujo, no que la amenaza desaparezca.

| Amenaza / daño potencial | Controles actuales o de esta función | Estado y evidencia que falta |
|---|---|---|
| Suplantación, robo de sesión o uso de cuentas compartidas | Sesión de aplicación, RBAC de servidor, bitácora; la emisión requiere permiso de edición de inventario | Parcial. Revisar MFA, recuperación de cuenta, expiración/revocación y análisis de sesión en todo el producto. |
| Acceso horizontal a datos de otra entidad/tenant | La aplicación valida cambio por secciones y roles | No hay un límite de tenant por factura/cliente demostrado en este cambio. Probar y diseñar autorización por recurso/tenant en backend antes de operar multi-tenant. |
| Alteración de precio, impuestos, anticipos o saldo | Recalcular subtotal/base/impuesto/total en cliente y servidor; el servidor rechaza discrepancias | Cubierto para este desglose. No reemplaza validación fiscal ni validación independiente de redondeo con autoridad/perfil local. |
| Reescritura de factura o borrado para ocultar el rastro | Factura inmutable desde su creación, vinculación al trabajo, auditoría y control de versión | Parcial. Persistencia está en el estado compartido; estudiar registro contable transaccional dedicado, retención y anulación/nota de crédito conforme a jurisdicción. |
| Duplicidad o carrera de numeración | Identificador aleatorio, unicidad en el estado, control optimista de versión y bloqueo de duplicados en servidor | No es correlativo fiscal ni una secuencia de numeración legal. Probar concurrencia de punta a punta en despliegue real. |
| Fraude o exposición de cuenta Transfermóvil | El selector opera sobre referencias propias; lista enmascarada, referencia de ID validada por servidor, número completo excluido del documento | Parcial. No procesa pagos. Revisar privilegios de lectura, auditoría de acceso y ciclo de vida de cuenta en el despliegue. |
| Inyección XSS / HTML en texto de factura | Escape HTML contextual para nombre, descripción, notas, cliente y servicio | Pruebas de flujo de humo; falta fuzzing y pruebas de navegador con CSP y entradas hostiles en cada vista/exportación. |
| Inyección de fórmulas al abrir Excel | Texto neutralizado al construir hoja XLSX; sin exportación CSV de facturas en esta función | Prueba de unidad/flujo; falta abrir, guardar y reabrir en aplicaciones/versiones objetivo y verificar propiedades del archivo. |
| Filtración por PDF, archivos exportados, impresión o caché | Los datos incluidos son una copia comercial; cuenta bancaria solo enmascarada; exportación local | Parcial. El usuario debe proteger archivos descargados; falta política de retención/borrado y prueba de metadatos/caché en cliente real. |
| Modificación por rol no autorizado | RBAC de servidor para `serviceJobs`; validaciones de estado e inmutabilidad; endpoint de cuentas de solo lectura ampliado a Almacenero y limitado a datos enmascarados | Prueba de autorización de rutas y reglas servidor; falta probar matriz completa en instalación, cliente móvil y datos segregados. |
| Denegación de servicio, abuso de cuota o agotamiento de almacenamiento | Validación estructural y límites globales existentes del estado | Sin nueva cuota por usuario/entidad ni límites específicos de emisión; medir carga, rate limiting, retención y crecimiento. |
| Ransomware, corrupción o borrado de copias | El producto mantiene mecanismos de copia existentes | No se ejecutó una restauración de esta versión ni un simulacro externo. Verificar RPO/RTO, copias aisladas y restauración en ambiente controlado. |
| Dependencias comprometidas, secretos expuestos o artefacto adulterado | Los controles previos de repo pueden existir independientemente | No se generó aquí SBOM, no se ejecutó un nuevo escaneo integral de secretos/dependencias ni se verificó el artefacto Android. |
| Manipulación de AAB/publicación/attestation | Ningún control nuevo en esta implementación | AAB, firma, procedencia, Play Integrity/App Attest y workflow de publicación no fueron construidos ni validados en entorno real. |
| Vulnerabilidades no detectadas en producción | Pruebas automatizadas de esta funcionalidad | No se contrató pentest independiente. Las pruebas automatizadas no sustituyen revisión humana externa. |
| Incumplimiento de privacidad, retención o derechos | Minimización de datos bancarios completos en esta función | No se cambió política de privacidad/retención ni se comprobó cumplimiento de ley local. Definir base legal, períodos y proceso de acceso/borrado. |
| Daño operacional por falla de identidad/integridad/disponibilidad | Roles y bitácora existentes, límites básicos, pruebas de servidor | Revisar continuidad, respuesta a incidentes, telemetría y alertas con responsable operativo. |

## Próximas mejoras, en orden sugerido

1. Confirmar país, tipo de entidad, régimen tributario y uso exacto (propuesta, comprobante comercial o factura fiscal) con asesoría competente; obtener reglas y numeración oficiales antes de habilitar emisión fiscal.
2. Añadir múltiples conceptos/líneas con impuestos por categoría, descuentos/cargos por línea/documento, notas de crédito y pagos parciales según reglas locales; validar con pruebas de redondeo y vectores aprobados.
3. Diseñar API transaccional de facturas con claves idempotentes, secuencia segura por entidad, permisos por recurso/tenant y registro de solo anexado; no confiar en estado de cliente para numeración.
4. Añadir pruebas E2E contra cuentas bancarias enmascaradas, XSS, fórmulas XLSX, control concurrente, permisos, exportación y lectura por roles.
5. Cerrar brechas de seguridad del producto mediante plan de evidencia: threat model por módulo, SBOM y escaneo de dependencias/secretos, cuotas y rate limiting, simulacro de restauración, privacidad/retención, hardening de identidad y verificación de release/attestation Android.
6. Contratar pentest independiente con alcance acordado y remediar hallazgos; conservar el informe y retest. No llamar a la revisión interna o pruebas de código «pentest externo».

## Evidencia de esta entrega

- `node tools/smoke_web.mjs`: 97 comprobaciones correctas.
- `python tools/test_roles_servidor.py`: incluye consistencia, inmutabilidad y protección de datos bancarios.
- `python tools/test_finanzas_ncif_niif.py`: autorización y enmascaramiento de cuentas.
- `python tools/test_guarda_estado.py`: 51/51 comprobaciones de guarda/API.
- Estas pruebas corrieron en el sandbox con datos temporales. No son evidencia de publicación ni de despliegue real, certificación, pentest independiente, restauración real o validación fiscal.
