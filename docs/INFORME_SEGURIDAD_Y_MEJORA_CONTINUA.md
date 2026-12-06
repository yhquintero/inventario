# NovaGest · Informe de revisión de seguridad y mejora continua

## 1. Resumen ejecutivo

Se revisaron los cambios de acceso, autenticación, mantenimiento, recuperación y confianza en proxies, junto con controles existentes de permisos, cookies y copias. Se encontraron **defectos confirmados en el código** y se añadieron correcciones y regresiones reproducibles. No se ha observado ni investigado un incidente en producción: no se accedió al equipo, red, base de datos ni registros reales del usuario.

**Conclusión:** la revisión mejora controles concretos, pero no demuestra ausencia de vulnerabilidades ni constituye una auditoría independiente, certificación o prueba de penetración integral. «Completa» en este documento significa que se describe el alcance, método, hallazgos, evidencia, exclusiones y trabajo pendiente; no que se haya verificado toda posible conducta del producto.

### Resultado funcional

- Ojo integrado dentro del campo Contraseña, con teclado, etiqueta accesible y estado pulsado. La contraseña vuelve a estar oculta al reconstruir el formulario.
- «Comprobar disponibilidad» muestra progreso, resultado con hora, mantenimiento todavía activo, reapertura confirmada o error de conexión. No interpreta un fallo como autorización para entrar. Se comparte la consulta en curso y se deshabilita el botón mientras espera.
- Horarios estimados y aviso público persistentes, administrados desde Centro de operaciones. Los equipos conectados los consultan aproximadamente cada 15 segundos. Se muestra la zona horaria local.
- La programación es **informativa**: no activa ni finaliza automáticamente mantenimiento. Si vence la estimación durante mantenimiento, se indica que está superada; no se inventa un nuevo plazo.
- Antes de confirmar reapertura se consulta servidor, copia reciente, ensayo de copia y sesiones pendientes/desconocidas. Los avisos no desaparecen ni se presentan como una garantía; el Administrador decide expresamente si continúa.
- Seguridad personal: sesiones existentes, cierre de otras sesiones, número de códigos de recuperación restantes y últimos 20 eventos propios. No se devuelven códigos, hashes, secretos TOTP ni eventos de otras cuentas.
- **Passkeys/WebAuthn:** estudio de diseño y criterios de aceptación incluidos en la sección 7; todavía no implementadas ni habilitadas. No se ha añadido un botón que simule autenticación WebAuthn.

## 2. Alcance y metodología

### Revisado y probado localmente

1. Lectura de rutas y controles de `server/novagest_server.py`: autenticación, desafíos, TOTP, recuperación, sesiones, autorización administrativa, estado de mantenimiento y cabeceras de proxy.
2. Lectura y pruebas Chromium de los flujos afectados en `web/js/app.js`, más manejo de estado y precaché.
3. Reproducción con cuentas ficticias y SQLite temporal; sin usar datos operativos.
4. Pruebas de regresión de operaciones, permisos entre Web/servidor/Android/documentación, límites administrativos, cookies, seguridad, copias y restauración.
5. Auditoría de dependencias Python declaradas y árbol npm de herramientas; escáner SAST local de patrones.
6. Revisión de diseño de passkeys, riesgos residuales y requisitos de despliegue.

### Fuera del alcance comprobado

- No se hizo pentest externo, escaneo de la IP pública, ensayo de ingeniería social ni explotación sobre producción.
- No se inspeccionaron permisos NTFS/Linux reales, certificados instalados, configuración efectiva del proxy, firewall, routers, copias remotas o custodia real de claves.
- No se compiló ni auditó exhaustivamente Android en esta revisión; comparar permisos no equivale a auditar toda su aplicación y dependencias.
- No se realizaron pruebas humanas con lector de pantalla, hardware de passkeys, pruebas completas de concurrencia financiera ni carga de producción.
- No se garantiza la migración de instalaciones que ejecuten archivos anteriores sin actualizar servidor y Web juntos.

## 3. Hallazgos confirmados y correcciones

