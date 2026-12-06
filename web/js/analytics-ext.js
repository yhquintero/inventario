/**
 * Indicadores ampliados de los informes semanal y mensual — V-06.
 *
 * Los informes ya sumaban lo que venía del Excel. Este módulo añade lo que un
 * dueño necesita para **decidir** y que además alimenta al Dashboard: reparto
 * por hora, día de la semana, medio de pago, forma de cobro (contado/fiado),
 * segmento, vendedor, almacén, ticket medio, productos que se venden juntos y
 * comparación de las últimas semanas.
 *
 * Reglas que se respetan en todas las funciones:
 *  - son **puras** (sin DOM, sin store, sin red): reciben movimientos y
 *    devuelven objetos nuevos, sin modificar la entrada;
 *  - nunca inventan datos: si no hay base para un porcentaje devuelven `null`,
 *    y si un campo no existe (movimientos antiguos) lo dicen en `faltantes`;
 *  - los importes salen del mismo sitio que los informes (`importeUsd`, con
 *    reserva `cantidad × precio`) para que dos pantallas nunca den dos cifras.
 *
 * Se prueba en `tools/test_analytics_ext.mjs`.
 */
import { categorize, round2 } from "./calc.js";

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** Tramos horarios con nombre, para que el informe se lea sin interpretar números. */
export const FRANJAS = [
  { id: "madrugada", label: "Madrugada", from: 0, to: 5 },
  { id: "manana", label: "Mañana", from: 6, to: 11 },
  { id: "tarde", label: "Tarde", from: 12, to: 17 },
  { id: "noche", label: "Noche", from: 18, to: 23 },
];

/** Etiqueta legible de una fecha ISO (`2026-12-06` → `6 dic`). */
export function etiquetaDia(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return "";
  const mes = Number(m[2]) - 1;
  return `${Number(m[3])} ${MESES_CORTOS[mes] || ""}`.trim();
}

/** Importe en USD de un movimiento, igual que `monthly.js` (sin doble criterio). */
export function importeDe(m) {
  const guardado = Number(m?.importeUsd);
  if (Number.isFinite(guardado) && guardado > 0) return round2(guardado);
  return round2((Number(m?.quantity) || 0) * (Number(m?.unitPriceUsd) || 0));
}

/** Coste en USD de un movimiento (coste unitario × cantidad). */
export function costoDe(m) {
  const guardado = Number(m?.costoUsd);
  if (Number.isFinite(guardado) && guardado > 0) return round2(guardado);
  return round2((Number(m?.unitCostUsd) || 0) * (Number(m?.quantity) || 0));
}

/** Hora local (0–23) de un movimiento; `null` si el registro no la trae. */
export function horaDe(m) {
  const texto = m?.createdAtText || m?.time || m?.hora;
  const fromText = /^(\d{1,2}):(\d{2})/.exec(String(texto || ""));
  if (fromText) {
    const h = Number(fromText[1]);
    return h >= 0 && h <= 23 ? h : null;
  }
  const ms = Number(m?.createdAt);
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const d = new Date(ms);
  const h = d.getHours();
  return Number.isFinite(h) ? h : null;
}

/** Franja horaria a la que pertenece una hora (o `null`). */
export function franjaDe(hora) {
  if (!Number.isInteger(hora)) return null;
  return FRANJAS.find((f) => hora >= f.from && hora <= f.to)?.id || null;
}

/** Índice del día de la semana (0 = domingo) de una fecha ISO, sin desfase de zona. */
export function diaSemana(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
}

/**
 * Desglose por una clave cualquiera.
 *
 * `clave(m)` devuelve el nombre del grupo (o `null` para dejar el movimiento
 * fuera). Devuelve filas ordenadas por venta, con unidades, líneas, costo,
 * utilidad y su porcentaje del total. Nunca divide por cero: `pct` es `null`.
 */
