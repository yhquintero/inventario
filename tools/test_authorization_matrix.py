#!/usr/bin/env python3
"""Cubre por contrato las políticas de autenticación/autorización registradas en la API."""
import importlib.util
import os
from pathlib import Path
import tempfile

ROOT = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix="ng-auth-matrix-", ignore_cleanup_errors=True) as data_dir:
    previous = {key: os.environ.get(key) for key in ("DATA_DIR", "NOVAGEST_DEMO_USERS", "REQUIRE_ADMIN_TOTP")}
    os.environ.update(DATA_DIR=data_dir, NOVAGEST_DEMO_USERS="1", REQUIRE_ADMIN_TOTP="0")
    try:
        spec = importlib.util.spec_from_file_location("ng_auth_matrix", ROOT / "server" / "novagest_server.py")
        server = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(server)
        server.init_db()

        assert server.ROUTES, "no se registraron rutas"
        public_mutations = {
            ("POST", "/api/login"),
            ("POST", "/api/recover"),
            ("POST", "/api/license/verify"),
            ("POST", "/api/license/request"),
            ("POST", "/api/license/activate"),
        }
        unauthenticated = set()
        protected = 0

        class Probe:
            path = "/api/synthetic"
            command = "POST"

            def auth(self):
                return {"role": "__UNAUTHORIZED_TEST_ROLE__", "totp_enabled": 1}

            def err(self, status, message):
                self.status = status
                self.message = message
                return message

            def send_json(self, status, payload, **_kwargs):
                self.status = status
                self.payload = payload
                return payload

        for key, handler in server.ROUTES.items():
            method, path = key
            policy = getattr(handler, "_nova_route_policy", None)
            assert policy, f"ruta sin metadatos de política: {key}"
            assert policy["method"] == method and policy["path"] == path, f"metadatos desalineados: {key}"
            if method not in ("GET", "HEAD") and not policy["authenticated"]:
                unauthenticated.add(key)
            if policy["roles"] is not None:
                probe = Probe()
                handler(probe, "synthetic-id")
                assert getattr(probe, "status", None) == 403, f"{key} no rechazó rol no autorizado"
                protected += 1

        assert unauthenticated == public_mutations, f"mutaciones públicas inesperadas: {unauthenticated ^ public_mutations}"
        critical = {
            ("POST", "/api/project/reset"),
            ("POST", "/api/backups/rehearse"),
            ("POST", "/api/operations/maintenance-plan"),
            ("POST", "/api/license/generate"),
            ("PUT", "/api/users/:id"),
        }
        for key in critical:
            policy = getattr(server.ROUTES.get(key), "_nova_route_policy", None)
            assert policy and policy["roles"], f"ruta crítica sin roles explícitos: {key}"
        assert protected >= 30, f"cobertura de políticas protegidas inesperada: {protected}"
        server.CON.close()
    finally:
        for key, value in previous.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value

print(f"OK — {len(server.ROUTES)} rutas con política registrada; {protected} rutas protegidas rechazaron rol no autorizado")
