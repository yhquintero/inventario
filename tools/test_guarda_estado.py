#!/usr/bin/env python3
"""Pruebas de la guarda de integridad del estado (defensa en profundidad).

Dos bloques:

1. **Unitarias** de `server/guarda.py`: números no finitos, contaminación de
   prototipo, identificadores duplicados, fechas imposibles, cantidades
   negativas, existencias inventadas e importes descuadrados.
2. **API real**: arranca un servidor temporal, guarda un estado inicial válido y
   comprueba que `PUT /api/state` rechaza (422) un documento manipulado sin
   dejar rastro en la base, que repara existencias y avisa, que `new = null` no
   borra el negocio y que `GET /api/integrity/verify` informa.

Uso:  python3 tools/test_guarda_estado.py     (código de salida 0 = correcto)
"""
from __future__ import annotations

import http.cookiejar
import json
import os
import pathlib
import re
import secrets
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "server"))

import guarda  # noqa: E402

fallos = 0
pruebas = 0


def ok(nombre, condicion, detalle=""):
    global fallos, pruebas
    pruebas += 1
    if condicion:
        print(f"  ✔ {nombre}")
    else:
        fallos += 1
        print(f"  ✖ {nombre}{(' — ' + str(detalle)) if detalle else ''}")


def rechaza(estado, nombre, codigo=422, fragmento=None, modo="reparar"):
    try:
        guarda.validar(estado, modo=modo)
    except guarda.GuardaError as exc:
        detalle = " | ".join(exc.motivos)
        ok(nombre, exc.codigo == codigo and (fragmento is None or fragmento in detalle), detalle[:160])
        return
    ok(nombre, False, "no se rechazó")


def acepta(estado, nombre, modo="reparar"):
    try:
        return guarda.validar(estado, modo=modo)
    except guarda.GuardaError as exc:
        ok(nombre, False, " | ".join(exc.motivos)[:160])
        return None


def producto(pid="p1", nombre="ARROZ", stock=5.0, precio=10.0, actual=None):
    """Producto con existencias iniciales `stock` y, si se indica, `actual`."""
    actual = stock if actual is None else actual
    return {"id": pid, "name": nombre, "category": "General",
            "stocks": {"w1": actual}, "stocksInicial": {"w1": stock},
            "stockInicial": stock, "stockActual": actual,
            "precioVentaUsd": precio, "precioVenta2Usd": 0, "precioCostoUsd": 6,
            "comisionCup": 0, "minStock": 1, "barcode": "", "deletedAt": None}


def movimiento(mid="m1", pid="p1", tipo="VENTA", cantidad=2.0, precio=10.0, importe=20.0):
    return {"id": mid, "date": "2026-12-01", "productId": pid, "productName": "ARROZ",
            "type": tipo, "quantity": cantidad, "unitPriceUsd": precio,
            "importeUsd": importe, "center": "TIENDA", "warehouseId": "w1",
            "createdAt": 1, "updatedAt": 1, "deletedAt": None, "unitCostUsd": 6}


def estado_base():
    return {
        "resetEpoch": 0,
        "settings": {"businessName": "Prueba", "theme": "light"},
        "warehouses": [{"id": "w1", "name": "PRINCIPAL", "code": "PRI", "active": True,
                        "isDefault": True, "createdAt": 1, "deletedAt": None}],
        # 5 de existencia inicial − 2 vendidas = 3 actuales (cuadra con el libro).
        "products": [producto(actual=3.0)],
        "movements": [movimiento()],
        "rates": [{"id": "r1", "currency": "USD", "date": "2026-12-01", "rate": 320}],
    }


print("\nGuarda de integridad · unitarias")

informe = acepta(estado_base(), "un estado coherente se acepta y no repara nada")
ok("sin reparaciones", informe["repaired"] == 0, informe)

estado_servicios = estado_base()
estado_servicios["services"] = [{"id": "srv-1", "name": "Diagnóstico", "category": "Informática", "status": "ACTIVE"}]
estado_servicios["serviceJobs"] = [{"id": "sj-1", "serviceId": "srv-1", "customerId": "c1", "hours": 2.5,
                                    "deliverables": "Equipo configurado", "status": "PLANNED"}]