export function desglose(movimientos, clave, { limite = 0 } = {}) {
  const grupos = new Map();
  let total = 0;
  for (const m of movimientos || []) {
    if (!m || m.deletedAt) continue;
    const nombre = clave(m);
    if (nombre == null || nombre === "") continue;
    const importe = importeDe(m);
    const costo = costoDe(m);
    const fila = grupos.get(nombre) || { name: String(nombre), importe: 0, costo: 0, unidades: 0, lineas: 0 };
    fila.importe = round2(fila.importe + importe);
    fila.costo = round2(fila.costo + costo);
    fila.unidades = round2(fila.unidades + (Number(m.quantity) || 0));
    fila.lineas += 1;
    grupos.set(nombre, fila);
    total += importe;
  }
  const filas = [...grupos.values()]
    .map((f) => ({ ...f, utilidad: round2(f.importe - f.costo), pct: total > 0 ? round2((f.importe / total) * 100) : null }))
    .sort((a, b) => b.importe - a.importe || a.name.localeCompare(b.name, "es"));
  return { total: round2(total), filas: limite > 0 ? filas.slice(0, limite) : filas, grupos: filas.length };
}

/** Ventas (solo tipo VENTA, sin borrados) dentro de un rango ISO inclusive. */
export function ventasEn(movimientos, desde, hasta) {
  return (movimientos || []).filter(
    (m) => m && !m.deletedAt && m.type === "VENTA" && m.date >= desde && m.date <= hasta
  );
}

/**
 * Resumen del período con todo lo que alimenta el Dashboard.
 *
 * `opciones.catalogo` es la lista de productos (para categoría, segmento y
 * stock); `opciones.nombres` permite reetiquetar valores guardados. Todo es
 * opcional: sin catálogo se usa `productName` y la categoría «General».
 */
export function resumenAmpliado(movimientos, desde, hasta, opciones = {}) {
  const catalogo = opciones.catalogo instanceof Map
    ? opciones.catalogo
    : new Map((opciones.catalogo || []).map((p) => [p.id, p]));
  const ventas = ventasEn(movimientos, desde, hasta);
  const porProducto = catalogo.get ? (id) => catalogo.get(id) : () => null;

  const categorias = desglose(ventas, (m) => porProducto(m.productId)?.category || m.category || categorize(m.productName || ""));
  const almacenes = desglose(ventas, (m) => m.warehouseName || m.warehouseId || "Sin almacén");
  const centros = desglose(ventas, (m) => m.center || "TIENDA");
  const vendedores = desglose(ventas, (m) => m.userName || "Sin usuario");
  const segmentos = desglose(ventas, (m) => porProducto(m.productId)?.segment || m.segment || "General");
  const pagos = desglose(ventas, (m) => m.paymentType || "CONTADO");

  // Hora y día de la semana: se informa de los movimientos que no traen hora.
  let conHora = 0;
  const porHora = new Map();
  const porDiaSemana = new Map();
  for (const m of ventas) {
    const importe = importeDe(m);
    const h = horaDe(m);
    if (h != null) {
      conHora += 1;
      porHora.set(h, round2((porHora.get(h) || 0) + importe));
    }
    const ds = diaSemana(m.date);
    if (ds != null) porDiaSemana.set(ds, round2((porDiaSemana.get(ds) || 0) + importe));
  }
  const horas = Array.from({ length: 24 }, (_, h) => ({ hora: h, importe: porHora.get(h) || 0 }));
  const mejoresHoras = [...horas].sort((a, b) => b.importe - a.importe).filter((x) => x.importe > 0).slice(0, 3);
  const franjas = FRANJAS.map((f) => ({
    ...f,
    importe: round2(horas.filter((x) => x.hora >= f.from && x.hora <= f.to).reduce((a, x) => a + x.importe, 0)),
  }));
  const dias = Array.from({ length: 7 }, (_, d) => ({ dia: d, nombre: DIAS[d], corto: DIAS_CORTOS[d], importe: porDiaSemana.get(d) || 0 }));
  const mejorDiaSemana = [...dias].sort((a, b) => b.importe - a.importe).find((d) => d.importe > 0) || null;

  // Ticket medio: por venta completa (saleId) si existe; si no, por línea.
  const tickets = new Map();
  for (const m of ventas) {
    const k = m.saleId || m.id;
    tickets.set(k, round2((tickets.get(k) || 0) + importeDe(m)));
  }
  const ticketMedio = tickets.size ? round2([...tickets.values()].reduce((a, v) => a + v, 0) / tickets.size) : 0;
  const ticketMayor = tickets.size ? round2(Math.max(...tickets.values())) : 0;
  const ticketMenor = tickets.size ? round2(Math.min(...tickets.values())) : 0;

  const unidades = round2(ventas.reduce((a, m) => a + (Number(m.quantity) || 0), 0));
  const importe = round2(ventas.reduce((a, m) => a + importeDe(m), 0));
  const costo = round2(ventas.reduce((a, m) => a + costoDe(m), 0));
  const diasConVenta = new Set(ventas.map((m) => m.date)).size;

  return {
    desde, hasta,
    ventas: {
      importe, unidades, lineas: ventas.length, tickets: tickets.size,
      diasConVenta,
      ticketMedio, ticketMayor, ticketMenor,
      promedioDia: diasConVenta ? round2(importe / diasConVenta) : 0,
      promedioSemana: diasConVenta ? round2(importe / Math.max(1, diasConVenta / 7)) : 0,
      costo, utilidad: round2(importe - costo),
      margenPct: importe > 0 ? round2(((importe - costo) / importe) * 100) : null,
    },
    categorias, almacenes, centros, vendedores, segmentos, pagos,
    horas, franjas, mejoresHoras, dias, mejorDiaSemana,
    faltantes: {
      sinHora: ventas.length - conHora,
      sinCosto: ventas.filter((m) => costoDe(m) === 0).length,
    },
  };
}

