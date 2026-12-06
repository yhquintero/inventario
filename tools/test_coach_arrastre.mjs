/**
 * Nova (tutor guiado): el arrastre mueve el icono y la posición se recuerda.
 *
 * Por qué esta prueba no está en `test_visual_matrix.mjs`: el arrastre con el
 * puntero sobre la app real depende de la captura del sistema y de que ningún
 * render sustituya el asa a mitad del gesto. Aquí se monta el tutor aislado
 * (jsdom), con un rectángulo conocido, y se comprueban las dos cosas que
 * importan: que mover la aguja mueve el icono y guarda la posición, y que un
 * arrastre no abre el panel (para no taparlo al colocarlo).
 */
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const ANCHO = 1440, ALTO = 900;

function montarTutor() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/", pretendToBeVisual: true });
  Object.defineProperty(dom.window, "innerWidth", { value: ANCHO, configurable: true });
  Object.defineProperty(dom.window, "innerHeight", { value: ALTO, configurable: true });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  // En el navegador `localStorage` es el mismo objeto que `window.localStorage`;
  // en jsdom hay que exponerlo también como global o el módulo no lo encuentra.
  globalThis.localStorage = dom.window.localStorage;
  return dom;
}

const { mountCoach } = await import("../web/js/coach.js");
const dom = montarTutor();
// El mapa de píxeles lo pone jsdom a cero: se fija una caja realista (abajo a
// la derecha, como arranca la app) para poder medir el movimiento.
mountCoach("ADMINISTRADOR", () => {}, "home");
const host = document.querySelector(".ng-coach");
const asa = host.querySelector("summary");
let caja = { left: ANCHO - 74, top: ALTO - 142 };
asa.getBoundingClientRect = () => ({ ...caja, right: caja.left + 56, bottom: caja.top + 56, width: 56, height: 56, x: caja.left, y: caja.top });

const puntero = (tipo, x, y) => asa.dispatchEvent(new dom.window.PointerEvent(tipo, {
  pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0,
  buttons: tipo === "pointerup" ? 0 : 1, clientX: x, clientY: y, bubbles: true, cancelable: true,
}));

/** Arrastra 120 px a la izquierda y 120 hacia arriba. */
function arrastrar() {
  const x = caja.left + 28, y = caja.top + 28;
  puntero("pointerdown", x, y);
  for (let i = 1; i <= 8; i += 1) puntero("pointermove", x - i * 15, y - i * 15);
  puntero("pointerup", x - 120, y - 120);
}

const inicio = host.style.left;
arrastrar();
assert.notEqual(host.style.left, inicio, "arrastrar el icono debe moverlo (izquierda)");
assert.notEqual(host.style.top, "0px", "arrastrar el icono debe moverlo (arriba)");
assert.ok(parseFloat(host.style.left) < ANCHO - 74, "el icono se movió hacia la izquierda");
assert.ok(parseFloat(host.style.top) < ALTO - 142, "el icono se movió hacia arriba");
assert.equal(host.open, false, "un arrastre no debe abrir el panel del tutor");

const guardado = JSON.parse(dom.window.localStorage.getItem("novagest.coach.position.v1"));
assert.ok(guardado && guardado.x >= 0 && guardado.x <= 1 && guardado.y >= 0 && guardado.y <= 1, "la posición se guarda normalizada (0…1)");
assert.ok(guardado.x < 1 && guardado.y < 1, "la posición guardada refleja el arrastre, no la esquina original");

// Un toque sin movimiento no debe contar como arrastre: el clic debe seguir abriendo el panel.
caja = { left: parseFloat(host.style.left), top: parseFloat(host.style.top) };
puntero("pointerdown", caja.left + 28, caja.top + 28);
puntero("pointerup", caja.left + 28, caja.top + 28);
asa.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, cancelable: true }));
assert.equal(host.open, true, "un clic sin arrastre debe abrir el panel del tutor");

console.log("OK — arrastre de Nova: mueve el icono, guarda la posición normalizada y no abre el panel al arrastrar");
