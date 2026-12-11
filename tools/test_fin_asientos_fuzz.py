#!/usr/bin/env python3
"""Pruebas de propiedades y aleatoriedad controlada del libro diario.

Comprueba de forma determinista que:
  - todo asiento válido generado (incluidas divisiones con redondeo) se guarda cuadrado;
  - los asientos inválidos se rechazan con el código correcto y nunca se persisten;
  - reversión única, borrado bloqueado y cadena de integridad intacta;
  - el balance general sigue cuadrando tras la batería de asientos.
"""
from __future__ import annotations

import importlib.util
import json
import os
import random
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="ng-fin-fuzz-")
os.environ["NOVAGEST_DEMO_USERS"] = "1"
os.environ["LICENSE_SECRET"] = "test-fin-fuzz-secret-32bytes!!"
os.environ["REQUIRE_ADMIN_TOTP"] = "0"

spec = importlib.util.spec_from_file_location("ng_fin_fuzz_srv", ROOT / "server" / "novagest_server.py")
server = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(server)
server.init_db()


class MockHandler:
    def __init__(self, payload=None, role: str = "CONTADOR", path: str = "/"):
        self.payload = payload if payload is not None else {}
        self.role = role
        self.path = path
        self.status = None
        self.result = None

    def auth(self):
        return {
            "id": 10, "user_id": 10, "role": self.role,
            "username": self.role.lower(), "display_name": self.role.title(), "totp_enabled": 1,
        }

    def body(self, **_):
        return self.payload

    def err(self, status, message):
        self.status, self.result = status, {"error": message}
        return self.result

    def send_json(self, status, result, **_):
        self.status, self.result = status, result
        return result

    def ip(self):
        return "127.0.0.1"


def call(method: str, path: str, payload=None, role: str = "CONTADOR", ident: str = "") -> tuple[int, dict]:
    base_path = path.split("?", 1)[0]
    fn = server.ROUTES.get((method, base_path))
    if fn is None and ident:
        parts = base_path.split("/")
        for idx, seg in enumerate(parts):
            if seg != ident:
                continue
            for param in (":id", ":periodo"):
                fn = server.ROUTES.get((method, "/".join(parts[:idx] + [param] + parts[idx + 1:])))
                if fn is not None:
                    break
            if fn is not None:
                break
    assert fn is not None, f"Ruta no registrada: {method} {base_path}"
    h = MockHandler(payload=payload, role=role, path=path)
    fn(h, ident)
    assert h.status is not None
    return h.status, h.result