/**
 * Compara las últimas `semanas` semanas completas con la anterior de cada una,
 * para el bloque «cómo va el mes» del Dashboard.
 *
 * Devuelve una fila por semana (la última es la de `ancla`) con su importe y la
 * variación frente a la semana previa. `variacionPct` es `null` si no hay base:
 * nunca se inventa un 100 %.
 */
export function semanasComparadas(movimientos, ancla, semanas = 6) {
  const ms = (iso) => new Date(`${iso}T00:00:00Z`).getTime();
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const diaAncla = diaSemana(ancla) ?? 0;
  const lunes = ms(ancla) - ((diaAncla + 6) % 7) * 86400000;
  const filas = [];
  for (let i = semanas - 1; i >= 0; i--) {
    const desde = iso(lunes - i * 7 * 86400000);
    const hasta = iso(ms(desde) + 6 * 86400000);
    const prevDesde = iso(ms(desde) - 7 * 86400000);
    const prevHasta = iso(ms(prevDesde) + 6 * 86400000);
    const actual = round2(ventasEn(movimientos, desde, hasta).reduce((a, m) => a + importeDe(m), 0));
    const previa = round2(ventasEn(movimientos, prevDesde, prevHasta).reduce((a, m) => a + importeDe(m), 0));
    filas.push({
      desde, hasta, etiqueta: `${etiquetaDia(desde)}–${etiquetaDia(hasta)}`,
      importe: actual, previa,
      variacionPct: previa > 0 ? round2(((actual - previa) / previa) * 100) : null,
    });
  }
  const ultima = filas[filas.length - 1] || null;
  const anteriores = filas.slice(-5, -1);
  const mediaAnteriores = anteriores.length
    ? round2(anteriores.reduce((a, f) => a + f.importe, 0) / anteriores.length)
    : 0;
  return {
    filas,
    ancla,
    actual: ultima?.importe ?? 0,
    media: mediaAnteriores,
    vsMediaPct: mediaAnteriores > 0 ? round2((((ultima?.importe ?? 0) - mediaAnteriores) / mediaAnteriores) * 100) : null,
  };
}

/**
 * Productos que se venden juntos (cesta), por `saleId`.
 *
 * Solo cuenta ventas con identificador de venta (las del punto de venta y las
 * importadas que lo traen). Devuelve los pares con más coincidencias y el
 * número de ventas analizadas; si no hay ninguna, la lista va vacía.
 */
export function cestaConjunta(movimientos, { limite = 8, minVeces = 2 } = {}) {
  const porVenta = new Map();
  for (const m of movimientos || []) {
    if (!m || m.deletedAt || m.type !== "VENTA" || !m.saleId) continue;
    const lista = porVenta.get(m.saleId) || [];
    lista.push(m.productName || m.productId || "Producto");
    porVenta.set(m.saleId, lista);
  }
  const pares = new Map();
  for (const nombres of porVenta.values()) {
    const unicos = [...new Set(nombres)].sort((a, b) => a.localeCompare(b, "es"));
    if (unicos.length < 2) continue;
    for (let i = 0; i < unicos.length; i++) {
      for (let j = i + 1; j < unicos.length; j++) {
        const clave = `${unicos[i]} × ${unicos[j]}`;
        const fila = pares.get(clave) || { par: [unicos[i], unicos[j]], veces: 0 };
        fila.veces += 1;
        pares.set(clave, fila);
      }
    }
  }
  return {
    ventas: porVenta.size,
    pares: [...pares.entries()]
      .map(([clave, v]) => ({ clave, ...v }))
      .filter((p) => p.veces >= minVeces)
      .sort((a, b) => b.veces - a.veces || a.clave.localeCompare(b.clave, "es"))
      .slice(0, limite),
  };
}