Las severidades son **cualitativas**, basadas en impacto y precondiciones. No son CVSS calculados ni CVE asignadas. No hay evidencia de explotación real.

| ID | Severidad orientativa | Hallazgo previo | Corrección y evidencia |
|---|---|---|---|
| SEC-01 | Alta | Una sesión autenticada podía llamar a `2fa/setup` y `2fa/enable` para reemplazar un autenticador ya activo. La interfaz lo ocultaba, pero la API no lo impedía. | Ambas rutas rechazan reemplazar 2FA activo. Configurar uno nuevo requiere contraseña actual. La desactivación exige contraseña y código vigente con límite de intentos. Se revocan otras sesiones al cambiar 2FA. Regresión `test_security_review.py`. |
| SEC-02 | Alta, condicionada | La recuperación de contraseña validaba TOTP, pero no actualizaba `totp_last` después del éxito. Con la respuesta de recuperación y un código válido capturado, era posible reutilizarlo durante su ventana de validez. | Se consume el paso TOTP al completar el cambio; se invalidan desafíos de login y se cierran sesiones. La prueba ejecuta una recuperación y rechaza la segunda con el mismo código. |
| SEC-03 | Media | Con una respuesta de recuperación correcta, los códigos TOTP incorrectos no incrementaban el contador específico de recuperación. Existía limitación HTTP general, pero no el bloqueo esperado de este flujo. | Los fallos TOTP ahora comparten el contador de recuperación: cinco fallos bloquean diez minutos. Prueba de cinco rechazos y respuesta 429 posterior. Sigue existiendo el límite HTTP general. |
| SEC-04 | Alta si se desplegaba de forma insegura | `TRUST_PROXY=1` confiaba en las cabeceras reenviadas sin verificar el origen de la conexión. Si el backend era accesible directamente, podían falsearse IP y percepción de HTTPS, afectando límites y registros. Por defecto `TRUST_PROXY` era y sigue siendo 0. | Nueva lista `TRUSTED_PROXY_CIDRS`, limitada por defecto a loopback. Solo proxies autorizados pueden declarar HTTPS. La cadena X-Forwarded-For se recorre de derecha a izquierda descartando proxies de confianza; cabeceras inválidas vuelven al origen real. Pruebas de origen directo, proxy autorizado, prefijo falso y formato inválido. |
| SEC-05 | Media, condicionada | Un desafío de login pendiente podía sobrevivir a desactivar y volver a activar una cuenta si el resto de sus atributos quedaba igual. Estaba bloqueado mientras la cuenta estuviera inactiva, pero la intervención administrativa no cancelaba el desafío. | Los cambios administrativos sensibles eliminan sus desafíos y su configuración 2FA pendiente en memoria. Prueba de desactivación/reactivación sin resucitar el desafío. |
| SEC-06 | Media | El secreto TOTP pendiente de alta no tenía caducidad ni vinculación a la sesión que inició el proceso, y la confirmación no tenía un presupuesto propio de intentos. Requería una sesión de esa cuenta; no era acceso anónimo directo. | Alta limitada a diez minutos, a la sesión original y al estado de cuenta/contraseña verificado. Cinco intentos invalidan el alta. Un reinicio exige generar un QR nuevo. Pruebas de caducidad, otra sesión y agotamiento. |

### Notas de operación de los controles

- Cambiar la contraseña, rol o 2FA invalida el desafío por su huella de cuenta; la invalidación administrativa explícita cubre también ciclos de desactivación/reactivación.
- El alta 2FA usa memoria del proceso además del secreto pendiente en SQLite. No es un sistema distribuido: reiniciar o cambiar de proceso obliga a repetir la configuración.
- No se muestra ni registra el valor de contraseñas o códigos en el informe. Las pruebas usan credenciales desechables ficticias.
- Los bloqueos por intentos reducen adivinación, pero pueden producir denegación de servicio dirigida; deben complementarse con observación y límites de infraestructura.

## 4. Defectos funcionales y de seguridad de uso

### UX-01 · Comprobar disponibilidad sin respuesta visible

