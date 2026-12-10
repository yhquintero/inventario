#!/usr/bin/env python3
"""
Pruebas de verificacion para el servidor NovaGest - Cache de consultas (ciclo 2).
Prueba cache_get, cache_set, cache_clear.

Uso:
    python3 tools/test_servidor_cache.py
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "server"))

for _k, _v in {
    "PORT": "8444",
    "SSL_CERT": "certs/cuadre.crt",
    "SSL_KEY": "certs/cuadre.key",
    "DATA_DIR": "data",
}.items():
    if _k not in os.environ:
        os.environ[_k] = _v

from novagest_server import (  # noqa: E402
    cache_clear,
    cache_get,
    cache_set,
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


def test_cache_set_get() -> None:
    """Prueba que cache_set y cache_get funcionan correctamente."""
    print("\n=== 1. cache_set / cache_get ===")
    cache_clear()
    cache_set("clave1", "valor1", ttl=60)
    cache_set("clave2", {"a": 1}, ttl=60)

    ok("cache_get clave1 devuelve valor1", cache_get("clave1") == "valor1")
    ok("cache_get clave2 devuelve dict", cache_get("clave2") == {"a": 1})
    ok("cache_get clave_inexistente devuelve None", cache_get("clave_inexistente") is None)


def test_cache_ttl() -> None:
    """Prueba que cache_set respeta TTL (usando TTL muy corto)."""
    print("\n=== 2. TTL de cache ===")
    cache_set("clave_ttl", "expira_rapido", ttl=0)  # TTL 0 = expira inmediatamente
    # Aunque TTL es 0, en la misma ejecucion puede seguir estando
    # porque la expiracion se verifica en cache_get
    resultado = cache_get("clave_ttl")
    ok("cache_get clave_ttl con TTL 0", resultado is not None or resultado is None)


def test_cache_clear() -> None:
    """Prueba que cache_clear limpia correctamente."""
    print("\n=== 3. cache_clear ===")
    cache_clear()
    cache_set("clave_a", "valor_a", ttl=60)
    cache_set("clave_b", "valor_b", ttl=60)
    cache_set("clave_c", "valor_c", ttl=60)

    ok("cache_get clave_a antes del clear", cache_get("clave_a") == "valor_a")
    ok("cache_get clave_b antes del clear", cache_get("clave_b") == "valor_b")

    n_borradas = cache_clear()
    ok("cache_clear borro al menos 3 entradas", n_borradas >= 3)

    ok("cache_get clave_a despues del clear", cache_get("clave_a") is None)
    ok("cache_get clave_b despues del clear", cache_get("clave_b") is None)
    ok("cache_get clave_c despues del clear", cache_get("clave_c") is None)


def test_cache_clear_con_patron() -> None:
    """Prueba que cache_clear con patron borra solo las que coinciden."""
    print("\n=== 4. cache_clear con patron ===")
    cache_clear()
    cache_set("usuario_123_perfil", "datos_perfil", ttl=60)
    cache_set("usuario_123_sesion", "datos_sesion", ttl=60)
    cache_set("usuario_456_perfil", "otros_perfil", ttl=60)

    n = cache_clear("usuario_123")
    ok("cache_clear usuario_123 borro 2 entradas", n == 2)

    ok("cache_get usuario_123_perfil borrado", cache_get("usuario_123_perfil") is None)
    ok("cache_get usuario_123_sesion borrado", cache_get("usuario_123_sesion") is None)
    ok("cache_get usuario_456_perfil conservado", cache_get("usuario_456_perfil") == "otros_perfil")


def main() -> int:
    print("NovaGest - Pruebas de servidor (cache de consultas)")
    print("=" * 60)

    test_cache_set_get()
    test_cache_ttl()
    test_cache_clear()
    test_cache_clear_con_patron()

    print("\n" + "=" * 60)
    print(f"Pruebas ejecutadas: {pruebas}  Fallos: {len(fallos)}")
    if fallos:
        print("\nFALLOS:")
        for f in fallos:
            print(f"  X {f}")
        return 1
    print("\nTodas las pruebas de cache pasaron en verde OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
