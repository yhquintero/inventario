/**
 * Pruebas de los indicadores ampliados (V-06) — sin navegador.
 *
 * Comprueban lo que no puede fallar en silencio: importes iguales a los de los
 * informes, `null` (y no 0 %) cuando no hay base, horas/días sin desfase de
 * zona, cestas solo con ventas completas y el ritmo del mes sin inventar metas.
 *
 * Uso: node tools/test_analytics_ext.mjs
 */
import {
  FRANJAS, etiquetaDia, importeDe, costoDe, horaDe, franjaDe, diaSemana,
  desglose, ventasEn, resumenAmpliado, semanasComparadas, cestaConjunta,
  ritmoDelMes, tarjetasDashboard, desgloseCsv,
} from "../web/js/analytics-ext.js";

let fallos = 0;
let pruebas = 0;

function ok(nombre, condicion, detalle = "") {
  pruebas += 1;
  if (condicion) console.log(`  ✔ ${nombre}`);
  else {
    fallos += 1;
    console.log(`  ✖ ${nombre}${detalle ? ` — ${detalle}` : ""}`);
  }
}

function igual(nombre, esperado, real) {
  ok(nombre, Object.is(esperado, real), `esperado ${esperado}, recibido ${real}`);
}

const mov = (o) => ({ id: o.id || Math.random().toString(36), type: "VENTA", deletedAt: null, ...o });
// 2026-12-07 es lunes; 2026-12-06 domingo.
const CATALOGO = new Map([
  ["p1", { id: "p1", name: "Arroz", category: "Alimentos", segment: "Consumo" }],
  ["p2", { id: "p2", name: "Detergente", category: "Limpieza", segment: "Hogar" }],
]);
const VENTAS = [
  mov({ id: "m1", saleId: "s1", date: "2026-12-07", productId: "p1", productName: "Arroz", quantity: 2, unitPriceUsd: 1.5, importeUsd: 3, costoUsd: 2, paymentType: "CONTADO", createdAt: Date.UTC(2026, 11, 7, 9, 30), warehouseName: "Centro", userName: "Ana", center: "TIENDA" }),
  mov({ id: "m2", saleId: "s1", date: "2026-12-07", productId: "p2", productName: "Detergente", quantity: 1, unitPriceUsd: 4, importeUsd: 4, costoUsd: 3, paymentType: "CONTADO", createdAt: Date.UTC(2026, 11, 7, 9, 35), warehouseName: "Centro", userName: "Ana", center: "TIENDA" }),
  mov({ id: "m3", saleId: "s2", date: "2026-12-08", productId: "p1", productName: "Arroz", quantity: 10, unitPriceUsd: 1.5, importeUsd: 15, costoUsd: 10, paymentType: "FIADO", createdAt: Date.UTC(2026, 11, 8, 20, 5), warehouseName: "Sucursal", userName: "Luis", center: "GESTOR" }),
  mov({ id: "m4", date: "2026-12-06", productId: "p2", productName: "Detergente", quantity: 1, unitPriceUsd: 4, costoUsd: 3, paymentType: "CONTADO", createdAt: Date.UTC(2026, 11, 6, 11, 0), warehouseName: "Centro", userName: "Ana", center: "TIENDA" }),
  mov({ id: "m5", date: "2026-12-07", productId: "p1", productName: "Arroz", quantity: 1, unitPriceUsd: 1.5, importeUsd: 1.5, type: "ENTRADA", costoUsd: 1 }),
  mov({ id: "m6", saleId: "s3", date: "2026-12-07", productId: "p1", productName: "Arroz", quantity: 1, unitPriceUsd: 1.5, importeUsd: 1.5, deletedAt: 123 }),
];

console.log("\nImportes y costos con las mismas reservas que los informes");
igual("usa importeUsd cuando existe", 3, importeDe(VENTAS[0]));
igual("calcula cantidad × precio si falta", 4, importeDe(VENTAS[3]));
igual("nunca devuelve NaN", 0, importeDe({ quantity: "x", unitPriceUsd: "y" }));
igual("el costo sale de costoUsd", 2, costoDe(VENTAS[0]));
igual("o de unitCostUsd × cantidad", 6, costoDe({ quantity: 3, unitCostUsd: 2 }));
igual("sin datos de costo es 0", 0, costoDe({ quantity: 2 }));

