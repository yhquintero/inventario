# NovaGest: investigación técnica y plan de excelencia

**Fecha:** 4 de diciembre de 2026 · **Tipo:** revisión de código y documentación, con contraste de fuentes primarias.  
**Objetivo:** convertir calidad, seguridad y facilidad de aprendizaje en resultados medibles. «Top 1» es una aspiración, no una clasificación demostrada ni una certificación.

## 1. Resumen ejecutivo

NovaGest tiene una base diferenciadora: operación local, Web instalable, Android, inventario multialmacén y contabilidad dual. La siguiente inversión debe priorizar **confianza operativa y éxito del usuario**, no añadir efectos visuales antes de asegurar los recorridos críticos.

Esta revisión identifica tres correcciones inmediatas: imponer realmente la política ECC en HTTPS directo, eliminar afirmaciones desactualizadas en la portada e incorporar ayuda editorial por permisos. Se implementan en esta entrega junto con pruebas. La migración completa de licencias, la renovación monitorizada y un asistente conversacional generativo son proyectos separados que requieren aceptación de diseño y pruebas adicionales.

### Alcance y límites

Se inspeccionaron `server/tls_ecc.py`, integración TLS del servidor y License Studio, `deploy/Caddyfile`, emisión/verificación de licencias del servidor, rutas/permisos Web, tour existente, caché offline, README y portada Pages. No se ha realizado pentest, inspección de un dominio público desplegado, prueba en dispositivos físicos, estudio de mercado con usuarios ni revisión exhaustiva de todo Android/Keygen. No se atribuye cumplimiento legal o certificación NCIF/NIIF por tener informes con esos nombres.

## 2. Hallazgos trazables

| Prioridad | Evidencia en el código revisado | Riesgo / oportunidad | Resultado de esta entrega |
|---|---|---|---|
| P0 | `tls_ecc.py` permitía suites RSA y cargaba cualquier certificado aceptado por OpenSSL | La promesa de certificado EC no se imponía | Validación de clave EC P-256/P-384, fechas y suites; pruebas negativas |
| P0 | La selección de suites capturaba y silenciaba `ssl.SSLError` | Arranque sin la política pretendida | Fallo explícito, sin degradación silenciosa |
| P1 | `deploy/Caddyfile` incluía `ocsp_stapling on` en `tls` | Configuración incompatible con el parser actual consultado | Retirado; validación en el despliegue aún necesaria |
| P1 | `create_license_token` usa HMAC por defecto salvo `LICENSE_USE_ECC=1` | Disponibilidad de NG2 no implica migración completa | Documentado; no se alteran licencias existentes |
| P1 | `get_license_ecc_keys` llama a `ensure_ecc_signing_keypair` | Hay que revisar provisión de la raíz de confianza y separación emisor/verificador | Propuesta de migración específica, no resuelta por TLS |
| P1 | `ux.js` ya tiene tour y paleta; faltaba ayuda editorial buscable por tarea | Usuarios con dudas deben conocer previamente la navegación | Tutor con seis guías, permisos reutilizados y voz opcional |
| P2 | README afirmaba HMAC como único modelo, CI siempre verde y referencias a importadores antiguos | Presentación inconsistente | Resumen corregido, enlaces a política y plan |
| P2 | Pie del README mostraba «Volver arriba ↑» | Petición visual del propietario | Flecha ↑ con etiqueta accesible |
| P2 | Portada no reflejaba capacidades recientes | Material comercial desactualizado | Nuevo mapa vectorial compartido por README y Pages |

## 3. Arquitectura recomendada de seguridad

### 3.1 Tres capas que no deben confundirse

1. **Transporte:** certificado EC + TLS + validación de identidad + renovación.
2. **Identidad y autorización:** sesiones, MFA, permisos comprobados en servidor, registros y revocación.
3. **Confianza del producto:** licencias firmadas, distribución autenticada de la pública, actualizaciones verificables y claves de emisión aisladas.

La nueva política cubre parte de la primera capa. Un candado HTTPS no prueba que el negocio sea legítimo ni impide a un usuario autorizado realizar una acción errónea.

### 3.2 Migración NG2 propuesta (pendiente)

