/**
 * Tema y tamaño de letra de la Web — A-18 / V-07.
 *
 * Dos ejes independientes:
 *
 *  - **Modo**: Automático (sigue al sistema en vivo), Claro u Oscuro. Decide si se pinta la
 *    paleta clara u oscura.
 *  - **Paleta**: Nebula (la de siempre) o una de las cuatro familias de la casa —
 *    **Quantum 🌌**, **Aurora 🔮**, **Obsidian 🥂** y **Crystal 💎**. Cada familia tiene su
 *    versión clara y oscura, así que cualquier combinación de modo + paleta es válida.
 *
 * Aquí van las decisiones puras (qué tema toca, qué paleta, etiqueta, icono, color de barra y
 * cuánto se agranda el texto); el DOM lo toca `app.js`. Se prueban en `tools/test_tema.mjs`.
 */

/** Clave del navegador donde se recuerda el tamaño de letra elegido. */
export const TEXT_KEY = "novagest.texto";

/** Temas posibles, con su nombre en español para la pantalla de Ajustes. */
export const THEMES = {
  system: { label: "Automático (sigue al sistema)", icon: "◐" },
  light: { label: "Claro", icon: "☀" },
  dark: { label: "Oscuro", icon: "☾" },
};

/** Orden del botón de la barra superior: un toque, el siguiente modo. */
export const THEME_ORDER = ["system", "light", "dark"];

/**
 * Paletas de la casa (V-07). Cada una tiene su pareja clara/oscura en `app.css`
 * (`[data-palette="quantum"][data-theme="light"]`). El icono y el color de la barra del
 * navegador viajan con la paleta para que el selector se vea igual en todas las pantallas.
 */
export const PALETTES = {
  nebula: { label: "Nebula", icon: "✦", hint: "Violeta y esmeralda (la de siempre)", color: { light: "#f4f6ff", dark: "#0e1330" }, grad: ["#574be0", "#34d399"] },
  quantum: { label: "Quantum", icon: "🌌", hint: "Cian eléctrico y violeta profundo", color: { light: "#f1fbff", dark: "#04121f" }, grad: ["#0891b2", "#7c3aed"] },
  aurora: { label: "Aurora", icon: "🔮", hint: "Verde jade y rosa boreal", color: { light: "#f4fff9", dark: "#07160f" }, grad: ["#0d9488", "#db2777"] },
  obsidian: { label: "Obsidian", icon: "🥂", hint: "Negro carbón y oro champán", color: { light: "#faf7f1", dark: "#0d0d10" }, grad: ["#b45309", "#eab308"] },
  crystal: { label: "Crystal", icon: "💎", hint: "Azul hielo y cristal luminoso", color: { light: "#f3f7ff", dark: "#0b1220" }, grad: ["#2563eb", "#22d3ee"] },
};

/** Orden de las paletas en el selector (una vuelta completa = cinco toques). */
export const PALETTE_ORDER = ["nebula", "quantum", "aurora", "obsidian", "crystal"];

/** Normaliza la paleta guardada; cualquier valor raro (o vacío) cae en Nebula. */
export function normalizePalette(pref) {
  return Object.hasOwn(PALETTES, pref) ? pref : "nebula";
}

/** ¿Esta paleta es oscura de por sí? (sirve para elegir el icono y el borde del selector). */
export function paletteIsDark(pref, resolvedTheme) {
  return resolvedTheme === "dark";
}

/** Etiqueta de la paleta para menús y Ajustes. */
export function paletteLabel(pref) {
  return PALETTES[normalizePalette(pref)].label;
}

/** Icono de la paleta (Quantum 🌌, Aurora 🔮, Obsidian 🥂, Crystal 💎). */
export function paletteIcon(pref) {
  return PALETTES[normalizePalette(pref)].icon;
}

/** Siguiente paleta del ciclo: Nebula → Quantum → Aurora → Obsidian → Crystal → Nebula. */
export function nextPalette(pref) {
  const i = PALETTE_ORDER.indexOf(normalizePalette(pref));
  return PALETTE_ORDER[(i + 1) % PALETTE_ORDER.length];
}

/** Lista para el selector: `{value, label, icon, hint, grad}`. */
export function paletteOptions() {
  return PALETTE_ORDER.map((value) => {
    const p = PALETTES[value];
    return { value, label: p.label, icon: p.icon, hint: p.hint, grad: p.grad };
  });
}

/**
 * Tamaños de letra. El `zoom` se aplica a la página entera: agranda texto, iconos y controles
 * a la vez, que es lo que necesita quien no ve bien, sin romper las columnas.
 */
export const TEXT_SIZES = {
  normal: { label: "Normal", zoom: 1 },
  grande: { label: "Grande", zoom: 1.08 },
  "muy-grande": { label: "Muy grande", zoom: 1.16 },
};

/** Normaliza la preferencia guardada (cualquier cosa rara cae en «Automático»). */
export function normalizeTheme(pref) {
  return Object.hasOwn(THEMES, pref) ? pref : "system";
}

