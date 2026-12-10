import { csvCell } from "./csv-safe.js";
import { favoritesFor, toggleFavorite } from "./favorites.js";
import { pinModalBars } from "./modal-layout.js";
import { mountCoach, clearCoach } from "./coach.js";
import { monitorBoot } from "./boot-diagnostics.js";
import { store, warehouseIcon, warehouseProvince, WAREHOUSE_ICON_OPTIONS, CUBA_PROVINCES, TOTAL_MUNICIPIOS } from "./store.js";
import { api, setLicenseErrorHandler } from "./api.js";
import { LicenseManager } from "./license.js";
import qrcode from "../vendor/qrcode.mjs";
import { applyTips, initTooltips, startTour, tourSeen, openPalette, animateCounters, NAV_TIPS } from "./ux.js";
import {
  addDays, can, CATEGORIES, ROLE_LABELS, ROLE_ORDER, cup, CURRENCIES, cuadreCalc, formatDate, inRange, normName, reportPeriodRange, stockAtStart,
  qty, round2, todayISO, usd, validatePassword, validateProduct, weekday, weekRange,
  parseValuesText, summarizeRows, STATUS_LABEL, VALUE_FIELDS,
  normalizeBarcode, creditPending, creditStatus, reorderSuggestions, reorderSummary,
} from "./calc.js";
import { moneyIn } from "./ipv.js";
import { montarFinanzas, ocultarNumerosBancarios } from "./financiero.js";
import { IT_SERVICE_CATALOG, IT_SERVICE_CATEGORIES } from "./service-catalog.js";
import { categoryBreakdown, compactNumber, heatLevel, heatmapCsv, heatmapGrid, heatmapSummary, niceTicks } from "./charts.js";
import { buildRateSeries, buildRateChanges, rateSource, RATE_CHART_CURRENCIES } from "./rate-chart.js";
import { LEGAL_DOCS, LEGAL_KEYS, LEGAL_CAMPOS, LEGAL_CAMPOS_LARGOS, legalFooter, legalLinks, rellenarLegal } from "./legal.js";
import { consentBanner, setConsent, resetConsent } from "./consent.js";
import { findSaleByCode, saleTicket, ticketCode, ticketTotals, verifyTicket } from "./ticket.js";
import { quickSalePlan, quickSaleLabel, quickSaleSummary } from "./quick-sale.js";
import { buildSheet, sheetFileName } from "./xlsx-export.js";
import { alertsSummary, alertSignature, severityLabel, shouldNotify, sortAlerts, stockAlerts } from "./alerts.js";
import { KIOSK_ACTIONS, canFullscreen, kioskClock, kioskHint, readKiosk, writeKiosk } from "./kiosk.js";
import { monthKey, monthLabel, monthlyCsv, monthlyReport, shiftMonth, variationText } from "./monthly.js";
import {
  agrupar as agruparEntradas, buscar as buscarGlobal, construirIndice, GRUPO_POR_TIPO,
  pieDeBusqueda, resaltarHTML,
} from "./search.js";
import {
  motivo as motivoPrevision, previsionCompra, previsionCsv, resumenPrevision,
  TENDENCIAS as TENDENCIAS_PREVISION, URGENCIAS as URGENCIAS_PREVISION, listaCompraTexto,
} from "./forecast.js";
import {
  OBJETIVO_DEFECTO, ESTADOS_MARGEN, objetivoMargen, filasMargen, resumenMargen,
  historialProducto, evolucionCostos, textoMargenes, margenCsv, avisoMargen, fmtPct,
} from "./margin.js";
import {
  resumenAmpliado, tarjetasDashboard, cestaConjunta, ritmoDelMes, semanasComparadas, desgloseCsv,
} from "./analytics-ext.js";
import {
  applyTextSize, applyTheme as aplicarTemaDocumento, nextTheme, nextPalette, paletteIcon, paletteLabel,
  paletteOptions, PALETTE_ORDER, readTextSize, systemPrefersDark, textSizeOptions, themeIcon,
  themeLabel, watchSystemTheme, writeTextSize,
} from "./theme.js";

// ═══════════════════════════════════════════════════════════════════════════════
// Ciclo 2 — Módulos de vistas modularizadas (web/js/views/)
// ══════════════════════════════════════════════════════════════════════════════
import {
  rememberSidebarScroll, restoreSidebarScroll, paletaActual, categoryIcon, announce,
  setBusy, toast, applyTheme, resolveThemeLocal, vigilarTemaDelSistema, setTexto,
  navTo, lastDataDate, thumb, kioscoActivo, safeStorage, pintarKiosco, setKiosco,
  kioskBarMarkup, hasSimulatedData, demoEntriesLive, shell,
} from "./views/core.js";

import {
  motionExpand, motionCollapse,
  fabSpring, fabStopPulse,
  canvasDepth, canvasGlow, barProgressive,
  materialYou, materialYouDynamic,
  widgetMini,
  notifProgreso, notifActualizar,
  iconAdaptive, iconSpin, iconSuccess,
  hapticTap, hapticLong, hapticStop,
  kpiTrend,
  nebulaLive,
  heatRow, heatBadge,
  commandPalette,
  kioskoCinema,
  paletteExtra,
  accentNeon, verificarContraste,
} from "./views/nebula-ui.js";

const $ = (sel, root = document) => root.querySelector(sel);
const app = document.getElementById("app");
try {
  let bootStorage = null;
  try { bootStorage = window.sessionStorage; } catch {}
  monitorBoot({ storage: bootStorage, document, window, navigator, cacheStorage: window.caches });
} catch (err) {
  console.warn("[NovaGest] No se pudo activar el diagnóstico de arranque:", err);
}
/** Versión única de NovaGest (Web · Android · Servidor). Visible en Ajustes → Acerca de. */
export const APP_VERSION = "1.1.0";

const routes = {
  home: { title: "Panel", icon: "⌂", perm: null, group: "General" },
  inventory: { title: "Inventario", icon: "▣", perm: "INVENTORY_VIEW", group: "Operación", search: true },
  services: { title: "Servicios", icon: "🧰", perm: "INVENTORY_VIEW", group: "Operación" },
  warehouses: { title: "Almacenes", icon: "🏬", perm: "WAREHOUSE_VIEW", group: "Operación", search: true },
  importValues: { title: "Importar valores", icon: "📥", perm: "VALUES_IMPORT", group: "Operación", search: true },
  movements: { title: "Movimientos", icon: "⇄", perm: "MOVEMENT_VIEW", group: "Operación", search: true },
  pos: { title: "Venta rápida", icon: "🛒", perm: "MOVEMENT_CREATE", group: "Operación", search: true },
  customers: { title: "Clientes y fiados", icon: "🤝", perm: "CUSTOMER_VIEW", group: "Operación", search: true },
  suppliers: { title: "Proveedores", icon: "🚚", perm: "WAREHOUSE_VIEW", group: "Operación", search: true },
  contracts: { title: "Contratos imprimibles", icon: "📄", perm: "CUSTOMER_VIEW", group: "Operación" },
  cuadre: { title: "Cuadre diario", icon: "☰", perm: "CUADRE_VIEW", group: "Operación" },
  weekly: { title: "Informe semanal", icon: "▤", perm: "WEEKLY_VIEW", group: "Análisis" },
  analytics: { title: "Análisis y metas", icon: "📈", perm: "REPORTS_VIEW", group: "Análisis" },
  reports: { title: "Comprobación", icon: "▦", perm: "REPORTS_VIEW", group: "Análisis", search: true },
  monthly: { title: "Informe mensual", icon: "🗓", perm: "REPORTS_VIEW", group: "Análisis" },
  forecast: { title: "Previsión de compra", icon: "🧮", perm: "REPORTS_VIEW", group: "Análisis", search: true },
  margins: { title: "Costos y márgenes", icon: "📊", perm: "REPORTS_VIEW", group: "Análisis", search: true },
  history: { title: "Historial precios", icon: "↻", perm: "HISTORY_VIEW", group: "Análisis", search: true },
  finance: { title: "Monedas", icon: "$", perm: "REPORTS_FINANCIAL", group: "Análisis" },
  finanzas: { title: "Económico y financiero", icon: "💰", perm: "REPORTS_FINANCIAL", group: "Análisis" },
  fichas: { title: "Fichas de costo · IPV", icon: "▤", perm: "IPV_VIEW", group: "Análisis", search: true },
  legal: { title: "Información legal", icon: "§", perm: null, group: "Sistema", hidden: true },
  verificar: { title: "Verificar ticket", icon: "✅", perm: "MOVEMENT_VIEW", group: "Sistema" },
  trash: { title: "Papelera", icon: "🗑", perm: "TRASH_VIEW", group: "Sistema", search: true },
  users: { title: "Usuarios", icon: "☺", perm: "USERS_VIEW", group: "Sistema" },
  audit: { title: "Auditoría", icon: "◉", perm: "AUDIT_VIEW", group: "Sistema", search: true },
  backup: { title: "Copias", icon: "⇩", perm: "BACKUP_MANAGE", group: "Sistema" },
  operations: { title: "Centro de operaciones", icon: "◈", perm: "WAREHOUSE_CLEAR", group: "Sistema" },
  settings: { title: "Ajustes", icon: "⚙", perm: null, group: "Sistema" },
  // Panel de gestión de la licencia (se abre desde 🔐 o desde Ajustes → Licencia; no va en el menú)
  license: { title: "Licencia de uso", icon: "🔐", perm: null, group: "Sistema", hidden: true },
};

let sidebarScrollTop = 0;
function rememberSidebarScroll(nav = $(".rail nav")) {
  if (nav) sidebarScrollTop = nav.scrollTop;
  return sidebarScrollTop;
}
function restoreSidebarScroll(nav) {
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

let ui = {
  route: "home", q: "", filter: "TODOS", cat: "TODAS", period: "semanal", reportDate: "", reportFrom: "", reportTo: "", reportWarehouse: null, modal: null, toast: null, palettePreview: null,
  dashboardRange: "7d", dashboardMetric: "sales", dashboardType: "line",
  dashboardCompare: (() => { try { return localStorage.getItem("novagest.dashboardCompare") === "1"; } catch { return false; } })(),
  railHidden: false, drawer: false, recover: false, question: null, cuadreDate: null, weekDate: null, movDate: "", sort: "name", themePanel: false,
  /** Filas de Movimientos pintadas en pantalla; el resto se añaden con «Mostrar más». */
  movLimit: 250,
  histTab: "precios", rateChartRange: "all", rateChartSource: "all", rateChartMode: "daily", rateChartCurrencies: ["USD", "EUR", "MLC"],
  whTab: "almacenes", whKind: "TODOS", whFilter: "", whProvince: "", whDetail: null, pdfWarehouseId: null, iv: null, whMunicipalClearIds: null, whMunicipalDeleteIds: null,
  license: {
    status: null, loading: true, error: null, key: "", activating: false, info: null, infoLoaded: false,
    lastGenerated: null, tab: "estado", expand: false, infoTried: false,
    requests: null, counts: null, reqFilter: "TODAS", reqName: "", reqPhone: "", reqTerm: "MES", reqConsent: false,
    genClient: "", genPhone: "", genTerm: "ANIO", genRequest: null,
  },
  verifyResult: null, verifyText: "", busy: false, modalReturn: null, _hadModal: false,
  custTab: "clientes", customerShowArchived: false, bulkCustomerRows: 5, contractDraft: {},
  invoiceAccounts: [],
  forecastCobertura: null, forecastPlazo: null, forecastTodos: false,
  margenObjetivo: null, margenSoloBajos: false, margenHist: null,
  fichaTab: "fichas", fichaSel: null, fichaEdit: null, fichaShowTrash: false, legalDoc: "aviso", legalData: null,
};

/** Datos legales públicos del negocio (Ajustes → Datos legales; /api/legal). */
async function fetchLegal() {
  if (ui.legalData !== null) return ui.legalData;
  try {
    const r = await fetch("/api/legal", { headers: { "X-CP": "1" } });
    const d = await r.json();
    ui.legalData = d.legal || {};
  } catch { ui.legalData = {}; }
  return ui.legalData;
}

/** ¿Estamos en una pantalla previa al acceso (licencia/login)? Ahí no hay barra superior. */
const enPantallaDeAcceso = () => !!$(".login-wrap") && !$(".topbar");

/**
 * Botón de cerrar único del proyecto (V-08): píldora grafito con borde punteado.
 * `extra` añade atributos (por ejemplo `data-x`), nunca la clase ni el texto.
 */
const botonCerrar = (extra = "", texto = "Cerrar") => `<button type="button" class="btn ghost cerrar" data-act="close-modal"${extra ? ` ${extra}` : ""}>${texto}</button>`;

const role = () => store.state.session?.role;

/**
 * Paleta elegida (V-07): Nebula, Quantum, Aurora, Obsidian o Crystal.
 *
 * `function` y no `const` a propósito: se iza, así la barra superior y el arranque
 * pueden usarla sin depender del orden de evaluación del módulo.
 */
function paletaActual() {
  return ui.palettePreview || store.state.settings?.palette || "nebula";
}
const allowed = (perm) => !perm || can(role(), perm);
const has = (text, q) => normName(text).includes(normName(q));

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
function categoryIcon(category, size = 18) {
  const key = (CATEGORIES[category] || CATEGORIES.General).icon;
  return `<svg class="category-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CATEGORY_ICON_MARKUP[key] || CATEGORY_ICON_MARKUP.box}</svg>`;
}

/**
 * Anuncia un mensaje a los lectores de pantalla (W-09).
 *
 * La región `#live` vive fuera de `#app`, así que sobrevive a los repintados:
 * un aviso de «procesando» no se pierde cuando la vista se vuelve a dibujar.
 */
function announce(text) {
  const el = document.getElementById("live");
  if (!el) return;
  el.textContent = "";
  setTimeout(() => { el.textContent = String(text ?? ""); }, 30);
}

/** Marca la app como ocupada mientras corre una operación larga (W-09). */
function setBusy(busy, label = "") {
  ui.busy = !!busy;
  app.setAttribute?.("aria-busy", busy ? "true" : "false");
  if (busy && label) announce(`${label}…`);
}

/**
 * Muestra un aviso. `repintar = false` deja el aviso en `ui.toast` SIN pintar:
 * sirve cuando justo después va a haber un `render()` por otro camino (p. ej.
 * `saveSettings({ theme })` emite y repinta), para no pintar dos veces seguidas.
 */
function toast(msg, kind = "", repintar = true) {
  announce(msg);
  ui.toast = { msg, kind };
  if (repintar) render();
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { ui.toast = null; render(); }, 3200);
}

/**
 * Pinta el tema y el tamaño de letra elegidos (A-18).
 *
 * «Automático» sigue al sistema y se actualiza en vivo: la escucha del cambio se engancha una
 * sola vez al arrancar (`vigilarTemaDelSistema`).
 */
function applyTheme() {
  const t = store.state.settings.theme || "system";
  aplicarTemaDocumento(document, resolveThemeLocal(t), paletaActual());
  applyTextSize(document, ui.textSize || readTextSize(safeStorage()));
}


/**
 * Selector de temas: un panel pequeño que se abre con el icono de la barra.
 *
 * Con **un clic** se elige cualquiera de las cuatro familias y, debajo, el modo
 * (Automático · Claro · Oscuro). El panel se abre sobre la interfaz sin recargar
 * y solo se cierra con la ✕ o tocando fuera. Las muestras permiten previsualizar al pasar el puntero.
 */
function themePanelMarkup() {
  const paleta = paletaActual();
  const modo = store.state.settings.theme || "system";
  return `<div class="theme-pop-back" data-act="theme-close"></div>
    <div class="theme-pop" role="dialog" aria-label="Apariencia" id="themePop">
      <div class="theme-pop-h"><b>Apariencia</b><button type="button" class="icon-btn cerrar-btn" data-act="theme-close" aria-label="Cerrar el selector de tema">✕</button></div>
      <div class="theme-pop-k">Paleta</div>
      <div class="theme-grid" role="group" aria-label="Paleta de colores">
        ${paletteOptions().map((o) => `<button type="button" class="theme-swatch${paleta === o.value ? " on" : ""}" data-palette-set="${o.value}" aria-pressed="${paleta === o.value}" title="${esc(o.label)} · ${esc(o.hint)}">
          <span class="theme-swatch-dot sw-${o.value}">${o.icon}</span>
          <span class="theme-swatch-name">${esc(o.label)}</span>
        </button>`).join("")}
      </div>
      <div class="theme-pop-k">Modo</div>
      <div class="theme-modes" role="group" aria-label="Modo claro u oscuro">
        ${[["system", "◐", "Automático"], ["light", "☀", "Claro"], ["dark", "☾", "Oscuro"]].map(([id, ico, lbl]) =>
          `<button type="button" class="theme-mode${modo === id ? " on" : ""}" data-theme-set="${id}" aria-pressed="${modo === id}">${ico} ${lbl}</button>`).join("")}
      </div>
      <p class="hint">También puedes tocar el icono sin abrir el panel: cada toque pasa a la siguiente paleta (${PALETTE_ORDER.map((k) => paletteIcon(k)).join(" ")}).</p>
    </div>`;
}

/** Tema resuelto (claro/oscuro) según la preferencia guardada y el sistema. */
function resolveThemeLocal(pref) {
  const p = pref || "system";
  if (p === "dark") return "dark";
  if (p === "light") return "light";
  return systemPrefersDark(window) ? "dark" : "light";
}

/**
 * Escucha el cambio de tema del sistema una sola vez.
 *
 * Con «Automático» elegido, la app cambia sola cuando el móvil entra en modo nocturno, sin
 * recargar ni volver a entrar.
 */
function vigilarTemaDelSistema() {
  if (vigilarTemaDelSistema.hecho) return;
  vigilarTemaDelSistema.hecho = true;
  const media = window.matchMedia?.("(prefers-color-scheme: dark)");
  watchSystemTheme(media, () => {
    if ((store.state.settings.theme || "system") === "system") applyTheme();
  });
}

/** Cambia el tamaño de letra, lo guarda y repinta. */
function setTexto(size) {
  ui.textSize = writeTextSize(safeStorage(), size);
  applyTextSize(document, ui.textSize);
  render();
}

/**
 * Interruptor de tema de 3 modos (Automático · Claro · Oscuro) para las pantallas previas al
 * acceso: la licencia y el login. Allí no existe la barra superior, pero el usuario debe poder
 * elegir el tema antes de entrar (requisito: ver la app en claro/oscuro/Automático ya en la
 * pantalla de acceso, siguiendo el sistema en vivo cuando está en «Automático»).
 */
function temaPreAcceso() {
  const actual = store.state.settings.theme || "system";
  const mods = [["system", "◐", "Automático"], ["light", "☀", "Claro"], ["dark", "☾", "Oscuro"]];
  return `<div class="login-theme" role="group" aria-label="Tema de la interfaz">` +
    mods.map(([id, ico, lbl]) =>
      `<button type="button" class="login-theme-btn${actual === id ? " on" : ""}" data-theme-set="${id}" aria-pressed="${actual === id}" title="${lbl}${id === "system" ? " (sigue al sistema)" : ""}">${ico}<span>${lbl}</span></button>`).join("") +
    `</div>` +
    // La paleta también se elige antes de entrar: mismo panel, mismas cifras guardadas.
    `<div class="login-theme" role="group" aria-label="Paleta de la interfaz">` +
    paletteOptions().map((o) => `<button type="button" class="login-theme-btn${paletaActual() === o.value ? " on" : ""}" data-palette-set="${o.value}" aria-pressed="${paletaActual() === o.value}" title="${esc(o.hint)}">${o.icon}<span>${esc(o.label)}</span></button>`).join("") +
    `</div>` +
    (ui.toast ? `<div class="toast ${ui.toast.kind}" role="status" aria-live="polite">${esc(ui.toast.msg)}</div>` : "");
}

function navTo(route) {
  rememberSidebarScroll();
  if (!allowed(routes[route]?.perm)) return toast("No tienes permiso para esa sección.", "err");
  if (ui.route !== route) { ui.q = ""; ui.filter = route === "inventory" ? "AQUI" : "TODOS"; ui.cat = "TODAS"; }
  ui.route = route;
  ui.drawer = false;
  ui.modal = null;   // navegar cierra cualquier modal abierto
  if (location.hash !== "#" + route) history.replaceState(null, "", "#" + route);
  render();
}

function lastDataDate() {
  const d = store.state.movements.map((m) => m.date).concat(store.state.cuadres.map((c) => c.date)).sort().pop();
  return d || todayISO();
}

function thumb(p, size = 40) {
  const c = CATEGORIES[p.category] || CATEGORIES.General;
  const cls = size == null ? "" : ` th${size}`;
  const category = esc(p.category || "General");
  if (p.image) return `<img class="thumb${cls}" src="${p.image}" alt="">`;
  if (c.img) return `<img class="thumb${cls}" data-cat="${category}" src="./public/cat/${c.img}.jpg" alt="" loading="lazy">`;
  return `<span class="thumb ph${cls}" data-cat="${category}">${categoryIcon(p.category || "General", size === 72 ? 34 : 22)}</span>`;
}
const catBadge = (cat) => {
  const c = CATEGORIES[cat] || CATEGORIES.General;
  return `<span class="cat" data-cat="${esc(cat || "General")}">${categoryIcon(cat || "General", 15)} ${esc(cat)}</span>`;
};

/* ============================ SHELL ============================ */
/* ============================ MODO KIOSCO (W-08) ============================ */
// La tablet del mostrador se queda en la app: sin menú lateral, sin barra del navegador
// (cuando el navegador lo permite) y con tres accesos grandes. La preferencia es del
// equipo, así que se guarda en el navegador y no en los datos compartidos del negocio.
function kioscoActivo() {
  if (ui.kiosco === undefined) ui.kiosco = readKiosk(safeStorage());
  return !!ui.kiosco;
}
function safeStorage() {
  try { return window.localStorage; } catch { return undefined; }
}
function pintarKiosco() {
  const on = kioscoActivo();
  document.documentElement.dataset.kiosk = on ? "1" : "0";
  return on;
}
/** Entra o sale del modo mostrador y, si se puede, pone la app a pantalla completa. */
function setKiosco(on) {
  ui.kiosco = writeKiosk(safeStorage(), on);
  if (on) document.documentElement.requestFullscreen?.().catch?.(() => {});
  else if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => {});
  pintarKiosco();
}
function kioskBarMarkup() {
  if (!kioscoActivo()) return "";
  const full = !!document.fullscreenElement;
  return `<div class="kiosk-bar" role="region" aria-label="Modo mostrador">
    <span class="kiosk-reloj">${esc(store.state.settings.businessName || "NovaGest")} · ${esc(kioskClock(new Date()))}</span>
    <nav class="kiosk-nav">${KIOSK_ACTIONS.filter((a) => allowed(routes[a.route]?.perm)).map((a) =>
      `<button class="btn kiosk-btn ${ui.route === a.route ? "on" : ""}" data-nav="${a.route}" aria-label="${esc(a.label)}: ${esc(a.hint)}"><span aria-hidden="true">${a.icon}</span> ${esc(a.label)}</button>`).join("")}</nav>
    <span class="row">
      <span class="hint kiosk-hint">${esc(kioskHint(true, full))}</span>
      ${!full && canFullscreen(document) ? `<button class="btn ghost small" data-act="kiosk-full" aria-label="Pantalla completa">⛶ Pantalla completa</button>` : ""}
      <button class="btn ghost small" data-act="kiosk-off" aria-label="Salir del modo mostrador">✕ Salir</button>
    </span>
  </div>`;
}

/**
 * ¿Siguen vivos datos simulados?
 *
 * Solo enciende la banda si hay productos/movimientos `demoMunicipios` SIN borrar
 * que sigan en un almacén ACTIVO: lo que quede en un almacén ya eliminado no
 * representa nada y no debe avisar. Es la contrapartida de `store.retirarSimulados`.
 */
function hasSimulatedData() {
  const activos = new Set(store.warehousesActive().map((w) => w.id));
  const conExistencias = store.state.products.some((p) => p.demoMunicipios && !p.deletedAt &&
    [...Object.keys(p.stocks || {}), ...Object.keys(p.stocksInicial || {})]
      .some((wid) => activos.has(wid) && (Number(p.stocks?.[wid]) !== 0 || Number(p.stocksInicial?.[wid]) !== 0)));
  if (conExistencias) return true;
  return store.state.movements.some((m) => m.demoMunicipios && !m.deletedAt && !m.warehouseCleared &&
    activos.has(store.warehouseOf(m)));
}

/** Entradas de demostración que siguen pendientes: sin deshacer ni invalidar y en un almacén activo. */
function demoEntriesLive() {
  const activos = new Set(store.warehousesActive().map((w) => w.id));
  return (store.state.warehouseEntries || [])
    .some((e) => e.source === "DEMOSTRACIÓN" && !e.undoneAt && !e.invalidatedAt && activos.has(e.warehouseId));
}

function shell(body) {
  const u = store.state.session;
  const items = Object.entries(routes).filter(([, r]) => allowed(r.perm) && !r.hidden);
  const groups = [...new Set(items.map(([, r]) => r.group))];
  const trashCount = store.trashProducts().length + store.trashMovements().length;
  const r = routes[ui.route];
  const pendingReq = ui.license.counts?.pendiente || 0;
  const favorites = favoritesFor(localStorage, u, routes);
  return `
    <div class="shell ${ui.railHidden ? "rail-hidden" : ""}">
      <aside id="primaryRail" class="rail glass-rail ${ui.drawer ? "open" : ""}">
        <div class="logo">
          <img src="./public/icon-app.png" alt="" />
          <div><strong>NovaGest</strong><span class="hint">${esc(store.state.settings.businessName)}</span></div>
        </div>
        <nav>
          ${favorites.length ? `<div class="nav-group">★ Favoritos</div>${favorites.map(k => `<a href="#${k}" data-nav="${k}">${esc(routes[k].title)}</a>`).join("")}` : ""}
          ${groups.map((g) => `<div class="nav-group">${g}</div>` + items.filter(([, x]) => x.group === g).map(([k, x]) =>
            `<a href="#${k}" class="${ui.route === k ? "active" : ""}" data-nav="${k}"><span class="ni">${x.icon}</span>${x.title}${k === "trash" && trashCount ? `<span class="pill">${trashCount}</span>` : ""}</a>`).join("")).join("")}
        </nav>
        <div class="who">
          <div class="avatar">${esc(u.displayName[0])}</div>
          <div><strong>${esc(u.displayName)}</strong><div class="hint">${u.role}</div></div>
          <button class="btn ghost small" data-act="logout" title="Cerrar sesión" aria-label="Cerrar sesión">⏻</button>
        </div>
      </aside>
      ${ui.drawer ? `<div class="scrim" data-act="drawer"></div>` : ""}
      <section class="main">
        <div class="topbar">
          <button class="btn ghost small" data-act="favorite-toggle" aria-label="Añadir o quitar esta sección de favoritos" aria-pressed="${favorites.includes(ui.route)}" title="Añadir o quitar esta sección de favoritos">${favorites.includes(ui.route) ? "★" : "☆"}</button>
          <button class="btn ghost small menu-btn" data-act="drawer" aria-label="Abrir o cerrar el menú" aria-controls="primaryRail" aria-expanded="${innerWidth > 860 ? !ui.railHidden : ui.drawer}">☰</button>
          <div class="tb-title"><h2 class="dashboard-page-title">${r?.title || ""}</h2><span class="hint">${formatDate(todayISO())} · 1 USD = ${store.rateOn("USD")} CUP ${ui.license.status?.valid ? `· 🔐 ${esc(ui.license.status.type)} ${ui.license.status.daysLeft === -1 ? "· Permanente" : `· ${ui.license.status.daysLeft}d`}` : ""}</span></div>
          ${r?.search ? `<div class="search-box"><span>⌕</span><input class="search" id="globalSearch" placeholder="Buscar en ${r.title.toLowerCase()}…" value="${esc(ui.q)}" autocomplete="off" aria-label="Buscar en ${r.title.toLowerCase()}" />${ui.q ? `<button class="x" data-act="clear-q" aria-label="Borrar búsqueda">✕</button>` : ""}</div>` : `<div class="flex1"></div>`}
          ${whPicker()}
          <span class="sync-dot ${store.sync}" id="syncDot" role="status" aria-live="polite" aria-atomic="true" data-tip="${{ ok: "Todo guardado en el servidor", saving: "Guardando…", offline: "Sin conexión: se guardará al reconectar", error: "El servidor rechazó el último cambio" }[store.sync]}"><i></i><em>${{ ok: "Guardado", saving: "Guardando…", offline: "Sin conexión", error: "Revisar" }[store.sync]}</em></span>
          <button class="btn ghost small lic-btn ${ui.route === "license" ? "on" : ""}" data-act="license-manage" title="Gestionar la licencia de uso" aria-label="Licencia de uso" data-tip="Gestionar la licencia de uso · Licencia ${ui.license.status?.valid ? `${ui.license.status.type} · ${ui.license.status.daysLeft === -1 ? "Permanente" : `${ui.license.status.daysLeft} días`}` : "no válida"}${pendingReq ? ` · ${pendingReq} solicitud(es) pendiente(s)` : ""}">🔐${pendingReq ? `<span class="pill">${pendingReq}</span>` : ""}</button>
          ${(() => {
            const n = sugerenciasReposicion().length;
            return `<button class="btn ghost small" data-act="reorder-open" aria-label="🔔 Reposición sugerida${n ? `: ${n} producto(s)` : ""}" data-tip="${n ? `${n} producto(s) para reponer` : "Ver sugerencias de reposición"}">🔔${n ? `<span class="pill">${n}</span>` : ""}</button>`;
          })()}
          <button class="btn ghost small kiosk-toggle" data-act="kiosk-on" title="Modo mostrador (tablet sin menús)" aria-label="Activar el modo mostrador para la tablet">⛶</button>
          <button class="btn ghost small kbd-btn" data-act="palette" aria-label="Búsqueda rápida (Ctrl+K)">⌘K</button>
          <button class="btn ghost small" data-act="tour" aria-label="Ver la guía de uso">?</button>
          <button class="btn ghost small theme-btn ${ui.themePanel ? "on" : ""}" data-act="theme" title="Apariencia: ${esc(themeLabel(store.state.settings.theme))}" aria-label="Cambiar tema (ahora: ${esc(themeLabel(store.state.settings.theme))})" aria-expanded="${ui.themePanel ? "true" : "false"}">${themeIcon(store.state.settings.theme)}</button>
        </div>
        <main class="content dashboard-page" id="contenido">${kioskBarMarkup()}${LicenseManager.isExpiringSoon(ui.license.status, 30) ? `<div class="banner" role="status">Licencia: vence en ${esc(ui.license.status.daysLeft)} días. Planifica la renovación; este aviso no cierra tu sesión. <button type="button" class="btn ghost small" data-act="license-manage">Revisar licencia</button></div>` : ""}${maintenanceNoticeMarkup()}${hasSimulatedData() ? `<div class="banner info" role="status"><b>Datos SIMULADOS presentes.</b> Productos y movimientos marcados son ficticios, afectan existencias e informes y no representan mercancía real.</div>` : ""}${u.role === "ADMINISTRADOR" && !u.totpEnabled ? `<div class="banner" role="alert">🔐 Tu cuenta es Administrador y aún no tiene verificación en dos pasos. Actívala en <a href="#settings" data-nav="settings">Ajustes → Seguridad</a>; el servidor puede exigirla (REQUIRE_ADMIN_TOTP) y bloquear el resto de acciones hasta activarla.</div>` : ""}${store.maintenance?.enabled ? `<div class="banner" role="status">Mantenimiento activo: ${esc(store.maintenance.reason || "Operaciones pausadas")}. No registres nuevas operaciones; tus cambios pendientes permanecen en este dispositivo.</div>` : ""}${body}${legalFooter(ui.legalData || {})}</main>
        <button type="button" class="scroll-top-btn" id="scrollTopBtn" data-act="scroll-top" title="Volver arriba" aria-label="Volver arriba" hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>
      </section>
    </div>
    ${consentBanner()}
    <nav class="bottom-nav" aria-label="Navegación rápida">
      ${["home", "pos", "inventory", "cuadre", "analytics"].filter((k) => allowed(routes[k].perm))
        .map((k) => `<a href="#${k}" class="${ui.route === k ? "active" : ""}" data-nav="${k}">${routes[k].icon}<div>${routes[k].title.split(" ")[0]}</div></a>`).join("")}
    </nav>
    ${ui.themePanel ? themePanelMarkup() : ""}
    ${ui.modal || ""}
    ${ui.toast ? `<div class="toast ${ui.toast.kind}" role="status" aria-live="polite">${esc(ui.toast.msg)}</div>` : ""}
  `;
}

function licenseRequestCard(st) {
  const terms = LicenseManager.serverTerms(st);
  const device = LicenseManager.deviceId();
  const sel = ui.license.reqTerm || "MES";
  const autorizado = !!ui.license.reqConsent;
  return `
    <div class="card lic-request mb12">
      <div class="card-h"><span class="k">1 · Solicitar licencia por WhatsApp</span><span class="tag mov">Por término</span></div>
      <label>Nombre o empresa<input id="licReqName" value="${esc(ui.license.reqName || "")}" placeholder="Ej. Tienda Nova" autocomplete="name"></label>
      <label>Tu teléfono de WhatsApp (opcional)<input id="licReqPhone" value="${esc(ui.license.reqPhone || "")}" placeholder="Ej. 5351234567" inputmode="tel" autocomplete="tel"></label>
      <div class="hint mv8">ID de dispositivo · <b class="mono">${esc(device)}</b>
        <button type="button" class="btn ghost small" data-act="license-copy-device">Copiar</button></div>
      <div class="hint">Elige el plazo de tu licencia:</div>
      <div class="chips mv8">
        ${terms.map((t) => `<button type="button" class="chip ${sel === t.id ? "on" : ""}" data-lic-term="${t.id}">${t.icon || ""} ${esc(t.label)}</button>`).join("")}
      </div>
      <label class="consent-check lic-request-consent" for="licConsent">
        <input id="licConsent" type="checkbox" aria-describedby="licConsentHelp" ${autorizado ? "checked" : ""}>
        <span id="licConsentHelp">Autorizo registrar los datos de esta solicitud para gestionar mi licencia. Consulta la <a href="#legal" data-legal-doc="privacidad">Política de privacidad</a>.</span>
      </label>
      <button type="button" class="btn full btn-wa" id="licWaBtn" data-act="license-whatsapp" aria-describedby="licWaHelp" ${autorizado ? "" : "disabled"}>💬 SOLICITAR POR WHATSAPP</button>
      <p class="hint mt8" id="licWaHelp" ${autorizado ? "hidden" : ""}>Marca primero la casilla de autorización: así se activa el botón y la solicitud puede enviarse por WhatsApp.</p>
      <p class="hint mt8">Se abre WhatsApp con tu nombre, ID de dispositivo y plazo ya escritos${st?.whatsapp ? " al número de NovaGest" : ""}. Si autorizas el registro, la solicitud también queda disponible para el administrador en <b>Gestionar → Solicitudes</b>.</p>
    </div>`;
}

/* ============================ LICENCIA: PANEL DE GESTIÓN ============================ */
/** ¿Quién puede ver y generar licencias? (ADMINISTRADOR y JEFE; borrar, solo ADMINISTRADOR) */
const adminLicense = () => !!store.state.session && allowed("LICENSE_MANAGE");
const canDeleteLicense = () => allowed("LICENSE_DELETE");

/** Carga licencias, solicitudes y equipos con una sola llamada a /api/license/info. */
async function loadLicenseInfo(force = false) {
  if (!adminLicense()) {
    ui.license.info = null; ui.license.requests = null; ui.license.counts = null; ui.license.infoLoaded = false;
    return;
  }
  if (ui.license.infoLoaded && !force) return;
  ui.license.infoLoaded = true;
  const r = await api("/license/info");
  if (r.error) { ui.license.infoLoaded = false; if (force) toast(r.error, "err"); return; }
  ui.license.info = r;
  ui.license.requests = r.requests || [];
  ui.license.counts = r.requestCounts || null;
  render();
}

/** Abre el panel de licencia: con sesión en la ruta #license; sin sesión, desplegado en el acceso. */
function openLicensePanel(tab) {
  if (tab) ui.license.tab = tab;
  if (!ui.license.tab) ui.license.tab = "estado";
  if (store.state.session) {
    if (ui.route !== "license") navTo("license"); else render();
  } else {
    ui.license.expand = true;
    render();
  }
  loadLicenseInfo(true).then(() => {
    const pend = ui.license.counts?.pendiente || 0;
    if (pend) toast(`📨 ${pend} solicitud(es) de licencia pendiente(s) de atender`, "ok");
  });
}

function licTabsBar() {
  const counts = ui.license.counts || {};
  const tabs = [["estado", "🔐 Estado"]];
  if (adminLicense()) {
    tabs.push(["solicitudes", `📨 Solicitudes${counts.pendiente ? ` · ${counts.pendiente}` : ""}`]);
    tabs.push(["generar", "🆕 Generar clave"]);
    tabs.push(["licencias", `🗂 Licencias y equipos${ui.license.info?.licenses?.length ? ` · ${ui.license.info.licenses.length}` : ""}`]);
  }
  return `<div class="chips lic-tabs">${tabs.map(([id, label]) => `<button type="button" class="chip ${ui.license.tab === id ? "on" : ""}" data-lic-tab="${id}">${label}</button>`).join("")}</div>`;
}

function licensePanelBody() {
  if (!adminLicense() && ["solicitudes", "generar", "licencias"].includes(ui.license.tab)) ui.license.tab = "estado";
  const tab = ui.license.tab || "estado";
  return `${licTabsBar()}<div class="lic-tab-body">${
    tab === "solicitudes" ? licenseRequestsTab() :
    tab === "generar" ? licenseGenerateTab() :
    tab === "licencias" ? licenseLicensesTab() : licenseStatusTab()
  }</div>`;
}

/** Vista completa del panel (ruta #license, dentro de la app con sesión). */
function licenseManageView() {
  const st = ui.license.status || {};
  const tag = st.valid ? `${esc(st.type || "")} · ${st.daysLeft === -1 ? "Permanente" : `${st.daysLeft} días`}` : "Sin licencia válida";
  return `
    <div class="card lic-panel">
      <div class="card-h"><span class="k">🔐 Gestión de la licencia de uso</span><span class="tag ${st.valid ? "entrada" : "salida"}">${tag}</span></div>
      <p class="hint">El acceso a todas las Apps (Web y Móvil) se verifica siempre primero por la licencia. Aquí puede ver su estado, atender las solicitudes recibidas y crear o activar las claves.</p>
      ${licensePanelBody()}
      <div class="row mt14"><button type="button" class="btn ghost small" data-nav="home">← Volver al panel</button>
        <button type="button" class="btn ghost small" data-nav="settings">⚙ Ajustes</button></div>
    </div>`;
}

/** Pestaña «Estado»: licencia vigente, activación de una clave y solicitud de renovación. */
function licenseStatusTab() {
  const st = ui.license.status || {};
  const days = st.daysLeft;
  const expText = st.expiresAt ? LicenseManager.fmtDate(st.expiresAt) : "Sin vencimiento";
  return `
    ${st.valid ? `
      <div class="kpis mini">
        ${kpi("Cliente", esc(st.clientName || "—"), esc(st.product || ""))}
        ${kpi("Plan", esc(st.type || "—"), days === -1 ? "Permanente" : `${days} día(s) restantes`)}
        ${kpi("Vence", expText, st.expiresAt ? LicenseManager.fmtDate(st.issuedAt) : "sin caducidad")}
        ${kpi("Límites", `${st.maxUsers ?? "—"} / ${st.maxDevices ?? "—"}`, "usuarios / dispositivos")}
      </div>
      <p class="hint mt10">ID de licencia · <b class="mono">${esc(st.licenseId || "")}</b> · comprobada ${st.offline ? "en la caché local (sin conexión)" : "en el servidor"}${st.checkedAt ? ` · ${new Date(st.checkedAt).toLocaleString("es-CU")}` : ""}</p>
      <p class="hint">Este equipo · <b class="mono">${esc(LicenseManager.deviceId())}</b> <button type="button" class="btn ghost small" data-act="license-copy-device">Copiar</button> <span class="hint">(el ID identifica a este dispositivo en las activaciones)</span></p>
      ${LicenseManager.isExpiringSoon(st) ? `<div class="banner">⚠ La licencia vence en ${days} días. Renuévela antes de que expire para no bloquear el acceso.</div>` : ""}
    ` : `<div class="banner">⛔ No hay licencia válida. Active una clave para poder entrar al sistema.</div>`}
    <form id="licenseFormInline" class="form-grid mt12">
      <label class="span-2">Clave de licencia<textarea name="license_key" rows="3" placeholder="NG-…" class="mono-f break-all">${esc(ui.license.key || "")}</textarea></label>
      <div class="span-2 row"><button type="button" class="btn small" data-act="license-activate-inline">${st.valid ? "Actualizar / renovar" : "Activar licencia"}</button>
        <button type="button" class="btn ghost small" data-act="license-refresh">↻ Verificar de nuevo</button></div>
    </form>
    ${licenseRequestCard(st)}
    ${ui.license.info?.active?.db_row?.key ? `<p class="hint">Clave activa en el servidor: <b class="mono break-all">${esc(ui.license.info.active.db_row.key)}</b> <button type="button" class="btn ghost small" data-act="license-copy">Copiar clave activa</button></p>` : ""}`;
}

/** Pestaña «Solicitudes»: las peticiones de licencia recibidas (Web y Android). */
function licenseRequestsTab() {
  const counts = ui.license.counts || {};
  const filter = ui.license.reqFilter || "TODAS";
  const list = (ui.license.requests || []).filter((r) => filter === "TODAS" || String(r.status).toUpperCase() === filter);
  const filters = [["TODAS", "Todas", counts.total], ["PENDIENTE", "Pendientes", counts.pendiente], ["ATENDIDA", "Atendidas", counts.atendida], ["DESCARTADA", "Descartadas", counts.descartada]];
  return `
    <div class="row m4-0-10">
      ${filters.map(([id, label, n]) => `<button type="button" class="chip ${filter === id ? "on" : ""}" data-lic-filter="${id}">${label}${n ? ` · ${n}` : ""}</button>`).join("")}
      <div class="flex1"></div>
      <button type="button" class="btn ghost small" data-act="license-refresh-info">↻ Actualizar</button>
      ${(counts.atendida || counts.descartada) ? `<button type="button" class="btn ghost small danger-t" data-act="license-req-purge">🗑 Limpiar atendidas</button>` : ""}
    </div>
    ${list.length ? `
      <div class="table-wrap"><table>
        <thead><tr><th>Nº</th><th>Fecha</th><th>Usuario</th><th>Dispositivo</th><th>Plan</th><th>Estado</th><th></th></tr></thead>
        <tbody>${list.map((r) => `<tr>
          <td class="hint">${r.id}</td>
          <td class="hint">${esc(r.createdText || LicenseManager.fmtDate(r.createdAt))}</td>
          <td><b>${esc(r.clientName)}</b>${r.phone ? `<div class="hint">📱 ${esc(r.phone)}</div>` : ""}</td>
          <td class="mono hint"><span title="${esc(r.deviceInfo || "")}">${esc(r.deviceId)}</span><div class="hint">${esc(r.channel || "web")}</div></td>
          <td>${esc(r.termLabel || "")}${r.days ? ` · ${r.days}d` : ""}<div><span class="tag mov">${esc(r.type || "")}</span></div></td>
          <td><span class="tag ${r.status === "atendida" ? "entrada" : r.status === "descartada" ? "salida" : "mov"}">${esc(r.status || "pendiente")}</span>${r.licensePreview ? `<div class="hint mono" title="${esc(r.licensePreview)}">${esc(String(r.licensePreview).slice(0, 14))}…</div>` : ""}</td>
          <td class="row nowrap">
            <button type="button" class="btn ghost small" data-lic-msg="${r.id}" title="Ver el mensaje de WhatsApp recibido">📋 Mensaje</button>
            ${r.status === "pendiente"
              ? `<button type="button" class="btn small" data-lic-key="${r.id}" title="Generar la clave con el plan solicitado">🔑 Crear clave</button>
                 <button type="button" class="btn ghost small" data-lic-status="${r.id}" data-lic-status-value="descartada">Descartar</button>`
              : `<button type="button" class="btn ghost small" data-lic-status="${r.id}" data-lic-status-value="pendiente">↺ Reabrir</button>`}
            <button type="button" class="btn ghost small danger-t" data-lic-req-del="${r.id}" title="Eliminar esta solicitud del historial">🗑</button>
          </td></tr>`).join("")}</tbody></table></div>`
      : `<p class="hint">${counts.total ? `No hay solicitudes ${filter === "TODAS" ? "" : `${esc(filter.toLowerCase())}s`}.` : "Aún no hay solicitudes. Cuando un cliente pulse «SOLICITAR POR WHATSAPP» (Web o Android) aparecerá aquí con su nombre, plan e ID de dispositivo."}</p>`}
    <p class="hint">«Crear clave» usa el nombre y el plazo de la propia solicitud y la deja marcada como <b>atendida</b>; después puede copiar la clave y enviarla por WhatsApp al cliente.</p>`;
}

/** Pestaña «Generar clave»: crea una licencia con cualquiera de los plazos. */
function licenseGenerateTab() {
  const st = ui.license.status;
  const terms = LicenseManager.serverTerms(st);
  const sel = ui.license.genTerm || "ANIO";
  return `
    <form id="licenseGenForm" class="form-grid">
      <label>Cliente o tienda<input name="client_name" value="${esc(ui.license.genClient || st?.clientName || "NovaGest")}" required></label>
      <label>Teléfono WhatsApp del cliente (opcional)<input name="phone" value="${esc(ui.license.genPhone || "")}" placeholder="5351234567" inputmode="tel"></label>
      <label>Plazo<select name="term" id="licGenTerm">${terms.map((t) => `<option value="${t.id}" ${sel === t.id ? "selected" : ""}>${esc(t.label)}${t.days ? ` · ${t.days} días` : ""} · ${t.type}</option>`).join("")}</select></label>
      <label>Tipo<select name="type"><option>FULL</option><option>ENTERPRISE</option><option>TRIAL</option><option>LIFETIME</option></select></label>
      <label>Días (vacío = según el plazo)<input name="days" type="number" placeholder="Automático"></label>
      <label>Máx. usuarios<input name="max_users" type="number" value="20"></label>
      <label>Máx. dispositivos<input name="max_devices" type="number" value="10"></label>
      <label><input type="checkbox" name="activate"> Activar al generar (reemplaza la licencia activa)</label>
      <div class="span-2 row"><button type="button" class="btn small" data-act="license-gen">🔑 Generar clave</button>
        <span class="hint">Los plazos son los mismos que el cliente ve al solicitarla por WhatsApp.</span></div>
    </form>
    ${ui.license.lastGenerated ? keyBlock(ui.license.lastGenerated) : ""}`;
}

/** Bloque con la clave recién generada: copiar, descargar y enviar por WhatsApp. */
function keyBlock(res) {
  const key = res?.license_key || "";
  const p = res?.payload || {};
  const req = res?.request || null;
  const phone = req?.phone || ui.license.genPhone || "";
  const vigencia = p.expires_at ? `expira ${LicenseManager.fmtDate(p.expires_at)}` : "permanente";
  return `
    <div class="card mt14 bord-ok">
      <div class="card-h"><span class="k">✔ Clave generada · ${esc(p.client_name || "")}</span><span class="tag entrada">${esc(p.type || "")} · ${vigencia}</span></div>
      ${req ? `<p class="hint">Para la solicitud #${req.id} de <b>${esc(req.clientName)}</b> · ${esc(req.termLabel || "")}</p>` : ""}
      <p class="mono key-box mono">${esc(key)}</p>
      <div class="row">
        <button type="button" class="btn ghost small" data-act="license-copy">📋 Copiar clave</button>
        <button type="button" class="btn ghost small" data-act="license-dl">⬇ Descargar .txt</button>
        <button type="button" class="btn small btn-wa" data-act="license-send-key">💬 Enviar por WhatsApp${phone ? ` a ${esc(phone)}` : " (elegir contacto)"}</button>
      </div>
      <p class="hint">El cliente pega esta clave en <b>Licencia de uso → Activar licencia</b> (Web o App Android). La clave se verifica en el servidor, así que sirve en el equipo que la active.</p>
    </div>`;
}

/** Pestaña «Licencias y equipos»: licencias creadas, activaciones y borrado (ADMINISTRADOR). */
function licenseLicensesTab() {
  const info = ui.license.info;
  const list = info?.licenses || [];
  const acts = info?.activations || [];
  const nowSec = Math.floor(Date.now() / 1000);
  const canDelete = canDeleteLicense();
  return `
    <div class="card-h mt4"><span class="k">Licencias creadas${list.length ? ` · ${list.length}` : ""}</span>
      ${canDelete && list.length ? `<button type="button" class="btn danger small" data-act="license-del-all" title="Eliminar todas las licencias registradas">🗑 Eliminar todas las licencias</button>` : ""}</div>
    ${list.length ? `<div class="table-wrap"><table><thead><tr><th>Nº</th><th>Cliente</th><th>Tipo</th><th>Expira</th><th>Activa</th><th>Clave</th>${canDelete ? "<th></th>" : ""}</tr></thead>
      <tbody>${list.map((l, i) => `<tr>
        <td class="hint">${i + 1}</td>
        <td>${esc(l.client_name)}</td>
        <td><span class="tag ${l.active ? "entrada" : "salida"}">${esc(l.type)}</span></td>
        <td>${l.expires_at ? LicenseManager.fmtDate(l.expires_at) : "Permanente"}${l.expires_at && l.expires_at < nowSec ? " · expirada" : ""}</td>
        <td>${l.active ? "✔" : "—"}</td>
        <td class="mono hint" title="${esc(l.key)}">${esc(l.keyPreview || l.formattedKey || "")}</td>
        ${canDelete ? `<td class="nowrap"><button type="button" class="btn ghost small danger-t" data-act="license-del" data-lic-del="${l.id}" title="Eliminar esta licencia definitivamente">🗑 Eliminar</button></td>` : ""}
      </tr>`).join("")}</tbody></table></div>`
      : `<p class="hint">Aún no hay licencias creadas. Use «Generar clave» para crear la primera.</p>`}
    <div class="card-h mt16"><span class="k">Equipos activados${acts.length ? ` · ${acts.length}` : ""}</span></div>
    ${acts.length ? `<div class="table-wrap"><table><thead><tr><th>Dispositivo</th><th>Info</th><th>IP</th><th>Activado</th><th>Última vez</th><th>Estado / demanda</th></tr></thead>
      <tbody>${acts.map((a) => `<tr>
        <td class="mono hint">${esc(a.device_id || "")}</td>
        <td class="hint">${esc(String(a.device_info || "").slice(0, 90))}</td>
        <td class="hint">${esc(a.ip || "")}</td>
        <td class="hint">${a.activated_at ? new Date(a.activated_at * 1000).toLocaleString("es-CU") : ""}</td>
        <td class="hint">${a.last_seen ? new Date(a.last_seen * 1000).toLocaleString("es-CU") : ""}</td>
        <td>${a.active ? "✔ activo" : "—"}</td>
      </tr>`).join("")}</tbody></table></div>`
      : `<p class="hint">Todavía ningún equipo ha activado una licencia.</p>`}
    <p class="hint">${canDelete ? "Solo el rol <b>ADMINISTRADOR</b> puede eliminar licencias. Si elimina la licencia activa, el sistema quedará bloqueado hasta activar otra." : "Solo el rol <b>ADMINISTRADOR</b> puede eliminar licencias."}</p>`;
}

/** Ventana con el mensaje de WhatsApp tal cual lo envió el cliente. */
function licenseRequestModal(id) {
  const r = (ui.license.requests || []).find((x) => String(x.id) === String(id));
  if (!r) return toast("Solicitud no encontrada.", "err");
  ui.license.msgRequest = r.id;
  ui.modal = `<div class="modal-back" data-act="close-modal"><div class="modal" role="dialog" aria-modal="true">
    <div class="h2">📨 Solicitud #${r.id} · ${esc(r.clientName)}</div>
    <p class="hint">${esc(r.createdText || LicenseManager.fmtDate(r.createdAt))} · ${esc(r.channel || "web")} · ${esc(r.deviceId)}${r.phone ? ` · 📱 ${esc(r.phone)}` : ""}</p>
    <pre class="mono pre-box">${esc(r.message || "")}</pre>
    <div class="row mt12">
      <button type="button" class="btn ghost small" data-act="license-copy-message">📋 Copiar mensaje</button>
      ${r.status === "pendiente" ? `<button type="button" class="btn small" data-lic-key="${r.id}">🔑 Crear clave para esta solicitud</button>` : ""}
      ${botonCerrar("", "Cerrar")}
    </div></div></div>`;
  render();
}

/** Crea la clave a partir de una solicitud (nombre y plazo ya elegidos por el cliente). */
function licenseGenerateFromRequest(id) {
  const r = (ui.license.requests || []).find((x) => String(x.id) === String(id));
  if (!r) return toast("Solicitud no encontrada.", "err");
  ui.license.genRequest = r.id;
  ui.license.genClient = r.clientName;
  ui.license.genPhone = r.phone || ui.license.genPhone;
  ui.license.genTerm = r.term || "MES";
  ui.license.tab = "generar";
  ui.modal = null;
  render();
  const body = { request_id: String(r.id), client_name: r.clientName, term: r.term, phone: r.phone || "" };
  api("/license/generate", { method: "POST", body }).then((res) => {
    if (res.error) return toast(res.error, "err");
    ui.license.lastGenerated = { ...res, request: res.request || r, phone: r.phone || "" };
    toast(`🔑 Clave creada para ${r.clientName} · ${r.termLabel}`, "ok");
    loadLicenseInfo(true);
    render();
  });
}

/** Marca una solicitud como atendida, descartada o pendiente. */
function licenseRequestStatusFlow(id, status) {
  api(`/license/requests/${encodeURIComponent(id)}`, { method: "POST", body: { status } }).then((r) => {
    if (r.error) return toast(r.error, "err");
    if (r.counts) ui.license.counts = r.counts;
    if (r.requests) ui.license.requests = r.requests;
    toast(`Solicitud #${id} · ${status}`, "ok");
    render();
  });
}

function licenseRequestDeleteFlow(id) {
  const r = (ui.license.requests || []).find((x) => String(x.id) === String(id));
  confirmModal(`¿Eliminar la solicitud #${esc(String(id))}${r ? ` de <b>${esc(r.clientName)}</b>` : ""} del historial?`, () => {
    api(`/license/requests/${encodeURIComponent(id)}`, { method: "DELETE" }).then((res) => {
      if (res.error) return toast(res.error, "err");
      if (res.counts) ui.license.counts = res.counts;
      if (res.requests) ui.license.requests = res.requests;
      else ui.license.infoLoaded = false;
      ui.modal = null;
      toast("Solicitud eliminada", "ok");
      loadLicenseInfo(true);
      render();
    });
  });
}

/** Envía por WhatsApp la clave recién generada al cliente (o abre el selector de contacto). */
function sendLicenseKeyByWhatsApp() {
  const res = ui.license.lastGenerated;
  if (!res?.license_key) return toast("Genere primero una clave.", "err");
  const p = res.payload || {};
  const req = res.request || null;
  const msg = LicenseManager.keyMessage({
    clientName: req?.clientName || p.client_name,
    key: res.license_key,
    term: req?.term || ui.license.genTerm,
    expiresText: p.expires_at ? `hasta el ${LicenseManager.fmtDate(p.expires_at)}` : "permanente",
    product: p.product || "NovaGest",
  });
  const phone = req?.phone || ui.license.genPhone || ui.license.status?.whatsapp || "";
  window.open(LicenseManager.whatsappUrl(msg, phone), "_blank", "noopener");
  toast(phone ? `Abriendo WhatsApp para ${phone}…` : "Abriendo WhatsApp: elija el contacto…", "ok");
}

function licenseView() {
  const lic = ui.license;
  const st = lic.status;
  const isExpired = st && !st.valid && st.lastLicense?.expired;
  const hasExpired = st && !st.valid && st.hasLicense;
  const days = st?.daysLeft;
  const expText = st?.valid ? (days === -1 ? "Permanente" : `${days} días restantes · expira ${LicenseManager.fmtDate(st.expiresAt)}`) : "";
  return `
    <div class="login-wrap license-wrap">
      ${temaPreAcceso()}
      <div class="login-hero">
        <div class="eyebrow">🔐 Licencia de Uso · NovaGest v${APP_VERSION}</div>
        <h1>Acceso protegido<br>por licencia</h1><p><a href="/access-diagnostics.html" target="_blank" rel="noopener">Diagnosticar acceso / exportar informe sin claves</a></p>
        <p>Licencia: ${st?.valid ? "válida" : st?.unavailable ? "sin verificar por conexión" : "requiere verificación"}. Sesión: ${store.state.session ? "identificada" : "sin iniciar"}. Mantenimiento: se consulta por separado; renovar no reabre operaciones.</p>
        <p>Para garantizar el uso legítimo de <strong>NovaGest</strong>, el acceso a todas las Apps se verifica <b>siempre primero</b> por la licencia de uso. Sin una licencia válida no se puede entrar al sistema.</p>
        <div class="license-features">
          <div>✔ Licencia por término (día, semana, mes, año o permanente)</div>
          <div>✔ Solicitud por WhatsApp con tu ID de dispositivo</div>
          <div>✔ Verificación criptográfica HMAC-SHA256</div>
          <div>✔ Bloqueo total sin licencia</div>
        </div>
        <div class="hero-cats">${Object.values(CATEGORIES).filter((c) => c.img).slice(0, 6).map((c) => `<img src="./public/cat/${c.img}.jpg" alt="">`).join("")}</div>
        ${st?.valid ? `<div class="card mt16"><div class="card-h"><span class="k">Licencia actual</span><span class="tag entrada">${esc(st.type)}</span></div>
          <p><b>${esc(st.clientName)}</b> · ${esc(st.product)}<br><span class="hint">${expText} · ID ${esc(st.licenseId || "")}</span></p>
          ${LicenseManager.isExpiringSoon(st) ? `<div class="banner">⚠ La licencia vence en ${days} días. Renueve antes de que expire.</div>` : ""}
        </div>` : ""}
      </div>
      <div class="login-panel">
        <div class="login-card">
          <div class="brand-row"><img src="./public/icon-app.png" alt="" /><div><div class="eyebrow">Licencia de Uso</div><div>Activación</div></div></div>
          ${lic.loading ? `<div class="card"><p class="hint">Verificando licencia en el servidor…</p><div class="loader"></div></div>` : `
            ${st?.valid ? `<div class="banner ok">✔ Licencia válida · ${esc(st.clientName)} · ${expText}</div>` : `
              ${hasExpired ? `<div class="banner">${isExpired ? `⛔ La licencia expiró el ${LicenseManager.fmtDate(st.lastLicense.expiresAt)}. Debe activar una nueva.` : `⚠ ${esc(st.reason || "No hay licencia activa")}`}</div>` : `<div class="banner">${esc(st?.reason || "No hay licencia activa. Active una licencia para continuar.")}</div>`}
            `}
            ${licenseRequestCard(st)}
            <form id="licenseForm">
              <div class="h2">2 · ${st?.valid ? "Cambiar / Renovar licencia" : "Activar licencia de uso"}</div>
              <p class="hint">Pegue la clave de licencia completa (incluye el punto). Formato: <code>NG-XXXX-...XXXX.YYYY</code>. La clave es verificada criptográficamente en el servidor antes de permitir cualquier acceso.</p>
              <label>Clave de licencia<textarea name="license_key" id="licenseKey" rows="4" placeholder="NG-...." required class="mono-f break-all">${esc(lic.key || "")}</textarea></label>
              <div class="row mt12">
                <button class="btn full" ${lic.activating ? "disabled" : ""}>${lic.activating ? "Verificando…" : st?.valid ? "Actualizar licencia" : "Activar licencia"}</button>
              </div>
              ${lic.error ? `<div class="error mt12">${esc(lic.error)}</div>` : ""}
              ${lic.info ? `<div class="card mt12"><div class="card-h"><span class="k">Verificación</span></div><p class="hint">${esc(lic.info)}</p></div>` : ""}
              <div class="row mt12">
                <button type="button" class="btn ghost small" data-act="license-refresh">↻ Verificar de nuevo</button>
                ${st?.valid ? `<button type="button" class="btn ghost small" data-act="license-continue">Continuar a la App →</button>` : ""}
              </div>
              <p class="hint secure-note mt16">🔒 La licencia se valida primero en el servidor. Sin licencia válida no se puede iniciar sesión ni usar la App Web o Móvil.</p>
              <div class="demo">
                <strong>¿Primera vez?</strong><br>
                Solicita tu plazo por WhatsApp (paso 1) o pide a un administrador que genere la clave desde <code>Ajustes → Licencia</code>.<br>
                La licencia solo se activa al introducir arriba una clave válida proporcionada por un administrador.
              </div>
              ${legalLinks("login-legal")}
            </form>
          `}
        </div>
      </div>
    </div>`;
}

// Only static controls plus escaped public notice and status text.
function maintenanceGateMarkup() {
  return `<main class="maintenance-gate"><section class="login-card maintenance-card" aria-labelledby="maintenanceTitle">
    <div class="maintenance-card-top"><div class="maintenance-brand">NovaGest <span>· Centro de operaciones</span></div><div class="maintenance-emblem" aria-hidden="true">◇</div></div>
    <span class="maintenance-badge">Mantenimiento activo</span>
    <h1 id="maintenanceTitle">Web en modo<br>Mantenimiento</h1>
    <p class="maintenance-intro">Estamos realizando tareas de mantenimiento. Solo los Administradores tienen acceso mientras las operaciones están pausadas.</p>
    ${maintenanceNoticeMarkup()}
    <div class="maintenance-safety"><span class="maintenance-safety-icon" aria-hidden="true">✓</span><div><strong>Protege tus cambios pendientes</strong><p>Los cambios pendientes permanecen en este dispositivo. No borres sus datos ni el almacenamiento del navegador.</p></div></div>
    <div class="maintenance-actions" aria-label="Acciones de mantenimiento">${store.state.session.role === "ADMINISTRADOR" ? `<button type="button" class="btn maintenance-primary" data-act="maintenance-enter">Continuar a la administración</button>` : ""}<button type="button" class="btn ghost" data-act="logout">Cerrar sesión</button><button type="button" class="btn ghost" data-act="maintenance-refresh">Comprobar disponibilidad</button></div>
    <p id="maintenanceFeedback" class="maintenance-feedback" role="status" aria-live="polite">${esc(ui.maintenanceFeedback || "")}</p>
    <p class="maintenance-footnote">La disponibilidad se comprueba con el servidor. Si estás sin conexión, se conserva el último estado conocido.</p>
  </section></main>`;
}

function maintenanceNoticeMarkup() {
  const plan = store.maintenance?.plan;
  if (!plan || (!store.maintenance?.enabled && plan.endsAt*1000 < Date.now())) return "";
  const stamp = value => new Date(value*1000).toLocaleString("es", {timeZoneName:"short"});
  return `<aside class="banner maintenance-plan" role="status"><b>${store.maintenance?.enabled ? "Horario estimado" : "Mantenimiento anunciado"}</b><p>${esc(plan.message)}</p><p>Inicio: ${esc(stamp(plan.startsAt))} · Fin estimado: ${esc(stamp(plan.endsAt))}</p><small>${plan.endsAt*1000 < Date.now() ? "La estimación se ha superado. Espera una nueva confirmación del Administrador." : "Horario orientativo; no activa ni finaliza automáticamente el mantenimiento. Guarda y sincroniza antes del inicio."}</small>${store.state.session && plan.noticeId ? `<p>${ui.maintenanceAckId === plan.noticeId ? `<strong>Lectura confirmada para este aviso.</strong>` : `<button type="button" class="btn ghost" data-act="maintenance-ack" data-id="${esc(plan.noticeId)}">He leído este aviso</button>`}</p>` : ""}</aside>`;
}

function loginView() {
  // Si la licencia no es válida, no muestra login, muestra licencia
  if (!ui.license.status?.valid) return licenseView();
  const maintenance = !!store.maintenance?.enabled;
  const expiring = LicenseManager.isExpiringSoon(ui.license.status);
  return `
    <div class="login-wrap ${ui.license.expand ? "license-management-open" : ""} ${maintenance ? "maintenance-login" : ""}">
      ${temaPreAcceso()}
      <div class="login-hero">
        ${maintenance ? `<div class="maintenance-emblem" aria-hidden="true">◇</div><div class="maintenance-badge" role="status">Mantenimiento activo</div><h1>Web en modo<br>Mantenimiento</h1><p>La Web está temporalmente en mantenimiento. Solo los Administradores pueden iniciar sesión para supervisar el servicio.</p><p class="hint">Tus datos y cambios pendientes se conservan. No borres el almacenamiento del navegador.</p><button type="button" class="btn" data-act="maintenance-refresh">Comprobar disponibilidad</button><p id="maintenanceFeedback" role="status" aria-live="polite">${esc(ui.maintenanceFeedback || "")}</p>` : `<div class="eyebrow">Gestión comercial · Web y Android</div>
        <h1>Gestiona. Crece.<br>Avanza.</h1>
        <p><strong>Inventario, punto de venta, caja diaria y fiados</strong> de tu negocio en una sola aplicación: multialmacén, informes con análisis y los mismos datos en la Web y en Android.</p>
        <div class="hero-cats">${Object.values(CATEGORIES).filter((c) => c.img).slice(0, 6).map((c) => `<img src="./public/cat/${c.img}.jpg" alt="">`).join("")}</div>
        `}
        ${maintenanceNoticeMarkup()}
        ${expiring ? `<div class="banner mt16">⚠ Licencia vence en ${ui.license.status.daysLeft} días (${LicenseManager.fmtDate(ui.license.status.expiresAt)}). Renueve pronto.</div>` : ""}
        <div class="card mt12"><div class="card-h"><span class="k">🔐 Licencia de uso</span><span class="tag entrada">${esc(ui.license.status.type)} · ${ui.license.status.daysLeft === -1 ? "Permanente" : `${ui.license.status.daysLeft} días`}</span></div>
          <p class="hint">${esc(ui.license.status.clientName)} · ${ui.license.status.daysLeft === -1 ? "Permanente" : `${ui.license.status.daysLeft} días restantes`} · el acceso se verifica siempre primero por la licencia.</p>
          <div class="row mt8">
            <button class="btn ghost small" data-act="license-manage">${ui.license.expand ? "↻ Actualizar gestión" : "Gestionar licencia"}</button>
            ${ui.license.expand ? `<button class="btn ghost small cerrar" data-act="license-close">Cerrar</button>` : ""}
          </div>
        </div>
        ${ui.license.expand ? `<div class="card lic-panel mt12"><div class="card-h"><span class="k">Gestión de la licencia</span><span class="tag mov">${esc(ui.license.status.type)}</span></div>${licensePanelBody()}</div>` : ""}
      </div>
      ${!ui.license.expand ? `<div class="login-panel">
        <form class="login-card" id="loginForm">
          <div class="brand-row"><img src="./public/icon-app.png" alt="" /><div><div class="eyebrow">Acceso</div><div>NovaGest</div></div></div>
          ${ui.recover ? `
            <div class="h2">Recuperación asistida</div>
            <p>Las preguntas de seguridad ya no se utilizan para recuperar el acceso.</p>
            <ol><li>Contacta con una persona autorizada con cuenta Administrador.</li><li>Tras verificar tu identidad por un canal acordado, puede restablecer tu contraseña desde Usuarios. Las sesiones anteriores se cierran.</li><li>Si perdiste el autenticador, utiliza un código de recuperación disponible o solicita revisión administrativa de 2FA.</li></ol>
            <p class="hint">No envíes contraseñas ni códigos. Si no queda ningún Administrador con acceso, se requiere recuperación local supervisada; no hay un código universal de desbloqueo.</p>
            <button type="button" class="btn ghost full mt8" data-act="back-login">Volver al acceso</button>
          ` : ui.pending2fa ? `
            <div class="h2">Verificación en dos pasos</div>
            <p class="hint">Escribe el código de 6 dígitos de tu app autenticadora (Google Authenticator, Authy…) o uno de tus códigos de recuperación.</p>
            <p class="two-factor-account" id="twoFactorAccount">Usuario: <strong><bdi>${esc(String(ui.pending2fa.u || "").trim())}</bdi></strong><span class="hint">Acceso pendiente de verificar el código.</span></p>
            <label>Código<input name="code" id="code2fa" inputmode="numeric" autocomplete="one-time-code" aria-describedby="twoFactorAccount" required autofocus /></label>
            <button class="btn full mt16">Verificar</button>
            <button type="button" class="btn ghost full mt8" data-act="back-login">Cambiar de usuario</button>
            <details class="two-factor-help"><summary>¿El código no funciona?</summary><p>Selecciona la cuenta indicada en tu autenticador. Si ya utilizaste el código, espera al siguiente. Activa la hora automática del teléfono y del servidor.</p><p>Puedes usar un código de recuperación sin utilizar. No compartas tus códigos. La verificación caduca a los cinco minutos; entonces vuelve a introducir tu contraseña.</p></details>
          ` : `
            <div class="h2">${maintenance ? "Acceso de Administradores" : "Entrar a la tienda"}</div>
            <label>Usuario<input name="username" required autocomplete="username" /></label>
            <label>Contraseña<span class="password-field"><input id="loginPassword" name="password" type="password" required autocomplete="current-password" aria-describedby="loginCapsLock" /><button type="button" class="password-eye" data-act="password-visibility" aria-controls="loginPassword" aria-pressed="false" aria-label="Mostrar contraseña" title="Mostrar contraseña"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="eye-slash" d="M3 3l18 18"/></svg></button></span></label>
            <p id="loginCapsLock" class="hint" role="status" hidden>Bloq Mayús está activado.</p>
            <button class="btn full mt16">Entrar</button>
            <button type="button" class="btn ghost full mt8" data-act="recover">Olvidé mi contraseña</button>
          `}
          <div id="loginErr">${ui.loginErr ? `<div class="error">${esc(ui.loginErr)}</div>` : ""}</div>
          <p class="hint secure-note">🔒 Conexión ${location.protocol === "https:" ? "cifrada (HTTPS)" : "sin cifrar — usa HTTPS en producción"} · Licencia verificada primero</p>
          <div class="demo">
            <strong>Acceso inicial</strong><br>
            Use la cuenta que le entregó su administrador. En instalaciones de prueba local deben cambiarse las contraseñas iniciales antes de usar datos reales (ver README).
          </div>
        </form>
      </div>` : ""}
    </div>`;
}

/* ============================ PANEL ============================ */
const DASHBOARD_RANGES = {
  "7d": { label: "Últimos 7 días", count: 7, days: 7 },
  "4w": { label: "Últimas 4 semanas", count: 4, days: 28 },
  "12w": { label: "Últimas 12 semanas", count: 12, days: 84 },
};
const DASHBOARD_METRICS = {
  sales: { label: "Ventas", field: "revenue", money: true },
  costs: { label: "Costos registrados", field: "cost", money: true },
  profit: { label: "Ganancia bruta estimada", field: "profit", money: true },
  units: { label: "Unidades vendidas", field: "units", money: false },
  lines: { label: "Líneas de venta", field: "lines", money: false },
};
function dashboardAggregate(from, to, movements = store.activeMovements()) {
  const sales = movements.filter((movement) => movement.type === "VENTA" && inRange(movement.date, from, to));
  const revenue = round2(sales.reduce((sum, movement) => sum + (Number(movement.importeUsd) || 0), 0));
  const cost = round2(sales.reduce((sum, movement) => sum + (Number(movement.costoUsd) || ((Number(movement.unitCostUsd) || 0) * (Number(movement.quantity) || 0))), 0));
  const costLines = sales.filter((movement) => Number(movement.costoUsd) > 0 || Number(movement.unitCostUsd) > 0).length;
  const costsComplete = sales.length === 0 || costLines === sales.length;
  return {
    revenue, cost, costLines, profit: costsComplete ? round2(revenue - cost) : null,
    units: round2(sales.reduce((sum, movement) => sum + (Number(movement.quantity) || 0), 0)),
    lines: sales.length,
  };
}
function buildDashboardSeries(anchor, rangeKey = ui.dashboardRange, movements = store.activeMovements()) {
  const key = DASHBOARD_RANGES[rangeKey] ? rangeKey : "7d";
  const range = DASHBOARD_RANGES[key];
  let buckets;
  if (key === "7d") {
    const first = addDays(anchor, -6);
    buckets = Array.from({ length: 7 }, (_, index) => {
      const day = addDays(first, index);
      return { from: day, to: day, label: weekday(day).slice(0, 3) };
    });
  } else {
    const currentWeek = weekRange(anchor);
    const first = addDays(currentWeek.from, -7 * (range.count - 1));
    buckets = Array.from({ length: range.count }, (_, index) => {
      const from = addDays(first, index * 7);
      const to = addDays(from, 6);
      return { from, to, label: formatDate(from).slice(0, 5) };
    });
  }
  return buckets.map((bucket) => ({ ...bucket, ...dashboardAggregate(bucket.from, bucket.to, movements) }));
}
function dashboardSeriesTotals(series) {
  const totals = series.reduce((sum, point) => ({
    revenue: sum.revenue + point.revenue,
    cost: sum.cost + point.cost,
    costLines: sum.costLines + point.costLines,
    units: sum.units + point.units,
    lines: sum.lines + point.lines,
    profit: sum.profit + (point.profit ?? 0),
  }), { revenue: 0, cost: 0, costLines: 0, units: 0, lines: 0, profit: 0 });
  return {
    revenue: round2(totals.revenue), cost: round2(totals.cost), costLines: totals.costLines,
    units: round2(totals.units), lines: totals.lines,
    profit: series.every((point) => point.profit != null) ? round2(totals.profit) : null,
  };
}
function dashboardCategorySales(from, to, movements = store.activeMovements()) {
  const products = new Map(store.state.products.map((product) => [product.id, product]));
  const totals = new Map();
  movements.filter((movement) => movement.type === "VENTA" && inRange(movement.date, from, to)).forEach((movement) => {
    const category = products.get(movement.productId)?.category || "General";
    const row = totals.get(category) || { category, revenue: 0, units: 0 };
    row.revenue += Number(movement.importeUsd) || 0;
    row.units += Number(movement.quantity) || 0;
    totals.set(category, row);
  });
  return [...totals.values()].map((row) => ({ ...row, revenue: round2(row.revenue), units: round2(row.units) }))
    .sort((a, b) => b.revenue - a.revenue);
}
function dashboardMetricValue(point, metricKey) {
  const field = DASHBOARD_METRICS[metricKey]?.field || DASHBOARD_METRICS.sales.field;
  const value = point[field];
  return value == null || !Number.isFinite(Number(value)) ? null : Number(value);
}
function dashboardFormatValue(value, metricKey, compact = false) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  const metric = DASHBOARD_METRICS[metricKey] || DASHBOARD_METRICS.sales;
  if (metric.money) {
    if (!compact) return usd(value);
    const amount = Number(value);
    const abs = Math.abs(amount);
    const short = abs >= 1_000_000 ? `${(abs / 1_000_000).toFixed(1)} M` : abs >= 1_000 ? `${(abs / 1_000).toFixed(1)} k` : abs.toFixed(0);
    return `${amount < 0 ? "−" : ""}$${short}`;
  }
  return metricKey === "lines" ? Math.round(Number(value)).toLocaleString("es-CU") : qty(value);
}
function dashboardChartMarkup(series, metricKey, chartType, rangeLabel, previousSeries = null) {
  const metric = DASHBOARD_METRICS[metricKey] || DASHBOARD_METRICS.sales;
  const W = 900, H = 300, LEFT = 76, RIGHT = 22, TOP = 22, BOTTOM = 46;
  const plotWidth = W - LEFT - RIGHT;
  const plotHeight = H - TOP - BOTTOM;
  const values = series.map((point) => dashboardMetricValue(point, metricKey));
  const prevValues = previousSeries && previousSeries.length === series.length
    ? previousSeries.map((point) => dashboardMetricValue(point, metricKey))
    : null;
  const finiteValues = values.filter((value) => value != null);
  const allFinite = finiteValues.concat((prevValues || []).filter((value) => value != null));
  let low = Math.min(0, ...allFinite);
  let high = Math.max(0, ...allFinite);
  if (high === low) high = low + 1;
  const padding = (high - low) * 0.12;
  if (low < 0) low -= padding;
  high += padding;
  const span = high - low;
  const y = (value) => TOP + ((high - value) / span) * plotHeight;
  const zeroY = y(0);
  const x = (index) => series.length === 1 ? LEFT + plotWidth / 2 : LEFT + (index * plotWidth) / (series.length - 1);
  const rangeName = rangeLabel || "período seleccionado";
  const peak = series.reduce((best, point, index) => {
    const value = values[index];
    return value != null && (best.value == null || value > best.value) ? { point, value } : best;
  }, { value: null, point: null });
  const summary = finiteValues.length
    ? `${metric.label}, ${rangeName}. ${peak.point.label}: ${dashboardFormatValue(peak.value, metricKey)}.`
    : `No hay costos unitarios completos para mostrar ${metric.label.toLowerCase()} en ${rangeName}.`;
  const prevTotal = prevValues ? prevValues.reduce((sum, value) => sum + (value || 0), 0) : null;
  const compareNote = prevTotal == null
    ? ""
    : ` Se compara con el período anterior, que sumó ${dashboardFormatValue(prevTotal, metricKey)}.`;
  const summaryFull = summary + compareNote;
  const grid = Array.from({ length: 5 }, (_, index) => {
    const value = high - (span * index) / 4;
    const gy = y(value);
    return `<g><line x1="${LEFT}" x2="${W - RIGHT}" y1="${gy}" y2="${gy}" class="dashboard-grid-line"/><text x="${LEFT - 12}" y="${gy + 4}" text-anchor="end" class="dashboard-axis-label">${esc(dashboardFormatValue(value, metricKey, true))}</text></g>`;
  }).join("");
  const segments = [];
  let segment = [];
  values.forEach((value, index) => {
    if (value == null) {
      if (segment.length) segments.push(segment);
      segment = [];
    } else {
      segment.push({ x: x(index), y: y(value), value, index });
    }
  });
  if (segment.length) segments.push(segment);
  const area = chartType === "area" ? segments.map((points) => {
    const first = points[0], last = points[points.length - 1];
    const line = points.map((point) => `${point.x},${point.y}`).join(" ");
    return `<polygon points="${first.x},${zeroY} ${line} ${last.x},${zeroY}" class="dashboard-area-fill"/>`;
  }).join("") : "";
  const line = chartType === "bars" ? series.map((point, index) => {
    const value = values[index];
    if (value == null) return "";
    const band = plotWidth / series.length;
    const width = Math.min(44, band * 0.62);
    const center = LEFT + band * (index + 0.5);
    const top = Math.min(y(value), zeroY);
    const height = Math.max(2, Math.abs(zeroY - y(value)));
    return `<rect x="${center - width / 2}" y="${top}" width="${width}" height="${height}" rx="5" class="dashboard-bar ${value < 0 ? "negative" : ""}"><title>${esc(point.label)}: ${esc(dashboardFormatValue(value, metricKey))}</title></rect>`;
  }).join("") : segments.map((points) => {
    const polyline = points.map((point) => `${point.x},${point.y}`).join(" ");
    const dots = points.map((point) => `<circle cx="${point.x}" cy="${point.y}" r="4.5" class="dashboard-dot"><title>${esc(series[point.index].label)}: ${esc(dashboardFormatValue(point.value, metricKey))}</title></circle>`).join("");
    return `<polyline points="${polyline}" class="dashboard-line"/>${dots}`;
  }).join("");
  const prevLine = prevValues ? (() => {
    const chunks = [];
    let run = [];
    prevValues.forEach((value, index) => {
      if (value == null) { if (run.length) chunks.push(run); run = []; }
      else run.push({ x: chartType === "bars" ? LEFT + (plotWidth / series.length) * (index + 0.5) : x(index), y: y(value) });
    });
    if (run.length) chunks.push(run);
    return chunks.map((points) => `<polyline points="${points.map((p) => `${p.x},${p.y}`).join(" ")}" class="dashboard-prev-line"><title>Período anterior</title></polyline>`).join("");
  })() : "";
  const legend = prevValues
    ? `<div class="dashboard-legend"><span class="dashboard-legend-item"><i class="lg-current"></i>${esc(rangeName)}</span><span class="dashboard-legend-item"><i class="lg-prev"></i>Período anterior (misma duración)</span></div>`
    : "";
  const labels = series.map((point, index) => {
    const labelX = chartType === "bars" ? LEFT + (plotWidth / series.length) * (index + 0.5) : x(index);
    const anchor = index === 0 ? "start" : index === series.length - 1 ? "end" : "middle";
    return `<text x="${labelX}" y="${H - 12}" text-anchor="${anchor}" class="dashboard-axis-label">${esc(point.label)}</text>`;
  }).join("");
  const rangeRows = series.map((point, index) => {
    const period = point.from === point.to ? formatDate(point.from) : `${formatDate(point.from)} – ${formatDate(point.to)}`;
    const prev = previousSeries && previousSeries[index] ? previousSeries[index] : null;
    const prevCell = prev ? `<td class="mono">${usd(prev.revenue)}</td>` : "";
    return `<tr><td>${period}</td><td class="mono">${usd(point.revenue)}</td>${prevCell}<td class="mono">${usd(point.cost)}</td><td class="mono">${point.profit == null ? "—" : usd(point.profit)}</td><td class="mono">${qty(point.units)}</td><td class="mono">${point.lines.toLocaleString("es-CU")}</td></tr>`;
  }).join("");
  const table = `<details class="chart-data dashboard-data"><summary>Ver datos del gráfico en tabla</summary><div class="table-wrap"><table><thead><tr><th scope="col">Período</th><th scope="col">Ventas</th>${previousSeries ? '<th scope="col">Ventas período anterior</th>' : ""}<th scope="col">Costos registrados</th><th scope="col">Ganancia bruta estimada</th><th scope="col">Unidades</th><th scope="col">Líneas de venta</th></tr></thead><tbody>${rangeRows}</tbody></table></div></details>`;
  return `${legend}<svg viewBox="0 0 ${W} ${H}" class="dashboard-chart-svg" data-chart-type="${chartType}" role="img" aria-label="${esc(summaryFull)}"><title>${esc(summaryFull)}</title>
    <defs><linearGradient id="dashboardAreaGradient" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" class="dashboard-gradient-top"/><stop offset="100%" class="dashboard-gradient-bottom"/></linearGradient></defs>
    ${grid}${area}${prevLine}${line}${labels}
  </svg><p class="dashboard-chart-note">Ventas = importe registrado. Los costos son los asociados a las ventas; la ganancia bruta estimada los resta y no incluye gastos operativos. Si faltan costos unitarios, la ganancia se muestra como no disponible.</p>${table}`;
}
function dashboardCategoryChartMarkup(rows, rangeLabel) {
  const total = round2(rows.reduce((sum, row) => sum + row.revenue, 0));
  if (total <= 0) return `<p class="empty dashboard-empty">Sin ventas registradas en ${esc(rangeLabel.toLowerCase())}.</p>`;
  const ranked = [...rows].sort((a, b) => b.revenue - a.revenue);
  const categories = ranked.length > 6
    ? [...ranked.slice(0, 5), { category: "Otros", revenue: round2(ranked.slice(5).reduce((sum, row) => sum + row.revenue, 0)), units: ranked.slice(5).reduce((sum, row) => sum + row.units, 0) }]
    : ranked;
  const circumference = 2 * Math.PI * 69;
  let offset = 0;
  const arcs = categories.map((row) => {
    const length = (row.revenue / total) * circumference;
    const color = CATEGORIES[row.category]?.color || CATEGORIES.General.color;
    const arc = `<circle cx="100" cy="100" r="69" fill="none" stroke="${color}" stroke-width="22" stroke-dasharray="${length.toFixed(2)} ${circumference.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"><title>${esc(row.category)}: ${usd(row.revenue)}</title></circle>`;
    offset += length;
    return arc;
  }).join("");
  const legend = categories.map((row) => {
    const category = row.category === "Otros" ? "General" : row.category;
    const percent = round2((row.revenue / total) * 100);
    return `<li><div class="dashboard-category-name">${catBadge(category)}${row.category === "Otros" ? `<span class="hint">Otros</span>` : ""}</div><div class="dashboard-category-amount"><b class="mono">${usd(row.revenue)}</b><span class="hint">${percent}% · ${qty(row.units)} uds</span></div></li>`;
  }).join("");
  return `<div class="dashboard-donut-layout"><svg viewBox="0 0 200 200" class="dashboard-donut-svg" role="img" aria-label="Ventas por categoría en ${esc(rangeLabel)}: ${esc(categories.map((row) => `${row.category}, ${usd(row.revenue)}`).join("; "))}"><circle cx="100" cy="100" r="69" class="dashboard-donut-track"/>${arcs}<text x="100" y="94" class="dashboard-donut-caption">VENTAS</text><text x="100" y="119" class="dashboard-donut-total">${esc(dashboardFormatValue(total, "sales", true))}</text></svg><ul class="dashboard-donut-legend">${legend}</ul></div>`;
}
function dashboardAnalytics(anchor) {
  const rangeKey = DASHBOARD_RANGES[ui.dashboardRange] ? ui.dashboardRange : "7d";
  const range = DASHBOARD_RANGES[rangeKey];
  const metricKey = DASHBOARD_METRICS[ui.dashboardMetric] ? ui.dashboardMetric : "sales";
  const chartType = ["line", "area", "bars"].includes(ui.dashboardType) ? ui.dashboardType : "line";
  const movements = store.activeMovements();
  const series = buildDashboardSeries(anchor, rangeKey, movements);
  const from = series[0].from;
  const to = series[series.length - 1].to;
  const totals = dashboardSeriesTotals(series);
  const previousFrom = addDays(from, -range.days);
  const previousTo = addDays(to, -range.days);
  const previous = dashboardAggregate(previousFrom, previousTo, movements);
  const previousSeries = buildDashboardSeries(addDays(anchor, -range.days), rangeKey, movements);
  const categories = dashboardCategorySales(from, to, movements);
  return { rangeKey, range, metricKey, chartType, series, previousSeries, from, to, totals, previous, categories };
}
function dashboardSummaryMarkup(report) {
  const { totals, previous } = report;
  const delta = previous.revenue > 0 ? round2(((totals.revenue - previous.revenue) / previous.revenue) * 100) : null;
  const margin = totals.profit != null && totals.revenue > 0 ? round2((totals.profit / totals.revenue) * 100) : null;
  const comparison = delta == null
    ? (totals.revenue > 0 ? "Sin base anterior" : "Sin ventas para comparar")
    : `${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta)}% frente al período anterior`;
  const deltaClass = delta == null ? "" : delta >= 0 ? "positive" : "negative";
  return `<div class="dashboard-summary-grid">
    <div class="dashboard-summary-tile"><span>VENTAS</span><strong>${usd(totals.revenue)}</strong><small class="${deltaClass}">${comparison}</small></div>
    <div class="dashboard-summary-tile"><span>COSTOS REGISTRADOS</span><strong>${usd(totals.cost)}</strong><small>${totals.lines ? `${totals.costLines} de ${totals.lines} líneas con costo` : "sin ventas en el período"}</small></div>
    <div class="dashboard-summary-tile"><span>GANANCIA BRUTA ESTIMADA</span><strong>${totals.profit == null ? "—" : usd(totals.profit)}</strong><small>${totals.profit == null ? "Registra el costo unitario de todas las ventas" : margin == null ? "Ventas menos costo registrado" : `${margin}% de margen bruto · antes de gastos`}</small></div>
    <div class="dashboard-summary-tile"><span>UNIDADES VENDIDAS</span><strong>${qty(totals.units)}</strong><small>en el período elegido</small></div>
    <div class="dashboard-summary-tile"><span>LÍNEAS DE VENTA</span><strong>${totals.lines.toLocaleString("es-CU")}</strong><small>movimientos de venta registrados</small></div>
  </div>`;
}
/**
 * Totales de venta de un día concreto (W-15).
 *
 * Sirve para comparar el día que se está viendo con el **mismo día de la
 * semana anterior**: la cifra del Panel deja de ser un número suelto.
 */
function dayTotals(iso, movements = store.activeMovements()) {
  const list = movements.filter((m) => m.date === iso && m.type === "VENTA");
  const venta = round2(list.reduce((sum, m) => sum + (Number(m.importeUsd) || 0), 0));
  const unidades = round2(list.reduce((sum, m) => sum + Math.abs(Number(m.quantity) || 0), 0));
  const costo = round2(list.reduce((sum, m) => sum + (Number(m.costoUsd) || 0), 0));
  return { venta, unidades, costo, utilidad: round2(venta - costo), lineas: list.length };
}

/** Frase de variación frente al mismo día de la semana anterior. */
function sameWeekdayComparison(today, previous, previousISO) {
  const pct = variation(today, previous);
  const fecha = previousISO ? formatDate(previousISO).slice(0, 5) : "";
  if (pct == null) return previous > 0 ? "sin base anterior" : `sin ventas el ${fecha}`;
  if (pct === 0) return `igual que el ${fecha}`;
  return `${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}% vs ${fecha}`;
}

/** Días de cobertura para la reposición (ajustable en Ajustes). */
function diasDeCobertura() {
  const n = Number(store.state.settings.restockCover);
  return Number.isFinite(n) && n >= 1 && n <= 365 ? Math.round(n) : 14;
}

/**
 * Alertas de reposición predictivas (W-03).
 *
 * Usa las ventas de los últimos 30 días y la existencia del almacén en uso para decir
 * **cuándo** se agota cada producto, no solo que está bajo.
 */
function alertasReposicion() {
  // Memoria por revisión: el Panel, la barra superior y la tarjeta llaman a esto
  // varias veces en el mismo render y recalcularlo cada vez costaba O(P + M) × 3.
  const clave = `${store._rev}|${store.activeWarehouseId()}|${todayISO()}|${diasDeCobertura()}`;
  if (alertasReposicion._clave === clave) return alertasReposicion._lista;
  const lista = stockAlerts(store.activeProducts(), store.activeMovements(), {
    today: todayISO(),
    days: 30,
    cover: diasDeCobertura(),
    warehouseId: store.activeWarehouseId(), includeNoDemand: store.state.settings.restockNoDemand !== false,
  });
  alertasReposicion._clave = clave;
  alertasReposicion._lista = sortAlerts(lista);
  return alertasReposicion._lista;
}

/** Aviso de reposición del Panel: lo urgente con su fecha y cuánto reponer. */
function alertsCardMarkup(lista = alertasReposicion()) {
  if (!lista.length || !store.state.settings.lowStockAlerts) return "";
  const resumen = alertsSummary(lista);
  const tono = { alta: "salida", media: "gestor", baja: "entrada" };
  return `<section class="card mt16" id="alertsCard" aria-labelledby="alertsTitle">
      <div class="card-h"><span class="k" id="alertsTitle">🔔 Reposición: se agota pronto</span>
        <span class="row"><span class="hint">${esc(resumen.text)}</span><button class="btn ghost small" data-act="alerts-open">Ver todos</button></span></div>
      <p class="hint">Calculado con las ventas de los últimos 30 días y la existencia del almacén en uso. «Se agota» es el día en que se acaba al ritmo actual; la sugerencia cubre ${diasDeCobertura()} días. Se ajusta en <a href="#settings" data-nav="settings">Ajustes</a>.</p>
      <div class="table-wrap"><table>
        <thead><tr><th>Producto</th><th class="r">Por día</th><th class="r">Quedan</th><th>Se agota</th><th class="r">Reponer</th><th>Prioridad</th></tr></thead>
        <tbody>${lista.slice(0, 6).map((a) => `<tr>
          <td>${esc(a.product.name)}</td><td class="mono r">${a.perDay}</td><td class="mono r">${qty(a.stock)}</td>
          <td>${esc(a.when)}</td><td class="mono r"><b>${qty(a.suggested)}</b></td>
          <td><span class="tag ${tono[a.severity] || "mov"}">${severityLabel(a.severity)}</span></td></tr>`).join("")}</tbody>
      </table></div>
    </section>`;
}

/** Modal con la lista completa de alertas y el botón para ir a reponer. */
function alertsModalMarkup(lista) { return reorderModalMarkup(); }

/**
 * Avisa al entrar (una vez al día y solo si hay algo urgente).
 *
 * La marca se guarda en el navegador con la huella de la lista: si mañana cambia lo que
 * hay que reponer, vuelve a avisar; si es lo mismo, no molesta.
 */
function maybeNotifyAlerts() {
  if (!store.state.session || !allowed("INVENTORY_VIEW") || ui._alertsNotified) return;
  ui._alertsNotified = true;
  const lista = alertasReposicion();
  if (!shouldNotify(lista, { enabled: store.state.settings.lowStockAlerts !== false })) return;
  const firma = `${todayISO()}|${alertSignature(lista.filter((a) => a.severity === "alta"))}`;
  let visto = "";
  try { visto = localStorage.getItem(`novagest.alerts.visto.${store.state.session?.id}`) || ""; } catch {}
  if (visto === firma) return;
  const urgentes = lista.filter((a) => a.severity === "alta").length;
  setTimeout(() => {
    if (ui.route !== "home" || !store.state.session || !allowed("INVENTORY_VIEW")) return;   // solo avisar en el Panel
    toast(`🔔 ${urgentes} producto(s) se agotan: revisa la reposición`, "warn");
    announce(`Aviso de reposición: ${urgentes} producto(s) urgente(s). ${alertsSummary(lista).text}`);
    // El aviso sale también como modal, para que no pase desapercibido.
    if (!ui.modal) { ui.modal = alertsModalMarkup(lista); render(); }
  }, 700);
}

function homeView() {
  const prods = store.activeProducts();
  const movs = store.activeMovements();
  const d = lastDataDate();
  const report = dashboardAnalytics(d);
  const c = store.cuadreFor(d);
  const t = cuadreCalc(c, movs.filter((m) => m.date === d));
  const prevDayISO = addDays(d, -7);
  const todayTotals = dayTotals(d, movs);
  const prevTotals = dayTotals(prevDayISO, movs);
  const low = prods.filter((p) => p.stockActual <= p.minStock && p.stockInicial > 0);
  const unidades = prods.reduce((a, p) => a + Math.max(0, p.stockActual), 0);
  const valorVenta = prods.reduce((a, p) => a + Math.max(0, p.stockActual) * p.precioVentaUsd, 0);
  const valorCosto = prods.reduce((a, p) => a + Math.max(0, p.stockActual) * (p.precioCostoUsd || 0), 0);
  const w = weekRange(d);
  const days = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(w.from, i);
    const cc = store.state.cuadres.find((x) => x.date === day);
    const dm = movs.filter((m) => m.date === day);
    days.push({ day, v: cc || dm.length ? cuadreCalc(cc || { cupUsd: 1 }, dm).venta : 0 });
  }
  const maxV = Math.max(...days.map((x) => x.v), 1);
  const byCat = {};
  prods.forEach((p) => { byCat[p.category] = (byCat[p.category] || 0) + Math.max(0, p.stockActual) * p.precioVentaUsd; });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const categoryValue = round2(cats.reduce((sum, [, value]) => sum + value, 0));
  const warehouseRows = store.warehousesActive().map((warehouse) => ({ warehouse, stats: store.warehouseStats(warehouse) }));
  const warehouseValue = round2(warehouseRows.reduce((sum, row) => sum + row.stats.valor, 0));
  const warehouseUnits = round2(warehouseRows.reduce((sum, row) => sum + row.stats.unidades, 0));
  const valuationMismatch = Math.round(categoryValue * 100) !== Math.round(warehouseValue * 100);
  const valuationDifference = round2(categoryValue - warehouseValue);
  const h = new Date().getHours();
  const saludo = h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
  const top = [...movs].filter((m) => m.type === "VENTA").reduce((a, m) => ((a[m.productName] = (a[m.productName] || 0) + m.importeUsd), a), {});
  const topList = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return `
    <section class="hero">
      <div class="hero-txt">
        <div class="eyebrow">${formatDate(todayISO())} · ${esc(store.state.settings.businessName)}</div>
        <h1>${saludo}, ${esc(store.state.session.displayName.split(" ")[0])}</h1>
        <p>${t.cuadre === 0 ? "El último cuadre está perfecto. ¡Sigue así!" : "El último cuadre tiene diferencia: revísalo."} Tienes <b>${prods.length}</b> productos y <b>${low.length}</b> alertas de stock.</p>
        <div class="row mb14">
          <span class="plat-chip"><i></i> Inventario · Venta · Caja · Análisis</span>
          <span class="plat-chip dashboard-appearance-chip" title="Apariencia activa">${paletteIcon(paletaActual())} ${esc(paletteLabel(paletaActual()))} · ${esc(themeLabel(store.state.settings.theme || "system"))}</span>
        </div>
        <div class="row">
          ${allowed("MOVEMENT_CREATE") ? `<button class="btn glow" data-act="new-movement">⇄ Registrar venta</button>` : ""}
          <button class="btn glass" data-nav="cuadre">☰ Ver cuadre</button>
          <button class="btn glass" data-act="palette">⌕ Buscar (Ctrl+K)</button>
        </div>
      </div>
      <div class="hero-side">
        <div class="ring" data-p="${Math.min(100, Math.round((t.venta / Math.max(1, maxV)) * 100))}" data-tip="Venta del día comparada con el mejor día de la semana">
          <div><b>${usd(t.venta).replace(".00", "")}</b><span>venta ${formatDate(d).slice(0, 5)}</span></div>
        </div>
        ${topList.length ? `<div class="toplist"><div class="k toplight">Más vendidos</div>${topList.map(([n, v], i) => `<div class="toplist-item"><span class="top-rank">${String(i + 1).padStart(2, "0")}</span><span class="top-product">${esc(n)}</span><b>${usd(v)}</b></div>`).join("")}</div>` : ""}
      </div>
    </section>
    ${low.length && store.state.settings.lowStockAlerts ? `<div class="banner">⚠ <strong>${low.length} productos</strong> con stock en el mínimo o agotados.</div>` : ""}
    <div class="kpis">
      ${kpi("Venta del día", usd(t.venta), `${formatDate(d)} · ${qty(t.unidades)} uds · ${sameWeekdayComparison(todayTotals.venta, prevTotals.venta, prevDayISO)}`, "teal")}
      ${kpi("Cuadre", t.cuadre === 0 ? "✔ 0.00" : usd(t.cuadre), t.cuadre === 0 ? "Cuadrado" : "Revisar diferencia", t.cuadre === 0 ? "green" : "red")}
      ${kpi("Ítems en inventario", prods.length, `${qty(unidades)} unidades en stock`, "blue")}
      ${kpi("Valor a precio venta", usd(valorVenta), `Costo registrado ${usd(valorCosto)}`, "gold")}
    </div>
    <div class="quick">
      ${allowed("MOVEMENT_CREATE") ? `<a href="#pos" data-nav="pos"><span class="q-ico qc-blue">🛒</span><strong>Venta rápida</strong><span class="hint">Registra ventas y descuenta stock</span><span class="q-go">→</span></a>` : ""}
      ${allowed("VALUES_IMPORT") ? `<a href="#importValues" data-nav="importValues"><span class="q-ico qc-gold">📥</span><strong>Importar valores</strong><span class="hint">Pega o sube desde Excel</span><span class="q-go">→</span></a>` : ""}
      ${allowed("CUADRE_VIEW") ? `<a href="#cuadre" data-nav="cuadre"><span class="q-ico qc-ok">☰</span><strong>Cuadre del día</strong><span class="hint">Caja, tasas y gastos</span><span class="q-go">→</span></a>` : ""}
      ${allowed("REPORTS_VIEW") ? `<a href="#analytics" data-nav="analytics"><span class="q-ico">📈</span><strong>Análisis y metas</strong><span class="hint">Ventas, utilidades y metas</span><span class="q-go">→</span></a>` : ""}
      ${allowed("CUSTOMER_VIEW") ? `<a href="#customers" data-nav="customers"><span class="q-ico qc-wa">🤝</span><strong>Clientes y fiados</strong><span class="hint">${usd(store.totalReceivable())} por cobrar</span><span class="q-go">→</span></a>` : ""}
      ${allowed("REPORTS_FINANCIAL") ? `<a href="#finanzas" data-nav="finanzas"><span class="q-ico">🏦</span><strong>Cuentas Transfermóvil</strong><span class="hint">Abrir Finanzas · importar / exportar .TRM</span><span class="q-go">→</span></a>` : ""}
    </div>
    ${valuationMismatch ? `<div class="banner inventory-value-alert" role="alert">⚠ <strong>Los totales de valoración no coinciden.</strong> Por categoría: <b>${usd(categoryValue)}</b>; por almacén: <b>${usd(warehouseValue)}</b>; diferencia: <b>${usd(valuationDifference)}</b>. Revisa las existencias y sus almacenes.</div>` : ""}
    <section class="card dashboard-chart-card mt16" aria-labelledby="dashboardChartTitle">
      <div class="dashboard-chart-header">
        <div class="dashboard-chart-heading"><div class="card-h"><span class="k" id="dashboardChartTitle">Evolución: ${esc(DASHBOARD_METRICS[report.metricKey].label)}</span><span class="tag mov">${esc(report.range.label)}</span></div><p class="hint">Cambia período, indicador o visualización; los datos se actualizan al instante.</p></div>
        <div class="dashboard-chart-controls" role="group" aria-label="Opciones del gráfico">
          <label class="dashboard-control"><span>Período</span><select id="dashboardRange" aria-label="Período del gráfico"><option value="7d" ${report.rangeKey === "7d" ? "selected" : ""}>Últimos 7 días</option><option value="4w" ${report.rangeKey === "4w" ? "selected" : ""}>4 semanas</option><option value="12w" ${report.rangeKey === "12w" ? "selected" : ""}>12 semanas</option></select></label>
          <label class="dashboard-control"><span>Indicador</span><select id="dashboardMetric" aria-label="Indicador del gráfico"><option value="sales" ${report.metricKey === "sales" ? "selected" : ""}>Ventas (USD)</option><option value="costs" ${report.metricKey === "costs" ? "selected" : ""}>Costos registrados</option><option value="profit" ${report.metricKey === "profit" ? "selected" : ""}>Ganancia bruta estimada</option><option value="units" ${report.metricKey === "units" ? "selected" : ""}>Unidades vendidas</option><option value="lines" ${report.metricKey === "lines" ? "selected" : ""}>Líneas de venta</option></select></label>
          <label class="dashboard-control"><span>Tipo</span><select id="dashboardType" aria-label="Tipo de gráfico"><option value="line" ${report.chartType === "line" ? "selected" : ""}>Línea</option><option value="area" ${report.chartType === "area" ? "selected" : ""}>Área</option><option value="bars" ${report.chartType === "bars" ? "selected" : ""}>Barras</option></select></label>
          <label class="dashboard-control dashboard-compare"><input type="checkbox" id="dashboardCompare" ${ui.dashboardCompare ? "checked" : ""}> <span>Comparar con el período anterior</span></label>
        </div>
      </div>
      ${dashboardChartMarkup(report.series, report.metricKey, report.chartType, report.range.label, ui.dashboardCompare ? report.previousSeries : null)}
      ${dashboardSummaryMarkup(report)}
    </section>
    <div class="grid-2 mt16 dashboard-lower-grid">
      <div class="card dashboard-category-card">
        <div class="card-h"><span class="k">Ventas por categoría</span><span class="hint">${esc(report.range.label)}</span></div>
        ${dashboardCategoryChartMarkup(report.categories, report.range.label)}
      </div>
      <div class="card">
        <div class="card-h"><span class="k">Valor del inventario por categoría</span></div>
        ${cats.map(([k, v]) => `<div class="hbar"><span>${catBadge(k)}</span><div><i data-w="${(v / (cats[0][1] || 1)) * 100}" data-cat="${esc(k)}"></i></div><b class="mono">${usd(v)}</b></div>`).join("") || `<p class="hint">Sin productos en inventario.</p>`}
        <div class="hline dashboard-total"><span>Total por categoría</span><b class="mono">${usd(categoryValue)}</b></div>
      </div>
      ${warehouseRows.length > 0 ? `<div class="card">
        <div class="card-h"><span class="k">Existencias por almacén</span><button class="btn ghost small" data-nav="warehouses">Gestionar</button></div>
        ${warehouseRows.map(({ warehouse, stats }) => `<div class="hline"><span>🏬 ${esc(warehouse.name)}${store.activeWarehouseId() === warehouse.id ? " <span class='tag entrada'>en uso</span>" : ""}</span><b class="mono">${qty(stats.unidades)} uds · ${usd(stats.valor)}</b></div>`).join("")}
        <div class="hline dashboard-total"><span>Total general</span><b class="mono">${qty(warehouseUnits)} uds · ${usd(warehouseValue)}</b></div>
      </div>` : ""}
    </div>
    ${(() => {
      // Nuevas tarjetas del Dashboard (V-06): leen el mismo cálculo que los informes.
      const desde = addDays(d, -29), hasta = d;
      const t = tarjetasDashboard(movs, desde, hasta, { catalogo: store.state.products });
      const dias = t.mejorDiaSemana;
      return `<div class="kpis mt16">
        ${kpi("Ticket medio (30 días)", usd(t.ticketMedio), `${t.tickets} venta(s) · mayor ${usd(t.ticketMayor)}`, "teal")}
        ${kpi("Días con venta", `${t.diasConVenta} / 30`, `Promedio ${usd(t.promedioDia)} por día con venta`, "blue")}
        ${kpi("Mejor día de la semana", dias ? esc(dias.nombre) : "—", dias ? usd(dias.importe) : "Sin ventas", "gold")}
        ${kpi("Mejor franja", t.mejorFranja ? esc(t.mejorFranja.label) : "—", t.mejorHora ? `Sobre las ${String(t.mejorHora.hora).padStart(2, "0")}:00 (${usd(t.mejorHora.importe)})` : "Sin hora registrada", "green")}
      </div>
      <div class="grid-2 mt14">
        ${desgloseCard("Venta por vendedor (30 días)", (() => { const r = resumenAmpliado(movs, desde, hasta, { catalogo: store.state.products }); return r.vendedores; })())}
        ${desgloseCard("Venta por medio de pago (30 días)", (() => { const r = resumenAmpliado(movs, desde, hasta, { catalogo: store.state.products }); return r.pagos; })(), { hint: `Fiado ${t.fiadoPct} %` })}
      </div>`;
    })()}
    ${alertsCardMarkup()}
    ${marginCardMarkup()}
    <div class="grid-2 mt16">
      <div class="card">
        <div class="card-h"><span class="k">Últimos movimientos</span><button class="btn ghost small" data-nav="movements">Ver todos</button></div>
        <div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Producto</th><th>Cant</th><th>Importe</th></tr></thead><tbody>
          ${[...movs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 8).map((m) => `<tr><td>${formatDate(m.date)}</td><td><span class="tag ${m.type.toLowerCase()}">${m.type}</span></td><td>${esc(m.productName)}</td><td class="mono">${qty(m.quantity)}</td><td class="mono">${usd(m.importeUsd)}</td></tr>`).join("") || `<tr><td colspan="5" class="empty">Sin movimientos</td></tr>`}
        </tbody></table></div>
      </div>
      <div class="card">
        <div class="card-h"><span class="k">Stock bajo</span></div>
        <div class="list">${low.slice(0, 10).map((p) => `<div class="li">${thumb(p, 34)}<div><strong>${esc(p.name)}</strong><div class="hint">Stock ${qty(p.stockActual)} · mín ${qty(p.minStock)}</div></div></div>`).join("") || "<p class='hint'>Todo cubierto.</p>"}</div>
      </div>
    </div>
    `;
}
/** Reposición sugerida (W-11): lista modal, disponible desde el botón fijo 🔔. */
function sugerenciasReposicion() {
  const productos = store.activeProducts(), movimientos = store.activeMovements();
  const clave = `${store._rev}|${store.activeWarehouseId()}|${todayISO()}|${diasDeCobertura()}`;
  // Las referencias también detectan reemplazos completos de estado (p. ej. restauración/importación).
  if (sugerenciasReposicion._clave === clave && sugerenciasReposicion._productos === store.state.products
      && sugerenciasReposicion._movimientos === store.state.movements) return sugerenciasReposicion._lista;
  sugerenciasReposicion._clave = clave;
  sugerenciasReposicion._productos = store.state.products;
  sugerenciasReposicion._movimientos = store.state.movements;
  sugerenciasReposicion._lista = reorderSuggestions(productos, movimientos, {
    days: 30, cover: diasDeCobertura(), warehouseId: store.activeWarehouseId(), includeNoDemand: store.state.settings.restockNoDemand !== false, includeNoDemand: store.state.settings.restockNoDemand !== false,
  });
  return sugerenciasReposicion._lista;
}
function reorderModalMarkup() {
  const lista = sugerenciasReposicion();
  const resumen = reorderSummary(lista);
  const etiqueta = { agotado: ["err", "Agotado"], urgente: ["err", "Urgente"], pronto: ["warn", "Pronto"], normal: ["ok", "Planificar"] };
  const almacen = store.activeWarehouse()?.name || "almacén en uso";
  const resumenFijo = `${resumen.count} producto(s) para reponer · ${resumen.agotados} agotado(s). Sugerido: ${qty(resumen.unidades)} unidad(es).`;
  return `<div class="modal-back reorder-back" data-act="close-modal"><section class="modal reorder-modal" role="dialog" aria-modal="true" aria-labelledby="reorderModalTitle">
    <header class="reorder-head">
      <div class="modal-h"><div class="h2" id="reorderModalTitle">🔔 Reposición sugerida</div><button type="button" class="icon-btn cerrar-btn" data-act="close-modal" aria-label="Cerrar">✕</button></div>
      <p class="hint reorder-summary">${esc(resumenFijo)} · ${esc(almacen.toLocaleUpperCase("es"))} · ventas de los últimos 30 días. La sugerencia busca cubrir ${diasDeCobertura()} días.</p>
    </header>
    <div class="table-wrap reorder-scroll" tabindex="0" aria-label="Lista de productos sugeridos para reponer"><table><thead><tr><th>Producto</th><th class="r">Vendidos</th><th class="r">Por día</th><th class="r">Quedan</th><th>Alcanza</th><th class="r">Sugerido</th><th>Estado / demanda</th></tr></thead>
      <tbody>${lista.map((f) => {
        const [tono, texto] = etiqueta[f.level] || ["ok", "Planificar"];
        const alcanza = f.daysLeft === 0 ? "Agotado" : Number.isFinite(f.daysLeft) ? `${f.daysLeft} días` : "Sin ventas recientes";
        return `<tr><td><strong>${esc(f.product.name)}</strong></td><td class="mono r">${qty(f.sold)}</td><td class="mono r">${f.perDay}</td><td class="mono r">${qty(f.product.stockActual)}</td><td>${esc(alcanza)}</td><td class="mono r"><b>${qty(f.suggested)}</b></td><td><span class="tag ${tono}">${texto}</span>${f.sold === 0 ? `<small class="hint"> · Sin ventas recientes</small>` : ""}</td></tr>`;
      }).join("") || `<tr><td colspan="7" class="empty">No hay productos que reponer dentro de la cobertura configurada.</td></tr>`}</tbody>
    </table></div>
    <footer class="row reorder-actions"><button class="btn" data-act="reorder-go">Ir al inventario</button><button class="btn ghost" data-act="alerts-silence">No avisar más hoy</button>${botonCerrar()}</footer>
  </section></div>`;
}

const kpi = (k, v, s, tone = "") => `<div class="card kpi ${tone}"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;

/* ============================ INVENTARIO ============================ */
function serviceHubMarkup(canEdit) {
  const jobs = (store.state.serviceJobs || []).filter((job) => !job.deletedAt);
  const services = (store.state.services || []).filter((item) => !item.deletedAt || jobs.some((job) => job.serviceId === item.id));
  const templateCards = IT_SERVICE_CATALOG.map((item) => {
    const added = services.some((saved) => normName(saved.name) === normName(item.name) && normName(saved.category) === normName(item.category));
    const searchText = `${item.name} ${item.category} ${item.description}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
    return { category: item.category, html: `<article class="service-template-card" data-service-category="${esc(item.category)}" data-service-search="${esc(searchText)}">
      <strong>${esc(item.name)}</strong><p>${esc(item.description)}</p>
      ${canEdit ? `<button type="button" class="btn small ${added ? "ghost" : ""}" data-service-add="${esc(item.id)}" ${added ? "disabled" : ""}>${added ? "✓ Ya agregado" : "＋ Agregar a mis servicios"}</button>` : ""}
    </article>` };
  });
  const templateCategories = [...new Set([...IT_SERVICE_CATEGORIES, ...templateCards.map((item) => item.category)])];
  const templates = templateCategories.map((category) => {
    const cards = templateCards.filter((item) => item.category === category).map((item) => item.html).join("");
    return cards ? `<section class="service-template-category" data-service-category-group="${esc(category)}"><h4>${esc(category)}</h4><div class="service-template-grid">${cards}</div></section>` : "";
  }).join("");
  const customers = (store.state.customers || []).filter((item) => !item.deletedAt);
  const cards = services.map((item) => {
    const hasPrice = item.price !== null && item.price !== undefined && item.price !== "";
    const price = hasPrice ? `${new Intl.NumberFormat("es", { maximumFractionDigits: 2 }).format(Number(item.price))} ${esc(item.currency || "USD")}` : "A cotizar";
    const serviceJobs = jobs.filter((job) => job.serviceId === item.id).map((job) => {
      const customer = customers.find((entry) => entry.id === job.customerId);
      const amount = job.quoteAmount == null ? "A cotizar" : `${new Intl.NumberFormat("es", { maximumFractionDigits: 2 }).format(Number(job.quoteAmount))} ${esc(job.currency || item.currency || "USD")}`;
      const jobStatus = { PLANNED: "PLANIFICADO", IN_PROGRESS: "EN CURSO", COMPLETED: "COMPLETADO", CANCELLED: "CANCELADO" }[job.status] || "PLANIFICADO";
      const invoiceBalance = job.invoice ? store.serviceInvoiceAmounts(job) : null;
      const invoiceVoided = Boolean(job.invoiceCredits?.some((credit) => credit.void));
      const invoiceActions = job.invoice
      ? `<button type="button" class="btn ghost small" data-print-service-invoice="${esc(job.id)}">PDF factura comercial</button><button type="button" class="btn ghost small" data-xlsx-service-invoice="${esc(job.id)}">Excel factura</button>${canEdit && invoiceBalance.due > 0 ? `<button type="button" class="btn ghost small" data-pay-service-invoice="${esc(job.id)}">Registrar pago</button><button type="button" class="btn ghost small" data-credit-service-invoice="${esc(job.id)}">Nota de crédito</button>${invoiceBalance.paid === 0 && invoiceBalance.credited === 0 && Number(job.invoice.prepaid || 0) === 0 ? `<button type="button" class="btn ghost small danger" data-void-service-invoice="${esc(job.id)}">Anular factura comercial</button>` : ""}` : ""}`
      : (canEdit && job.status !== "CANCELLED" ? `<button type="button" class="btn ghost small" data-create-service-invoice="${esc(job.id)}">＋ Crear factura comercial</button>` : "");
      const cancelAction = canEdit && !["COMPLETED", "CANCELLED"].includes(job.status)
        ? `<button type="button" class="btn ghost small danger" data-cancel-service-job="${esc(job.id)}">Cancelar servicio</button>` : "";
      const invoiceHistory = job.invoice && ((job.invoicePayments || []).length || (job.invoiceCredits || []).length)
        ? `<details class="service-invoice-history"><summary>Historial de pagos y notas (${(job.invoicePayments || []).length + (job.invoiceCredits || []).length})</summary><ul>${(job.invoicePayments || []).map((payment) => `<li>Pago registrado ${esc(payment.date)} · ${new Intl.NumberFormat("es", { maximumFractionDigits: 2 }).format(payment.amount)} ${esc(job.invoice.currency)}${payment.reference ? ` · ${esc(payment.reference)}` : ""} · ${esc(payment.by || "")}</li>`).join("")}${(job.invoiceCredits || []).map((credit) => `<li>${credit.void ? "Anulación comercial" : "Nota de crédito"} ${esc(credit.number)} · ${new Intl.NumberFormat("es", { maximumFractionDigits: 2 }).format(credit.amount)} ${esc(job.invoice.currency)} · ${esc(credit.reason)} · ${esc(credit.by || "")}</li>`).join("")}</ul></details>` : "";
    return `<div class="service-job-card"><div><b>${esc(customer?.name || "Cliente no disponible")}</b><span class="service-status">${jobStatus}</span><p>${Number(job.hours) || 0} h · ${esc(job.deliverables || "Sin entregables descritos")} · ${amount}${job.invoice ? ` · Factura ${esc(job.invoice.number)}${invoiceVoided ? " · ANULADA COMERCIALMENTE" : ""} · Pagos conciliados: ${new Intl.NumberFormat("es", { maximumFractionDigits: 2 }).format(invoiceBalance.paid)} ${esc(job.invoice.currency)} · Notas: ${new Intl.NumberFormat("es", { maximumFractionDigits: 2 }).format(invoiceBalance.credited)} · Saldo: ${new Intl.NumberFormat("es", { maximumFractionDigits: 2 }).format(invoiceBalance.due)} ${esc(job.invoice.currency)}` : ""}${job.invoiceCredits?.length ? ` · ${job.invoiceCredits.length} nota(s) de crédito` : ""}${job.cancelReason ? ` · Motivo: ${esc(job.cancelReason)}` : ""}</p></div><div class="service-entry-actions"><button type="button" class="btn ghost small" data-print-service-quote="${esc(job.id)}">Imprimir cotización</button>${invoiceActions}${canEdit && !item.deletedAt && !job.invoice && job.status !== "CANCELLED" ? `<button type="button" class="btn ghost small" data-edit-service-job="${esc(job.id)}">Editar trabajo</button>` : ""}${canEdit ? `<button type="button" class="btn ghost small" data-archive-service-job="${esc(job.id)}">Archivar</button>` : ""}${cancelAction}</div>${invoiceHistory}</div>`;
    }).join("");
    const jobSearch = jobs.filter((job) => job.serviceId === item.id).map((job) => customers.find((entry) => entry.id === job.customerId)?.name || "").join(" ");
    const searchText = `${item.name} ${item.category} ${item.description} ${item.included} ${jobSearch}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
    return `<article class="service-entry-card" data-service-status="${item.deletedAt ? "ARCHIVED" : esc(item.status || "DRAFT")}" data-service-search="${esc(searchText)}">
      <div class="service-entry-head"><div><span class="service-template-meta">${esc(item.category)}</span><h4>${esc(item.name)}</h4></div><span class="service-status ${!item.deletedAt && item.status === "ACTIVE" ? "active" : "draft"}">${item.deletedAt ? "ARCHIVADO" : item.status === "ACTIVE" ? "ACTIVO" : "BORRADOR"}</span></div>
      ${item.description ? `<p>${esc(item.description)}</p>` : ""}
      ${item.included ? `<p class="service-entry-included"><b>Alcance:</b> ${esc(item.included)}</p>` : ""}
      <div class="service-entry-foot"><span><b>${price}</b>${item.duration ? ` · ${esc(item.duration)}` : ""}</span>${canEdit && !item.deletedAt ? `<span class="service-entry-actions"><button type="button" class="btn ghost small" data-create-service-job="${esc(item.id)}">＋ Asignar trabajo</button><button type="button" class="btn ghost small" data-edit-service="${esc(item.id)}">Editar</button><button type="button" class="btn ghost small" data-archive-service="${esc(item.id)}">Archivar</button></span>` : item.deletedAt ? `<span class="hint">Servicio archivado · se conserva el historial de trabajos.</span>` : ""}</div>
      ${serviceJobs ? `<div class="service-jobs">${serviceJobs}</div>` : ""}
    </article>`;
  }).join("");
  return `<section class="service-hub" aria-label="Catálogo y trabajos de servicios">
    <p class="service-safety-note">Guía referencial, editable y no exhaustiva; no es un catálogo oficial ni fija precios o requisitos legales. Define el alcance y valida licencias, garantías y permisos con el cliente. Para activaciones, solo licencias legítimas o software libre: no se ofrecen cracks, activadores no autorizados ni elusión de licencias.</p>
    ${canEdit ? `<p class="service-invoice-guide"><b>Para crear una factura:</b> agrega una idea o crea un servicio → pulsa <b>＋ Asignar trabajo</b> y elige cliente, alcance e importe → en el trabajo guardado, pulsa <b>＋ Crear factura comercial</b>. Las facturas emitidas tendrán acciones para PDF y Excel.</p>` : ""}
    <details class="service-guide" open><summary>Catálogo de ${IT_SERVICE_CATALOG.length} servicios conocidos · ${canEdit ? "agregar ideas" : "consulta referencial"}</summary>
      <div class="service-guide-tools"><input type="search" id="serviceCatalogSearch" placeholder="Buscar servicio o tarea…" aria-label="Buscar en ideas de servicios"><select id="serviceCategoryFilter" aria-label="Filtrar ideas por categoría"><option value="">Todas las categorías</option>${IT_SERVICE_CATEGORIES.map((category) => `<option value="${esc(category)}">${esc(category)}</option>`).join("")}</select></div>
      ${templates}
    </details>
    <div class="service-entry-toolbar"><strong>Mis servicios y trabajos</strong><input type="search" id="savedServiceSearch" placeholder="Buscar servicio o cliente…" aria-label="Buscar servicios guardados"><select id="serviceStatusFilter" aria-label="Filtrar servicios por estado"><option value="">Todos los estados</option><option value="ACTIVE">Activos</option><option value="DRAFT">Borradores</option></select></div>
    <div class="service-entry-grid">${cards || `<p class="hint">Aún no hay servicios guardados. ${canEdit ? "Usa «＋ Nuevo servicio» o elige ideas del catálogo referencial." : "Solicita permiso de edición de inventario para administrar servicios."}</p>`}</div>
  </section>`;
}

function serviceModal(service = null, suggestion = null) {
  const source = suggestion || service || {};
  const categories = [...new Set([...IT_SERVICE_CATEGORIES, source.category || "", "Otros servicios informáticos"])].filter(Boolean);
  const currency = ["USD", "CUP", "MLC", "EUR"].includes(source.currency) ? source.currency : "USD";
  const picker = !service ? `<label class="span-2">Cargar una idea referencial<select id="serviceTemplatePicker"><option value="">— Servicio personalizado —</option>${IT_SERVICE_CATALOG.map((item) => `<option value="${esc(item.id)}" ${suggestion?.id === item.id ? "selected" : ""}>${esc(item.category)} · ${esc(item.name)}</option>`).join("")}</select></label>` : "";
  modal(service ? "Editar servicio" : "Nuevo servicio", `
    <p class="hint">Configura tu oferta y su alcance. La tarifa es opcional y no viene sugerida por NovaGest.</p>
    <div class="form-grid">${picker}
      <label>Nombre del servicio<input name="name" maxlength="120" value="${esc(source.name || "")}" required></label>
      <label>Categoría<select name="category">${categories.map((c) => `<option value="${esc(c)}" ${source.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
      <label class="span-2">Descripción para mostrar<textarea name="description" maxlength="1200" rows="3">${esc(source.description || "")}</textarea></label>
      <label class="span-2">Alcance / qué incluye<textarea name="included" maxlength="1600" rows="3" placeholder="Entregables, límites, requisitos y lo que se cotiza aparte">${esc(source.included || "")}</textarea></label>
      <label>Duración estimada<input name="duration" maxlength="100" value="${esc(source.duration || "")}" placeholder="Ej. 2 horas · acordar tras diagnóstico"></label>
      <label>Estado<select name="status"><option value="DRAFT" ${(source.status || "DRAFT") === "DRAFT" ? "selected" : ""}>Borrador</option><option value="ACTIVE" ${source.status === "ACTIVE" ? "selected" : ""}>Activo</option></select></label>
      <label>Tarifa opcional<input name="price" type="number" min="0" max="1000000000000" step="0.01" value="${esc(source.price ?? "")}" placeholder="Vacío = a cotizar"></label>
      <label>Moneda<select name="currency">${["USD", "CUP", "MLC", "EUR"].map((c) => `<option value="${c}" ${currency === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
    </div>
    <p class="hint">No introduzcas contraseñas, claves de software ni datos de acceso en la descripción.</p>
    <div class="row mt14"><button class="btn">${service ? "Guardar cambios" : "Guardar servicio"}</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "serviceForm", `data-id="${esc(service?.id || "")}"`);
}

function serviceJobModal(service, job = null) {
  const customers = (store.state.customers || []).filter((item) => !item.deletedAt);
  const source = job || {};
  const customerOptions = customers.map((customer) => `<option value="${esc(customer.id)}" ${source.customerId === customer.id ? "selected" : ""}>${esc(customer.name)}</option>`).join("");
  modal(job ? "Editar trabajo de servicio" : "Asignar trabajo a cliente", `
    <p class="hint"><b>${esc(service.name)}</b> · registra cliente, horas, entregables y una cotización opcional.</p>
    ${customers.length ? "" : `<p class="banner warn">Primero agrega un cliente en «Clientes y fiados».</p>`}
    <div class="form-grid">
      <label class="span-2">Cliente<select name="customerId" required ${customers.length ? "" : "disabled"}><option value="">Selecciona un cliente</option>${customerOptions}</select></label>
      <label>Horas de trabajo<input type="number" name="hours" min="0" max="100000" step="0.25" value="${esc(source.hours ?? "0")}" required></label>
      <label>Estado<select name="status"><option value="PLANNED" ${(!source.status || source.status === "PLANNED") ? "selected" : ""}>Planificado</option><option value="IN_PROGRESS" ${source.status === "IN_PROGRESS" ? "selected" : ""}>En curso</option><option value="COMPLETED" ${source.status === "COMPLETED" ? "selected" : ""}>Completado</option></select></label>
      <label class="span-2">Entregables / alcance acordado<textarea name="deliverables" maxlength="2000" rows="4" required>${esc(source.deliverables || service.included || service.description || "")}</textarea></label>
      <label>Cotización opcional<input type="number" name="quoteAmount" min="0" max="1000000000000" step="0.01" value="${esc(source.quoteAmount ?? "")}" placeholder="Vacío = a cotizar"></label>
      <label>Moneda<select name="currency">${["USD", "CUP", "MLC", "EUR"].map((currency) => `<option value="${currency}" ${(source.currency || service.currency || "USD") === currency ? "selected" : ""}>${currency}</option>`).join("")}</select></label>
    </div>
    <p class="hint">La cotización impresa es orientativa y no constituye factura fiscal ni confirmación de pago. No incluyas contraseñas, números bancarios ni códigos en entregables.</p>
    <div class="row mt14"><button class="btn" ${customers.length ? "" : "disabled"}>${job ? "Guardar cambios" : "Guardar trabajo"}</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "serviceJobForm", `data-id="${esc(job?.id || "")}" data-service-id="${esc(service.id)}"`);
}

function newCommercialInvoiceNumber() {
  if (!globalThis.crypto?.getRandomValues) return null;
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  return `COM-${todayISO().replace(/-/g, "")}-${[...bytes].map((value) => value.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function serviceInvoiceModal(job) {
  const service = (store.state.services || []).find((item) => item.id === job?.serviceId);
  const customer = (store.state.customers || []).find((item) => item.id === job?.customerId);
  if (!job || !service || !customer) return toast("No se encontró el servicio, trabajo o cliente activo.", "err");
  if (job.invoice) return toast("Este trabajo ya tiene una factura comercial emitida, que es inmutable.", "err");
  const invoiceNumber = newCommercialInvoiceNumber();
  if (!invoiceNumber) return toast("No hay un generador criptográfico disponible para crear una referencia segura.", "err");
  const qty = Number(job.hours) > 0 ? Number(job.hours) : 1;
  const unitPrice = job.quoteAmount != null && qty ? Number(job.quoteAmount) / qty : Number(service.price || 0);
  const accounts = ui.invoiceAccounts || [];
  const accountOptions = accounts.map((item) => `<option value="${esc(item.id)}">${esc(item.alias || "Cuenta Transfermóvil")} · ${esc(item.masked_account || `•••• ${item.last4 || ""}`)}${item.currency ? ` · ${esc(item.currency)}` : ""}</option>`).join("");
  modal("Emitir factura comercial", `
    <div class="banner warn"><b>Documento comercial, no fiscal.</b> La jurisdicción y requisitos tributarios aún no se han confirmado. Esta factura no certifica cumplimiento legal ni confirma un pago.</div>
    <p class="hint"><b>${esc(service.name)}</b> · ${esc(customer.name)}. Emitirla congela una copia inmutable asociada a este trabajo.</p>
    <div class="form-grid">
      <label>Referencia comercial no fiscal<input name="number" value="${esc(invoiceNumber)}" readonly><small>Referencia aleatoria de uso interno, no numeración fiscal.</small></label>
      <label>Fecha de emisión<input name="issueDate" type="date" value="${esc(todayISO())}" required></label>
      <label>Fecha de vencimiento<input name="dueDate" type="date" value="" required></label>
      <label>Moneda<select name="currency">${["USD", "CUP", "MLC", "EUR"].map((c) => `<option value="${c}" ${(job.currency || service.currency || "USD") === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
      <fieldset class="span-2 service-invoice-lines"><legend>Líneas de detalle (hasta 5)</legend><div class="service-invoice-line-head"><span>Descripción</span><span>Cantidad</span><span>Precio unitario</span></div>${Array.from({ length: 5 }, (_, index) => `<div class="service-invoice-line"><input aria-label="Descripción de línea ${index + 1}" name="lineDescription${index + 1}" maxlength="500" value="${index === 0 ? esc(job.deliverables || service.name) : ""}" ${index === 0 ? "required" : ""}><input aria-label="Cantidad de línea ${index + 1}" name="lineQuantity${index + 1}" type="number" min="0.01" max="100000" step="0.01" value="${index === 0 ? esc(qty) : ""}" ${index === 0 ? "required" : ""}><input aria-label="Precio unitario de línea ${index + 1}" name="lineUnitPrice${index + 1}" type="number" min="0" max="1000000000000" step="0.01" value="${index === 0 ? esc(unitPrice) : ""}" ${index === 0 ? "required" : ""}></div>`).join("")}</fieldset>
      <label>Descuento (importe)<input name="discount" type="number" min="0" max="1000000000000" step="0.01" value="0"></label>
      <label class="span-2">Cuenta propia Transfermóvil (opcional)<select name="paymentAccountId"><option value="">— No indicar cuenta —</option>${accountOptions}</select><small>Cuenta enmascarada; no se copia el número completo a la factura. La selección no verifica pagos.</small></label>
      <label class="span-2">Condiciones / notas<textarea name="notes" maxlength="1000" rows="2" placeholder="Condiciones comerciales, alcance excluido, método de pago"></textarea></label>
    </div>
    <div class="service-invoice-preview" id="serviceInvoicePreview" aria-live="polite" aria-atomic="true"></div>
    ${accounts.length ? "" : `<p class="hint">No hay cuentas disponibles o tu rol no tiene permiso de lectura del directorio. Se puede emitir sin indicar una cuenta.</p>`}
    <p class="hint">Los totales se calculan en la moneda elegida y se redondean a 2 decimales. Guardar la factura bloquea la edición del trabajo para preservar la copia emitida.</p>
    <div class="row mt14"><button class="btn">Emitir factura comercial</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "serviceInvoiceForm", `data-job-id="${esc(job.id)}"`);
}

function serviceInvoicePaymentModal(job) {
  if (!job?.invoice) return toast("Factura no disponible.", "err");
  const balance = store.serviceInvoiceAmounts(job);
  modal(`Registrar pago · ${esc(job.invoice.number)}`, `<p class="hint">Saldo pendiente: <b>${new Intl.NumberFormat("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(balance.due)} ${esc(job.invoice.currency)}</b>. Solo registra dinero efectivamente recibido y conciliado; elegir una cuenta no significa que haya pago.</p><div class="form-grid"><label>Importe recibido<input name="amount" type="number" min="0.01" max="${balance.due}" step="0.01" required></label><label>Fecha de recepción<input name="date" type="date" value="${esc(todayISO())}" required></label><label class="span-2">Referencia / comprobante (opcional)<input name="reference" maxlength="300" placeholder="Identificador o nota de conciliación"></label></div><div class="row mt14"><button class="btn">Guardar pago conciliado</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "serviceInvoicePaymentForm", `data-job-id="${esc(job.id)}"`);
}

function serviceCreditNoteModal(job) {
  if (!job?.invoice) return toast("Factura no disponible.", "err");
  const balance = store.serviceInvoiceAmounts(job);
  modal(`Nota de crédito · ${esc(job.invoice.number)}`, `<p class="hint">Documento comercial de ajuste. Original y nota quedarán conservados en el historial. Saldo sin pagar máximo para esta nota: <b>${new Intl.NumberFormat("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(balance.due)} ${esc(job.invoice.currency)}</b>.</p><div class="banner warn">No es una anulación fiscal ni un reembolso bancario. El sistema limita la nota al saldo aún no pagado; procesa y conserva por separado cualquier reembolso externo.</div><div class="form-grid"><label>Importe de crédito<input name="amount" type="number" min="0.01" max="${balance.due}" step="0.01" required></label><label class="span-2">Motivo<textarea name="reason" minlength="3" maxlength="500" required></textarea></label></div><div class="row mt14"><button class="btn">Registrar nota de crédito</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "serviceCreditNoteForm", `data-job-id="${esc(job.id)}"`);
}

function serviceInvoiceLines(form) {
  const lines = [];
  for (let index = 1; index <= 5; index++) {
    const description = String(form.elements.namedItem(`lineDescription${index}`)?.value || "").trim();
    const quantityRaw = String(form.elements.namedItem(`lineQuantity${index}`)?.value || "").trim();
    const priceRaw = String(form.elements.namedItem(`lineUnitPrice${index}`)?.value || "").trim();
    if (!description && !quantityRaw && !priceRaw) continue;
    const quantity = Number(quantityRaw), unitPrice = Number(priceRaw);
    if (!description || description.length > 500 || !Number.isFinite(quantity) || quantity <= 0 || quantity > 100000 || !Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > 1e12) return { error: `Revisa la descripción, cantidad y precio de la línea ${index}.` };
    lines.push({ description, quantity, unitPrice: round2(unitPrice), amount: round2(quantity * unitPrice) });
  }
  if (!lines.length) return { error: "Agrega al menos una línea de detalle." };
  return { lines };
}

function updateServiceInvoicePreview(form) {
  const preview = document.getElementById("serviceInvoicePreview");
  if (!preview || !form) return;
  const lineResult = serviceInvoiceLines(form);
  const discount = Number(form.elements.namedItem("discount")?.value);
  const currency = ["USD", "CUP", "MLC", "EUR"].includes(form.elements.namedItem("currency")?.value) ? form.elements.namedItem("currency").value : "USD";
  if (lineResult.error || !Number.isFinite(discount) || discount < 0) {
    preview.innerHTML = `<p class="service-invoice-preview-error">${esc(lineResult.error || "Revisa el descuento.")}</p>`;
    return;
  }
  const subtotal = round2(lineResult.lines.reduce((sum, line) => sum + line.amount, 0));
  const taxable = round2(subtotal - discount), total = taxable;
  if (discount > subtotal || ![subtotal, taxable, total].every(Number.isFinite)) {
    preview.innerHTML = `<p class="service-invoice-preview-error">El descuento no puede superar el subtotal.</p>`;
    return;
  }
  const money = (value) => `${new Intl.NumberFormat("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} ${currency}`;
  preview.innerHTML = `<strong>Vista previa del total comercial · ${lineResult.lines.length} línea(s)</strong><dl><dt>Subtotal comercial</dt><dd>${money(subtotal)}</dd><dt>Descuento comercial</dt><dd>−${money(discount)}</dd><dt class="service-invoice-total">Total comercial (sin impuestos)</dt><dd class="service-invoice-total">${money(total)}</dd><dt>Saldo inicial</dt><dd><b>${money(total)}</b></dd></dl>`;
}

function makeServiceInvoice(job, form) {
  if (!allowed("INVENTORY_EDIT")) return { error: "Tu rol no puede emitir facturas de servicios." };
  if (!job || job.invoice || job.status === "CANCELLED") return { error: "Trabajo no disponible, cancelado o ya facturado." };
  const number = String(form.number || "").trim(), issueDate = String(form.issueDate || ""), dueDate = String(form.dueDate || "");
  const currency = String(form.currency || "").toUpperCase(), discount = Number(form.discount || 0);
  const notes = String(form.notes || "").trim().slice(0, 1000);
  const lineResult = serviceInvoiceLines({ elements: { namedItem: (name) => ({ value: form[name] }) } });
  if (lineResult.error) return lineResult;
  if (!/^COM-\d{8}-[A-F0-9]{12}$/.test(number) || !/^\d{4}-\d{2}-\d{2}$/.test(issueDate) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || dueDate < issueDate) return { error: "Revisa el número comercial y las fechas de emisión/vencimiento." };
  if (!["USD", "CUP", "MLC", "EUR"].includes(currency) || !Number.isFinite(discount) || discount < 0) return { error: "Hay valores inválidos o fuera de rango en la factura." };
  const lines = lineResult.lines.map(({ description, quantity, unitPrice }) => ({ description, quantity, unitPrice }));
  const subtotal = round2(lines.reduce((sum, line) => sum + round2(line.quantity * line.unitPrice), 0));
  if (discount > subtotal) return { error: "El descuento no puede superar el subtotal." };
  const taxable = round2(subtotal - discount), total = taxable;
  const account = (ui.invoiceAccounts || []).find((item) => item.id === form.paymentAccountId);
  return { invoice: {
    documentType: "COMMERCIAL_INVOICE_NOT_TAX", number, issueDate, dueDate, currency,
    description: lines.map((line) => line.description).join(" · ").slice(0, 2000), lines,
    quantity: 1, unitPrice: subtotal, subtotal, discount: round2(discount), taxableAmount: taxable, taxRate: 0, taxAmount: 0, total,
    prepaid: 0, amountDue: total,
    paymentAccountId: account?.id || null,
    paymentAccountLabel: account ? `${String(account.alias || "Cuenta Transfermóvil").slice(0, 100)} · ${String(account.masked_account || `•••• ${account.last4 || ""}`).slice(0, 30)}` : "",
    notes, issuedAt: Date.now(), issuedBy: String(store.state.session?.displayName || "").slice(0, 120),
  } };
}

function printServiceInvoice(jobId) {
  const job = (store.state.serviceJobs || []).find((item) => item.id === jobId && !item.deletedAt && item.invoice);
  const service = (store.state.services || []).find((item) => item.id === job?.serviceId);
  const customer = (store.state.customers || []).find((item) => item.id === job?.customerId);
  const inv = job?.invoice;
  if (!job || !service || !inv) return toast("No se encontró la factura comercial.", "err");
  const settlement = store.serviceInvoiceAmounts(job);
  const invoiceVoided = Boolean(job.invoiceCredits?.some((credit) => credit.void));
  const lines = inv.lines || [{ description: inv.description, quantity: inv.quantity, unitPrice: inv.unitPrice }];
  const money = (amount) => `${new Intl.NumberFormat("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amount) || 0)} ${esc(inv.currency)}`;
  let area = document.querySelector("#serviceInvoiceArea");
  if (!area) { area = document.createElement("section"); area.id = "serviceInvoiceArea"; area.className = "service-invoice-area"; document.body.appendChild(area); }
  area.innerHTML = `<header><p class="service-quote-kicker">${invoiceVoided ? "ANULACIÓN COMERCIAL · NO FISCAL" : "Factura comercial · no fiscal"}</p><h1>${esc(service.name)}</h1><p>${esc(service.category)}</p></header>
    <section><p><b>Referencia:</b> ${esc(inv.number)}</p><p><b>Emitida:</b> ${esc(inv.issueDate)} · <b>Vencimiento:</b> ${esc(inv.dueDate)}</p><p><b>Cliente:</b> ${esc(customer?.name || "Cliente")}</p><p><b>Trabajo:</b> ${esc(job.id)}</p></section>
    <section><h2>Detalle</h2><table><thead><tr><th>Descripción</th><th>Cantidad</th><th>Precio unitario</th><th>Importe</th></tr></thead><tbody>${lines.map((line) => `<tr><td>${esc(line.description).replace(/\n/g, "<br>")}</td><td>${line.quantity}</td><td>${money(line.unitPrice)}</td><td>${money(round2(Number(line.quantity) * Number(line.unitPrice)))}</td></tr>`).join("")}</tbody></table>
    <p>Subtotal comercial: ${money(inv.subtotal)}<br>Descuento: −${money(inv.discount)}<br><b>Total comercial (sin impuestos): ${money(inv.total)}</b><br>Anticipo declarado en emisión (no conciliado): ${money(inv.prepaid)}<br>Pagos recibidos y registrados: ${money(settlement.paid)}<br>Notas de crédito registradas: ${money(settlement.credited)}<br><b>Saldo según pagos conciliados y notas: ${money(settlement.due)}</b></p></section>
    ${(job.invoicePayments || []).length ? `<section><h2>Pagos conciliados</h2><ul>${job.invoicePayments.map((payment) => `<li>${esc(payment.date)} · ${money(payment.amount)}${payment.reference ? ` · ${esc(payment.reference)}` : ""} · ${esc(payment.by)}</li>`).join("")}</ul></section>` : ""}
    ${(job.invoiceCredits || []).length ? `<section><h2>Notas de crédito</h2><ul>${job.invoiceCredits.map((note) => `<li>${note.void ? "Anulación comercial" : "Nota de crédito"} ${esc(note.number)} · ${money(note.amount)} · ${esc(note.reason)}</li>`).join("")}</ul></section>` : ""}
    ${inv.paymentAccountLabel ? `<section><b>Cuenta propia Transfermóvil:</b> ${esc(inv.paymentAccountLabel)}<p>No constituye confirmación del pago.</p></section>` : ""}
    ${inv.notes ? `<section><h2>Condiciones / notas</h2><p>${esc(inv.notes).replace(/\n/g, "<br>")}</p></section>` : ""}
    <p class="service-quote-disclaimer">Documento comercial generado por NovaGest. No es factura fiscal ni acredita pago o cumplimiento tributario. Verifique los requisitos locales antes de usarlo para fines fiscales.</p>`;
  const root = document.documentElement;
  root.classList.add("print-service-invoice");
  const cleanup = () => { root.classList.remove("print-service-invoice"); area.remove(); };
  window.addEventListener("afterprint", cleanup, { once: true });
  window.print();
  setTimeout(() => { if (root.classList.contains("print-service-invoice")) cleanup(); }, 60000);
}

async function exportServiceInvoiceXlsx(jobId) {
  const job = (store.state.serviceJobs || []).find((item) => item.id === jobId && !item.deletedAt && item.invoice);
  const service = (store.state.services || []).find((item) => item.id === job?.serviceId);
  const customer = (store.state.customers || []).find((item) => item.id === job?.customerId);
  const i = job?.invoice;
  if (!job || !i) return toast("No se encontró la factura comercial.", "err");
  const settlement = store.serviceInvoiceAmounts(job);
  const lines = i.lines || [{ description: i.description, quantity: i.quantity, unitPrice: i.unitPrice }];
  try {
    const XLSX = await loadXLSX();
    const safeText = (value) => /^[\s]*[=+@\-]/.test(String(value ?? "")) ? `'${String(value)}` : String(value ?? "");
    const rows = [
      ["FACTURA COMERCIAL · NO FISCAL"], ["Referencia", safeText(i.number)], ["Fecha", safeText(i.issueDate)], ["Vencimiento", safeText(i.dueDate)],
      ["Cliente", safeText(customer?.name)], ["Servicio", safeText(service?.name)], ["Trabajo", safeText(job.id)], ["Moneda", safeText(i.currency)], [],
      ["Descripción", "Cantidad", "Precio unitario", "Importe"], ...lines.map((line) => [safeText(line.description), line.quantity, line.unitPrice, round2(line.quantity * line.unitPrice)]), [],
      ["Subtotal comercial", i.subtotal], ["Descuento comercial", i.discount], ["Total comercial (sin impuestos)", i.total], ["Anticipo declarado al emitir (no conciliado)", i.prepaid], ["Pagos recibidos registrados", settlement.paid], ["Notas de crédito registradas", settlement.credited], ["Saldo con pagos conciliados", settlement.due],
      ...((job.invoicePayments || []).length ? [["Fecha de pago", "Importe", "Referencia", "Registrado por"], ...(job.invoicePayments || []).map((payment) => [payment.date, payment.amount, safeText(payment.reference), safeText(payment.by)])] : []),
      ...((job.invoiceCredits || []).length ? [["Tipo de ajuste", "Referencia", "Importe", "Motivo", "Registrado por"], ...(job.invoiceCredits || []).map((note) => [note.void ? "Anulación comercial" : "Nota de crédito", safeText(note.number), note.amount, safeText(note.reason), safeText(note.by)])] : []),
      ["Cuenta Transfermóvil (enmascarada)", safeText(i.paymentAccountLabel)], ["Notas", safeText(i.notes)], ["Aviso", "Documento comercial, no fiscal. No confirma pago ni cumplimiento tributario."],
    ];
    const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [{ wch: 42 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, ws, "Factura comercial");
    XLSX.writeFile(wb, `factura-comercial-${i.number}.xlsx`);
    toast("Factura comercial exportada a Excel", "ok");
  } catch (e) { toast(e?.message || "No se pudo generar el Excel.", "err"); }
}

function printServiceQuote(jobId) {
  const job = (store.state.serviceJobs || []).find((item) => item.id === jobId && !item.deletedAt);
  const service = (store.state.services || []).find((item) => item.id === job?.serviceId);
  const customer = (store.state.customers || []).find((item) => item.id === job?.customerId);
  if (!job || !service) return toast("No se encontró el trabajo para cotizar.", "err");
  const amount = job.quoteAmount == null ? "A cotizar" : `${new Intl.NumberFormat("es", { maximumFractionDigits: 2 }).format(Number(job.quoteAmount))} ${esc(job.currency || service.currency || "USD")}`;
  const ref = `COT-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${esc(job.id.slice(-6).toUpperCase())}`;
  let area = document.querySelector("#serviceQuoteArea");
  if (!area) { area = document.createElement("section"); area.id = "serviceQuoteArea"; area.className = "service-quote-area"; document.body.appendChild(area); }
  area.innerHTML = `<header><p class="service-quote-kicker">Propuesta de servicio informático</p><h1>${esc(service.name)}</h1><p>${esc(service.category)}</p></header>
    <section><p><b>Referencia:</b> ${ref}</p><p><b>Fecha:</b> ${esc(todayISO())}</p><p><b>Cliente:</b> ${esc(customer?.name || "Cliente")}</p></section>
    <section><h2>Alcance y entregables</h2><p>${esc(String(job.deliverables || "")).replace(/\n/g, "<br>")}</p></section>
    <section class="service-quote-summary"><p><b>Horas estimadas:</b> ${Number(job.hours) || 0}</p><p><b>Importe propuesto:</b> ${amount}</p></section>
    <p class="service-quote-disclaimer">Documento de propuesta orientativa; no es factura fiscal, no certifica obligaciones tributarias ni confirma un pago. Alcance, plazo, licencias, garantías y condiciones deben acordarse por escrito.</p>`;
  const root = document.documentElement;
  root.classList.add("print-service-quote");
  const cleanup = () => { root.classList.remove("print-service-quote"); area.remove(); };
  window.addEventListener("afterprint", cleanup, { once: true });
  window.print();
  setTimeout(() => { if (root.classList.contains("print-service-quote")) cleanup(); }, 60000);
}

function servicesView() {
  const canEdit = allowed("INVENTORY_EDIT");
  const active = (store.state.services || []).filter((item) => !item.deletedAt).length;
  const activeJobs = (store.state.serviceJobs || []).filter((item) => !item.deletedAt).length;
  return `<section class="services-module" aria-labelledby="servicesModuleTitle">
    <header class="services-module-head"><div><p class="eyebrow">Operación · Catálogo y trabajos</p><h1 id="servicesModuleTitle">Servicios</h1><p class="hint">Administra servicios, trabajos por cliente, facturas comerciales y sus exportaciones.</p></div>${canEdit ? `<button type="button" class="btn service-new-btn" data-act="new-service" aria-label="＋ Nuevo servicio"><span class="service-new-icon" aria-hidden="true">+</span><span>Nuevo servicio</span></button>` : ""}</header>
    <div class="summary services-summary"><span><b>${active}</b> servicios activos</span><span><b>${activeJobs}</b> trabajos activos</span><span>Facturas comerciales: no fiscales</span></div>
    ${serviceHubMarkup(canEdit)}
  </section>`;
}

function inventoryView() {
  const all = store.activeProducts();
  const wh = store.activeWarehouse();
  let list = all.filter((p) => (ui.cat === "TODAS" || p.category === ui.cat) &&
    (!ui.q || has(p.name, ui.q) || has(p.category, ui.q) || has(p.observaciones || "", ui.q) || has(p.barcode || "", ui.q)));
  if (ui.filter === "STOCK") list = list.filter((p) => p.stockActual > 0);
  if (ui.filter === "AGOTADOS") list = list.filter((p) => p.stockActual <= 0);
  if (ui.filter === "BAJO") list = list.filter((p) => p.stockActual <= p.minStock);
  if (ui.filter === "AQUI") list = list.filter((p) => store.stockIn(p, wh?.id) !== 0);
  const sorters = {
    name: (a, b) => a.name.localeCompare(b.name, "es"),
    stock: (a, b) => b.stockActual - a.stockActual,
    price: (a, b) => b.precioVentaUsd - a.precioVentaUsd,
    cat: (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
  };
  list = [...list].sort(sorters[ui.sort] || sorters.name);
  const canEdit = allowed("INVENTORY_EDIT");
  const canImp = allowed("VALUES_IMPORT");
  const multi = store.warehousesActive().length > 1;
  const tot = {
    ini: list.reduce((a, p) => a + p.stockInicial, 0), act: list.reduce((a, p) => a + p.stockActual, 0),
    val: list.reduce((a, p) => a + Math.max(0, p.stockActual) * p.precioVentaUsd, 0),
    wh: list.reduce((a, p) => a + store.stockIn(p, wh?.id), 0),
  };
  const cols = 10 + (canEdit ? 1 : 0) + (multi ? 1 : 0);
  const cats = [...new Set(all.map((p) => p.category))].sort();
  const inventorySubtitle = `${list.length} productos · ${wh?.name || "Almacén"}${ui.filter !== "TODOS" ? ` · ${ui.filter}` : ""}${ui.cat !== "TODAS" ? ` · ${ui.cat}` : ""}`;
  return `
    ${printReportHeader("Inventario", inventorySubtitle)}
    ${allowed("WAREHOUSE_CLEAR") ? `<p><button class="btn danger" data-act="project-reset">⚠ Vaciar datos del proyecto</button></p>` : ""}
    <div class="toolbar">
      <div class="chips">
        ${[["AQUI", `En ${wh?.code || wh?.name || "almacén"}`], ["TODOS", "Catálogo completo"], ["STOCK", "Con stock"], ["BAJO", "Stock bajo"], ["AGOTADOS", "Agotados"]].map(([k, l]) => `<button class="chip ${ui.filter === k ? "on" : ""}" data-filter="${k}">${l}</button>`).join("")}
      </div>
      <div class="row">
        <select id="catFilter" class="sel"><option value="TODAS">Todas las categorías</option>${cats.map((c) => `<option ${ui.cat === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
        <select id="sortSel" class="sel">${[["name", "Orden: nombre"], ["cat", "Orden: categoría"], ["stock", "Orden: stock"], ["price", "Orden: precio"]].map(([k, l]) => `<option value="${k}" ${ui.sort === k ? "selected" : ""}>${l}</option>`).join("")}</select>
        <button class="btn ghost" data-act="scan-inventory">📷 Escanear código</button>
        ${canEdit ? `<button class="btn" data-act="new-product">＋ Nuevo producto</button>` : ""}
        ${canImp ? `<button class="btn ghost" data-act="iv-go" data-tip="Pegar del Excel, subir un archivo o escribir los valores de este almacén">📥 Importar valores</button>` : ""}
        <button class="btn gold" data-act="print" data-tip="Imprimir este inventario o guardarlo como PDF">PDF</button>
        <button class="btn ghost" data-nav="warehouses" data-tip="Crear almacenes y ver sus entradas">🏬 Almacenes</button>
      </div>
    </div>
    <p class="hint">Por defecto se muestran las existencias del almacén en uso. «Catálogo completo» incluye productos compartidos, incluso sin existencias aquí.</p>
    <div class="summary">
      <span><b>${list.length}</b> ítems${list.length !== all.length ? ` de ${all.length}` : ""}</span>
      <span>Stock inicial <b>${qty(tot.ini)}</b></span><span>Stock actual <b>${qty(tot.act)}</b></span><span>Valor <b>${usd(tot.val)}</b></span>
      ${multi ? `<span>En «${esc(wh?.name || "")}» <b>${qty(tot.wh)}</b> uds</span>` : ""}
      <span class="hint">Fuente: hoja 25 9 26</span>
    </div>
    <div class="card table-wrap flush sticky-data-wrap inventory-table-scroll" id="printArea">
      <table class="inv">
        <thead><tr>
          <th class="num">Nº</th><th></th><th>PRODUCTOS</th><th class="r">STOCK INICIAL</th><th class="r">STOCK ACTUAL</th>
          ${multi ? `<th class="r" data-tip="Existencia en el almacén seleccionado arriba">EN ${esc(wh?.code || wh?.name || "")}</th>` : ""}
          <th class="r">PRECIO VENTA</th><th class="r">P. COSTO</th><th class="r">COMISION</th><th>Categoría</th><th>Observ.</th>${canEdit ? "<th></th>" : ""}
        </tr></thead>
        <tbody>
          ${list.map((p, i) => {
            const stockAqui = store.stockIn(p, wh?.id);
            const stockTotalClass = ui.filter === "TODOS" && p.stockActual <= 0 ? "neutral" : p.stockActual <= 0 ? "out" : p.stockActual <= p.minStock ? "low" : "ok";
            const stockAquiClass = ui.filter === "TODOS" && stockAqui <= 0 ? "neutral" : stockAqui <= 0 ? "out" : stockAqui <= p.minStock ? "low" : "ok";
            return `
            <tr>
              <td class="num mono">${i + 1}</td>
              <td>${thumb(p)}</td>
              <td><strong>${hl(p.name)}</strong>${p.barcode ? `<div class="hint mono">▦ ${esc(p.barcode)}</div>` : ""}</td>
              <td class="mono r">${qty(p.stockInicial)}</td>
              <td class="mono r"><span class="stock ${stockTotalClass}" ${p.stockActual <= 0 ? `data-tip="Sin existencias en los almacenes activos"` : ""}>${qty(p.stockActual)}</span></td>
              ${multi ? `<td class="mono r"><span class="stock ${stockAquiClass}" ${stockAqui <= 0 ? `data-tip="Sin existencias en el almacén en uso"` : ""}>${qty(stockAqui)}</span></td>` : ""}
              <td class="mono r">${usd(p.precioVentaUsd)}${p.precioVenta2Usd ? `<div class="hint">V2 ${usd(p.precioVenta2Usd)}</div>` : ""}</td>
              <td class="mono r">${p.precioCostoUsd ? usd(p.precioCostoUsd) : "—"}</td>
              <td class="mono r">${p.comisionCup ? cup(p.comisionCup) : "—"}</td>
              <td>${catBadge(p.category)}</td>
              <td class="hint">${esc(p.observaciones || "")}</td>
              ${canEdit ? `<td class="actions"><button class="icon-btn" data-edit-product="${p.id}" title="Modificar">✎</button><button class="icon-btn" data-quick-mov="${p.id}" title="Movimiento">⇄</button>${multi && canEdit ? `<button class="icon-btn" data-send-wh="${p.id}" title="Traspasar a otro almacén">🏬</button>` : ""}<button class="icon-btn danger" data-del-product="${p.id}" title="Enviar a papelera">🗑</button></td>` : ""}
            </tr>`;
          }).join("") || `<tr><td colspan="${cols}" class="empty">${ui.filter === "AQUI" && !ui.q ? `Este almacén no tiene productos con existencias. El catálogo compartido sigue disponible.` : `Ningún producto coincide con “${esc(ui.q)}”.`}</td></tr>`}
        </tbody>
        <tfoot><tr><td></td><td></td><td>TOTAL · ${list.length} ítems</td><td class="mono r">${qty(tot.ini)}</td><td class="mono r">${qty(tot.act)}</td>${multi ? `<td class="mono r">${qty(tot.wh)}</td>` : ""}<td colspan="${canEdit ? 6 : 5}"></td></tr></tfoot>
      </table>
    </div>
    ${canEdit ? `<button class="fab" data-act="new-product">+</button>` : ""}`;
}

function hl(text) {
  const s = esc(text);
  if (!ui.q) return s;
  const q = ui.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!q) return s;
  try { return s.replace(new RegExp(`(${q})`, "ig"), "<mark>$1</mark>"); } catch { return s; }
}

/* ============================ MOVIMIENTOS ============================ */
function movementViewRows() {
  return store.activeMovements().filter((m) =>
    (ui.filter === "TODOS" || m.type === ui.filter) && (!ui.movDate || m.date === ui.movDate) &&
    (!ui.q || has(m.productName, ui.q) || has(m.center, ui.q) || has(m.notes || "", ui.q) || has(m.type, ui.q) || has(m.customerName || "", ui.q)))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
}

function movementsView() {
  const list = movementViewRows();
  // Con miles de movimientos pintar todo el <tbody> bloqueaba el navegador: se
  // muestran los primeros y el resto se añade con «Mostrar más». Los totales,
  // el resumen y las exportaciones siguen usando la lista COMPLETA.
  const visibles = list.slice(0, Math.max(50, Number(ui.movLimit) || 250));
  const movementSubtitle = `${list.length} movimientos · ${ui.movDate ? formatDate(ui.movDate) : "todas las fechas"}${ui.filter !== "TODOS" ? ` · ${ui.filter}` : ""}`;
  const canC = allowed("MOVEMENT_CREATE"), canE = allowed("MOVEMENT_EDIT");
  const ventas = list.filter((m) => m.type === "VENTA");
  return `
    ${printReportHeader("Movimientos", movementSubtitle)}
    <div class="toolbar">
      <div class="chips">${["TODOS", "VENTA", "ENTRADA", "SALIDA"].map((t) => `<button class="chip ${ui.filter === t ? "on" : ""}" data-filter="${t}">${t}</button>`).join("")}</div>
      <div class="row">
        <input type="date" id="movDate" class="sel" value="${ui.movDate}" max="${todayISO()}">${ui.movDate ? `<button class="btn ghost small" data-act="clear-date">Todas las fechas</button>` : ""}
        ${canC ? `<button class="btn" data-act="new-movement">＋ Nuevo movimiento</button>` : ""}
        <button class="btn ghost small" data-act="export-movements-view">CSV</button><button class="btn ghost small" data-act="export-xlsx" data-xlsx="movements">⬇ Excel</button><button class="btn gold small" data-act="print">PDF</button>
      </div>
    </div>
    <div class="summary"><span><b>${list.length}</b> movimientos</span><span>Ventas <b>${usd(ventas.reduce((a, m) => a + m.importeUsd, 0))}</b></span><span>Comisiones <b>${cup(ventas.reduce((a, m) => a + m.comisionCup, 0))}</b></span><span>Domicilios <b>${cup(ventas.reduce((a, m) => a + (m.domicilioCup || 0), 0))}</b></span></div>
    <div class="card table-wrap flush">
      <table>
        <thead><tr><th class="num">Nº</th><th>Fecha</th><th>PRODUCTO</th><th>MOVIMIENTO</th><th class="r">CANT.</th><th class="r">PRECIO</th><th class="r">IMPORTE</th><th>TIPO</th><th>ALMACÉN</th><th class="r">COMISIÓN</th><th class="r">DOMICILIO</th><th class="r">STOCK</th><th>Obs.</th><th></th></tr></thead>
        <tbody>
          ${visibles.map((m, i) => `
            <tr>
              <td class="num mono">${i + 1}</td>
              <td>${formatDate(m.date)}</td>
              <td>${hl(m.productName)}</td>
              <td><span class="tag ${m.type.toLowerCase()}">${m.type}</span></td>
              <td class="mono r">${qty(m.quantity)}</td>
              <td class="mono r">${m.type === "VENTA" ? usd(m.unitPriceUsd) : "—"}</td>
              <td class="mono r">${m.type === "VENTA" ? usd(m.importeUsd) : "—"}</td>
              <td><span class="tag ${m.center.toLowerCase()}">${m.center}</span></td>
              <td>${esc(store.warehouseName(store.warehouseOf(m)))}</td>
              <td class="mono r">${m.comisionCup ? cup(m.comisionCup) : "—"}</td>
              <td class="mono r">${m.domicilioCup ? cup(m.domicilioCup) : "—"}</td>
              <td class="mono r">${qty(m.stockInicial)} → ${qty(m.stockFinal)}</td>
              <td class="hint">${esc(m.notes || "")}</td>
              <td class="actions">${m.type === "VENTA" ? `<button class="icon-btn" data-ticket-mov="${m.id}" title="Ticket 58 mm">🧾</button>` : ""}${canE ? `<button class="icon-btn" data-edit-mov="${m.id}" title="Modificar">✎</button><button class="icon-btn danger" data-del-mov="${m.id}" title="Enviar a papelera">🗑</button>` : ""}</td>
            </tr>`).join("") || `<tr><td colspan="14" class="empty">Sin movimientos.</td></tr>`}
        </tbody>
      </table>
    </div>
    ${list.length > visibles.length ? `<div class="row center mt8"><button class="btn ghost" data-act="mov-more">Mostrar más (${visibles.length} de ${list.length})</button><button class="btn ghost small" data-act="mov-all">Ver todos (${list.length})</button></div>` : ""}
    ${canC ? `<button class="fab" data-act="new-movement">+</button>` : ""}`;
}

/* ============================ CUADRE ============================ */
function cuadreView() {
  const date = ui.cuadreDate || lastDataDate();
  const c = store.cuadreFor(date);
  const dayMovs = store.activeMovements().filter((m) => m.date === date);
  const t = cuadreCalc(c, dayMovs);
  const closed = store.closedDays.find((x) => x.date === date);
  const canEdit = allowed("CUADRE_EDIT") && !closed;
  const canClose = allowed("DAY_CLOSE");
  const f = (name, label, unit = "CUP") => `<label>${label} <small>${unit}</small><input name="${name}" type="number" step="any" value="${c[name] || 0}" ${canEdit ? "" : "readonly"}></label>`;
  const line = (l, v, cls = "") => `<div class="cline ${cls}"><span>${l}</span><b class="mono">${usd(v)}</b></div>`;
  const dates = store.state.cuadres.map((x) => x.date).sort().reverse();
  return `
    ${printReportHeader("Cuadre diario", `${weekday(date)} · ${formatDate(date)}`)}
    <div class="toolbar">
      <div class="row">
        <button class="btn ghost small" data-cdate="${addDays(date, -1)}">‹</button>
        <input type="date" id="cuadreDate" class="sel" value="${date}" max="${todayISO()}">
        <button class="btn ghost small" data-cdate="${addDays(date, 1)}">›</button>
        <span class="hint">${weekday(date)} ${formatDate(date)} ${c.imported ? "· importado del Excel" : ""}</span>
      </div>
      <div class="row">${closed ? (allowed("DAY_REOPEN") ? `<button class="btn ghost small" data-act="reopen-day" data-date="${date}">🔓 Reabrir día</button>` : "")
        : canClose ? `<button class="btn small" data-act="close-day" data-date="${date}" data-tip="Bloquea movimientos y cuadre de este día para todos">🔒 Cerrar día</button>` : ""}${c.id && canEdit ? `<button class="btn ghost small danger-t" data-act="del-cuadre" data-id="${c.id}">Eliminar cuadre</button>` : ""}<button class="btn gold small" data-act="print">Imprimir / PDF</button></div>
    </div>
    ${closed ? `<div class="banner closed">🔒 <b>Día cerrado</b> por ${esc(closed.closed_by)} el ${new Date(closed.closed_at * 1000).toLocaleString("es-CU")}${closed.note ? ` · «${esc(closed.note)}»` : ""}. Movimientos y cuadre son de solo lectura.</div>` : ""}
    <div class="kpis">
      ${kpi("VENTA", usd(t.venta), t.fromMovs ? `${qty(t.unidades)} uds · de movimientos` : "valor importado", "teal")}
      ${kpi("TOTAL DESPUÉS DE GASTOS", usd(t.despues), `Gastos ${usd(t.totalGastos)}`, "blue")}
      ${kpi("TOTAL DE CAPITAL", usd(t.capital), `Tasa ${t.rate} CUP/USD`, "gold")}
      ${kpi("CUADRE (debe ser 0)", usd(t.cuadre), t.cuadre === 0 ? "✔ Cuadrado" : "✖ Descuadre", t.cuadre === 0 ? "green" : "red")}
    </div>
    <div class="grid-2 cuadre-grid mt14">
      <form id="cuadreForm" class="card">
        <div class="card-h"><span class="k">Datos del día</span></div>
        <div class="form-grid">
          <label>Tasa CUP/USD<input name="cupUsd" type="number" step="any" value="${c.cupUsd}" ${canEdit ? "" : "readonly"}></label>
          ${t.fromMovs ? `<label>Venta <small>USD</small><input value="${t.venta}" readonly></label>` : f("venta", "Venta", "USD")}
          <div class="fs span-2">Fondo</div>
          ${f("fondoCupEfectivo", "Fondo CUP efectivo")}${f("fondoCupTarjeta", "Fondo CUP tarjeta")}
          ${f("fondoUsd", "Fondo USD", "USD")}${f("aumentoFondoCup", "Aumento fondo CUP")}
          ${f("aumentoFondoUsd", "Aumento fondo USD/Zelle", "USD")}
          <div class="fs span-2">Gastos</div>
          ${f("comisionesCup", "Comisiones")}${f("domiciliosCup", "Domicilios")}
          ${f("gastosCup", "Gastos")}${f("gastosCombosUsd", "Gastos combos y rebajas", "USD")}
          <div class="fs span-2">Salidas</div>
          ${f("salidaMlc", "Salida MLC", "USD")}
          <div class="fs span-2">Capital</div>
          ${f("usdEfectivo", "USD efectivo", "USD")}${f("zelle", "Zelle", "USD")}${f("mlc", "MLC", "USD")}
          ${f("mnEfectivoCup", "MN efectivo")}${f("mnTarjetaCup", "MN tarjeta")}${f("xCobrar", "Por cobrar", "USD")}
        </div>
        <p class="hint">Según movimientos del día: comisiones ${cup(t.comisionesMov)} · domicilios ${cup(t.domiciliosMov)} ·
          ${canEdit ? `<a href="#" data-act="fill-mov">usar estos valores</a>` : ""}</p>
        ${canEdit ? `<button class="btn mt8">Guardar cuadre</button>` : ""}
      </form>
      <div class="card" id="printArea">
        <div class="card-h"><span class="k">Cuadre ${formatDate(date)}</span></div>
        ${line("VENTA", t.venta)}${line("FONDO CUP", t.fondoCup)}${line("FONDO USD", c.fondoUsd || 0)}
        ${line("AUMENTO FONDO", (c.aumentoFondoCup || 0) / t.rate + (c.aumentoFondoUsd || 0))}
        ${line("TOTAL", t.total, "tot")}
        ${line("COMISIONES", t.comisiones)}${line("DOMICILIOS", t.domicilios)}${line("GASTOS", t.gastos)}${line("GASTOS COMBOS Y REBAJAS", c.gastosCombosUsd || 0)}
        ${line("TOTAL DE GASTOS", t.totalGastos, "neg")}
        ${line("TOTAL DESPUÉS DE GASTOS", t.despues, "tot")}
        ${line("TOTAL DE SALIDAS", t.salidas, "neg")}
        ${line("TOTAL DE CAPITAL", t.capital)}${line("X COBRAR", c.xCobrar || 0)}
        <div class="cline final ${t.cuadre === 0 ? "ok" : "bad"}"><span>CUADRE (tiene que quedar en 0)</span><b class="mono">${usd(t.cuadre)}</b></div>
        <div class="k mt16">Ventas del día</div>
        ${dayMovs.filter((m) => m.type === "VENTA").map((m) => `<div class="cline"><span>${qty(m.quantity)} × ${esc(m.productName)}</span><b class="mono">${usd(m.importeUsd)}</b></div>`).join("") || "<p class='hint'>Sin ventas registradas.</p>"}
        <div class="k mt16">Días con cuadre</div>
        <div class="chips">${dates.slice(0, 14).map((d) => `<button class="chip ${d === date ? "on" : ""}" data-cdate="${d}">${store.isClosed(d) ? "🔒" : ""}${d.slice(8)}/${d.slice(5, 7)}</button>`).join("")}</div>
      </div>
    </div>`;
}

/* ============================ INFORME SEMANAL ============================ */
// Cada gasto declara su permiso de edición para que nuevas variables puedan
// asignarse a perfiles concretos sin acoplarlas al nombre visible.
const FIJOS = [
  ["salarioEstibadores", "Salario estibadores", "WEEKLY_EDIT"],
  ["salarioAlmaceneros", "Salario almaceneros", "WEEKLY_EDIT"],
  ["custodio", "Custodio", "WEEKLY_EDIT"], ["internet", "Internet", "WEEKLY_EDIT"],
  ["jardineria", "Jardinería", "WEEKLY_EDIT"], ["corriente", "Corriente", "WEEKLY_EDIT"],
  ["mediosBasicos", "Medios básicos", "WEEKLY_EDIT"], ["otros", "Otros", "WEEKLY_EDIT"],
];

function printReportHeader(title, subtitle) {
  const business = store.state.settings.businessName || "NovaGest";
  const generated = new Date().toLocaleString("es-CU", { dateStyle: "short", timeStyle: "short" });
  return `<header class="print-report-header"><div><div class="print-brand">${esc(business)}</div><h1>${esc(title)}</h1></div>
    <div class="print-period"><b>${esc(subtitle)}</b><small>Generado ${esc(generated)}</small></div></header>`;
}

/**
 * Tarjeta con un desglose (categoría, vendedor, almacén, medio de pago…).
 *
 * `tabla` es `{ total, filas: [{ name, importe, unidades, lineas, pct }] }`.
 * Muestra barras proporcionales y el porcentaje; sin filas avisa en vez de
 * dejar una tabla vacía.
 */
function desgloseCard(titulo, tabla, { hint = "", vacio = "Sin movimientos en el período." } = {}) {
  const max = Math.max(1, ...((tabla?.filas || []).map((f) => Math.abs(f.importe))));
  const filas = (tabla?.filas || []).slice(0, 8);
  return `<div class="card">
    <div class="card-h"><span class="k">${esc(titulo)}</span>${hint ? `<span class="hint">${esc(hint)}</span>` : ""}</div>
    ${filas.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Concepto</th><th class="r">Venta</th><th class="r">Uds</th><th class="r">%</th></tr></thead>
      <tbody>${filas.map((f) => `<tr><td><span class="desglose-mark"><i data-w="${Math.max(6, Math.round((Math.abs(f.importe) / max) * 100))}"></i></span>${esc(f.name)}</td>
        <td class="mono r">${usd(f.importe)}</td><td class="mono r">${qty(f.unidades)}</td><td class="mono r">${f.pct == null ? "—" : `${f.pct} %`}</td></tr>`).join("")}</tbody>
      ${filas.length < (tabla.filas.length) ? `<tfoot><tr><td>Otros ${tabla.filas.length - filas.length}</td><td class="mono r">${usd(round2(tabla.total - filas.reduce((a, f) => a + f.importe, 0)))}</td><td></td><td></td></tr></tfoot>` : ""}
    </table></div>` : `<p class="hint">${esc(vacio)}</p>`}
  </div>`;
}

/** Barras de venta por día de la semana (para el informe semanal y el mensual). */
function diasSemanaCard(dias, { titulo = "Venta por día de la semana", hint = "" } = {}) {
  const max = Math.max(1, ...dias.map((d) => d.importe));
  const mejor = [...dias].sort((a, b) => b.importe - a.importe).find((d) => d.importe > 0);
  return `<div class="card">
    <div class="card-h"><span class="k">${esc(titulo)}</span><span class="hint">${esc(hint || (mejor ? `El mejor día es el ${mejor.nombre}` : "Sin ventas registradas"))}</span></div>
    <div class="weekday-bars">${dias.map((d) => `<div class="weekday-bar${mejor && mejor.dia === d.dia ? " best" : ""}" data-tip="${esc(d.nombre)}: ${usd(d.importe)}">
      <b class="mono">${d.importe ? usd(d.importe).replace("$", "") : ""}</b>
      <i data-h="${Math.round((d.importe / max) * 100)}"></i>
      <span>${esc(d.corto)}</span>
    </div>`).join("")}</div>
  </div>`;
}

/** Franjas del día con su venta (mañana/tarde/noche…) y las mejores horas. */
function franjasCard(franjas, mejoresHoras, faltantes) {
  const max = Math.max(1, ...franjas.map((f) => f.importe));
  return `<div class="card">
    <div class="card-h"><span class="k">Venta por franja del día</span><span class="hint">${faltantes?.sinHora ? `${faltantes.sinHora} línea(s) sin hora registrada` : "Todas las líneas traen hora"}</span></div>
    <div class="franja-list">${franjas.map((f) => `<div class="franja-row"><span>${esc(f.label)} <small class="hint">${String(f.from).padStart(2, "0")}–${String(f.to).padStart(2, "0")} h</small></span>
      <div class="franja-track"><i data-w="${Math.round((f.importe / max) * 100)}"></i></div>
      <b class="mono">${usd(f.importe)}</b></div>`).join("")}</div>
    ${mejoresHoras?.length ? `<p class="hint mt8">Mejores horas: ${mejoresHoras.map((h) => `<b>${String(h.hora).padStart(2, "0")}:00</b> (${usd(h.importe)})`).join(" · ")}</p>` : ""}
  </div>`;
}

/**
 * Bloque «más datos para el Dashboard» que comparten el informe semanal y el mensual.
 *
 * Es el mismo cálculo (`analytics-ext.js`) que alimenta la portada, así que las
 * dos pantallas enseñan siempre la misma cifra — y el Dashboard ya tiene de
 * dónde leer sin volver a recorrer los movimientos.
 */
function analisisAmpliadoSeccion(movs, desde, hasta, { titulo = "Más datos del período", incluirCesta = true } = {}) {
  const r = resumenAmpliado(movs, desde, hasta, { catalogo: store.state.products });
  const cesta = incluirCesta ? cestaConjunta(movs.filter((m) => m.type === "VENTA" && inRange(m.date, desde, hasta))) : { pares: [], ventas: 0 };
  const tickets = r.ventas;
  return `<div class="mt16">
    <div class="kpis">
      ${kpi("Ticket medio", usd(tickets.ticketMedio), `${tickets.tickets} venta(s) · mayor ${usd(tickets.ticketMayor)}`, "teal")}
      ${kpi("Días con venta", `${tickets.diasConVenta}`, `Promedio ${usd(tickets.promedioDia)} por día con venta`, "blue")}
      ${kpi("Margen del período", tickets.margenPct == null ? "—" : `${tickets.margenPct} %`, `Utilidad ${usd(tickets.utilidad)} · costo ${usd(tickets.costo)}`, "gold")}
      ${kpi("Peso del fiado", `${r.pagos.filas.find((f) => f.name === "FIADO")?.pct ?? 0} %`, `Contado ${usd(r.pagos.filas.find((f) => f.name === "CONTADO")?.importe || 0)}`, "green")}
    </div>
    <div class="grid-2 mt16">
      ${desgloseCard("Venta por categoría", r.categorias, { hint: titulo })}
      ${desgloseCard("Venta por vendedor", r.vendedores, { hint: "Quién vende" })}
    </div>
    <div class="grid-2 mt14">
      ${desgloseCard("Venta por almacén", r.almacenes)}
      ${desgloseCard("Venta por medio de pago", r.pagos, { hint: "Contado y fiado" })}
    </div>
    <div class="grid-2 mt14">
      ${diasSemanaCard(r.dias)}
      ${franjasCard(r.franjas, r.mejoresHoras, r.faltantes)}
    </div>
    ${cesta.pares.length ? `<div class="card mt14"><div class="card-h"><span class="k">🧺 Se venden juntos</span><span class="hint">${cesta.ventas} venta(s) con varias líneas</span></div>
      <div class="table-wrap"><table><thead><tr><th>Productos</th><th class="r">Veces</th></tr></thead>
      <tbody>${cesta.pares.map((p) => `<tr><td>${esc(p.par[0])} <span class="hint">×</span> ${esc(p.par[1])}</td><td class="mono r">${p.veces}</td></tr>`).join("")}</tbody></table></div>
      <p class="hint">Sirve para armar combos y colocar juntos en el mostrador los productos que ya se compran juntos.</p></div>` : ""}
    ${r.categorias.grupos && r.segmentos.filas.length > 1 ? `<div class="mt14">${desgloseCard("Venta por segmento", r.segmentos)}</div>` : ""}
  </div>`;
}

function weeklyData(anyDate) {
  const w = weekRange(anyDate);
  const movs = store.activeMovements();
  const days = [];
  let ventas = 0, costo = 0, dom = 0, com = 0, gastosDia = 0, uds = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(w.from, i);
    const c = store.state.cuadres.find((x) => x.date === d);
    const dm = movs.filter((m) => m.date === d);
    if (!c && !dm.length) { days.push({ d, empty: true }); continue; }
    const t = cuadreCalc(c || { cupUsd: store.rateOn("USD", d) }, dm);
    const domU = c ? t.domicilios : t.domiciliosMov / t.rate;
    const comU = t.comisionesMov / t.rate || t.comisiones;
    ventas += t.venta; costo += t.costo; dom += domU; com += comU; gastosDia += t.gastos + (c?.gastosCombosUsd || 0); uds += t.unidades;
    days.push({ d, t, domU, comU, cuadrado: c ? t.cuadre === 0 : null });
  }
  const savedRaw = store.state.weekly[w.from] || {};
  // Compatibilidad con semanas anteriores a salarioAlmaceneros.
  const saved = { ...savedRaw };
  if (saved.salarioAlmaceneros == null && saved.salarioLeo != null) saved.salarioAlmaceneros = saved.salarioLeo;
  const fijos = FIJOS.reduce((a, [k]) => a + (Number(saved[k]) || 0), 0);
  const transp = Number(saved.transportacion) || 0;
  const variables = transp + dom + com + gastosDia;
  const bruta = ventas - costo;
  return { w, days, ventas, costo, bruta, fijos, transp, dom, com, gastosDia, variables, neta: bruta - fijos - variables, saved, uds };
}

function weeklyView() {
  const anchor = ui.weekDate || lastDataDate();
  const r = weeklyData(anchor);
  const canEdit = allowed("WEEKLY_EDIT");
  const row = (l, v, cls = "") => `<tr class="${cls}"><td>${l}</td><td class="mono r">${usd(v)}</td></tr>`;
  const inp = (k, l, permission = "WEEKLY_EDIT") => {
    const editable = allowed(permission);
    return `<tr><td class="ind">${l}</td><td class="r">${editable ? `<input class="cell" name="${k}" type="number" step="any" value="${r.saved[k] || ""}" placeholder="0">` : usd(r.saved[k] || 0)}</td></tr>`;
  };
  return `
    ${printReportHeader("Informe semanal", `${formatDate(r.w.from)} – ${formatDate(r.w.to)}`)}
    <div class="toolbar">
      <div class="row">
        <button class="btn ghost small" data-wdate="${addDays(r.w.from, -7)}">‹ Semana anterior</button>
        <input type="date" id="weekDate" class="sel" value="${anchor}" max="${todayISO()}">
        <button class="btn ghost small" data-wdate="${addDays(r.w.from, 7)}">Semana siguiente ›</button>
      </div>
      <div class="row"><button class="btn ghost small" data-act="export-weekly">CSV</button>${allowed("REPORTS_FINANCIAL") ? `<a class="btn ghost small" href="#finanzas" data-nav="finanzas">🚀 Cockpit Financiero</a>` : ""}<button class="btn gold small" data-act="print">Imprimir / PDF</button></div>
    </div>
    <div class="kpis">
      ${kpi("Ventas", usd(r.ventas), `${formatDate(r.w.from)} – ${formatDate(r.w.to)}`, "teal")}
      ${kpi("Utilidad bruta", usd(r.bruta), `Costo de venta ${usd(r.costo)}`, "blue")}
      ${kpi("Gastos", usd(r.fijos + r.variables), `Fijos ${usd(r.fijos)} · variables ${usd(r.variables)}`, "gold")}
      ${kpi("Utilidad neta", usd(r.neta), r.ventas ? `Margen ${round2((r.neta / r.ventas) * 100)}%` : "—", r.neta >= 0 ? "green" : "red")}
    </div>
    <div class="grid-2 mt14" id="printArea">
      <form class="card" id="weeklyForm">
        <div class="card-h"><span class="k">INFORME SEMANAL</span><span class="hint">USD</span></div>
        <table class="pl">
          ${row("VENTAS", r.ventas, "b")}
          ${row("(−) COSTO DE VENTA", r.costo)}
          ${row("UTILIDAD BRUTA", r.bruta, "b tot")}
          ${row("(−) GASTOS FIJOS", r.fijos, "b")}
          ${FIJOS.map(([k, l, permission]) => inp(k, l, permission)).join("")}
          ${row("(−) GASTOS VARIABLES", r.variables, "b")}
          ${inp("transportacion", "Transportación")}
          <tr><td class="ind">Domicilios</td><td class="mono r">${usd(r.dom)}</td></tr>
          <tr><td class="ind">Comisiones</td><td class="mono r">${usd(r.com)}</td></tr>
          <tr><td class="ind">Gastos diarios (cuadres)</td><td class="mono r">${usd(r.gastosDia)}</td></tr>
          ${row("UTILIDAD NETA", r.neta, `b final ${r.neta >= 0 ? "ok" : "bad"}`)}
        </table>
        ${canEdit ? `<button class="btn mt12">Guardar gastos de la semana</button>` : ""}
        <p class="hint">El costo usa la columna P. COSTO; domicilios y comisiones salen de ventas y cuadres, convertidos con la tasa CUP/USD de cada día.</p>
      </form>
      <div class="card">
        <div class="card-h"><span class="k">Detalle por día</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Día</th><th class="r">Venta</th><th class="r">Costo</th><th class="r">Domic.</th><th class="r">Comis.</th><th>Cuadre</th></tr></thead>
          <tbody>${r.days.map((x) => x.empty ? `<tr class="muted"><td>${weekday(x.d)} ${x.d.slice(8)}</td><td colspan="5" class="hint">sin datos</td></tr>` :
            `<tr><td><a href="#" data-goto-cuadre="${x.d}">${weekday(x.d)} ${x.d.slice(8)}</a></td><td class="mono r">${usd(x.t.venta)}</td><td class="mono r">${usd(x.t.costo)}</td><td class="mono r">${usd(x.domU)}</td><td class="mono r">${usd(x.comU)}</td><td>${x.cuadrado == null ? "—" : x.cuadrado ? "<span class='tag entrada'>OK</span>" : "<span class='tag salida'>✖</span>"}</td></tr>`).join("")}</tbody>
          <tfoot><tr><td>Total</td><td class="mono r">${usd(r.ventas)}</td><td class="mono r">${usd(r.costo)}</td><td class="mono r">${usd(r.dom)}</td><td class="mono r">${usd(r.com)}</td><td></td></tr></tfoot>
        </table></div>
      </div>
    </div>
    ${(() => {
      // Comparación con la semana anterior, con las mismas cifras que el cuadro de arriba.
      const previa = weeklyData(addDays(r.w.from, -7));
      const fila = (label, ahora, antes, fmt) => {
        const pct = antes ? round2(((ahora - antes) / antes) * 100) : null;
        const tono = pct == null ? "mov" : pct >= 0 ? "entrada" : "salida";
        const txt = pct == null ? "sin base" : pct === 0 ? "igual" : `${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)} %`;
        return `<tr><td>${label}</td><td class="mono r">${fmt(ahora)}</td><td class="mono r">${fmt(antes)}</td><td class="r"><span class="tag ${tono}">${txt}</span></td></tr>`;
      };
      return `<div class="card mt14">
        <div class="card-h"><span class="k">🔄 Esta semana frente a la anterior</span><span class="hint">${formatDate(previa.w.from)} – ${formatDate(previa.w.to)}</span></div>
        <div class="table-wrap"><table><thead><tr><th>Indicador</th><th class="r">Esta semana</th><th class="r">Anterior</th><th class="r">Variación</th></tr></thead>
          <tbody>
            ${fila("Ventas", r.ventas, previa.ventas, usd)}
            ${fila("Utilidad bruta", r.bruta, previa.bruta, usd)}
            ${fila("Gastos", r.fijos + r.variables, previa.fijos + previa.variables, usd)}
            ${fila("Utilidad neta", r.neta, previa.neta, usd)}
            ${fila("Unidades", r.uds, previa.uds, qty)}
          </tbody></table></div>
      </div>`;
    })()}
    ${analisisAmpliadoSeccion(store.activeMovements(), r.w.from, r.w.to, { titulo: "Semana" })}`;
}

/* ============================ COMPROBACIÓN ============================ */
function reportContext() {
  const anchor = ui.reportDate || lastDataDate();
  if (!ui.reportDate) ui.reportDate = anchor;
  if (!ui.reportFrom) ui.reportFrom = anchor;
  if (!ui.reportTo) ui.reportTo = anchor;
  const range = reportPeriodRange(ui.period, anchor, ui.reportFrom, ui.reportTo);
  const warehouseId = ui.reportWarehouse === "all"
    ? null
    : (ui.reportWarehouse || store.activeWarehouseId());
  return { ...range, anchor, warehouseId, valid: range.valid !== false };
}

function comprobacionRows(from, to, warehouseId = null) {
  const allMovements = store.activeMovements();
  const warehouseMovements = allMovements.filter((movement) => !warehouseId || store.warehouseOf(movement) === warehouseId);
  return store.activeProducts().map((product) => {
    const mine = warehouseMovements.filter((movement) => movement.productId === product.id);
    const periodMovements = mine.filter((movement) => inRange(movement.date, from, to));
    const sumQty = (type) => periodMovements.filter((movement) => movement.type === type).reduce((sum, movement) => sum + (Number(movement.quantity) || 0), 0);
    const v = sumQty("VENTA"), e = sumQty("ENTRADA"), s = sumQty("SALIDA");
    const stockOpening = stockAtStart(product, mine, from, warehouseId);
    const stockCalc = round2(stockOpening + e - v - s);
    const stockClosing = stockAtStart(product, mine, addDays(to, 1), warehouseId);
    const sales = periodMovements.filter((movement) => movement.type === "VENTA");
    const orig = round2(sales.reduce((sum, movement) => sum + (Number(movement.unitPriceUsd) || 0) * (Number(movement.quantity) || 0), 0));
    const real = round2(sales.reduce((sum, movement) => sum + (Number(movement.importeUsd) || 0), 0));
    const cost = round2(sales.reduce((sum, movement) => sum + (Number(movement.costoUsd) || 0), 0));
    const commissionCup = round2(sales.reduce((sum, movement) => sum + (Number(movement.comisionCup) || 0), 0));
    return {
      p: product, v, e, s, opening: stockOpening, calc: stockCalc, closing: stockClosing,
      orig, real, cost, profit: round2(real - cost), commissionCup, diff: round2(orig - real),
      stockDiff: round2(stockCalc - stockClosing),
    };
  }).filter((row) => (row.v || row.e || row.s || row.opening || row.closing) && (!ui.q || has(row.p.name, ui.q)));
}

/**
 * Período anterior de la misma duración, para comparar (W-06).
 *
 * Devuelve las fechas y las filas de comprobación de ese período, de modo que
 * el informe pueda mostrar «este período vs el anterior» sin recargar nada.
 */
function periodComparison(from, to, warehouseId) {
  const ms = (iso) => new Date(`${iso}T00:00:00Z`).getTime();
  const days = Math.max(1, Math.round((ms(to) - ms(from)) / 86400000) + 1);
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(days - 1));
  const rows = comprobacionRows(prevFrom, prevTo, warehouseId);
  const sum = (key) => round2(rows.reduce((total, row) => total + (Number(row[key]) || 0), 0));
  return { prevFrom, prevTo, days, rows, sum, empty: rows.every((row) => !row.v && !row.e && !row.s) };
}

/** Variación porcentual redondeada; `null` si el período anterior estaba en cero. */
function variation(now, before) {
  if (!before) return now ? null : 0;
  return round2(((now - before) / before) * 100);
}

function compareCard(cmp, nowSum) {
  if (!cmp) return "";
  const filas = [
    { label: "Ventas reales", now: nowSum("real"), before: cmp.sum("real"), fmt: usd },
    { label: "Utilidad bruta", now: nowSum("profit"), before: cmp.sum("profit"), fmt: usd },
    { label: "Unidades vendidas", now: nowSum("v"), before: cmp.sum("v"), fmt: qty },
    { label: "Comisiones", now: nowSum("commissionCup"), before: cmp.sum("commissionCup"), fmt: cup },
  ];
  return `<div class="card mt14">
      <div class="card-h"><span class="k">🔄 Este período frente al anterior</span><span class="hint">${formatDate(cmp.prevFrom)} – ${formatDate(cmp.prevTo)} · ${cmp.days} día(s), igual que el período elegido</span></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Indicador</th><th class="r">Este período</th><th class="r">Anterior</th><th class="r">Variación</th></tr></thead>
        <tbody>${filas.map((f) => {
          const pct = variation(f.now, f.before);
          const tono = pct == null ? "mov" : pct > 0 ? "entrada" : pct < 0 ? "salida" : "mov";
          const texto = pct == null ? "sin base anterior" : pct === 0 ? "igual" : `${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}%`;
          return `<tr><td>${f.label}</td><td class="mono r">${f.fmt(f.now)}</td><td class="mono r">${f.fmt(f.before)}</td><td class="r"><span class="tag ${tono}">${texto}</span>${f.sold === 0 ? `<small class="hint"> · Sin ventas recientes</small>` : ""}</td></tr>`;
        }).join("")}</tbody>
      </table></div>
      ${cmp.empty ? `<p class="hint pad">En el período anterior no hay movimientos registrados: las variaciones se mostrarán en cuanto exista esa base.</p>` : ""}
    </div>`;
}

/**
 * Informe mensual imprimible (W-20).
 *
 * Reúne el mes completo en una hoja: ventas, comparación con el anterior, producto a producto,
 * categorías, caja, fiados y existencias en riesgo. El botón **PDF** abre el diálogo del
 * navegador; «Guardar como PDF» deja el archivo con el nombre del mes.
 */
function monthlyView() {
  const mes = monthKey(ui.mesInforme || todayISO());
  if (!ui.mesInforme) ui.mesInforme = mes;
  const inf = monthlyReport(store.state, mes);
  const meses = [];
  for (let i = -11; i <= 0; i++) meses.push(shiftMonth(mes, i));
  const varTxt = variationText(inf);
  const varColor = inf.anterior.variacionPct === null ? "" : inf.anterior.variacionPct >= 0 ? "green" : "gold";
  const filaDia = (d) => `<tr><td>${formatDate(d.date)}</td><td class="mono r">${qty(d.unidades)}</td>
    <td class="mono r">${d.lineas}</td><td class="mono r">${usd(d.totalUsd)}</td>
    <td class="mono r">${inf.ventas.totalUsd ? Math.round((d.totalUsd / inf.ventas.totalUsd) * 100) : 0} %</td></tr>`;
  const productos = inf.topProductos.length
    ? `<table><thead><tr><th>Producto</th><th class="r">Unidades</th><th class="r">Venta</th><th class="r">% del mes</th></tr></thead>
        <tbody>${inf.topProductos.map((p) => `<tr><td>${esc(p.name)}</td><td class="mono r">${qty(p.unidades)}</td>
          <td class="mono r">${usd(p.totalUsd)}</td><td class="mono r">${inf.ventas.totalUsd ? Math.round((p.totalUsd / inf.ventas.totalUsd) * 100) : 0} %</td></tr>`).join("")}</tbody></table>`
    : `<p class="hint">Sin ventas registradas en ${esc(inf.label)}.</p>`;
  const categorias = inf.porCategoria.length
    ? inf.porCategoria.map((c) => `<li><span>${esc(c.name)}</span><b class="mono">${usd(c.totalUsd)}</b></li>`).join("")
    : `<li class="hint">Sin datos.</li>`;
  const centros = inf.porCentro.length
    ? inf.porCentro.map((c) => `<li><span>${esc(c.center === "GESTOR" ? "Gestor (comisión)" : c.center === "TIENDA" ? "Tienda" : c.center)}</span><b class="mono">${usd(c.totalUsd)}</b></li>`).join("")
    : `<li class="hint">Sin datos.</li>`;
  const cuadresTxt = inf.caja.cuadres
    ? `${inf.caja.cuadres} día(s) con cuadre guardado · ${inf.caja.descuadrados} con diferencia${inf.caja.descuadrados ? ` (${inf.caja.diasDescuadrados.map((d) => formatDate(d)).join(", ")})` : ""}`
    : "Sin cuadres guardados en el mes";
  return `
    ${printReportHeader("Informe mensual", inf.label)}
    <div class="toolbar no-print">
      <div class="row">
        <button class="btn ghost small" data-act="mes-prev" data-tip="Mes anterior">←</button>
        <label>Mes<select id="mesInforme">${meses.map((m) => `<option value="${m}" ${m === mes ? "selected" : ""}>${esc(monthLabel(m))}</option>`).join("")}</select></label>
        <button class="btn ghost small" data-act="mes-next" data-tip="Mes siguiente">→</button>
      </div>
      <div class="row">
        <span class="hint">${esc(inf.from)} → ${esc(inf.to)}</span>
        <button class="btn ghost small" data-act="export-monthly">⬇ CSV</button>
        <button class="btn gold small" data-act="print">🖨 PDF</button>
      </div>
    </div>
    <div class="banner mt12 ${inf.anterior.variacionPct !== null && inf.anterior.variacionPct < 0 ? "warn" : "ok"}">
      <b>${esc(inf.label)}:</b> ${usd(inf.ventas.totalUsd)} en ${inf.ventas.lineas} línea(s) y ${qty(inf.ventas.unidades)} unidades.
      ${esc(varTxt)}.
    </div>
    <div class="kpis">
      ${kpi("Ventas del mes", usd(inf.ventas.totalUsd), varTxt, varColor)}
      ${kpi("Utilidad bruta", usd(inf.utilidadUsd), `Margen ${inf.margenPct} % · costo ${usd(inf.costoUsd)}`, "blue")}
      ${kpi("Ticket promedio", usd(inf.ventas.ticketPromedio), `${inf.ventas.lineas} línea(s) de venta`, "teal")}
      ${kpi("Utilidad neta estimada", usd(inf.utilidadNetaUsd), `Después de ${usd(inf.gastosUsd)} en gastos registrados`, inf.utilidadNetaUsd >= 0 ? "green" : "gold")}
      ${kpi("Días con venta", `${inf.ventas.dias}`, `Promedio ${usd(inf.ventas.promedioDia)} por día`, "gold")}
    </div>
    <div class="summary"><span>Mejor día <b>${inf.ventas.mejorDia ? `${formatDate(inf.ventas.mejorDia.date)} · ${usd(inf.ventas.mejorDia.totalUsd)}` : "—"}</b></span>
      <span>Caja <b>${esc(cuadresTxt)}</b></span><span>Diferencia acumulada <b>${usd(inf.caja.diferencia)}</b></span></div>
    <div class="card mt14">
      <div class="card-h"><span class="k">Gastos del mes y utilidad neta estimada</span><span class="hint">Gastos registrados en los cuadres del período, convertidos a USD</span></div>
      <ul class="list">
        <li><span>Comisiones</span><b class="mono">${usd(inf.gastosPorTipo.comisionesUsd)}</b></li>
        <li><span>Domicilios</span><b class="mono">${usd(inf.gastosPorTipo.domiciliosUsd)}</b></li>
        <li><span>Otros gastos (CUP)</span><b class="mono">${usd(inf.gastosPorTipo.gastosUsd)}</b></li>
        <li><span>Gastos combos y rebajas</span><b class="mono">${usd(inf.gastosPorTipo.combosUsd)}</b></li>
        <li><span>Total de gastos registrados</span><b class="mono">${usd(inf.gastosUsd)}</b></li>
        <li><span>Utilidad neta estimada (ventas − costo − gastos)</span><b class="mono">${usd(inf.utilidadNetaUsd)}</b></li>
      </ul>
      <p class="hint mt8">No incluye gastos fijos semanales ni transportación, que se registran en el informe semanal. Es una estimación basada en los cuadres guardados.</p>
    </div>
    <div class="card table-wrap flush mt14">
      <div class="card-h pad"><span class="k">Ventas día a día</span><span class="hint">${inf.ventas.dias} día(s) con movimiento</span></div>
      ${inf.porDia.length ? `<table><thead><tr><th>Fecha</th><th class="r">Unidades</th><th class="r">Líneas</th><th class="r">Venta</th><th class="r">% del mes</th></tr></thead>
        <tbody>${inf.porDia.map(filaDia).join("")}</tbody>
        <tfoot><tr><th>Total</th><th class="r">${qty(inf.ventas.unidades)}</th><th class="r">${inf.ventas.lineas}</th><th class="r">${usd(inf.ventas.totalUsd)}</th><th class="r">100 %</th></tr></tfoot></table>`
        : `<p class="hint pad">No hay ventas registradas en ${esc(inf.label)}.</p>`}
    </div>
    <div class="monthly-grid mt14">
      <div class="card"><div class="card-h"><span class="k">Productos que más vendieron</span><span class="hint">Top 10 por importe</span></div>${productos}</div>
      <div class="card"><div class="card-h"><span class="k">Categorías</span><span class="hint">Reparto de la venta</span></div><ul class="list">${categorias}</ul>
        <div class="card-h mt12"><span class="k">Centro de venta</span></div><ul class="list">${centros}</ul></div>
    </div>
    <div class="monthly-grid mt14">
      <div class="card"><div class="card-h"><span class="k">Fiados</span></div>
        <ul class="list">
          <li><span>Otorgado en el mes</span><b class="mono">${usd(inf.fiados.otorgadosUsd)}</b></li>
          <li><span>Cobrado en el mes</span><b class="mono">${usd(inf.fiados.abonosUsd)}</b></li>
          <li><span>Pendiente de cobro (total)</span><b class="mono">${usd(inf.fiados.pendienteUsd)}</b></li>
        </ul></div>
      <div class="card"><div class="card-h"><span class="k">Existencias en riesgo</span><span class="hint">Al cerrar el mes</span></div>
        <p>${inf.criticos.total ? `<b>${inf.criticos.total}</b> producto(s) en el mínimo o por debajo: ${esc(inf.criticos.nombres.join(", "))}${inf.criticos.total > inf.criticos.nombres.length ? "…" : ""}` : "Ningún producto por debajo del mínimo."}</p></div>
    </div>
    ${(() => {
      // Ritmo del mes: cuánto llevamos, a qué velocidad y cuánto falta para la meta semanal × 4,3.
      const ritmo = ritmoDelMes(store.activeMovements(), inf.month, round2((Number(store.state.settings.goalWeekly) || 0) * 4.3), todayISO());
      const avance = ritmo.avancePct;
      const semanas = semanasComparadas(store.activeMovements(), inf.to, 5);
      return `<div class="card mt14">
        <div class="card-h"><span class="k">⏱ Ritmo del mes</span><span class="hint">${ritmo.dias} día(s) con venta · meta ${usd(ritmo.objetivo)}</span></div>
        <div class="progress-line"><i data-w="${Math.min(100, avance ?? 0)}"></i></div>
        <div class="summary"><span>Vendido <b>${usd(ritmo.importe)}</b></span>
          <span>Proyección al cierre <b>${usd(ritmo.proyeccion)}</b></span>
          <span>Avance de la meta <b>${avance == null ? "sin meta configurada" : `${avance} %`}</b></span>
          <span>Falta <b>${ritmo.objetivo ? usd(ritmo.faltan) : "—"}</b></span></div>
        <div class="table-wrap mt8"><table><thead><tr><th>Semana</th><th class="r">Venta</th><th class="r">Semana anterior</th><th class="r">Variación</th></tr></thead>
          <tbody>${semanas.filas.map((s) => `<tr><td>${esc(s.etiqueta)}</td><td class="mono r">${usd(s.importe)}</td><td class="mono r">${usd(s.previa)}</td>
            <td class="r"><span class="tag ${s.variacionPct == null ? "mov" : s.variacionPct >= 0 ? "entrada" : "salida"}">${s.variacionPct == null ? "sin base" : `${s.variacionPct > 0 ? "▲" : s.variacionPct < 0 ? "▼" : ""} ${Math.abs(s.variacionPct)} %`}</span></td></tr>`).join("")}</tbody></table></div>
        <p class="hint mt8">La meta mensual se estima como la meta semanal × 4,3. La proyección usa el promedio de los días con venta; no es una promesa, es una tendencia.</p>
      </div>`;
    })()}
    ${analisisAmpliadoSeccion(store.activeMovements(), inf.from, inf.to, { titulo: "Mes" })}
    <p class="hint mt14 no-print">El informe se calcula con los movimientos y cuadres guardados en este equipo y en el servidor. Para entregarlo, pulse <b>🖨 PDF</b> y elija «Guardar como PDF» en el diálogo de impresión.</p>`;
}

function reportsView() {
  const { from, to, anchor, warehouseId, valid } = reportContext();
  const rows = valid ? comprobacionRows(from, to, warehouseId) : [];
  const sum = (key) => round2(rows.reduce((total, row) => total + (Number(row[key]) || 0), 0));
  const warehouses = store.warehousesActive();
  const warehouseName = warehouseId ? store.warehouseName(warehouseId) : "Todos los almacenes";
  const savedCuadres = (store.state.cuadres || []).filter((cuadre) => inRange(cuadre.date, from, to)).sort((a, b) => a.date.localeCompare(b.date));
  const periodLabel = valid ? `${formatDate(from)} – ${formatDate(to)}` : "Revisa las fechas del período";
  const stockMismatch = rows.filter((row) => row.stockDiff).length;
  const stockStatus = stockMismatch
    ? `<span class="tag salida">${stockMismatch} producto(s) con diferencia</span>`
    : `<span class="tag entrada">✔ Existencias cuadradas en libro</span>`;
  const dateControls = ui.period === "período"
    ? `<label>Desde<input type="date" id="reportFrom" value="${esc(ui.reportFrom)}" max="${esc(ui.reportTo || todayISO())}"></label><label>Hasta<input type="date" id="reportTo" value="${esc(ui.reportTo)}" min="${esc(ui.reportFrom)}" max="${todayISO()}"></label>`
    : `<label>Fecha de referencia<input type="date" id="reportDate" value="${esc(anchor)}" max="${todayISO()}"></label>`;
  const novaSection = "";
  const cuadreSection = savedCuadres.length ? `
    <div class="card table-wrap flush mt14">
      <div class="card-h pad"><span class="k">Cuadres diarios guardados · ${savedCuadres.length}</span><span class="row"><span class="hint">Diferencia final en USD</span>${allowed("REPORTS_EXPORT") ? `<button class="btn ghost small" data-act="export-xlsx" data-xlsx="cuadres">⬇ Excel</button>` : ""}</span></div>
      <table><thead><tr><th>Fecha</th><th class="r">Ventas</th><th class="r">Gastos</th><th class="r">Salidas</th><th class="r">Capital y cobros</th><th class="r">Diferencia</th><th>Estado / demanda</th></tr></thead>
        <tbody>${savedCuadres.map((cuadre) => {
          const dayMovements = store.activeMovements().filter((movement) => movement.date === cuadre.date && (!warehouseId || store.warehouseOf(movement) === warehouseId));
          const total = cuadreCalc(cuadre, dayMovements);
          return `<tr><td><a href="#" data-goto-cuadre="${cuadre.date}">${formatDate(cuadre.date)}</a></td><td class="mono r">${usd(total.venta)}</td><td class="mono r">${usd(total.totalGastos)}</td><td class="mono r">${usd(total.salidas)}</td><td class="mono r">${usd(total.capital + (Number(cuadre.xCobrar) || 0))}</td>
            <td class="mono r">${usd(total.cuadre)}</td><td>${total.cuadre === 0 ? `<span class="tag entrada">OK</span>` : `<span class="tag salida">Revisar</span>`}</td></tr>`;
        }).join("")}</tbody></table>
    </div>` : "";
  return `
    ${printReportHeader("Comprobación de inventario y cuadre", periodLabel)}
    <div class="toolbar">
      <div class="chips">${[["diario", "Diario"], ["semanal", "Semanal"], ["mensual", "Mensual"], ["anual", "Anual"], ["período", "Período" ]].map(([period, label]) => `<button class="chip ${ui.period === period ? "on" : ""}" data-period="${period}">${label}</button>`).join("")}</div>
      <div class="row">
        ${dateControls}
        <label>Almacén<select id="reportWh"><option value="all" ${!warehouseId ? "selected" : ""}>Todos los almacenes</option>${warehouses.map((warehouse) => `<option value="${warehouse.id}" ${warehouseId === warehouse.id ? "selected" : ""}>${esc(warehouse.name)}</option>`).join("")}</select></label>
        ${allowed("REPORTS_EXPORT") ? `<button class="btn small" data-act="export-csv">CSV comprobación</button><button class="btn ghost small" data-act="export-mov">CSV movimientos</button><button class="btn ghost small" data-act="export-inv">CSV inventario</button><button class="btn ghost small" data-act="export-xlsx" data-xlsx="inventory">⬇ Excel inventario</button><button class="btn gold small" data-act="print">PDF</button>` : ""}
      </div>
    </div>
    ${!valid ? `<div class="banner">El período personalizado requiere dos fechas válidas y «Desde» no puede ser posterior a «Hasta».</div>` : ""}
    <div class="summary"><span>Período <b>${periodLabel}</b></span><span>Almacén <b>${esc(warehouseName)}</b></span><span>Comprobación <b>${stockStatus}</b></span></div>
    <div class="kpis">
      ${kpi("Ventas reales", usd(sum("real")), `${qty(sum("v"))} unidades`, "teal")}
      ${kpi("Utilidad bruta", usd(sum("profit")), `Costo histórico ${usd(sum("cost"))}`, "blue")}
      ${kpi("Entradas / salidas", `${qty(sum("e"))} / ${qty(sum("s"))}`, "unidades del período", "gold")}
      ${kpi("Δ precio / venta", usd(sum("diff")), "precio registrado − importe real", sum("diff") ? "gold" : "green")}
    </div>
    ${valid ? compareCard(periodComparison(from, to, warehouseId), sum) : ""}
    <div class="card table-wrap flush sticky-data-wrap reports-table-scroll mt14" id="printArea">
      <div class="card-h pad"><span class="k">INVENTARIO · ${periodLabel}</span><span class="hint">Existencia de apertura, movimientos y cierre calculados para el período</span></div>
      <table><thead><tr><th class="num">Nº</th><th>PRODUCTOS</th><th class="r">STOCK APERTURA</th><th class="r">VENTAS</th><th class="r">ENTRADAS</th><th class="r">SALIDAS</th><th class="r">STOCK CALCULADO</th><th class="r">STOCK CIERRE</th><th class="r">IMP. LISTA</th><th class="r">IMP. REAL</th><th class="r">COSTO</th><th class="r">UTILIDAD BRUTA</th></tr></thead>
        <tbody>${rows.map((row, index) => `<tr class="${row.stockDiff ? "warn-row" : ""}"><td class="num mono">${index + 1}</td><td>${hl(row.p.name)}</td><td class="mono r">${qty(row.opening)}</td><td class="mono r">${qty(row.v)}</td><td class="mono r">${qty(row.e)}</td><td class="mono r">${qty(row.s)}</td><td class="mono r">${qty(row.calc)}</td><td class="mono r">${qty(row.closing)}</td><td class="mono r">${usd(row.orig)}</td><td class="mono r">${usd(row.real)}</td><td class="mono r">${usd(row.cost)}</td><td class="mono r">${usd(row.profit)}</td></tr>`).join("") || `<tr><td colspan="12" class="empty">Sin existencias ni movimientos en el período.</td></tr>`}</tbody>
        <tfoot><tr><td></td><td><b>Totales</b></td><td class="mono r">${qty(sum("opening"))}</td><td class="mono r">${qty(sum("v"))}</td><td class="mono r">${qty(sum("e"))}</td><td class="mono r">${qty(sum("s"))}</td><td class="mono r">${qty(sum("calc"))}</td><td class="mono r">${qty(sum("closing"))}</td><td class="mono r">${usd(sum("orig"))}</td><td class="mono r">${usd(sum("real"))}</td><td class="mono r">${usd(sum("cost"))}</td><td class="mono r">${usd(sum("profit"))}</td></tr></tfoot>
      </table>
      <p class="hint pad">Los informes usan movimientos del período. Los importes, costos y comisiones de ventas importadas quedan fijos según el valor que tenía el Excel; la variación de existencias compara el libro con el cierre.</p>
    </div>
    ${novaSection}${cuadreSection}`;
}

/* ============================ HISTORIAL ============================ */
const FIELD_LABEL = { precioVentaUsd: "Precio venta", precioVenta2Usd: "Precio venta 2", precioCostoUsd: "Precio costo", comisionCup: "Comisión" };

function historyView() {
  const tab = ui.histTab;
  const tabs = `<div class="chips mb12">${[["precios", "Precios de productos"], ["monedas", "Tasas de cambio por día"]].map(([k, l]) => `<button class="chip ${tab === k ? "on" : ""}" data-htab="${k}">${l}</button>`).join("")}</div>`;
  if (tab === "monedas") return tabs + ratesTable();
  const list = store.state.priceHistory.filter((h) => !ui.q || has(h.productName, ui.q) || has(FIELD_LABEL[h.field] || "", ui.q))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0));
  const byDay = {};
  list.forEach((h) => (byDay[h.date] = byDay[h.date] || []).push(h));
  return `${tabs}
    <div class="summary"><span><b>${list.length}</b> cambios registrados</span><span><b>${Object.keys(byDay).length}</b> días</span><span class="hint">Incluye los cambios detectados en todas las hojas de septiembre.</span></div>
    ${Object.entries(byDay).map(([d, hs]) => `
      <div class="card day-card">
        <div class="card-h"><span class="k">${weekday(d)} ${formatDate(d)}</span><span class="pill">${hs.length}</span></div>
        <table><tbody>${hs.map((h) => {
          const up = h.old != null && h.new > h.old;
          const money = h.field === "comisionCup" ? cup : usd;
          return `<tr><td>${hl(h.productName)}</td><td>${FIELD_LABEL[h.field] || h.field}</td><td class="mono r">${h.old == null ? "nuevo" : money(h.old)}</td><td>→</td><td class="mono r"><b>${money(h.new)}</b></td><td>${h.old == null ? "" : `<span class="delta ${up ? "up" : "down"}">${up ? "▲" : "▼"} ${h.old ? round2(((h.new - h.old) / h.old) * 100) + "%" : ""}</span>`}</td><td class="hint">${esc(h.userName || "")}</td></tr>`;
        }).join("")}</tbody></table>
      </div>`).join("") || `<div class="card empty">Sin cambios.</div>`}`;
}

function ratesTable() {
  const rates = store.state.rates;
  const dates = [...new Set(rates.map((r) => r.date))].sort().reverse();
  const curs = CURRENCIES.filter((c) => rates.some((r) => r.currency === c)).concat([...new Set(rates.map((r) => r.currency))].filter((c) => !CURRENCIES.includes(c)));
  return `<div class="card table-wrap flush"><div class="card-h pad"><span class="k">Valor de cada moneda en CUP, por día (se arrastra el último valor conocido)</span></div>
    <table><thead><tr><th>Fecha</th>${curs.map((c) => `<th class="r">${c}</th>`).join("")}</tr></thead>
    <tbody>${dates.map((d) => `<tr><td>${weekday(d)} ${formatDate(d)}</td>${curs.map((c) => {
      const exact = rates.find((r) => r.date === d && r.currency === c);
      return `<td class="mono r">${exact ? `<b>${exact.rate}</b>` : `<span class="hint">${store.rateOn(c, d) || "—"}</span>`}</td>`;
    }).join("")}</tr>`).join("")}</tbody></table></div>`;
}

/* ============================ MONEDAS (CRUD) ============================ */
/** Vista «Económico y financiero»: integra el módulo completo (financiero.html)
 *  dentro de la app como una vista más del menú (iframe same-origin; comparte la sesión). */
function finanzasView() {
  // Apartado real dentro de la app (sin iframe ni cabecera propia): el módulo se monta aquí.
  return `<div class="fin-view" id="fin-root"></div>`;
}

/** Evita redondear el valor de una tasa al mostrarlo en tablas y comparaciones. */
function rateValue(value) {
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : "—";
}

/** Hora del registro según el reloj del navegador; no es la hora publicada por la fuente. */
function rateRecordedAt(timestamp) {
  const n = Number(timestamp);
  if (!Number.isFinite(n) || n <= 0 || !Number.isFinite(new Date(n).getTime())) return "Hora no disponible";
  return new Date(n).toLocaleString("es-CU", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** Evolución de tasas registradas: solo observaciones disponibles, no es histórico remoto. */
function ratesChart() {
  const range = ui.rateChartRange;
  const source = ui.rateChartSource;
  const selected = ui.rateChartCurrencies;
  const changesMode = ui.rateChartMode === "changes";
  const data = (changesMode ? buildRateChanges : buildRateSeries)(store.state.rates, { endDate: todayISO(), range, source, currencies: selected });
  const ranges = [["30d", "30 días"], ["90d", "90 días"], ["180d", "180 días"], ["365d", "1 año"], ["all", "Todo"]];
  const controls = `<div class="rate-chart-controls"><div class="chips" role="group" aria-label="Período de tasas">${ranges.map(([key, label]) => `<button type="button" class="chip ${range === key ? "on" : ""}" data-rate-range="${key}" aria-pressed="${range === key}">${label}</button>`).join("")}</div>
    <div class="rate-chart-selects"><label class="dashboard-control"><span>Vista</span><select id="rateChartMode"><option value="daily" ${!changesMode ? "selected" : ""}>Por fecha efectiva</option><option value="changes" ${changesMode ? "selected" : ""}>Por hora de registro</option></select></label>
    <label class="dashboard-control"><span>Fuente según el registro</span><select id="rateChartSource" aria-label="Fuente de las tasas"><option value="all" ${source === "all" ? "selected" : ""}>Todas</option><option value="elTOQUE" ${source === "elTOQUE" ? "selected" : ""}>elTOQUE</option><option value="Divisa" ${source === "Divisa" ? "selected" : ""}>Divisa</option><option value="Otras" ${source === "Otras" ? "selected" : ""}>Manuales y Excel</option></select></label></div></div>
    <div class="rate-legend" role="group" aria-label="Monedas visibles">${RATE_CHART_CURRENCIES.map((c) => `<button type="button" class="rate-legend-button rate-${c.toLowerCase()} ${selected.includes(c) ? "on" : ""}" data-rate-currency="${c}" aria-pressed="${selected.includes(c)}"><span aria-hidden="true" class="rate-swatch"></span>${esc(c)}</button>`).join("")}</div>`;
  let chart = `<div class="empty rate-empty">No hay tasas guardadas para esta selección. Prueba otro período o registra tasas.</div>`;
  if (data.points.length) {
    const W = 900, H = 300, L = 74, R = 24, T = 24, B = 42;
    const first = data.points[0].time, last = data.points[data.points.length - 1].time;
    let min = data.points.reduce((v, p) => Math.min(v, p.rate), Infinity);
    let max = data.points.reduce((v, p) => Math.max(v, p.rate), -Infinity);
    const pad = max === min ? Math.max(1, max * 0.1) : (max - min) * 0.12;
    min = Math.max(0, min - pad); max += pad;
    const x = (time) => first === last ? L + (W - L - R) / 2 : L + (time - first) / (last - first) * (W - L - R);
    const y = (value) => T + (max - value) / (max - min) * (H - T - B);
    const grid = Array.from({ length: 5 }, (_, i) => {
      const v = max - (max - min) * i / 4, gy = y(v);
      return `<g><line x1="${L}" x2="${W-R}" y1="${gy}" y2="${gy}" class="dashboard-grid-line"/><text x="${L-10}" y="${gy+4}" text-anchor="end" class="dashboard-axis-label">${esc(qty(v))}</text></g>`;
    }).join("");
    const lines = selected.map((c) => {
      const points = data.byCurrency[c] || [];
      const chunks = [];
      for (const p of points) {
        const lastChunk = chunks[chunks.length - 1];
        if (!lastChunk || lastChunk[0].source !== p.source) chunks.push([p]);
        else lastChunk.push(p);
      }
      const paths = chunks.filter((run) => run.length > 1).map((run) => `<polyline class="rate-line rate-${c.toLowerCase()}" points="${run.map((p) => `${x(p.time)},${y(p.rate)}`).join(" ")}"/>`).join("");
      const dotPoints = points.length <= 150 ? points : chunks.filter((run) => run.length === 1).map((run) => run[0]);
      const dots = dotPoints.map((p) => `<circle class="rate-dot rate-${c.toLowerCase()}" cx="${x(p.time)}" cy="${y(p.rate)}" r="4"><title>${esc(c)} · ${esc(formatDate(p.date))}: ${esc(rateValue(p.rate))} CUP · ${esc(p.source)}${changesMode ? ` · Registrada: ${esc(rateRecordedAt(p.time))}` : ""}</title></circle>`).join("");
      return paths + dots;
    }).join("");
    const startLabel = changesMode ? rateRecordedAt(first) : formatDate(data.from), endLabel = changesMode ? rateRecordedAt(last) : formatDate(data.to);
    const dateLabels = first === last ? `<text x="${L+(W-L-R)/2}" y="${H-12}" text-anchor="middle" class="dashboard-axis-label">${esc(startLabel)}</text>` : `<text x="${L}" y="${H-12}" class="dashboard-axis-label">${esc(startLabel)}</text><text x="${W-R}" y="${H-12}" text-anchor="end" class="dashboard-axis-label">${esc(endLabel)}</text>`;
    const summary = `Evolución de tasas en CUP por ${changesMode ? "hora de registro" : "fecha efectiva"}. ${data.points.length} observaciones, desde ${startLabel} hasta ${endLabel}.`;
    chart = `<div class="rate-chart-plot"><div class="rate-plot-heading"><span>CUP / UNIDAD</span><span>${changesMode ? "HORA DE REGISTRO" : "FECHA EFECTIVA"}</span></div><svg viewBox="0 0 ${W} ${H}" class="dashboard-chart-svg rate-chart-svg" role="img" aria-label="${esc(summary)}"><title>${esc(summary)}</title>${grid}${lines}${dateLabels}</svg></div>`;
  }
  const comparisons = selected.map((c) => {
    const points = data.byCurrency[c] || [];
    if (!points.length) return "";
    const current = points[points.length - 1], previous = points[points.length - 2];
    let change = "Sin observación anterior en la selección";
    let direction = "neutral";
    if (previous && previous.source !== current.source) change = "Fuente distinta; no se calcula variación";
    else if (previous) {
      const diff = current.rate - previous.rate, pct = diff / previous.rate * 100;
      direction = diff > 0 ? "up" : diff < 0 ? "down" : "neutral";
      change = `${diff > 0 ? "+" : ""}${rateValue(Number(diff.toPrecision(12)))} CUP · ${pct > 0 ? "+" : ""}${pct.toFixed(2)}% vs anterior`;
    }
    return `<div class="rate-comparison rate-${c.toLowerCase()}"><span><i class="rate-swatch"></i>${esc(c)} <small>${esc(current.source)}</small></span><strong>${esc(rateValue(current.rate))} <small>CUP</small></strong><small class="rate-delta ${direction}">${esc(change)}</small></div>`;
  }).join("");
  const tableRows = [...data.points].reverse().map((p) => `<tr><td>${esc(formatDate(p.date))}</td><td>${esc(rateRecordedAt(p.recordedAt || p.stamp))}</td><td>${esc(p.currency)}</td><td class="mono r">${esc(rateValue(p.rate))}</td><td>${esc(p.source)}</td><td>${esc(p.note || "—")}</td></tr>`).join("");
  return `<section class="card dashboard-chart-card rate-chart-card mt16" aria-labelledby="ratesChartTitle"><div class="rate-chart-heading"><div><span class="rate-eyebrow">MERCADO · ANÁLISIS</span><h2 id="ratesChartTitle">Evolución de las monedas</h2></div><span class="rate-unit">CUP por unidad</span></div>
    <p class="hint">Gráfico de las tasas guardadas en NovaGest, no del histórico completo de elTOQUE. Las fuentes y las fechas sin datos no se inventan.</p>${controls}
    ${comparisons ? `<div class="rate-comparisons" aria-label="Comparación con la observación anterior en la selección">${comparisons}</div>` : ""}${chart}
    <p class="dashboard-chart-note">${changesMode ? "Eje por hora de registro local; fechas efectivas y hora publicada pueden ser distintas. Se omiten versiones sin hora conocida." : "Una observación por moneda y fecha efectiva."} Las líneas unen observaciones de la misma fuente, sin representar valores medidos entre ellas. Variaciones calculadas frente a la observación anterior de la selección.</p>
    <details class="chart-data"><summary>Ver datos del gráfico en tabla</summary><div class="table-wrap"><table><thead><tr><th>Fecha efectiva</th><th>Registrada / actualizada (hora local)</th><th>Moneda</th><th class="r">CUP</th><th>Fuente según nota</th><th>Detalle</th></tr></thead><tbody>${tableRows || `<tr><td colspan="6" class="empty">Sin observaciones.</td></tr>`}</tbody></table></div></details></section>`;
}

function exchangeStatusMarkup() {
  const data = ui.exchangeStatus;
  const stamp = value => value ? new Date(value * 1000).toLocaleString("es") : "Sin consultas registradas";
  return `<section class="card"><div class="card-h"><h2>Centro de estado de tasas</h2><button class="btn ghost" data-act="exchange-status">Actualizar estado</button></div>
    <p class="hint">${esc(data?.scope || "Consulta el estado de las fuentes sin solicitar tasas nuevas.")}</p>
    ${data ? `<p class="hint">Observado: ${esc(stamp(data.observedAt))}. Los plazos se muestran a esa hora; pulsa Actualizar para revisarlos.</p><div class="table-wrap"><table><thead><tr><th>Fuente</th><th>Estado</th><th>Última consulta</th><th>Última consulta válida</th><th>Fecha publicada</th><th>Próxima consulta al proveedor</th></tr></thead><tbody>${Object.entries(data.sources).map(([name, item]) => `<tr><td>${esc(name)}</td><td>${esc(item.error || (item.available ? "Disponible en la última consulta" : "Sin comprobar"))}</td><td>${esc(stamp(item.checkedAt))}</td><td>${esc(stamp(item.lastSuccessAt))}</td><td>${esc(item.publishedAt || "No disponible")}</td><td>${item.retryAfterSeconds > 0 ? `A partir de ${esc(stamp(data.observedAt + item.retryAfterSeconds))}; antes se utiliza caché o espera` : "Sin espera registrada"}</td></tr>`).join("")}</tbody></table></div>` : ""}
    <p class="hint">Consulta válida no significa tasas aplicadas. Los valores guardados se muestran abajo con su fecha y fuente; no se garantiza disponibilidad futura.</p></section>`;
}

function financeView() {
  const canEdit = allowed("EXCHANGE_EDIT");
  const rates = [...store.state.rates].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  const curs = [...new Set([...CURRENCIES, ...rates.map((r) => r.currency)])];
  const trackedChanges = rates.reduce((n, r) => n + (Array.isArray(r.revisionHistory) ? r.revisionHistory.length : 0), 0);
  return `
    <div class="kpis">${curs.map((c) => {
      const eligible = store.state.rates.filter((r) => r.currency === c && r.date <= todayISO())
        .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0));
      const latest = eligible[eligible.length - 1];
      const label = latest ? `${formatDate(latest.date)} · ${rateSource(latest)}` : (c === "USD" ? "Sin tasa registrada · referencia de ajustes" : "Sin tasa registrada");
      return kpi(`1 ${esc(c)} =`, `${esc(store.rateOn(c) || "—")} CUP`, esc(label), "teal");
    }).join("")}</div>
    <div class="row mv14">${canEdit ? `<button class="btn" data-act="new-rate">＋ Registrar tasa</button><button class="btn gold" data-act="eltoque-update" ${ui.loadingEltoque ? "disabled" : ""}>${ui.loadingEltoque ? "Consultando…" : "↻ Actualizar desde elTOQUE"}</button><button class="btn ghost" data-act="divisa-update" ${ui.loadingDivisa ? "disabled" : ""}>${ui.loadingDivisa ? "Consultando Divisa…" : "↻ Consultar Divisa gratis"}</button>` : ""}<button class="btn ghost" data-htab-go="monedas">Ver tabla por día</button></div>
    <p class="hint">Las cifras mostradas son las últimas guardadas; <b>no se garantiza que sean actuales</b>. Para revisarlas, pulsa «Consultar Divisa gratis» y confirma solo tras comprobar fecha y fuente. Son referencias del mercado informal, no tasas oficiales. Si una moneda no aparece, se conserva la tasa anterior. La consulta necesita Internet desde el servidor.</p>
    <p class="hint">Otras fuentes gratuitas para comparar: <a href="https://cubadivisas.com/" target="_blank" rel="noopener noreferrer">Divisa</a> · <a href="https://www.directoriocubano.info/cadeca/" target="_blank" rel="noopener noreferrer">Directorio Cubano</a> · <a href="https://www.bc.gob.cu/tasas-de-cambio" target="_blank" rel="noopener noreferrer">Banco Central de Cuba (tasas oficiales)</a>.</p>
    ${ui.divisaNotice ? `<div class="banner info">${esc(ui.divisaNotice)}</div>` : ""}
    ${exchangeStatusMarkup()}
    ${ratesChart()}
    <div class="rate-history-heading mt16"><div><h2>Registro de tasas</h2><p class="hint">${trackedChanges} ${trackedChanges === 1 ? "cambio guardado" : "cambios guardados"} en los registros actuales desde esta versión (moneda, valor, fecha o nota; las altas no son cambios). Los cambios anteriores y los registros eliminados no se pueden recuperar aquí.</p></div><span class="rate-history-count">${rates.length} registros</span></div>
    <div class="card table-wrap flush">
      <table><thead><tr><th>Id</th><th>Fecha</th><th>Moneda</th><th class="r">Valor en CUP</th><th>Nota</th><th>Usuario</th><th>Cambios</th>${canEdit ? "<th></th>" : ""}</tr></thead>
      <tbody>${rates.map((r) => {
        const history = Array.isArray(r.revisionHistory) ? r.revisionHistory : [];
        const prior = [...history].reverse().map((h) => `<li><b>${esc(h.currency)} · ${esc(rateValue(h.rate))} CUP</b> · fecha efectiva ${esc(formatDate(h.date))}<br><span class="hint">Registrada: ${esc(rateRecordedAt(h.recordedAt))} · ${esc(h.userName || "Usuario desconocido")} · ${esc(h.note || "Sin nota")}</span></li>`).join("");
        return `<tr><td class="mono rate-id">${esc(r.id || "—")}</td><td>${esc(formatDate(r.date))}<br><span class="hint">Registro: ${esc(rateRecordedAt(r.updatedAt || r.createdAt))}</span></td><td><span class="tag mov">${esc(r.currency)}</span></td><td class="mono r">${esc(rateValue(r.rate))}</td><td>${esc(r.note || "")}</td><td class="hint">${esc(r.userName || "")}</td><td>${history.length ? `<details class="rate-revisions"><summary>${history.length} ${history.length === 1 ? "cambio" : "cambios"}</summary><ol>${prior}</ol></details>` : `<span class="hint">0 desde esta versión</span>`}</td>${canEdit ? `<td class="actions"><button class="icon-btn" data-edit-rate="${esc(r.id)}" aria-label="Editar tasa">✎</button><button class="icon-btn danger" data-del-rate="${esc(r.id)}" aria-label="Eliminar tasa">🗑</button></td>` : ""}</tr>`;
      }).join("")}</tbody></table>
    </div>`;
}

/* ============================ PAPELERA ============================ */
function trashView() {
  const prods = store.trashProducts().filter((p) => !ui.q || has(p.name, ui.q));
  const movs = store.trashMovements().filter((m) => !ui.q || has(m.productName, ui.q));
  const admin = allowed("INVENTORY_PURGE");
  const when = (ts) => new Date(ts).toLocaleString("es-CU");
  return `
    <div class="banner info">♻ Los elementos eliminados quedan aquí y pueden <b>restaurarse</b>. Mientras un producto esté en la papelera no se puede crear otro con el mismo nombre.</div>
    <div class="toolbar"><div class="summary"><span><b>${prods.length}</b> productos</span><span><b>${movs.length}</b> movimientos</span></div>
      ${admin && (prods.length || movs.length) ? `<button class="btn danger small" data-act="empty-trash">Vaciar papelera</button>` : ""}</div>
    <div class="card table-wrap flush">
      <div class="card-h pad"><span class="k">Productos eliminados</span></div>
      <table><thead><tr><th class="num">Nº</th><th></th><th>PRODUCTO</th><th class="r">STOCK</th><th class="r">PRECIO</th><th>Categoría</th><th>Eliminado</th><th></th></tr></thead>
      <tbody>${prods.map((p, i) => `<tr><td class="num mono">${i + 1}</td><td>${thumb(p, 32)}</td><td><strong>${hl(p.name)}</strong></td><td class="mono r">${qty(p.stockActual)}</td><td class="mono r">${usd(p.precioVentaUsd)}</td><td>${catBadge(p.category)}</td><td class="hint">${when(p.deletedAt)}<br>${esc(p.deletedBy || "")}</td>
        <td class="actions"><button class="btn small" data-restore-product="${p.id}">↺ Restaurar</button>${admin ? `<button class="icon-btn danger" data-purge-product="${p.id}" title="Eliminar definitivamente">✖</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="8" class="empty">Vacío</td></tr>`}</tbody></table>
    </div>
    <div class="card table-wrap flush mt14">
      <div class="card-h pad"><span class="k">Movimientos eliminados</span></div>
      <table><thead><tr><th>Fecha</th><th>PRODUCTO</th><th>TIPO</th><th class="r">CANT.</th><th class="r">IMPORTE</th><th>Eliminado</th><th></th></tr></thead>
      <tbody>${movs.map((m) => `<tr><td>${formatDate(m.date)}</td><td>${hl(m.productName)}</td><td><span class="tag ${m.type.toLowerCase()}">${m.type}</span></td><td class="mono r">${qty(m.quantity)}</td><td class="mono r">${usd(m.importeUsd)}</td><td class="hint">${when(m.deletedAt)}</td>
        <td class="actions"><button class="btn small" data-restore-mov="${m.id}">↺ Restaurar</button>${admin ? `<button class="icon-btn danger" data-purge-mov="${m.id}">✖</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="7" class="empty">Vacío</td></tr>`}</tbody></table>
    </div>`;
}

/* ============================ USUARIOS / AUDITORÍA / COPIAS / AJUSTES ============================ */
function usersView() {
  const canEdit = allowed("USERS_EDIT");
  if (!ui.usersLoaded) { ui.usersLoaded = true; store.loadUsers().then(render); }
  const ago = (t) => (t ? new Date(t * 1000).toLocaleString("es-CU") : "—");
  return `
    ${canEdit ? `<div class="row mb12"><button class="btn" data-act="new-user">＋ Nuevo usuario</button><span class="hint">Las cuentas se guardan en el servidor (contraseñas con PBKDF2, nunca en el navegador).</span></div>` : ""}
    <div class="card table-wrap flush"><table>
      <thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>2FA</th><th>Último acceso</th><th>Estado</th>${canEdit ? "<th></th>" : ""}</tr></thead>
      <tbody>${store.state.users.map((u) => `<tr><td><strong>${esc(u.displayName)}</strong><div class="hint">${esc(u.email || "")}</div></td><td class="mono">${esc(u.username)}</td><td><span class="tag mov">${esc(ROLE_LABELS[u.role] || u.role)}</span></td>
        <td>${u.totpEnabled ? "<span class='tag entrada'>Activa</span>" : "<span class='hint'>No</span>"}</td><td class="hint">${ago(u.lastLogin)}</td>
        <td>${u.active ? "<span class='tag entrada'>Activo</span>" : "<span class='tag salida'>Inactivo</span>"}</td>
        ${canEdit ? `<td class="row nowrap"><button class="btn ghost small" data-edit-user="${u.id}" ${u.role === "ADMINISTRADOR" && !allowed("WAREHOUSE_CLEAR") ? "disabled" : ""}>Editar</button><button class="btn ghost small" data-toggle-user="${u.id}" ${u.role === "ADMINISTRADOR" && !allowed("WAREHOUSE_CLEAR") ? "disabled" : ""}>${u.active ? "Desactivar" : "Activar"}</button>${u.totpEnabled ? `<button class="btn ghost small" data-reset2fa="${u.id}" ${u.role === "ADMINISTRADOR" && !allowed("WAREHOUSE_CLEAR") ? "disabled" : ""}>Quitar 2FA</button>` : ""}</td>` : ""}</tr>`).join("") || `<tr><td colspan="7" class="hint">Cargando…</td></tr>`}</tbody>
    </table></div>`;
}

/**
 * Pide una página del registro de seguridad y la añade a lo ya cargado (S-03).
 *
 * Mantiene el total y si quedan más páginas, para que la vista muestre un pie honesto.
 */
function loadSecLog(page = 1) {
  const destino = ui.secLog || (ui.secLog = { rows: [], page: 0, pages: 1, total: 0, hasMore: false });
  destino.cargando = true;
  api(`/security-log?limit=200&page=${page}`)
    .then((r) => {
      const nuevas = r.log || [];
      destino.rows = page === 1 ? nuevas : destino.rows.concat(nuevas);
      destino.page = r.page || page;
      destino.pages = r.pages || 1;
      destino.total = r.total ?? destino.rows.length;
      destino.hasMore = !!r.hasMore;
      destino.cargando = false;
      render();
    })
    .catch(() => {
      destino.cargando = false;
      if (page === 1 && !destino.rows.length) destino.rows = [];
      render();
    });
}

/**
 * Comprueba la cadena del registro de seguridad (S-01).
 *
 * El servidor recalcula el hash de cada línea con el de la anterior. Si alguien cambió,
 * borró o metió una línea por detrás, el resultado lo dice y se marca en rojo.
 */
function verificarCadenaAuditoria() {
  const destino = ui.secLog || (ui.secLog = { rows: [], page: 0, pages: 1, total: 0, hasMore: false });
  destino.verificando = true;
  render();
  api("/security-log/verify")
    .then((r) => {
      destino.verificacion = r;
      destino.verificando = false;
      if (r.ok) {
        toast(`Cadena correcta: ${r.checked} línea(s) verificadas`, "ok");
        announce(`Registro de seguridad íntegro. ${r.checked} líneas verificadas.`);
      } else {
        toast(`⚠ La cadena se rompe en la línea ${r.brokenAt}`, "err");
        announce(`Atención: el registro de seguridad no cuadra en la línea ${r.brokenAt}.`);
      }
      render();
    })
    .catch(() => {
      destino.verificando = false;
      toast("No se pudo comprobar la cadena del registro.", "err");
      render();
    });
}

/**
 * Comprueba la integridad de los datos guardados (solo lectura).
 *
 * A diferencia de la cadena de auditoría —que vigila *quién hizo qué*—, esta
 * comprobación revisa *qué hay guardado*: existencias que no cuadran con el libro
 * de movimientos, importes que no son cantidad × precio, registros duplicados y
 * referencias a productos o almacenes que ya no existen. Se usa tras restaurar una
 * copia o cuando se sospecha de una edición hecha por detrás (abrir el SQLite a mano).
 */
function verificarIntegridadDatos() {
  if (!ui.integridad) ui.integridad = {};
  ui.integridad = { ...ui.integridad, cargando: true, error: null };
  render();
  api("/integrity/verify")
    .then((r) => {
      ui.integridad = { ...r, cargando: false, error: r.ok === undefined ? "No se pudo leer el informe." : null };
      if (r.ok) {
        toast("Datos íntegros: existencias, importes y referencias cuadran", "ok");
        announce(`Integridad correcta. Versión ${r.version} revisada.`);
      } else {
        toast(`⚠ Se encontraron ${(r.hallazgos || []).length} incidencia(s) en los datos`, "err");
        announce(`Atención: el informe de integridad encontró ${(r.hallazgos || []).length} incidencias.`);
      }
      render();
    })
    .catch(() => {
      ui.integridad = { ...ui.integridad, cargando: false, error: "No se pudo comprobar la integridad." };
      toast("No se pudo comprobar la integridad de los datos.", "err");
      render();
    });
}

/**
 * Tarjeta del informe de integridad: resumen, hallazgos y sello del estado.
 * Solo se pinta cuando el usuario lo ha pedido (no se ejecuta en cada visita).
 */
function integridadCard() {
  const inf = ui.integridad;
  if (!inf) {
    return `<div class="card mb12"><div class="card-h"><span class="k">🧮 Integridad de los datos</span>
      <button class="btn ghost small" data-act="integrity-check">Comprobar ahora</button></div>
      <p class="hint">Revisa que las existencias cuadren con el libro de movimientos, que cada importe sea cantidad × precio y que no haya registros duplicados ni referencias rotas. Es una lectura: no cambia nada.</p></div>`;
  }
  if (inf.cargando) {
    return `<div class="card mb12"><span class="k">🧮 Integridad de los datos</span><p class="hint">Revisando el estado guardado…</p></div>`;
  }
  if (inf.error) {
    return `<div class="card mb12"><div class="card-h"><span class="k">🧮 Integridad de los datos</span>
      <button class="btn ghost small" data-act="integrity-check">Reintentar</button></div>
      <div class="banner err">${esc(inf.error)}</div></div>`;
  }
  const resumen = inf.resumen || {};
  const graves = (resumen.alta || 0) + (resumen.critica || 0);
  const total = (inf.hallazgos || []).length;
  const banner = total === 0
    ? `<div class="banner ok"><b>✔ Todo cuadra.</b> Se revisó la versión <b>${esc(inf.version)}</b> del ${esc(new Date((inf.checkedAt || 0) * 1000).toLocaleString("es-CU"))}. Sello <span class="mono">${esc(inf.sello || "—")}</span></div>`
    : `<div class="banner ${graves ? "err" : "warn"}"><b>${graves ? "⚠ Hay incidencias graves" : "Hay incidencias leves"}.</b>
        ${graves ? `${graves} grave(s)` : ""}${graves && total - graves ? " · " : ""}${total - graves} leve(s) de ${total}. Revise la lista y, si no reconoce los cambios, restaure una copia verificada y avise al administrador.</div>`;
  const filas = (inf.hallazgos || []).slice(0, 40).map((h) => `<tr><td><span class="tag ${h.severidad === "alta" || h.severidad === "critica" ? "salida" : h.severidad === "media" ? "mov" : "entrada"}">${esc(h.severidad)}</span></td><td>${esc(h.tipo)}</td><td>${esc(h.detalle)}</td></tr>`).join("");
  return `<div class="card mb12"><div class="card-h"><span class="k">🧮 Integridad de los datos</span>
    <div class="row"><span class="hint">versión ${esc(inf.version)} · ${esc(inf.updatedBy || "—")}</span><button class="btn ghost small" data-act="integrity-check">Volver a comprobar</button></div></div>
    ${banner}
    <p class="hint">${esc(inf.nota || "")}</p>
    ${filas ? `<div class="table-wrap"><table><thead><tr><th>Severidad</th><th>Tipo</th><th>Detalle</th></tr></thead><tbody>${filas}</tbody></table></div>` : ""}</div>`;
}

/**
 * Pide la lista de anclajes del sello (S-12).
 *
 * Un anclaje es una línea firmada e independiente que recuerda cuántas líneas tenía el
 * registro y cuál era su último hash. La cadena sola no ve un borrado del final; el anclaje sí.
 */
function loadAnclajes() {
  if (!ui.anclajes) ui.anclajes = { rows: [], total: 0, ok: true, cargando: true };
  ui.anclajes.cargando = true;
  api("/security-log/anchors")
    .then((r) => {
      ui.anclajes = { rows: r.anchors || [], total: r.total ?? (r.anchors || []).length, ok: r.ok !== false, cargando: false };
      render();
    })
    .catch(() => {
      ui.anclajes = { rows: [], total: 0, ok: true, cargando: false, error: true };
      render();
    });
}

/**
 * Ancla ahora el sello del registro (S-12).
 *
 * El servidor comprueba primero la cadena entera: si no cuadra se niega (409) para no firmar
 * un estado ya corrupto. La nota es opcional y queda guardada con el anclaje.
 */
function anclarSello() {
  if (ui.anclajes) ui.anclajes.firmando = true;
  render();
  const nota = prompt("Nota del anclaje (opcional, por ejemplo «cierre de octubre»):", "") || "";
  api("/security-log/anchor", { method: "POST", body: { note: nota } })
    .then((r) => {
      if (ui.anclajes) ui.anclajes.firmando = false;
      if (r.status === 409) {
        toast("No se ancló: el registro no cuadra. Compruébalo antes de firmar.", "err");
        announce("Atención: no se pudo anclar el sello porque el registro no cuadra.");
      } else {
        result(r, `Sello anclado: ${r.lineas ?? "?"} línea(s) firmadas`);
        announce("Sello del registro anclado y firmado correctamente.");
      }
      loadAnclajes();
    })
    .catch(() => {
      if (ui.anclajes) ui.anclajes.firmando = false;
      toast("No se pudo anclar el sello del registro.", "err");
      render();
    });
}

/**
 * Borra un anclaje (solo Administrador/Jefe). Queda registrado en la auditoría (S-12).
 */
function borrarAnclaje(id) {
  if (!confirm("¿Borrar este anclaje? El sello seguirá siendo válido, pero se perderá esta referencia firmada. El borrado queda auditado.")) return;
  api(`/security-log/anchor/${encodeURIComponent(id)}`, { method: "DELETE" })
    .then((r) => {
      result(r, "Anclaje borrado");
      loadAnclajes();
    })
    .catch(() => toast("No se pudo borrar el anclaje.", "err"));
}

/** Tarjeta con los anclajes del sello: estado, quién firmó, cuándo y qué selló (S-12). */
function anclajesCard() {
  if (!ui.anclajes) loadAnclajes();
  const a = ui.anclajes || { rows: [], total: 0, ok: true, cargando: true };
  const puedeBorrar = allowed("AUDIT_ANCHOR_DELETE");
  const puedeAnclar = allowed("AUDIT_ANCHOR_CREATE");
  const fecha = (t) => (t ? new Date(t * 1000).toLocaleString("es-CU") : "—");
  const roto = a.rows.filter((x) => !x.ok);
  const tsa = a.tsa || {};
  const sellados = tsa.sellados ?? a.rows.filter((x) => x.tsaOk).length;
  const selloTxt = (x) => {
    if (!x.tsa) return "<span class='hint'>Sin sello de tiempo</span>";
    if (x.tsa.ts) return `<span class="tag entrada">Sellado</span><div class="hint">${fecha(x.tsa.ts)}</div>`;
    return `<span class="tag mov" title="${esc(x.tsa.detalle || "")}">${esc(x.tsa.estado || "—")}</span><div class="hint">${esc((x.tsa.detalle || "").slice(0, 70))}</div>`;
  };
  const avisoTsa = tsa.configurada
    ? `<p class="hint">Autoridad de sellado de tiempo configurada: <span class="mono">${esc(tsa.url || "")}</span> · ${sellados} de ${a.total} anclaje(s) con hora de un tercero.</p>`
    : `<p class="hint">No hay autoridad de sellado de tiempo (RFC 3161) configurada: los anclajes se firman, pero la hora la pone este servidor. Para usar una, defina <code>NOVAGEST_TSA_URL</code> con la dirección de su autoridad.</p>`;
  const aviso = roto.length
    ? `<div class="banner err mt12"><b>⚠ ${roto.length} anclaje(s) no cuadran.</b> El registro cambió después de haberlo sellado (${esc(roto[0].motivo || "sin detalle")}). No siga trabajando sin revisar la copia de seguridad y avise al administrador.</div>`
    : a.rows.length
      ? `<div class="banner ok mt12"><b>✔ ${a.rows.length} anclaje(s) correctos.</b> La firma, el número de líneas y la cadena de cada sello coinciden.</div>`
      : "";
  const filas = a.rows
    .slice()
    .reverse()
    .map(
      (x) => `<tr>
        <td class="hint">${fecha(x.ts)}</td>
        <td>${esc(x.user || "—")}</td>
        <td class="mono">#${x.id}</td>
        <td>${x.lineas} línea(s)</td>
        <td class="mono hint" data-tip="Último hash del registro cuando se ancló">${esc(x.headShort || "—")}</td>
        <td class="hint">${esc(x.nota || "—")}</td>
        <td>${selloTxt(x)}${x.tsaOk && x.tsa?.token ? ` <a class="btn ghost small" href="/api/security-log/anchor-token/${x.id}" download>⬇ .tsr</a>` : ""}</td>
        <td>${x.ok ? "<span class='tag entrada'>Correcto</span>" : `<span class='tag salida' title='${esc(x.motivo || "")}'>Roto</span><div class="hint">${esc(x.motivo || "")}</div>`}</td>
        ${puedeBorrar ? `<td><button class="btn ghost small" data-act="sec-anchor-del" data-id="${x.id}">Borrar</button></td>` : ""}
      </tr>`
    )
    .join("");
  return `<div class="card mb12"><div class="card-h"><span class="k">🔏 Sello anclado</span>
      <span class="hint">${a.total} anclaje(s)</span></div>
    <p class="hint">Un anclaje fija el registro tal como estaba: cuántas líneas tenía y cuál era su último hash, firmado con una clave que solo tiene este servidor. Sirve para detectar un borrado de las últimas líneas, que la cadena por sí sola no notaría.</p>
    <p class="hint">Ancle al cerrar el día o el mes, y también antes de una copia de seguridad importante. Guarde aparte el número de líneas y el sello corto: son su prueba.</p>
    ${avisoTsa}
    <div class="row mt12">${puedeAnclar ? `<button class="btn small" data-act="sec-anchor" ${a.firmando ? "disabled" : ""}>${a.firmando ? "Anclando…" : "🔏 Anclar ahora"}</button>` : `<span class="hint">Este perfil puede consultar los anclajes, pero no crear nuevos.</span>`}
    ${!puedeBorrar ? `<span class="hint">Solo Administrador y Jefe pueden borrar un anclaje.</span>` : ""}</div>
    ${a.cargando && !a.rows.length ? '<p class="hint">Cargando los anclajes…</p>' : ""}
    ${a.error ? '<p class="hint">No se pudo leer la lista de anclajes.</p>' : ""}
    ${aviso}
    ${filas ? `<div class="table-wrap mt12"><table><thead><tr><th>Fecha</th><th>Quién</th><th>N.º</th><th>Selló</th><th>Sello</th><th>Nota</th><th>Sello de tiempo</th><th>Estado</th>${puedeBorrar ? "<th></th>" : ""}</tr></thead><tbody>${filas}</tbody></table></div>` : ""}
  </div>`;
}

function auditView() {
  const canSec = allowed("SECURITY_LOG_VIEW");
  const tab = ui.auditTab || "app";
  const tabs = canSec ? `<div class="chips mb12"><button class="chip ${tab === "app" ? "on" : ""}" data-audit-tab="app">Actividad del negocio</button><button class="chip ${tab === "sec" ? "on" : ""}" data-audit-tab="sec">Seguridad (servidor)</button><button class="chip ${tab === "prints" ? "on" : ""}" data-audit-tab="prints">Impresiones</button></div>` : "";
  if (tab === "prints" && canSec) {
    if (!ui.prints) { ui.prints = null; api("/prints?limit=200").then((r) => { ui.prints = r.prints || []; render(); }).catch(() => { ui.prints = []; render(); }); }
    if (!ui.prints) return tabs + `<div class="card"><span class="k">🖨 Impresiones</span><p class="hint">Cargando el registro de impresiones…</p></div>`;
    const filas = ui.prints.filter((a) => !ui.q || has(a.user || "", ui.q) || has(a.code || "", ui.q) || has(a.sale_id || "", ui.q));
    return tabs + `<div class="card mb12"><div class="card-h"><span class="k">🖨 Quién imprimió cada ticket</span><span class="hint">${ui.prints.length} impresión(es) registradas</span></div>
      <p class="hint">Se guarda la venta, el código de verificación, el ancho del papel y quién lo imprimió. No se guarda el contenido del ticket ni datos del cliente.</p></div>
      <div class="card table-wrap flush"><table><thead><tr><th>Fecha</th><th>Usuario</th><th>Código</th><th>Venta</th><th>Papel</th><th>Tipo</th></tr></thead>
      <tbody>${filas.map((a) => `<tr><td class="hint">${new Date(a.ts * 1000).toLocaleString("es-CU")}</td><td>${esc(a.user)}</td><td class="mono">${esc(a.code || "—")}</td><td class="mono hint">${esc(a.sale_id || "—")}</td><td>${a.width} mm</td><td><span class="tag ${a.kind === "reimpresion" ? "mov" : "entrada"}">${esc(a.kind)}</span></td></tr>`).join("") || "<tr><td colspan=6 class=hint>Sin impresiones registradas.</td></tr>"}</tbody></table></div>`;
  }
  if (tab === "sec" && canSec) {
    // El registro de seguridad llega por páginas (S-03): se pide la primera y, si hay más,
    // el botón «Ver más eventos» trae la siguiente y la añade al final.
    if (!ui.secLog) {
      ui.secLog = { rows: [], page: 0, pages: 1, total: 0, hasMore: false, cargando: true };
      loadSecLog(1);
    }
    if (ui.secLog.cargando && !ui.secLog.rows.length) {
      return tabs + `<div class="card"><span class="k">🛡 Seguridad (servidor)</span><p class="hint">Cargando el registro de eventos…</p></div>`;
    }
    const rows = ui.secLog.rows.filter((a) => !ui.q || has(a.action, ui.q) || has(a.user || "", ui.q) || has(a.details || "", ui.q) || has(a.ip || "", ui.q));
    const bad = (x) => /FAIL|REVOKE|OFF|REOPEN|RESTORE/.test(x);
    const ver = ui.secLog.verificacion;
    const veredicto = !ver
      ? ""
      : ver.ok
        ? `<div class="banner ok mt12"><b>✔ Registro íntegro.</b> ${ver.checked} línea(s) comprobadas: cada una encaja con la anterior. Sello actual <span class="mono">${esc(ver.head || "—")}</span></div>`
        : `<div class="banner err mt12"><b>⚠ El registro no cuadra.</b> La primera línea que no encaja es la <b>${ver.brokenAt}</b> (${esc(ver.detail || ver.reason)}). No siga trabajando sin revisar la copia de seguridad y avise al administrador.</div>`;
    const pie = `<div class="card mb12"><div class="card-h"><span class="k">🛡 Eventos del servidor</span>
      <span class="hint">${ui.secLog.rows.length} de ${ui.secLog.total} · página ${Math.max(1, ui.secLog.page)} de ${ui.secLog.pages}</span></div>
      <p class="hint">Inicios de sesión, fallos, revocaciones, reaperturas de día, restauraciones e impresiones. Se cargan por páginas de 200 para no pedirle al servidor más de lo necesario.</p>
      <p class="hint">Cada línea guarda la huella (hash) de la anterior: si alguien edita o borra una fila por detrás, la cadena deja de cuadrar. Pulse <b>Comprobar cadena</b> para revisarla entera.</p>
      <div class="row mt12"><button class="btn ghost small" data-act="sec-verify" ${ui.secLog.verificando ? "disabled" : ""}>${ui.secLog.verificando ? "Comprobando…" : "🔗 Comprobar cadena"}</button>
      ${ui.secLog.hasMore ? `<button class="btn ghost small" data-act="sec-more">Ver más eventos</button>` : ""}</div>
      ${veredicto}</div>`;
    // La matriz de permisos (calc.js) manda; el servidor aplica la misma lista de roles.
    const puedeIntegridad = allowed("INTEGRITY_VIEW");
    return tabs + pie + (puedeIntegridad ? integridadCard() : "") + anclajesCard() + `<div class="card table-wrap flush"><table><thead><tr><th>Fecha</th><th>Usuario</th><th>Evento</th><th>Detalle</th><th>Huella</th><th>IP</th></tr></thead>
      <tbody>${rows.map((a) => `<tr><td class="hint">${new Date(a.ts * 1000).toLocaleString("es-CU")}</td><td>${esc(a.user)}</td><td><span class="tag ${bad(a.action) ? "salida" : a.action.startsWith("LOGIN") ? "entrada" : "mov"}">${esc(a.action)}</span></td><td>${hl(a.details || "")}</td><td class="mono hint" data-tip="Hash SHA-256 de esta línea encadenado con la anterior">${esc(a.hashShort || "—")}</td><td class="mono hint">${esc(a.ip || "")}</td></tr>`).join("") || "<tr><td colspan=6 class=hint>Sin eventos.</td></tr>"}</tbody></table></div>`;
  }
  const logs = store.state.audit.filter((a) => !ui.q || has(a.action, ui.q) || has(a.userName || "", ui.q) || has(a.details || "", ui.q) || has(a.entity || "", ui.q));
  return tabs + `<div class="card table-wrap flush"><table><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>Detalle</th></tr></thead>
    <tbody>${logs.slice(0, 300).map((a) => `<tr><td class="hint">${new Date(a.timestamp).toLocaleString("es-CU")}</td><td>${esc(a.userName || "")}</td><td><span class="tag ${a.action === "TRASH" || a.action === "PURGE" || a.action === "DELETE" ? "salida" : a.action === "CREATE" || a.action === "RESTORE" ? "entrada" : "mov"}">${esc(a.action)}</span></td><td>${esc(a.entity || "")}</td><td>${hl(a.details || "")}</td></tr>`).join("")}</tbody></table></div>`;
}

function novedadesCard() {
  if (!ui.novedades) { ui.novedades = "…"; api("/changelog").then((r) => { ui.novedades = r.entries || []; render(); }).catch(() => { ui.novedades = []; }); }
  if (ui.novedades === "…") return `<div class="card mt14"><span class="k">🆕 Novedades</span><p class="hint">Cargando…</p></div>`;
  if (!ui.novedades.length) return "";
  const [ult, ...resto] = ui.novedades;
  return `<div class="card mt14"><div class="card-h"><span class="k">🆕 Novedades</span></div>
    <p><b>${esc(ult.titulo)}</b></p><ul>${ult.puntos.slice(0, 6).map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
    ${resto.length ? `<details class="chart-data"><summary>Ver versiones anteriores</summary>${resto.map((e) => `<p><b>${esc(e.titulo)}</b></p><ul>${e.puntos.slice(0, 4).map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`).join("")}</details>` : ""}</div>`;
}

function metricsCard() {
  if (!allowed("AUDIT_VIEW")) return "";
  if (!ui.metrics) { ui.metrics = "…"; api("/metrics").then((r) => { ui.metrics = r; render(); }).catch(() => { ui.metrics = null; }); }
  if (!ui.metrics || ui.metrics === "…") return `<div class="card mt14"><span class="k">📊 Uso local de NovaGest</span><p class="hint">Cargando métricas…</p></div>`;
  const m = ui.metrics, c = m.conteos || {};
  return `<div class="card mt14"><div class="card-h"><span class="k">📊 Uso local de NovaGest</span><span class="hint">Solo conteos agregados de este equipo; nada sale del servidor</span></div>
    <p class="hint">Versión ${esc(m.appVersion)} · datos v${m.stateVersion} · licencia ${esc(m.licencia?.tipo || "—")} · BD ${Math.ceil((m.bdBytes || 0) / 1024)} KB · copias: ${m.copias?.total ?? 0}</p>
    <div class="row">${Object.entries(c).map(([k, v]) => `<span class="tag">${esc(k)}: <b>${v}</b></span>`).join("")}${Object.entries(m.usuariosPorRol || {}).map(([k, v]) => `<span class="tag">${esc(k)}: <b>${v}</b></span>`).join("")}</div></div>`;
}

function backupView() {
  const isAdmin = allowed("BACKUP_RESTORE");
  if (!ui.backups) { ui.backups = { list: [] }; api("/backups").then((r) => { ui.backups = { list: r.backups || [], keep: r.keep, hour: r.hour }; render(); }); }
  const b = ui.backups;
  if (ui.backupExt === undefined && isAdmin) {
    ui.backupExt = null;
    api("/backups/external").then((r) => { ui.backupExt = r.error ? { error: r.error } : r; render(); })
      .catch(() => { ui.backupExt = { error: "No se pudo consultar la copia externa." }; render(); });
  }
  const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB");
  return `
    <div class="card">
      <div class="card-h"><span class="k">Copias automáticas cifradas en el servidor</span></div>
      <p>Cada día a las <b>${b.hour ?? 2}:00</b> el servidor guarda una copia <b>comprimida y cifrada (AES/Fernet)</b> de todos los datos, usuarios y días cerrados. Se conservan las últimas <b>${b.keep ?? 30}</b>. Antes de cada restauración se crea otra copia de seguridad.</p>
      <div class="row">
        <button class="btn" data-act="srv-backup">Crear copia ahora</button>
        <button class="btn ghost" data-act="do-backup">Exportar JSON (sin usuarios)</button>
        ${isAdmin ? `<label class="btn ghost">Importar JSON<input type="file" id="restoreFile" accept="application/json" hidden></label>` : ""}
        ${isAdmin ? `<button class="btn danger" data-act="reset">Restablecer datos de demostración</button>` : ""}
      </div>
    </div>
    ${isAdmin ? copiaExternaCard() : ""}
    <div class="card table-wrap flush mt14"><table>
      <thead><tr><th>Copia</th><th>Tipo</th><th>Fecha</th><th>Tamaño</th>${isAdmin ? "<th></th>" : ""}</tr></thead>
      <tbody>${b.list.map((x) => `<tr><td class="mono">${esc(x.name)}</td><td><span class="tag ${x.kind === "auto" ? "entrada" : "mov"}">${x.name.includes("pre-restore") ? "antes de restaurar" : x.kind}</span></td><td class="hint">${new Date(x.createdAt * 1000).toLocaleString("es-CU")}</td><td>${kb(x.size)}</td>
        ${isAdmin ? `<td class="row nowrap"><button class="btn ghost small" data-bk-dl="${esc(x.name)}">Descargar</button><button class="btn ghost small" data-bk-test="${esc(x.name)}">Ensayar restauración</button><button class="btn ghost small danger-t" data-bk-restore="${esc(x.name)}">Restaurar</button></td>` : ""}</tr>`).join("") || `<tr><td colspan="5" class="hint">Aún no hay copias. La primera se crea al arrancar el servidor.</td></tr>`}</tbody>
    </table></div>
    ${metricsCard()}
    <div class="card mt14">
      <div class="card-h"><span class="k">⚡ Captura operativa directa (Sin hojas externas)</span><span class="tag entrada">Nativo</span></div>
      <p class="hint">Registra inventario, ventas, cuadres y contabilidad directamente desde la aplicación: tabla editable, lector de código de barras, CSV universal o sincronización contable automática.</p>
      <div class="row">
        ${allowed("VALUES_IMPORT") ? `<a class="btn" href="#importValues" data-nav="importValues">📥 Cargar existencias y precios por almacén</a>` : ""}
        ${allowed("REPORTS_FINANCIAL") ? `<a class="btn ghost" href="#finanzas" data-nav="finanzas">🚀 Cockpit Financiero NCIF / NIIF</a>` : ""}
      </div>
    </div>`;
}

/**
 * S-14 · Copia externa: carpeta de red o WebDAV.
 *
 * Enseña los destinos configurados en el servidor (`BACKUP_MIRROR_DIRS`,
 * `BACKUP_WEBDAV_URL`…) y cómo fue la última réplica. Nunca muestra contraseñas: el
 * servidor no las devuelve.
 */
function copiaExternaCard() {
  const e = ui.backupExt;
  if (!e) return `<div class="card mt14"><span class="k">🗄 Copia externa</span><p class="hint">Consultando los destinos…</p></div>`;
  if (e.error) return `<div class="card mt14"><div class="card-h"><span class="k">🗄 Copia externa</span><span class="tag salida">sin respuesta</span></div>
    <p class="hint">${esc(e.error)}</p></div>`;
  const destinos = e.destinos || [];
  const ultimo = e.ultimo;
  const cuando = ultimo ? new Date(ultimo.cuando * 1000).toLocaleString("es-CU") : "";
  const bien = ultimo && ultimo.todoBien;
  return `<div class="card mt14">
    <div class="card-h"><span class="k">🗄 Copia externa (fuera del equipo)</span>
      ${!destinos.length ? `<span class="tag">sin configurar</span>` : bien ? `<span class="tag entrada">al día</span>` : ultimo ? `<span class="tag salida">revisar</span>` : `<span class="tag mov">sin probar</span>`}</div>
    ${!destinos.length ? `<p class="hint">Una copia en el mismo disco no protege de un disco roto. Configure una <b>carpeta de red</b>
      (<code>BACKUP_MIRROR_DIRS</code>) o un <b>WebDAV</b> (<code>BACKUP_WEBDAV_URL</code>, <code>BACKUP_WEBDAV_USER</code>,
      <code>BACKUP_WEBDAV_PASSWORD</code>) en el servidor y reinicie. Cada copia se envía sola y se comprueba releyéndola.</p>` : `
      <p class="hint">Cada copia diaria se envía a estos destinos y se <b>vuelve a leer</b> para comprobar que se puede restaurar.</p>
      <div class="table-wrap"><table><thead><tr><th>Destino</th><th>Tipo</th><th>Credenciales</th></tr></thead>
      <tbody>${destinos.map((d) => `<tr><td class="mono">${esc(d.destino)}</td><td><span class="tag ${d.tipo === "webdav" ? "mov" : "entrada"}">${esc(d.tipo)}</span></td>
        <td class="hint">${d.conCredenciales ? `sí (${esc(d.usuario)})` : "no"}</td></tr>`).join("")}</tbody></table></div>`}
    ${ultimo ? `<p class="hint">Última réplica: <b>${cuando}</b> · ${ultimo.correctos} copiado(s)${ultimo.fallidos ? ` · <b class="salida">${ultimo.fallidos} fallido(s)</b>` : ""}</p>` : ""}
    <div class="row mt12">
      <button class="btn" data-act="bk-ext-test" ${destinos.length ? "" : "disabled"}>Probar ahora</button>
      <button class="btn ghost" data-act="bk-ext-refresh">↻ Actualizar</button>
    </div>
    <p class="hint">«Probar ahora» reenvía la copia más reciente, sin esperar a la de mañana.</p>
  </div>`;
}

/**
 * Panel de salud del sistema para el titular (S-05).
 *
 * Reúne en una tarjeta lo que suele fallar sin avisar: copias de seguridad,
 * espacio en disco, licencia y tamaño de la base. Todo procede de `/api/health`,
 * que no devuelve ningún dato del negocio.
 */
function healthCard() {
  if (!allowed("HEALTH_VIEW")) return "";
  if (!ui.health) {
    ui.health = { cargando: true };
    api("/health").then((r) => { ui.health = r && r.salud ? r : { error: r?.error || "El servidor no respondió." }; render(); })
      .catch((e) => { ui.health = { error: e?.message || "No se pudo consultar el estado." }; render(); });
  }
  if (ui.health.cargando) return `<div class="card mb14"><span class="k">🩺 Salud del sistema</span><p class="hint">Revisando copias, espacio y licencia…</p></div>`;
  if (ui.health.error) return `<div class="card mb14"><div class="card-h"><span class="k">🩺 Salud del sistema</span><span class="tag salida">sin respuesta</span></div>
    <p class="hint">${esc(ui.health.error)}</p><button class="btn small" data-act="health-refresh">↻ Reintentar</button></div>`;

  const s = ui.health.salud || {};
  const d = s.disco || {}, c = s.copias || {}, l = s.licencia || {};
  const mb = (n) => (n >= 1073741824 ? (n / 1073741824).toFixed(1) + " GB" : Math.max(1, Math.ceil((n || 0) / 1048576)) + " MB");
  const avisos = {
    licencia: "La licencia no es válida: los usuarios no podrán entrar.",
    "sin-copias": "Todavía no hay ninguna copia de seguridad guardada.",
    "copias-viejas": "La última copia tiene más de 48 horas.",
    "disco-bajo": "Queda muy poco espacio libre en el disco del servidor.",
    "licencia-vence": "La licencia vence en menos de 15 días.",
  };
  const lista = s.avisos || [];
  const bien = !lista.length;
  return `<div class="card mb14" id="healthCard">
    <div class="card-h"><span class="k">🩺 Salud del sistema</span>
      <span class="tag ${bien ? "entrada" : "salida"}">${bien ? "Todo en orden" : `${lista.length} aviso(s)`}</span></div>
    ${bien ? `<p class="hint">Copias al día, espacio suficiente y licencia vigente.</p>`
      : `<ul class="hint">${lista.map((a) => `<li>${esc(avisos[a] || a)}</li>`).join("")}</ul>`}
    <div class="kpis mini">
      ${kpi("Copias", `${c.total ?? 0}`, c.haceHoras == null ? "ninguna guardada" : `última hace ${c.haceHoras} h`)}
      ${kpi("Disco libre", `${d.librePct ?? 0} %`, `${mb(d.libreBytes)} de ${mb(d.totalBytes)}`)}
      ${kpi("Base de datos", mb(s.bdBytes), `${s.diasCerrados ?? 0} día(s) cerrado(s)`)}
      ${kpi("Licencia", l.diasRestantes == null ? "Permanente" : `${l.diasRestantes} días`, l.tipo ? `${l.tipo}` : "sin licencia activa")}
    </div>
    <p class="hint">Servidor activo desde hace ${Math.floor((s.uptimeSegundos || 0) / 3600)} h · respuesta ${s.latenciaMs ?? "—"} ms · ${s.sesionesActivas ?? 0} sesión(es) abierta(s).</p>
    <button class="btn ghost small" data-act="health-refresh">↻ Comprobar ahora</button>
  </div>`;
}

function licenseCard() {
  const lic = ui.license.status;
  const admin = allowed("LICENSE_MANAGE");
  const canDelete = allowed("LICENSE_DELETE");
  if (!ui.license.infoLoaded && admin) loadLicenseInfo();
  const counts = ui.license.counts || {};
  const pend = counts.pendiente || 0;
  const expText = lic?.valid ? (lic.daysLeft === -1 ? "Permanente" : `${lic.daysLeft} días · expira ${LicenseManager.fmtDate(lic.expiresAt)}`) : "No válida";
  return `
    <div class="card mb14">
      <div class="card-h"><span class="k">🔐 Licencia de Uso</span>${lic?.valid ? `<span class="tag entrada">${esc(lic.type)} · ${expText}</span>` : `<span class="tag salida">Sin licencia válida</span>`}</div>
      ${lic?.valid ? `
        <div class="kpis mini">
          ${kpi("Cliente", esc(lic.clientName), esc(lic.product))}
          ${kpi("Tipo", esc(lic.type), `ID ${esc(lic.licenseId || "")}`)}
          ${kpi("Expira", LicenseManager.fmtDate(lic.expiresAt), lic.daysLeft === -1 ? "Permanente" : `${lic.daysLeft} días`)}
          ${kpi("Usuarios / Dispositivos", `${lic.maxUsers} / ${lic.maxDevices}`, "límites")}
        </div>
        ${LicenseManager.isExpiringSoon(lic) ? `<div class="banner">⚠ La licencia vence en ${lic.daysLeft} días. Renueve antes de que expire para no bloquear el acceso.</div>` : ""}
        <p class="hint">El acceso a todas las Apps (Web y Móvil) se verifica siempre primero por la licencia. Sin licencia válida no se puede iniciar sesión.</p>
        ${admin && pend ? `<div class="banner">📨 <b>${pend} solicitud(es) de licencia</b> pendiente(s) de atender en <b>Gestionar → Solicitudes</b>.</div>` : ""}
        <div class="row mt8">
          <button class="btn small" data-act="license-manage">🔐 Gestionar licencia</button>
          ${admin ? `<button class="btn ghost small" data-act="license-manage" data-lic-tab-go="solicitudes">📨 Solicitudes${pend ? ` · ${pend}` : ""}</button>` : ""}
          <button class="btn ghost small" data-act="license-refresh">↻ Verificar</button>
        </div>
      ` : `
        <div class="banner">⛔ No hay licencia activa. Active una licencia para usar la App.</div>
        <p class="hint">Pegue la clave completa con punto. La verificación es criptográfica y se hace en el servidor antes de cualquier acceso.</p>
        <form id="licenseFormInline" class="form-grid">
          <label class="span-2">Clave de licencia<textarea name="license_key" rows="3" placeholder="NG-..." class="mono-f"></textarea></label>
          <div class="span-2 row"><button class="btn small" data-act="license-activate-inline">Activar</button><button type="button" class="btn ghost small" data-act="license-refresh">Verificar estado</button></div>
        </form>
      `}
      <div class="card mt14">
        <div class="card-h"><span class="k">Renovar por WhatsApp</span><span class="tag mov">Por término</span></div>
        ${licenseRequestCard(lic)}
      </div>
      <p class="hint">${canDelete ? "En <b>Gestionar licencia</b> puede crear claves, atender las solicitudes recibidas y eliminar licencias (solo ADMINISTRADOR)." : admin ? "En <b>Gestionar licencia</b> puede crear claves y atender las solicitudes recibidas." : "Solo administradores pueden generar licencias."}</p>
    </div>`;
}

function securityCard() {
  const u = store.state.session;
  const sec = ui.sec || (ui.sec = { sessions: null });
  if (!sec.sessions) { sec.sessions = []; api("/sessions").then((r) => { sec.sessions = r.sessions || []; render(); }); }
  if (!sec.overview) {
    sec.overview = {loading:true};
    api("/security/overview").then(r => { sec.overview = r.ok ? r : {error:r.error || "No se pudo consultar la seguridad personal."}; render(); }).catch(() => { sec.overview={error:"Sin conexión con el servidor."}; render(); });
  }
  let qr = "";
  if (sec.setup) {
    try { const q = qrcode(0, "M"); q.addData(sec.setup.uri); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch { qr = ""; }
  }
  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-h"><span class="k">Verificación en dos pasos (2FA)</span>${u.totpEnabled ? "<span class='tag entrada'>Activa</span>" : "<span class='tag salida'>Desactivada</span>"}</div>
        ${sec.codes ? `<p><b>Guarda estos códigos de recuperación</b> (cada uno sirve una vez si pierdes el teléfono):</p><div class="codes mono">${sec.codes.map((c) => `<span>${c}</span>`).join("")}</div>
          <div class="row"><button class="btn ghost small" data-act="dl-codes">Descargar</button><button class="btn small" data-act="codes-done">Ya los guardé</button></div>`
        : sec.setup ? `<p class="hint">1) Escanea el código con Google Authenticator, Microsoft Authenticator o Authy. 2) Escribe el código de 6 dígitos. Este QR debe confirmarse desde esta sesión en diez minutos; admite cinco intentos.</p>
          <div class="qr">${qr}</div><p class="hint mono break-all">Clave manual: ${esc(sec.setup.secret)}</p>
          <form id="tfaEnable" class="row"><input name="code" inputmode="numeric" placeholder="123456" required class="mw140"><button class="btn small">Activar</button><button type="button" class="btn ghost small" data-act="tfa-cancel">Cancelar</button></form>`
        : u.totpEnabled ? `<p class="hint">Al entrar se pide un código de tu app autenticadora.</p>
          <form id="tfaDisable" class="form-grid"><label>Contraseña<input name="password" type="password" required autocomplete="current-password"></label><label>Código 2FA<input name="code" inputmode="numeric" required></label><div class="span-2"><button class="btn ghost small danger-t">Desactivar 2FA</button></div></form>`
        : `<p class="hint">Protege tu cuenta: aunque alguien sepa tu contraseña, no podrá entrar sin el código de tu teléfono.</p><button class="btn" data-act="tfa-setup">Activar 2FA</button>`}
      </div>
      <form id="pwForm" class="card form-grid">
        <div class="span-2 card-h"><span class="k">Cambiar contraseña</span></div>
        <label class="span-2">Actual<input name="current" type="password" required autocomplete="current-password"></label>
        <label>Nueva<input name="new" type="password" required autocomplete="new-password"></label>
        <label>Repetir<input name="new2" type="password" required autocomplete="new-password"></label>
        <p class="hint span-2">Mínimo 8 caracteres, una mayúscula y un número. Cierra tus otras sesiones.</p>
        <div class="span-2"><button class="btn small">Cambiar</button></div>
      </form>
    </div>
    <div class="card table-wrap mt14">
      <div class="card-h"><span class="k">Seguridad personal</span><button type="button" class="btn ghost small" data-act="security-refresh">Actualizar seguridad</button></div>
      ${sec.overview.loading ? `<p>Consultando seguridad…</p>` : sec.overview.error ? `<p role="alert">${esc(sec.overview.error)}</p>` : `<p>Códigos de recuperación disponibles: <strong>${esc(sec.overview.recoveryRemaining)}</strong>. Nunca se muestran sus valores ni hashes.</p><details><summary>Últimos accesos y cambios de seguridad</summary>${(sec.overview.events || []).map(event => `<p>${esc(new Date(event.ts*1000).toLocaleString("es"))} · ${esc(event.action)}</p>`).join("") || `<p>Sin eventos recientes.</p>`}</details>`}
      <div class="card-h"><span class="k">Sesiones abiertas</span><button class="btn ghost small" data-act="logout-all">Cerrar las demás sesiones</button></div>
      <table><thead><tr><th>Dispositivo</th><th>Inicio</th><th>Última actividad</th><th></th></tr></thead>
      <tbody>${sec.sessions.map((x) => `<tr><td>${esc(uaName(x.ua))} ${x.current ? "<span class='tag entrada'>Esta</span>" : ""}</td><td class="hint">${new Date(x.created * 1000).toLocaleString("es-CU")}</td><td class="hint">${new Date(x.last_seen * 1000).toLocaleString("es-CU")}</td>
        <td>${x.current ? "" : `<button class="btn ghost small" data-kill-session="${x.id}">Cerrar</button>`}</td></tr>`).join("")}</tbody></table>
    </div>`;
}
function uaName(ua = "") {
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  const br = /NovaGestApp/.test(ua) ? "App" : /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : ua.slice(0, 30) || "Desconocido";
  return `${br}${os ? " · " + os : ""}`;
}

/** Datos legales del negocio: alimentan #legal y el pie (sin inventar nada). */
function legalCard() {
  const d = ui.legalData || {};
  const admin = allowed("SETTINGS_EDIT");
  if (!admin) return d.razonSocial ? `<div class="card mt14"><div class="card-h"><span class="k">Datos legales</span></div><p class="hint">${esc(d.razonSocial)} · ${esc(d.idFiscal || "")} · ${esc(d.domicilio || "")} · ${esc(d.contacto || "")}</p></div>` : "";
  const campos = LEGAL_CAMPOS.map(([k, label, ayuda]) => {
    const largo = LEGAL_CAMPOS_LARGOS.has(k);
    const ancho = largo || ["razonSocial", "domicilio"].includes(k) ? "span-2" : "";
    const value = esc(d[k] || "");
    const control = largo
      ? `<textarea name="${k}" rows="3" maxlength="1000">${value}</textarea>`
      : `<input name="${k}" value="${value}" maxlength="300">`;
    return `<label class="${ancho}"><span>${esc(label)}</span>${control}<small class="hint legal-field-help">${esc(ayuda)}</small></label>`;
  }).join("");
  return `<form id="legalForm" class="card form-grid mt14">
    <div class="span-2 card-h"><span class="k">Datos legales del negocio</span></div>
    <p class="hint span-2">Esta información es pública: aparece en las cinco políticas, en el pie y en la respuesta pública de /api/legal. No ingreses contraseñas, claves ni datos que no quieras publicar. Completa solo datos confirmados; si algo sigue pendiente, déjalo vacío y quedará marcado como «[COMPLETAR]».</p>
    ${campos}
    <div class="span-2 row"><button class="btn">Guardar datos legales</button><a class="btn ghost" href="#legal" data-legal-doc="aviso">Ver Información legal</a></div>
    <p class="hint span-2">⚠ Los campos sobre ley, privacidad, cookies, responsabilidad y reembolsos deben confirmarse con un profesional de tu jurisdicción. Esta guía no es asesoría legal.</p>
  </form>`;
}

const resetLabels = { products:"Productos", movements:"Movimientos", cuadres:"Cuadres", rates:"Tasas", priceHistory:"Historial de precios", warehouses:"Almacenes", warehouseEntries:"Entradas", customers:"Clientes", credits:"Créditos", fichas:"Fichas", ipvControls:"Controles IPV", surveys:"Encuestas", weekly:"Resúmenes semanales", audit:"Historial operativo", closedDays:"Cierres", finEntries:"Asientos", finLines:"Líneas contables", finMetrics:"Métricas", finRecurring:"Gastos recurrentes", finBudgets:"Presupuestos" };

function operationsView() {
  const data = ui.operationsData;
  const maintenance = store.maintenance || data?.maintenance;
  const timestamp = x => x ? new Date(x * 1000).toLocaleString("es") : "Sin reporte";
  const noticeText = {not_published: "No hay aviso público vigente.", scheduled: "Aviso publicado para una fecha futura.", published: "Aviso publicado; el horario indicado ya comenzó.", expired: "El horario del aviso terminó; ya no se muestra como anuncio previo.", overdue_active: "La hora estimada de fin pasó, pero el mantenimiento sigue activo."};
  // No presentar una muestra anterior como actual si otro cliente cambió el estado.
  const sameSample = data?.maintenance && !!data.maintenance.enabled === !!maintenance?.enabled && JSON.stringify(data.maintenance.plan ?? null) === JSON.stringify(maintenance?.plan ?? null);
  const notice = sameSample ? data.noticeStatus : null;
  return `<section class="card"><h2>Centro de operaciones</h2><p>Mantenimiento y sesiones con reportes de sincronización. Solo Administrador.</p>
    <button class="btn" data-act="operations-refresh">Actualizar centro</button>
    <h3>${maintenance?.enabled ? "Mantenimiento activo" : "Mantenimiento no activo"}</h3>
    <p>${esc(maintenance?.reason || "Sin motivo registrado")}</p>
    <label>Motivo<input id="maintenanceReason" maxlength="300" placeholder="Preparar copia, restauración o vaciado"></label>
    <button class="btn danger" data-act="maintenance-toggle" data-enabled="${maintenance?.enabled ? "false" : "true"}">${maintenance?.enabled ? "Finalizar mantenimiento" : "Activar mantenimiento"}</button>
    <p class="hint">Restringe el acceso a Administradores, bloquea escrituras operativas y persiste tras reiniciarlo. Un equipo desconectado puede no conocer todavía el mantenimiento; coordina primero con los usuarios. Copias, ensayo y recuperación administrativa permanecen disponibles.</p>
    <details class="mt14"><summary>Horario estimado y aviso previo (públicos)</summary><p role="status">${notice && noticeText[notice.state] ? `${esc(noticeText[notice.state])} Consultado: ${esc(timestamp(notice.observedAt))}.` : "Pulsa Actualizar centro para conocer el estado del aviso."}</p>${notice && maintenance?.plan ? `<p>Inicio: ${esc(timestamp(maintenance.plan.startsAt))} · Fin estimado: ${esc(timestamp(maintenance.plan.endsAt))}</p>` : ""}<p class="hint">No incluya información privada. Anunciar no activa el mantenimiento; el cambio de estado sigue siendo manual. Al finalizar, el aviso ya iniciado deja de mostrarse; un aviso futuro se conserva. Usa Retirar aviso para cancelarlo. Horas en la zona local de este equipo.</p><label>Inicio previsto<input type="datetime-local" id="maintenanceStarts"></label><label>Fin estimado<input type="datetime-local" id="maintenanceEnds"></label><label>Aviso público<textarea id="maintenanceMessage" maxlength="300" rows="2"></textarea></label><div class="row mt12"><button type="button" class="btn" data-act="maintenance-plan-save">Publicar aviso</button><button type="button" class="btn ghost" data-act="maintenance-plan-clear">Retirar aviso</button></div></details>
    <h3>Preparación y salud / reapertura</h3>
    ${data?.checklist ? `<ul><li>Copia de menos de 24 horas: ${data.checklist.backupRecent ? "Sí" : "NO"}</li><li>Última copia ensayada, con misma huella: ${data.checklist.rehearsed ? "Sí" : "NO"}</li><li>Sesiones con pendientes: ${data.checklist.pendingSessions}; sin reporte reciente: ${data.checklist.unknownSessions}</li></ul><p class="hint">${esc(data.checklist.note)}</p>` : `<p>Actualiza el centro para revisar la preparación antes de operar.</p>`}
    <details><summary>Historial persistente de alertas de salud</summary><p class="hint">Se toma una muestra cada diez minutos mientras el servidor está activo y al actualizar este centro. No envía notificaciones externas. Solo se inspecciona HTTPS local, no el certificado del proxy.</p>${(data?.events || []).map(event => `<p>${esc(timestamp(event.observed_at))} · ${event.active ? "⚠ Activa" : "✓ Sin alerta"} · ${esc(event.message)}</p>`).join("")}</details>
    <details class="mt14"><summary>Bitácora y confirmaciones de lectura</summary><button type="button" class="btn ghost small" data-act="maintenance-history">Actualizar bitácora</button><p class="hint">El acuse confirma una acción de la cuenta, no que todos sus dispositivos estén sincronizados. La ausencia de acuse no demuestra que la persona no leyera el aviso.</p>${ui.maintenanceHistory ? `<h4>Acuses del aviso actual</h4>${ui.maintenanceHistory.acknowledgements.map(a => `<p>${esc(a.username)} · ${esc(timestamp(a.ack_at))}</p>`).join("") || "Sin acuses."}<h4>Últimas acciones</h4>${ui.maintenanceHistory.events.map(e => `<p>${esc(timestamp(e.ts))} · ${esc(e.user)} · ${esc(e.action)}<br>${esc(e.details)}</p>`).join("")}` : ""}</details>
    <h3>Doble aprobación de operaciones críticas</h3><p class="hint">Solicita desde Inventario o Copias. Otro Administrador debe aprobar aquí en 30 minutos. La aprobación solo sirve una vez y para los datos revisados. Con una sola cuenta administrativa no se pueden ejecutar estas operaciones.</p>
    ${(data?.requests || []).map(request => `<div class="card"><p><b>${esc(request.label)}</b> · solicita ${esc(request.requester)} · vence ${esc(timestamp(request.expires))}</p><code>${esc(request.id)}</code>${request.kind === "reset" ? `<p class="hint">${request.matchesCurrent === false ? "Los datos cambiaron: solicita otra revisión." : `Datos de la vista previa: ${Object.entries(request.counts || {}).map(([key,count]) => `${esc(resetLabels[key] || key)}: ${esc(count)}`).join(" · ")}`}</p>` : ""}<p>${request.approver ? `Aprobada por ${esc(request.approver)}` : "Pendiente de aprobación"}</p>${request.requester !== store.state.session?.username && !request.approver && request.matchesCurrent !== false ? `<button class="btn" data-act="critical-approve" data-id="${esc(request.id)}">Revisado: aprobar solicitud</button>` : ""}</div>`).join("")}
    <h3>Centro de dispositivos y sesiones</h3><p class="hint">Cada fila es una sesión, no necesariamente un equipo físico distinto. Versiones y pendientes son reportados por el cliente. Sin reporte reciente significa desconocido, no sincronizado. Actualiza para revisar.</p>
    <div class="table-wrap"><table><thead><tr><th>Usuario / rol</th><th>Cliente</th><th>Versión de datos</th><th>Pendientes</th><th>Último reporte</th><th>Última actividad</th></tr></thead><tbody>${(data?.devices || []).map(d => {
      const recent = d.reported_at && data.observedAt - d.reported_at < 90;
      return `<tr><td>${esc(d.username)} · ${esc(d.role)}</td><td>${esc(d.client_version || "Cliente sin telemetría")}<small>${esc(d.ua || "")}</small></td><td>${esc(d.state_version ?? "Desconocida")}</td><td>${recent ? (d.pending ? "Sí (reportados)" : "No reportados") : "Desconocidos / reporte antiguo"}</td><td>${esc(timestamp(d.reported_at))}</td><td>${esc(timestamp(d.last_seen))}</td></tr>`;
    }).join("") || `<tr><td colspan="6">Pulsa Actualizar centro para consultar las sesiones.</td></tr>`}</tbody></table></div></section>`;
}

function settingsView() {
  const s = store.state.settings;
  const admin = allowed("SETTINGS_EDIT");
  const dis = admin ? "" : "disabled";
  return `
    ${healthCard()}
    ${licenseCard()}
    ${securityCard()}
    ${legalCard()}
    <form id="settingsForm" class="card form-grid mt14">
      <div class="span-2 card-h"><span class="k">Ajustes del negocio</span>${admin ? "" : `<span class="hint">Solo administrador o jefe pueden cambiarlos (salvo el tema).</span>`}</div>
      <label class="span-2">Nombre del negocio <input name="businessName" ${dis} value="${esc(s.businessName)}"></label>
      <label>CUP/USD por defecto <input name="defaultCupUsd" ${dis} type="number" step="any" value="${s.defaultCupUsd}"></label>
      <label>Tema<select name="theme">${["system", "light", "dark"].map((t) => `<option value="${t}" ${(s.theme || "system") === t ? "selected" : ""}>${esc(themeLabel(t))}</option>`).join("")}</select></label>
      <label class="span-2">Paleta <small>${esc(paletteLabel(paletaActual()))} · el icono de la barra cambia de paleta con un clic</small>
        <div class="row">${paletteOptions().map((o) => `<button type="button" class="chip${paletaActual() === o.value ? " on" : ""}" data-palette-set="${o.value}" aria-pressed="${paletaActual() === o.value}" title="${esc(o.hint)}">${o.icon} ${esc(o.label)}</button>`).join("")}</div></label>
      <label>Tamaño del texto<select id="textoSize">${textSizeOptions().map((o) => `<option value="${o.value}" ${(ui.textSize || readTextSize(safeStorage())) === o.value ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select></label>
      <label>Cobertura de reposición <small>días</small><input name="restockCover" ${dis} type="number" min="1" max="365" value="${diasDeCobertura()}"></label>
      <label>Reposición sin ventas recientes<select name="restockNoDemand" ${dis}><option value="true" ${store.state.settings.restockNoDemand !== false ? "selected" : ""}>Incluir agotados sin demanda</option><option value="false" ${store.state.settings.restockNoDemand === false ? "selected" : ""}>Solo productos con ventas recientes</option></select></label>
      <label>Plazo del proveedor <small>días que tarda en servir</small><input name="leadTimeDays" ${dis} type="number" min="0" max="180" value="${plazoPrevision()}"></label>
      <label>Margen objetivo <small>% sobre la venta</small><input name="margenObjetivo" ${dis} type="number" min="1" max="95" step="1" value="${objetivoDeMargen()}"></label>
      <label>Alertas stock bajo<select name="lowStockAlerts" ${dis}><option value="true" ${s.lowStockAlerts ? "selected" : ""}>Sí</option><option value="false" ${!s.lowStockAlerts ? "selected" : ""}>No</option></select></label>
      <label>Comisión<select name="comisionSoloGestor" ${dis}><option value="false" ${!s.comisionSoloGestor ? "selected" : ""}>En todas las ventas (como el Excel)</option><option value="true" ${s.comisionSoloGestor ? "selected" : ""}>Solo ventas GESTOR</option></select></label>
      <label>Meta diaria <small>USD</small><input name="goalDaily" ${dis} type="number" step="any" value="${s.goalDaily}"></label>
      <label>Meta semanal <small>USD</small><input name="goalWeekly" ${dis} type="number" step="any" value="${s.goalWeekly}"></label>
      <label>Cerrar sesión por inactividad <small>minutos</small><input name="sessionMinutes" ${dis} type="number" min="1" value="${s.sessionMinutes}"></label>
      <div class="span-2 row"><button class="btn">Guardar ajustes</button></div>
    </form>
    ${deferredInstall ? `<div class="card mt14">
      <div class="card-h"><span class="k">📲 Instalar aplicación</span><span class="tag entrada">Disponible</span></div>
      <p class="hint">Instala NovaGest en este dispositivo para abrirlo como app independiente: icono propio, pantalla completa y arranque más rápido. También funciona sin conexión.</p>
      <button class="btn" data-act="install-app">Instalar ahora</button>
    </div>` : ""}
    ${novedadesCard()}
    <div class="card mt14" id="surveyForm">
      <div class="card-h"><span class="k">💬 Tu opinión (voluntaria)</span><span class="hint">Se guarda solo en este equipo; nada se envía fuera</span></div>
      <label>¿Cómo valoras NovaGest?<select aria-label="Valoración de NovaGest"><option value="">— Sin responder —</option><option value="5">5 · Excelente</option><option value="4">4 · Buena</option><option value="3">3 · Regular</option><option value="2">2 · Mala</option><option value="1">1 · Muy mala</option></select></label>
      <label>¿Qué mejorarías?<textarea rows="2" maxlength="500" placeholder="Opcional"></textarea></label>
      <div class="row"><button type="button" class="btn small" data-act="survey-save">Guardar opinión</button>${(store.state.surveys || []).length ? `<button type="button" class="btn ghost small" data-act="survey-export">Exportar respuestas CSV (${store.state.surveys.length})</button>` : ""}</div>
    </div>
    <div class="card mt14">
      <div class="card-h"><span class="k">Acerca de</span><span class="tag mov">Web v${APP_VERSION}</span></div>
      <p><b>NovaGest</b> — Gestiona. Crece. Avanza.<br>
      <span class="hint">Sistema de gestión comercial para pequeños y medianos negocios: inventario multialmacén, punto de venta, caja diaria, clientes y fiados, e informes con análisis. Funciona sin conexión, se instala como aplicación y sincroniza con el servidor y la app Android.</span></p>
      <div class="hline"><span>🌐 Plataformas</span><b>Web · Android · Servidor</b></div>
      <div class="hline"><span>🔐 Seguridad</span><b>TLS Curva Elíptica ECC P-256 · Licencia firmada · RBAC</b></div>
      <div class="hline"><span>📊 Contabilidad</span><b>Dual NCIF Cuba + NIIF/IFRS · Sin dependencia de Excel</b></div>
      <div class="hline"><span>🔄 Sincronización</span><b>${store.sync === "ok" ? "En línea con el servidor" : "Diferida — se retoma al reconectar"}</b></div>
    </div>`;
}

/* ============================ CLIENTES Y FIADOS ============================ */
/* ==================== W-22 · Previsión de compra ==================== */
/** Días de cobertura que se quieren tener en el estante (Ajustes → reposición). */
function coberturaPrevision() {
  const n = Number(ui.forecastCobertura ?? store.state.settings.restockCover);
  return Number.isFinite(n) && n > 0 ? Math.min(365, Math.round(n)) : 14;
}
/** Días que tarda el proveedor: se guarda con la elección de la pantalla. */
function plazoPrevision() {
  const n = Number(ui.forecastPlazo ?? store.state.settings.leadTimeDays ?? 7);
  return Number.isFinite(n) && n >= 0 ? Math.min(180, Math.round(n)) : 7;
}

/** Filas de la previsión, con el almacén en uso como referencia. */
function filasPrevision({ incluirTodos = ui.forecastTodos } = {}) {
  const wid = store.activeWarehouseId();
  const multi = store.warehousesActive().length > 1;
  return previsionCompra(store.activeProducts(), store.activeMovements(), {
    hoy: lastDataDate() > todayISO() ? lastDataDate() : todayISO(),
    cobertura: coberturaPrevision(),
    plazo: plazoPrevision(),
    incluirTodos,
    // Con un solo almacén se usa la existencia total; con varios, la del almacén en uso.
    stockDe: (p) => (multi ? store.stockIn(p, wid) : Math.max(0, Number(p.stockActual) || 0)),
  });
}

/**
 * Pantalla de previsión de compra (W-22).
 *
 * Responde «¿qué compro y cuánto?» con la rotación de 30/60/90 días, lo que hay en el
 * almacén en uso, el plazo del proveedor y la cobertura deseada. Cada fila explica el
 * cálculo y se puede pasar a una **entrada** en un clic.
 */
function forecastView() {
  const filas = filasPrevision();
  const todas = filasPrevision({ incluirTodos: true });
  const resumen = resumenPrevision(filas);
  const wid = store.activeWarehouseId();
  const puedeEntrar = allowed("MOVEMENT_CREATE");
  const puedeExportar = allowed("REPORTS_VIEW");
  const opcionesCob = [7, 14, 21, 30, 45, 60];
  if (!opcionesCob.includes(coberturaPrevision())) opcionesCob.push(coberturaPrevision());
  const urgenciaDe = (u) => URGENCIAS_PREVISION[u] || URGENCIAS_PREVISION.normal;
  const tendenciaDe = (t) => TENDENCIAS_PREVISION[t] || TENDENCIAS_PREVISION["sin-datos"];
  return `
    <div class="kpis">
      ${kpi("Productos por pedir", String(resumen.productos), `${resumen.urgentes} urgente(s)`, resumen.urgentes ? "red" : "green")}
      ${kpi("Unidades a comprar", qty(resumen.unidades), `cobertura ${coberturaPrevision()} días + plazo ${plazoPrevision()}`, "gold")}
      ${kpi("Costo estimado", usd(resumen.costo), "a precio de costo", "blue")}
      ${kpi("Venta subiendo", String(resumen.suben), `${resumen.sinVentas} sin ventas en 90 días`, "teal")}
    </div>
    <div class="card mt14">
      <div class="card-h"><span class="k">🧮 ¿Qué compro y cuánto?</span>
        <span class="hint">Almacén: ${esc(store.warehouseName(wid))}</span></div>
      <p class="hint">Cada sugerencia cubre <b>lo que tarda el proveedor</b> más la <b>cobertura</b> que quiera tener,
        y nunca baja del <b>mínimo</b> del producto. La rotación se pondera con las ventas de los últimos
        30, 60 y 90 días (pesa más lo reciente), y los productos nuevos se miden desde su primera venta.</p>
      <div class="row mt8 forecast-controls">
        <label class="sel-label">Cobertura<select id="fcCobertura" class="sel">${opcionesCob.map((d) => `<option value="${d}" ${d === coberturaPrevision() ? "selected" : ""}>${d} días</option>`).join("")}</select></label>
        <label class="sel-label">Plazo del proveedor <input id="fcPlazo" class="sel" type="number" min="0" max="180" step="1" value="${plazoPrevision()}"> días</label>
        <label class="chk"><input type="checkbox" id="fcTodos" ${ui.forecastTodos ? "checked" : ""}> Ver también los que no hace falta pedir</label>
        <span class="spacer"></span>
        ${puedeExportar ? `<button class="btn ghost small" data-act="fc-copy">📋 Copiar pedido</button>
        <button class="btn ghost small" data-act="fc-csv">⬇ CSV</button>` : ""}
        <button class="btn ghost small" data-act="print">🖨 PDF</button>
      </div>
    </div>
    <div class="card table-wrap flush mt14"><table>
      <thead><tr>
        <th>Producto</th><th class="r">Hay</th><th class="r">Mín.</th>
        <th class="r" data-tip="Unidades vendidas en los últimos 30 / 60 / 90 días">Vendidos 30 · 60 · 90</th>
        <th class="r">Por día</th><th>Tendencia</th><th class="r">Alcanza</th>
        <th class="r" data-tip="Lo que hay que tener para cubrir el plazo del proveedor más la cobertura, más el mínimo">Punto de pedido</th>
        <th class="r">Pedir</th><th class="r">Costo</th><th>Estado</th>${puedeEntrar ? "<th></th>" : ""}
      </tr></thead>
      <tbody>${filas.map((f) => {
        const u = urgenciaDe(f.urgencia);
        const t = tendenciaDe(f.tendencia);
        const alcanza = Number.isFinite(f.diasRestantes) ? `${f.diasRestantes} d` : "sin ventas";
        return `<tr>
          <td><strong>${esc(f.nombre)}</strong><div class="hint">${esc(f.categoria)}</div></td>
          <td class="mono r">${qty(f.stock)}</td>
          <td class="mono r">${qty(f.minimo)}</td>
          <td class="mono r">${qty(f.vendidos[30])} · ${qty(f.vendidos[60])} · ${qty(f.vendidos[90])}</td>
          <td class="mono r" data-tip="${esc(motivoPrevision(f))}">${f.ritmo}</td>
          <td><span class="tag ${t.tono}">${t.etiqueta}</span></td>
          <td class="mono r">${alcanza}</td>
          <td class="mono r">${qty(f.puntoPedido)}</td>
          <td class="mono r"><b>${qty(f.sugerido)}</b></td>
          <td class="mono r">${f.costo ? usd(f.costo) : "—"}</td>
          <td><span class="tag ${u.tono}">${u.etiqueta}</span></td>
          ${puedeEntrar ? `<td class="nowrap">${f.sugerido ? `<button class="btn small" data-fc-order="${esc(f.id)}">Entrada</button>` : ""}</td>` : ""}
        </tr>`;
      }).join("") || `<tr><td colspan="${puedeEntrar ? 12 : 11}" class="empty">Con esta cobertura y este plazo no hay nada que pedir.
        Baje la cobertura, suba el plazo o revise las ventas del período.</td></tr>`}</tbody>
    </table></div>
    <div class="hline dashboard-total"><span>${esc(resumen.texto)}</span><b class="mono">${qty(resumen.unidades)} uds · ${usd(resumen.costo)}</b></div>
    <p class="hint mt8">Se revisaron ${todas.length} producto(s) activos. «Alcanza» son los días que dura la existencia al ritmo
      actual; «Punto de pedido» es la existencia a la que hay que volver para no quedarse sin mercancía.</p>`;
}

/* ==================== W-23 · Costos y márgenes ==================== */

/** Objetivo de margen en uso: lo elegido en la pantalla o lo guardado en Ajustes. */
function objetivoDeMargen() {
  return objetivoMargen(ui.margenObjetivo ?? store.state.settings.margenObjetivo);
}

/** Filas de la tabla, con el número de cambios de costo de cada producto. */
function filasDeMargen({ soloBajos = ui.margenSoloBajos } = {}) {
  return filasMargen(store.activeProducts(), {
    objetivo: objetivoDeMargen(),
    q: ui.q,
    soloBajos,
    historialDe: (id) => historialProducto(store.state.priceHistory, id).length,
  });
}

/**
 * Pantalla de costos y márgenes (W-23).
 *
 * Cada producto con costo y precio muestra su **ganancia por unidad** y su **margen sobre la
 * venta**; los que están por debajo del objetivo se marcan en rojo y se dice **a qué precio**
 * habría que venderlos para llegar. Con un clic se abre su **historial de costo y precio** y
 * la evolución del margen.
 */
function marginsView() {
  const filas = filasDeMargen();
  const todas = filasDeMargen({ soloBajos: false });
  const res = resumenMargen(todas);
  const objetivo = objetivoDeMargen();
  const puedeExportar = allowed("REPORTS_VIEW");
  const aviso = avisoMargen(todas, objetivo);
  return `
    <div class="kpis">
      ${kpi("Margen medio", fmtPct(res.promedio), `objetivo ${fmtPct(objetivo)} · ${res.conMargen} producto(s) con costo`, res.promedio != null && res.promedio >= objetivo ? "green" : "gold")}
      ${kpi("Bajo el objetivo", String(res.bajos), res.bajos ? "revisar precio o costo" : "todo en orden", res.bajos ? "red" : "green")}
      ${kpi("Sin costo cargado", String(res.sinCosto), "no se puede calcular su margen", res.sinCosto ? "gold" : "green")}
      ${kpi("Peor margen", res.peor ? fmtPct(res.peor.margenPct) : "—", res.peor ? esc(res.peor.nombre) : "sin datos", "blue")}
    </div>
    ${aviso ? `<div class="card mt14" id="marginWarn">
      <div class="card-h"><span class="k">⚠ ${esc(aviso)}</span><span class="tag salida">Revisar</span></div>
      <p class="hint">Suba el precio a la columna «Para el objetivo» o negocie mejor el costo. Los productos sin costo cargado no entran en esta cuenta.</p></div>` : ""}
    <div class="card mt14">
      <div class="card-h"><span class="k">📊 ¿Cuánto gano con cada producto?</span>
        <span class="hint">${esc(todas.length)} producto(s) activos</span></div>
      <p class="hint">El <b>margen</b> se mide sobre el precio de venta: (precio − costo) ÷ precio. El
        <b>markup</b> se mide sobre el costo y siempre sale más alto (un 50 % de markup son 33 % de margen).
        «Para el objetivo» es el precio que, con el costo actual, deja justo el margen que pida; se redondea
        hacia arriba al centavo para no quedarse corto.</p>
      <div class="row mt8 forecast-controls">
        <label class="sel-label">Objetivo de margen <input id="mgObjetivo" class="sel" type="number" min="1" max="95" step="1" value="${objetivo}"> %</label>
        <label class="chk"><input type="checkbox" id="mgSoloBajos" ${ui.margenSoloBajos ? "checked" : ""}> Ver solo los que están bajo el objetivo</label>
        <span class="spacer"></span>
        ${puedeExportar ? `<button class="btn ghost small" data-act="mg-copy">📋 Copiar resumen</button>
        <button class="btn ghost small" data-act="mg-csv">⬇ CSV</button>` : ""}
        <button class="btn ghost small" data-act="print">🖨 PDF</button>
      </div>
    </div>
    <div class="card table-wrap flush mt14"><table>
      <thead><tr>
        <th>Producto</th><th class="r">Costo</th><th class="r">Precio</th>
        <th class="r" data-tip="Lo que queda por cada unidad vendida">Ganancia</th>
        <th class="r" data-tip="Ganancia sobre el precio de venta">Margen</th>
        <th class="r" data-tip="Ganancia sobre el costo: siempre mayor que el margen">Markup</th>
        <th class="r" data-tip="Precio de venta que deja el margen objetivo con el costo actual">Para el objetivo</th>
        <th>Estado</th><th class="r" data-tip="Cambios de costo, precio o comisión registrados">Cambios</th>
      </tr></thead>
      <tbody>${filas.map((f) => {
        const est = ESTADOS_MARGEN[f.estado] || ESTADOS_MARGEN["sin-precio"];
        return `<tr>
          <td><strong>${esc(f.nombre)}</strong><div class="hint">${esc(f.categoria)}</div></td>
          <td class="mono r">${f.costo ? usd(f.costo) : "—"}</td>
          <td class="mono r">${f.precio ? usd(f.precio) : "—"}</td>
          <td class="mono r">${f.margenUsd == null ? "—" : usd(f.margenUsd)}</td>
          <td class="mono r"><b>${fmtPct(f.margenPct)}</b></td>
          <td class="mono r">${f.markupPct == null ? "—" : fmtPct(f.markupPct)}</td>
          <td class="mono r">${f.subirPrecio ? `<b>${usd(f.precioObjetivo)}</b><div class="hint">+${usd(f.subirPrecio)}</div>` : f.precioObjetivo ? usd(f.precioObjetivo) : "—"}</td>
          <td><span class="tag ${est.tono}">${est.etiqueta}</span></td>
          <td class="mono r">${f.historial ? `<button class="btn ghost small" data-mg-hist="${esc(f.id)}">${f.historial}</button>` : "—"}</td>
        </tr>`;
      }).join("") || `<tr><td colspan="9" class="empty">${ui.margenSoloBajos
        ? "Ningún producto está por debajo del objetivo: todo en orden."
        : ui.q ? "Ningún producto coincide con la búsqueda." : "Todavía no hay productos en el inventario."}</td></tr>`}</tbody>
    </table></div>
    <div class="hline dashboard-total"><span>${esc(res.texto)}</span><b class="mono">${fmtPct(res.promedio)}</b></div>
    <p class="hint mt8">Los productos <b>sin costo cargado</b> aparecen como «Sin costo» y no entran en el margen medio:
      sin costo no hay margen que calcular. Complete el costo en Inventario → Editar para verlos aquí.</p>`;
}

/** Margen actual de un producto, para el modal. */
function margenActualDe(p) {
  return filasMargen([p], { objetivo: objetivoDeMargen() })[0] || {};
}

/** Modal con el historial de costo, precio y comisión de un producto (W-23). */
function marginHistoryModal(id) {
  const p = store.state.products.find((x) => String(x.id) === String(id));
  if (!p) return;
  const cambios = historialProducto(store.state.priceHistory, id);
  const evo = evolucionCostos(store.state.priceHistory, p);
  const actual = margenActualDe(p);
  const filasCambios = cambios.map((h) => `<tr>
      <td class="hint">${formatDate(h.date)}</td>
      <td>${esc(h.campoEtiqueta)}</td>
      <td class="mono r">${h.campo === "comisionCup" ? `${qty(h.antes)} CUP` : usd(h.antes)}</td>
      <td class="mono r">${h.campo === "comisionCup" ? `${qty(h.ahora)} CUP` : usd(h.ahora)}</td>
      <td class="mono r">${h.variacionPct == null ? "—" : `${h.variacion > 0 ? "▲" : h.variacion < 0 ? "▼" : "="} ${fmtPct(Math.abs(h.variacionPct))}`}</td>
      <td class="hint">${esc(h.quien || "—")}</td>
    </tr>`).join("");
  const filasEvo = evo.map((e) => `<tr>
      <td class="hint">${e.date ? formatDate(e.date) : "—"}</td>
      <td class="mono r">${e.costo ? usd(e.costo) : "—"}</td>
      <td class="mono r">${e.precio ? usd(e.precio) : "—"}</td>
      <td class="mono r"><b>${fmtPct(e.margenPct)}</b></td>
    </tr>`).join("");
  modal(`Historial de ${esc(p.name)}`, `
    <div class="kpis">
      ${kpi("Costo actual", actual.costo ? usd(actual.costo) : "—", `${cambios.filter((c) => c.campo === "precioCostoUsd").length} cambio(s) de costo`, "blue")}
      ${kpi("Precio actual", actual.precio ? usd(actual.precio) : "—", `${cambios.filter((c) => c.campo === "precioVentaUsd").length} cambio(s) de precio`, "gold")}
      ${kpi("Margen de hoy", fmtPct(actual.margenPct), `objetivo ${fmtPct(objetivoDeMargen())}`, actual.estado === "bajo" ? "red" : "green")}
      ${kpi("Para el objetivo", actual.precioObjetivo ? usd(actual.precioObjetivo) : "—", actual.subirPrecio ? `subir ${usd(actual.subirPrecio)}` : "ya cumple", "teal")}
    </div>
    <div class="card-h mt14"><span class="k">Cambios registrados</span><span class="hint">${cambios.length}</span></div>
    <div class="table-wrap"><table>
      <thead><tr><th>Fecha</th><th>Qué cambió</th><th class="r">Antes</th><th class="r">Después</th><th class="r">Variación</th><th>Quién</th></tr></thead>
      <tbody>${filasCambios || `<tr><td colspan="6" class="empty">Sin cambios registrados: el costo y el precio no se han tocado desde que existe el producto.</td></tr>`}</tbody>
    </table></div>
    <div class="card-h mt14"><span class="k">Cómo se movió el margen</span></div>
    <div class="table-wrap"><table>
      <thead><tr><th>Fecha</th><th class="r">Costo</th><th class="r">Precio</th><th class="r">Margen</th></tr></thead>
      <tbody>${filasEvo}</tbody>
    </table></div>
    <p class="hint mt8">El historial se llena solo: cada cambio de costo, precio o comisión que se guarda en
      Inventario (o que entra con una importación) queda aquí.</p>
    <div class="row mt14">${botonCerrar()}</div>`,
    "marginHistForm");
  render();
}

/** Tarjeta del Panel: los productos que quedan por debajo del margen objetivo (W-23). */
function marginCardMarkup(filas = filasDeMargen({ soloBajos: false })) {
  const res = resumenMargen(filas);
  if (!res.bajos) return "";
  const objetivo = objetivoDeMargen();
  const peores = filas.filter((f) => f.estado === "bajo").slice(0, 5);
  return `<section class="card mt16" id="marginCard" aria-labelledby="marginTitle">
      <div class="card-h"><span class="k" id="marginTitle">📊 Margen por debajo del ${esc(fmtPct(objetivo))}</span>
        <span class="row"><span class="hint">${esc(res.texto)}</span><button class="btn ghost small" data-nav="margins">Ver todos</button></span></div>
      <p class="hint">Con el costo cargado de cada producto. «Para el objetivo» es el precio de venta que deja el
        margen que se pide en <a href="#margins" data-nav="margins">Costos y márgenes</a>.</p>
      <div class="table-wrap"><table>
        <thead><tr><th>Producto</th><th class="r">Costo</th><th class="r">Precio</th><th class="r">Margen</th><th class="r">Para el objetivo</th><th class="r">Subir</th></tr></thead>
        <tbody>${peores.map((f) => `<tr>
          <td>${esc(f.nombre)}</td><td class="mono r">${usd(f.costo)}</td><td class="mono r">${usd(f.precio)}</td>
          <td class="mono r"><b>${fmtPct(f.margenPct)}</b></td>
          <td class="mono r">${usd(f.precioObjetivo)}</td><td class="mono r">+${usd(f.subirPrecio)}</td></tr>`).join("")}</tbody>
      </table></div>
    </section>`;
}

function bulkCustomerRowMarkup() {
  return `<tr><td><input name="name" placeholder="Nombre completo"></td><td><input name="phone" placeholder="Teléfono"></td><td><input name="email" type="email" placeholder="Correo"></td><td><input name="address" placeholder="Dirección"></td><td><input name="creditLimitUsd" type="number" min="0" step="any" value="0"></td><td><input name="notes" placeholder="Notas"></td></tr>`;
}

function parseDelimitedRows(text) {
  text = String(text || "").replace(/^\uFEFF/, "");
  const separators = [[",", 0], [";", 0], ["\t", 0]];
  let inFirstLineQuote = false;
  for (let i = 0; i < text.length && text[i] !== "\n" && text[i] !== "\r"; i++) {
    if (text[i] === '"' && text[i + 1] === '"' && inFirstLineQuote) { i++; continue; }
    if (text[i] === '"') inFirstLineQuote = !inFirstLineQuote;
    else if (!inFirstLineQuote) { const sep = separators.find((x) => x[0] === text[i]); if (sep) sep[1]++; }
  }
  const delimiter = separators.sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && quoted && text[i + 1] === '"') { cell += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === delimiter && !quoted) { row.push(cell.trim()); cell = ""; }
    else if ((ch === "\n" || ch === "\r") && !quoted) { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}

function parseCustomerCsv(text) { return parseCustomerRows(parseDelimitedRows(text)); }

function parseCustomerRows(rows) {
  if (!rows.length) return [];
  const header = rows[0].map((x) => normName(x));
  const hasHeader = header.some((x) => ["CLIENTE", "NOMBRE", "TELEFONO", "CORREO", "DIRECCION", "LIMITE USD", "LIMITE"].includes(x));
  const data = hasHeader ? rows.slice(1) : rows;
  const ix = (names, fallback) => { const found = header.findIndex((x) => names.includes(x)); return hasHeader && found >= 0 ? found : fallback; };
  return data.map((r) => ({ name: r[ix(["CLIENTE", "NOMBRE", "NOMBRE COMPLETO", "EMPRESA"], 0)] || "", phone: r[ix(["TELEFONO", "WHATSAPP"], 1)] || "", email: r[ix(["CORREO", "EMAIL"], 2)] || "", address: r[ix(["DIRECCION"], 3)] || "", creditLimitUsd: String(r[ix(["LIMITE USD", "LIMITE", "LIMITE DE CREDITO"], 4)] || "0").replace(",", "."), notes: r[ix(["NOTAS", "OBSERVACIONES"], 5)] || "" }));
}

function excelDateToISO(value) {
  if (typeof value === "number" && Number.isFinite(value)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000).toISOString().slice(0, 10);
  const text = String(value || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : text;
}

function parseCreditRows(rows) {
  if (!rows.length) return [];
  const header = rows[0].map((x) => normName(x));
  const hasHeader = header.some((x) => ["CLIENTE", "FECHA", "IMPORTE USD", "IMPORTE", "TOTAL USD"].includes(x));
  const data = hasHeader ? rows.slice(1) : rows;
  const ix = (names, fallback) => { const found = header.findIndex((x) => names.includes(x)); return hasHeader && found >= 0 ? found : fallback; };
  return data.map((r) => ({ customerName: String(r[ix(["CLIENTE", "NOMBRE CLIENTE"], 0)] || "").trim(), date: excelDateToISO(r[ix(["FECHA"], 1)]), dueDate: excelDateToISO(r[ix(["VENCE", "FECHA VENCIMIENTO", "VENCIMIENTO"], 2)]), totalUsd: String(r[ix(["IMPORTE USD", "IMPORTE", "TOTAL USD", "TOTAL"], 3)] ?? "").replace(",", "."), concept: String(r[ix(["CONCEPTO", "DESCRIPCION", "DESCRIPCION"], 4)] || ""), notes: String(r[ix(["NOTAS", "OBSERVACIONES"], 5)] || "") }));
}

function bulkCreditRowMarkup(selectedId = "") {
  const customers = store.activeCustomers();
  return `<tr><td><select name="customerId"><option value="">— Selecciona —</option>${customers.map((c) => `<option value="${esc(c.id)}" ${c.id === selectedId ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></td><td><input name="date" type="date" value="${todayISO()}" max="${todayISO()}"></td><td><input name="dueDate" type="date"></td><td><input name="totalUsd" type="number" min="0.01" step="any"></td><td><input name="concept" placeholder="Concepto"></td><td><input name="notes" placeholder="Notas"></td></tr>`;
}

function bulkCreditModal() {
  const customers = store.activeCustomers();
  if (!customers.length) { toast("Primero crea un cliente.", "err"); return; }
  ui.bulkCreditRows = Math.max(5, ui.bulkCreditRows || 5);
  const rows = Array.from({ length: ui.bulkCreditRows }, () => bulkCreditRowMarkup()).join("");
  modal("Alta múltiple de fiados manuales", `
    <p class="hint">Máximo 200 fiados por lote. Se validan todas las filas, fechas y límites de crédito antes de guardar; si una falla, no se registra ninguna. No descuenta inventario.</p>
    <div class="table-wrap"><table><thead><tr><th>Cliente *</th><th>Fecha *</th><th>Vence</th><th>Importe USD *</th><th>Concepto</th><th>Notas</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="row mt10"><button type="button" class="btn ghost small" data-act="bulk-credit-add-row">＋ Añadir fila</button><button type="button" class="btn ghost small" data-act="bulk-credit-template">⬇ Plantilla CSV</button><label class="btn ghost small" for="bulkCreditFile">Importar CSV o Excel</label><input id="bulkCreditFile" type="file" accept=".csv,.tsv,.txt,.xlsx,.xls" hidden></div>
    <p class="hint">Archivo: columnas Cliente, Fecha (AAAA-MM-DD), Vence (opcional), Importe USD, Concepto y Notas. Excel toma la primera hoja. Las filas cargadas se pueden revisar antes de guardar.</p>
    <div class="row mt14"><button class="btn">Guardar fiados</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "bulkCreditForm");
}

function bulkCustomerModal() {
  ui.bulkCustomerRows = Math.max(5, ui.bulkCustomerRows || 5);
  const rows = Array.from({ length: ui.bulkCustomerRows }, bulkCustomerRowMarkup).join("");
  modal("Alta múltiple de clientes", `
    <p class="hint">Completa una o varias filas (máximo 200). El lote se valida completo: si hay nombres vacíos, repetidos o ya registrados, no se guardará ninguno.</p>
    <div class="table-wrap"><table><thead><tr><th>Cliente *</th><th>Teléfono</th><th>Correo</th><th>Dirección</th><th>Límite USD</th><th>Notas</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="row mt10"><button type="button" class="btn ghost small" data-act="bulk-add-row">＋ Añadir fila</button><button type="button" class="btn ghost small" data-act="bulk-csv-template">⬇ Plantilla CSV</button><label class="btn ghost small" for="bulkCsvFile">Importar CSV o Excel</label><input id="bulkCsvFile" type="file" accept=".csv,.tsv,.txt,.xlsx,.xls" hidden></div>
    <p class="hint">CSV o Excel (.xlsx/.xls): columnas Cliente, Teléfono, Correo, Dirección, Límite USD y Notas. Se lee la primera hoja; revisa las filas antes de guardar.</p>
    <div class="row mt14"><button class="btn">Guardar clientes válidos</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "bulkCustomerForm");
}

function suppliersView() {
  const editable = allowed("WAREHOUSE_EDIT");
  const suppliers = store.activeSuppliers().filter((s) => !ui.q || has(s.name, ui.q) || has(s.phone, ui.q) || has(s.contact, ui.q));
  const receipts = (store.state.supplierReceipts || []).filter((r) => !ui.q || has(r.supplierName, ui.q) || has(r.productName, ui.q) || has(r.reference, ui.q)).slice(0, 100);
  const total = receipts.reduce((a, r) => a + (Number(r.totalUsd) || 0), 0);
  return `<div class="kpis">${kpi("Proveedores activos", suppliers.length, "Contactos comerciales", "blue")}${kpi("Recepciones", receipts.length, "Últimos 100 registros", "teal")}${kpi("Valor registrado", usd(total), "Costo declarado en USD", "gold")}</div>
    <div class="card"><div class="card-h"><span class="k">Directorio de proveedores</span><div class="row">${editable ? `<button class="btn ghost" data-act="new-supplier">＋ Proveedor</button><button class="btn" data-act="new-receipt">📦 Recibir mercancía</button>` : ""}</div></div>
    <div class="table-wrap"><table><thead><tr><th>Proveedor</th><th>Contacto</th><th>Teléfono / correo</th><th>Dirección</th>${editable ? "<th></th>" : ""}</tr></thead><tbody>${suppliers.map((s) => `<tr><td><b>${esc(s.name)}</b>${s.notes ? `<div class="hint">${esc(s.notes)}</div>` : ""}</td><td>${esc(s.contact || "—")}</td><td>${esc(s.phone || "—")}<div class="hint">${esc(s.email || "")}</div></td><td>${esc(s.address || "—")}</td>${editable ? `<td class="nowrap"><button class="icon-btn" data-edit-supplier="${s.id}" title="Editar">✎</button><button class="icon-btn danger" data-archive-supplier="${s.id}" title="Archivar">🗑</button></td>` : ""}</tr>`).join("") || `<tr><td colspan="5" class="empty">Todavía no hay proveedores. Registra un proveedor y luego recibe mercancía en un almacén.</td></tr>`}</tbody></table></div></div>
    <div class="card"><div class="card-h"><span class="k">Recepciones abastecidas</span><span class="hint">Cada recepción registra entrada de stock y movimiento auditable</span></div><div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Proveedor / documento</th><th>Producto</th><th>Almacén</th><th class="r">Cantidad</th><th class="r">Costo USD</th><th>Usuario</th></tr></thead><tbody>${receipts.map((r) => `<tr><td>${formatDate(r.date)}</td><td><b>${esc(r.supplierName)}</b><div class="hint">${esc(r.reference || "Sin referencia")}</div></td><td>${esc(r.productName)}</td><td>${esc(r.warehouseName)}</td><td class="mono r">${qty(r.quantity)}</td><td class="mono r">${usd(r.totalUsd)}</td><td>${esc(r.createdBy || "")}</td></tr>`).join("") || `<tr><td colspan="7" class="empty">No hay recepciones registradas.</td></tr>`}</tbody></table></div></div>`;
}

function supplierModal(s = null) {
  const x = s || {};
  modal(s ? "Editar proveedor" : "Nuevo proveedor", `<div class="form-grid"><label class="span-2">Nombre o razón social *<input name="name" required value="${esc(x.name || "")}"></label><label>Persona de contacto<input name="contact" value="${esc(x.contact || "")}"></label><label>Teléfono<input name="phone" value="${esc(x.phone || "")}"></label><label>Correo<input name="email" type="email" value="${esc(x.email || "")}"></label><label class="span-2">Dirección<input name="address" value="${esc(x.address || "")}"></label><label class="span-2">Notas<input name="notes" value="${esc(x.notes || "")}"></label></div><div class="row mt14"><button class="btn">Guardar proveedor</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "supplierForm", `data-id="${x.id || ""}"`);
}

function supplierReceiptModal() {
  const suppliers = store.activeSuppliers(), products = store.activeProducts(), warehouses = store.warehousesActive();
  if (!suppliers.length || !products.length || !warehouses.length) { toast("Registra al menos un proveedor, un producto y un almacén activo.", "err"); return; }
  modal("Recibir mercancía de proveedor", `<div class="form-grid"><label class="span-2">Proveedor<select name="supplierId" required>${suppliers.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("")}</select></label><label class="span-2">Producto<select name="productId" required>${products.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select></label><label>Almacén<select name="warehouseId">${warehouses.map((w) => `<option value="${w.id}" ${w.id === store.activeWarehouseId() ? "selected" : ""}>${esc(w.name)}</option>`).join("")}</select></label><label>Fecha<input name="date" type="date" value="${todayISO()}" max="${todayISO()}" required></label><label>Cantidad recibida<input name="quantity" type="number" step="any" min="0.0001" required></label><label>Costo unitario<input name="unitCostUsd" type="number" step="any" min="0" value="0"></label><label>Factura / referencia<input name="reference" maxlength="100"></label><label class="span-2">Notas<input name="notes" maxlength="500"></label></div><p class="hint">Al confirmar, se registra un movimiento de ENTRADA en el almacén elegido, además del proveedor, documento y costo declarados. Esta pantalla no registra pagos al proveedor.</p><div class="row mt14"><button class="btn">Registrar recepción</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "supplierReceiptForm");
}

function contractsView() {
  const d = ui.contractDraft || {};
  const customerOptions = store.activeCustomers().map((c) => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join("");
  return `<div class="banner warning"><b>Plantilla orientativa, no asesoría ni validación jurídica.</b> Antes de usarla, adapte y revise con un profesional cubano según el tipo de operación, actor económico, moneda, licencia y reglas específicas. Imprimir no equivale a firma electrónica certificada.</div>
    <details class="card no-print"><summary><b>Base normativa consultada · corte 6 dic 2026</b></summary><p>El Decreto 167/2026 (arts. 4, 7 y 24) aporta principios de protección e información al consumidor en comercio interior. La Ley 59/1987 (Código Civil) es la base civil general, pero su PDF oficial disponible está actualizado a 2022 y el DL 130/2026 ordenó publicar texto concordado. El DL 304/2012 y Decreto 310/2012 tratan contratación económica y tipos contractuales; no se aplican automáticamente a toda relación minorista de consumo. La Ley 149/2022 rige protección de datos personales. La Ley 141/2021 aborda procesos y competencia judicial.</p><ul><li><a href="https://www.gacetaoficial.gob.cu/sites/default/files/goc-2026-o69_0.pdf" target="_blank" rel="noopener">Decreto 167/2026 · Gaceta Oficial</a></li><li><a href="https://www.gacetaoficial.gob.cu/sites/default/files/goc-2026-o74.pdf" target="_blank" rel="noopener">Decreto-Ley 130/2026 · modificación parcial del Código Civil</a></li><li><a href="https://www.gacetaoficial.gob.cu/sites/default/files/codigo_civil_actualizado_0.pdf" target="_blank" rel="noopener">Código Civil · edición oficial actualizada a 2022 (no concordada con DL 130/2026)</a></li><li><a href="https://www.gacetaoficial.gob.cu/es/decreto-ley-304-de-2012-de-consejo-de-estado" target="_blank" rel="noopener">Decreto-Ley 304/2012</a> · <a href="https://www.gacetaoficial.gob.cu/es/decreto-310-de-2012-de-consejo-de-ministros" target="_blank" rel="noopener">Decreto 310/2012</a></li><li><a href="https://www.gacetaoficial.gob.cu/es/ley-149-de-2022-de-asamblea-nacional-del-poder-popular" target="_blank" rel="noopener">Ley 149/2022 · Datos personales</a> · <a href="https://www.gacetaoficial.gob.cu/sites/default/files/goc-2021-o138_0.pdf" target="_blank" rel="noopener">Ley 141/2021 · Código de Procesos</a></li></ul><p>La investigación tiene límites y advierte normas sectoriales y posibles desarrollos posteriores: consulta <b>docs/CONTRATOS_CUBA.md</b> y solicita revisión jurídica antes de usar.</p></details>
    <form id="contractForm" class="card no-print"><div class="card-h"><span class="k">Preparar contrato de venta o servicio a consumidor</span><button class="btn gold" type="submit">🖨 Vista previa e imprimir</button></div><div class="form-grid"><label>Vendedor / negocio *<input name="seller" required value="${esc(d.seller || store.state.settings.businessName || "")}"></label><label>Identificación y domicilio del vendedor<input name="sellerId" value="${esc(d.sellerId || "")}"></label><label>Cliente / consumidor *<input name="buyer" list="contractCustomers" required value="${esc(d.buyer || "")}"><datalist id="contractCustomers">${customerOptions}</datalist></label><label>Identificación y domicilio del cliente<input name="buyerId" value="${esc(d.buyerId || "")}"></label><label class="span-2">Bien o servicio contratado *<input name="object" required value="${esc(d.object || "")}"></label><label>Precio total y moneda *<input name="price" required value="${esc(d.price || "")}" placeholder="Monto y moneda acordada"></label><label>Pago, fecha y lugar de entrega<input name="payment" value="${esc(d.payment || "")}"></label><label>Plazo / fecha de entrega o prestación<input name="delivery" value="${esc(d.delivery || "")}"></label><label>Garantía o condiciones técnicas (si aplica)<input name="warranty" value="${esc(d.warranty || "No aplica / describir alcance y plazo")}"></label><label class="span-2">Condiciones particulares acordadas<textarea name="special" rows="3">${esc(d.special || "")}</textarea></label><label class="span-2">Lugar y fecha de firma<input name="placeDate" value="${esc(d.placeDate || "")}"></label></div><p class="hint">Recoja solo datos necesarios. Informe al cliente de la finalidad y custodia de datos personales. No incluya cláusulas de renuncia general a derechos irrenunciables.</p></form>
    <article class="contract-print card"><h1>ACUERDO DE COMPRAVENTA / PRESTACIÓN DE SERVICIOS</h1><p>Plantilla editable de referencia · NovaGest</p><p>En ${esc(d.placeDate || "____________________________")}, comparecen <b>${esc(d.seller || "____________________________")}</b>, identificación/domicilio: ${esc(d.sellerId || "____________________________")}, en lo adelante el comercializador, y <b>${esc(d.buyer || "____________________________")}</b>, identificación/domicilio: ${esc(d.buyerId || "____________________________")}, en lo adelante el consumidor, quienes acuerdan:</p><ol><li><b>Objeto y alcance.</b> El comercializador vende/realiza: <b>${esc(d.object || "____________________________")}</b>. Alcance, cantidad, características y exclusiones: ${esc(d.special || "según descripción y condiciones acordadas por escrito")}.</li><li><b>Precio y pago.</b> Precio total: <b>${esc(d.price || "____________________________")}</b>. Forma, calendario y comprobantes: ${esc(d.payment || "____________________________")}. Todo cambio de precio o alcance requiere aceptación expresa de ambas partes.</li><li><b>Entrega o prestación.</b> Fecha/plazo y lugar: ${esc(d.delivery || "____________________________")}. Se dejará constancia de la entrega o conformidad, sin que ello limite derechos que reconozca la legislación.</li><li><b>Calidad, seguridad y reclamaciones.</b> El comercializador informa las características esenciales, condiciones de uso y restricciones conocidas, y atiende reclamaciones por los canales y conforme a las garantías y remedios que resulten aplicables. Garantía/condición pactada, si procede: ${esc(d.warranty || "____________________________")}.</li><li><b>Incumplimiento y solución.</b> Las partes comunicarán de buena fe cualquier incidencia y procurarán solución directa; quedan a salvo las vías administrativas y judiciales competentes y los derechos que no puedan renunciarse.</li><li><b>Datos personales.</b> Los datos se tratarán solo para gestionar esta relación, con acceso limitado y conforme a la legislación vigente; el titular puede ejercer los derechos reconocidos por la normativa aplicable. No se usarán para fines incompatibles sin base legal.</li><li><b>Fuerza mayor y cambios.</b> La parte afectada informará oportunamente y acreditará las circunstancias; se acordarán medidas razonables, sin excluir responsabilidades o derechos imperativos.</li><li><b>Integridad y ejemplares.</b> El acuerdo y sus anexos contienen lo pactado; cualquier modificación se documentará y aceptará por las partes. Se emiten dos ejemplares de igual tenor.</li></ol><p>Firmas:</p><div class="contract-signatures"><div>____________________________<br>${esc(d.seller || "Comercializador")}</div><div>____________________________<br>${esc(d.buyer || "Consumidor")}</div></div><p class="hint">Modelo general sujeto a revisión jurídica y a reglas especiales del producto, servicio y actor económico. No sustituye factura, garantía oficial, licencia, consentimiento o formalidades legalmente exigidas.</p></article>`;
}

function customersView() {
  const canEdit = allowed("CUSTOMER_EDIT");
  const customers = (ui.customerShowArchived ? (store.state.customers || []).filter((c) => !!c.deletedAt) : store.activeCustomers()).filter((c) => !ui.q || has(c.name, ui.q) || has(c.phone || "", ui.q));
  const limitsTotal = store.activeCustomers().reduce((sum, c) => sum + Math.max(0, Number(c.creditLimitUsd) || 0), 0);
  const credits = store.activeCredits().filter((c) => !ui.q || has(c.customerName, ui.q) || has(c.concept || "", ui.q))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  const total = store.totalReceivable();
  const overdue = credits.filter((c) => creditStatus(c) === "VENCIDO");
  const overdueTotal = overdue.reduce((a, c) => a + creditPending(c), 0);
  const withDebt = store.activeCustomers().filter((c) => store.customerBalance(c.id) > 0).length;
  const tab = ui.custTab || "clientes";
  return `
    <div class="kpis">
      ${kpi("Por cobrar (total)", usd(total), `${credits.filter((c) => creditPending(c) > 0).length} fiados abiertos`, total ? "gold" : "green")}
      ${kpi("Clientes con deuda", String(withDebt), `de ${store.activeCustomers().length} clientes`, "blue")}
      ${kpi("Vencidos", String(overdue.length), overdue.length ? `${usd(overdueTotal)} vencidos` : "ninguno vencido", overdue.length ? "red" : "green")}
      ${kpi("Fiados registrados", String(credits.length), "contado aparte, en Venta rápida", "teal")}
    </div>
    <div class="chips mv14">
      <button class="chip ${tab === "clientes" ? "on" : ""}" data-cust-tab="clientes">🤝 Clientes</button>
      <button class="chip ${tab === "fiados" ? "on" : ""}" data-cust-tab="fiados">🧾 Fiados y abonos</button>
    </div>
    ${tab === "fiados" ? `
      <div class="card table-wrap flush"><table><thead><tr><th>Fecha</th><th>Cliente</th><th>Concepto</th><th class="r">Total</th><th class="r">Abonado</th><th class="r">Pendiente</th><th>Estado</th><th>Vence</th>${canEdit ? "<th></th>" : ""}</tr></thead>
      <tbody>${credits.map((c) => { const st = creditStatus(c); const pend = creditPending(c); return `<tr>
        <td class="hint">${formatDate(c.date)}</td><td><strong>${esc(c.customerName)}</strong><div class="hint">${esc(c.origin === "POS" ? "Venta rápida" : "Manual")}</div></td>
        <td>${esc(c.concept || "")}${c.payments?.length ? `<div class="hint">${c.payments.map((pay) => `${formatDate(pay.date)} · ${usd(pay.amountUsd)}${pay.method ? ` · ${esc(pay.method)}` : ""}`).join(" · ")}</div>` : ""}</td>
        <td class="mono r">${usd(c.totalUsd)}</td><td class="mono r">${usd(c.paidUsd)}</td><td class="mono r"><b>${usd(pend)}</b></td>
        <td><span class="tag ${st === "PAGADO" ? "entrada" : st === "VENCIDO" ? "salida" : "gestor"}">${st}</span></td>
        <td class="hint">${c.dueDate ? formatDate(c.dueDate) : "—"}</td>
        ${canEdit ? `<td class="nowrap">${pend > 0 ? `<button class="btn small" data-pay-credit="${c.id}">Abonar</button>` : ""} ${!(c.payments || []).length ? `<button class="icon-btn danger" data-del-credit="${c.id}" title="Eliminar fiado sin abonos">🗑</button>` : ""}</td>` : ""}
      </tr>`; }).join("") || `<tr><td colspan="9" class="empty">Aún no hay fiados. Crea uno con «Nuevo fiado» o vende a fiado desde Venta rápida.</td></tr>`}</tbody></table></div>
      ${canEdit ? `<div class="row mt12"><button class="btn" data-act="new-credit">＋ Nuevo fiado manual</button><button class="btn ghost" data-act="bulk-credits">＋ Alta múltiple</button><button class="btn ghost" data-act="export-credits">⬇ CSV de fiados</button><button class="btn ghost" data-act="export-xlsx" data-xlsx="credits">⬇ Excel de fiados</button></div>` : ""}
    ` : `
      <div class="toolbar"><div></div><div class="row">${canEdit ? `<button class="btn" data-act="new-customer">＋ Nuevo cliente</button><button class="btn ghost" data-act="bulk-customers">＋ Alta múltiple</button><button class="btn ghost" data-act="new-credit">＋ Nuevo fiado</button>` : ""}<button class="btn ghost" data-act="export-customers">⬇ CSV clientes</button><button class="btn ghost" data-act="export-xlsx" data-xlsx="customers">⬇ Excel clientes</button></div></div>
      <div class="card table-wrap flush"><table><thead><tr><th>Id</th><th>Cliente</th><th>Contacto</th><th class="r">Límite<div class="hint">Total USD: ${usd(limitsTotal)}</div></th><th class="r">Debe</th><th>Estado</th>${canEdit ? "<th></th>" : ""}</tr></thead>
      <tbody>${customers.map((c) => { const bal = store.customerBalance(c.id); const over = c.creditLimitUsd && bal > c.creditLimitUsd; return `<tr>
        <td class="mono hint" title="${esc(c.id)}">${esc(c.id.slice(-8).toUpperCase())}</td><td><strong>${esc(c.name)}</strong>${c.notes ? `<div class="hint">${esc(c.notes)}</div>` : ""}${c.address ? `<div class="hint">${esc(c.address)}</div>` : ""}</td>
        <td class="hint">${esc(c.phone || "")}${c.email ? `<div>${esc(c.email)}</div>` : ""}</td>
        <td class="mono r">${c.creditLimitUsd ? usd(c.creditLimitUsd) : "—"}</td>
        <td class="mono r"><b>${usd(bal)}</b></td>
        <td>${bal <= 0 ? `<span class="tag entrada">Al día</span>` : over ? `<span class="tag salida">Sobre el límite</span>` : `<span class="tag gestor">Con deuda</span>`}</td>
        ${canEdit ? `<td class="nowrap">${c.deletedAt ? `<button class="btn small" data-restore-customer="${c.id}">Restaurar</button>` : `<button class="icon-btn" data-edit-customer="${c.id}" title="Editar cliente">✎</button><button class="btn ghost small" data-credit-for="${c.id}">Fiar</button><button class="icon-btn danger" data-del-customer="${c.id}" title="Archivar (conserva deudas e historial)">🗑</button>`}</td>` : ""}
      </tr>`; }).join("") || `<tr><td colspan="7" class="empty">${ui.customerShowArchived ? "No hay clientes archivados." : "Aún no hay clientes. Crea el primero para vender a fiado."}</td></tr>`}</tbody></table></div>
      <div class="row mt10">${canEdit ? `<button class="btn ghost small" data-act="toggle-customer-archived">${ui.customerShowArchived ? "Ver clientes activos" : "Ver archivados"}</button>` : ""}</div>
      <p class="hint mt10">El fiado de Venta rápida descuenta stock igual que el contado y crea aquí la deuda. Los abonos quedan con fecha, importe, forma de pago y quién los cobró. El total por cobrar también se ve en Venta rápida.</p>
    `}`;
}

function customerModal(c = null) {
  const x = c || { name: "", phone: "", email: "", address: "", notes: "", creditLimitUsd: 0 };
  modal(c ? "Editar cliente" : "Nuevo cliente", `
    <div class="form-grid">
      <label class="span-2">Nombre o empresa <input name="name" value="${esc(x.name)}" required></label>
      <label>Teléfono / WhatsApp <input name="phone" value="${esc(x.phone || "")}"></label>
      <label>Correo <input name="email" type="email" value="${esc(x.email || "")}"></label>
      <label class="span-2">Dirección <input name="address" value="${esc(x.address || "")}"></label>
      <label>Límite de crédito <small>USD · 0 = sin límite</small><input name="creditLimitUsd" type="number" step="any" min="0" value="${x.creditLimitUsd || 0}"></label>
      <label>Notas <input name="notes" value="${esc(x.notes || "")}"></label>
    </div>
    <div class="row mt14"><button class="btn">Guardar</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "customerForm", `data-id="${c?.id || ""}"`);
}

function creditModal(customerId = "") {
  const customers = store.activeCustomers();
  if (!customers.length) { toast("Primero crea un cliente.", "err"); customerModal(null); return; }
  modal("Nuevo fiado manual", `
    <div class="form-grid">
      <label class="span-2">Cliente<select name="customerId">${customers.map((c) => `<option value="${c.id}" ${c.id === customerId ? "selected" : ""}>${esc(c.name)} · debe ${usd(store.customerBalance(c.id))}</option>`).join("")}</select></label>
      <label>Fecha<input name="date" type="date" value="${todayISO()}" max="${todayISO()}" required></label>
      <label>Vence<input name="dueDate" type="date" value=""></label>
      <label>Importe <small>USD</small><input name="totalUsd" type="number" step="any" min="0" required></label>
      <label>Concepto<input name="concept" placeholder="Ej. Venta anotada, préstamo…"></label>
      <label class="span-2">Notas<input name="notes" value=""></label>
    </div>
    <p class="hint">Fiado manual: no mueve inventario. Para fiar productos, usa Venta rápida → Cobro: Fiado.</p>
    <div class="row mt14"><button class="btn">Registrar fiado</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "creditForm");
}

function creditPaymentModal(credit) {
  const pend = creditPending(credit);
  modal(`Abonar · ${esc(credit.customerName)}`, `
    <p class="hint">Pendiente: <b>${usd(pend)}</b> de ${usd(credit.totalUsd)} · ${esc(credit.concept || "")}</p>
    <div class="form-grid">
      <label>Fecha<input name="date" type="date" value="${todayISO()}" max="${todayISO()}" required></label>
      <label>Importe <small>USD</small><input name="amountUsd" type="number" step="any" min="0" max="${pend}" value="${pend}" required></label>
      <label>Forma de pago<select name="method"><option>EFECTIVO</option><option>TRANSFERENCIA</option><option>ZELLE</option><option>TARJETA</option><option>OTRO</option></select></label>
      <label>Nota<input name="notes" value=""></label>
    </div>
    <div class="row mt14"><button class="btn">Registrar abono</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "creditPayForm", `data-id="${credit.id}"`);
}

/* ============================ PUNTO DE VENTA ============================ */
ui.cart = [];
ui.posCat = "TODAS";
ui.posCenter = "TIENDA";
ui.posPayment = "CONTADO";
ui.posCustomer = "";
ui.posDue = "";
function posView() {
  const all = store.activeProducts();
  const wid = store.activeWarehouseId();
  const wname = store.warehouseName(wid);
  const list = all.filter((p) => store.stockIn(p, wid) > 0 && (ui.posCat === "TODAS" || p.category === ui.posCat) && (!ui.q || has(p.name, ui.q)));
  const cats = [...new Set(all.filter((p) => store.stockIn(p, wid) > 0).map((p) => p.category))].sort();
  const total = ui.cart.reduce((a, it) => a + it.qty * it.price, 0);
  const uds = ui.cart.reduce((a, it) => a + it.qty, 0);
  const customers = allowed("CUSTOMER_VIEW") ? store.activeCustomers() : [];
  const isFiado = ui.posPayment === "FIADO";
  const pendingTotal = store.totalReceivable();
  return `
    <div class="pos">
      <div class="pos-left">
        <div class="card mb12">
          <div class="card-h"><span class="k">📷 Escáner de códigos de barras</span><span class="tag mov">Cámara · lector USB · teclado</span></div>
          <div class="row">
            <input id="barcodeInput" placeholder="Escanea o escribe el código y pulsa Enter…" autocomplete="off" class="flex1" aria-label="Código de barras">
            <button type="button" class="btn" data-act="scan-camera">📷 Escanear con cámara</button>
            <button type="button" class="btn ghost" data-act="scan-stop" hidden id="scanStopBtn">Detener</button>
          </div>
          <video id="barcodeVideo" playsinline muted hidden class="scan-media"></video>
          <p class="hint" id="scanHint">Con lector USB/Bluetooth solo escanea: el producto entra solo al carrito. Si el código no existe, podrás crearlo con ese código ya escrito.</p>
        </div>
        <div class="chips mb12">
          <button class="chip ${ui.posCat === "TODAS" ? "on" : ""}" data-poscat="TODAS">Todas</button>
          ${cats.map((c) => `<button class="chip ${ui.posCat === c ? "on" : ""}" data-poscat="${esc(c)}">${categoryIcon(c, 16)} ${esc(c)}</button>`).join("")}
        </div>
        <div class="pos-grid">
          ${list.map((p) => {
            const inCart = ui.cart.find((x) => x.productId === p.id)?.qty || 0;
            const sw = store.stockIn(p, wid);
            return `<button class="pcard ${inCart ? "in" : ""}" data-add-cart="${p.id}" data-tip="Clic para añadir 1 al carrito · ${qty(sw)} en ${esc(wname)}${p.barcode ? ` · Código ${esc(p.barcode)}` : ""}">
              ${inCart ? `<span class="badge">${inCart}</span>` : ""}
              ${thumb(p, null)}
              <div class="pname">${hl(p.name)}</div>
              <div class="pfoot"><b>${usd(p.precioVentaUsd)}</b><span class="stock ${sw <= p.minStock ? "low" : "ok"}">${qty(sw)}</span></div>
            </button>`;
          }).join("") || `<div class="card empty">No hay productos con stock que coincidan.</div>`}
        </div>
      </div>
      <aside class="cart card">
        <div class="card-h"><span class="k">🛒 Carrito</span>${ui.cart.length ? `<button class="btn ghost small" data-act="cart-clear">Vaciar</button>` : ""}</div>
        <div class="cart-lines">
          ${ui.cart.map((it, i) => { const p = store.state.products.find((x) => x.id === it.productId); return `
            <div class="cl">
              <div class="cl-n">${esc(p?.name)}${p?.barcode ? `<div class="hint mono">${esc(p.barcode)}</div>` : ""}</div>
              <div class="cl-c">
                <button class="icon-btn" data-cart-dec="${i}" aria-label="Quitar una unidad de ${esc(p?.name || "")}">−</button><b>${qty(it.qty)}</b><button class="icon-btn" data-cart-inc="${i}" aria-label="Añadir una unidad de ${esc(p?.name || "")}">+</button>
                <input class="cell" type="number" step="any" data-cart-price="${i}" value="${it.price}" data-tip="Precio unitario USD (puedes rebajarlo)">
                <b class="mono">${usd(it.qty * it.price)}</b>
              </div>
            </div>`; }).join("") || `<div class="cart-empty">Escanea un código o toca un producto para empezar ✨</div>`}
        </div>
        <div class="form-grid">
          <label>Fecha<input type="date" id="posDate" value="${ui.posDate || todayISO()}" max="${todayISO()}"></label>
          <label>Tipo<select id="posCenter">${["TIENDA", "GESTOR"].map((c) => `<option ${ui.posCenter === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
          <label class="span-2">Almacén<select id="posWh" data-tip="La venta descuenta del almacén elegido">${warehouseOptions(wid, { withUnits: true })}</select></label>
          <label class="span-2">Domicilio <small>CUP</small><input type="number" id="posDom" step="any" value="${ui.posDom || 0}"></label>
          <label>Cobro<select id="posPayment"><option value="CONTADO" ${!isFiado ? "selected" : ""}>Contado</option><option value="FIADO" ${isFiado ? "selected" : ""} ${customers.length ? "" : "disabled"}>Fiado (por cobrar)</option></select></label>
          <label>Vence <small>(fiado)</small><input type="date" id="posDue" value="${ui.posDue || ""}" ${isFiado ? "" : "disabled"}></label>
          ${isFiado ? `<label class="span-2">Cliente del fiado<select id="posCustomer">${customers.map((c) => `<option value="${c.id}" ${ui.posCustomer === c.id ? "selected" : ""}>${esc(c.name)} · debe ${usd(store.customerBalance(c.id))}${c.creditLimitUsd ? ` / límite ${usd(c.creditLimitUsd)}` : ""}</option>`).join("")}</select></label>` : ""}
        </div>
        ${pendingTotal ? `<p class="hint">🤝 Por cobrar hoy (todos los clientes): <b>${usd(pendingTotal)}</b> · <button type="button" class="btn ghost small" data-nav="customers">Ver clientes y fiados</button></p>` : ""}
        <div class="cart-total"><span>${qty(uds)} uds</span><b>${usd(total)}</b></div>
        <div class="hint ta-r">≈ ${cup(total * store.rateOn("USD", ui.posDate || todayISO()))}</div>
        <button class="btn full big" data-act="checkout" ${ui.cart.length ? "" : "disabled"}>${isFiado ? "✔ Fiar" : "✔ Cobrar"} ${usd(total)}</button>
        ${(ui.lastSaleIds || []).length ? `<div class="row mt10"><button class="btn ghost small" type="button" data-ticket-last="58" data-tip="Imprime el ticket de la última venta en papel de 58 mm">🧾 Ticket 58 mm</button><button class="btn ghost small" type="button" data-ticket-last="80" data-tip="Imprime el ticket de la última venta en papel de 80 mm">🧾 80 mm</button></div>` : ""}
      </aside>
    </div>`;
}

/* ================= Escáner de códigos de barras (Web) ================= */
let barcodeStream = null;
let barcodeTimer = null;

function stopBarcodeScanner() {
  if (barcodeTimer) { clearInterval(barcodeTimer); barcodeTimer = null; }
  if (barcodeStream) { barcodeStream.getTracks().forEach((t) => t.stop()); barcodeStream = null; }
  const v = $("#barcodeVideo"); if (v) { v.hidden = true; v.srcObject = null; }
  const b = $("#scanStopBtn"); if (b) b.hidden = true;
}

function handleScannedCode(rawCode, { goPos = true } = {}) {
  const code = normalizeBarcode(rawCode);
  if (!code) return;
  const found = store.findByBarcode(code);
  if (found) {
    if (store.stockIn(found, store.activeWarehouseId()) <= 0 && ui.route === "pos") {
      toast(`«${found.name}» no tiene existencia en «${store.warehouseName(store.activeWarehouseId())}».`, "err");
    } else if (ui.route === "pos") {
      addToCart(found.id);
      toast(`📷 ${found.name} añadido · ${code}`, "ok");
      return;
    } else {
      ui.q = found.name; navTo("inventory"); toast(`📷 ${found.name} · ${code}`, "ok"); return;
    }
    if (ui.route !== "pos") { ui.q = found.name; navTo("inventory"); }
    return;
  }
  // Código nuevo: ofrece crear el producto con el código ya puesto.
  toast(`Código ${code} no está en el inventario.`, "err");
  if (allowed("INVENTORY_EDIT")) {
    productModal(null, code);
    render();
  }
}

async function startBarcodeScanner() {
  const video = $("#barcodeVideo");
  const hint = $("#scanHint");
  if (!("BarcodeDetector" in window)) {
    if (hint) hint.textContent = "Este navegador no trae detector de códigos (BarcodeDetector). Usa Chrome/Edge en Android o conecta un lector USB/Bluetooth y escanea en el cuadro de arriba.";
    toast("Cámara no soportada aquí: usa el lector USB o escribe el código.", "err");
    $("#barcodeInput")?.focus();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) { toast("Este dispositivo no permite abrir la cámara.", "err"); return; }
  try {
    stopBarcodeScanner();
    barcodeStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    if (!video) return;
    video.srcObject = barcodeStream;
    video.hidden = false;
    await video.play();
    const stopBtn = $("#scanStopBtn"); if (stopBtn) stopBtn.hidden = false;
    const detector = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"] });
    if (hint) hint.textContent = "Apunta la cámara al código de barras…";
    let last = "", lastAt = 0;
    barcodeTimer = setInterval(async () => {
      try {
        const codes = await detector.detect(video);
        const value = codes?.[0]?.rawValue;
        if (!value) return;
        const now = Date.now();
        if (value === last && now - lastAt < 2500) return;
        last = value; lastAt = now;
        handleScannedCode(value);
      } catch {}
    }, 350);
  } catch (e) {
    toast("No se pudo abrir la cámara. Revisa el permiso de cámara.", "err");
  }
}

function addToCart(id) {
  const p = store.state.products.find((x) => x.id === id);
  const it = ui.cart.find((x) => x.productId === id);
  const cur = it?.qty || 0;
  const have = store.stockIn(p, store.activeWarehouseId());
  if (cur + 1 > have) return toast(`Solo hay ${qty(have)} en «${store.warehouseName(store.activeWarehouseId())}».`, "err");
  if (it) it.qty++; else ui.cart.push({ productId: id, qty: 1, price: p.precioVentaUsd });
  render();
}

/* ============================ ANÁLISIS Y METAS ============================ */
function dailySeries() {
  const movs = store.activeMovements();
  const dates = [...new Set(store.state.cuadres.map((c) => c.date).concat(movs.map((m) => m.date)))].sort();
  return dates.map((d) => {
    const c = store.state.cuadres.find((x) => x.date === d);
    return { d, v: cuadreCalc(c || { cupUsd: 1 }, movs.filter((m) => m.date === d)).venta };
  });
}
function lineChart(series, goal) {
  if (!series.length) return "<p class='hint'>Sin datos</p>";
  const W = 720, H = 220, P = 30;
  const max = Math.max(goal || 0, ...series.map((s) => s.v), 1) * 1.1;
  const x = (i) => P + (i * (W - 2 * P)) / Math.max(1, series.length - 1);
  const y = (v) => H - P - (v / max) * (H - 2 * P);
  const pts = series.map((s, i) => `${x(i)},${y(s.v)}`).join(" ");
  // Equivalente textual (WCAG 1.1.1/1.4.1): resumen para lector de pantalla + tabla de datos
  const vmax = series.reduce((a, b) => (b.v > a.v ? b : a), series[0]);
  const vavg = series.reduce((a, b) => a + b.v, 0) / series.length;
  const resumen = `Gráfica de ventas diarias: ${series.length} días, máximo ${usd(vmax.v)} el ${formatDate(vmax.d)}, media ${usd(vavg)}, último día ${usd(series[series.length - 1].v)}${goal ? `, meta diaria ${usd(goal)}` : ""}.`;
  const tablaDatos = `<details class="chart-data"><summary>Ver datos de la gráfica en tabla</summary><div class="table-wrap"><table><thead><tr><th scope="col">Fecha</th><th scope="col">Ventas</th>${goal ? '<th scope="col">Meta</th>' : ""}</tr></thead><tbody>${series.map((s) => `<tr><td>${formatDate(s.d)}</td><td class="mono">${usd(s.v)}</td>${goal ? `<td class="mono">${usd(goal)}</td>` : ""}</tr>`).join("")}</tbody></table></div></details>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="line-chart" role="img" aria-label="${esc(resumen)}"><title>${esc(resumen)}</title>
    <defs><linearGradient id="lg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#22d3ee" stop-opacity=".42"/><stop offset="1" stop-color="#22d3ee" stop-opacity="0"/></linearGradient></defs>
    ${[0.25, 0.5, 0.75, 1].map((k) => `<line x1="${P}" x2="${W - P}" y1="${y(max * k / 1.1)}" y2="${y(max * k / 1.1)}" class="grid"/>`).join("")}
    ${goal ? `<line x1="${P}" x2="${W - P}" y1="${y(goal)}" y2="${y(goal)}" class="goal"/><text x="${W - P}" y="${y(goal) - 6}" text-anchor="end" class="goal-t">Meta ${usd(goal)}</text>` : ""}
    <polygon points="${x(0)},${H - P} ${pts} ${x(series.length - 1)},${H - P}" fill="url(#lg)"/>
    <polyline points="${pts}" class="ln"/>
    ${series.map((s, i) => `<circle cx="${x(i)}" cy="${y(s.v)}" r="4" class="dot ${goal && s.v >= goal ? "hit" : ""}"><title>${formatDate(s.d)}: ${usd(s.v)}</title></circle>`).join("")}
    ${series.map((s, i) => (i % Math.ceil(series.length / 10) === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="ax">${s.d.slice(8)}/${s.d.slice(5, 7)}</text>` : "")).join("")}
  </svg>${tablaDatos}`;
}
/* ---------- Mapa de calor de ventas (últimas 8 semanas) ---------- */
function heatmapMarkup(grid) {
  if (!grid || grid.isEmpty) {
    return `<p class="hint">Aún no hay ventas registradas en las últimas ${grid?.weeks || 8} semanas. El mapa se llena en cuanto registres la primera venta.</p>`;
  }
  const CELL = 30, GAP = 4, LEFT = 76, TOP = 22;
  const W = LEFT + grid.weeks * (CELL + GAP) + 8;
  const H = TOP + 7 * (CELL + GAP) + 4;
  const resumen = heatmapSummary(grid, usd);
  const celdas = grid.rows.map((row, r) => row.cells.map((cell, i) => {
    if (cell.future) return "";
    const level = heatLevel(cell.value, grid.max);
    const x = LEFT + i * (CELL + GAP), y = TOP + r * (CELL + GAP);
    const tip = `${formatDate(cell.date)}: ${usd(cell.value)}${cell.sales ? ` · ${cell.sales} venta(s)` : ""}`;
    return `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="6" class="heat-cell heat-l${level}"><title>${esc(tip)}</title></rect>`;
  }).join("")).join("");
  const dias = grid.rows.map((row, r) =>
    `<text x="${LEFT - 8}" y="${TOP + r * (CELL + GAP) + CELL / 2 + 4}" text-anchor="end" class="heat-day">${esc(row.label.slice(0, 3))}</text>`).join("");
  const semanas = (grid.rows[0]?.cells || []).map((cell, i) =>
    `<text x="${LEFT + i * (CELL + GAP) + CELL / 2}" y="${TOP - 6}" text-anchor="middle" class="heat-week">${cell.date.slice(8)}/${cell.date.slice(5, 7)}</text>`).join("");
  const filas = grid.rows.flatMap((row) => row.cells).filter((cell) => !cell.future && cell.value > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((cell) => `<tr><td>${formatDate(cell.date)}</td><td>${weekday(cell.date)}</td><td class="mono r">${usd(cell.value)}</td><td class="mono r">${qty(cell.units)}</td><td class="mono r">${cell.sales}</td></tr>`).join("");
  const leyenda = [0, 1, 2, 3, 4].map((l) => `<i class="heat-l${l}" aria-hidden="true"></i>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="heat-chart" role="img" aria-label="${esc(resumen)}"><title>${esc(resumen)}</title>${semanas}${dias}${celdas}</svg>
    <div class="heat-legend"><span>Menos</span>${leyenda}<span>Más</span><span class="hint">máximo ${usd(grid.max)} · total ${usd(grid.total)}</span></div>
    <details class="chart-data"><summary>Ver datos del mapa en tabla</summary><div class="table-wrap"><table><thead><tr><th scope="col">Fecha</th><th scope="col">Día</th><th scope="col" class="r">Ventas</th><th scope="col" class="r">Unidades</th><th scope="col" class="r">Líneas</th></tr></thead><tbody>${filas || '<tr><td colspan="5">Sin ventas en el período.</td></tr>'}</tbody></table></div></details>`;
}

/* ---------- Ventas y utilidad por categoría ---------- */
function categoryChartMarkup(rows) {
  if (!rows.length) return `<p class="hint">Sin ventas registradas todavía.</p>`;
  const top = rows.slice(0, 7);
  const resto = rows.slice(7);
  const datos = resto.length
    ? [...top, {
      category: `Otras (${resto.length})`,
      revenue: round2(resto.reduce((a, r) => a + r.revenue, 0)),
      cost: round2(resto.reduce((a, r) => a + r.cost, 0)),
      profit: round2(resto.reduce((a, r) => a + r.profit, 0)),
      units: round2(resto.reduce((a, r) => a + r.units, 0)),
      share: round2(resto.reduce((a, r) => a + r.share, 0)),
      margin: resto.reduce((a, r) => a + r.revenue, 0) > 0
        ? round2((resto.reduce((a, r) => a + r.profit, 0) / resto.reduce((a, r) => a + r.revenue, 0)) * 100) : 0,
    }]
    : top;
  const W = 720, ROW = 36, LEFT = 132, RIGHT = 96, TOP = 26, BOTTOM = 24;
  const H = TOP + datos.length * ROW + BOTTOM;
  const plot = W - LEFT - RIGHT;
  const max = Math.max(...datos.map((d) => d.revenue), 1);
  const ticks = niceTicks(max, 3);
  const tope = ticks[ticks.length - 1] || 1;
  const x = (v) => LEFT + Math.max(0, Math.min(1, v / tope)) * plot;
  const total = datos.reduce((a, d) => a + d.revenue, 0);
  const resumen = `Ventas por categoría: ${datos.length} categorías, ${usd(total)} en total; ` +
    `la mayor es ${datos[0].category} con ${usd(datos[0].revenue)} (${datos[0].share} % del total).`;
  const rejilla = ticks.map((t) => `<line x1="${x(t)}" x2="${x(t)}" y1="${TOP - 6}" y2="${H - BOTTOM + 2}" class="grid"/>` +
    `<text x="${x(t)}" y="${H - 6}" text-anchor="middle" class="ax">${compactNumber(t)}</text>`).join("");
  const barras = datos.map((d, i) => {
    const y = TOP + i * ROW;
    const tip = `${d.category}: venta ${usd(d.revenue)} · utilidad ${usd(d.profit)} · margen ${d.margin} % · ${d.share} % del total`;
    return `<g><title>${esc(tip)}</title>
      <text x="${LEFT - 10}" y="${y + 15}" text-anchor="end" class="cat-label">${esc(d.category.length > 16 ? `${d.category.slice(0, 15)}…` : d.category)}</text>
      <rect x="${LEFT}" y="${y + 4}" width="${Math.max(1, x(d.revenue) - LEFT)}" height="7" rx="3" class="cat-rev"/>
      <rect x="${LEFT}" y="${y + 13}" width="${Math.max(1, x(d.profit) - LEFT)}" height="7" rx="3" class="cat-profit"/>
      <text x="${W - 6}" y="${y + 15}" text-anchor="end" class="cat-value">${usd(d.revenue)} · ${d.margin}%</text></g>`;
  }).join("");
  const tabla = datos.map((d) => `<tr><td>${esc(d.category)}</td><td class="mono r">${usd(d.revenue)}</td><td class="mono r">${usd(d.cost)}</td><td class="mono r">${usd(d.profit)}</td><td class="mono r">${d.margin} %</td><td class="mono r">${d.share} %</td></tr>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="cat-chart" role="img" aria-label="${esc(resumen)}"><title>${esc(resumen)}</title><defs><linearGradient id="catRevGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#574be0"/><stop offset="1" stop-color="#22d3ee"/></linearGradient><linearGradient id="catProfitGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#059669"/><stop offset="1" stop-color="#2fe6a8"/></linearGradient></defs>${rejilla}${barras}</svg>
    <div class="cat-legend"><span><i class="cat-rev"></i>Venta</span><span><i class="cat-profit"></i>Utilidad</span><span class="hint">margen sobre la venta, según los costos registrados</span></div>
    <details class="chart-data"><summary>Ver datos por categoría en tabla</summary><div class="table-wrap"><table><thead><tr><th scope="col">Categoría</th><th scope="col" class="r">Venta</th><th scope="col" class="r">Costo</th><th scope="col" class="r">Utilidad</th><th scope="col" class="r">Margen</th><th scope="col" class="r">% del total</th></tr></thead><tbody>${tabla}</tbody></table></div></details>`;
}

function goalBar(label, v, goal) {
  const p = goal ? Math.min(100, (v / goal) * 100) : 0;
  return `<div class="goal-bar" data-tip="${usd(v)} de ${usd(goal)}"><div class="row jc-b"><b>${label}</b><span class="mono">${usd(v)} / ${usd(goal)}</span></div>
    <div class="gb"><i data-w="${p}" class="${p >= 100 ? "done" : ""}"></i></div><div class="hint">${p >= 100 ? "🏆 ¡Meta cumplida!" : `Faltan ${usd(goal - v)} (${round2(p)}%)`}</div></div>`;
}
/** Rentabilidad segmentada del mes: distribuye los gastos registrados según participación de ventas.
 * Es una estimación gerencial, no una imputación contable por producto/centro. */
function resumenPuntoEquilibrioSegmentado(movimientos, productos, gastos, porSegmento) {
  const catalogo = new Map(productos.map((p) => [p.id, p]));
  const grupos = new Map();
  movimientos.filter((m) => m.type === "VENTA").forEach((m) => {
    const p = catalogo.get(m.productId);
    const nombre = porSegmento === "producto" ? (p?.name || m.productName || "Producto")
      : porSegmento === "categoria" ? (p?.category || "General") : (m.warehouseName || store.warehouseName(store.warehouseOf(m)) || "Almacén");
    const row = grupos.get(nombre) || { nombre, ventas: 0, costo: 0, unidades: 0 };
    row.ventas += Number(m.importeUsd) || 0;
    row.costo += Number(m.costoUsd) || (Number(m.unitCostUsd) || 0) * (Number(m.quantity) || 0);
    row.unidades += Number(m.quantity) || 0;
    grupos.set(nombre, row);
  });
  const total = [...grupos.values()].reduce((sum, r) => sum + r.ventas, 0);
  return [...grupos.values()].map((r) => {
    const margen = r.ventas > 0 ? (r.ventas - r.costo) / r.ventas : 0;
    const gastoAsignado = total > 0 ? gastos * r.ventas / total : 0;
    return { ...r, utilidadBruta: r.ventas - r.costo, margenPct: margen * 100,
      gastoAsignado, equilibrio: margen > 0 ? gastoAsignado / margen : null };
  }).sort((a,b) => b.ventas-a.ventas);
}

function analyticsView() {
  const s = store.state.settings;
  const series = dailySeries();
  const last = series[series.length - 1] || { v: 0, d: todayISO() };
  const movimientos = store.activeMovements();
  const grid = heatmapGrid(movimientos, { weeks: 8, endDate: last.d || todayISO() });
  const categorias = categoryBreakdown(movimientos, store.state.products);
  // Se guarda para poder exportarlo a Excel desde el botón de la tarjeta (W-07).
  ui.lastAnalytics = {
    categorias,
    totales: {
      revenue: categorias.reduce((a, c) => a + (Number(c.revenue) || 0), 0),
      units: categorias.reduce((a, c) => a + (Number(c.units) || 0), 0),
    },
  };
  const wk = weeklyData(last.d);
  const mesActual = monthlyReport(store.state, monthKey(last.d));
  const ventasMes = movimientos.filter((m) => m.type === "VENTA" && m.date?.slice(0, 7) === monthKey(last.d));
  const segmentosBE = {
    producto: resumenPuntoEquilibrioSegmentado(ventasMes, store.state.products, mesActual.gastosUsd, "producto").slice(0, 12),
    categoria: resumenPuntoEquilibrioSegmentado(ventasMes, store.state.products, mesActual.gastosUsd, "categoria"),
    almacen: resumenPuntoEquilibrioSegmentado(ventasMes, store.state.products, mesActual.gastosUsd, "almacen"),
  };
  const prevWk = weeklyData(addDays(wk.w.from, -7));
  const diffPct = prevWk.ventas ? round2(((wk.ventas - prevWk.ventas) / prevWk.ventas) * 100) : null;
  const best = series.reduce((a, b) => (b.v > a.v ? b : a), { v: 0 });
  const avg = series.length ? series.reduce((a, b) => a + b.v, 0) / series.length : 0;
  const ventas = store.activeMovements().filter((m) => m.type === "VENTA");
  const byCat = {};
  ventas.forEach((m) => { const p = store.state.products.find((x) => x.id === m.productId); const c = p?.category || "General"; byCat[c] = byCat[c] || { v: 0, c: 0 }; byCat[c].v += m.importeUsd; byCat[c].c += m.costoUsd || 0; });
  const sold = new Set(ventas.map((m) => m.productId));
  const quietos = store.activeProducts().filter((p) => p.stockActual > 0 && !sold.has(p.id)).sort((a, b) => b.stockActual * b.precioVentaUsd - a.stockActual * a.precioVentaUsd).slice(0, 10);
  return `
    ${printReportHeader("Análisis y metas", `${formatDate(series[0]?.d || last.d)} — ${formatDate(last.d)}`)}
    <div class="analytics-sheet">
    <div class="row no-print analytics-tools">
      <button class="btn ghost small" data-act="print" data-tip="Imprime los tres gráficos y los indicadores en una hoja A4">🖨 Hoja imprimible</button>
    </div>
    <div class="kpis">
      ${kpi("Esta semana", usd(wk.ventas), diffPct == null ? "sin semana previa" : `${diffPct >= 0 ? "▲" : "▼"} ${Math.abs(diffPct)}% vs semana anterior`, diffPct == null || diffPct >= 0 ? "green" : "red")}
      ${kpi("Mejor día", usd(best.v), best.d ? `${weekday(best.d)} ${formatDate(best.d)}` : "—", "gold")}
      ${kpi("Promedio diario", usd(avg), `${series.length} días con datos`, "blue")}
      ${kpi("Utilidad neta del mes", usd(mesActual.utilidadNetaUsd), `Después de ${usd(mesActual.gastosUsd)} en gastos registrados`, mesActual.utilidadNetaUsd >= 0 ? "teal" : "red")}
      ${kpi("Utilidad neta semana", usd(wk.neta), "según informe semanal", wk.neta >= 0 ? "teal" : "red")}
    </div>
    <div class="grid-2 mt16">
      <div class="card"><div class="card-h"><span class="k">🎯 Metas</span>${allowed("REPORTS_FINANCIAL") ? `<button class="btn ghost small" data-nav="settings">Editar metas</button>` : ""}</div>
        ${goalBar(`Hoy (${formatDate(last.d)})`, last.v, s.goalDaily)}
        ${goalBar(`Semana ${formatDate(wk.w.from).slice(0, 5)}–${formatDate(wk.w.to).slice(0, 5)}`, wk.ventas, s.goalWeekly)}
        ${goalBar("Mes", series.filter((x) => x.d.slice(0, 7) === last.d.slice(0, 7)).reduce((a, b) => a + b.v, 0), s.goalWeekly * 4.3)}
      </div>
      <div class="card"><div class="card-h"><span class="k">Margen por categoría (ventas registradas)</span></div>
        ${Object.entries(byCat).sort((a, b) => b[1].v - a[1].v).map(([k, o]) => `<div class="hbar"><span>${catBadge(k)}</span><div><i data-w="${o.v ? Math.max(4, ((o.v - o.c) / o.v) * 100) : 0}" data-cat="${esc(k)}"></i></div><b class="mono" data-tip="Venta ${usd(o.v)} · costo ${usd(o.c)}">${o.v ? round2(((o.v - o.c) / o.v) * 100) : 0}%</b></div>`).join("") || "<p class='hint'>Sin ventas registradas.</p>"}
      </div>
    </div>
    <div class="card mt16"><div class="card-h"><span class="k">Punto de equilibrio y rentabilidad por producto, categoría y almacén</span><span class="tag mov">${esc(monthKey(last.d))}</span></div>
      <p class="hint">Utilidad bruta = ventas − costo de venta registrado. Para estimar el punto de equilibrio, los gastos operativos del mes (${usd(mesActual.gastosUsd)}) se distribuyen por participación de ventas entre segmentos. Es una aproximación gerencial; no sustituye la imputación contable por centro ni se muestra si el margen es cero o negativo.</p>
      <div class="grid-2">
        ${[["Producto (12 principales)", segmentosBE.producto], ["Categoría", segmentosBE.categoria], ["Almacén", segmentosBE.almacen]].map(([titulo, rows]) => `<div class="card table-wrap"><h3>${esc(titulo)}</h3><table><thead><tr><th>Segmento</th><th class="r">Venta</th><th class="r">Utilidad bruta</th><th class="r">Margen</th><th class="r">Gasto asignado</th><th class="r">Ventas equilibrio</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.nombre)}</td><td class="mono r">${usd(r.ventas)}</td><td class="mono r">${usd(r.utilidadBruta)}</td><td class="mono r">${round2(r.margenPct)}%</td><td class="mono r">${usd(r.gastoAsignado)}</td><td class="mono r">${r.equilibrio==null?"—":usd(r.equilibrio)}</td></tr>`).join("") || `<tr><td colspan="6" class="empty">Sin ventas en el mes.</td></tr>`}</tbody></table></div>`).join("")}
      </div>
    </div>
    <div class="card mt16"><div class="card-h"><span class="k">📈 Tendencia de ventas diarias</span><span class="hint">línea discontinua = meta diaria</span></div>${lineChart(series, s.goalDaily)}</div>
    <div class="grid-2 mt16">
      <div class="card"><div class="card-h"><span class="k">🔥 Mapa de calor de ventas</span><span class="row"><span class="tag mov">últimas ${grid.weeks} semanas</span>${allowed("REPORTS_EXPORT") ? `<button class="btn ghost small" data-act="export-heat">CSV</button>` : ""}</span></div>
        <p class="hint">Cada cuadro es un día; cuanto más oscuro, más se vendió. Sirve para ver de un golpe qué días flaquean.</p>
        ${heatmapMarkup(grid)}
      </div>
      <div class="card"><div class="card-h"><span class="k">🏷️ Ventas y utilidad por categoría</span><span class="row"><span class="tag mov">${categorias.length} categoría(s)</span>${allowed("REPORTS_EXPORT") ? `<button class="btn ghost small" data-act="export-xlsx" data-xlsx="analytics">⬇ Excel</button>` : ""}</span></div>
        <p class="hint">La barra clara es la venta y la verde, la utilidad; el porcentaje es el margen sobre la venta.</p>
        ${categoryChartMarkup(categorias)}
      </div>
    </div>
    <div class="card mt16"><div class="card-h"><span class="k">💤 Productos sin movimiento (más capital parado)</span></div>
      <div class="table-wrap"><table><thead><tr><th class="num">Nº</th><th></th><th>PRODUCTO</th><th class="r">STOCK</th><th class="r">CAPITAL</th></tr></thead>
      <tbody>${quietos.map((p, i) => `<tr><td class="num mono">${i + 1}</td><td>${thumb(p, 30)}</td><td>${esc(p.name)}</td><td class="mono r">${qty(p.stockActual)}</td><td class="mono r">${usd(p.stockActual * p.precioVentaUsd)}</td></tr>`).join("")}</tbody></table></div>
    </div>
    </div>`;
}

/* ============================ EXPORTADOR Y TABLAS .XLSX BAJO DEMANDA ============================ */
// El lector de Excel (861 KB) no va en el precache: se descarga la primera vez que se usa y
// queda guardado para las siguientes. Si esa primera vez es sin conexión, el aviso lo explica.
function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "./vendor/xlsx.full.min.js";
    s.onload = () => res(window.XLSX);
    s.onerror = () => rej(new Error("No se pudo cargar el lector de Excel. Conéctate una vez para guardarlo en el teléfono; después funcionará sin conexión."));
    document.head.appendChild(s);
  });
}

/* ============================ ALMACENES ============================ */
const WH_KIND = { CREACION: "Creación", VALORES: "Valores", TRASPASO: "Traspaso", AJUSTE: "Ajuste", ABASTECIMIENTO: "Abastecimiento", ELIMINACION: "Eliminación", DESHACER: "Deshacer", LIMPIEZA: "Limpieza" };
const WH_KIND_TAG = { CREACION: "entrada", VALORES: "venta", TRASPASO: "gestor", AJUSTE: "mov", ABASTECIMIENTO: "entrada", ELIMINACION: "salida", DESHACER: "tienda" };
const fieldLabel = (k) => (k === "created" ? "producto nuevo" : VALUE_FIELDS.find((f) => f.key === k)?.short || k);
const fmtVal = (v) => (v === null || v === undefined || v === "" ? "—" : esc(String(v)));

/** Provincia de un almacén según su ubicación («MUNICIPIO, Provincia»); «Otros» si no es municipal. */
function provinceOfWarehouse(w) {
  const raw = w?.province || warehouseProvince(w?.location) || w?.location || "";
  return CUBA_PROVINCES.find(province => normName(province) === normName(raw)) || "Otros almacenes";
}
/** Opciones de almacén agrupadas por provincia (168 municipios caben en un <select> plano, pero agrupados se encuentran). */
function warehouseOptions(selectedId, { withUnits = false } = {}) {
  const list = store.warehousesActive();
  const groups = new Map();
  for (const w of list) {
    const prov = provinceOfWarehouse(w);
    if (!groups.has(prov)) groups.set(prov, []);
    groups.get(prov).push(w);
  }
  const order = [...CUBA_PROVINCES, "Otros almacenes"];
  return order.filter((prov) => groups.has(prov)).map((prov) =>
    `<optgroup label="${esc(prov)}">${groups.get(prov).sort((a,b) => a.name.localeCompare(b.name, "es")).map((x) =>
      `<option value="${x.id}" ${x.id === selectedId ? "selected" : ""}>${esc(x.name)}${withUnits ? ` · ${qty(store.warehouseStats(x).unidades)} uds` : ""}</option>`).join("")}</optgroup>`
  ).join("");
}
/** Resumen por provincia de una lista de almacenes con sus indicadores (para los modales de 168). */
function municipalSummaryByProvince(warehouses) {
  const byProv = new Map();
  for (const w of warehouses) {
    const prov = provinceOfWarehouse(w);
    const s = store.warehouseStats(w);
    if (!byProv.has(prov)) byProv.set(prov, { prov, count: 0, items: 0, unidades: 0, valor: 0, movs: 0 });
    const row = byProv.get(prov);
    row.count++; row.items += s.items; row.unidades += s.unidades; row.valor += s.valor; row.movs += s.movs;
  }
  return [...CUBA_PROVINCES, "Otros almacenes"].filter((prov) => byProv.has(prov)).map((prov) => byProv.get(prov));
}

/** Selector de almacén de la barra superior: todo apunta al almacén elegido. */
function whPicker() {
  const list = store.warehousesActive();
  if (!list.length) return "";
  const id = store.activeWarehouseId();
  const w = store.warehouseById(id);
  return `<label class="wh-pick" data-tip="Almacén activo: la existencia, la venta y las importaciones apuntan aquí">
    <span>🏬</span>
    <select id="whSel">${warehouseOptions(id)}</select>
    <small class="hint">${w ? `${qty(store.warehouseStats(w).unidades)} uds` : ""}</small>
  </label>`;
}

const warehouseHasVisibleInventory = (s) => s.items > 0 || s.unidades > 0 || s.valor > 0 || s.movs > 0;

function warehouseCard(w, s, active) {
  const canEdit = allowed("WAREHOUSE_EDIT");
  const canImport = allowed("VALUES_IMPORT");
  const isActive = active?.id === w.id;
  return `<div class="card wh-card ${isActive ? "on" : ""}">
    <div class="card-h"><span class="k">${w.isDefault ? "★ Principal" : "Almacén"}${isActive ? " · en uso" : ""}</span><span class="tag mov">${esc(w.code || "")}</span></div>
    <h3 class="wh-name"><span class="wh-ico" aria-hidden="true">${warehouseIcon(w.name, w.location, w.icon)}</span>${hl(w.name)}</h3>
    <p class="hint">${esc(w.location || "Sin ubicación")}${w.notes ? ` · ${esc(w.notes)}` : ""}</p>
    <div class="wh-stats">
      <div><span>Ítems</span><b>${s.items}</b></div>
      <div><span>Unidades</span><b>${qty(s.unidades)}</b></div>
      <div><span>Valor</span><b>${usd(s.valor)}</b></div>
      <div><span>Movimientos</span><b>${s.movs}</b></div>
    </div>
    ${s.bajo ? `<div class="banner m10-0-0">⚠ ${s.bajo} productos en el mínimo</div>` : ""}
    <p class="hint mt8">${s.last ? `Última entrada: ${WH_KIND[s.last.kind] || s.last.kind} · ${esc(s.last.userName || "")} · ${new Date(s.last.ts).toLocaleString("es-CU")}` : "Sin entradas registradas"}</p>
    <div class="row mt12">
      <button class="btn small" data-wh-use="${w.id}">👁️ Ver existencias</button>
      ${canImport ? `<button class="btn ghost small" data-wh-imp="${w.id}">📥 Importar</button>` : ""}
      ${canEdit ? `<button class="btn ghost small" data-wh-edit="${w.id}">✏️ Editar</button>` : ""}
      ${canEdit ? `<button class="btn ghost small" data-wh-tr="${w.id}">🚚 Traspaso</button>` : ""}
      <button class="btn ghost small" data-wh-export="${w.id}">📄 CSV</button>
      <button class="btn gold small" data-wh-pdf="${w.id}">🖨️ PDF</button>
      ${canEdit ? `<button class="btn ghost small danger-t" data-wh-del="${w.id}">🗑️ Eliminar</button>` : ""}
      ${allowed("WAREHOUSE_CLEAR") ? `<button class="btn ghost small danger-t" data-wh-clear="${esc(w.id)}" ${warehouseHasVisibleInventory(s) ? "" : "disabled"} title="${warehouseHasVisibleInventory(s) ? "Limpiar este almacén" : "No hay ítems, unidades, valor ni movimientos activos"}">🧹 Limpiar inventario</button>` : ""}
    </div>
  </div>`;
}

function warehouseEntriesPanel() {
  const all = store.state.warehouseEntries || [];
  const list = all
    .filter((e) => (ui.whKind === "TODOS" || e.kind === ui.whKind) && (!ui.whFilter || e.warehouseId === ui.whFilter) &&
      (!ui.q || has(e.summary, ui.q) || has(e.warehouseName, ui.q) || has(e.userName, ui.q) || has(WH_KIND[e.kind] || "", ui.q)))
    .slice(0, 300);
  const kinds = ["TODOS", ...Object.keys(WH_KIND).filter((k) => all.some((e) => e.kind === k))];
  const canUndo = allowed("VALUES_IMPORT");
  return `
    <div class="toolbar">
      <div class="chips">${kinds.map((k) => `<button class="chip ${ui.whKind === k ? "on" : ""}" data-wh-kind="${k}">${k === "TODOS" ? "Todas" : WH_KIND[k]}</button>`).join("")}</div>
      <div class="row">
        <select class="sel" id="whFilterSel"><option value="">Todos los almacenes</option>${warehouseOptions(ui.whFilter)}</select>
      </div>
    </div>
    <p class="hint">Aquí queda cada entrada: cuando se creó un almacén, cada vez que se importaron valores y cada traspaso. Se puede deshacer la última entrada de valores o un traspaso.</p>
    <div class="card table-wrap flush"><table>
      <thead><tr><th>Fecha</th><th>Tipo</th><th>Almacén</th><th>Entrada</th><th>Usuario</th><th class="r">Cambios</th><th></th></tr></thead>
      <tbody>${list.map((e) => `
        <tr class="${e.undoneAt ? "off" : ""}">
          <td class="hint">${new Date(e.ts).toLocaleString("es-CU")}</td>
          <td><span class="tag ${WH_KIND_TAG[e.kind] || "mov"}">${WH_KIND[e.kind] || e.kind}</span></td>
          <td>${esc(e.warehouseName || "")}</td>
          <td>${hl(e.summary)}${e.undoneAt ? ` <span class="tag salida">DESHECHA</span>` : ""}${e.invalidatedAt ? ` <span class="tag salida" title="${esc(e.invalidatedReason || "Limpieza de almacén")}">NO SE PUEDE DESHACER</span>` : ""}${e.detalleRecortado ? ` <span class="tag mov" title="El detalle antiguo ya no se guarda para que el estado quepa en el servidor">DETALLE RECORTADO</span>` : ""}</td>
          <td>${esc(e.userName || "")}</td>
          <td class="mono r">${(e.items || []).length || ""}</td>
          <td class="actions">
            ${(e.items || []).length ? `<button class="icon-btn" data-wh-entry="${e.id}" title="Ver el detalle">👁</button>` : ""}
            ${canUndo && (e.items || []).length && !e.undoneAt && !e.invalidatedAt ? `<button class="btn ghost small danger-t" data-wh-undo="${e.id}">Deshacer</button>` : ""}
          </td>
        </tr>
        ${ui.whDetail === e.id ? `<tr><td colspan="7"><div class="wh-detail">
          ${(e.items || []).slice(0, 200).map((it) => `<div class="cline"><span>${esc(it.productName)} · ${fieldLabel(it.field)}${it.warehouseName ? ` · ${esc(it.warehouseName)}` : ""}</span><b class="mono">${fmtVal(it.old)} → ${fmtVal(it.new)}</b></div>`).join("")}
          ${e.detalleRecortado ? `<p class="hint">El detalle de esta entrada antigua ya no se guarda (el historial se recorta para que la base quepa en el servidor). El registro de qué pasó y cuándo se conserva.</p>` : ""}
          ${e.counts && Object.keys(e.counts).length ? `<p class="hint">${Object.entries(e.counts).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>` : ""}
        </div></td></tr>` : ""}`).join("") || `<tr><td colspan="7" class="empty">Sin entradas registradas todavía.</td></tr>`}</tbody>
    </table></div>`;
}

function warehousePdfView(warehouse) {
  const rows = store.warehouseInventory(warehouse.id);
  const units = round2(rows.reduce((sum, row) => sum + (Number(row.qty) || 0), 0));
  const value = round2(rows.reduce((sum, row) => sum + Math.max(0, Number(row.qty) || 0) * (Number(row.p.precioVentaUsd) || 0), 0));
  return `${printReportHeader(`Inventario · ${warehouse.name}`, `${rows.length} productos · ${qty(units)} unidades`)}
    <div class="summary"><span>Almacén <b>${esc(warehouse.name)}</b></span><span>Unidades <b>${qty(units)}</b></span><span>Valor de venta <b>${usd(value)}</b></span><span>Generado <b>${formatDate(todayISO())}</b></span></div>
    <div class="card table-wrap flush" id="printArea"><table><thead><tr><th class="num">Nº</th><th>PRODUCTO</th><th class="r">EXIST. INICIAL</th><th class="r">EXISTENCIA</th><th class="r">PRECIO VENTA</th><th class="r">P. COSTO</th><th class="r">VALOR</th><th>CATEGORÍA</th><th>OBSERVACIONES</th></tr></thead>
      <tbody>${rows.map((row, index) => `<tr><td class="num mono">${index + 1}</td><td><b>${esc(row.p.name)}</b></td><td class="mono r">${qty(row.inicial)}</td><td class="mono r">${qty(row.qty)}</td><td class="mono r">${usd(row.p.precioVentaUsd)}</td><td class="mono r">${row.p.precioCostoUsd ? usd(row.p.precioCostoUsd) : "—"}</td><td class="mono r">${usd(Math.max(0, row.qty) * row.p.precioVentaUsd)}</td><td>${catBadge(row.p.category)}</td><td>${esc(row.p.observaciones || "")}</td></tr>`).join("") || `<tr><td colspan="9" class="empty">Este almacén no tiene productos con existencia.</td></tr>`}</tbody>
      <tfoot><tr><td></td><td>Total · ${rows.length} productos</td><td></td><td class="mono r">${qty(units)}</td><td colspan="2"></td><td class="mono r">${usd(value)}</td><td colspan="2"></td></tr></tfoot>
    </table></div>`;
}

function warehousesView() {
  if (ui.pdfWarehouseId) {
    const warehouse = store.warehouseById(ui.pdfWarehouseId);
    if (warehouse) return warehousePdfView(warehouse);
    ui.pdfWarehouseId = null;
  }
  const whs = store.warehousesActive();
  if (ui.whFilter && !whs.some((w) => w.id === ui.whFilter)) ui.whFilter = "";
  if (ui.whProvince && !whs.some((w) => provinceOfWarehouse(w) === ui.whProvince)) ui.whProvince = "";
  const canEdit = allowed("WAREHOUSE_EDIT");
  const canImport = allowed("VALUES_IMPORT");
  const active = store.activeWarehouse() || whs[0];
  const stats = whs.map((w) => ({ w, s: store.warehouseStats(w) }));
  const tot = stats.reduce((a, { s }) => ({ items: a.items + s.items, unidades: a.unidades + s.unidades, valor: a.valor + s.valor }), { items: 0, unidades: 0, valor: 0 });
  const entradas = (store.state.warehouseEntries || []).length;
  const missingCount = store.missingMunicipalities().missing.length || 0;
  const municipalCount = store.existingMunicipalWarehouses().length;
  // Sin municipios de Cuba en la base no tienen sentido estas acciones:
  // se ocultan para que la barra no ofrezca lo que ya no aplica.
  const hayMunicipios = municipalCount > 0;
  const visibleStats = ui.whProvince ? stats.filter(({ w }) => provinceOfWarehouse(w) === ui.whProvince) : stats;
  const provincesPresent = [...CUBA_PROVINCES, "Otros almacenes"].filter((prov) => whs.some((w) => provinceOfWarehouse(w) === prov));
  return `
    <div class="toolbar">
      <div class="chips">
        <button class="chip ${ui.whTab === "almacenes" ? "on" : ""}" data-wh-tab="almacenes">Almacenes (${whs.length})</button>
        <button class="chip ${ui.whTab === "entradas" ? "on" : ""}" data-wh-tab="entradas">Entradas (${entradas})</button>
      </div>
      <div class="row">
        ${canEdit ? `<button class="btn" data-act="wh-new">🏬 ＋ Nuevo almacén</button>` : ""}
        ${canEdit && whs.length > 1 && active ? `<button class="btn ghost" data-wh-tr="${active.id}">🚚 ⇄ Traspaso</button>` : ""}
        ${canEdit && missingCount > 0 ? `<button class="btn gold" data-act="wh-municipal-create">🏗️ Crear ${missingCount === TOTAL_MUNICIPIOS ? `los ${TOTAL_MUNICIPIOS} municipios` : `${missingCount} municipio${missingCount > 1 ? "s" : ""}`}</button>` : ""}
        ${canImport ? `<button class="btn gold" data-wh-imp="${active?.id || ""}">📥 Importar valores</button>` : ""}
        ${canImport && hayMunicipios ? `<button class="btn ghost" data-act="wh-demo">🧪 Llenar con datos de prueba</button><button class="btn ghost" data-act="wh-municipal-demo">🗺️ Simular ${TOTAL_MUNICIPIOS} municipios</button>` : ""}
        ${allowed("WAREHOUSE_CLEAR") && hayMunicipios ? `<button class="btn ghost danger-t" data-act="wh-municipal-clear">🧹 Limpiar inventario de los ${TOTAL_MUNICIPIOS} municipios</button>` : ""}
        ${allowed("WAREHOUSE_CLEAR") && municipalCount > 0 ? `<button class="btn ghost danger-t" data-act="wh-municipal-delete">🗑️ Eliminar ${municipalCount} municipios</button>` : ""}
      </div>
    </div>
    ${demoEntriesLive() ? `<div class="banner info">Hay existencias de demostración ficticias en uno o más almacenes. No representan mercancía real. Revise Entradas antes de operar.</div>` : ""}
    <div class="kpis">
      ${kpi("Almacenes", whs.length, canEdit ? "Crea tantos como necesites" : "Solo lectura", "teal")}
      ${kpi("Ítems con existencia", tot.items, `De ${store.activeProducts().length} productos`, "blue")}
      ${kpi("Unidades en total", qty(tot.unidades), "Suma de todos los almacenes", "gold")}
      ${kpi("Valor a precio venta", usd(tot.valor), `Almacén en uso: ${esc(active?.name || "—")}`, "green")}
    </div>
    ${ui.whTab === "entradas" ? warehouseEntriesPanel() : `
    <div class="toolbar mt14">
      <div class="row">
        <label class="hint">Provincia
          <select class="sel" id="whProvinceSel"><option value="">Todas las provincias (${whs.length})</option>${provincesPresent.map((prov) => `<option value="${esc(prov)}" ${ui.whProvince === prov ? "selected" : ""}>${esc(prov)} (${whs.filter((w) => provinceOfWarehouse(w) === prov).length})</option>`).join("")}</select>
        </label>
        ${ui.whProvince ? `<span class="hint">Mostrando ${visibleStats.length} de ${whs.length} almacenes · <button class="btn ghost small" data-act="wh-province-clear">Ver todas</button></span>` : `<span class="hint">168 municipios de Cuba agrupados por provincia: filtra para no recorrerlos todos.</span>`}
      </div>
    </div>
    ${provincesPresent.filter(province => !ui.whProvince || ui.whProvince === province).map(province => `<section class="mt14"><h2>${esc(province)}</h2><div class="wh-grid">${visibleStats.filter(({w}) => provinceOfWarehouse(w) === province).sort((a,b) => a.w.name.localeCompare(b.w.name, "es")).map(({w,s}) => warehouseCard(w,s,active)).join("")}</div></section>`).join("") || `<div class="card empty">Todavía no hay almacenes. Crea el primero para empezar.</div>`}`}`;
}

/* ---------------------------- modales de almacén ---------------------------- */
function warehouseModal(w = null) {
  const x = w || { name: "", code: "", location: "", notes: "" };
  const iconNames = ["Paquetes", "Almacén", "Tienda", "Fábrica", "Edificio", "Salud", "Educación", "Hospedaje", "Obras", "Camión", "Transporte", "Compras", "Herramientas", "Frío", "Agricultura", "Energía", "Laboratorio", "Madera", "Suministros", "Tecnología", "Mantenimiento", "Movilidad", "Gastronomía", "Limpieza"];
  modal(w ? "Modificar almacén" : "Nuevo almacén", `
    <p class="hint">El almacén se identifica por su nombre (por ejemplo «ALMACÉN CENTRAL», «TIENDA PINAR», «CASA DEL TECHO»). Todo lo que importes para él queda registrado en Entradas.</p>
    <label>Nombre del almacén <input name="name" id="whName" value="${esc(x.name)}" placeholder="ALMACÉN CENTRAL" required autocomplete="off"></label>
    <div class="form-grid">
      <label>Código corto <small>(para las columnas)</small><input name="code" value="${esc(x.code || "")}" maxlength="6" placeholder="CEN"></label>
      <label>Ubicación <input name="location" value="${esc(x.location || "")}" placeholder="Pinar del Río"></label>
      <label>Icono del almacén <select name="icon"><option value="">Automático por municipio/provincia</option>${WAREHOUSE_ICON_OPTIONS.map((icon, i) => `<option value="${icon}" ${x.icon === icon ? "selected" : ""}>${icon} ${iconNames[i]}</option>`).join("")}</select></label>
      <label class="span-2">Notas <input name="notes" value="${esc(x.notes || "")}" placeholder="Mercancía general, se cuenta los viernes…"></label>
    </div>
    <div class="row mt14"><button class="btn">${w ? "Guardar cambios" : "Crear almacén"}</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "warehouseForm", `data-id="${w?.id || ""}"`);
}

function transferModal({ fromId = null, productId = null } = {}) {
  const whs = store.warehousesActive();
  if (whs.length < 2) { toast("Necesitas al menos dos almacenes para hacer un traspaso.", "err"); return; }
  const from = store.warehouseById(fromId) || store.activeWarehouse() || whs[0];
  const dest = whs.find((w) => w.id !== from.id);
  const prods = store.activeProducts().filter((p) => store.stockIn(p, from.id) > 0);
  const sel = productId || prods[0]?.id || store.activeProducts()[0]?.id;
  modal("⇄ Traspaso entre almacenes", `
    <p class="hint">El traspaso mueve existencia de un almacén a otro. No es una venta: el cuadre del día y las ventas no se tocan.</p>
    <div class="form-grid">
      <label>Desde<input value="${esc(from.name)}" readonly><input type="hidden" name="fromId" value="${from.id}"></label>
      <label>Hacia<select name="toId">${warehouseOptions(dest?.id)}</select></label>
    </div>
    <label>Producto<select name="productId" id="trProd">
      ${prods.map((p) => `<option value="${p.id}" ${p.id === sel ? "selected" : ""}>${esc(p.name)} · hay ${qty(store.stockIn(p, from.id))}</option>`).join("") || `<option value="">— sin existencia en ${esc(from.name)} —</option>`}
    </select></label>
    <div class="form-grid">
      <label>Cantidad <input name="qty" type="number" step="any" min="0" value="1" required></label>
      <label>Fecha<input name="date" type="date" value="${todayISO()}" max="${todayISO()}"></label>
      <label class="span-2">Nota <input name="note" placeholder="Ej.: pedido de la tienda"></label>
    </div>
    <div class="row mt14"><button class="btn">Traspasar</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "transferForm", `data-from="${from.id}"`);
}

function whClearFlow(id) {
  if (!allowed("WAREHOUSE_CLEAR")) return;
  const w = store.warehouseById(id);
  if (!w) return;
  const s = store.warehouseStats(w);
  if (!warehouseHasVisibleInventory(s)) return;
  modal(`Limpiar inventario de ${esc(w.name)}`, `
    <p>Se pondrán a cero los ítems, unidades y valor de <b>${esc(w.name)}</b> y se eliminarán sus movimientos, incluidos los de la papelera. Los informes calculados cambiarán; los cuadres y reportes importados guardados no se borran. Otros almacenes y el catálogo compartido se conservarán.</p>
    <p>Ahora: <b>${s.items} ítems · ${qty(s.unidades)} unidades · ${usd(s.valor)} · ${s.movs} movimientos activos</b>. Las entradas y traspasos relacionados ya no podrán deshacerse. Días cerrados y fiados vinculados impiden la limpieza.</p>
    <p>Se creará una copia cifrada verificable de toda la base antes de limpiar. Restaurarla reemplaza toda la base, no solo este almacén. Necesita conexión. Esta operación es irreversible desde la aplicación.</p>
    <label>Escriba LIMPIAR para confirmar<input name="confirmation" required autocomplete="off"></label>
    <div class="row mt14"><button class="btn danger">Limpiar inventario</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "whClearForm", `data-id="${esc(id)}"`);
  render();
}

function whMunicipalClearFlow() {
  if (!allowed("WAREHOUSE_CLEAR")) return;
  const selection = store.municipalWarehouses();
  if (selection.error) return toast(selection.error, "err");
  ui.whMunicipalClearIds = selection.warehouses.map((w) => w.id);
  const summary = municipalSummaryByProvince(selection.warehouses);
  const rows = summary.map((r) =>
    `<li><b>${esc(r.prov)}</b> (${r.count}): ${r.items} ítems · ${qty(r.unidades)} unidades · ${usd(r.valor)} · ${r.movs} movimientos activos</li>`).join("");
  const totItems = summary.reduce((a, r) => a + r.items, 0);
  const totUnits = summary.reduce((a, r) => a + r.unidades, 0);
  modal(`Limpiar inventario de los ${TOTAL_MUNICIPIOS} municipios`, `
    <p>Se pondrán a cero las existencias iniciales y actuales y se eliminarán todos los movimientos, incluidos los de papelera, de estos <b>${selection.warehouses.length} almacenes municipales</b> (todos los municipios de Cuba, agrupados por provincia):</p>
    <ul>${rows}</ul>
    <p>Total ahora: <b>${totItems} ítems · ${qty(totUnits)} unidades</b>. Los demás almacenes y el catálogo compartido se conservan. Los informes calculados cambiarán; los cuadres y reportes importados guardados no se borran. Las entradas y traspasos relacionados dejarán de poder deshacerse.</p>
    <p>Se necesita conexión y se verificará una copia cifrada de toda la base. Si hay días cerrados o fiados vinculados en cualquiera de ellos, no se limpiará ninguno. Restaurar la copia reemplaza toda la base.</p>
    <label>Escriba LIMPIAR ${TOTAL_MUNICIPIOS} MUNICIPIOS para confirmar<input name="confirmation" required autocomplete="off"></label>
    <div class="row mt14"><button class="btn danger">Limpiar los ${TOTAL_MUNICIPIOS} municipios</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "whMunicipalClearForm");
  render();
}

function whMunicipalDeleteFlow() {
  if (!allowed("WAREHOUSE_CLEAR")) return;
  const targets = store.existingMunicipalWarehouses();
  if (!targets.length) return toast("No hay almacenes municipales para eliminar.", "err");
  ui.whMunicipalDeleteIds = targets.map((w) => w.id);
  const summary = municipalSummaryByProvince(targets);
  const rows = summary.map((r) =>
    `<li><b>${esc(r.prov)}</b> (${r.count}): ${r.items} ítems · ${qty(r.unidades)} unidades · ${usd(r.valor)} · ${r.movs} movimientos activos</li>`).join("");
  const targetIds = new Set(targets.map((w) => w.id));
  const remaining = store.warehousesActive().filter((w) => !targetIds.has(w.id));
  let hasStock = false, movs = 0;
  for (const w of targets) {
    const c = store.warehouseDeletionContents(w.id);
    hasStock = hasStock || c.hasStock;
    movs += c.movements.length;
  }
  const needsTarget = hasStock || movs > 0;
  modal(`Eliminar ${targets.length} municipios`, `
    <p>Se eliminarán los <b>${targets.length} almacenes municipales</b> que existen (todos los municipios de Cuba presentes, agrupados por provincia):</p>
    <ul>${rows}</ul>
    ${needsTarget
      ? `<p><b>⚠ Todavía tienen existencias o movimientos</b> (${movs} movimientos, incluida la papelera). Elige a qué almacén <b>no municipal</b> pasan antes de eliminarlos: nada se pierde. Si no hay ninguno, se creará ALMACÉN PRINCIPAL para recibirlos; también puedes limpiar antes los municipios (🧹).</p>
         ${remaining.length ? `<label>Mover todo a<select name="moveTo">${remaining.map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join("")}</select></label>` : `<p class="banner info">No hay ningún almacén no municipal: se creará <b>ALMACÉN PRINCIPAL</b> para recibirlo todo. La base nunca se queda sin almacén.</p>`}`
      : `<p>No tienen existencias ni movimientos (por ejemplo, tras <b>🧹 Limpiar inventario</b>): se eliminan sin destino. Después podrás volver a crearlos con <b>🏗️ Crear los ${TOTAL_MUNICIPIOS} municipios</b>.</p>`}
    <p>Los demás almacenes y el catálogo compartido se conservan. Cada eliminación queda en <b>Entradas</b> y en la auditoría. Esta operación es irreversible desde la aplicación.</p>
    <label>Escriba ELIMINAR ${targets.length} MUNICIPIOS para confirmar<input name="confirmation" required autocomplete="off"></label>
    <div class="row mt14"><button class="btn danger">Eliminar ${targets.length} municipios</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "whMunicipalDeleteForm");
  render();
}

function whDeleteFlow(id) {
  const w = store.warehouseById(id);
  if (!w) return;
  const st = store.warehouseStats(w);
  const others = store.warehousesActive().filter((x) => x.id !== id);
  if (!others.length) return toast("Es el único almacén: crea otro antes de eliminarlo.", "err");
  const remaining = store.warehouseDeletionContents(id);
  if (remaining.hasStock || remaining.movements.length) {
    ui.modal = `<div class="modal-back" data-act="close-modal"><form class="modal" id="whMoveForm" role="dialog" aria-modal="true" data-id="${id}">
      <div class="modal-h"><div class="h2">Eliminar «${esc(w.name)}»</div><button type="button" class="icon-btn" data-act="close-modal">✕</button></div>
      <p>Tiene <b>${st.items} ítems</b> (${qty(st.unidades)} unidades) y <b>${remaining.movements.length} movimientos</b> (incluida la papelera). También se comprueban los saldos iniciales. Elige a qué almacén se pasan antes de eliminarlo: nada se pierde.</p>
      <label>Mover todo a<select name="moveTo">${others.map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join("")}</select></label>
      <div class="row mt14"><button class="btn danger">Mover y eliminar</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>
    </form></div>`;
    render();
    return;
  }
  confirmModal(`¿Eliminar el almacén <b>${esc(w.name)}</b>? No tiene existencias ni movimientos.`, () => {
    const r = store.deleteWarehouse(id);
    if (r.error) return toast(r.error, "err");
    toast("Almacén eliminado", "ok");
    render();
  });
}

/* ============================ IMPORTAR VALORES ============================ */
function ivState() {
  if (!ui.iv) ui.iv = { warehouseId: store.activeWarehouseId(), src: "pegar", text: "", rows: [], q: "", note: "", fileName: "", sheets: [], sheetName: "", last: null, pchSections: [], pchSection: "" };
  if (!store.warehouseById(ui.iv.warehouseId)) ui.iv.warehouseId = store.activeWarehouseId();
  if (!Array.isArray(ui.iv.pchSections)) ui.iv.pchSections = [];
  return ui.iv;
}
const ivBlankRows = (n = 8) => Array.from({ length: n }, () => ({ sel: true, name: "" }));

function ivFieldCell(r, i, f, info) {
  const cur = info?.current?.[f.key];
  const ph = cur === undefined || cur === null || cur === "" || cur === 0 ? "" : String(cur);
  return `<td><input class="cell iv-${f.kind}" data-iv-row="${i}" data-iv-field="${f.key}" value="${esc(r[f.key] ?? "")}" ${f.kind === "number" ? 'inputmode="decimal"' : ""} placeholder="${esc(ph)}" data-tip="${f.label}${f.unit ? ` (${f.unit})` : ""}${ph ? ` · ahora: ${esc(ph)}` : ""}"></td>`;
}

function importValuesView() {
  const iv = ivState();
  const whs = store.warehousesActive();
  if (!whs.length) {
    return `<div class="card"><div class="card-h"><span class="k">Primero crea un almacén</span></div>
      <p>Los valores entran siempre a un almacén. Crea el primero y vuelve aquí: podrás pegar del Excel, subir un archivo o escribir en la tabla.</p>
      ${allowed("WAREHOUSE_EDIT") ? `<button class="btn" data-act="wh-new">＋ Nuevo almacén</button>` : ""}</div>`;
  }
  const w = store.warehouseById(iv.warehouseId) || whs[0];
  const s = store.warehouseStats(w);
  const sum = iv.rows.length ? summarizeRows(store.state.products, w.id, iv.rows) : null;
  const selected = sum ? sum.selected : 0;
  const conflicts = sum ? sum.conflicts : [];
  const pchSection = iv.pchSections.find((section) => section.name === iv.pchSection) || iv.pchSections[0];
  const names = store.activeProducts().map((p) => p.name);

  const result = iv.last ? `
    <div class="card mb14">
      <div class="card-h"><span class="k">✔ Entrada registrada</span><span class="tag entrada">${WH_KIND.VALORES}</span></div>
      <div class="kpis mini">
        ${kpi("Almacén", esc(iv.last.almacen), "destino de los valores")}
        ${kpi("Cambios", (iv.last.items || []).length, `${iv.last.creados} productos nuevos`)}
        ${kpi("Existencias", iv.last.existencias, "unidades ajustadas")}
        ${kpi("Precios", iv.last.precios, "venta, costo y comisión")}
      </div>
      ${iv.last.sobrescritos ? `<div class="banner">⚠ Se sobrescribieron valores de ${iv.last.sobrescritos} producto(s) que ya estaban guardados.</div>` : ""}
      ${iv.last.omitidos.length ? `<p class="hint">Omitidos: ${iv.last.omitidos.length} · ${iv.last.omitidos.slice(0, 6).map(esc).join(" · ")}${iv.last.omitidos.length > 6 ? " …" : ""}</p>` : ""}
      ${iv.last.errores.length ? `<div class="error">${iv.last.errores.slice(0, 4).map(esc).join("<br>")}</div>` : ""}
      <div class="row mt12">
        <button class="btn" data-wh-use="${w.id}">Ver existencias de «${esc(w.name)}»</button>
        <button class="btn ghost" data-wh-tab="entradas">Ver en Entradas</button>
        ${iv.last.entryId ? `<button class="btn ghost danger-t" data-wh-undo="${iv.last.entryId}">Deshacer esta entrada</button>` : ""}
        <button class="btn ghost" data-act="iv-clear">Importar otra vez</button>
      </div>
    </div>` : "";

  const steps = `<div class="iv-steps">
      <span class="${iv.rows.length ? "done" : "on"}">1 · Almacén de destino</span>
      <span class="${iv.rows.length ? "done" : "on"}">2 · De dónde salen los valores</span>
      <span class="${iv.rows.length ? "on" : ""}">3 · Revisar y aplicar</span>
    </div>`;

  const destCard = `
    <div class="card">
      <div class="card-h"><span class="k">1 · ¿A qué almacén entran los valores?</span><span class="tag mov">${esc(w.code || "")}</span></div>
      <p class="hint">Destino seleccionado: <b>${esc(w.name)}</b> · ${esc(provinceOfWarehouse(w))}. Abre una provincia para elegir otro almacén.</p>
      <div class="province-directory">
        ${[...CUBA_PROVINCES, "Otros almacenes"].map(province => {
          const group = whs.filter(x => provinceOfWarehouse(x) === province).sort((a,b) => a.name.localeCompare(b.name, "es"));
          if (!group.length) return "";
          return `<details class="province-group" ${provinceOfWarehouse(w) === province ? "open" : ""}><summary>${esc(province)} <span class="pill">${group.length}</span></summary><div class="chips">${group.map(x => `<button class="chip ${x.id === w.id ? "on" : ""}" aria-pressed="${x.id === w.id}" data-iv-wh="${esc(x.id)}">🏬 ${esc(x.name)}</button>`).join("")}</div></details>`;
        }).join("")}
      </div>
      <div class="wh-stats mt12">
        <div><span>Ítems ahora</span><b>${s.items}</b></div>
        <div><span>Unidades</span><b>${qty(s.unidades)}</b></div>
        <div><span>Valor</span><b>${usd(s.valor)}</b></div>
        <div><span>Entradas</span><b>${s.entradas}</b></div>
      </div>
      <p class="hint">Todo lo que apliques aquí apunta a «${esc(w.name)}». Los otros almacenes no se tocan.</p>
    </div>`;

  const originCard = `
    <div class="card mt14">
      <div class="card-h"><span class="k">2 · ¿De dónde salen los valores?</span>
        <button class="btn ghost small" data-act="iv-template" data-tip="Descarga esta lista (producto y su existencia actual) para llenarla en Excel y volver a pegarla">⬇ Plantilla de «${esc(w.code || w.name.slice(0, 3))}»</button>
      </div>
      <div class="chips">
        ${[["pegar", "📋 Pegar del Excel"], ["archivo", "📄 Subir archivo .xlsx / .csv"], ["manual", "✍ Escribir en la tabla"]]
          .map(([k, l]) => `<button class="chip ${iv.src === k ? "on" : ""}" data-iv-src="${k}">${l}</button>`).join("")}
      </div>
      ${iv.src === "pegar" ? `
        <label class="mt12">Pega las columnas copiadas del Excel (Ctrl+V)
          <textarea id="ivText" rows="6" placeholder="PRODUCTO&#9;EXISTENCIA&#9;PRECIO VENTA&#9;P. COSTO&#9;COMISIÓN&#10;PANEL SOLAR 500W&#9;8&#9;120&#9;70&#9;5&#10;NEVERA 11 PIES&#9;3&#9;900&#9;700&#9;20">${esc(iv.text || "")}</textarea>
        </label>
        <p class="hint">Se aceptan encabezados (PRODUCTO, EXISTENCIA/STOCK, PRECIO, COSTO, COMISIÓN, OBSERVACIONES) en cualquier orden, con o sin ellos, y números con coma decimal. Las columnas que dejes vacías no se tocan.</p>
        <div class="row mt10"><button class="btn" data-act="iv-analyze">Analizar lo pegado</button></div>` : ""}
      ${iv.src === "archivo" ? `
        <label class="dropzone mt12" id="ivDrop">
          <div class="dz-ico">📄</div><b>Arrastra el archivo .xlsx, .csv o .tsv</b>
          <span class="hint">${iv.fileName ? `Último archivo: <b>${esc(iv.fileName)}</b>${iv.sheetName ? ` · hoja «${esc(iv.sheetName)}»` : ""}` : "La primera fila puede ser el encabezado de las columnas"}</span>
          <input type="file" id="ivFile" accept=".xlsx,.xls,.csv,.tsv,.txt" hidden>
        </label>
        ${iv.sheets.length > 1 ? `<label>Hoja<select id="ivSheet">${iv.sheets.map((x) => `<option ${x === iv.sheetName ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>` : ""}
        ${iv.pchSections.length > 1 ? `<label>Ubicación en PCH.xlsx<select id="ivPchSection">${iv.pchSections.map((x) => `<option value="${esc(x.name)}" ${x.name === iv.pchSection ? "selected" : ""}>${esc(x.name)} · ${x.rows.length} productos</option>`).join("")}</select></label>` : ""}
        ${iv.pchSections.length ? `<div class="banner info mt12"><b>Importación por ubicación</b><br>Se cargará solo la existencia de «${esc(pchSection?.name || "")}». PCH.xlsx tiene precios distintos según la ubicación; el catálogo maneja precios compartidos y no se modificarán.${pchSection?.duplicates ? `<br>Se consolidaron ${pchSection.duplicates} filas repetidas sumando sus existencias.` : ""}</div>` : ""}
        <div class="row mt10"><button class="btn ghost small" data-act="iv-template">⬇ Descargar plantilla CSV</button></div>` : ""}
      ${iv.src === "manual" ? `
        <p class="hint mt12">Escribe los productos y sus valores directamente en la tabla de abajo. Puedes empezar por el nombre (te sugiere los que ya existen) y seguir con existencia, precios y comisión.</p>
        <div class="row mt10">
          <button class="btn" data-act="iv-addrow">＋ Añadir fila</button>
          <button class="btn ghost" data-act="iv-fillrows">Rellenar 20 filas</button>
          <span class="hint">Las filas sin nombre se ignoran al aplicar.</span>
        </div>` : ""}
    </div>`;

  const reviewCard = !iv.rows.length ? "" : `
    <div class="card flush mt14">
      <div class="card-h pad"><span class="k">3 · Revisar y aplicar · «${esc(w.name)}»</span>
        <span class="hint">${sum.total} filas · ${selected} seleccionadas</span>
      </div>
      <div class="toolbar ph16">
        <div class="chips">
          <button class="chip" data-act="iv-selall">☑ Todos</button>
          <button class="chip" data-act="iv-selnone">☐ Ninguno</button>
          <button class="chip" data-act="iv-selinvert">⇄ Invertir</button>
          <button class="chip" data-iv-selonly="nuevo">Marcar nuevos (${sum.nuevo + sum.nuevo_almacen})</button>
          <button class="chip" data-iv-selonly="sobrescribe">Marcar los que sobrescriben (${sum.sobrescribe})</button>
        </div>
        <div class="row">
          <input class="sel mnw180" id="ivSearch" placeholder="Filtrar filas…" value="${esc(iv.q)}">
          <button class="btn ghost small" data-act="iv-refresh" data-tip="Recalcula los estados después de editar la tabla">↻ Estado</button>
        </div>
      </div>
      <div class="iv-statusbar">
        <span class="tag entrada">${sum.nuevo} nuevos</span>
        <span class="tag venta">${sum.nuevo_almacen} entran al almacén</span>
        <span class="tag gestor">${sum.sobrescribe} sobrescriben</span>
        <span class="tag mov">${sum.igual} iguales</span>
        ${sum.papelera ? `<span class="tag salida">${sum.papelera} en papelera</span>` : ""}
        ${sum.duplicates.length ? `<span class="tag salida">${sum.duplicates.length} nombres repetidos</span>` : ""}
      </div>
      ${conflicts.length ? `<div class="banner m12-16">
        <b>⚠ ${conflicts.length} fila(s) ya tienen valores guardados en «${esc(w.name)}».</b> Si continúas, esos valores se sobrescriben.
        <div class="wh-detail mt8">${conflicts.slice(0, 10).map((c) => `<div class="cline"><span>${esc(c.name)}</span><b class="mono">${(c.warns.length ? c.warns : c.changed).map((k) => `${fieldLabel(k)}: ${fmtVal(c.current[k])} → ${fmtVal(c.row[k])}`).join(" · ")}</b></div>`).join("")}${conflicts.length > 10 ? `<p class="hint">y ${conflicts.length - 10} más…</p>` : ""}</div>
        <div class="row mt10">
          <button class="btn danger" data-iv-confirm="sobrescribir">Sobrescribir los ${conflicts.length}</button>
          <button class="btn" data-iv-confirm="completar">Solo completar lo que falta</button>
          <span class="hint">«Completar» respeta lo que ya tenía valor.</span>
        </div>
      </div>` : ""}
      <div class="table-wrap"><table class="iv-table">
        <thead><tr><th></th><th class="num">Nº</th><th>PRODUCTO</th>
          ${VALUE_FIELDS.map((f) => `<th class="r">${f.label}${f.unit ? ` <small>${f.unit}</small>` : ""}</th>`).join("")}
          <th>ESTADO</th><th></th></tr></thead>
        <tbody>${ivRowsHtml(iv, w)}</tbody>
      </table></div>
      <div class="iv-bar">
        <label>Nota de la entrada <small>(queda en el historial)</small><input id="ivNote" value="${esc(iv.note)}" placeholder="Ej.: conteo físico del viernes"></label>
        <div class="row">
          <button class="btn" data-act="iv-apply" ${selected ? "" : "disabled"}>📥 Aplicar ${selected} fila(s) a «${esc(w.name)}»</button>
          <button class="btn ghost" data-act="iv-clear">Empezar de nuevo</button>
        </div>
      </div>
    </div>`;

  return `<datalist id="ivNames">${names.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
    ${result}${steps}${destCard}${originCard}${reviewCard}`;
}

function ivRowsHtml(iv, w) {
  const q = normName(iv.q || ui.q || "");
  const pairs = iv.rows.map((r, i) => ({ r, i })).filter(({ r }) => !q || normName(r.name).includes(q));
  return pairs.map(({ r, i }) => {
    const st = STATUS_LABEL[r.status];
    const info = r._info;
    return `<tr class="${r.sel ? "" : "off"}">
      <td><input type="checkbox" data-iv-sel="${i}" ${r.sel ? "checked" : ""}></td>
      <td class="num mono">${i + 1}</td>
      <td><input class="iv-name" list="ivNames" data-iv-row="${i}" data-iv-field="name" value="${esc(r.name || "")}" placeholder="Nombre del producto"></td>
      ${VALUE_FIELDS.map((f) => ivFieldCell(r, i, f, info)).join("")}
      <td class="iv-status">${st ? `<span class="tag ${st.tone}" data-tip="${st.help}">${st.text}</span>` : `<span class="hint">—</span>`}</td>
      <td class="actions"><button class="icon-btn danger" data-iv-delrow="${i}" title="Quitar fila">🗑</button></td>
    </tr>`;
  }).join("") || `<tr><td colspan="${VALUE_FIELDS.length + 4}" class="empty">Ninguna fila coincide con el filtro.</td></tr>`;
}

function ivApply(mode = null) {
  const iv = ivState();
  const rows = iv.rows.filter((r) => r.sel !== false && String(r.name || "").trim());
  if (!rows.length) return toast("Marca al menos una fila (o pulsa «Todos») para aplicar.", "err");
  const sum = summarizeRows(store.state.products, iv.warehouseId, iv.rows);
  if (!mode && sum.conflicts.length) {
    ui.iv.warn = true;
    render();
    document.querySelector(".iv-statusbar")?.scrollIntoView?.({ block: "center" });
    return toast(`Ojo: ${sum.conflicts.length} fila(s) ya tenían valores en «${store.warehouseName(iv.warehouseId)}». Elige sobrescribir o completar.`, "err");
  }
  const rep = store.applyWarehouseImport({
    warehouseId: iv.warehouseId, rows: iv.rows, mode: mode || "sobrescribir",
    source: iv.pchSections.length ? `PCH · ${iv.pchSection}` : iv.src,
    fileName: iv.src === "archivo" ? iv.fileName : "",
    note: [iv.pchSections.length ? `Sección ${iv.pchSection}` : "", iv.note].filter(Boolean).join(" · "),
  });
  if (rep.error) return toast(rep.error, "err");
  if (rep.sinCambios) return toast("No había nada que cambiar: los valores ya coinciden.", "");
  iv.last = rep;
  iv.rows = [];
  iv.warn = false;
  render();
  const r = store.state.warehouseEntries.find((e) => e.id === rep.entryId);
  confetti(`<b>📥 Valores cargados</b><span>${esc(rep.almacen)} · ${(rep.items || []).length} cambios${rep.creados ? ` · ${rep.creados} productos nuevos` : ""}</span>`);
  if (!r) toast("Valores aplicados", "ok");
}

async function ivReadFile(file) {
  const iv = ivState();
  const name = String(file.name || "").toLowerCase();
  try {
    if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
      const XLSX = await loadXLSX();
      const wb = XLSX.read(await file.arrayBuffer(), { raw: true });
      iv.sheets = wb.SheetNames;
      iv.sheetName = wb.SheetNames.includes(iv.sheetName) ? iv.sheetName : wb.SheetNames[0];
      const grid = XLSX.utils.sheet_to_json(wb.Sheets[iv.sheetName], { header: 1, raw: true, defval: "" });
      iv.pchSections = [];
      iv.pchSection = "";
      iv.pchDuplicateRows = 0;
      const text = grid.map((r) => r.map((c) => (c === null || c === undefined ? "" : String(c))).join("\t")).join("\n");
      iv.rows = parseValuesText(text).rows;
    } else {
      iv.pchSections = [];
      iv.pchSection = "";
      iv.pchDuplicateRows = 0;
      iv.rows = parseValuesText(await file.text()).rows;
    }
    iv.src = "archivo";
    iv.fileName = file.name;
    iv.last = null;
    summarizeRows(store.state.products, iv.warehouseId, iv.rows);
    render();
    toast(iv.rows.length ? `${iv.rows.length} filas listas para revisar.` : "No se encontraron productos en el archivo.", iv.rows.length ? "ok" : "err");
  } catch (e) {
    toast("No se pudo leer el archivo: " + e.message, "err");
  }
}

function ivTemplate() {
  const iv = ivState();
  const w = store.warehouseById(iv.warehouseId);
  const lines = [["PRODUCTO", "EXISTENCIA", "PRECIO VENTA", "PRECIO VENTA 2", "P. COSTO", "COMISIÓN", "OBSERVACIONES"].join(",")];
  for (const p of store.activeProducts()) {
    lines.push([p.name, store.stockIn(p, w.id), p.precioVentaUsd, p.precioVenta2Usd || 0, p.precioCostoUsd || 0, p.comisionCup || 0, p.observaciones || ""]
      .map((v) => csv(v)).join(","));
  }
  download(`valores_${w.code || "almacen"}_${todayISO()}.csv`, "\uFEFF" + lines.join("\n"), "text/csv");
  toast("Plantilla descargada: llénala en Excel y pégala aquí.", "ok");
}

/* ============================ CONFETI ============================ */
function confetti(msg) {
  const cv = document.createElement("canvas");
  cv.className = "confetti";
  cv.width = innerWidth; cv.height = innerHeight;
  document.body.appendChild(cv);
  if (msg) { const b = document.createElement("div"); b.className = "celebrate"; b.innerHTML = esc(msg); document.body.appendChild(b); setTimeout(() => b.remove(), 2600); }
  let ctx = null;
  try { ctx = cv.getContext("2d"); } catch {}
  if (!ctx) { cv.remove(); return; }
  const colors = ["#14b8a6", "#fbbf24", "#f472b6", "#60a5fa", "#a78bfa", "#34d399"];
  const parts = Array.from({ length: 180 }, () => ({ x: innerWidth / 2, y: innerHeight / 3, vx: (Math.random() - 0.5) * 16, vy: Math.random() * -14 - 4, s: Math.random() * 7 + 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: colors[(Math.random() * colors.length) | 0] }));
  let f = 0;
  const tick = () => {
    ctx.clearRect(0, 0, cv.width, cv.height);
    parts.forEach((p) => { p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); });
    if (++f < 160) requestAnimationFrame(tick); else cv.remove();
  };
  requestAnimationFrame(tick);
}

/* ============================ MODALES ============================ */
function modal(title, body, id, extra = "") {
  ui.modal = `<div class="modal-back" data-act="close-modal"><form class="modal" id="${id}" role="dialog" aria-modal="true" aria-labelledby="${id}Title" ${extra}><div class="modal-h"><div class="h2" id="${id}Title">${title}</div><button type="button" class="icon-btn cerrar-btn" data-act="close-modal" aria-label="Cerrar">✕</button></div>${body}</form></div>`;
}

/**
 * Modal de progreso futurista. Devuelve una función `actualizar(pct, texto, pasoActivo)`
 * para mover la barra y el porcentaje. La operación pesada se ejecuta en trozos
 * cediendo el control entre pasos, así la interfaz no se bloquea.
 */
function abrirProgreso(titulo, pasos) {
  const htmlPasos = (pasos || []).map((p, i) => `<div class="progress-step-item" data-step="${i}">${esc(p)}</div>`).join("");
  ui.modal = `<div class="modal-back progress-back" id="progressBack"><div class="modal progress-modal" role="dialog" aria-modal="true" aria-labelledby="progressTitle">
    <div class="card-h"><span class="k" id="progressTitle">${esc(titulo)}</span></div>
    <div class="progress-futurista">
      <div class="progress-ring">
        <svg viewBox="0 0 120 120"><defs><linearGradient id="progressGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14b8a6"/><stop offset="1" stop-color="#38bdf8"/></linearGradient></defs>
        <circle class="progress-track" cx="60" cy="60" r="52"></circle>
        <circle class="progress-fill" cx="60" cy="60" r="52" data-p="0"></circle></svg>
        <div class="progress-pct" id="progressPct">0%</div>
      </div>
      <div class="progress-step" id="progressStep">Preparando…</div>
      <div class="progress-bar"><div class="progress-bar-fill" id="progressFill" data-w="0"></div></div>
      <div class="progress-steps" id="progressSteps">${htmlPasos}</div>
    </div>
  </div></div>`;
  render();
  return (pct, texto, pasoActivo) => {
    const n = Math.max(0, Math.min(100, Math.round(pct)));
    const pctEl = document.getElementById("progressPct");
    const fillEl = document.getElementById("progressFill");
    const ringEl = document.querySelector("#progressBack .progress-fill");
    const stepEl = document.getElementById("progressStep");
    if (pctEl) pctEl.textContent = `${n}%`;
    if (fillEl) fillEl.style.width = `${n}%`;
    if (ringEl) ringEl.style.setProperty("--p", n);
    if (stepEl && texto) stepEl.textContent = texto;
    if (typeof pasoActivo === "number") {
      document.querySelectorAll("#progressSteps .progress-step-item").forEach((el, i) => {
        el.classList.toggle("done", i < pasoActivo);
        el.classList.toggle("active", i === pasoActivo);
      });
    }
  };
}

function cerrarProgreso() {
  ui.modal = null;
  render();
}

function productModal(p = null, presetBarcode = "") {
  const x = p || { name: "", stockInicial: 0, precioVentaUsd: 0, precioVenta2Usd: 0, precioCostoUsd: 0, comisionCup: 0, minStock: 1, category: "General", observaciones: "", barcode: presetBarcode };
  const cats = Object.keys(CATEGORIES);
  const wh = store.activeWarehouse();
  const whStock = p ? Number(p.stocksInicial?.[wh?.id] ?? p.stockInicial) : 0;
  const whList = store.warehousesActive();
  modal(p ? "Modificar producto" : "Nuevo producto", `
    <div class="img-pick">${thumb(x, 72)}<div><label class="btn ghost small">Subir imagen<input type="file" id="prodImg" accept="image/*" hidden></label>${x.image ? `<button type="button" class="btn ghost small" data-act="rm-img">Quitar</button>` : ""}<div class="hint">Si no subes foto se usa la imagen de la categoría.</div></div></div>
    <label>PRODUCTOS <input name="name" id="prodName" value="${esc(x.name)}" required autocomplete="off"></label>
    <div id="nameHint"></div>
    <div class="form-grid">
      <label>STOCK INICIAL <small>en «${esc(wh?.name || "")}»</small><input name="stockInicial" type="number" step="any" min="0" value="${whStock}"></label>
      <label>Stock mínimo <input name="minStock" type="number" step="any" min="0" value="${x.minStock}"></label>
      <label>PRECIO VENTA <small>USD</small><input name="precioVentaUsd" type="number" step="any" min="0" value="${x.precioVentaUsd}"></label>
      <label>PRECIO VENTA 2 <small>USD</small><input name="precioVenta2Usd" type="number" step="any" min="0" value="${x.precioVenta2Usd || 0}"></label>
      <label>P. COSTO <small>USD</small><input name="precioCostoUsd" type="number" step="any" min="0" value="${x.precioCostoUsd || 0}"></label>
      <label>COMISION <small>CUP</small><input name="comisionCup" type="number" step="any" min="0" value="${x.comisionCup}"></label>
      <label>Categoría<select name="category">${cats.map((c) => `<option ${x.category === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
      <label>Código de barras <input name="barcode" value="${esc(x.barcode || "")}" placeholder="EAN / UPC / Code 128" autocomplete="off"></label>
      <label>Observaciones <input name="observaciones" value="${esc(x.observaciones || "")}"></label>
      ${!p ? `<p class="hint span-2">Alta rápida: puedes registrar primero los datos esenciales y completar el costo, la imagen y las observaciones después. El stock inicial se asigna al almacén activo.</p>` : ""}
    </div>
    ${p && whList.length > 1 ? `<p class="hint">Existencias: ${whList.map((w) => `${esc(w.code || w.name)} <b>${qty(store.stockIn(p, w.id))}</b>`).join(" · ")} · total <b>${qty(p.stockActual)}</b></p>` : ""}
    ${p ? `<p class="hint">Stock actual: <b>${qty(p.stockActual)}</b>. Los cambios de precio/comisión se guardan en el historial del día.</p>` : ""}
    <div class="row mt14"><button class="btn">Guardar</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button>
      ${p ? `<button type="button" class="btn danger ml-auto" data-del-product="${p.id}">Enviar a papelera</button>` : ""}</div>`, "productForm", `data-id="${p?.id || ""}"`);
  ui.pendingImage = undefined;
}

function movementModal(m = null, productId = null, prefill = {}) {
  const products = store.activeProducts();
  const whs = store.warehousesActive();
  const wid = m ? store.warehouseOf(m) : store.activeWarehouseId();
  const movementTypes = can(role(), "MOVEMENT_NON_SALE_CREATE") ? ["VENTA", "ENTRADA", "SALIDA"] : ["VENTA"];
  const x = m || {
    productId: productId || products[0]?.id, type: "VENTA", center: "TIENDA", quantity: 1,
    date: lastDataDate() > todayISO() ? lastDataDate() : todayISO(), notes: "", unitPriceUsd: "",
    domicilioCup: 0, warehouseId: wid, ...(prefill || {}),
  };
  modal(m ? "Modificar movimiento" : "Nuevo movimiento", `
    <label>PRODUCTO <input id="movProdSearch" placeholder="Filtrar productos…" autocomplete="off"></label>
    <select name="productId" id="movProd" size="6" class="prod-list" required>
      ${products.map((p) => `<option value="${p.id}" ${p.id === x.productId ? "selected" : ""}>${esc(p.name)} · ${qty(store.stockIn(p, wid))} en ${esc(store.warehouseById(wid)?.code || "")} · total ${qty(p.stockActual)} · ${usd(p.precioVentaUsd)}</option>`).join("")}
    </select>
    <div class="form-grid">
      <label>MOVIMIENTO<select name="type">${movementTypes.map((t) => `<option ${x.type === t ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>TIPO<select name="center">${["TIENDA", "GESTOR", "MOV"].map((t) => `<option ${x.center === t ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>ALMACÉN<select name="warehouseId">${whs.map((w) => `<option value="${w.id}" ${w.id === x.warehouseId ? "selected" : ""}>${esc(w.name)}</option>`).join("")}</select></label>
      <label>CANTIDAD <input name="quantity" type="number" step="any" min="0" value="${x.quantity}" required></label>
      <label>Fecha <input name="date" type="date" value="${x.date}" required max="${todayISO()}"></label>
      <label>Precio unitario <small>USD (vacío = lista)</small><input name="unitPriceUsd" type="number" step="any" min="0" value="${m ? x.unitPriceUsd : ""}"></label>
      <label>Domicilio <small>CUP</small><input name="domicilioCup" type="number" step="any" min="0" value="${x.domicilioCup || 0}"></label>
    </div>
    <label>Observación <input name="notes" value="${esc(x.notes || "")}"></label>
    <p class="hint">Importe = cantidad × precio (solo VENTA). Comisión = cantidad × comisión del producto. No se permite stock negativo.</p>
    <div class="row mt14"><button class="btn">${m ? "Guardar cambios" : "Registrar"}</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button>
      ${m ? `<button type="button" class="btn danger ml-auto" data-del-mov="${m.id}">Enviar a papelera</button>` : ""}</div>`, "movForm", `data-id="${m?.id || ""}"`);
}

function rateModal(r = null) {
  const x = r || { currency: "USD", rate: "", date: todayISO(), note: "" };
  modal(r ? "Modificar tasa" : "Registrar tasa de cambio", `
    <div class="form-grid">
      <label>Moneda<input name="currency" list="curList" value="${esc(x.currency)}" required><datalist id="curList">${CURRENCIES.map((c) => `<option>${c}</option>`).join("")}</datalist></label>
      <label>Valor en CUP<input name="rate" type="number" step="any" value="${x.rate}" required></label>
      <label>Fecha<input name="date" type="date" value="${x.date}" required max="${todayISO()}"></label>
      <label>Nota<input name="note" value="${esc(x.note || "")}"></label>
    </div>
    <p class="hint">Si ya existe una tasa para esa moneda y fecha, se actualiza y se conserva su valor anterior. La fecha es efectiva; la hora de registro usa el reloj de este dispositivo.</p>
    <div class="row mt14"><button class="btn">Guardar</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "rateForm", `data-id="${r?.id || ""}"`);
}

const ROLE_DESCRIPTIONS = {
  ADMINISTRADOR: "Administración completa; incluye restauración, reapertura, limpiezas y gestión de usuarios/licencias.",
  JEFE: "Supervisión y gestión de cuentas no administrativas; no crea, modifica ni recupera cuentas Administrador.",
  SUPERVISOR: "Supervisa operación, cierres, finanzas y auditoría; no administra usuarios, configuración, licencias ni restauraciones.",
  ECONOMICO: "Cuadres, cierres, tasas, informes, clientes/fiados, auditoría y Fichas IPV.",
  CONTADOR: "Informes y consultas financieras, cuadre editable, tasas, auditoría y Fichas IPV; no opera ventas ni cierra días.",
  AUDITOR: "Consulta de inventario, movimientos, cuadre, informes, auditoría e IPV; sin edición de operaciones.",
  ALMACENERO: "Catálogo, existencias, almacenes, importaciones, movimientos y clientes según el flujo de trabajo.",
  VENDEDOR: "Venta rápida, consulta de stock y almacenes, clientes/fiados e impresión de comprobantes.",
};

function userModal(u = null) {
  if (u?.role === "ADMINISTRADOR" && !allowed("WAREHOUSE_CLEAR")) return toast("Solo Administrador puede modificar esta cuenta.", "err");
  const roles = [...ROLE_ORDER].reverse().filter(r => r !== "ADMINISTRADOR" || allowed("WAREHOUSE_CLEAR"));
  const selectedRole = u?.role || "AUDITOR";
  modal(u ? "Editar usuario" : "Nuevo usuario", `
    <div class="form-grid">
      <label>Usuario <input name="username" required ${u ? `value="${esc(u.username)}" readonly` : ""}></label><label>Nombre <input name="displayName" required value="${esc(u?.displayName || "")}"></label>
      <label>Correo <input name="email" type="email" value="${esc(u?.email || "")}"></label>
      <label>Rol<select name="role" id="userRole">${roles.map((r) => `<option value="${r}" ${selectedRole === r ? "selected" : ""}>${ROLE_LABELS[r]}</option>`).join("")}</select></label>
      <label>${u ? "Nueva contraseña <small>(vacío = no cambiar)</small>" : "Contraseña"} <input name="password" type="password" ${u ? "" : "required"} autocomplete="new-password"></label>
      ${u ? "" : `<label>Pregunta <input name="securityQuestion" value="¿Ciudad de la tienda?"></label><label class="span-2">Respuesta <input name="answer"></label>`}
    </div>
    <div class="role-guide mt10" id="roleGuide" role="status">${esc(ROLE_DESCRIPTIONS[selectedRole])}</div>
    <details class="role-catalog mt8"><summary>Ver alcance de los 8 perfiles</summary><ul>${ROLE_ORDER.map((r) => `<li><b>${esc(ROLE_LABELS[r])}:</b> ${esc(ROLE_DESCRIPTIONS[r])}</li>`).join("")}</ul><p class="hint">Los permisos se aplican en Web, App y servidor. Asigna solo el acceso necesario para el puesto.</p></details>
    <div class="row mt14"><button class="btn">${u ? "Guardar" : "Crear"}</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "userForm", u ? `data-id="${u.id}"` : "");
}

function confirmModal(text, onYes) {
  ui.confirm = onYes;
  ui.modal = `<div class="modal-back" data-act="close-modal"><div class="modal small" role="dialog" aria-modal="true"><div class="h2">Confirmar</div><p>${text}</p><div class="row mt14"><button class="btn danger" data-act="confirm-yes">Sí, continuar</button><button class="btn ghost" data-act="close-modal">Cancelar</button></div></div></div>`;
  render();
}

/** Recarga estado + licencias + solicitudes + equipos tras generar o eliminar. */
async function reloadLicensePanel() {
  const st = await LicenseManager.fetchStatus();
  ui.license.status = st;
  ui.license.loading = false;
  ui.license.infoLoaded = false;
  if (st.valid && adminLicense()) {
    const r = await api("/license/info");
    if (!r.error) {
      ui.license.info = r;
      ui.license.requests = r.requests || [];
      ui.license.counts = r.requestCounts || null;
      ui.license.infoLoaded = true;
    }
  } else {
    ui.license.info = null;
    ui.license.requests = null;
    ui.license.counts = null;
  }
  render();
}

/* ============================ LEGAL (público, sin sesión) ============================ */
function legalView() {
  const doc = LEGAL_DOCS[ui.legalDoc] || LEGAL_DOCS.aviso;
  return `
    <a class="skip-link" href="#contenido">Saltar al contenido</a>
    <div class="legal-wrap">
      <header class="legal-head">
        <div class="brand-row"><img src="./public/icon-app.png" alt="" /><div><div class="eyebrow">NovaGest</div><div>Información legal</div></div></div>
        <button type="button" class="btn ghost small" data-act="legal-back">← Volver a la aplicación</button>
      </header>
      <div class="chips mv12" role="tablist" aria-label="Documentos legales">
        ${LEGAL_KEYS.map((k) => `<button type="button" role="tab" aria-selected="${ui.legalDoc === k}" class="chip ${ui.legalDoc === k ? "on" : ""}" data-legal-doc="${k}">${LEGAL_DOCS[k].title}</button>`).join("")}
      </div>
      <main class="card legal-doc" id="contenido">
        <h1>${doc.title}</h1>
        ${rellenarLegal(doc.body, ui.legalData || {})}
      </main>
      ${legalFooter(ui.legalData || {})}
      ${consentBanner()}
    </div>`;
}

/* ============================ FICHAS DE COSTO · IPV ============================
   Adaptado de yhquintero/IPV_Fichas-Costos: ficha versionada por producto,
   aprobación, rendimiento (comensales/copas), costo por ración, raciones
   posibles con el stock y Control IPV por período con código IPV-AAAA-NNNN. */
function fichaMoney(f, v) { return moneyIn(v, f?.currency || "USD"); }

function fichasView() {
  const canEdit = allowed("IPV_EDIT");
  const showTrash = ui.fichaShowTrash;
  const fichas = (showTrash ? (store.state.fichas || []).filter((f) => f.deletedAt) : store.activeFichas())
    .filter((f) => !ui.q || has(f.productName, ui.q) || has(f.status, ui.q))
    .sort((a, b) => String(a.productName).localeCompare(String(b.productName), "es") || b.version - a.version);
  const controls = (showTrash ? (store.state.ipvControls || []).filter((c) => c.deletedAt) : store.activeControls())
    .filter((c) => !ui.q || has(c.productName, ui.q) || has(c.code, ui.q) || has(c.period, ui.q))
    .sort((a, b) => String(b.period).localeCompare(String(a.period)) || (b.createdAt || 0) - (a.createdAt || 0));
  const tab = ui.fichaTab || "fichas";
  const sel = store.fichaById(ui.fichaSel);
  const approved = store.activeFichas().filter((f) => f.status === "Aprobada").length;
  const pending = store.activeControls().filter((c) => c.status === "Pendiente").length;
  const diffs = store.activeControls().filter((c) => c.status === "Con diferencias").length;
  return `
    <div class="kpis">
      ${kpi("Fichas de costo", String(store.activeFichas().length), `${approved} aprobadas`, "blue")}
      ${kpi("Controles IPV", String(store.activeControls().length), "por período AAAA-MM", "teal")}
      ${kpi("Pendientes de validar", String(pending), pending ? "valídalos en la pestaña Controles" : "ninguno pendiente", pending ? "gold" : "green")}
      ${kpi("Con diferencias", String(diffs), diffs ? "revisa la ficha vinculada" : "sin diferencias", diffs ? "red" : "green")}
    </div>
    <div class="chips mv14">
      <button class="chip ${tab === "fichas" ? "on" : ""}" data-ficha-tab="fichas">▤ Fichas de costo</button>
      <button class="chip ${tab === "controles" ? "on" : ""}" data-ficha-tab="controles">✓ Controles IPV</button>
      <button class="chip ${showTrash ? "on" : ""}" data-ficha-trash="1">${showTrash ? "← Volver" : "🗑 Papelera IPV"}</button>
    </div>
    ${ui.fichaEdit ? fichaEditor() : ""}
    ${tab === "controles" ? `
      <div class="card table-wrap flush"><table><thead><tr><th>Id</th><th>Código</th><th>Producto</th><th>Período</th><th class="r">Foto ficha</th><th class="r">Comprobado</th><th class="r">Diferencia</th><th>Estado</th>${canEdit ? "<th></th>" : ""}</tr></thead>
      <tbody>${controls.map((c, i) => `<tr>
        <td class="hint">${i + 1}</td><td class="mono"><strong>${esc(c.code)}</strong><div class="hint">ficha v${c.fichaVersion}</div></td>
        <td><strong>${esc(c.productName)}</strong></td><td>${esc(c.period)}</td>
        <td class="mono r">${moneyIn(c.snapshotTotal, c.currency)}</td><td class="mono r">${c.checkedAt ? moneyIn(c.checkedTotal, c.currency) : "—"}</td>
        <td class="mono r">${c.checkedAt ? moneyIn(Math.round(((c.checkedTotal || 0) - (c.snapshotTotal || 0)) * 100) / 100, c.currency) : "—"}</td>
        <td><span class="tag ${c.status === "Validado" ? "entrada" : c.status === "Con diferencias" ? "salida" : "gestor"}">${esc(c.status)}</span>${(c.validationMessages || []).map((m) => `<div class="hint">${m.type === "error" ? "⚠" : "✔"} ${esc(m.text)}</div>`).join("")}</td>
        ${canEdit ? `<td class="nowrap">${showTrash ? `<button class="btn ghost small" data-ficha-crestore="${c.id}">Restaurar control</button>` : `${c.status !== "Validado" ? `<button class="btn small" data-ficha-validate="${c.id}">Validar control</button>` : ""} <button class="icon-btn danger" data-ficha-cdel="${c.id}" title="Enviar el control a la papelera" aria-label="Enviar el control ${esc(c.code)} a la papelera">🗑</button>`}</td>` : ""}
      </tr>`).join("") || `<tr><td colspan="9" class="empty">Aún no hay controles IPV. Aprueba una ficha y crea su control desde la pestaña «Fichas de costo».</td></tr>`}</tbody></table></div>
      <p class="hint mt10">El control guarda una <b>foto</b> de la ficha al crearse (código IPV-AAAA-NNNN). «Validar control» comprueba que la ficha siga aprobada y que las sumas coincidan; no modifica existencias.</p>
    ` : `
      <div class="card table-wrap flush"><table><thead><tr><th>Id</th><th>Producto / servicio</th><th>Versión</th><th>Estado</th><th>Rendimiento</th><th class="r">Costo total</th><th class="r">Costo por ración</th><th class="r">Raciones posibles</th>${canEdit ? "<th></th>" : ""}</tr></thead>
      <tbody>${fichas.map((f, i) => { const sv = store.fichaServings(f); return `<tr>
        <td class="hint">${i + 1}</td>
        <td><button type="button" class="linklike" data-ficha-sel="${f.id}"><strong>${esc(f.productName)}</strong></button><div class="hint">${(f.items || []).length} componentes · vigente desde ${esc(f.validFrom || "")}</div></td>
        <td class="mono">v${f.version}</td>
        <td><span class="tag ${f.status === "Aprobada" ? "entrada" : "gestor"}">${esc(f.status)}</span></td>
        <td>${esc(String(f.yieldQty))} ${esc(f.yieldUnit || "unidad")}</td>
        <td class="mono r"><b>${fichaMoney(f, f.totalCost)}</b></td>
        <td class="mono r">${fichaMoney(f, store.fichaCostPerServing(f))}</td>
        <td class="mono r">${sv.servings}${sv.limitedBy ? `<div class="hint">limita: ${esc(sv.limitedBy)}</div>` : ""}</td>
        ${canEdit ? `<td class="nowrap">${showTrash ? `<button class="btn ghost small" data-ficha-restore="${f.id}">Restaurar ficha</button>` : `
          <button class="btn ghost small" data-ficha-sel="${f.id}">Ver ficha</button>
          ${f.status === "Borrador" ? `<button class="btn ghost small" data-ficha-edit="${f.id}">Editar ficha</button><button class="btn small" data-ficha-approve="${f.id}">Aprobar ficha</button>` : `<button class="btn ghost small" data-ficha-version="${f.id}">Nueva versión</button><button class="btn small" data-ficha-control="${f.id}">Crear control IPV</button>`}
          <button class="icon-btn danger" data-ficha-del="${f.id}" title="Enviar la ficha a la papelera" aria-label="Enviar la ficha de ${esc(f.productName)} a la papelera">🗑</button>`}</td>` : ""}
      </tr>`; }).join("") || `<tr><td colspan="9" class="empty">Aún no hay fichas de costo. Crea la primera: elige un producto, añade sus insumos y define cuántas raciones rinde.</td></tr>`}</tbody></table></div>
      ${canEdit && !showTrash ? `<div class="row mt12"><button class="btn" data-act="new-ficha">＋ Nueva ficha de costo</button></div>` : ""}
      ${sel && !sel.deletedAt ? fichaDetail(sel) : ""}
      <p class="hint mt10">Los componentes son productos del propio inventario (su costo se copia al guardar: queda como foto y no cambia si luego cambia el precio). El importe se guarda en la moneda de la ficha (USD o CUP). Las «raciones posibles» usan el stock total de todos los almacenes. Este cálculo ayuda a elaborar la Ficha de Costo; no sustituye la normativa oficial de precios que aplique a su actividad.</p>
    `}`;
}

function fichaDetail(f) {
  const sv = store.fichaServings(f);
  const rate = store.rateOn("USD");
  return `<div class="card mt14">
    <div class="card-h"><span class="k">Ficha de ${esc(f.productName)} · v${f.version}</span><span class="tag ${f.status === "Aprobada" ? "entrada" : "gestor"}">${esc(f.status)}</span></div>
    <div class="kpis mini">
      ${kpi("Costo total", fichaMoney(f, f.totalCost), `lote de ${esc(String(f.yieldQty))} ${esc(f.yieldUnit || "unidad")}`)}
      ${kpi("Costo por ración", fichaMoney(f, store.fichaCostPerServing(f)), `por ${esc(f.yieldUnit || "unidad")}`)}
      ${kpi("Raciones posibles", String(sv.servings), sv.limitedBy ? `limita: ${esc(sv.limitedBy)}` : "con el stock actual")}
      ${kpi("Equivalente orientativo", f.currency === "CUP" ? moneyIn(Math.round(((f.totalCost || 0) / (rate || 1)) * 100) / 100, "USD") : moneyIn(Math.round((f.totalCost || 0) * (rate || 0) * 100) / 100, "CUP"), "a la tasa CUP/USD del día")}
    </div>
    ${sv.shortages.length ? `<div class="banner" role="alert">Falta stock para una ración completa de: ${sv.shortages.map((s) => `${esc(s.description)} (hay ${s.stock}, hace falta ${s.required} por ración)`).join(" · ")}</div>` : ""}
    <div class="table-wrap"><table><thead><tr><th>Id</th><th>Componente</th><th class="r">Cantidad</th><th>Unidad</th><th class="r">Costo unitario</th><th class="r">Subtotal</th><th class="r">Existencias</th></tr></thead>
    <tbody>${(f.items || []).map((it, i) => { const p = it.materialId ? store.state.products.find((x) => x.id === it.materialId) : null; return `<tr><td class="hint">${i + 1}</td><td><strong>${esc(it.description)}</strong>${p ? "" : `<div class="hint">línea libre</div>`}</td><td class="mono r">${esc(String(it.quantity))}</td><td>${esc(it.unit || "")}</td><td class="mono r">${moneyIn(it.unitCost, f.currency)}</td><td class="mono r">${moneyIn(Math.round(it.quantity * it.unitCost * 100) / 100, f.currency)}</td><td class="mono r">${p ? esc(String(p.stockActual)) : "—"}</td></tr>`; }).join("")}</tbody></table></div>
    ${f.observations ? `<p class="hint mt8">${esc(f.observations)}</p>` : ""}
    <div class="row mt10"><button class="btn gold small" data-act="print">Imprimir / PDF de la ficha</button></div>
  </div>`;
}

/** Editor en línea (no modal) para no perder líneas al re-renderizar. */
function fichaEditor() {
  const e = ui.fichaEdit;
  const products = store.activeProducts();
  return `<form class="card mb14" id="fichaForm">
    <div class="card-h"><span class="k">${e.id ? `Editar ficha v${e.version || ""}` : "Nueva ficha de costo"}</span><span class="tag mov">${e.id ? "Borrador" : "Nueva"}</span></div>
    <div class="form-grid">
      <label class="span-2">Producto o servicio
        <select name="productId" id="fichaProduct" required>
          <option value="">— Elige un producto —</option>
          ${products.map((p) => `<option value="${p.id}" ${e.productId === p.id ? "selected" : ""}>${esc(p.name)} · costo ${usd(p.precioCostoUsd)} · stock ${p.stockActual}</option>`).join("")}
        </select></label>
      <label>Moneda de la ficha
        <select name="currency" id="fichaCurrency"><option value="USD" ${e.currency !== "CUP" ? "selected" : ""}>USD</option><option value="CUP" ${e.currency === "CUP" ? "selected" : ""}>CUP</option></select></label>
      <label>Vigente desde <input name="validFrom" type="date" value="${esc(e.validFrom || todayISO())}"></label>
      <label>Rendimiento del lote (cantidad) <input name="yieldQty" type="number" step="any" min="0" value="${e.yieldQty ?? 1}" required></label>
      <label>Rendimiento (unidad: comensales, copas…) <input name="yieldUnit" value="${esc(e.yieldUnit || "unidad")}" maxlength="30"></label>
      <label class="span-2">Observaciones <input name="observations" value="${esc(e.observations || "")}" maxlength="1000"></label>
    </div>
    <details class="card ficha-regulatory mt12" open>
      <summary><b>Datos para evaluación de precio y trazabilidad normativa</b><span class="hint"> · configurable según actor y actividad</span></summary>
      <p class="hint">Referencia de trabajo: Resolución 148/2023 MFP. Estos campos documentan el expediente; no calculan topes ni certifican cumplimiento. Verifica vigencia, excepciones y norma aplicable con especialista.</p>
      <div class="form-grid">
        <label>Tipo de actor / régimen <input name="regActorType" value="${esc(e.regulatory?.actorType || "")}" placeholder="Entidad estatal, TCP, MIPYME…" maxlength="80"></label>
        <label>Actividad económica <input name="regActivity" value="${esc(e.regulatory?.activity || "")}" placeholder="Producción, servicio, gastronomía…" maxlength="120"></label>
        <label>Método de formación del precio <input name="regPricingMethod" value="${esc(e.regulatory?.pricingMethod || "")}" placeholder="Gastos, correlación u otro" maxlength="80"></label>
        <label>Referencia de autorización / excepción <input name="regAuthorization" value="${esc(e.regulatory?.authorizationReference || "")}" maxlength="300"></label>
        <label class="span-2">Comparables y fuentes de precio <textarea name="regComparators" rows="2" maxlength="1000" placeholder="Producto/servicio comparable, fuente, fecha y parámetros de comparación">${esc(e.regulatory?.comparatorEvidence || "")}</textarea></label>
        <label>Revisado por <input name="regReviewedBy" value="${esc(e.regulatory?.reviewedBy || "")}" maxlength="120"></label>
        <label>Fecha de revisión <input name="regReviewedAt" type="date" value="${esc(e.regulatory?.reviewedAt || "")}"></label>
      </div>
    </details>
    <div class="fs">Componentes / insumos</div>
    <div id="fichaItems">
      ${e.items.map((it, i) => `<div class="row ficha-item mt8">
        <label class="flex2 m0">Componente ${i + 1}
          <select data-fitem="materialId" data-i="${i}"><option value="">— Línea libre —</option>${products.map((p) => `<option value="${p.id}" ${it.materialId === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>
        <label class="flex2 m0">Descripción <input data-fitem="description" data-i="${i}" value="${esc(it.description || "")}" required></label>
        <label class="flex1 m0">Cantidad <input data-fitem="quantity" data-i="${i}" type="number" step="any" min="0" value="${it.quantity ?? ""}" required></label>
        <label class="flex1 m0">Unidad <input data-fitem="unit" data-i="${i}" value="${esc(it.unit || "unidad")}"></label>
        <label class="flex1 m0">Costo unitario <input data-fitem="unitCost" data-i="${i}" type="number" step="any" min="0" value="${it.unitCost ?? ""}" required></label>
        <button type="button" class="icon-btn danger" data-ficha-delitem="${i}" title="Quitar componente ${i + 1}" aria-label="Quitar componente ${i + 1}">✕</button>
      </div>`).join("")}
    </div>
    <div class="row mt12">
      <button type="button" class="btn ghost small" data-act="ficha-add-item">＋ Añadir componente</button>
      <button class="btn">Guardar ficha de costo</button>
      <button type="button" class="btn ghost" data-act="ficha-cancel">Cancelar</button>
    </div>
    <p class="hint">Al elegir un producto, su descripción, unidad y costo actual se copian a la línea (puedes corregirlos: quedan como foto en la ficha). Si la moneda es CUP, el costo sugerido convierte el costo USD a la tasa del día y también queda como foto editable.</p>
  </form>`;
}

/** Lee el editor en línea al estado ui.fichaEdit (antes de re-renderizar). */
function readFichaEditor() {
  const form = $("#fichaForm");
  if (!form || !ui.fichaEdit) return;
  const fd = new FormData(form);
  ui.fichaEdit.productId = String(fd.get("productId") || "");
  ui.fichaEdit.currency = String(fd.get("currency") || "USD");
  ui.fichaEdit.validFrom = String(fd.get("validFrom") || todayISO());
  ui.fichaEdit.yieldQty = Number(fd.get("yieldQty")) || 1;
  ui.fichaEdit.yieldUnit = String(fd.get("yieldUnit") || "unidad");
  ui.fichaEdit.observations = String(fd.get("observations") || "");
  ui.fichaEdit.regulatory = {
    actorType: String(fd.get("regActorType") || ""), activity: String(fd.get("regActivity") || ""),
    pricingMethod: String(fd.get("regPricingMethod") || ""), comparatorEvidence: String(fd.get("regComparators") || ""),
    authorizationReference: String(fd.get("regAuthorization") || ""), reviewedBy: String(fd.get("regReviewedBy") || ""),
    reviewedAt: String(fd.get("regReviewedAt") || ""),
  };
  form.querySelectorAll("[data-fitem]").forEach((el) => {
    const it = ui.fichaEdit.items[+el.dataset.i];
    if (!it) return;
    const k = el.dataset.fitem;
    it[k] = k === "quantity" || k === "unitCost" ? (el.value === "" ? "" : Number(el.value)) : el.value;
  });
}

/* ============================ RENDER ============================ */
function page() {
  const views = { operations: operationsView, finanzas: finanzasView, margins: marginsView, forecast: forecastView, monthly: monthlyView, verificar: verifyView, license: licenseManageView, pos: posView, customers: customersView, suppliers: suppliersView, contracts: contractsView, analytics: analyticsView, fichas: fichasView, inventory: inventoryView, services: servicesView, warehouses: warehousesView, importValues: importValuesView, movements: movementsView, cuadre: cuadreView, weekly: weeklyView, reports: reportsView, history: historyView, finance: financeView, trash: trashView, users: usersView, audit: auditView, backup: backupView, settings: settingsView };
  return (views[ui.route] || homeView)();
}

async function checkLicenseFirst() {
  if (ui.license.status?.valid) return true;
  if (ui.license.loading) {
    ui.license.status = await LicenseManager.fetchStatus();
    ui.license.loading = false;
  }
  return !!ui.license.status?.valid;
}

/** Valores dinámicos sin atributos style (CSP sin 'unsafe-inline'):
 * se marcan con data-w/data-h/data-p y se aplican por CSSOM tras pintar. */
function hydrateStyles(root = document) {
  root.querySelectorAll("[data-w]").forEach((e) => { e.style.width = `${e.dataset.w}%`; });
  root.querySelectorAll("[data-h]").forEach((e) => { e.style.height = `${e.dataset.h}%`; });
  root.querySelectorAll("[data-p]").forEach((e) => { e.style.setProperty("--p", e.dataset.p); });
}

function render() {
  clearCoach();
  rememberSidebarScroll();
  applyTheme();
  pintarKiosco();
  // Páginas legales: públicas, también sin licencia ni sesión.
  if (ui.route === "legal") {
    if (ui.legalData === null) fetchLegal().then(() => { if (ui.route === "legal") render(); });
    app.innerHTML = legalView();
    ensureClicks();
    window.scrollTo(0, 0);
    return;
  }
  // Conserva foco y cursor (arregla el buscador que perdía el foco al escribir).
  const activeEl = document.activeElement;
  const focusId = activeEl?.id;
  const selStart = activeEl?.selectionStart, selEnd = activeEl?.selectionEnd;
  const scroll = $(".content")?.scrollTop;
  // LICENCIA DE USO: verificación obligatoria siempre primero
  if (ui.license.loading) {
    app.innerHTML = `<div class="login-wrap"><div class="login-hero"><div class="eyebrow">Verificando licencia…</div><h1>NovaGest</h1><p>Comprobando licencia de uso antes de permitir el acceso.</p></div><div class="login-panel"><div class="login-card"><div class="loader"></div><p class="hint">Conectando con el servidor…</p></div></div></div>`;
    // Lanza verificación async
    LicenseManager.fetchStatus().then((st) => {
      ui.license.status = st;
      ui.license.loading = false;
      render();
    });
    return;
  }
  if (!ui.license.status?.valid) {
    app.innerHTML = licenseView();
    bindLicense();
    ensureClicks();
    return;
  }
  if (store.maintenance?.enabled && store.state.session && (store.state.session.role !== "ADMINISTRADOR" || !ui.maintenanceEntered)) {
    app.innerHTML = maintenanceGateMarkup();
    ensureClicks(); return;
  }
  if (!store.state.session) { clearCoach(true); app.innerHTML = loginView(); bindLogin(); ensureClicks(); return; }
  if (store.clearConflictPending) {
    const avisoCola = store.clearConflictSnapshot
      ? '<p class="banner">No se pudo guardar la cola en el navegador. Descárguela antes de cerrar o recargar esta página.</p>'
      : "";
    app.innerHTML = '<div class="login-wrap"><div class="login-card"><h1>Cambios pendientes de revisión</h1><p>Este navegador tiene cambios anteriores a una limpieza de almacén. No se han aplicado ni fusionado para evitar recuperar inventario borrado. Descárguelos y revíselos con el administrador antes de continuar.</p><p>El archivo contiene datos sensibles: guárdelo en un lugar seguro. Descartar borra la cola local, no cambia el servidor y no se puede deshacer.</p>' + avisoCola + '<div class="row"><button class="btn" data-act="clear-conflict-download">Descargar cambios pendientes</button><button class="btn danger" data-act="clear-conflict-discard">Descartar y continuar</button></div></div></div>';
    ensureClicks();
    return;
  }
  if (!allowed(routes[ui.route]?.perm)) ui.route = "home";
  // Administradores: una consulta por sesión para avisar de las solicitudes pendientes en el botón 🔐
  if (!ui.license.infoTried && adminLicense()) { ui.license.infoTried = true; loadLicenseInfo(); }
  const formVals = {};
  document.querySelectorAll(".modal input, .modal select").forEach((el) => { if (el.name && el.type !== "file") formVals[el.name] = el.value; });
  const hadModal = !!$(".modal");
  const modalScroll = $(".modal")?.scrollTop;
  const resetStatus = $("#resetApprovalStatus")?.textContent;
  // El centro puede redibujarse por sincronización; no perder un formulario en curso.
  const operationsDraft = {};
  if (ui.route === "operations") {
    for (const id of ["maintenanceReason", "maintenanceStarts", "maintenanceEnds", "maintenanceMessage"]) {
      const el = document.getElementById(id);
      if (el) operationsDraft[id] = el.value;
    }
    operationsDraft.details = [...document.querySelectorAll(".content details")].map(el => el.open);
  }
  app.innerHTML = shell(page());
  if (ui.route === "finanzas") montarFinanzas($("#fin-root")); // apartado «Económico y financiero» dentro de la app
  else ocultarNumerosBancarios();
  restoreSidebarScroll($(".rail nav"));
  hydrateStyles(app);
  if (hadModal && ui.modal) {
    document.querySelectorAll(".modal input, .modal select").forEach((el) => { if (el.name in formVals) el.value = formVals[el.name]; });
    if ($(".modal") && modalScroll != null) $(".modal").scrollTop = modalScroll;
    if ($("#resetApprovalStatus") && resetStatus != null) $("#resetApprovalStatus").textContent = resetStatus;
  }
  for (const [id, value] of Object.entries(operationsDraft)) {
    if (id === "details") document.querySelectorAll(".content details").forEach((el, i) => { el.open = !!value[i]; });
    else if (document.getElementById(id)) document.getElementById(id).value = value;
  }
  if (scroll) { const c = $(".content"); if (c) c.scrollTop = scroll; }
  if (focusId) {
    const el = document.getElementById(focusId);
    if (el) { el.focus(); try { if (selStart != null) el.setSelectionRange(selStart, selEnd); } catch {} }
  }
  applyTips(app);
  if (!ui.modal) mountCoach(role(), navTo, ui.route);
  pinModalBars(app);
  if (ui._lastRoute !== ui.route) { ui._lastRoute = ui.route; animateCounters(app); $(".content")?.classList.add("enter"); }
  // W-09: al cerrar un diálogo, el foco vuelve a quien lo abrió.
  if (ui._hadModal && !ui.modal) {
    const opener = ui.modalReturn;
    ui.modalReturn = null;
    opener?.focus?.();
  }
  ui._hadModal = !!ui.modal;
  bindApp();
  // Accesibilidad: al abrir un modal, el foco pasa a su primer campo editable.
  if (ui.modal) {
    const m = $(".modal");
    const ae = document.activeElement;
    if (m && m.contains && (!ae || !m.contains(ae))) {
      const first = m.querySelector?.("[autofocus], input:not([type=hidden]):not([readonly]):not([type=file]), select, textarea")
        || m.querySelector?.("button:not([disabled]), [href], [tabindex]:not([tabindex='-1'])");
      if (first && first !== ae) first.focus?.();
    }
  }
  if (!tourSeen() && !ui.modal && !document.querySelector(".tour") && innerWidth > 860) setTimeout(() => { if (!tourSeen() && !ui.modal && !store.maintenance?.enabled && ui.route !== "operations" && !document.querySelector(".tour")) startTour(); }, 400);
  maybeNotifyAlerts();
}

/**
 * Órdenes de venta escritas en el buscador (W-04).
 *
 * Devuelve una fila de resultado por cada orden válida («vender arroz 2»), con su
 * aviso si el producto no existe, el día está cerrado o no hay existencia.
 */
function paletteCommands(texto) {
  if (!allowed("MOVEMENT_CREATE")) return [];
  const plan = quickSalePlan(texto, store.activeProducts());
  if (!plan) return [];
  if (!plan.ok) return [{ icon: "⚠", label: plan.error, hint: "Sin coincidencia", run: () => toast(plan.error, "err") }];
  const fecha = ui.posDate || todayISO();
  const cerrado = store.isClosed(fecha);
  const almacen = store.activeWarehouseId();
  const hay = store.stockIn(plan.product, almacen);
  const falta = plan.qty > hay;
  const motivo = cerrado
    ? `El ${formatDate(fecha)} está cerrado: no se puede vender.`
    : falta
      ? `Solo hay ${qty(hay)} de ${plan.product.name} en «${store.warehouseName(almacen)}».`
      : "";
  const total = Math.round(plan.qty * plan.product.precioVentaUsd * 100) / 100;
  return [{
    icon: motivo ? "⚠" : "🛒",
    label: motivo || `${quickSaleLabel(plan)} · ${usd(total)}`,
    hint: motivo ? "No se puede vender" : "Venta rápida · Enter",
    run: () => (motivo ? toast(motivo, "err") : ejecutarVentaRapida(plan)),
  }];
}

/** Registra la venta pedida desde el buscador, con las mismas reglas que la pantalla de venta. */
function ejecutarVentaRapida(plan) {
  const fecha = ui.posDate || todayISO();
  const r = store.posCheckout(
    [{ productId: plan.product.id, qty: plan.qty, price: plan.product.precioVentaUsd }],
    { date: fecha, center: ui.posCenter || "TIENDA", domicilioCup: 0, warehouseId: store.activeWarehouseId(), paymentType: "CONTADO", customerId: "", dueDate: "" },
  );
  if (r.error) return toast(r.error, "err");
  ui.lastSaleIds = r.movementIds || [];
  announce(`Venta registrada: ${quickSaleSummary(plan, r.total)}`);
  confetti(`<b>Venta registrada en este equipo</b><span>${esc(quickSaleSummary(plan, r.total))} · revisa la sincronización</span>`);
  const dia = store.activeMovements().filter((m) => m.date === fecha && m.type === "VENTA").reduce((a, m) => a + m.importeUsd, 0);
  const meta = store.state.settings.goalDaily;
  if (meta && dia >= meta && dia - r.total < meta) setTimeout(() => confetti(`<b>🏆 ¡Meta diaria cumplida!</b><span>${usd(dia)}</span>`), 1200);
  render();
}

/* ===================== W-21 · Búsqueda global (Ctrl + K) =====================
 * Un solo índice con lo que la persona busca a diario: productos (con su código de
 * barras), clientes y su deuda, movimientos de los últimos días, fichas de costo,
 * almacenes, secciones y acciones. Se arma **al abrir la paleta**, así que siempre
 * está al día después de vender o de crear un producto.
 */
const BUSQUEDA_MAX_MOVIMIENTOS = 600;

/** Índice en memoria mientras la paleta está abierta (se rehace en cada apertura). */
let cacheIndice = null;

/** Índice plano de todo lo buscable, con la forma que espera `search.js`. */
function indiceGlobal() {
  if (cacheIndice) return cacheIndice;
  const wid = store.activeWarehouseId();
  const productos = store.activeProducts().map((p) => ({
    id: p.id, label: p.name,
    detail: `${qty(store.stockIn(p, wid))} uds · ${usd(p.precioVentaUsd)}`,
    extra: [p.barcode, p.category, p.codigo, p.notes].filter(Boolean).join(" "),
    ref: p,
  }));
  const clientes = store.activeCustomers().map((c) => {
    const debe = store.customerBalance(c.id);
    return {
      id: c.id, label: c.name,
      detail: debe > 0 ? `Debe ${usd(debe)}` : (c.phone || "al día"),
      extra: [c.phone, c.email, c.address, c.notes].filter(Boolean).join(" "),
      ref: c,
    };
  });
  const movimientos = store.activeMovements()
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, BUSQUEDA_MAX_MOVIMIENTOS)
    .map((m) => ({
      id: m.id, label: `${m.type} · ${m.productName}`,
      detail: `${formatDate(m.date)} · ${m.type === "VENTA" ? usd(m.importeUsd) : qty(m.quantity)}`,
      extra: [m.customerName, m.center, m.notes].filter(Boolean).join(" "),
      ref: m,
    }));
  const fichas = store.activeFichas().map((f) => ({
    id: f.id, label: `${f.productName} v${f.version}`,
    detail: [f.code, f.status].filter(Boolean).join(" · "),
    extra: f.notes || "", ref: f,
  }));
  const almacenes = store.warehousesActive().map((w) => ({
    id: w.id, label: w.name, detail: w.code || "almacén",
    extra: w.address || "", ref: w,
  }));
  const secciones = Object.entries(routes)
    .filter(([, r]) => allowed(r.perm) && !r.hidden)
    .map(([k, r]) => ({ id: k, label: `Ir a ${r.title}`, detail: r.group, extra: (NAV_TIPS[k] || ""), ref: k }));
  const acciones = [
    allowed("INVENTORY_EDIT") && { id: "new-product", label: "Nuevo producto", detail: "Acción · N", extra: "crear alta" },
    allowed("MOVEMENT_CREATE") && { id: "new-movement", label: "Nuevo movimiento", detail: "Acción · M", extra: "venta entrada salida" },
    allowed("WAREHOUSE_EDIT") && { id: "new-warehouse", label: "Nuevo almacén", detail: "Acción", extra: "crear" },
    allowed("VALUES_IMPORT") && { id: "import-values", label: "Importar valores a un almacén", detail: "Acción", extra: "excel pegar" },
    { id: "theme", label: "Cambiar tema", detail: "Acción", extra: "claro oscuro automático" },
    { id: "tour", label: "Ver la guía de uso", detail: "Ayuda", extra: "tutorial" },
  ].filter(Boolean);
  cacheIndice = construirIndice({ producto: productos, cliente: clientes, movimiento: movimientos, ficha: fichas, almacen: almacenes, seccion: secciones, accion: acciones });
  return cacheIndice;
}

/** Convierte una entrada del índice en la fila que pinta la paleta. */
function filaBusqueda(entrada, texto) {
  const icono = GRUPO_POR_TIPO[entrada.kind]?.icon || "•";
  return {
    icon: icono,
    html: resaltarHTML(entrada.label, texto),
    detailHTML: entrada.detail ? resaltarHTML(entrada.detail, texto) : "",
    run: () => abrirResultado(entrada),
  };
}

/** Qué hace Enter sobre cada tipo de resultado. */
function abrirResultado(entrada) {
  const ref = entrada.ref;
  if (entrada.kind === "producto") {
    if (allowed("INVENTORY_EDIT")) { productModal(ref); ui.route = "inventory"; render(); }
    else { navTo("inventory"); ui.q = ref.name; render(); }
  } else if (entrada.kind === "cliente") {
    navTo("customers"); ui.custTab = "clientes"; ui.q = ref.name; render();
  } else if (entrada.kind === "movimiento") {
    navTo("movements"); ui.movDate = ref.date; ui.filter = "TODOS"; ui.q = ref.productName; render();
  } else if (entrada.kind === "ficha") {
    navTo("fichas"); ui.fichaTab = "fichas"; ui.fichaSel = ref.id; render();
  } else if (entrada.kind === "almacen") {
    store.setActiveWarehouse(ref.id); ui.cart = [];
    navTo("inventory"); toast(`Almacén en uso: ${ref.name}`, "ok");
  } else if (entrada.kind === "seccion") {
    navTo(ref);
  } else if (entrada.kind === "accion") {
    if (ref === "tour") return startTour();
    runAct(ref);
  }
}

/** Grupos de la paleta: con texto busca en todo; vacío enseña secciones y acciones. */
function gruposBusqueda(texto) {
  const indice = indiceGlobal();
  const q = String(texto || "").trim();
  const r = q ? buscarGlobal(indice, q, { limiteTotal: 24 })
    : agruparEntradas(indice.filter((e) => e.kind === "seccion" || e.kind === "accion"), { limiteTotal: 12 });
  return r.grupos.map((g) => ({
    title: g.title,
    icon: g.icon,
    items: g.items.map(({ entrada }) => filaBusqueda(entrada, q)),
  }));
}

function paletteCtx() {
  cacheIndice = null;              // datos frescos en cada apertura
  return {
    groups: gruposBusqueda,
    commands: paletteCommands,
    footer: (texto) => (String(texto || "").trim()
      ? pieDeBusqueda(buscarGlobal(indiceGlobal(), texto, { limiteTotal: 24 }))
      : "Escribe para buscar en todo el negocio · ↑↓ navegar · Enter abrir · Esc cerrar"),
  };
}
function runAct(a) {
  if (a === "new-service") { if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede administrar servicios.", "err"); serviceModal(); render(); }
  else if (a === "new-product") { productModal(null); render(); }
  else if (a === "new-movement") { movementModal(); render(); }
  else if (a === "new-warehouse") { warehouseModal(); ui.route = "warehouses"; render(); }
  else if (a === "import-values") { const st = ivState(); st.warehouseId = store.activeWarehouseId(); ui.route = "importValues"; render(); }
  else if (a === "theme") { const sig = nextTheme(store.state.settings.theme); toast(`Tema: ${themeLabel(sig)}`, "ok", false); store.saveSettings({ theme: sig }); }
}

document.addEventListener("keydown", (e) => {
  if (!store.state.session || store.clearConflictPending) return;
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(paletteCtx()); return; }
  if (e.key === "Escape" && ui.modal) { ui.modal = null; render(); return; }
  // W-08: con Escape se sale de la pantalla completa; si ya no hay pantalla completa, del modo mostrador.
  if (e.key === "Escape" && kioscoActivo() && !document.fullscreenElement) { setKiosco(false); render(); return; }
  // Foco atrapado dentro del modal: con Tab no se debe llegar al contenido de detrás.
  // (render() ya enfoca el primer campo al abrirlo; esto cierra el círculo.)
  if (e.key === "Tab" && ui.modal) {
    const modal = document.querySelector(".modal");
    if (modal) {
      const focusables = [...modal.querySelectorAll(
        'a[href], button:not([disabled]), input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )].filter((el) => el.offsetParent !== null);
      if (focusables.length) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (!modal.contains(active)) { e.preventDefault(); first.focus(); return; }
        if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); return; }
        if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); return; }
      }
    }
  }
  if (typing || ui.modal || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "/") { const s = $("#globalSearch"); if (s) { e.preventDefault(); s.focus(); } }
  else if (e.key === "n" && allowed("INVENTORY_EDIT")) runAct("new-product");
  else if (e.key === "m" && allowed("MOVEMENT_CREATE")) runAct("new-movement");
  else if (e.key === "?") startTour();
});

/** Campos compartidos por la tarjeta de solicitud (acceso, Ajustes y panel). */
function bindLicenseInputs() {
  $("#licReqName")?.addEventListener("input", (e) => { ui.license.reqName = e.target.value; });
  $("#licReqPhone")?.addEventListener("input", (e) => { ui.license.reqPhone = e.target.value; });
  $("#licConsent")?.addEventListener("change", (e) => {
    ui.license.reqConsent = e.target.checked;
    const btn = $("#licWaBtn");
    if (btn) btn.disabled = !e.target.checked;
    const help = $("#licWaHelp");
    if (help) help.hidden = e.target.checked;
  });
}

function bindLicense() {
  ensureClicks();
  bindLicenseInputs();
  $("#licenseKey")?.addEventListener("input", (e) => {
    ui.license.key = e.target.value;
  });
  $("#licenseForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const key = String(fd.get("license_key") || "").trim();
    if (!key) return toast("Pegue la clave de licencia.", "err");
    ui.license.activating = true;
    ui.license.error = null;
    render();
    const r = await LicenseManager.activate(key);
    ui.license.activating = false;
    if (r.ok) {
      ui.license.status = await LicenseManager.fetchStatus();
      ui.license.key = "";
      ui.license.error = null;
      toast(r.alreadyActive ? "El servidor confirma una licencia activa válida. Puedes iniciar sesión; el mantenimiento continúa." : `Licencia activada · ${r.clientName} · ${r.type}`, "ok");
      // Si ya había sesión, recarga datos
      if (store.state.session) {
        await store.reload();
      }
      render();
    } else {
      ui.license.error = r.error;
      render();
    }
  });
}

function bindLogin() {
  ensureClicks();
  const password = document.getElementById("loginPassword");
  const updateCaps = e => { const hint = document.getElementById("loginCapsLock"); if (hint) hint.hidden = !e.getModifierState?.("CapsLock"); };
  password?.addEventListener("keydown", updateCaps);
  password?.addEventListener("keyup", updateCaps);
  password?.addEventListener("blur", () => { const hint = document.getElementById("loginCapsLock"); if (hint) hint.hidden = true; });
  bindLicenseInputs();
  // Si la licencia no es válida, no intenta login
  if (!ui.license.status?.valid) {
    bindLicense();
    return;
  }
  $("#loginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const err = $("#loginErr");
    if (ui.recover) {
      const username = fd.get("username");
      if (!ui.question) {
        ui.question = await store.question(username); ui.recUser = username; render();
        const inp = $("#loginForm input[name=username]"); if (inp) inp.value = username;
        return;
      }
      const pwErr = validatePassword(fd.get("newpass"));
      if (pwErr) { err.innerHTML = `<div class="error">${esc(pwErr)}</div>`; return; }
      const r = await store.resetPassword(username, fd.get("answer"), fd.get("newpass"), fd.get("code") || undefined);
      if (r.need2fa && !ui.recNeed2fa) { ui.recNeed2fa = true; render(); return; }
      if (r.error) err.innerHTML = `<div class="error">${esc(r.error)}</div>`;
      else { ui.recover = false; ui.question = null; ui.recNeed2fa = false; toast("Contraseña actualizada. Entra con la nueva.", "ok"); render(); }
      return;
    }
    const btn = e.target.querySelector("button.btn"); if (btn) { btn.disabled = true; btn.textContent = "Verificando…"; }
    const creds = ui.pending2fa || { u: fd.get("username") };
    const r = await store.login(creds.u, ui.pending2fa ? undefined : fd.get("password"), fd.get("code"), creds.challengeId);
    fd.delete("password");
    const passwordInput = e.target.querySelector('[name="password"]');
    if (passwordInput) passwordInput.value = "";
    ui.loginErr = r.error || null;
    if (r.need2fa) { ui.pending2fa = { u: creds.u, challengeId: r.challengeId }; render(); $("#code2fa")?.focus(); return; }
    ui.pending2fa = null;
    if (r.error) { render(); const inp = $("#loginForm input[name=username]"); if (inp) inp.value = creds.u; }
    else { ui.maintenanceEntered = false; ui.loginErr = null; ui._alertsNotified = false; lastActivity = Date.now(); render(); }
  });
}

function bindApp() {
  $("#tfaSetupConfirm")?.addEventListener("submit", e => { e.preventDefault(); $('[data-act="tfa-setup-confirm"]')?.click(); });
  $("#resetProjectForm")?.addEventListener("submit", e => e.preventDefault());
  ensureClicks();
  const contentScroller = $("#contenido");
  const scrollTopBtn = $("#scrollTopBtn");
  if (contentScroller && scrollTopBtn) {
    const syncScrollTopBtn = () => { scrollTopBtn.hidden = (contentScroller.scrollTop || 0) < 260; };
    contentScroller.addEventListener("scroll", syncScrollTopBtn, { passive: true });
    syncScrollTopBtn();
  }
  $("#rateChartSource")?.addEventListener("change", (e) => { ui.rateChartSource = e.target.value; render(); });
  $("#rateChartMode")?.addEventListener("change", (e) => { ui.rateChartMode = e.target.value === "changes" ? "changes" : "daily"; render(); });
  $("#dashboardRange")?.addEventListener("change", (e) => { ui.dashboardRange = e.target.value; render(); });
  $("#dashboardMetric")?.addEventListener("change", (e) => { ui.dashboardMetric = e.target.value; render(); });
  $("#dashboardType")?.addEventListener("change", (e) => { ui.dashboardType = e.target.value; render(); });
  $("#dashboardCompare")?.addEventListener("change", (e) => {
    ui.dashboardCompare = !!e.target.checked;
    try { localStorage.setItem("novagest.dashboardCompare", ui.dashboardCompare ? "1" : "0"); } catch {}
    render();
  });
  // Editor de Ficha de Costo (en línea): guardar, autocompletar costo y foco.
  $("#fichaForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    readFichaEditor();
    const r = store.saveFicha(ui.fichaEdit);
    result(r, ui.fichaEdit.id ? "Ficha de costo actualizada" : "Ficha de costo creada en Borrador");
    if (!r.error) { ui.fichaSel = r.id; ui.fichaEdit = null; }
    render();
  });
  $("#fichaProduct")?.addEventListener("change", (e) => {
    readFichaEditor();
    render();
    $("#fichaProduct")?.focus();
    void e;
  });
  document.querySelectorAll('[data-fitem="materialId"]').forEach((el) => el.addEventListener("change", () => {
    readFichaEditor();
    const it = ui.fichaEdit?.items[+el.dataset.i];
    const p = store.state.products.find((x) => x.id === el.value);
    if (it && p) {
      it.description = p.name;
      it.unit = "unidad";
      const rate = store.rateOn("USD") || 1;
      it.unitCost = ui.fichaEdit.currency === "CUP" ? Math.round((Number(p.precioCostoUsd) || 0) * rate * 100) / 100 : (Number(p.precioCostoUsd) || 0);
    }
    render();
  }));
  document.querySelectorAll('[data-fitem]').forEach((el) => el.addEventListener("change", () => readFichaEditor()));
  const search = $("#globalSearch");
  search?.addEventListener("input", (e) => {
    ui.q = e.target.value;
    ui.movLimit = 250;
    clearTimeout(bindApp._t);
    bindApp._t = setTimeout(render, 150);
  });
  search?.addEventListener("keydown", (e) => { if (e.key === "Escape") { ui.q = ""; render(); } });
  $("#posDate")?.addEventListener("change", (e) => (ui.posDate = e.target.value));
  $("#posCenter")?.addEventListener("change", (e) => (ui.posCenter = e.target.value));
  $("#posDom")?.addEventListener("change", (e) => (ui.posDom = Number(e.target.value) || 0));
  $("#posWh")?.addEventListener("change", (e) => { ui.cart = []; if (!store.setActiveWarehouse(e.target.value)) render(); });
  $("#posPayment")?.addEventListener("change", (e) => { ui.posPayment = e.target.value; render(); });
  $("#posCustomer")?.addEventListener("change", (e) => { ui.posCustomer = e.target.value; });
  $("#posDue")?.addEventListener("change", (e) => { ui.posDue = e.target.value; });
  $("#barcodeInput")?.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const code = e.target.value;
    e.target.value = "";
    handleScannedCode(code);
  });
  bindLicenseInputs();
  document.querySelectorAll("[data-cart-price]").forEach((el) => el.addEventListener("change", () => { ui.cart[+el.dataset.cartPrice].price = Number(el.value) || 0; render(); }));
  $("#whSel")?.addEventListener("change", (e) => { ui.cart = []; if (!store.setActiveWarehouse(e.target.value)) render(); });
  $("#whFilterSel")?.addEventListener("change", (e) => { ui.whFilter = e.target.value; render(); });
  $("#whProvinceSel")?.addEventListener("change", (e) => { ui.whProvince = e.target.value; render(); });
  $("#catFilter")?.addEventListener("change", (e) => { ui.cat = e.target.value; render(); });
  $("#sortSel")?.addEventListener("change", (e) => { ui.sort = e.target.value; render(); });
  $("#movDate")?.addEventListener("change", (e) => { ui.movDate = e.target.value; ui.movLimit = 250; render(); });
  // W-22 · previsión de compra: cobertura, plazo y "ver todo"
  $("#fcCobertura")?.addEventListener("change", (e) => { ui.forecastCobertura = Number(e.target.value) || 14; render(); });
  $("#fcPlazo")?.addEventListener("change", (e) => {
    ui.forecastPlazo = Math.min(180, Math.max(0, Number(e.target.value) || 0));
    store.saveSettings({ leadTimeDays: ui.forecastPlazo });
    render();
  });
  $("#fcTodos")?.addEventListener("change", (e) => { ui.forecastTodos = !!e.target.checked; render(); });
  // W-23 · costos y márgenes: objetivo y filtro de los que están bajo
  $("#mgObjetivo")?.addEventListener("change", (e) => {
    ui.margenObjetivo = Math.min(95, Math.max(1, Number(e.target.value) || OBJETIVO_DEFECTO));
    store.saveSettings({ margenObjetivo: ui.margenObjetivo });
    render();
  });
  $("#mgSoloBajos")?.addEventListener("change", (e) => { ui.margenSoloBajos = !!e.target.checked; render(); });
  $("#cuadreDate")?.addEventListener("change", (e) => { ui.cuadreDate = e.target.value; render(); });
  $("#weekDate")?.addEventListener("change", (e) => { ui.weekDate = e.target.value; render(); });
  $("#reportDate")?.addEventListener("change", (e) => { ui.reportDate = e.target.value; render(); });
  $("#reportFrom")?.addEventListener("change", (e) => {
    const hoy = todayISO();
    ui.reportFrom = e.target.value > hoy ? hoy : e.target.value;
    if (ui.reportTo && ui.reportTo < ui.reportFrom) ui.reportTo = ui.reportFrom;
    render();
  });
  $("#reportTo")?.addEventListener("change", (e) => {
    const hoy = todayISO();
    ui.reportTo = e.target.value > hoy ? hoy : e.target.value;
    if (ui.reportTo < ui.reportFrom) ui.reportTo = ui.reportFrom;
    render();
  });
  $("#reportWh")?.addEventListener("change", (e) => { ui.reportWarehouse = e.target.value; render(); });
  $("#mesInforme")?.addEventListener("change", (e) => { ui.mesInforme = e.target.value; render(); });
  $("#textoSize")?.addEventListener("change", (e) => setTexto(e.target.value));

  $("#prodName")?.addEventListener("input", (e) => {
    const key = normName(e.target.value);
    const id = $("#productForm").dataset.id;
    const dup = key && store.state.products.find((p) => normName(p.name) === key && p.id !== id);
    const duplicateMessage = !dup ? "" : dup.deletedAt
      ? `<div class="error">Está en la Papelera. <a href="#" data-restore-product="${esc(String(dup.id))}">Restaurar</a></div>`
      : `<div class="error">Ya existe un producto con ese nombre.</div>`;
    $("#nameHint").innerHTML = duplicateMessage;
  });
  $("#prodImg")?.addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    ui.pendingImage = await resizeImage(f, 240);
    const img = $(".img-pick .thumb");
    if (img) img.outerHTML = `<img class="thumb th72" src="${esc(ui.pendingImage)}" alt="Foto del producto seleccionada">`;
  });
  $("#movProdSearch")?.addEventListener("input", (e) => {
    const q = e.target.value;
    [...$("#movProd").options].forEach((o) => (o.hidden = q && !has(o.text, q)));
    const first = [...$("#movProd").options].find((o) => !o.hidden);
    if (first) first.selected = true;
  });

  $("#cuadreForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const c = { ...store.cuadreFor(ui.cuadreDate || lastDataDate()) };
    for (const [k, v] of fd.entries()) c[k] = Number(v) || 0;
    const sr = store.saveCuadre(c);
    if (sr?.error) return toast(sr.error, "err");
    const res = cuadreCalc(c, store.activeMovements().filter((m) => m.date === c.date));
    if (res.cuadre === 0) confetti(`<b>✔ ¡Cuadre perfecto!</b><span>${formatDate(c.date)} · diferencia 0.00</span>`);
    else toast(`Cuadre guardado · diferencia ${usd(res.cuadre)}`, "err");
  });
  $("#weeklyForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = {};
    for (const [k, v] of fd.entries()) data[k] = Number(v) || 0;
    const saved = store.saveWeekly(weekRange(ui.weekDate || lastDataDate()).from, data);
    if (saved?.error) return toast(saved.error, "err");
    toast("Informe semanal guardado", "ok");
  });
  $("#rateForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const r = store.saveRate({ id: e.target.dataset.id || null, currency: String(fd.get("currency")).trim().toUpperCase(), rate: fd.get("rate"), date: fd.get("date"), note: fd.get("note") });
    if (r.error) return toast(r.error, "err");
    ui.modal = null; toast("Tasa guardada en el historial", "ok");
  });
  if (ui.route === "settings" && ui.legalData === null) fetchLegal().then(() => { if (ui.route === "settings") render(); });
  $("#legalForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = {};
    for (const [k] of LEGAL_CAMPOS) body[k] = String(fd.get(k) || "").trim();
    const r = await api("/legal", { method: "PUT", body });
    if (r.ok) { ui.legalData = r.legal || body; toast("Datos legales guardados", "ok"); } else toast(r.error || "No se pudo guardar", "err");
    render();
  });
  $("#verifyInput")?.addEventListener("input", (e) => { ui.verifyText = e.target.value; });
  $("#verifyForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    doVerify(new FormData(e.target).get("codigo"));
  });
  $("#settingsForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    if (!allowed("SETTINGS_EDIT")) { store.saveSettings({ theme: fd.get("theme") }); return toast("Tema guardado", "ok"); }
    const soloG = fd.get("comisionSoloGestor") === "true";
    const changed = soloG !== !!store.state.settings.comisionSoloGestor;
    store.saveSettings({ restockNoDemand: fd.get("restockNoDemand") !== "false", businessName: fd.get("businessName"), defaultCupUsd: Number(fd.get("defaultCupUsd")), theme: fd.get("theme"), palette: paletaActual(), lowStockAlerts: fd.get("lowStockAlerts") === "true", restockCover: Math.min(365, Math.max(1, Number(fd.get("restockCover")) || 14)), leadTimeDays: Math.min(180, Math.max(0, Number(fd.get("leadTimeDays")) || 0)), margenObjetivo: objetivoMargen(fd.get("margenObjetivo")), comisionSoloGestor: soloG, goalDaily: Number(fd.get("goalDaily")) || 0, goalWeekly: Number(fd.get("goalWeekly")) || 0, sessionMinutes: Math.max(1, Number(fd.get("sessionMinutes")) || 20) });
    if (changed) { store.state.products.forEach((p) => store.recalcProduct(p.id)); store.emit(); }
    toast("Ajustes guardados", "ok");
  });
  const filterServiceTemplates = () => {
    const query = String($("#serviceCatalogSearch")?.value || "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
    const category = $("#serviceCategoryFilter")?.value || "";
    document.querySelectorAll(".service-template-card").forEach((card) => {
      card.hidden = Boolean((query && !card.dataset.serviceSearch.includes(query)) || (category && card.dataset.serviceCategory !== category));
    });
    document.querySelectorAll(".service-template-category").forEach((group) => {
      group.hidden = ![...group.querySelectorAll(".service-template-card")].some((card) => !card.hidden);
    });
  };
  $("#serviceCatalogSearch")?.addEventListener("input", filterServiceTemplates);
  $("#serviceCategoryFilter")?.addEventListener("change", filterServiceTemplates);
  const filterSavedServices = () => {
    const query = String($("#savedServiceSearch")?.value || "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
    const status = $("#serviceStatusFilter")?.value || "";
    document.querySelectorAll(".service-entry-card").forEach((card) => {
      card.hidden = Boolean((status && card.dataset.serviceStatus !== status) || (query && !card.dataset.serviceSearch.includes(query)));
    });
  };
  $("#savedServiceSearch")?.addEventListener("input", filterSavedServices);
  $("#serviceStatusFilter")?.addEventListener("change", filterSavedServices);
  $("#serviceTemplatePicker")?.addEventListener("change", (e) => {
    const template = IT_SERVICE_CATALOG.find((item) => item.id === e.target.value);
    if (!template) return;
    const form = $("#serviceForm");
    if (!form) return;
    form.elements.name.value = template.name;
    form.elements.category.value = template.category;
    form.elements.description.value = template.description;
    form.elements.included.value = "";
    form.elements.duration.value = "";
    form.elements.price.value = "";
    form.elements.status.value = "DRAFT";
  });
  $("#serviceForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede guardar servicios.", "err");
    const fd = new FormData(e.target);
    const r = store.saveService({
      id: e.target.dataset.id || undefined,
      name: fd.get("name"), category: fd.get("category"), description: fd.get("description"),
      included: fd.get("included"), duration: fd.get("duration"), price: fd.get("price"),
      currency: fd.get("currency"), status: fd.get("status"),
    });
    if (r.error) return toast(r.error, "err");
    ui.modal = null;
    toast(e.target.dataset.id ? "Servicio actualizado" : "Servicio agregado al catálogo", "ok");
    render();
  });
  $("#serviceJobForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede gestionar trabajos de servicios.", "err");
    const fd = new FormData(e.target);
    const r = store.saveServiceJob({
      id: e.target.dataset.id || undefined, serviceId: e.target.dataset.serviceId,
      customerId: fd.get("customerId"), hours: fd.get("hours"), deliverables: fd.get("deliverables"),
      quoteAmount: fd.get("quoteAmount"), currency: fd.get("currency"), status: fd.get("status"),
    });
    if (r.error) return toast(r.error, "err");
    ui.modal = null;
    toast(e.target.dataset.id ? "Trabajo actualizado" : "Trabajo asignado al cliente", "ok");
    render();
  });

  const serviceInvoiceForm = ui.modal?.includes('id="serviceInvoiceForm"') ? $("#serviceInvoiceForm") : null;
  serviceInvoiceForm?.addEventListener("input", () => updateServiceInvoicePreview(serviceInvoiceForm));
  serviceInvoiceForm?.addEventListener("change", () => updateServiceInvoicePreview(serviceInvoiceForm));
  if (serviceInvoiceForm) updateServiceInvoicePreview(serviceInvoiceForm);
  serviceInvoiceForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede emitir facturas de servicios.", "err");
    const job = (store.state.serviceJobs || []).find((item) => item.id === e.target.dataset.jobId && !item.deletedAt);
    const fd = new FormData(e.target);
    const resultInvoice = makeServiceInvoice(job, Object.fromEntries(fd.entries()));
    if (resultInvoice.error) return toast(resultInvoice.error, "err");
    const r = store.saveServiceInvoice(job.id, resultInvoice.invoice);
    if (r.error) return toast(r.error, "err");
    ui.modal = null;
    toast(`Factura comercial ${resultInvoice.invoice.number} emitida`, "ok");
    render();
  });

  $("#serviceInvoicePaymentForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede registrar pagos de servicios.", "err");
    const fd = new FormData(e.target);
    const r = store.recordServiceInvoicePayment(e.target.dataset.jobId, Object.fromEntries(fd.entries()));
    if (r.error) return toast(r.error, "err");
    ui.modal = null; toast("Pago recibido y conciliado en el historial", "ok"); render();
  });
  $("#serviceCreditNoteForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede registrar notas de crédito.", "err");
    const fd = new FormData(e.target);
    const r = store.recordServiceCreditNote(e.target.dataset.jobId, Object.fromEntries(fd.entries()));
    if (r.error) return toast(r.error, "err");
    ui.modal = null; toast(`Nota de crédito ${r.number} registrada; factura original conservada`, "ok"); render();
  });

  $("#productForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const p = {
      id: e.target.dataset.id || undefined, name: fd.get("name"),
      stockInicial: Number(fd.get("stockInicial")) || 0, precioVentaUsd: Number(fd.get("precioVentaUsd")) || 0,
      precioVenta2Usd: Number(fd.get("precioVenta2Usd")) || 0, precioCostoUsd: Number(fd.get("precioCostoUsd")) || 0,
      comisionCup: Number(fd.get("comisionCup")) || 0, minStock: Number(fd.get("minStock")) || 0,
      category: fd.get("category"), observaciones: fd.get("observaciones") || "", barcode: fd.get("barcode") || "",
      warehouseId: store.activeWarehouseId(),
    };
    if (ui.pendingImage !== undefined) p.image = ui.pendingImage;
    const err = validateProduct(p);
    if (err) return toast(err, "err");
    const r = store.saveProduct(p);
    if (r.error) return toast(r.error, "err");
    ui.modal = null; toast(p.id ? "Producto modificado" : "Producto creado", "ok");
  });
  $("#movForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const r = store.saveMovement({
      id: e.target.dataset.id || null, productId: fd.get("productId"), type: fd.get("type"), quantity: fd.get("quantity"),
      center: fd.get("center"), date: fd.get("date"), notes: fd.get("notes"), unitPriceUsd: fd.get("unitPriceUsd"), domicilioCup: fd.get("domicilioCup"),
      warehouseId: fd.get("warehouseId"),
    });
    if (r.error) return toast(r.error, "err");
    ui.modal = null; toast(e.target.dataset.id ? "Movimiento modificado · stock recalculado" : "Movimiento registrado · stock actualizado", "ok");
  });
  $("#customerForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const r = store.saveCustomer({ id: e.target.dataset.id || undefined, name: fd.get("name"), phone: fd.get("phone"), email: fd.get("email"), address: fd.get("address"), notes: fd.get("notes"), creditLimitUsd: fd.get("creditLimitUsd") });
    if (r.error) return toast(r.error, "err");
    ui.modal = null; toast(e.target.dataset.id ? "Cliente actualizado" : "Cliente creado", "ok");
  });
  $("#bulkCustomerForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const rows = [...e.target.querySelectorAll("tbody tr")].map((tr) => Object.fromEntries([...tr.querySelectorAll("input")].map((input) => [input.name, input.value]))).filter((r) => Object.values(r).some((v) => String(v || "").trim()));
    const r = store.saveCustomersBatch(rows);
    if (r.error) return toast(r.error, "err");
    ui.modal = null; toast(`${r.count} clientes creados`, "ok");
  });
  $("#bulkCreditForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const rows = [...e.target.querySelectorAll("tbody tr")].map((tr) => Object.fromEntries([...tr.querySelectorAll("input,select")].map((field) => [field.name, field.value])).filter(([name]) => name));
    const used = rows.filter((r) => String(r.customerId || r.totalUsd || r.concept || r.notes || r.dueDate || "").trim());
    const result = store.createCreditsBatch(used);
    if (result.error) return toast(result.error, "err");
    ui.modal = null; ui.custTab = "fiados"; toast(`${result.count} fiados registrados · ${usd(result.total)}`, "ok");
  });
  $("#bulkCsvFile")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    try {
      const isExcel = /\.xlsx?$/i.test(file.name);
      let rows;
      if (isExcel) {
        const XLSX = await loadXLSX();
        const workbook = XLSX.read(await file.arrayBuffer(), { raw: true });
        const firstSheet = workbook.SheetNames?.[0];
        if (!firstSheet) throw new Error("El libro Excel no contiene hojas.");
        rows = parseCustomerRows(XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { header: 1, raw: true, defval: "" }));
      } else rows = parseCustomerCsv(await file.text());
      rows = rows.filter((r) => String(r.name || "").trim());
      if (!rows.length || rows.length > 200) return toast(rows.length ? "El archivo supera el máximo de 200 clientes." : "No se encontraron filas con nombre.", "err");
      const form = $("#bulkCustomerForm"); const tbody = form?.querySelector("tbody"); if (!tbody) return;
      tbody.innerHTML = rows.map(() => bulkCustomerRowMarkup()).join("");
      [...tbody.querySelectorAll("tr")].forEach((tr, i) => [...tr.querySelectorAll("input")].forEach((input) => { input.value = rows[i][input.name] ?? ""; }));
      toast(`${rows.length} filas cargadas; revisa antes de guardar`, "ok", false);
    } catch (error) { toast(error?.message || "No se pudo leer el archivo.", "err"); }
    finally { e.target.value = ""; }
  });
  $("#bulkCreditFile")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    try {
      const isExcel = /\.xlsx?$/i.test(file.name);
      let sourceRows;
      if (isExcel) {
        const XLSX = await loadXLSX();
        const workbook = XLSX.read(await file.arrayBuffer(), { raw: true });
        const firstSheet = workbook.SheetNames?.[0];
        if (!firstSheet) throw new Error("El libro Excel no contiene hojas.");
        sourceRows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { header: 1, raw: true, defval: "" });
      } else sourceRows = parseDelimitedRows(await file.text());
      const rows = parseCreditRows(sourceRows).filter((r) => r.customerName || r.totalUsd || r.concept || r.notes);
      if (!rows.length || rows.length > 200) return toast(rows.length ? "El archivo supera el máximo de 200 fiados." : "No se encontraron filas de fiados.", "err");
      const customers = store.activeCustomers();
      const form = $("#bulkCreditForm"); const tbody = form?.querySelector("tbody"); if (!tbody) return;
      tbody.innerHTML = rows.map(() => bulkCreditRowMarkup()).join("");
      let unknown = 0;
      [...tbody.querySelectorAll("tr")].forEach((tr, i) => {
        const customer = customers.find((c) => normName(c.name) === normName(rows[i].customerName));
        if (!customer) unknown++;
        [...tr.querySelectorAll("input,select")].forEach((field) => {
          if (field.name === "customerId") field.value = customer?.id || "";
          else field.value = rows[i][field.name] ?? "";
        });
      });
      toast(unknown ? `${rows.length} filas cargadas; ${unknown} cliente(s) no reconocido(s), asígnalos y revisa antes de guardar.` : `${rows.length} filas cargadas; revisa antes de guardar.`, unknown ? "err" : "ok", false);
    } catch (error) { toast(error?.message || "No se pudo leer el archivo.", "err"); }
    finally { e.target.value = ""; }
  });
  $("#supplierForm")?.addEventListener("submit", (e) => {
    e.preventDefault(); const fd = new FormData(e.target);
    const r = store.saveSupplier({ id: e.target.dataset.id || undefined, name: fd.get("name"), contact: fd.get("contact"), phone: fd.get("phone"), email: fd.get("email"), address: fd.get("address"), notes: fd.get("notes") });
    if (r.error) return toast(r.error, "err"); ui.modal = null; toast("Proveedor guardado", "ok");
  });
  $("#supplierReceiptForm")?.addEventListener("submit", (e) => {
    e.preventDefault(); const fd = new FormData(e.target);
    const r = store.receiveFromSupplier({ supplierId: fd.get("supplierId"), productId: fd.get("productId"), warehouseId: fd.get("warehouseId"), date: fd.get("date"), quantity: fd.get("quantity"), unitCostUsd: fd.get("unitCostUsd"), reference: fd.get("reference"), notes: fd.get("notes") });
    if (r.error) return toast(r.error, "err"); ui.modal = null; toast(`Recepción registrada · total ${usd(r.totalUsd)}`, "ok");
  });
  $("#contractForm")?.addEventListener("submit", (e) => {
    e.preventDefault(); ui.contractDraft = Object.fromEntries(new FormData(e.target).entries()); render();
    setTimeout(() => { document.documentElement.classList.add("print-contract"); window.print(); setTimeout(() => document.documentElement.classList.remove("print-contract"), 500); }, 80);
  });
  $("#creditForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const r = store.createCredit({ customerId: fd.get("customerId"), date: fd.get("date"), dueDate: fd.get("dueDate") || "", totalUsd: fd.get("totalUsd"), concept: fd.get("concept") || "", notes: fd.get("notes") || "" });
    if (r.error) return toast(r.error, "err");
    ui.modal = null; ui.custTab = "fiados"; toast(`Fiado registrado · ${usd(r.total)}`, "ok");
  });
  $("#creditPayForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const r = store.addCreditPayment(e.target.dataset.id, { date: fd.get("date"), amountUsd: fd.get("amountUsd"), method: fd.get("method"), notes: fd.get("notes") || "" });
    if (r.error) return toast(r.error, "err");
    ui.modal = null; toast(r.pending <= 0 ? "✔ Fiado cobrado por completo" : `Abono registrado · pendiente ${usd(r.pending)}`, "ok");
  });
  $("#userRole")?.addEventListener("change", (e) => {
    const help = $("#roleGuide");
    if (help) help.textContent = ROLE_DESCRIPTIONS[e.target.value] || "";
  });
  $("#userForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const id = e.target.dataset.id ? Number(e.target.dataset.id) : undefined;
    const pw = fd.get("password");
    if (!id || pw) { const pwErr = validatePassword(pw); if (pwErr) return toast(pwErr, "err"); }
    const r = await store.saveUser({ id, username: fd.get("username"), displayName: fd.get("displayName"), email: fd.get("email"), role: fd.get("role"), securityQuestion: fd.get("securityQuestion") || undefined }, pw, fd.get("answer"));
    if (r.error) return toast(r.error, "err");
    ui.modal = null; toast(id ? "Usuario actualizado" : "Usuario creado", "ok");
  });
  $("#restoreFile")?.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { store.importBackup(await file.text()); toast("Copia restaurada", "ok"); } catch { toast("Archivo inválido", "err"); }
  });
  $("#tfaEnable")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const r = await api("/2fa/enable", { method: "POST", body: { code: new FormData(e.target).get("code") } });
    if (!r.ok) return toast(r.error, "err");
    ui.sec.setup = null; ui.sec.codes = r.recoveryCodes; store.state.session.totpEnabled = true; toast("2FA activada", "ok");
  });
  $("#tfaDisable")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const r = await api("/2fa/disable", { method: "POST", body: { password: fd.get("password"), code: fd.get("code") } });
    if (!r.ok) return toast(r.error, "err");
    store.state.session.totpEnabled = false; toast("2FA desactivada", "ok");
  });
  $("#whClearForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (new FormData(e.target).get("confirmation") !== "LIMPIAR") return toast("Escriba LIMPIAR para confirmar.", "err");
    const id = e.target.dataset.id;
    ui.modal = `<div class="modal-back"><div class="modal small" role="dialog" aria-modal="true"><div class="h2">Limpiando inventario…</div><p>Verificando la copia y guardando los cambios. No cierre esta ventana.</p></div></div>`;
    render();
    const r = await store.clearWarehouse(id);
    ui.modal = null;
    if (r.error) return toast(r.error, "err");
    ui.filter = "AQUI";
    toast(r.changed ? `Inventario limpiado · copia ${r.backup}` : "El almacén ya está vacío.", "ok");
  });
  $("#whMunicipalClearForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const ids = ui.whMunicipalClearIds;
    if (!Array.isArray(ids) || ids.length !== TOTAL_MUNICIPIOS) return toast("Revise de nuevo los municipios.", "err");
    if (new FormData(e.target).get("confirmation") !== `LIMPIAR ${ids.length} MUNICIPIOS`) return toast(`Escriba LIMPIAR ${ids.length} MUNICIPIOS para confirmar.`, "err");
    ui.modal = `<div class="modal-back"><div class="modal small" role="dialog" aria-modal="true"><div class="h2">Limpiando los ${ids.length} municipios…</div><p>Verificando la copia y guardando todos los cambios. No cierre esta ventana.</p></div></div>`;
    render();
    const r = await store.clearWarehouse(null, ids);
    ui.modal = null;
    ui.whMunicipalClearIds = null;
    if (r.error) return toast(r.error, "err");
    ui.filter = "AQUI";
    toast(r.changed ? `Municipios limpiados · copia ${r.backup}` : `Los ${ids.length} municipios ya están vacíos.`, "ok");
  });
  $("#whMunicipalDeleteForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const ids = ui.whMunicipalDeleteIds;
    if (!Array.isArray(ids) || !ids.length) return toast("Revise de nuevo los municipios.", "err");
    if (new FormData(e.target).get("confirmation") !== `ELIMINAR ${ids.length} MUNICIPIOS`) return toast(`Escriba ELIMINAR ${ids.length} MUNICIPIOS para confirmar.`, "err");
    const moveTo = new FormData(e.target).get("moveTo") || null;
    const r = store.deleteMunicipalWarehouses(moveTo);
    ui.modal = null;
    ui.whMunicipalDeleteIds = null;
    if (r.error) return toast(r.error, "err");
    toast(`🗑️ Eliminados ${r.deleted} municipios${r.destino ? ` · existencias y movimientos pasaron a «${r.destino}»` : ""}. Revisa Entradas.`, "ok");
    render();
  });
  $("#warehouseForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const r = store.saveWarehouse({ id: e.target.dataset.id || null, name: fd.get("name"), code: fd.get("code"), location: fd.get("location"), notes: fd.get("notes"), icon: fd.get("icon") });
    if (r.error) return toast(r.error, "err");
    ui.modal = null;
    ui.whTab = "almacenes";
    toast(e.target.dataset.id ? "Almacén modificado" : `Almacén «${String(fd.get("name")).trim().toUpperCase()}» creado`, "ok");
    render();
  });
  $("#transferForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const r = store.transferStock({ fromId: fd.get("fromId"), toId: fd.get("toId"), productId: fd.get("productId"), qty: fd.get("qty"), note: fd.get("note"), date: fd.get("date") });
    if (r.error) return toast(r.error, "err");
    ui.modal = null;
    toast(`Traspaso hecho: ${qty(r.qty)} de «${r.from}» a «${r.to}»`, "ok");
    render();
  });
  $("#whMoveForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const r = store.deleteWarehouse(e.target.dataset.id, new FormData(e.target).get("moveTo"));
    if (r.error) return toast(r.error, "err");
    ui.modal = null;
    toast(`Almacén eliminado · ${r.moved} productos y ${r.movimientos} movimientos movidos`, "ok");
    render();
  });
  /* ---- Importar valores: cuadrícula editable sin repintar (no pierde el foco) ---- */
  const iv = ui.iv;
  if (iv) {
    $("#ivText")?.addEventListener("input", (e) => { iv.text = e.target.value; });
    $("#ivNote")?.addEventListener("input", (e) => { iv.note = e.target.value; });
    $("#ivSearch")?.addEventListener("input", (e) => { iv.q = e.target.value; clearTimeout(bindApp._ivT); bindApp._ivT = setTimeout(render, 180); });
    $("#ivFile")?.addEventListener("change", (e) => { const f = e.target.files[0]; if (f) { iv.file = f; ivReadFile(f); } });
    $("#ivSheet")?.addEventListener("change", (e) => { iv.sheetName = e.target.value; if (iv.file) ivReadFile(iv.file); });
    $("#ivPchSection")?.addEventListener("change", (e) => {
      iv.pchSection = e.target.value;
      iv.rows = (iv.pchSections.find((x) => x.name === iv.pchSection)?.rows || []).map((row) => ({ ...row }));
      iv.last = null;
      iv.warn = false;
      summarizeRows(store.state.products, iv.warehouseId, iv.rows);
      render();
    });
    document.querySelectorAll("[data-iv-row][data-iv-field]").forEach((el) => el.addEventListener("input", () => {
      const row = iv.rows[+el.dataset.ivRow];
      if (row) row[el.dataset.ivField] = el.value;
    }));
    document.querySelectorAll("[data-iv-sel]").forEach((el) => el.addEventListener("change", () => {
      const row = iv.rows[+el.dataset.ivSel];
      if (row) row.sel = el.checked;
      render();
    }));
    const dz = $("#ivDrop");
    if (dz) {
      dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("over"); });
      dz.addEventListener("dragleave", () => dz.classList.remove("over"));
      dz.addEventListener("drop", (e) => { e.preventDefault(); dz.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) { iv.file = f; ivReadFile(f); } });
    }
  }
  $("#pwForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    if (fd.get("new") !== fd.get("new2")) return toast("Las contraseñas nuevas no coinciden.", "err");
    const pwErr = validatePassword(fd.get("new")); if (pwErr) return toast(pwErr, "err");
    const r = await api("/password", { method: "POST", body: { current: fd.get("current"), new: fd.get("new") } });
    if (!r.ok) return toast(r.error, "err");
    ui.sec.sessions = null; e.target.reset(); toast("Contraseña cambiada · otras sesiones cerradas", "ok");
  });
  $("#licenseFormInline")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const key = String(fd.get("license_key") || "").trim();
    if (!key) return toast("Pegue la clave de licencia.", "err");
    const r = await LicenseManager.activate(key);
    if (r.ok) {
      ui.license.status = await LicenseManager.fetchStatus();
      toast(`Licencia activada · ${r.clientName}`, "ok");
      render();
    } else {
      toast(r.error, "err");
    }
  });
}

function resizeImage(file, max) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement("canvas");
      cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      res(cv.toDataURL("image/jpeg", 0.82));
    };
    img.src = URL.createObjectURL(file);
  });
}

function ensureClicks() {
  if (app.dataset.bound) return;
  app.dataset.bound = "1";
  app.addEventListener("click", onClick);
  const previewPalette = (value) => {
    ui.palettePreview = value || null;
    applyTheme();
    window.dispatchEvent(new CustomEvent("novagest:theme"));
  };
  const swatch = (node) => node?.closest?.(".theme-swatch[data-palette-set]");
  app.addEventListener("pointerover", (event) => {
    const button = swatch(event.target);
    if (button && !button.contains(event.relatedTarget)) previewPalette(button.dataset.paletteSet);
  });
  app.addEventListener("pointerout", (event) => {
    const button = swatch(event.target);
    if (button && !button.contains(event.relatedTarget)) {
      const next = swatch(event.relatedTarget);
      previewPalette(next?.dataset.paletteSet || null);
    }
  });
  app.addEventListener("focusin", (event) => {
    const button = swatch(event.target);
    if (button) previewPalette(button.dataset.paletteSet);
  });
  app.addEventListener("focusout", (event) => {
    if (swatch(event.target)) previewPalette(swatch(event.relatedTarget)?.dataset.paletteSet || null);
  });
}

function result(r, okMsg) { r?.error ? toast(r.error, "err") : toast(okMsg, "ok"); }

function onClick(e) {
  if (ui.resetBusy) { e.preventDefault(); return; }
  const openerBefore = document.activeElement;
  const t = e.target.closest("[data-rate-range],[data-rate-currency],[data-add-cart],[data-poscat],[data-cart-inc],[data-cart-dec],[data-act],[data-nav],[data-filter],[data-period],[data-edit-product],[data-toggle-user],[data-del-product],[data-quick-mov],[data-edit-mov],[data-del-mov],[data-restore-product],[data-purge-product],[data-restore-mov],[data-purge-mov],[data-edit-rate],[data-del-rate],[data-cdate],[data-wdate],[data-htab],[data-htab-go],[data-goto-cuadre],[data-edit-user],[data-reset2fa],[data-audit-tab],[data-kill-session],[data-bk-dl],[data-bk-test],[data-bk-restore],[data-wh-tab],[data-wh-kind],[data-wh-filter],[data-wh-use],[data-wh-edit],[data-wh-del],[data-wh-clear],[data-wh-tr],[data-wh-imp],[data-wh-entry],[data-wh-undo],[data-wh-export],[data-wh-pdf],[data-iv-wh],[data-iv-src],[data-iv-delrow],[data-iv-selonly],[data-iv-confirm],[data-send-wh],[data-lic-term],[data-lic-tab],[data-lic-tab-go],[data-lic-filter],[data-lic-msg],[data-lic-key],[data-lic-status],[data-lic-req-del],[data-cust-tab],[data-consent],[data-consent-open],[data-legal-doc],[data-edit-customer],[data-del-customer],[data-credit-for],[data-pay-credit],[data-del-credit],[data-ticket-mov],[data-ticket-last],[data-fc-order],[data-mg-hist],[data-theme-set],[data-palette-set],[data-service-add],[data-edit-service],[data-archive-service],[data-create-service-job],[data-edit-service-job],[data-archive-service-job],[data-cancel-service-job],[data-print-service-quote],[data-create-service-invoice],[data-pay-service-invoice],[data-credit-service-invoice],[data-void-service-invoice],[data-print-service-invoice],[data-xlsx-service-invoice]");
  if (!t) return;
  const d = t.dataset;
  const act = d.act;
  if (store.clearConflictPending) {
    if (act === "clear-conflict-download") {
      let pending = store.clearConflictSnapshot;
      try { pending ||= localStorage.getItem("novagest.pending"); } catch {}
      if (pending) download("novagest-cambios-pendientes.json", pending, "application/json");
      else toast("No se encontró la cola pendiente en este navegador.", "err");
    } else if (act === "clear-conflict-discard" && window.prompt("Se borrarán definitivamente los cambios pendientes de este navegador. Escriba DESCARTAR para continuar:") === "DESCARTAR") {
      store.discardClearConflict();
      toast("Cola local descartada. Revise el inventario del servidor.", "ok");
    }
    return;
  }
  if (t.tagName === "A" && !d.nav) e.preventDefault();
  if (d.themeSet) {
    ui.palettePreview = null;
    const sig = ["system", "light", "dark"].includes(d.themeSet) ? d.themeSet : "system";
    // Elegir modo desde el panel deja el panel abierto: se ve el cambio al instante.
    toast(`Modo: ${themeLabel(sig)}`, "ok", false);
    return store.saveSettings({ theme: sig });
  }
  if (d.paletteSet) {
    const pal = PALETTE_ORDER.includes(d.paletteSet) ? d.paletteSet : "nebula";
    // Un clic aplica y guarda la paleta; el panel queda abierto para comparar.
    ui.palettePreview = null;
    toast(`Paleta: ${paletteLabel(pal)}`, "ok", false);
    return store.saveSettings({ palette: pal });
  }
  if (d.rateRange) { ui.rateChartRange = d.rateRange; return render(); }
  if (d.rateCurrency && RATE_CHART_CURRENCIES.includes(d.rateCurrency)) {
    ui.rateChartCurrencies = ui.rateChartCurrencies.includes(d.rateCurrency) ? ui.rateChartCurrencies.filter((c) => c !== d.rateCurrency) : [...ui.rateChartCurrencies, d.rateCurrency];
    return render();
  }
  if (d.addCart) return addToCart(d.addCart);
  if (d.serviceAdd) {
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede agregar servicios.", "err");
    const template = IT_SERVICE_CATALOG.find((item) => item.id === d.serviceAdd);
    if (!template) return toast("La idea de servicio ya no está disponible.", "err");
    // Las ideas del catálogo referencial traen su propio ID; no es un ID persistido en `services`.
    // Si se pasa tal cual, saveService lo interpreta como edición y responde «Servicio no encontrado».
    const r = store.saveService({ ...template, id: undefined, status: "DRAFT", currency: "USD", price: null });
    if (r.error) return toast(r.error, "err");
    toast(`«${template.name}» agregado como borrador. Completa su alcance y tarifa antes de ofrecerlo.`, "ok");
    return render();
  }
  if (d.poscat) { ui.posCat = d.poscat; return render(); }
  if (d.cartInc) { const it = ui.cart[+d.cartInc]; const p = store.state.products.find((x) => x.id === it.productId); const have = store.stockIn(p, store.activeWarehouseId()); if (it.qty + 1 > have) return toast(`Solo hay ${qty(have)} en «${store.warehouseName(store.activeWarehouseId())}».`, "err"); it.qty++; return render(); }
  if (d.cartDec) { const it = ui.cart[+d.cartDec]; it.qty--; if (it.qty <= 0) ui.cart.splice(+d.cartDec, 1); return render(); }
  if (d.nav) { e.preventDefault(); navTo(d.nav); }
  else if (d.filter) { ui.filter = d.filter; ui.movLimit = 250; render(); }
  else if (d.period) { ui.period = d.period; render(); }
  else if (d.cdate) { ui.cuadreDate = d.cdate; render(); }
  else if (d.wdate) { ui.weekDate = d.wdate; render(); }
  else if (d.htab) { ui.histTab = d.htab; render(); }
  else if (d.htabGo) { ui.histTab = d.htabGo; navTo("history"); }
  else if (d.whTab) { ui.whTab = d.whTab; ui.whDetail = null; render(); }
  else if (d.whKind) { ui.whKind = d.whKind; render(); }
  else if (d.whFilter) { ui.whFilter = ui.whFilter === d.whFilter ? "" : d.whFilter; render(); }
  else if (d.whUse) { store.setActiveWarehouse(d.whUse, { silent: true }); ui.cat = "TODAS"; ui.filter = "AQUI"; navTo("inventory"); }
  else if (d.whEdit) { warehouseModal(store.warehouseById(d.whEdit)); render(); }
  else if (d.whDel) whDeleteFlow(d.whDel);
  else if (d.whClear) whClearFlow(d.whClear);
  else if (d.whTr) { transferModal({ fromId: d.whTr }); render(); }
  else if (d.whImp) { const st = ivState(); st.warehouseId = d.whImp; st.last = null; navTo("importValues"); }
  else if (d.whEntry) { ui.whDetail = ui.whDetail === d.whEntry ? null : d.whEntry; ui.whTab = "entradas"; render(); }
  else if (d.whUndo) confirmModal("¿Deshacer esta entrada? Los valores y el stock vuelven a como estaban antes.", () => {
    const r = store.undoWarehouseEntry(d.whUndo);
    if (r.error) return toast(r.error, "err");
    if (ui.iv?.last?.entryId === d.whUndo) ui.iv.last = null;
    toast(`Entrada deshecha · ${r.revertidos} valores revertidos`, "ok");
    render();
  });
  else if (d.whExport) exportWarehouse(d.whExport);
  else if (d.whPdf) { ui.pdfWarehouseId = d.whPdf; render(); requestAnimationFrame(() => setTimeout(() => printCurrentView(), 30)); }
  else if (d.sendWh) { transferModal({ fromId: store.activeWarehouseId(), productId: d.sendWh }); render(); }
  else if (d.ivWh) { const st = ivState(); st.warehouseId = d.ivWh; st.last = null; summarizeRows(store.state.products, st.warehouseId, st.rows); render(); }
  else if (d.ivSrc) { const st = ivState(); st.src = d.ivSrc; if (d.ivSrc === "manual" && !st.rows.length) st.rows = ivBlankRows(); render(); }
  else if (d.ivDelrow !== undefined) { const st = ivState(); st.rows.splice(+d.ivDelrow, 1); summarizeRows(store.state.products, st.warehouseId, st.rows); render(); }
  else if (d.ivSelonly) { const st = ivState(); const want = d.ivSelonly === "sobrescribe" ? ["sobrescribe"] : ["nuevo", "nuevo_almacen"]; st.rows.forEach((r) => (r.sel = want.includes(r.status))); render(); }
  else if (d.ivConfirm) ivApply(d.ivConfirm);
  else if (d.gotoCuadre) { ui.cuadreDate = d.gotoCuadre; navTo("cuadre"); }
  else if (d.licTerm) { ui.license.reqTerm = d.licTerm; render(); }
  else if (d.licTab) { ui.license.tab = d.licTab; render(); }
  else if (d.licTabGo) { openLicensePanel(d.licTabGo); }
  else if (d.licFilter) { ui.license.reqFilter = d.licFilter; render(); }
  else if (d.licMsg) licenseRequestModal(d.licMsg);
  else if (d.licKey) licenseGenerateFromRequest(d.licKey);
  else if (d.licStatus) licenseRequestStatusFlow(d.licStatus, d.licStatusValue);
  else if (d.licReqDel) licenseRequestDeleteFlow(d.licReqDel);
  else if (d.custTab) { ui.custTab = d.custTab; render(); }
  else if (d.legalDoc) { ui.legalDoc = d.legalDoc; ui.route = "legal"; if (location.hash !== "#legal") history.replaceState(null, "", "#legal"); render(); }
  else if (d.consent) { setConsent(d.consent === "yes"); toast(d.consent === "yes" ? "Preferencia guardada: opcionales aceptados (hoy no hay ninguno activo)." : "Preferencia guardada: opcionales rechazados.", "ok"); render(); }
  else if (d.consentOpen !== undefined) { resetConsent(); ui.legalDoc = "cookies"; ui.route = "legal"; render(); }
  else if (d.fichaTab) { ui.fichaTab = d.fichaTab; render(); }
  else if (d.fichaTrash) { ui.fichaShowTrash = !ui.fichaShowTrash; ui.fichaSel = null; render(); }
  else if (d.fichaSel) { ui.fichaSel = ui.fichaSel === d.fichaSel ? null : d.fichaSel; ui.fichaTab = "fichas"; render(); }
  else if (d.fichaEdit) {
    const f = store.fichaById(d.fichaEdit);
    if (f) { ui.fichaEdit = JSON.parse(JSON.stringify(f)); render(); $("#fichaProduct")?.focus(); }
  }
  else if (d.fichaApprove) confirmModal("¿Aprobar esta ficha? Quedará fija; los cambios se harán creando una nueva versión.", () => { result(store.approveFicha(d.fichaApprove), "Ficha aprobada"); render(); });
  else if (d.fichaVersion) { const r = store.newFichaVersion(d.fichaVersion); result(r, "Nueva versión creada en Borrador"); if (!r.error) { ui.fichaSel = r.id; const f = store.fichaById(r.id); ui.fichaEdit = f ? JSON.parse(JSON.stringify(f)) : null; } render(); }
  else if (d.fichaControl) {
    const f = store.fichaById(d.fichaControl);
    if (f) modal("Crear control IPV", `
      <div class="form-grid">
        <label>Período (AAAA-MM) <input name="period" value="${todayISO().slice(0, 7)}" pattern="\\d{4}-(0[1-9]|1[0-2])" required></label>
        <label>Notas <input name="notes" maxlength="1000"></label>
      </div>
      <p class="hint mt8">Se guardará una foto de «${esc(f.productName)} v${f.version}» (${fichaMoney(f, f.totalCost)}). Podrás validarla en la pestaña Controles.</p>
      <div class="row mt14"><button class="btn">Crear control IPV</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "ipvControlForm", `data-ficha="${f.id}"`);
    render();
  }
  else if (d.fichaDel) confirmModal("¿Enviar esta ficha a la papelera IPV? Podrás restaurarla.", () => { result(store.deleteFicha(d.fichaDel), "Ficha enviada a la papelera"); if (ui.fichaSel === d.fichaDel) ui.fichaSel = null; render(); });
  else if (d.fichaRestore) { result(store.restoreFicha(d.fichaRestore), "Ficha restaurada"); render(); }
  else if (d.fichaValidate) { const r = store.validateControl(d.fichaValidate); result(r, r.status === "Validado" ? "Control validado: coincide con la ficha" : "Control con diferencias: revisa los mensajes"); ui.fichaTab = "controles"; render(); }
  else if (d.fichaCdel) confirmModal("¿Enviar este control a la papelera IPV? Podrás restaurarlo.", () => { result(store.deleteControl(d.fichaCdel), "Control enviado a la papelera"); render(); });
  else if (d.fichaCrestore) { result(store.restoreControl(d.fichaCrestore), "Control restaurado"); render(); }
  else if (d.fichaDelitem !== undefined) { readFichaEditor(); ui.fichaEdit?.items.splice(+d.fichaDelitem, 1); render(); }
  else if (d.editCustomer) { customerModal(store.customerById(d.editCustomer)); render(); }
  else if (d.creditFor) { creditModal(d.creditFor); render(); }
  else if (d.payCredit) { const cr = store.creditById(d.payCredit); if (cr) { creditPaymentModal(cr); render(); } }
  else if (d.delCustomer) { const c = store.customerById(d.delCustomer); if (c) confirmModal(`¿Archivar a <b>${esc(c.name)}</b>? Se conservarán sus fiados, abonos y auditoría; no podrá recibir nuevos fiados hasta restaurarlo.`, () => result(store.deleteCustomer(c.id), "Cliente archivado")); }
  else if (d.restoreCustomer) result(store.restoreCustomer(d.restoreCustomer), "Cliente restaurado");
  else if (d.editSupplier) { supplierModal(store.supplierById(d.editSupplier)); render(); }
  else if (d.archiveSupplier) { const s = store.supplierById(d.archiveSupplier); if (s) confirmModal(`¿Archivar al proveedor <b>${esc(s.name)}</b>? Su historial de recepciones se conservará.`, () => result(store.archiveSupplier(s.id), "Proveedor archivado")); }
    else if (d.delCredit) confirmModal("¿Eliminar este fiado? No tiene abonos registrados.", () => result(store.deleteCredit(d.delCredit), "Fiado eliminado"));
  else if (d.createServiceJob) {
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede gestionar trabajos de servicios.", "err");
    const service = (store.state.services || []).find((item) => item.id === d.createServiceJob && !item.deletedAt);
    if (service) { serviceJobModal(service); render(); }
  }
  else if (d.createServiceInvoice) {
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede emitir facturas de servicios.", "err");
    const job = (store.state.serviceJobs || []).find((item) => item.id === d.createServiceInvoice && !item.deletedAt);
    ui.invoiceAccounts = [];
    serviceInvoiceModal(job);
    render();
    api("/fin/bank-references").then((response) => {
      ui.invoiceAccounts = response?.own_accounts || [];
      if (ui.modal?.includes('id="serviceInvoiceForm"')) render();
    });
  }
  else if (d.payServiceInvoice) {
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede registrar pagos de servicios.", "err");
    const job = (store.state.serviceJobs || []).find((item) => item.id === d.payServiceInvoice && !item.deletedAt);
    if (job) { serviceInvoicePaymentModal(job); render(); }
  }
  else if (d.creditServiceInvoice) {
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede registrar notas de crédito.", "err");
    const job = (store.state.serviceJobs || []).find((item) => item.id === d.creditServiceInvoice && !item.deletedAt);
    if (job) { serviceCreditNoteModal(job); render(); }
  }
  else if (d.voidServiceInvoice) {
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede anular facturas comerciales.", "err");
    const job = (store.state.serviceJobs || []).find((item) => item.id === d.voidServiceInvoice && !item.deletedAt);
    if (!job?.invoice) return toast("Factura comercial no disponible.", "err");
    confirmModal(`¿Anular comercialmente la factura <b>${esc(job.invoice.number)}</b>? La factura original no se borrará; se registrará una nota de crédito por el total con motivo obligatorio.`, () => {
      const reason = window.prompt("Motivo de anulación (obligatorio, 3–500 caracteres):") || "";
      if (!reason.trim()) return toast("Anulación no realizada: se requiere un motivo.", "err");
      const r = store.recordServiceCreditNote(job.id, { amount: job.invoice.total, reason, void: true });
      if (r.error) return toast(r.error, "err");
      toast(`Factura anulada comercialmente mediante ${r.number}; documento original conservado`, "ok");
      render();
    });
  }
  else if (d.printServiceInvoice) printServiceInvoice(d.printServiceInvoice);
  else if (d.xlsxServiceInvoice) exportServiceInvoiceXlsx(d.xlsxServiceInvoice);
  else if (d.editServiceJob) {
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede gestionar trabajos de servicios.", "err");
    const job = (store.state.serviceJobs || []).find((item) => item.id === d.editServiceJob && !item.deletedAt);
    const service = (store.state.services || []).find((item) => item.id === job?.serviceId);
    if (job && service) { serviceJobModal(service, job); render(); }
  }
  else if (d.archiveServiceJob) {
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede gestionar trabajos de servicios.", "err");
    confirmModal("¿Archivar este trabajo? Se conservará en el registro.", () => {
      result(store.deleteServiceJob(d.archiveServiceJob), "Trabajo archivado");
      render();
    });
  }
  else if (d.cancelServiceJob) {
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede cancelar trabajos de servicios.", "err");
    const job = (store.state.serviceJobs || []).find((item) => item.id === d.cancelServiceJob && !item.deletedAt);
    if (!job || ["COMPLETED", "CANCELLED"].includes(job.status)) return toast("Este trabajo ya no se puede cancelar.", "err");
    confirmModal(`¿Cancelar el trabajo de <b>${esc(job.id)}</b>? Se conservarán su registro y cualquier factura emitida.`, () => {
      const reason = window.prompt("Motivo de cancelación (obligatorio, 3–500 caracteres):") || "";
      if (!reason.trim()) return toast("Cancelación no realizada: se requiere un motivo.", "err");
      result(store.cancelServiceJob(job.id, reason), "Trabajo cancelado; registro conservado");
      render();
    });
  }
  else if (d.printServiceQuote) printServiceQuote(d.printServiceQuote);
  else if (d.editService) {
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede editar servicios.", "err");
    const service = (store.state.services || []).find((item) => item.id === d.editService && !item.deletedAt);
    if (service) { serviceModal(service); render(); }
  }
  else if (d.archiveService) {
    if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede archivar servicios.", "err");
    const service = (store.state.services || []).find((item) => item.id === d.archiveService && !item.deletedAt);
    if (service) confirmModal(`¿Archivar «<b>${esc(service.name)}</b>»? Se ocultará del catálogo activo, pero quedará en el registro compartido.`, () => {
      result(store.deleteService(service.id), "Servicio archivado");
      render();
    });
  }
  else if (d.editProduct) { productModal(store.state.products.find((x) => x.id === d.editProduct)); render(); }
  else if (d.quickMov) { movementModal(null, d.quickMov); render(); }
  else if (d.purgeProduct && !allowed("INVENTORY_PURGE")) { return toast("Solo administrador o jefe pueden borrar definitivamente.", "err"); }
  else if (d.purgeMov && !allowed("MOVEMENT_PURGE")) { return toast("Solo administrador o jefe pueden borrar definitivamente.", "err"); }
  else if (d.delProduct && !allowed("INVENTORY_DELETE")) { return toast("Tu rol no puede enviar productos a la papelera.", "err"); }
  else if (d.delMov && !allowed("MOVEMENT_DELETE")) { return toast("Tu rol no puede enviar movimientos a la papelera.", "err"); }
  else if (d.delProduct) {
    const p = store.state.products.find((x) => x.id === d.delProduct);
    confirmModal(`¿Enviar <b>${esc(p.name)}</b> y sus movimientos a la papelera? Podrás restaurarlo.`, () => result(store.deleteProduct(p.id), "Producto enviado a la papelera"));
  }
  else if (d.editMov) { movementModal(store.state.movements.find((x) => x.id === d.editMov)); render(); }
  else if (d.fcOrder) {
    // W-22: pasar la sugerencia a una entrada de mercancía, con producto y cantidad ya puestos.
    const fila = filasPrevision({ incluirTodos: true }).find((f) => f.id === d.fcOrder);
    if (!fila) return toast("Ese producto ya no está en la previsión.", "err");
    movementModal(null, fila.id, { type: "ENTRADA", quantity: fila.sugerido, notes: `Pedido sugerido (${fila.urgencia})` });
    render();
  }
  else if (d.ticketMov) {
    const m = store.state.movements.find((x) => x.id === d.ticketMov);
    if (m) { printTicket(saleTicket([m], ticketOptions())); recordPrint([m], 58); }
  }
  else if (d.ticketLast) {
    const movs = (ui.lastSaleIds || []).map((id) => store.state.movements.find((x) => x.id === id)).filter(Boolean);
    if (!movs.length) toast("Haz una venta primero: el ticket sale de la última venta.", "err");
    else { printTicket(saleTicket(movs, ticketOptions(d.ticketLast)), d.ticketLast); recordPrint(movs, d.ticketLast); }
  }
  else if (d.delMov) { confirmModal("¿Enviar este movimiento a la papelera? El stock se recalculará.", () => result(store.deleteMovement(d.delMov), "Movimiento enviado a la papelera")); }
  else if (d.restoreProduct) { ui.modal = null; result(store.restoreProduct(d.restoreProduct), "Producto restaurado"); }
  else if (d.purgeProduct) confirmModal("¿Eliminar DEFINITIVAMENTE este producto y todos sus movimientos? No se puede deshacer.", () => result(store.purgeProduct(d.purgeProduct), "Eliminado definitivamente"));
  else if (d.restoreMov) result(store.restoreMovement(d.restoreMov), "Movimiento restaurado");
  else if (d.purgeMov) confirmModal("¿Eliminar definitivamente este movimiento?", () => result(store.purgeMovement(d.purgeMov), "Eliminado definitivamente"));
  else if (d.editRate) { rateModal(store.state.rates.find((x) => x.id === d.editRate)); render(); }
  else if (d.delRate) confirmModal("¿Eliminar este registro de tasa? También se eliminarán sus versiones anteriores y dejarán de aparecer en el gráfico.", () => result(store.deleteRate(d.delRate), "Tasa eliminada"));
  else if (d.toggleUser) { const u = store.state.users.find((x) => String(x.id) === d.toggleUser); store.toggleUser(u.id, !u.active).then((r) => result(r, "Estado actualizado")); }
  else if (d.editUser) { userModal(store.state.users.find((x) => String(x.id) === d.editUser)); render(); }
  else if (d.reset2fa) confirmModal("¿Quitar la verificación en dos pasos a este usuario? Deberá volver a activarla.", () => store.reset2fa(Number(d.reset2fa)).then((r) => result(r, "2FA eliminada")));
  else if (d.auditTab) { ui.auditTab = d.auditTab; ui.secLog = null; ui.prints = null; render(); }
  else if (d.killSession) api("/sessions/" + d.killSession, { method: "DELETE" }).then(() => { ui.sec.sessions = null; toast("Sesión cerrada", "ok"); });
  else if (d.bkDl) confirmModal("<b>Descarga sin cifrar.</b> El archivo JSON puede contener información privada y financiera. Guárdalo en un lugar protegido; la copia no incluye el registro de seguridad del servidor ni sus anclajes. ¿Deseas continuar?", () => api("/backups/" + encodeURIComponent(d.bkDl)).then((r) => { if (r.error) return toast(r.error, "err"); download(d.bkDl.replace(".bak", ".json"), JSON.stringify(r, null, 2), "application/json"); }));
  else if (d.bkTest) {
    t.disabled = true;
    api("/backups/rehearse", { method: "POST", timeout: 120000, body: { name: d.bkTest } }).then(r => {
      if (!r.ok) return toast(r.error || "No se pudo ensayar la copia.", "err");
      modal("Restauración de ensayo completada", `<p>${esc(r.note)}</p><p>Integridad: ${esc(r.integrity)}</p><ul>${Object.entries(r.counts).map(([k,v]) => `<li>${esc(k)}: ${esc(v)}</li>`).join("")}</ul><p>Esto no restaura producción ni garantiza recuperación en otro dispositivo. Revisa los recuentos antes de decidir.</p><div class="row">${botonCerrar()}</div>`, "rehearsalResult"); render();
    }).catch(() => toast("El ensayo no confirmó su resultado. Producción no se restaura con esta acción.", "err")).finally(() => { t.disabled = false; });
  }
  else if (d.bkRestore) {
    api("/operations/requests", { method:"POST", body:{kind:"restore", name:d.bkRestore} }).then(request => {
      if (!request.ok) return toast(request.error, "err");
      confirmModal(`Solicitud <b>${esc(request.requestId)}</b> para restaurar <b>${esc(d.bkRestore)}</b>. Otro Administrador debe aprobarla en Centro de operaciones. Vuelve a pulsar Restaurar después de la aprobación. Los datos actuales se reemplazarán para todos y se cerrarán las sesiones. ¿Ejecutar ahora con aprobación?`, () => api("/backups/" + encodeURIComponent(d.bkRestore), { method: "POST", body:{approvalId:request.requestId} }).then(async (r) => { if (r.error) return toast(r.error, "err"); await store.reload(); ui.backups = null; toast("Copia restaurada", "ok"); }));
    });
  }
  else if (act === "verify-clear") { ui.verifyResult = null; ui.verifyText = ""; render(); }
  else if (act === "verify-open") { ui.movDate = d.date || ""; navTo("movements"); }
  else if (act === "fc-copy") {
    const texto = listaCompraTexto(filasPrevision(), {
      negocio: store.state.settings.businessName,
      fecha: formatDate(todayISO()),
    });
    if (!texto) return toast("No hay nada que pedir con estos parámetros.", "");
    if (navigator.clipboard) navigator.clipboard.writeText(texto)
      .then(() => toast("Pedido copiado: péguelo en WhatsApp o en el correo", "ok"))
      .catch(() => download(`pedido-${todayISO()}.txt`, texto, "text/plain"));
    else download(`pedido-${todayISO()}.txt`, texto, "text/plain");
  }
  else if (d.mgHist) { marginHistoryModal(d.mgHist); }
  else if (act === "mg-csv") {
    download(`margenes-${todayISO()}.csv`, margenCsv(filasDeMargen({ soloBajos: false })), "text/csv");
    toast("Márgenes descargados en CSV", "ok");
  }
  else if (act === "mg-copy") {
    const texto = textoMargenes(filasDeMargen({ soloBajos: false }), {
      negocio: store.state.settings.businessName,
      fecha: formatDate(todayISO()),
      objetivo: objetivoDeMargen(),
    });
    if (!texto) return toast("No hay productos con costo y precio para resumir.", "");
    if (navigator.clipboard) navigator.clipboard.writeText(texto)
      .then(() => toast("Resumen copiado: péguelo en WhatsApp o en el correo", "ok"))
      .catch(() => download(`margenes-${todayISO()}.txt`, texto, "text/plain"));
    else download(`margenes-${todayISO()}.txt`, texto, "text/plain");
  }
  else if (act === "fc-csv") {
    download(`prevision-compra-${todayISO()}.csv`, previsionCsv(filasPrevision()), "text/csv");
    toast("Previsión descargada en CSV", "ok");
  }
  else if (act === "bk-ext-refresh") { ui.backupExt = undefined; render(); }
  else if (act === "bk-ext-test") {
    setBusy(true, "Enviando la copia a los destinos externos");
    api("/backups/external", { method: "POST" }).then((r) => {
      setBusy(false);
      if (r.error) return toast(r.error, "err");
      ui.backupExt = undefined;
      const p = r.parte || {};
      if (p.todoBien) toast(`Copia enviada: ${p.correctos} destino(s)`, "ok");
      else toast(`Se copió en ${p.correctos} de ${p.destinos} destino(s). Revise el detalle.`, "err");
      render();
    }).catch(() => { setBusy(false); toast("No se pudo enviar la copia externa.", "err"); });
  }
  else if (act === "srv-backup") { setBusy(true, "Creando la copia cifrada"); api("/backups", { method: "POST" }).then((r) => { setBusy(false); if (r.error) return toast(r.error, "err"); ui.backups = null; ui.backupExt = undefined; toast("Copia cifrada creada", "ok"); render(); }); }
  else if (act === "tfa-setup") { modal("Confirmar configuración 2FA", `<p>Confirma tu contraseña actual antes de generar un autenticador.</p><label>Contraseña<input id="tfaSetupPassword" type="password" autocomplete="current-password"></label><button type="button" class="btn" data-act="tfa-setup-confirm">Continuar</button>`, "tfaSetupConfirm"); render(); }
  else if (act === "tfa-setup-confirm") {
    const input = $("#tfaSetupPassword"); const password = input?.value || ""; if (input) input.value="";
    api("/2fa/setup", {method:"POST",body:{password}}).then(r => { if (r.error) return toast(r.error,"err"); ui.modal=null; ui.sec.setup=r; render(); });
  }
  else if (act === "security-refresh") { ui.sec.overview = null; ui.sec.sessions = null; render(); }
  else if (act === "tfa-cancel") { ui.sec.setup = null; render(); }
  else if (act === "codes-done") { ui.sec.codes = null; render(); }
  else if (act === "dl-codes") download("novagest-codigos-2fa.txt", `Códigos de recuperación de ${store.state.session.username}\n\n${ui.sec.codes.join("\n")}\n`, "text/plain");
  else if (act === "logout-all") api("/logout-all", { method: "POST" }).then(() => { ui.sec.sessions = null; toast("Otras sesiones cerradas", "ok"); });
  else if (act === "close-day" && !allowed("DAY_CLOSE")) { return toast("Tu rol no puede cerrar el día.", "err"); }
  else if (act === "reopen-day" && !allowed("DAY_REOPEN")) { return toast("Solo el rol ADMINISTRADOR puede reabrir un día.", "err"); }
  else if (act === "close-day") confirmModal(`¿Cerrar el día <b>${formatDate(d.date)}</b>? Nadie podrá modificar sus movimientos ni el cuadre (solo un administrador puede reabrirlo).`, () => store.closeDay(d.date).then((r) => (r.error ? toast(r.error, "err") : confetti(`<b>🔒 Día cerrado</b><span>${formatDate(d.date)}</span>`))));
  else if (act === "reopen-day") { const reason = prompt("Motivo de la reapertura (queda en la auditoría):"); if (reason) store.reopenDay(d.date, reason).then((r) => result(r, "Día reabierto")); }
  else if (act === "confirm-yes") { const fn = ui.confirm; ui.confirm = null; ui.modal = null; fn?.(); render(); }
  else if (act === "logout") { ui.sec = null; ui.usersLoaded = false; ui.backups = null; ui.backupExt = undefined; ui.license.infoTried = false; ui.license.infoLoaded = false; store.logout(); }
  else if (act === "kiosk-on") { setKiosco(true); toast("Modo mostrador activado", "ok"); render(); }
  else if (act === "kiosk-off") { setKiosco(false); toast("Modo mostrador desactivado", "ok"); render(); }
  else if (act === "kiosk-full") { document.documentElement.requestFullscreen?.().then?.(() => render()); }
  else if (act === "alerts-open") { ui.modal = alertsModalMarkup(alertasReposicion()); render(); }
  else if (act === "reorder-open") { ui.modal = reorderModalMarkup(); render(); }
  else if (act === "reorder-go") { ui.modal = null; navTo("inventory"); }
  else if (act === "alerts-go") { ui.modal = null; navTo("inventory"); }
  else if (act === "alerts-silence") {
    const lista = alertasReposicion().filter((a) => a.severity === "alta");
    try { localStorage.setItem(`novagest.alerts.visto.${store.state.session?.id}`, `${todayISO()}|${alertSignature(lista)}`); } catch {}
    ui.modal = null;
    toast("Sin avisos de reposición durante hoy.", "ok");
    render();
  }
  else if (act === "palette") openPalette(paletteCtx());
  else if (act === "cart-clear") { ui.cart = []; render(); }
  else if (act === "checkout") {
    const isFiado = ui.posPayment === "FIADO";
    const customerId = $("#posCustomer")?.value || ui.posCustomer || store.activeCustomers()[0]?.id || "";
    const r = store.posCheckout(ui.cart, { date: ui.posDate || todayISO(), center: ui.posCenter, domicilioCup: ui.posDom || 0, warehouseId: store.activeWarehouseId(), paymentType: ui.posPayment || "CONTADO", customerId, dueDate: ui.posDue || "" });
    if (r.error) return toast(r.error, "err");
    ui.cart = []; ui.posDom = 0;
    ui.lastSaleIds = r.movementIds || [];
    confetti(isFiado ? `<b>Fiado registrado en este equipo</b><span>${usd(r.total)} a ${esc(store.customerById(customerId)?.name || "cliente")} · revisa la sincronización</span>` : `<b>Venta registrada en este equipo</b><span>${usd(r.total)} · revisa la sincronización</span>`);
    const dd = ui.posDate || todayISO();
    const dayTotal = store.activeMovements().filter((m) => m.date === dd && m.type === "VENTA").reduce((a, m) => a + m.importeUsd, 0);
    const goal = store.state.settings.goalDaily;
    if (goal && dayTotal >= goal && dayTotal - r.total < goal) setTimeout(() => confetti(`<b>🏆 ¡Meta diaria cumplida!</b><span>${usd(dayTotal)}</span>`), 1200);
    render();
  }
  else if (act === "wh-demo") {
    if (!allowed("VALUES_IMPORT")) return toast("Tu rol no puede importar valores.", "err");
    confirmModal("<b>Datos de demostración, no mercancía real.</b> Se generarán cantidades ficticias del catálogo compartido en todos los almacenes salvo el principal. Se omitirán existencias y movimientos ya registrados; las cifras afectarán los totales y permitirán ventas. Haz una copia antes de continuar. ¿Deseas aplicarlo?", async () => {
      const total = store.warehousesActive().filter((w) => w.id !== store.defaultWarehouse()?.id).length;
      const actualizar = abrirProgreso("🧪 Llenando con datos de prueba", Array.from({ length: total }, (_, i) => `Almacén ${i + 1} de ${total}`));
      const r = await store.populateDemoWarehouses({ onProgress: actualizar });
      actualizar(100, r.error ? `Error: ${r.error}` : `✔ ${r.changed} existencias en ${r.warehouses} almacenes`, total, total);
      await new Promise((resolve) => setTimeout(resolve, 120));
      cerrarProgreso();
      if (r.error) return toast(r.error, "err");
      toast(`Demostración: ${r.changed} existencias en ${r.warehouses} almacenes. Revisa Entradas.`, "ok");
      render();
    });
  }
  else if (act === "wh-municipal-create") {
    if (!allowed("WAREHOUSE_EDIT")) return toast("Tu rol no puede crear almacenes.", "err");
    const { missing, duplicates } = store.missingMunicipalities();
    if (duplicates.length) return toast(`Hay duplicados: ${duplicates.map((d) => `${d.name} (${d.count})`).join(", ")}. Deja exactamente uno por municipio.`, "err");
    if (!missing.length) { toast(`Los ${TOTAL_MUNICIPIOS} municipios ya existen.`, "ok"); render(); return; }
    confirmModal(`<b>🏗️ Crear los almacenes municipales de Cuba.</b> Se crearán <b>${missing.length}</b> ${missing.length === 1 ? "almacén" : "almacenes"} (existencia cero) de los <b>${TOTAL_MUNICIPIOS} municipios</b> que aún no existen, con nombre, código y ubicación «municipio, provincia» oficiales.<br><br>Los que ya existan se conservan y no se tocan. Después conviene importar los valores reales de cada municipio (Importar valores).<br><br>¿Deseas crearlos?`, () => {
      const r = store.ensureMunicipalWarehouses("restaurar");
      if (r.error) return toast(r.error, "err");
      toast(`🏗️ Creados ${r.created.length} almacenes municipales. Revisa Entradas.`, "ok");
      render();
    });
  }
  else if (act === "wh-municipal-demo") {
    if (!allowed("VALUES_IMPORT") || !allowed("MOVEMENT_CREATE")) return toast("Tu rol no puede crear esta demostración.", "err");
    confirmModal(`<b>SIMULACIÓN: no es inventario real.</b> Se crearán los almacenes municipales que falten (los ${TOTAL_MUNICIPIOS} municipios de Cuba que aún no existan), hasta 16 productos separados con el prefijo [SIMULADO] y entradas y salidas ficticias en todos ellos, incluido Pinar del Río. No se reemplazan los productos ni movimientos existentes.<br><br><b>Atención:</b> se guardarán en esta base y afectarán existencias, informes y disponibilidad de venta. Úsalo solo en una base de pruebas y haz una copia antes. Los precios son referencias del catálogo, no precios actuales. Las divisas se consultan aparte en Monedas.<br><br>¿Deseas crear esta simulación?`, () => {
      const productos = store.activeProducts().filter((p) => p.name && !p.demoMunicipios && !/^\[SIMULADO\]/i.test(p.name));
      const total = Math.min(16, productos.length) || 1;
      const actualizar = abrirProgreso("🗺️ Simulando 168 municipios", Array.from({ length: total }, (_, i) => `Producto ${i + 1} de ${total}`));
      const r = store.populateMunicipalDemo({ onProgress: actualizar });
      actualizar(100, r.error ? `Error: ${r.error}` : `✔ ${r.products} productos y ${r.movements} movimientos en ${r.warehouses} municipios`, total, total);
      cerrarProgreso();
      if (r.error) return toast(r.error, "err");
      toast(`SIMULADO: ${r.products} productos y ${r.movements} movimientos en ${r.warehouses} municipios${r.createdMunicipalities ? ` · ${r.createdMunicipalities} almacenes municipales creados` : ""}.`, "ok");
      render();
    });
  }
  else if (act === "wh-municipal-clear") whMunicipalClearFlow();
  else if (act === "wh-municipal-delete") whMunicipalDeleteFlow();
  else if (act === "wh-province-clear") { ui.whProvince = ""; render(); }
  else if (act === "wh-new") { warehouseModal(); render(); }
  else if (act === "iv-go") { const st = ivState(); st.warehouseId = store.activeWarehouseId(); navTo("importValues"); }
  else if (act === "iv-analyze") {
    const st = ivState();
    const parsed = parseValuesText(st.text);
    st.rows = parsed.rows;
    st.last = null;
    if (!st.rows.length) return toast("No se reconoció ningún producto. Revisa que la primera columna sea el nombre (PRODUCTO).", "err");
    const sum = summarizeRows(store.state.products, st.warehouseId, st.rows);
    render();
    toast(`${sum.total} filas listas · ${sum.nuevo + sum.nuevo_almacen} nuevas · ${sum.sobrescribe} por sobrescribir`, "ok");
  }
  else if (act === "iv-addrow") { const st = ivState(); st.rows.push(...ivBlankRows(1)); render(); }
  else if (act === "iv-fillrows") { const st = ivState(); st.rows.push(...ivBlankRows(20)); render(); }
  else if (act === "iv-selall") { const st = ivState(); st.rows.forEach((r) => (r.sel = true)); render(); }
  else if (act === "iv-selnone") { const st = ivState(); st.rows.forEach((r) => (r.sel = false)); render(); }
  else if (act === "iv-selinvert") { const st = ivState(); st.rows.forEach((r) => (r.sel = r.sel === false)); render(); }
  else if (act === "iv-refresh") { const st = ivState(); summarizeRows(store.state.products, st.warehouseId, st.rows); render(); toast("Estados recalculados", "ok"); }
  else if (act === "iv-apply") ivApply();
  else if (act === "iv-clear") { const st = ivState(); st.rows = []; st.text = ""; st.last = null; st.warn = false; render(); }
  else if (act === "iv-template") ivTemplate();
  else if (act === "sec-verify") { verificarCadenaAuditoria(); }
  else if (act === "integrity-check") { verificarIntegridadDatos(); }
  else if (act === "export-xlsx") { exportXlsx(d.xlsx || "inventory", d.xlsx === "analytics" ? ui.lastAnalytics || {} : {}); }
  else if (act === "mes-prev") { ui.mesInforme = shiftMonth(ui.mesInforme || monthKey(todayISO()), -1); render(); }
  else if (act === "mes-next") { ui.mesInforme = shiftMonth(ui.mesInforme || monthKey(todayISO()), 1); render(); }
  else if (act === "sec-anchor") anclarSello();
  else if (act === "sec-anchor-del") borrarAnclaje(d.id);
  else if (act === "sec-more") { loadSecLog((ui.secLog?.page || 1) + 1); toast("Cargando más eventos…", "ok"); }
  else if (act === "health-refresh") { ui.health = null; render(); toast("Revisando el estado del servidor…", "ok"); }
  else if (act === "license-refresh") {
    if (!store.state.session) ui.license.loading = true;
    ui.license.error = null;
    render();
    LicenseManager.fetchStatus().then((st) => {
      ui.license.status = st;
      ui.license.loading = false;
      ui.license.infoLoaded = false;
      render();
      toast(st.valid ? "Licencia verificada · válida" : `Licencia: ${st.reason || "no válida"}`, st.valid ? "ok" : "err");
      loadLicenseInfo(true);
    });
  }
  else if (act === "license-refresh-info") { ui.license.infoLoaded = false; loadLicenseInfo(true).then(() => toast("Listado actualizado", "ok")); }
  else if (act === "password-visibility") {
    const input = document.getElementById("loginPassword");
    if (input) { const show = input.type === "password"; input.type = show ? "text" : "password"; t.setAttribute("aria-label", show ? "Ocultar contraseña" : "Mostrar contraseña"); t.title = show ? "Ocultar contraseña" : "Mostrar contraseña"; t.setAttribute("aria-pressed", String(show)); }
  }
  else if (act === "maintenance-enter") { ui.maintenanceEntered = true; render(); }
  else if (act === "maintenance-refresh") { refreshMaintenance(true); }
  else if (act === "license-close") { ui.license.expand = false; render(); }
  else if (act === "license-copy-message") {
    const r = (ui.license.requests || []).find((x) => String(x.id) === String(ui.license.msgRequest));
    const text = r?.message || "";
    if (!text) return toast("No hay mensaje que copiar.", "err");
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast("Mensaje copiado", "ok")).catch(() => toast(text, ""));
    else toast(text, "");
  }
  else if (act === "license-send-key") sendLicenseKeyByWhatsApp();
  else if (act === "license-dl") {
    const res = ui.license.lastGenerated;
    if (!res?.license_key) return toast("Genere primero una clave.", "err");
    const p = res.payload || {};
    const txt = [
      `Licencia de Uso · ${p.product || "NovaGest"} v${APP_VERSION}`,
      `Cliente: ${p.client_name || ""}`,
      `Tipo: ${p.type || ""}`,
      p.expires_at ? `Expira: ${LicenseManager.fmtDate(p.expires_at)}` : "Expira: Permanente",
      "",
      res.license_key,
    ].join("\n");
    download(`licencia-${String(p.client_name || "novagest").replace(/\s+/g, "-").toLowerCase()}.txt`, txt, "text/plain");
    toast("Clave descargada", "ok");
  }
  else if (act === "license-req-purge") {
    if (!adminLicense()) return toast("Solo administradores pueden limpiar las solicitudes.", "err");
    confirmModal("¿Eliminar del historial las solicitudes ya <b>atendidas</b> y <b>descartadas</b>? Las pendientes se conservan.", () => {
      api("/license/requests/purge", { method: "POST", body: { confirm: "ELIMINAR" } }).then((r) => {
        if (r.error) return toast(r.error, "err");
        if (r.counts) ui.license.counts = r.counts;
        if (r.requests) ui.license.requests = r.requests;
        toast("Historial de solicitudes limpiado", "ok");
        render();
      });
    });
  }
  else if (act === "license-continue") {
    if (ui.license.status?.valid) render();
  }
  else if (act === "license-manage") {
    openLicensePanel(d.licTabGo);
  }
  else if (act === "license-gen") {
    // Solo admin: genera licencia desde el modal
    const form = document.getElementById("licenseGenForm");
    if (!form) return;
    const fd = new FormData(form);
    const body = {
      client_name: fd.get("client_name"),
      phone: fd.get("phone"),
      term: fd.get("term") || undefined,
      type: fd.get("type"),
      days: fd.get("days") || undefined,
      max_users: fd.get("max_users"),
      max_devices: fd.get("max_devices"),
      activate: fd.get("activate") === "on",
      request_id: ui.license.genRequest ? String(ui.license.genRequest) : undefined,
    };
    ui.license.genClient = String(fd.get("client_name") || "");
    ui.license.genPhone = String(fd.get("phone") || "");
    ui.license.genTerm = String(fd.get("term") || ui.license.genTerm || "ANIO");
    api("/license/generate", { method: "POST", body }).then((r) => {
      if (r.error) return toast(r.error, "err");
      ui.license.lastGenerated = { ...r, phone: body.phone || "" };
      ui.license.genRequest = null;
      toast(`🔑 Licencia generada · ${r.payload.client_name} · ${r.payload.type}`, "ok");
      loadLicenseInfo(true);
      render();
    });
  }
  else if (act === "license-copy") {
    const key = ui.license.lastGenerated?.license_key || ui.license.info?.active?.db_row?.key || ui.license.status?.formattedKey || "";
    if (!key) return toast("No hay clave para copiar.", "err");
    if (navigator.clipboard) navigator.clipboard.writeText(key).then(() => toast("Clave copiada al portapapeles", "ok")).catch(() => toast(key, ""));
    else toast(key, "");
  }
  else if (act === "license-del") {
    // Eliminar una licencia (solo ADMINISTRADOR; el servidor también lo verifica)
    if (!allowed("LICENSE_DELETE")) return toast("Solo el rol ADMINISTRADOR puede eliminar licencias.", "err");
    const id = d.licDel || "";
    const l = (ui.license.info?.licenses || []).find((x) => String(x.id) === String(id));
    const label = l ? `<b>${esc(l.client_name)}</b> · ${esc(l.type)}` : `Nº ${esc(String(id))}`;
    const extra = l?.active ? `<br><b>⚠ Es la licencia ACTIVA</b>: al eliminarla el sistema quedará bloqueado hasta activar otra licencia.` : "";
    confirmModal(`¿Eliminar definitivamente la licencia ${label}?${extra}<br>Esta acción no se puede deshacer.`, () => {
      api(`/license/${encodeURIComponent(id)}`, { method: "DELETE" }).then((r) => {
        if (r.error) return toast(r.error, "err");
        ui.license.lastGenerated = null;
        ui.license.infoLoaded = false;
        toast("Licencia eliminada", "ok");
        reloadLicensePanel();
      });
    });
  }
  else if (act === "license-del-all") {
    // Eliminar TODAS las licencias (solo ADMINISTRADOR; el servidor también lo verifica)
    if (!allowed("LICENSE_DELETE")) return toast("Solo el rol ADMINISTRADOR puede eliminar licencias.", "err");
    const n = ui.license.info?.licenses?.length || 0;
    if (!n) return toast("No hay licencias para eliminar.", "err");
    confirmModal(`¿Eliminar <b>las ${n} licencias</b> registradas? Se borrarán también las activaciones de dispositivos.<br><b>⚠ El sistema quedará SIN licencia</b> hasta que active una nueva.`, () => {
      confirmModal("Última confirmación: se eliminarán <b>todas las licencias</b> y no se puede deshacer. ¿Continuar?", () => {
        api("/license/delete-all", { method: "POST", body: { confirm: "ELIMINAR" } }).then((r) => {
          if (r.error) return toast(r.error, "err");
          ui.license.lastGenerated = null;
          toast(`${r.deleted ?? n} licencia(s) eliminada(s)`, "ok");
          reloadLicensePanel();
        });
      });
    });
  }
  else if (act === "license-activate-inline") {
    const form = document.getElementById("licenseFormInline");
    if (!form) return;
    const fd = new FormData(form);
    const key = String(fd.get("license_key") || "").trim();
    if (!key) return toast("Pegue la clave de licencia.", "err");
    ui.license.key = key;
    LicenseManager.activate(key).then((r) => {
      if (r.ok) {
        LicenseManager.fetchStatus().then((st) => {
          ui.license.status = st;
          ui.license.key = "";
          ui.license.infoLoaded = false;
          toast(`Licencia activada · ${r.clientName} · ${st.valid ? `${st.daysLeft === -1 ? "Permanente" : `${st.daysLeft} días`}` : ""}`, "ok");
          loadLicenseInfo(true);
          render();
        });
      } else {
        toast(r.error, "err");
      }
    });
  }
  else if (act === "license-whatsapp") {
    if (!$("#licConsent")?.checked) { toast("Marca primero la casilla de privacidad para enviar la solicitud.", "err"); $("#licConsent")?.focus(); return; }
    const name = ($("#licReqName")?.value || ui.license.reqName || "").trim();
    if (!name) { toast("Escribe tu nombre o empresa para solicitar la licencia.", "err"); $("#licReqName")?.focus(); return; }
    ui.license.reqName = name;
    const phone = ($("#licReqPhone")?.value || ui.license.reqPhone || "").trim();
    ui.license.reqPhone = phone;
    LicenseManager.requestByWhatsApp({ name, term: ui.license.reqTerm || "MES", phone, status: ui.license.status }).then((r) => {
      if (r.ok) {
        toast(r.duplicate ? `Solicitud #${r.id} ya registrada · abriendo WhatsApp…` : `Solicitud #${r.id} registrada · abriendo WhatsApp…`, "ok");
        ui.license.infoLoaded = false;
        loadLicenseInfo(true);
      } else {
        toast(r.error || "Se abrió WhatsApp con tu solicitud.", "err");
      }
    });
  }
  else if (act === "license-copy-device") {
    const id = LicenseManager.deviceId();
    if (navigator.clipboard) navigator.clipboard.writeText(id).then(() => toast("ID de dispositivo copiado", "ok")).catch(() => toast(id, ""));
    else toast(id, "");
  }
  else if (act === "scan-camera") startBarcodeScanner();
  else if (act === "scan-stop") stopBarcodeScanner();
  else if (act === "scan-inventory") {
    ui.route = "pos"; navTo("pos");
    setTimeout(() => { $("#barcodeInput")?.focus(); startBarcodeScanner(); }, 60);
  }
  else if (act === "legal-back") { ui.route = store.state.session ? "home" : "home"; if (!store.state.session) { ui.route = "home"; } history.replaceState(null, "", store.state.session ? "#home" : "#"); render(); }
  else if (act === "new-ficha") {
    ui.fichaEdit = { id: null, productId: "", currency: "USD", validFrom: todayISO(), yieldQty: 10, yieldUnit: "comensales", observations: "", items: [{ materialId: "", description: "", quantity: "", unit: "unidad", unitCost: "" }] };
    ui.fichaTab = "fichas";
    render();
    $("#fichaProduct")?.focus();
  }
  else if (act === "ficha-add-item") { readFichaEditor(); ui.fichaEdit?.items.push({ materialId: "", description: "", quantity: "", unit: "unidad", unitCost: "" }); render(); }
  else if (act === "ficha-cancel") { ui.fichaEdit = null; render(); }
  else if (act === "new-customer") { customerModal(null); render(); }
  else if (act === "bulk-customers") { bulkCustomerModal(); render(); }
  else if (act === "bulk-credits") { bulkCreditModal(); render(); }
  else if (act === "bulk-add-row") { const tbody = $("#bulkCustomerForm tbody"); if (tbody && tbody.rows.length < 200) tbody.insertAdjacentHTML("beforeend", bulkCustomerRowMarkup()); else toast("Máximo 200 filas por lote.", "err"); }
  else if (act === "bulk-credit-add-row") { const tbody = $("#bulkCreditForm tbody"); if (tbody && tbody.rows.length < 200) tbody.insertAdjacentHTML("beforeend", bulkCreditRowMarkup()); else toast("Máximo 200 filas por lote.", "err"); }
  else if (act === "bulk-csv-template") { const csv = 'Cliente,Teléfono,Correo,Dirección,Límite USD,Notas\n"Ejemplo Cliente",5350000000,cliente@example.com,"Calle 1",250,"Referencia"\n'; const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], {type:"text/csv;charset=utf-8"})); a.download = "plantilla-clientes.csv"; a.click(); URL.revokeObjectURL(a.href); }
  else if (act === "bulk-credit-template") { const csv = `Cliente,Fecha,Vence,Importe USD,Concepto,Notas\n"Ejemplo Cliente",${todayISO()},,25.50,"Venta anotada","Referencia"\n`; const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], {type:"text/csv;charset=utf-8"})); a.download = "plantilla-fiados.csv"; a.click(); URL.revokeObjectURL(a.href); }
  else if (act === "toggle-customer-archived") { ui.customerShowArchived = !ui.customerShowArchived; render(); }
  else if (act === "new-supplier") { supplierModal(); render(); }
  else if (act === "new-receipt") { supplierReceiptModal(); render(); }
  else if (act === "new-credit") { creditModal(ui.posCustomer || ""); render(); }
  else if (act === "export-customers") exportCustomers();
  else if (act === "export-credits") exportCredits();
  else if (act === "tour") startTour();
  else if (act === "scroll-top") {
    const sc = $("#contenido");
    if (sc && sc.scrollTo) sc.scrollTo({ top: 0, behavior: "smooth" });
    else if (sc) sc.scrollTop = 0;
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  }
  else if (act === "favorite-toggle") {
    if (!toggleFavorite(localStorage, store.state.session, routes, ui.route)) return toast("No se pudo guardar: máximo ocho favoritos o almacenamiento no disponible.", "err");
    render();
  }
  else if (act === "operations-refresh") {
    Promise.all([api("/operations/status"), api("/devices"), api("/operations/checklist"), api("/operations/requests")]).then(([status, devices, safety, approvals]) => {
      if (!status.ok || !devices.ok || !safety.ok || !approvals.ok) return toast(status.error || devices.error || safety.error || approvals.error || "No se pudo consultar el centro.", "err");
      ui.operationsData = { ...devices, ...safety, requests: approvals.requests, maintenance: status.maintenance, noticeStatus: status.noticeStatus }; store.maintenance = { ...status.maintenance, enabled: !!status.maintenance.enabled }; render();
    }).catch(() => toast("No se pudo consultar el centro.", "err"));
  }
  else if (act === "critical-approve") {
    confirmModal("¿Confirmas que revisaste la solicitud? Autoriza a otro Administrador a ejecutar esa operación crítica una sola vez.", () => api("/operations/approve", { method:"POST", body:{id:d.id} }).then(r => { toast(r.ok ? "Solicitud aprobada. El solicitante puede continuar." : r.error, r.ok ? "ok" : "err"); ui.operationsData = null; render(); }));
  }
  else if (act === "reset-check") {
    const id = $("#resetApproval")?.value.trim();
    if (!id) return toast("Primero solicita aprobación; el ID se completa automáticamente.", "err");
    api("/operations/check-approval", {method:"POST", body:{id, previewId:ui.resetPreview?.previewId}}).then(r => {
      const status = $("#resetApprovalStatus");
      if (status) status.textContent = r.message || r.error || "No se pudo comprobar la aprobación.";
    }).catch(() => toast("No se pudo consultar. No se ha ejecutado el vaciado.", "err"));
  }
  else if (act === "reset-request") {
    api("/operations/requests", {method:"POST", body:{kind:"reset", previewId:ui.resetPreview?.previewId}}).then(r => {
      if (!r.ok) return toast(r.status === 404 ? "El servidor no admite aprobaciones. Actualiza la carpeta completa, reinicia el servidor y recarga la Web." : r.error, "err");
      const input = $("#resetApproval"); if (input) input.value = r.requestId;
      toast("Solicitud creada. Otro Administrador debe aprobarla en Centro de operaciones.", "ok", false);
    });
  }
  else if (act === "maintenance-ack") {
    api("/operations/acknowledge", {method:"POST",body:{noticeId:d.id}}).then(r => {
      if (!r.ok) return toast(r.error || "No se pudo registrar el acuse.","err");
      ui.maintenanceAckId=r.noticeId; toast("Lectura confirmada. Guarda y sincroniza antes de la pausa.","ok"); render();
    });
  }
  else if (act === "maintenance-history") {
    api("/operations/maintenance-history").then(r => { if (!r.ok) return toast(r.error || "No se pudo consultar la bitácora.","err"); ui.maintenanceHistory=r; render(); });
  }
  else if (act === "maintenance-plan-save" || act === "maintenance-plan-clear") {
    const clear = act === "maintenance-plan-clear";
    const startsAt = Math.floor(new Date($("#maintenanceStarts")?.value).getTime()/1000);
    const endsAt = Math.floor(new Date($("#maintenanceEnds")?.value).getTime()/1000);
    const message = $("#maintenanceMessage")?.value.trim();
    if (!clear && (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || !message)) return toast("Indica fechas válidas y el aviso público.", "err");
    api("/operations/maintenance-plan", {method:"POST",body:clear ? {clear:true} : {startsAt,endsAt,message}}).then(r => {
      if (!r.ok) return toast(r.error || "No se pudo publicar el aviso.", "err");
      store.maintenance = {...store.maintenance,plan:r.plan}; ui.operationsData=null;
      toast(clear ? "Aviso retirado" : "Aviso publicado; el mantenimiento se activa manualmente.", "ok"); render();
    }).catch(() => toast("No se pudo guardar el aviso.", "err"));
  }
  else if (act === "maintenance-toggle") {
    const reason = $("#maintenanceReason")?.value.trim();
    if (!reason) return toast("Escribe el motivo.", "err");
    const enabled = d.enabled === "true";
    const confirmChange = summary => { confirmModal(summary, () => {
      api("/operations/maintenance", { method: "POST", body: { enabled, reason } }).then(r => {
        if (!r.ok) return toast(r.error, "err");
        store.maintenance = { ...r.maintenance, enabled: !!r.maintenance.enabled }; ui.maintenanceEntered = false; ui.operationsData = null; toast(enabled ? "Mantenimiento activado" : "Operaciones reanudadas", "ok"); render();
      });
    }); render(); };
    if (enabled) confirmChange("¿Pausar todas las escrituras operativas? Coordina antes con los usuarios.");
    else api("/operations/checklist").then(r => {
      if (!r.ok) return toast(r.error || "No se pudo revisar la reapertura. No se cambió el mantenimiento.", "err");
      const c=r.checklist;
      confirmChange(`<h3>Revisión previa a la reapertura</h3><ul><li>Servidor: respondió a la comprobación.</li><li>Copia reciente: ${c.backupRecent ? "Sí" : "NO"}.</li><li>Copia ensayada con la misma huella: ${c.rehearsed ? "Sí" : "NO"}.</li><li>Dispositivos con pendientes: ${esc(c.pendingSessions)}; sin reporte reciente: ${esc(c.unknownSessions)}.</li></ul><p>${c.ready ? "Comprobaciones de preparación completas." : "Hay puntos pendientes. Revisa los riesgos antes de continuar."} Esta lista no garantiza ausencia de errores.</p><p>¿Confirmas la reapertura?</p>`);
    }).catch(() => toast("No se pudo revisar la reapertura. El mantenimiento continúa.", "err"));
  }
  else if (act === "drawer") { if (innerWidth > 860) ui.railHidden = !ui.railHidden; else ui.drawer = !ui.drawer; render(); }
  else if (act === "clear-q") { ui.q = ""; ui.movLimit = 250; render(); $("#globalSearch")?.focus(); }
  else if (act === "clear-date") { ui.movDate = ""; ui.movLimit = 250; render(); }
  else if (act === "mov-more") { ui.movLimit = (Number(ui.movLimit) || 250) + 250; render(); }
  else if (act === "mov-all") { ui.movLimit = Number.MAX_SAFE_INTEGER; render(); }
  else if (act === "theme") { ui.themePanel = !ui.themePanel; render(); }
  else if (act === "theme-cycle") { const pal = nextPalette(paletaActual()); toast(`Paleta: ${paletteLabel(pal)}`, "ok", false); store.saveSettings({ palette: pal }); }
  else if (act === "theme-close") { ui.themePanel = false; ui.palettePreview = null; render(); }
  else if (act === "recover") { ui.recover = true; render(); }
  else if (act === "back-login") { ui.recover = false; ui.question = null; ui.recNeed2fa = false; ui.pending2fa = null; ui.loginErr = null; render(); }
  else if (act === "new-service") { if (!allowed("INVENTORY_EDIT")) return toast("Tu rol no puede administrar servicios.", "err"); serviceModal(); render(); }
  else if (act === "new-product") { productModal(null); render(); }
  else if (act === "new-movement") { movementModal(); render(); }
  else if (act === "divisa-update") {
    if (!allowed("EXCHANGE_EDIT") || ui.loadingDivisa) return;
    ui.loadingDivisa = true;
    ui.divisaNotice = null;
    render();
    api("/exchange/divisa", { timeout: 20000 }).then((data) => {
      if (data.error || !data.ok) return toast(data.error || "No se pudo consultar Divisa.", "err");
      const rates = data.rates || {};
      const missing = CURRENCIES.filter((c) => !Object.hasOwn(rates, c));
      const rows = CURRENCIES.filter((c) => Object.hasOwn(rates, c)).map((c) => {
        const prior = store.state.rates.find((r) => r.currency === c && r.date === data.date);
        return `${esc(c)}: ${esc(String(rates[c]))} CUP${prior ? ` (guardada ese día: ${esc(String(prior.rate))})` : ""}`;
      }).join("<br>");
      confirmModal(`<b>Divisa · mercado informal</b><br>Publicado: ${esc(data.publishedAt)}<br>Se reemplazarán las tasas registradas para la misma fecha.<br>${rows}<br>${missing.length ? `No publicadas por Divisa: <b>${esc(missing.join(", "))}</b>. No se modificarán.` : ""}<br>¿Aplicar estas referencias?`, () => {
        const result = store.importDivisaRates(data);
        if (result.error) return toast(result.error, "err");
        ui.divisaNotice = `Divisa: ${result.count} tasas registradas para ${result.date}.${result.missing.length ? ` Sin actualizar: ${result.missing.join(", ")}.` : ""}`;
        toast(ui.divisaNotice, "ok");
      });
    }).catch(() => toast("No se pudo consultar Divisa.", "err")).finally(() => { ui.loadingDivisa = false; render(); });
  }
  else if (act === "exchange-status") {
    api("/exchange/status").then(data => {
      if (!data.ok) return toast(data.error || "No se pudo consultar el estado.", "err");
      ui.exchangeStatus = data; render();
    }).catch(() => toast("No se pudo consultar el estado.", "err"));
  }
  else if (act === "eltoque-update") {
    if (!allowed("EXCHANGE_EDIT") || ui.loadingEltoque) return;
    ui.loadingEltoque = true;
    render();
    api("/exchange/eltoque", { timeout: 20000 }).then((data) => {
      if (data.error || !data.ok) {
        modal("Consulta de elTOQUE no disponible", `<p role="alert">${esc(data.error || "No se pudo consultar la fuente.")}</p><p>No se han cambiado tus tasas. El acceso desde el navegador puede funcionar aunque el proveedor bloquee al servidor. No se reemplaza una fuente por otra sin tu decisión.</p><div class="row mt14"><a class="btn ghost" href="https://eltoque.com/tasas-de-cambio-cuba" target="_blank" rel="noopener noreferrer">Abrir elTOQUE</a><button type="button" class="btn" data-act="new-rate">Registrar manualmente</button><button type="button" class="btn ghost" data-act="divisa-update">Consultar Divisa</button>${botonCerrar()}</div>`, "eltoqueHelpForm");
        return;
      }
      const result = store.importEltoqueRates(data);
      if (result.error) return toast(result.error, "err");
      toast(`${result.count} tasas de elTOQUE registradas para ${result.date}.`, "ok");
    }).catch(() => toast("No se pudo consultar elTOQUE.", "err")).finally(() => { ui.loadingEltoque = false; render(); });
  }
  else if (act === "project-reset") {
    if (!allowed("WAREHOUSE_CLEAR")) return;
    if (store.dirty || store.saving || store.sync !== "ok") return toast("Espera a que todos los cambios estén guardados antes de revisar el vaciado.", "err");
    api("/project/reset-preview").then(preview => {
      if (!preview.ok) {
        if (preview.status === 404) {
          modal("La Web y el servidor no están actualizados juntos", `<p>El servidor no reconoce la vista previa del vaciado. No se ha borrado ningún dato.</p><ol><li>Actualiza la carpeta completa de NovaGest, no solo web/.</li><li>Detén el servidor en el Panel de Control y vuelve a iniciarlo desde esa carpeta.</li><li>Comprueba que solo haya un servidor escuchando en el puerto 8443.</li><li>Ejecuta desde la carpeta actual: <code>python tools/diagnose_runtime.py --url https://localhost:8443</code>. Si indica otra revisión o reinicio pendiente, resuélvelo antes de continuar.</li><li>Recarga la Web y vuelve a abrir la vista previa.</li></ol><p>No elimines manualmente la base ni borres el almacenamiento del navegador: podrías perder cambios pendientes.</p><div class="row"><button type="button" class="btn" data-act="close-modal">Entendido</button></div>`, "serverUpgradeHelp"); render(); return;
        }
        return toast(preview.error || "No se pudo revisar el proyecto.", "err");
      }
      ui.resetPreview = { version: preview.version, previewId: preview.previewId };
    modal("Vaciar datos del proyecto", `<p>Se eliminarán productos, almacenes, movimientos, clientes, créditos, tasas, historiales, cuadres, fichas y operaciones financieras. Se conservan usuarios, licencias, configuración, catálogo contable y auditoría de seguridad. Se crea una copia previa verificada y se cierran todas las sesiones.</p><p>Los dispositivos con cambios offline deberán revisarlos: no se fusionarán automáticamente.</p><div class="table-wrap"><table><thead><tr><th>Datos que se vaciarán</th><th>Cantidad</th></tr></thead><tbody>${Object.entries(preview.counts).map(([key, count]) => `<tr><td>${esc(resetLabels[key] || key)}</td><td>${esc(count)}</td></tr>`).join("")}</tbody></table></div><p><button type="button" class="btn ghost" data-act="reset-request">Solicitar aprobación de otro Administrador</button></p><p class="hint">1. Solicita el ID. 2. Otra persona con cuenta Administrador entra en Centro de operaciones, actualiza y aprueba ese ID. 3. Comprueba aquí la aprobación antes de escribir tus credenciales. Caduca a los 30 minutos; si cambian los datos, hay que repetirla. No compartas contraseñas ni códigos.</p><label>ID de solicitud aprobada<input id="resetApproval" name="approvalId" autocomplete="off"></label><button type="button" class="btn ghost" data-act="reset-check">Comprobar aprobación</button><p id="resetApprovalStatus" role="status" aria-live="polite"></p><label>Contraseña actual<input id="resetPassword" name="resetPassword" type="password" autocomplete="current-password" required></label><label>Código 2FA de seis dígitos<input id="resetCode" name="resetCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label><p class="hint">Es obligatorio tener 2FA activado. Si acabas de entrar con un código, espera al siguiente.</p><label>Escribe VACIAR PROYECTO<input id="resetConfirmation" name="resetConfirmation" autocomplete="off"></label><div class="row mt14"><button type="button" class="btn danger" data-act="project-reset-confirm">Crear copia y vaciar</button><button type="button" class="btn ghost" data-act="close-modal">Cancelar</button></div>`, "resetProjectForm"); render();
    }).catch(() => toast("No se pudo obtener la vista previa.", "err"));
  }
  else if (act === "project-reset-confirm") {
    if (!allowed("WAREHOUSE_CLEAR") || ui.resetBusy) return;
    if ($("#resetConfirmation")?.value !== "VACIAR PROYECTO") return toast("Escribe exactamente VACIAR PROYECTO.", "err");
    if (!$("#resetApproval")?.value.trim()) return toast("Solicita y comprueba primero la aprobación de otro Administrador.", "err");
    if (!$("#resetPassword")?.value || !/^\d{6}$/.test($("#resetCode")?.value.trim() || "")) return toast("Escribe tu contraseña y un código 2FA nuevo de seis dígitos.", "err");
    ui.resetBusy = true; t.disabled = true;
    const credentials = { approvalId: $("#resetApproval")?.value.trim() || "", password: $("#resetPassword")?.value || "", code: $("#resetCode")?.value || "" };
    $("#resetPassword").value = ""; $("#resetCode").value = "";
    store.resetProject({ ...ui.resetPreview, ...credentials }).then(r => {
      if (r.error) toast(r.error, "err");
      else { ui.modal = null; toast(`Proyecto vaciado. Copia: ${r.backup}. Vuelve a iniciar sesión.`, "ok"); }
    }).catch(() => toast("No se recibió confirmación. Recarga y verifica antes de reintentar.", "err")).finally(() => { ui.resetBusy = false; render(); });
  }
  else if (act === "new-rate") { rateModal(); render(); }
  else if (act === "new-user") { userModal(); render(); }
  else if (act === "rm-img") { ui.pendingImage = null; const img = $(".img-pick .thumb"); if (img) img.outerHTML = `<span class="thumb ph th72">∅</span>`; }
  else if (act === "fill-mov") {
    const date = ui.cuadreDate || lastDataDate();
    const tt = cuadreCalc(store.cuadreFor(date), store.activeMovements().filter((m) => m.date === date));
    $("#cuadreForm [name=comisionesCup]").value = tt.comisionesMov;
    $("#cuadreForm [name=domiciliosCup]").value = tt.domiciliosMov;
  }
  else if (act === "del-cuadre") confirmModal("¿Eliminar el cuadre de este día?", () => result(store.deleteCuadre(d.id), "Cuadre eliminado"));
  else if (act === "empty-trash") confirmModal("¿Vaciar la papelera? Todo se eliminará definitivamente.", () => { store.emptyTrash(); toast("Papelera vaciada", "ok"); });
  else if (act === "close-modal") {
    if (t.tagName !== "DIV" || e.target === t) { ui.modal = null; render(); }
  }
  else if (act === "do-backup") { download("novagest-backup.json", store.exportBackup(), "application/json"); toast("Copia descargada", "ok"); }
  else if (act === "reset") confirmModal("Esto reemplaza los datos del servidor (para todos) por el catálogo inicial de demostración de NovaGest. Crea antes una copia.", () => { store.resetDemo(); toast("Datos iniciales de demostración restablecidos", "ok"); });
  else if (act === "export-csv") exportComprobacion();
  else if (act === "export-heat") {
    const grid = heatmapGrid(store.activeMovements(), { weeks: 8, endDate: (dailySeries().at(-1)?.d) || todayISO() });
    download(`ventas_por_dia_${todayISO()}.csv`, "\uFEFF" + heatmapCsv(grid), "text/csv");
    toast("Mapa de calor exportado a CSV", "ok");
  }
  else if (act === "survey-save") {
    const f = document.getElementById("surveyForm");
    const txt = f?.querySelector("textarea")?.value.trim() || "";
    const nota = Number(f?.querySelector("select")?.value || 0);
    if (!nota) return toast("Elige una valoración o déjala: la encuesta es voluntaria.", "err");
    (store.state.surveys ||= []).push({ id: `sv${Date.now().toString(36)}`, date: todayISO(), score: nota, comment: txt.slice(0, 500), role: role() });
    store.emit(); toast("Gracias: encuesta guardada solo en este equipo.", "ok");
  }
  else if (act === "survey-export") {
    const rows = [["fecha", "rol", "valoracion", "comentario"], ...(store.state.surveys || []).map((s) => [s.date, s.role, s.score, s.comment || ""])];
    download(`encuesta_novagest_${todayISO()}.csv`, "\uFEFF" + rows.map((r) => r.map((v) => csvCell(v, ";")).join(";")).join("\n"), "text/csv");
  }
  else if (act === "export-mov") exportMovements();
  else if (act === "export-inv") exportInventory();
  else if (act === "export-movements-view") exportMovementsView();
  else if (act === "export-weekly") exportWeekly();
  else if (act === "export-monthly") exportMonthly();
  else if (act === "install-app") {
    const evt = deferredInstall;
    deferredInstall = null;
    if (evt) { evt.prompt(); evt.userChoice?.then?.(() => render()); }
  }
  else if (act === "print") printCurrentView();
  // W-09: si este clic abrió un diálogo, se recuerda el botón para devolverle el foco.
  if (ui.modal && !ui.modalReturn && openerBefore && openerBefore !== document.body) ui.modalReturn = openerBefore;
}

/* ============================ EXPORTS ============================ */
/**
 * Deja constancia de que un ticket se imprimió (S-10).
 *
 * Solo se envía la referencia de la venta y el código: ni el contenido del
 * ticket ni datos del cliente. Si el servidor no está disponible, la impresión
 * sigue adelante y no se avisa de nada.
 */
function recordPrint(movs, width) {
  try {
    const list = Array.isArray(movs) ? movs.filter(Boolean) : [];
    const first = list[0];
    if (!first) return;
    const saleId = list.every((m) => m.saleId && m.saleId === first.saleId) ? first.saleId : "";
    const totals = ticketTotals(list);
    const code = saleId
      ? ticketCode({ saleId, date: first.date, total: totals.total, lines: totals.lines }, store.verifySecret())
      : "";
    if (!saleId && !code) return;
    const kind = ui._lastPrintedSale === saleId ? "reimpresion" : "ticket";
    ui._lastPrintedSale = saleId || ui._lastPrintedSale;
    api("/prints", { method: "POST", body: { saleId, code, width: Number(width) === 80 ? 80 : 58, kind, copies: 1 } })
      .catch(() => {});
  } catch { /* la impresión nunca depende del registro */ }
}

function printCurrentView() {
  const date = ui.cuadreDate || lastDataDate();
  let label = "";
  if (ui.route === "cuadre") label = `Cuadre diario · ${formatDate(date)}`;
  else if (ui.route === "weekly") {
    const range = weekRange(ui.weekDate || lastDataDate());
    label = `Informe semanal · ${formatDate(range.from)}-${formatDate(range.to)}`;
  } else if (ui.route === "monthly") {
    label = `Informe mensual · ${monthLabel(ui.mesInforme || todayISO())}`;
  } else if (ui.route === "reports") {
    const range = reportContext();
    label = `Informe · ${formatDate(range.from)}-${formatDate(range.to)}`;
  } else if (ui.route === "inventory") label = "Inventario";
  else if (ui.route === "movements") label = `Movimientos${ui.movDate ? ` · ${formatDate(ui.movDate)}` : ""}`;
  else if (ui.route === "warehouses" && ui.pdfWarehouseId) label = `Inventario · ${store.warehouseName(ui.pdfWarehouseId)}`;
  else if (ui.route === "fichas") { const f = store.fichaById(ui.fichaSel); label = f ? `Ficha de Costo · ${f.productName} v${f.version}` : "Fichas de costo · IPV"; }
  else label = routes[ui.route]?.title || "Informe";

  const previousTitle = document.title;
  const printedWarehouse = ui.pdfWarehouseId;
  document.title = `${store.state.settings.businessName || "NovaGest"} - ${label}`;
  const cleanup = () => {
    document.title = previousTitle;
    if (printedWarehouse && ui.pdfWarehouseId === printedWarehouse) { ui.pdfWarehouseId = null; render(); }
  };
  window.addEventListener("afterprint", cleanup, { once: true });
  window.print();
}

/** Datos del negocio y del día que necesitan los tickets. */
function ticketOptions(width = 58) {
  return {
    businessName: store.state.settings.businessName,
    cupUsd: store.rateOn("USD", todayISO()),
    seller: store.state.session?.displayName || "",
    width: Number(width) === 80 ? 80 : 58,
    verifySecret: store.verifySecret(),
  };
}

/* ========================= VERIFICAR TICKET (W-16) ========================= */

const VERIFY_MENSAJES = {
  "no-entendido": ["✖ No se reconoce el texto", "Pegue el contenido del QR completo (empieza por NVG1) o escriba el código impreso, con su guion: ABC-DEF."],
  "no-existe": ["✖ No consta ninguna venta con ese código", "Puede ser de otro negocio u otro equipo. Compruebe el código y que esté en la instalación correcta."],
  anulado: ["✖ La venta fue anulada", "El ticket salió de una venta que después se envió a la papelera o se eliminó."],
  "no-coincide": ["✖ Los datos no coinciden", "El código existe pero el total, la fecha o las líneas no cuadran con la venta registrada: el ticket pudo ser alterado."],
};

/** Comprueba el texto pegado (QR completo o solo el código). */
function doVerify(text) {
  const raw = String(text || "").trim();
  if (!raw) return toast("Escriba el código o pegue el texto del QR.", "err");
  const secret = store.verifySecret();
  let result;
  if (raw.includes("NVG1|")) {
    result = verifyTicket(raw, store.state.movements, secret);
  } else {
    const g = findSaleByCode(raw, store.state.movements, secret);
    result = g
      ? { ok: true, sale: g.saleId, total: g.total, date: g.date, lines: g.lines, code: raw.toUpperCase() }
      : { ok: false, reason: "no-existe" };
  }
  ui.verifyResult = result;
  ui.verifyText = raw;
  render();
}

function verifyView() {
  const r = ui.verifyResult;
  const [titulo, detalle] = r && !r.ok ? (VERIFY_MENSAJES[r.reason] || VERIFY_MENSAJES["no-entendido"]) : ["", ""];
  const resultado = !r ? "" : r.ok
    ? `<div class="card mt14 verify-ok">
        <div class="card-h"><span class="k">✔ Ticket auténtico</span><span class="tag venta">${esc(r.code || "")}</span></div>
        <p>La venta existe en este negocio y sus importes coinciden con el ticket.</p>
        <div class="hline"><span>Fecha</span><b>${formatDate(r.date)}</b></div>
        <div class="hline"><span>Total</span><b>${usd(r.total)}</b></div>
        <div class="hline"><span>Líneas</span><b>${qty(r.lines)}</b></div>
        <div class="row mt10"><button class="btn small" data-act="verify-open" data-date="${esc(r.date)}">Ver la venta en Movimientos</button></div>
      </div>`
    : `<div class="card mt14 verify-bad">
        <div class="card-h"><span class="k">${esc(titulo)}</span><span class="tag salida">Revisar</span></div>
        <p>${esc(detalle)}</p>
      </div>`;
  return `<div class="card">
    <div class="card-h"><span class="k">✅ Verificar un ticket</span><span class="hint">Comprueba que el papel salió de una venta real</span></div>
    <p class="hint">Escriba el <b>código impreso</b> al pie del ticket (por ejemplo <span class="mono">ABC-DEF</span>) o pegue el texto del QR, que empieza por <span class="mono">NVG1</span>. La comprobación se hace contra las ventas de este negocio: no se envía nada fuera.</p>
    <form id="verifyForm" class="form-grid">
      <label class="span-2">Código o texto del QR
        <input id="verifyInput" name="codigo" autocomplete="off" spellcheck="false" placeholder="ABC-DEF" value="${esc(ui.verifyText || "")}">
      </label>
      <div class="span-2 row"><button class="btn">Verificar ticket</button>${r ? `<button type="button" class="btn ghost" data-act="verify-clear">Limpiar</button>` : ""}</div>
    </form>
  </div>
  ${resultado}
  <div class="card mt14">
    <div class="card-h"><span class="k">Cómo leerlo</span></div>
    <div class="hline"><span><b>✔ Auténtico</b></span><b>Código, fecha, total y líneas coinciden con la venta registrada</b></div>
    <div class="hline"><span><b>✖ No consta</b></span><b>No hay ninguna venta con ese código en este negocio</b></div>
    <div class="hline"><span><b>✖ No coincide</b></span><b>El código existe pero los importes del papel no cuadran</b></div>
    <div class="hline"><span><b>✖ Anulada</b></span><b>La venta se envió a la papelera después de imprimir</b></div>
    <p class="hint mt10">Los tickets impresos antes de esta versión no llevan código: para esos papeles la comprobación es manual, en Movimientos.</p>
  </div>`;
}

/**
 * Imprime un ticket térmico (58/80 mm) sin tocar el resto de la interfaz.
 *
 * El HTML se coloca en un contenedor aparte y se marca el documento con
 * `print-ticket-58` / `print-ticket-80`: la hoja de estilos cambia el tamaño de
 * página (`@page ticket58` / `@page ticket80`) y oculta la aplicación.
 */
function printTicket(html, width = 58) {
  if (!html) return;
  const w = Number(width) === 80 ? 80 : 58;
  let box = $("#ticketArea");
  if (!box) {
    box = document.createElement("section");
    box.id = "ticketArea";
    box.setAttribute("aria-hidden", "true");
    document.body.appendChild(box);
  }
  box.className = `ticket-area ticket-${w}`;
  box.innerHTML = html;
  const root = document.documentElement;
  root.classList.add(`print-ticket-${w}`);
  const cleanup = () => {
    root.classList.remove(`print-ticket-${w}`);
    box.remove();
  };
  window.addEventListener("afterprint", cleanup, { once: true });
  window.print();
  setTimeout(() => { if (root.classList.contains(`print-ticket-${w}`)) cleanup(); }, 60000);
}

function exportComprobacion() {
  const { from, to, warehouseId, valid } = reportContext();
  if (!valid) return toast("Revisa las fechas del período personalizado.", "err");
  const rows = comprobacionRows(from, to, warehouseId);
  const lines = ["PRODUCTO,ALMACEN,STOCK APERTURA,VENTAS,ENTRADAS,SALIDAS,STOCK CALCULADO,STOCK CIERRE,IMPORTE LISTA USD,IMPORTE REAL USD,COSTO HISTORICO USD,UTILIDAD BRUTA USD,COMISION CUP,DIFERENCIA USD"];
  for (const r of rows) lines.push([r.p.name, warehouseId ? store.warehouseName(warehouseId) : "Todos", r.opening, r.v, r.e, r.s, r.calc, r.closing, r.orig, r.real, r.cost, r.profit, r.commissionCup, r.diff].map(csv).join(","));
  download(`informe_${from}_${to}.csv`, "\uFEFF" + lines.join("\n"), "text/csv");
}
function exportMovements() {
  const { from, to, warehouseId, valid } = reportContext();
  if (!valid) return toast("Revisa las fechas del período personalizado.", "err");
  const lines = ["FECHA,PRODUCTO,ALMACEN,MOVIMIENTO,CANTIDAD,PRECIO USD,IMPORTE USD,COSTO UNITARIO USD,COSTO USD,COMISION CUP,TIPO,DOMICILIO CUP,STOCK INICIAL,STOCK FINAL,OBS"];
  for (const m of store.activeMovements().filter((movement) => inRange(movement.date, from, to) && (!warehouseId || store.warehouseOf(movement) === warehouseId))) {
    lines.push([m.date, m.productName, store.warehouseName(store.warehouseOf(m)), m.type, m.quantity, m.unitPriceUsd, m.importeUsd, m.unitCostUsd, m.costoUsd, m.comisionCup, m.center, m.domicilioCup, m.stockInicial, m.stockFinal, m.notes].map(csv).join(","));
  }
  download(`movimientos_${from}_${to}.csv`, "\uFEFF" + lines.join("\n"), "text/csv");
}
function exportMovementsView() {
  const rows = movementViewRows();
  const lines = ["FECHA,PRODUCTO,ALMACEN,MOVIMIENTO,CANTIDAD,PRECIO USD,IMPORTE USD,COSTO UNITARIO USD,COSTO USD,COMISION CUP,TIPO,DOMICILIO CUP,STOCK INICIAL,STOCK FINAL,OBS"];
  for (const movement of rows) {
    lines.push([movement.date, movement.productName, store.warehouseName(store.warehouseOf(movement)), movement.type, movement.quantity,
      movement.unitPriceUsd, movement.importeUsd, movement.unitCostUsd, movement.costoUsd, movement.comisionCup,
      movement.center, movement.domicilioCup, movement.stockInicial, movement.stockFinal, movement.notes].map(csv).join(","));
  }
  const suffix = ui.movDate || todayISO();
  download(`movimientos_${ui.movDate ? suffix : "todos"}.csv`, "\uFEFF" + lines.join("\n"), "text/csv");
  toast(`${rows.length} movimientos exportados`, "ok");
}

function exportInventory() {
  const whs = store.warehousesActive();
  const head = ["Nº", "PRODUCTOS", "STOCK INICIAL", "STOCK ACTUAL", ...whs.map((w) => `EXIST. ${w.name}`), "PRECIO VENTA", "P. COSTO", "COMISION", "CATEGORIA", "OBSERVACIONES"];
  const lines = [head.map(csv).join(",")];
  store.activeProducts().forEach((p, i) => lines.push([i + 1, p.name, p.stockInicial, p.stockActual, ...whs.map((w) => store.stockIn(p, w.id)), p.precioVentaUsd, p.precioCostoUsd, p.comisionCup, p.category, p.observaciones].map(csv).join(",")));
  download("inventario.csv", "\uFEFF" + lines.join("\n"), "text/csv");
}
/** CSV de todo lo que hay en un almacén (para contar o revisar). */
function exportWarehouse(warehouseId) {
  const w = store.warehouseById(warehouseId);
  if (!w) return;
  const rows = store.warehouseInventory(warehouseId);
  const head = ["Nº", "PRODUCTOS", "EXIST. INICIAL", "EXISTENCIA", "PRECIO VENTA", "P. COSTO", "VALOR", "CATEGORIA", "OBSERVACIONES"];
  const lines = [head.join(",")];
  rows.forEach((r, i) => lines.push([i + 1, r.p.name, r.inicial, r.qty, r.p.precioVentaUsd, r.p.precioCostoUsd, round2(Math.max(0, r.qty) * r.p.precioVentaUsd), r.p.category, r.p.observaciones].map(csv).join(",")));
  download(`almacen_${(w.code || "x").toLowerCase()}_${todayISO()}.csv`, "\uFEFF" + lines.join("\n"), "text/csv");
  toast(`${rows.length} productos de «${w.name}» exportados`, "ok");
}
function exportMonthly() {
  const inf = monthlyReport(store.state, monthKey(ui.mesInforme || todayISO()));
  download(`informe_mensual_${inf.month}.csv`, monthlyCsv(inf), "text/csv");
  toast("Informe mensual CSV descargado", "ok");
}

function exportWeekly() {
  const r = weeklyData(ui.weekDate || lastDataDate());
  const L = [["INFORME SEMANAL", `${r.w.from} a ${r.w.to}`], ["VENTAS", r.ventas], ["(-)COSTO DE VENTA", r.costo], ["UTILIDAD BRUTA", r.bruta], ["(-)GASTOS FIJOS", r.fijos],
    ...FIJOS.map(([k, l]) => ["  " + l, r.saved[k] || 0]), ["(-)GASTOS VARIABLES", r.variables], ["  Transportación", r.transp], ["  Domicilios", r.dom], ["  Comisiones", r.com], ["  Gastos diarios", r.gastosDia], ["UTILIDAD NETA", r.neta]];
  download(`informe_semanal_${r.w.from}.csv`, "\uFEFF" + L.map((x) => x.map((v) => csv(typeof v === "number" ? round2(v) : v)).join(",")).join("\n"), "text/csv");
}
function exportCustomers() {
  const lines = ["CLIENTE,TELEFONO,CORREO,DIRECCION,LIMITE USD,DEBE USD,FIADOS ABIERTOS,NOTAS"];
  for (const c of store.activeCustomers()) {
    const open = store.activeCredits().filter((x) => x.customerId === c.id && creditPending(x) > 0).length;
    lines.push([c.name, c.phone || "", c.email || "", c.address || "", c.creditLimitUsd || 0, store.customerBalance(c.id), open, c.notes || ""].map(csv).join(","));
  }
  download("clientes.csv", "\uFEFF" + lines.join("\n"), "text/csv");
  toast(`${store.activeCustomers().length} clientes exportados`, "ok");
}
function exportCredits() {
  const lines = ["FECHA,CLIENTE,CONCEPTO,ORIGEN,TOTAL USD,ABONADO USD,PENDIENTE USD,ESTADO,VENCE,ABONOS"];
  for (const c of store.activeCredits()) {
    lines.push([c.date, c.customerName, c.concept || "", c.origin || "", c.totalUsd, c.paidUsd || 0, creditPending(c), creditStatus(c), c.dueDate || "", (c.payments || []).map((pay) => `${pay.date}:${pay.amountUsd}`).join(" · ")].map(csv).join(","));
  }
  download("fiados.csv", "\uFEFF" + lines.join("\n"), "text/csv");
  toast(`${store.activeCredits().length} fiados exportados`, "ok");
}
function csv(v) { return csvCell(v); }
/**
 * Exporta una hoja de cálculo .xlsx con el lector de Excel que ya usa la app (W-07).
 *
 * El archivo se genera en el propio equipo: no sale nada a Internet. La primera vez
 * descarga el lector (861 KB) y queda guardado para las siguientes exportaciones.
 */
async function exportXlsx(kind, extra = {}) {
  const hoja = buildSheet(kind, {
    products: store.activeProducts(),
    movements: store.activeMovements(),
    customers: store.activeCustomers(),
    credits: store.activeCredits(),
    cuadres: store.state.cuadres || [],
    warehouseName: store.warehouseName(store.activeWarehouseId()),
    categorias: extra.categorias,
    totales: extra.totales,
  }, {
    money: (v) => Math.round(Number(v) * 100) / 100,
    date: (d) => formatDate(d),
    pendienteCliente: (c) => store.customerBalance(c.id),
    pendiente: (c) => creditPending(c),
    estado: (c) => creditStatus(c),
    calc: (c) => cuadreCalc(c, store.activeMovements().filter((m) => m.date === c.date)),
  });
  if (!hoja || hoja.length <= 1) return toast("No hay datos para exportar.", "err");
  try {
    const XLSX = await loadXLSX();
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(hoja);
    ws["!cols"] = hoja[0].map((_, i) => ({ wch: i === 0 ? 32 : 16 }));
    XLSX.utils.book_append_sheet(wb, ws, buildSheetName(kind));
    XLSX.writeFile(wb, sheetFileName(kind, todayISO()));
    toast(`Excel exportado: ${hoja.length - 1} fila(s)`, "ok");
  } catch (e) {
    toast(e?.message || "No se pudo generar el Excel.", "err");
  }
}

/** Nombre de la hoja dentro del libro. */
function buildSheetName(kind) {
  const nombres = { inventory: "Inventario", movements: "Movimientos", customers: "Clientes", credits: "Fiados", cuadres: "Cuadres", analytics: "Por categoría" };
  return nombres[kind] || "Datos";
}

function download(name, content, mime) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: mime }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function esc(s) { return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

window.addEventListener("hashchange", () => { const r = location.hash.slice(1); if (routes[r] && r !== ui.route) navTo(r); });
initTooltips();

/* ---------------- Instalación como app (PWA) ---------------- */
let deferredInstall = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstall = e;
  if (ui.route === "settings") render();
});
window.addEventListener("appinstalled", () => {
  deferredInstall = null;
  toast("NovaGest se instaló en este dispositivo", "ok");
});

/* ---------------- Errores inesperados: aviso visible en vez de fallo silencioso ---------------- */
let lastErrorNotice = 0;
function noticeUnexpected(msg) {
  const t = Date.now();
  if (t - lastErrorNotice < 6000) return;
  lastErrorNotice = t;
  toast(msg, "err");
}
window.addEventListener("error", (e) => {
  console.error("[NovaGest]", e.error || e.message);
  noticeUnexpected("Ocurrió un error inesperado. Si se repite, recarga la página.");
});
window.addEventListener("unhandledrejection", (e) => {
  console.error("[NovaGest]", e.reason);
  noticeUnexpected("Una operación no pudo completarse.");
});
let lastActivity = Date.now();
["click", "keydown", "mousemove", "touchstart"].forEach((ev) => document.addEventListener(ev, () => (lastActivity = Date.now()), { passive: true }));
setInterval(() => {
  const mins = Math.min(store.state.settings.sessionMinutes || 20, store.idleMinutes || 20);
  if (store.state.session && Date.now() - lastActivity > mins * 60000) { ui.sec = null; store.logout(); toast(`Sesión cerrada por ${mins} min de inactividad`, "err"); }
}, 30000);
// Verificación periódica de licencia (cada 5 min) - si expira, bloquea acceso
setInterval(async () => {
  if (!ui.license.status?.valid) return;
  const st = await LicenseManager.fetchStatus();
  if (st.unavailable) {
    toast("No se pudo comprobar la licencia. No equivale a caducidad; conserva tus pendientes y revisa la conexión.", "err");
    return; // No cerrar la sesión por un fallo transitorio; el servidor sigue autorizando cada petición.
  }
  if (!st.valid) {
    ui.license.status = st;
    ui.license.loading = false;
    if (store.state.session) {
      store.clearSession();
    }
    toast("Licencia expirada o revocada. Active una nueva licencia.", "err");
    render();
  } else {
    ui.license.status = st;
  }
}, 300000);
store.onSync = (v) => {
  const el = document.getElementById("syncDot");
  if (!el) return;
  el.className = "sync-dot " + v;
  el.querySelector("em").textContent = { ok: "Guardado", saving: "Guardando…", offline: "Sin conexión", error: "Revisar" }[v];
};
window.addEventListener("beforeunload", (e) => { if (store.dirty || store.saving) { store.flush(); e.preventDefault(); e.returnValue = ""; } });
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker?.register("./sw.js").catch(() => {});
store.onNotice = (msg, kind) => toast(msg, kind === "error" ? "err" : "");
// Manejador de errores de licencia: si el servidor responde 402, fuerza pantalla de licencia
setLicenseErrorHandler((msg) => {
  LicenseManager.fetchStatus().then((st) => {
    ui.license.status = st;
    ui.license.loading = false;
    ui.license.error = msg;
    if (store.state.session) store.clearSession();
    render();
  });
});
store.subscribe(() => render());
vigilarTemaDelSistema();
let maintenanceCheck = null;
async function refreshMaintenance(manual = false) {
  const feedback = message => {
    ui.maintenanceFeedback = message;
    const el = document.getElementById("maintenanceFeedback");
    if (el) el.textContent = message;
  };
  if (manual) {
    feedback("Comprobando disponibilidad con el servidor…");
    document.querySelectorAll('[data-act="maintenance-refresh"]').forEach(b => { b.disabled = true; });
  }
  try {
    maintenanceCheck ||= api("/maintenance/status", { timeout: 10000 });
    const status = await maintenanceCheck;
    if (!status.ok || typeof status.enabled !== "boolean") throw new Error("unavailable");
    const changed = !!store.maintenance?.enabled !== status.enabled;
    const planChanged = JSON.stringify(store.maintenance?.plan) !== JSON.stringify(status.plan);
    store.maintenance = { ...store.maintenance, enabled: status.enabled, plan: status.plan };
    if (manual) feedback(`${status.enabled ? "El mantenimiento continúa. Solo Administradores pueden acceder." : "La Web está disponible. Mantenimiento finalizado."} Comprobado a las ${new Date().toLocaleTimeString("es")}.`);
    if (changed || planChanged) { if (changed) ui.maintenanceEntered = false; if (ui.operationsData) ui.operationsData.noticeStatus = null; render(); }
    if (manual && !status.enabled) toast("Disponibilidad confirmada: mantenimiento finalizado.", "ok");
  } catch {
    if (manual) feedback("No se pudo verificar la disponibilidad. Revisa la conexión e inténtalo de nuevo. Se conserva el último estado conocido; no se ha desactivado el mantenimiento.");
  } finally {
    maintenanceCheck = null;
    if (manual) document.querySelectorAll('[data-act="maintenance-refresh"]').forEach(b => { b.disabled = false; });
  }
}
setInterval(refreshMaintenance, 15000);
// Flujo de inicio: disponibilidad pública, licencia y después sesión.
Promise.all([LicenseManager.fetchStatus(), refreshMaintenance()]).then(([st]) => {
  ui.license.status = st;
  ui.license.loading = false;
  render();
  // Solo si hay licencia válida inicia el store (que intenta restaurar sesión)
  if (st.valid) {
    store.init().then(() => { const r = location.hash.slice(1); if (routes[r]) { ui.route = r; if (r === "inventory") ui.filter = "AQUI"; } render(); });
  }
});