**Causa:** `refreshMaintenance()` solo renderizaba si cambiaba el estado y capturaba los errores sin informar. Un mantenimiento que continuaba activo era indistinguible de un botón que no funcionaba.

**Corrección:** estado visible con `role=status`, mensaje de consulta, resultado fechado, error explícito, espera de hasta diez segundos y botón deshabilitado durante la consulta. Si falla la red, conserva el último estado; no habilita acceso por asumir que el servidor está disponible.

**Prueba:** Chromium comprueba mantenimiento sin cambios, respuesta 503, conservación de la pantalla bloqueada, recuperación del botón y transición a la aplicación cuando el servidor confirma el fin. El botón no finaliza el mantenimiento: solo consulta.

### UX-02 · Contraseña con botón de texto separado

El control ahora es un ojo SVG dentro del campo, con `aria-label`, `aria-controls`, `aria-pressed`, foco visible y título que cambian entre mostrar y ocultar. No se introdujo una imagen remota ni una dependencia para este icono.

### UX-03 · Publicación de avisos

Los avisos son datos públicos deliberados. El formulario lo advierte; solo Administrador puede publicarlos o retirarlos. Fechas y longitud se validan en el servidor. El mensaje se escapa antes de pintar HTML. Chromium comprueba que un aviso con texto similar a una etiqueta HTML se presenta como texto y no crea un elemento ejecutable.

## 5. Evidencia de validación

| Comprobación | Resultado local | Interpretación correcta |
|---|---|---|
| `tools/test_security_review.py` | Aprobada | Reproduce y bloquea los casos descritos; incluye privacidad de eventos, RBAC de avisos y límites de proxies. |
| `tools/test_login_challenge.py` | Aprobada | Caducidad, uso único, IP/cuenta, contraseña cambiada, recuperación y bloqueo. |
| `tools/test_operations.py` | Aprobada | Mantenimiento, autorización, telemetría y ensayo de restauración aislado. |
| `make test-web PYTHON=.venv/bin/python` | Aprobado | Cálculos, merge, API/cookies, precaché y umbrales de cobertura de los módulos seleccionados. No es cobertura total de la aplicación. |
| `make test-python PYTHON=.venv/bin/python` | Aprobado | Incluye TLS, finanzas, permisos del servidor, salud y cookie HttpOnly de Web. |
| `make test-backup PYTHON=.venv/bin/python` | Aprobado | Restauración y copias financieras/externas en fixtures locales. |
| `tools/test_visual_matrix.mjs` | Aprobada | 80 vistas por rol/tema/tamaño, flujos de acceso, ojo, 2FA y comprobación de disponibilidad. No cubre todas las pantallas posibles. |
| `tools/smoke_web.mjs` | 93/93 | Regresiones Web existentes. |
| `tools/test_permisos.mjs` | 1307/1307 | Coherencia declarada entre capas; no equivale a demostrar cada ruta en producción. |
| `tools/test_sw_precache.mjs` | Aprobada | Coherencia de módulos para el precaché. |
| `pip-audit -r requirements.txt` | Sin vulnerabilidades conocidas encontradas | Resultado de las versiones resueltas al ejecutar; no garantía futura ni análisis del código propio. |
| `npm --prefix tools audit --audit-level=high` | 0 vulnerabilidades reportadas | Alcance: árbol npm de herramientas, no todo Android ni el sistema operativo. |
| Escáner local `escanear_seguridad.py --sin-deps` | 0 hallazgos finales | Es un escáner de patrones, no análisis de flujo de datos. No detectó por sí solo los errores lógicos anteriores. |

El escáner señaló una interpolación de la pantalla de mantenimiento durante el desarrollo. Se revisó manualmente: el componente devuelve controles estáticos y aviso/estado escapados. Se separó el renderizado en un componente y se añadió prueba de texto HTML malicioso. La advertencia no se presentó como XSS explotable confirmado ni se debilitó el escáner para ocultarla.

