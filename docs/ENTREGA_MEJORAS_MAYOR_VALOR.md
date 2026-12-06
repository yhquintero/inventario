# Mejoras de mayor valor · avance verificable

## 1. Acceso por clics: implementado y probado

`tools/test_access_browser.mjs` ya utiliza los formularios reales en Chromium con servidor aislado: clave inválida, desconexión, reintento, activación, usuario/contraseña, código 2FA incorrecto y correcto, acceso administrativo, motivo, confirmación de checklist y reapertura auditada. No utiliza cuentas reales.

La prueba encontró que un temporizador del tutorial podía ejecutarse después de abrir un modal. Se revalida el estado al dispararlo y se evita iniciar el tutorial automáticamente durante mantenimiento y en operaciones. No se fuerza el clic por encima del obstáculo: se corrigió la interfaz.

Pendientes de ampliar: expiración de sesión durante el modal, botón Atrás, repetición/colisiones de formularios y lectores de pantalla. No declarar cubierta toda interacción.

## 2. Keygen: endurecimiento parcial, no migración completa

Se exige exactamente P-256 al importar, firmar y verificar NG2, comparando curva, generador, orden y cofactor. Se añade rechazo de P-384. Se preservan formato y licencias HMAC existentes. Las pruebas Kotlin requieren CI/Android; no hay Java disponible localmente.

**No se ha sustituido el secreto de la interfaz de emisión por una clave hardware.** Para completar esta intervención sin bloquear clientes:

1. Inventariar verificadores y autoridades confiables de Web/Android, incluido modo offline.
2. Preparar aceptación de varias claves públicas identificadas y una ventana de convivencia NG/NG2.
3. Crear autoridad en hardware y comprobar soporte real; no presentar una clave software como hardware.
4. Diseñar recuperación mediante autoridad sucesora autorizada, no exportación ficticia de una clave no exportable.
5. Ensayar pérdida del dispositivo, enrolamiento biométrico cambiado y rotación antes de emitir licencias reales.
6. Retirar HMAC solo después de migrar clientes y renovar licencias legadas.

No se generan ni sustituyen llaves productivas desde esta entrega. La recuperación hardware y migración completa siguen pendientes.

## 3. Criterios visuales comunes: especificación

Los sistemas nativos no deben compartir ciegamente valores hexadecimales. Deben compartir significado:

| Semántica | Web | Android | Windows |
|---|---|---|---|
| Fondo/superficie | `--bg`, `--surface` | `background`, `surface` | `Fondo`, `Tarjeta` |
| Texto principal/secundario | `--ink`, `--muted` | `onSurface`, `onSurfaceVariant` | `Texto`, `TextoSuave` |
| Acción/información | `--primary`, `--blue` | `primary`, `secondary` | `Azul`, `AzulFondo` |
| Error | `--danger` | `error` | `Rojo`, `RojoFondo` |

Criterios de aceptación comunes: texto junto al color, foco visible, contraste medido, escala de texto sin perder acciones, tablas con encabezados, estado de carga/error/vacío explícito, acciones destructivas separadas y confirmadas, sin animación imprescindible. Esta entrega documenta la correspondencia; **no completa una migración automática de tokens ni certifica toda la accesibilidad nativa**.

## 4. Rendimiento: línea base reproducible

`node tools/benchmark_inventory.mjs`: 50.000 nombres ficticios, filtro normalizado con la función real `normName`, 5 calentamientos + 30 muestras. En esta ejecución: mediana 46,95 ms y p95 77,34 ms (Node v22.22.3).

Mide cálculo, no renderizado, disco, API ni experiencia completa. No se afirma una mejora de velocidad porque no se ha aplicado una optimización comparable. Siguiente paso: medir interacción real con el dataset y perfilar antes de añadir índices/caché; controlar invalidación al editar productos. Los umbrales deben fijarse por equipo objetivo, no sobre una cifra de este sandbox.

## 5. FP&A: primera entrega funcional

En Económico y financiero → Presupuestos & Caja 13s:

- Pronóstico de 13 semanas (límite backend ampliado de 12 a 13).
- Escenarios de sensibilidad: tensión (80 % cobros, 110 % pagos), base (100/100) y mejora de cobro (110/100). Son hipótesis ilustrativas explícitas, no predicciones ni ingresos adicionales registrados.
- Saldo final y mínimo semanal por escenario.
- Tabla accesible con saldo inicial, cobros, pagos y final; identidad aritmética comprobada.
- Desviación real menos presupuesto, porcentaje y N/A cuando el plan es cero.
- Las simulaciones no escriben asientos ni modifican datos base. No convierten otras monedas sin una tasa. Datos ausentes no se tratan como cero en el motor de escenarios.

La fuente existente incluye saldo contable USD, vencimientos de fiados y gastos recurrentes USD; no predice ventas futuras. La conciliación aritmética no equivale a conciliación bancaria o certificación contable. Siguen pendientes escenarios configurables/versionados, rentabilidad asignada por canal, moneda funcional gobernada y conciliación contable integral.

## Validación

Pasaron: recorrido Chromium por clics, pruebas puras FP&A, suite backend de planificación financiera, suite financiera NCIF/NIIF existente, revisión de seguridad y smoke Web 93/93. Esos nombres de suites no implican certificación normativa. Revisión Kotlin/Android y Windows real pendientes. No se desplegó en la instalación del usuario.
