#!/usr/bin/env node
/**
 * Pruebas de las defensas de navegador (`web/js/defensas.js`).
 *
 * La CSP sin `unsafe-inline` ya bloquea un `<script>` inyectado, pero un fallo de
 * escapado en un atributo (`onerror=`) o un enlace `javascript:` no siempre lo
 * detiene el mismo mecanismo. Esta segunda capa:
 *
 *   1. retira del árbol cualquier `script/iframe/object/embed` que aparezca
 *      dentro de `#app` (la app real nunca los crea);
 *   2. cancela la navegación a `javascript:`, `data:` o a otro origen.
 *
 * El test ejecuta el script real en jsdom (no una copia) y comprueba las dos cosas,
 * incluido que un enlace legítimo al propio sitio siga funcionando.
 *
 * Uso:  node tools/test_defensas_navegador.mjs   (desde tools/, con sus dependencias)
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const HERE = dirname(fileURLToPath(import.meta.url));
const FUENTE = resolve(HERE, "..", "web", "js", "defensas.js");

let fallos = 0;
let pruebas = 0;
const ok = (nombre, condicion, detalle = "") => {
  pruebas++;
  if (condicion) console.log(`  ✔ ${nombre}`);
  else {
    fallos++;
    console.error(`  ✖ ${nombre}${detalle ? ` — ${detalle}` : ""}`);
  }
};

const dom = new JSDOM(
  '<!DOCTYPE html><html><body><div id="app"><p id="sano">Hola</p></div></body></html>',
  { url: "https://novagest.local/", runScripts: "outside-only", pretendToBeVisual: true },
);
const { window } = dom;
const alertas = [];
window.console.warn = (...args) => alertas.push(args.join(" "));

// MutationObserver de jsdom avisa de forma asíncrona: se espera a la microtarea.
const esperar = () => new Promise((r) => window.setTimeout(r, 0));

window.eval(readFileSync(FUENTE, "utf8"));

const app = window.document.getElementById("app");

await esperar();

ok("el script se instala y expone el diagnóstico", typeof window.__novagestSeguridad === "object");

// 1) Un <script> inyectado se retira del árbol.
const script = window.document.createElement("script");
script.textContent = "window.__pwned = true";
app.appendChild(script);
await esperar();
ok("un <script> inyectado se retira", !app.querySelector("script"));
ok("su código no llegó a ejecutarse", window.__pwned === undefined);
ok("el bloqueo queda registrado", window.__novagestSeguridad.bloqueos().some((b) => b.tipo === "nodo"));

// 2) Un <iframe> inyectado también.
const iframe = window.document.createElement("iframe");
iframe.src = "https://ejemplo.example/";
app.appendChild(iframe);
await esperar();
ok("un <iframe> inyectado se retira", !app.querySelector("iframe"));

// 3) Contenido legítimo no se toca.
const parrafo = window.document.createElement("p");
parrafo.id = "nuevo";
parrafo.textContent = "Producto ARROZ";
app.appendChild(parrafo);
await esperar();
ok("el contenido legítimo se conserva", Boolean(app.querySelector("#nuevo")));
ok("el contenido previo sigue ahí", Boolean(app.querySelector("#sano")));

// 4) Enlaces peligrosos: se cancela la navegación.
const peligrosos = ["javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "https://malo.example/robar"];
for (const href of peligrosos) {
  const a = window.document.createElement("a");
  a.href = href;
  a.textContent = "x";
  app.appendChild(a);
  const ev = new window.MouseEvent("click", { bubbles: true, cancelable: true });
  a.dispatchEvent(ev);
  ok(`se cancela el enlace ${href.slice(0, 28)}…`, ev.defaultPrevented === true);
}
ok("se registraron los enlaces bloqueados",
  window.__novagestSeguridad.bloqueos().filter((b) => b.tipo === "enlace").length >= 3,
  window.__novagestSeguridad.bloqueos().length);

// 5) Un enlace al propio sitio sigue funcionando.
const propio = window.document.createElement("a");
propio.href = "#seccion"; // misma página: jsdom no intenta cargar otro documento
app.appendChild(propio);
const evPropio = new window.MouseEvent("click", { bubbles: true, cancelable: true });
propio.dispatchEvent(evPropio);
ok("un enlace al propio sitio no se cancela", evPropio.defaultPrevented === false);

// 6) La lista de bloqueos está acotada (no crece sin límite).
for (let i = 0; i < 80; i++) {
  const s = window.document.createElement("script");
  app.appendChild(s);
}
await esperar();
ok("la lista de bloqueos está acotada (≤ 50)", window.__novagestSeguridad.bloqueos().length <= 50,
  window.__novagestSeguridad.bloqueos().length);

console.log(`\n${pruebas - fallos}/${pruebas} comprobaciones correctas`);
if (fallos) process.exit(1);
console.log("Defensas de navegador correctas\n");
