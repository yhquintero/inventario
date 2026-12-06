#!/usr/bin/env python3
"""Comprueba el conjunto de cuentas ficticias, aislado en una BD temporal."""
from __future__ import annotations

import importlib.util
import os
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
os.environ.update(
    DATA_DIR=tempfile.mkdtemp(prefix="novagest-demo-users-"),
    NOVAGEST_DEMO_USERS="1",
    REQUIRE_ADMIN_TOTP="0",
    PW_ITERS="1000",  # coste reducido únicamente en esta fixture aislada
)
spec = importlib.util.spec_from_file_location("ng_demo_users_test", ROOT / "server" / "novagest_server.py")
server = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(server)
server.init_db()

expected = {
    "admin": ("ADMINISTRADOR", "Admin123!"),
    "jefe": ("JEFE", "Jefe123!"),
    "economico": ("ECONOMICO", "Eco123!"),
    "almacenero": ("ALMACENERO", "Alma123!"),
    "supervisor": ("SUPERVISOR", "Super123!!"),
    "contador": ("CONTADOR", "Contador123!"),
    "auditor": ("AUDITOR", "Auditor123!"),
    "vendedor": ("VENDEDOR", "Vende123!!"),
}
rows = {row["username"]: row for row in server.q("SELECT username,role,pw_hash FROM users")}
assert set(rows) == set(expected), f"usuarios demo inesperados: {sorted(rows)}"
for username, (role, password) in expected.items():
    row = rows[username]
    assert row["role"] == role, f"rol incorrecto para {username}"
    assert server.check_pw(password, row["pw_hash"]), f"no verifica la clave local de {username}"

# Simula una instalación demo anterior que solo tenía cuatro cuentas y se actualiza.
server.q("DELETE FROM users WHERE username IN('supervisor','contador','auditor','vendedor')")
server.init_db()
for username in ("supervisor", "contador", "auditor", "vendedor"):
    row = server.q("SELECT username,role,pw_hash FROM users WHERE username=?", (username,), one=True)
    assert row and row["role"] == expected[username][0]
    assert server.check_pw(expected[username][1], row["pw_hash"])
print(f"OK: {len(expected)} cuentas demo locales y altas faltantes comprobadas; BD temporal aislada.")