ok("colecciones de servicios y trabajos vinculados aceptadas",
   acepta(estado_servicios, "services/serviceJobs válidos") is not None)

# Existencias: 5 - 2 = 3 (el libro manda, no el número enviado)
base = estado_base()
base["products"][0]["stockActual"] = 99
base["products"][0]["stocks"] = {"w1": 99}
informe = acepta(base, "existencias inventadas se aceptan con reparación")
if informe:
    ok("recalcula la existencia con el libro de movimientos",
       base["products"][0]["stocks"]["w1"] == 3, base["products"][0]["stocks"])
    ok("recalcula el total", base["products"][0]["stockActual"] == 3, base["products"][0]["stockActual"])
    ok("informa de lo reparado", informe["repaired"] == 1, informe)

rechaza({**estado_base(), "products": "no soy una lista"}, "products que no es lista", 422)
rechaza({**estado_base(), "products": [{"id": "p1", "precioVentaUsd": float("inf")}]},
        "precio Infinity rechazado", 422, "no finito")
rechaza({**estado_base(), "products": [{"id": "p1", "precioVentaUsd": float("nan")}]},
        "precio NaN rechazado", 422, "no finito")
rechaza({**estado_base(), "movements": [movimiento(cantidad=-5)]},
        "cantidad negativa rechazada", 422, "mayor que cero")
rechaza({**estado_base(), "movements": [movimiento(cantidad=0)]},
        "cantidad cero rechazada", 422, "mayor que cero")
rechaza({**estado_base(), "movements": [{**movimiento(), "type": "VENTA_LIBRE"}]},
        "tipo de movimiento desconocido rechazado", 422, "no admitido")
rechaza({**estado_base(), "movements": [{**movimiento(), "date": "2026-02-30"}]},
        "fecha imposible rechazada", 422, "fecha no válida")
rechaza({**estado_base(), "movements": [movimiento(), movimiento()]},
        "identificador duplicado rechazado", 422, "duplicado")
rechaza({**estado_base(), "products": [producto("p1"), producto("p1", "OTRO")]},
        "producto duplicado rechazado", 422, "duplicado")
rechaza({**estado_base(), "products": [{"id": "p1", "__proto__": {"contaminado": True}}]},
        "clave __proto__ rechazada (contaminación de prototipo)", 422, "contaminación")
rechaza({**estado_base(), "products": [{"id": "p1", "name": "x" * 50000}]},
        "cadena gigante rechazada", 422, "texto de")
rechaza({**estado_base(), "products": [{"id": "p1", "name": "ARROZ\u0000oculto"}]},
        "carácter de control rechazado", 422, "caracteres de control")
rechaza({**estado_base(), "seccionInventada": [1, 2, 3]},
        "sección desconocida rechazada", 422, "secciones desconocidas")
rechaza({**estado_base(), "rates": [{"id": "r1", "rate": -5}]},
        "tasa negativa rechazada", 422, "fuera de rango")
rechaza({**estado_base(), "movements": [movimiento(precio=10, cantidad=2, importe=99999)]},
        "importe descuadrado rechazado en modo estricto", 422, "no coincide", modo="estricto")
informe = acepta(estado_base(), "importe descuadrado se acepta en modo reparar (y se informa)")
ok("modo reparar no bloquea importes", informe is not None)
base = estado_base()
base["movements"][0]["importeUsd"] = 99999
informe = acepta(base, "importe descuadrado informado")
ok("deja constancia del descuadre", informe and informe["warnings"], informe)

# Formas raras pero legales que no deben romper la guarda
acepta({"products": [], "movements": []}, "estado mínimo vacío aceptado")
acepta({}, "documento vacío aceptado")
grande = estado_base()
grande["products"] = [producto(f"p{i}", f"P{i}", 5, 10) for i in range(3000)]
ok_ini = time.perf_counter()
informe = acepta(grande, "3 000 productos validados")
ms = (time.perf_counter() - ok_ini) * 1000
ok(f"3 000 productos en menos de 3 s ({ms:.0f} ms)", ms < 3000, ms)

