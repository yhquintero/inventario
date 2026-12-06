# NovaGest · Seguridad local, experiencia y evolución financiera

**Fecha:** 4 de diciembre de 2026. **Ámbito:** repositorio, no instalación productiva.

## Resumen ejecutivo

Se prioriza una instalación en red local y un Keygen exclusivo del propietario. No existe una aplicación imposible de descompilar o vulnerar. El objetivo defendible es reducir exposición, proteger la autoridad de firma y limitar el impacto de un dispositivo comprometido. Este informe complementa `INFORME_SEGURIDAD_Y_MEJORA_CONTINUA.md`; no constituye auditoría independiente ni certificación.

## Cambios implementados en esta entrega

| Área | Cambio | Límite importante |
|---|---|---|
| Recuperación Web/API | Preguntas deshabilitadas por defecto; instrucciones de recuperación asistida; respuesta pública sin revelar pregunta ni cuenta | El proceso depende de verificar identidad fuera del sistema. No sustituye passkeys ni entrega códigos automáticamente |
| Compatibilidad | `ALLOW_LEGACY_QUESTION_RECOVERY=1` permite temporalmente la API antigua | No recomendado en producción; conserva el riesgo original. La interfaz Web nueva no ofrece preguntas |
| Mantenimiento | Acuse autenticado vinculado al contenido/horario exacto del aviso; rechaza avisos obsoletos; repetición idempotente | No prueba sincronización ni lectura humana; no bloquea automáticamente la reapertura |
| Bitácora | Administrador consulta últimas 50 acciones de mantenimiento y acuses del aviso actual | Datos alojados en la misma base; no es archivo externo inmutable. Acuses antiguos se purgan al registrar nuevos, con horizonte de 90 días |
| Keygen Android | R8, reducción de recursos y release no depurable; `FLAG_SECURE`; filtrado de toques cuando la ventana está cubierta | Mitigaciones, no protección absoluta contra root, instrumentación o cámaras externas |
| Bloqueo Keygen | Biometría fuerte coherente entre detección y diálogo; rebloqueo al pasar a segundo plano; eliminado botón de evasión si desaparece la biometría | Sigue siendo bloqueo de interfaz, no autenticación criptográfica por firma. Preferencias existentes se respetan; en instalaciones nuevas se activa si hay biometría fuerte |
| Generador de escritorio | Escucha en `127.0.0.1` por defecto; lanzador HTTPS local por defecto | Cualquier proxy externo debe revisarse. Exposición remota explícita sigue disponible y exige firewall/TLS/autenticación |
| Android inventario | Tarjetas adaptativas de 1/2/4 columnas; una columna con letra grande; etiqueta aclara valoración a precio de venta; tonos claros más oscuros | No se ha certificado accesibilidad ni probado en dispositivo real |
| Panel Windows | Paleta nocturna, botones planos por tipo de acción, jerarquía visual de servicios/diagnóstico y respeto de alto contraste | Mantiene arquitectura y geometría nativas. No es una reescritura responsive ni una inspección visual en Windows |

**Compatibilidad a revisar antes del despliegue:** clientes Android antiguos y cualquier flujo local independiente pueden seguir ofreciendo preguntas; la denegación nueva corresponde a la API del servidor. No declarar migrada toda recuperación local de Android. Asegurar al menos dos administradores operativos y códigos 2FA guardados de forma segura antes de actualizar. El restablecimiento administrativo de contraseña y el de 2FA son acciones distintas; no deben usarse sin comprobar identidad.

## Ingeniería inversa y licencias: riesgo real

La app principal ya tenía minificación; **Keygen no**, y se activa ahora. Ofuscar dificulta interpretar código pero no hace secreto un algoritmo. El repositorio y un APK pueden revelar el formato de licencia sin que eso deba permitir emitirla.

### Arquitectura objetivo

1. Clientes con **solo claves públicas** y validación estricta de firmas/expiración/producto/permisos.
2. Firma ECDSA P-256 (NG2) exclusivamente en el equipo privado del propietario.
3. Clave privada no exportable en hardware cuando sea viable, con autorización por operación; copia/recuperación diseñada antes de migrar.
4. Identificadores de clave y rotación planificada; procedimiento para compromiso y revocación compatible con uso offline.
5. Separación de firma de APK, firma de actualizaciones y firma de licencias: no reutilizar llaves.

