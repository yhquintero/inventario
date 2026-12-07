import { SEED } from "./seed-data.js";
import { api, setToken, setUnauthorizedHandler } from "./api.js";
import { clearPending, describe as describeMerge, hasChanges, hasWarehouseClearConflict, mergeState, readPending, writePending } from "./merge.js";
import {
  categorize, importeUsd, round2, stockFinal, todayISO, normName, CUADRE_FIELDS, can,
  classifyValueRow, rowFieldKeys, warehouseValues, WAREHOUSE_DEFAULT_ID,
  normalizeBarcode, findByBarcode, creditPending, creditStatus, customerBalance, totalReceivable,
} from "./calc.js";
import { costPerServing, fichaTotal, normalizeYield, nextVersion, servingsFromStock, validateFichaData, validateControlData, nextControlCode } from "./ipv.js";

const PRICE_FIELDS = ["precioVentaUsd", "precioVenta2Usd", "precioCostoUsd", "comisionCup"];
// Todos los municipios de Cuba (168: 167 en 15 provincias + Isla de la Juventud).
// Solo se utiliza al inicializar una base nueva o al crear los que falten; no modifica
// almacenes existentes. Formato: [provincia, municipio, código corto].
// Pinar del Río va primero y conserva sus códigos históricos (PRI, CON, …) para no
// romper bases ya creadas. «San Luis» existe en Pinar del Río y en Santiago de Cuba:
// el de Santiago se crea como «SAN LUIS, SANTIAGO DE CUBA» para que el nombre sea único.
export const CUBA_MUNICIPALITIES = [
  ["Pinar del Río", "PINAR DEL RÍO", "PRI"],
  ["Pinar del Río", "CONSOLACIÓN DEL SUR", "CON"],
  ["Pinar del Río", "SAN LUIS", "SLU"],
  ["Pinar del Río", "SAN JUAN Y MARTÍNEZ", "SJM"],
  ["Pinar del Río", "GUANE", "GUA"],
  ["Pinar del Río", "MANTUA", "MAN"],
  ["Pinar del Río", "MINAS DE MATAHAMBRE", "MIN"],
  ["Pinar del Río", "VIÑALES", "VIN"],
  ["Pinar del Río", "LA PALMA", "LAP"],
  ["Pinar del Río", "LOS PALACIOS", "LOS"],
  ["Pinar del Río", "SANDINO", "SAN"],
  ["Artemisa", "ARTEMISA", "ART"],
  ["Artemisa", "ALQUÍZAR", "ALQ"],
  ["Artemisa", "BAUTA", "BAU"],
  ["Artemisa", "CAIMITO", "CAI"],
  ["Artemisa", "GUANAJAY", "GUAA"],
  ["Artemisa", "GÜIRA DE MELENA", "GUI"],
  ["Artemisa", "MARIEL", "MAR"],
  ["Artemisa", "SAN ANTONIO DE LOS BAÑOS", "SAD"],
  ["Artemisa", "BAHÍA HONDA", "BAH"],
  ["Artemisa", "SAN CRISTÓBAL", "SANA"],
  ["Artemisa", "CANDELARIA", "CAN"],
  ["La Habana", "ARROYO NARANJO", "ARR"],
  ["La Habana", "BOYEROS", "BOY"],
  ["La Habana", "CENTRO HABANA", "CEN"],
  ["La Habana", "CERRO", "CER"],
  ["La Habana", "COTORRO", "COT"],
  ["La Habana", "DIEZ DE OCTUBRE", "DIE"],
  ["La Habana", "GUANABACOA", "GUAL"],
  ["La Habana", "HABANA DEL ESTE", "HAB"],
  ["La Habana", "HABANA VIEJA", "HABL"],
  ["La Habana", "LA LISA", "LAL"],
  ["La Habana", "MARIANAO", "MARL"],
  ["La Habana", "PLAYA", "PLA"],
  ["La Habana", "PLAZA DE LA REVOLUCIÓN", "PDL"],
  ["La Habana", "REGLA", "REG"],
  ["La Habana", "SAN MIGUEL DEL PADRÓN", "SMD"],
  ["Mayabeque", "BATABANÓ", "BAT"],
  ["Mayabeque", "BEJUCAL", "BEJ"],
  ["Mayabeque", "GÜINES", "GUIM"],
  ["Mayabeque", "JARUCO", "JAR"],
  ["Mayabeque", "MADRUGA", "MAD"],
  ["Mayabeque", "MELENA DEL SUR", "MEL"],
  ["Mayabeque", "NUEVA PAZ", "NUE"],
  ["Mayabeque", "QUIVICÁN", "QUI"],
  ["Mayabeque", "SAN JOSÉ DE LAS LAJAS", "SJD"],
  ["Mayabeque", "SAN NICOLÁS DE BARI", "SND"],
  ["Mayabeque", "SANTA CRUZ DEL NORTE", "SCD"],
  ["Matanzas", "CALIMETE", "CAL"],
  ["Matanzas", "CÁRDENAS", "CAR"],
  ["Matanzas", "CIÉNAGA DE ZAPATA", "CIE"],
  ["Matanzas", "COLÓN", "COL"],
  ["Matanzas", "JAGÜEY GRANDE", "JAG"],
  ["Matanzas", "JOVELLANOS", "JOV"],
  ["Matanzas", "LIMONAR", "LIM"],
  ["Matanzas", "LOS ARABOS", "LOSM"],
  ["Matanzas", "MARTÍ", "MARM"],
  ["Matanzas", "MATANZAS", "MAT"],
  ["Matanzas", "PEDRO BETANCOURT", "PED"],
  ["Matanzas", "PERICO", "PER"],
  ["Matanzas", "UNIÓN DE REYES", "UNI"],
  ["Villa Clara", "CAIBARIÉN", "CAIV"],
  ["Villa Clara", "CAMAJUANÍ", "CAM"],
  ["Villa Clara", "CIFUENTES", "CIF"],
  ["Villa Clara", "CORRALILLO", "COR"],
  ["Villa Clara", "ENCRUCIJADA", "ENC"],
  ["Villa Clara", "MANICARAGUA", "MANV"],
  ["Villa Clara", "PLACETAS", "PLAV"],
  ["Villa Clara", "QUEMADO DE GÜINES", "QUE"],
  ["Villa Clara", "RANCHUELO", "RAN"],
  ["Villa Clara", "REMEDIOS", "REM"],
  ["Villa Clara", "SAGUA LA GRANDE", "SAG"],
  ["Villa Clara", "SANTA CLARA", "SANV"],
  ["Villa Clara", "SANTO DOMINGO", "SANT"],
  ["Cienfuegos", "ABREUS", "ABR"],
  ["Cienfuegos", "AGUADA DE PASAJEROS", "AGU"],
  ["Cienfuegos", "CIENFUEGOS", "CIEC"],
  ["Cienfuegos", "CRUCES", "CRU"],
  ["Cienfuegos", "CUMANAYAGUA", "CUM"],
  ["Cienfuegos", "PALMIRA", "PAL"],
  ["Cienfuegos", "RODAS", "ROD"],
  ["Cienfuegos", "SANTA ISABEL DE LAS LAJAS", "SID"],
  ["Sancti Spíritus", "CABAIGUÁN", "CAB"],
  ["Sancti Spíritus", "FOMENTO", "FOM"],
  ["Sancti Spíritus", "JATIBONICO", "JAT"],
  ["Sancti Spíritus", "LA SIERPE", "LAS"],
  ["Sancti Spíritus", "SANCTI SPÍRITUS", "SANS"],
  ["Sancti Spíritus", "TAGUASCO", "TAG"],
  ["Sancti Spíritus", "TRINIDAD", "TRI"],
  ["Sancti Spíritus", "YAGUAJAY", "YAG"],
  ["Ciego de Ávila", "CIRO REDONDO", "CIR"],
  ["Ciego de Ávila", "BARAGUÁ", "BAR"],
  ["Ciego de Ávila", "BOLIVIA", "BOL"],
  ["Ciego de Ávila", "CHAMBAS", "CHA"],
  ["Ciego de Ávila", "CIEGO DE ÁVILA", "CDA"],
  ["Ciego de Ávila", "FLORENCIA", "FLO"],
  ["Ciego de Ávila", "MAJAGUA", "MAJ"],
  ["Ciego de Ávila", "MORÓN", "MOR"],
  ["Ciego de Ávila", "PRIMERO DE ENERO", "PDE"],
  ["Ciego de Ávila", "VENEZUELA", "VEN"],
  ["Camagüey", "CAMAGÜEY", "CAMC"],
  ["Camagüey", "CARLOS MANUEL DE CÉSPEDES", "CMD"],
  ["Camagüey", "ESMERALDA", "ESM"],
  ["Camagüey", "FLORIDA", "FLOC"],
  ["Camagüey", "GUAIMARO", "GUAC"],
  ["Camagüey", "JIMAGUAYÚ", "JIM"],
  ["Camagüey", "MINAS", "MINC"],
  ["Camagüey", "NAJASA", "NAJ"],
  ["Camagüey", "NUEVITAS", "NUEC"],
  ["Camagüey", "SANTA CRUZ DEL SUR", "SANC"],
  ["Camagüey", "SIBANICÚ", "SIB"],
  ["Camagüey", "SIERRA DE CUBITAS", "SIE"],
  ["Camagüey", "VERTIENTES", "VER"],
  ["Las Tunas", "AMANCIO RODRÍGUEZ", "AMA"],
  ["Las Tunas", "COLOMBIA", "COLL"],
  ["Las Tunas", "JESÚS MENÉNDEZ", "JES"],
  ["Las Tunas", "JOBABO", "JOB"],
  ["Las Tunas", "LAS TUNAS", "LASL"],
  ["Las Tunas", "MAJIBACOA", "MAJL"],
  ["Las Tunas", "MANATÍ", "MANL"],
  ["Las Tunas", "PUERTO PADRE", "PUE"],
  ["Holguín", "ANTILLA", "ANT"],
  ["Holguín", "BÁGUANOS", "BAG"],
  ["Holguín", "BANES", "BAN"],
  ["Holguín", "CACOCUM", "CAC"],
  ["Holguín", "CALIXTO GARCÍA", "CALH"],
  ["Holguín", "CUETO", "CUE"],
  ["Holguín", "FRANK PAÍS", "FRA"],
  ["Holguín", "GIBARA", "GIB"],
  ["Holguín", "HOLGUÍN", "HOL"],
  ["Holguín", "MAYARÍ", "MAY"],
  ["Holguín", "MOA", "MOA"],
  ["Holguín", "RAFAEL FREYRE", "RAF"],
  ["Holguín", "SAGUA DE TÁNAMO", "SDT"],
  ["Holguín", "URBANO NORIS", "URB"],
  ["Granma", "BARTOLOMÉ MASÓ", "BARG"],
  ["Granma", "BAYAMO", "BAY"],
  ["Granma", "BUEY ARRIBA", "BUE"],
  ["Granma", "CAMPECHUELA", "CAMG"],
  ["Granma", "CAUTO CRISTO", "CAU"],
  ["Granma", "GUISA", "GUIG"],
  ["Granma", "JIGUANÍ", "JIG"],
  ["Granma", "MANZANILLO", "MANG"],
  ["Granma", "MEDIA LUNA", "MED"],
  ["Granma", "NIQUERO", "NIQ"],
  ["Granma", "PILÓN", "PIL"],
  ["Granma", "RÍO CAUTO", "RIO"],
  ["Granma", "YARA", "YAR"],
  ["Santiago de Cuba", "CONTRAMAESTRE", "CONS"],
  ["Santiago de Cuba", "GUAMÁ", "GUAS"],
  ["Santiago de Cuba", "JULIO ANTONIO MELLA", "JUL"],
  ["Santiago de Cuba", "PALMA SORIANO", "PALS"],
  ["Santiago de Cuba", "SAN LUIS", "SANL"],
  ["Santiago de Cuba", "SANTIAGO DE CUBA", "SDC"],
  ["Santiago de Cuba", "SEGUNDO FRENTE", "SEG"],
  ["Santiago de Cuba", "SONGO LA MAYA", "SON"],
  ["Santiago de Cuba", "TERCER FRENTE", "TER"],
  ["Guantánamo", "BARACOA", "BARA"],
  ["Guantánamo", "CAIMANERA", "CAIG"],
  ["Guantánamo", "EL SALVADOR", "ELS"],
  ["Guantánamo", "GUANTÁNAMO", "GUAG"],
  ["Guantánamo", "IMÍAS", "IMI"],
  ["Guantánamo", "MAISÍ", "MAI"],
  ["Guantánamo", "MANUEL TAMES", "MANU"],
  ["Guantánamo", "NICETO PÉREZ", "NIC"],
  ["Guantánamo", "SAN ANTONIO DEL SUR", "SANG"],
  ["Guantánamo", "YATERAS", "YAT"],
  ["Isla de la Juventud", "ISLA DE LA JUVENTUD", "ISL"],
];
export const CUBA_PROVINCES = [...new Set(CUBA_MUNICIPALITIES.map(([prov]) => prov))];
export const TOTAL_MUNICIPIOS = CUBA_MUNICIPALITIES.length; // 168
// Compatibilidad: los 11 de Pinar del Río, en el mismo orden de siempre.
const PINAR_MUNICIPALITIES = CUBA_MUNICIPALITIES.filter(([prov]) => prov === "Pinar del Río").map(([, name, code]) => [name, code]);
// Icono temático por municipio de Pinar del Río (decorativo): cada uno remite a lo que evoca el lugar.
const MUNICIPALITY_ICONS = [
  ["PINAR DEL RIO", "🏛️"],        // capital de la provincia
  ["CONSOLACION", "🏭"],          // tradición azucarera
  ["SAN LUIS", "🍂"],             // tierra de tabaco (Pinar del Río)
  ["SAN JUAN Y MARTINEZ", "🌿"],  // Vuelta Abajo, tabaco fino
  ["GUANE", "🌾"],
  ["MANTUA", "🌽"],
  ["MINAS DE MATAHAMBRE", "⛏️"],  // su nombre
  ["VINALES", "⛰️"],              // mogotes
  ["LA PALMA", "🌴"],             // su nombre
  ["LOS PALACIOS", "🏰"],         // su nombre
  ["SANDINO", "🎖️"],              // en recuerdo del General de Hombres Libres
];
// Icono por provincia para el resto de Cuba (decorativo, agrupa visualmente).
const PROVINCE_ICONS = [
  ["PINAR DEL RIO", "🏛️"], ["ARTEMISA", "🌾"], ["LA HABANA", "🏙️"], ["MAYABEQUE", "🌺"],
  ["MATANZAS", "🌊"], ["VILLA CLARA", "⭐"], ["CIENFUEGOS", "⚓"], ["SANCTI SPIRITUS", "🏰"],
  ["CIEGO DE AVILA", "🌻"], ["CAMAGUEY", "🐄"], ["LAS TUNAS", "🌵"], ["HOLGUIN", "🏔️"],
  ["GRANMA", "🚂"], ["SANTIAGO DE CUBA", "🔥"], ["GUANTANAMO", "🌴"], ["ISLA DE LA JUVENTUD", "🏝️"],
];
/** Provincia declarada en la ubicación («MUNICIPIO, Provincia») o "" si no consta. */
export function warehouseProvince(location) {
  const loc = String(location || "");
  const idx = loc.lastIndexOf(",");
  return idx >= 0 ? loc.slice(idx + 1).trim() : "";
}
/** Clave normalizada de un nombre municipal: sin «ALMACÉN», sin «(CENTRAL)» y sin
 *  el sufijo de provincia («SAN LUIS, SANTIAGO DE CUBA» → «SAN LUIS»). */
export function municipalityKey(name) {
  let key = normName(String(name || "")).replace(/^ALMACEN\s+/, "").replace(/\s*\(CENTRAL\)$/, "").trim();
  if (key.includes(",")) key = key.split(",")[0].trim();
  key = key.replace(/\s*\([^)]*\)$/, "").trim();
  return key;
}
/** ¿Un almacén (nombre + ubicación) corresponde al municipio (provincia, nombre)? */
export function matchesMunicipality(warehouse, province, name) {
  const key = municipalityKey(warehouse?.name);
  const expected = municipalityKey(name);
  const alias = expected === "CONSOLACION DEL SUR" && key === "CONSOLACION";
  const aliasLajas = expected === "SANTA ISABEL DE LAS LAJAS" && key === "LAJAS";
  const aliasAmancio = expected === "AMANCIO RODRIGUEZ" && key === "AMANCIO";
  if (!(key === expected || alias || aliasLajas || aliasAmancio)) return false;
  const provKey = normName(warehouseProvince(warehouse?.location));
  const expectedProv = normName(province);
  if (provKey === expectedProv) return true;
  // Sin provincia declarada: solo vale si el nombre no está duplicado en Cuba
  // (San Luis sí lo está: sin provincia se entiende el de Pinar del Río, el histórico).
  if (provKey) return false;
  const duplicated = CUBA_MUNICIPALITIES.filter(([, n]) => municipalityKey(n) === expected).length > 1;
  return !duplicated || expectedProv === "PINAR DEL RIO";
}
/** Nombre con el que se crea el almacén de un municipio (único en la lista). */
export function municipalWarehouseName(province, name) {
  const duplicated = CUBA_MUNICIPALITIES.filter(([, n]) => municipalityKey(n) === municipalityKey(name)).length > 1;
  return duplicated && normName(province) !== "PINAR DEL RIO" ? `${name}, ${province.toUpperCase()}` : name;
}
/** Iconos elegibles para almacenes personalizados; sin preferencia se conserva la asignación territorial automática. */
export const WAREHOUSE_ICON_OPTIONS = ["📦", "🏬", "🏪", "🏭", "🏢", "🏥", "🏫", "🏨", "🏗️", "🚚", "🚛", "🛒", "🧰", "🧊", "🌾", "⚡", "🧪", "🪵", "🧴", "💻", "🔧", "🚲", "🍽️", "🧹"];

/** Icono personalizado o temático del almacén (municipio/provincia de Cuba). */
export function warehouseIcon(name, location, customIcon = "") {
  if (WAREHOUSE_ICON_OPTIONS.includes(String(customIcon || ""))) return customIcon;
  const key = municipalityKey(name);
  if (!key) return "🏬";
  const prov = normName(warehouseProvince(location) || String(location || ""));
  // San Luis de Santiago no es el de Pinar: usa el icono de su provincia.
  const isSantiagoSanLuis = key === "SAN LUIS" && (prov === "SANTIAGO DE CUBA" || key.includes("SANTIAGO"));
  if (!isSantiagoSanLuis) {
    if (key.includes("PINAR DEL RIO")) return "🏛️";
    for (const [k, ico] of MUNICIPALITY_ICONS) if (key.includes(k)) return ico;
  }
  if (prov) for (const [k, ico] of PROVINCE_ICONS) if (prov.includes(k) || k.includes(prov)) return ico;
  for (const [k, ico] of PROVINCE_ICONS) if (key.includes(k)) return ico;
  return "🏬";
}
export const WAREHOUSE_KINDS = { CREACION: "Almacén creado", VALORES: "Valores importados", TRASPASO: "Traspaso", AJUSTE: "Ajuste", ELIMINACION: "Almacén eliminado", DESHACER: "Deshacer", LIMPIEZA: "Inventario limpiado" };
const THEME = "novagest.theme";
const PALETTE = "novagest.paleta";
const WAREHOUSE = "novagest.warehouse";
// Migra las preferencias heredadas de la marca anterior (tema y almacén en uso)
try {
  for (const [oldK, newK] of [["cuadrepinar.theme", THEME], ["cuadrepinar.warehouse", WAREHOUSE]]) {
    const v = localStorage.getItem(oldK);
    if (v && !localStorage.getItem(newK)) { localStorage.setItem(newK, v); localStorage.removeItem(oldK); }
  }
} catch {}

/**
 * Identificador único de un registro.
 *
 * Usa `crypto.getRandomValues` (no `Math.random`): los identificadores viajan al
 * servidor y a las auditorías, y con un generador predecible se puede adivinar
 * el de un registro ajeno o forzar una colisión entre dos equipos. El decimal de
 * `Date.now()` evita además que dos registros creados en el mismo milisegundo en
 * el mismo equipo compartan identificador (antes solo cabía esperar 36^8).
 */
function uid(prefix = "id") {
  let azar = "";
  if (globalThis.crypto?.getRandomValues) {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    azar = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  } else {
    // Navegador muy antiguo sin Web Crypto: se mantiene un valor improbable.
    azar = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  }
  return `${prefix}_${Date.now().toString(36)}${azar.slice(0, 16)}`;
}

function emptyState() {
  return {
    products: [],
    services: [],
    serviceJobs: [],
    movements: [],
    cuadres: [],
    audit: [],
    rates: [],
    priceHistory: [],
    weekly: {},
    backups: [],
    warehouses: [],
    warehouseEntries: [],
    customers: [],
    credits: [],
    suppliers: [],
    supplierReceipts: [],
    fichas: [],
    ipvControls: [],
    surveys: [],
    settings: {
      theme: "system",
      palette: "nebula",
      businessName: "NovaGest",
      defaultCupUsd: 750,
      defaultMxnUsd: 20,
      comisionSoloGestor: false,
      goalDaily: 1000,
      goalWeekly: 6000,
      sessionMinutes: 20,
      lowStockAlerts: true,
      restockCover: 14,
      leadTimeDays: 7,
      margenObjetivo: 30,
      autoBackup: true,
    },
    session: null,
    users: [],
  };
}
const SHARED = ["resetEpoch", "products", "services", "serviceJobs", "movements", "cuadres", "audit", "rates", "priceHistory", "weekly", "settings", "warehouses", "warehouseEntries", "customers", "credits", "suppliers", "supplierReceipts", "fichas", "ipvControls", "surveys"];

