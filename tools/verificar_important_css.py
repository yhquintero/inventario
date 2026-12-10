#!/usr/bin/env python3
"""
Identifica y reporta el uso de !important en archivos CSS de NovaGest.
Ayuda a reducir la especificidad excesiva para facilitar el mantenimiento.

Uso:
    python3 tools/verificar_important_css.py
"""

from pathlib import Path
import re

CSS_DIR = Path("web/css")

def analizar_css(ruta: Path) -> list[dict]:
    """Analiza un archivo CSS y devuelve una lista de hallazgos de !important."""
    texto = ruta.read_text(encoding="utf-8", errors="replace")
    lineas = texto.splitlines()
    hallazgos = []
    for i, linea in enumerate(lineas, 1):
        if "!important" in linea:
            # Extraer el selector aproximado (línea anterior o misma línea)
            selector = ""
            if i > 1:
                selector = lineas[i - 2].strip()[:80]
            hallazgos.append({
                "archivo": ruta.name,
                "linea": i,
                "contenido": linea.strip()[:120],
                "selector_aprox": selector,
            })
    return hallazgos


def main() -> int:
    print("NovaGest - Análisis de !important en CSS")
    print("=" * 70)

    total = 0
    for css_file in sorted(CSS_DIR.glob("*.css")):
        hallazgos = analizar_css(css_file)
        if hallazgos:
            total += len(hallazgos)
            print(f"\n[ARCHIVO] {css_file.name}: {len(hallazgos)} !important")
            for h in hallazgos[:10]:  # Mostrar solo los primeros 10
                print(f"   linea {h['linea']}: {h['contenido']}")
                if h['selector_aprox']:
                    print(f"      selector aprox: {h['selector_aprox']}")
            if len(hallazgos) > 10:
                print(f"   ... y {len(hallazgos) - 10} mas")
        else:
            print(f"\n[ARCHIVO] {css_file.name}: 0 !important OK")

    print("\n" + "=" * 70)
    print(f"Total de !important: {total}")
    if total > 0:
        print("\nAcciones sugeridas:")
        print("  1. Revisar !important en app.css (la mayoría están ahí)")
        print("  2. Aumentar especificidad del selector en lugar de usar !important")
        print("  3. Usar variables CSS (--token) para valores que se repiten")
        print("  4. Crear clases utilitarias en lugar de estilos en línea")
        return 1
    print("OK: No hay uso de !important en ningún archivo CSS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