**Estado real:** existe soporte NG2/ECDSA, pero la interfaz actual de Keygen todavía utiliza un secreto HMAC de 32 bytes. El cifrado con almacenamiento respaldado por KeyStore protege en reposo, no frente a extracción en un proceso comprometido. Esta entrega **no realiza la migración completa a firma hardware ni elimina el legado HMAC**. Es la siguiente intervención de mayor valor y necesita pruebas de compatibilidad de licencias ya emitidas. No distribuir el generador, su secreto o sus copias a clientes.

### Medidas operativas del propietario

- Dispositivo dedicado, actualizado, sin root, bloqueo de arranque y depuración USB desactivada.
- Activar biometría fuerte y comprobar el bloqueo tras enviar la app al fondo. No desactivar el bloqueo para resolver una incidencia de enrolamiento.
- Cifrado de disco, cuenta sin privilegios habituales y copias cifradas offline bajo control físico.
- Conservar los mapas R8 privados por versión para diagnosticar errores; no publicarlos con APK.
- No pegar secretos en tickets, capturas, logs ni chats. `FLAG_SECURE` también afecta capturas legítimas de soporte.
- Si desaparece la biometría, restaurarla por ajustes del sistema; no borrar datos sin copia y procedimiento de recuperación de llaves.

## Referencias internacionales y alcance

Se usan como marcos de trabajo, no como sellos de cumplimiento:

