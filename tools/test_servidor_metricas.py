#!/usr/bin/env python3
"""
Pruebas de verificación para el servidor NovaGest - Métricas y modo degradado (ciclo 2).
Prueba /api/metrics y /api/modo-degradado.

Uso:
    python3 tools/test_servidor_metricas.py
"""

from __future__ import annotations

import json
import os
import sys
import threading
import time
from pathlib import Path

# Asegurar que el servidor puede importarse
RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "server"))

os.environ.setdefault("PORT", "8444")
os.environ.setdefault("SSL_CERT", "certs/cuadre.crt")
os.environ.setdefault("SSL_KEY", "certs/cuadre.key")
os.environ.setdefault("DATA_DIR", "data")

from novagest_server import (  # noqa: E402
    obtener_metricas_latencia,
    resetear_metricas_latencia,
    MODO_DEGRADADO,
    _medir_latencia,
    _percentil,
)

fallos: list[str] = []
pruebas = 0


def ok(nombre: str, condicion: bool, detalle: str = "") -> None:
    global pruebas
    pruebas += 1
    estado = "OK" if condicion else "X"
    print(f"  [{estado}] {nombre}" + (f" - {detalle}" if detalle else ""))
    if not condicion:
        fallos.append(f"{nombre}{' - ' + detalle if detalle else ''}")


def test_medir_latencia() -> None:
    """Prueba que _medir_latencia registra correctamente."""
    print("\n=== 1. Medicion de latencia ===")
    resetear_metricas_latencia()
    _medir_latencia("/api/test", "GET", 200, 15.5)
    _medir_latencia("/api/test", "GET", 200, 25.3)
    _medir_latencia("/api/test", "POST", 500, 10.0)
    metricas = obtener_metricas_latencia()
    ok("GET /api/test tiene muestras", "GET /api/test" in metricas)
    if "GET /api/test" in metricas:
        m = metricas["GET /api/test"]
        ok("GET /api/test tiene 2 muestras", m["muestras"] == 2)
        ok("GET /api/test tiene p50", "p50" in m["latenciaMs"])
        ok("GET /api/test tiene p95", "p95" in m["latenciaMs"])
        ok("GET /api/test tiene p99", "p99" in m["latenciaMs"])
    ok("POST /api/test tiene 1 muestra", "POST /api/test" in metricas)
    if "POST /api/test" in metricas:
        m = metricas["POST /api/test"]
        ok("POST /api/test tiene 1 muestra", m["muestras"] == 1)
        ok("POST /api/test tiene tasa5xx 100%", m["respuestas"]["tasa5xxPct"] == 100.0)


def test_obtener_metricas_latencia() -> None:
    """Prueba que obtener_metricas_latencia devuelve estructura válida."""
    print("\n=== 2. Estructura de metricas ===")
    resetear_metricas_latencia()
    _medir_latencia("/api/health", "GET", 200, 5.0)
    metricas = obtener_metricas_latencia()
    ok("obtener_metricas_latencia devuelve dict", isinstance(metricas, dict))
    ok("GET /api/health está en métricas", "GET /api/health" in metricas)
    if "GET /api/health" in metricas:
        m = metricas["GET /api/health"]
        ok("tiene latenciaMs", "latenciaMs" in m)
        ok("tiene respuestas", "respuestas" in m)
        if "latenciaMs" in m:
            lm = m["latenciaMs"]
            ok("tiene p50", "p50" in lm)
            ok("tiene p95", "p95" in lm)
            ok("tiene p99", "p99" in lm)
            ok("tiene promedio", "promedio" in lm)


def test_modo_degradado_variables() -> None:
    """Prueba que las variables de modo degradado existen y se pueden modificar."""
    print("\n=== 3. Modo degradado - variables ===")
    import novagest_server as ns
    ok("MODO_DEGRADADO existe", hasattr(ns, "MODO_DEGRADADO"))
    ok("MODO_DEGRADADO_HASTA existe", hasattr(ns, "MODO_DEGRADADO_HASTA"))
    # Probar cambio de estado
    ns.MODO_DEGRADADO = True
    ok("MODO_DEGRADADO se puede activar", ns.MODO_DEGRADADO is True)
    ns.MODO_DEGRADADO = False
    ok("MODO_DEGRADADO se puede desactivar", ns.MODO_DEGRADADO is False)


def test_percentil() -> None:
    """Prueba la función _percentil."""
    print("\n=== 4. Calculo de percentil ===")
    ok("percentil 50 de [1,2,3,4,5] es 3", _percentil([1, 2, 3, 4, 5], 50) == 3.0)
    ok("percentil 100 de [1,2,3] es 3", _percentil([1, 2, 3], 100) == 3.0)
    ok("percentil de lista vacia es 0", _percentil([], 50) == 0.0)
    ok("percentil de un elemento es ese elemento", _percentil([42], 50) == 42.0)


def test_resetear_metricas() -> None:
    """Prueba que resetear_metricas_latencia limpia todo."""
    print("\n=== 5. Reinicio de metricas ===")
    resetear_metricas_latencia()
    _medir_latencia("GET /api/test", "GET", 200, 10.0)
    metricas_antes = obtener_metricas_latencia()
    ok("hay metricas antes del reset", len(metricas_antes) > 0)
    resetear_metricas_latencia()
    metricas_despues = obtener_metricas_latencia()
    ok("no hay metricas despues del reset", len(metricas_despues) == 0)


def main() -> int:
    print("NovaGest - Pruebas de servidor (metricas y modo degradado)")
    print("=" * 60)

    test_medir_latencia()
    test_obtener_metricas_latencia()
    test_modo_degradado_variables()
    test_percentil()
    test_resetear_metricas()

    print("\n" + "=" * 60)
    print(f"Pruebas ejecutadas: {pruebas}  Fallos: {len(fallos)}")
    if fallos:
        print("\nFALLOS:")
        for f in fallos:
            print(f"  X {f}")
        return 1
    print("\nTodas las pruebas de servidor pasaron en verde OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
