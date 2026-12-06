# Vaciado seguro y trabajo pendiente

## Antes de vaciar

El vaciado elimina datos operativos y financieros para todos; no es reversible desde el diálogo. Conserva usuarios, licencias, configuración, catálogo contable y auditoría de seguridad. El servidor intenta crear y verificar una copia previa; también conviene crear, descargar y ensayar una copia aparte. Compruebe la custodia de la clave de copias. No borre manualmente la base ni el almacenamiento del navegador.

1. Actualice **juntos** Web y servidor a esta revisión; reinicie el servidor desde la carpeta actual y recargue la Web. Esto no despliega los cambios por sí solo. Si hay dudas, ejecute `python tools/diagnose_runtime.py --url https://localhost:8443` desde esa carpeta.
2. Avise a todos, sincronice y revise cambios pendientes también en dispositivos desconectados. Centro de operaciones → **Actualizar centro** solo muestra sesiones reportadas; «desconocido» no significa limpio. Considere activar mantenimiento tras coordinar y sincronizar, para bloquear nuevas escrituras. Un equipo offline puede seguir editando: hay que coordinarlo personalmente.
3. Use **dos cuentas Administrador diferentes y activas**, en dos equipos o perfiles de navegador distintos. Dos pestañas del mismo perfil comparten la cookie y normalmente no representan dos sesiones independientes. El solicitante debe tener 2FA activado y conocer su propia contraseña.
4. Administrador A: Inventario → **Vaciar datos del proyecto**. Revise los recuentos; pulse **Solicitar aprobación de otro Administrador**. El ID aparece en el diálogo. No comparta contraseñas ni códigos 2FA.
5. Administrador B: Centro de operaciones → **Actualizar centro**. En «Doble aprobación», localice el mismo ID y el nombre del solicitante, revise los datos y pulse **Revisado: aprobar solicitud**, y confirme. Debe hacerlo dentro de los 30 minutos y no puede aprobar su propia solicitud.
6. Administrador A: sin cambiar de cuenta, pulse **Comprobar aprobación** en el diálogo. Si es válida, introduzca **su propia** contraseña, un código 2FA nuevo de seis cifras y escriba exactamente `VACIAR PROYECTO`. Pulse **Crear copia y vaciar**. Si el código se usó para entrar, espere al siguiente; compruebe la hora automática del teléfono y del servidor.
7. Espere la confirmación: mostrará el nombre de la copia y cerrará las sesiones. Vuelva a entrar y verifique el resultado. Si activó mantenimiento, finalícelo explícitamente desde Centro de operaciones tras comprobar la recuperación. Revise por separado los cambios offline anteriores: no se fusionan automáticamente.

### Si no funciona

- **Los datos cambiaron o la vista previa cambió:** cierre el diálogo, coordine las escrituras, abra una vista previa nueva y solicite/apruebe un ID nuevo. La aprobación está vinculada a los datos revisados; incluso cambios con los mismos recuentos pueden invalidarla.
- **Pendiente / ID incorrecto:** B debe actualizar el centro y aprobar el ID de A, no crear otra solicitud. Verifique cuentas distintas, estado activo y caducidad. Solo A puede usar su ID.
- **Contraseña o código incorrecto o ya utilizado:** use los de A, no los de B; espere un nuevo código. Cinco intentos fallidos bloquean el vaciado cinco minutos. Activar 2FA es obligatorio.
- **Copia no verificable:** no se borró nada. Revise espacio, permisos, clave y logs; no salte la copia.
- **No se recibió confirmación:** no repita a ciegas; recargue, vuelva a iniciar sesión si es necesario y verifique estado, auditoría y copia. La petición puede haber terminado aunque la respuesta se perdiera.
- **Servidor no reconoce la vista previa o aprobaciones:** actualice y reinicie Web y servidor juntos; compruebe que el puerto 8443 corresponda al proceso correcto. No reemplace los datos.

La corrección de esta revisión normaliza el estado de mantenimiento recibido como 0/1 o booleano, y conserva campos del diálogo y borradores de operaciones durante redibujados. No elimina la sincronización periódica ni relaja las comprobaciones del servidor.

## Pendientes solicitados: alcance y criterios de cierre

Estos cuatro proyectos **no quedan completados** por el ajuste de vaciado. Requieren decisiones, implementación y evidencias que no se pueden sustituir con una promesa:

| Tema | Siguientes pasos y criterio de cierre |
|---|---|
| Keygen / hardware | Inventariar licencias y verificadores Web, Android y offline; acordar autoridad y compatibilidad NG/NG2; implementar varias claves públicas y firma no exportable; probar físicamente soporte, pérdida, sucesión, rotación y recuperación antes de retirar HMAC. Requiere dispositivos reales y decisión de custodia; nunca regenerar la autoridad productiva sin plan. Ver `ENTREGA_MEJORAS_MAYOR_VALOR.md` y `INFORME_ENDURECIMIENTO_LOCAL.md`. |
| Componentes visuales | Inventariar Web, Android y Windows; acordar tokens semánticos y estados, migrar componentes por plataforma, contrastar y probar teclado, lector de pantalla, escalado, móvil y temas. No confundir una tabla de equivalencias con migración terminada. |
| Rendimiento real | Definir equipos y datos representativos y consentimiento si se observa uso real; medir interacción de búsqueda/renderizado, latencias y distribución antes de optimizar; perfilar, corregir, repetir mediciones y comprobar invalidación. El benchmark sintético no mide la experiencia completa. |
| Finanzas | Definir fuentes, moneda funcional, tasas y reglas con responsable contable; diseñar conciliación y trazabilidad de diferencias; escenarios configurables y versionados aislados de asientos reales; pruebas de integridad, permisos y restauración y validación con datos representativos y especialista. No afirmar conciliación bancaria o cumplimiento normativo sin validación. |

Otros pendientes confirmados incluyen passkeys condicionadas a dominio y recuperación, recuperación de cuentas sin preguntas, pruebas humanas de accesibilidad, ensayo real de restauración, auditoría independiente y datos legales/firma del titular. `python tools/verificar_pendientes.py` informa marcadores documentales; no es un inventario exhaustivo de trabajo técnico ni reemplaza decisiones humanas.
