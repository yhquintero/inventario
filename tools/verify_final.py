#!/usr/bin/env python3
"""Verificación final de integridad de todos los archivos modificados."""
from pathlib import Path

print("=" * 60)
print("VERIFICACIÓN FINAL DE INTEGRIDAD")
print("=" * 60)

# 1. HTML con manifest
for f in ["web/access-diagnostics.html", "web/fin-pago.html", "web/recovery.html", "web/labels.html"]:
    t = Path(f).read_text(encoding="utf-8")
    has_manifest = "manifest.webmanifest" in t
    print("  [OK]" if has_manifest else "  [X]", f, "- manifest:", has_manifest)

# 2. JS con esc() en innerHTML
for f in ["web/js/app.js", "web/js/financiero.js"]:
    t = Path(f).read_text(encoding="utf-8")
    inner_count = t.count(".innerHTML =")
    esc_count = t.count(".innerHTML = esc(")
    print("  [OK]" if esc_count > 0 else "  [X]", f, "- innerHTML:", inner_count, "con esc():", esc_count)

# 3. CSS balanceado
css = Path("web/css/app.css").read_text(encoding="utf-8")
bal = css.count("{") == css.count("}")
print("  [OK]" if bal else "  [X]", "web/css/app.css - llaves balanceadas:", bal)

# 4. Clases VX presentes
clases = [".card.premium", ".btn.ripple", ".btn.scale", ".kpi.breathe", ".kpi.pulse-change",
          ".empty-premium", ".toast-undo", ".date-range-picker", ".range-chip",
          ".density-compact", ".density-comfortable", ".density-spacious"]
for c in clases:
    pres = c in css
    print("  [OK]" if pres else "  [X]", "CSS clase:", c)

# 5. Archivos creados
archivos_creados = [
    "web/js/labels.js",
    "web/css/labels.css",
    "web/labels.html",
    "tools/test_acceso_local_recursos.py",
    "tools/scan_proyecto_mejoras.py",
    "tools/verify_css_vx.py",
    "docs/INFORME_MEJORAS_APLICADAS_TOP1_2026-12.md",
    "docs/MEJORAS_CONTINUAS_EXPANDIDAS.md",
    "docs/MEJORAS_CONTINUAS_TOP1_EXPANDIDO.md",
]
for a in archivos_creados:
    existe = Path(a).is_file()
    print("  [OK]" if existe else "  [X]", "Archivo creado:", a)

# 6. Archivos modificados
archivos_modificados = [
    "web/css/app.css",
    "web/js/app.js",
    "web/js/financiero.js",
    "web/sw.js",
    "web/access-diagnostics.html",
    "web/fin-pago.html",
    "web/recovery.html",
    "server/novagest_server.py",
]
for a in archivos_modificados:
    existe = Path(a).is_file()
    print("  [OK]" if existe else "  [X]", "Archivo modificado:", a)

print("\n" + "=" * 60)
print("VERIFICACIÓN COMPLETADA")
print("=" * 60)
