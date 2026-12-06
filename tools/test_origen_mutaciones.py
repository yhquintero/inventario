#!/usr/bin/env python3
"""Pruebas de la cabecera Origin en mutaciones (segunda barrera CSRF).

Comprueba contra un servidor temporal que:

  · una mutación desde otro origen se rechaza con 403 (BAD_ORIGIN);
  · `Sec-Fetch-Site: cross-site` se rechaza igual;
  · el mismo origen (Origin con el Host real) se acepta;
  · un cliente sin Origin ni Referer (App Android con Bearer, scripts) se acepta;
  · una lectura (GET) desde otro origen no se bloquea por esta capa;
  · `NOVAGEST_EXTRA_ORIGINS` permite un origen declarado explícitamente.

Uso:  python3 tools/test_origen_mutaciones.py   (código de salida 0 = correcto)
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
PORT = 18233
BASE = f"http://127.0.0.1:{PORT}"
OTRO = "https://sitio-malicioso.example"
tmp = tempfile.mkdtemp(prefix="ng-origen-")
SECRET = "origen-" + secrets.token_hex(16)
env = {**os.environ, "DATA_DIR": tmp, "PORT": str(PORT), "NOVAGEST_DEMO_USERS": "1",
       "LICENSE_SECRET": SECRET, "NOVAGEST_EXTRA_ORIGINS": "https://app.autorizada.example"}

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
                          "--client", "Origen", "--term", "MES"],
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

    def llamar(method, path, data=None, cabeceras=None):
        cuerpo = json.dumps(data).encode() if data is not None else None
        h = {"X-CP": "1"}
        if cuerpo is not None:
            h["Content-Type"] = "application/json"
        h.update(cabeceras or {})
        req = urllib.request.Request(BASE + path, method=method, data=cuerpo, headers=h)
        try:
            with op.open(req, timeout=20) as r:
                return r.status, json.loads(r.read() or b"{}")
        except urllib.error.HTTPError as exc:
            try:
                return exc.code, json.loads(exc.read() or b"{}")
            except Exception:
                return exc.code, {}

    codigo, _ = llamar("POST", "/api/login", {"username": "jefe", "password": "Jefe123!"})
    ok("sesión iniciada (sin Origin: como la App Android)", codigo == 200, codigo)

    # Mutación desde otro origen: 403 antes de tocar nada.
    codigo, r = llamar("POST", "/api/logout-all", {}, {"Origin": OTRO})
    ok("Origin ajeno rechazado (403)", codigo == 403, (codigo, r))
    ok("código BAD_ORIGIN", r.get("code") == "BAD_ORIGIN", r)
    ok("la sesión sigue viva tras el intento bloqueado", llamar("GET", "/api/me")[0] == 200)

    codigo, r = llamar("POST", "/api/logout-all", {}, {"Sec-Fetch-Site": "cross-site"})
    ok("Sec-Fetch-Site cross-site rechazado", codigo == 403, (codigo, r))

    # Mismo origen (el Host real del servidor).
    host = f"127.0.0.1:{PORT}"
    codigo, r = llamar("POST", "/api/logout-all", {}, {"Origin": f"http://{host}"})
    ok("mismo origen aceptado", codigo == 200, (codigo, r))

    codigo, r = llamar("POST", "/api/logout-all", {}, {"Sec-Fetch-Site": "same-origin"})
    ok("Sec-Fetch-Site same-origin aceptado", codigo == 200, (codigo, r))

    # Origen extra declarado por el operador (Web embebida legítima).
    codigo, r = llamar("POST", "/api/logout-all", {}, {"Origin": "https://app.autorizada.example"})
    ok("origen extra declarado aceptado", codigo == 200, (codigo, r))

    # Referer como respaldo cuando no hay Origin ni Sec-Fetch-Site.
    codigo, r = llamar("POST", "/api/logout-all", {}, {"Referer": f"http://{host}/index.html"})
    ok("Referer del mismo sitio aceptado", codigo == 200, (codigo, r))
    codigo, r = llamar("POST", "/api/logout-all", {}, {"Referer": f"{OTRO}/index.html"})
    ok("Referer ajeno rechazado", codigo == 403, (codigo, r))

    # Las lecturas no se ven afectadas por esta capa.
    codigo, r = llamar("GET", "/api/health", None, {"Origin": OTRO})
    ok("una lectura desde otro origen no se bloquea aquí", codigo == 200, (codigo, r))
finally:
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except Exception:
        proc.kill()

print(f"\n{pruebas - fallos}/{pruebas} comprobaciones correctas")
if fallos:
    sys.exit(1)
print("Defensa de origen en mutaciones correcta\n")
