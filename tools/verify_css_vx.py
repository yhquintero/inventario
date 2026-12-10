#!/usr/bin/env python3
"""Verifica que las nuevas clases CSS VX-01 a VX-10 estén presentes en app.css."""

from pathlib import Path

CSS = Path("web/css/app.css").read_text(encoding="utf-8")

abiertas = CSS.count("{")
cerradas = CSS.count("}")
print("Llaves abiertas:", abiertas, "| cerradas:", cerradas, "| Balance:", abiertas == cerradas)

clases_vx = [
    (".card.premium", "VX-01 Modo mostrador premium glassmorphism"),
    (".btn.ripple", "VX-02 Botones con efecto ripple"),
    (".btn.scale", "VX-02 Botones con escala al pulsar"),
    (".kpi.breathe", "VX-03 KPI con respiración animada"),
    (".kpi.pulse-change", "VX-03 KPI con cambio de color"),
    (".empty-premium", "VX-06 Estados vacíos diseñados"),
    (".toast-undo", "VX-08 Confirmación con deshacer"),
    (".date-range-picker", "VX-09 Selector de fecha profesional"),
    (".range-chip", "VX-09 Fichas de rango rápido"),
    (".density-compact", "VX-10 Modo compacto"),
    (".density-comfortable", "VX-10 Modo cómodo"),
    (".density-spacious", "VX-10 Modo espacioso"),
]

todos_ok = True
for selector, desc in clases_vx:
    ok = selector in CSS
    if not ok:
        todos_ok = False
    print("  [OK]" if ok else "  [X]", selector, "-", desc)

print("\nTodas las clases VX-01 a VX-10:", "PRESENTES" if todos_ok else "FALTAN")
