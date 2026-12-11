import { csvCell } from "./csv-safe.js";
/**
 * NEBULA QUANTUM COCKPIT · Módulo Económico, Contable y Financiero de NovaGest
 *
 * Estándar Dual:
 *   - Nacional de Cuba: NCIF (MFP), Ley 113 ONAT (MIPYME, TCP, CNA, Estatal),
 *     5 Elementos del Gasto y Bancarización BCC.
 *   - Internacional: NIIF / IFRS (NIC 1, NIC 2, NIC 7 Flujo de Efectivo, NIIF 15).
 *
 * Seguridad y cumplimiento:
 *   - RBAC granular: lectura/auditoría (`REPORTS_FINANCIAL`) vs. escritura (`FINANCE_EDIT`).
 *   - Cero dependencia de libros Excel externos: captura por Smart Cards, Comando Expresivo,
 *     Sincronización Automática POS/Caja -> Contabilidad y Partida Doble Multilínea.
 *   - Sello Criptográfico de Curva Elíptica ECDSA P-256 en Dossieres y Códigos QR de Pago.
 *   - CSP estricta sin atributos inline `style=""` y escapado sistemático `esc()`.
 */
import { api } from "./api.js";
import { cashScenario, budgetVariance } from "./fpa.js";
import { can, todayISO } from "./calc.js";
import qrcode from "../vendor/qrcode.mjs";
import { parseTransfermovilFile, transfermovilErrorMessage } from "./transfermovil.js";

