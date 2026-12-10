#!/usr/bin/env python3
"""
Escáner completo del proyecto NovaGest.
Identifica oportunidades de mejora continua: archivos sin pruebas,
JS grande para modularizar, CSS con estilos en línea, dependencias,
archivos HTML sin manifest, etc.

Uso:
    python3 tools/scan_proyecto_mejoras.py
"""

from __future__ import annotations

import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
WEB = RAIZ / "web"
JS = WEB / "js"
CSS = WEB / "css"
TOOLS = RAIZ / "tools"

hallazgos: list[str] = []
total_archivos = 0


def hallar(mensaje: str, archivo: str = "", sev: str = "info") -> None:
    tag = {"info": " i", "aviso": "!", "critico": "X"}[sev]
    entrada = f"  [{tag}] {mensaje}" + (f"  <- {archivo}" if archivo else "")
    hallazgos.append(entrada)
    print(entrada)


def analizar_js() -> None:
    global total_archivos
    print("\n=== ANALIZANDO JAVASCRIPT (web/js/) ===")
    if not JS.is_dir():
        hallar("directorio web/js/ no encontrado", sev="critico")
        return

    for archivo in sorted(JS.glob("*.js")):
        total_archivos += 1
        texto = archivo.read_text(encoding="utf-8", errors="replace")
        lineas = texto.count("\n") + 1

        # Archivos muy grandes -> candidato a modularizar (W-31)
        if lineas > 3000:
            hallar(f"{archivo.name} tiene {lineas} líneas (>3000): candidato a modularizar en web/js/views/", archivo.name, "aviso")
        elif lineas > 1500:
            hallar(f"{archivo.name} tiene {lineas} líneas (>1500): revisar si puede dividirse", archivo.name, "info")

        # innerHTML / insertAdjacentHTML sin escape -> riesgo XSS (P0-4)
        peligrosos = re.findall(r"(innerHTML|insertAdjacentHTML)\s*=", texto)
        if peligrosos:
            hallar(f"{archivo.name} usa {len(peligrosos)} asignación(es) directa(s) de innerHTML/insertAdjacentHTML: revisar escape XSS", archivo.name, "critico")

        # fetch / fetch sin catch -> manejo de errores
        if "fetch(" in texto and ".catch(" not in texto:
            hallar(f"{archivo.name} usa fetch() sin .catch(): agregar manejo de errores de red", archivo.name, "aviso")

        # localStorage sin try/catch -> modo privado
        if "localStorage" in texto and "try" not in texto:
            hallar(f"{archivo.name} lee/escribe localStorage sin try/catch: falla en modo privado", archivo.name, "aviso")

        # setTimeout/setInterval sin clear -> fugas
        if ("setInterval(" in texto or "setTimeout(" in texto) and "clearInterval" not in texto and "clearTimeout" not in texto:
            hallar(f"{archivo.name} usa temporizadores sin limpieza: posible fuga de memoria", archivo.name, "info")


def analizar_css() -> None:
    global total_archivos
    print("\n=== ANALIZANDO CSS (web/css/) ===")
    if not CSS.is_dir():
        hallar("directorio web/css/ no encontrado", sev="critico")
        return

    for archivo in sorted(CSS.glob("*.css")):
        total_archivos += 1
        texto = archivo.read_text(encoding="utf-8", errors="replace")

        # !important excesivo
        importants = texto.count("!important")
        if importants > 20:
            hallar(f"{archivo.name} tiene {importants} '!important': revisar especificidad", archivo.name, "aviso")

        # url() externa (CDN) -> romper acceso local
        externos = re.findall(r'url\(["\']?(https?://)', texto)
        if externos:
            hallar(f"{archivo.name} referencia {len(externos)} recurso(s) externo(s) en url(): rompe acceso local", archivo.name, "critico")


def analizar_html() -> None:
    global total_archivos
    print("\n=== ANALIZANDO HTML (web/*.html) ===")
    for html in sorted(WEB.glob("*.html")):
        total_archivos += 1
        texto = html.read_text(encoding="utf-8", errors="replace")

        # Referencias a CDN externos
        cdn = re.findall(r'(https?://(?:cdnjs|googleapis|gstatic|unpkg|cdn\.jsdelivr)\S*)', texto)
        if cdn:
            hallar(f"{html.name} carga {len(cdn)} recurso(s) desde CDN externo: romper acceso local", html.name, "critico")

        # Sin meta viewport
        if "viewport" not in texto:
            hallar(f"{html.name} sin meta viewport: mala experiencia móvil", html.name, "aviso")

        # Sin manifest
        if "manifest" not in texto:
            hallar(f"{html.name} sin enlace a manifest.webmanifest: no es PWA instalable", html.name, "aviso")


def analizar_tools() -> None:
    global total_archivos
    print("\n=== ANALIZANDO HERRAMIENTAS DE VERIFICACIÓN (tools/) ===")
    if not TOOLS.is_dir():
        hallar("directorio tools/ no encontrado", sev="critico")
        return

    js_tests = [p.name for p in TOOLS.glob("test_*.mjs")] + [p.name for p in TOOLS.glob("test_*.js")]
    py_tests = [p.name for p in TOOLS.glob("test_*.py")]
    todos_tests = js_tests + py_tests

    # Archivos JS de la app sin prueba asociada en tools/
    if JS.is_dir():
        for js in JS.glob("*.js"):
            total_archivos += 1
            nombre_base = js.stem
            tiene_test = any(nombre_base in t for t in todos_tests)
            if not tiene_test and js.name not in ("app.js",):  # app.js es el shell, se prueba indirectamente
                hallar(f"{js.name} no tiene prueba de verificación asociada en tools/", js.name, "info")


def analizar_servidor() -> None:
    global total_archivos
    print("\n=== ANALIZANDO SERVIDOR (server/) ===")
    servidor = RAIZ / "server"
    if not servidor.is_dir():
        hallar("directorio server/ no encontrado", sev="critico")
        return

    for py in sorted(servidor.glob("*.py")):
        total_archivos += 1
        texto = py.read_text(encoding="utf-8", errors="replace")

        # SQL sin parámetros (inyección)
        if "execute(" in texto and "%" in texto and "?," not in texto:
            hallar(f"{py.name} posible concatenación SQL sin parámetros: revisar inyección", py.name, "critico")

        # print en lugar de logging
        if re.search(r"^\s*print\(", texto, re.MULTILINE):
            hallar(f"{py.name} usa print(): considerar logging estructurado", py.name, "info")


def resumen() -> None:
    print("\n" + "=" * 60)
    print("RESUMEN DEL ESCÁNER")
    print("=" * 60)
    print(f"Archivos analizados: {total_archivos}")
    print(f"Hallazgos totales: {len(hallazgos)}")
    criticos = sum(1 for h in hallazgos if "[X]" in h)
    avisos = sum(1 for h in hallazgos if "[!]" in h)
    infos = sum(1 for h in hallazgos if "[ i]" in h)
    print(f"  Críticos: {criticos}  Avisos: {avisos}  Informativo: {infos}")
    print("\nAcciones sugeridas:")
    print("  1. Revisar hallazgos [X] primero (riesgo de seguridad / acceso local)")
    print("  2. Revisar hallazgos [!] (mejoras de calidad y experiencia)")
    print("  3. Crear pruebas para archivos JS sin cobertura")
    print("  4. Modularizar archivos JS >3000 líneas (W-31)")


def main() -> int:
    print("NovaGest - Escáner completo de oportunidades de mejora")
    print("=" * 60)

    analizar_js()
    analizar_css()
    analizar_html()
    analizar_tools()
    analizar_servidor()

    resumen()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
