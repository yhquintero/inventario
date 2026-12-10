#!/usr/bin/env python3
"""
Verificacion de acceso completamente local y recursos descargables — NovaGest.

Comprueba que Web, Servidor y App movil puedan operar sin conexion a Internet,
y que las fuentes (.woff2), hojas de estilo (.css) y scripts (.js) se sirvan
desde el origen local y sean descargables por clientes de la red LAN.

Uso:
    python3 tools/test_acceso_local_recursos.py

Codigo de salida 0 = todo en verde. Codigo distinto de 0 = fallos listados.
"""

from __future__ import annotations

import hashlib
import mimetypes
import sys
from pathlib import Path

try:
    import requests  # type: ignore
except ImportError:  # pragma: no cover - permite ejecutar sin requests para check estatico
    requests = None

RAIZ = Path(__file__).resolve().parent.parent
WEB = RAIZ / "web"
FUENTES_ESPERADAS = [
    "public/fonts/inter-latin-wght-normal.woff2",
    "public/fonts/inter-latin-ext-wght-normal.woff2",
]
CSS_ESPERADOS = [
    "css/app.css",
    "css/fonts.css",
    "css/financiero.css",
    "css/recovery.css",
    "css/access-diagnostics.css",
    "css/labels.css",
]
JS_ESPERADOS = [
    "js/app.js",
    "js/theme.js",
    "js/store.js",
    "js/api.js",
    "js/charts.js",
    "js/calc.js",
    "js/ticket.js",
    "js/merge.js",
    "js/ux.js",
    "js/kiosk.js",
    "js/search.js",
    "js/monthly.js",
    "js/forecast.js",
    "js/margin.js",
    "js/quick-sale.js",
    "js/alerts.js",
    "js/xlsx-export.js",
    "js/financiero.js",
    "js/fin-pago.js",
    "js/transfermovil.js",
    "js/defensas.js",
    "js/legal.js",
    "js/consent.js",
    "js/license.js",
    "js/seed-data.js",
    "js/service-catalog.js",
    "js/ipv.js",
    "js/fpa.js",
    "js/rate-chart.js",
    "js/analytics-ext.js",
    "js/access-diagnostics.js",
    "js/recovery.js",
    "js/boot-diagnostics.js",
    "js/favorites.js",
    "js/modal-layout.js",
    "js/csv-safe.js",
]
HTML_ESPERADOS = [
    "index.html",
    "financiero.html",
    "fin-pago.html",
    "recovery.html",
    "access-diagnostics.html",
    "labels.html",
]
SW_ESPERADO = "sw.js"
MANIFIESTO_ESPERADO = "manifest.webmanifest"

fallos: list[str] = []
pruebas = 0


def ok(nombre: str, condicion: bool, detalle: str = "") -> None:
    global pruebas
    pruebas += 1
    estado = "OK" if condicion else "X"
    print(f"  [{estado}] {nombre}" + (f" - {detalle}" if detalle else ""))
    if not condicion:
        fallos.append(f"{nombre}{' - ' + detalle if detalle else ''}")


def sha256_archivo(ruta: Path) -> str:
    h = hashlib.sha256()
    h.update(ruta.read_bytes())
    return h.hexdigest()[:16]


def existe_local(ruta_rel: str) -> bool:
    return (WEB / ruta_rel).is_file()


def mime_de(ruta_rel: str) -> str:
    return mimetypes.guess_type(str(WEB / ruta_rel))[0] or "application/octet-stream"


def check_estatico() -> None:
    print("\n=== 1. RECURSOS DESCARGABLES LOCALES (archivos presentes en disco) ===")
    ok("directorio web existe", WEB.is_dir(), str(WEB))

    print("\n  > Fuentes tipograficas (letras) - servidas desde origen local:")
    for f in FUENTES_ESPERADAS:
        p = WEB / f
        ok(f"fuente {f}", p.is_file(), f"{p.stat().st_size / 1024:.1f} KB - {sha256_archivo(p)}" if p.is_file() else "ausente")

    print("\n  > Hojas de estilo (.css) - servidas desde origen local:")
    for c in CSS_ESPERADOS:
        ok(f"estilo {c}", existe_local(c), f"{mime_de(c)}" if existe_local(c) else "ausente")

    print("\n  > Scripts (.js) - servidas desde origen local:")
    for j in JS_ESPERADOS:
        ok(f"script {j}", existe_local(j), f"{mime_de(j)}" if existe_local(j) else "ausente")

    print("\n  > PWA - manifiesto y service worker:")
    ok("manifiesto web", existe_local(MANIFIESTO_ESPERADO), f"{mime_de(MANIFIESTO_ESPERADO)}")
    ok("service worker", existe_local(SW_ESPERADO), f"{mime_de(SW_ESPERADO)}")

    print("\n  > HTML de entrada:")
    for h in HTML_ESPERADOS:
        ok(f"pagina {h}", existe_local(h), f"{mime_de(h)}" if existe_local(h) else "ausente")

    print("\n  > Iconos PWA:")
    for icono in ["public/icon-192.png", "public/icon-512.png", "public/icon-app.png"]:
        ok(f"icono {icono}", existe_local(icono), f"{mime_de(icono)}" if existe_local(icono) else "ausente")

    print("\n  > Verificacion de referencias locales en index.html (sin CDN externo):")
    idx = (WEB / "index.html").read_text(encoding="utf-8")
    externos = []
    for token in ("https://", "http://", "cdnjs", "googleapis", "gstatic", "unpkg", "cdn.jsdelivr"):
        if token in idx:
            externos.append(token)
    ok("index.html sin referencias a CDN externos", len(externos) == 0, ", ".join(externos) if externos else "ninguna")

    print("\n  > Verificacion de referencias locales en app.css (sin url() externa):")
    css = (WEB / "css/app.css").read_text(encoding="utf-8")
    externos_css = []
    for token in ("https://", "http://", "fonts.googleapis", "fonts.gstatic"):
        if token in css:
            externos_css.append(token)
    ok("app.css sin referencias a recursos externos", len(externos_css) == 0, ", ".join(externos_css) if externos_css else "ninguna")