Las pruebas remotas del PR tienen un ciclo separado. Consulte su estado actual antes de fusionar; este documento no afirma que un CI aún en curso esté aprobado.

## 6. Riesgos residuales y acciones prioritarias

### R-01 · Recuperación mediante pregunta de seguridad — prioridad alta

La ruta sigue existiendo por compatibilidad. Las respuestas pueden ser adivinables y una pregunta personalizada puede revelar que existe una cuenta. Las nuevas limitaciones y consumo TOTP no convierten las preguntas en un factor fuerte.

**Mejora:** migrar a recuperación no enumerable y de un solo uso, con canal previamente verificado o proceso administrativo documentado. Para Administradores, recuperación con otro Administrador y auditoría; no introducir un bypass universal ni enviar secretos por canales improvisados. Definir recuperación antes de retirar el mecanismo actual para evitar bloqueos irreversibles.

### R-02 · Confianza en proxies y TLS reales — prioridad alta

El límite CIDR solo ayuda si la configuración es correcta. Un rango demasiado amplio o un proxy que no sanea sus cabeceras puede seguir siendo inseguro.

**Acción inmediata:** backend accesible solo desde el proxy; `TRUST_PROXY=1` únicamente si existe uno; `TRUSTED_PROXY_CIDRS` con sus IP/subredes exactas. Probar HTTPS, IP real y rechazo de accesos directos desde otra máquina. No usar `0.0.0.0/0` ni `::/0` como atajo.

### R-03 · Almacenes en memoria — prioridad media

Desafíos y altas 2FA pertenecen al proceso actual. No hay garantía para varios workers o balanceo sin afinidad; reiniciar invalida operaciones pendientes.

**Mejora:** si se necesita varios procesos, usar un almacén transaccional compartido con TTL y consumo atómico. Probar carreras y reintentos antes de escalar.

### R-04 · Notificaciones y clientes desconectados — prioridad media

Un aviso consultado cada 15 segundos no llega a un equipo sin conexión ni garantiza que una persona lo leyó. La hora estimada no desbloquea nada. Un Administrador puede confirmar reapertura con avisos pendientes; no es una lista de autorización obligatoria.

**Mejora:** acuse de lectura opcional por sesión, aviso anticipado con margen y política de reapertura documentada. No borrar colas offline para obtener un indicador verde.

### R-05 · Privacidad, custodia de claves y restauración — prioridad alta operativa

Las copias cifradas son inútiles sin la clave correcta; conservar clave y copia juntas no protege frente a pérdida o robo de toda la máquina. El informe no verificó destinos reales.

**Mejora:** custodia separada, restauración periódica en equipo aislado, política de retención y registro del tiempo real de recuperación. Los avisos de mantenimiento son configuración local y no deben confundirse con datos operativos exportados por las copias.

### R-06 · Límites del análisis automático — prioridad media

El SAST por expresiones regulares puede producir falsos positivos y omitir vulnerabilidades lógicas. Dependencias sin alertas conocidas aún pueden contener errores no publicados.

**Mejora:** análisis de flujo de datos, modelado de amenazas, revisión de otra persona y pentest autorizado de un entorno equivalente a producción. Mantener SBOM y versiones de despliegue reproducibles.

## 7. Passkeys/WebAuthn: estudio de diseño, pendiente de implementación

No se implementó apresuradamente un autenticador criptográfico dentro de esta revisión. Su integración requiere fijar el dominio y la política de recuperación y comprobar navegadores/dispositivos reales. **No está habilitado ni debe anunciarse como funcional.**

### Requisitos de seguridad

