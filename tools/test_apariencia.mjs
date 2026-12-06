/**
 * Pruebas del selector de apariencia (V-07) y del botón de cerrar (V-08)
 * sobre los archivos reales — sin navegador.
 *
 * Lo que vigilan:
 *  - que las cinco paletas existan en el CSS, con su pareja clara y oscura, y
 *    que los tokens de color que de verdad usan los componentes estén todos
 *    redefinidos (una paleta a medias deja textos ilegibles);
 *  - que el selector se abra con **un clic**, ofrezca las cinco paletas y el
 *    modo, y se pueda cerrar (también con la ✕ y tocando fuera);
 *  - que el botón de cerrar sea diferente al resto (`.cerrar`, píldora, borde
 *    punteado) y esté aplicado en todas las ventanas y paneles;
 *  - que el service worker precachee todo lo nuevo (si no, sin conexión se cae).
 *
 * Uso: node tools/test_apariencia.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const app = readFileSync(join(root, "web/js/app.js"), "utf8");
const theme = readFileSync(join(root, "web/js/theme.js"), "utf8");
const css = readFileSync(join(root, "web/css/app.css"), "utf8");
const sw = readFileSync(join(root, "web/sw.js"), "utf8");
const store = readFileSync(join(root, "web/js/store.js"), "utf8");
let ok = 0;
let fail = 0;

function test(nombre, fn) {
  try {
    fn();
    ok += 1;
    console.log(`  ✔ ${nombre}`);
  } catch (e) {
    fail += 1;
    console.log(`  ✖ ${nombre}\n     ${e.message}`);
  }
}

console.log("\nPaletas en el CSS");
for (const pal of ["quantum", "aurora", "obsidian", "crystal"]) {
  test(`la paleta ${pal} tiene versión clara y oscura`, () => {
    assert.match(css, new RegExp(`\\[data-palette="${pal}"\\] \\{`), "falta el bloque claro");
    assert.match(css, new RegExp(`\\[data-palette="${pal}"\\]\\[data-theme="dark"\\] \\{`), "falta el bloque oscuro");
  });
}
test("cada paleta redefine los tokens que usan los componentes", () => {
  // Los más usados en app.css: si falta uno, esa pantalla se queda con el color de otra paleta.
  const claves = ["--bg", "--surface", "--surface-2", "--ink", "--muted", "--line", "--primary", "--on-primary", "--rail-bg", "--rail-ink", "--hero-bg", "--hero-ink", "--tooltip-bg", "--heat-4", "--rate-plot-bg"];
  for (const pal of ["quantum", "aurora", "obsidian", "crystal"]) {
    const bloque = css.slice(css.indexOf(`[data-palette="${pal}"] {`), css.indexOf(`[data-palette="${pal}"][data-theme="dark"] {`));
    for (const k of claves) assert.match(bloque, new RegExp(`${k}:`), `${pal} claro no define ${k}`);
  }
});
test("Obsidian claro mantiene contraste legible en toda la navegación lateral", () => {
  const match = css.match(/\[data-palette="obsidian"\]\[data-theme="light"\]\s*\{([^}]+)\}/);
  assert.ok(match, "falta la variante explícita de navegación para Obsidian claro");
  const vars = Object.fromEntries([...match[1].matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const background = "#efe6d8"; // punto más oscuro del gradiente de navegación clara
  const luminance = (hex) => {
    const rgb = hex.replace("#", "").match(/.{2}/g).map((x) => parseInt(x, 16) / 255).map((x) => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
    return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
  };
  for (const key of ["--rail-ink", "--rail-muted", "--rail-group"]) {
    assert.match(vars[key] || "", /^#[0-9a-f]{6}$/i, `${key} debe ser un color opaco comprobable`);
    const a = luminance(vars[key]), b = luminance(background);
    const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    assert.ok(ratio >= 4.5, `${key} no llega al contraste WCAG AA: ${ratio.toFixed(2)}:1`);
  }
  assert.match(vars["--rail-bg"] || "", /#fffdf9[\s\S]*#efe6d8/i, "el menú debe conservar el gradiente Obsidian claro");
});
test("Nebula no necesita bloque propio (es :root) pero el atributo existe", () => {
  assert.match(theme, /nebula: \{ label: "Nebula"/, "Nebula debe seguir declarada");
  assert.match(css, /--cerrar-bg:/, "el botón de cerrar necesita sus colores");
});
test("cada paleta ajusta el color del botón de cerrar (claro y oscuro)", () => {
  for (const pal of ["quantum", "aurora", "obsidian", "crystal"]) {
    assert.match(css, new RegExp(`\\[data-palette="${pal}"\\] \\{[^}]*--cerrar-bg:`), `${pal} claro sin --cerrar-bg`);
    assert.match(css, new RegExp(`\\[data-palette="${pal}"\\]\\[data-theme="dark"\\] \\{[^}]*--cerrar-bg:`), `${pal} oscuro sin --cerrar-bg`);
  }
});

console.log("\nSelector de apariencia");
test("el botón de la barra abre el panel con un clic (no cicla a ciegas)", () => {
  assert.match(app, /act === "theme"\) \{ ui\.themePanel = !ui\.themePanel; render\(\); \}/, "el clic debe abrir/cerrar el panel");
});
test("el panel ofrece las cinco paletas y los tres modos", () => {
  assert.match(app, /function themePanelMarkup\(/, "falta el panel");
  assert.match(app, /paletteOptions\(\)\.map\(/, "las paletas salen de la lista única");
  assert.match(app, /data-palette-set="\$\{o\.value\}"/, "cada paleta debe ser un botón");
  assert.match(app, /data-theme-set="\$\{id\}"/, "el modo también se elige en el panel");
});
test("un clic en una paleta la aplica y mantiene abierto el panel", () => {
  const inicio = app.indexOf("if (d.paletteSet) {");
  const bloque = app.slice(inicio, app.indexOf("if (d.rateRange)", inicio));
  assert.match(bloque, /store\.saveSettings\(\{ palette: pal \}\)/, "debe persistir la selección");
  assert.doesNotMatch(bloque, /ui\.themePanel = false/, "la elección no debe cerrar el panel");
});
test("la paleta tiene vista previa al pasar el puntero y al enfocar", () => {
  assert.match(app, /app\.addEventListener\("pointerover"/);
  assert.match(app, /app\.addEventListener\("pointerout"/);
  assert.match(app, /app\.addEventListener\("focusin"/);
  assert.match(app, /app\.addEventListener\("focusout"/);
  assert.match(app, /ui\.palettePreview = value \|\| null/);
});
test("la vista previa del tema repinta también los gráficos financieros", () => {
  assert.match(app, /window\.dispatchEvent\(new CustomEvent\("novagest:theme"\)\)/);
  assert.match(readFileSync(join(root, "web/js/financiero.js"), "utf8"), /window\.addEventListener\("novagest:theme"/);
});
test("las fechas Desde y Hasta limitan el calendario al rango y a hoy", () => {
  assert.match(app, /id="reportFrom"[^>]*max="\$\{esc\(ui\.reportTo \|\| todayISO\(\)\)\}"/);
  assert.match(app, /id="reportTo"[^>]*min="\$\{esc\(ui\.reportFrom\)\}"[^>]*max="\$\{todayISO\(\)\}"/);
  assert.match(app, /if \(ui\.reportTo && ui\.reportTo < ui\.reportFrom\) ui\.reportTo = ui\.reportFrom/);
});
test("el Panel usa los tokens de la paleta en el aro, las acciones y las insignias", () => {
  assert.match(css, /\.ring\s*\{[^}]*conic-gradient\(var\(--primary-2\)/s);
  assert.match(css, /\.btn\.glow\s*\{[^}]*var\(--primary\)[^}]*var\(--primary-2\)/s);
  assert.match(css, /\.hero \.plat-chip\s*\{[^}]*var\(--hero-ink\)/s);
  assert.ok(app.includes("dashboard-appearance-chip"));
  assert.ok(app.includes("paletteLabel(paletaActual())"));
  assert.ok(app.includes('themeLabel(store.state.settings.theme || "system")'));
});
test("finanzas usa la paleta global y no conserva un selector paralelo", () => {
  const fin = readFileSync(join(root, "web/js/financiero.js"), "utf8");
  const finCss = readFileSync(join(root, "web/css/financiero.css"), "utf8");
  assert.match(fin, /document\.documentElement\?\.dataset\?\.palette/);
  assert.doesNotMatch(fin, /data-fin-pal|novagest\.fin\.palette|fin-palette-bar/);
  for (const pal of ["nebula", "quantum", "aurora", "obsidian", "crystal"]) {
    for (const mode of ["light", "dark"]) assert.match(finCss, new RegExp(`data-palette="${pal}"\\]\\[data-theme="${mode}"\\] \\.fin-cockpit`));
  }
});
test("el módulo financiero limita las fechas de informe a hoy y respeta el rango", () => {
  const fin = readFileSync(join(root, "web/js/financiero.js"), "utf8");
  assert.match(fin, /id="finDesde"[^>]*max="\$\{esc\(st\.hasta \|\| todayISO\(\)\)\}"/);
  assert.match(fin, /id="finHasta"[^>]*min="\$\{esc\(st\.desde\)\}"[^>]*max="\$\{todayISO\(\)\}"/);
  assert.match(fin, /if \(st\.desde && st\.hasta < st\.desde\) st\.desde = st\.hasta/);
});
test("se puede cerrar tocando fuera y con la ✕", () => {
  assert.match(app, /class="theme-pop-back" data-act="theme-close"/, "falta la capa de cierre");
  assert.match(app, /act === "theme-close"\) \{ ui\.themePanel = false; ui\.palettePreview = null; render\(\); \}/, "la acción de cierre no existe");
  assert.match(app, /class="icon-btn cerrar-btn" data-act="theme-close"/, "la ✕ del panel debe ser la de cerrar");
});
test("el panel se monta en el shell y no rompe el modal", () => {
  assert.match(app, /\$\{ui\.themePanel \? themePanelMarkup\(\) : ""\}/, "el panel no se pinta");
});
test("la paleta se elige también antes de entrar", () => {
  assert.match(app, /data-palette-set="\$\{o\.value\}"[\s\S]{0,200}pantalla|login-theme[\s\S]{0,300}data-palette-set/, "la pantalla de acceso debe permitir cambiar de paleta");
});
test("la paleta se recuerda y se restaura al arrancar", () => {
  assert.match(theme, /export function applyTheme\(doc, theme, palette = "nebula"\)/);
  assert.match(store, /localStorage\.setItem\(PALETTE, s\.palette\)/, "no se guarda en el equipo");
  assert.match(store, /localStorage\.getItem\(PALETTE\)/, "no se restaura");
  assert.match(app, /data-palette-set|palette: paletaActual\(\)/, "Ajustes debe guardar la paleta elegida");
});
test("cambiar solo la apariencia no ensucia la auditoría", () => {
  assert.match(store, /k === "theme" \|\| k === "palette"/, "la paleta debe contar como apariencia");
});

console.log("\nBotón de cerrar distinto");
test("hay un único generador de botón de cerrar", () => {
  assert.match(app, /const botonCerrar = \(extra = "", texto = "Cerrar"\) =>/, "falta el generador único");
});
test("el estilo no se parece a los demás botones", () => {
  const bloque = css.slice(css.indexOf(".btn.cerrar, .btn.ghost.cerrar {"), css.indexOf(".btn.cerrar:focus-visible"));
  assert.match(bloque, /border-radius: 999px/, "debe ser píldora");
  assert.match(bloque, /dashed/, "debe tener borde punteado");
  assert.match(bloque, /--cerrar-bg/, "debe usar su propio color");
  assert.doesNotMatch(bloque, /background: var\(--danger\)/, "el rojo está reservado para lo destructivo");
});
test("la ✕ de las ventanas usa el mismo lenguaje", () => {
  assert.match(css, /\.icon-btn\.cerrar-btn \{/, "falta el estilo de la ✕");
});
test("todas las ventanas y paneles usan el botón nuevo", () => {
  const viejos = app.match(/class="btn(?: ghost)?(?: small)?" data-act="close-modal">Cerrar</g) || [];
  assert.equal(viejos.length, 0, `quedan ${viejos.length} botones de cerrar sin el estilo nuevo`);
  assert.match(app, /class="icon-btn cerrar-btn" data-act="close-modal"/, "la ✕ de los modales debe usar cerrar-btn");
  assert.match(app, /data-act="license-close">Cerrar/, "el panel de licencia también");
});
test("cada ventana tiene una sola ✕ y un solo «Cancelar»", () => {
  // Los botones de cerrar se distinguen por clase: la ✕ lleva cerrar-btn y el
  // pie usa .btn.ghost.cerrar. Así una prueba que pulse «cerrar» no duda entre dos.
  const filas = app.split("<div class=\"modal-h\">").slice(1);
  filas.forEach((fila) => {
    const cabecera = fila.slice(0, fila.indexOf("</div>"));
    const equis = (cabecera.match(/data-act="close-modal"/g) || []).length;
    assert.ok(equis <= 1, `una cabecera de ventana tiene ${equis} botones de cerrar`);
  });
  const cancelar = app.match(/class="btn ghost" data-act="close-modal">Cancelar/g) || [];
  const nuevo = app.match(/class="btn ghost cerrar" data-act="close-modal"/g) || [];
  assert.ok(cancelar.length + nuevo.length >= 10, "faltan botones de cerrar en el pie de las ventanas");
});
test("el botón de cerrar del selector de tema también es el nuevo", () => {
  assert.match(app, /icon-btn cerrar-btn" data-act="theme-close"/);
});

console.log("\nSin conexión");
test("el módulo nuevo entra en el precache", () => {
  assert.match(sw, /"\.\/js\/analytics-ext\.js"/, "falta analytics-ext.js en el SHELL");
});
test("la versión de caché sube al cambiar la interfaz", () => {
  const v = Number((sw.match(/novagest-v(\d+)/) || [])[1] || 0);
  assert.ok(v >= 93, `la caché debe ser ≥ v93, es v${v}`);
});

console.log(`\n${ok} comprobaciones correctas, ${fail} fallidas\n`);
if (fail) process.exit(1);
console.log("Selector de temas y botón de cerrar correctos\n");