- Inventariar emisores: servidor, CLI, License Studio y Keygen Android. Identificar formatos emitidos y verificados por cada cliente.
- Aprovisionar una pública de confianza autenticada por canal de distribución, con identificador `kid`. No aceptar una pública enviada junto a una licencia como prueba de su autenticidad.
- Prohibir generación automática de clave de emisión en nodos configurados como solo verificadores. Si falta la pública, fallar de forma explícita.
- Mantener privadas solo en emisor autorizado; valorar HSM/KMS o dispositivo dedicado. Un secreto incrustado en un APK no es una custodia adecuada.
- Rotación con solapamiento, período de transición HMAC explícito y fecha de retirada acordada; no invalidar licencias vigentes sin plan.
- Matriz de interoperabilidad Web/servidor/Android/Keygen: misma firma, expiración, reloj, cliente/equipo, manipulación, revocación y nueva clave.

### 3.3 Evolución criptográfica

Mantener TLS 1.3 preferido y TLS 1.2 AEAD mientras haya clientes que lo requieran. No imponer algoritmos nuevos sin probar el parque real. Evaluar grupos híbridos poscuánticos cuando runtime, proxy y clientes los soporten; **ECDSA por sí sola no es poscuántica**. Separar esa evaluación de la exigencia actual de clave pública EC en certificados.

Consultar [la política HTTPS y su checklist](HTTPS_ECC.md). La terminación TLS de GitHub/Pages está fuera del control de este repositorio.

## 4. Tutor Web: implementación y evolución

### Versión incluida

- Botón desplegable «Tutor · Ayuda por rol» después de acceder a la aplicación.
- Seis recorridos editoriales: venta, existencias, cuadre, finanzas, copias y usuarios.
- Filtrado con `can()` y los mismos permisos de las rutas, no una matriz de roles paralela.
- Búsqueda de palabras normalizada para acentos; sin resultado inventado cuando no hay coincidencias.
- Lista visible de pasos y botón que abre la sección. **No** pulsa Guardar, Cobrar, Eliminar o Restaurar.
- Lectura mediante Web Speech API, únicamente tras pulsar Escuchar y con una voz marcada local en español. Sin micrófono, sin API de IA, sin envío de preguntas a servidores y sin almacenamiento de consultas.
- Texto alternativo siempre disponible. Si el dispositivo no ofrece voz local o falla la reproducción, se explica en pantalla.
- Detener voz, cierre con Escape y cancelación al cambiar de contexto/salir. Contenido agregado con `textContent`, no HTML de la consulta.
- Módulo en precaché PWA; las voces son una capacidad del navegador/sistema, no un recurso garantizado por el caché de NovaGest.

**Límite explícito:** es un tutor determinista, no un chatbot generativo ni una demostración que resalte cada campo. El filtro de interfaz no es una barrera de seguridad: las API deben seguir autorizando todas las operaciones.

### Segunda etapa propuesta

Recorridos con resaltado de elementos estables (`data-help-id`), avance manual, pausa, progreso por usuario y versión del contenido. Medir finalización sin registrar información comercial. Validar con teclado, lector de pantalla, móvil y usuarios de baja experiencia digital. Evitar mover el foco inesperadamente o bloquear una venta urgente.

### Tercera etapa opcional: preguntas libres con IA

Solo tras validar necesidad: recuperación desde manuales versionados, referencias a la sección fuente, autorización en backend antes de recuperar documentos, aislamiento por negocio, límites de solicitudes y presupuesto. Retención desactivada por defecto y consentimiento si se usa proveedor externo. Defensa contra instrucciones maliciosas incrustadas en documentos. Escalamiento humano cuando falte evidencia. Cero herramientas de escritura en la primera versión; cualquier acción futura requiere confirmación, idempotencia y auditoría.

No debe dar asesoría fiscal definitiva, pedir contraseñas, leer claves privadas o presentar información financiera de otros roles.

## 5. Hoja de ruta priorizada

Estimaciones orientativas para un equipo pequeño, no compromisos de entrega. Medir línea base antes de afirmar mejoras.

