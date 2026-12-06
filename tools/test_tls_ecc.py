#!/usr/bin/env python3
"""
Suite de pruebas automatizadas de Criptografía de Curva Elíptica (ECC) — `server/tls_ecc.py`.

Verifica:
  1. Generación de CA local y certificado X.509 de servidor con ECDSA P-256 y P-384,
     SANs DNS/IP y cálculo de pin SPKI SHA-256 (`sha256/...`).
  2. Handshake real TLS 1.3 / ECDHE sobre sockets locales usando `create_ecc_ssl_context`.
  3. Firmas digitales asimétricas ECDSA P-256 (IEEE P1363 `r||s` de 64 bytes), exportación
     JWK (`crv: P-256`) y rechazo ante cualquier manipulación de payload o clave pública.
  4. Emisión y verificación de licencias asimétricas `NG2-` en `novagest_server.py`.
"""
from __future__ import annotations

import importlib.util
import json
import os
import socket
import ssl
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))

import tls_ecc  # noqa: E402


def main() -> None:
    assert tls_ecc.HAS_CRYPTOGRAPHY, "cryptography debe estar instalada en el entorno de pruebas"

    with tempfile.TemporaryDirectory(prefix="ng-tls-ecc-") as tmp:
        tmp_path = Path(tmp)

        # 1. Certificado X.509 ECDSA P-256 + SANs + Pin SPKI SHA-256
        info_p256 = tls_ecc.ensure_ecc_tls_cert(tmp_path / "p256", ["localhost", "127.0.0.1", "::1"], curve_name="P-256")
        assert Path(info_p256["cert"]).is_file() and Path(info_p256["key"]).is_file()
        assert Path(info_p256["ca_cert"]).is_file()
        meta_256 = tls_ecc.inspect_tls_cert(info_p256["cert"])
        assert meta_256["presente"] is True
        assert meta_256["esCurvaEliptica"] is True
        assert meta_256["curva"] in ("secp256r1", "prime256v1")
        assert meta_256["spkiPinSha256"].startswith("sha256/")

        # Certificado P-384 opcional
        info_p384 = tls_ecc.ensure_ecc_tls_cert(tmp_path / "p384", ["localhost", "127.0.0.1"], curve_name="P-384")
        meta_384 = tls_ecc.inspect_tls_cert(info_p384["cert"])
        assert meta_384["esCurvaEliptica"] is True
        assert meta_384["curva"] == "secp384r1"

        # Política fail-closed: RSA, curva no permitida y fechas inválidas.
        import datetime as dt
        from cryptography import x509
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import ec, rsa
        from cryptography.x509.oid import NameOID
        now = dt.datetime.now(dt.timezone.utc)
        for name, key, start, end in [
            ("rsa", rsa.generate_private_key(public_exponent=65537, key_size=2048), -1, 1),
            ("p521", ec.generate_private_key(ec.SECP521R1()), -1, 1),
            ("expired", ec.generate_private_key(ec.SECP256R1()), -2, -1),
            ("future", ec.generate_private_key(ec.SECP256R1()), 1, 2),
        ]:
            subject = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "localhost")])
            cert = (x509.CertificateBuilder().subject_name(subject).issuer_name(subject)
                    .public_key(key.public_key()).serial_number(x509.random_serial_number())
                    .not_valid_before(now + dt.timedelta(days=start))
                    .not_valid_after(now + dt.timedelta(days=end)).sign(key, hashes.SHA256()))
            cert_path = tmp_path / (name + ".pem")
            cert_path.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
            try:
                tls_ecc.create_ecc_ssl_context(cert_path, info_p256["key"])
            except ValueError:
                pass
            else:
                raise AssertionError("Certificado prohibido aceptado: " + name)

        # 2. Handshake TLS real con ECDHE + ECDSA P-256
        srv_ctx = tls_ecc.create_ecc_ssl_context(info_p256["cert"], info_p256["key"])
        cli_ctx = ssl.create_default_context(cafile=info_p256["ca_cert"])
        cli_ctx.minimum_version = ssl.TLSVersion.TLSv1_2

        negociado: dict[str, object] = {}
        listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        listener.bind(("127.0.0.1", 0))
        listener.listen(1)
        port = listener.getsockname()[1]

        def _server_worker() -> None:
            raw_conn, _ = listener.accept()
            with srv_ctx.wrap_socket(raw_conn, server_side=True) as tls_conn:
                negociado["version"] = tls_conn.version()
                negociado["cipher"] = tls_conn.cipher()
                data = tls_conn.recv(64)
                tls_conn.sendall(b"PONG:" + data)
            listener.close()

        th = threading.Thread(target=_server_worker, daemon=True)
        th.start()

        with socket.create_connection(("127.0.0.1", port), timeout=5) as sock:
            with cli_ctx.wrap_socket(sock, server_hostname="localhost") as tls_cli:
                tls_cli.sendall(b"ECC-OK")
                resp = tls_cli.recv(64)
                assert resp == b"PONG:ECC-OK"
        th.join(timeout=5)
        assert negociado.get("version") in ("TLSv1.3", "TLSv1.2"), negociado

        # 3. Firma digital ECDSA P-256 (IEEE P1363 r||s de 64 bytes) + JWK
        priv_key, pub_key = tls_ecc.ensure_ecc_signing_keypair(tmp_path / "keys", prefix="test-sig")
        assert priv_key is not None
        jwk = tls_ecc.public_key_jwk_p256(pub_key)
        assert jwk["kty"] == "EC" and jwk["crv"] == "P-256" and jwk["x"] and jwk["y"]

        token = tls_ecc.ecdsa_sign_token({"doc": "BG-2026", "total": 12500.50}, priv_key, domain="FIN-SEAL")
        assert "." in token
        ver = tls_ecc.ecdsa_verify_token(token, pub_key, domain="FIN-SEAL")
        assert ver is not None and ver["total"] == 12500.50

        # Alterar un carácter de la firma debe invalidarla
        partes = token.split(".")
        firma_rota = ("A" if partes[1][0] != "A" else "B") + partes[1][1:]
        assert tls_ecc.ecdsa_verify_token(f"{partes[0]}.{firma_rota}", pub_key, domain="FIN-SEAL") is None

        # Otro dominio u otra clave pública no valida la firma
        assert tls_ecc.ecdsa_verify_token(token, pub_key, domain="OTRO-DOMINIO") is None
        _, pub_otro = tls_ecc.ensure_ecc_signing_keypair(tmp_path / "keys_otro", prefix="otro-sig")
        assert tls_ecc.ecdsa_verify_token(token, pub_otro, domain="FIN-SEAL") is None

        # 4. Integración de licencias NG2- en novagest_server.py
        data_dir = tmp_path / "server_data"
        os.environ["DATA_DIR"] = str(data_dir)
        os.environ["NOVAGEST_DEMO_USERS"] = "1"
        os.environ["LICENSE_SECRET"] = "sec-" + "9" * 32
        os.environ["REQUIRE_ADMIN_TOTP"] = "0"
        spec = importlib.util.spec_from_file_location("ng_ecc_lic_srv", ROOT / "server" / "novagest_server.py")
        srv = importlib.util.module_from_spec(spec)
        assert spec and spec.loader
        spec.loader.exec_module(srv)
        srv.init_db()

        payload_ecc = {
            "license_id": "ECC0123456789ABC",
            "client_name": "Cooperativa Habana",
            "product": "NovaGest",
            "type": "ENTERPRISE",
            "issued_at": srv.now(),
            "expires_at": srv.now() + 365 * 86400,
            "max_users": 25,
            "max_devices": 10,
            "features": ["*"],
            "version": 2,
        }
        ng2_key = srv.create_license_token_ecc(payload_ecc)
        assert ng2_key.startswith("NG2-")
        parsed_ecc = srv.verify_license_token(ng2_key)
        assert parsed_ecc is not None
        assert parsed_ecc["license_id"] == payload_ecc["license_id"]
        assert srv.verify_license_token(ng2_key[:-2] + "ZZ") is None

    print("OK — Criptografía de Curva Elíptica (TLS ECDHE/ECDSA P-256 & P-384, SPKI Pinning, JWK y licencias NG2-)")


if __name__ == "__main__":
    main()
