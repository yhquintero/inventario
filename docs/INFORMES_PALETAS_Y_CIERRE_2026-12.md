# Informes con más datos, paletas y botón de cerrar propio

*Diciembre de 2026 · NovaGest 1.1.0 «Nebula»*

Este documento explica las tres mejoras de esta entrega, qué se puede hacer
ahora que antes no, cómo se prueba cada una y qué queda pendiente con
honestidad. No promete nada que el código no haga.

---

**Identificadores del checklist:** **V-06** (más datos en informes y Dashboard),
**V-07** (paletas de la casa) y **V-08** (botón de cerrar propio).

## 1 · Más datos en los informes (y para el Dashboard) — V-06

### Qué cambia

El informe semanal (`#weekly`) y el mensual (`#monthly`) ya mostraban ventas,
costos, gastos y utilidad. Ahora muestran **lo que se necesita para decidir**:

| Dato nuevo | Semanal | Mensual | Dashboard |
|---|---|---|---|
| Ticket medio, mayor y menor | ✔ | ✔ | ✔ |
| Días con venta y promedio por día | ✔ | ✔ | ✔ |
| Margen del período (venta − costo) | ✔ | ✔ | — |
| Peso del fiado frente al contado | ✔ | ✔ | ✔ |
| Venta por categoría | ✔ | ✔ | ya existía |
| Venta por vendedor | ✔ | ✔ | ✔ |
| Venta por almacén | ✔ | ✔ | ya existía |
| Venta por centro (tienda/gestor) | ✔ | ✔ | — |
| Venta por segmento | ✔ | ✔ | — |
| Venta por franja horaria y mejores horas | ✔ | ✔ | ✔ |
| Venta por día de la semana | ✔ | ✔ | ✔ |
| Productos que se venden juntos | ✔ | ✔ | — |
| Semanas comparadas con la anterior | ✔ | ✔ | — |
| Ritmo del mes con proyección y meta | — | ✔ | — |

### Cómo se calcula (y por qué es de fiar)

Todo sale de un único módulo nuevo, `web/js/analytics-ext.js`, con funciones
puras —sin DOM, sin store, sin red— que se prueban en
`tools/test_analytics_ext.mjs` (**92 comprobaciones**):

- **Un solo criterio de importe**: `importeUsd` guardado en la línea; si un
  movimiento antiguo no lo trae, `cantidad × precio`. El costo, igual:
  `costoUsd` o `coste unitario × cantidad`. Es el mismo criterio que usa la
  guarda del servidor, así que un guardado normal nunca se «repara».
- **Nada inventado**: si no hay base para un porcentaje (mes anterior en cero,
  sin meta configurada, sin hora en el movimiento), el valor es `null` y la
  pantalla dice **«sin base»**, no un 0 % ni un 100 % falso.
- **Horas y días sin desfase**: el día de la semana se calcula en UTC sobre la
  fecha ISO y la hora se lee del reloj del equipo; nunca se cruza medianoche por
  zona horaria.
- **Cesta de productos solo con ventas completas**: se agrupa por `saleId` (las
  ventas del punto de venta lo llevan) y por defecto se exige que el par se haya
  vendido junto **al menos dos veces** para proponerlo como combo.
- **Ritmo del mes**: proyección con el promedio de los días con venta y avance
  de la meta (meta semanal × 4,3 si no hay meta mensual). Se rotula como
  tendencia, no como promesa.

### El enlace con el Dashboard

La portada **no recalcula nada**: llama a `tarjetasDashboard()` del mismo módulo
y pinta cuatro tarjetas nuevas más dos desgloses. Si mañana cambia la fórmula,
cambia en un solo sitio y las tres pantallas siguen coincidiendo.

### Qué queda para más adelante

- Las horas son las del equipo que registró la venta. Si el negocio tiene varios
  equipos en husos distintos, la franja puede desplazarse; se resolvería con la
  hora firmada del servidor (mejora A8, ya en el plan).
- La cesta necesita `saleId`: los movimientos importados de Excel sin ese campo
  no entran en el análisis de combos (sí en todo lo demás).
- El informe mensual estima la meta con la semanal × 4,3; una meta mensual
  propia es una mejora de una línea (pendiente en el menú, grupo E).

---

## 2 · Paletas de la casa: 🌌 Quantum, 🔮 Aurora, 🥂 Obsidian, 💎 Crystal — V-07

### Qué cambia

Antes había tres modos (Automático, Claro, Oscuro) con una sola paleta. Ahora hay
**dos ejes independientes**:

- **Modo**: Automático (sigue al sistema en vivo), Claro u Oscuro.
- **Paleta**: Nebula (la de siempre) o una de las cuatro nuevas. **Cada paleta
  tiene su versión clara y su versión oscura**, así que las diez combinaciones
  son válidas y legibles.

| Paleta | Carácter | Uso sugerido |
|---|---|---|
| ✦ Nebula | Violeta eléctrico y esmeralda | La marca de siempre |
| 🌌 Quantum | Cian eléctrico y violeta profundo | Pantallas técnicas, mostrador |
| 🔮 Aurora | Verde jade y rosa boreal | Equipos pequeños, trato cercano |
| 🥂 Obsidian | Negro carbón y oro champán | Oficina, informes formales |
| 💎 Crystal | Azul hielo y superficies luminosas | Luz muy intensa, tablets |

### Cómo se cambia con un solo clic

1. **Icono de la barra superior** → abre el panel **Apariencia**: cinco paletas
   (un clic aplica y guarda) y, debajo, los tres modos. Se cierra tocando fuera
   o con su ✕.
2. **Ajustes → Paleta** → los mismos botones, para quien prefiera el formulario.
3. **Pantalla de acceso y de licencia** → la paleta también se elige antes de
   entrar, y se ve el cambio al instante.

