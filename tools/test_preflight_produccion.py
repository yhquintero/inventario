#!/usr/bin/env python3
"""Pruebas aisladas del pre-vuelo de producción: solo datos sintéticos."""
import os
from pathlib import Path
import sqlite3
import tempfile

from preflight_produccion import evaluar


def create_fixture(directory: Path) -> None:
    directory.mkdir(mode=0o700)
    db = sqlite3.connect(directory / "novagest.db")
    db.execute("CREATE TABLE users(id INTEGER PRIMARY KEY, role TEXT, active INTEGER, totp_enabled INTEGER)")
    db.execute("INSERT INTO users(role,active,totp_enabled) VALUES('ADMINISTRADOR',1,1)")
    db.commit()
    db.close()
    for name in ("license.key", "backup-aead.key"):
        path = directory / name
        path.write_bytes(os.urandom(32))
        if os.name == "posix":
            path.chmod(0o600)
    if os.name == "posix":
        directory.chmod(0o700)


with tempfile.TemporaryDirectory(prefix="ng-preflight-ok-") as root:
    data = Path(root) / "data"
    create_fixture(data)
    env = {
        "NOVAGEST_DEMO_USERS": "0",
        "REQUIRE_ADMIN_TOTP": "1",
        "TRUST_PROXY": "1",
        "TRUSTED_PROXY_CIDRS": "10.10.0.0/16,127.0.0.1/32",
        "LICENSE_SECRET": "L" * 40,
        "BACKUP_KEY": "B" * 40,
    }
    checks = evaluar(env, data, behind_proxy=True)
    failures = [message for level, message in checks if level == "FALLO"]
    assert not failures, failures
    assert any("TOTP habilitado" in message for level, message in checks if level == "OK")
    assert any("solo lectura" in message for level, message in checks if level == "OK")
    print("OK: perfil sintético seguro pasa sin modificar la base")

with tempfile.TemporaryDirectory(prefix="ng-preflight-bad-") as root:
    data = Path(root) / "data"
    create_fixture(data)
    env = {
        "NOVAGEST_DEMO_USERS": "1",
        "REQUIRE_ADMIN_TOTP": "0",
        "TRUST_PROXY": "1",
        "TRUSTED_PROXY_CIDRS": "",
        "BACKUP_KEY": "same-key-material-which-is-not-independent-12345",
    }
    if os.name == "posix":
        data.chmod(0o777)
    checks = evaluar(env, data, behind_proxy=True)
    failures = [message for level, message in checks if level == "FALLO"]
    assert len(failures) >= 5, failures
    serialized = " ".join(message for _, message in checks)
    assert "same-key-material" not in serialized, "el pre-vuelo reveló material secreto"
    print(f"OK: perfil inseguro detecta {len(failures)} fallos sin revelar secretos")

print("OK: pre-vuelo de producción")
