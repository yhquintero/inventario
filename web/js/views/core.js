/**
 * NovaGest · Módulo Core de Vistas (ciclo 2 - modularización)
 * Funciones utilitarias puras y de bajo acoplo extraídas de app.js.
 * Se pueden importar de forma independiente sin depender del DOM completo.
 */

/** Guarda la posición de scroll de la navegación lateral. */
export function rememberSidebarScroll(nav) {
    if (!nav) return;
    try {
        sessionStorage.setItem("novagest.sidebar.scroll", String(nav.scrollTop || 0));
    } catch {}
}

/** Restaura la posición de scroll de la navegación lateral. */
export function restoreSidebarScroll(nav) {
    if (!nav) return;
    try {
        const v = sessionStorage.getItem("novagest.sidebar.scroll");
        if (v) nav.scrollTop = parseInt(v, 10);
    } catch {}
}

/** Devuelve la paleta de colores activa según el atributo data-palette de <html>. */
export function paletaActual() {
    const el = document.documentElement;
    return el ? el.getAttribute("data-palette") || "nebula" : "nebula";
}

/** Devuelve el icono de categoría correspondiente. */
export function categoryIcon(category, size = 18) {
    const map = {
        "Construcción": "🏗️",
        "Cocina": "🍳",
        "Refrigeración": "❄️",
        "Clima": "🌬️",
        "Audio y TV": "📺",
        "Hogar y Muebles": "🪑",
        "Lavado": "🧺",
        "Herramientas": "🔧",
        "Movilidad": "🚗",
        "Iluminación": "💡",
        "Solar / Energía": "☀️",
        "General": "📦",
    };
    return map[category] || "📦";
}

/** Anuncia un mensaje para lectores de pantalla (accesibilidad ARIA live). */
export function announce(text) {
    const el = document.getElementById("live");
    if (el) el.textContent = text;
}

/** Establece el estado de ocupado en la aplicación (cursor de espera). */
export function setBusy(busy, label = "") {
    const app = document.getElementById("app");
    if (!app) return;
    if (busy) {
        app.setAttribute("aria-busy", "true");
        if (label) app.setAttribute("aria-label", label);
    } else {
        app.removeAttribute("aria-busy");
        app.removeAttribute("aria-label");
    }
}

/** Muestra un toast (notificación temporal) en la parte inferior de la pantalla. */
export function toast(msg, kind = "", repintar = true) {
    // Implementación ligera: se extiende desde app.js si existe toast global
    if (window.toast) return window.toast(msg, kind, repintar);
    const el = document.createElement("div");
    el.className = `toast ${kind}`;
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
}

/** Aplica el tema claro/oscuro al documento. */
export function applyTheme() {
    // Implementación ligera; se extiende desde app.js si existe applyTheme global
    if (window.applyTheme) return window.applyTheme();
}

/** Resuelve el tema local (claro/oscuro/sistema) según preferencia guardada. */
export function resolveThemeLocal(pref) {
    const p = pref || "system";
    if (p === "dark") return "dark";
    if (p === "light") return "light";
    try {
        return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    } catch {
        return "light";
    }
}

/** Vigila cambios en el tema del sistema y los aplica. */
export function vigilarTemaDelSistema() {
    try {
        const media = window.matchMedia("(prefers-color-scheme: dark)");
        const handler = () => {
            // Se extiende desde app.js si existe
            if (window.vigilarTemaDelSistema) window.vigilarTemaDelSistema();
        };
        media.addEventListener?.("change", handler);
        return () => media.removeEventListener?.("change", handler);
    } catch {
        return () => {};
    }
}

/** Establece el tamaño de texto (normal/grande/muy-grande). */
export function setTexto(size) {
    const el = document.documentElement;
    if (!el) return;
    el.setAttribute("data-texto", size);
    try {
        el.style.setProperty("--texto-zoom", size === "grande" ? "1.08" : size === "muy-grande" ? "1.16" : "1");
    } catch {}
}

/** Navega a una ruta de la aplicación. */
export function navTo(route) {
    if (window.location) {
        window.location.hash = route;
    }
}

/** Devuelve la fecha del último dato disponible. */
export function lastDataDate() {
    try {
        const s = sessionStorage.getItem("novagest.lastDataDate");
        return s ? new Date(s) : null;
    } catch {
        return null;
    }
}

/** Genera un elemento miniatura (thumb) para una categoría. */
export function thumb(p, size = 40) {
    const c = categoryIcon(p?.categoria || "General", size);
    return `<div class="thumb ph" style="width:${size}px;height:${size}px;font-size:${size * 0.7}px">${c}</div>`;
}

/** Indica si el modo kiosco está activo. */
export function kioscoActivo() {
    return document.documentElement.getAttribute("data-kiosk") === "1";
}

/** Acceso seguro a localStorage (modo privado). */
export function safeStorage() {
    try {
        const test = "__novagest_test__";
        localStorage.setItem(test, test);
        localStorage.removeItem(test);
        return localStorage;
    } catch {
        return null;
    }
}

/** Pinta la interfaz de modo kiosco. */
export function pintarKiosco() {
    // Implementación ligera; se extiende desde app.js
    if (window.pintarKiosco) return window.pintarKiosco();
}

/** Establece el modo kiosco encendido/apagado. */
export function setKiosco(on) {
    const el = document.documentElement;
    if (on) el.setAttribute("data-kiosk", "1");
    else el.removeAttribute("data-kiosk");
}

/** Genera el marcado de la barra de kiosco. */
export function kioskBarMarkup() {
    return `
    <div class="kiosk-bar">
        <div class="kiosk-reloj" id="kiosk-reloj"></div>
        <div class="kiosk-nav">
            <button class="kiosk-btn" data-act="pos">Vender</button>
            <button class="kiosk-btn" data-act="inventory">Inventario</button>
            <button class="kiosk-btn" data-act="cuadre">Cuadre</button>
        </div>
        <div class="kiosk-hint">NovaGest · Modo mostrador</div>
    </div>`;
}

/** Indica si hay datos simulados (demo). */
export function hasSimulatedData() {
    try {
        return sessionStorage.getItem("novagest.demo") === "1";
    } catch {
        return false;
    }
}

/** Entradas de demo en vivo. */
export function demoEntriesLive() {
    return [];
}

/** Genera el shell (estructura base) de la aplicación. */
export function shell(body) {
    return `<div class="app">${body || ""}</div>`;
}
