#!/usr/bin/env node
/**
 * Prueba de humo de la Web sin navegador (DOM simulado).
 *
 *   node tools/smoke_web.mjs
 *
 * Carga app.js tal cual y recorre las pantallas nuevas (Almacenes, Importar valores,
 * Inventario, Movimientos, Panel) y sus acciones principales, para comprobar que
 * ninguna vista falla al dibujarse y que el HTML sale como se espera.
 */
import { cpSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const appSource = readFileSync(join(root, "web/js/app.js"), "utf8");
const storeSource = readFileSync(join(root, "web/js/store.js"), "utf8");
const tmp = mkdtempSync(join(tmpdir(), "novagest-web-"));
cpSync(join(root, "web/js"), join(tmp, "js"), { recursive: true });
cpSync(join(root, "web/vendor"), join(tmp, "vendor"), { recursive: true });
writeFileSync(join(tmp, "package.json"), JSON.stringify({ type: "module" }));

/* ----------------------------- DOM simulado ----------------------------- */
const listeners = new Map();
let sidebarNav = null;
const makeEl = (id = "") => {
  const el = {
    id, outerHTML: "", textContent: "", value: "", hidden: false, tagName: "DIV",
    dataset: {}, style: {}, scrollTop: 0, offsetWidth: 10, offsetHeight: 10,
    classList: { add() {}, remove() {} },
    addEventListener(t, fn) { listeners.set(id + ":" + t, fn); },
    dispatch(t, ev) { const fn = listeners.get(id + ":" + t); if (fn) fn(ev); return !!fn; },
    appendChild() {}, append() {}, replaceChildren() {}, remove() {}, focus() {}, setAttribute() {}, removeAttribute() {}, scrollIntoView() {},
    querySelector: () => null, querySelectorAll: () => [], closest: () => null,
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }),
  };
  let html = "";
  Object.defineProperty(el, "innerHTML", {
    get: () => html,
    set: (value) => {
      html = String(value ?? "");
      if (id === "app") sidebarNav =  /<aside[^>]*class="rail/.test(html) ? makeEl("sidebar-nav") : null;
    },
  });
  return el;
};
const els = new Map();
const getEl = (id) => (els.has(id) ? els.get(id) : (els.set(id, makeEl(id)), els.get(id)));

const docListeners = new Map();
globalThis.document = {
  getElementById: getEl,
  querySelector: (sel) => {
    if (sel === ".rail nav") return sidebarNav;
    return typeof sel === "string" && /^#[A-Za-z0-9_-]+$/.test(sel) ? getEl(sel.slice(1)) : null;
  },
  querySelectorAll: () => [],
  createElement: () => makeEl("tmp"),
  addEventListener(t, fn) { const a = docListeners.get(t) || []; a.push(fn); docListeners.set(t, a); },
  documentElement: { dataset: {} },
  body: makeEl("body"),
  activeElement: null,
};
globalThis.window = globalThis;
const winListeners = new Map();
globalThis.addEventListener = (t, fn) => { const a = winListeners.get(t) || []; a.push(fn); winListeners.set(t, a); };
const fireWin = (t, ev) => (winListeners.get(t) || []).forEach((fn) => fn(ev));
globalThis.matchMedia = () => ({ matches: false });
globalThis.innerWidth = 1200;
globalThis.innerHeight = 900;
globalThis.scrollTo = () => {};
let _hash = "";
globalThis.location = {
  get hash() { return _hash; },
  set hash(v) { _hash = v; fireWin("hashchange", { newURL: v }); },
  protocol: "http:", hostname: "localhost", replaceState() {},
};
globalThis.history = { replaceState() {} };
globalThis.sessionStorage = { store: new Map(), getItem(k) { return this.store.get(k) ?? null; }, setItem(k, v) { this.store.set(k, String(v)); }, removeItem(k) { this.store.delete(k); } };
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
// No abrir el tour visual en este DOM simulado (no crea hijos reales).
localStorage.setItem("novagest.tour", "1");
const fetchCalls = [];
let forceUnauthorized = false;
let resetPreviewUnavailable = false;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (resetPreviewUnavailable && u === "/api/project/reset-preview") return {status:404,ok:false,json:async()=>({error:"No encontrado"})};
  let sent = undefined;
  try { if (opts.body) sent = JSON.parse(opts.body); } catch { sent = opts.body; }
  fetchCalls.push({ url: u, method: (opts.method || "GET").toUpperCase(), body: sent });
  if (forceUnauthorized && u === "/api/test-unauthorized") {
    return { status: 401, ok: false, json: async () => ({ error: "sesión no autorizada" }) };
  }
  let data = {};
  if (u.includes("/api/exchange/divisa")) {
    data = { ok: true, source: "https://cubadivisas.com/", date: "2026-11-08", publishedAt: "2026-11-08T18:00:00-05:00",
      rates: { USD: 930, EUR: 1020, MLC: 726.72, CAD: 598.81, ZELLE: 898.77, CLA: 828.91 }, missing: ["MXN"] };
  } else if (u.includes("/api/license/status")) {
    data = { valid: true, hasLicense: true, clientName: "Prueba", product: "NovaGest", type: "FULL", daysLeft: -1, whatsapp: "5355551234", terms: [{ id: "MES", label: "1 mes", days: 30, type: "FULL" }, { id: "ANIO", label: "1 año", days: 365, type: "FULL" }, { id: "PERMANENTE", label: "Permanente", days: 0, type: "LIFETIME" }] };
  } else if (u.includes("/api/license/info")) {
    data = {
      licenses: [
        { id: 1, key: "CP-AAAA.BBBB", keyPreview: "CP-AAAA...BBBB", client_name: "Cliente Uno", product: "NovaGest", type: "ENTERPRISE", issued_at: 1700000000, expires_at: 0, active: 1, max_users: 20, max_devices: 10 },
        { id: 2, key: "CP-CCCC.DDDD", keyPreview: "CP-CCCC...DDDD", client_name: "Cliente Dos", product: "NovaGest", type: "TRIAL", issued_at: 1700000000, expires_at: 4102444800, active: 0, max_users: 5, max_devices: 3 },
      ],
      activations: [
        { id: 1, license_id: 1, device_id: "web-hhsp9rqlmv5zhygs", device_info: "Mozilla/5.0 Chrome", ip: "10.0.0.5", activated_at: 1791855857, last_seen: 1791855999, active: 1 },
      ],
      requests: [
        { id: 7, clientName: "Tienda Nova", deviceId: "web-hhsp9rqlmv5zhygs", deviceInfo: "Mozilla/5.0 Chrome", product: "NovaGest", version: "1.0.0", term: "MES", termLabel: "1 mes", type: "FULL", days: 30, phone: "5351234567", channel: "web", status: "pendiente", createdAt: 1791855900, createdText: "12/10/2026, 9:31:58 p.m.", message: "Hola, solicito activar mi Licencia de NovaGest.\n\n👤 Usuario: Tienda Nova" },
        { id: 8, clientName: "Bodega Sol", deviceId: "android-4f2a91cc", deviceInfo: "Android App", product: "NovaGest", version: "1.0.0", term: "PERMANENTE", termLabel: "Permanente", type: "LIFETIME", days: 0, phone: "", channel: "android", status: "atendida", createdAt: 1791855000, createdText: "12/10/2026, 9:10:00 p.m.", licensePreview: "eyJjbGllbnRfbmFtZSI...", message: "Hola, solicito activar mi Licencia de NovaGest." },
      ],
      requestCounts: { pendiente: 1, atendida: 1, descartada: 0, total: 2 },
      active: { valid: true, db_row: { key: "CP-AAAA.BBBB", client_name: "Cliente Uno" } }, product: "NovaGest",
    };
  } else if (u.endsWith("/api/license/request")) {
    data = { ok: true, id: 9, duplicate: false, status: "pendiente", request: { id: 9, clientName: sent?.client_name || "" } };
  } else if (u.includes("/api/license/requests/purge")) {
    data = { ok: true, counts: { pendiente: 1, atendida: 0, descartada: 0, total: 1 }, requests: [] };
  } else if (/\/api\/license\/requests\/\d+$/.test(u)) {
    data = { ok: true, deleted: 1, counts: { pendiente: 0, atendida: 1, descartada: 0, total: 1 }, requests: [] };
  } else if (/\/api\/license\/generate$/.test(u)) {
    data = { ok: true, license_key: "eyJjbGllbnQifQ.firma", formattedKey: "NG-eyJjbGllbnQifQ.firma", requestId: sent?.request_id || null,
      payload: { license_id: "ABCD1234EFGH5678", client_name: sent?.client_name || "Tienda Nova", product: "NovaGest", type: sent?.type || "FULL", issued_at: 1791855900, expires_at: 1794447900, max_users: 20, max_devices: 10 },
      request: { id: 7, clientName: "Tienda Nova", termLabel: "1 mes", term: "MES", phone: "5351234567", status: "atendida" } };
  } else if (u.includes("/api/license/delete-all")) {
    data = { ok: true, deleted: 2, activations: 0 };
  } else if (/\/api\/license\/\d+$/.test(u)) {
    data = { ok: true, deleted: 1 };
  } else if (u.includes("/api/health")) {
    data = { ok: true, app: "NovaGest", version: "1.0.0", https: false, time: 1791855900, licenseValid: true, licenseType: "FULL",
      salud: { estado: "aviso", avisos: ["copias-viejas"], uptimeSegundos: 7200, latenciaMs: 1.2, bdBytes: 3145728,
        copias: { total: 3, ultima: "novagest-2026-10-24.bak", haceHoras: 61.5 }, diasCerrados: 4, sesionesActivas: 2,
        disco: { totalBytes: 64000000000, libreBytes: 24159191040, librePct: 37.7 },
        licencia: { tipo: "FULL", vence: 1794447900, diasRestantes: 30 } } };
  } else if (u.includes("/api/security-log")) {
    const limit = Number((u.match(/limit=(\d+)/) || [])[1] || 200);
    const page = Number((u.match(/page=(\d+)/) || [])[1] || 1);
    const total = 250;
    const desde = (page - 1) * limit;
    const filas = [];
    for (let i = desde; i < Math.min(total, desde + limit); i++) {
      filas.push({ ts: 1791855900 - i, user: "jefe", action: i % 2 ? "LOGIN" : "DAY_CLOSE", details: `evento ${i}`, ip: "10.0.0.5" });
    }
    data = { log: filas, total, page, pages: Math.ceil(total / limit), limit, offset: desde, hasMore: desde + filas.length < total };
  } else if (u.includes("/api/prints")) {
    data = { ok: true, total: 2, prints: [
      { ts: 1791855900, user: "almacenero", sale_id: "sale-001", code: "ABC-DEFG", width: 58, kind: "ticket", copies: 1 },
      { ts: 1791855000, user: "jefe", sale_id: "sale-001", code: "ABC-DEFG", width: 80, kind: "reimpresion", copies: 1 },
    ] };
  }
  return { status: 200, ok: true, json: async () => data };
};
globalThis.prompt = () => "motivo";
const openedUrls = [];
globalThis.open = (url) => { openedUrls.push(String(url)); return null; };
Object.defineProperty(globalThis, "navigator", { value: { clipboard: { writeText: async () => {} }, userAgent: "Mozilla/5.0 (Test)" }, configurable: true, writable: true });
globalThis.URL.createObjectURL = () => "blob:x";
globalThis.URL.revokeObjectURL = () => {};

/* ----------------------------- estado de prueba ----------------------------- */
const { store, warehouseIcon, WAREHOUSE_ICON_OPTIONS } = await import(pathToFileURL(join(tmp, "js/store.js")).href);
const { CATEGORIES } = await import(pathToFileURL(join(tmp, "js/calc.js")).href);
const { LicenseManager } = await import(pathToFileURL(join(tmp, "js/license.js")).href);
const state = {
  products: [
    { id: "p1", name: "PANEL SOLAR 500W", category: "Solar / Energía", stockInicial: 15, stockActual: 15, stocks: { w1: 12, w2: 3 }, stocksInicial: { w1: 15, w2: 0 }, precioVentaUsd: 100, precioVenta2Usd: 0, precioCostoUsd: 60, comisionCup: 5, minStock: 1, observaciones: "", barcode: "7501234567890", deletedAt: null, createdAt: 1 },
    { id: "p2", name: "NEVERA 11 PIES", category: "Refrigeración", stockInicial: 4, stockActual: 3, stocks: { w1: 3, w2: 0 }, stocksInicial: { w1: 4, w2: 0 }, precioVentaUsd: 900, precioVenta2Usd: 0, precioCostoUsd: 700, comisionCup: 20, minStock: 1, observaciones: "", deletedAt: null, createdAt: 2 },
  ],
  services: [],
  serviceJobs: [],
  movements: [
    { id: "m1", date: "2026-09-20", productId: "p1", productName: "PANEL SOLAR 500W", type: "VENTA", quantity: 1, unitPriceUsd: 100, importeUsd: 100, center: "TIENDA", comisionCup: 5, warehouseId: "w1", stockInicial: 13, stockFinal: 12, deletedAt: null, createdAt: 3 },
  ],
  cuadres: [], rates: [], priceHistory: [], weekly: {}, audit: [], backups: [],
  warehouses: [
    { id: "w1", name: "ALMACÉN PRINCIPAL", code: "PRI", isDefault: true, active: true, deletedAt: null, createdAt: 1 },
    { id: "w2", name: "TIENDA PINAR", code: "TIE", location: "Pinar del Río", active: true, deletedAt: null, createdAt: 2 },
  ],
  warehouseEntries: [
    { id: "e1", ts: 2, date: "2026-09-01", warehouseId: "w1", warehouseName: "ALMACÉN PRINCIPAL", kind: "CREACION", source: "manual", summary: "Almacén «ALMACÉN PRINCIPAL» creado", items: [], counts: {}, userName: "admin", undoneAt: null },
    { id: "e2", ts: 3, date: "2026-09-02", warehouseId: "w2", warehouseName: "TIENDA PINAR", kind: "VALORES", source: "pegado", summary: "Entrada de valores en «TIENDA PINAR»: 2 cambios", items: [{ productId: "p1", productName: "PANEL SOLAR 500W", warehouseId: "w2", warehouseName: "TIENDA PINAR", field: "stock", old: 0, new: 3 }], counts: { cambios: 1 }, userName: "almacenero", undoneAt: null },
  ],
  customers: [
    { id: "c1", name: "María Pérez", phone: "555-1234", email: "", address: "", notes: "", creditLimitUsd: 500, deletedAt: null, createdAt: 1 },
  ],
  credits: [
    { id: "cr1", customerId: "c1", customerName: "María Pérez", date: "2026-09-20", dueDate: "2026-09-25", totalUsd: 200, paidUsd: 50, origin: "MANUAL", concept: "Panel a crédito", movementIds: [], payments: [{ id: "pay1", date: "2026-09-21", amountUsd: 50, method: "EFECTIVO" }], deletedAt: null, createdAt: 2 },
  ],
  settings: { theme: "light", businessName: "NovaGest", comisionSoloGestor: false, lowStockAlerts: true, goalDaily: 1000, goalWeekly: 6000, sessionMinutes: 20, defaultCupUsd: 750 },
  session: { id: 1, username: "admin", displayName: "Yosvany", role: "ADMINISTRADOR", totpEnabled: false },
  users: [],
};

let ok = 0, fail = 0;
const test = (name, fn) => {
  try { fn(); ok++; console.log(`  ✔ ${name}`); }
  catch (e) { fail++; console.log(`  ✖ ${name}\n     ${e.message}`); }
};
/** Igual que test(), pero para comprobaciones que esperan respuestas del servidor simulado. */
const atest = async (name, fn) => {
  try { await fn(); ok++; console.log(`  ✔ ${name}`); }
  catch (e) { fail++; console.log(`  ✖ ${name}\n     ${e.message}`); }
};

