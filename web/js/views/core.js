/**
 * NovaGest · Módulo Core de Vistas (ciclo 2 - modularización)
 *
 * Utilidades de bajo acoplo que no dependen del estado de la aplicación.
 * Las que sí dependen de `ui`, `store` o `render()` (toast, navTo, applyTheme,
 * kiosco, hasSimulatedData…) viven en app.js a propósito, para no duplicarlas.
 */

import { CATEGORIES } from "../calc.js";
import { systemPrefersDark } from "../theme.js";

/* ── Scroll de la navegación lateral ─────────────────────────────────────── */

let sidebarScrollTop = 0;

/** Guarda la posición de scroll de la navegación lateral. */
export function rememberSidebarScroll(nav) {
    if (nav) sidebarScrollTop = nav.scrollTop;
    return sidebarScrollTop;
}

/** Restaura la posición guardada y la mantiene al día mientras se desplaza. */
export function restoreSidebarScroll(nav) {
    if (!nav) return;
    nav.addEventListener?.("scroll", (event) => {
        if (nav.isConnected === false) return;
        const scroller = event.currentTarget || event.target;
        if (scroller) sidebarScrollTop = scroller.scrollTop;
    }, { passive: true });
    nav.scrollTop = sidebarScrollTop;
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => {
        if (nav.isConnected !== false) nav.scrollTop = sidebarScrollTop;
    });
}

/** Mantiene el elemento actual visible desplazando solo la barra lateral. */
export function revealActiveSidebarItem(nav) {
    const active = nav?.querySelector?.('a.active[aria-current="page"]');
    if (!active || !nav.getBoundingClientRect || !active.getBoundingClientRect) return false;
    const box = nav.getBoundingClientRect(), item = active.getBoundingClientRect();
    if (!box.height || !item.height) return false; // el menú puede estar oculto en móvil
    const margin = 8;
    if (item.top < box.top + margin) nav.scrollTop += item.top - box.top - margin;
    else if (item.bottom > box.bottom - margin) nav.scrollTop += item.bottom - box.bottom + margin;
    sidebarScrollTop = nav.scrollTop;
    return true;
}

/* ── Categorías ─────────────────────────────────────────────────────────── */

const CATEGORY_ICON_MARKUP = {
    sun: `<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>`,
    cook: `<path d="M4 10h16l-1.4 9H5.4L4 10Z"/><path d="M3 10h18M7 6c0-1 1-1 1-2m4 2c0-1 1-1 1-2m4 2c0-1 1-1 1-2"/>`,
    snow: `<path d="M12 2v20M3.34 7l17.32 10M20.66 7 3.34 17"/><path d="M12 6 8 4m4 2 4-2m-4 12-4 2m4-2 4 2M7.7 9.5 4 9m3.7.5-1.2-3.7m9.8 8.7 3.7.5m-3.7-.5 1.2 3.7m0-9.2L20 9m-3.7.5 1.2-3.7M7.7 14.5 4 15m3.7-.5-1.2 3.7"/>`,
    air: `<path d="M3 7h12a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3 3M4 17h7a3 3 0 1 1-3 3"/>`,
    media: `<rect x="3" y="4" width="18" height="13" rx="2"/><path d="m8 21 4-4 4 4M7 9h.01M10 9h.01M13 9h.01M16 9h.01M7 12h10"/>`,
    chair: `<path d="M7 12V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v6M5 12h14v5H5zM7 17l-1 4m12-4 1 4"/>`,
    washer: `<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M8 6h.01M11 6h.01M15 6h2"/>`,
    tools: `<path d="M14.5 6.5a5 5 0 0 0-6.7 6.7l-4.5 4.5a2 2 0 0 0 2.8 2.8l4.5-4.5a5 5 0 0 0 6.7-6.7l-3 3-3.3-3.3 3.5-2.5Z"/>`,
    building: `<path d="M3 21V8l9-5 9 5v13M8 21v-7h8v7M7 9h.01M12 9h.01M17 9h.01M7 12h.01M17 12h.01"/>`,
    bike: `<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="m6 17 4-8h4l4 8m-8-8 4 8h-4m1-11h3"/>`,
    bulb: `<path d="M9 18h6m-5 3h4m-5-6a7 7 0 1 1 6 0c-.7.5-1 1.2-1 2H9c0-.8-.3-1.5-1-2Z"/><path d="M12 2v1m8 7h-1M5 10H4m13-5-.7.7M7 5l-.7-.7"/>`,
    box: `<path d="m3 7 9-4 9 4-9 4-9-4Z"/><path d="M3 7v10l9 4 9-4V7M12 11v10m-4-12 9-4"/>`,
    health: `<path d="M12 21s-8-4.8-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.2-8 11-8 11Z"/><path d="M8 12h2l1-2 2 4 1-2h2"/>`,
    office: `<path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5"/>`,
    sport: `<circle cx="12" cy="12" r="9"/><path d="m7 4 3 4-2 4 4 3 4-2 3 4M3 11l5 1m7-8-2 4 4 2 4-2"/>`,
    beauty: `<path d="M12 3c-3 4-6 7-6 11a6 6 0 0 0 12 0c0-4-3-7-6-11Z"/><path d="M9 15c0 2 1 3 3 3"/>`,
    auto: `<path d="m5 11 2-5h10l2 5 2 2v5h-2v-2H5v2H3v-5l2-2Z"/><path d="M5 11h14M6 14h.01M18 14h.01"/>`,
    garden: `<path d="M12 21V9m0 5C7 14 4 11 4 6c5 0 8 3 8 8Zm0-3c0-5 3-8 8-8 0 5-3 8-8 8Z"/>`,
    pets: `<path d="M8 11c1.2 0 2-1.4 2-3S9.2 5 8 5 6 6.4 6 8s.8 3 2 3Zm8 0c1.2 0 2-1.4 2-3s-.8-3-2-3-2 1.4-2 3 .8 3 2 3ZM5 15c-1.2 0-2 1-2 2s.8 2 2 2 2-1 2-2-.8-2-2-2Zm14 0c-1.2 0-2 1-2 2s.8 2 2 2 2-1 2-2-.8-2-2-2ZM12 12c-3 0-5 3-5 5 0 2 2 3 5 3s5-1 5-3c0-2-2-5-5-5Z"/>`,
    package: `<path d="m3 7 9-4 9 4-9 4-9-4Zm0 0v10l9 4 9-4V7M12 11v10m-4-12 9-4"/><path d="M7 5l9 4"/>`,
};

/** Icono SVG de una categoría del catálogo. */
export function categoryIcon(category, size = 18) {
    const key = (CATEGORIES[category] || CATEGORIES.General).icon;
    return `<svg class="category-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CATEGORY_ICON_MARKUP[key] || CATEGORY_ICON_MARKUP.box}</svg>`;
}

/* ── Almacenamiento y tema ───────────────────────────────────────────────── */

/** Acceso a localStorage sin romper en modo privado. */
export function safeStorage() {
    try { return window.localStorage; } catch { return undefined; }
}

/** Tema resuelto (claro/oscuro) según la preferencia guardada y el sistema. */
export function resolveThemeLocal(pref) {
    const p = pref || "system";
    if (p === "dark") return "dark";
    if (p === "light") return "light";
    return systemPrefersDark(window) ? "dark" : "light";
}
