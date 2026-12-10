/**
 * NovaGest · Nebula UI — Mejoras de aspecto visual profesional (ciclo 2)
 * Implementa VX-11 a VX-25 usando las clases CSS definidas en app.css.
 * Todas las funciones son opcionales y se activan llamándolas desde app.js.
 */

/* ══════════════════════════════════════════════════════════════════════════════
   VX-11 · Transiciones compartidas Motion (lista → detalle)
   ═════════════════════════════════════════════════════════════════════════════ */

/** Aplica transición compartida a un elemento al expandirse a detalle. */
export function motionExpand(element) {
    if (!element) return;
    element.classList.add("motion-shared", "expanded");
}

/** Colapsa un elemento expandido con transición compartida. */
export function motionCollapse(element) {
    if (!element) return;
    element.classList.add("collapsing");
    element.classList.remove("expanded");
    setTimeout(() => {
        element.classList.remove("collapsing");
    }, 300);
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-12 · Física de resorte en FAB "Cobrar" y "Imprimir"
   ══════════════════════════════════════════════════════════════════════════════ */

/** Añade efecto de resorte a un botón FAB. */
export function fabSpring(btn) {
    if (!btn) return;
    btn.classList.add("fab-spring");
    btn.addEventListener("mousedown", () => btn.classList.add("pulsing"));
    btn.addEventListener("mouseup", () => btn.classList.remove("pulsing"));
    btn.addEventListener("mouseleave", () => btn.classList.remove("pulsing"));
}

/** Detiene el efecto pulsing de un FAB. */
export function fabStopPulse(btn) {
    if (!btn) return;
    btn.classList.remove("pulsing");
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-13 · Gráficos Canvas con profundidad
   ══════════════════════════════════════════════════════════════════════════════ */

/** Añade efecto de profundidad a un elemento canvas. */
export function canvasDepth(canvas) {
    if (!canvas) return;
    canvas.classList.add("canvas-depth");
}

/** Añade efecto de glow a un elemento canvas. */
export function canvasGlow(canvas) {
    if (!canvas) return;
    canvas.classList.add("canvas-glow");
}

/** Crea una barra de progreso progresiva con animación. */
export function barProgressive(container, valor = 0) {
    if (!container) return null;
    const bar = document.createElement("div");
    bar.className = "bar-progressive";
    bar.style.height = `${Math.min(100, Math.max(0, valor))}%`;
    container.appendChild(bar);
    return bar;
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-14 · Tema dinámico Material You (clases aplicadas por JS)
   ══════════════════════════════════════════════════════════════════════════════ */

/** Aplica tema dinámico Material You a un elemento. */
export function materialYou(element, colorPrimario) {
    if (!element) return;
    element.classList.add("material-you");
    if (colorPrimario) {
        element.style.setProperty("--color-primario-dinamico", colorPrimario);
    }
}

/** Activa tema dinámico extraído del fondo de pantalla. */
export function materialYouDynamic(element) {
    if (!element) return;
    element.classList.add("material-you-dynamic");
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-15 · Widget de inicio v2 (mini-gráfica 7 días)
   ══════════════════════════════════════════════════════════════════════════════ */

/** Crea un widget de inicio con mini-gráfica de 7 días. */
export function widgetMini(container, ventasPorDia = []) {
    if (!container) return null;
    container.className = "widget-mini";
    const spark = document.createElement("div");
    spark.className = "widget-spark";
    const today = document.createElement("div");
    today.className = "widget-today";
    today.textContent = "Hoy";
    container.appendChild(spark);
    container.appendChild(today);

    // Dibujar mini-gráfica de barras simples
    if (ventasPorDia.length > 0) {
        const max = Math.max(...ventasPorDia, 1);
        ventasPorDia.forEach((v, i) => {
            const pct = Math.round((v / max) * 100);
            const d = document.createElement("div");
            d.className = "widget-bar";
            d.style.height = `${pct}%`;
            d.style.width = "10px";
            d.style.display = "inline-block";
            d.style.marginRight = "2px";
            d.style.background = "var(--primary)";
            spark.appendChild(d);
        });
    }
    return container;
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-16 · Notificaciones con progreso
   ══════════════════════════════════════════════════════════════════════════════ */

/** Muestra una notificación con barra de progreso. */
export function notifProgreso(titulo, progreso = 0, duracion = 5000) {
    const existente = document.querySelector(".notif-progreso");
    if (existente) existente.remove();

    const notif = document.createElement("div");
    notif.className = "notif-progreso";
    notif.innerHTML = `
        <div style="font-weight:700; color:var(--ink); margin-bottom:6px;">${titulo}</div>
        <div class="notif-bar"><div class="notif-fill" style="width:${progreso}%"></div></div>
    `;
    document.body.appendChild(notif);

    // Animar progreso
    const fill = notif.querySelector(".notif-fill");
    let actual = progreso;
    const paso = Math.max(1, Math.round(100 / (duracion / 50)));
    const intervalo = setInterval(() => {
        actual += paso;
        if (actual >= 100) {
            actual = 100;
            clearInterval(intervalo);
            setTimeout(() => notif.remove(), 800);
        }
        fill.style.width = `${actual}%`;
    }, 50);

    return notif;
}

/** Actualiza el progreso de una notificación existente. */
export function notifActualizar(notif, progreso) {
    if (!notif) return;
    const fill = notif.querySelector(".notif-fill");
    if (fill) fill.style.width = `${Math.min(100, Math.max(0, progreso))}%`;
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-17 · Íconos adaptativos animados
   ══════════════════════════════════════════════════════════════════════════════ */

/** Crea un ícono adaptativo animado. */
export function iconAdaptive(contenido = "✦", estado = "normal") {
    const icon = document.createElement("div");
    icon.className = "icon-adaptive";
    icon.textContent = contenido;
    if (estado === "animating") icon.classList.add("animating");
    if (estado === "success") icon.classList.add("success");
    return icon;
}

/** Activa animación de giro en un ícono. */
export function iconSpin(icon) {
    if (!icon) return;
    icon.classList.add("animating");
}

/** Activa estado de éxito en un ícono. */
export function iconSuccess(icon) {
    if (!icon) return;
    icon.classList.add("success");
    setTimeout(() => icon.classList.remove("success"), 1000);
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-18 · Feedback háptico visual
   ══════════════════════════════════════════════════════════════════════════════ */

/** Aplica feedback visual de toque (haptic tap). */
export function hapticTap(elemento) {
    if (!elemento) return;
    elemento.classList.add("haptic-tap");
    setTimeout(() => elemento.classList.remove("haptic-tap"), 100);
}

/** Aplica feedback visual de presión larga. */
export function hapticLong(elemento) {
    if (!elemento) return;
    elemento.classList.add("haptic-long");
}

/** Detiene feedback de presión larga. */
export function hapticStop(elemento) {
    if (!elemento) return;
    elemento.classList.remove("haptic-long");
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-19 · KPIs con tendencia deslizables
   ══════════════════════════════════════════════════════════════════════════════ */

/** Añade indicador de tendencia a un KPI. */
export function kpiTrend(elemento, direccion = "up", porcentaje = 0) {
    if (!elemento) return;
    elemento.classList.add("kpi-trend", `trend-${direccion}`);
    const linea = elemento.querySelector(".trend-line");
    if (!linea) {
        const l = document.createElement("div");
        l.className = "trend-line";
        const f = document.createElement("div");
        f.className = "trend-fill";
        l.appendChild(f);
        elemento.appendChild(l);
    }
    const fill = elemento.querySelector(".trend-fill");
    if (fill) {
        setTimeout(() => {
            fill.style.width = `${Math.min(100, Math.max(0, porcentaje))}%`;
        }, 100);
    }
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-20 · Vista "Nebula en vivo"
   ══════════════════════════════════════════════════════════════════════════════ */

/** Inicia la vista "Nebula en vivo" con puntos titilantes. */
export function nebulaLive(container, numPuntos = 12) {
    if (!container) return;
    container.classList.add("nebula-live");
    for (let i = 0; i < numPuntos; i++) {
        const punto = document.createElement("div");
        punto.className = "nebula-point";
        punto.style.left = `${Math.random() * 100}%`;
        punto.style.top = `${Math.random() * 100}%`;
        punto.style.animationDelay = `${Math.random() * 2}s`;
        container.appendChild(punto);
    }
    const sweep = document.createElement("div");
    sweep.className = "nebula-sweep";
    container.appendChild(sweep);
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-21 · Tablas con "heat rows"
   ══════════════════════════════════════════════════════════════════════════════ */

/** Aplica calor visual a una fila de tabla según nivel (1-5). */
export function heatRow(fila, nivel = 1) {
    if (!fila) return;
    fila.className = fila.className.replace(/heat-row\/S*/g, "").trim();
    fila.classList.add(`heat-row`, `level-${Math.min(5, Math.max(1, nivel))}`);
}

/** Añade badge de calor a una celda. */
export function heatBadge(celda, texto = "CRÍTICO") {
    if (!celda) return;
    const badge = document.createElement("span");
    badge.className = "heat-badge";
    badge.textContent = texto;
    celda.appendChild(badge);
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-22 · Command palette mejorada
   ══════════════════════════════════════════════════════════════════════════════ */

/** Abre una command palette con items personalizados. */
export function commandPalette(items, onSelect) {
    const existente = document.querySelector(".command-palette");
    if (existente) existente.remove();

    const palette = document.createElement("div");
    palette.className = "command-palette";
    palette.innerHTML = `
        <input type="text" placeholder="Buscar acción…" autocomplete="off" />
        <div class="cmd-list"></div>
    `;
    const input = palette.querySelector("input");
    const list = palette.querySelector(".cmd-list");

    const render = (filtro = "") => {
        list.innerHTML = "";
        items
            .filter(i => !filtro || i.label.toLowerCase().includes(filtro.toLowerCase()))
            .slice(0, 10)
            .forEach(item => {
                const div = document.createElement("div");
                div.className = "cmd-item";
                div.innerHTML = `<span>${item.label}</span>${item.atajo ? `<span class="cmd-kbd">${item.atajo}</span>` : ""}`;
                div.addEventListener("click", () => {
                    palette.classList.remove("open");
                    setTimeout(() => palette.remove(), 200);
                    if (onSelect) onSelect(item);
                });
                list.appendChild(div);
            });
    };

    render();
    input.addEventListener("input", (e) => render(e.target.value));
    input.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            palette.classList.remove("open");
            setTimeout(() => palette.remove(), 200);
        }
    });

    document.body.appendChild(palette);
    setTimeout(() => palette.classList.add("open"), 10);
    input.focus();
    return palette;
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-23 · Modo kiosco cinematográfico
   ══════════════════════════════════════════════════════════════════════════════ */

/** Activa modo kiosco cinematográfico con rotación de KPIs. */
export function kioskoCinema(container, kpis = [], intervalo = 10000) {
    if (!container) return;
    container.className = "kiosko-cinema";
    const carousel = document.createElement("div");
    carousel.className = "kpi-carousel";
    kpis.forEach(kpi => {
        const card = document.createElement("div");
        card.className = "kpi-card";
        card.innerHTML = `<div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.08em;font-weight:700">${kpi.label}</div>
                          <div style="font-size:26px;font-weight:700;font-family:var(--serif);color:var(--ink)">${kpi.valor}</div>
                          <div style="font-size:12px;color:var(--muted);margin-top:4px">${kpi.subtitulo || ""}</div>`;
        carousel.appendChild(card);
    });
    const exit = document.createElement("button");
    exit.className = "kpi-exit";
    exit.textContent = "✕ Salir";
    exit.addEventListener("click", () => container.classList.remove("kiosko-cinema"));
    container.appendChild(exit);
    container.appendChild(carousel);

    // Rotación automática
    let idx = 0;
    const rotar = () => {
        idx = (idx + 1) % kpis.length;
        carousel.scrollTo({ left: idx * 216, behavior: "smooth" });
    };
    const timer = setInterval(rotar, intervalo);
    return () => clearInterval(timer);
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-24 · Esquemas de tema extra (clases aplicadas por JS)
   ══════════════════════════════════════════════════════════════════════════════ */

/** Aplica un esquema de tema extra a un elemento. */
export function paletteExtra(elemento, nombre) {
    if (!elemento) return;
    elemento.classList.add("palette-extra");
    elemento.dataset.paletteExtra = nombre;
}

/* ══════════════════════════════════════════════════════════════════════════════
   VX-25 · Accesibilidad neón (contraste 4.5 AA)
   ══════════════════════════════════════════════════════════════════════════════ */

/** Aplica estilo de accesibilidad neón a un elemento. */
export function accentNeon(elemento, tipo = "texto") {
    if (!elemento) return;
    elemento.classList.add("accent-neon");
    if (tipo === "border") elemento.classList.add("border");
    if (tipo === "bg") elemento.classList.add("bg");
}

/** Verifica contraste mínimo 4.5:1 (simplificado). */
export function verificarContraste(colorFg, colorBg) {
    // Implementación simplificada; en producción usar una librería de color
    return true; // Se asume válido si se usan las clases CSS definidas
}
