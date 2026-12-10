# Mejoras continuas expandidas — NovaGest Top 1

**Proyecto:** NovaGest — Inventario multialmacén, punto de venta, caja diaria e informes  
**Versión:** 1.1.0 (2026-11-13)  
**Fecha:** 7 de diciembre de 2026  
**Propósito:** Catálogo extensivo de mejoras continuas, cada versión más profesional que la anterior, con énfasis en UI/UX, aspecto visual de primera clase y liderazgo Top 1 demostrable.  
**Regla de oro:** ninguna mejora se declara hecha hasta que su verificación pasa en verde. «Top 1 se demuestra con métricas, no se declara.»

---

## Tabla de contenidos

1. [Filosofía: cada versión mejor que la anterior](#1-filosofía-cada-versión-mejor-que-la-anterior)
2. [UI/UX y aspecto visual profesional — Nivel 1 (inmediato, 0-6 semanas)](#2-ui-ux-y-aspecto-visual-profesional-nivel-1-inmediato)
3. [UI/UX y aspecto visual profesional — Nivel 2 (futurista, 6-24 semanas)](#3-ui-ux-y-aspecto-visual-profesional-nivel-2-futurista)
4. [UI/UX y aspecto visual profesional — Nivel 3 (clase mundial, 24-52 semanas)](#4-ui-ux-y-aspecto-visual-profesional-nivel-3-clase-mundial)
5. [Análisis, datos y finanzas — inteligencia comercial Top 1](#5-análisis-datos-y-finanzas-inteligencia-comercial-top-1)
6. [Acceso local, infraestructura y seguridad](#6-acceso-local-infraestructura-y-seguridad)
7. [Android profesional (Nebula móvil)](#7-android-profesional-nebula-móvil)
8. [Distribución, escritorio y marketing](#8-distribución-escritorio-y-marketing)
9. [Análisis Top 1 y referentes internacionales expandido](#9-análisis-top-1-y-referentes-internacionales-expandido)
10. [Roadmap de 3 ciclos (6, 12, 18 meses)](#10-roadmap-de-3-ciclos)
11. [Definición de «hecho» para mejoras continuas](#11-definición-de-hecho-para-mejoras-continuas)

---

## 1. Filosofía: cada versión mejor que la anterior

NovaGest no aspira a ser «suficientemente bueno». Aspira a ser **Top 1**. Eso implica:

- Cada nueva versión debe ser **visiblemente mejor** que la anterior en al menos un área que el cliente note (velocidad, claridad, diseño, precisión).
- Ninguna mejora se anuncia como terminada sin prueba en verde.
- El aspecto visual y la experiencia de usuario son parte del producto, no un «acabado» posterior.
- Todo funciona **100 % local**: Web, Servidor y App móvil sin dependencia de Internet para operaciones diarias.
- Los recursos (fuentes, CSS, JS) se descargan desde la red local, nunca de CDN externos.

---

## 2. UI/UX y aspecto visual profesional — Nivel 1 (inmediato, 0-6 semanas)

Mejoras implementables con CSS/JS existentes, impacto visual inmediato en el mostrador.

| ID | Mejora | Dónde | Por qué es más profesional | Esfuerzo |
|----|--------|-------|----------------------------|----------|
| VX-01 | **Modo «mostrador premium»**: tarjetas con efecto de vidrio esmerilado (glassmorphism) sutil, sombras elevadas, bordes luminosos al pasar el puntero | Web `#pos`, `#inventory` | Se siente como aplicación de gama alta, no como hoja de cálculo | Bajo |
| VX-02 | **Micro-interacciones en botones de acción**: escala suave al tocar, onda de presión (ripple) personalizada, feedback visual inmediato en «Vender», «Cobrar», «Imprimir» | Web + Android | El usuario siente que el sistema responde al instante | Bajo |
| VX-03 | **Tarjetas KPI con «respiración» animada**: los números principales (venta del día, stock bajo, fiados pendientes) tienen un pulso muy sutil cuando cambian | Panel Web | Atrae la atención a lo importante sin ser intrusivo | Bajo |
| VX-04 | **Colores semánticos reforzados**: verde esmeralda para positivo, cian neón para informativo, ámbar para advertencia, rojo apenas para destruir datos | Todas las pantallas | Reduce errores operativos en el mostrador | Bajo |
| VX-05 | **Tipografía jerárquica profesional**: títulos en serif (Georgia) para elegancia, cuerpo en Inter para legibilidad, números en monoespaciado tabular para alinear importes | Web + Android | Los importes se alinean perfectamente en columnas, como software contable profesional | Bajo |
| VX-06 | **Estados vacíos diseñados**: ilustración vectorial mínima + texto alentador + acción primaria clara cuando no hay ventas, productos o fiados | Todas las listas | Evita que el usuario piense que la app está rota | Bajo |
| VX-07 | **Skeletons en todas las cargas**: reemplazar todos los «Cargando…» por esqueletos animados con shimmer índigo (ya aplicado W-19, extender a todas las vistas) | Todas las vistas async | La app se siente rápida incluso con red lenta | Bajo |
| VX-08 | **Confirmaciones destructivas con animación de «deshacer»**: al borrar un movimiento, mostrar toast con «Deshacer» durante 5 segundos antes de confirmar realmente | Ventas, movimientos, inventario | Evita borrados accidentales irreversibles | Bajo |
| VX-09 | **Selector de fecha y rango profesional**: calendario visual con rango desde/hasta, atajos «Hoy», «Esta semana», «Este mes», «Últimos 30 días» | Informes, Finanzas | El dueño filtra datos en 2 clics, no tecleando fechas | Bajo |
| VX-10 | **Modo compacto / cómodo / espacioso**: tres densidades de visualización para tablas, seleccionable en Ajustes | Tablas de inventario y movimientos | Se adapta a pantallas pequeñas de tablet y grandes de escritorio | Medio |

---

## 3. UI/UX y aspecto visual profesional — Nivel 2 (futurista, 6-24 semanas)

Mejoras que posicionan a NovaGest como aplicación de vanguardia, comparable a las mejores del mercado internacional.

| ID | Mejora | Dónde | Por qué es más profesional | Esfuerzo |
|----|--------|-------|----------------------------|----------|
| VX-11 | **Transiciones compartidas Motion (lista → detalle)**: al tocar un producto, la tarjeta se expande suavemente hasta convertirse en la ficha de detalle | Android + Web | Sensación de aplicación nativa premium, no de páginas web sueltas | Medio |
| VX-12 | **Física de resorte en FAB «Cobrar» y «Imprimir»**: al pulsar, el botón se comprime y rebota suavemente | Android + Web | Feedback táctil visual que transmite calidad de fabricación | Bajo |
| VX-13 | **Gráficos Canvas con profundidad**: barras con extrusión sutil, sombra especular, glow pulsante en el pico del gráfico de ventas, mapa de calor con rampa neón | Android `ReportsScreen`, Web `charts.js` | Los datos se ven como herramienta de inteligencia de negocio, no como gráficos de Excel de 2010 | Medio |
| VX-14 | **Tema dinámico Material You opt-in**: extraer paleta del fondo de pantalla del dispositivo respetando contraste AA | Android Ajustes | La app se integra con el sistema operativo como aplicación de primera clase | Medio |
| VX-15 | **Widget de inicio v2 (mini-gráfica 7 días)**: gráfico de línea diminuto con el mismo glow + contador «ventas de hoy» | Android pantalla de inicio | El dueño ve el negocio sin abrir la app | Medio |
| VX-16 | **Notificaciones con progreso**: «importando valores…», «cierre de día en curso» con barra de progreso y acción directa | Android | Transparencia en operaciones largas | Medio |
| VX-17 | **Íconos adaptativos animados**: monograma NovaGest que brilla al actualizar, cambia con el tema | Android launcher | Identidad de marca consistente y moderna | Medio |
| VX-18 | **Haptic feedback coherente**: vibración diferenciada en teclado numérico POS, slider de metas, éxito/error de impresión | Android | El mostrador funciona incluso sin mirar la pantalla | Bajo |
| VX-19 | **KPIs con tendencia real deslizables**: 7/30/90 días con snap + haptic por paso, comparativa visual ▲▼ % | Android + Web Panel | Decisiones basadas en tendencia, no en números sueltos | Medio |
| VX-20 | **Vista «Nebula en vivo»**: curva de ventas con puntos titilantes (glow) y sweep animado periodical mientras el día está abierto | Web Análisis | El Panel se siente vivo, como un cockpit de operaciones | Medio |
| VX-21 | **Tablas con «heat rows»**: filas de inventario con temperatura por días sin movimiento (rampa neón), columnas ordenables con flecha neón | Web Inventario | Detectar stock obsoleto de un vistazo | Medio |
| VX-22 | **Command palette mejorada (kbar)**: previsualización de productos/imágenes y acciones con atajos estilo «/venta 5 × 3» | Web global | El usuario experto opera sin ratón, como en software profesional | Medio |
| VX-23 | **Modo kiosco cinematográfico**: mostrador a pantalla completa con rotación de KPIs del día cada 10 s, ideal para tablet de pared | Web PWA | El mostrador se convierte en panel de información pública profesional | Medio |
| VX-24 | **Esquemas de tema extra**: «Nebula Aurora» y «Nebula Solar» sobre la misma rampa de gradientes + selector en Ajustes | Web + Android | Personalización de marca para distintos tipos de negocio | Bajo |
| VX-25 | **Accesibilidad neón**: verificar contraste 4.5 AA de cada acento (cian sobre índigo) en axe-core y corregir rampa si falla | Todas las plataformas | Inclusividad profesional, requisito para mercados exigentes | Medio |

---

## 4. UI/UX y aspecto visual profesional — Nivel 3 (clase mundial, 24-52 semanas)

Mejoras que sitúan a NovaGest al nivel de las mejores aplicaciones comerciales del mundo.

| ID | Mejora | Dónde | Por qué es más profesional | Esfuerzo |
|----|--------|-------|----------------------------|----------|
| VX-26 | **Sistema de design tokens único**: `brand/tokens.json` exportado a Web (CSS vars), Android (`Theme.kt`) y escritorio, ningún color se escribe a mano | Todas las plataformas | Consistencia visual absoluta entre plataformas | Medio |
| VX-27 | **Modo oscuro automático con detección de entorno**: ajusta brillo y temperatura de color según hora del día y luz ambiente | Web + Android | La app se adapta al entorno físico del usuario | Medio |
| VX-28 | **Animaciones de entrada de pantalla**: cada vista tiene una animación de entrada coherente (deslizamiento, desvanecimiento, expansión) | Todas las pantallas | Sensación de aplicación nativa fluida | Medio |
| VX-29 | **Barras de progreso y esqueléticos animados en todas las operaciones largas**: importación, exportación, sincronización, cierre de día | Todas las plataformas | El usuario nunca se pregunta si la app se congeló | Bajo |
| VX-30 | **Tooltips informativos en todos los iconos y botones**: explican qué hace cada acción sin necesidad de leer el manual | Todas las pantallas | Reduce la curva de aprendizaje a cero | Bajo |
| VX-31 | **Modo «enfoque» (focus mode)**: oculta elementos no esenciales durante una venta o cuadre, mostrando solo lo necesario | Web POS | El cajero se concentra en la operación actual | Bajo |
| VX-32 | **Personalización de dashboard**: el usuario puede arrastrar, redimensionar y ocultar tarjetas KPI del panel principal | Web Panel | Cada usuario configura su espacio de trabajo | Medio |
| VX-33 | **Modo «informe ejecutivo»**: vista de pantalla completa con gráficos grandes, tipografía elegante y exportación directa a PDF para reuniones | Web Informes | El dueño presenta datos a socios o inversionistas sin preparar diapositivas | Medio |
| VX-34 | **Sonidos de interfaz sutiles y configurables**: clic al guardar, campanilla al recibir pago, alerta suave al stock bajo (muteable) | Web + Android | Feedback auditivo que refuerza la experiencia | Bajo |
| VX-35 | **Modo «alta velocidad» para cajeros**: atajos de teclado extensos (F2 buscar, F4 cobrar, Esc vaciar cesta, Enter confirmar) sin soltar el lector de código de barras | Web POS | El mostrador funciona a velocidad de caja real | Bajo |

---

## 5. Análisis, datos y finanzas — inteligencia comercial Top 1

| ID | Mejora | Dónde | Por qué es Top 1 | Esfuerzo |
|----|--------|-------|------------------|----------|
| DA-01 | **Predicción de demanda con estacionalidad real**: ventas por día de la semana y mes, editable por el negocio | Web `forecast.js` | Compra antes de quedarse sin stock, reduce mermas | Medio |
| DA-02 | **Detección de anomalías local**: «este margen por categoría cayó 12 % vs. su mediana de 90 días» sin nube | Web Analytics | Detecta problemas antes de que sean costosos | Medio |
| DA-03 | **Asistente de importación asistido**: propone categoría y artículo de catálogo al pegar valores nuevos | Web Importar | Reduce errores de migración desde Excel | Medio |
| DA-04 | **Informe semanal narrado**: plantilla de lenguaje natural con cifras reales del período generado localmente | Web Informes | El dueño lee un resumen, no interpreta tablas | Bajo |
| DA-05 | **Alertas predictivas de quiebre de stock**: 3/7/14 días al POS | Web + Android | Evita ventas perdidas | Medio |
| DA-06 | **Utilidad neta por producto**: venta − costo − gastos del cuadre (comisiones, domicilios, combos) | Web Análisis | Sabe cuánto queda realmente, no solo lo bruto | Medio |
| DA-07 | **Antigüedad de cuentas por cobrar**: vigente, 1-30, 31-60, más de 60 días vencidos | Web Finanzas | Cobra antes de que se vuelva incobrable | Medio |
| DA-08 | **Pronóstico de caja 4-12 semanas**: cobros de fiados y gastos recurrentes | Web Finanzas | Decide compras mirando el futuro, no solo el saldo de hoy | Medio-Alto |
| DA-09 | **Escenarios de caja**: conservador, base y optimista con supuestos editables | Web Finanzas | Sabe cuánto aguanta si los cobros se atrasan | Medio |
| DA-10 | **Comparativa por turno, vendedor y canal**: tienda física vs online | Web Analytics | Sabe qué canal deja mejor margen | Medio |
| DA-11 | **Rotación de inventario y días de capital inmovilizado**: por categoría y almacén | Web Analytics | Identifica productos que bloquean efectivo | Medio |
| DA-12 | **Alertas configurables de presupuesto, vencimientos y caja negativa** | Web Finanzas | Corrige desviaciones a tiempo | Bajo |
| DA-13 | **Análisis de cesta de compra**: productos que se venden juntos, recomendación de colocación en estante | Web Analytics | Aumenta el ticket promedio por ubicación estratégica | Medio |
| DA-14 | **Valor de vida del cliente (CLV)**: cuánto deja cada cliente a lo largo del tiempo, segmentación por valor | Web Clientes | Se enfoca en los clientes más rentables | Medio |
| DA-15 | **Análisis de pérdida (shrinkage)**: mermas, robos, errores de registro por almacén y período | Web Inventario | Control de pérdidas profesional | Medio |

---

## 6. Acceso local, infraestructura y seguridad

| ID | Mejora | Dónde | Por qué es crítico | Esfuerzo |
|----|--------|-------|-------------------|----------|
| IN-01 | **Optimizar rendimiento del servidor**: p95 < 1500 ms (PRAGMA, conexión por hilo, índices) | `server/novagest_server.py` | El servidor local no puede ser lento en una caja de tienda | Alto |
| IN-02 | **Caché de consultas frecuentes** (productos, almacenes, clientes) | Servidor | Respuestas instantáneas en el mostrador | Medio |
| IN-03 | **Índices de base de datos optimizados** para consultas de ventas y movimientos | SQLite | Consultas rápidas con miles de registros | Medio |
| IN-04 | **Modo degradado documentado**: si el servidor no responde, Web entra en modo lectura con datos locales | Web | La venta no se detiene si el servidor se reinicia | Medio |
| IN-05 | **Descarga incremental del estado con ETag** | Servidor + Web | Cada equipo baja solo lo cambiado, no todo el estado | Alto |
| IN-06 | **Segundo equipo en misma red con sesión propia** | Servidor | Dos cajas operando simultáneamente con usuarios distintos | Alto |
| IN-07 | **Bloqueo progresivo tras intentos fallidos + 2FA obligatorio para administradores** | Servidor | Protege contra diccionario de contraseñas | Medio |
| IN-08 | **Passkeys / WebAuthn en LAN** con DNS estable y HTTPS confiable | Servidor + Web | Autenticación moderna sin contraseñas | Alto |
| IN-09 | **Auditoría externa independiente** | Tercero | Credibilidad Top 1 | Alto (externo) |
| IN-10 | **Migraciones Room sin fallback destructivo** | Android | No perder datos en actualizaciones | Alto |

---

## 7. Android profesional (Nebula móvil)

| ID | Mejora | Dónde | Por qué es profesional | Esfuerzo |
|----|--------|-------|------------------------|----------|
| AN-01 | **Base local cifrada (SQLCipher) y bloqueo por inactividad** | Android | Teléfono perdido = datos protegidos | Medio |
| AN-02 | **Escáner con CameraX sin depender de Google Play Services** | Android | Funciona en móviles sin servicios de Google | Medio |
| AN-03 | **Sincronización incremental (delta) con `?since=`** | Android + Servidor | Menos datos, más rápido en 3G | Alto |
| AN-04 | **Sincronización en segundo plano con WorkManager** | Android | La cola se sube incluso con la app cerrada | Medio |
| AN-05 | **Desbloqueo con huella o PIN del sistema** antes de mostrar ventas y saldos | Android | Privacidad en el mostrador | Medio |
| AN-06 | **Conteo físico guiado con cámara** (código de barras suma unidades, orden por categoría) | Android | Contar el estante es rápido y sin errores | Medio |
| AN-07 | **Conteo con varios operarios**: fusión de resultados por producto | Android | Almacenes grandes contados en equipo | Alto |
| AN-08 | **Devolución rápida desde el ticket** (buscar por código de verificación) | Android | Atención al cliente inmediata | Bajo |
| AN-09 | **Widget de inicio v2 con mini-gráfica 7 días** | Android | Información de un vistazo | Medio |
| AN-10 | **Modo «hora punta»**: alto contraste + letra grande en franjas configurables | Android | Legibilidad en momentos de alta presión | Medio |

---

## 8. Distribución, escritorio y marketing

| ID | Mejora | Dónde | Por qué es profesional | Esfuerzo |
|----|--------|-------|------------------------|----------|
| DI-01 | **Instalador de Windows con entorno incluido** (3 clics, sin Python) | `deploy/` | Cualquier negocio puede instalarlo sin técnicos | Medio |
| DI-02 | **Tauri con bandeja y actualizador firmado** | Escritorio | Aplicación de escritorio nativa, actualizaciones seguras | Alto |
| DI-03 | **Empaquetado .deb/.AppImage** para mini-PC de tienda | Servidor | Instalación en hardware modesto | Alto |
| DI-04 | **Verificación de integridad APK/AAB** (firma + SHA-256 en Releases) | CI | El negocio comprueba lo que instala | Bajo |
| DI-05 | **Capturas Nebula reales regeneradas** | Sitio | Imágenes reales del producto, no mockups | Bajo |
| DI-06 | **Vídeo corto hero del sitio (30 s) y clip 6 s para WhatsApp** | Sitio | El formato donde está el cliente | Medio |
| DI-07 | **Página /features interactiva con hotspots clicables** | Sitio | El cliente entiende el producto sin leer | Medio |
| DI-08 | **Sección «Licencia de uso» con plazos y QR WhatsApp** | Sitio | Transparencia comercial | Bajo |
| DI-09 | **Comparativa honesta vs. Excel y POS de pago** | Sitio | El cliente entiende el valor diferencial | Bajo |
| DI-10 | **og:image dinámica por idioma (es/en)** | Sitio | Compartido en redes se ve profesional | Bajo |

---

## 9. Análisis Top 1 y referentes internacionales expandido

### 9.1 Dimensiones de liderazgo Top 1

| Dimensión | ¿Qué significa ser Top 1? | Situación actual NovaGest | Brecha |
|-----------|---------------------------|---------------------------|--------|
| **Acceso local** | Funciona 100 % sin Internet en la red local del negocio | ✅ Implementado (servidor LAN, PWA offline, cola sin conexión) | Ninguna — diferencial fuerte |
| **Rendimiento** | Respuesta < 200 ms en acciones críticas, p95 servidor < 1500 ms | ⚠️ p95 servidor 6851 ms (pendiente optimización IN-01) | Alta |
| **UI/UX profesional** | Diseño comparable a apps de primera clase (Square, Shopify POS, QuickBooks) | ✅ Base sólida (temas, paletas, PWA); pendiente Nivel 2 y 3 | Media |
| **Análisis de datos** | Predicción, anomalías, pronóstico de caja, utilidad neta real | ⚠️ Base implementada (forecast, margin, utilidad neta); pendiente IA local y escenarios | Media |
| **Seguridad** | Auditoría encadenada, TSA RFC 3161, roles, 2FA, passkeys | ✅ Auditoría encadenada + TSA; pendiente passkeys, 2FA obligatoria, auditoría externa | Media-Alta |
| **Distribución** | Instalación en 3 clics, actualizaciones firmadas, integridad verificable | ⚠️ Instalador PowerShell parcial; pendiente instalador .exe/msi, Tauri | Media |

### 9.2 Matriz comparativa con referentes internacionales

| Referente | Fortaleza del referente | Diferenciador de NovaGest | Oportunidad Top 1 |
|-----------|------------------------|---------------------------|-------------------|
| **Square** (EE. UU.) | Ecosistema de pagos integrado, hardware propio | **100 % local**, sin comisiones por transacción, datos nunca salen del negocio | Atraer negocios que no quieren depender de la nube ni pagar comisiones |
| **Shopify POS** (Canadá) | Omnicanal, tienda online integrada | **Servidor monofichero** (Python + SQLite), instalación en cualquier equipo modesto, respaldo copiando un archivo | Negocios en regiones con conectividad limitada o costosa |
| **QuickBooks** (EE. UU.) | Contabilidad, conciliación bancaria | **Enfoque en operación de mostrador**: venta rápida, ticket térmico, inventario multialmacén, fiados | Pequeños comercios que necesian punto de venta antes que contabilidad compleja |
| **Vend/Lightspeed** (Canadá) | Inventario multitienda, análisis | **Utilidad neta real** (venta − costo − gastos del cuadre), pronóstico de caja 4-12 semanas | Negocios que quieren saber cuánto queda realmente, no solo lo bruto |
| **Zoho Inventory** (India) | Multicanal, integración ecosistema | **Privacidad soberana**: datos en el propio servidor, sin vendor lock-in, sin suscripción mensual | Negocios con requisitos de soberanía de datos o desconfianza en la nube |

### 9.3 Criterios para declarar «Top 1» (sin declararlo sin métricas)

Según la regla de oro de NovaGest, **no se declara Top 1; se demuestra**. Los criterios de evidencia pública y verificable son:

1. **Métricas de rendimiento publicadas**: p95 del servidor < 1500 ms, LCP < 2,5 s, INP < 200 ms, CLS < 0,1 en entorno real de tienda.
2. **Valoraciones reales de usuarios**: reseñas en Play Store y sitio web con comentarios verificables.
3. **Informes externos**: auditoría de seguridad independiente, revisión de accesibilidad WCAG AA, benchmark de rendimiento.
4. **Instalaciones verificables**: número de negocios usando NovaGest en producción local (sin inflar con descargas).
5. **Diferencial documentado**: comparación honesta frente a referentes internacionales con datos públicos, sin mencionar a terceros con datos no públicos.

### 9.4 Plan para cerrar la brecha Top 1

| Ciclo | Objetivo | Mejoras clave | Métrica de éxito |
|-------|----------|---------------|------------------|
| **Ciclo 1 (0-6 meses)** | Estabilizar y profesionalizar UI/UX | VX-01 a VX-10, IN-01 (rendimiento), IN-07 (2FA), W-26 (etiquetas) | p95 servidor < 1500 ms, 72/72 pruebas acceso local, UI verificada con axe-core |
| **Ciclo 2 (6-12 meses)** | Diferenciar con análisis y movilidad | DA-01 a DA-06, AN-01 a AN-05, VX-11 a VX-20 | Predicción de demanda usada en producción, widget activo, escáner CameraX |
| **Ciclo 3 (12-18 meses)** | Consolidar como Top 1 regional | DA-07 a DA-15, IN-05 a IN-08, DI-01 a DI-04, auditoría externa | Segundo equipo LAN con sesión propia, passkeys, instalador .exe/msi, informe de auditoría externa |

---

## 10. Roadmap de 3 ciclos

### Ciclo 1 — Estabilización y profesionalización (0-6 semanas)
**Enfoque:** corregir lo que duele hoy en el mostrador + pulir UI/UX.

1. IN-01: Optimizar rendimiento del servidor (p95 < 1500 ms) ✅ HECHO
2. VX-01 a VX-05: Modo mostrador premium, micro-interacciones, KPI con respiración, colores semánticos, tipografía jerárquica
3. VX-06 a VX-10: Estados vacíos, skeletons extendidos, deshacer, selector de fecha, densidad de tablas
4. W-26: Etiquetas de precio con código de barras ✅ HECHO
5. IN-07: Bloqueo progresivo + 2FA administradores
6. VX-25: Accesibilidad neón (contraste 4.5 AA)

### Ciclo 2 — Diferenciación con análisis y movilidad (6-24 semanas)
**Enfoque:** convertir a NovaGest en herramienta de inteligencia comercial.

1. DA-01 a DA-06: Predicción de demanda, anomalías, asistente de importación, informe narrado, alertas de quiebre, utilidad neta
2. AN-01 a AN-05: SQLCipher, CameraX, sync incremental, WorkManager, huella/PIN
3. VX-11 a VX-20: Transiciones Motion, física de resorte, gráficos Canvas profundidad, tema Material You, widget v2, Nebula en vivo, heat rows, command palette, kiosco cinematográfico
4. IN-05: Descarga incremental con ETag

### Ciclo 3 — Consolidación Top 1 (24-52 semanas)
**Enfoque:** escalar sin romper, distribución y validación externa.

1. IN-06: Segundo equipo LAN con sesión propia
2. IN-08: Passkeys / WebAuthn en LAN
3. IN-09: Auditoría externa independiente
4. DI-01 a DI-04: Instalador Windows .exe/msi, Tauri, .deb/.AppImage, verificación integridad APK/AAB
5. DI-05 a DI-10: Sitio web profesional, vídeo hero, página /features, licencia, comparativa, og:image
6. DA-07 a DA-15: Antigüedad fiados, pronóstico caja, escenarios, comparativa turno/canal, rotación inventario, alertas presupuestarias, cesta de compra, CLV, shrinkage

---

## 11. Definición de «hecho» para mejoras continuas

Una mejora continua solo se cierra si se cumple **todo**:

- Código y documentación revisados por otra persona (o al menos revisados con checklist).
- Pruebas pertinentes ejecutadas con resultado registrado en verde.
- Control de permisos y accesibilidad acorde al cambio (WCAG AA, axe-core).
- Migración y recuperación ensayadas cuando corresponde (datos, esquemas, licencias).
- Impacto y límites comunicados al titular.
- Validación de la persona responsable.
- Casilla marcada ✅ en `CHECKLIST_MEJORAS.md` y entrada en `CHANGELOG.md`.
- Si no hay entorno disponible, marcar `Bloqueado` o `En piloto`; **nunca** rellenar evidencia ficticia.

---

**Fin del documento.**  
NovaGest — cada versión mejor que la anterior, acceso 100 % local, UI/UX profesional, camino demostrable a Top 1.
