# Seguridad y diagnóstico de la instalación

## Correcciones de esta revisión

- **Escalada de privilegios:** JEFE ya no puede crear Administradores, promoverse ni modificar contraseña, rol, estado o 2FA de una cuenta Administrador. El servidor aplica la prohibición; la Web también deshabilita esos controles.
- **Actualizaciones parciales:** una contraseña inválida se rechaza antes de modificar el perfil.
- **Recuperación 2FA:** quitar 2FA revoca las sesiones y limpia el secreto pendiente, contador y códigos de recuperación.
- **Instancia antigua:** el iniciador HTTPS no abre el navegador ni reutiliza silenciosamente un proceso porque su nombre parezca NovaGest. No termina procesos ajenos.
- **Identificación:** `/api/health` declara revisión API, huella del código Python al arranque y si los archivos actuales requieren reinicio. La huella es diagnóstica, no una firma ni una prueba de autenticidad.
- **Accesibilidad:** colores de etiquetas, existencias, botones y pasos activos ajustados para ambos temas. La matriz ahora bloquea regresiones de contraste detectadas por axe, además de geometría y errores JS.
- **CI:** MIME JavaScript para `.mjs` en el servidor de pruebas y evidencias del arranque fallido; Gradle sin tareas paralelas y con un trabajador para mitigar la escritura concurrente de esquemas Room. Android pendiente de confirmación remota.

## Cuando aparece el 404 de vista previa de vaciado

Un 404 no autoriza borrar directamente SQLite. Los cambios en la Web no añaden rutas al proceso Python que ya está en ejecución.

1. Guarde y sincronice el trabajo pendiente. Conserve copia verificable de datos, configuración y claves.
2. Actualice **la carpeta completa**, no solo `web/`.
3. Desde esa carpeta ejecute:

   ```powershell
   python tools/diagnose_runtime.py --url https://localhost:8443
   ```

   Si la CA local no está instalada, use `--ca RUTA_CA.pem` con la CA de confianza de su instalación; nunca desactive TLS. Use el origen real si el puerto es distinto.
4. Interprete el resultado:

   | Resultado | Acción |
   |---|---|
   | WRONG_SERVICE | Identificar qué servicio responde; no finalizar procesos a ciegas. |
   | OLD_API | Actualizar y reiniciar el servidor completo. |
   | RESTART_REQUIRED | Detener e iniciar desde el Panel: los archivos cambiaron tras el arranque. |
   | UNVERIFIED_BUILD | El servidor no expone huella; actualizarlo antes de comparar. |
   | DIFFERENT_BUILD | Revisar otra carpeta/revisión o instancia que ocupa el puerto. |
   | MATCH | El código coincide y declara las funciones; recargar y probar la vista previa. |
   | NO_VERIFICADO | Resolver conexión, puerto, respuesta o confianza TLS. |

5. Reinicie únicamente la instancia identificada. Recargue la Web y abra la vista previa. Si sigue el 404 con MATCH, conserve el resultado y revise el enrutamiento del proxy y la URL que falla: MATCH no prueba cada ruta ni la configuración del proxy.

El diagnóstico es de solo lectura: no envía credenciales, no sigue redirecciones, no borra datos y no detiene procesos. Salidas: 0 coincidencia, 1 incompatibilidad, 2 error de comprobación. El vaciado sigue reservado al Administrador, preserva usuarios y exige los controles de vista previa, aprobación independiente, contraseña/TOTP y copia previa existentes.

## Validación ejecutada

- Chromium: 80 vistas con datos ficticios, ocho roles, claro/oscuro y anchos 1440/390; geometría y JS correctos; cero infracciones de contraste detectadas en estas vistas. Incluye capturas del modal de reposición y comprobación del menú de escritorio.
- Smoke Web: 93/93; permisos: 1307/1307; precaché coherente.
- Pruebas de límites administrativos, diagnóstico, vaciado, doble aprobación, manifiestos firmados, operaciones, restauración financiera, seguridad del servidor y salud aprobadas.
- `npm audit --prefix tools --omit=optional --audit-level=high`: cero vulnerabilidades conocidas en ese árbol al ejecutarlo. No cubre todas las dependencias ni equivale a auditoría integral.

No se ha accedido al servidor del usuario ni se ha vaciado su proyecto. La matriz no es una comparación de píxeles con referencia ni certifica toda la accesibilidad. No se garantiza ausencia de vulnerabilidades ni posición comercial «Top 1».

## Próximas mejoras propuestas, aún no implementadas aquí

1. Actualizador firmado con instalación de prueba, comprobación de compatibilidad y reversión verificada; la herramienta de manifiestos existente no es un actualizador.
2. Auditoría independiente de autorización, sesiones, concurrencia y restauración; modelado de amenazas y pruebas de penetración antes de producción.
3. Referencias visuales aprobadas y navegación completa por teclado/lector de pantalla, además de las comprobaciones actuales.
4. Pruebas de carga y recuperación con objetivos medidos de latencia, pérdida máxima de datos y tiempo de recuperación.
5. Alertas externas por fallos de copias, expiración de certificados y reinicios; no depender solo del panel abierto.
