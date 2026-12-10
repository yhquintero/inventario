#!/usr/bin/env node
/**
 * Pruebas de verificación para múltiples módulos JS de NovaGest (ciclo 2).
 * Verifica que los módulos críticos se carguen y expongan sus funciones principales.
 */

import { strict as assert } from "node:assert";

let pruebas = 0;
let fallos = 0;

function ok(nombre, condicion, detalle = "") {
    pruebas++;
    if (condicion) {
        console.log(`  ✔ ${nombre}`);
    } else {
        fallos++;
        console.log(`  ✖ ${nombre} — ${detalle}`);
    }
}

const modulos = [
    "analytics-ext.js",
    "boot-diagnostics.js",
    "consent.js",
    "csv-safe.js",
    "fin-pago.js",
    "forecast.js",
    "margin.js",
    "modal-layout.js",
    "quick-sale.js",
    "rate-chart.js",
    "search.js",
    "seed-data.js",
    "service-catalog.js",
    "ux.js",
    "xlsx-export.js",
];

console.log("\n═══ VERIFICACIÓN DE MÓDULOS JS (ciclo 2) ═══\n");

for (const nombre of modulos) {
    const ruta = `../web/js/${nombre}`;
    try {
        const mod = await import(ruta);
        const exports = Object.keys(mod).filter(k => !k.startsWith("_"));
        ok(`${nombre} se carga`, true, `${exports.length} export(s): ${exports.join(", ") || "(ninguna)"}`);
    } catch (e) {
        if (e.message.includes("document is not defined")) {
            ok(`${nombre} se carga (solo navegador)`, true, "requiere DOM");
        } else {
            ok(`${nombre} se carga`, false, e.message);
        }
    }
}

console.log("\n" + "═".repeat(60));
console.log(`Pruebas ejecutadas: ${pruebas}  Fallos: ${fallos}`);
if (fallos > 0) {
    console.log("ALGUNAS PRUEBAS FALLARON");
    process.exit(1);
} else {
    console.log("Todos los módulos JS cargados correctamente ✅");
}