/**
 * Ritmo del mes: cuánto se lleva, cuánto se espera al final y si hace falta
 * acelerar. `proyeccion` usa el promedio de los días con venta; `objetivo` es
 * la meta mensual (0 = sin meta) y `avancePct` es `null` si no hay meta.
 */
export function ritmoDelMes(movimientos, mes, objetivo = 0, hoy = null) {
  const clave = /^\d{4}-\d{2}$/.test(String(mes || "")) ? mes : "";
  if (!clave) return { mes: "", importe: 0, dias: 0, proyeccion: 0, objetivo: 0, avancePct: null, faltan: 0 };
  const [a, b] = clave.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(a, b, 0)).getUTCDate();
  const desde = `${clave}-01`;
  const hasta = `${clave}-${String(ultimoDia).padStart(2, "0")}`;
  const ventas = ventasEn(movimientos, desde, hasta);
  const importe = round2(ventas.reduce((sum, m) => sum + importeDe(m), 0));
  const dias = new Set(ventas.map((m) => m.date)).size;
  const referencia = hoy && hoy.slice(0, 7) === clave ? Number(hoy.slice(8, 10)) : ultimoDia;
  const diasPosibles = Math.max(1, referencia);
  const proyeccion = dias ? round2((importe / dias) * Math.min(ultimoDia, Math.max(dias, diasPosibles))) : 0;
  const meta = Number(objetivo) || 0;
  return {
    mes: clave, desde, hasta, importe, dias, diasPosibles,
    promedioDia: dias ? round2(importe / dias) : 0,
    proyeccion,
    objetivo: round2(meta),
    avancePct: meta > 0 ? round2((importe / meta) * 100) : null,
    faltan: meta > 0 ? round2(Math.max(0, meta - importe)) : 0,
  };
}

/**
 * Cifras «para el Dashboard» en el formato que espera la portada.
 *
 * Un solo objeto con las tarjetas nuevas (ticket medio, días con venta, mejor
 * día de la semana, mejor franja horaria, producto líder, categoría líder,
 * fiado pendiente) para que la portada no tenga que recalcular nada.
 */
export function tarjetasDashboard(movimientos, desde, hasta, opciones = {}) {
  const r = resumenAmpliado(movimientos, desde, hasta, opciones);
  const lider = r.categorias.filas[0] || null;
  return {
    rango: { desde, hasta },
    tickets: r.ventas.tickets,
    ticketMedio: r.ventas.ticketMedio,
    ticketMayor: r.ventas.ticketMayor,
    diasConVenta: r.ventas.diasConVenta,
    promedioDia: r.ventas.promedioDia,
    unidades: r.ventas.unidades,
    margenPct: r.ventas.margenPct,
    mejorDiaSemana: r.mejorDiaSemana,
    mejorFranja: [...r.franjas].sort((a, b) => b.importe - a.importe).find((f) => f.importe > 0) || null,
    mejorHora: r.mejoresHoras[0] || null,
    categoriaLider: lider,
    almacenLider: r.almacenes.filas[0] || null,
    vendedorLider: r.vendedores.filas[0] || null,
    fiadoPct: r.pagos.filas.find((f) => f.name === "FIADO")?.pct ?? 0,
    faltantes: r.faltantes,
  };
}

/** CSV de una tabla de desglose (sección, concepto, importe, unidades, %). */
export function desgloseCsv(titulo, tabla) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const filas = [[esc("Sección"), esc("Concepto"), esc("Importe USD"), esc("Unidades"), esc("Líneas"), esc("% del total")]];
  for (const f of tabla?.filas || []) {
    filas.push([esc(titulo), esc(f.name), esc(round2(f.importe)), esc(round2(f.unidades)), esc(f.lineas), esc(f.pct ?? "")].join(","));
  }
  return filas.join("\n");
}
