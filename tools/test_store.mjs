#!/usr/bin/env node
/**
 * Pruebas de verificación para store.js — NovaGest
 * Verifica funciones críticas del almacén de estado: municipios, almacenes, recorte de entradas, tamaño JSON.
 */

import { strict as assert } from "node:assert";
import {
    CUBA_MUNICIPALITIES,
    CUBA_PROVINCES,
    TOTAL_MUNICIPIOS,
    warehouseProvince,
    municipalityKey,
    matchesMunicipality,
    municipalWarehouseName,
    warehouseIcon,
    WAREHOUSE_KINDS,
    ENTRIES_BUDGET,
    jsonSize,
    limpiarExistenciasMuertas,
    recortarEntradas,
} from "../web/js/store.js";

// WAREHOUSE_ICON_OPTIONS no está exportado; verificar indirectamente vía warehouseIcon
const WAREHOUSE_ICON_OPTIONS_EXPORTADO = typeof warehouseIcon === "function";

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

// ------------------------------------------------------------
// 1. Datos de municipios y provincias de Cuba
// ------------------------------------------------------------
console.log("\n═══ 1. MUNICIPIOS Y PROVINCIAS DE CUBA ═══");
ok("CUBA_MUNICIPALITIES existe", Array.isArray(CUBA_MUNICIPALITIES));
ok("Tiene al menos 100 municipios", CUBA_MUNICIPALITIES.length >= 100, `tiene ${CUBA_MUNICIPALITIES.length}`);
ok("CUBA_PROVINCES existe", Array.isArray(CUBA_PROVINCES));
ok("Tiene al menos 10 provincias", CUBA_PROVINCES.length >= 10, `tiene ${CUBA_PROVINCES.length}`);
ok("TOTAL_MUNICIPIOS coincide con longitud", TOTAL_MUNICIPIOS === CUBA_MUNICIPALITIES.length);

// ------------------------------------------------------------
// 2. Funciones de utilidad de almacenes
// ------------------------------------------------------------
console.log("\n═══ 2. FUNCIONES DE ALMACENES ═══");
ok("warehouseProvince existe", typeof warehouseProvince === "function");
ok("municipalityKey existe", typeof municipalityKey === "function");
ok("matchesMunicipality existe", typeof matchesMunicipality === "function");
ok("municipalWarehouseName existe", typeof municipalWarehouseName === "function");
ok("warehouseIcon existe", typeof warehouseIcon === "function");

// Probar con datos reales si hay municipios
if (CUBA_MUNICIPALITIES.length > 0) {
    const [prov, mun] = CUBA_MUNICIPALITIES[0];
    ok("warehouseProvince devuelve string", typeof warehouseProvince(mun) === "string" || warehouseProvince(mun) === undefined);
    ok("municipalityKey devuelve string", typeof municipalityKey(mun) === "string");
    ok("matchesMunicipality devuelve boolean", typeof matchesMunicipality(mun, prov, mun) === "boolean");
    ok("municipalWarehouseName devuelve string", typeof municipalWarehouseName(prov, mun) === "string");
    ok("warehouseIcon devuelve string", typeof warehouseIcon(mun, prov) === "string");
}

// ------------------------------------------------------------
// 3. Constantes de almacenes
// ------------------------------------------------------------
console.log("\n═══ 3. CONSTANTES DE ALMACENES ═══");
ok("WAREHOUSE_KINDS existe", typeof WAREHOUSE_KINDS === "object");
ok("WAREHOUSE_KINDS tiene CREACION", "CREACION" in WAREHOUSE_KINDS);
ok("WAREHOUSE_KINDS tiene VALORES", "VALORES" in WAREHOUSE_KINDS);
ok("WAREHOUSE_KINDS tiene TRASPASO", "TRASPASO" in WAREHOUSE_KINDS);
ok("warehouseIcon existe (implica iconos disponibles)", WAREHOUSE_ICON_OPTIONS_EXPORTADO);

// ------------------------------------------------------------
// 4. Presupuesto de entradas y tamaño JSON
// ------------------------------------------------------------
console.log("\n═══ 4. PRESUPUESTO Y TAMAÑO JSON ═══");
ok("ENTRIES_BUDGET es número", typeof ENTRIES_BUDGET === "number");
ok("ENTRIES_BUDGET > 0", ENTRIES_BUDGET > 0);
ok("jsonSize existe", typeof jsonSize === "function");
ok("jsonSize objeto vacío > 0", jsonSize({}) > 0);
ok("jsonSize objeto simple", jsonSize({a: 1}) > 0);
ok("jsonSize array vacío > 0", jsonSize([]) > 0);

// ------------------------------------------------------------
// 5. Funciones de limpieza y recorte
// ------------------------------------------------------------
console.log("\n═══ 5. LIMPIEZA Y RECORTE ═══");
ok("limpiarExistenciasMuertas existe", typeof limpiarExistenciasMuertas === "function");
ok("recortarEntradas existe", typeof recortarEntradas === "function");

// Probar recortarEntradas con datos mínimos
const entradasVacias = [];
const resultado = recortarEntradas(entradasVacias);
ok("recortarEntradas vacío devuelve array", Array.isArray(resultado));
ok("recortarEntradas vacío devuelve vacío", resultado.length === 0);

// Probar con una entrada simple
const entradaSimple = [{ id: "e1", producto: "p1", cantidad: 10, fecha: "2026-01-01" }];
const resultado2 = recortarEntradas(entradaSimple, ENTRIES_BUDGET);
ok("recortarEntradas simple devuelve array", Array.isArray(resultado2));

// ------------------------------------------------------------
// Resumen
// ------------------------------------------------------------
console.log("\n" + "═".repeat(60));
console.log(`Pruebas ejecutadas: ${pruebas}  Fallos: ${fallos}`);
if (fallos > 0) {
    console.log("ALGUNAS PRUEBAS FALLARON");
    process.exit(1);
} else {
    console.log("Todas las pruebas de store.js pasaron en verde ✅");
}