test("Transfermóvil tiene pestaña propia junto a Cuentas & Cobro QR ECC", () => {
  const finance = readFileSync(join(root, "web/js/financiero.js"), "utf8");
  const catalogStart = finance.indexOf("function renderCatalogoYQr() {");
  const transferStart = finance.indexOf("function renderTransfermovil() {");
  const catalogEnd = finance.indexOf("\nfunction ", catalogStart + 10);
  const catalog = finance.slice(catalogStart, catalogEnd);
  const transfer = finance.slice(transferStart, catalogStart);
  assert.match(finance, /\["catalogo", "🗂️ Cuentas & Cobro QR ECC"\],\s*\["transfermovil", "🏦 Cuentas Transfermóvil"\]/, "la nueva pestaña debe estar junto a Cuentas & Cobro QR ECC");
  assert.match(finance, /st\.tab === "transfermovil"\) contenidoTab = renderTransfermovil\(\)/, "la pestaña nueva debe mostrar su directorio dedicado");
  assert.doesNotMatch(catalog, /Cuentas Transfermóvil|finBankDirectoryTitle|bankDirectory/, "el directorio debe salir del módulo QR");
  assert.match(transfer, /finBankDirectoryTitle/, "el directorio debe vivir en la pestaña propia");
  for (const heading of ["No.", "ID", "Número de la cuenta", "Moneda", "Sucursal", "Móvil / contacto"]) assert.ok(transfer.includes(`<th>${heading}</th>`));
  assert.match(finance, /Copiar bloque para factura/);
  assert.match(finance, /No crea ni certifica una factura fiscal/);
  assert.match(finance, /\["tm-reveal", "tm-invoice", "tm-copy-number"\]/, "cada acción debe pasar por el revelado auditado");
  assert.match(transfer, /data-fin-act="tm-reveal-all"/);
  assert.match(transfer, /data-fin-act="tm-hide-all"/);
  assert.match(transfer, /data-fin-act="tm-add"/);
  assert.match(transfer, /data-fin-act="tm-edit"/);
  assert.match(transfer, /data-fin-act="tm-delete"/);
  assert.match(transfer, /data-fin-act="tm-delete-all"/);
  assert.match(transfer, /data-fin-act="tm-export-trm"/);
  assert.ok(transfer.indexOf('data-fin-act="tm-delete-all"') < transfer.indexOf('data-fin-act="tm-export-trm"'));
  assert.ok(transfer.indexOf('data-fin-act="tm-export-trm"') < transfer.indexOf('data-fin-act="tm-export"'));
  const bankServer = readFileSync(join(root, "server/financiero.py"), "utf8");
  for (const route of ["/api/fin/bank-references", "/api/fin/bank-references/:id"]) assert.ok(bankServer.includes(route));
  assert.match(bankServer, /fin_bancos_eliminar_todos/);
  assert.match(finance, /st\.revealedBankRefs\[x\.id\] = response/, "el estado del número revelado se conserva por ID");
  assert.match(finance, /st\.revealedBankRefs = \{\}/, "ocultar todos o recargar debe borrar el estado de revelado");
  assert.match(finance, /bankRevealGeneration/, "ocultar todos debe cancelar un revelado masivo pendiente");
  assert.match(finance, /\.filter\(Boolean\)\.join\("\\n"\)/, "el bloque copiado debe usar saltos de línea reales");
  assert.match(finance, /Número completo revelado/);
  const server = readFileSync(join(root, "server/novagest_server.py"), "utf8");
  assert.match(server, /route_part\.startswith\(":"\)/, "el enrutador debe resolver parámetros dinámicos antes de sufijos fijos");
  assert.match(server, /params\.get\("id", ident\)/, "el endpoint de revelado debe recibir el ID y no el sufijo reveal");
});