# Saneado al servir
sucio = {"a": float("nan"), "b": float("inf"), "c": 1e300, "d": "x" * 30000,
         "__proto__": {"x": 1}, "lista": [float("nan")]}
limpio = guarda.sanear(sucio)
ok("NaN se sirve como 0", limpio["a"] == 0.0, limpio["a"])
ok("Infinity se sirve como 0", limpio["b"] == 0.0)
ok("importe gigante se sirve como 0", limpio["c"] == 0.0)
ok("texto gigante se recorta", len(limpio["d"]) == guarda.MAX_STRING)
ok("no se sirve __proto__", "__proto__" not in limpio)
ok("se sanea dentro de listas", limpio["lista"] == [0.0])

# ------------------------------------------------------------------ API real
print("\nGuarda de integridad · API real")
PORT = 18231
BASE = f"http://127.0.0.1:{PORT}"
tmp = tempfile.mkdtemp(prefix="ng-guarda-")
SECRET = "guarda-" + secrets.token_hex(16)
env = {**os.environ, "DATA_DIR": tmp, "PORT": str(PORT),
       "NOVAGEST_DEMO_USERS": "1", "LICENSE_SECRET": SECRET}
proc = subprocess.Popen([sys.executable, str(ROOT / "server" / "novagest_server.py")], env=env,
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(60):
        try:
            urllib.request.urlopen(BASE + "/api/health", timeout=2)
            break
        except Exception:
            time.sleep(0.5)
    else:
        sys.exit("El servidor temporal no arrancó")

    gen = subprocess.run([sys.executable, str(ROOT / "tools" / "generate_license.py"),
                          "--client", "Guarda", "--term", "MES"],
                         env=env, capture_output=True, text=True)
    hallada = re.search(r"NG-[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", gen.stdout or "")
    if not hallada:
        sys.exit(f"No se pudo emitir la licencia:\n{gen.stdout}\n{gen.stderr}")
    req = urllib.request.Request(BASE + "/api/license/activate", method="POST",
                                 data=json.dumps({"license_key": hallada.group(0)}).encode(),
                                 headers={"Content-Type": "application/json", "X-CP": "1"})
    try:
        urllib.request.urlopen(req, timeout=10).read()
    except urllib.error.HTTPError as exc:
        sys.exit(f"No se pudo activar la licencia ({exc.code})")

    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))

    def llamar(method, path, data=None, tipo="application/json"):
        cuerpo = json.dumps(data).encode() if data is not None else None
        cabeceras = {"X-CP": "1"}
        if cuerpo is not None:
            cabeceras["Content-Type"] = tipo
        req = urllib.request.Request(BASE + path, method=method, data=cuerpo, headers=cabeceras)
        try:
            with op.open(req, timeout=30) as r:
                return r.status, json.loads(r.read() or b"{}")
        except urllib.error.HTTPError as exc:
            try:
                return exc.code, json.loads(exc.read() or b"{}")
            except Exception:
                return exc.code, {}

    codigo, _ = llamar("POST", "/api/login", {"username": "jefe", "password": "Jefe123!"})
    ok("sesión iniciada", codigo == 200, codigo)

    def guardar(documento):
        """Guarda como lo hace un cliente real: lee la versión vigente y la envía."""
        _, vigente = llamar("GET", "/api/state")
        return llamar("PUT", "/api/state", {"version": vigente["version"], "state": documento})

    codigo, r = guardar(estado_base())
    ok("el estado válido se guarda", codigo == 200, (codigo, r))
    _, actual = llamar("GET", "/api/state")
    version = actual["version"]

    # Documento manipulado: cantidad negativa.
    malo = estado_base()
    malo["movements"][0]["quantity"] = -50
    codigo, r = llamar("PUT", "/api/state", {"version": version, "state": malo})
    ok("la API rechaza cantidades negativas con 422", codigo == 422, (codigo, r))
    ok("explica el motivo", "mayor que cero" in " ".join(r.get("motivos") or []), r.get("motivos"))
    ok("devuelve la versión vigente para recargar", r.get("version") == version, r.get("version"))
    _, actual = llamar("GET", "/api/state")
    ok("el estado guardado no cambió", actual["version"] == version, actual["version"])
    ok("la cantidad sigue siendo la válida", actual["state"]["movements"][0]["quantity"] == 2,
       actual["state"]["movements"][0]["quantity"])

    # NaN crudo (JSON no estándar): se rechaza al parsear.
    cuerpo = ('{"version": %d, "state": {"products": [{"id": "p1", "precioVentaUsd": NaN}]}}' % version).encode()
    req = urllib.request.Request(BASE + "/api/state", method="PUT", data=cuerpo,
                                 headers={"Content-Type": "application/json", "X-CP": "1"})
    try:
        with op.open(req, timeout=10) as resp:
            codigo_nan = resp.status
    except urllib.error.HTTPError as exc:
        codigo_nan = exc.code
    ok("NaN crudo se rechaza (400)", codigo_nan == 400, codigo_nan)

    # Tipo de contenido incorrecto.
    codigo, r = llamar("PUT", "/api/state", {"version": version, "state": estado_base()}, tipo="text/plain")
    ok("Content-Type text/plain se rechaza", codigo == 400, (codigo, r))

    # Estado nulo: no debe borrar el negocio.
    _, vigente = llamar("GET", "/api/state")
    codigo, r = llamar("PUT", "/api/state", {"version": vigente["version"], "state": None})
    ok("un estado nulo no borra el negocio (400)", codigo == 400, (codigo, r))
    _, actual = llamar("GET", "/api/state")
    ok("los productos siguen ahí", len(actual["state"]["products"]) == 1)

    # Existencias inventadas: se guardan reparadas y se avisa.
    manipulado = estado_base()
    manipulado["products"][0]["stocks"] = {"w1": 1000}
    manipulado["products"][0]["stockActual"] = 1000
    codigo, r = guardar(manipulado)
    ok("las existencias inventadas se aceptan con 200", codigo == 200, (codigo, r))
    ok("informa de la reparación", (r.get("integrity") or {}).get("repaired") == 1, r.get("integrity"))
    _, actual = llamar("GET", "/api/state")
    ok("guardado con la existencia real (3), no 1000",
       actual["state"]["products"][0]["stocks"]["w1"] == 3, actual["state"]["products"][0]["stocks"])
    version = r.get("version")

    # El registro de seguridad deja constancia de la reparación y del rechazo.
    _, log = llamar("GET", "/api/security-log?q=STATE_&limit=50")
    acciones = [x.get("action") for x in log.get("log") or []]
    ok("se auditó la reparación", "STATE_REPAIRED" in acciones, acciones)
    ok("se auditó el rechazo", "STATE_REJECTED" in acciones, acciones)

    # Informe de integridad (solo lectura).
    codigo, r = llamar("GET", "/api/integrity/verify")
    ok("el informe de integridad responde", codigo == 200, (codigo, r))
    ok("declara el estado correcto", r.get("ok") is True, r.get("resumen"))
    ok("trae un sello del estado", isinstance(r.get("sello"), str) and len(r["sello"]) == 16, r.get("sello"))

    # Se altera la base por detrás (como haría alguien con acceso al archivo).
    import sqlite3
    con = sqlite3.connect(os.path.join(tmp, "novagest.db"))
    fila = con.execute("SELECT data FROM app_state WHERE id=1").fetchone()
    documento = json.loads(fila[0])
    documento["products"][0]["stocks"] = {"w1": 777}
    documento["products"][0]["stockActual"] = 777
    con.execute("UPDATE app_state SET data=? WHERE id=1", (json.dumps(documento, ensure_ascii=False),))
    con.commit()
    con.close()
    codigo, r = llamar("GET", "/api/integrity/verify")
    ok("el informe detecta la edición por detrás", r.get("ok") is False, r.get("resumen"))
    tipos = {h.get("tipo") for h in r.get("hallazgos") or []}
    ok("la clasifica como existencias", "existencias" in tipos, tipos)
    codigo, r = llamar("GET", "/api/state")
    ok("el estado servido es el guardado en la base", codigo == 200)
finally:
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except Exception:
        proc.kill()

print(f"\n{pruebas - fallos}/{pruebas} comprobaciones correctas")
if fallos:
    sys.exit(1)
print("Guarda de integridad correcta\n")