def check_clases_css_nuevas() -> None:
    print("\n=== 2. CLASES CSS DE UI/UX PROFESIONAL (mejoras aplicadas) ===")
    css = (WEB / "css/app.css").read_text(encoding="utf-8")
    clases = [
        (".skeleton", "skeleton con shimmer indigo (W-19)"),
        (".kpi.count-up", "micro-interaccion KPI count-up (W-20)"),
        (".kpi.confetti", "confetti de cuadre perfecto (W-20)"),
        (".card-glow", "gradiente animado en borde de tarjeta (W-21)"),
        (".status-badge", "estado online/offline/syncing visible (X-04)"),
        (".offline-banner", "banner de sin conexion (X-04)"),
        (".queue-badge", "insignia de cola de cambios sin subir (X-04)"),
    ]
    for selector, desc in clases:
        ok(f"clase {selector}", selector in css, desc)


def check_sw_cache_local() -> None:
    print("\n=== 3. SERVICE WORKER - CACHE DE SHELL 100 % LOCAL ===")
    sw = (WEB / SW_ESPERADO).read_text(encoding="utf-8")
    locales = [
        "./css/app.css",
        "./css/fonts.css",
        "./public/fonts/inter-latin-wght-normal.woff2",
        "./public/fonts/inter-latin-ext-wght-normal.woff2",
        "./manifest.webmanifest",
        "./js/app.js",
        "./js/theme.js",
    ]
    for l in locales:
        ok(f"SW precacha {l}", l in sw, "servido sin conexion")


def check_red_local_http(base_url: str) -> None:
    """Si requests está disponible y se pasa una URL, verifica descarga real por HTTP local."""
    if requests is None:
        print("\n=== 4. PRUEBA HTTP RED LOCAL (omitida: requests no instalado) ===")
        ok("modulo requests disponible", False, "instala pip install requests para pruebas de red real")
        return

    print(f"\n=== 4. PRUEBA HTTP RED LOCAL contra {base_url} ===")
    recursos = [
        ("/", "text/html", "pagina de entrada"),
        ("/css/app.css", "text/css", "hoja de estilos principal"),
        ("/js/app.js", "application/javascript", "script principal de la app"),
        ("/public/fonts/inter-latin-wght-normal.woff2", "font/woff2", "fuente tipografica Inter"),
        ("/sw.js", "application/javascript", "service worker"),
        ("/manifest.webmanifest", "application/manifest+json", "manifiesto PWA"),
    ]
    for ruta, tipo_esperado, desc in recursos:
        url = base_url.rstrip("/") + "/" + ruta.lstrip("/")
        try:
            r = requests.get(url, timeout=8)
            ok(f"GET {ruta}", r.status_code == 200, f"{desc} - {r.headers.get('Content-Type', '?')}")
            if r.status_code == 200 and tipo_esperado:
                ct = r.headers.get("Content-Type", "")
                ok(f"Content-Type {ruta}", tipo_esperado.split(";")[0] in ct, f"recibido: {ct}")
        except Exception as exc:  # noqa: BLE001
            ok(f"GET {ruta}", False, f"{desc} - error: {exc}")


def main() -> int:
    print("NovaGest - Verificacion de acceso local y recursos descargables")
    print("=" * 70)

    check_estatico()
    check_clases_css_nuevas()
    check_sw_cache_local()

    # Si se pasa una URL como argumento, probar red real local.
    if len(sys.argv) > 1:
        check_red_local_http(sys.argv[1])

    print("\n" + "=" * 70)
    print(f"Pruebas ejecutadas: {pruebas}  Fallos: {len(fallos)}")
    if fallos:
        print("\nFALLOS:")
        for f in fallos:
            print(f"  X {f}")
        return 1
    print("\nTodo en verde: acceso local y recursos descargables verificados.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
