/* Service worker: la interfaz abre al instante y sin conexión; los datos (/api) siempre van al servidor.
   v103: navegación lateral, guía accesible y mejoras financieras de reversión e indicadores.
   v99: separa el módulo Servicios de Inventario; agrega cancelación auditada, líneas múltiples en facturas,
        pagos conciliados y notas de crédito append-only con saldo calculado sin asumir pagos por cuenta elegida.
   v98: corrige la acción Agregar a mis servicios al separar el ID de la plantilla del ID persistido,
        añade guía del flujo de factura comercial y vista previa del desglose antes de emitir.
   v52: tema Nebula (fondo índigo noche, acentos cian neón), mapa de calor y barras de categoría con degradado.
   v53: iconos temáticos por municipio de Pinar del Río en Almacenes, botón para crear los 11 municipios que falten.
   v54: todos los municipios de Cuba (168) en Almacenes, botón 🗑️ Eliminar municipios tras Limpiar, filtro por provincia y selectores agrupados.
   v55: sin municipios de Cuba, la barra de Almacenes oculta 🧪 Llenar con datos de prueba, 🗺️ Simular 168 municipios
         y 🧹 Limpiar inventario de los 168 municipios; 🗑️ Eliminar municipios borra los 168 de Cuba sin dejar la base sin almacenes.
   v56: el estado que se envía al servidor se recorta (sin existencias de almacenes borrados y con el historial
         de entradas dentro de su presupuesto): la base volvía a pasar de 12 MB y el servidor rechazaba el
         guardado con 413, así que todo cambio se perdía al recargar (al eliminar los municipios volvían a aparecer).
   v67: planificación económica: gastos recurrentes, presupuestos por período, caja proyectada y antigüedad de fiados.
   v68: las sugerencias de reposición se abren desde la campana en un modal y dejan de ocupar el pie del Panel.
   v31: modo mostrador para la tablet (W-08) y módulo nuevo kiosk.js.
   v30: alertas de reposición predictivas (W-03) y módulo nuevo alerts.js.
   v29: auditoría encadenada: la pantalla de Seguridad enseña la huella de cada línea y el
        botón «Comprobar cadena» (S-01).
   v28: exportación a Excel (.xlsx) de inventario, movimientos, clientes, fiados, cuadres y categorías
        y módulo nuevo xlsx-export.js.
   v27: venta rápida desde el buscador (Ctrl+K «vender arroz 2») y módulo nuevo quick-sale.js.
   v23: hoja imprimible del Análisis, avisos accesibles (W-09) y región viva en index.html.
   v22: QR y código de verificación en el ticket (pantalla «Verificar ticket»).
   v21: la venta del día del Panel se compara con el mismo día de la semana anterior.
   v20: ticket térmico 58/80 mm (módulo nuevo ticket.js) y comparador de períodos en Informes.
   v19: reposición sugerida en el Panel (ritmo de venta × existencia) y estilos de estado.
   v18: cola de cambios sin conexión en el navegador (módulo nuevo merge.js).
   v17: mapa de calor y gráfico por categoría en Análisis (módulo nuevo charts.js).
   v16: el lector de Excel (xlsx.full.min.js, 861 KB) sale del precache: se descarga sólo la
        primera vez que alguien importa un libro, no en la primera visita a la app.
   v6: el caché del shell incluye TODOS los módulos de la app (antes faltaban excel-import.js,
        license.js y el lector XLSX, lo que rompía el modo sin conexión) y las imágenes se cachean
        la primera vez que se usan.
   v10: panel «Gestionar licencia» (estado, solicitudes, claves y equipos) y registro de las
        solicitudes de licencia en el servidor.
   v12: Dashboard interactivo y nuevos recursos de categorías (renueva el caché del cliente).
   v13: solicitud de licencia con consentimiento visible y accesible en el flujo de WhatsApp.
   v14: aviso de activación explícita; ya no se ofrece una prueba automática.
   v15: botón de WhatsApp activado solo con la autorización y tipografía común a todos los módulos.
   v41: la barra de pestañas de #finanzas queda fija debajo de la topbar también con JS
        (position: fixed dinámico), por si el sticky de CSS falla con cachés viejas.
   v58: interfaz Nebula futurista, botón único de volver arriba y precache completo con financiero.
   v60: diagnóstico accesible de cargas repetidas; limpieza de caché es manual y no borra datos del negocio.
   v61: correlación de salud, preservación de cachés ajenas y pruebas E2E de actualización HTTPS.
   v62: recuperación independiente para aviso no interactivo, estado de API y registro seguro de errores JS.
   v63: historial de navegación por pestaña y correlación de instanceId/uptime entre recargas.
   v64: el módulo financiero independiente ya no reemplaza el manejo de sesión 401 de la SPA.
   v65: escapa también el tipo de costo renderizado en tablas financieras.
   v70: guarda de integridad de datos en el servidor, informe de integridad en Seguridad,
        identificadores criptográficos y defensas de navegador contra scripts inyectados.
   v69: Nebula Quantum Financial Cockpit (NCIF Cuba + NIIF/IFRS), seguridad ECC P-256 y retiro de importador de libros personales Excel.
   v97: paletas/modos globales en el Panel, acceso destacado al importador Transfermóvil y parser en el shell offline.
   v98: W-26 etiquetas de precio con código de barras Code 128 imprimibles A4 (24 y 40), módulo labels.js y vista labels.html.
v99: Ciclo 2 - Módulos de vistas modularizadas (web/js/views/core.js, web/js/views/nebula-ui.js).
v100: Arreglo de carga: service worker precacha views/core.js y views/nebula-ui.js para evitar "Cargando NovaGest…" infinito.
 v101: Ciclo 2 - core.js expone solo utilidades reales (iconos de categoría, scroll lateral, almacenamiento y tema) y app.js las importa sin duplicarlas.
 v102: el cockpit financiero vuelve a renderizar su HTML (setHtml ya no escapa las plantillas dos veces). */
