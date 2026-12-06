/**
 * Defensas de navegador que no dependen del resto de la app (CSP ya es la primera
 * barrera; esto es la segunda). Se carga con `defer` antes del módulo principal.
 *
 * 1. **Cero ejecución de scripts inyectados.** Si un fallo de escapado dejara
 *    pasar un `<script>` o un `onerror=`, la Política de Seguridad de Contenido
 *    ya lo bloquea, pero además aquí se vigila el árbol DOM: cualquier nodo
 *    `script`, `iframe`, `object` o `embed` que aparezca dentro de la aplicación
 *    se retira y se anota. La app real nunca los crea, así que retirarlos no
 *    rompe nada y convierte una inyección en un evento visible.
 * 2. **Sin navegación a otro origen por accidente ni por inyección.** Solo se
 *    permiten enlaces al propio origen, `mailto:`, `tel:` y `blob:`; una URL
 *    `javascript:` o `data:` se cancela antes de ejecutarse.
 *
 * No sustituye al escapado (`esc`) ni a la CSP: son capas independientes.
 */
(function () {
  "use strict";

  const PELIGROSOS = new Set(["SCRIPT", "IFRAME", "OBJECT", "EMBED"]);
  const registrados = [];

  /** Apunta lo bloqueado para que se pueda revisar desde la consola o un informe. */
  function anotar(tipo, detalle) {
    const evento = { tipo, detalle: String(detalle || "").slice(0, 200), ts: Date.now() };
    registrados.push(evento);
    if (registrados.length > 50) registrados.shift();
    try {
      // `console.warn` y no `error`: no es un fallo de la app, es una defensa.
      console.warn("[NovaGest·seguridad] bloqueado", evento.tipo, evento.detalle);
    } catch (_) {}
  }

  /** Retira un nodo peligroso que haya aparecido dentro de la aplicación. */
  function retirar(nodo) {
    if (!nodo || !nodo.parentNode) return;
    anotar("nodo", `<${String(nodo.nodeName).toLowerCase()}>`);
    nodo.parentNode.removeChild(nodo);
  }

  function revisar(nodo) {
    if (!nodo || nodo.nodeType !== 1) return;
    if (PELIGROSOS.has(nodo.nodeName)) return retirar(nodo);
    if (typeof nodo.querySelectorAll !== "function") return;
    nodo.querySelectorAll("script,iframe,object,embed").forEach(retirar);
  }

  function vigilar() {
    const app = document.getElementById("app");
    if (!app || typeof MutationObserver === "undefined") return;
    new MutationObserver((cambios) => {
      for (const cambio of cambios) {
        cambio.addedNodes.forEach(revisar);
        if (cambio.type === "attributes" && cambio.target) revisar(cambio.target);
      }
    }).observe(app, { childList: true, subtree: true, attributes: true, attributeFilter: ["href", "src"] });
  }

  // Enlaces: solo destinos inocuos. Un `<a href="javascript:…">` generado con
  // datos de un producto o de una nota no se ejecutará al pulsarlo.
  document.addEventListener(
    "click",
    (ev) => {
      const enlace = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
      if (!enlace) return;
      let url;
      try {
        url = new URL(enlace.getAttribute("href"), location.href);
      } catch (_) {
        return;
      }
      const permitido =
        url.origin === location.origin ||
        ["mailto:", "tel:", "blob:"].includes(url.protocol);
      if (!permitido) {
        ev.preventDefault();
        anotar("enlace", url.href);
      }
    },
    true,
  );

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", vigilar, { once: true });
  } else {
    vigilar();
  }

  // Solo lectura, para diagnóstico y pruebas automatizadas.
  window.__novagestSeguridad = { bloqueos: () => registrados.slice() };
})();