- [OWASP ASVS 5.0](https://github.com/OWASP/ASVS): requisitos verificables de aplicaciones; traducir cada requisito aplicable a evidencia y prueba concreta.
- [OWASP MASVS](https://github.com/OWASP/masvs): revisión móvil de almacenamiento, criptografía, autenticación, plataforma, red y resistencia. Obfuscación por sí sola no satisface el conjunto.
- [W3C WebAuthn](https://github.com/w3c/webauthn): base técnica para autenticación con credenciales de clave pública.

La auditoría independiente debe incluir APK **release** real, autenticación y recuperación, controles de servidor por rol, licencias NG/NG2, restauraciones, amenazas internas y pruebas sobre el despliegue LAN. Entregar hallazgos reproducibles, severidad justificada, responsable y nueva prueba tras corrección. No se asigna CVSS sin análisis ni se afirma cumplimiento ISO, normativo o legal.

## Pendientes prioritarios: estado y criterio de cierre

| Prioridad | Pendiente | Qué falta para cerrarlo |
|---|---|---|
| P0 | Proxy, firewall y certificados reales | Inspección autorizada desde otro equipo LAN; confirmar puertos, identidad TLS, redirecciones y que backend/Keygen no sean accesibles directamente |
| P0 | Autoridad criptográfica Keygen | Migración NG2 completa, inventario de licencias antiguas, claves hardware y recuperación/rotación probadas |
| P1 | Passkeys | Elegir nombre DNS estable en LAN, HTTPS confiable en cada dispositivo y RP ID; implementar ceremonia, desafío de un uso, comprobación de origen y recuperación |
| P1 | Auditoría independiente | Encargarla a una persona/equipo ajeno a esta implementación; no puede declararse realizada desde el repositorio |
| P1 | Recuperación integral | Retirar compatibilidad antigua tras migración; alinear clientes Android y documentar identificación presencial/doble control |
| P1 | Reapertura | Ya hay checklist y bitácora; falta guardar resultado de cada comprobación y motivo de excepción como evidencia estructurada |
| P2 | Accesibilidad y dispositivos | TalkBack, alto contraste, escala 150–200 %, rotación, tablet y prueba del bloqueo biométrico con interrupciones |

**Passkeys en LAN:** localhost puede servir para desarrollo en el propio equipo, pero no resuelve el acceso de otros dispositivos por IP cambiante. No se ha inventado un dominio ni relajado TLS para simular una solución. No están implementadas en esta entrega.

### Verificación de instalación (procedimiento, no ejecutado)

1. Registrar versiones y realizar copia; ensayar restauración en directorio aislado.
2. Inventariar puertos y procesos en el servidor; autorizar solo los necesarios para clientes LAN.
3. Desde un segundo equipo, verificar certificado, hostname y cadena confiable sin omitir errores TLS.
4. Confirmar que el Keygen privado no responda por la IP LAN; revisar también proxies que pudieran publicarlo.
5. Si hay proxy, aceptar cabeceras reenviadas solo de sus direcciones exactas, nunca de todas las redes.
6. Probar roles, cierre de sesiones, mantenimiento, acuses obsoletos, restauración y reapertura; guardar evidencias sin secretos.

## Modelo económico recomendado: FP&A + cuadro de mando integral

El proyecto ya contiene capacidades financieras y de presupuesto. Lo siguiente es una **especificación de evolución**, no un dashboard nuevo entregado ni contabilidad certificada.

### Panel de dirección

- **Liquidez:** caja disponible, vencimientos, previsión de caja de 13 semanas, mínimo de liquidez configurable.
- **Resultado:** ingresos netos, costo de ventas, margen bruto, gastos y resultado operativo. No confundir valor de venta del inventario con costo contable o efectivo.
- **Presupuesto:** real vs plan por período, diferencia absoluta y porcentual; si plan es cero, mostrar «no aplicable» y no dividir.
- **Capital de trabajo:** cuentas por cobrar/pagar, antigüedad, rotación y días de inventario. Indicadores solo cuando haya datos suficientes y períodos comparables.
- **Rentabilidad:** producto/almacén/canal, distinguiendo margen directo de resultado tras asignaciones.
- **Escenarios:** conservador/base/crecimiento con hipótesis explícitas de volumen, precio, costo, cobros y tipo de cambio; no presentarlos como pronósticos garantizados.

### Fórmulas y gobierno del dato

`Caja final semanal = caja inicial + cobros previstos − pagos previstos`.
`Margen bruto = ventas netas − costo de ventas`.
`Margen % = margen bruto / ventas netas × 100`, solo si el denominador no es cero.
`Desviación = real − presupuesto`; el color favorable depende de si se trata de ingreso o gasto.

Definir moneda funcional, tasa y fecha de conversión, método de costo y asignación de gastos con el responsable contable. Separar movimiento de inventario, venta devengada y cobro para no duplicar ingresos. Mostrar origen, fecha de actualización y datos faltantes; nunca rellenar ceros ficticios.

### Diseño profesional propuesto

Fondo azul noche, superficies elevadas discretas, cian para información, violeta para escenarios, verde para resultado favorable y ámbar/rojo para riesgo. Etiquetas e iconos acompañan al color. Comparación plan/real con líneas diferenciadas, tabla accesible junto a cada gráfico, exportación con moneda/período/filtros, y tarjetas legibles sin truncar importes críticos.

**Aceptación del módulo futuro:** conciliación contra cierres/asientos; devolución y anulación sin doble conteo; multi-moneda; presupuesto cero; períodos sin datos; restricciones por rol; modo móvil y teclado; escenarios aislados de los datos reales. No activar cifras simuladas en el panel operativo.

## Más mejoras recomendadas

1. Registro externo protegido de auditoría y alertas de cambios de administradores/llaves.
2. Inventario de dependencias (SBOM), análisis continuo y firma verificable de cada actualización.
3. Estado de sincronización por dispositivo con antigüedad y conflictos explícitos, no solo indicador verde.
4. Restauración periódica ensayada con objetivos medidos de pérdida de datos y recuperación.
5. Navegación Android por tareas, acciones de una mano y revisión de texto grande en todas las pantallas, no únicamente inicio.
6. Panel Windows con disposición adaptativa y secciones dedicadas a copias/certificados, conservando separación entre diagnóstico y acciones destructivas.

## Evidencia de esta entrega

Pruebas locales ejecutadas: seguridad/recovery/proxy/acuses; operaciones; generador **17/17**; smoke Web **93/93**; permisos **1307/1307**; Divisa; contratos de despliegue privado; sintaxis JavaScript y revisión de espacios del diff. Los contratos por inspección de código no equivalen a pruebas Android/Windows reales.

El CI de `755dfc8` terminó correctamente. Los cambios posteriores de este informe requieren una nueva ejecución; se añadió compilación **release de Keygen** a CI. Este entorno no dispone de Java ni PowerShell; no se afirma compilación local Android ni validación visual Windows. No se desplegó ni modificó la instalación del usuario.
