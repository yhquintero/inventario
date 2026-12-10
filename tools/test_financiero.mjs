#!/usr/bin/env node
/**
 * Pruebas de verificación para financiero.js — NovaGest
 * Verifica las funciones exportadas del módulo financiero.
 */

import { strict as assert } from "node:assert";
import { esc, ocultarNumerosBancarios } from "../web/js/financiero.js";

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
// 1. Función esc() — escape HTML (P0-4: prevención XSS)
// ------------------------------------------------------------
console.log("\n═══ 1. ESCAPE HTML (esc) ═══");
ok("esc existe", typeof esc === "function");
ok("esc escapa &", esc("A & B") === "A &amp; B");
ok("esc escapa <", esc("<script>") === "&lt;script&gt;");
ok("esc escapa >", esc("a > b") === "a &gt; b");
ok("esc escapa comillas dobles", esc('he said "hi"') === 'he said &quot;hi&quot;');
ok("esc escapa comillas simples", esc("it's") === "it&#39;s");
ok("esc vacío", esc("") === "");
ok("esc nulo", esc(null) === "");
ok("esc indefinido", esc(undefined) === "");
ok("esc número", esc(42) === "42");
ok("esc objeto vacío", esc({}) === "[object Object]");

// ------------------------------------------------------------
// 2. Función ocultarNumerosBancarios() — enmascaramiento
// ------------------------------------------------------------
console.log("\n═══ 2. ENMASCARAMIENTO BANCARIO (ocultarNumerosBancarios) ═══");
ok("ocultarNumerosBancarios existe", typeof ocultarNumerosBancarios === "function");
// No tiene parámetros, modifica el DOM directamente. Verificamos que sea invocable sin errores.
try {
    ocultarNumerosBancarios();
    ok("ocultarNumerosBancarios se ejecuta sin lanzar", true);
} catch (e) {
    ok("ocultarNumerosBancarios se ejecuta sin lanzar", false, e.message);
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
    console.log("Todas las pruebas de financiero.js pasaron en verde ✅");
}
