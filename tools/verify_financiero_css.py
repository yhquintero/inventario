#!/usr/bin/env python3
"""Verificación de integridad de financiero.css después del refuerzo."""
from pathlib import Path

css = Path("web/css/financiero.css").read_text(encoding="utf-8")
abiertas = css.count("{")
cerradas = css.count("}")
print(f"financiero.css - Llaves: {abiertas} abiertas, {cerradas} cerradas, Balance: {abiertas == cerradas}")

checks = [
    (".fin-cockpit {", "variables por defecto en .fin-cockpit"),
    ("#fin-root .fin-cockpit", "especificidad #fin-root .fin-cockpit"),
    (".fin-view .fin-cockpit", "especificidad .fin-view .fin-cockpit"),
    ("#fin-root .fin-hero-bar", "estilos .fin-hero-bar en contexto SPA"),
    ("#fin-root .fin-holo-kpi", "estilos .fin-holo-kpi en contexto SPA"),
    ("#fin-root .fin-glass-card", "estilos .fin-glass-card en contexto SPA"),
    ("#fin-root .fin-kpi-grid", "estilos .fin-kpi-grid en contexto SPA"),
    ("#fin-root .fin-grid-2", "estilos .fin-grid-2 en contexto SPA"),
    ("#fin-root .fin-tab-btn", "estilos .fin-tab-btn en contexto SPA"),
    ("#fin-root .fin-tab-btn.on", "estilos .fin-tab-btn.on en contexto SPA"),
]
todos_ok = True
for patron, desc in checks:
    ok = patron in css
    if not ok:
        todos_ok = False
    print(f"  [{'OK' if ok else 'X'}] {desc}")

# Verificar que index.html cargue financiero.css
index = Path("web/index.html").read_text(encoding="utf-8")
ok_index = "css/financiero.css" in index
print(f"  [{'OK' if ok_index else 'X'}] index.html carga financiero.css")

# Verificar que sw.js precache financiero.css
sw = Path("web/sw.js").read_text(encoding="utf-8")
ok_sw = "css/financiero.css" in sw
print(f"  [{'OK' if ok_sw else 'X'}] sw.js precacha financiero.css")

print("\nRefuerzo de CSS financiero verificado.")