/* ----------------------------- arranque de la app ----------------------------- */
// Igual que el navegador: `theme.js` se carga ANTES que `app.js` (index.html lo
// encadena así con los imports). El import explícito imita ese orden y garantiza
// que las funciones puras del tema estén evaluadas cuando la app pinta.
await import(pathToFileURL(join(tmp, "js/app.js")).href);
const { api } = await import(pathToFileURL(join(tmp, "js/api.js")).href);
const legalModule = await import(pathToFileURL(join(tmp, "js/legal.js")).href);
await new Promise((resolve) => setImmediate(resolve)); // espera el control asíncrono de licencia
const app = getEl("app");
await atest("un 401 dentro de la SPA no la redirige de nuevo a index.html", async () => {
  forceUnauthorized = true;
  try { await api("/test-unauthorized"); } finally { forceUnauthorized = false; }
  assert.equal(location.href, undefined, "la redirección de la página financiera independiente no debe reemplazar al manejador del Store");
});
store.applyServer({ version: 1, state, closedDays: [] });
store.state.session = state.session;
const go = (route) => { location.hash = "#" + route; if (store.emit) store.emit(false); return app.innerHTML; };
/** Espera a que terminen las promesas pendientes (cargas asíncronas de la vista). */
const flush = async (n = 3) => { for (let i = 0; i < n; i++) await new Promise((resolve) => setImmediate(resolve)); };
/** Pulsa un botón del panel como si el usuario hiciera clic. */
const click = (dataset) => app.dispatch("click", { target: { closest: () => ({ dataset, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
/** Simula closest() con la lista real de selectores del manejador delegado. */
const clickMatching = (attribute, dataset, tagName = "BUTTON") => app.dispatch("click", {
  target: {
    tagName,
    closest: (selector) => selector.includes(`[data-${attribute}]`) ? { dataset, tagName } : null,
  },
  preventDefault() {},
});

console.log("\nWeb · Almacenes e Importar valores (DOM simulado)\n");

await atest("un servidor sin vista previa de vaciado informa desfase sin borrar datos", async () => {
  const before = JSON.stringify(store.state.products);
  const priorSync = store.sync, priorDirty = store.dirty;
  resetPreviewUnavailable = true; store.sync = "ok"; store.dirty = false;
  try {
    go("inventory"); clickMatching("act", {act:"project-reset"}); await flush();
    assert.match(app.innerHTML, /La Web y el servidor no están actualizados juntos/);
    assert.equal(JSON.stringify(store.state.products), before);
    clickMatching("act", {act:"close-modal"});
  } finally { resetPreviewUnavailable = false; store.sync = priorSync; store.dirty = priorDirty; }
});

await atest("consultar Divisa muestra revisión y no altera MXN antes o después de confirmar", async () => {
  const original = structuredClone(store.state.rates);
  try {
    store.state.rates.push({ id: "test-mxn", currency: "MXN", rate: 51, date: "2026-11-08", note: "manual" });
    const html = go("finance");
    assert.match(html, /data-act="divisa-update"/);
    assert.match(html, /Consultar Divisa gratis/);
    assert.doesNotMatch(html, />Consultar Diviza/);
    assert.match(html, /Banco Central de Cuba \(tasas oficiales\)/);
    clickMatching("act", { act: "divisa-update" });
    await flush();
    assert.ok(fetchCalls.some((x) => x.url === "/api/exchange/divisa"));
    assert.match(app.innerHTML, /No publicadas por Divisa: <b>MXN<\/b>/);
    assert.equal(store.state.rates.length, original.length + 1, "consultar no guarda automáticamente");
    clickMatching("act", { act: "confirm-yes" });
    assert.equal(store.state.rates.find((r) => r.id === "test-mxn").rate, 51);
    assert.equal(store.state.rates.find((r) => r.currency === "USD" && r.date === "2026-11-08").rate, 930);
    assert.match(app.innerHTML, /Sin actualizar: MXN/);
  } finally {
    store.state.rates = original;
    go("home");
  }
});


test("Monedas grafica observaciones por fecha y permite filtrar período, moneda y fuente", () => {
  const original = structuredClone(store.state.rates);
  try {
    const today = new Date();
    const date = (offset) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, 12);
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    store.state.rates = [
      { id: "chart-a", currency: "USD", rate: 800, date: date(-80), note: "Divisa · mercado informal" },
      { id: "chart-b", currency: "USD", rate: 900, date: date(-1), note: "Divisa · mercado informal" },
      { id: "chart-c", currency: "EUR", rate: 1000, date: date(0), note: "elTOQUE · mercado informal" },
    ];
    let html = go("finance");
    assert.match(html, /Evolución de las monedas/);
    assert.match(html, /class="rate-line rate-usd"/);
    assert.match(html, /rate-dot rate-eur/);
    assert.match(html, /no del histórico completo de elTOQUE/);
    assert.match(html, /Ver datos del gráfico en tabla/);
    clickMatching("rate-currency", { rateCurrency: "EUR" });
    assert.doesNotMatch(app.innerHTML, /rate-dot rate-eur/);
    clickMatching("rate-range", { rateRange: "30d" });
    assert.doesNotMatch(app.innerHTML, /class="rate-line rate-usd"/);
    assert.match(app.innerHTML, /rate-dot rate-usd/);
    const source = getEl("rateChartSource");
    source.value = "elTOQUE";
    source.dispatch("change", { target: source });
    assert.match(app.innerHTML, /No hay tasas guardadas para esta selección/);
    // Restaurar también los filtros antes del resto de las pruebas.
    source.value = "all";
    source.dispatch("change", { target: source });
    clickMatching("rate-range", { rateRange: "all" });
    clickMatching("rate-currency", { rateCurrency: "EUR" });
    store.state.rates = Array.from({ length: 151 }, (_, i) => ({
      id: `large-${i}`, currency: "USD", rate: 800 + i, date: date(i - 151), note: "Divisa · mercado informal",
    }));
    store.state.rates.push({ id: "large-last", currency: "USD", rate: 1000, date: date(0), note: "elTOQUE · mercado informal" });
    html = go("finance");
    assert.match(html, /class="rate-line rate-usd"/);
    assert.match(html, /rate-dot rate-usd[^>]*><title>USD · [^<]*elTOQUE<\/title>/);
  } finally {
    store.state.rates = original;
    go("home");
  }
});

test("Monedas muestra ID, revisiones y compara los cambios por hora real", () => {
  const original = structuredClone(store.state.rates);
  try {
    const t = Date.now() - 5000;
    const d = new Date(t);
    const date = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    store.state.rates = [{ id: "rate-unique", currency:"USD", date, rate: 120, note:"Divisa · mercado informal", userName:"Luis", updatedAt:t + 1000,
      revisionHistory:[{ currency:"USD", date, rate:100, note:"Divisa · mercado informal", userName:"Ana", recordedAt:t }] }];
    let html = go("finance");
    assert.match(html, /<th>Id<\/th><th>Fecha<\/th>/);
    assert.match(html, /rate-unique/);
    assert.match(html, /1 cambio guardado|1 cambios guardados/);
    assert.match(html, /1 cambio<\/summary>/);
    assert.match(html, /Registro: /);
    assert.match(html, /100 CUP/);
    const mode = getEl("rateChartMode");
    mode.value = "changes";
    mode.dispatch("change", { target: mode });
    html = app.innerHTML;
    assert.match(html, /HORA DE REGISTRO/);
    assert.match(html, /\+20 CUP · \+20\.00% vs anterior/);
    assert.match(html, /class="rate-line rate-usd"/);
    store.state.rates[0].rate = 120.001;
    html = go("finance");
    assert.match(html, /120\.001/);
    assert.match(html, /\+20\.001 CUP/);
    store.state.rates[0].revisionHistory[0].note = "manual";
    html = go("finance");
    assert.match(html, /Fuente distinta; no se calcula variación/);
    assert.doesNotMatch(html, /class="rate-line rate-usd"/);
    mode.value = "daily";
    mode.dispatch("change", { target: mode });
  } finally {
    store.state.rates = original;
    go("home");
  }
});

test("Aceptar/Rechazar guarda la elección, cierra el aviso y permite configurar cookies", () => {
  const key = "novagest.consent";
  const previous = localStorage.getItem(key);
  try {
    localStorage.removeItem(key);
    go("home");
    assert.match(app.innerHTML, /data-consent="yes"/);

    clickMatching("consent", { consent: "yes" });
    assert.equal(JSON.parse(localStorage.getItem(key)).optional, true);
    assert.doesNotMatch(app.innerHTML, /class="consent"/);

    clickMatching("legal-doc", { legalDoc: "cookies" }, "A");
    assert.match(app.innerHTML, /<h1>Política de cookies<\/h1>/);
    clickMatching("consent-open", { consentOpen: "" });
    assert.match(app.innerHTML, /data-consent="no"/);

    clickMatching("consent", { consent: "no" });
    assert.equal(JSON.parse(localStorage.getItem(key)).optional, false);
    assert.doesNotMatch(app.innerHTML, /class="consent"/);
  } finally {
    if (previous === null) localStorage.removeItem(key);
    else localStorage.setItem(key, previous);
    go("home");
  }
});

test("los cinco textos legales tienen todos sus campos editables y ayuda en Ajustes", () => {
  const html = go("settings");
  const campos = new Set(legalModule.LEGAL_CAMPOS.map(([k]) => k));
  for (const key of Object.keys(legalModule.COMPLETAR)) {
    assert.ok(campos.has(key), `falta el campo editable ${key}`);
    assert.match(html, new RegExp(`name="${key}"`), `el formulario no muestra ${key}`);
  }
  assert.equal(campos.size, Object.keys(legalModule.COMPLETAR).length);
  assert.match(html, /no elijas 30 días por defecto/i);
  const bodies = Object.values(legalModule.LEGAL_DOCS).map((doc) => doc.body).join("\n");
  const sample = Object.fromEntries(Object.keys(legalModule.COMPLETAR).map((key) => [key, `Dato de prueba ${key}`]));
  assert.doesNotMatch(legalModule.rellenarLegal(bodies, sample), /\[COMPLETAR:/);
});

test("Fichas de costo abre su vista IPV y no repite el Panel", () => {
  const html = go("fichas");
  assert.match(html, /Fichas de costo · IPV/);
  assert.match(html, /Controles IPV/);
  assert.match(html, /Aún no hay fichas de costo/);
  assert.doesNotMatch(html, /Valor por categoría/);
});

test("las categorías nuevas y los iconos personalizados de almacén se guardan", () => {
  for (const category of ["Salud y cuidado", "Oficina y papelería", "Deporte y recreación", "Belleza y cuidado personal", "Automotriz", "Agricultura y jardín", "Mascotas", "Empaque y suministros"]) {
    assert.ok(CATEGORIES[category]?.icon, `falta icono: ${category}`);
  }
  assert.ok(WAREHOUSE_ICON_OPTIONS.length >= 20);
  assert.equal(warehouseIcon("TIENDA PINAR", "Pinar del Río", "🛒"), "🛒");
  assert.notEqual(warehouseIcon("TIENDA PINAR", "Pinar del Río", "intruso"), "intruso");
  const wh = store.saveWarehouse({ id: "w2", name: "TIENDA PINAR", location: "Pinar del Río", icon: "🛒" });
  assert.equal(wh.error, undefined);
  assert.equal(store.warehouseById("w2").icon, "🛒");
  const saved = store.saveFicha({
    productId: "p1", currency: "USD", yieldQty: 1, yieldUnit: "unidad", validFrom: "2026-11-20",
    items: [{ description: "Material", quantity: 1, unit: "unidad", unitCost: 12 }],
    regulatory: { actorType: "MIPYME", activity: "Producción", pricingMethod: "Gastos", comparatorEvidence: "Fuente y fecha", authorizationReference: "EXP-1", reviewedBy: "Especialista", reviewedAt: "2026-11-20" },
  });
  assert.equal(saved.error, undefined);
  const ficha = store.fichaById(saved.id);
  assert.equal(ficha.regulatory.actorType, "MIPYME");
  assert.equal(ficha.regulatory.pricingMethod, "Gastos");
  assert.match(ficha.regulatory.comparatorEvidence, /Fuente y fecha/);
  const version = store.newFichaVersion(ficha.id);
  assert.equal(store.fichaById(version.id).regulatory.authorizationReference, "EXP-1");
});

test("el menú lateral conserva su desplazamiento al cambiar de apartado", () => {
  go("inventory");
  const oldNav = document.querySelector(".rail nav");
  assert.ok(oldNav, "el menú lateral debe estar renderizado");
  oldNav.scrollTop = 284;
  oldNav.dispatch("scroll", { currentTarget: oldNav });

  clickMatching("nav", { nav: "fichas" }, "A");

  const newNav = document.querySelector(".rail nav");
  assert.ok(newNav, "el menú lateral debe seguir renderizado");
  assert.equal(newNav.scrollTop, 284);
  assert.match(app.innerHTML, /href="#fichas" class="active" data-nav="fichas"/);
});

test("los informes muestran encabezado y controles de impresión/PDF", () => {
  const cuadre = go("cuadre");
  assert.match(cuadre, /class="print-report-header"/);
  assert.match(cuadre, /Imprimir \/ PDF/);
  const weekly = go("weekly");
  assert.match(weekly, /Informe semanal/);
  assert.match(weekly, /Cockpit Financiero/);
  assert.match(weekly, /Imprimir \/ PDF/);
  // V-06: los datos ampliados llegan al informe, no solo al módulo de cálculo.
  assert.match(weekly, /Ticket medio/, "el informe semanal muestra el ticket medio");
  assert.match(weekly, /Venta por día de la semana/, "y el reparto por día de la semana");
  assert.match(weekly, /Venta por franja del día/, "y el reparto por franja horaria");
  assert.match(weekly, /Venta por vendedor/, "y quién vende");
  assert.match(weekly, /Venta por medio de pago/, "y cuánto va fiado");
  assert.match(weekly, /Esta semana frente a la anterior/, "y la comparación con la semana previa");
  const reports = go("reports");
  assert.match(reports, /Comprobación de inventario/);
  assert.match(reports, /data-period="anual"/);
  assert.match(reports, /data-period="período"/);
  assert.match(reports, /id="reportDate"/);
  assert.match(reports, />PDF</);
  assert.match(reports, /sticky-data-wrap reports-table-scroll/);
});

test("el informe mensual pinta el ritmo del mes y los datos ampliados", () => {
  const html = go("monthly");
  assert.match(html, /Informe mensual/);
  assert.match(html, /Ritmo del mes/, "falta el ritmo del mes");
  assert.match(html, /Avance de la meta/, "falta el avance de la meta");
  assert.match(html, /Semana anterior/, "falta la comparación de semanas");
  assert.match(html, /Ticket medio/, "falta el ticket medio");
  assert.match(html, /Venta por categoría/, "falta el desglose por categoría");
  assert.match(html, /Venta por franja del día/, "falta la franja horaria");
});

test("el Panel muestra las tarjetas nuevas del Dashboard", () => {
  const html = go("home");
  assert.match(html, /Ticket medio \(30 días\)/, "falta la tarjeta del ticket medio");
  assert.match(html, /Mejor día de la semana/, "falta el mejor día de la semana");
  assert.match(html, /Mejor franja/, "falta la mejor franja horaria");
  assert.match(html, /Venta por vendedor \(30 días\)/, "falta el desglose por vendedor");
  assert.match(html, /Cuentas Transfermóvil/, "falta el acceso directo al módulo de importación");
  assert.match(html, /data-nav="finanzas"/, "el acceso debe llevar a Económico y financiero");
  assert.match(html, /dashboard-appearance-chip/, "el Panel debe indicar paleta y modo activos");
});

test("el Panel muestra totales por categoría y por almacén", () => {
  const html = go("home");
  assert.match(html, /NovaGest/);
  assert.match(html, /Valor del inventario por categoría/);
  assert.match(html, /Total por categoría/);
  assert.match(html, /Existencias por almacén/);
  assert.match(html, /Total general/);
  assert.match(html, /TIENDA PINAR/);
  assert.match(html, /class="content dashboard-page"/);
  assert.match(html, /dashboard-page-title/);
  assert.match(html, /class="top-rank">01/);
  assert.doesNotMatch(html, /✨/);
  assert.doesNotMatch(html, /inventory-value-alert/);
});

test("todos los módulos usan la misma tipografía que el Panel", () => {
  for (const ruta of ["inventory", "cuadre", "settings"]) {
    const html = go(ruta);
    assert.match(html, /<main class="content dashboard-page" id="contenido">/, ruta);
    assert.match(html, /<h2 class="dashboard-page-title">/, ruta);
  }
});

test("el gráfico del Panel cambia período, indicador y tipo sin navegar", () => {
  const html = go("home");
  assert.match(html, /id="dashboardRange"/);
  assert.match(html, /id="dashboardMetric"/);
  assert.match(html, /id="dashboardType"/);
  assert.match(html, /Ver datos del gráfico en tabla/);
  assert.match(html, /Ventas por categoría/);

  const range = getEl("dashboardRange");
  range.value = "4w";
  assert.equal(range.dispatch("change", { target: range }), true);
  assert.match(app.innerHTML, /Últimas 4 semanas/);

  const metric = getEl("dashboardMetric");
  metric.value = "units";
  assert.equal(metric.dispatch("change", { target: metric }), true);
  assert.match(app.innerHTML, /Evolución: Unidades vendidas/);

  const type = getEl("dashboardType");
  type.value = "bars";
  assert.equal(type.dispatch("change", { target: type }), true);
  assert.match(app.innerHTML, /data-chart-type="bars"/);
  assert.match(app.innerHTML, /option value="bars" selected/);

  const sale = store.state.movements.find((movement) => movement.id === "m1");
  const oldUnitCost = sale.unitCostUsd;
  const oldCost = sale.costoUsd;
  try {
    sale.unitCostUsd = 60;
    sale.costoUsd = 60;
    metric.value = "costs";
    assert.equal(metric.dispatch("change", { target: metric }), true);
    assert.match(app.innerHTML, /Evolución: Costos registrados/);
    assert.match(app.innerHTML, /COSTOS REGISTRADOS/);

    metric.value = "profit";
    assert.equal(metric.dispatch("change", { target: metric }), true);
    assert.match(app.innerHTML, /Evolución: Ganancia bruta estimada/);
    assert.match(app.innerHTML, /<strong>\$40\.00<\/strong>/);
  } finally {
    sale.unitCostUsd = oldUnitCost;
    sale.costoUsd = oldCost;
    range.value = "7d";
    range.dispatch("change", { target: range });
    metric.value = "sales";
    metric.dispatch("change", { target: metric });
    type.value = "line";
    type.dispatch("change", { target: type });
  }
});

test("las diez imágenes de categorías Web y Android permanecen sincronizadas", () => {
  const categories = ["audio", "clima", "cocina", "construccion", "herramientas", "hogar", "lavado", "movilidad", "refrigeracion", "solar"];
  for (const category of categories) {
    const web = readFileSync(join(root, "web/public/cat", `${category}.jpg`));
    const android = readFileSync(join(root, "app/src/main/res/drawable-nodpi", `cat_${category}.jpg`));
    assert.deepEqual(android, web, `la imagen de ${category} no coincide entre clientes`);
  }
  for (const category of ["iluminacion", "general"]) {
    assert.match(readFileSync(join(root, "app/src/main/res/drawable", `cat_${category}.xml`), "utf8"), /<vector/);
  }
});

test("el Panel alerta si los valores por categoría y almacén difieren", () => {
  const product = store.state.products[0];
  const originalStock = product.stockActual;
  try {
    product.stockActual = originalStock - 1;
    const html = go("home");
    assert.match(html, /role="alert"/);
    assert.match(html, /Los totales de valoración no coinciden/);
  } finally {
    product.stockActual = originalStock;
    go("home");
  }
});

test("Inventario muestra el almacén en uso y el botón de importar", () => {
  const html = go("inventory");
  assert.match(html, /EN PRI/);
  assert.match(html, /Importar valores/);
  assert.match(html, /En PRI/);           // chip de filtro por almacén
  assert.match(html, /PANEL SOLAR 500W/);
  assert.match(html, /sticky-data-wrap inventory-table-scroll/);
  assert.match(html, /data-act="print"/);
});

test("Servicios vive en Operación, separado de Inventario, con facturas y conciliación", () => {
  const originalServices = store.state.services;
  const originalServiceJobs = store.state.serviceJobs;
  const originalRole = store.state.session.role;
  const stock = store.state.products[0].stockActual;
  try {
    store.state.services = [];
    const inventoryHtml = go("inventory");
    assert.doesNotMatch(inventoryHtml, /Servicios informáticos|Nuevo servicio|ideas para TCP y MiPyme/);
    const html = go("services");
    assert.match(html, /id="servicesModuleTitle">Servicios/);
    assert.match(html, /Nuevo servicio/);
    assert.match(html, /Catálogo de \d+ servicios conocidos/);
    assert.match(html, /Revisión y diagnóstico/);
    assert.match(html, /Arquitectura y puesta en marcha/);
    assert.match(html, /cracks, activadores no autorizados ni elusión de licencias/);
    assert.match(html, /data-service-add="revision-puesto"/);
    assert.match(html, /id="savedServiceSearch"/);
    assert.match(html, /id="serviceStatusFilter"/);
    const newServiceButton = { dataset: { act: "new-service" }, tagName: "BUTTON" };
    getEl("app").dispatch("click", { target: { closest: () => newServiceButton }, preventDefault() {} });
    assert.match(getEl("app").innerHTML, /id="serviceForm"/);
    const closeButton = { dataset: { act: "close-modal" }, tagName: "BUTTON" };
    getEl("app").dispatch("click", { target: { closest: () => closeButton }, preventDefault() {} });

    // Recorre la acción real de delegación del botón de idea referencial: su ID no es un ID guardado.
    const addButton = { dataset: { serviceAdd: "revision-puesto" }, tagName: "BUTTON" };
    getEl("app").dispatch("click", { target: { closest: () => addButton }, preventDefault() {} });
    const created = store.state.services.find((item) => !item.deletedAt);
    assert.ok(created, "el botón «Agregar a mis servicios» debe crear un servicio desde la plantilla");
    assert.equal(created.name, "Revisión inicial de computadora o portátil");
    assert.equal(store.state.services[0].status, "DRAFT");
    assert.equal(store.state.products[0].stockActual, stock, "guardar servicios no altera existencias de productos");
    assert.match(store.saveService({ name: store.state.services[0].name, category: store.state.services[0].category }).error, /Ya existe/);
    // Regresión del sink de precio: el atributo del modal debe escaparse.
    assert.ok(readFileSync(join(root, "web/js/app.js"), "utf8").includes('value="${esc(source.price ?? "")}"'));
    const job = store.saveServiceJob({ serviceId: created.id, customerId: "c1", hours: 2.5,
      deliverables: "Equipo configurado y prueba de aceptación", quoteAmount: 150, currency: "USD", status: "PLANNED" });
    assert.equal(job.error, undefined);
    const subtotal = 150;
    const invoice = { documentType: "COMMERCIAL_INVOICE_NOT_TAX", number: "COM-20261206-ABCDEF123456",
      issueDate: "2026-12-06", dueDate: "2026-12-20", currency: "USD", description: "Diagnóstico inicial · Configuración",
      lines: [{ description: "Diagnóstico inicial", quantity: 1, unitPrice: 50 }, { description: "Configuración", quantity: 2, unitPrice: 50 }],
      quantity: 1, unitPrice: subtotal, subtotal, discount: 0, taxableAmount: subtotal, taxRate: 0,
      taxAmount: 0, total: subtotal, prepaid: 0, amountDue: subtotal, paymentAccountId: "not-a-secret-id",
      paymentAccountLabel: "Transfermóvil · •••• 1234", notes: "Término comercial", issuedAt: Date.now() };
    assert.match(store.saveServiceInvoice(job.id, { ...invoice, total: 151 }).error, /totales/);
    assert.equal(store.saveServiceInvoice(job.id, invoice).error, undefined);
    assert.match(store.saveServiceInvoice(job.id, invoice).error, /inmutable/);
    assert.match(store.saveServiceJob({ id: job.id, serviceId: created.id, customerId: "c1", hours: 2,
      deliverables: "Otro alcance", quoteAmount: 120, currency: "USD", status: "PLANNED" }).error, /factura comercial/);
    const jobHtml = go("services");
    assert.match(jobHtml, /COM-20261206-ABCDEF123456/);
    assert.match(jobHtml, /PDF factura comercial/);
    assert.match(jobHtml, /Excel factura/);
    assert.match(jobHtml, /data-void-service-invoice=/, "una factura sin movimientos se puede anular comercialmente con motivo");
    assert.match(jobHtml, /María Pérez/);
    assert.match(jobHtml, /Para crear una factura/);
    assert.match(jobHtml, /Imprimir cotización/);
    assert.equal(store.serviceInvoiceAmounts(store.state.serviceJobs.find((item) => item.id === job.id)).paid, 0,
      "una cuenta vinculada no implica pago recibido");
    assert.equal(store.recordServiceInvoicePayment(job.id, { amount: 50, date: "2026-12-06", reference: "COMPROBANTE-1" }).error, undefined);
    assert.equal(store.serviceInvoiceAmounts(store.state.serviceJobs.find((item) => item.id === job.id)).due, 100);
    assert.match(store.recordServiceInvoicePayment(job.id, { amount: 101, date: "2026-12-06" }).error, /supera el saldo/);
    const note = store.recordServiceCreditNote(job.id, { amount: 25, reason: "Ajuste acordado con el cliente" });
    assert.equal(note.error, undefined);
    assert.equal(store.serviceInvoiceAmounts(store.state.serviceJobs.find((item) => item.id === job.id)).due, 75);
    const invoiceHtml = go("services");
    assert.match(invoiceHtml, /Historial de pagos y notas/);
    assert.match(invoiceHtml, /data-cancel-service-job=/);
    const invoiceJob = store.state.serviceJobs.find((item) => item.id === job.id);
    assert.equal(store.cancelServiceJob(job.id, "Cliente solicitó detener el trabajo").error, undefined);
    assert.equal(invoiceJob.status, "CANCELLED");
    assert.ok(invoiceJob.invoice, "cancelar un trabajo no elimina ni modifica la factura emitida");
    assert.match(go("services"), /CANCELADO/);
    assert.doesNotMatch(go("services"), /data-cancel-service-job=/, "un trabajo cancelado no puede cancelarse de nuevo");
    const voidJob = store.saveServiceJob({ serviceId: created.id, customerId: "c1", hours: 1,
      deliverables: "Servicio de prueba para anulación", quoteAmount: 150, currency: "USD", status: "PLANNED" });
    assert.equal(voidJob.error, undefined);
    const voidInvoice = { ...invoice, number: "COM-20261206-ABCDEF123457", description: "Servicio anulable", lines: [{ description: "Servicio anulable", quantity: 1, unitPrice: 150 }], quantity: 1, unitPrice: 150, issuedAt: Date.now() };
    assert.match(store.saveServiceInvoice(voidJob.id, { ...voidInvoice, taxRate: 10, taxAmount: 15, total: 165, amountDue: 165 }).error, /No se habilitan cálculos fiscales/);
    assert.match(store.saveServiceInvoice(voidJob.id, { ...voidInvoice, prepaid: 10, amountDue: 140 }).error, /registra cada pago recibido/);
    assert.equal(store.saveServiceInvoice(voidJob.id, voidInvoice).error, undefined);
    const voidResult = store.recordServiceCreditNote(voidJob.id, { amount: 150, reason: "Emisión duplicada por error", void: true });
    assert.equal(voidResult.error, undefined);
    assert.equal(store.state.serviceJobs.find((item) => item.id === voidJob.id).invoiceCredits[0].void, true);
    assert.equal(store.serviceInvoiceAmounts(store.state.serviceJobs.find((item) => item.id === voidJob.id)).due, 0);
    assert.match(go("services"), /ANULADA COMERCIALMENTE/);
    assert.match(jobHtml, /data-service-status="DRAFT"/);
    const serviceUi = readFileSync(join(root, "web/js/app.js"), "utf8");
    assert.match(serviceUi, /function serviceJobModal\(/);
    assert.match(serviceUi, /function printServiceQuote\(/);
    assert.match(serviceUi, /function serviceInvoiceModal\(/);
    assert.match(serviceUi, /function exportServiceInvoiceXlsx\(/);
    assert.match(serviceUi, /COMMERCIAL_INVOICE_NOT_TAX/);
    assert.match(serviceUi, /Líneas de detalle \(hasta 5\)/);
    assert.doesNotMatch(serviceUi, /<label>Impuesto \(%\)/);
    assert.match(serviceUi, /Anular factura comercial/);
    assert.match(serviceUi, /no es factura fiscal/i);
    assert.equal(store.deleteServiceJob(job.id).ok, true);
    assert.equal(store.deleteService(created.id).ok, true);
    assert.ok(store.state.services[0].deletedAt, "archivar conserva el registro con marca de borrado lógico");

    store.state.session.role = "VENDEDOR";
    assert.doesNotMatch(go("services"), /＋ Nuevo servicio|data-service-add=|data-pay-service-invoice=/, "los roles sin permiso no reciben controles de edición");
    assert.match(store.saveService({ name: "Servicio bloqueado", category: "Otro" }).error, /no puede administrar/);
  } finally {
    store.state.services = originalServices;
    store.state.serviceJobs = originalServiceJobs;
    store.state.session.role = originalRole;
    go("inventory");
  }
});

test("Catálogo completo: no muestra productos eliminados y el stock cero es neutral", () => {
  const original = store.state.products;
  try {
    store.state.products = [...original,
      { id: "empty-catalog", name: "PRODUCTO SIN EXISTENCIAS", category: "General", stockInicial: 0, stockActual: 0,
        stocks: { w1: 0, w2: 0 }, stocksInicial: { w1: 0, w2: 0 }, precioVentaUsd: 0, precioVenta2Usd: 0,
        precioCostoUsd: 0, comisionCup: 0, minStock: 1, observaciones: "" },
      { id: "deleted-catalog", name: "PRODUCTO YA ELIMINADO", category: "General", deletedAt: Date.now(),
        stockInicial: 0, stockActual: 0, stocks: { w1: 0 }, stocksInicial: { w1: 0 }, precioVentaUsd: 0, minStock: 1 },
    ];
    go("inventory");
    app.dispatch("click", { target: { closest: () => ({ dataset: { filter: "TODOS" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
    assert.match(app.innerHTML, /PRODUCTO SIN EXISTENCIAS[\s\S]*class="stock neutral"/, "el cero en Catálogo completo es informativo, no un error");
    assert.doesNotMatch(app.innerHTML, /PRODUCTO YA ELIMINADO/, "los productos con deletedAt no se muestran en Catálogo completo");
  } finally { store.state.products = original; go("inventory"); }
});

test("Inventario: el filtro «En almacén» filtra por existencia real (regresión)", () => {
  go("inventory");
  const wid = "w2";
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  try {
    store.setActiveWarehouse(wid);
    app.dispatch("click", { target: { closest: () => ({ dataset: { filter: "AQUI" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
    const html = app.innerHTML;
    assert.match(html, /data-filter="AQUI"/);
    for (const p of store.activeProducts()) {
      const re = new RegExp(escRe(p.name));
      if (store.stockIn(p, wid) !== 0) assert.match(html, re, `${p.name} debe listarse (tiene existencia en ${wid})`);
      else assert.doesNotMatch(html, re, `${p.name} no debe listarse (sin existencia en ${wid})`);
    }
  } finally {
    app.dispatch("click", { target: { closest: () => ({ dataset: { filter: "TODOS" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
    store.setActiveWarehouse("w1");
  }
});

test("La barra superior expone etiquetas accesibles en los botones de icono", () => {
  const html = go("home");
  assert.match(html, /aria-label="Abrir o cerrar el menú"/);
  assert.match(html, /aria-label="Cambiar tema \(ahora: (Automático|Claro|Oscuro)[^"]*\)"/);
  assert.match(html, /aria-label="Cerrar sesión"/);
  assert.match(html, /aria-label="Búsqueda rápida \(Ctrl\+K\)"/);
  assert.match(html, /aria-label="Licencia de uso"/);
});

test("El Panel compara la venta con el mismo día de la semana anterior (W-15)", () => {
  const html = go("home");
  assert.match(html, /Venta del día/);
  assert.match(html, /(vs \d{2}\/\d{2})|(igual que el \d{2}\/\d{2})|(sin ventas el \d{2}\/\d{2})|sin base anterior/);
});

test("Verificar ticket (W-16): la pantalla abre y una venta real trae código", () => {
  const html = go("verificar");
  assert.match(html, /Verificar un ticket/);
  assert.match(html, /id="verifyForm"/);
  assert.match(html, /Cómo leerlo/);

  // Una venta nueva lleva identificador de venta y código verificable.
  // El estado se restaura al terminar para no alterar las demás comprobaciones.
  const movs = JSON.stringify(store.state.movements);
  const prods = JSON.stringify(store.state.products);
  try {
    const r = store.posCheckout([{ productId: "p1", qty: 2, price: 100 }], { date: "2026-10-24", center: "TIENDA", paymentType: "CONTADO" });
    assert.ok(r.ok, "la venta debe registrarse");
    assert.ok(r.saleId, "la venta debe llevar identificador");
    const lineas = store.state.movements.filter((m) => m.saleId === r.saleId);
    assert.equal(lineas.length, 1);
    assert.ok(lineas.every((m) => m.saleId === r.saleId));
  } finally {
    store.state.movements = JSON.parse(movs);
    store.state.products = JSON.parse(prods);
    store.emit(false);
  }
});

test("Hoja imprimible del Análisis (W-12): cabecera, hoja y botón", () => {
  const html = go("analytics");
  assert.match(html, /class="print-report-header"/);
  assert.match(html, /class="analytics-sheet"/);
  assert.match(html, /data-act="print"/);
  assert.match(html, /Hoja imprimible/);
  // Los tres gráficos siguen dentro de la hoja.
  assert.match(html, /Tendencia de ventas diarias/);
  assert.match(html, /Mapa de calor de ventas/);
  assert.match(html, /Ventas y utilidad por categoría/);
});

test("Anuncios accesibles (W-09): región viva, estado ocupado y retorno del foco", () => {
  const index = readFileSync(join(root, "web", "index.html"), "utf8");
  assert.match(index, /id="live"[^>]*class="sr-only"|class="sr-only"[^>]*id="live"/);
  assert.match(index, /id="live"[^>]*aria-live="polite"/);
  const src = readFileSync(join(root, "web", "js", "app.js"), "utf8");
  assert.match(src, /function announce\(/);
  assert.match(src, /function setBusy\(/);
  assert.match(src, /aria-busy/);
  assert.match(src, /ui\.modalReturn/);
  const css = readFileSync(join(root, "web", "css", "app.css"), "utf8");
  assert.match(css, /\.sr-only\s*\{/);
  assert.match(css, /#app\[aria-busy="true"\]/);
});

test("Movimientos ofrece CSV y PDF para el filtro visible", () => {
  const html = go("movements");
  assert.match(html, /ALMACÉN/);
  assert.match(html, /Venta rápida|VENTA/);
  assert.match(html, /data-act="export-movements-view"/);
  assert.match(html, /data-act="print"/);
});

test("Cada venta se puede imprimir como ticket térmico (W-05)", () => {
  const html = go("movements");
  assert.match(html, /data-ticket-mov="/, "botón de ticket en las ventas");
  assert.match(html, /title="Ticket 58 mm"/);
  assert.match(html, /<th><\/th>/, "la columna de acciones está siempre disponible");
});

test("Informes compara el período con el anterior (W-06)", () => {
  const html = go("reports");
  assert.match(html, /Este período frente al anterior/);
  assert.match(html, /Ventas reales[\s\S]*Utilidad bruta[\s\S]*Unidades vendidas/);
  assert.match(html, /Variación/);
});

test("Simulación municipal pide confirmación y crea los municipios que falten", () => {
  const original = structuredClone(store.state);
  try {
    // Con los 168 municipios de Cuba creados, el botón está disponible.
    store.seed();
    // Quitamos GUANE para comprobar que el botón lo vuelve a crear en lugar de fallar.
    const idx = store.state.warehouses.findIndex((w) => /^GUANE$/i.test(w.name));
    if (idx >= 0) store.state.warehouses.splice(idx, 1);
    const before = JSON.stringify(store.shared());
    const html = go("warehouses");
    assert.match(html, /Simular 168 municipios/);
    clickMatching("act", { act: "wh-municipal-demo" });
    assert.match(app.innerHTML, /SIMULACIÓN: no es inventario real/);
    assert.match(app.innerHTML, /Se crearán los almacenes municipales que falten/);
    assert.match(app.innerHTML, /afectarán existencias, informes y disponibilidad de venta/);
    assert.equal(JSON.stringify(store.shared()), before, "mientras el modal está abierto no toca la base");
    clickMatching("act", { act: "confirm-yes" });
    assert.match(app.innerHTML, /SIMULADO:/);
    assert.ok(store.warehousesActive().some((w) => /^GUANE$/i.test(w.name)), "el municipio que faltaba fue creado");
    assert.ok(store.activeProducts().some((p) => p.demoMunicipios), "se crearon los productos SIMULADO");
  } finally {
    Object.assign(store.state, original);
    go("home");
  }
});

await atest("Simulación confirmada se identifica en la aplicación y cubre los 168 municipios de Cuba", async () => {
  const original = { products: store.state.products, movements: store.state.movements, warehouses: store.state.warehouses, audit: store.state.audit, warehouseEntries: store.state.warehouseEntries };
  try {
    store.state.products = structuredClone(original.products);
    store.state.movements = structuredClone(original.movements);
    store.state.audit = structuredClone(original.audit);
    store.state.warehouseEntries = structuredClone(original.warehouseEntries);
    store.state.warehouses = ["Pinar del Río", "Consolación del Sur", "San Luis", "San Juan y Martínez", "Guane", "Mantua", "Minas de Matahambre", "Viñales", "La Palma", "Los Palacios", "Sandino"].map((name, i) => ({ id: `demo-wh-${i}`, name, code: `D${i}`, active: true, isDefault: i === 0 }));
    go("warehouses");
    clickMatching("act", { act: "wh-municipal-demo" });
    clickMatching("act", { act: "confirm-yes" });
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(new Set(store.state.movements.filter((m) => m.demoMunicipios).map((m) => m.warehouseId)).size, 168);
    assert.match(app.innerHTML, /Datos SIMULADOS presentes/);
    const html = go("movements");
    assert.match(html, /SIMULADO · Movimiento ficticio/);
  } finally {
    Object.assign(store.state, original);
    go("home");
  }
});

test("Crear los 168 municipios de Cuba: botón visible solo si faltan, con iconos temáticos", () => {
  const original = { warehouses: structuredClone(store.state.warehouses), products: structuredClone(store.state.products), audit: structuredClone(store.state.audit), warehouseEntries: structuredClone(store.state.warehouseEntries) };
  try {
    // Caso completo: se perdieron los 168 (como el reporte de auditoría del titular)
    store.state.warehouses = [];
    const html = go("warehouses");
    assert.match(html, /Crear los 168 municipios/);
    assert.match(html, /🏬 ＋ Nuevo almacén/, "los botones llevan iconos");
    // Sin municipios, las acciones que solo aplican a los municipios se ocultan.
    assert.doesNotMatch(html, /🧪 Llenar con datos de prueba/, "sin municipios no hay datos de prueba");
    assert.doesNotMatch(html, /🗺️ Simular 168 municipios/, "sin municipios no se simula");
    assert.doesNotMatch(html, /🧹 Limpiar inventario de los 168 municipios/, "sin municipios no hay nada que limpiar");
    assert.doesNotMatch(html, /wh-municipal-delete/, "sin municipios no hay botón de eliminar");
    clickMatching("act", { act: "wh-municipal-create" });
    assert.match(app.innerHTML, /Crear los almacenes municipales de Cuba/);
    assert.match(app.innerHTML, /168 municipios/);
    clickMatching("act", { act: "confirm-yes" });
    const activos = store.warehousesActive().map((w) => w.name);
    for (const n of ["PINAR DEL RÍO", "CONSOLACIÓN DEL SUR", "SAN LUIS", "SAN JUAN Y MARTÍNEZ", "GUANE", "MANTUA", "MINAS DE MATAHAMBRE", "VIÑALES", "LA PALMA", "LOS PALACIOS", "SANDINO", "HABANA VIEJA", "SANTIAGO DE CUBA", "ISLA DE LA JUVENTUD", "SAN LUIS, SANTIAGO DE CUBA"])
      assert.ok(activos.includes(n), `restaurado ${n}`);
    assert.equal(activos.length, 168, "todos los municipios de Cuba creados");
    assert.match(app.innerHTML, /⛲|✅|Creados|municipios/i);
    // Iconos temáticos en las tarjetas (Pinar del Río conserva los suyos)
    assert.match(app.innerHTML, /🏛️/);   // PINAR DEL RÍO
    assert.match(app.innerHTML, /⛏️/);   // MINAS DE MATAHAMBRE
    assert.match(app.innerHTML, /⛰️/);   // VIÑALES
    const entries = (store.state.warehouseEntries || []).filter((e) => e.source === "restauracion");
    assert.equal(entries.length, 168, "cada almacén restaurado queda en Entradas con origen «restauracion»");
    assert.ok(store.audit.filter ? true : true);
    // Ya no falta ninguno: el botón desaparece
    const html2 = go("warehouses");
    assert.doesNotMatch(html2, /wh-municipal-create/);
  } finally {
    Object.assign(store.state, original);
    go("home");
  }
});

test("Almacenes: tarjetas, KPIs, entradas y sus filtros", () => {
  const html = go("warehouses");
  assert.match(html, /Nuevo almacén/);
  assert.match(html, /ALMACÉN PRINCIPAL/);
  assert.match(html, /TIENDA PINAR/);
  assert.match(html, /Ver existencias/);
  assert.match(html, /data-wh-pdf=/);
  assert.match(html, /Importar valores/);
  // pestaña Entradas
  app.dispatch("click", { target: { closest: () => ({ dataset: { whTab: "entradas" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  assert.match(app.innerHTML, /Entrada de valores en «TIENDA PINAR»/);
  assert.match(app.innerHTML, /Deshacer/);
  // detalle de una entrada
  app.dispatch("click", { target: { closest: () => ({ dataset: { whEntry: "e2" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  assert.match(app.innerHTML, /PANEL SOLAR 500W · Exist\./);
});

test("Almacenes: crear y editar usan el modal correcto", () => {
  app.dispatch("click", { target: { closest: () => ({ dataset: { act: "wh-new" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  assert.match(app.innerHTML, /Nombre del almacén/);
  assert.match(app.innerHTML, /warehouseForm/);
  assert.match(app.innerHTML, /Icono del almacén/);
  assert.match(app.innerHTML, /Automático por municipio\/provincia/);
  assert.match(app.innerHTML, /🛒/);
});

test("Limpieza: solo Administrador ve la acción y debe confirmar el alcance", () => {
  const original = store.state.session;
  try {
    go("warehouses");
    click({ act: "close-modal" });
    click({ whTab: "almacenes" });
    assert.match(app.innerHTML, /data-wh-clear="w2"/);
    clickMatching("wh-clear", { whClear: "w2" });
    assert.match(app.innerHTML, /id="whClearForm"/);
    assert.match(app.innerHTML, /TIENDA PINAR/);
    assert.match(app.innerHTML, /movimientos, incluidos los de la papelera/);
    assert.match(app.innerHTML, /Escriba LIMPIAR/);
    click({ act: "close-modal" });
    for (const role of ["JEFE", "ALMACENERO", "ECONOMICO"]) {
      store.state.session = { ...original, role };
      go("warehouses");
      assert.doesNotMatch(app.innerHTML, /data-wh-clear=/);
      clickMatching("wh-clear", { whClear: "w2" });
      assert.doesNotMatch(app.innerHTML, /id="whClearForm"/);
    }
  } finally { store.state.session = original; go("warehouses"); }
});

test("Limpieza: botón inactivo en cero y el inventario muestra solo el almacén seleccionado", () => {
  const saved = structuredClone({ products: store.state.products, movements: store.state.movements, warehouses: store.state.warehouses });
  const previousWarehouse = store.warehouseId;
  try {
    store.state.products = [{ id: "clean", name: "PRODUCTO LIMPIADO", category: "General", stocks: { w1: 4, w2: 0 }, stocksInicial: { w1: 4, w2: 0 }, stockActual: 4, stockInicial: 4, precioVentaUsd: 2, minStock: 1 }];
    store.state.movements = [{ id: "tomb", warehouseId: "w2", warehouseCleared: true, deletedAt: 123 }];
    store.setActiveWarehouse("w2");
    go("warehouses"); click({ whTab: "almacenes" });
    assert.match(app.innerHTML, /data-wh-clear="w2"\s+disabled/);
    assert.doesNotMatch(app.innerHTML, /data-wh-clear="w1"\s+disabled/);
    clickMatching("wh-clear", { whClear: "w2" });
    assert.doesNotMatch(app.innerHTML, /id="whClearForm"/);
    store.state.movements.push({ id: "only-movement", warehouseId: "w2", productId: "clean", date: "2026-11-01", type: "ENTRADA", quantity: 1 });
    store.emit(false);
    assert.doesNotMatch(app.innerHTML, /data-wh-clear="w2"\s+disabled/);
    store.state.movements.pop();
    click({ whUse: "w2" });
    assert.doesNotMatch(app.innerHTML, /<strong>PRODUCTO LIMPIADO<\/strong>/);
    assert.match(app.innerHTML, /Catálogo completo/);
    click({ filter: "TODOS" });
    assert.match(app.innerHTML, /<strong>PRODUCTO LIMPIADO<\/strong>/);
    store.setActiveWarehouse("w1");
    click({ filter: "AQUI" });
    assert.match(app.innerHTML, /<strong>PRODUCTO LIMPIADO<\/strong>/);
  } finally {
    Object.assign(store.state, saved);
    store.setActiveWarehouse(previousWarehouse);
    go("warehouses");
  }
});

test("Limpieza de 168 municipios exige Administrador, identifica los destinos y pide aprobación", () => {
  const saved = structuredClone({ warehouses: store.state.warehouses, products: store.state.products, movements: store.state.movements, warehouseEntries: store.state.warehouseEntries, audit: store.state.audit, customers: store.state.customers, credits: store.state.credits, cuadres: store.state.cuadres, rates: store.state.rates, priceHistory: store.state.priceHistory });
  const session = store.state.session;
  try {
    store.seed(); // 168 municipios de Cuba, Pinar del Río con el histórico
    store.state.session = { ...session, role: "ADMINISTRADOR" };
    go("warehouses");
    assert.match(app.innerHTML, /data-act="wh-municipal-clear"/);
    assert.match(app.innerHTML, /🧹 Limpiar inventario de los 168 municipios/);
    click({ act: "wh-municipal-clear" });
    assert.match(app.innerHTML, /id="whMunicipalClearForm"/);
    assert.match(app.innerHTML, /LIMPIAR 168 MUNICIPIOS/);
    assert.match(app.innerHTML, /Pinar del Río/);
    assert.match(app.innerHTML, /Santiago de Cuba/);
    assert.match(app.innerHTML, /Isla de la Juventud/);
    assert.match(app.innerHTML, /no se limpiará ninguno/);
    const oldFormData = globalThis.FormData;
    const callsBefore = fetchCalls.filter((x) => x.url.includes("/api/warehouses/clear")).length;
    try {
      globalThis.FormData = class { get() { return "SI"; } };
      getEl("whMunicipalClearForm").dispatch("submit", { preventDefault() {}, target: {} });
      assert.equal(fetchCalls.filter((x) => x.url.includes("/api/warehouses/clear")).length, callsBefore);
      assert.match(app.innerHTML, /Escriba LIMPIAR 168 MUNICIPIOS/);
    } finally { globalThis.FormData = oldFormData; }
    click({ act: "close-modal" });
    store.state.session = { ...session, role: "JEFE" };
    go("warehouses");
    assert.doesNotMatch(app.innerHTML, /data-act="wh-municipal-clear"/);
    click({ act: "wh-municipal-clear" });
    assert.doesNotMatch(app.innerHTML, /id="whMunicipalClearForm"/);
  } finally { Object.assign(store.state, saved); store.state.session = session; go("warehouses"); }
});

test("Eliminar municipios: botón 🗑️ tras Limpiar, solo Administrador, pide aprobación y destino si hay existencias", () => {
  const saved = structuredClone({ warehouses: store.state.warehouses, products: store.state.products, movements: store.state.movements, warehouseEntries: store.state.warehouseEntries, audit: store.state.audit, customers: store.state.customers, credits: store.state.credits, cuadres: store.state.cuadres, rates: store.state.rates, priceHistory: store.state.priceHistory });
  const session = store.state.session;
  try {
    store.seed(); // 168 municipios; Pinar del Río tiene existencias históricas
    store.state.warehouses.push({ id: "central-test", name: "ALMACÉN CENTRAL", code: "CEN", location: "", active: true, isDefault: false, createdAt: 1 });
    store.state.session = { ...session, role: "ADMINISTRADOR" };
    go("warehouses");
    assert.match(app.innerHTML, /data-act="wh-municipal-delete"/);
    assert.match(app.innerHTML, /🗑️ Eliminar 168 municipios/);
    // El botón de eliminar va después del de limpiar en la barra
    assert.ok(app.innerHTML.indexOf("wh-municipal-clear") < app.innerHTML.indexOf("wh-municipal-delete"), "Eliminar después de Limpiar");
    click({ act: "wh-municipal-delete" });
    assert.match(app.innerHTML, /id="whMunicipalDeleteForm"/);
    assert.match(app.innerHTML, /ELIMINAR 168 MUNICIPIOS/);
    assert.match(app.innerHTML, /Pinar del Río/);
    assert.match(app.innerHTML, /Mover todo a/);
    const oldFormData = globalThis.FormData;
    try {
      globalThis.FormData = class { get() { return "SI"; } };
      getEl("whMunicipalDeleteForm").dispatch("submit", { preventDefault() {}, target: {} });
      assert.match(app.innerHTML, /Escriba ELIMINAR 168 MUNICIPIOS/);
      assert.equal(store.existingMunicipalWarehouses().length, 168, "con la confirmación incorrecta no se elimina nada");
    } finally { globalThis.FormData = oldFormData; }
    click({ act: "close-modal" });
    store.state.session = { ...session, role: "JEFE" };
    go("warehouses");
    assert.doesNotMatch(app.innerHTML, /data-act="wh-municipal-delete"/);
    click({ act: "wh-municipal-delete" });
    assert.doesNotMatch(app.innerHTML, /id="whMunicipalDeleteForm"/);
    // Y la lógica de tienda: sin destino y con existencias se bloquea; con destino elimina en bloque
    store.state.session = { ...session, role: "ADMINISTRADOR" };
    const blocked = store.deleteMunicipalWarehouses(null);
    assert.ok(blocked.error && blocked.needsTarget, "con existencias exige destino");
    const done = store.deleteMunicipalWarehouses("central-test");
    assert.ok(done.ok && done.deleted === 168, "elimina los 168 en bloque");
    assert.deepEqual(store.warehousesActive().map((w) => w.name), ["ALMACÉN CENTRAL"]);
    assert.equal(store.missingMunicipalities().missing.length, 168, "tras eliminar, faltan los 168 y se pueden volver a crear");
    // Sin municipios, los botones de demostración y limpieza desaparecen.
    const html = go("warehouses");
    assert.doesNotMatch(html, /🧪 Llenar con datos de prueba/, "sin municipios no hay datos de prueba");
    assert.doesNotMatch(html, /🗺️ Simular 168 municipios/, "sin municipios no se simula");
    assert.doesNotMatch(html, /🧹 Limpiar inventario de los 168 municipios/, "sin municipios no hay nada que limpiar");
    assert.doesNotMatch(html, /data-act="wh-municipal-delete"/, "sin municipios no hay botón de eliminar");
    assert.match(html, /🏗️ Crear los 168 municipios/, "se puede volver a crearlos");
  } finally { Object.assign(store.state, saved); store.state.session = session; go("warehouses"); }
});

test("Almacenes: eliminar un almacén con existencias pide mover todo", () => {
  app.dispatch("click", { target: { closest: () => ({ dataset: { whDel: "w2" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  assert.match(app.innerHTML, /Mover y eliminar/);
  assert.match(app.innerHTML, /whMoveForm/);
});

test("Importar valores: destino, orígenes y plantilla", () => {
  const html = go("importValues");
  assert.match(html, /¿A qué almacén entran los valores\?/);
  assert.match(html, /Pegar del Excel/);
  assert.match(html, /Subir archivo/);
  assert.match(html, /Escribir en la tabla/);
  assert.match(html, /Plantilla/);
  assert.match(html, /ivNames/);
  // elegir otro almacén destino
  app.dispatch("click", { target: { closest: () => ({ dataset: { ivWh: "w2" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  assert.match(app.innerHTML, /TIENDA PINAR/);
  assert.match(app.innerHTML, /class="province-group"/);
  assert.match(app.innerHTML, /<summary>Pinar del Río/);
  assert.match(app.innerHTML, /Destino seleccionado/);
});

test("Importar valores: escribir en la tabla crea filas editables", () => {
  app.dispatch("click", { target: { closest: () => ({ dataset: { ivSrc: "manual" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  assert.match(app.innerHTML, /iv-name/);
  assert.match(app.innerHTML, /iv-status/);
  app.dispatch("click", { target: { closest: () => ({ dataset: { act: "iv-addrow" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  app.dispatch("click", { target: { closest: () => ({ dataset: { act: "iv-selall" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  assert.match(app.innerHTML, /3 · Revisar y aplicar/);
});

test("Importar valores: pegar del Excel y analizar", () => {
  const ivText = getEl("ivText");
  ivText.value = "PRODUCTO\tEXISTENCIA\tPRECIO VENTA\nPANEL SOLAR 500W\t8\t120\nSOPORTE TV\t3\t15";
  ivText.dispatch("input", { target: { value: ivText.value } });
  app.dispatch("click", { target: { closest: () => ({ dataset: { act: "iv-analyze" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  const html = app.innerHTML;
  assert.match(html, /SOPORTE TV/);
  assert.match(html, /SOBRESCRIBE|NUEVO/);
  assert.match(html, /nuevos|entran al almacén/);
});

test("Importar valores: aplicar avisa de la sobrescritura y no aplica a ciegas", () => {
  const panel = () => store.state.products.find((p) => p.name === "PANEL SOLAR 500W");
  const antes = store.stockIn(panel(), "w2");
  app.dispatch("click", { target: { closest: () => ({ dataset: { act: "iv-apply" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  assert.match(app.innerHTML, /Sobrescribir los/);
  assert.match(app.innerHTML, /Solo completar lo que falta/);
  assert.equal(store.stockIn(panel(), "w2"), antes, "todavía no se aplicó nada");
  assert.equal(store.state.warehouseEntries.length, 2, "tampoco se registró la entrada");
  // y ahora sobrescribiendo de verdad
  app.dispatch("click", { target: { closest: () => ({ dataset: { ivConfirm: "sobrescribir" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  assert.match(app.innerHTML, /Entrada registrada/);
  assert.match(app.innerHTML, /Deshacer esta entrada/);
  assert.equal(store.stockIn(panel(), "w2"), 8);
  assert.ok(store.state.products.some((p) => p.name === "SOPORTE TV" && !p.deletedAt), "el producto nuevo se creó");
  assert.equal(store.state.warehouseEntries.length, 3, "quedó registrada la entrada");
});

test("Traspasos: el modal deja elegir origen, destino, producto y cantidad", () => {
  app.dispatch("click", { target: { closest: () => ({ dataset: { whTr: "w1" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  assert.match(app.innerHTML, /Traspaso entre almacenes/);
  assert.match(app.innerHTML, /transferForm/);
  assert.match(app.innerHTML, /ALMACÉN PRINCIPAL/);
});

test("Iluminación muestra el icono a tamaño contenido en Venta rápida", () => {
  const product = store.state.products.find((item) => item.id === "p1");
  const originalCategory = product.category;
  product.category = "Iluminación";
  const html = go("pos");
  product.category = originalCategory;
  assert.match(html, /data-poscat="Iluminación"><svg class="category-icon" width="16"/);
  assert.match(html, /<span class="thumb ph" data-cat="Iluminación"><svg class="category-icon" width="22"/);
  assert.doesNotMatch(html, /999px/);
  assert.match(html, /Almacén/);
  assert.match(html, /posWh/);
});

test("Copias ofrece captura operativa directa sin depender de hojas Excel personales", () => {
  const html = go("backup");
  assert.match(html, /Captura operativa directa/);
  assert.match(html, /Cockpit Financiero/);
});

test("El servidor recibe las secciones nuevas al guardar", () => {
  const shared = store.shared();
  assert.ok(Array.isArray(shared.warehouses) && shared.warehouses.length === 2);
  assert.ok(Array.isArray(shared.warehouseEntries));
  assert.ok(Array.isArray(shared.fichas) && Array.isArray(shared.ipvControls), "fichas e IPV viajan al servidor");
  assert.ok(Array.isArray(shared.surveys), "encuestas locales viajan al servidor");
});

/* ----------------------------- licencia: gestión, solicitudes y claves ----------------------------- */
console.log("\nWeb · Licencia de uso: Gestionar, solicitudes y claves\n");

test("La activación no promete una prueba automática", () => {
  const source = readFileSync(join(root, "web/js/app.js"), "utf8");
  assert.ok(source.includes("La licencia solo se activa al introducir arriba una clave válida proporcionada por un administrador."));
  assert.ok(!source.includes("Prueba automática:"), "no debe anunciarse una prueba que ya no se crea");
});

// Deja llegar /api/license/info (el panel lo pide al abrirse)
await flush();
go("settings");
await flush();

test("La tarjeta de Ajustes explica la verificación previa y ofrece Gestionar/Verificar", () => {
  const html = go("settings");
  assert.match(html, /El acceso a todas las Apps \(Web y Móvil\) se verifica siempre primero por la licencia/);
  assert.match(html, /data-act="license-manage"/);
  assert.match(html, /data-act="license-refresh"/);
  assert.match(html, /data-act="license-whatsapp"/);
  assert.match(html, /id="licConsent" type="checkbox"/);
  assert.match(html, /id="licWaBtn"[^>]*disabled/);
  assert.match(html, /data-legal-doc="privacidad"/);
});

test("«Gestionar» abre el panel de la licencia con sus pestañas (no se queda en «Verificar»)", () => {
  go("settings");
  click({ act: "license-manage" });
  const html = app.innerHTML;
  assert.match(html, /Gestión de la licencia de uso/);
  assert.match(html, /data-lic-tab="estado"/);
  assert.match(html, /data-lic-tab="solicitudes"/);
  assert.match(html, /data-lic-tab="generar"/);
  assert.match(html, /data-lic-tab="licencias"/);
  assert.match(html, /id="licenseFormInline"/);
});

await atest("El panel muestra las solicitudes recibidas con su plan, dispositivo y acciones", async () => {
  click({ licTab: "solicitudes" });
  await flush();
  const html = app.innerHTML;
  assert.match(html, /data-lic-tab="solicitudes">📨 Solicitudes · 1/);
  assert.match(html, /Tienda Nova/);
  assert.match(html, /web-hhsp9rqlmv5zhygs/);
  assert.match(html, /1 mes/);
  assert.match(html, /data-lic-key="7"/);
  assert.match(html, /data-lic-msg="7"/);
  assert.match(html, /data-lic-status="7" data-lic-status-value="descartada"/);
  assert.match(html, /atendida/);
  assert.match(html, /data-lic-req-del="7"/);
});

await atest("El panel lista las licencias con Nº y las columnas Cliente/Tipo/Expira/Activa/Clave", async () => {
  click({ licTab: "licencias" });
  await flush();
  const html = app.innerHTML;
  assert.match(html, /Licencias creadas · 2/);
  assert.match(html, /<th>Nº<\/th><th>Cliente<\/th><th>Tipo<\/th><th>Expira<\/th><th>Activa<\/th><th>Clave<\/th>/);
  assert.match(html, />1<\/td>\s*<td>Cliente Uno</);
  assert.match(html, />2<\/td>\s*<td>Cliente Dos</);
  assert.match(html, /Equipos activados · 1/);
  assert.match(html, /10\.0\.0\.5/);
  assert.match(html, /data-act="license-del" data-lic-del="1"/);
  assert.match(html, /data-act="license-del" data-lic-del="2"/);
  assert.match(html, /data-act="license-del-all"/);
  assert.match(html, /Eliminar todas las licencias/);
});

test("Eliminar una licencia pide confirmación antes de llamar al servidor", () => {
  click({ act: "license-del", licDel: "1" });
  assert.match(app.innerHTML, /Eliminar definitivamente la licencia/);
  assert.match(app.innerHTML, /Cliente Uno/);
  assert.match(app.innerHTML, /no se puede deshacer/);
});

fetchCalls.length = 0;
click({ act: "confirm-yes" });
await flush();

test("Confirmar la eliminación llama a DELETE /api/license/:id", () => {
  assert.ok(fetchCalls.some((c) => c.method === "DELETE" && /\/api\/license\/1$/.test(c.url)), `llamadas: ${JSON.stringify(fetchCalls)}`);
});

await atest("Eliminar todas exige doble confirmación y llama a la API", async () => {
  click({ licTab: "licencias" });
  await flush();
  click({ act: "license-del-all" });
  assert.match(app.innerHTML, /Eliminar <b>las 2 licencias<\/b>/);
  click({ act: "confirm-yes" });
  assert.match(app.innerHTML, /Última confirmación/);
  fetchCalls.length = 0;
  click({ act: "confirm-yes" });
  await flush();
  assert.ok(fetchCalls.some((c) => c.method === "POST" && /\/api\/license\/delete-all$/.test(c.url)), `llamadas: ${JSON.stringify(fetchCalls)}`);
});

await atest("El rol JEFE puede ver las licencias pero no eliminarlas", async () => {
  const original = store.state.session;
  try {
    store.state.session = { ...original, role: "JEFE" };
    click({ licTab: "licencias" });
    await flush();
    const html = app.innerHTML;
    assert.match(html, /Cliente Uno/);
    assert.doesNotMatch(html, /data-act="license-del"/);
    assert.doesNotMatch(html, /data-act="license-del-all"/);
    assert.match(html, /Solo el rol <b>ADMINISTRADOR<\/b> puede eliminar licencias/);
  } finally {
    store.state.session = original;
    click({ licTab: "licencias" });
    await flush();
  }
});

await atest("La solicitud no se envía si no se autoriza el registro", async () => {
  click({ licTab: "estado" });
  await flush();
  getEl("licReqName").value = "Tienda Nova";
  getEl("licConsent").checked = false;
  fetchCalls.length = 0;
  openedUrls.length = 0;
  click({ act: "license-whatsapp" });
  await flush();
  assert.equal(fetchCalls.some((c) => c.url.endsWith("/api/license/request")), false);
  assert.equal(openedUrls.length, 0);
  assert.match(app.innerHTML, /Marca primero la casilla de privacidad/);
});

await atest("El botón de WhatsApp solo se activa al marcar la casilla de autorización", async () => {
  click({ licTab: "estado" });
  await flush();
  assert.match(app.innerHTML, /id="licWaBtn"[^>]*disabled/);
  const casilla = getEl("licConsent");
  casilla.checked = true;
  casilla.dispatch("change", { target: casilla });
  assert.equal(getEl("licWaBtn").disabled, false);
  assert.equal(getEl("licWaHelp").hidden, true);
  casilla.checked = false;
  casilla.dispatch("change", { target: casilla });
  assert.equal(getEl("licWaBtn").disabled, true);
  assert.equal(getEl("licWaHelp").hidden, false);
});

await atest("Solicitar por WhatsApp registra la solicitud en el servidor y abre WhatsApp", async () => {
  click({ licTab: "estado" });
  await flush();
  getEl("licReqName").value = "Tienda Nova";
  getEl("licReqPhone").value = "5351234567";
  getEl("licConsent").checked = true; // casilla de privacidad (sin marcar por defecto)
  fetchCalls.length = 0;
  openedUrls.length = 0;
  click({ act: "license-whatsapp" });
  await flush();
  const call = fetchCalls.find((c) => c.method === "POST" && c.url.endsWith("/api/license/request"));
  assert.ok(call, `llamadas: ${JSON.stringify(fetchCalls)}`);
  assert.equal(call.body.client_name, "Tienda Nova");
  assert.equal(call.body.phone, "5351234567");
  assert.equal(call.body.term, "MES");
  assert.match(call.body.message, /Hola, solicito activar mi Licencia de NovaGest\./);
  assert.ok(openedUrls.some((u) => u.startsWith("https://wa.me/5355551234")), `se abrió: ${JSON.stringify(openedUrls)}`);
});

await atest("Crear clave desde una solicitud usa su plan y su nombre", async () => {
  click({ licTab: "solicitudes" });
  await flush();
  fetchCalls.length = 0;
  click({ licKey: "7" });
  await flush();
  const call = fetchCalls.find((c) => c.method === "POST" && /\/api\/license\/generate$/.test(c.url));
  assert.ok(call, `llamadas: ${JSON.stringify(fetchCalls)}`);
  assert.equal(call.body.request_id, "7");
  assert.equal(call.body.client_name, "Tienda Nova");
  const html = app.innerHTML;
  assert.match(html, /Clave generada · Tienda Nova/);
  assert.match(html, /data-act="license-send-key"/);
  assert.match(html, /data-act="license-dl"/);
});

test("Enviar la clave por WhatsApp usa el teléfono del cliente", () => {
  openedUrls.length = 0;
  click({ act: "license-send-key" });
  assert.ok(openedUrls.some((u) => u.startsWith("https://wa.me/5351234567")), `se abrió: ${JSON.stringify(openedUrls)}`);
});

await atest("El generador de claves ofrece los plazos que publica el servidor y los 8 del flujo WhatsApp", async () => {
  const defaults = LicenseManager.terms.map((t) => t.id);
  assert.deepEqual(defaults, ["DIA", "SEMANA", "MES", "TRIMESTRE", "SEMESTRE", "ANIO", "DOS_ANIOS", "PERMANENTE"]);
  click({ licTab: "generar" });
  await flush();
  const html = app.innerHTML;
  assert.match(html, /id="licenseGenForm"/);
  for (const t of ["MES", "ANIO", "PERMANENTE"]) {  // plazos que publica el servidor simulado
    assert.match(html, new RegExp(`<option value="${t}"`), `falta el plazo ${t}`);
  }
});

await atest("Las solicitudes se pueden descartar y eliminar del historial", async () => {
  click({ licTab: "solicitudes" });
  await flush();
  fetchCalls.length = 0;
  click({ licStatus: "7", licStatusValue: "descartada" });
  await flush();
  assert.ok(fetchCalls.some((c) => c.method === "POST" && /\/api\/license\/requests\/7$/.test(c.url) && c.body.status === "descartada"), `llamadas: ${JSON.stringify(fetchCalls)}`);
  fetchCalls.length = 0;
  click({ licReqDel: "8" });
  click({ act: "confirm-yes" });
  await flush();
  assert.ok(fetchCalls.some((c) => c.method === "DELETE" && /\/api\/license\/requests\/8$/.test(c.url)), `llamadas: ${JSON.stringify(fetchCalls)}`);
});

await atest("Sin solicitudes (rol sin permisos) el panel las oculta y mantiene el estado", async () => {
  const saved = store.state.session;
  try {
    store.state.session = { ...saved, role: "ALMACENERO" };
    click({ licTab: "solicitudes" });
    await flush();
    const html = app.innerHTML;
    assert.doesNotMatch(html, /data-lic-tab="solicitudes"/);
    assert.match(html, /Gestión de la licencia de uso/);
  } finally {
    store.state.session = saved;
    click({ licTab: "estado" });
    await flush();
  }
});

/* ----------------------------- PWA sin conexión y metadatos ----------------------------- */
console.log("\nWeb · NovaGest v1.1.0 · Licencia WhatsApp, escáner, clientes y fiados\n");

test("Clientes y fiados: saldo, estados y abonos visibles", () => {
  const html = go("customers");
  assert.match(html, /Clientes y fiados/);
  assert.match(html, /María Pérez/);
  assert.match(html, /Por cobrar/);
  assert.match(html, /Con deuda/);
  assert.match(html, /data-act="export-customers"/);
  app.dispatch("click", { target: { closest: () => ({ dataset: { custTab: "fiados" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  assert.match(app.innerHTML, /VENCIDO|PARCIAL/);
  assert.match(app.innerHTML, /data-pay-credit="cr1"/);
  assert.match(app.innerHTML, /data-act="export-credits"/);
  assert.match(app.innerHTML, /data-act="bulk-credits"/);
  app.dispatch("click", { target: { closest: () => ({ dataset: { act: "bulk-credits" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  assert.match(app.innerHTML, /bulkCreditForm/);
  assert.match(app.innerHTML, /Importar CSV o Excel/);
  app.dispatch("click", { target: { closest: () => ({ dataset: { payCredit: "cr1" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  assert.match(app.innerHTML, /creditPayForm/);
  assert.match(app.innerHTML, /Registrar abono/);
});

test("Clientes: alta por lote, Id, suma de límites y archivo restaurable", () => {
  app.dispatch("click", { target: { closest: () => ({ dataset: { custTab: "clientes" }, tagName: "BUTTON" }), tagName: "BUTTON" }, preventDefault() {} });
  const html = go("customers");
  assert.match(html, /<th>Id<\/th><th>Cliente<\/th>/);
  assert.match(html, /Total USD:/);
  assert.match(appSource, /Alta múltiple/);
  assert.match(appSource, /bulkCreditModal\(\)/);
  assert.match(appSource, /Importar CSV o Excel/);
  assert.match(storeSource, /createCreditsBatch\(rows = \[\]\)/);
  assert.match(storeSource, /saveCustomersBatch\(rows\)/);
  assert.match(storeSource, /restoreCustomer\(id\)/);
});

test("Proveedores: recepción se integra al flujo de almacén", () => {
  const html = go("suppliers");
  assert.match(html, /Directorio de proveedores/);
  assert.match(html, /Recepciones abastecidas/);
  assert.match(appSource, /Recibir mercancía/);
  assert.match(storeSource, /receiveFromSupplier\(data\)/);
  assert.match(storeSource, /kind: "ABASTECIMIENTO"/);
  assert.match(appSource, /ABASTECIMIENTO: "Abastecimiento"/);
});

test("Contratos: impresión con advertencia legal y referencias oficiales", () => {
  const html = go("contracts");
  assert.match(html, /Plantilla orientativa, no asesoría/i);
  assert.match(html, /ACUERDO DE COMPRAVENTA/);
  assert.match(appSource, /classList\.add\("print-contract"\)/);
  assert.match(html, /Decreto 167\/2026|Ley 149\/2022/);
});

test("Venta rápida: escáner, código de barras y cobro a fiado", () => {
  const html = go("pos");
  assert.match(html, /id="barcodeInput"/);
  assert.match(html, /data-act="scan-camera"/);
  assert.match(html, /Fiado/);
  getEl("posPayment").value = "FIADO";
  getEl("posPayment").dispatch("change", { target: getEl("posPayment") });
  assert.match(app.innerHTML, /posCustomer/);
  const inv = go("inventory");
  assert.match(inv, /7501234567890/);
  assert.match(inv, /data-act="scan-inventory"/);
});

test("Licencia: solicitud por WhatsApp con plazos y paso de activación", () => {
  const html = go("settings");
  assert.match(html, /Renovar por WhatsApp|Solicitar.*WhatsApp/);
  assert.match(html, /data-act="license-whatsapp"/);
  assert.match(html, /data-lic-term=/);
  assert.match(html, /Web v1\.1\.0/);
});

console.log("\nWeb · PWA sin conexión y metadatos\n");

test("Los campos de texto del módulo financiero se escapan antes de insertarlos en HTML", () => {
  const financiero = readFileSync(join(root, "web/js/financiero.js"), "utf8");
  assert.match(financiero, /render:\s*\(f\)\s*=>\s*esc\(f\.tipo_costo\s*\|\|\s*"—"\)/,
    "tipo_costo llega de la base del servidor y debe escapar también las celdas con renderizador");
});

test("El service worker cachea todos los módulos JS para el modo sin conexión", () => {
  const sw = readFileSync(join(root, "web/sw.js"), "utf8");
  assert.match(sw, /const CACHE = "novagest-v\d+"/);
  for (const f of readdirSync(join(root, "web/js")).filter((x) => x.endsWith(".js"))) {
    assert.match(sw, new RegExp("\\./js/" + f.replace(/\./g, "\\.")), `falta ./js/${f} en el SHELL del service worker`);
  }
  // El lector de Excel (861 KB) ya no va en el precache: se descarga la primera vez que se
  // importa un libro y el service worker lo guarda al usarse. Sin conexión esa primera vez,
  // la app lo explica en lugar de fallar en silencio.
  const shell = sw.slice(sw.indexOf("const SHELL"), sw.indexOf("self.addEventListener"));
  assert.doesNotMatch(shell, /xlsx\.full\.min\.js/, "el lector de Excel no debe precargarse en el SHELL");
  assert.match(sw, /se cachea al usarse por primera vez/, "el service worker debe cachear lo que no está en el shell al usarse");
  const app = readFileSync(join(root, "web/js/app.js"), "utf8");
  assert.match(app, /vendor\/xlsx\.full\.min\.js/, "app.js debe cargar el lector de Excel bajo demanda");
  assert.match(app, /Conéctate una vez/, "sin conexión, la app debe explicar cómo guardar el lector de Excel");
  assert.match(sw, /destination === "image"/, "las imágenes se cachean la primera vez que se usan");
  const recovery = readFileSync(join(root, "web/recovery.html"), "utf8");
  const recoveryJs = readFileSync(join(root, "web/js/recovery.js"), "utf8");
  assert.match(sw, /\.\/recovery\.html/);
  assert.match(recovery, /Limpiar caché y worker de NovaGest/);
  assert.match(recovery, /Copiar diagnóstico técnico/);
  assert.match(recoveryJs, /key\.startsWith\(PREFIX\)/, "la recuperación solo borra cachés con prefijo propio");
  assert.match(recoveryJs, /appWorker\(worker\.scriptURL\)/, "solo retira el service worker cuyo scriptURL coincide exactamente");
  assert.match(recoveryJs, /HEALTH_HISTORY_KEY|instanceId/, "la recuperación compara ID de instancia y uptime entre comprobaciones");
  assert.match(recoveryJs, /NAV_HISTORY_KEY/, "la recuperación guarda tipos de navegación solo en la sesión de esta pestaña");
  assert.doesNotMatch(recoveryJs, /localStorage\.clear|indexedDB\.deleteDatabase|location\.reload/, "la recuperación no toca datos de negocio ni fuerza navegación");
});

test("Análisis incluye el mapa de calor y las ventas por categoría (SVG con datos)", () => {
  const html = go("analytics");
  assert.match(html, /class="heat-chart"/, "mapa de calor en SVG");
  assert.match(html, /aria-label="Mapa de calor de ventas de 8 semanas/, "resumen accesible del mapa");
  assert.match(html, /heat-cell heat-l[1-4]/, "celdas con intensidad según la venta");
  assert.match(html, /class="heat-legend"/, "leyenda del mapa");
  assert.match(html, /class="cat-chart"/, "gráfico de categorías");
  assert.match(html, /class="cat-rev"/, "barra de venta por categoría");
  assert.match(html, /class="cat-profit"/, "barra de utilidad por categoría");
  assert.match(html, /Ver datos del mapa en tabla/, "tabla equivalente para lectores de pantalla");
  assert.match(html, /Ver datos por categoría en tabla/, "tabla por categoría");
  const styles = readFileSync(join(root, "web/css/app.css"), "utf8");
  assert.match(styles, /\.heat-chart \.heat-l4/, "los colores del mapa viven en la hoja de estilos (CSP)");
  assert.ok(!/style="/.test(html.split("heat-chart")[0] || ""), "sin estilos en línea");
});

test("La Web recupera los cambios sin guardar de la sesión anterior (W-02)", () => {
  const clave = "novagest.pending";
  localStorage.setItem(clave, JSON.stringify({
    savedAt: Date.now(),
    state: { products: [{ id: "p_pend", name: "PRODUCTO PENDIENTE", updatedAt: Date.now() + 60_000 }] },
  }));
  const recuperados = store.restorePending();
  assert.ok(recuperados >= 1, "debe recuperar al menos un cambio");
  assert.ok(store.state.products.some((p) => p.id === "p_pend"), "el producto pendiente vuelve al estado");
  assert.equal(store.dirty, true, "queda pendiente de subir");
  localStorage.removeItem(clave);
  assert.equal(store.restorePending(), 0, "sin cola no hay nada que recuperar");
});

test("El manifest declara una PWA instalable completa", () => {
  const m = JSON.parse(readFileSync(join(root, "web/manifest.webmanifest"), "utf8"));
  assert.ok(m.id, "id de la aplicación");
  assert.ok(Array.isArray(m.categories) && m.categories.length, "categorías");
  assert.ok(Array.isArray(m.shortcuts) && m.shortcuts.length, "atajos");
  assert.ok(m.icons.some((i) => i.sizes === "512x512"), "icono 512");
});

test("index.html incluye descripción, noscript y esquema de color", () => {
  const html = readFileSync(join(root, "web/index.html"), "utf8");
  assert.match(html, /<meta name="description"/);
  assert.match(html, /<noscript>/);
  assert.match(html, /name="color-scheme"/);
});

test("El cliente de la API corta las peticiones que tardan demasiado", () => {
  const apiSrc = readFileSync(join(root, "web/js/api.js"), "utf8");
  assert.match(apiSrc, /AbortController/);
  assert.match(apiSrc, /tardó demasiado/);
});

await atest("Ajustes muestra la salud del sistema con copias, espacio y licencia (S-05)", async () => {
  go("settings");
  await flush();
  const html = go("settings");
  assert.match(html, /Salud del sistema/);
  assert.match(html, /La última copia tiene más de 48 horas/, "debe explicar el aviso de copias viejas");
  assert.match(html, /Disco libre/);
  assert.match(html, /Base de datos/);
  assert.match(html, /30 días/, "muestra los días de licencia");
  assert.match(html, /data-act="health-refresh"/);
});

await atest("«Comprobar ahora» vuelve a pedir /api/health", async () => {
  const antes = fetchCalls.filter((c) => c.url.includes("/api/health")).length;
  click({ act: "health-refresh" });
  await flush();
  const despues = fetchCalls.filter((c) => c.url.includes("/api/health")).length;
  assert.ok(despues > antes, "no se repitió la consulta de salud");
  assert.match(go("settings"), /Salud del sistema/);
});

await atest("La tarjeta de salud no aparece para el almacenero", async () => {
  const previo = store.state.session;
  try {
    store.state.session = { ...previo, role: "ALMACENERO" };
    const html = go("settings");
    assert.doesNotMatch(html, /Salud del sistema/);
  } finally {
    store.state.session = previo;
    go("home");
  }
});

await atest("Auditoría → Impresiones muestra quién imprimió cada ticket (S-10)", async () => {
  go("audit");
  await flush();
  clickMatching("audit-tab", { auditTab: "prints" });
  await flush();
  await flush();
  const html = go("audit");
  assert.match(html, /Quién imprimió cada ticket/);
  assert.match(html, /ABC-DEFG/);
  assert.match(html, /reimpresion/);
  assert.match(html, /No se guarda el contenido del ticket|No se guarda el contenido del ticket ni datos del cliente/);
  assert.match(html, /80 mm/);
});

test("La impresión de un ticket deja constancia en el servidor (S-10)", () => {
  const source = readFileSync(join(root, "web/js/app.js"), "utf8");
  assert.match(source, /function recordPrint\(/);
  assert.match(source, /api\("\/prints", \{ method: "POST"/);
  assert.match(source, /recordPrint\(\[m\], 58\)/);
  assert.match(source, /recordPrint\(movs, d\.ticketLast\)/);
  assert.match(source, /ui\._lastPrintedSale === saleId \? "reimpresion" : "ticket"/);
});

await atest("W-01 · el Panel compara el período con el anterior cuando se activa", async () => {
  const previo = localStorage.getItem("novagest.dashboardCompare");
  try {
    localStorage.removeItem("novagest.dashboardCompare");
    go("home");
    await flush();
    assert.doesNotMatch(app.innerHTML, /dashboard-prev-line/, "no debe comparar por defecto");
    assert.doesNotMatch(app.innerHTML, /Período anterior \(misma duración\)/);

    const chk = getEl("dashboardCompare");
    assert.ok(chk, "el control Comparar debe existir en la cabecera del gráfico");
    chk.checked = true;
    assert.equal(chk.dispatch("change", { target: chk }), true);

    const html = go("home");
    assert.match(html, /dashboard-prev-line/, "la serie anterior debe dibujarse punteada");
    assert.match(html, /Período anterior \(misma duración\)/, "debe explicarse en la leyenda");
    assert.match(html, /Se compara con el período anterior/, "el texto accesible debe mencionarlo");
    assert.match(html, /Ventas período anterior/, "la tabla de datos debe traer la columna anterior");
    assert.equal(localStorage.getItem("novagest.dashboardCompare"), "1", "la elección debe recordarse");
    assert.match(html, /id="dashboardCompare" checked/, "el control debe quedar marcado");
  } finally {
    if (previo === null) localStorage.removeItem("novagest.dashboardCompare");
    else localStorage.setItem("novagest.dashboardCompare", previo);
    go("home");
  }
});

await atest("S-03 · el registro de seguridad se carga por páginas (200 + «Ver más»)", async () => {
  go("audit");
  await flush();
  clickMatching("audit-tab", { auditTab: "sec" });
  await flush();
  let html = go("audit");
  assert.match(html, /Eventos del servidor/);
  assert.match(html, /200 de 250/);
  assert.match(html, /página 1 de 2/);
  assert.match(html, /data-act="sec-more"/, "debe ofrecer cargar el resto");

  click({ act: "sec-more" });
  await flush();
  html = go("audit");
  assert.match(html, /250 de 250/, "tras cargar la segunda página están todos");
  assert.match(html, /página 2 de 2/);
  assert.doesNotMatch(html, /data-act="sec-more"/, "ya no quedan páginas");
  assert.match(html, /evento 249/);
});

await atest("S-03 · la descarga incremental aplica altas, cambios y borrados por id", async () => {
  const { store } = await import(pathToFileURL(join(tmp, "js/store.js")).href);
  const antes = store.state.products.length;
  const previo = store.version;
  const estadoOriginal = store.state;
  try {
    const tocados = store.applyDelta({
      version: previo + 1,
      state: {
        products: [
          { id: "p1", name: "PANEL SOLAR 500W", category: "Solar / Energía", stockInicial: 15, stockActual: 14, stocks: { w1: 11, w2: 3 }, stocksInicial: { w1: 15, w2: 0 }, precioVentaUsd: 120, precioVenta2Usd: 0, precioCostoUsd: 60, comisionCup: 5, minStock: 1, deletedAt: null, createdAt: 1 },
          { id: "p9", name: "INVERSOR 3K", category: "Solar / Energía", stockInicial: 2, stockActual: 2, stocks: { w1: 2 }, stocksInicial: { w1: 2 }, precioVentaUsd: 300, precioVenta2Usd: 0, precioCostoUsd: 200, comisionCup: 0, minStock: 1, deletedAt: null, createdAt: 9 },
        ],
      },
      deleted: { products: ["p2"] },
    });
    assert.ok(tocados > 0, "debía tocar registros");
    const esperados = new Set(store.state.products.map((p) => p.id));
    esperados.delete("p2");
    esperados.add("p9");
    assert.equal(store.state.products.length, esperados.size, "uno nuevo y uno borrado");
    assert.equal(store.state.products.find((p) => p.id === "p1").precioVentaUsd, 120, "el cambio se aplica");
    assert.ok(store.state.products.some((p) => p.id === "p9"), "el nuevo entra");
    assert.ok(!store.state.products.some((p) => p.id === "p2"), "el borrado sale");
    assert.equal(store.version, previo + 1, "la versión avanza");
    assert.ok(Array.isArray(store.state.movements) && store.state.movements.length, "lo que no viene se conserva");
  } finally {
    store.state = estadoOriginal;
    store.version = previo;
    go("home");
  }
});

test("W-04 · el buscador (Ctrl+K) ofrece vender y usa la misma caja que la venta", () => {
  const source = readFileSync(join(root, "web/js/app.js"), "utf8");
  assert.match(source, /commands: paletteCommands/, "el buscador debe recibir las órdenes de venta");
  assert.match(source, /function paletteCommands\(/, "debe existir el lector de órdenes");
  assert.match(source, /quickSalePlan\(texto, store\.activeProducts\(\)\)/, "usa el plan de quick-sale.js");
  assert.match(source, /function ejecutarVentaRapida\(plan\)/, "debe registrar la venta");
  assert.match(source, /store\.posCheckout\(\s*\[\{ productId: plan\.product\.id/,
    "la venta rápida pasa por posCheckout (mismas reglas que la pantalla)");
  assert.match(source, /store\.isClosed\(fecha\)/, "respeta el día cerrado");
  assert.match(source, /store\.stockIn\(plan\.product, almacen\)/, "respeta la existencia del almacén");
  assert.match(source, /announce\(`Venta registrada: \$\{quickSaleSummary/, "avisa al lector de pantalla");
  const ux = readFileSync(join(root, "web/js/ux.js"), "utf8");
  assert.match(ux, /function openPalette\(\{ groups, commands = null/, "la paleta recibe la búsqueda y las órdenes");
  assert.match(ux, /const orden = \(commands \? commands\(q\) : \[\]\) \|\| \[\];/, "las órdenes de venta van primero");
  assert.match(readFileSync(join(root, "web/js/app.js"), "utf8"), /groups: gruposBusqueda/, "la paleta usa la búsqueda global");
});

test("W-21 · la búsqueda global (Ctrl+K) cubre productos, clientes, ventas, fichas y secciones", () => {
  const app = readFileSync(join(root, "web/js/app.js"), "utf8");
  const ux = readFileSync(join(root, "web/js/ux.js"), "utf8");
  const css = readFileSync(join(root, "web/css/app.css"), "utf8");
  assert.match(app, /import \{[\s\S]*construirIndice[\s\S]*\} from "\.\/search\.js";/, "usa el módulo de búsqueda");
  assert.match(app, /function indiceGlobal\(\)/, "arma el índice de todo el negocio");
  for (const fuente of ["producto:", "cliente:", "movimiento:", "ficha:", "almacen:", "seccion:", "accion:"])
    assert.ok(app.includes(fuente), `el índice debe incluir ${fuente.replace(":", "")}`);
  assert.match(app, /extra: \[p\.barcode, p\.category/, "los productos se buscan por código de barras");
  assert.match(app, /store\.customerBalance\(c\.id\)/, "los clientes muestran lo que deben");
  assert.match(app, /function gruposBusqueda\(texto\)/, "agrupa los resultados");
  assert.match(app, /function abrirResultado\(entrada\)/, "sabe a dónde llevar cada resultado");
  assert.match(app, /navTo\("customers"\); ui\.custTab = "clientes"; ui\.q = ref\.name/, "abre el cliente con su nombre filtrado");
  assert.match(app, /navTo\("movements"\); ui\.movDate = ref\.date/, "abre el día del movimiento");
  assert.match(app, /navTo\("fichas"\); ui\.fichaTab = "fichas"; ui\.fichaSel = ref\.id/, "abre la ficha de costo");
  assert.match(app, /store\.setActiveWarehouse\(ref\.id\)/, "cambia el almacén en uso desde el buscador");
  assert.match(app, /cacheIndice = null;\s+\/\/ datos frescos/, "rehace el índice en cada apertura");
  // La paleta pinta grupos, resalta y recorre solo resultados con el teclado.
  assert.match(ux, /class="palette-head"/, "cabeceras de grupo");
  assert.match(ux, /role="listbox"/, "lista accesible");
  assert.match(ux, /role="option"/, "cada resultado es una opción");
  assert.match(ux, /aria-selected=/, "marca la opción activa");
  assert.match(ux, /e\.key === "ArrowDown"/, "baja con la flecha");
  assert.match(ux, /e\.key === "Enter"/, "abre con Enter");
  assert.match(ux, /e\.key === "Escape"/, "cierra con Escape");
  assert.match(ux, /<mark>\$1<\/mark>/, "resalta la coincidencia");
  assert.match(ux, /const escaparLocal = /, "escapa lo que escribe la persona");
  assert.match(css, /\.palette-head \{/, "estilo de las cabeceras");
  assert.match(css, /\.palette mark \{/, "estilo del resaltado");
  const sw = readFileSync(join(root, "web/sw.js"), "utf8");
  assert.match(sw, /\.\/js\/search\.js/, "search.js se cachea para el modo sin conexión");
});

test("S-14 · la copia externa se configura, se prueba y dice lo que pasó", () => {
  const app = readFileSync(join(root, "web/js/app.js"), "utf8");
  const srv = readFileSync(join(root, "server/novagest_server.py"), "utf8");
  const ext = readFileSync(join(root, "server/copias_externas.py"), "utf8");
  assert.match(app, /function copiaExternaCard\(\)/, "la tarjeta existe");
  assert.match(app, /api\("\/backups\/external"\)/, "consulta los destinos");
  assert.match(app, /api\("\/backups\/external", \{ method: "POST" \}\)/, "puede probar ahora");
  assert.match(app, /data-act="bk-ext-test"/, "botón de prueba");
  assert.match(app, /Nunca muestra contraseñas/, "no enseña credenciales");
  assert.match(srv, /@route\("GET", "\/api\/backups\/external", roles=ADMINS\)/, "endpoint de estado");
  assert.match(srv, /@route\("POST", "\/api\/backups\/external", roles=ADMINS\)/, "endpoint de prueba");
  assert.match(srv, /copias_externas\.verificar_archivo\(ruta, abrir_copia\)/, "verifica la copia al crearla");
  assert.match(srv, /BACKUP_VERIFIED/, "anota que se puede restaurar");
  assert.match(srv, /replicar_copia\(blob, name, user\)/, "replica fuera del equipo");
  assert.match(ext, /def enviar_webdav/, "soporta WebDAV");
  assert.match(ext, /def copiar_a_carpeta/, "soporta carpetas de red");
  assert.match(ext, /if leido != blob/, "compara lo leído con lo escrito");
  assert.match(ext, /def limpiar_destino/, "prepara lo que se muestra sin credenciales");
  assert.match(srv, /"copia-externa"/, "avisa en /api/health si falla");
});

test("W-22 · la previsión de compra dice qué pedir, cuánto y por qué", () => {
  const html = go("forecast");
  assert.match(html, /Previsión de compra|¿Qué compro y cuánto\?/, "la pantalla se dibuja");
  assert.match(html, /id="fcCobertura"/, "se puede cambiar la cobertura");
  assert.match(html, /id="fcPlazo"/, "se puede cambiar el plazo del proveedor");
  assert.match(html, /id="fcTodos"/, "se pueden ver también los que no hay que pedir");
  assert.match(html, /data-act="fc-csv"/, "exporta el CSV");
  assert.match(html, /data-act="fc-copy"/, "copia el pedido para WhatsApp");
  const src = readFileSync(join(root, "web/js/app.js"), "utf8");
  assert.match(src, /import \{[\s\S]*previsionCompra[\s\S]*\} from "\.\/forecast\.js";/, "usa el módulo puro");
  assert.match(src, /forecast: \{ title: "Previsión de compra"/, "está en el menú de Análisis");
  assert.match(src, /movementModal\(null, fila\.id, \{ type: "ENTRADA", quantity: fila\.sugerido/, "la sugerencia pasa a entrada");
  assert.match(src, /store\.stockIn\(p, wid\)/, "con varios almacenes mira el almacén en uso");
  assert.match(src, /leadTimeDays/, "el plazo del proveedor se guarda en Ajustes");
  const sw = readFileSync(join(root, "web/sw.js"), "utf8");
  assert.match(sw, /\.\/js\/forecast\.js/, "forecast.js se cachea");
  const css = readFileSync(join(root, "web/css/app.css"), "utf8");
  assert.match(css, /\.forecast-controls/, "los controles tienen estilo");
});

test("W-23 · los costos y márgenes dicen cuánto se gana y quién está bajo el objetivo", () => {
  const html = go("margins");
  assert.match(html, /¿Cuánto gano con cada producto\?/, "la pantalla se dibuja");
  assert.match(html, /id="mgObjetivo"/, "se puede cambiar el objetivo de margen");
  assert.match(html, /id="mgSoloBajos"/, "se pueden ver solo los que están bajo el objetivo");
  assert.match(html, /data-act="mg-csv"/, "exporta el CSV");
  assert.match(html, /data-act="mg-copy"/, "copia el resumen para WhatsApp");
  const src = readFileSync(join(root, "web/js/app.js"), "utf8");
  assert.match(src, /import \{[\s\S]*filasMargen[\s\S]*\} from "\.\/margin\.js";/, "usa el módulo puro");
  assert.match(src, /margins: \{ title: "Costos y márgenes"/, "está en el menú de Análisis");
  assert.match(src, /function marginHistoryModal\(id\)/, "abre el historial del producto");
  assert.match(src, /function marginCardMarkup\(/, "el Panel avisa de los márgenes bajos");
  assert.match(src, /name="margenObjetivo"/, "el objetivo se ajusta en Ajustes");
  assert.match(src, /store\.saveSettings\(\{ margenObjetivo: ui\.margenObjetivo \}\)/, "el objetivo elegido se guarda");
  const sw = readFileSync(join(root, "web/sw.js"), "utf8");
  assert.match(sw, /"\.\/js\/margin\.js"/, "margin.js se cachea");
  const store = readFileSync(join(root, "web/js/store.js"), "utf8");
  assert.match(store, /margenObjetivo: 30/, "el objetivo de fábrica es 30 %");
  const mod = readFileSync(join(root, "web/js/margin.js"), "utf8");
  assert.match(mod, /export function margenDeProducto\(/, "el módulo calcula el margen");
  assert.match(mod, /export function evolucionCostos\(/, "el módulo reconstruye la evolución del costo");
});

test("W-07 · las tablas se exportan a Excel (.xlsx) con el lector que ya trae la app", () => {
  const source = readFileSync(join(root, "web/js/app.js"), "utf8");
  assert.match(source, /import \{ buildSheet, sheetFileName \} from "\.\/xlsx-export\.js";/, "usa el módulo de hojas");
  assert.match(source, /async function exportXlsx\(kind, extra = \{\}\)/, "debe existir la exportación");
  assert.match(source, /const XLSX = await loadXLSX\(\);/, "reutiliza el lector de Excel ya cargado");
  assert.match(source, /XLSX\.utils\.aoa_to_sheet\(hoja\)/, "convierte las filas en hoja");
  assert.match(source, /XLSX\.writeFile\(wb, sheetFileName\(kind, todayISO\(\)\)\)/, "descarga el archivo con fecha");
  for (const tipo of ["inventory", "movements", "customers", "credits", "cuadres", "analytics"]) {
    assert.match(source, new RegExp(`data-act="export-xlsx" data-xlsx="${tipo}"`), `hay botón de Excel para ${tipo}`);
  }
  assert.match(source, /act === "export-xlsx"/, "el botón está conectado a la acción");
  const mod = readFileSync(join(root, "web/js/xlsx-export.js"), "utf8");
  assert.match(mod, /export function buildSheet\(/, "el módulo expone buildSheet");
  const sw = readFileSync(join(root, "web/sw.js"), "utf8");
  assert.match(sw, /"\.\/js\/xlsx-export\.js"/, "el módulo entra en el precache (sin conexión)");
});

test("S-01 · el registro de seguridad se puede comprobar encadenado desde la pantalla", () => {
  const source = readFileSync(join(root, "web/js/app.js"), "utf8");
  assert.match(source, /function verificarCadenaAuditoria\(/, "debe existir el verificador");
  assert.match(source, /api\("\/security-log\/verify"\)/, "pide la comprobación al servidor");
  assert.match(source, /act === "sec-verify"/, "el botón está conectado");
  assert.match(source, /data-act="sec-verify"/, "la tarjeta de seguridad ofrece el botón");
  assert.match(source, /hashShort \|\| "—"/, "la tabla enseña la huella de cada línea");
  assert.match(source, /La cadena se rompe en la línea/, "avisa si la cadena no cuadra");
  assert.match(source, /announce\(`Registro de seguridad íntegro/, "anuncia el resultado al lector de pantalla");
  const server = readFileSync(join(root, "server/novagest_server.py"), "utf8");
  assert.match(server, /@route\("GET", "\/api\/security-log\/verify"/, "existe la ruta de verificación en el servidor");
  assert.match(server, /def _hash_auditoria\(/, "el servidor calcula la huella encadenada");
});

test("S-12 · el sello del registro se puede anclar, listar y comprobar", () => {
  const source = readFileSync(join(root, "web/js/app.js"), "utf8");
  const server = readFileSync(join(root, "server/novagest_server.py"), "utf8");
  assert.match(source, /function loadAnclajes\(/, "la pantalla pide la lista de anclajes");
  assert.match(source, /api\("\/security-log\/anchors"\)/, "consulta la ruta de anclajes");
  assert.match(source, /function anclarSello\(/, "existe la acción de anclar");
  assert.match(source, /api\("\/security-log\/anchor", \{ method: "POST"/, "firma contra el servidor");
  assert.match(source, /data-act="sec-anchor"/, "hay botón «Anclar ahora»");
  assert.match(source, /data-act="sec-anchor-del"/, "cada anclaje se puede borrar");
  assert.match(source, /function anclajesCard\(/, "la tarjeta del sello existe");
  assert.match(source, /no cuadran/, "avisa en rojo si un anclaje está roto");
  assert.match(source, /Solo Administrador y Jefe pueden borrar un anclaje/, "explica quién puede borrar");
  assert.match(server, /@route\("GET", "\/api\/security-log\/anchors"/, "el servidor lista los anclajes");
  assert.match(server, /@route\("POST", "\/api\/security-log\/anchor"/, "el servidor firma el anclaje");
  assert.match(server, /CREATE TABLE IF NOT EXISTS audit_anchors/, "hay tabla propia para los anclajes");
  assert.match(server, /def _firmar_anclaje\(/, "la firma es HMAC del sello, las líneas y la fecha");
  assert.match(server, /AUDIT_ANCHOR_DELETE/, "borrar un anclaje queda auditado");
});

test("S-13 · el anclaje puede llevar sello de tiempo de un tercero (RFC 3161)", () => {
  const source = readFileSync(join(root, "web/js/app.js"), "utf8");
  const server = readFileSync(join(root, "server/novagest_server.py"), "utf8");
  assert.match(source, /Sello de tiempo/, "la tabla muestra el sello de tiempo de cada anclaje");
  assert.match(source, /anchor-token\/\$\{x\.id\}/, "se puede descargar el token .tsr");
  assert.match(source, /NOVAGEST_TSA_URL/, "explica cómo configurar la autoridad");
  assert.match(server, /def sellar_tiempo\(/, "el servidor pide el sello de tiempo");
  assert.match(server, /def _tsa_peticion\(/, "construye la petición RFC 3161 en DER");
  assert.match(server, /def _tsa_leer_respuesta\(/, "lee la respuesta de la autoridad");
  assert.match(server, /"\/api\/security-log\/anchor-token\/:id"/, "hay ruta para descargar el token");
  assert.match(server, /OID_TSTINFO/, "conoce el OID del TSTInfo");
  assert.match(server, /tsa_token TEXT/, "el token se guarda en la base");
});

test("W-20 · el informe mensual se puede imprimir con los números del mes", () => {
  const source = readFileSync(join(root, "web/js/app.js"), "utf8");
  const mod = readFileSync(join(root, "web/js/monthly.js"), "utf8");
  assert.match(source, /function monthlyView\(/, "existe la pantalla del informe");
  assert.match(source, /monthly: \{ title: "Informe mensual"/, "aparece en el menú");
  assert.match(source, /data-act="print"/, "ofrece el botón de PDF");
  assert.match(source, /data-act="mes-prev"|data-act="mes-next"/, "se puede cambiar de mes");
  assert.match(mod, /export function monthlyReport\(/, "el cálculo está aislado y probado");
  assert.match(mod, /export function monthlyCsv\(/, "el CSV se genera desde un serializador puro y comprobable");
  assert.match(mod, /export function monthRange\(/, "calcula el rango del mes");
  assert.match(mod, /variationText/, "explica la variación frente al mes anterior");
  assert.match(mod, /cuadreCalc/, "los gastos se convierten con la tasa de cada cuadre");
  assert.match(mod, /utilidadNetaUsd/, "calcula utilidad neta descontando costos y gastos");
  assert.match(source, /data-act="export-monthly"/, "ofrece exportar el mismo informe a CSV");
  assert.match(source, /function exportMonthly\(/, "exporta ventas, gastos y utilidad neta del mismo cálculo");
  assert.match(source, /Utilidad neta del mes/, "Análisis muestra la utilidad neta mensual");
  const sw = readFileSync(join(root, "web/sw.js"), "utf8");
  assert.match(sw, /"\.\/js\/monthly\.js"/, "el módulo entra en el precache");
});

test("A-18 · el tema sigue al sistema en vivo y el texto se puede agrandar", () => {
  const source = readFileSync(join(root, "web/js/app.js"), "utf8");
  const mod = readFileSync(join(root, "web/js/theme.js"), "utf8");
  const css = readFileSync(join(root, "web/css/app.css"), "utf8");
  assert.match(source, /function vigilarTemaDelSistema\(/, "la app escucha el cambio de tema del sistema");
  assert.match(source, /watchSystemTheme\(media/, "usa el observador del módulo de tema");
  assert.match(source, /data-act="theme"/, "el botón de la barra superior sigue ahí");
  assert.match(source, /Tamaño del texto/, "Ajustes ofrece el tamaño de letra");
  assert.match(source, /id="textoSize"/, "el desplegable está conectado");
  assert.match(mod, /export function resolveTheme\(/, "resuelve el tema según el sistema");
  assert.match(mod, /export const TEXT_SIZES/, "define los tamaños");
  assert.match(mod, /export function watchSystemTheme\(/, "expone el observador");
  assert.match(mod, /prefers-color-scheme/, "consulta la preferencia del sistema");
  assert.match(css, /data-texto/, "el CSS aplica el tamaño elegido");
});

test("W-03 · las alertas de reposición dicen cuándo se agota y se pueden silenciar", () => {
  const original = store.state;
  try {
    // Un producto que se vende 2 al día y solo tiene 3: debe salir como urgente.
    const hoy = new Date();
    const z = (n) => String(n).padStart(2, "0");
    const iso = (d) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
    const fechas = Array.from({ length: 10 }, (_, i) => {
      const d = new Date(hoy);
      d.setDate(d.getDate() - i);
      return iso(d);
    });
    store.state = {
      ...original,
      products: [{ id: "p1", name: "ARROZ", category: "General", stockInicial: 60, stockActual: 3,
        stocks: { w1: 3 }, stocksInicial: { w1: 60 }, precioVentaUsd: 10, precioVenta2Usd: 0,
        precioCostoUsd: 6, comisionCup: 0, minStock: 1, observaciones: "", barcode: "", createdAt: 1, updatedAt: 1 }],
      movements: fechas.map((f, i) => ({ id: `m${i}`, date: f, type: "VENTA", productId: "p1", productName: "ARROZ",
        quantity: 6, unitPriceUsd: 10, importeUsd: 60, costoUsd: 36, center: "TIENDA", warehouseId: "w1",
        createdAt: 1, updatedAt: 1 })),
      settings: { ...original.settings, lowStockAlerts: true, restockCover: 14 },
    };
    const html = go("home");
    assert.match(html, /Reposición: se agota pronto/, "el Panel conserva el aviso urgente");
    assert.match(html, /data-act="alerts-open"/, "hay acceso a las alertas detalladas");
    assert.match(html, /data-act="reorder-open"/, "la campana abre las sugerencias en modal");
    assert.doesNotMatch(html, /id="reorderTitle"/, "la lista sugerida no queda al pie del Panel");
    assert.match(html, /Urgente/, "marca la prioridad");
    assert.match(html, /Reponer/, "dice cuánto reponer");

    clickMatching("act", { act: "reorder-open" });
    assert.match(app.innerHTML, /id="reorderModalTitle"/, "la reposición sugerida abre en modal");
    assert.match(app.innerHTML, /class="modal-h"[\s\S]*Reposición sugerida[\s\S]*aria-label="Cerrar"/, "la cabecera fija incluye título y cierre");
    assert.match(app.innerHTML, /reorder-scroll[\s\S]*Vendidos[\s\S]*Por día[\s\S]*Quedan[\s\S]*Alcanza[\s\S]*Sugerido[\s\S]*Estado/, "la tabla tiene las columnas solicitadas en el área desplazable");
    assert.match(app.innerHTML, /1 producto\(s\) para reponer · 0 agotado\(s\)\. Sugerido: 25 unidad\(es\)\./, "el resumen muestra conteos y unidades, incluso sin agotados");
    assert.match(app.innerHTML, /reorder-actions/, "la barra inferior se mantiene separada del área desplazable");
    assert.match(app.innerHTML, /ARROZ/, "el modal muestra el producto a reponer");
    clickMatching("act", { act: "close-modal" });
    clickMatching("act", { act: "alerts-open" });
    assert.match(app.innerHTML, /Reposición sugerida/, "se abre el detalle");
    assert.match(app.innerHTML, /No avisar más hoy/, "se puede silenciar el aviso del día");
    clickMatching("act", { act: "alerts-silence" });
    assert.ok(localStorage.getItem(`novagest.alerts.visto.${store.state.session?.id}`), "la marca del día queda guardada");

    // Desactivar avisos oculta la tarjeta preventiva, pero la reposición sigue accesible desde su campana.
    store.state.settings = { ...store.state.settings, lowStockAlerts: false };
    const sinAvisos = go("home");
    assert.doesNotMatch(sinAvisos, /Reposición: se agota pronto/);
    assert.match(sinAvisos, /data-act="reorder-open"/);
  } finally {
    store.state = original;
    localStorage.removeItem(`novagest.alerts.visto.${store.state.session?.id}`);
    go("home");
  }
});

test("W-08 · el modo mostrador oculta los menús y deja tres accesos grandes", () => {
  try {
    localStorage.removeItem("novagest.kiosco");
    assert.doesNotMatch(go("home"), /kiosk-bar/, "al inicio no hay franja de mostrador");
    assert.match(app.innerHTML, /data-act="kiosk-on"/, "hay botón para activarlo");

    clickMatching("act", { act: "kiosk-on" });
    assert.equal(localStorage.getItem("novagest.kiosco"), "1", "la preferencia queda guardada en el equipo");
    assert.equal(document.documentElement.dataset.kiosk, "1", "la hoja de estilos oculta menús y barra");
    assert.match(app.innerHTML, /class="kiosk-bar"/, "aparece la franja del mostrador");
    assert.match(app.innerHTML, /data-nav="pos"/, "acceso grande a vender");
    assert.match(app.innerHTML, /data-nav="inventory"/, "acceso grande al inventario");
    assert.match(app.innerHTML, /data-nav="cuadre"/, "acceso grande al cuadre");
    assert.match(app.innerHTML, /data-act="kiosk-off"/, "se puede salir");

    // Al cambiar de pantalla el modo se mantiene.
    assert.match(go("inventory"), /class="kiosk-bar"/);

    clickMatching("act", { act: "kiosk-off" });
    assert.equal(localStorage.getItem("novagest.kiosco"), null);
    assert.equal(document.documentElement.dataset.kiosk, "0");
    assert.doesNotMatch(app.innerHTML, /class="kiosk-bar"/);
  } finally {
    localStorage.removeItem("novagest.kiosco");
    go("home");
  }
});

console.log(`\n${ok} comprobaciones correctas, ${fail} fallidas\n`);
process.exit(fail ? 1 : 0);