| Fase | Mejora | Impacto / esfuerzo | Criterio de aceptación propuesto |
|---|---|---|---|
| 0–2 semanas | Renovación y observabilidad HTTPS | Alto / medio | Alertas 30/14/7 días; ensayo de renovación y rollback; sin certificados vencidos |
| 0–2 semanas | Pruebas E2E por los ocho roles | Alto / medio | Venta, cierre, consulta y acceso denegado comprobados también contra API |
| 0–2 semanas | Tutor en dispositivos reales | Alto / medio | Tareas sin ayuda en ≥90% de sesiones de prueba; cero audio automático |
| 2–4 semanas | Emisión NG2 unificada y raíz de confianza | Crítico / alto | Verificadores sin privada; matriz de interoperabilidad y rotación aprobada |
| 2–4 semanas | Recuperación de copias | Crítico / medio | Restauración ensayada; RPO/RTO acordados y medidos; claves recuperables |
| 2–4 semanas | Sincronización y conflictos | Alto / alto | Ninguna venta duplicada ante reintentos; conflictos visibles y recuperables |
| 4–8 semanas | Accesibilidad y rendimiento | Alto / medio | WCAG 2.2 AA evaluada manualmente; LCP p75 ≤2.5 s, INP ≤200 ms, CLS ≤0.1 como objetivos |
| 4–8 semanas | Diseño coherente Web/Android/Keygen | Medio / medio | Tokens compartidos, estados vacíos/error/carga y capturas reproducibles por versión |
| 4–8 semanas | Trazabilidad de versiones y suministro | Alto / medio | SBOM, análisis de dependencias, artefactos firmados y rollback documentado |
| Tras piloto | Asistente contextual avanzado | Variable / alto | Respuestas sustentadas, aislamiento probado y costo/privacidad aceptados |

## 6. Cómo demostrar excelencia, no solo afirmarla

Panel mensual propuesto: éxito por tarea/rol, tiempo hasta primera venta correcta, errores por 100 operaciones, tickets de ayuda, fallos de sincronización, restauraciones ensayadas, caducidad TLS, crash-free sessions Android y accesibilidad. No hay mediciones de campo en esta revisión; no se presentan objetivos como resultados.

Piloto recomendado: al menos un usuario representativo de cada rol; realizar venta, ajuste permitido, cuadre y recuperación en entorno de ensayo con datos ficticios. Registrar obstáculos y tiempos con consentimiento. Comparar antes/después con las mismas tareas y condiciones, no con una impresión estética.

## 7. Presentación e imágenes

El nuevo `assets/novagest-evolution.svg` es un **mapa editorial**, no una captura fabricada ni una insignia de certificación. Se usa en README y Pages. Las capturas antiguas no se retocan para aparentar funciones inexistentes. Próximo paso: capturas reales automatizadas del cockpit y del tutor con cuentas de prueba por rol, escritorio/móvil y datos ficticios; revisar privacidad antes de publicar. Los manuales traducidos y todas las capturas históricas aún requieren una campaña de actualización coordinada.

GitHub sanea el HTML del README: la flecha es un enlace al encabezado, no un botón flotante programable. Pages y la aplicación sí pueden tener comportamiento de scroll propio; ya disponían de flecha.

## 8. Fuentes y método

Consultadas el 2026-12-04; contrastar con la versión fijada en cada despliegue:

- [OWASP ASVS](https://github.com/OWASP/ASVS), estructura de requisitos de verificación y directorio 5.0: referencia para organizar evidencia, no certificación automática.
- [Web Speech API](https://github.com/WebAudio/web-speech-api): API de voz y aspectos de privacidad. La implementación usa detección de capacidades; el soporte depende del navegador.
- [Caddy: políticas TLS](https://github.com/caddyserver/caddy/blob/master/modules/caddytls/connpolicy.go) y [parser HTTP Caddyfile](https://github.com/caddyserver/caddy/blob/master/caddyconfig/httpcaddyfile/builtins.go): distinguir configuración soportada de promesas documentales.
- Evidencia local: archivos y funciones citados en la tabla; pruebas `tools/test_tls_ecc.py`, `tools/test_coach.mjs`, `tools/test_permisos.mjs` y `tools/test_sw_precache.mjs`.

Este informe no es una comparativa comercial exhaustiva: no se han medido productos competidores ni existe evidencia para declarar liderazgo de mercado.

## 9. Resultado de verificación local de esta entrega

- `python tools/test_tls_ecc.py`: correcto; handshake y firmas, más rechazos RSA, P-521 y fechas inválidas.
- `node tools/test_coach.mjs`: correcto; permisos, búsqueda, DOM seguro, navegación, ausencia de voz, rechazo de voces remotas, voz local y limpieza de sesión.
- `node tools/test_permisos.mjs`: **1292/1292** comprobaciones correctas.
- `node tools/test_sw_precache.mjs`: **45** recursos del shell y **34** imports estáticos coherentes.
- `node tools/test_accesibilidad.mjs`: **9** comprobaciones estáticas correctas; no reemplazan evaluación manual WCAG.
- Sintaxis JS, compilación del módulo Python y `git diff --check`: correctos.

No se ejecutaron en esta entrega la suite Android, el panel Windows, una validación binaria de Caddy ni un piloto de voz en navegadores/dispositivos reales. El nuevo test del tutor queda añadido al workflow de CI; no se afirma que se haya ejecutado en GitHub para estos cambios.