/* ------------------------------------------------------------------
 * Tamaño del estado que viaja al servidor.
 *
 * El estado completo (productos con la existencia de cada almacén + el
 * historial de entradas con el detalle de cada cambio) crece con el uso:
 * con 168 municipios y 262 productos llegó a pasar de 12 MB y el servidor
 * rechazaba el guardado con 413, así que se perdían los cambios (por
 * ejemplo, al eliminar los municipios) y al recargar volvía todo.
 *
 * Por eso, antes de enviar, se limpia lo que ya no sirve y se recorta el
 * historial: el estado se mantiene dentro del tamaño que el servidor acepta.
 * ------------------------------------------------------------------ */

/** Presupuesto del historial de entradas (Entradas), en bytes aproximados. */
export const ENTRIES_BUDGET = 2 * 1024 * 1024;

/** Tamaño aproximado en bytes de un valor serializable. */
export function jsonSize(value) {
  try { return JSON.stringify(value)?.length * 2 || 0; } catch { return 0; }
}

/** Tamaño aproximado de una entrada del historial (rápido: no serializa). */
function tamanoEntrada(entry) {
  const items = Array.isArray(entry?.items) ? entry.items.length : 0;
  return 300 + items * 220;
}

/** Quita de los productos las existencias de almacenes ya borrados: no sirven
 *  para nada más y son el mayor peso muerto del estado. */
export function limpiarExistenciasMuertas(state) {
  const almacenes = state?.warehouses;
  const productos = state?.products;
  if (!Array.isArray(almacenes) || !Array.isArray(productos)) return false;
  const muertos = new Set(almacenes.filter((w) => w?.deletedAt).map((w) => String(w.id)));
  if (!muertos.size) return false;
  let changed = false;
  for (const p of productos) {
    if (!p || typeof p !== "object") continue;
    for (const campo of ["stocks", "stocksInicial"]) {
      const mapa = p[campo];
      if (!mapa || typeof mapa !== "object") continue;
      for (const id of Object.keys(mapa)) {
        if (muertos.has(id)) { delete mapa[id]; changed = true; }
      }
    }
  }
  return changed;
}

/**
 * Recorta el historial de entradas para que no crezca sin límite.
 *
 * El presupuesto se reparte: primero los registros (qué pasó y cuándo) y, con
 * lo que quede, el detalle (items) de las entradas más recientes, que es lo que
 * permite deshacer. Si ni así cabe, se descartan las entradas más antiguas.
 *
 * El detalle de las entradas invalidadas por una limpieza se recorta siempre:
 * no se pueden deshacer y son el mayor peso del estado.
 */
export function recortarEntradas(entries, presupuesto = ENTRIES_BUDGET) {
  const lista = Array.isArray(entries) ? entries.slice() : [];
  if (!lista.length) return lista;
  const costeRegistro = 300;                              // el registro en sí
  const costeDetalle = (e) => (Array.isArray(e?.items) ? e.items.length : 0) * 220;
  // El detalle de las entradas ya deshechas no sirve para nada: se va primero.
  for (const e of lista) {
    if (e?.undoneAt && Array.isArray(e.items) && e.items.length) {
      e.items = [];
      e.detalleRecortado = true;
    }
  }
  let disponible = presupuesto - lista.length * costeRegistro;
  // Si ni los registros caben, se descartan las entradas más antiguas.
  while (lista.length > 1 && disponible < 0) {
    const vieja = lista.pop();
    disponible += costeRegistro + costeDetalle(vieja);
  }
  // El detalle se reparte de la entrada más reciente a la más antigua.
  for (const e of lista) {
    const d = costeDetalle(e);
    if (!d) continue;
    if (disponible >= d) { disponible -= d; continue; }
    // El detalle de una entrada invalidada por una limpieza no sirve para nada
    // (no se puede deshacer) y es el mayor peso del estado: se recorta.
    e.items = [];
    e.detalleRecortado = true;
  }
  return lista;
}

