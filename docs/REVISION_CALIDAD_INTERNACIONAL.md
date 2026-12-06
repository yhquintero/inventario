# NovaGest · Revisión de seguridad y calidad internacional

Fecha de revisión: 4 de diciembre de 2026. Alcance: código y pruebas aisladas, no instalación del usuario. Objetivo: mejorar calidad medible, no afirmar liderazgo mundial ni seguridad absoluta.

## Entrega

- Centro de diagnóstico con tres tarjetas: instalación, licencia y operaciones; jerarquía tipográfica, azul noche/cian, diseño móvil, texto además de color, foco visible y alto contraste.
- Identificación conjunta de revisión del diagnóstico Web (v84), versión/API del servidor y huella abreviada de código. Son identificadores distintos, no números que deban coincidir. La capacidad declarada indica compatibilidad, no garantiza que todos los archivos Web y servidor pertenezcan a una única distribución.
- Prueba con Chromium y servidor HTTP real ligado a loopback, base temporal y credenciales ficticias: licencia ausente, clave inválida, activación válida, mantenimiento conservado, desafío 2FA, cookie de sesión, checklist, reapertura y evidencia auditada. Se ejecutan peticiones desde el navegador; no se afirma recorrido completo por clics de todos los formularios. La pantalla de diagnóstico sí se renderiza, se captura a 390/1440 px y se comprueba ausencia de desbordamiento horizontal.
- Se incorporó esa prueba a CI. No se usa ninguna clave o base productiva.
- Corrección de seguridad: el estado público de licencia devolvía `formattedKey`, un token reutilizable de activación. Se elimina ese campo del endpoint público y se añade regresión para impedir su divulgación. No hay evidencia de explotación. El cambio no rota licencias existentes; si se sospecha copia previa, evaluar rotación controlada.

## Verificación posterior a actualización

El actualizador gestionado ya verifica huella del código esperado, instancia viva y ausencia de reinicio pendiente; se volvieron a ejecutar sus pruebas de instalación firmada y rollback. El diagnóstico local compara la huella de esta carpeta con la del proceso que responde. Esto identifica discrepancias de código, pero no demuestra por sí solo el PID o ruta física de una copia idéntica. La inspección de propiedad del proceso pertenece al Panel local; no se publican rutas del disco ni detalles del proceso por un endpoint anónimo. Falta comprobarlo sobre el Windows del usuario.

## Comparación con referentes internacionales

Comparación cualitativa de documentación oficial, no ranking ni prueba comparativa de productos completos:

| Referente | Criterio observado | Aplicación en NovaGest | Pendiente |
|---|---|---|---|
| [IBM Carbon: accesibilidad](https://www.carbondesignsystem.com/building-blocks/foundations/accessibility/overview) | Interfaces perceptibles, operables y comprensibles; texto alternativo al color y atención a teclado/lectores | Estados escritos, foco visible, alto contraste, tarjetas adaptativas | Ensayo con lectores de pantalla y usuarios reales; auditoría WCAG |
| [Atlassian Design: fundamentos](https://atlassian.design/foundations) | Tokens, espaciado, tipografía, contenido, cuadrícula y elevación coherentes | Variables visuales, tarjetas con jerarquía, mensaje conciso y detalles técnicos desplegables | Unificar tokens entre Web, Android y Windows sin perder convenciones nativas |

Se adoptan principios, no logos ni una copia de interfaces. Un aspecto llamativo debe facilitar tareas y errores comprensibles; no sustituye validación, accesibilidad ni rendimiento.

## Evidencia de seguridad y regresión

- Seguridad de autenticación, recuperación, sesiones, límites e identidad del proxy: pruebas locales aprobadas.
- Frontera administrativa: JEFE no puede promoverse ni apropiarse de Administrador; cambios inválidos inertes; reinicio de 2FA revoca sesiones.
- Operaciones: bloqueo por mantenimiento, renovación y protección del token público aprobados.
- Permisos: 1307/1307. Smoke Web: 93/93.
- Actualizador: firma, archivos inseguros, activación fallida y rollback verificado aprobados.
- Dependencias Python de `requirements.txt`: pip-audit sin vulnerabilidades conocidas. npm de herramientas con `--omit=optional`: 0 vulnerabilidades reportadas. Resultado puntual limitado a dependencias revisadas; no demuestra ausencia de vulnerabilidades desconocidas ni cubre todas las dependencias Android.
- Prueba real navegador/servidor y disposición de diagnóstico en móvil/escritorio aprobadas.

No se ha realizado pentest independiente, inspección TLS/firewall del usuario ni análisis dinámico completo de APK release. No se declara certificación ASVS/MASVS/WCAG o cumplimiento normativo.

## Riesgos aún importantes

1. Migración completa de HMAC a NG2 y custodia no exportable de llaves de firma en Keygen.
2. Passkeys condicionadas al nombre HTTPS estable y confiable en LAN.
3. Recuperación local Android y eliminación final del legado de preguntas; verificar compatibilidad antes de retirarlo.
4. Las comprobaciones incompletas de reapertura se auditan pero permiten decisión administrativa; falta una política de excepción de mayor rigor si el negocio lo exige.
5. Desafíos de autenticación en memoria: despliegue de un proceso o almacenamiento compartido con consumo atómico antes de escalar.
6. El estado de licencia público todavía incluye metadatos comerciales para la pantalla de activación; revisar minimización adicional sin romper el flujo.

## Próximas mejoras profesionales, por prioridad

- P0: validar actualización/acceso en el equipo real; comparar instancia, revisar certificado y ensayar copia/restauración.
- P1: test por clics de los formularios completos, fallo de red, código 2FA incorrecto, sesión expirada y vuelta atrás; no solo peticiones del navegador.
- P1: gestionar licencias con separación estricta entre verificar y firmar, rotación y recuperación de llaves probadas.
- P1: informes de auditoría externos protegidos y exportación de incidentes con datos mínimos.
- P2: sistema de diseño común documentado: tokens semánticos, estados vacíos/error/carga, movimiento reducido y tablas accesibles.
- P2: medir rendimiento con datos de prueba grandes: latencia p95, respuesta a filtros y tiempo hasta interacción; fijar presupuestos antes de declarar mejoras.
- P2: módulo FP&A con conciliación, moneda/tasa explícita y escenarios separados de datos reales, no cifras decorativas.

Criterio de entrega futura: problema reproducible, solución revisable, pruebas de regresión, contraste/permisos, medición antes/después y límites documentados. Esa disciplina es más útil que prometer «Top 1».