1. **Origen HTTPS estable y RP ID configurados por el operador**, nunca derivados ciegamente de Host o cabeceras del cliente. Una passkey creada para un dominio no migra arbitrariamente a otro.
2. Biblioteca WebAuthn mantenida, versiones revisadas y verificación del lado servidor de challenge, origen, RP ID, flags y verificación de usuario. No basta con comprobar que el navegador devolvió un objeto.
3. Desafíos aleatorios, efímeros, ligados a la operación y de un solo uso; almacenamiento atómico.
4. Alta y eliminación con reautenticación reciente. La sesión robada no debe poder añadir su propia credencial. Para cuentas administrativas, exigir la política reforzada acordada.
5. Guardar ID de credencial, clave pública, vínculo a un identificador estable de usuario y metadatos mínimos. Nunca una clave privada ni biometría.
6. Soportar correctamente passkeys sincronizadas y contadores que pueden valer cero; no tratar todo contador no creciente como prueba automática de clonación sin considerar el autenticador.
7. Login no enumerable, límites de intentos, revocación de credenciales y sesiones, auditoría mínima y protección CSRF en cambios autenticados.
8. Recuperación documentada y al menos una alternativa segura antes de activar passwordless. No permitir que la recuperación sea más débil que el acceso normal.
9. Decidir explícitamente si será segundo factor o acceso passwordless: son flujos distintos. No omitir 2FA de Administradores por accidente al añadir otra ruta de login.
10. Ensayar backups y restauración de credenciales sin asociarlas a otra persona por reutilización de IDs SQLite.

### Pruebas de aceptación exigidas

- Origen/RP incorrectos, challenge caducado y repetido, usuario sin verificar, credencial revocada y cuenta desactivada.
- Alta con sesión robada pero sin reautenticación; eliminación cruzada entre usuarios; restauración de datos.
- Chrome/Edge, Firefox, Safari cuando corresponda; Android/iOS y llaves físicas si se van a admitir.
- Cambio de dominio, pérdida de dispositivo, múltiples passkeys, reintentos y carreras.
- Validación con autenticador virtual automatizado **y** dispositivos reales antes de ofrecerla en producción.

**Datos necesarios para continuar:** dominio HTTPS definitivo, público objetivo/dispositivos, política de recuperación y decisión segundo factor frente a passwordless.

## 8. Plan de mejora continua

| Prioridad | Acción | Responsable sugerido | Criterio de cierre |
|---|---|---|---|
| P0 · antes de desplegar | Aplicar Web/servidor juntos, reiniciar y comprobar acceso/2FA/mantenimiento | Administrador de despliegue | Prueba controlada de cuenta administrativa y no administrativa; sin pérdida de pendientes. |
| P0 | Verificar proxy, CIDR, firewall y certificados reales | Operaciones | Origen no autorizado no puede simular HTTPS ni variar la IP con cabeceras. |
| P1 | Migrar recuperación por preguntas | Producto + seguridad | Proceso no enumerable y recuperación probada sin bypass. |
| P1 | Auditoría independiente del flujo de identidad | Revisor externo | Informe reproducible, incidencias con dueño y correcciones verificadas. |
| P1 | Diseñar y probar passkeys | Seguridad + desarrollo | Cumplir la sección 7; no solo mostrar un botón. |
| P2 | Acuse de aviso previo y política de reapertura | Operaciones + producto | Diferenciar leído/no leído/desconectado sin eliminar datos locales. |
| P2 | Ejercicio de recuperación ante pérdida de equipo | Operaciones | Restauración verificada con claves externas y tiempo medido. |
| P2 | Fortalecer SAST, SBOM y pruebas de concurrencia | Desarrollo | CI reproducible, hallazgos triados y pruebas de abuso. |
| Continuo | Revisar dependencias, accesos y copias | Responsables designados | Revisión periódica registrada, con alertas atendidas y ensayo de respuesta. |

### Nuevas mejoras propuestas

- Bitácora de mantenimiento con inicio real, fin real, estimación y quién aprobó la reapertura.
- Mensajes de estado públicos separados de los motivos internos de auditoría, con previsualización antes de publicar.
- Panel de revisión de seguridad que agrupe intentos fallidos y cambios de autenticadores sin mostrar secretos.
- Prueba de restauración programada con informe de integridad y objetivos de tiempo/pérdida de datos acordados.
- Checklist de lanzamiento con accesibilidad manual, prueba de actualización/reversión y plan de soporte.

Estas propuestas son trabajo futuro, no funcionalidades declaradas como ya terminadas.