class Store {
  constructor() {
    this.state = emptyState();
    this.readableSections = new Set(SHARED);
    this.listeners = new Set();
    this.version = 0;
    this.closedDays = [];
    this.saving = false;
    this.dirty = false;
    this.ready = false;
    /** Contador de mutaciones: invalida los derivados en memoria (`_derived`). */
    this._rev = 0;
    /** Derivados (índices y estadísticas) válidos mientras `_rev` y los arrays de origen no cambien. */
    this._cache = null;
    this.onNotice = () => {};
    this.idleMinutes = 20;
    this.sync = "ok"; // ok | saving | offline | error
    try { this.warehouseId = localStorage.getItem(WAREHOUSE); } catch { this.warehouseId = null; }
    setUnauthorizedHandler((msg) => {
      if (!this.state.session) return;
      this.clearSession();
      this.onNotice(msg || "Tu sesión expiró. Vuelve a entrar.", "error");
      this.listeners.forEach((fn) => fn(this.state));
    });
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Notifica a la interfaz y programa el guardado en el servidor. */
  emit(save = true) {
    this._rev++;
    if (save && this.ready && this.state.session) this.scheduleSave();
    this.listeners.forEach((fn) => fn(this.state));
  }

  /**
   * Índices derivados en memoria (almacenes por id, activos, existencias…).
   *
   * Se reutilizan entre llamadas para que cambiar de almacén no vuelva a costar
   * O(P + M × W). Se invalidan con tres señales baratas (O(1)):
   *   · `_rev`, que sube en cada `emit`;
   *   · la identidad de los arrays de origen, que cubre los reemplazos
   *     `this.state.x = filtro(...)` aunque algún camino no llegue a `emit`;
   *   · su longitud, que cubre `push`/`unshift`/`splice` (no cambian la identidad).
   * Las mutaciones in-place que no cambian ninguno de los tres (p. ej. marcar
   * `w.deletedAt` antes de recalcular) suben `_rev` a mano en el sitio exacto.
   */
  _derived() {
    const s = this.state;
    const c = this._cache;
    const listo = (arr) => (Array.isArray(arr) ? arr : []);
    const nW = listo(s.warehouses).length, nP = listo(s.products).length;
    const nM = listo(s.movements).length, nE = listo(s.warehouseEntries).length;
    if (c && c.rev === this._rev
      && c.srcWarehouses === s.warehouses && c.nWarehouses === nW
      && c.srcProducts === s.products && c.nProducts === nP
      && c.srcMovements === s.movements && c.nMovements === nM
      && c.srcEntries === s.warehouseEntries && c.nEntries === nE) return c;
    const warehouses = listo(s.warehouses);
    const byId = new Map();
    for (const w of warehouses) byId.set(w.id, w);
    const activeWarehouses = warehouses.filter((w) => !w.deletedAt);
    const defaultWh = activeWarehouses.find((w) => w.isDefault) || activeWarehouses[0] || null;
    const cache = {
      rev: this._rev,
      srcWarehouses: s.warehouses, nWarehouses: nW,
      srcProducts: s.products, nProducts: nP,
      srcMovements: s.movements, nMovements: nM,
      srcEntries: s.warehouseEntries, nEntries: nE,
      byId, activeWarehouses, defaultWh,
      defaultId: defaultWh?.id || WAREHOUSE_DEFAULT_ID,
      activeProducts: listo(s.products).filter((p) => !p.deletedAt),
      activeMovements: listo(s.movements).filter((m) => !m.deletedAt),
      entries: listo(s.warehouseEntries),
      allStats: null,
    };
    this._cache = cache;
    return cache;
  }

  shared() {
    const o = {};
    for (const k of SHARED) if (this.readableSections.has(k)) o[k] = this.state[k];
    // Lo que viaja al servidor va limpio: sin existencias de almacenes borrados
    // y con el historial de entradas dentro de su presupuesto de tamaño. Si el
    // estado pasara del límite del servidor, el guardado se rechazaría (413) y
    // los cambios se perderían al recargar.
    limpiarExistenciasMuertas(o);
    o.warehouseEntries = recortarEntradas(o.warehouseEntries);
    return o;
  }

  /**
   * Aplica una descarga incremental del servidor (S-03).
   *
   * `r.state` trae solo los registros que cambiaron desde `r.since` y `r.deleted` los que
   * desaparecieron. Cada registro entra por su `id`; lo demás del estado se queda como está.
   * Devuelve cuántos registros se tocaron.
   */
  applyDelta(r) {
    if (Array.isArray(r.readableSections)) this.readableSections = new Set(r.readableSections);
    const delta = r.state || {};
    const borrados = r.deleted || {};
    let tocados = 0;
    for (const [seccion, filas] of Object.entries(delta)) {
      if (!Array.isArray(this.state[seccion])) continue;
      const actuales = new Map(this.state[seccion].map((x) => [String(x.id), x]));
      for (const fila of filas) {
        if (!fila || fila.id === undefined) continue;
        actuales.set(String(fila.id), fila);
        tocados++;
      }
      this.state[seccion] = [...actuales.values()];
    }
    for (const [seccion, ids] of Object.entries(borrados)) {
      if (!Array.isArray(this.state[seccion]) || !ids.length) continue;
      const fuera = new Set(ids.map(String));
      this.state[seccion] = this.state[seccion].filter((x) => !fuera.has(String(x.id)));
      tocados += ids.length;
    }
    if (r.closedDays) this.closedDays = r.closedDays;
    this.version = r.version;
    if (tocados) {
      this.ensureWarehouses();
      for (const p of this.state.products || []) this.recalcProduct(p.id);
      this._rev++;
    }
    return tocados;
  }

  applyServer(r) {
    const s = r.state || {};
    const rol = this.state.session?.role;
    const migratedExtras = ["fichas", "ipvControls", "surveys"].filter((k) =>
      k === "surveys" || !rol || can(rol, "IPV_VIEW"),
    );
    this.readableSections = new Set(
      Array.isArray(r.readableSections)
        ? r.readableSections
        : (r.state === null ? SHARED : [...Object.keys(s).filter((k) => SHARED.includes(k)), ...migratedExtras]),
    );
    const keep = { session: this.state.session, users: this.state.users };
    this.state = { ...emptyState(), ...s, ...keep, settings: { ...emptyState().settings, ...(s.settings || {}) } };
    this.state.settings.theme = localStorage.getItem(THEME) || this.state.settings.theme;
    // La paleta elegida en este equipo gana sobre lo que traiga el servidor (V-07).
    try { this.state.settings.palette = localStorage.getItem(PALETTE) || this.state.settings.palette; } catch {}
    this.version = r.version;
    this.closedDays = r.closedDays || this.closedDays;
    if (this.ensureWarehouses()) for (const p of this.state.products) this.recalcProduct(p.id);
    this._rev++;
  }

  /**
   * Prepara el estado para trabajar por almacén (una sola vez):
   * crea el almacén principal y reparte las existencias que ya había.
   * Devuelve true si hubo que convertir algo.
   */
  ensureWarehouses() {
    const st = this.state;
    let changed = false;
    if (!Array.isArray(st.warehouses)) { st.warehouses = []; changed = true; }
    if (!Array.isArray(st.warehouseEntries)) { st.warehouseEntries = []; changed = true; }
    if (!Array.isArray(st.customers)) { st.customers = []; changed = true; }
    if (!Array.isArray(st.credits)) { st.credits = []; changed = true; }
    if (!Array.isArray(st.suppliers)) { st.suppliers = []; changed = true; }
    if (!Array.isArray(st.supplierReceipts)) { st.supplierReceipts = []; changed = true; }
    if (!Array.isArray(st.fichas)) { st.fichas = []; changed = true; }
    if (!Array.isArray(st.ipvControls)) { st.ipvControls = []; changed = true; }
    if (!Array.isArray(st.surveys)) { st.surveys = []; changed = true; }
    let def = st.warehouses.find((w) => !w.deletedAt && w.isDefault) || st.warehouses.find((w) => !w.deletedAt);
    if (!def) {
      def = {
        id: WAREHOUSE_DEFAULT_ID, name: "ALMACÉN PRINCIPAL", code: "PRI", location: "", notes: "Creado automáticamente al activar los almacenes.",
        active: true, isDefault: true, createdAt: Date.now(), createdBy: "sistema", deletedAt: null,
      };
      st.warehouses.push(def);
      changed = true;
    }
    const wid = def.id;
    for (const p of st.products || []) {
      if (!p.stocks || typeof p.stocks !== "object") { p.stocks = {}; changed = true; }
      if (!p.stocksInicial || typeof p.stocksInicial !== "object") { p.stocksInicial = {}; changed = true; }
      if (!Object.keys(p.stocksInicial).length) { p.stocksInicial[wid] = Number(p.stockInicial) || 0; changed = true; }
      for (const k of Object.keys(p.stocksInicial)) if (p.stocks[k] === undefined) { p.stocks[k] = 0; changed = true; }
      for (const w of st.warehouses) {
        if (p.stocks[w.id] === undefined) { p.stocks[w.id] = 0; changed = true; }
        if (p.stocksInicial[w.id] === undefined) { p.stocksInicial[w.id] = 0; changed = true; }
      }
    }
    for (const m of st.movements || []) if (!m.warehouseId) { m.warehouseId = wid; changed = true; }
    return changed;
  }

  scheduleSave() {
    this.dirty = true;
    clearTimeout(this._t);
    this._t = setTimeout(() => this.flush(), 400);
  }

  async flush() {
    if (this.maintenance?.enabled) {
      if (this.dirty) writePending(localStorage, this.shared());
      this.setSync("error");
      return false;
    }
    if (this.clearConflictPending) {
      this.onNotice("Hay cambios anteriores a una limpieza que requieren revisión. No se pueden guardar automáticamente; contacte al administrador antes de continuar.", "error");
      return false;
    }
    if (this.saving || !this.dirty) return;
    this.saving = true;
    this.dirty = false;
    this.setSync("saving");
    const payload = this.shared();
    let r = await api("/state", { method: "PUT", body: { version: this.version, state: payload } });
    if (r.status === 413) {
      // El estado no cabía en el servidor: se recorta más y se reintenta una vez.
      const compacto = this.shared();
      compacto.warehouseEntries = recortarEntradas(compacto.warehouseEntries, 400 * 1024);
      r = await api("/state", { method: "PUT", body: { version: this.version, state: compacto } });
    }
    this.saving = false;
    if (r.ok) {
      this.version = r.version;
      this.lastSaved = Date.now();
      this.setSync("ok");
      // La guarda del servidor puede haber recalculado existencias o importes.
      // Se avisa una sola vez por sesión de guardado para no repetir el mensaje.
      const rep = r.integrity?.repaired || 0;
      if (rep && this._repairedNotice !== r.version) {
        this._repairedNotice = r.version;
        this.onNotice(`El servidor comprobó los datos y corrigió las existencias de ${rep} producto(s) con el libro de movimientos.`, "info");
        this._rev++;
      }
      if (this.dirty) {
        // La respuesta confirma solo el estado enviado, no cambios posteriores.
        // Conserva la versión más reciente antes de iniciar el siguiente envío.
        if (!writePending(localStorage, this.shared())) this.onNotice("No se pudo guardar la cola local. Mantén esta página abierta y revisa la sincronización.", "error");
        this.flush();
      } else clearPending(localStorage);
      return true;
    }
    if (r.status === 0) {
      // Sin conexión: los cambios se guardan en este navegador para no perderlos al recargar.
      this.dirty = true;
      const saved = writePending(localStorage, this.shared());
      this.setSync("offline");
      if (!saved) {
        this.onNotice("No se confirmó el guardado y no se pudo conservar la cola en este navegador. No cierres esta página; revisa la conexión y el almacenamiento.", "error");
        return false;
      }
      if (this._offNote) return false;
      this._offNote = true;
      this.onNotice("No se confirmó el guardado del servidor. Los cambios están pendientes en este navegador; la solicitud podría haberse aplicado. Comprueba antes de repetir una venta.", "error");
      return false;
    }
    if (r.status === 423 && r.maintenance) {
      this.dirty = true;
      writePending(localStorage, this.shared());
      this.maintenance = { enabled: 1, reason: r.error };
      this.setSync("error");
      this.onNotice(r.error, "error");
      this.emit(false);
      return false;
    }
    if (r.status === 409) { await this.resolveConflict(); return false; }
    if (r.status === 413) {
      // El estado no cabe en el servidor: NO se recarga (el trabajo de este equipo
      // se conserva en la cola local) y se avisa con claridad.
      this.dirty = true;
      writePending(localStorage, this.shared());
      this.setSync("error");
      this.onNotice("El estado de la base es demasiado grande para guardarlo en el servidor. "
        + "Los cambios quedan guardados en este equipo; recorta el historial de entradas (Entradas) "
        + "o limpia los almacenes que no uses y vuelve a guardar.", "error");
      return false;
    }
    this.setSync("error");
    // 403 permiso, 423 día cerrado: se recarga la versión del servidor
    this.onNotice(r.error, "error");
    await this.reload();
    return false;
  }

  /**
   * Conflicto (otro usuario guardó antes): en vez de descartar lo hecho en este navegador, se
   * fusiona por `updatedAt` —gana el cambio más reciente de cada registro— y se vuelve a guardar.
   */
  async resolveConflict() {
    const fresh = await api("/state");
    if (fresh.status !== 200) {
      this.dirty = true;
      writePending(localStorage, this.shared());
      this.setSync("offline");
      return;
    }
    if (hasWarehouseClearConflict(fresh.state || {}, this.shared())) {
      const snapshot = JSON.stringify({ savedAt: Date.now(), state: this.shared() });
      const saved = writePending(localStorage, this.shared());
      this.clearConflictSnapshot = saved ? null : snapshot;
      this.clearConflictPending = true;
      this.dirty = false;
      this.applyServer(fresh);
      this.setSync("error");
      this.onNotice("Hay cambios anteriores a una limpieza. Se conservan en este navegador sin fusionar; contacte al administrador para revisarlos antes de continuar.", "error");
      this.emit(false);
      return;
    }
    const merged = mergeState(fresh.state || {}, this.shared(), SHARED);
    const keep = { session: this.state.session, users: this.state.users };
    this.state = { ...this.state, ...merged.state, ...keep };
    if (!hasChanges(merged)) {
      // Nada local más reciente: manda el servidor.
      clearPending(localStorage);
      this.version = fresh.version;
      this.setSync("ok");
      this.onNotice("Se cargó la versión más reciente del servidor.", "info");
      this.emit(false);
      return;
    }
    const r = await api("/state", { method: "PUT", body: { version: fresh.version, state: merged.state } });
    if (r.ok) {
      this.version = r.version;
      this.lastSaved = Date.now();
      this.setSync("ok");
      clearPending(localStorage);
      this.onNotice(`Conflicto resuelto: ${describeMerge(merged)}`, "info");
      this.emit(false);
      return;
    }
    // Sigue chocando: se conserva lo local en la cola y se adopta lo del servidor.
    writePending(localStorage, this.shared());
    this.onNotice("Otro usuario guardó antes: se cargó su versión y sus cambios quedan pendientes.", "error");
    await this.reload();
  }

  /** Recupera los cambios que quedaron sin subir en una sesión anterior (W-02). */
  restorePending() {
    const pending = readPending(localStorage);
    if (!pending?.state) return 0;
    const blocked = SHARED.filter((section) => !this.readableSections.has(section)
      && Object.prototype.hasOwnProperty.call(pending.state, section));
    if (blocked.length) {
      this.onNotice("Hay cambios pendientes guardados por otro perfil. No se cargaron para proteger esos datos; vuelve a entrar con un usuario autorizado para revisarlos.", "error");
      return 0;
    }
    const readable = SHARED.filter((section) => this.readableSections.has(section));
    if (!readable.length) return 0;
    if (hasWarehouseClearConflict(this.shared(), pending.state)) {
      this.clearConflictPending = true;
      this.setSync("error");
      this.onNotice("Hay cambios anteriores a una limpieza. Se conservan en este navegador sin fusionar; contacte al administrador para revisarlos antes de continuar.", "error");
      return 0;
    }
    const merged = mergeState(this.shared(), pending.state, readable);
    if (!hasChanges(merged)) { clearPending(localStorage); return 0; }
    this.state = { ...this.state, ...merged.state };
    this.dirty = true;
    this.scheduleSave();
    this.onNotice(`Se recuperaron ${merged.applied} cambio(s) sin guardar de la sesión anterior.`, "info");
    return merged.applied;
  }

  discardClearConflict() {
    if (!this.clearConflictPending) return;
    clearPending(localStorage);
    this.clearConflictPending = false;
    this.clearConflictSnapshot = null;
    this.dirty = false;
    this.setSync("ok");
    this.emit(false);
  }

  setSync(v) {
    if (v === "ok") this._offNote = false;
    if (this.sync === v) return;
    this.sync = v;
    this.onSync?.(v);
  }

  /**
   * Recarga el estado. Si el servidor puede enviar solo las diferencias desde la versión
   * que ya tiene este navegador, se aplica la descarga incremental (S-03): menos datos y
   * el mismo resultado. Cualquier duda cae en la descarga completa, que es la de siempre.
   */
  async reload() {
    const desde = Number(this.version);
    const r = desde > 0 ? await api(`/state?since=${desde}`) : await api("/state");
    if (r.status !== 200) return;
    if (r.full === false && !r.unchanged && r.delta) {
      const tocados = this.applyDelta(r);
      this.setSync("ok");
      if (tocados) this.emit(false);
      return;
    }
    if (r.full === false && r.unchanged) { this.version = r.version; return; }
    this.applyServer(r);
    this.setSync("ok");
    this.emit(false);
  }

  async poll() {
    if (!this.state.session || this.saving) return;
    const operations = await api("/operations/status");
    if (operations.ok) {
      // SQLite devuelve 0/1, mientras la consulta pública devuelve booleanos.
      // Normalizar evita que las dos consultas provoquen redibujados alternos.
      const maintenance = { ...operations.maintenance, enabled: !!operations.maintenance.enabled };
      const changed = JSON.stringify(this.maintenance) !== JSON.stringify(maintenance);
      this.maintenance = maintenance;
      if (changed) this.emit(false);
    }
    await api("/devices/report", { method: "POST", body: { clientVersion: "Web 1.1.0 / shell v80", stateVersion: this.version, pending: !!(this.dirty || this.clearConflictPending) } });
    if (this.maintenance?.enabled) return;
    if (this.dirty) { this.flush(); return; }   // reintento automático tras quedarse sin conexión
    const r = await api("/state/version");
    if (r.status === 200 && (r.version !== this.version || r.closed !== this.closedDays.length)) {
      await this.reload();
      if (r.updatedBy && r.updatedBy !== this.state.session?.displayName) this.onNotice(`Datos actualizados por ${r.updatedBy}.`, "info");
    }
  }

  async init() {
    this.state.settings.theme = localStorage.getItem(THEME) || this.state.settings.theme;
    try { this.state.settings.palette = localStorage.getItem(PALETTE) || this.state.settings.palette; } catch {}
    const me = await api("/me");
    if (me.status === 200 && me.user) {
      setToken(true);
      await this.startSession(me);
    }
    this.emit(false);
    setInterval(() => this.poll(), 12000);
    window.addEventListener?.("online", () => this.dirty && this.flush());
    // Al cerrar la pestaña con cambios sin guardar, se quedan en este equipo.
    window.addEventListener?.("beforeunload", (event) => {
      if (this.clearConflictSnapshot) { event?.preventDefault?.(); if (event) event.returnValue = ""; return; }
      if (this.dirty && !this.clearConflictPending) writePending(localStorage, this.shared());
    });
  }

  async startSession(r) {
    const u = r.user;
    this.state.session = { id: u.id, username: u.username, displayName: u.displayName, role: u.role, email: u.email, totpEnabled: u.totpEnabled, loginAt: Date.now() };
    this.idleMinutes = r.idleMinutes || 20;
    const st = await api("/state");
    if (st.status !== 200) return;
    this.applyServer(st);
    if (!st.state) {
      if (can(u.role, "SEED_BASE")) {
        this.seed();
        const res = await api("/state", { method: "PUT", body: { version: this.version, state: this.shared() } });
        if (res.ok) this.version = res.version;
      } else this.onNotice("El servidor aún no tiene datos. Un administrador debe entrar primero.", "error");
    }
    this.restorePending();
    this.ready = true;
  }

  isClosed(date) { return this.closedDays.some((d) => d.date === date); }
  closedErr(...dates) {
    const d = dates.find((x) => x && this.isClosed(x));
    return d ? { error: `El día ${d} está cerrado. Un administrador debe reabrirlo.` } : null;
  }

  seed() {
    const s = emptyState();
    s.session = this.state.session;
    const admin = { id: s.session?.id, username: s.session?.username || "admin", displayName: s.session?.displayName || "Administrador" };
    const now = Date.now();
    const byName = {};
    s.warehouses = CUBA_MUNICIPALITIES.map(([province, name, code], index) => ({
      id: index === 0 ? WAREHOUSE_DEFAULT_ID : uid("w"), name: municipalWarehouseName(province, name), code,
      location: `${name}, ${province}`,
      notes: index === 0 ? `Inventario histórico de ${SEED.source}.` : "Sin inventario inicial; importe los valores de este municipio.",
      active: true, isDefault: index === 0, createdAt: now, createdBy: admin.displayName, deletedAt: null,
    }));
    s.products = SEED.products.map((p) => {
      const prod = {
        id: uid("p"), name: p.name, category: p.category || categorize(p.name),
        stockInicial: p.stockInicial, stockActual: p.stockInicial,
        stocks: { [WAREHOUSE_DEFAULT_ID]: Number(p.stockInicial) || 0 },
        stocksInicial: { [WAREHOUSE_DEFAULT_ID]: Number(p.stockInicial) || 0 },
        precioVentaUsd: p.precioVentaUsd, precioVenta2Usd: p.precioVenta2Usd || 0,
        precioCostoUsd: p.precioCostoUsd || 0, comisionCup: p.comisionCup,
        minStock: p.stockInicial > 0 ? 1 : 0, observaciones: p.observaciones || "",
        image: null, deletedAt: null, createdAt: now, updatedAt: now,
      };
      byName[normName(p.name)] = prod;
      return prod;
    });
    s.products.sort((a, b) => a.name.localeCompare(b.name, "es"));
    let seq = 0;
    for (const m of SEED.movements) {
      const prod = byName[normName(m.product)];
      if (!prod) continue;
      s.movements.push({
        id: uid("m"), seq: ++seq, date: m.date, productId: prod.id, productName: prod.name,
        type: m.type, quantity: m.quantity, unitPriceUsd: m.unitPriceUsd || 0, center: m.center || "TIENDA",
        warehouseId: WAREHOUSE_DEFAULT_ID,
        unitCostUsd: m.type === "VENTA" ? (m.unitCostUsd == null ? Number(prod.precioCostoUsd) || 0 : Number(m.unitCostUsd) || 0) : 0,
        importedAmountUsd: m.importeUsd == null ? null : Number(m.importeUsd) || 0,
        importedCommissionCup: m.comisionCup == null ? null : Number(m.comisionCup) || 0,
        importeUsd: m.importeUsd == null ? undefined : Number(m.importeUsd) || 0,
        comisionCup: m.comisionCup == null ? undefined : Number(m.comisionCup) || 0,
        domicilioCup: m.domicilioCup || 0, notes: m.notes || "", userName: admin.displayName, importedFrom: "seed",
        ...(m.importKey ? { importBatchKey: `${normName(m.importKey)}::${WAREHOUSE_DEFAULT_ID}` } : {}),
        sourceSheet: m.sourceSheet || "", sourceFormat: m.sourceFormat || "seed", sourceFile: SEED.source,
        createdAt: now + seq, deletedAt: null,
      });
    }
    s.cuadres = SEED.cuadres.map((c) => ({ id: uid("c"), ...c, imported: true }));
    s.rates = SEED.rates.map((r) => ({ id: uid("r"), ...r, userName: "sistema", createdAt: now }));
    s.rates.push({ id: uid("r"), date: "2026-09-01", currency: "MXN", rate: 37, note: "Referencia inicial (editable)", userName: "sistema", createdAt: now });
    s.rates.push({ id: uid("r"), date: "2026-09-01", currency: "EUR", rate: 780, note: "Referencia inicial (editable)", userName: "sistema", createdAt: now });
    s.rates.push({ id: uid("r"), date: "2026-09-01", currency: "MLC", rate: 600, note: "Referencia inicial (editable)", userName: "sistema", createdAt: now });
    s.priceHistory = SEED.priceHistory.map((h) => {
      const prod = byName[normName(h.product)];
      return {
        id: uid("h"), date: h.date, productId: prod?.id || null, productName: h.product, field: h.field, old: h.old, new: h.new,
        userName: "sistema", ts: now, importedFrom: "seed", sourceFormat: h.sourceFormat || "seed", sourceFile: SEED.source,
        sourceSheet: h.sourceSheet || "",
        ...(h.importKey ? { importBatchKey: `${normName(h.importKey)}::${WAREHOUSE_DEFAULT_ID}` } : {}),
      };
    });
    s.audit.push({
      id: uid("a"), userId: admin.id, userName: admin.username, action: "SEED", entity: "database",
      details: `Carga inicial ${SEED.source} (${s.products.length} productos, ${s.movements.length} movimientos, ${s.cuadres.length} cuadres)`,
      timestamp: now,
    });
    s.settings.theme = this.state.settings.theme;
    s.warehouseEntries = s.warehouses.map((w) => ({
      id: uid("e"), ts: now, date: todayISO(), warehouseId: w.id, warehouseName: w.name,
      kind: "CREACION", source: "sistema", userName: admin.displayName,
      summary: w.isDefault
        ? `Almacén «${w.name}» creado con catálogo inicial (${s.products.length} productos)`
        : `Almacén «${w.name}» creado sin existencias; pendiente de cargar valores`,
      items: [], counts: { productos: w.isDefault ? s.products.length : 0 }, undoneAt: null,
    }));
    this.state = s;
    for (const p of s.products) this.recalcProduct(p.id);
  }

  audit(action, entity, details, entityId = null) {
    const u = this.state.session;
    this.state.audit.unshift({
      id: uid("a"),
      userId: u?.id,
      userName: u?.username || "sistema",
      action,
      entity,
      entityId,
      details,
      timestamp: Date.now(),
    });
  }

  /* ================= SESIÓN (servidor) ================= */
  async login(username, password, code, challengeId) {
    const r = await api("/login", { method: "POST", body: challengeId ? { challengeId, code: code || undefined } : { username: username.trim(), password, useChallenge: true } });
    if (r.need2fa && !r.token) {
      if (!r.challengeId) return { error: "Actualiza Web y servidor juntos para usar la verificación temporal segura." };
      return { need2fa: true, challengeId: r.challengeId, error: code ? r.error : null };
    }
    if (!r.user) return { error: r.error };
    setToken(true);
    await this.startSession(r);
    this.emit(false);
    return { ok: true };
  }

  clearSession() {
    setToken(null);
    this.state.session = null;
    this.ready = false;
    this.dirty = false;
  }

  async logout() {
    if (this.dirty) await this.flush();
    await api("/logout", { method: "POST" });
    this.clearSession();
    this.emit(false);
  }

  async resetPassword(username, answer, newPassword, code) {
    const r = await api("/recover", { method: "POST", body: { username, answer, newPassword, code } });
    return r.ok ? { ok: true } : { error: r.error, need2fa: r.need2fa };
  }

  async question(username) {
    return (await api("/question?u=" + encodeURIComponent(username.trim()))).question;
  }

  /* ================= CIERRE DEL DÍA ================= */
  async closeDay(date, note = "") {
    if (this.dirty || this.saving) { await this.flush(); }
    const r = await api("/days/close", { method: "POST", body: { date, note } });
    if (r.ok) await this.reload();
    return r.ok ? { ok: true } : { error: r.error };
  }
  async reopenDay(date, reason) {
    const r = await api("/days/reopen", { method: "POST", body: { date, reason } });
    if (r.ok) await this.reload();
    return r.ok ? { ok: true } : { error: r.error };
  }

  /** Qué municipios faltan (o están duplicados), sin mutar nada. Para el botón de crear. */
  missingMunicipalities() {
    const active = this.warehousesActive().filter((w) => w.active !== false);
    const missing = [], duplicates = [];
    for (const [province, name] of CUBA_MUNICIPALITIES) {
      const matches = active.filter((w) => matchesMunicipality(w, province, name));
      if (matches.length === 0) missing.push(name);
      else if (matches.length > 1) duplicates.push({ name: `${name}, ${province}`, count: matches.length });
    }
    return { missing, duplicates };
  }

  municipalWarehouses() {
    const all = this.warehousesActive().filter((w) => w.active !== false);
    const warehouses = [];
    for (const [province, name] of CUBA_MUNICIPALITIES) {
      const matches = all.filter((w) => matchesMunicipality(w, province, name));
      if (matches.length !== 1) return { error: `Se necesita exactamente un almacén activo para ${name}, ${province}; revisa los nombres antes de continuar.` };
      warehouses.push(matches[0]);
    }
    return { warehouses };
  }

  /** Almacenes municipales que existen (aunque falten otros o haya duplicados).
   *  Para «Eliminar municipios»: no exige que estén los 168. */
  existingMunicipalWarehouses() {
    const active = this.warehousesActive().filter((w) => w.active !== false);
    const seen = new Set();
    const warehouses = [];
    for (const [province, name] of CUBA_MUNICIPALITIES) {
      for (const w of active) {
        if (seen.has(w.id)) continue;
        if (matchesMunicipality(w, province, name)) { seen.add(w.id); warehouses.push(w); }
      }
    }
    return warehouses;
  }

  /** Igual que municipalWarehouses, pero crea los almacenes municipales que falten (existencia cero). Atómico: valida todo antes de tocar nada. */
  ensureMunicipalWarehouses(origin = "simulacion") {
    const active = this.warehousesActive().filter((w) => w.active !== false);
    // Primera pasada: comprobar cuántos coinciden por municipio; no se muta nada todavía.
    const plan = CUBA_MUNICIPALITIES.map(([province, name, code]) => ({
      province, name, code,
      matches: active.filter((w) => matchesMunicipality(w, province, name)),
    }));
    for (const { name, province, matches } of plan)
      if (matches.length > 1)
        return { error: `Hay ${matches.length} almacenes activos reconocidos como ${name}, ${province}; deja exactamente uno antes de continuar.` };
    // Segunda pasada: con la garantía de unicidad, crear los que falten.
    const who = this.state.session?.displayName || "sistema";
    const now = Date.now();
    const warehouses = [], created = [];
    for (const { province, name, code, matches } of plan) {
      if (matches.length === 1) { warehouses.push(matches[0]); continue; }
      const restaurar = origin === "restaurar";
      const whName = municipalWarehouseName(province, name);
      const w = {
        id: uid("w"), name: whName, code, location: `${name}, ${province}`,
        notes: restaurar
          ? `Restaurado con el botón «Crear los ${TOTAL_MUNICIPIOS} municipios». Importa los valores reales de este municipio cuando corresponda.`
          : `Creado por la simulación de ${TOTAL_MUNICIPIOS} municipios. Inventario ficticio; importa los valores reales cuando corresponda.`,
        active: true, isDefault: false, createdAt: now, createdBy: who, deletedAt: null,
      };
      this.state.warehouses.push(w);
      for (const p of this.state.products) {
        p.stocks = p.stocks || {};
        p.stocksInicial = p.stocksInicial || {};
        if (p.stocks[w.id] === undefined) p.stocks[w.id] = 0;
        if (p.stocksInicial[w.id] === undefined) p.stocksInicial[w.id] = 0;
      }
      this.logEntry({
        warehouseId: w.id, kind: "CREACION", source: origin === "restaurar" ? "restauracion" : "simulacion",
        summary: origin === "restaurar"
          ? `Almacén «${whName}» restaurado con el botón Crear los ${TOTAL_MUNICIPIOS} municipios`
          : `Almacén «${whName}» creado por la simulación de ${TOTAL_MUNICIPIOS} municipios`,
        counts: {},
      });
      this.audit("CREATE", "warehouse", whName, w.id);
      warehouses.push(w);
      created.push(whName);
    }
    if (created.length) this.emit();
    return { warehouses, created };
  }

  /** ¿Quedan almacenes municipales de Cuba en la base? */
  hasMunicipalWarehouses() {
    return this.existingMunicipalWarehouses().length > 0;
  }

  /** ¿Es este almacén un municipio de Cuba? */
  isMunicipalWarehouse(warehouse) {
    return CUBA_MUNICIPALITIES.some(([province, name]) => matchesMunicipality(warehouse, province, name));
  }

  /** Crea (o reutiliza) un almacén no municipal donde apoyar la mercancía.
   *  El servidor hace lo mismo cuando una base se queda sin almacenes: la base
   *  nunca puede quedar sin un almacén. Nunca reutiliza un municipio. */
  ensureDefaultWarehouse() {
    const warehouses = this.state.warehouses || (this.state.warehouses = []);
    // Un almacén no municipal ya activo sirve tal cual.
    const reutilizable = warehouses.find((w) => !w.deletedAt && w.active !== false && !this.isMunicipalWarehouse(w));
    if (reutilizable) return reutilizable;
    // El id por defecto puede estar ocupado por un municipio (p. ej. «PINAR DEL RÍO»),
    // así que se usa uno libre si hace falta.
    const ocupado = warehouses.some((w) => w.id === WAREHOUSE_DEFAULT_ID);
    const w = {
      id: ocupado ? uid("w") : WAREHOUSE_DEFAULT_ID,
      name: "ALMACÉN PRINCIPAL", code: "PRI", location: "",
      notes: "Creado automáticamente al eliminar los municipios de Cuba.",
      active: true, isDefault: true, createdAt: Date.now(),
      createdBy: this.state.session?.displayName || "sistema", deletedAt: null,
    };
    warehouses.push(w);
    for (const p of this.state.products) {
      p.stocks = p.stocks || {};
      p.stocksInicial = p.stocksInicial || {};
      if (p.stocks[w.id] === undefined) p.stocks[w.id] = 0;
      if (p.stocksInicial[w.id] === undefined) p.stocksInicial[w.id] = 0;
    }
    this.logEntry({
      warehouseId: w.id, kind: "CREACION", source: "municipal",
      summary: `Almacén «${w.name}» creado para recoger lo que quedara al eliminar los municipios`,
      counts: {},
    });
    this.audit("CREATE", "warehouse", w.name, w.id);
    return w;
  }

  /** Elimina en bloque los almacenes municipales que existan (🗑️ Eliminar municipios).
   *  Solo ADMINISTRADOR. Si alguno tiene existencias o movimientos, hay que indicar
   *  un almacén de destino no municipal al que pasen; si no hay ninguno, se crea el
   *  almacén principal por defecto para que nada se pierda y la base no quede vacía.
   *  Nunca deja la base sin almacenes. Es la contrapartida de «Crear los 168 municipios»:
   *  tras limpiar (🧹) los municipios quedan vacíos y se pueden eliminar sin destino. */
  deleteMunicipalWarehouses(moveTo = null) {
    if (!can(this.state.session?.role, "WAREHOUSE_CLEAR")) return { error: "Solo un administrador puede eliminar los municipios en bloque." };
    const targets = this.existingMunicipalWarehouses();
    if (!targets.length) return { error: "No hay almacenes municipales para eliminar." };
    const targetIds = new Set(targets.map((w) => w.id));
    const remaining = this.warehousesActive().filter((w) => !targetIds.has(w.id));
    // Contenido total a mover (existencias + movimientos, papelera incluida).
    let hasStock = false, movs = 0;
    for (const w of targets) {
      const c = this.warehouseDeletionContents(w.id);
      hasStock = hasStock || c.hasStock;
      movs += c.movements.length;
    }
    let target = moveTo ? this.warehouseById(moveTo) : null;
    if (target && (target.deletedAt || targetIds.has(target.id))) target = null;
    // Si los municipios son los únicos almacenes, se crea el principal por defecto
    // (como hace el servidor): así se pueden eliminar TODOS los municipios de Cuba
    // sin quedarse sin almacén y sin perder existencias ni movimientos.
    if (!remaining.length) {
      const porDefecto = this.ensureDefaultWarehouse();
      remaining.push(porDefecto);
      if (!target) target = porDefecto;
    }
    if ((hasStock || movs) && !target) {
      return {
        error: "Los municipios todavía tienen existencias o movimientos. Elige a qué almacén no municipal moverlos, o limpia primero los municipios.",
        needsTarget: true, movimientos: movs,
        options: remaining.map((o) => ({ id: o.id, name: o.name })),
      };
    }
    const who = this.state.session?.displayName || "sistema";
    const now = Date.now();
    let movedProducts = 0;
    // 1) Se marcan borrados ANTES de repartir: así el recálculo ya no reparte nada a ellos.
    const hadDefault = targets.some((w) => w.isDefault);
    for (const w of targets) {
      w.deletedAt = now;
      w.deletedBy = who;
      w.active = false;
      if (w.isDefault) w.isDefault = false;
    }
    this._rev++; // los `deletedAt` anteriores son in-place: refresca el índice de almacenes
    // 2) Existencias: las REALES pasan al destino y las simuladas no; las claves de los
    //    eliminados se retiran siempre (también cuando no hay nada que mover).
    let huboContenido = hasStock || movs;
    for (const w of targets) {
      for (const p of this.state.products) {
        const si = Number(p.stocksInicial?.[w.id] || 0);
        const s = Number(p.stocks?.[w.id] || 0);
        p.stocks = p.stocks || {};
        p.stocksInicial = p.stocksInicial || {};
        if (si || s) huboContenido = true;
        if ((si || s) && target && !p.demoMunicipios) {
          p.stocksInicial[target.id] = round2((Number(p.stocksInicial[target.id]) || 0) + si);
          p.stocks[target.id] = round2((Number(p.stocks[target.id]) || 0) + s);
          movedProducts++;
        }
        delete p.stocks[w.id];
        delete p.stocksInicial[w.id];
      }
    }
    // 3) Movimientos REALES al destino (papelera incluida); los simulados no se arrastran.
    if (target) {
      for (const m of this.state.movements) {
        if (m.warehouseCleared || m.demoMunicipios) continue;
        if (targetIds.has(this.warehouseOf(m))) m.warehouseId = target.id;
      }
    }
    // 4) Simulación huérfana → retirada: movimientos, productos y entradas de demostración.
    const retirado = this.retirarSimulados([...targetIds]);
    if (huboContenido || retirado.movimientos || retirado.productos) this.state.products.forEach((p) => this.recalcProduct(p.id));
    for (const w of targets) {
      this.logEntry({
        warehouseId: w.id, kind: "ELIMINACION", source: "municipal", warehouseName: w.name,
        summary: `Almacén municipal «${w.name}» eliminado en bloque${target && movedProducts ? `; sus existencias reales pasaron a «${target.name}»` : ""}${retirado.productos || retirado.movimientos ? `; simulación retirada` : ""}`,
        counts: { destino: target?.name || "", simulados: retirado.productos + retirado.movimientos },
      });
      this.audit("DELETE", "warehouse", w.name, w.id);
    }
    if (hadDefault && remaining.length) remaining[0].isDefault = true;
    if (!this.warehouseById(this.warehouseId) || this.warehouseById(this.warehouseId).deletedAt || targetIds.has(this.warehouseId)) {
      this.warehouseId = (target?.id || remaining[0].id);
      try { localStorage.setItem(WAREHOUSE, this.warehouseId); } catch {}
    }
    this.emit();
    return { ok: true, deleted: targets.length, names: targets.map((w) => w.name), movedProducts, movimientos: movs, destino: target?.name || "", destinoId: target?.id || "", simulados: retirado };
  }

  async resetProject(authorization = {}) {
    if (!can(this.state.session?.role, "WAREHOUSE_CLEAR")) return { error: "Solo Administrador." };
    if (this.saving || this.clearConflictPending) return { error: "Resuelve los cambios pendientes antes de vaciar." };
    if (this.dirty && !(await this.flush())) return { error: "Sincroniza los cambios primero." };
    if (this.dirty || this.saving || this.sync !== "ok") return { error: "Se requiere conexión y sincronización completa." };
    this.saving = true;
    try {
      const r = await api("/project/reset", { method: "POST", timeout: 120000, body: { ...authorization, confirmation: "VACIAR PROYECTO" } });
      if (!r.ok) return { error: r.error || "Sin confirmación del servidor: verifica el estado antes de reintentar." };
      clearPending(localStorage);
      this.dirty = false;
      this.clearSession();
      this.emit(false);
      return r;
    } finally { this.saving = false; }
  }

  async clearWarehouse(warehouseId, municipalityIds = null) {
    if (!can(this.state.session?.role, "WAREHOUSE_CLEAR")) return { error: "Solo un administrador puede limpiar el inventario." };
    if (this.clearConflictPending) return { error: "Hay cambios anteriores a una limpieza pendientes de revisión." };
    if (this.saving) return { error: "Espere a que termine el guardado y vuelva a intentarlo." };
    if (this.dirty && !(await this.flush())) return { error: "No se pudieron guardar todos los cambios pendientes. Revise la sincronización." };
    if (this.saving || this.dirty || this.sync === "offline" || this.sync === "error") return { error: "Hay cambios pendientes o sin conexión. Sincronice antes de limpiar." };
    this.saving = true; // también pausa la sincronización periódica durante la operación
    try {
      const body = municipalityIds
        ? { municipalityIds, version: this.version, confirmation: `LIMPIAR ${municipalityIds.length} MUNICIPIOS` }
        : { warehouseId, version: this.version, confirmation: "LIMPIAR" };
      const r = await api("/warehouses/clear", { method: "POST", timeout: 120000, body });
      if (!r.ok) return { error: r.status === 0 ? "No se recibió respuesta. La limpieza podría haberse realizado; recargue y verifique antes de reintentar." : r.error };
      if (this.dirty) {
        writePending(localStorage, this.shared());
        return { error: "La limpieza se completó, pero hay cambios locales pendientes. Recargue y revíselos antes de continuar." };
      }
      const fresh = await api("/state");
      if (fresh.status !== 200 || this.dirty) {
        if (this.dirty) writePending(localStorage, this.shared());
        return { error: "La limpieza se completó, pero no se pudo actualizar la pantalla sin riesgo. Recargue y revise los cambios pendientes." };
      }
      this.applyServer(fresh);
      // El servidor retira lo simulado huérfano; aquí se replica por si la base
      // viene de una versión anterior (idempotente: no cambia nada si ya está).
      this.retirarSimulados([]);
      this.setSync("ok");
      this.emit(false);
      return r;
    } finally { this.saving = false; }
  }

  /* ================= PRODUCTOS (CRUD + papelera) ================= */
  /** Los activos vienen del índice en memoria: no se recomputan en cada llamada. */
  activeProducts() { return this._derived().activeProducts; }
  // Lo retirado por simulado no es papelera: ya no es inventario de nadie.
  trashProducts() { return (Array.isArray(this.state.products) ? this.state.products : []).filter((p) => p.deletedAt && p.deletedReason !== "simulado-retirado"); }
  activeMovements() { return this._derived().activeMovements; }
  trashMovements() { return this.state.movements.filter((m) => m.deletedAt && !m.deletedWith && !m.warehouseCleared); }

  /* ================= CÓDIGOS DE BARRAS ================= */
  findByBarcode(code) { return findByBarcode(this.activeProducts(), code); }

  /* ================= CLIENTES Y FIADOS (por cobrar) ================= */
  activeCustomers() { return (this.state.customers || []).filter((c) => !c.deletedAt); }
  customerById(id) { return (this.state.customers || []).find((c) => c.id === id) || null; }
  activeCredits() { return (this.state.credits || []).filter((c) => !c.deletedAt); }
  creditById(id) { return (this.state.credits || []).find((c) => c.id === id) || null; }
  customerBalance(customerId) { return customerBalance(this.state.credits || [], customerId); }
  totalReceivable() { return totalReceivable(this.state.credits || []); }
  creditPending(credit) { return creditPending(credit); }
  creditStatus(credit) { return creditStatus(credit); }

  saveCustomer(c) {
    if (!can(this.state.session?.role, "CUSTOMER_EDIT")) return { error: "Tu rol no puede gestionar clientes." };
    const name = String(c.name || "").replace(/\s+/g, " ").trim();
    if (name.length < 2) return { error: "El nombre del cliente es obligatorio." };
    const key = normName(name);
    const dup = this.activeCustomers().find((x) => x.id !== c.id && normName(x.name) === key);
    if (dup) return { error: `Ya existe un cliente llamado «${dup.name}».` };
    const who = this.state.session?.displayName || "sistema";
    const fields = {
      name, phone: String(c.phone || "").trim(), email: String(c.email || "").trim(),
      address: String(c.address || "").trim(), notes: String(c.notes || "").trim(),
      creditLimitUsd: Math.max(0, Number(c.creditLimitUsd) || 0), updatedAt: Date.now(), updatedBy: who,
    };
    if (!c.id) {
      const cust = { id: uid("cust"), ...fields, createdAt: Date.now(), createdBy: who, deletedAt: null };
      (this.state.customers ||= []).push(cust);
      this.state.customers.sort((a, b) => a.name.localeCompare(b.name, "es"));
      this.audit("CREATE", "customer", name, cust.id);
      this.emit();
      return { ok: true, id: cust.id };
    }
    const prev = this.customerById(c.id);
    if (!prev || prev.deletedAt) return { error: "Cliente no encontrado." };
    Object.assign(prev, fields);
    this.state.customers.sort((a, b) => a.name.localeCompare(b.name, "es"));
    this.audit("UPDATE", "customer", name, prev.id);
    this.emit();
    return { ok: true, id: prev.id };
  }

  saveCustomersBatch(rows) {
    if (!can(this.state.session?.role, "CUSTOMER_EDIT")) return { error: "Tu rol no puede gestionar clientes." };
    if (!Array.isArray(rows) || !rows.length) return { error: "Añade al menos un cliente." };
    if (rows.length > 200) return { error: "El lote admite como máximo 200 clientes." };
    const names = new Set(this.activeCustomers().map((x) => normName(x.name)));
    const clean = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] || {};
      const name = String(row.name || "").replace(/\s+/g, " ").trim();
      if (name.length < 2) return { error: `Fila ${i + 1}: el nombre debe tener al menos 2 caracteres.` };
      const key = normName(name);
      if (names.has(key)) return { error: `Fila ${i + 1}: ya existe un cliente llamado «${name}» (o está repetido en el lote).` };
      names.add(key);
      const limitText = typeof row.creditLimitUsd === "string" ? row.creditLimitUsd.trim().replace(",", ".") : row.creditLimitUsd;
      const limit = Number(limitText);
      if (row.creditLimitUsd !== "" && row.creditLimitUsd != null && (!Number.isFinite(limit) || limit < 0)) return { error: `Fila ${i + 1}: el límite debe ser un número igual o mayor que cero.` };
      clean.push({ name, phone: String(row.phone || "").trim(), email: String(row.email || "").trim(), address: String(row.address || "").trim(), notes: String(row.notes || "").trim(), creditLimitUsd: Math.max(0, Number.isFinite(limit) ? limit : 0) });
    }
    const who = this.state.session?.displayName || "sistema";
    const now = Date.now();
    for (const fields of clean) {
      const cust = { id: uid("cust"), ...fields, createdAt: now, createdBy: who, updatedAt: now, updatedBy: who, deletedAt: null };
      (this.state.customers ||= []).push(cust);
      this.audit("CREATE", "customer", fields.name, cust.id);
    }
    this.state.customers.sort((a, b) => a.name.localeCompare(b.name, "es"));
    this.emit();
    return { ok: true, count: clean.length };
  }

  deleteCustomer(id) {
    if (!can(this.state.session?.role, "CUSTOMER_EDIT")) return { error: "Tu rol no puede gestionar clientes." };
    const cust = this.customerById(id);
    if (!cust || cust.deletedAt) return { error: "Cliente no encontrado." };
    cust.deletedAt = Date.now();
    cust.deletedBy = this.state.session?.displayName;
    this.audit("TRASH", "customer", cust.name, id);
    this.emit();
    return { ok: true };
  }

  restoreCustomer(id) {
    if (!can(this.state.session?.role, "CUSTOMER_EDIT")) return { error: "Tu rol no puede gestionar clientes." };
    const cust = this.customerById(id);
    if (!cust || !cust.deletedAt) return { error: "Cliente archivado no encontrado." };
    if (this.activeCustomers().some((x) => x.id !== id && normName(x.name) === normName(cust.name))) return { error: "Ya existe un cliente activo con ese nombre." };
    cust.deletedAt = null; delete cust.deletedBy;
    this.audit("RESTORE", "customer", cust.name, id);
    this.emit(); return { ok: true };
  }

  /* ================= PROVEEDORES Y ABASTECIMIENTO ================= */
  activeSuppliers() { return (this.state.suppliers || []).filter((s) => !s.deletedAt); }
  supplierById(id) { return (this.state.suppliers || []).find((s) => s.id === id) || null; }
  saveSupplier(data) {
    if (!can(this.state.session?.role, "WAREHOUSE_EDIT")) return { error: "Tu rol no puede gestionar proveedores." };
    const name = String(data.name || "").replace(/\s+/g, " ").trim();
    if (name.length < 2) return { error: "El nombre del proveedor es obligatorio." };
    const duplicate = this.activeSuppliers().find((x) => x.id !== data.id && normName(x.name) === normName(name));
    if (duplicate) return { error: `Ya existe un proveedor llamado «${duplicate.name}».` };
    const fields = { name, contact: String(data.contact || "").trim(), phone: String(data.phone || "").trim(), email: String(data.email || "").trim(), address: String(data.address || "").trim(), notes: String(data.notes || "").trim(), updatedAt: Date.now(), updatedBy: this.state.session?.displayName || "sistema" };
    let supplier;
    if (data.id) { supplier = this.supplierById(data.id); if (!supplier || supplier.deletedAt) return { error: "Proveedor no encontrado." }; Object.assign(supplier, fields); }
    else { supplier = { id: uid("sup"), ...fields, createdAt: Date.now(), createdBy: this.state.session?.displayName || "sistema", deletedAt: null }; (this.state.suppliers ||= []).push(supplier); }
    this.audit(data.id ? "UPDATE" : "CREATE", "supplier", name, supplier.id); this.emit(); return { ok: true, id: supplier.id };
  }
  archiveSupplier(id) {
    if (!can(this.state.session?.role, "WAREHOUSE_EDIT")) return { error: "Tu rol no puede gestionar proveedores." };
    const supplier = this.supplierById(id); if (!supplier || supplier.deletedAt) return { error: "Proveedor no encontrado." };
    supplier.deletedAt = Date.now(); supplier.deletedBy = this.state.session?.displayName || "sistema";
    this.audit("TRASH", "supplier", supplier.name, id); this.emit(); return { ok: true };
  }
  receiveFromSupplier(data) {
    if (!can(this.state.session?.role, "WAREHOUSE_EDIT")) return { error: "Tu rol no puede registrar abastecimientos." };
    const supplier = this.supplierById(data.supplierId);
    if (!supplier || supplier.deletedAt) return { error: "Selecciona un proveedor activo." };
    const product = this.state.products.find((p) => p.id === data.productId && !p.deletedAt);
    if (!product) return { error: "Selecciona un producto activo." };
    const warehouse = this.warehouseById(data.warehouseId);
    if (!warehouse || warehouse.deletedAt || !warehouse.active) return { error: "Selecciona un almacén activo." };
    const quantity = Number(data.quantity), unitCost = Number(data.unitCostUsd) || 0;
    if (!(quantity > 0) || !Number.isFinite(quantity)) return { error: "La cantidad debe ser mayor que cero." };
    if (unitCost < 0 || !Number.isFinite(unitCost)) return { error: "El costo unitario no puede ser negativo." };
    const date = String(data.date || todayISO());
    const ref = String(data.reference || "").trim();
    const stockBefore = this.stockIn(product, warehouse.id);
    const movement = this.saveMovement({ productId: product.id, type: "ENTRADA", quantity, date, center: "ABASTECIMIENTO", warehouseId: warehouse.id, notes: `Proveedor: ${supplier.name}${ref ? ` · Documento: ${ref}` : ""} · Costo unitario USD: ${round2(unitCost)}` });
    if (movement.error) return movement;
    const receipt = { id: uid("rec"), supplierId: supplier.id, supplierName: supplier.name, productId: product.id, productName: product.name, warehouseId: warehouse.id, warehouseName: warehouse.name, movementId: movement.id, date, quantity, unitCostUsd: round2(unitCost), totalUsd: round2(quantity * unitCost), reference: ref, notes: String(data.notes || "").trim(), createdAt: Date.now(), createdBy: this.state.session?.displayName || "sistema" };
    (this.state.supplierReceipts ||= []).unshift(receipt);
    this.logEntry({ warehouseId: warehouse.id, date, kind: "ABASTECIMIENTO", source: `Proveedor: ${supplier.name}${ref ? ` · ${ref}` : ""}`, summary: `Recepción de ${quantity} × ${product.name} desde ${supplier.name}`, items: [{ productId: product.id, productName: product.name, field: "stock", old: stockBefore, new: this.stockIn(product, warehouse.id) }], counts: { productos: 1, unidades: quantity } });
    this.audit("RECEIVE", "supplier", `${supplier.name} · ${quantity} × ${product.name} → ${warehouse.name}`, receipt.id);
    this.emit(); return { ok: true, id: receipt.id, totalUsd: receipt.totalUsd };
  }

  /** Crea un fiado manual (sin venta de inventario, ej. un préstamo o una venta anotada a mano). */
  createCredit({ customerId, date = todayISO(), dueDate = "", totalUsd, notes = "", concept = "" }) {
    if (!can(this.state.session?.role, "CUSTOMER_EDIT")) return { error: "Tu rol no puede registrar fiados." };
    const cust = this.customerById(customerId);
    if (!cust || cust.deletedAt) return { error: "Elige un cliente válido." };
    const total = round2(totalUsd);
    if (!(total > 0)) return { error: "El importe del fiado debe ser mayor que cero." };
    if (this.isClosed(date)) return this.closedErr(date);
    const limit = Number(cust.creditLimitUsd) || 0;
    if (limit > 0 && round2(this.customerBalance(customerId) + total) > limit) {
      return { error: `Supera el límite de crédito de «${cust.name}» (${limit} USD). Saldo actual: ${this.customerBalance(customerId)} USD.` };
    }
    const credit = {
      id: uid("cred"), customerId, customerName: cust.name, date, dueDate: dueDate || "",
      totalUsd: total, paidUsd: 0, origin: "MANUAL", concept: String(concept || notes || "Fiado manual").trim(),
      movementIds: [], warehouseId: this.activeWarehouseId(), center: "", notes: String(notes || "").trim(),
      payments: [], createdAt: Date.now(), createdBy: this.state.session?.displayName || "sistema", deletedAt: null,
    };
    (this.state.credits ||= []).unshift(credit);
    this.audit("CREDIT", "credit", `Fiado ${total} USD a ${cust.name}${credit.concept ? ` · ${credit.concept}` : ""}`, credit.id);
    this.emit();
    return { ok: true, id: credit.id, total };
  }

  /** Crea varios fiados manuales de forma atómica: valida lote y límites antes de guardar. */
  createCreditsBatch(rows = []) {
    if (!can(this.state.session?.role, "CUSTOMER_EDIT")) return { error: "Tu rol no puede registrar fiados." };
    if (!Array.isArray(rows) || !rows.length) return { error: "Agrega al menos un fiado." };
    if (rows.length > 200) return { error: "El lote admite como máximo 200 fiados." };
    const projected = new Map();
    const clean = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] || {};
      const customerId = String(row.customerId || "");
      const customer = this.customerById(customerId);
      if (!customer || customer.deletedAt) return { error: `Fila ${i + 1}: elige un cliente activo.` };
      const date = String(row.date || todayISO());
      const dateCheck = new Date(`${date}T00:00:00`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(dateCheck.getTime()) || dateCheck.toISOString().slice(0, 10) !== date) return { error: `Fila ${i + 1}: fecha no válida (usa AAAA-MM-DD).` };
      if (this.isClosed(date)) return { error: `Fila ${i + 1}: ${this.closedErr(date).error}` };
      const amountText = typeof row.totalUsd === "string" ? row.totalUsd.trim().replace(",", ".") : row.totalUsd;
      const total = round2(amountText);
      if (!(total > 0)) return { error: `Fila ${i + 1}: el importe debe ser mayor que cero.` };
      const dueDate = String(row.dueDate || "");
      const dueCheck = dueDate ? new Date(`${dueDate}T00:00:00`) : null;
      if (dueDate && (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || Number.isNaN(dueCheck.getTime()) || dueCheck.toISOString().slice(0, 10) !== dueDate)) return { error: `Fila ${i + 1}: fecha de vencimiento no válida.` };
      const prior = projected.has(customerId) ? projected.get(customerId) : this.customerBalance(customerId);
      const limit = Number(customer.creditLimitUsd) || 0;
      if (limit > 0 && round2(prior + total) > limit) return { error: `Fila ${i + 1}: el lote supera el límite de crédito de «${customer.name}» (${limit} USD). Saldo previo del lote: ${prior} USD.` };
      projected.set(customerId, round2(prior + total));
      clean.push({ customer, customerId, date, dueDate, total, concept: String(row.concept || row.notes || "Fiado manual").trim(), notes: String(row.notes || "").trim() });
    }
    const who = this.state.session?.displayName || "sistema";
    const now = Date.now();
    const credits = clean.map(({ customer, customerId, date, dueDate, total, concept, notes }) => ({
      id: uid("cred"), customerId, customerName: customer.name, date, dueDate,
      totalUsd: total, paidUsd: 0, origin: "MANUAL", concept,
      movementIds: [], warehouseId: this.activeWarehouseId(), center: "", notes,
      payments: [], createdAt: now, createdBy: who, deletedAt: null,
    }));
    this.state.credits ||= [];
    for (const credit of credits) {
      this.state.credits.unshift(credit);
      this.audit("CREDIT", "credit", `Fiado ${credit.totalUsd} USD a ${credit.customerName}${credit.concept ? ` · ${credit.concept}` : ""}`, credit.id);
    }
    this.emit();
    return { ok: true, count: credits.length, total: round2(credits.reduce((sum, credit) => sum + credit.totalUsd, 0)) };
  }

  /** Registra un abono/cobro parcial o total de un fiado. */
  addCreditPayment(creditId, { date = todayISO(), amountUsd, method = "EFECTIVO", notes = "" } = {}) {
    if (!can(this.state.session?.role, "CUSTOMER_EDIT")) return { error: "Tu rol no puede registrar abonos." };
    const credit = this.creditById(creditId);
    if (!credit || credit.deletedAt) return { error: "Fiado no encontrado." };
    const amount = round2(amountUsd);
    if (!(amount > 0)) return { error: "El abono debe ser mayor que cero." };
    const pending = creditPending(credit);
    if (amount > pending + 1e-9) return { error: `El abono supera lo pendiente (${pending} USD).` };
    if (this.isClosed(date)) return this.closedErr(date);
    credit.payments = credit.payments || [];
    credit.payments.push({ id: uid("pay"), date, amountUsd: amount, method: String(method || "EFECTIVO"), notes: String(notes || "").trim(), userName: this.state.session?.displayName || "sistema", createdAt: Date.now() });
    credit.paidUsd = round2((Number(credit.paidUsd) || 0) + amount);
    credit.updatedAt = Date.now();
    this.audit("PAYMENT", "credit", `Abono ${amount} USD de ${credit.customerName} · pendiente ${creditPending(credit)} USD`, credit.id);
    this.emit();
    return { ok: true, pending: creditPending(credit) };
  }

  deleteCredit(id) {
    if (!can(this.state.session?.role, "CUSTOMER_EDIT")) return { error: "Tu rol no puede eliminar fiados." };
    const credit = this.creditById(id);
    if (!credit || credit.deletedAt) return { error: "Fiado no encontrado." };
    if ((credit.payments || []).length) return { error: "Este fiado ya tiene abonos; no se puede eliminar. Déjalo cobrado." };
    credit.deletedAt = Date.now();
    credit.deletedBy = this.state.session?.displayName;
    this.audit("TRASH", "credit", `Fiado ${credit.totalUsd} USD de ${credit.customerName} eliminado`, id);
    this.emit();
    return { ok: true };
  }

  /* ================= FICHAS DE COSTO Y CONTROLES IPV =================
     Adaptado de yhquintero/IPV_Fichas-Costos (fichas versionadas, aprobación
     y controles IPV-AAAA-NNNN con foto de la ficha). Los componentes son
     productos del inventario (materialId = producto), sin catálogo duplicado. */
  activeFichas() { return (this.state.fichas || []).filter((f) => !f.deletedAt); }
  fichaById(id) { return (this.state.fichas || []).find((f) => f.id === id) || null; }
  fichasOfProduct(productId) { return this.activeFichas().filter((f) => f.productId === productId).sort((a, b) => b.version - a.version); }
  activeControls() { return (this.state.ipvControls || []).filter((c) => !c.deletedAt); }
  controlById(id) { return (this.state.ipvControls || []).find((c) => c.id === id) || null; }
  /** Raciones posibles con el stock total actual (todos los almacenes). */
  fichaServings(ficha) {
    return servingsFromStock(ficha?.items || [], ficha?.yieldQty, (pid) => {
      const p = this.state.products.find((x) => x.id === pid);
      return p ? Number(p.stockActual) || 0 : 0;
    });
  }
  fichaCostPerServing(ficha) { return costPerServing(ficha?.totalCost, ficha?.yieldQty); }

  saveFicha(data) {
    if (!can(this.state.session?.role, "IPV_EDIT")) return { error: "Tu rol no puede editar Fichas de Costo." };
    const product = this.state.products.find((p) => p.id === data.productId && !p.deletedAt);
    if (!product) return { error: "Elige un producto o servicio válido." };
    const items = (data.items || []).map((it) => ({
      materialId: it.materialId || null,
      description: String(it.description || "").replace(/\s+/g, " ").trim().slice(0, 200),
      quantity: Number(it.quantity) || 0,
      unit: String(it.unit || "unidad").trim().slice(0, 30) || "unidad",
      unitCost: Math.max(0, Number(it.unitCost) || 0),
    }));
    const err = validateFichaData({ productId: product.id, items });
    if (err) return { error: err };
    const { yieldQty, yieldUnit } = normalizeYield(data.yieldQty, data.yieldUnit);
    const who = this.state.session?.displayName || "sistema";
    const fields = {
      productId: product.id, productName: product.name,
      validFrom: String(data.validFrom || todayISO()).slice(0, 10),
      observations: String(data.observations || "").trim().slice(0, 1000),
      regulatory: {
        actorType: String(data.regulatory?.actorType || "").trim().slice(0, 80),
        activity: String(data.regulatory?.activity || "").trim().slice(0, 120),
        pricingMethod: String(data.regulatory?.pricingMethod || "").trim().slice(0, 80),
        comparatorEvidence: String(data.regulatory?.comparatorEvidence || "").trim().slice(0, 1000),
        authorizationReference: String(data.regulatory?.authorizationReference || "").trim().slice(0, 300),
        reviewedBy: String(data.regulatory?.reviewedBy || "").trim().slice(0, 120),
        reviewedAt: String(data.regulatory?.reviewedAt || "").slice(0, 10),
      },
      currency: data.currency === "CUP" ? "CUP" : "USD",
      yieldQty, yieldUnit, items, totalCost: fichaTotal(items),
      updatedAt: Date.now(), updatedBy: who,
    };
    if (!data.id) {
      const ficha = {
        id: uid("ficha"), ...fields, version: nextVersion(this.activeFichas(), product.id),
        status: "Borrador", createdAt: Date.now(), createdBy: who, deletedAt: null,
      };
      (this.state.fichas ||= []).unshift(ficha);
      this.audit("FICHA_CREATE", "ficha", `${product.name} v${ficha.version} · ${fields.totalCost} ${fields.currency}`, ficha.id);
      this.emit();
      return { ok: true, id: ficha.id };
    }
    const prev = this.fichaById(data.id);
    if (!prev || prev.deletedAt) return { error: "Ficha no encontrada." };
    if (prev.status !== "Borrador") return { error: "Solo se pueden editar fichas en estado Borrador. Crea una nueva versión." };
    Object.assign(prev, fields);
    this.audit("FICHA_UPDATE", "ficha", `${product.name} v${prev.version} · ${fields.totalCost} ${fields.currency}`, prev.id);
    this.emit();
    return { ok: true, id: prev.id };
  }

  /** Clona una ficha como siguiente versión en Borrador (la aprobada no se toca). */
  newFichaVersion(id) {
    if (!can(this.state.session?.role, "IPV_EDIT")) return { error: "Tu rol no puede editar Fichas de Costo." };
    const src = this.fichaById(id);
    if (!src || src.deletedAt) return { error: "Ficha no encontrada." };
    const who = this.state.session?.displayName || "sistema";
    const ficha = {
      ...JSON.parse(JSON.stringify(src)), id: uid("ficha"),
      version: nextVersion(this.activeFichas(), src.productId), status: "Borrador",
      createdAt: Date.now(), createdBy: who, updatedAt: Date.now(), updatedBy: who, deletedAt: null,
    };
    (this.state.fichas ||= []).unshift(ficha);
    this.audit("FICHA_VERSION", "ficha", `${src.productName} v${ficha.version} (desde v${src.version})`, ficha.id);
    this.emit();
    return { ok: true, id: ficha.id };
  }

  approveFicha(id) {
    if (!can(this.state.session?.role, "IPV_EDIT")) return { error: "Tu rol no puede aprobar Fichas de Costo." };
    const ficha = this.fichaById(id);
    if (!ficha || ficha.deletedAt) return { error: "Ficha no encontrada." };
    if (ficha.status === "Aprobada") return { error: "Esa ficha ya está aprobada." };
    const err = validateFichaData(ficha);
    if (err) return { error: err };
    ficha.status = "Aprobada";
    ficha.updatedAt = Date.now();
    ficha.updatedBy = this.state.session?.displayName || "sistema";
    this.audit("FICHA_APPROVE", "ficha", `${ficha.productName} v${ficha.version}`, ficha.id);
    this.emit();
    return { ok: true };
  }

  deleteFicha(id) {
    if (!can(this.state.session?.role, "IPV_EDIT")) return { error: "Tu rol no puede editar Fichas de Costo." };
    const ficha = this.fichaById(id);
    if (!ficha || ficha.deletedAt) return { error: "Ficha no encontrada." };
    ficha.deletedAt = Date.now();
    ficha.deletedBy = this.state.session?.displayName;
    this.audit("FICHA_TRASH", "ficha", `${ficha.productName} v${ficha.version}`, id);
    this.emit();
    return { ok: true };
  }

  restoreFicha(id) {
    if (!can(this.state.session?.role, "IPV_EDIT")) return { error: "Tu rol no puede editar Fichas de Costo." };
    const ficha = this.fichaById(id);
    if (!ficha) return { error: "Ficha no encontrada." };
    ficha.deletedAt = null;
    this.audit("FICHA_RESTORE", "ficha", `${ficha.productName} v${ficha.version}`, id);
    this.emit();
    return { ok: true };
  }

  /** Crea el Control IPV de un período: foto exacta de las líneas de la ficha. */
  createControl({ fichaId, period, notes = "" } = {}) {
    if (!can(this.state.session?.role, "IPV_EDIT")) return { error: "Tu rol no puede crear Controles IPV." };
    const ficha = this.fichaById(fichaId);
    if (!ficha || ficha.deletedAt) return { error: "Elige una ficha válida." };
    const per = String(period || "").trim();
    if (!PERIOD_RE.test(per)) return { error: "Indica el período del control en formato AAAA-MM." };
    if (!(ficha.items || []).length) return { error: "No se puede crear un control desde una ficha vacía." };
    if (this.activeControls().some((c) => c.fichaId === fichaId && c.period === per)) {
      return { error: `Ya existe un control de esa ficha para ${per}.` };
    }
    const who = this.state.session?.displayName || "sistema";
    const control = {
      id: uid("ipv"), code: nextControlCode(this.activeControls(), per),
      fichaId, fichaVersion: ficha.version, productId: ficha.productId, productName: ficha.productName,
      currency: ficha.currency || "USD", period: per, status: "Pendiente",
      snapshotTotal: ficha.totalCost, checkedTotal: 0,
      items: JSON.parse(JSON.stringify(ficha.items || [])),
      notes: String(notes || "").trim().slice(0, 1000), validationMessages: [],
      createdAt: Date.now(), createdBy: who, checkedAt: null, deletedAt: null,
    };
    (this.state.ipvControls ||= []).unshift(control);
    this.audit("IPV_CONTROL_CREATE", "ipvControl", `${control.code} · ${ficha.productName} v${ficha.version} · ${per}`, control.id);
    this.emit();
    return { ok: true, id: control.id, code: control.code };
  }

  validateControl(id) {
    if (!can(this.state.session?.role, "IPV_EDIT")) return { error: "Tu rol no puede validar Controles IPV." };
    const control = this.controlById(id);
    if (!control || control.deletedAt) return { error: "Control no encontrado." };
    const ficha = this.fichaById(control.fichaId);
    const r = validateControlData({ ficha, control });
    control.status = r.status;
    control.checkedTotal = r.checkedTotal;
    control.validationMessages = r.messages;
    control.checkedAt = Date.now();
    control.checkedBy = this.state.session?.displayName || "sistema";
    this.audit("IPV_CONTROL_VALIDATE", "ipvControl", `${control.code} · ${r.status} · ${r.checkedTotal} ${control.currency}`, control.id);
    this.emit();
    return { ok: true, status: r.status };
  }

  deleteControl(id) {
    if (!can(this.state.session?.role, "IPV_EDIT")) return { error: "Tu rol no puede editar Controles IPV." };
    const control = this.controlById(id);
    if (!control || control.deletedAt) return { error: "Control no encontrado." };
    control.deletedAt = Date.now();
    control.deletedBy = this.state.session?.displayName;
    this.audit("IPV_CONTROL_TRASH", "ipvControl", control.code, id);
    this.emit();
    return { ok: true };
  }

  restoreControl(id) {
    if (!can(this.state.session?.role, "IPV_EDIT")) return { error: "Tu rol no puede editar Controles IPV." };
    const control = this.controlById(id);
    if (!control) return { error: "Control no encontrado." };
    control.deletedAt = null;
    this.audit("IPV_CONTROL_RESTORE", "ipvControl", control.code, id);
    this.emit();
    return { ok: true };
  }

  saveService(input) {
    if (!can(this.state.session?.role, "INVENTORY_EDIT")) return { error: "Tu rol no puede administrar el catálogo de servicios." };
    if (!input || typeof input !== "object") return { error: "Datos del servicio inválidos." };
    const name = String(input.name || "").replace(/\s+/g, " ").trim();
    const category = String(input.category || "Otros servicios informáticos").trim().slice(0, 80);
    const description = String(input.description || "").trim();
    const included = String(input.included || "").trim();
    const duration = String(input.duration || "").trim();
    const currency = String(input.currency || "USD").toUpperCase();
    const price = input.price === "" || input.price == null ? null : Number(input.price);
    const status = input.status === "ACTIVE" ? "ACTIVE" : "DRAFT";
    if (name.length < 2 || name.length > 120) return { error: "El nombre debe tener entre 2 y 120 caracteres." };
    if (!category || category.length > 80) return { error: "La categoría del servicio no es válida." };
    if (description.length > 1200 || included.length > 1600 || duration.length > 100) return { error: "Uno de los campos supera el límite permitido." };
    if (!/^(USD|CUP|MLC|EUR)$/.test(currency)) return { error: "Moneda no admitida. Elige USD, CUP, MLC o EUR." };
    if (price !== null && (!Number.isFinite(price) || price < 0 || price > 1e12)) return { error: "La tarifa debe ser un número no negativo y válido." };
    const duplicate = (this.state.services || []).find((item) => !item.deletedAt && item.id !== input.id
      && normName(item.name) === normName(name) && normName(item.category) === normName(category));
    if (duplicate) return { error: `Ya existe «${duplicate.name}» en ${duplicate.category}.` };

    const now = Date.now();
    const who = this.state.session?.displayName || "sistema";
    if (!input.id) {
      if ((this.state.services || []).length >= 5000) return { error: "El catálogo llegó a su límite de 5 000 registros." };
      const service = { id: uid("srv"), name, category, description, included, duration, currency, price,
        status, createdAt: now, updatedAt: now, createdBy: who, deletedAt: null };
      (this.state.services ||= []).unshift(service);
      this.audit("SERVICE_CREATE", "service", `${name} · ${category}`, service.id);
      this.emit();
      return { ok: true, id: service.id };
    }
    const service = (this.state.services || []).find((item) => item.id === input.id && !item.deletedAt);
    if (!service) return { error: "Servicio no encontrado." };
    Object.assign(service, { name, category, description, included, duration, currency, price, status, updatedAt: now, updatedBy: who });
    this.audit("SERVICE_UPDATE", "service", `${name} · ${category}`, service.id);
    this.emit();
    return { ok: true, id: service.id };
  }

  deleteService(id) {
    if (!can(this.state.session?.role, "INVENTORY_EDIT")) return { error: "Tu rol no puede administrar el catálogo de servicios." };
    const service = (this.state.services || []).find((item) => item.id === id && !item.deletedAt);
    if (!service) return { error: "Servicio no encontrado." };
    service.deletedAt = Date.now();
    service.deletedBy = this.state.session?.displayName || "sistema";
    this.audit("SERVICE_ARCHIVE", "service", `${service.name} · ${service.category}`, service.id);
    this.emit();
    return { ok: true };
  }

  saveServiceJob(input) {
    if (!can(this.state.session?.role, "INVENTORY_EDIT")) return { error: "Tu rol no puede gestionar trabajos de servicios." };
    if (!input || typeof input !== "object") return { error: "Datos del trabajo inválidos." };
    const service = (this.state.services || []).find((item) => item.id === input.serviceId && !item.deletedAt);
    if (!service) return { error: "Servicio no encontrado o archivado." };
    const customer = (this.state.customers || []).find((item) => item.id === input.customerId && !item.deletedAt);
    if (!customer) return { error: "Selecciona un cliente activo." };
    const hours = Number(input.hours);
    const quoteAmount = input.quoteAmount === "" || input.quoteAmount == null ? null : Number(input.quoteAmount);
    const deliverables = String(input.deliverables || "").trim();
    const status = ["PLANNED", "IN_PROGRESS", "COMPLETED"].includes(input.status) ? input.status : "PLANNED";
    if (!Number.isFinite(hours) || hours < 0 || hours > 100000) return { error: "Las horas deben ser un número entre 0 y 100 000." };
    if (deliverables.length < 2 || deliverables.length > 2000) return { error: "Describe los entregables (2–2 000 caracteres)." };
    if (quoteAmount !== null && (!Number.isFinite(quoteAmount) || quoteAmount < 0 || quoteAmount > 1e12)) return { error: "El importe de cotización no es válido." };
    const currency = String(input.currency || service.currency || "USD").toUpperCase();
    if (!/^(USD|CUP|MLC|EUR)$/.test(currency)) return { error: "Moneda no admitida." };
    const now = Date.now();
    const actor = this.state.session?.displayName || "sistema";
    if (!input.id) {
      if ((this.state.serviceJobs || []).length >= 10000) return { error: "Se alcanzó el límite de 10 000 trabajos." };
      const job = { id: uid("sj"), serviceId: service.id, customerId: customer.id, hours, deliverables,
        quoteAmount, currency, status, createdAt: now, updatedAt: now, createdBy: actor, deletedAt: null };
      (this.state.serviceJobs ||= []).unshift(job);
      this.audit("SERVICE_JOB_CREATE", "serviceJob", service.name, job.id);
      this.emit();
      return { ok: true, id: job.id };
    }
    const job = (this.state.serviceJobs || []).find((item) => item.id === input.id && !item.deletedAt);
    if (!job) return { error: "Trabajo no encontrado." };
    if (job.invoice && (job.serviceId !== service.id || job.customerId !== customer.id || job.hours !== hours || job.deliverables !== deliverables || job.quoteAmount !== quoteAmount || job.currency !== currency || job.status !== status)) return { error: "No se puede modificar un trabajo con factura comercial emitida." };
    Object.assign(job, { serviceId: service.id, customerId: customer.id, hours, deliverables, quoteAmount, currency, status,
      updatedAt: now, updatedBy: actor });
    this.audit("SERVICE_JOB_UPDATE", "serviceJob", service.name, job.id);
    this.emit();
    return { ok: true, id: job.id };
  }

  saveServiceInvoice(jobId, invoice) {
    if (!can(this.state.session?.role, "INVENTORY_EDIT")) return { error: "Tu rol no puede emitir facturas de servicios." };
    const job = (this.state.serviceJobs || []).find((item) => item.id === jobId && !item.deletedAt);
    if (!job) return { error: "Trabajo no encontrado." };
    if (job.status === "CANCELLED") return { error: "No se puede emitir una factura nueva para un trabajo cancelado." };
    if (job.invoice) return { error: "Este trabajo ya tiene una factura comercial emitida e inmutable." };
    if (!invoice || invoice.documentType !== "COMMERCIAL_INVOICE_NOT_TAX" || !/^COM-\d{8}-[A-F0-9]{12}$/.test(String(invoice.number || ""))) return { error: "La factura comercial no es válida." };
    if ((this.state.serviceJobs || []).some((item) => item.id !== job.id && item.invoice?.number === invoice.number)) return { error: "Ya existe una factura con esta referencia." };
    if (Number(invoice.taxRate || 0) !== 0 || Number(invoice.taxAmount || 0) !== 0) return { error: "No se habilitan cálculos fiscales; confirma jurisdicción y requisitos antes de incorporarlos." };
    if (Number(invoice.prepaid || 0) !== 0) return { error: "No registres anticipos al emitir: registra cada pago recibido en el historial conciliado de la factura." };
    const amountFields = ["quantity", "unitPrice", "subtotal", "discount", "taxableAmount", "taxRate", "taxAmount", "total", "prepaid", "amountDue"];
    if (amountFields.some((key) => !Number.isFinite(Number(invoice[key])) || Number(invoice[key]) < 0 || Number(invoice[key]) > 1e12)) return { error: "Los importes de factura deben ser números finitos no negativos dentro del límite permitido." };
    if (Number(invoice.quantity) <= 0 || Number(invoice.quantity) > 1e9 || Number(invoice.taxRate) > 100) return { error: "La cantidad o tasa impositiva supera el límite permitido." };
    let invoiceLines = null;
    if (invoice.lines !== undefined) {
      if (!Array.isArray(invoice.lines) || invoice.lines.length < 1 || invoice.lines.length > 5) return { error: "La factura debe incluir de 1 a 5 líneas." };
      invoiceLines = [];
      for (const line of invoice.lines) {
        const description = String(line?.description || "").trim();
        const quantity = Number(line?.quantity), unitPrice = Number(line?.unitPrice);
        if (Object.keys(line || {}).some((key) => !["description", "quantity", "unitPrice"].includes(key)) || description.length < 1 || description.length > 500 || !Number.isFinite(quantity) || quantity <= 0 || quantity > 100000 || !Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > 1e12) return { error: "Una línea de factura no es válida." };
        invoiceLines.push({ description, quantity, unitPrice: round2(unitPrice) });
      }
    }
    const validDate = (value) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
      const parsed = new Date(`${value}T00:00:00.000Z`);
      return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    };
    if (!validDate(invoice.issueDate) || !validDate(invoice.dueDate) || invoice.dueDate < invoice.issueDate || !["USD", "CUP", "MLC", "EUR"].includes(invoice.currency)) return { error: "Fecha o moneda de factura no válida." };
    const subtotal = invoiceLines ? round2(invoiceLines.reduce((sum, line) => sum + round2(line.quantity * line.unitPrice), 0)) : round2(Number(invoice.quantity) * Number(invoice.unitPrice));
    const taxable = round2(subtotal - Number(invoice.discount));
    const taxAmount = round2(taxable * Number(invoice.taxRate) / 100);
    const total = round2(taxable + taxAmount);
    if (Number(invoice.discount) > subtotal || Number(invoice.subtotal) !== subtotal || Number(invoice.taxableAmount) !== taxable || Number(invoice.taxAmount) !== taxAmount || Number(invoice.total) !== total || Number(invoice.prepaid) > total || Number(invoice.amountDue) !== round2(total - Number(invoice.prepaid))) return { error: "Los totales de factura no coinciden con el desglose calculado." };
    const clean = {
      documentType: "COMMERCIAL_INVOICE_NOT_TAX", number: String(invoice.number), issueDate: invoice.issueDate, dueDate: invoice.dueDate,
      currency: invoice.currency, description: String(invoice.description || "").trim().slice(0, 2000),
      ...(invoiceLines ? { lines: invoiceLines } : {}),
      quantity: Number(invoice.quantity), unitPrice: Number(invoice.unitPrice), subtotal, discount: Number(invoice.discount),
      taxableAmount: taxable, taxRate: Number(invoice.taxRate), taxAmount, total, prepaid: Number(invoice.prepaid), amountDue: round2(total - Number(invoice.prepaid)),
      paymentAccountId: invoice.paymentAccountId ? String(invoice.paymentAccountId).slice(0, 64) : null,
      paymentAccountLabel: String(invoice.paymentAccountLabel || "").slice(0, 140),
      notes: String(invoice.notes || "").slice(0, 1000), issuedAt: Number(invoice.issuedAt) || Date.now(),
      issuedBy: String(this.state.session?.displayName || "sistema").slice(0, 120),
    };
    if (!clean.description) return { error: "La descripción es obligatoria." };
    job.invoice = clean;
    job.updatedAt = Date.now();
    job.updatedBy = clean.issuedBy;
    this.audit("SERVICE_COMMERCIAL_INVOICE_ISSUED", "serviceInvoice", `${clean.number} · ${clean.currency} ${clean.total}`, job.id);
    this.emit();
    return { ok: true, id: job.id, number: clean.number };
  }

  cancelServiceJob(id, reason) {
    if (!can(this.state.session?.role, "INVENTORY_EDIT")) return { error: "Tu rol no puede gestionar trabajos de servicios." };
    const job = (this.state.serviceJobs || []).find((item) => item.id === id && !item.deletedAt);
    if (!job) return { error: "Trabajo no encontrado." };
    if (["COMPLETED", "CANCELLED"].includes(job.status)) return { error: "Solo se pueden cancelar trabajos planificados o en curso." };
    const cleanReason = String(reason || "").trim();
    if (cleanReason.length < 3 || cleanReason.length > 500) return { error: "Indica un motivo de cancelación (3–500 caracteres)." };
    const actor = String(this.state.session?.displayName || "sistema").slice(0, 120);
    const event = { id: uid("svc"), type: "CANCELLED", reason: cleanReason, at: Date.now(), by: actor };
    (job.history ||= []).push(event);
    job.status = "CANCELLED";
    job.cancelReason = cleanReason;
    job.cancelledAt = event.at;
    job.cancelledBy = actor;
    job.updatedAt = event.at;
    job.updatedBy = actor;
    this.audit("SERVICE_JOB_CANCEL", "serviceJob", `${job.id} · ${cleanReason}`, job.id);
    this.emit();
    return { ok: true, id: job.id };
  }

  serviceInvoiceAmounts(job) {
    const invoice = job?.invoice;
    if (!invoice) return { paid: 0, credited: 0, due: 0 };
    const paid = round2((job.invoicePayments || []).reduce((sum, item) => sum + Number(item.amount || 0), 0));
    const credited = round2((job.invoiceCredits || []).reduce((sum, item) => sum + Number(item.amount || 0), 0));
    return { paid, credited, due: round2(Math.max(0, Number(invoice.total) - paid - credited)) };
  }

  recordServiceInvoicePayment(jobId, input) {
    if (!can(this.state.session?.role, "INVENTORY_EDIT")) return { error: "Tu rol no puede registrar pagos de servicios." };
    const job = (this.state.serviceJobs || []).find((item) => item.id === jobId && !item.deletedAt && item.invoice);
    if (!job) return { error: "No se encontró una factura comercial para este trabajo." };
    const amount = round2(Number(input?.amount)), date = String(input?.date || ""), reference = String(input?.reference || "").trim();
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) return { error: "El importe del pago debe ser positivo y válido." };
    const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00.000Z`) : null;
    if (!parsedDate || !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) return { error: "La fecha del pago no es válida." };
    if (reference.length > 300) return { error: "La referencia del pago no puede superar 300 caracteres." };
    const balance = this.serviceInvoiceAmounts(job);
    if (amount > balance.due) return { error: "El pago supera el saldo pendiente actual." };
    const payment = { id: uid("spay"), amount: round2(amount), date, reference, at: Date.now(), by: String(this.state.session?.displayName || "sistema").slice(0, 120) };
    (job.invoicePayments ||= []).push(payment);
    this.audit("SERVICE_INVOICE_PAYMENT_RECORDED", "serviceInvoice", `${job.invoice.number} · ${payment.amount} ${job.invoice.currency}`, job.id);
    this.emit();
    return { ok: true, id: payment.id };
  }

  recordServiceCreditNote(jobId, input) {
    if (!can(this.state.session?.role, "INVENTORY_EDIT")) return { error: "Tu rol no puede registrar notas de crédito." };
    const job = (this.state.serviceJobs || []).find((item) => item.id === jobId && !item.deletedAt && item.invoice);
    if (!job) return { error: "No se encontró una factura comercial para este trabajo." };
    const amount = round2(Number(input?.amount)), reason = String(input?.reason || "").trim();
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) return { error: "El importe de la nota debe ser positivo y válido." };
    if (reason.length < 3 || reason.length > 500) return { error: "Indica un motivo (3–500 caracteres)." };
    const balance = this.serviceInvoiceAmounts(job);
    const isVoid = input?.void === true;
    if (isVoid && ((job.invoicePayments || []).length || (job.invoiceCredits || []).length || Number(job.invoice.prepaid || 0) !== 0 || amount !== Number(job.invoice.total))) return { error: "La anulación comercial completa solo es posible antes de registrar pagos o notas; conserva la factura y emite una nota de crédito parcial si corresponde." };
    if (!isVoid && amount > balance.due) return { error: "La nota supera el saldo pendiente. Para reembolsos de pagos registrados, usa el proceso de reembolso externo y conserva su comprobante." };
    const note = { id: uid("scn"), number: `NC-${Date.now().toString(36).toUpperCase()}-${uid("x").slice(-6).toUpperCase()}`, amount: round2(amount), reason, ...(isVoid ? { void: true } : {}), at: Date.now(), by: String(this.state.session?.displayName || "sistema").slice(0, 120) };
    (job.invoiceCredits ||= []).push(note);
    this.audit(isVoid ? "SERVICE_COMMERCIAL_INVOICE_VOIDED" : "SERVICE_INVOICE_CREDIT_NOTE", "serviceInvoice", `${note.number} · ${note.amount} ${job.invoice.currency} · ${reason}`, job.id);
    this.emit();
    return { ok: true, id: note.id, number: note.number };
  }

  deleteServiceJob(id) {
    if (!can(this.state.session?.role, "INVENTORY_EDIT")) return { error: "Tu rol no puede gestionar trabajos de servicios." };
    const job = (this.state.serviceJobs || []).find((item) => item.id === id && !item.deletedAt);
    if (!job) return { error: "Trabajo no encontrado." };
    job.deletedAt = Date.now();
    job.deletedBy = this.state.session?.displayName || "sistema";
    this.audit("SERVICE_JOB_ARCHIVE", "serviceJob", job.id, job.id);
    this.emit();
    return { ok: true };
  }

  saveProduct(p) {
    const name = String(p.name || "").replace(/\s+/g, " ").trim().toUpperCase();
    const key = normName(name);
    const dup = this.state.products.find((x) => normName(x.name) === key && x.id !== p.id);
    if (dup && dup.deletedAt) return { error: `"${dup.name}" está en la Papelera. Restáuralo en lugar de crearlo de nuevo.`, trashId: dup.id };
    if (dup) return { error: `Ya existe un producto llamado "${dup.name}".` };
    const barcode = normalizeBarcode(p.barcode);
    if (barcode) {
      const dupCode = this.state.products.find((x) => x.id !== p.id && !x.deletedAt && normalizeBarcode(x.barcode) === barcode);
      if (dupCode) return { error: `El código de barras ${barcode} ya lo usa «${dupCode.name}».` };
      p = { ...p, barcode };
    }
    const today = todayISO();
    const who = this.state.session?.displayName || "sistema";
    const wid = p.warehouseId || this.activeWarehouseId();
    if (!p.id) {
      const inicial = Number(p.stockInicial) || 0;
      const prod = {
        id: uid("p"), name, category: p.category || categorize(name),
        stockInicial: inicial, stockActual: inicial,
        stocks: { [wid]: inicial }, stocksInicial: { [wid]: inicial },
        precioVentaUsd: p.precioVentaUsd, precioVenta2Usd: p.precioVenta2Usd || 0,
        precioCostoUsd: p.precioCostoUsd || 0, comisionCup: p.comisionCup, minStock: p.minStock ?? 1,
        barcode,
        observaciones: p.observaciones || "", image: p.image || null,
        deletedAt: null, createdAt: Date.now(), updatedAt: Date.now(),
      };
      this.state.products.push(prod);
      for (const f of PRICE_FIELDS) if (prod[f]) this.state.priceHistory.unshift({ id: uid("h"), date: today, ts: Date.now(), productId: prod.id, productName: name, field: f, old: null, new: prod[f], userName: who });
      this.audit("CREATE", "product", `${name} · alta en «${this.warehouseName(wid)}»`, prod.id);
      this.recalcProduct(prod.id);
      p.id = prod.id;
    } else {
      const prev = this.state.products.find((x) => x.id === p.id);
      if (!prev) return { error: "Producto no encontrado." };
      for (const f of PRICE_FIELDS) {
        if (p[f] !== undefined && Number(p[f]) !== Number(prev[f] || 0)) {
          this.state.priceHistory.unshift({ id: uid("h"), date: today, ts: Date.now(), productId: prev.id, productName: name, field: f, old: prev[f] || 0, new: Number(p[f]), userName: who });
        }
      }
      const oldName = prev.name;
      const oldInicial = Number(prev.stocksInicial?.[wid] || 0);
      const { warehouseId: _wh, ...fields } = p;
      Object.assign(prev, { ...fields, name, image: p.image === undefined ? prev.image : p.image, updatedAt: Date.now() });
      prev.stocks = prev.stocks || {};
      prev.stocksInicial = prev.stocksInicial || {};
      if (p.stockInicial !== undefined && Number(p.stockInicial) !== oldInicial) prev.stocksInicial[wid] = Number(p.stockInicial) || 0;
      if (oldName !== name) this.state.movements.forEach((m) => { if (m.productId === prev.id) m.productName = name; });
      this.recalcProduct(prev.id);
      this.audit("UPDATE", "product", name, prev.id);
    }
    this.state.products.sort((a, b) => a.name.localeCompare(b.name, "es"));
    this.emit();
    return { ok: true, id: p.id };
  }

  deleteProduct(id) {
    const p = this.state.products.find((x) => x.id === id);
    if (!p || p.deletedAt) return { error: "Producto no encontrado." };
    const lk = this.productLocked(id);
    if (lk) return lk;
    const ts = Date.now();
    p.deletedAt = ts;
    p.deletedBy = this.state.session?.displayName;
    this.state.movements.forEach((m) => { if (m.productId === id && !m.deletedAt) { m.deletedAt = ts; m.deletedWith = id; } });
    this.audit("TRASH", "product", p.name, id);
    this.emit();
    return { ok: true };
  }

  restoreProduct(id) {
    const p = this.state.products.find((x) => x.id === id);
    if (!p) return { error: "No encontrado." };
    const key = normName(p.name);
    if (this.state.products.some((x) => x.id !== id && !x.deletedAt && normName(x.name) === key)) return { error: "Ya existe un producto activo con ese nombre." };
    p.deletedAt = null;
    this.state.movements.forEach((m) => { if (m.deletedWith === id) { m.deletedAt = null; delete m.deletedWith; } });
    this.recalcProduct(id);
    this.audit("RESTORE", "product", p.name, id);
    this.emit();
    return { ok: true };
  }

  productLocked(id) {
    const m = this.state.movements.find((x) => x.productId === id && this.isClosed(x.date));
    return m ? { error: `Tiene movimientos en el día cerrado ${m.date}; no se puede eliminar.` } : null;
  }

  purgeProduct(id) {
    const lk = this.productLocked(id);
    if (lk) return lk;
    const p = this.state.products.find((x) => x.id === id);
    this.state.products = this.state.products.filter((x) => x.id !== id);
    this.state.movements = this.state.movements.filter((m) => m.productId !== id);
    this.audit("PURGE", "product", `${p?.name} eliminado definitivamente`, id);
    this.emit();
    return { ok: true };
  }

  /* ================= MOVIMIENTOS (CRUD + papelera) ================= */
  saveMovement(data) {
    const old = data.id && this.state.movements.find((m) => m.id === data.id);
    if (old?.warehouseCleared) return { error: "El movimiento fue eliminado al limpiar el almacén." };
    const ce = this.closedErr(data.date, old?.date);
    if (ce) return ce;
    const prod = this.state.products.find((p) => p.id === data.productId && !p.deletedAt);
    if (!prod) return { error: "Producto no encontrado." };
    const q = Number(data.quantity);
    if (!(q > 0)) return { error: "La cantidad debe ser mayor que cero." };
    const snapshot = JSON.stringify(this.state.movements);
    const wid = data.warehouseId && this.warehouseById(data.warehouseId) ? data.warehouseId : this.warehouseOf(old) || this.activeWarehouseId();
    const fields = {
      date: data.date, productId: prod.id, productName: prod.name, type: data.type, quantity: q,
      warehouseId: wid,
      unitPriceUsd: data.type === "VENTA" ? (data.unitPriceUsd === "" || data.unitPriceUsd == null ? prod.precioVentaUsd : Number(data.unitPriceUsd)) : 0,
      unitCostUsd: data.type === "VENTA" ? Number(old?.unitCostUsd ?? prod.precioCostoUsd) || 0 : 0,
      center: data.center || "TIENDA", domicilioCup: Number(data.domicilioCup) || 0, notes: data.notes || "",
    };
    // Importe y costo congelados en la línea (misma fórmula que la guarda del servidor).
    fields.importeUsd = data.type === "VENTA" ? round2(q * (Number(fields.unitPriceUsd) || 0)) : 0;
    fields.costoUsd = data.type === "VENTA" ? round2(q * (Number(fields.unitCostUsd) || 0)) : 0;
    let mov, oldProductId = null;
    if (data.id) {
      mov = this.state.movements.find((m) => m.id === data.id);
      if (!mov) return { error: "Movimiento no encontrado." };
      oldProductId = mov.productId;
      Object.assign(mov, fields, { updatedAt: Date.now(), updatedBy: this.state.session?.displayName });
    } else {
      mov = { id: uid("m"), ...fields, userName: this.state.session?.displayName, createdAt: Date.now(), deletedAt: null };
      this.state.movements.unshift(mov);
    }
    const bad = [prod.id, oldProductId].filter(Boolean).map((id) => this.recalcProduct(id)).find((r) => r.error);
    if (bad) {
      this.state.movements = JSON.parse(snapshot);
      [prod.id, oldProductId].filter(Boolean).forEach((id) => this.recalcProduct(id));
      return bad;
    }
    this.audit(data.id ? "UPDATE" : "CREATE", "movement", `${mov.type} ${q} × ${prod.name}`, mov.id);
    this.emit();
    return { ok: true, id: mov.id };
  }

  deleteMovement(id) {
    const m = this.state.movements.find((x) => x.id === id);
    if (!m) return { error: "No encontrado." };
    if (this.isClosed(m.date)) return this.closedErr(m.date);
    m.deletedAt = Date.now();
    const r = this.recalcProduct(m.productId);
    if (r.error) { m.deletedAt = null; this.recalcProduct(m.productId); return { error: "No se puede eliminar: " + r.error }; }
    this.audit("TRASH", "movement", `${m.type} ${m.quantity} × ${m.productName}`, id);
    this.emit();
    return { ok: true };
  }

  restoreMovement(id) {
    const m = this.state.movements.find((x) => x.id === id);
    if (!m) return { error: "No encontrado." };
    const p = this.state.products.find((x) => x.id === m.productId);
    if (!p || p.deletedAt) return { error: "Primero restaura el producto de este movimiento." };
    if (this.isClosed(m.date)) return this.closedErr(m.date);
    m.deletedAt = null;
    const r = this.recalcProduct(m.productId);
    if (r.error) { m.deletedAt = Date.now(); this.recalcProduct(m.productId); return r; }
    this.audit("RESTORE", "movement", `${m.type} ${m.quantity} × ${m.productName}`, id);
    this.emit();
    return { ok: true };
  }

  purgeMovement(id) {
    const m = this.state.movements.find((x) => x.id === id);
    if (m && this.isClosed(m.date)) return this.closedErr(m.date);
    this.state.movements = this.state.movements.filter((x) => x.id !== id);
    this.audit("PURGE", "movement", `${m?.type} ${m?.productName}`, id);
    this.emit();
    return { ok: true };
  }

  emptyTrash() {
    const ids = new Set(this.trashProducts().filter((p) => !this.productLocked(p.id)).map((p) => p.id));
    this.state.products = this.state.products.filter((p) => !ids.has(p.id));
    this.state.movements = this.state.movements.filter((m) => m.warehouseCleared || this.isClosed(m.date) || (!m.deletedAt && !ids.has(m.productId)));
    this.audit("PURGE", "trash", "Papelera vaciada");
    this.emit();
  }

  /** Recalcula stock, importes y comisiones de un producto en orden cronológico, almacén por almacén. */
  recalcProduct(productId) {
    const prod = this.state.products.find((p) => p.id === productId);
    if (!prod) return { ok: true };
    if (!prod.stocks || typeof prod.stocks !== "object") prod.stocks = {};
    if (!prod.stocksInicial || typeof prod.stocksInicial !== "object") prod.stocksInicial = {};
    const soloGestor = this.state.settings.comisionSoloGestor;
    const wids = new Set([...Object.keys(prod.stocks), ...Object.keys(prod.stocksInicial), ...this.warehousesActive().map((w) => w.id)]);
    for (const m of this.state.movements) if (m.productId === productId && !m.deletedAt) wids.add(this.warehouseOf(m));
    const movs = this.state.movements
      .filter((m) => m.productId === productId && !m.deletedAt)
      .map((m) => ({ m, wid: this.warehouseOf(m) }))
      .sort((a, b) => a.m.date.localeCompare(b.m.date) || (a.m.createdAt || 0) - (b.m.createdAt || 0));
    let err = null;
    for (const wid of wids) {
      let stock = Number(prod.stocksInicial[wid]) || 0;
      prod.stocksInicial[wid] = stock;
      for (const { m, wid: mw } of movs) {
        if (mw !== wid) continue;
        m.stockInicial = stock;
        m.stockFinal = stockFinal(stock, m.type, m.quantity);
        // Misma fórmula que la guarda del servidor (server/guarda.py): si aquí se
        // calculara distinto, cada guardado vendría "descuadrado" y el servidor
        // tendría que repararlo. La comisión no depende del tipo de movimiento:
        // es un dato del producto que se captura en ese momento.
        const importeCalculado = m.importedAmountUsd != null
          ? m.importedAmountUsd
          : round2((Number(m.quantity) || 0) * (Number(m.unitPriceUsd) || 0));
        m.importeUsd = m.type === "VENTA" ? round2(importeCalculado) : 0;
        if (m.type === "VENTA") {
          if (m.unitCostUsd == null) m.unitCostUsd = Number(prod.precioCostoUsd) || 0;
          m.costoUsd = round2(m.quantity * (Number(m.unitCostUsd) || 0));
        } else {
          m.costoUsd = 0;
        }
        m.comisionCup = m.importedCommissionCup != null
          ? round2(m.importedCommissionCup)
          : (!soloGestor || m.center === "GESTOR" ? round2((Number(m.quantity) || 0) * (Number(prod.comisionCup) || 0)) : 0);
        if (m.stockFinal < -1e-9 && !err) err = `Stock insuficiente de ${prod.name} en «${this.warehouseName(wid)}» el ${m.date} (quedaría en ${m.stockFinal}).`;
        stock = m.stockFinal;
      }
      prod.stocks[wid] = round2(stock);
    }
    prod.stockInicial = round2(Object.values(prod.stocksInicial).reduce((a, v) => a + (Number(v) || 0), 0));
    prod.stockActual = round2(Object.values(prod.stocks).reduce((a, v) => a + (Number(v) || 0), 0));
    return err ? { error: err } : { ok: true };
  }

  /* ================= TIPOS DE CAMBIO (historial diario) ================= */
  rateOn(currency, date = todayISO()) {
    const list = this.state.rates.filter((r) => r.currency === currency && r.date <= date)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0));
    return list.length ? list[list.length - 1].rate : (currency === "USD" ? this.state.settings.defaultCupUsd : 0);
  }

  importEltoqueRates(data) {
    if (!can(this.state.session?.role, "EXCHANGE_EDIT")) return { error: "Tu rol no puede modificar tasas." };
    const currencies = ["USD", "EUR", "MLC", "CAD", "MXN", "ZELLE", "CLA"];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data?.date || "") || !data.publishedAt ||
        currencies.some((c) => !Number.isFinite(data.rates?.[c]) || data.rates[c] <= 0)) {
      return { error: "La fuente no devolvió tasas completas y válidas." };
    }
    const note = `elTOQUE · mercado informal · publicado ${data.publishedAt} · ${data.source}`;
    for (const currency of currencies) this.saveRate({ currency, rate: data.rates[currency], date: data.date, note });
    return { ok: true, count: currencies.length, date: data.date };
  }

  importDivisaRates(data) {
    if (!can(this.state.session?.role, "EXCHANGE_EDIT")) return { error: "Tu rol no puede modificar tasas." };
    const currencies = ["USD", "EUR", "MLC", "CAD", "MXN", "ZELLE", "CLA"];
    const rates = data?.rates;
    if (data?.source !== "https://cubadivisas.com/" || !/^\d{4}-\d{2}-\d{2}$/.test(data?.date || "") ||
        !data.publishedAt || !rates || typeof rates !== "object" || Array.isArray(rates) ||
        !Object.hasOwn(rates, "USD") || Object.entries(rates).some(([c, value]) =>
          !currencies.includes(c) || !Number.isFinite(value) || value <= 0 || value >= 1000000)) {
      return { error: "Divisa no devolvió tasas válidas." };
    }
    const note = `Divisa · mercado informal · publicado ${data.publishedAt} · ${data.source}`;
    const found = currencies.filter((c) => Object.hasOwn(rates, c));
    for (const currency of found) this.saveRate({ currency, rate: rates[currency], date: data.date, note });
    return { ok: true, count: found.length, date: data.date, missing: currencies.filter((c) => !found.includes(c)) };
  }

  saveRate({ id, currency, rate, date, note }) {
    rate = Number(rate);
    if (!(rate > 0)) return { error: "La tasa debe ser mayor que cero." };
    if (!currency) return { error: "Moneda requerida." };
    const who = this.state.session?.displayName;
    const update = (r, fields) => {
      // Repetir una consulta sin cambios no crea una revisión ficticia.
      if (r.currency === fields.currency && r.rate === fields.rate && r.date === fields.date && (r.note || "") === (fields.note || "")) return;
      const history = Array.isArray(r.revisionHistory) ? r.revisionHistory : [];
      r.revisionHistory = [...history, { currency: r.currency, rate: r.rate, date: r.date,
        note: r.note || "", userName: r.userName || "", recordedAt: r.updatedAt || r.createdAt || null }];
      Object.assign(r, fields, { userName: who, updatedAt: Date.now() });
    };
    if (id) {
      const r = this.state.rates.find((x) => x.id === id);
      if (!r) return { error: "No encontrado." };
      update(r, { currency, rate, date, note });
      this.audit("UPDATE", "exchange", `${currency} = ${rate} CUP (${date})`, id);
    } else {
      const same = this.state.rates.find((x) => x.currency === currency && x.date === date);
      if (same) {
        update(same, { currency, rate, date, note: note || same.note });
      } else {
        this.state.rates.push({ id: uid("r"), currency, rate, date, note, userName: who, createdAt: Date.now() });
      }
      this.audit("EXCHANGE", "exchange", `${currency} = ${rate} CUP (${date})`);
    }
    this.emit();
    return { ok: true };
  }

  deleteRate(id) {
    const r = this.state.rates.find((x) => x.id === id);
    this.state.rates = this.state.rates.filter((x) => x.id !== id);
    this.audit("DELETE", "exchange", `${r?.currency} ${r?.rate} (${r?.date})`, id);
    this.emit();
    return { ok: true };
  }

  /* ================= CUADRE DIARIO ================= */
  cuadreFor(date) {
    let c = this.state.cuadres.find((x) => x.date === date);
    if (!c) {
      const prev = [...this.state.cuadres].filter((x) => x.date < date).sort((a, b) => b.date.localeCompare(a.date))[0];
      c = { id: null, date, cupUsd: this.rateOn("USD", date) };
      for (const k of CUADRE_FIELDS) c[k] = 0;
      if (prev) { c.fondoCupEfectivo = prev.fondoCupEfectivo || 0; c.fondoCupTarjeta = prev.fondoCupTarjeta || 0; c.fondoUsd = prev.fondoUsd || 0; }
    }
    return c;
  }

  saveCuadre(c) {
    if (this.isClosed(c.date)) return this.closedErr(c.date);
    if (!c.id) { c.id = uid("c"); this.state.cuadres.push(c); }
    else { const i = this.state.cuadres.findIndex((x) => x.id === c.id); this.state.cuadres[i] = c; }
    c.imported = false;
    c.updatedBy = this.state.session?.displayName;
    if (c.cupUsd > 0 && Number(this.rateOn("USD", c.date)) !== Number(c.cupUsd)) {
      this.state.rates.push({ id: uid("r"), currency: "USD", rate: Number(c.cupUsd), date: c.date, note: "Cuadre diario", userName: c.updatedBy, createdAt: Date.now() });
    }
    this.audit("CUADRE", "cuadre", `Cuadre ${c.date}`, c.id);
    this.emit();
  }

  deleteCuadre(id) {
    const c = this.state.cuadres.find((x) => x.id === id);
    if (c && this.isClosed(c.date)) return this.closedErr(c.date);
    this.state.cuadres = this.state.cuadres.filter((x) => x.id !== id);
    this.audit("DELETE", "cuadre", `Cuadre ${c?.date}`, id);
    this.emit();
  }

  saveWeekly(weekStart, data) {
    if (!can(this.state.session?.role, "WEEKLY_EDIT")) return { error: "Tu rol no puede editar gastos semanales." };
    const current = { ...(this.state.weekly[weekStart] || {}) };
    // Migra el campo antiguo al nuevo al guardar, sin perder semanas históricas.
    if (current.salarioAlmaceneros == null && current.salarioLeo != null) current.salarioAlmaceneros = current.salarioLeo;
    delete current.salarioLeo;
    this.state.weekly[weekStart] = { ...current, ...data };
    this.audit("INFORME", "weekly", `Informe semanal ${weekStart}`);
    this.emit();
    return { ok: true };
  }

  /* ================= PUNTO DE VENTA ================= */
  posCheckout(cart, { date, center, domicilioCup = 0, notes = "", warehouseId = null, paymentType = "CONTADO", customerId = null, dueDate = "" }) {
    if (!can(this.state.session?.role, "MOVEMENT_CREATE")) return { error: "Tu rol no puede registrar ventas." };
    if (!Array.isArray(cart) || !cart.length) return { error: "El carrito está vacío." };
    if (this.isClosed(date)) return this.closedErr(date);
    const wid = warehouseId || this.activeWarehouseId();
    const warehouse = this.warehouseById(wid);
    if (!warehouse || warehouse.deletedAt || warehouse.active === false) return { error: "El almacén seleccionado ya no está disponible. Revisa el carrito." };
    // Validar todas las líneas antes de tocar movimientos: un producto eliminado
    // o una cantidad inválida no puede dejar una venta parcialmente registrada.
    for (const item of cart) {
      const product = this.state.products.find(p => p.id === item?.productId);
      if (!product || product.deletedAt) return { error: "Un producto del carrito ya no está disponible. Revisa el carrito." };
      if (item.qty == null || String(item.qty).trim() === "" || !Number.isFinite(Number(item.qty)) || Number(item.qty) <= 0 || item.price == null || String(item.price).trim() === "" || !Number.isFinite(Number(item.price)) || Number(item.price) < 0) return { error: "Revisa las cantidades y precios del carrito." };
    }
    const total = round2(cart.reduce((a, it) => a + Number(it.qty) * Number(it.price), 0));
    if (!Number.isFinite(total)) return { error: "El total de la venta no es válido." };
    const isFiado = paymentType === "FIADO";
    let customer = null;
    if (isFiado) {
      customer = this.customerById(customerId);
      if (!customer || customer.deletedAt) return { error: "Elige el cliente del fiado en Clientes y fiados." };
      const limit = Number(customer.creditLimitUsd) || 0;
      if (limit > 0 && round2(this.customerBalance(customerId) + total) > limit) {
        return { error: `Supera el límite de crédito de «${customer.name}» (${limit} USD). Saldo actual: ${this.customerBalance(customerId)} USD.` };
      }
    }
    const snapshot = JSON.stringify(this.state.movements);
    const ids = [];
    const movementIds = [];
    // W-16: todas las líneas de una venta comparten identificador, para poder
    // verificar el ticket impreso (y agrupar la venta en los informes).
    const saleId = uid("sale");
    cart.forEach((it, i) => {
      const prod = this.state.products.find((p) => p.id === it.productId);
      const mid = uid("m");
      movementIds.push(mid);
      const cantidad = Number(it.qty), precio = Number(it.price);
      const costoUnit = Number(prod.precioCostoUsd) || 0;
      this.state.movements.unshift({
        id: mid, saleId, date, productId: prod.id, productName: prod.name, type: "VENTA", quantity: cantidad,
        warehouseId: wid,
        unitPriceUsd: precio, center, domicilioCup: i === 0 ? Number(domicilioCup) || 0 : 0,
        // Importe y costo se congelan en la línea, como exige la guarda del servidor
        // (`importe = cantidad × precio`): así el informe no tiene que recalcularlos
        // con el catálogo de hoy ni cambia si mañana sube el precio (V-06).
        importeUsd: round2(cantidad * precio),
        costoUsd: round2(cantidad * costoUnit),
        unitCostUsd: costoUnit,
        notes: notes || "Punto de venta", userName: this.state.session?.displayName, createdAt: Date.now() + i, deletedAt: null,
        ...(isFiado ? { paymentType: "FIADO", customerId, customerName: customer.name } : { paymentType: "CONTADO" }),
      });
      ids.push(prod.id);
    });
    const bad = [...new Set(ids)].map((id) => this.recalcProduct(id)).find((r) => r.error);
    if (bad) { this.state.movements = JSON.parse(snapshot); ids.forEach((id) => this.recalcProduct(id)); return bad; }
    let creditId = null;
    if (isFiado) {
      const credit = {
        id: uid("cred"), customerId, customerName: customer.name, date, dueDate: dueDate || "",
        totalUsd: total, paidUsd: 0, origin: "POS", concept: `Venta rápida · ${cart.length} línea(s)`,
        movementIds, warehouseId: wid, center, notes: String(notes || "").trim(),
        payments: [], createdAt: Date.now(), createdBy: this.state.session?.displayName || "sistema", deletedAt: null,
      };
      (this.state.credits ||= []).unshift(credit);
      creditId = credit.id;
    }
    this.audit("POS", "movement", `Venta rápida ${cart.length} líneas · $${total}${isFiado ? ` · FIADO a ${customer.name}` : ""}`);
    this.emit();
    return { ok: true, total, creditId, movementIds, saleId, paymentType: isFiado ? "FIADO" : "CONTADO" };
  }

  /* ================= ALMACENES ================= */
  /** Solo los no borrados; la lista viene del índice en memoria (O(1)). */
  warehousesActive() { return this._derived().activeWarehouses; }
  warehouseById(id) { return this._derived().byId.get(id) || null; }
  warehouseName(id) { return this.warehouseById(id)?.name || "Almacén eliminado"; }
  defaultWarehouse() { return this._derived().defaultWh; }
  /** Almacén en uso (se recuerda en el dispositivo). */
  activeWarehouseId() {
    const c = this._derived();
    const selected = c.byId.get(this.warehouseId);
    return (selected && !selected.deletedAt ? selected.id : null) || c.defaultId;
  }
  activeWarehouse() { return this.warehouseById(this.activeWarehouseId()); }
  /**
   * Cambia el almacén activo. Devuelve `false` si el id no vale (así el llamador
   * sabe si hay que repintar a mano) y admite `{ silent }` para cambiar de almacén
   * sin disparar un render intermedio cuando justo después va a haber otro
   * (p. ej. al pulsar «Ver existencias»: `navTo` pinta al final).
   */
  setActiveWarehouse(id, { silent = false } = {}) {
    const w = this.warehouseById(id);
    if (!w || w.deletedAt) return false;
    this.warehouseId = id;
    try { localStorage.setItem(WAREHOUSE, id); } catch {}
    if (!silent) this.emit(false);
    return true;
  }
  /** Almacén al que apunta un movimiento (los anteriores al módulo usan el principal). */
  warehouseOf(m) {
    const id = m?.warehouseId;
    const c = this._derived();
    if (id && c.byId.has(id)) return id;
    return c.defaultId;
  }
  stockIn(product, warehouseId) { return Number(product?.stocks?.[warehouseId] || 0); }
  stockTotal(product) { return round2(Object.values(product?.stocks || {}).reduce((a, v) => a + (Number(v) || 0), 0)); }
  /** Entradas − salidas (ventas incluidas) de un producto en un almacén. */
  movementNet(productId, warehouseId) {
    let net = 0;
    for (const m of this.state.movements) {
      if (m.deletedAt || m.productId !== productId) continue;
      if (this.warehouseOf(m) !== warehouseId) continue;
      net += m.type === "ENTRADA" ? Number(m.quantity) || 0 : -(Number(m.quantity) || 0);
    }
    return round2(net);
  }
  /** Fija la existencia de un producto en un almacén desde los valores iniciales. */
  setStockIn(product, warehouseId, value) {
    const before = Number(product.stocksInicial?.[warehouseId] || 0);
    product.stocks = product.stocks || {};
    product.stocksInicial = product.stocksInicial || {};
    product.stocksInicial[warehouseId] = round2((Number(value) || 0) - this.movementNet(product.id, warehouseId));
    const r = this.recalcProduct(product.id);
    if (r.error) {
      product.stocksInicial[warehouseId] = before;
      this.recalcProduct(product.id);
      return r;
    }
    return { ok: true };
  }
  /**
   * Indicadores de UN almacén.
   *
   * Todo el mundo comparte la misma pasada (`_allWarehouseStats`): antes cada
   * llamada recorría productos y movimientos, y con 168 almacenes eso era
   * O(W² × M) en cada render. Ahora la primera llamada cuesta O(P + M + E) y el
   * resto son accesos al mapa.
   */
  warehouseStats(w) {
    const st = w ? this._allWarehouseStats().get(w.id) : null;
    if (st) return st;
    return { items: 0, unidades: 0, valor: 0, costo: 0, bajo: 0, movs: 0, entradas: 0, last: null };
  }

  /** Estadísticas de TODOS los almacenes en una sola pasada. Se guarda por revisión. */
  _allWarehouseStats() {
    const c = this._derived();
    if (c.allStats) return c.allStats;
    const map = new Map();
    const vacio = () => ({ items: 0, unidades: 0, valor: 0, costo: 0, bajo: 0, movs: 0, entradas: 0, last: null });
    const get = (id) => { let st = map.get(id); if (!st) { st = vacio(); map.set(id, st); } return st; };
    for (const w of c.activeWarehouses) get(w.id);
    // Existencias por almacén (los almacenes borrados también cuentan, como antes).
    for (const p of c.activeProducts) {
      const stocks = p.stocks || {};
      for (const wid of Object.keys(stocks)) {
        const s = Number(stocks[wid]) || 0;
        const st = get(wid);
        if (s !== 0) st.items++;
        if (s > 0) {
          st.unidades += s;
          st.valor += s * (Number(p.precioVentaUsd) || 0);
          st.costo += s * (Number(p.precioCostoUsd) || 0);
          if (s <= (Number(p.minStock) || 0)) st.bajo++;
        }
      }
    }
    const byId = c.byId, defaultId = c.defaultId;
    for (const m of c.activeMovements) {
      const wid = m.warehouseId;
      get(wid && byId.has(wid) ? wid : defaultId).movs++;
    }
    for (const e of c.entries) {
      const st = get(e.warehouseId);
      st.entradas++;
      if (!st.last) st.last = e; // el historial va de más reciente a más antiguo
    }
    for (const st of map.values()) {
      st.unidades = round2(st.unidades);
      st.valor = round2(st.valor);
      st.costo = round2(st.costo);
    }
    c.allStats = map;
    return map;
  }
  /** Registra una entrada en el historial de almacenes. */
  logEntry(data) {
    if (!Array.isArray(this.state.warehouseEntries)) this.state.warehouseEntries = [];
    const e = {
      id: uid("e"), ts: Date.now(), date: data.date || todayISO(),
      warehouseId: data.warehouseId, warehouseName: data.warehouseName || this.warehouseName(data.warehouseId),
      kind: data.kind || "AJUSTE", source: data.source || "manual", summary: data.summary || "",
      items: data.items || [], counts: data.counts || {},
      userName: data.userName || this.state.session?.displayName || "sistema", undoneAt: null,
    };
    this.state.warehouseEntries.unshift(e);
    // El historial no crece sin límite: se recorta por tamaño (ver recortarEntradas).
    if (this.state.warehouseEntries.length > 2000) this.state.warehouseEntries.length = 2000;
    this.state.warehouseEntries = recortarEntradas(this.state.warehouseEntries);
    return e;
  }

  saveWarehouse(data) {
    if (!can(this.state.session?.role, "WAREHOUSE_EDIT")) return { error: "Tu rol no puede crear ni modificar almacenes." };
    if (data.id && (!this.warehouseById(data.id) || this.warehouseById(data.id).deletedAt)) return { error: "Almacén no encontrado." };
    const name = String(data.name || "").replace(/\s+/g, " ").trim().toUpperCase();
    if (name.length < 3) return { error: "El nombre del almacén debe tener al menos 3 caracteres." };
    const key = normName(name);
    const dup = (this.state.warehouses || []).find((w) => !w.deletedAt && w.id !== data.id && normName(w.name) === key);
    if (dup) return { error: `Ya existe un almacén llamado «${dup.name}».` };
    const who = this.state.session?.displayName || "sistema";
    const code = String(data.code || "").trim().toUpperCase().slice(0, 6) || name.slice(0, 3);
    const icon = WAREHOUSE_ICON_OPTIONS.includes(String(data.icon || "")) ? String(data.icon) : "";
    if (data.id) {
      const w = this.warehouseById(data.id);
      Object.assign(w, { name, code, location: String(data.location || "").trim(), notes: String(data.notes || "").trim(), icon, active: data.active !== false, updatedAt: Date.now(), updatedBy: who });
      this.audit("UPDATE", "warehouse", name, w.id);
      this.emit();
      return { ok: true, id: w.id };
    }
    const w = {
      id: uid("w"), name, code, location: String(data.location || "").trim(), notes: String(data.notes || "").trim(), icon,
      active: true, isDefault: !this.warehousesActive().length, createdAt: Date.now(), createdBy: who, deletedAt: null,
    };
    this.state.warehouses.push(w);
    for (const p of this.state.products) {
      p.stocks = p.stocks || {};
      p.stocksInicial = p.stocksInicial || {};
      if (p.stocks[w.id] === undefined) p.stocks[w.id] = 0;
      if (p.stocksInicial[w.id] === undefined) p.stocksInicial[w.id] = 0;
    }
    this.logEntry({ warehouseId: w.id, kind: "CREACION", source: "manual", summary: `Almacén «${name}» creado${w.location ? ` · ${w.location}` : ""}`, counts: {} });
    this.audit("CREATE", "warehouse", name, w.id);
    this.emit();
    return { ok: true, id: w.id };
  }

  /**
   * Qué queda en un almacén y hay que tratar al eliminarlo.
   *
   * `hasStock` y `movements` son solo datos REALES: lo simulado (`demoMunicipios`)
   * no se arrastra a otro almacén, se retira (ver `retirarSimulados`), así que no
   * exige elegir destino. Lo simulado se devuelve aparte para poder contarlo.
   * Incluye papelera y saldos iniciales, pero no las marcas de movimientos limpiados.
   */
  warehouseDeletionContents(id) {
    const movimientos = this.state.movements.filter((m) => !m.warehouseCleared && this.warehouseOf(m) === id);
    let stockReal = false, stockSimulado = false;
    for (const p of this.state.products) {
      if (Number(p.stocks?.[id] || 0) === 0 && Number(p.stocksInicial?.[id] || 0) === 0) continue;
      if (p.demoMunicipios) stockSimulado = true; else stockReal = true;
    }
    return {
      hasStock: stockReal,
      movements: movimientos.filter((m) => !m.demoMunicipios),
      simulatedMovements: movimientos.filter((m) => !!m.demoMunicipios),
      hasSimulatedStock: stockSimulado,
    };
  }

  /**
   * Retira lo simulado que ha quedado huérfano al borrar (o limpiar) almacenes.
   *
   * · Los movimientos `demoMunicipios` de un almacén BORRADO van a la papelera
   *   (`deletedWith: "warehouse"`): la ficción no se arrastra al almacén principal.
   * · Los productos `demoMunicipios` sin existencias ni movimientos en ningún
   *   almacén ACTIVO se retiran (`deletedReason: "simulado-retirado"`) y no aparecen
   *   en la Papelera.
   * · Las entradas `DEMOSTRACIÓN` de almacenes ya no activos se marcan `undoneAt`;
   *   las que ya tienen `invalidatedAt` (marca intocable del servidor) no se tocan.
   *
   * Así desaparecen las banderas «Datos SIMULADOS presentes.» y «DEMOSTRACIÓN».
   * Devuelve cuánto se retiró de cada tipo.
   */
  retirarSimulados(warehouseIds = []) {
    const borrados = new Set([...warehouseIds].filter(Boolean));
    const ahora = Date.now();
    const r = { movimientos: 0, productos: 0, entradas: 0 };
    // 1) Movimientos simulados de los almacenes borrados: a la papelera, no al destino.
    if (borrados.size) {
      for (const m of this.state.movements) {
        if (!m?.demoMunicipios || m.warehouseCleared) continue;
        if (!borrados.has(m.warehouseId)) continue;
        if (!m.deletedAt) { m.deletedAt = ahora; r.movimientos++; }
        if (!m.deletedWith) m.deletedWith = "warehouse"; // fuera de la Papelera también
        m.updatedAt = ahora;
      }
    }
    // 2) Productos simulados sin nada vivo en un almacén activo.
    const activos = new Set(this.warehousesActive().map((w) => w.id));
    const prodConMovs = new Set();
    for (const m of this.state.movements) {
      if (m.deletedAt || m.warehouseCleared || !m.productId) continue;
      if (activos.has(this.warehouseOf(m))) prodConMovs.add(m.productId);
    }
    for (const p of this.state.products) {
      if (!p?.demoMunicipios || p.deletedAt) continue;
      const conStock = [...Object.keys(p.stocks || {}), ...Object.keys(p.stocksInicial || {})]
        .some((wid) => activos.has(wid) && (Number(p.stocks?.[wid]) !== 0 || Number(p.stocksInicial?.[wid]) !== 0));
      if (conStock || prodConMovs.has(p.id)) continue;
      p.deletedAt = ahora;
      p.deletedReason = "simulado-retirado";
      p.deletedBy = this.state.session?.displayName || "sistema";
      p.updatedAt = ahora;
      r.productos++;
    }
    // 3) Entradas de demostración de almacenes que ya no existen como activos.
    for (const e of this.state.warehouseEntries || []) {
      if (e?.source !== "DEMOSTRACIÓN" || e.undoneAt || e.invalidatedAt) continue;
      if (activos.has(e.warehouseId)) continue;
      e.undoneAt = ahora;
      e.undoneBy = `${this.state.session?.displayName || "sistema"} (almacén eliminado)`;
      r.entradas++;
    }
    return r;
  }

  /** Elimina un almacén. Si tiene existencias hay que indicar a cuál se mueven. */
  deleteWarehouse(id, moveTo = null) {
    if (!can(this.state.session?.role, "WAREHOUSE_EDIT")) return { error: "Tu rol no puede eliminar almacenes." };
    const w = this.warehouseById(id);
    if (!w || w.deletedAt) return { error: "Almacén no encontrado." };
    const others = this.warehousesActive().filter((x) => x.id !== id);
    if (!others.length) return { error: "Es el único almacén. Crea otro antes de eliminarlo." };
    const { hasStock, movements: movementsToMove, simulatedMovements, hasSimulatedStock } = this.warehouseDeletionContents(id);
    const movs = movementsToMove.length;
    const target = moveTo ? this.warehouseById(moveTo) : null;
    let moved = 0;
    // Solo los datos REALES exigen destino: la simulación se retira, no se traslada.
    if ((hasStock || movs) && (!target || target.deletedAt || target.id === id)) {
      return { error: `«${w.name}» todavía tiene existencias o movimientos. Elige a qué almacén moverlos.`, needsTarget: true, options: others.map((o) => ({ id: o.id, name: o.name })), movimientos: movs };
    }
    // Se marca como eliminado antes de recalcular: así el recálculo ya no reparte nada a este almacén.
    w.deletedAt = Date.now();
    w.deletedBy = this.state.session?.displayName || "sistema";
    w.active = false;
    this._rev++; // `deletedAt` es in-place: hay que invalidar el índice antes de recalcular
    const huboContenido = hasStock || movs || hasSimulatedStock || simulatedMovements.length > 0;
    for (const p of this.state.products) {
      const si = Number(p.stocksInicial?.[id] || 0);
      const s = Number(p.stocks?.[id] || 0);
      p.stocks = p.stocks || {};
      p.stocksInicial = p.stocksInicial || {};
      // Las existencias REALES pasan al destino; las simuladas no: se retiran.
      if ((si || s) && target && !p.demoMunicipios) {
        p.stocksInicial[target.id] = round2((Number(p.stocksInicial[target.id]) || 0) + si);
        p.stocks[target.id] = round2((Number(p.stocks[target.id]) || 0) + s);
        moved++;
      }
      delete p.stocks[id];
      delete p.stocksInicial[id];
    }
    if (target) movementsToMove.forEach((m) => { m.warehouseId = target.id; });
    const retirado = this.retirarSimulados([id]);
    if (huboContenido || retirado.movimientos || retirado.productos) this.state.products.forEach((p) => this.recalcProduct(p.id));
    if (w.isDefault) { w.isDefault = false; others[0].isDefault = true; }
    if (this.warehouseId === id || !this.warehouseById(this.warehouseId) || this.warehouseById(this.warehouseId).deletedAt) {
      this.warehouseId = others[0].id;
      try { localStorage.setItem(WAREHOUSE, this.warehouseId); } catch {}
    }
    const detalle = [
      target && (moved || movs) ? `${moved} productos y ${movs} movimientos pasaron a «${target.name}»` : "",
      retirado.productos || retirado.movimientos ? `simulación retirada: ${retirado.productos} producto(s), ${retirado.movimientos} movimiento(s)` : "",
    ].filter(Boolean).join("; ");
    this.logEntry({
      warehouseId: id, kind: "ELIMINACION", source: "manual", warehouseName: w.name,
      summary: `Almacén «${w.name}» eliminado${detalle ? `; ${detalle}` : ""}`,
      counts: { productos: moved, movimientos: movs, destino: target?.name || "", simulados: retirado.productos + retirado.movimientos },
    });
    this.audit("DELETE", "warehouse", w.name, id);
    this.emit();
    return { ok: true, moved, movimientos: movs, simulados: retirado };
  }

  /** Traspaso de existencia entre almacenes (no es venta ni salida: no toca el cuadre). */
  transferStock({ fromId, toId, productId, qty, note = "", date = todayISO() }) {
    if (!can(this.state.session?.role, "WAREHOUSE_EDIT")) return { error: "Tu rol no puede hacer traspasos." };
    const from = this.warehouseById(fromId), to = this.warehouseById(toId);
    const prod = this.state.products.find((p) => p.id === productId && !p.deletedAt);
    if (!from || from.deletedAt || !to || to.deletedAt) return { error: "Revisa el almacén de origen y el de destino." };
    if (from.id === to.id) return { error: "El origen y el destino deben ser almacenes distintos." };
    if (!prod) return { error: "Producto no encontrado." };
    const q = Number(qty);
    if (!(q > 0)) return { error: "La cantidad debe ser mayor que cero." };
    const avail = this.stockIn(prod, from.id);
    if (q > avail + 1e-9) return { error: `En «${from.name}» solo hay ${round2(avail)} de ${prod.name}.` };
    const destBefore = this.stockIn(prod, to.id);
    const items = [
      { productId: prod.id, productName: prod.name, warehouseId: from.id, warehouseName: from.name, field: "stock", old: avail, new: round2(avail - q) },
      { productId: prod.id, productName: prod.name, warehouseId: to.id, warehouseName: to.name, field: "stock", old: destBefore, new: round2(destBefore + q) },
    ];
    const r1 = this.setStockIn(prod, from.id, round2(avail - q));
    if (r1.error) return { error: r1.error };
    const r2 = this.setStockIn(prod, to.id, round2(destBefore + q));
    if (r2.error) { this.setStockIn(prod, from.id, avail); return { error: r2.error }; }
    this.logEntry({
      warehouseId: from.id, kind: "TRASPASO", source: "manual", date,
      summary: `${q} × ${prod.name}: «${from.name}» → «${to.name}»${note ? ` · ${note}` : ""}`,
      items, counts: { unidades: q, destino: to.name },
    });
    this.audit("TRANSFER", "warehouse", `${q} × ${prod.name} de ${from.name} a ${to.name}`, prod.id);
    this.emit();
    return { ok: true, from: from.name, to: to.name, qty: q };
  }

  /** Crea un lote separado y claramente ficticio para los 168 municipios de Cuba, sin editar datos existentes. */
  populateMunicipalDemo({ onProgress } = {}) {
    if (!can(this.state.session?.role, "VALUES_IMPORT") || !can(this.state.session?.role, "MOVEMENT_CREATE"))
      return { error: "Tu rol no puede crear esta demostración." };
    if (this.closedErr(todayISO())) return this.closedErr(todayISO());
    if (this.state.products.some((p) => p.demoMunicipios) || this.state.movements.some((m) => m.demoMunicipios))
      return { error: "Ya existe un lote de demostración municipal; no se duplicará." };
    const selection = this.ensureMunicipalWarehouses();
    if (selection.error) return selection;
    const warehouses = selection.warehouses;
    const seenNames = new Set(), categories = new Map();
    const catalog = this.activeProducts().filter((p) => p.name && !p.demoMunicipios && !/^\[SIMULADO\]/i.test(p.name))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
    for (const p of catalog) {
      const name = normName(p.name);
      if (seenNames.has(name)) continue;
      seenNames.add(name);
      const category = p.category || "General";
      if (!categories.has(category)) categories.set(category, []);
      categories.get(category).push(p);
    }
    const originals = [], groups = [...categories.values()];
    for (let i = 0; originals.length < 16; i++) {
      const prior = originals.length;
      for (const group of groups) if (group[i] && originals.length < 16) originals.push(group[i]);
      if (prior === originals.length) break;
    }
    if (!originals.length) return { error: "Se necesita al menos un producto en el catálogo." };
    const now = Date.now(), date = todayISO(), who = this.state.session?.displayName || "sistema";
    const batch = uid("demomun"), products = [], movements = [];
    let sequence = 0;
    const total = originals.length || 1;
    for (const [i, original] of originals.entries()) {
      const name = `[SIMULADO] ${original.name}`;
      if (this.state.products.some((p) => normName(p.name) === normName(name))) {
        if (onProgress) onProgress(100, `Ya existe ${name}`);
        return { error: `Ya existe el producto ${name}; revisa la demostración anterior.` };
      }
      const p = { id: uid("p"), name, category: original.category || "General", stocks: {}, stocksInicial: {},
        stockInicial: 0, stockActual: 0, precioVentaUsd: Number(original.precioVentaUsd) || 0,
        precioVenta2Usd: Number(original.precioVenta2Usd) || 0, precioCostoUsd: Number(original.precioCostoUsd) || 0,
        comisionCup: Number(original.comisionCup) || 0, minStock: 1,
        observaciones: "SIMULADO · No representa mercancía real ni precios actuales.", image: null,
        demoMunicipios: batch, createdAt: now, updatedAt: now, deletedAt: null };
      for (const [j, w] of warehouses.entries()) {
        const price = Number(p.precioVentaUsd) || 0;
        const size = price >= 500 ? 3 : price >= 100 ? 7 : 15;
        const incoming = size + ((i * 7 + j * 3) % (size + 4)) + j;
        const outgoing = 1 + ((i * 3 + j * 5) % Math.max(1, Math.floor(incoming / 2)));
        const remaining = incoming - outgoing;
        p.stocksInicial[w.id] = 0;
        p.stocks[w.id] = remaining;
        p.stockActual += remaining;
        const base = { date, productId: p.id, productName: p.name, warehouseId: w.id,
          center: "TIENDA", unitPriceUsd: 0, unitCostUsd: 0, importeUsd: 0, costoUsd: 0, comisionCup: 0, domicilioCup: 0,
          notes: "SIMULADO · Movimiento ficticio; no es mercancía ni operación real.", userName: who,
          demoMunicipios: batch, deletedAt: null };
        movements.push({ ...base, id: uid("m"), type: "ENTRADA", quantity: incoming, stockInicial: 0, stockFinal: incoming, createdAt: now + sequence++ });
        movements.push({ ...base, id: uid("m"), type: "SALIDA", quantity: outgoing, stockInicial: incoming, stockFinal: remaining, createdAt: now + sequence++ });
      }
      products.push(p);
      if (onProgress) onProgress(Math.round(((i + 1) / total) * 100), `Generando «${p.name}»…`, i + 1, total);
    }
    // Toda validación y la preparación se hacen antes de tocar el estado compartido.
    this.state.products.push(...products);
    this.state.movements.unshift(...movements);
    this.audit("DEMO", "warehouse", `SIMULADO · ${warehouses.length} municipios, ${products.length} productos y ${movements.length} movimientos ficticios`, batch);
    this.emit();
    if (onProgress) onProgress(100, "✔ Listo", total, total);
    return { ok: true, warehouses: warehouses.length, products: products.length, movements: movements.length, createdMunicipalities: selection.created?.length || 0 };
  }

  /** Datos ficticios: reutiliza el catálogo, nunca modifica el principal ni existencias previas.
   *  Es asíncrono para no bloquear la interfaz: se cede el control al navegador entre
   *  almacén y almacén y se informa del progreso con `onProgress(pct, texto)`. */
  async populateDemoWarehouses({ onProgress } = {}) {
    if (!can(this.state.session?.role, "VALUES_IMPORT")) return { error: "Tu rol no puede importar valores." };
    const source = this.defaultWarehouse();
    if (!source) return { error: "No hay almacén principal." };
    const products = this.activeProducts();
    const used = new Set(this.state.movements.filter((m) => m.productId && m.warehouseId)
      .map((m) => `${m.warehouseId}\u0000${m.productId}`));
    let changed = 0, warehouses = 0;
    const targets = this.warehousesActive().filter((w) => w.id !== source.id);
    const total = targets.length || 1;
    let i = 0;
    for (const w of targets) {
      const rows = products.filter((p) => !used.has(`${w.id}\u0000${p.id}`) &&
        !Number(p.stocks?.[w.id] || 0) && !Number(p.stocksInicial?.[w.id] || 0))
        .map((p, j) => {
          const base = this.stockIn(p, source.id);
          // Cantidades simuladas, no representan mercancía física.
          return { name: p.name, stock: base > 0 ? Math.max(1, Math.min(25, Math.ceil(base / 2))) : 1 + (j % 8) };
        });
      if (rows.length) {
        const rep = this.applyWarehouseImport({ warehouseId: w.id, rows, mode: "completar",
          source: "DEMOSTRACIÓN", note: "Existencias ficticias; no usar como inventario real",
          quiet: true, skipRecalc: true });
        if (rep.error) { if (onProgress) onProgress(100, `Error en «${w.name}»`, i, total); this.emit(); return rep; }
        changed += rep.existencias || 0;
        if (rep.entryId) warehouses++;
      }
      i++;
      if (onProgress) onProgress(Math.round((i / total) * 100), `Llenando «${w.name}»…`, i, total);
      // Cede el control al navegador para que la barra de progreso se pinte.
      await new Promise((r) => setTimeout(r, 0));
    }
    this.emit();
    return { ok: true, changed, warehouses };
  }

  /**
   * Importa valores al almacén elegido.
   * mode = "sobrescribir" (por defecto) | "completar" (solo rellena lo vacío).
   */
  applyWarehouseImport({ warehouseId, rows, mode = "sobrescribir", source = "pegado", note = "", fileName = "", quiet = false }) {
    if (!can(this.state.session?.role, "VALUES_IMPORT")) return { error: "Tu rol no puede importar valores." };
    const w = this.warehouseById(warehouseId);
    if (!w || w.deletedAt) return { error: "Elige el almacén al que entran los valores." };
    const who = this.state.session?.displayName || "sistema";
    const date = todayISO();
    const rep = {
      almacen: w.name, warehouseId: w.id, creados: 0, actualizados: 0, precios: 0, existencias: 0, nuevosEnAlmacen: 0,
      sobrescritos: 0, sinCambios: 0, omitidos: [], errores: [], items: [], entryId: null,
    };
    const seen = new Set();
    for (const row of rows || []) {
      if (row.sel === false) continue;
      const name = String(row.name || "").replace(/\s+/g, " ").trim().toUpperCase();
      if (!name) continue;
      const key = normName(name);
      if (seen.has(key)) { rep.omitidos.push(`${name} (repetido)`); continue; }
      seen.add(key);
      let prod = this.state.products.find((p) => normName(p.name) === key);
      if (prod && prod.deletedAt) { rep.omitidos.push(`${prod.name} (está en la Papelera)`); continue; }
      const fields = rowFieldKeys(row);
      if (!fields.length) { rep.omitidos.push(`${name} (sin valores)`); continue; }
      const info = classifyValueRow(prod, w.id, row);
      if (!prod) {
        prod = {
          id: uid("p"), name, category: row.category || categorize(name), stockInicial: 0, stockActual: 0,
          stocks: { [w.id]: 0 }, stocksInicial: { [w.id]: 0 },
          precioVentaUsd: 0, precioVenta2Usd: 0, precioCostoUsd: 0, comisionCup: 0, minStock: 0,
          observaciones: "", image: null, deletedAt: null, createdAt: Date.now(), updatedAt: Date.now(),
        };
        this.state.products.push(prod);
        rep.creados++;
        this.audit("CREATE", "product", `${name} · importado a «${w.name}»`, prod.id);
        rep.items.push({ productId: prod.id, productName: prod.name, warehouseId: w.id, warehouseName: w.name, field: "created", old: null, new: name });
      } else if (info.status === "sobrescribe") rep.sobrescritos++;
      else if (!this.warehouseHasProduct(prod, w.id)) rep.nuevosEnAlmacen++;

      let touched = false;
      for (const f of fields) {
        if (f === "stock") {
          const value = round2(row.stock);
          const before = this.stockIn(prod, w.id);
          if (Math.abs(before - value) < 1e-9) { rep.sinCambios++; continue; }
          if (mode === "completar" && (before !== 0 || Number(prod.stocksInicial?.[w.id] || 0) !== 0)) { rep.omitidos.push(`${prod.name} (ya tenía existencia en «${w.name}»)`); continue; }
          const r = this.setStockIn(prod, w.id, value);
          if (r.error) { rep.errores.push(r.error); continue; }
          rep.items.push({ productId: prod.id, productName: prod.name, warehouseId: w.id, warehouseName: w.name, field: "stock", old: before, new: value });
          rep.existencias++;
          touched = true;
        } else {
          const cur = f === "observaciones" ? String(prod[f] || "") : Number(prod[f] || 0);
          const value = f === "observaciones" ? String(row[f] ?? "").trim() : Number(row[f]) || 0;
          if (f === "observaciones" ? cur === value : Math.abs(cur - value) < 1e-9) { rep.sinCambios++; continue; }
          if (mode === "completar" && (f === "observaciones" ? cur !== "" : cur !== 0)) { rep.omitidos.push(`${prod.name} (ya tenía ${f} en «${w.name}»)`); continue; }
          if (PRICE_FIELDS.includes(f)) {
            this.state.priceHistory.unshift({
              id: uid("h"), date, ts: Date.now(), productId: prod.id, productName: prod.name, field: f,
              old: cur, new: value, userName: `${who} (almacén ${w.name})`,
            });
            rep.precios++;
          }
          rep.items.push({ productId: prod.id, productName: prod.name, warehouseId: w.id, warehouseName: w.name, field: f, old: cur, new: value });
          prod[f] = value;
          touched = true;
        }
      }
      if (touched) {
        prod.updatedAt = Date.now();
        this.recalcProduct(prod.id);
        rep.actualizados++;
      }
    }
    if (!rep.items.length) { rep.sinCambios = true; if (!quiet) this.emit(); return rep; }
    this.state.products.sort((a, b) => a.name.localeCompare(b.name, "es"));
    const entry = this.logEntry({
      warehouseId: w.id, kind: "VALORES", source: fileName ? `${source} · ${fileName}` : source, userName: who,
      summary: `Entrada de valores en «${w.name}»: ${rep.items.length} cambios · ${rep.creados} productos nuevos · ${rep.existencias} existencias · ${rep.precios} precios${note ? ` · ${note}` : ""}`,
      items: rep.items,
      counts: { cambios: rep.items.length, productos: rep.creados, existencias: rep.existencias, precios: rep.precios, omitidos: rep.omitidos.length, sobrescritos: rep.sobrescritos },
    });
    rep.entryId = entry.id;
    this.audit("IMPORT", "warehouse", `Valores a «${w.name}»: ${rep.items.length} cambios (${rep.creados} productos nuevos)`, w.id);
    if (!quiet) this.emit();
    return rep;
  }

  warehouseHasProduct(product, warehouseId) {
    if (!product) return false;
    if (product.stocksInicial?.[warehouseId] !== undefined && Number(product.stocksInicial[warehouseId]) !== 0) return true;
    return Number(product.stocks?.[warehouseId] || 0) !== 0;
  }

  /** Deshace una entrada del historial de almacenes (valores o traspaso). */
  undoWarehouseEntry(id) {
    if (!can(this.state.session?.role, "VALUES_IMPORT")) return { error: "Tu rol no puede deshacer entradas." };
    const e = (this.state.warehouseEntries || []).find((x) => x.id === id);
    if (!e) return { error: "Entrada no encontrada." };
    if (e.undoneAt) return { error: "Esa entrada ya se había deshecho." };
    if (e.invalidatedAt) return { error: e.invalidatedReason || "Esta entrada ya no se puede deshacer." };
    if (e.source === "DEMOSTRACIÓN" && (e.items || []).some((it) => {
      if (it.field !== "stock") return false;
      const p = this.state.products.find((x) => x.id === it.productId);
      const wid = it.warehouseId || e.warehouseId;
      return !p || this.state.movements.some((m) => m.productId === it.productId && m.warehouseId === wid) ||
        Math.abs(this.stockIn(p, wid) - Number(it.new)) > 1e-9;
    })) return { error: "No se puede deshacer la demostración: alguna existencia cambió o tiene movimientos posteriores. Revisa los movimientos y corrige el inventario manualmente." };
    const who = this.state.session?.displayName || "sistema";
    const errs = [];
    for (const it of [...(e.items || [])].reverse()) {
      const prod = this.state.products.find((p) => p.id === it.productId);
      if (!prod) continue;
      if (it.field === "created") {
        prod.deletedAt = Date.now();
        prod.deletedBy = `${who} (deshacer entrada)`;
        continue;
      }
      if (it.field === "stock") {
        const r = this.setStockIn(prod, it.warehouseId || e.warehouseId, Number(it.old) || 0);
        if (r.error) errs.push(r.error);
      } else if (PRICE_FIELDS.includes(it.field)) {
        this.state.priceHistory.unshift({ id: uid("h"), date: todayISO(), ts: Date.now(), productId: prod.id, productName: prod.name, field: it.field, old: prod[it.field], new: it.old, userName: `${who} (deshacer)` });
        prod[it.field] = it.old;
      } else {
        prod[it.field] = it.old;
      }
    }
    e.undoneAt = Date.now();
    e.undoneBy = who;
    this.logEntry({
      warehouseId: e.warehouseId, kind: "DESHACER", source: "manual", warehouseName: e.warehouseName,
      summary: `Se deshizo «${e.summary}»`, counts: { revertidos: (e.items || []).length },
    });
    this.audit("UNDO", "warehouse", `Deshecho: ${e.summary}`, e.id);
    this.emit();
    return { ok: true, revertidos: (e.items || []).length, errores: errs };
  }

  /** Lista de productos con su existencia en un almacén (para ver/exportar). */
  warehouseInventory(warehouseId) {
    return this.activeProducts()
      .map((p) => ({ p, qty: this.stockIn(p, warehouseId), inicial: Number(p.stocksInicial?.[warehouseId] || 0) }))
      .filter((r) => r.qty !== 0 || r.inicial !== 0)
      .sort((a, b) => a.p.name.localeCompare(b.p.name, "es"));
  }

  /* ================= USUARIOS (servidor) ================= */
  async loadUsers() {
    const r = await api("/users");
    if (r.users) this.state.users = r.users;
    return this.state.users;
  }
  async saveUser(u, password, answer) {
    const body = { ...u, password: password || undefined, answer: answer || undefined };
    const r = u.id ? await api("/users/" + u.id, { method: "PUT", body }) : await api("/users", { method: "POST", body });
    if (r.ok) await this.loadUsers();
    return r.ok ? { ok: true } : { error: r.error };
  }
  async toggleUser(id, active) { return this.saveUser({ id, active }); }
  async reset2fa(id) { return this.saveUser({ id, reset2fa: true }); }

  /**
   * Clave con la que se firman los tickets (W-16).
   *
   * Se crea la primera vez que se imprime un ticket y viaja con los datos, así
   * que todos los equipos del negocio verifican con la misma clave. No pasa por
   * la auditoría: es un valor técnico, no una decisión del usuario.
   */
  verifySecret() {
    const actual = String(this.state.settings.verifySecret || "");
    if (actual) return actual;
    const nuevo = uid("vs") + Math.random().toString(36).slice(2, 8);
    this.state.settings = { ...this.state.settings, verifySecret: nuevo };
    this.emit();
    return nuevo;
  }

  saveSettings(s) {
    if (s.theme) localStorage.setItem(THEME, s.theme);
    // La paleta se recuerda también en este equipo (V-07): si el servidor aún no
    // tiene el ajuste, al abrir se ve la última elegida y no un salto de color.
    if (s.palette) { try { localStorage.setItem(PALETTE, s.palette); } catch {} }
    // Cambiar solo la apariencia no ensucia el historial de auditoría.
    const onlyTheme = Object.keys(s).every((k) => k === "theme" || k === "palette");
    this.state.settings = { ...this.state.settings, ...s };
    if (onlyTheme) return this.emit(false);
    this.audit("SETTINGS", "settings", JSON.stringify(s));
    this.emit();
  }

  /** Exporta una copia JSON local (sin usuarios ni contraseñas). */
  exportBackup() {
    return JSON.stringify({ ...this.shared(), exportedAt: new Date().toISOString(), version: this.version }, null, 2);
  }

  importBackup(json) {
    const data = JSON.parse(json);
    for (const k of SHARED) if (data[k] !== undefined) this.state[k] = data[k];
    this.audit("RESTORE", "backup", "Copia JSON importada");
    this.emit();
  }

  resetDemo() {
    this.seed();
    this.audit("RESET", "database", "Datos iniciales de demostración restablecidos");
    this.emit();
  }
}

export const store = new Store();