export const esc = (t) =>
  String(t ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function setHtml(el, html) {
  // `html` ya viene compuesto por las plantillas con `esc()` aplicado a los datos
  // dinámicos; escapar aquí otra vez mostraría las etiquetas como texto.
  if (el) el.innerHTML = String(html ?? "");
}

const COLUMNA_TIPO_COSTO = {
  titulo: "Tipo costo",
  render: (f) => esc(f.tipo_costo || "—"),
};

function leerPaletaGlobal() {
  const permitidas = ["nebula", "quantum", "aurora", "obsidian", "crystal"];
  const raiz = document.documentElement?.dataset?.palette;
  if (permitidas.includes(raiz)) return raiz;
  try {
    const guardada = localStorage.getItem("novagest.paleta");
    if (permitidas.includes(guardada)) return guardada;
  } catch { /* el almacenamiento puede estar bloqueado */ }
  return "nebula";
}

const TABS = [
  ["cockpit", "🚀 Cockpit Ejecutivo"],
  ["captura", "⚡ Captura Inteligente"],
  ["estados", "📊 Estados NCIF / NIIF"],
  ["impuestos", "🏛️ Tributos & Bancarización"],
  ["ratios", "📈 Ratios & Equilibrio"],
  ["planificacion", "🎯 Presupuestos & Caja 13s"],
  ["diario", "📒 Libro Diario"],
  ["catalogo", "🗂️ Cuentas & Cobro QR ECC"],
  ["transfermovil", "🏦 Cuentas Transfermóvil"],
];

const fmtMoney = (v, cur = "USD") => {
  if (v === null || v === undefined || v === "") return "Sin base";
  const n = Number(v) || 0;
  const txt = n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return cur === "CUP" ? `${txt} CUP` : `$${txt}`;
};

const fmtPct = (v) => (v == null || !Number.isFinite(Number(v)) ? "—" : `${Number(v).toFixed(1)} %`);

function inicioAnioISO() {
  return `${todayISO().slice(0, 4)}-01-01`;
}

function inicioMesISO() {
  return `${todayISO().slice(0, 7)}-01`;
}

function descargarLocal(nombre, texto, tipo = "application/json") {
  const url = URL.createObjectURL(new Blob([texto], { type: `${tipo};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const st = {
  root: null,
  tab: "cockpit",
  subEstado: "balance",
  modoCaptura: "smart",
  palette: "nebula",
  boardroom: false,
  desde: inicioAnioISO(),
  hasta: todayISO(),
  centro: "",
  toast: null,
  cargando: false,
  userRole: "",
  canEdit: false,
  // Datos del servidor
  dossier: null,
  cuentas: [],
  centros: [],
  plantillas: [],
  asientos: [],
  ratios: [],
  pe: null,
  fondo: null,
  presupuestos: [],
  recurrentes: [],
  pronostico: null,
  antiguedad: null,
  balanza: null,
  mayorCuentaId: "",
  mayor: null,
  metricas: [],
  indicadores: [],
  qr: null,
  qrPago: null,
  bankRefs: { own_accounts: [], beneficiaries: [] },
  revealedBankRefs: {},
  bankRevealGeneration: 0,
  bankEdit: null,
  invoiceReference: "",
  invoiceCopyFallback: null,
  transferPreview: null,
  // Estado interactivo del usuario
  smartSelected: "venta_contado",
  smartPreview: null,
  cmdText: "",
  cmdPreview: null,
  sim: { volPct: 0, precioPct: 0, costoPct: 0, tasaCup: 320 },
  lineasManuales: [
    { cuenta_id: "", centro_id: "", debe: "", haber: "" },
    { cuenta_id: "", centro_id: "", debe: "", haber: "" },
  ],
};

let _resizeObs = null;

function mostrarReadout(selector, titulo, valor, extra = "") {
  const el = st.root?.querySelector(selector);
  if (!el) return;
  setHtml(
    el,
    `<span><b>${esc(titulo)}</b> ${extra ? `· ${esc(extra)}` : ""}</span><span class="fin-mono"><b>${esc(valor)}</b></span>`,
  );
}

function coloresPaleta(host) {
  const cs = getComputedStyle(host || st.root || document.documentElement);
  const pick = (v, fb) => (cs.getPropertyValue(v) || "").trim() || fb;
  return {
    text: pick("--fq-text", "#f1f5ff"),
    muted: pick("--fq-muted", "#98a8d4"),
    cyan: pick("--fq-cyan", "#00f0ff"),
    violet: pick("--fq-violet", "#8b5cf6"),
    emerald: pick("--fq-emerald", "#00ffa3"),
    amber: pick("--fq-amber", "#fbbf24"),
    rose: pick("--fq-rose", "#ff2e93"),
    grid: pick("--fq-grid-line", "rgba(148,163,212,0.16)"),
  };
}

function prepararCanvas(canvas, fallbackW = 520, fallbackH = 250) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(140, Math.round(rect.width || fallbackW));
  const h = Math.max(34, Math.round(rect.height || fallbackH));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function repintarTodosLosGraficos() {
  if (!st.root) return;
  st.root.querySelectorAll("canvas").forEach((cv) => {
    if (typeof cv._finPaint === "function") cv._finPaint();
  });
}

/* ======================================================================
   MOTOR GRÁFICO FUTURISTA (WATERFALL · SANKEY · RADIAL GAUGES · SPARKLINES)
   ====================================================================== */

function pintarSparkline(canvas, valores, colorKey = "cyan") {
  canvas._finPaint = () => {
    const prep = prepararCanvas(canvas, 210, 36);
    if (!prep) return;
    const { ctx, w, h } = prep;
    const pal = coloresPaleta(st.root?.querySelector(".fin-cockpit"));
    const stroke = pal[colorKey] || pal.cyan;
    const serie = valores.length >= 2 ? valores : [0, ...(valores.length ? valores : [0])];
    const min = Math.min(...serie);
    const max = Math.max(...serie);
    const span = max - min || 1;
    const pts = serie.map((v, i) => ({
      x: 4 + (i / (serie.length - 1)) * (w - 8),
      y: h - 5 - ((v - min) / span) * (h - 10),
    }));

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, stroke + "55");
    grad.addColorStop(1, stroke + "00");
    ctx.beginPath();
    ctx.moveTo(pts[0].x, h);
    pts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(pts[pts.length - 1].x, h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();

    const last = pts[pts.length - 1];
    ctx.beginPath();
    ctx.arc(last.x, last.y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = stroke;
    ctx.fill();
  };
  canvas._finPaint();
}

function pintarWaterfall(canvas, er, imp) {
  canvas._finPaint = () => {
    const prep = prepararCanvas(canvas, 580, 265);
    if (!prep) return;
    const { ctx, w, h } = prep;
    const pal = coloresPaleta(st.root?.querySelector(".fin-cockpit"));
    const ing = Number(er?.ingresos) || 0;
    const cos = Number(er?.costos) || 0;
    const gasOp = Number(er?.gastos_operativos_caja) || 0;
    const ebitda = Number(er?.ebitda) || 0;
    const depFin = (Number(er?.depreciacion_amortizacion) || 0) + (Number(er?.gastos_financieros) || 0);
    const tributosConocidos = imp?.impuesto_utilidades_estimado != null && er?.utilidad_despues_impuestos != null;
    const trib = tributosConocidos ? Number(imp.impuesto_utilidades_estimado) : null;
    const libre = tributosConocidos ? Number(er.utilidad_despues_impuestos) : null;

    const pasos = [
      { label: "Ingresos", ini: 0, fin: ing, val: ing, color: pal.cyan, total: true },
      { label: "− Costos", ini: ing, fin: ing - cos, val: -cos, color: pal.amber, total: false },
      { label: "− Gastos", ini: ing - cos, fin: ebitda, val: -gasOp, color: pal.violet, total: false },
      { label: "EBITDA", ini: 0, fin: ebitda, val: ebitda, color: pal.emerald, total: true },
      { label: "− Dep/Fin", ini: ebitda, fin: ebitda - depFin, val: -depFin, color: pal.amber, total: false },
      ...(tributosConocidos ? [
        { label: "− Tributos", ini: ebitda - depFin, fin: libre, val: -trib, color: pal.rose, total: false },
        { label: "Neta Libre", ini: 0, fin: libre, val: libre, color: libre >= 0 ? pal.emerald : pal.rose, total: true },
      ] : []),
    ];

    const allVals = pasos.flatMap((p) => [p.ini, p.fin, 0]);
    const minV = Math.min(...allVals);
    const maxV = Math.max(...allVals, 1);
    const span = maxV - minV || 1;
    const padL = 52, padR = 16, padT = 22, padB = 38;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const yOf = (v) => padT + (1 - (v - minV) / span) * plotH;

    // Líneas guía
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.font = "11px Inter, sans-serif";
    ctx.fillStyle = pal.muted;
    for (let i = 0; i <= 4; i++) {
      const val = minV + (span * i) / 4;
      const y = yOf(val);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      const short = Math.abs(val) >= 1000 ? `${(val / 1000).toFixed(1)}k` : val.toFixed(0);
      ctx.fillText(short, 6, y + 4);
    }

    const colW = plotW / pasos.length;
    const barW = Math.min(46, colW * 0.62);
    const hitBoxes = [];

    pasos.forEach((p, idx) => {
      const x = padL + idx * colW + (colW - barW) / 2;
      const yTop = Math.min(yOf(p.ini), yOf(p.fin));
      const yBot = Math.max(yOf(p.ini), yOf(p.fin));
      const barH = Math.max(4, yBot - yTop);

      ctx.fillStyle = p.color;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, yTop, barW, barH, 6);
      else ctx.rect(x, yTop, barW, barH);
      ctx.fill();

      ctx.fillStyle = pal.muted;
      ctx.textAlign = "center";
      ctx.font = "600 10.5px Inter, sans-serif";
      ctx.fillText(p.label, x + barW / 2, h - 14);
      hitBoxes.push({ x, y: yTop, w: barW, h: barH, label: p.label, val: p.val });
    });
    ctx.textAlign = "left";
    canvas._hitBoxes = hitBoxes;
  };
  canvas._finPaint();
  canvas.onmousemove = (ev) => {
    const r = canvas.getBoundingClientRect();
    const mx = ev.clientX - r.left;
    const my = ev.clientY - r.top;
    const hit = (canvas._hitBoxes || []).find((b) => mx >= b.x && mx <= b.x + b.w && my >= b.y - 8 && my <= b.y + b.h + 8);
    if (hit) mostrarReadout("#finWaterfallReadout", hit.label, fmtMoney(hit.val), "Cascada de Resultados NIIF / NCIF");
  };
}

function pintarSankey(canvas, sankey) {
  canvas._finPaint = () => {
    const prep = prepararCanvas(canvas, 580, 265);
    if (!prep) return;
    const { ctx, w, h } = prep;
    const pal = coloresPaleta(st.root?.querySelector(".fin-cockpit"));
    const total = Math.max(Number(sankey?.ingresos) || 0, 0);
    const flujos = (sankey?.flujos || []).filter((f) => Number(f.monto) > 0);

    if (total <= 0 || !flujos.length) {
      ctx.fillStyle = pal.muted;
      ctx.font = "600 13px Inter, sans-serif";
      ctx.fillText("Registre o sincronice ingresos para visualizar el flujo Sankey en vivo.", 24, h / 2);
      return;
    }

    const sumaDest = flujos.reduce((a, f) => a + Number(f.monto), 0) || 1;
    const leftX = 24, leftW = 18, rightX = w - 190, rightW = 16;
    const topPad = 24, availH = h - 48;
    const tonos = { amber: pal.amber, violet: pal.violet, cyan: pal.cyan, rose: pal.rose, emerald: pal.emerald };

    // Nodo fuente (Ingresos)
    ctx.fillStyle = pal.cyan;
    ctx.fillRect(leftX, topPad, leftW, availH);
    ctx.fillStyle = pal.text;
    ctx.font = "700 12px Inter, sans-serif";
    ctx.fillText("INGRESOS", leftX, topPad - 7);
    ctx.font = "600 11px Inter, sans-serif";
    ctx.fillStyle = pal.muted;
    ctx.fillText(fmtMoney(total), leftX + leftW + 8, topPad + 14);

    let curLeftY = topPad;
    let curRightY = topPad;
    const gap = Math.min(10, 40 / Math.max(1, flujos.length));
    const usableRightH = availH - gap * (flujos.length - 1);
    const hitBands = [];

    flujos.forEach((f) => {
      const frac = Number(f.monto) / sumaDest;
      const bandL = Math.max(6, frac * availH);
      const bandR = Math.max(8, frac * usableRightH);
      const col = tonos[f.tono] || pal.cyan;

      ctx.beginPath();
      ctx.moveTo(leftX + leftW, curLeftY);
      const midX = (leftX + leftW + rightX) / 2;
      ctx.bezierCurveTo(midX, curLeftY, midX, curRightY, rightX, curRightY);
      ctx.lineTo(rightX, curRightY + bandR);
      ctx.bezierCurveTo(midX, curRightY + bandR, midX, curLeftY + bandL, leftX + leftW, curLeftY + bandL);
      ctx.closePath();
      ctx.fillStyle = col + "44";
      ctx.fill();

      ctx.fillStyle = col;
      ctx.fillRect(rightX, curRightY, rightW, bandR);

      ctx.fillStyle = pal.text;
      ctx.font = "600 11px Inter, sans-serif";
      ctx.fillText(f.destino.slice(0, 22), rightX + rightW + 8, curRightY + Math.min(12, bandR / 2 + 4));
      ctx.fillStyle = pal.muted;
      ctx.font = "10.5px Inter, sans-serif";
      ctx.fillText(`${fmtMoney(f.monto)} (${(frac * 100).toFixed(0)}%)`, rightX + rightW + 8, curRightY + Math.min(25, bandR / 2 + 16));

      hitBands.push({ y0: curRightY, y1: curRightY + Math.max(22, bandR), destino: f.destino, monto: f.monto, pct: (frac * 100).toFixed(1) });
      curLeftY += bandL;
      curRightY += bandR + gap;
    });
    canvas._hitBands = hitBands;
  };
  canvas._finPaint();
  canvas.onmousemove = (ev) => {
    const r = canvas.getBoundingClientRect();
    const my = ev.clientY - r.top;
    const hit = (canvas._hitBands || []).find((b) => my >= b.y0 && my <= b.y1);
    if (hit) mostrarReadout("#finSankeyReadout", hit.destino, fmtMoney(hit.monto), `${hit.pct} % de distribución`);
  };
}

function pintarGaugeNeon(canvas, pct0to100, textoValor, colorKey = "cyan") {
  canvas._finPaint = () => {
    const prep = prepararCanvas(canvas, 132, 112);
    if (!prep) return;
    const { ctx, w, h } = prep;
    const pal = coloresPaleta(st.root?.querySelector(".fin-cockpit"));
    const color = pal[colorKey] || pal.cyan;
    const cx = w / 2, cy = h * 0.64, rad = Math.min(w, h) * 0.42;
    const start = Math.PI * 0.8;
    const end = Math.PI * 2.2;
    const clamped = Math.max(0, Math.min(100, Number(pct0to100) || 0));
    const valAngle = start + ((end - start) * clamped) / 100;

    ctx.lineCap = "round";
    ctx.lineWidth = 9;
    ctx.strokeStyle = pal.grid;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, start, end);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, start, Math.max(start + 0.02, valAngle));
    ctx.stroke();

    ctx.fillStyle = pal.text;
    ctx.textAlign = "center";
    ctx.font = "800 15px Inter, sans-serif";
    ctx.fillText(String(textoValor || "—"), cx, cy + 4);
    ctx.textAlign = "left";
  };
  canvas._finPaint();
}

function pintarCurvaPronostico(canvas, periodos) {
  canvas._finPaint = () => {
    const prep = prepararCanvas(canvas, 560, 230);
    if (!prep) return;
    const { ctx, w, h } = prep;
    const pal = coloresPaleta(st.root?.querySelector(".fin-cockpit"));
    if (!periodos || !periodos.length) {
      ctx.fillStyle = pal.muted;
      ctx.font = "12px Inter, sans-serif";
      ctx.fillText("Sin períodos proyectados.", 20, h / 2);
      return;
    }
    const vals = periodos.map((p) => Number(p.saldo_proyectado) || 0);
    const min = Math.min(...vals, 0);
    const max = Math.max(...vals, 100);
    const span = max - min || 1;
    const padL = 54, padR = 18, padT = 20, padB = 34;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const pts = vals.map((v, i) => ({
      x: padL + (i / Math.max(1, vals.length - 1)) * pw,
      y: padT + (1 - (v - min) / span) * ph,
      v,
      sem: `S${i + 1}`,
    }));

    ctx.strokeStyle = pal.grid;
    ctx.beginPath();
    const y0 = padT + (1 - (0 - min) / span) * ph;
    ctx.moveTo(padL, y0);
    ctx.lineTo(w - padR, y0);
    ctx.stroke();

    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = pal.cyan;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    pts.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = p.v >= 0 ? pal.emerald : pal.rose;
      ctx.fill();
      ctx.fillStyle = pal.muted;
      ctx.font = "10px Inter, sans-serif";
      ctx.fillText(p.sem, p.x - 7, h - 10);
    });
  };
  canvas._finPaint();
}

/* ======================================================================
   CARGA DE DATOS DESDE EL SERVIDOR
   ====================================================================== */

function qsRango() {
  const p = new URLSearchParams();
  if (st.desde) p.set("desde", st.desde);
  if (st.hasta) p.set("hasta", st.hasta);
  if (st.centro) p.set("centro", st.centro);
  return p.toString();
}

async function recargarDatos() {
  st.bankRevealGeneration += 1;
  st.revealedBankRefs = {};
  st.invoiceCopyFallback = null;
  st.bankEdit = null;
  st.cargando = true;
  pintarVista();
  const q = qsRango();
  try {
    const [meRes, dossier, cuentasRes, centrosRes, plantRes, asientosRes, ratiosRes, peRes, fondoRes, presRes, recRes, pronRes, antRes, balRes, qrRes, metRes, indRes, bankRes] =
      await Promise.all([
        api("/me").catch(() => null),
        api(`/fin/estados-completos?${q}`),
        api("/fin/cuentas"),
        api("/fin/centros"),
        api("/fin/plantillas-operacion"),
        api(`/fin/asientos?${q}&limit=250`),
        api(`/fin/ratios?${q}`),
        api(`/fin/punto-equilibrio?${q}`),
        api(`/fin/fondo-inversion?${q}`),
        api("/fin/presupuestos"),
        api("/fin/recurrentes"),
        api("/fin/pronostico-caja?semanas=13"),
        api("/fin/cuentas-cobrar-antiguedad"),
        api(`/fin/balance-comprobacion?${q}`),
        api("/fin/qr"),
        api("/fin/metricas"),
        api("/fin/indicadores"),
        api("/fin/bank-references"),
      ]);
    const rol = meRes?.user?.role || st.userRole || "";
    st.userRole = rol;
    st.canEdit = Boolean(rol) && can(rol, "FINANCE_EDIT");
    st.dossier = dossier && !dossier.error ? dossier : null;
    st.cuentas = cuentasRes?.cuentas || [];
    st.centros = centrosRes?.centros || [];
    st.plantillas = plantRes?.plantillas || [];
    st.asientos = asientosRes?.asientos || [];
    st.ratios = ratiosRes?.ratios || [];
    st.pe = peRes && !peRes.error ? peRes : null;
    st.fondo = fondoRes && !fondoRes.error ? fondoRes : null;
    st.presupuestos = presRes?.presupuestos || [];
    st.recurrentes = recRes?.gastos || [];
    st.pronostico = pronRes && !pronRes.error ? pronRes : null;
    st.antiguedad = antRes && !antRes.error ? antRes : null;
    st.balanza = balRes && !balRes.error ? balRes : null;
    st.qr = qrRes?.config || qrRes || {};
    st.bankRefs = { own_accounts: bankRes?.own_accounts || [], beneficiaries: bankRes?.beneficiaries || [] };
    st.revealedBankRefs = {}; // los números completos no sobreviven a una recarga de la vista
    st.metricas = metRes?.metricas || [];
    st.indicadores = indRes?.indicadores || [];
    if (st.dossier?.perfil?.tasa_operativa) {
      st.sim.tasaCup = Number(st.dossier.perfil.tasa_operativa) || 320;
    }
    if (!st.mayorCuentaId && st.cuentas.length) {
      const primeraMov = st.cuentas.find((c) => String(c.codigo).length >= 6) || st.cuentas[0];
      st.mayorCuentaId = String(primeraMov.id);
    }
  } catch (e) {
    st.toast = { kind: "err", msg: e?.message || "No se pudieron cargar los estados financieros." };
  } finally {
    st.cargando = false;
    pintarVista();
  }
}

function aviso(msg, kind = "ok") {
  st.toast = { kind, msg };
  pintarVista();
}

/* ======================================================================
   VISTAS DE CADA PESTAÑA DEL COCKPIT
   ====================================================================== */

function renderCockpitEjecutivo() {
  const d = st.dossier;
  if (!d) return `<div class="fin-glass-card"><p class="fin-card-sub">Sincronizando telemetría financiera…</p></div>`;
  const bg = d.balance || {};
  const er = d.resultados || {};
  const fe = d.flujo_efectivo || {};
  const imp = d.impuestos || {};
  const perfil = d.perfil || {};

  // Simulador What-If en tiempo real
  const multIng = (1 + st.sim.volPct / 100) * (1 + st.sim.precioPct / 100);
  const multCos = (1 + st.sim.volPct / 100) * (1 + st.sim.costoPct / 100);
  const simIng = (Number(er.ingresos) || 0) * multIng;
  const simCos = (Number(er.costos) || 0) * multCos;
  const simGas = Number(er.gastos_operativos_caja) || 0;
  const simEbitda = simIng - simCos - simGas;
  const tasaUtil = (Number(perfil.utilidades_pct) || 35) / 100;
  const simulacionTributariaDisponible = String(perfil.tipo_entidad || "").toUpperCase() !== "TCP" && er.utilidad_despues_impuestos != null;
  const simImp = simulacionTributariaDisponible ? Math.max(0, simEbitda - (Number(er.depreciacion_amortizacion) || 0)) * tasaUtil : null;
  const simNeta = simImp == null ? null : simEbitda - (Number(er.depreciacion_amortizacion) || 0) - simImp;
  const simNetaCup = simNeta == null ? null : simNeta * (Number(st.sim.tasaCup) || 320);

  return `
    <div class="fin-kpi-grid">
      <article class="fin-holo-kpi">
        <div class="fin-kpi-label"><span>Ingresos Operacionales</span><span class="fin-badge">NIIF 15 · NCIF</span></div>
        <div class="fin-kpi-value">${esc(fmtMoney(er.ingresos))}</div>
        <canvas class="fin-spark-canvas" data-spark="ingresos"></canvas>
        <div class="fin-kpi-meta"><span>Margen bruto: <b>${esc(fmtPct(er.margen_bruto_pct))}</b></span><span>${esc(fmtMoney((er.ingresos || 0) * (perfil.tasa_operativa || 320), "CUP"))}</span></div>
      </article>
      <article class="fin-holo-kpi tone-emerald">
        <div class="fin-kpi-label"><span>EBITDA Operativo</span><span class="fin-badge ${er.ebitda >= 0 ? "ok" : "bad"}">${esc(fmtPct(er.margen_ebitda_pct))}</span></div>
        <div class="fin-kpi-value">${esc(fmtMoney(er.ebitda))}</div>
        <canvas class="fin-spark-canvas" data-spark="ebitda"></canvas>
        <div class="fin-kpi-meta"><span>EBIT: <b>${esc(fmtMoney(er.ebit))}</b></span><span>D&amp;A: ${esc(fmtMoney(er.depreciacion_amortizacion))}</span></div>
      </article>
      <article class="fin-holo-kpi ${er.utilidad >= 0 ? "tone-emerald" : "tone-rose"}">
        <div class="fin-kpi-label"><span>${er.utilidad_despues_impuestos == null ? "Utilidad antes de tributos" : "Utilidad después de impuesto s/ utilidades"}</span><span class="fin-badge ${er.utilidad >= 0 ? "ok" : "bad"}">${esc(fmtPct(er.margen_neto_pct))}</span></div>
        <div class="fin-kpi-value">${esc(fmtMoney(er.utilidad_despues_impuestos ?? er.utilidad))}</div>
        <canvas class="fin-spark-canvas" data-spark="neta"></canvas>
        <div class="fin-kpi-meta"><span>Antes de trib.: <b>${esc(fmtMoney(er.utilidad))}</b></span><span>Reserva: ${esc(fmtMoney(bg.reserva_legal_sugerida))}</span></div>
      </article>
      <article class="fin-holo-kpi">
        <div class="fin-kpi-label"><span>Tesorería &amp; Bancarización</span><span class="fin-badge ${(fe.indice_bancarizacion_pct || 0) >= 70 ? "ok" : "warn"}">${esc(fmtPct(fe.indice_bancarizacion_pct))} Banco</span></div>
        <div class="fin-kpi-value">${esc(fmtMoney(fe.efectivo_final))}</div>
        <div class="fin-kpi-meta"><span>Caja: <b>${esc(fmtMoney(fe.caja_final))}</b></span><span>Banco: <b>${esc(fmtMoney(fe.banco_final))}</b></span></div>
      </article>
      <article class="fin-holo-kpi">
        <div class="fin-kpi-label"><span>Posición Patrimonial</span><span class="fin-badge ${bg.cuadra ? "ok" : "bad"}">${bg.cuadra ? "✔ A = P + PN" : "Revisar"}</span></div>
        <div class="fin-kpi-value">${esc(fmtMoney(bg.total_activos))}</div>
        <div class="fin-kpi-meta"><span>Pasivos: <b>${esc(fmtMoney(bg.total_pasivos))}</b></span><span>Patrimonio: <b>${esc(fmtMoney(bg.total_patrimonio))}</b></span></div>
      </article>
      <article class="fin-holo-kpi tone-amber">
        <div class="fin-kpi-label"><span>Carga Fiscal Estimada</span><span class="fin-badge warn">${esc(perfil.marco || "DUAL")}</span></div>
        <div class="fin-kpi-value">${esc(fmtMoney(imp.cuba_onat?.total_usd ?? imp.impuesto_utilidades_estimado))}</div>
        <div class="fin-kpi-meta"><span>Tasa efectiva: <b>${esc(fmtPct(imp.tasa_efectiva_pct))}</b></span><span>ONAT: ${esc(fmtMoney(imp.cuba_onat?.total_cup, "CUP"))}</span></div>
      </article>
    </div>

    <div class="fin-grid-2">
      <section class="fin-glass-card">
        <div class="fin-card-head">
          <div>
            <h3 class="fin-card-title">Cascada Ejecutiva de Rentabilidad (P&amp;L Waterfall)</h3>
            <span class="fin-card-sub">Pase el cursor sobre cada columna para inspeccionar el impacto exacto</span>
          </div>
          <span class="fin-badge">NIC 1 · NCIF</span>
        </div>
        <div class="fin-chart-wrap"><canvas class="fin-canvas-lg" id="finCanvasWaterfall"></canvas></div>
        <div class="fin-hover-readout" id="finWaterfallReadout"><span>Inspección interactiva P&amp;L</span><span class="fin-mono">${esc(fmtMoney(er.utilidad_despues_impuestos))}</span></div>
      </section>
      <section class="fin-glass-card">
        <div class="fin-card-head">
          <div>
            <h3 class="fin-card-title">Diagrama Sankey de Distribución del Ingreso</h3>
            <span class="fin-card-sub">Flujo real de cada unidad monetaria ingresada hacia costos, gastos, fisco y utilidad</span>
          </div>
          <span class="fin-badge">Tiempo real</span>
        </div>
        <div class="fin-chart-wrap"><canvas class="fin-canvas-lg" id="finCanvasSankey"></canvas></div>
        <div class="fin-hover-readout" id="finSankeyReadout"><span>Flujo total de ingresos</span><span class="fin-mono">${esc(fmtMoney(er.ingresos))}</span></div>
      </section>
    </div>

    <section class="fin-glass-card">
      <div class="fin-card-head">
        <div>
          <h3 class="fin-card-title">Indicadores Radiales de Salud Financiera &amp; Bancarización</h3>
          <span class="fin-card-sub">Evaluación instantánea de liquidez, margen operativo, bancarización BCC y solvencia</span>
        </div>
      </div>
      <div class="fin-gauges-row">
        <div class="fin-gauge-box">
          <canvas class="fin-gauge-canvas" id="finGaugeLiq"></canvas>
          <div class="fin-gauge-title">Liquidez Corriente</div>
          <div class="fin-gauge-hint">Meta saludable ≥ 1.5x</div>
        </div>
        <div class="fin-gauge-box">
          <canvas class="fin-gauge-canvas" id="finGaugeEbitda"></canvas>
          <div class="fin-gauge-title">Margen EBITDA</div>
          <div class="fin-gauge-hint">Meta operativa ≥ 20 %</div>
        </div>
        <div class="fin-gauge-box">
          <canvas class="fin-gauge-canvas" id="finGaugeBanc"></canvas>
          <div class="fin-gauge-title">Bancarización BCC</div>
          <div class="fin-gauge-hint">Tesorería en cuentas digitales</div>
        </div>
        <div class="fin-gauge-box">
          <canvas class="fin-gauge-canvas" id="finGaugeSolv"></canvas>
          <div class="fin-gauge-title">Autonomía Patrimonial</div>
          <div class="fin-gauge-hint">Patrimonio / Activo Total</div>
        </div>
      </div>
    </section>

    <section class="fin-glass-card" id="finWhatIfBox">
      <div class="fin-card-head">
        <div>
          <h3 class="fin-card-title">🎛️ Simulador Estratégico «What-If» (Sensibilidad de Escenarios)</h3>
          <span class="fin-card-sub">Deslice las variables para proyectar al instante EBITDA, Tributos ONAT/NIIF y Utilidad Neta</span>
        </div>
        <button type="button" class="fin-btn ghost" data-fin-act="sim-reset">Restablecer 0 %</button>
      </div>
      <div class="fin-sim-sliders">
        <div class="fin-slider-card">
          <div class="fin-slider-head"><span>Volumen de Ventas</span><span class="fin-mono">${st.sim.volPct >= 0 ? "+" : ""}${esc(st.sim.volPct)} %</span></div>
          <input type="range" min="-50" max="100" step="5" value="${esc(st.sim.volPct)}" data-sim-field="volPct" />
        </div>
        <div class="fin-slider-card">
          <div class="fin-slider-head"><span>Precio Promedio</span><span class="fin-mono">${st.sim.precioPct >= 0 ? "+" : ""}${esc(st.sim.precioPct)} %</span></div>
          <input type="range" min="-30" max="60" step="2" value="${esc(st.sim.precioPct)}" data-sim-field="precioPct" />
        </div>
        <div class="fin-slider-card">
          <div class="fin-slider-head"><span>Costo Unitario</span><span class="fin-mono">${st.sim.costoPct >= 0 ? "+" : ""}${esc(st.sim.costoPct)} %</span></div>
          <input type="range" min="-30" max="60" step="2" value="${esc(st.sim.costoPct)}" data-sim-field="costoPct" />
        </div>
        <div class="fin-slider-card">
          <div class="fin-slider-head"><span>Tasa CUP / USD</span><span class="fin-mono">${esc(st.sim.tasaCup)} CUP</span></div>
          <input type="range" min="24" max="600" step="5" value="${esc(st.sim.tasaCup)}" data-sim-field="tasaCup" />
        </div>
      </div>
      <div class="fin-kpi-grid">
        <div class="fin-holo-kpi"><div class="fin-kpi-label">Ingresos Proyectados</div><div class="fin-kpi-value">${esc(fmtMoney(simIng))}</div></div>
        <div class="fin-holo-kpi tone-emerald"><div class="fin-kpi-label">EBITDA Proyectado</div><div class="fin-kpi-value">${esc(fmtMoney(simEbitda))}</div></div>
        <div class="fin-holo-kpi tone-amber"><div class="fin-kpi-label">${simImp == null ? "Tributos: modelo pendiente" : "Impuesto Utilidades Proy."}</div><div class="fin-kpi-value">${esc(fmtMoney(simImp))}</div></div>
        <div class="fin-holo-kpi ${simNeta == null ? "" : simNeta >= 0 ? "tone-emerald" : "tone-rose"}">
          <div class="fin-kpi-label">${simNeta == null ? "Utilidad neta: sin base" : "Utilidad Libre Proyectada"}</div>
          <div class="fin-kpi-value">${esc(fmtMoney(simNeta))}</div>
          <div class="fin-kpi-meta"><span>Equivalente nacional:</span><b>${esc(fmtMoney(simNetaCup, "CUP"))}</b></div>
        </div>
      </div>
    </section>
  `;
}

function renderCapturaInteligente() {
  if (!st.canEdit) {
    return `<div class="fin-glass-card">
      <h3 class="fin-card-title">Modo Auditoría de Solo Lectura</h3>
      <p class="fin-card-sub">Su perfil (${esc(st.userRole)}) dispone de acceso completo a Estados Financieros, Tributos, Ratios y Dossieres Firmados ECC, sin alterar asientos contables.</p>
    </div>`;
  }
  const sel = st.plantillas.find((p) => p.id === st.smartSelected) || st.plantillas[0] || { id: "venta_contado", titulo: "Venta cobrada" };
  const optsCentros = `<option value="">Centro general</option>` + st.centros.map((c) => `<option value="${esc(c.id)}">${esc(c.codigo)} · ${esc(c.nombre)}</option>`).join("");
  const optsCuentas = `<option value="">Seleccione cuenta…</option>` + st.cuentas.filter((c) => c.activa !== 0).map((c) => `<option value="${esc(c.id)}">${esc(c.codigo)} · ${esc(c.nombre)}</option>`).join("");

  const totalDebe = st.lineasManuales.reduce((a, l) => a + (Number(l.debe) || 0), 0);
  const totalHaber = st.lineasManuales.reduce((a, l) => a + (Number(l.haber) || 0), 0);
  const difManual = Math.abs(totalDebe - totalHaber);

  return `
    <div class="fin-tabs-nav">
      ${[
        ["smart", "🪄 Asistente por Tarjetas (Recomendado)"],
        ["cmd", "⌨️ Comando Expresivo Instantáneo"],
        ["sync", "🔄 Sincronización Automática POS y Caja"],
        ["manual", "📒 Comprobante Multilínea Profesional"],
      ].map(([k, l]) => `<button type="button" class="fin-tab-btn ${st.modoCaptura === k ? "on" : ""}" data-cap-mode="${esc(k)}">${esc(l)}</button>`).join("")}
    </div>

    ${st.modoCaptura === "smart" ? `
      <section class="fin-glass-card">
        <div class="fin-card-head">
          <div>
            <h3 class="fin-card-title">1 · Elija la operación comercial o financiera (Sin hojas Excel ni códigos de memoria)</h3>
            <span class="fin-card-sub">El motor asigna automáticamente las cuentas Debe y Haber bajo NCIF Cuba y NIIF Internacional</span>
          </div>
        </div>
        <div class="fin-smart-grid">
          ${st.plantillas.map((p) => `
            <button type="button" class="fin-smart-card ${p.id === sel.id ? "on" : ""}" data-smart-pick="${esc(p.id)}">
              <span class="fin-smart-ico">${esc(p.icono)}</span>
              <span class="fin-smart-title">${esc(p.titulo)}</span>
              <span class="fin-smart-sub">${esc(p.subtitulo)}</span>
            </button>`).join("")}
        </div>
        <form id="finSmartForm" class="fin-glass-card">
          <div class="fin-card-head">
            <h4 class="fin-card-title">2 · Complete el importe para «${esc(sel.titulo)}»</h4>
            <span class="fin-badge ok">Partida doble automática</span>
          </div>
          <div class="fin-form-grid">
            <label>Fecha<input type="date" name="fecha" class="fin-input" value="${esc(todayISO())}" required /></label>
            <label>Importe<input type="number" name="monto" step="0.01" min="0.01" class="fin-input" placeholder="0.00" required /></label>
            <label>Moneda de captura
              <select name="moneda" class="fin-select">
                <option value="USD">USD (Moneda funcional)</option>
                <option value="CUP">CUP (Convierte con tasa operativa)</option>
                <option value="EUR">EUR</option>
              </select>
            </label>
            <label>Canal de tesorería / contrapartida
              <select name="canal" class="fin-select">
                <option value="banco">🏦 Banco / transferencia (registro manual; NovaGest no inicia ni confirma el pago)</option>
                <option value="caja">💵 Efectivo en Caja</option>
                <option value="credito">📋 Crédito Comercial / Devengo (CxC · CxP · ONAT)</option>
              </select>
            </label>
            <label>Centro de costo<select name="centro_id" class="fin-select">${optsCentros}</select></label>
            <label>Concepto / Comprobante<input type="text" name="descripcion" class="fin-input" placeholder="Ej. Factura #104, lote solar…" /></label>
          </div>
          <div class="fin-hero-actions fin-mt-sm">
            <button type="submit" class="fin-btn emerald">✔ Contabilizar operación ahora</button>
            <button type="button" class="fin-btn ghost" data-fin-act="smart-preview">👁 Previsualizar asiento</button>
          </div>
          ${st.smartPreview ? `
            <div class="fin-table-wrap fin-mt-sm">
              <table class="fin-table">
                <thead><tr><th>Código</th><th>Cuenta contable</th><th class="r">Debe</th><th class="r">Haber</th></tr></thead>
                <tbody>${(st.smartPreview.lineas || []).map((l) => `
                  <tr><td class="fin-mono">${esc(l.codigo)}</td><td>${esc(l.cuenta_nombre)}</td><td class="r fin-mono">${esc(fmtMoney(l.debe))}</td><td class="r fin-mono">${esc(fmtMoney(l.haber))}</td></tr>`).join("")}
                </tbody>
              </table>
            </div>` : ""}
        </form>
      </section>
    ` : ""}

    ${st.modoCaptura === "cmd" ? `
      <section class="fin-glass-card">
        <div class="fin-card-head">
          <div>
            <h3 class="fin-card-title">⌨️ Barra de Comando Expresivo Instantáneo</h3>
            <span class="fin-card-sub">Escriba en lenguaje natural: operación + canal (banco / caja / crédito) + monto + detalle</span>
          </div>
        </div>
        <form id="finCmdForm" class="fin-cmd-box">
          <input type="text" name="comando" id="finCmdInput" class="fin-cmd-input" value="${esc(st.cmdText)}"
            placeholder="Ej.: venta banco 1450 Kit solar 5kW   |   nomina banco 820 Quincena   |   electricidad banco 135" required />
          <input type="date" name="fecha" class="fin-input" value="${esc(todayISO())}" />
          <button type="submit" class="fin-btn emerald">⚡ Ejecutar comando</button>
        </form>
        <div class="fin-tabs-nav">
          ${[
            "venta banco 1250 Venta kit fotovoltaico",
            "nomina banco 680 Pago nómina quincenal",
            "compra credito 2400 Reabastecimiento mercancías",
            "electricidad banco 145 Consumo eléctrico local",
            "deposito banco 500 Bancarización efectivo del día",
            "aporte banco 5000 Aporte societario inicial",
          ].map((ej) => `<button type="button" class="fin-btn ghost" data-cmd-sample="${esc(ej)}">${esc(ej)}</button>`).join("")}
        </div>
      </section>
    ` : ""}

    ${st.modoCaptura === "sync" ? `
      <section class="fin-glass-card">
        <div class="fin-card-head">
          <div>
            <h3 class="fin-card-title">🔄 Puente Contable Automático desde Punto de Venta, Inventario y Cuadres</h3>
            <span class="fin-card-sub">Transforma automáticamente las ventas reales, el costo de la mercancía vendida (NIC 2) y los gastos diarios de NovaGest en asientos de partida doble sin duplicar días ya sincronizados.</span>
          </div>
          <span class="fin-badge ok">Idempotente · Sin Excel</span>
        </div>
        <div class="fin-hero-actions">
          <button type="button" class="fin-btn emerald" data-fin-act="sync-pos">🔄 Sincronizar período ${esc(st.desde)} → ${esc(st.hasta)}</button>
        </div>
      </section>
    ` : ""}

    ${st.modoCaptura === "manual" ? `
      <form id="finManualForm" class="fin-glass-card">
        <div class="fin-card-head">
          <div>
            <h3 class="fin-card-title">📒 Comprobante de Diario Multilínea (Partida Doble Completa)</h3>
            <span class="fin-card-sub">Para contadores y cierres complejos con múltiples centros de costo</span>
          </div>
          <span class="fin-badge ${difManual < 0.01 && totalDebe > 0 ? "ok" : "warn"}">
            Debe ${esc(fmtMoney(totalDebe))} · Haber ${esc(fmtMoney(totalHaber))} ${difManual < 0.01 && totalDebe > 0 ? "✔ Cuadrado" : ""}
          </span>
        </div>
        <div class="fin-form-grid fin-mb-sm">
          <label>Fecha<input type="date" name="fecha" class="fin-input" value="${esc(todayISO())}" required /></label>
          <label>Referencia / Comprobante<input type="text" name="referencia" class="fin-input" placeholder="Ej. COMP-001" /></label>
          <label>Descripción general<input type="text" name="descripcion" class="fin-input" placeholder="Glosa del asiento contable" required /></label>
        </div>
        <div class="fin-table-wrap">
          <table class="fin-table">
            <thead><tr><th>Cuenta contable</th><th>Centro de costo</th><th class="r">Debe (USD)</th><th class="r">Haber (USD)</th><th></th></tr></thead>
            <tbody>
              ${st.lineasManuales.map((ln, idx) => `
                <tr>
                  <td><select class="fin-select" data-ln-idx="${idx}" data-ln-key="cuenta_id">${optsCuentas.replace(`value="${esc(ln.cuenta_id)}"`, `value="${esc(ln.cuenta_id)}" selected`)}</select></td>
                  <td><select class="fin-select" data-ln-idx="${idx}" data-ln-key="centro_id">${optsCentros.replace(`value="${esc(ln.centro_id)}"`, `value="${esc(ln.centro_id)}" selected`)}</select></td>
                  <td class="r"><input type="number" step="0.01" min="0" class="fin-input fin-mono" data-ln-idx="${idx}" data-ln-key="debe" value="${esc(ln.debe)}" placeholder="0.00" /></td>
                  <td class="r"><input type="number" step="0.01" min="0" class="fin-input fin-mono" data-ln-idx="${idx}" data-ln-key="haber" value="${esc(ln.haber)}" placeholder="0.00" /></td>
                  <td>${st.lineasManuales.length > 2 ? `<button type="button" class="fin-btn-mini" data-del-ln="${idx}">✕</button>` : ""}</td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>
        <div class="fin-hero-actions fin-mt-sm">
          <button type="button" class="fin-btn ghost" data-fin-act="add-ln">＋ Añadir línea</button>
          <button type="submit" class="fin-btn emerald">✔ Guardar comprobante contable</button>
        </div>
      </form>
    ` : ""}
  `;
}

function renderEstadosFinancieros() {
  const d = st.dossier;
  if (!d) return `<div class="fin-glass-card"><p>Cargando estados financieros…</p></div>`;
  const bg = d.balance || {};
  const er = d.resultados || {};
  const fe = d.flujo_efectivo || {};
  const pc = d.patrimonio_cambios || {};
  const sello = d.sello_ecc || {};

  const navSub = `
    <div class="fin-tabs-nav">
      ${[
        ["balance", "🏛️ Situación Financiera (Balance General)"],
        ["resultados", "📈 Estado de Resultados + 5 Elementos NCIF"],
        ["flujo", "💧 Flujo de Efectivo (NIC 7 / NCIF)"],
        ["patrimonio", "💎 Cambios en el Patrimonio & Reserva"],
        ["comprobacion", "⚖️ Balance de Comprobación & Mayor"],
      ].map(([k, l]) => `<button type="button" class="fin-tab-btn ${st.subEstado === k ? "on" : ""}" data-sub-estado="${esc(k)}">${esc(l)}</button>`).join("")}
    </div>`;

  let cuerpo = "";
  if (st.subEstado === "balance") {
    const filasBloque = (lista) => (lista || []).map((c) => `
      <tr><td class="fin-mono">${esc(c.codigo)}</td><td>${esc(c.nombre)}</td><td class="r fin-mono">${esc(fmtMoney(c.saldo_presentacion))}</td></tr>
    `).join("") || `<tr><td colspan="3" class="fin-card-sub">Sin saldo en este rubro.</td></tr>`;

    cuerpo = `
      <div class="fin-card-head">
        <div>
          <h3 class="fin-card-title">Estado de Situación Financiera Clasificado (NIC 1 / NCIF Cuba)</h3>
          <span class="fin-card-sub">Saldos acumulados históricos al cierre ${esc(d.hasta)} · Ecuación patrimonial verificada</span>
        </div>
        <span class="fin-badge ${bg.cuadra ? "ok" : "bad"}">${bg.cuadra ? "✔ Activo = Pasivo + Patrimonio" : `Descuadre: ${fmtMoney(bg.diferencia)}`}</span>
      </div>
      <div class="fin-grid-2">
        <div class="fin-glass-card">
          <h4 class="fin-card-title">ACTIVOS</h4>
          <div class="fin-table-wrap">
            <table class="fin-table">
              <thead><tr><th>Código</th><th>Activo Corriente</th><th class="r">Importe</th></tr></thead>
              <tbody>${filasBloque(bg.activos_corrientes)}
                <tr class="tot-row"><td colspan="2">Subtotal Activo Corriente</td><td class="r fin-mono">${esc(fmtMoney(bg.total_activos_corrientes))}</td></tr>
              </tbody>
              <thead><tr><th>Código</th><th>Activo No Corriente</th><th class="r">Importe</th></tr></thead>
              <tbody>${filasBloque(bg.activos_no_corrientes)}
                <tr class="tot-row"><td colspan="2">Subtotal Activo No Corriente</td><td class="r fin-mono">${esc(fmtMoney(bg.total_activos_no_corrientes))}</td></tr>
                <tr class="tot-row"><td colspan="2">TOTAL ACTIVOS</td><td class="r fin-mono">${esc(fmtMoney(bg.total_activos))}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="fin-glass-card">
          <h4 class="fin-card-title">PASIVOS Y PATRIMONIO NETO</h4>
          <div class="fin-table-wrap">
            <table class="fin-table">
              <thead><tr><th>Código</th><th>Pasivo Corriente y No Corriente</th><th class="r">Importe</th></tr></thead>
              <tbody>
                ${filasBloque([...(bg.pasivos_corrientes || []), ...(bg.pasivos_no_corrientes || [])])}
                <tr class="tot-row"><td colspan="2">TOTAL PASIVOS</td><td class="r fin-mono">${esc(fmtMoney(bg.total_pasivos))}</td></tr>
              </tbody>
              <thead><tr><th>Código</th><th>Patrimonio Neto</th><th class="r">Importe</th></tr></thead>
              <tbody>
                ${filasBloque(bg.patrimonio_cuentas)}
                <tr><td class="fin-mono">3103*</td><td>Resultados acumulados períodos previos</td><td class="r fin-mono">${esc(fmtMoney(bg.utilidades_retenidas_previas))}</td></tr>
                <tr><td class="fin-mono">RES-EJ</td><td>Utilidad / Resultado del período actual</td><td class="r fin-mono">${esc(fmtMoney(bg.utilidad_ejercicio))}</td></tr>
                <tr class="tot-row"><td colspan="2">TOTAL PATRIMONIO NETO</td><td class="r fin-mono">${esc(fmtMoney(bg.total_patrimonio))}</td></tr>
                <tr class="tot-row"><td colspan="2">TOTAL PASIVO + PATRIMONIO</td><td class="r fin-mono">${esc(fmtMoney(bg.total_pasivos_patrimonio))}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  } else if (st.subEstado === "resultados") {
    const maxElem = Math.max(1, ...(er.elementos_gasto_ncif || []).map((e) => Number(e.monto) || 0));
    cuerpo = `
      <div class="fin-grid-2">
        <div class="fin-glass-card">
          <div class="fin-card-head">
            <h3 class="fin-card-title">Estado de Rendimiento Financiero (NIIF / NCIF)</h3>
            <span class="fin-badge">${esc(d.desde)} → ${esc(d.hasta)}</span>
          </div>
          <div class="fin-table-wrap">
            <table class="fin-table">
              <tbody>
                <tr><td><b>(+) Ingresos Operacionales</b></td><td class="r fin-mono"><b>${esc(fmtMoney(er.ingresos))}</b></td></tr>
                <tr><td>(−) Costo de Ventas (NIC 2)</td><td class="r fin-mono">${esc(fmtMoney(-er.costos))}</td></tr>
                <tr class="tot-row"><td>= UTILIDAD BRUTA (${esc(fmtPct(er.margen_bruto_pct))})</td><td class="r fin-mono">${esc(fmtMoney(er.utilidad_bruta))}</td></tr>
                <tr><td>(−) Gastos Operativos y Administrativos</td><td class="r fin-mono">${esc(fmtMoney(-er.gastos_operativos_caja))}</td></tr>
                <tr class="tot-row"><td>= EBITDA (${esc(fmtPct(er.margen_ebitda_pct))})</td><td class="r fin-mono">${esc(fmtMoney(er.ebitda))}</td></tr>
                <tr><td>(−) Depreciación y Amortización</td><td class="r fin-mono">${esc(fmtMoney(-er.depreciacion_amortizacion))}</td></tr>
                <tr><td>= EBIT (Resultado de Explotación)</td><td class="r fin-mono">${esc(fmtMoney(er.ebit))}</td></tr>
                <tr><td>(−) Gastos Financieros y Bancarios</td><td class="r fin-mono">${esc(fmtMoney(-er.gastos_financieros))}</td></tr>
                <tr class="tot-row"><td>= UTILIDAD ANTES DE IMPUESTOS</td><td class="r fin-mono">${esc(fmtMoney(er.utilidad))}</td></tr>
                <tr><td>(−) ${er.impuesto_utilidades_estimado == null ? "Tributos · modelo pendiente de validar" : `Provisión Impuesto s/ Utilidades (${esc(d.perfil?.utilidades_pct ?? 35)} %)`}</td><td class="r fin-mono">${esc(er.impuesto_utilidades_estimado == null ? "Sin base" : fmtMoney(-er.impuesto_utilidades_estimado))}</td></tr>
                <tr class="tot-row"><td>= ${er.utilidad_despues_impuestos == null ? "UTILIDAD · SIN BASE VALIDADA" : "UTILIDAD DESPUÉS DE IMPUESTO S/ UTILIDADES"}</td><td class="r fin-mono">${esc(fmtMoney(er.utilidad_despues_impuestos ?? er.utilidad))}</td></tr>
                <tr><td>(−) Otros tributos ONAT (estimados, no declaración)</td><td class="r fin-mono">${esc(er.otros_tributos_estimados == null ? "Sin base" : fmtMoney(-er.otros_tributos_estimados))}</td></tr>
                <tr class="tot-row"><td>= ${er.utilidad_neta == null ? "RESULTADO NETO · SIN BASE VALIDADA" : "RESULTADO NETO (ESTIMADO)"}</td><td class="r fin-mono">${esc(er.utilidad_neta == null ? "Sin base" : fmtMoney(er.utilidad_neta))}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="fin-glass-card">
          <div class="fin-card-head">
            <h3 class="fin-card-title">🇨🇺 Anexo Oficial: Gastos por los 5 Elementos (NCIF Cuba)</h3>
            <span class="fin-badge">MFP · ONAT</span>
          </div>
          <div class="fin-table-wrap">
            <table class="fin-table">
              <thead><tr><th>Cód.</th><th>Elemento del Gasto</th><th>Peso</th><th class="r">Importe</th></tr></thead>
              <tbody>
                ${(er.elementos_gasto_ncif || []).map((e) => `
                  <tr>
                    <td class="fin-mono">${esc(e.codigo)}</td>
                    <td>${esc(e.nombre)}</td>
                    <td><progress class="fin-prog" max="${esc(maxElem)}" value="${esc(Math.max(0, Number(e.monto) || 0))}"></progress></td>
                    <td class="r fin-mono">${esc(fmtMoney(e.monto))}</td>
                  </tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  } else if (st.subEstado === "flujo") {
    cuerpo = `
      <div class="fin-glass-card">
        <div class="fin-card-head">
          <div>
            <h3 class="fin-card-title">Estado de Flujos de Efectivo (NIC 7 / NCIF) y Conciliación Bancaria</h3>
            <span class="fin-card-sub">Clasificación directa en actividades de Operación, Inversión y Financiación</span>
          </div>
          <span class="fin-badge ${fe.conciliado ? "ok" : "warn"}">${fe.conciliado ? "✔ Tesorería Conciliada" : "Revisar"}</span>
        </div>
        <div class="fin-table-wrap">
          <table class="fin-table">
            <tbody>
              <tr><td>Cobros operativos por ventas y clientes</td><td class="r fin-mono">${esc(fmtMoney(fe.operacion?.cobros_operativos))}</td></tr>
              <tr><td>Pagos operativos a proveedores, salarios, servicios y tributos</td><td class="r fin-mono">${esc(fmtMoney(fe.operacion?.pagos_operativos))}</td></tr>
              <tr class="tot-row"><td>1 · Flujo Neto de Actividades de Operación</td><td class="r fin-mono">${esc(fmtMoney(fe.operacion?.flujo_neto))}</td></tr>
              <tr class="tot-row"><td>2 · Flujo Neto de Actividades de Inversión (CAPEX)</td><td class="r fin-mono">${esc(fmtMoney(fe.inversion?.flujo_neto))}</td></tr>
              <tr class="tot-row"><td>3 · Flujo Neto de Actividades de Financiación (Capital y Deuda LP)</td><td class="r fin-mono">${esc(fmtMoney(fe.financiacion?.flujo_neto))}</td></tr>
              <tr><td>Variación Neta de Efectivo y Equivalentes (1 + 2 + 3)</td><td class="r fin-mono"><b>${esc(fmtMoney(fe.variacion_neta))}</b></td></tr>
              <tr><td>(+) Efectivo y Equivalentes al Inicio del Período</td><td class="r fin-mono">${esc(fmtMoney(fe.efectivo_inicial))}</td></tr>
              <tr class="tot-row"><td>= EFECTIVO Y EQUIVALENTES AL CIERRE (${esc(fmtPct(fe.indice_bancarizacion_pct))} Bancarizado)</td><td class="r fin-mono">${esc(fmtMoney(fe.efectivo_final))}</td></tr>
            </tbody>
          </table>
        </div>
      </div>`;
  } else if (st.subEstado === "patrimonio") {
    cuerpo = `
      <div class="fin-grid-2">
        <div class="fin-glass-card">
          <h3 class="fin-card-title">Estado de Cambios en el Patrimonio Neto</h3>
          <div class="fin-table-wrap">
            <table class="fin-table">
              <tbody>
                <tr><td>Capital Social / Patrimonio Aportado (3101*)</td><td class="r fin-mono">${esc(fmtMoney(pc.capital_aportado))}</td></tr>
                <tr><td>Reserva Legal y Estatutaria Acumulada (3102*)</td><td class="r fin-mono">${esc(fmtMoney(pc.reservas_acumuladas))}</td></tr>
                <tr><td>Resultados Acumulados Ejercicios Anteriores</td><td class="r fin-mono">${esc(fmtMoney(pc.resultados_acumulados_previos))}</td></tr>
                <tr><td>(+) Resultado del Ejercicio Actual</td><td class="r fin-mono">${esc(fmtMoney(pc.utilidad_ejercicio))}</td></tr>
                <tr><td>(−) Extracciones de Socios / Dividendos (3104*)</td><td class="r fin-mono">${esc(fmtMoney(pc.extracciones_dividendos))}</td></tr>
                <tr class="tot-row"><td>PATRIMONIO NETO AL CIERRE</td><td class="r fin-mono">${esc(fmtMoney(pc.patrimonio_final))}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="fin-glass-card">
          <h3 class="fin-card-title">${esc(st.fondo?.titulo_normativo || "Reserva Legal e Inversión")}</h3>
          <div class="fin-table-wrap">
            <table class="fin-table">
              <tbody>
                <tr><td>Ingresos del período</td><td class="r fin-mono">${esc(fmtMoney(st.fondo?.ingresos))}</td></tr>
                <tr><td>Egresos operativos y costos</td><td class="r fin-mono">${esc(fmtMoney(st.fondo?.egresos))}</td></tr>
                <tr><td>Inversión aplicada en activos no corrientes (CAPEX)</td><td class="r fin-mono">${esc(fmtMoney(st.fondo?.inversion_activos))}</td></tr>
                <tr class="tot-row"><td>Variación Neta del Fondo</td><td class="r fin-mono">${esc(fmtMoney(st.fondo?.variacion_fondo))}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  } else {
    const filasBalanza = (st.balanza?.filas || []).filter((f) => Math.abs(f.debe) > 0 || Math.abs(f.haber) > 0 || Math.abs(f.saldo_final) > 0);
    cuerpo = `
      <div class="fin-glass-card">
        <div class="fin-card-head">
          <h3 class="fin-card-title">Balance de Comprobación de Sumas y Saldos</h3>
          <span class="fin-badge ${st.balanza?.cuadre?.cuadra ? "ok" : "bad"}">
            Debe ${esc(fmtMoney(st.balanza?.cuadre?.debe))} = Haber ${esc(fmtMoney(st.balanza?.cuadre?.haber))}
          </span>
        </div>
        <div class="fin-table-wrap">
          <table class="fin-table">
            <thead><tr><th>Código</th><th>Cuenta</th><th>Naturaleza</th><th class="r">Saldo Inicial</th><th class="r">Debe</th><th class="r">Haber</th><th class="r">Saldo Final</th></tr></thead>
            <tbody>
              ${filasBalanza.map((f) => `
                <tr>
                  <td class="fin-mono">${esc(f.codigo)}</td>
                  <td><button type="button" class="fin-btn-mini" data-ver-mayor="${esc(f.cuenta_id)}">${esc(f.nombre)}</button></td>
                  <td>${esc(f.naturaleza)}</td>
                  <td class="r fin-mono">${esc(fmtMoney(f.saldo_inicial))}</td>
                  <td class="r fin-mono">${esc(fmtMoney(f.debe))}</td>
                  <td class="r fin-mono">${esc(fmtMoney(f.haber))}</td>
                  <td class="r fin-mono"><b>${esc(fmtMoney(f.saldo_final))}</b></td>
                </tr>`).join("") || `<tr><td colspan="7" class="fin-card-sub">Sin movimientos contabilizados en el rango.</td></tr>`}
            </tbody>
          </table>
        </div>
        ${st.mayor ? `
          <div class="fin-mt-sm">
            <h4 class="fin-card-title">Libro Mayor · ${esc(st.mayor.cuenta?.codigo)} ${esc(st.mayor.cuenta?.nombre)} (Saldo final: ${esc(fmtMoney(st.mayor.saldo_final))})</h4>
            <div class="fin-table-wrap">
              <table class="fin-table">
                <thead><tr><th>Fecha</th><th>Asiento</th><th>Descripción</th><th class="r">Debe</th><th class="r">Haber</th><th class="r">Saldo</th></tr></thead>
                <tbody>
                  ${(st.mayor.lineas || []).map((l) => `
                    <tr><td>${esc(l.fecha)}</td><td class="fin-mono">#${esc(l.asiento_id)}</td><td>${esc(l.descripcion)}</td>
                    <td class="r fin-mono">${esc(fmtMoney(l.debe))}</td><td class="r fin-mono">${esc(fmtMoney(l.haber))}</td><td class="r fin-mono">${esc(fmtMoney(l.saldo))}</td></tr>`).join("")}
                </tbody>
              </table>
            </div>
          </div>` : ""}
      </div>`;
  }

  return `
    ${navSub}
    ${cuerpo}
    <footer class="fin-ecc-footer">
      <div>
        <b>🔐 Sello Criptográfico Oficial NovaGest ECC (${esc(sello.algoritmo || "ECDSA-P256-SHA256")})</b>
        <div class="fin-card-sub">Curva ${esc(sello.curva || "secp256r1")} · Huella SHA-256: <span class="fin-mono">${esc((sello.sha256 || "").slice(0, 32))}…</span></div>
      </div>
      <div class="fin-mono fin-badge ok">Emitido ${esc(sello.emitidoIso || "")}</div>
    </footer>
  `;
}

function renderImpuestosYBancarizacion() {
  const d = st.dossier;
  const perfil = d?.perfil || {};
  const imp = d?.impuestos || {};
  const cuba = imp.cuba_onat || {};
  const intl = imp.internacional_niif || {};
  const fe = d?.flujo_efectivo || {};

  return `
    <div class="fin-grid-2">
      <section class="fin-glass-card">
        <div class="fin-card-head">
          <div>
            <h3 class="fin-card-title">🇨🇺 Estimación tributaria Cuba · Ley 113 ONAT &amp; Bancarización BCC</h3>
            <span class="fin-card-sub">${esc(perfil.entidad_info?.regimen || "")}</span>
          </div>
          <span class="fin-badge warn">Tasa ${esc(cuba.tasa_conversion_cup || perfil.tasa_operativa)} CUP/USD</span>
        </div>
        <p class="fin-card-sub" role="note">Cálculo orientativo de NovaGest; no es una declaración ni un modelo oficial de la ONAT. Para TCP, la liquidación queda sin base hasta validar modalidad, actividad, período, deducciones y formulario vigente con la documentación oficial y un contador antes de presentar o pagar.</p>
        <div class="fin-table-wrap">
          <table class="fin-table">
            <thead><tr><th>Párrafo ONAT</th><th>Tributo / Contribución</th><th>Calendario</th><th class="r">USD</th><th class="r">Equivalente CUP</th></tr></thead>
            <tbody>
              ${(cuba.conceptos || []).map((c) => `
                <tr>
                  <td class="fin-mono">${esc(c.codigo)}</td>
                  <td>${esc(c.concepto)}</td>
                  <td class="fin-card-sub">${esc(c.periodicidad)}</td>
                  <td class="r fin-mono">${esc(fmtMoney(c.monto))}</td>
                  <td class="r fin-mono">${esc(fmtMoney(c.monto_cup, "CUP"))}</td>
                </tr>`).join("")}
              <tr class="tot-row">
                <td colspan="3">${cuba.estado_modelo === "PENDIENTE_VALIDACION" ? "TOTAL ONAT · PENDIENTE DE MODELO" : "TOTAL ESTIMADO ONAT"}</td>
                <td class="r fin-mono">${esc(fmtMoney(cuba.total_usd))}</td>
                <td class="r fin-mono">${esc(fmtMoney(cuba.total_cup, "CUP"))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="fin-ecc-footer">
          <span>🏦 <b>Índice de Bancarización BCC:</b> ${esc(fmtPct(fe.indice_bancarizacion_pct))} en cuentas bancarias/pasarelas digitales</span>
          <span class="fin-badge ${(fe.indice_bancarizacion_pct || 0) >= 70 ? "ok" : "warn"}">Umbral caja: ${esc(perfil.bancarizacion_umbral_cup || 5000)} CUP</span>
        </div>
      </section>

      <section class="fin-glass-card">
        <div class="fin-card-head">
          <div>
            <h3 class="fin-card-title">🌐 Liquidación Internacional · IVA &amp; Impuesto Sociedades (NIIF)</h3>
            <span class="fin-card-sub">Cálculo simultáneo para filiales internacionales o régimen comparativo</span>
          </div>
          <span class="fin-badge">IFRS / VAT</span>
        </div>
        <div class="fin-table-wrap">
          <table class="fin-table">
            <thead><tr><th>Código</th><th>Concepto Fiscal</th><th>Frecuencia</th><th class="r">Importe</th></tr></thead>
            <tbody>
              ${(intl.conceptos || []).map((c) => `
                <tr><td class="fin-mono">${esc(c.codigo)}</td><td>${esc(c.concepto)}</td><td class="fin-card-sub">${esc(c.periodicidad)}</td><td class="r fin-mono">${esc(fmtMoney(c.monto))}</td></tr>`).join("")}
              <tr class="tot-row"><td colspan="3">TOTAL COMPROMISO INTERNACIONAL</td><td class="r fin-mono">${esc(fmtMoney(intl.total))}</td></tr>
            </tbody>
          </table>
        </div>

        ${st.canEdit ? `
          <form id="finPerfilForm" class="fin-mt-sm">
            <h4 class="fin-card-title fin-mb-sm">⚙️ Configurar Perfil Normativo y Tasas Impositivas</h4>
            <div class="fin-form-grid">
              <label>Marco Normativo
                <select name="marco" class="fin-select">
                  ${[["DUAL", "Dual (Cuba NCIF + NIIF Global)"], ["CUBA_NCIF", "Nacional Cuba (NCIF · ONAT · BCC)"], ["NIIF_GLOBAL", "Internacional (NIIF / IFRS)"]].map(([k, l]) => `<option value="${k}" ${perfil.marco === k ? "selected" : ""}>${esc(l)}</option>`).join("")}
                </select>
              </label>
              <label>Tipo de Entidad
                <select name="tipo_entidad" class="fin-select">
                  ${[
                    ["MIPYME_PRIVADA", "MIPYME Privada (S.R.L. · Cuba)"],
                    ["TCP", "Trabajador por Cuenta Propia (TCP · Cuba)"],
                    ["CNA", "Cooperativa No Agropecuaria (CNA)"],
                    ["EMPRESA_ESTATAL", "Empresa Estatal / MIPYME Estatal"],
                    ["SOCIEDAD_MERCANTIL", "Sociedad Mercantil Internacional (LLC / S.A.)"],
                    ["AUTONOMO_PROFESIONAL", "Autónomo / Profesional Internacional"],
                  ].map(([k, l]) => `<option value="${k}" ${perfil.tipo_entidad === k ? "selected" : ""}>${esc(l)}</option>`).join("")}
                </select>
              </label>
              <label>Tasa Operativa CUP/USD<input type="number" step="0.01" name="tasa_operativa" class="fin-input" value="${esc(perfil.tasa_operativa ?? 320)}" /></label>
              <label>Tasa Oficial BCC CUP/USD<input type="number" step="0.01" name="tasa_oficial" class="fin-input" value="${esc(perfil.tasa_oficial ?? 120)}" /></label>
              <label>Imp. Ventas ONAT (%)<input type="number" step="0.1" name="impuesto_ventas_pct" class="fin-input" value="${esc(perfil.impuesto_ventas_pct ?? 10)}" /></label>
              <label>Imp. Utilidades / ISR (%)<input type="number" step="0.1" name="utilidades_pct" class="fin-input" value="${esc(perfil.utilidades_pct ?? 35)}" /></label>
              <label>Seguridad Social (%)<input type="number" step="0.1" name="seguridad_social_pct" class="fin-input" value="${esc(perfil.seguridad_social_pct ?? 14)}" /></label>
              <label>IVA Internacional (%)<input type="number" step="0.1" name="iva_pct" class="fin-input" value="${esc(perfil.iva_pct ?? 16)}" /></label>
            </div>
            <div class="fin-hero-actions fin-mt-sm">
              <button type="submit" class="fin-btn emerald">💾 Guardar perfil normativo</button>
            </div>
          </form>
        ` : ""}
      </section>
    </div>
  `;
}

function renderRatiosYEquilibrio() {
  const pe = st.pe || {};
  return `
    <div class="fin-kpi-grid">
      ${st.ratios.map((r) => `
        <article class="fin-holo-kpi">
          <div class="fin-kpi-label"><span>${esc(r.categoria)}</span><span class="fin-badge">KPI</span></div>
          <div class="fin-kpi-value">${r.valor == null ? "—" : esc(Number(r.valor).toLocaleString("en-US", { maximumFractionDigits: 2 }))}</div>
          <div class="fin-kpi-meta"><b>${esc(r.nombre)}</b></div>
          <div class="fin-card-sub">${esc(r.formula)}</div>
          <div class="fin-card-sub">${esc(r.interpretacion)}</div>
        </article>`).join("")}
    </div>
    <div class="fin-grid-2">
      <section class="fin-glass-card">
        <div class="fin-card-head">
          <h3 class="fin-card-title">⚖️ Análisis Costo-Volumen-Utilidad (Punto de Equilibrio)</h3>
          <span class="fin-badge">CVU</span>
        </div>
        <div class="fin-table-wrap">
          <table class="fin-table">
            <tbody>
              <tr><td>Ingresos del período</td><td class="r fin-mono">${esc(fmtMoney(pe.ingresos))}</td></tr>
              <tr><td>Costos y Gastos Fijos</td><td class="r fin-mono">${esc(fmtMoney(pe.costos_fijos))}</td></tr>
              <tr><td>Costos y Gastos Variables</td><td class="r fin-mono">${esc(fmtMoney(pe.costos_variables))}</td></tr>
              <tr><td>Razón de Margen de Contribución</td><td class="r fin-mono">${pe.margen_contribucion == null ? "—" : esc((pe.margen_contribucion * 100).toFixed(1) + " %")}</td></tr>
              <tr class="tot-row"><td>Punto de Equilibrio Monetario</td><td class="r fin-mono">${pe.peb_moneda == null ? "—" : esc(fmtMoney(pe.peb_moneda))}</td></tr>
            </tbody>
          </table>
        </div>
      </section>
      <section class="fin-glass-card">
        <div class="fin-card-head">
          <h3 class="fin-card-title">📡 Embudo Digital y Métricas Unitarias (CAC · ARPU · MRR)</h3>
        </div>
        ${st.canEdit ? `
          <form id="finMetricasForm" class="fin-form-grid fin-mb-sm">
            <label>Período (AAAA-MM)<input type="month" name="periodo" class="fin-input" value="${esc(todayISO().slice(0, 7))}" required /></label>
            <label>Visitantes<input type="number" name="visitantes" min="0" class="fin-input" placeholder="0" /></label>
            <label>Compras<input type="number" name="compras" min="0" class="fin-input" placeholder="0" /></label>
            <label>Clientes nuevos<input type="number" name="clientes_nuevos" min="0" class="fin-input" placeholder="0" /></label>
            <label>Usuarios activos<input type="number" name="usuarios_activos" min="0" class="fin-input" placeholder="0" /></label>
            <label>Gasto marketing ($)<input type="number" step="0.01" name="gasto_marketing" min="0" class="fin-input" placeholder="0.00" /></label>
            <label>Costo infra ($)<input type="number" step="0.01" name="costo_infra" min="0" class="fin-input" placeholder="0.00" /></label>
            <label>MRR / Ingreso rec. ($)<input type="number" step="0.01" name="mrr" min="0" class="fin-input" placeholder="0.00" /></label>
            <div class="fin-hero-actions"><button type="submit" class="fin-btn">Guardar métricas</button></div>
          </form>` : ""}
        <div class="fin-table-wrap">
          <table class="fin-table">
            <thead><tr><th>Mes</th><th class="r">Conv.</th><th class="r">CAC</th><th class="r">ARPU</th><th class="r">MRR</th><th class="r">ROI</th></tr></thead>
            <tbody>
              ${st.indicadores.map((m) => `
                <tr>
                  <td class="fin-mono">${esc(m.periodo)}</td>
                  <td class="r fin-mono">${esc(fmtPct(m.tasa_conversion))}</td>
                  <td class="r fin-mono">${m.cac == null ? "—" : esc(fmtMoney(m.cac))}</td>
                  <td class="r fin-mono">${m.arpu == null ? "—" : esc(fmtMoney(m.arpu))}</td>
                  <td class="r fin-mono">${esc(fmtMoney(m.mrr))}</td>
                  <td class="r fin-mono">${esc(fmtPct(m.roi))}</td>
                </tr>`).join("") || `<tr><td colspan="6" class="fin-card-sub">Sin métricas registradas aún.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

function renderScenarioComparison() {
  const base=cashScenario(st.pronostico);
  if(!base?.length) return `<section class="fin-glass-card"><h3>Escenarios FP&A</h3><p>Sin datos suficientes para calcular. No se sustituyen importes ausentes por cero.</p></section>`;
  const scenarios=[["Tensión",0.8,1.1],["Base",1,1],["Mejora de cobro",1.1,1]];
  return `<section class="fin-glass-card"><h3 class="fin-card-title">FP&A · Sensibilidad de liquidez en USD</h3><p>Simulación de cobros y pagos previstos, no ventas futuras ni contabilidad real. Hipótesis ilustrativas: tensión cobra 80 % y paga 110 %; mejora cobra 110 % y paga 100 %. No cambia asientos ni presupuestos. Otras monedas quedan fuera, sin conversión implícita.</p><div class="fin-kpi-grid">${scenarios.map(([name,inflow,outflow])=>{const rows=cashScenario(st.pronostico,inflow,outflow);return `<article class="fin-holo-kpi"><div class="fin-kpi-label">${esc(name)}</div><div class="fin-kpi-value">${esc(fmtMoney(rows.at(-1).closing))}</div><p>Mínimo semanal: ${esc(fmtMoney(Math.min(...rows.map(r=>r.closing))))}</p></article>`;}).join("")}</div><details><summary>Conciliación semanal del escenario base</summary><p>Saldo final = inicial + cobros − pagos. Fuente: saldo contable y vencimientos del pronóstico; no certifica conciliación bancaria.</p><div class="fin-table-wrap"><table class="fin-table"><thead><tr><th>Desde</th><th>Hasta</th><th>Inicial USD</th><th>Cobros USD</th><th>Pagos USD</th><th>Final USD</th></tr></thead><tbody>${base.map(r=>`<tr><td>${esc(r.from)}</td><td>${esc(r.to)}</td><td>${esc(fmtMoney(r.opening))}</td><td>${esc(fmtMoney(r.receipts))}</td><td>${esc(fmtMoney(r.payments))}</td><td>${esc(fmtMoney(r.closing))}</td></tr>`).join("")}</tbody></table></div></details></section>`;
}

function renderPlanificacionYCaja() {
  const cuentasGasto = st.cuentas.filter((c) => c.activa !== 0 && (c.naturaleza === "GASTO" || c.naturaleza === "COSTO"));
  const optsGasto = cuentasGasto.map((c) => `<option value="${esc(c.id)}">${esc(c.codigo)} · ${esc(c.nombre)}</option>`).join("");
  const ant = st.antiguedad || { tramos: {} };

  return `
    ${renderScenarioComparison()}
    <div class="fin-grid-2">
      <section class="fin-glass-card">
        <div class="fin-card-head">
          <div>
            <h3 class="fin-card-title">🔭 Pronóstico de Liquidez a 13 Semanas (Runway)</h3>
            <span class="fin-card-sub">${esc(st.pronostico?.estimacion || "")}</span>
          </div>
          <span class="fin-badge">Saldo hoy: ${esc(fmtMoney(st.pronostico?.saldo_inicial))}</span>
        </div>
        <div class="fin-chart-wrap"><canvas class="fin-canvas-lg" id="finCanvasPronostico"></canvas></div>
      </section>

      <section class="fin-glass-card">
        <div class="fin-card-head">
          <h3 class="fin-card-title">⏳ Antigüedad de Cuentas por Cobrar (Aging)</h3>
          <span class="fin-badge warn">Total pendiente: ${esc(fmtMoney(ant.total))}</span>
        </div>
        <div class="fin-kpi-grid">
          <div class="fin-holo-kpi tone-emerald"><div class="fin-kpi-label">Vigente</div><div class="fin-kpi-value">${esc(fmtMoney(ant.tramos?.vigente))}</div></div>
          <div class="fin-holo-kpi"><div class="fin-kpi-label">1 – 30 días</div><div class="fin-kpi-value">${esc(fmtMoney(ant.tramos?.["1_30"]))}</div></div>
          <div class="fin-holo-kpi tone-amber"><div class="fin-kpi-label">31 – 60 días</div><div class="fin-kpi-value">${esc(fmtMoney(ant.tramos?.["31_60"]))}</div></div>
          <div class="fin-holo-kpi tone-rose"><div class="fin-kpi-label">61+ días</div><div class="fin-kpi-value">${esc(fmtMoney(ant.tramos?.["61_mas"]))}</div></div>
        </div>
      </section>
    </div>

    <div class="fin-grid-2">
      <section class="fin-glass-card">
        <h3 class="fin-card-title">🎯 Control Presupuestario por Partida</h3>
        ${st.canEdit ? `
          <form id="finPresForm" class="fin-form-grid fin-my-sm">
            <label>Mes<input type="month" name="periodo" class="fin-input" value="${esc(todayISO().slice(0, 7))}" required /></label>
            <label>Cuenta de gasto<select name="cuenta_id" class="fin-select">${optsGasto}</select></label>
            <label>Tope mensual ($)<input type="number" step="0.01" min="0.01" name="monto" class="fin-input" required /></label>
            <div class="fin-hero-actions"><button type="submit" class="fin-btn">Guardar tope</button></div>
          </form>` : ""}
        <div class="fin-table-wrap">
          <table class="fin-table">
            <thead><tr><th>Período</th><th>Cuenta</th><th class="r">Presupuesto</th><th class="r">Ejecutado</th><th>Desviación (real − plan)</th><th>Ejecución</th><th></th></tr></thead>
            <tbody>
              ${st.presupuestos.map((p) => `
                <tr>
                  <td class="fin-mono">${esc(p.periodo)}</td>
                  <td>${esc(p.cuenta_codigo)} · ${esc(p.cuenta_nombre)}</td>
                  <td class="r fin-mono">${esc(fmtMoney(p.monto))}</td>
                  <td class="r fin-mono">${esc(fmtMoney(p.actual))}</td>
                  <td>${(() => {const v=budgetVariance(p.actual,p.monto);return v ? `${esc(fmtMoney(v.difference))} · ${v.percent===null ? "N/A: plan cero" : esc(fmtPct(v.percent))}` : "Sin datos";})()}</td>
                  <td><progress class="fin-prog" max="${esc(Math.max(1, Number(p.monto) || 1))}" value="${esc(Math.min(Number(p.monto) || 1, Math.max(0, Number(p.actual) || 0)))}"></progress></td>
                  <td>${st.canEdit ? `<button type="button" class="fin-btn-mini" data-del-pres="${esc(p.id)}">✕</button>` : ""}</td>
                </tr>`).join("") || `<tr><td colspan="7" class="fin-card-sub">Sin presupuestos configurados.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>

      <section class="fin-glass-card">
        <h3 class="fin-card-title">🔁 Compromisos y Gastos Recurrentes</h3>
        ${st.canEdit ? `
          <form id="finRecForm" class="fin-form-grid fin-my-sm">
            <label>Concepto<input type="text" name="nombre" class="fin-input" placeholder="Ej. Arrendamiento, ETECSA…" required /></label>
            <label>Monto<input type="number" step="0.01" min="0.01" name="monto" class="fin-input" required /></label>
            <label>Moneda<select name="moneda" class="fin-select"><option value="USD">USD</option><option value="CUP">CUP</option><option value="EUR">EUR</option></select></label>
            <label>Frecuencia<select name="frecuencia" class="fin-select"><option value="MENSUAL">Mensual</option><option value="QUINCENAL">Quincenal</option><option value="SEMANAL">Semanal</option><option value="TRIMESTRAL">Trimestral</option><option value="ANUAL">Anual</option></select></label>
            <label>Próximo pago<input type="date" name="proximo" class="fin-input" value="${esc(todayISO())}" required /></label>
            <div class="fin-hero-actions"><button type="submit" class="fin-btn">Añadir compromiso</button></div>
          </form>` : ""}
        <div class="fin-table-wrap">
          <table class="fin-table">
            <thead><tr><th>Concepto</th><th>Frecuencia</th><th>Próximo</th><th class="r">Importe</th><th></th></tr></thead>
            <tbody>
              ${st.recurrentes.map((r) => `
                <tr>
                  <td>${esc(r.nombre)}</td>
                  <td>${esc(r.frecuencia)}</td>
                  <td class="fin-mono">${esc(r.proximo)}</td>
                  <td class="r fin-mono">${esc(r.monto)} ${esc(r.moneda)}</td>
                  <td>${st.canEdit ? `<button type="button" class="fin-btn-mini" data-del-rec="${esc(r.id)}">✕</button>` : ""}</td>
                </tr>`).join("") || `<tr><td colspan="5" class="fin-card-sub">Sin gastos recurrentes activos.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

function renderLibroDiario() {
  return `
    <section class="fin-glass-card">
      <div class="fin-card-head">
        <div>
          <h3 class="fin-card-title">📒 Libro Diario General Auditado (${esc(st.asientos.length)} asientos)</h3>
          <span class="fin-card-sub">Protegido por bloqueo de días cerrados y reversión trazable NCIF/NIIF</span>
        </div>
      </div>
      ${st.asientos.map((a) => `
        <article class="fin-glass-card fin-mb-sm">
          <div class="fin-card-head">
            <div>
              <span class="fin-mono"><b>#${esc(a.id)}</b> · ${esc(a.fecha)}</span>
              <span class="fin-badge">${esc(a.origen || "MANUAL")}</span>
              ${a.reversado_por ? `<span class="fin-badge warn">Reversado por #${esc(a.reversado_por)}</span>` : ""}
              ${a.reversa_a ? `<span class="fin-badge">Reversión del asiento #${esc(a.reversa_a)}</span>` : ""}
              <div class="fin-mt-xs"><b>${esc(a.descripcion || "Comprobante contable")}</b></div>
            </div>
            <div class="fin-hero-actions">
              <span class="fin-card-sub">por ${esc(a.created_by || "sistema")}</span>
              ${st.canEdit && !a.reversado_por ? `<button type="button" class="fin-btn-mini" data-rev-asiento="${esc(a.id)}">↩ Reversar</button>` : ""}
            </div>
          </div>
          <div class="fin-table-wrap">
            <table class="fin-table">
              <thead><tr><th>Código</th><th>Cuenta</th><th>Centro</th><th class="r">Debe</th><th class="r">Haber</th></tr></thead>
              <tbody>
                ${(a.lineas || []).map((l) => `
                  <tr>
                    <td class="fin-mono">${esc(l.codigo)}</td>
                    <td>${esc(l.cuenta_nombre || l.cuenta)}</td>
                    <td>${esc(l.centro_codigo || "—")}</td>
                    <td class="r fin-mono">${l.debe ? esc(fmtMoney(l.debe)) : "—"}</td>
                    <td class="r fin-mono">${l.haber ? esc(fmtMoney(l.haber)) : "—"}</td>
                  </tr>`).join("")}
              </tbody>
            </table>
          </div>
        </article>`).join("") || `<p class="fin-card-sub">No hay asientos en el período seleccionado. Use «⚡ Captura Inteligente» o «🔄 Sincronizar POS».</p>`}
    </section>
  `;
}

function renderTransfermovil() {
  const ownAccounts = st.bankRefs?.own_accounts || [];
  const beneficiaries = st.bankRefs?.beneficiaries || [];
  const accountRow = (x, own, rowNo) => {
    const revealed = st.revealedBankRefs?.[x.id] || null;
    const title = own ? (x.alias || "Cuenta propia") : (x.display_name || "Beneficiario");
    const number = revealed?.account_number || x.masked_account || `•••• ${x.last4 || "????"}`;
    const mobile = revealed ? (own ? revealed.notification_mobile : revealed.mobile) : "";
    return `<tr>
      <td>${rowNo}</td>
      <td class="fin-mono">${esc(x.id)}</td>
      <td>${own ? "Cuenta propia" : "Beneficiario"}</td>
      <td><b>${esc(title)}</b></td>
      <td class="fin-mono fin-bank-number">${esc(number)}</td>
      <td>${own ? esc(x.currency || "No indicada") : "—"}</td>
      <td>${own ? esc(x.branch || "—") : "—"}</td>
      <td class="fin-mono">${revealed ? esc(mobile || "—") : "Oculto"}</td>
      <td>${st.canEdit ? `<div class="fin-bank-actions"><button type="button" class="fin-btn-mini" data-fin-act="${revealed ? "tm-hide" : "tm-reveal"}" data-bank-id="${esc(x.id)}" aria-label="${revealed ? "Ocultar" : "Mostrar"} número para ${esc(title)}" title="${revealed ? "Ocultar número" : "Mostrar número"}">${revealed ? "🙈" : "👁"}</button>${own ? `<button type="button" class="fin-btn-mini" data-fin-act="tm-invoice" data-bank-id="${esc(x.id)}" aria-label="Copiar bloque para factura de ${esc(title)}" title="Copiar bloque para factura">🧾</button>` : `<button type="button" class="fin-btn-mini" data-fin-act="tm-copy-number" data-bank-id="${esc(x.id)}" aria-label="Copiar número de ${esc(title)}" title="Copiar número">📋</button>`}<button type="button" class="fin-btn-mini" data-fin-act="tm-edit" data-bank-id="${esc(x.id)}" aria-label="Editar ${esc(title)}" title="Editar">✏️</button><button type="button" class="fin-btn-mini danger" data-fin-act="tm-delete" data-bank-id="${esc(x.id)}" aria-label="Eliminar ${esc(title)}" title="Eliminar">🗑️</button></div>` : "—"}</td>
    </tr>`;
  };
  const refsRows = [
    ...ownAccounts.map((x, i) => accountRow(x, true, i + 1)),
    ...beneficiaries.map((x, i) => accountRow(x, false, ownAccounts.length + i + 1)),
  ].join("");
  const preview = st.transferPreview;
  const totalRefs = ownAccounts.length + beneficiaries.length;
  const bankEdit = st.bankEdit;
  const editingOwn = bankEdit?.kind === "own_card";
  const bankEditor = bankEdit ? `<section class="fin-bank-editor" aria-labelledby="finBankEditorTitle">
    <div class="fin-card-head"><h4 class="fin-card-title" id="finBankEditorTitle">${bankEdit.id ? "✏️ Editar registro bancario" : "＋ Añadir registro bancario"}</h4><button type="button" class="fin-btn-mini" data-fin-act="tm-edit-cancel" aria-label="Cerrar edición">✕</button></div>
    <form id="finBankRecordForm" class="fin-form-grid">
      <label>Tipo de registro<select id="finBankRecordKind" class="fin-select" ${bankEdit.id ? "disabled" : ""}><option value="own_card" ${editingOwn ? "selected" : ""}>Cuenta propia</option><option value="beneficiary" ${!editingOwn ? "selected" : ""}>Beneficiario</option></select></label>
      ${editingOwn ? `<label>Alias<input class="fin-input" data-bank-field="alias" maxlength="160" value="${esc(bankEdit.alias || "")}" /></label>
        <label>Número de cuenta<input class="fin-input fin-mono" data-bank-field="account_number" inputmode="numeric" autocomplete="off" maxlength="16" pattern="[0-9]{16}" value="${esc(bankEdit.account_number || "")}" required /></label>
        <label>Moneda<select class="fin-select" data-bank-field="currency"><option value="CUP" ${bankEdit.currency === "CUP" ? "selected" : ""}>CUP</option><option value="USD" ${bankEdit.currency === "USD" ? "selected" : ""}>USD</option><option value="MLC" ${bankEdit.currency === "MLC" ? "selected" : ""}>MLC</option><option value="EUR" ${bankEdit.currency === "EUR" ? "selected" : ""}>EUR</option></select></label>
        <label>Sucursal<input class="fin-input" data-bank-field="branch" maxlength="40" value="${esc(bankEdit.branch || "")}" /></label>
        <label>Móvil de notificación<input class="fin-input" data-bank-field="notification_mobile" inputmode="tel" maxlength="32" value="${esc(bankEdit.notification_mobile || "")}" /></label>` : `<label>Nombre del beneficiario<input class="fin-input" data-bank-field="display_name" maxlength="160" value="${esc(bankEdit.display_name || "")}" /></label>
        <label>Número de cuenta<input class="fin-input fin-mono" data-bank-field="account_number" inputmode="numeric" autocomplete="off" maxlength="20" pattern="[0-9]{8,20}" value="${esc(bankEdit.account_number || "")}" required /></label>
        <label>Móvil de contacto<input class="fin-input" data-bank-field="mobile" inputmode="tel" maxlength="32" value="${esc(bankEdit.mobile || "")}" /></label>`}
      ${bankEdit.id ? `<p class="fin-card-sub" role="note">El número se carga mediante un revelado auditado para poder editarlo.</p>` : ""}
      <div class="fin-hero-actions"><button type="submit" class="fin-btn emerald">💾 Guardar cambios</button><button type="button" class="fin-btn ghost" data-fin-act="tm-edit-cancel">Cancelar</button></div>
    </form>
  </section>` : "";
  const bankDirectory = `
    <section class="fin-bank-directory" aria-labelledby="finBankDirectoryTitle">
      <div class="fin-card-head">
        <div><h3 class="fin-card-title" id="finBankDirectoryTitle">🏦 Cuentas Transfermóvil · Importar / Exportar</h3>
          <span class="fin-card-sub">${ownAccounts.length} cuenta(s) propia(s) · ${beneficiaries.length} beneficiario(s). Números ocultos por defecto.</span></div>
      </div>
      <p class="fin-card-sub" role="note">Cada revelado y exportación queda auditado; no se guardan números en la bitácora. El estado de revelado se conserva por cuenta mientras la vista está abierta y se borra al recargar. Al revelar se muestran también los contactos importados. NovaGest cifra los registros en el servidor y no procesa SMS, PIN, claves ni códigos.</p>
      ${st.canEdit ? `<div class="fin-bank-toolbar">
        <input id="finTransferFile" type="file" accept=".trm,.txt,.json,application/json,text/plain" hidden />
        <button type="button" class="fin-btn" data-fin-act="tm-add">＋ Añadir cuenta</button>
        <button type="button" class="fin-btn ghost" data-fin-act="tm-select">⬆ Seleccionar respaldo .TRM / JSON</button>
        <button type="button" class="fin-btn danger" data-fin-act="tm-delete-all" ${totalRefs ? "" : "disabled"} aria-label="Eliminar todos los datos Transfermóvil" title="Eliminar todos los datos Transfermóvil">🗑️ Eliminar todos</button>
        <button type="button" class="fin-btn ghost" data-fin-act="tm-export-trm">⬇ Exportar .TRM</button>
        <button type="button" class="fin-btn ghost" data-fin-act="tm-export">⬇ Exportar JSON privado</button>
        <button type="button" class="fin-btn ghost" data-fin-act="tm-reveal-all">👁 Mostrar todos los números</button>
        <button type="button" class="fin-btn ghost" data-fin-act="tm-hide-all">🙈 Ocultar todos</button>
      </div><p class="fin-card-sub">El .TRM de salida es un archivo de intercambio NovaGest con estructura JSON, no un respaldo oficial emitido por Transfermóvil.</p>` : `<p class="fin-card-sub">Directorio oculto para este rol; solicita acceso financiero al Administrador.</p>`}
      ${st.canEdit && ownAccounts.length ? `<label class="fin-inline-field">Referencia de factura (opcional)<input class="fin-input" id="finInvoiceRef" maxlength="80" value="${esc(st.invoiceReference || "")}" placeholder="Ej. Factura 104" /></label><p class="fin-card-sub">En cada cuenta propia, «Copiar bloque para factura» revela esa cuenta puntualmente, audita el acceso y copia los datos listos para pegar. No crea ni certifica una factura fiscal.</p>` : ""}
      ${preview ? `<div class="banner info mt12" role="status"><b>Vista previa — sin guardar</b><br>${preview.own_accounts.length} cuenta(s) propia(s), ${preview.beneficiaries.length} beneficiario(s); ${preview.unreadable || 0} fila(s) omitida(s).<br>Se combinarán con los datos actuales; los duplicados se conservarán sin sobrescribir.<div class="fin-hero-actions mt8"><button type="button" class="fin-btn emerald" data-fin-act="tm-import-confirm">Confirmar importación</button><button type="button" class="fin-btn ghost" data-fin-act="tm-import-cancel">Cancelar</button></div></div>` : ""}
      ${bankEditor}
      <div class="fin-table-wrap fin-bank-table-wrap"><table class="fin-table fin-bank-table">
        <thead><tr><th>No.</th><th>ID</th><th>Tipo</th><th>Alias / beneficiario</th><th>Número de la cuenta</th><th>Moneda</th><th>Sucursal</th><th>Móvil / contacto</th><th>Acciones</th></tr></thead>
        <tbody>${refsRows || `<tr><td colspan="9" class="fin-card-sub">No hay cuentas importadas todavía.</td></tr>`}</tbody>
      </table></div>
      ${st.invoiceCopyFallback && st.revealedBankRefs?.[st.invoiceCopyFallback.id] ? `<pre class="fin-copy-fallback" role="status">${esc(st.invoiceCopyFallback.text)}</pre>` : ""}
    </section>`;
  return bankDirectory;
}

function renderCatalogoYQr() {
  const cfg = st.qr || {};
  return `
    <div class="fin-grid-2">
      <section class="fin-glass-card">
        <div class="fin-card-head">
          <div>
            <h3 class="fin-card-title">🗂️ Plan de Cuentas Dual (NCIF Cuba + NIIF Internacional)</h3>
            <span class="fin-card-sub">${esc(st.cuentas.length)} cuentas registradas</span>
          </div>
          ${st.canEdit ? `<button type="button" class="fin-btn ghost" data-fin-act="apply-template">⚡ Fusionar Catálogo Estándar Dual</button>` : ""}
        </div>
        ${st.canEdit ? `
          <form id="finCuentaForm" class="fin-form-grid fin-mb-sm">
            <label>Código<input type="text" name="codigo" class="fin-input fin-mono" placeholder="Ej. 520109" required /></label>
            <label>Nombre<input type="text" name="nombre" class="fin-input" placeholder="Nombre de la cuenta" required /></label>
            <label>Naturaleza
              <select name="naturaleza" class="fin-select">
                <option value="ACTIVO">ACTIVO</option><option value="PASIVO">PASIVO</option><option value="PATRIMONIO">PATRIMONIO</option>
                <option value="INGRESO">INGRESO</option><option value="COSTO">COSTO</option><option value="GASTO">GASTO</option>
              </select>
            </label>
            <label>Tipo de costo
              <select name="tipo_costo" class="fin-select">
                <option value="">No aplica</option><option value="FIJO">FIJO</option><option value="VARIABLE">VARIABLE</option>
              </select>
            </label>
            <div class="fin-hero-actions"><button type="submit" class="fin-btn">＋ Crear cuenta</button></div>
          </form>` : ""}
        <div class="fin-table-wrap">
          <table class="fin-table">
            <thead><tr><th>Código</th><th>Nombre</th><th>Naturaleza</th><th>${esc(COLUMNA_TIPO_COSTO.titulo)}</th><th>Elemento NCIF</th></tr></thead>
            <tbody>
              ${st.cuentas.filter((c) => c.activa !== 0).map((f) => `
                <tr>
                  <td class="fin-mono">${esc(f.codigo)}</td>
                  <td>${esc(f.nombre)}</td>
                  <td><span class="fin-badge">${esc(f.naturaleza)}</span></td>
                  <td>${COLUMNA_TIPO_COSTO.render(f)}</td>
                  <td>${esc(f.elemento_ncif || "—")}</td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </section>

      <section class="fin-glass-card">
        <div class="fin-card-head">
          <div>
            <h3 class="fin-card-title">🔐 Solicitudes de cobro QR firmadas · ECDSA P-256</h3>
            <span class="fin-card-sub">La firma detecta alteraciones del contenido emitido por NovaGest; no constituye una integración ni una confirmación bancaria.</span>
          </div>
          <span class="fin-badge ok">ECDSA-P256</span>
        </div>
        <p class="fin-card-sub" role="note">NovaGest no se conecta a Transfermóvil ni ENZONA, no inicia transferencias y no recibe confirmaciones de pago. Verifica el abono en la aplicación o cuenta bancaria oficial antes de registrar el cobro. No cargues aquí claves, PIN, códigos SMS ni credenciales bancarias.</p>
        ${st.canEdit ? `
          <form id="finQrConfigForm" class="fin-form-grid fin-mb-sm">
            <label>Titular oficial<input type="text" name="titular" class="fin-input" value="${esc(cfg.titular || "")}" required /></label>
            <label>Banco / canal de cobro (referencia)<input type="text" name="banco" class="fin-input" value="${esc(cfg.banco || "")}" required /></label>
            <label>Número de Cuenta / Tarjeta / Alias<input type="text" name="cuenta" class="fin-input fin-mono" value="${esc(cfg.cuenta || "")}" required /></label>
            <label>Moneda base<select name="moneda" class="fin-select">${["USD", "CUP", "MLC", "EUR"].map((m) => `<option value="${m}" ${(cfg.moneda || "USD") === m ? "selected" : ""}>${m}</option>`).join("")}</select></label>
            <label>Referencia fija<input type="text" name="referencia" class="fin-input" value="${esc(cfg.referencia || "")}" /></label>
            <div class="fin-hero-actions"><button type="submit" class="fin-btn">💾 Guardar datos de cobro</button></div>
          </form>` : ""}

        <form id="finQrEmitirForm" class="fin-form-grid">
          <label>Monto a cobrar (opcional)<input type="number" step="0.01" min="0" name="monto" class="fin-input" placeholder="Monto libre" /></label>
          <label>Concepto del cobro<input type="text" name="concepto" class="fin-input" placeholder="Ej. Pedido #402" /></label>
          <div class="fin-hero-actions"><button type="submit" class="fin-btn emerald">🔐 Emitir QR Firmado ECC</button></div>
        </form>

        ${st.qrPago ? `
          <div class="fin-ecc-footer fin-mt-sm">
            <div class="fin-qr-box" id="finQrSvgBox"></div>
            <div class="fin-qr-meta">
              <div class="fin-badge ok">✓ Token Firmado ECDSA-P256-SHA256</div>
              <p class="fin-card-sub fin-break-all"><a href="${esc(st.qrPago.url)}" target="_blank" rel="noopener" class="fin-back-link">${esc(st.qrPago.url)}</a></p>
            </div>
          </div>` : ""}
      </section>
    </div>
  `;
}

/* ======================================================================
   EXPORTACIÓN LIMPIA DE DOSSIER FINANCIERO FIRMADO (PDF / DOC / CSV-XLSX)
   ====================================================================== */

async function copiarTextoPortapapeles(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(String(text));
      return true;
    }
  } catch { /* En HTTP/LAN el navegador puede bloquear Clipboard API; probar selección clásica. */ }
  if (typeof document.execCommand !== "function" || !document.body) return false;
  const active = document.activeElement;
  const buffer = document.createElement("textarea");
  buffer.className = "fin-copy-buffer";
  buffer.readOnly = true;
  buffer.setAttribute("aria-hidden", "true");
  buffer.value = String(text);
  document.body.appendChild(buffer);
  buffer.select();
  let copied = false;
  try { copied = document.execCommand("copy"); } catch { copied = false; }
  buffer.remove();
  active?.focus?.();
  return copied;
}

function exportarDocumentoLimpio() {
  const d = st.dossier;
  if (!d) return;
  const bg = d.balance || {};
  const er = d.resultados || {};
  const fe = d.flujo_efectivo || {};
  const sello = d.sello_ecc || {};
  const docHtml = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Dossier Financiero Oficial NovaGest</title></head>
  <body>
    <h1>Dossier Económico y Financiero Oficial · NovaGest</h1>
    <p><b>Período:</b> ${esc(d.desde)} al ${esc(d.hasta)} · <b>Marco:</b> ${esc(d.perfil?.marco)} (${esc(d.perfil?.entidad_info?.etiqueta || "")})</p>
    <h2>1. Estado de Situación Financiera (Balance General)</h2>
    <table border="1" cellspacing="0" cellpadding="6">
      <tr><th>Concepto</th><th>Importe (USD)</th></tr>
      <tr><td>Activo Corriente</td><td>${esc(fmtMoney(bg.total_activos_corrientes))}</td></tr>
      <tr><td>Activo No Corriente</td><td>${esc(fmtMoney(bg.total_activos_no_corrientes))}</td></tr>
      <tr><td><b>TOTAL ACTIVOS</b></td><td><b>${esc(fmtMoney(bg.total_activos))}</b></td></tr>
      <tr><td>Total Pasivos</td><td>${esc(fmtMoney(bg.total_pasivos))}</td></tr>
      <tr><td>Total Patrimonio Neto</td><td>${esc(fmtMoney(bg.total_patrimonio))}</td></tr>
      <tr><td><b>TOTAL PASIVO + PATRIMONIO</b></td><td><b>${esc(fmtMoney(bg.total_pasivos_patrimonio))}</b></td></tr>
    </table>
    <h2>2. Estado de Rendimiento Financiero (NIIF / NCIF)</h2>
    <table border="1" cellspacing="0" cellpadding="6">
      <tr><td>Ingresos Operacionales</td><td>${esc(fmtMoney(er.ingresos))}</td></tr>
      <tr><td>Costo de Ventas</td><td>${esc(fmtMoney(er.costos))}</td></tr>
      <tr><td>Utilidad Bruta</td><td>${esc(fmtMoney(er.utilidad_bruta))}</td></tr>
      <tr><td>EBITDA</td><td>${esc(fmtMoney(er.ebitda))}</td></tr>
      <tr><td>Utilidad Antes de Impuestos</td><td>${esc(fmtMoney(er.utilidad))}</td></tr>
      <tr><td>Utilidad después de impuesto s/ utilidades</td><td><b>${esc(fmtMoney(er.utilidad_despues_impuestos))}</b></td></tr>
    </table>
    <h2>3. Flujo de Efectivo y Bancarización</h2>
    <p>Flujo Operativo: ${esc(fmtMoney(fe.operacion?.flujo_neto))} · Efectivo Final: ${esc(fmtMoney(fe.efectivo_final))} (${esc(fmtPct(fe.indice_bancarizacion_pct))} Bancarizado)</p>
    <hr>
    <p><small>Sello Criptográfico ${esc(sello.algoritmo)} (${esc(sello.curva)}) · SHA-256: ${esc(sello.sha256)} · Emitido: ${esc(sello.emitidoIso)}</small></p>
  </body></html>`;
  const blob = new Blob(["\ufeff" + docHtml], { type: "application/msword;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Dossier_Financiero_NovaGest_${d.hasta}.doc`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function exportarCsvEjecutivo() {
  const d = st.dossier;
  if (!d) return;
  const bg = d.balance || {};
  const er = d.resultados || {};
  const fe = d.flujo_efectivo || {};
  const filas = [
    ["SECCION", "CONCEPTO", "MONTO_USD"],
    ["BALANCE", "Activo Corriente", bg.total_activos_corrientes],
    ["BALANCE", "Activo No Corriente", bg.total_activos_no_corrientes],
    ["BALANCE", "Total Activos", bg.total_activos],
    ["BALANCE", "Total Pasivos", bg.total_pasivos],
    ["BALANCE", "Total Patrimonio", bg.total_patrimonio],
    ["RESULTADOS", "Ingresos Operacionales", er.ingresos],
    ["RESULTADOS", "Costo de Ventas", er.costos],
    ["RESULTADOS", "EBITDA", er.ebitda],
    ["RESULTADOS", "Utilidad Antes de Impuestos", er.utilidad],
    ["RESULTADOS", "Utilidad después de impuesto s/ utilidades", er.utilidad_despues_impuestos],
    ["FLUJO_EFECTIVO", "Flujo Operacion", fe.operacion?.flujo_neto],
    ["FLUJO_EFECTIVO", "Efectivo Final", fe.efectivo_final],
    ["BANCARIZACION", "Indice Bancarizacion %", fe.indice_bancarizacion_pct],
    ["SELLO_ECC", "SHA256", d.sello_ecc?.sha256 || ""],
  ];
  const csv = "\ufeff" + filas.map((r) => r.map((v) => csvCell(v)).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Estados_Financieros_NovaGest_${d.hasta}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ======================================================================
   RENDERIZADO PRINCIPAL Y ENLACE DE EVENTOS
   ====================================================================== */

function pintarVista() {
  if (!st.root) return;
  st.palette = leerPaletaGlobal();
  const perfil = st.dossier?.perfil || {};
  const marcoBadge = perfil.marco === "CUBA_NCIF"
    ? "🇨🇺 NCIF Cuba · ONAT · BCC"
    : perfil.marco === "NIIF_GLOBAL"
      ? "🌐 NIIF / IFRS Internacional"
      : "⚡ Dual: NCIF Cuba + NIIF/IFRS";

  let contenidoTab = "";
  if (st.tab === "cockpit") contenidoTab = renderCockpitEjecutivo();
  else if (st.tab === "captura") contenidoTab = renderCapturaInteligente();
  else if (st.tab === "estados") contenidoTab = renderEstadosFinancieros();
  else if (st.tab === "impuestos") contenidoTab = renderImpuestosYBancarizacion();
  else if (st.tab === "ratios") contenidoTab = renderRatiosYEquilibrio();
  else if (st.tab === "planificacion") contenidoTab = renderPlanificacionYCaja();
  else if (st.tab === "diario") contenidoTab = renderLibroDiario();
  else if (st.tab === "transfermovil") contenidoTab = renderTransfermovil();
  else if (st.tab === "catalogo") contenidoTab = renderCatalogoYQr();
  else contenidoTab = renderCockpitEjecutivo();

  const html = `
    <section class="fin-cockpit ${st.boardroom ? "boardroom-mode" : ""}">
      <header class="fin-hero-bar">
        <div class="fin-hero-title-wrap">
          <div class="fin-eyebrow"><span class="fin-pulse-dot"></span> NOVAGEST · ${esc(st.palette.toUpperCase())} · ${esc(marcoBadge)}</div>
          <h2 class="fin-hero-title">Dirección Económica, Contable y Tributaria</h2>
          <p class="fin-hero-sub">${esc(perfil.entidad_info?.etiqueta || "MIPYME / Sociedad Comercial")} · Moneda funcional ${esc(perfil.moneda_funcional || "USD")} · Seguridad ECC P-256</p>
        </div>
        <div class="fin-hero-actions">
          ${st.canEdit ? `<button type="button" class="fin-btn emerald" data-fin-act="sync-pos" title="Contabiliza ventas y gastos operativos automáticamente">🔄 Sincronizar POS</button>` : ""}
          <button type="button" class="fin-btn ghost" data-fin-act="export-doc">⬇ Dossier .DOC</button>
          <button type="button" class="fin-btn ghost" data-fin-act="export-csv">⬇ Datos .CSV</button>
          <button type="button" class="fin-btn ghost" data-fin-act="print-pdf">🖨 PDF Firmado</button>
          <button type="button" class="fin-btn ghost" data-fin-act="boardroom">${st.boardroom ? "✕ Salir Sala" : "⛶ Sala de Juntas"}</button>
        </div>
      </header>

      <div class="fin-command-strip">
        <div class="fin-filter-group">
          <label>Desde <input type="date" id="finDesde" class="fin-input" value="${esc(st.desde)}" max="${esc(st.hasta || todayISO())}" /></label>
          <label>Hasta <input type="date" id="finHasta" class="fin-input" value="${esc(st.hasta)}" min="${esc(st.desde)}" max="${todayISO()}" /></label>
          <label>Centro
            <select id="finCentro" class="fin-select">
              <option value="">Consolidado general</option>
              ${st.centros.map((c) => `<option value="${esc(c.id)}" ${String(st.centro) === String(c.id) ? "selected" : ""}>${esc(c.codigo)} · ${esc(c.nombre)}</option>`).join("")}
            </select>
          </label>
          <button type="button" class="fin-btn" data-fin-act="reload">${st.cargando ? "Actualizando…" : "↻ Actualizar"}</button>
        </div>
        <div class="fin-filter-group">
          <button type="button" class="fin-btn-mini" data-preset="mes">Este mes</button>
          <button type="button" class="fin-btn-mini" data-preset="anio">Año actual</button>
          <button type="button" class="fin-btn-mini" data-preset="todo">Histórico</button>
        </div>
      </div>

      ${st.toast ? `<div class="fin-toast ${esc(st.toast.kind)}">${esc(st.toast.msg)}</div>` : ""}

      <nav class="fin-tabs-nav" aria-label="Secciones financieras">
        ${TABS.map(([k, l]) => `<button type="button" class="fin-tab-btn ${st.tab === k ? "on" : ""}" data-fin-tab="${esc(k)}">${esc(l)}</button>`).join("")}
      </nav>

      <div class="fin-tab-panel">${contenidoTab}</div>
    </section>
  `;

  setHtml(st.root, html);
  hidratarGraficosYQr();
}

function hidratarGraficosYQr() {
  if (!st.root || !st.dossier) return;
  const d = st.dossier;
  const er = d.resultados || {};
  const bg = d.balance || {};
  const fe = d.flujo_efectivo || {};
  const ev = er.evolucion || [];

  const spIng = st.root.querySelector('canvas[data-spark="ingresos"]');
  if (spIng) pintarSparkline(spIng, ev.map((x) => x.ingresos), "cyan");
  const spEb = st.root.querySelector('canvas[data-spark="ebitda"]');
  if (spEb) pintarSparkline(spEb, ev.map((x) => x.ebitda ?? x.utilidad), "emerald");
  const spNe = st.root.querySelector('canvas[data-spark="neta"]');
  if (spNe) pintarSparkline(spNe, ev.map((x) => x.utilidad), er.utilidad >= 0 ? "emerald" : "rose");

  const cvWf = st.root.querySelector("#finCanvasWaterfall");
  if (cvWf) pintarWaterfall(cvWf, er, d.impuestos);

  const cvSk = st.root.querySelector("#finCanvasSankey");
  if (cvSk) pintarSankey(cvSk, d.sankey);

  const gLiq = st.root.querySelector("#finGaugeLiq");
  if (gLiq) {
    const rLiq = st.ratios.find((r) => r.nombre === "Liquidez corriente")?.valor;
    pintarGaugeNeon(gLiq, rLiq == null ? 100 : Math.min(100, (rLiq / 2.5) * 100), rLiq == null ? "∞" : `${Number(rLiq).toFixed(2)}x`, "cyan");
  }
  const gEb = st.root.querySelector("#finGaugeEbitda");
  if (gEb) pintarGaugeNeon(gEb, Math.max(0, er.margen_ebitda_pct || 0), fmtPct(er.margen_ebitda_pct), "emerald");

  const gBanc = st.root.querySelector("#finGaugeBanc");
  if (gBanc) pintarGaugeNeon(gBanc, fe.indice_bancarizacion_pct || 0, fmtPct(fe.indice_bancarizacion_pct), "violet");

  const gSolv = st.root.querySelector("#finGaugeSolv");
  if (gSolv) {
    const aut = bg.total_activos > 0 ? (bg.total_patrimonio / bg.total_activos) * 100 : 0;
    pintarGaugeNeon(gSolv, Math.max(0, aut), fmtPct(aut), aut >= 40 ? "emerald" : "amber");
  }

  const cvPron = st.root.querySelector("#finCanvasPronostico");
  if (cvPron) pintarCurvaPronostico(cvPron, st.pronostico?.periodos || []);

  const qrBox = st.root.querySelector("#finQrSvgBox");
  if (qrBox && st.qrPago?.url) {
    try {
      const qr = qrcode(0, "M");
      qr.addData(st.qrPago.url);
      qr.make();
      setHtml(qrBox, qr.createSvgTag({ scalable: true, margin: 2 }));
    } catch { /* ignore */ }
  }
}

function enlazarDelegacion(root) {
  if (root._finBound) return;
  root._finBound = true;

  root.addEventListener("click", async (ev) => {
    const btn = ev.target.closest("button");
    if (!btn) return;
    st.toast = null;

    if (btn.dataset.finTab) {
      st.tab = btn.dataset.finTab;
      pintarVista();
      return;
    }
    if (btn.dataset.subEstado) {
      st.subEstado = btn.dataset.subEstado;
      pintarVista();
      return;
    }
    if (btn.dataset.capMode) {
      st.modoCaptura = btn.dataset.capMode;
      pintarVista();
      return;
    }
    if (btn.dataset.preset) {
      const pr = btn.dataset.preset;
      st.hasta = todayISO();
      st.desde = pr === "mes" ? inicioMesISO() : pr === "anio" ? inicioAnioISO() : "2020-01-01";
      await recargarDatos();
      return;
    }
    if (btn.dataset.smartPick) {
      st.smartSelected = btn.dataset.smartPick;
      st.smartPreview = null;
      pintarVista();
      return;
    }
    if (btn.dataset.cmdSample) {
      st.cmdText = btn.dataset.cmdSample;
      pintarVista();
      return;
    }
    if (btn.dataset.delLn != null) {
      st.lineasManuales.splice(Number(btn.dataset.delLn), 1);
      pintarVista();
      return;
    }
    if (btn.dataset.verMayor) {
      st.mayorCuentaId = btn.dataset.verMayor;
      const r = await api(`/fin/libro-mayor?cuenta=${encodeURIComponent(st.mayorCuentaId)}&${qsRango()}`);
      if (!r.error) st.mayor = r;
      pintarVista();
      return;
    }
    if (btn.dataset.revAsiento) {
      const id = btn.dataset.revAsiento;
      if (!window.confirm(`¿Reversar el asiento #${id}? Se creará un comprobante de reversión y el original quedará marcado; no se puede deshacer.`)) return;
      const entrada = window.prompt("Indique el motivo de la reversión (obligatorio, máximo 500 caracteres):");
      if (entrada === null) return;
      const motivo = entrada.trim();
      if (!motivo || Array.from(motivo).length > 500) return aviso("Indique un motivo de 1 a 500 caracteres.", "err");
      const r = await api(`/fin/asientos/${id}/reversar`, { method: "POST", body: { fecha: todayISO(), motivo } });
      if (r.error) return aviso(r.error, "err");
      aviso(`Asiento #${id} reversado mediante comprobante #${r.id}.`, "ok");
      await recargarDatos();
      return;
    }
    if (btn.dataset.delPres) {
      if (!window.confirm("¿Eliminar este presupuesto? La acción quedará auditada.")) return;
      await api(`/fin/presupuestos/${btn.dataset.delPres}`, { method: "DELETE" });
      await recargarDatos();
      return;
    }
    if (btn.dataset.delRec) {
      if (!window.confirm("¿Eliminar este gasto recurrente? La acción quedará auditada.")) return;
      await api(`/fin/recurrentes/${btn.dataset.delRec}`, { method: "DELETE" });
      await recargarDatos();
      return;
    }

    const act = btn.dataset.finAct;
    if (!act) return;
    if (act === "tm-add") {
      st.bankEdit = { kind: "own_card", alias: "", account_number: "", currency: "CUP", branch: "", notification_mobile: "", display_name: "", mobile: "" };
      pintarVista();
      root.querySelector("#finBankRecordForm")?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
      return;
    }
    if (act === "tm-edit-cancel") {
      st.bankEdit = null;
      pintarVista();
      return;
    }
    if (act === "tm-edit") {
      const id = btn.dataset.bankId;
      const response = await api(`/fin/bank-references/${encodeURIComponent(id)}/reveal`);
      if (response.error) return aviso(response.error, "err");
      st.bankEdit = {
        id, kind: response.kind, account_number: response.account_number || "",
        alias: response.alias || "", currency: response.currency || "CUP", branch: response.branch || "",
        notification_mobile: response.notification_mobile || "", display_name: response.display_name || "", mobile: response.mobile || "",
      };
      pintarVista();
      return;
    }
    if (act === "tm-delete") {
      const id = btn.dataset.bankId;
      const item = [...(st.bankRefs?.own_accounts || []), ...(st.bankRefs?.beneficiaries || [])].find((x) => x.id === id);
      if (!item) return aviso("Cuenta o beneficiario no encontrado.", "err");
      const title = item.alias || item.display_name || "registro bancario";
      if (!window.confirm(`¿Eliminar «${title}»? La acción quedará auditada y no se puede deshacer desde aquí.`)) return;
      const response = await api(`/fin/bank-references/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (response.error) return aviso(response.error, "err");
      st.bankEdit = null;
      await recargarDatos();
      aviso("Registro eliminado de forma auditada.", "ok");
      return;
    }
    if (act === "tm-delete-all") {
      const count = (st.bankRefs?.own_accounts || []).length + (st.bankRefs?.beneficiaries || []).length;
      if (!count) return aviso("No hay datos bancarios para eliminar.", "");
      if (!window.confirm(`Se eliminarán ${count} cuenta(s) y beneficiario(s) de la base de datos. Esta acción no se puede deshacer desde el directorio. ¿Continuar?`)) return;
      if (!window.confirm("Confirma por segunda vez el borrado de TODOS los datos de Cuentas Transfermóvil.")) return;
      const response = await api("/fin/bank-references", { method: "DELETE" });
      if (response.error) return aviso(response.error, "err");
      st.bankEdit = null;
      await recargarDatos();
      aviso(`${response.deleted || 0} registro(s) bancario(s) eliminados de forma auditada.`, "ok");
      return;
    }
    if (act === "tm-hide-all") {
      st.bankRevealGeneration += 1;
      st.revealedBankRefs = {};
      st.invoiceCopyFallback = null;
      pintarVista();
      aviso("Todos los números quedaron ocultos.", "ok");
      return;
    }
    if (act === "tm-reveal-all") {
      const refs = [...(st.bankRefs?.own_accounts || []), ...(st.bankRefs?.beneficiaries || [])];
      if (!refs.length) return aviso("No hay cuentas ni beneficiarios para mostrar.", "");
      const pending = refs.filter((x) => !st.revealedBankRefs?.[x.id]);
      if (!pending.length) return aviso("Todos los números ya están revelados.", "ok");
      if (!window.confirm(`Se mostrarán ${pending.length} número(s) completo(s). Cada cuenta se revelará y auditará individualmente. ¿Continuar?`)) return;
      const generation = ++st.bankRevealGeneration;
      let revealedCount = 0;
      let failedCount = 0;
      for (let i = 0; i < pending.length; i += 8) {
        if (generation !== st.bankRevealGeneration) return;
        const batch = pending.slice(i, i + 8);
        await Promise.all(batch.map(async (x) => {
          const response = await api(`/fin/bank-references/${encodeURIComponent(x.id)}/reveal`);
          if (generation !== st.bankRevealGeneration) return;
          if (response.error || (!response.account_number && !response.mobile)) {
            failedCount += 1;
            return;
          }
          st.revealedBankRefs[x.id] = response;
          revealedCount += 1;
        }));
      }
      if (generation !== st.bankRevealGeneration) return;
      st.invoiceCopyFallback = null;
      pintarVista();
      const summary = `${revealedCount} número(s) revelado(s) y guardados por cuenta${failedCount ? `; ${failedCount} no se pudieron mostrar` : ""}. Ocúltalos al terminar.`;
      aviso(summary, failedCount ? "" : "ok");
      return;
    }
    if (act === "tm-hide") {
      st.bankRevealGeneration += 1;
      delete st.revealedBankRefs[btn.dataset.bankId];
      if (st.invoiceCopyFallback?.id === btn.dataset.bankId) st.invoiceCopyFallback = null;
      pintarVista();
    } else if (["tm-reveal", "tm-invoice", "tm-copy-number"].includes(act)) {
      const id = btn.dataset.bankId;
      const account = (st.bankRefs?.own_accounts || []).find((x) => x.id === id);
      const beneficiary = (st.bankRefs?.beneficiaries || []).find((x) => x.id === id);
      if (!account && !beneficiary) return aviso("Cuenta o beneficiario no encontrado.", "err");
      const revealed = await api(`/fin/bank-references/${encodeURIComponent(id)}/reveal`);
      if (revealed.error) return aviso(revealed.error, "err");
      st.revealedBankRefs[id] = revealed;
      let notice = "Número completo revelado. Ocúltalo al terminar.";
      let noticeType = "ok";
      if (act === "tm-invoice") {
        const ref = String(root.querySelector("#finInvoiceRef")?.value || "").replace(/[\r\n\t]+/g, " ").trim().slice(0, 80);
        const details = [
          "Datos para pago por transferencia",
          `Titular: ${account.alias || "Cuenta propia"}`,
          `Cuenta: ${revealed.account_number}`,
          `Moneda: ${account.currency || "No indicada"}`,
          account.branch ? `Sucursal: ${account.branch}` : "",
          ref ? `Referencia: ${ref}` : "",
        ].filter(Boolean).join("\n");
        const copied = await copiarTextoPortapapeles(details);
        st.invoiceCopyFallback = copied ? null : { id, text: details };
        if (copied) {
          notice = "Bloque de pago copiado. Incluye el número bancario completo; pégalo solo en la factura prevista.";
        } else {
          notice = "Número revelado de forma auditada. El portapapeles no está disponible; el bloque mostrado queda disponible para copiar manualmente.";
          noticeType = "";
        }
      } else if (act === "tm-copy-number") {
        const number = revealed.account_number || revealed.mobile;
        if (!number) {
          notice = "No hay un número disponible para copiar; el contacto revelado permanece visible.";
          noticeType = "";
        } else if (await copiarTextoPortapapeles(number)) {
          notice = "Número revelado y copiado. Ocúltalo al terminar.";
        } else {
          notice = "Número revelado de forma auditada. El portapapeles no está disponible; puedes copiarlo desde la tabla.";
          noticeType = "";
        }
      }
      pintarVista();
      aviso(notice, noticeType);
    } else if (act === "tm-select") {
      root.querySelector("#finTransferFile")?.click();
    } else if (act === "tm-import-cancel") {
      st.transferPreview = null;
      pintarVista();
    } else if (act === "tm-import-confirm") {
      const imported = st.transferPreview;
      if (!imported) return;
      const r = await api("/fin/bank-references/import", { method: "POST", body: imported, timeout: 60000 });
      if (r.error) return aviso(r.error, "err");
      st.transferPreview = null;
      const inserted = r.inserted || {};
      const duplicates = r.duplicates || {};
      aviso(`Importación completada: ${inserted.own_card || 0} cuenta(s), ${inserted.beneficiary || 0} beneficiario(s) nuevos; ${Object.values(duplicates).reduce((a, b) => a + b, 0)} duplicados omitidos; ${r.unreadable || 0} filas ilegibles.`, "ok");
      await recargarDatos();
    } else if (act === "tm-export" || act === "tm-export-trm") {
      const asTrm = act === "tm-export-trm";
      const formato = asTrm ? "un .TRM de intercambio NovaGest (JSON)" : "un JSON privado";
      if (!window.confirm(`Se descargará ${formato} con números completos de cuentas y beneficiarios. No es un respaldo oficial de Transfermóvil. Guárdalo en un lugar privado y elimínalo de descargas cuando termine. ¿Continuar?`)) return;
      const r = await api("/fin/bank-references/export");
      if (r.error) return aviso(r.error, "err");
      const document = { schema: "novagest.transfermovil-import.v1", source: asTrm ? "NovaGest .TRM de intercambio JSON" : "NovaGest", own_accounts: (r.own_accounts || []).map(({ alias, account_number, currency, branch, notification_mobile }) => ({ alias, account_number, currency, branch, notification_mobile })), beneficiaries: (r.beneficiaries || []).map(({ display_name, account_number, mobile }) => ({ display_name, account_number, mobile })) };
      const extension = asTrm ? "trm" : "json";
      descargarLocal(`novagest-transfermovil-${todayISO()}.${extension}`, JSON.stringify(document, null, 2), "application/json");
      aviso(`${asTrm ? ".TRM de intercambio NovaGest" : "JSON privado"} descargado. Contiene números bancarios completos.`, "ok");
    } else if (act === "reload") {
      st.desde = root.querySelector("#finDesde")?.value || st.desde;
      st.hasta = root.querySelector("#finHasta")?.value || st.hasta;
      st.centro = root.querySelector("#finCentro")?.value || "";
      await recargarDatos();
    } else if (act === "boardroom") {
      st.boardroom = !st.boardroom;
      pintarVista();
    } else if (act === "sim-reset") {
      st.sim = { volPct: 0, precioPct: 0, costoPct: 0, tasaCup: st.dossier?.perfil?.tasa_operativa || 320 };
      pintarVista();
    } else if (act === "add-ln") {
      st.lineasManuales.push({ cuenta_id: "", centro_id: "", debe: "", haber: "" });
      pintarVista();
    } else if (act === "sync-pos") {
      const r = await api("/fin/sincronizar-operaciones", { method: "POST", body: { desde: st.desde, hasta: st.hasta } });
      if (r.error) return aviso(r.error, "err");
      aviso(`Sincronización completada: ${r.asientos_creados} día(s) contabilizados, ${r.dias_ya_sincronizados} ya estaban al día.`, "ok");
      await recargarDatos();
    } else if (act === "apply-template") {
      const r = await api("/fin/cuentas/plantilla", { method: "POST", body: {} });
      if (r.error) return aviso(r.error, "err");
      aviso(`Catálogo Dual aplicado (${r.insertadas} cuentas nuevas incorporadas).`, "ok");
      await recargarDatos();
    } else if (act === "smart-preview") {
      const form = root.querySelector("#finSmartForm");
      if (!form) return;
      const fd = Object.fromEntries(new FormData(form).entries());
      const r = await api("/fin/operacion-guiada", {
        method: "POST",
        body: { ...fd, plantilla_id: st.smartSelected, preview: true },
      });
      if (r.error) return aviso(r.error, "err");
      st.smartPreview = r;
      pintarVista();
    } else if (act === "export-doc") {
      exportarDocumentoLimpio();
    } else if (act === "export-csv") {
      exportarCsvEjecutivo();
    } else if (act === "print-pdf") {
      window.print();
    }
  });

  root.addEventListener("input", (ev) => {
    const t = ev.target;
    if (t.dataset.simField) {
      st.sim[t.dataset.simField] = Number(t.value) || 0;
      pintarVista();
    } else if (t.dataset.lnIdx != null) {
      const row = st.lineasManuales[Number(t.dataset.lnIdx)];
      if (row) row[t.dataset.lnKey] = t.value;
    } else if (t.id === "finCmdInput") {
      st.cmdText = t.value;
    } else if (t.id === "finInvoiceRef") {
      st.invoiceReference = t.value.slice(0, 80);
    } else if (t.dataset.bankField && st.bankEdit) {
      st.bankEdit[t.dataset.bankField] = t.value;
    }
  });

  root.addEventListener("change", (ev) => {
    const t = ev.target;
    if (t.id === "finTransferFile") {
      const file = t.files?.[0];
      t.value = "";
      if (file) parseTransfermovilFile(file).then((data) => { st.transferPreview = data; pintarVista(); })
        .catch((error) => aviso(transfermovilErrorMessage(error), "err"));
    } else if (t.id === "finBankRecordKind" && st.bankEdit) {
      st.bankEdit.kind = t.value;
      pintarVista();
    } else if (t.dataset.bankField && st.bankEdit) {
      st.bankEdit[t.dataset.bankField] = t.value;
    } else if (t.id === "finDesde") {
      const hoy = todayISO();
      st.desde = t.value > hoy ? hoy : t.value;
      if (st.hasta && st.desde > st.hasta) st.hasta = st.desde;
      const hasta = root.querySelector("#finHasta");
      if (hasta) { hasta.min = st.desde; hasta.value = st.hasta; }
      t.max = st.hasta || hoy;
    } else if (t.id === "finHasta") {
      const hoy = todayISO();
      st.hasta = t.value > hoy ? hoy : t.value;
      if (st.desde && st.hasta < st.desde) st.desde = st.hasta;
      const desde = root.querySelector("#finDesde");
      if (desde) { desde.max = st.hasta || hoy; desde.value = st.desde; }
      t.min = st.desde;
      t.max = hoy;
    } else if (t.id === "finCentro") st.centro = t.value;
    else if (t.dataset.lnIdx != null) {
      const row = st.lineasManuales[Number(t.dataset.lnIdx)];
      if (row) {
        row[t.dataset.lnKey] = t.value;
        pintarVista();
      }
    }
  });

  root.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const form = ev.target;
    const fd = Object.fromEntries(new FormData(form).entries());

    if (form.id === "finBankRecordForm") {
      if (!st.bankEdit) return;
      const kind = st.bankEdit.kind;
      const body = kind === "own_card"
        ? { kind, alias: fd.alias || "", account_number: fd.account_number || "", currency: fd.currency || "", branch: fd.branch || "", notification_mobile: fd.notification_mobile || "" }
        : { kind, display_name: fd.display_name || "", account_number: fd.account_number || "", mobile: fd.mobile || "" };
      const editId = st.bankEdit.id;
      const response = await api(editId ? `/fin/bank-references/${encodeURIComponent(editId)}` : "/fin/bank-references", {
        method: editId ? "PUT" : "POST", body,
      });
      if (response.error) return aviso(response.error, "err");
      st.bankEdit = null;
      st.invoiceCopyFallback = null;
      await recargarDatos();
      aviso(editId ? "Registro bancario actualizado y auditado." : "Registro bancario añadido y cifrado.", "ok");
    } else if (form.id === "finSmartForm") {
      const r = await api("/fin/operacion-guiada", {
        method: "POST",
        body: { ...fd, plantilla_id: st.smartSelected },
      });
      if (r.error) return aviso(r.error, "err");
      st.smartPreview = null;
      aviso(`✔ Operación contabilizada en asiento #${r.id} (${fmtMoney(r.monto_contable)}).`, "ok");
      await recargarDatos();
    } else if (form.id === "finCmdForm") {
      const r = await api("/fin/comando-rapido", { method: "POST", body: fd });
      if (r.error) return aviso(r.error, "err");
      st.cmdText = "";
      aviso(`⚡ Comando contabilizado en asiento #${r.id}: ${r.descripcion}`, "ok");
      await recargarDatos();
    } else if (form.id === "finManualForm") {
      const lineas = st.lineasManuales
        .filter((l) => l.cuenta_id && (Number(l.debe) > 0 || Number(l.haber) > 0))
        .map((l) => ({
          cuenta_id: Number(l.cuenta_id),
          centro_id: l.centro_id ? Number(l.centro_id) : null,
          debe: Number(l.debe) || 0,
          haber: Number(l.haber) || 0,
        }));
      const r = await api("/fin/asientos", { method: "POST", body: { ...fd, lineas } });
      if (r.error) return aviso(r.error, "err");
      st.lineasManuales = [
        { cuenta_id: "", centro_id: "", debe: "", haber: "" },
        { cuenta_id: "", centro_id: "", debe: "", haber: "" },
      ];
      aviso(`✔ Comprobante #${r.id} registrado en Libro Diario.`, "ok");
      await recargarDatos();
    } else if (form.id === "finPerfilForm") {
      const r = await api("/fin/perfil", { method: "PUT", body: fd });
      if (r.error) return aviso(r.error, "err");
      aviso("✔ Perfil normativo y tributario actualizado.", "ok");
      await recargarDatos();
    } else if (form.id === "finMetricasForm") {
      const r = await api("/fin/metricas", { method: "POST", body: fd });
      if (r.error) return aviso(r.error, "err");
      aviso("✔ Métricas operativas guardadas.", "ok");
      await recargarDatos();
    } else if (form.id === "finPresForm") {
      const r = await api("/fin/presupuestos", { method: "POST", body: { ...fd, tipo_periodo: "MES" } });
      if (r.error) return aviso(r.error, "err");
      aviso("✔ Presupuesto mensual guardado.", "ok");
      await recargarDatos();
    } else if (form.id === "finRecForm") {
      const r = await api("/fin/recurrentes", { method: "POST", body: { ...fd, inicio: fd.proximo } });
      if (r.error) return aviso(r.error, "err");
      aviso("✔ Compromiso recurrente registrado.", "ok");
      await recargarDatos();
    } else if (form.id === "finCuentaForm") {
      const r = await api("/fin/cuentas", { method: "POST", body: { ...fd, corriente: true } });
      if (r.error) return aviso(r.error, "err");
      aviso("✔ Cuenta incorporada al catálogo.", "ok");
      await recargarDatos();
    } else if (form.id === "finQrConfigForm") {
      const r = await api("/fin/qr", { method: "PUT", body: fd });
      if (r.error) return aviso(r.error, "err");
      aviso("✔ Datos oficiales de cobro actualizados.", "ok");
      await recargarDatos();
    } else if (form.id === "finQrEmitirForm") {
      const qs = new URLSearchParams();
      if (fd.monto) qs.set("monto", fd.monto);
      if (fd.concepto) qs.set("concepto", fd.concepto);
      const r = await api(`/fin/qr/pago?${qs.toString()}`);
      if (r.error) return aviso(r.error, "err");
      st.qrPago = r;
      pintarVista();
    }
  });
}

export function ocultarNumerosBancarios() {
  st.revealedBankRefs = {};
}

export async function montarFinanzas(rootEl) {
  if (!rootEl) return;
  st.root = rootEl;
  st.palette = leerPaletaGlobal();
  enlazarDelegacion(rootEl);

  if (typeof ResizeObserver !== "undefined" && !_resizeObs) {
    _resizeObs = new ResizeObserver(() => repintarTodosLosGraficos());
  }
  if (_resizeObs) {
    _resizeObs.disconnect();
    _resizeObs.observe(rootEl);
  }
  await recargarDatos();
}

if (typeof window !== "undefined") {
  window.addEventListener("novagest:theme", () => {
    st.palette = leerPaletaGlobal();
    repintarTodosLosGraficos();
  });
  // Auto-montaje cuando se abre directamente web/financiero.html
  if ((typeof location !== "undefined" && String(location.pathname || "").endsWith("/financiero.html")) || document.body?.classList?.contains?.("fin-standalone-body")) {
    const standaloneRoot = document.getElementById?.("fin-root");
    if (standaloneRoot) montarFinanzas(standaloneRoot);
  }
}