La elección se recuerda en dos sitios: en el equipo (`localStorage`) y en el
estado del negocio (`settings.palette`). Al abrir en otro equipo manda la
elección local, para que nadie vea un salto de color al arrancar. Cambiar solo
la apariencia **no ensucia la auditoría**.

### Cómo está hecho (y por qué no rompe nada)

- `web/js/theme.js` publica `PALETTES`, `PALETTE_ORDER`, `normalizePalette`,
  `paletteLabel`, `paletteIcon`, `nextPalette` y `paletteOptions`, y `applyTheme`
  escribe **`<html data-palette="quantum">`** además de `data-theme`.
- `web/css/app.css` define, para cada paleta y para cada modo, **los tokens de
  color** (`--bg`, `--surface`, `--ink`, `--primary`, `--rail-*`, `--hero-*`,
  `--heat-*`, `--rate-plot-*`, `--cerrar-*`…). No cambia ni una estructura: si
  una pantalla nueva usa los tokens de siempre, hereda todas las paletas gratis.
- Una paleta desconocida cae en Nebula; un documento sin DOM no lanza. Se prueba
  en `tools/test_tema.mjs` (**99**) y en `tools/test_apariencia.mjs` (**22**),
  que además verifica que **cada paleta redefina los tokens que de verdad usan
  los componentes** (una paleta a medias dejaría textos ilegibles).

### Android: las mismas cinco paletas

La app Android ya aplica las mismas cinco (`ui/theme/Palettes.kt`): el icono de
la paleta en la cabecera abre la lista (🌌 🔮 🥂 💎 ✦) y la elección se guarda en
el equipo con `SharedPreferences`, sin tocar el esquema de Room ni exigir una
migración. `PalettesTest.kt` comprueba además que **cada paleta supera el
contraste WCAG 4,5:1** entre texto y fondo y en los botones primarios — una
paleta «bonita» pero ilegible es un fallo, no un gusto.

### Límites conocidos

- El **informe semanal y el mensual usan el catálogo de productos del equipo**
  para clasificar categoría y segmento; un producto borrado del catálogo cae en
  «General» (los importes no se ven afectados).
- Los PDF y las impresiones usan los estilos de impresión en blanco y negro: la
  paleta no altera un documento que va a papel.
- La paleta elegida en Android **no viaja al servidor** (es preferencia de la
  interfaz de ese equipo); la de la Web sí queda en `settings.palette`.

---

## 3 · El botón de cerrar, distinto al resto — V-08

### Qué cambia

«Cerrar» no debe parecerse a «Guardar» ni a una acción de negocio, y tampoco debe
usar el rojo (reservado para lo que destruye datos). Ahora es:

- una **píldora** (radio completo), con **borde punteado** y una **✕ delante**;
- en **gris grafito** con el tinte de la paleta activa, y su propio color en
  claro y en oscuro;
- al pasar el ratón el borde se vuelve continuo y sube un punto de contraste;
- con `:focus-visible` visible para teclado.

La **✕ de las ventanas** usa el mismo lenguaje: círculo con borde punteado, sin
la caja blanca de antes.

### Dónde se aplica

Todas las ventanas y paneles del proyecto usan un **único generador**,
`botonCerrar()` en `web/js/app.js`: modales genéricos, reposición sugerida,
resultado de restauración de ensayo, ayuda de elTOQUE, solicitudes de licencia,
panel de licencia, el propio selector de apariencia… `tools/test_apariencia.mjs`
falla si aparece un «Cerrar» nuevo con el estilo antiguo, así que no se puede
volver atrás sin darse cuenta.

### Lo que **no** se toca

- **«Cerrar sesión»** y **«Cerrar día»** siguen siendo acciones, no salidas de
  una ventana: conservan su estilo (y «Cerrar día» su confirmación).
- «Cerrar las demás sesiones» sigue siendo un botón de acción normal.

---

## 4 · Pruebas y verificación

| Prueba | Resultado |
|---|---|
| `node tools/test_analytics_ext.mjs` | 92/92 |
| `node tools/test_tema.mjs` | 99/99 |
| `node tools/test_apariencia.mjs` | 22/22 |
| `node tools/smoke_web.mjs` | 95/95 (incluye que semanal, mensual y Panel pinten los datos nuevos) |
| `node tools/cobertura.mjs --min 80` | OK · `analytics-ext.js` 100 % |
| `node tools/test_accesibilidad.mjs` | 9/9 (sin `style=` en el HTML generado) |
| `node tools/test_sw_precache.mjs` | OK (precaché v93) |
| `tools/test_coach_arrastre.mjs` | OK (el arrastre de Nova mueve, guarda posición y no abre el panel) |
| `PalettesTest.kt` (Android) | 6 casos: identificadores, iconos, fondos distintos y contraste ≥ 4,5:1 |
| Resto de suites Web | 26 suites verdes |

También se corrigió el CI para que las pruebas de navegador encuentren el
servidor real (dependencias de Python instaladas antes) y un fallo del fixture
publique su causa en vez de solo «exit 1».

---

## 5 · Qué viene después (sugerido)

1. **Meta mensual propia** y alerta cuando la proyección no llega (una línea de
   datos, sin tocar la fórmula).
2. Llevar el **ticket medio y la franja horaria** al kiosco del mostrador y al
   informe que se envía por WhatsApp.
3. **Hora firmada del servidor** (A8) para que las franjas no dependan del reloj
   del equipo.
4. Exportar el bloque ampliado a **Excel/CSV** con una hoja por desglose (la
   función `desgloseCsv` ya está lista y probada).
5. Sincronizar la preferencia de paleta entre equipos si el negocio lo pide
   (hoy es deliberadamente local en Android).