/** ¿Qué tema se pinta? `systemDark` es lo que dice el sistema operativo. */
export function resolveTheme(pref, systemDark = false) {
  const p = normalizeTheme(pref);
  if (p === "dark") return "dark";
  if (p === "light") return "light";
  return systemDark ? "dark" : "light";
}

/** Nombre del tema para la pantalla de Ajustes. */
export function themeLabel(pref) {
  return THEMES[normalizeTheme(pref)].label;
}

/** Icono del botón de la barra superior. */
export function themeIcon(pref) {
  return THEMES[normalizeTheme(pref)].icon;
}

/** Siguiente tema del ciclo: automático → claro → oscuro → automático. */
export function nextTheme(pref) {
  const i = THEME_ORDER.indexOf(normalizeTheme(pref));
  return THEME_ORDER[(i + 1) % THEME_ORDER.length];
}

/** Normaliza el tamaño de letra (cualquier cosa rara cae en «Normal»). */
export function normalizeTextSize(size) {
  return Object.hasOwn(TEXT_SIZES, size) ? size : "normal";
}

/** Datos del tamaño de letra: clave, nombre y factor. */
export function resolveTextSize(size) {
  const key = normalizeTextSize(size);
  return { key, ...TEXT_SIZES[key] };
}

/** Lista de tamaños para el desplegable de Ajustes. */
export function textSizeOptions() {
  return Object.entries(TEXT_SIZES).map(([value, v]) => ({ value, label: v.label }));
}

/** Lee el tamaño guardado; si el navegador no deja leer, «Normal». */
export function readTextSize(storage) {
  try {
    return normalizeTextSize(storage?.getItem(TEXT_KEY));
  } catch {
    return "normal";
  }
}

/** Guarda el tamaño elegido y devuelve el que queda. */
export function writeTextSize(storage, size) {
  const key = normalizeTextSize(size);
  try {
    if (key === "normal") storage?.removeItem(TEXT_KEY);
    else storage?.setItem(TEXT_KEY, key);
  } catch {
    /* modo privado: se aplica solo en esta sesión */
  }
  return key;
}

/** Colores de la barra del navegador/sistema (`<meta name="theme-color">`) por tema resuelto. */
export const THEME_COLORS = {
  light: "#f4f6ff",
  dark: "#0e1330",
};

/** Color de barra del navegador para el tema resuelto (`light` o `dark`), con paleta opcional. */
export function themeMetaColor(resolvedTheme, palette = "nebula") {
  const p = PALETTES[normalizePalette(palette)];
  return resolvedTheme === "dark" ? p.color.dark : p.color.light;
}

/**
 * Pinta el tema en el documento: `<html data-theme>` (claro/oscuro), `<html data-palette>`
 * (familia), la clase `.dark`, `color-scheme` y `<meta name="theme-color">`.
 *
 * Devuelve el modo resuelto. Sin documento (pruebas, vistas previas) no lanza.
 */
export function applyTheme(doc, theme, palette = "nebula") {
  const resolved = theme === "dark" ? "dark" : "light";
  const pal = normalizePalette(palette);
  const el = doc?.documentElement;
  if (!el) return resolved;
  if (el.dataset) {
    el.dataset.theme = resolved;
    el.dataset.palette = pal;
  }
  if (el.classList && typeof el.classList.toggle === "function") el.classList.toggle("dark", resolved === "dark");
  if (el.style && typeof el.style.setProperty === "function") el.style.setProperty("color-scheme", resolved);
  const meta = typeof doc.querySelector === "function" ? doc.querySelector('meta[name="theme-color"]') : null;
  if (meta && typeof meta.setAttribute === "function") meta.setAttribute("content", themeMetaColor(resolved, pal));
  return resolved;
}

/** Pinta el tamaño de letra (`<html data-texto="grande">` y la variable del zoom). */
export function applyTextSize(doc, size) {
  const r = resolveTextSize(size);
  const el = doc?.documentElement;
  if (!el) return r;
  el.dataset.texto = r.key;
  // Un documento mínimo (pruebas, vistas previas) puede no traer `style`.
  if (el.style && typeof el.style.setProperty === "function") el.style.setProperty("--texto-zoom", String(r.zoom));
  return r;
}

/**
 * Escucha los cambios de tema del sistema.
 *
 * Devuelve la función para dejar de escuchar. Si el navegador es antiguo y no trae
 * `addEventListener` en el `MediaQueryList`, no pasa nada: se queda el tema del arranque.
 */
export function watchSystemTheme(media, onChange) {
  if (!media || typeof media.addEventListener !== "function") return () => {};
  const aviso = () => onChange(Boolean(media.matches));
  media.addEventListener("change", aviso);
  return () => media.removeEventListener("change", aviso);
}

/** El sistema dice que ahora prefiere oscuro (con reserva para navegadores sin `matchMedia`). */
export function systemPrefersDark(win) {
  const media = win?.matchMedia?.("(prefers-color-scheme: dark)");
  return Boolean(media?.matches);
}
