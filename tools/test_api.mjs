#!/usr/bin/env node
/**
 * Pruebas de verificación para api.js — NovaGest
 * Verifica funciones del cliente API: token de sesión, manejadores de error.
 */

import { strict as assert } from "node:assert";
import {
    setUnauthorizedHandler,
    setLicenseErrorHandler,
    getToken,
    setToken,
} from "../web/js/api.js";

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
// 1. Token de sesión
// ------------------------------------------------------------
console.log("\n═══ 1. TOKEN DE SESIÓN ═══");
ok("getToken existe", typeof getToken === "function");
ok("setToken existe", typeof setToken === "function");

// Estado inicial: sin token
setToken(null);
ok("getToken sin token es falsy", !getToken());

// Establecer token
setToken("tok_abc123");
ok("getToken devuelve token", getToken() === true);

// Limpiar
setToken(null);
ok("getToken después de limpiar es falsy", !getToken());

// ------------------------------------------------------------
// 2. Manejadores de error
// ------------------------------------------------------------
console.log("\n═══ 2. MANEJADORES DE ERROR ═══");
ok("setUnauthorizedHandler existe", typeof setUnauthorizedHandler === "function");
ok("setLicenseErrorHandler existe", typeof setLicenseErrorHandler === "function");

// Verificar que setUnauthorizedHandler acepta una función
try {
    setUnauthorizedHandler(() => {});
    ok("setUnauthorizedHandler acepta función", true);
} catch (e) {
    ok("setUnauthorizedHandler acepta función", false, e.message);
}

try {
    setLicenseErrorHandler(() => {});
    ok("setLicenseErrorHandler acepta función", true);
} catch (e) {
    ok("setLicenseErrorHandler acepta función", false, e.message);
}

// ------------------------------------------------------------
// Resumen
// ------------------------------------------------------------
console.log("\n" + "═".repeat(60));
console.log(`Pruebas ejecutadas: ${pruebas}  Fallos: ${fallos}`);
if (fallos > 0) {
    console.log("ALGUNAS PRUEBAS FALLARON");
    process.exit(1);
} else {
    console.log("Todas las pruebas de api.js pasaron en verde ✅");
}