console.log("\nHora, franja y día de la semana");
igual("hora desde createdAt (hora local del equipo)", new Date(Date.UTC(2026, 11, 7, 9, 30)).getHours(), horaDe(VENTAS[0]));
igual("hora desde texto HH:MM", 20, horaDe({ time: "20:05" }));
igual("sin hora devuelve null, no 0", null, horaDe({ date: "2026-12-07" }));
igual("una hora imposible también es null", null, horaDe({ hora: "27:00" }));
igual("franja de la mañana", "manana", franjaDe(9));
igual("franja de la noche", "noche", franjaDe(20));
igual("madrugada", "madrugada", franjaDe(3));
igual("sin hora no hay franja", null, franjaDe(null));
ok("hay cuatro franjas", FRANJAS.length === 4);
igual("2026-12-07 es lunes", 1, diaSemana("2026-12-07"));
igual("2026-12-06 es domingo", 0, diaSemana("2026-12-06"));
igual("una fecha inválida no tiene día", null, diaSemana("07/12/2026"));
igual("etiqueta corta con mes", "7 dic", etiquetaDia("2026-12-07"));
igual("fecha rara sin etiqueta", "", etiquetaDia("diciembre"));

console.log("\nDesglose genérico");
const soloVentas = ventasEn(VENTAS, "2026-12-06", "2026-12-31");
const porCategoria = desglose(soloVentas, (m) => CATALOGO.get(m.productId)?.category || "General");
igual("solo cuenta ventas no borradas", 4, porCategoria.filas.reduce((a, f) => a + f.lineas, 0));
ok("ordena por importe", porCategoria.filas[0].importe >= porCategoria.filas[1].importe);
igual("el total no cambia al desglosar", 26, porCategoria.total);
ok("los porcentajes suman 100", Math.round(porCategoria.filas.reduce((a, f) => a + f.pct, 0)) === 100);
igual("el porcentaje es null sin ventas", null, desglose([], () => "x").filas.length ? 0 : null);
igual("sin importes no hay porcentaje que inventar", null, desglose([mov({ importeUsd: 0 })], () => "x").filas[0].pct);
ok("límite de filas", desglose(soloVentas, (m) => m.productName, { limite: 1 }).filas.length === 1);
igual("la lista completa sigue disponible en `grupos`", 2, desglose(soloVentas, (m) => m.productName).grupos);

console.log("\nVentas del período (rango inclusive)");
igual("deja fuera ENTRADA y borrados", 4, ventasEn(VENTAS, "2026-12-06", "2026-12-08").length);
igual("respeta el rango", 1, ventasEn(VENTAS, "2026-12-06", "2026-12-06").length);
igual("un rango imposible no trae nada", 0, ventasEn(VENTAS, "2027-01-01", "2026-01-01").length);

console.log("\nResumen ampliado");
const r = resumenAmpliado(VENTAS, "2026-12-06", "2026-12-08", { catalogo: CATALOGO });
igual("importe del período", 26, r.ventas.importe);
igual("unidades", 14, r.ventas.unidades);
igual("líneas", 4, r.ventas.lineas);
igual("tickets por venta completa", 3, r.ventas.tickets);
igual("ticket medio = total / tickets", 8.67, r.ventas.ticketMedio);
igual("ticket mayor", 15, r.ventas.ticketMayor);
igual("ticket menor (la línea suelta)", 4, r.ventas.ticketMenor);
igual("días con venta", 3, r.ventas.diasConVenta);
igual("promedio por día con venta", 8.67, r.ventas.promedioDia);
igual("costo", 18, r.ventas.costo);
igual("utilidad", 8, r.ventas.utilidad);
igual("margen %", 30.77, r.ventas.margenPct);
igual("categoría líder", "Alimentos", r.categorias.filas[0].name);
igual("almacén líder", "Sucursal", r.almacenes.filas[0].name);
igual("vendedor líder", "Luis", r.vendedores.filas[0].name);
igual("centro líder", "GESTOR", r.centros.filas[0].name);
igual("segmento líder", "Consumo", r.segmentos.filas[0].name);
igual("pago líder por importe", "FIADO", r.pagos.filas[0].name);
igual("hay un fiado", 1, r.pagos.filas.find((f) => f.name === "FIADO").lineas);
igual("24 horas en la serie", 24, r.horas.length);
igual("7 días en la serie", 7, r.dias.length);
igual("el mejor día de la semana es el de mayor venta", 15, r.mejorDiaSemana.importe);
ok("la franja con más venta tiene importe", r.franjas.some((f) => f.importe > 0));
ok("mejores horas ordenadas", r.mejoresHoras.every((h, i, a) => i === 0 || a[i - 1].importe >= h.importe));
igual("informa movimientos sin costo", 0, r.faltantes.sinCosto);
igual("cuenta una venta sin costo como faltante",
  1, resumenAmpliado([...VENTAS, mov({ id: "m9", date: "2026-12-08", productName: "Sal", quantity: 1, unitPriceUsd: 2 })], "2026-12-06", "2026-12-08").faltantes.sinCosto);