def main() -> None:
    caja = server.q("SELECT id FROM fin_cuentas WHERE codigo='110101'", one=True)
    banco = server.q("SELECT id FROM fin_cuentas WHERE codigo='110102'", one=True)
    ingreso = server.q("SELECT id FROM fin_cuentas WHERE codigo='410101'", one=True)
    gasto = server.q("SELECT id FROM fin_cuentas WHERE codigo='520101'", one=True)
    assert all((caja, banco, ingreso, gasto))

    rnd = random.Random(20261210)
    fechas = [f"2026-10-{dia:02d}" for dia in range(5, 24)]
    creados: list[int] = []
    for i in range(80):
        total_cents = rnd.randint(1, 5_000_000)
        if i % 3 == 0:
            # Tres líneas con división en céntimos: el redondeo no puede descuadrar.
            c1 = rnd.randint(0, total_cents)
            lineas = [
                {"cuenta_id": caja["id"], "debe": c1 / 100, "haber": 0},
                {"cuenta_id": banco["id"], "debe": (total_cents - c1) / 100, "haber": 0},
                {"cuenta_id": ingreso["id"], "debe": 0, "haber": total_cents / 100},
            ]
        elif i % 3 == 1:
            lineas = [
                {"cuenta_id": gasto["id"], "debe": total_cents / 100, "haber": 0},
                {"cuenta_id": caja["id"], "debe": 0, "haber": total_cents / 100},
            ]
        else:
            lineas = [
                {"cuenta_id": banco["id"], "debe": total_cents / 100, "haber": 0},
                {"cuenta_id": ingreso["id"], "debe": 0, "haber": total_cents / 100},
            ]
        st, res = call("POST", "/api/fin/asientos", {
            "fecha": fechas[i % len(fechas)],
            "descripcion": f"Fuzz equilibrado #{i}",
            "lineas": lineas,
        })
        assert st == 201 and res.get("cuadre", {}).get("cuadra") is True, (i, st, res)
        creados.append(res["id"])

    # Propiedad: todos los asientos persistidos cuadran al céntimo.
    for row in server.q(
        "SELECT a.id, COALESCE(SUM(l.debe),0) d, COALESCE(SUM(l.haber),0) h"
        " FROM fin_asientos a JOIN fin_lineas l ON l.asiento_id=a.id GROUP BY a.id"
    ):
        assert abs(float(row["d"]) - float(row["h"])) < 0.005, dict(row)

    # Asientos inválidos: nunca se persisten y cada causa devuelve el código previsto.
    antes = server.q("SELECT COUNT(*) n FROM fin_asientos", one=True)["n"]
    invalidos = [
        (422, {"fecha": "2026-10-05", "lineas": [
            {"cuenta_id": caja["id"], "debe": 10, "haber": 0},
            {"cuenta_id": ingreso["id"], "debe": 0, "haber": 9.99},
        ]}),
        (400, {"fecha": "2026-10-05", "lineas": [
            {"cuenta_id": caja["id"], "debe": -5, "haber": 0},
            {"cuenta_id": ingreso["id"], "debe": 0, "haber": -5},
        ]}),
        (400, {"fecha": "2026-10-05", "lineas": [
            {"cuenta_id": caja["id"], "debe": True, "haber": 0},
            {"cuenta_id": ingreso["id"], "debe": 0, "haber": 1},
        ]}),
        (400, {"fecha": "2026-10-05", "lineas": [{"cuenta_id": caja["id"], "debe": 1, "haber": 0}]}),
        (400, {"fecha": "2026-10-05", "lineas": [
            {"cuenta_id": 999999, "debe": 1, "haber": 0},
            {"cuenta_id": ingreso["id"], "debe": 0, "haber": 1},
        ]}),
        (400, {"fecha": "2026-10-05", "moneda": "EUR", "lineas": [
            {"cuenta_id": caja["id"], "debe": 1, "haber": 0},
            {"cuenta_id": ingreso["id"], "debe": 0, "haber": 1},
        ]}),
    ]
    for esperado, cuerpo in invalidos:
        st, _ = call("POST", "/api/fin/asientos", cuerpo)
        assert st == esperado, (esperado, st, cuerpo)
    assert server.q("SELECT COUNT(*) n FROM fin_asientos", one=True)["n"] == antes

    # Reversión única y borrado prohibido.
    objetivo = creados[0]
    for invalido in ({}, {"motivo": "  "}, {"motivo": None}, {"motivo": 42}, {"motivo": "x" * 501}):
        status, resultado = call("POST", f"/api/fin/asientos/{objetivo}/reversar", invalido, ident=str(objetivo))
        assert status == 400, (invalido, resultado)
    assert server.q("SELECT COUNT(*) n FROM fin_asientos", one=True)["n"] == antes
    st_rev, rev = call("POST", f"/api/fin/asientos/{objetivo}/reversar", {"motivo": "  Fuzz  "}, ident=str(objetivo))
    assert st_rev == 201, rev
    original = server.q("SELECT reversado_por FROM fin_asientos WHERE id=?", (objetivo,), one=True)
    inverso = server.q("SELECT reversa_a, descripcion, created_by FROM fin_asientos WHERE id=?", (rev["id"],), one=True)
    assert original["reversado_por"] == rev["id"] and inverso["reversa_a"] == objetivo
    assert inverso["descripcion"] == "Fuzz" and inverso["created_by"] == "contador"
    st_rev2, rev2 = call("POST", f"/api/fin/asientos/{objetivo}/reversar", {"motivo": "Fuzz"}, ident=str(objetivo))
    assert st_rev2 == 409, rev2
    st_del, del_res = call("DELETE", f"/api/fin/asientos/{objetivo}", ident=str(objetivo))
    assert st_del == 409, del_res

    # Dos solicitudes concurrentes contra el mismo asiento solo crean una reversión.
    objetivo_concurrente = creados[1]
    barrera = threading.Barrier(2)
    def reversar_concurrente(_):
        barrera.wait(timeout=10)
        return call("POST", f"/api/fin/asientos/{objetivo_concurrente}/reversar",
                    {"motivo": "Corrección concurrente"}, ident=str(objetivo_concurrente))
    with ThreadPoolExecutor(max_workers=2) as pool:
        resultados = list(pool.map(reversar_concurrente, range(2)))
    assert sorted(status for status, _ in resultados) == [201, 409], resultados
    assert server.q("SELECT COUNT(*) n FROM fin_asientos WHERE reversa_a=?",
                    (objetivo_concurrente,), one=True)["n"] == 1

    st_ver, ver = call("GET", "/api/fin/libro/verificar", role="AUDITOR")
    assert st_ver == 200 and ver["ok"] is True and ver["total"] == len(creados) + 2, ver

    st_bg, bg = call("GET", "/api/fin/balance-general?hasta=2026-10-31", role="AUDITOR")
    assert st_bg == 200 and bg["cuadra"] is True, bg
    print(f"OK — fuzz contable determinista: {len(creados)} asientos válidos, 6 rechazos y cadena íntegra")


if __name__ == "__main__":
    main()