const CACHE = "novagest-v103";
const SHELL = [
  "./js/fpa.js",
  "./access-diagnostics.html", "./css/access-diagnostics.css", "./js/access-diagnostics.js",
  "./", "./index.html", "./recovery.html", "./css/fonts.css", "./css/app.css", "./css/recovery.css", "./manifest.webmanifest",
  "./js/app.js", "./js/boot-diagnostics.js", "./js/recovery.js", "./js/store.js", "./js/service-catalog.js", "./js/api.js", "./js/calc.js", "./js/charts.js", "./js/ticket.js", "./js/merge.js", "./js/ux.js", "./js/coach.js", "./public/tutor-orbit.svg", "./js/favorites.js", "./js/modal-layout.js", "./js/quick-sale.js", "./js/xlsx-export.js", "./js/alerts.js", "./js/kiosk.js",
  "./js/csv-safe.js", "./js/monthly.js", "./js/search.js", "./js/forecast.js", "./js/margin.js", "./js/rate-chart.js",
  "./js/theme.js", "./js/analytics-ext.js", "./js/ipv.js", "./js/legal.js", "./js/consent.js",
  "./js/license.js", "./js/seed-data.js", "./js/defensas.js", "./js/labels.js",
  "./js/views/core.js", "./js/views/nebula-ui.js",
  "./financiero.html", "./fin-pago.html", "./labels.html", "./css/financiero.css", "./css/labels.css", "./js/financiero.js", "./js/fin-pago.js", "./js/transfermovil.js",
  "./vendor/qrcode.mjs",
  "./public/icon-app.png", "./public/icon-192.png", "./public/icon-512.png",
  "./public/fonts/inter-latin-wght-normal.woff2", "./public/fonts/inter-latin-ext-wght-normal.woff2",
  "./public/fonts/OFL.txt",
];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("novagest-v") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  // Imágenes (categorías, iconos, fotos de producto): caché primero, red como respaldo.
  if (e.request.destination === "image") {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    }));
    return;
  }
  // Red primero (versión más nueva), caché como respaldo sin conexión.
  // Lo que no está en el shell (p. ej. el lector de Excel) se cachea al usarse por primera vez.
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(async () => {
    const cached = await caches.match(e.request);
    if (cached) return cached;
    // Navegación: el shell resuelve cualquier ruta de la SPA sin conexión.
    if (e.request.mode === "navigate") {
      return (await caches.match("./index.html")) || Response.error();
    }
    // Otro recurso que no está en caché: error de red real, nunca devolver HTML como si fuera JS.
    return Response.error();
  }));
});