ok("no modifica los movimientos de entrada", VENTAS[0].importeUsd === 3 && VENTAS.length === 6);
// Sin catálogo se usa la categoría guardada o el nombre del producto: nunca revienta.
const sinCatalogo = resumenAmpliado(VENTAS, "2026-12-06", "2026-12-08");
ok("funciona sin catálogo", sinCatalogo.ventas.lineas === 4);

console.log("\nSemanas comparadas");
const semanas = semanasComparadas(VENTAS, "2026-12-08", 3);
igual("devuelve una fila por semana", 3, semanas.filas.length);
igual("la última semana es la del ancla", "2026-12-07", semanas.filas[2].desde);
igual("la semana del ancla (lunes 7 a domingo 13) suma 22", 22, semanas.actual);
igual("la semana previa tenía 4: la variación es real", 450, semanas.filas[2].variacionPct);
igual("la primera de las tres semanas no tenía ventas", 0, semanas.filas[0].importe);
igual("sin base no hay variación inventada", null, semanas.filas[0].variacionPct);
igual("la venta del domingo cae en la semana anterior", 4, semanas.filas[1].importe);
ok("la etiqueta es legible", /–/.test(semanas.filas[0].etiqueta));

console.log("\nCesta de productos");
const cesta = cestaConjunta(VENTAS);
igual("analiza las ventas con identificador (sin contar la borrada)", 2, cesta.ventas);
igual("un par visto una vez no se propone por defecto", 0, cesta.pares.length);
const cestaUno = cestaConjunta(VENTAS, { minVeces: 1 });
igual("con mínimo 1 aparece el par", 1, cestaUno.pares.length);
igual("el par es arroz × detergente", "Arroz × Detergente", cestaUno.pares[0].clave);
igual("la cesta vacía no lanza", 0, cestaConjunta([]).pares.length);
ok("los borrados no entran en la cesta", !cestaConjunta(VENTAS).pares.some((p) => p.veces > 1));

console.log("\nRitmo del mes");
const ritmo = ritmoDelMes(VENTAS, "2026-12", 0, "2026-12-15");
igual("importe del mes", 26, ritmo.importe);
igual("días con venta", 3, ritmo.dias);
igual("sin meta no hay avance", null, ritmo.avancePct);
ok("proyecta por encima de lo vendido", ritmo.proyeccion >= ritmo.importe);
const conMeta = ritmoDelMes(VENTAS, "2026-12", 300, "2026-12-15");
igual("la meta se respeta", 300, conMeta.objetivo);
igual("avance %", 8.67, conMeta.avancePct);
igual("lo que falta para la meta", 274, conMeta.faltan);
igual("un mes imposible no lanza", 0, ritmoDelMes(VENTAS, "diciembre", 100).importe);

console.log("\nTarjetas para el Dashboard");
const t = tarjetasDashboard(VENTAS, "2026-12-06", "2026-12-08", { catalogo: CATALOGO });
igual("ticket medio", 8.67, t.ticketMedio);
igual("días con venta", 3, t.diasConVenta);
igual("categoría líder", "Alimentos", t.categoriaLider.name);
igual("almacén líder", "Sucursal", t.almacenLider.name);
igual("vendedor líder", "Luis", t.vendedorLider.name);
igual("porcentaje fiado", 57.69, t.fiadoPct);
ok("mejor franja con dato", t.mejorFranja && t.mejorFranja.importe > 0);
igual("margen del rango", 30.77, t.margenPct);

console.log("\nCSV del desglose");
const csv = desgloseCsv("Categoría", porCategoria);
ok("lleva cabecera", csv.split("\n")[0].includes("Concepto"));
igual("una fila por grupo + cabecera", porCategoria.filas.length + 1, csv.split("\n").length);
ok("escapa comillas", desgloseCsv("X", { filas: [{ name: 'Di "oro"', importe: 1, unidades: 1, lineas: 1, pct: 100 }] }).includes('""'));

console.log(`\n${pruebas - fallos}/${pruebas} comprobaciones correctas`);
if (fallos) process.exit(1);
console.log("Indicadores ampliados correctos\n");
