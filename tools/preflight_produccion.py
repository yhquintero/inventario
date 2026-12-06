#!/usr/bin/env python3
"""Pre-vuelo de producción de solo lectura; no imprime secretos ni modifica datos."""
from __future__ import annotations

import argparse
import ipaddress
import os
from pathlib import Path
from contextlib import closing
import shutil
import sqlite3
import ssl
import sys
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]


def evaluar(env: dict[str, str], data_dir: Path, behind_proxy: bool = False) -> list[tuple[str, str]]:
    checks: list[tuple[str, str]] = []

    def add(level: str, text: str) -> None:
        checks.append((level, text))

    if env.get("NOVAGEST_DEMO_USERS", "0") == "0":
        add("OK", "Las cuentas demo están desactivadas.")
    else:
        add("FALLO", "NOVAGEST_DEMO_USERS debe ser 0 en producción.")

    if env.get("REQUIRE_ADMIN_TOTP", "1") == "1":
        add("OK", "La exigencia de TOTP para Administradores está activa.")
    else:
        add("FALLO", "REQUIRE_ADMIN_TOTP debe ser 1 en producción.")

    cert, key = env.get("SSL_CERT", "").strip(), env.get("SSL_KEY", "").strip()
    if bool(cert) != bool(key):
        add("FALLO", "SSL_CERT y SSL_KEY deben configurarse juntos.")
    elif cert and key:
        try:
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.load_cert_chain(certfile=cert, keyfile=key)
            add("OK", "El certificado y la clave TLS pueden cargarse.")
        except (OSError, ssl.SSLError):
            add("FALLO", "No se pudo validar el par de archivos TLS configurado.")
    elif behind_proxy:
        if env.get("TRUST_PROXY", "0") != "1":
            add("FALLO", "Para modo proxy, TRUST_PROXY debe ser 1 y el proxy debe ser el único acceso al backend.")
        else:
            cidrs = [p.strip() for p in env.get("TRUSTED_PROXY_CIDRS", "").split(",") if p.strip()]
            try:
                if not cidrs:
                    raise ValueError("sin CIDR explícitos")
                for cidr in cidrs:
                    ipaddress.ip_network(cidr, strict=False)
                add("OK", "CIDR explícitos del proxy confiable válidos; TLS externo requiere verificación operativa.")
            except ValueError:
                add("FALLO", "TRUSTED_PROXY_CIDRS debe contener CIDR válidos y explícitos del proxy.")
    else:
        add("FALLO", "No se detectó TLS en la aplicación. Configura SSL_CERT/SSL_KEY o ejecuta con --behind-proxy y proxy confiable.")

    if behind_proxy and env.get("REQUIRE_HTTPS", "0") == "1" and not (cert and key):
        add("FALLO", "REQUIRE_HTTPS=1 impide el backend HTTP detrás del proxy; verifica TLS en el borde y ajusta la configuración.")

    license_secret = env.get("LICENSE_SECRET", "").strip()
    license_key = env.get("LICENSE_KEY", "").strip()
    backup_key = env.get("BACKUP_KEY", "").strip()
    license_file = data_dir / "license.key"
    if license_secret or license_key:
        selected = license_secret or license_key
        if len(selected.encode("utf-8")) < 32:
            add("FALLO", "El secreto de licencia configurado debe tener al menos 32 bytes.")
        else:
            add("OK", "Secreto de licencia configurado (valor oculto).")
    elif license_file.is_file() and license_file.stat().st_size >= 32:
        add("OK", "Existe un secreto persistente de licencia (contenido oculto).")
    else:
        add("FALLO", "Falta LICENSE_SECRET o un secreto persistente de licencia; el pre-vuelo no lo generará.")

    if backup_key and not (license_secret or license_key):
        add("FALLO", "No uses BACKUP_KEY como único secreto: configura una LICENSE_SECRET independiente.")
    elif backup_key and backup_key == (license_secret or license_key):
        add("FALLO", "La clave de copias y la de licencia deben ser independientes.")
    elif backup_key or (data_dir / "backup-aead.key").is_file():
        add("OK", "Hay material de clave para copias; no se muestra su valor.")
    else:
        add("AVISO", "Aún no existe BACKUP_KEY ni clave local de copias; planifica su generación y respaldo fuera del equipo.")

    if not data_dir.exists():
        add("FALLO", "DATA_DIR no existe; provisiona el directorio antes del arranque.")
    else:
        try:
            if os.name == "posix" and data_dir.stat().st_mode & 0o022:
                add("FALLO", "DATA_DIR permite escritura a grupo u otros; restringe sus permisos.")
            else:
                add("OK", "Permisos básicos de DATA_DIR aceptables.")
            for secret_path in (license_file, data_dir / "backup-aead.key"):
                if secret_path.is_file() and os.name == "posix" and secret_path.stat().st_mode & 0o077:
                    add("FALLO", "Un archivo de clave local es legible por grupo/otros; restringe sus permisos.")
            free = shutil.disk_usage(data_dir).free
            if free < 512 * 1024 * 1024:
                add("FALLO", "Quedan menos de 512 MiB libres en DATA_DIR.")
            else:
                add("OK", "Espacio libre suficiente para iniciar (≥512 MiB).")
        except OSError:
            add("FALLO", "No se pudo inspeccionar DATA_DIR.")

    db_path = next((p for p in (data_dir / "novagest.db", data_dir / "cuadre.db") if p.is_file()), None)
    if db_path is None:
        password = env.get("NOVAGEST_ADMIN_PASSWORD", "")
        if len(password) < 10:
            add("FALLO", "Base aún no creada: configura NOVAGEST_ADMIN_PASSWORD (mínimo 10 caracteres) para bootstrap seguro.")
        else:
            add("OK", "Base aún no creada; clave de bootstrap presente (valor oculto).")
    else:
        try:
            uri = f"file:{quote(str(db_path.resolve()))}?mode=ro"
            with closing(sqlite3.connect(uri, uri=True, timeout=3)) as con:
                integrity = con.execute("PRAGMA quick_check").fetchone()
                tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
                if not integrity or integrity[0] != "ok":
                    add("FALLO", "La base no supera PRAGMA quick_check.")
                else:
                    add("OK", "La base supera PRAGMA quick_check (solo lectura).")
                if "users" not in tables:
                    add("FALLO", "La base no contiene la tabla de usuarios esperada.")
                else:
                    admins = con.execute("SELECT count(*), coalesce(sum(CASE WHEN totp_enabled=1 THEN 1 ELSE 0 END),0) FROM users WHERE role='ADMINISTRADOR' AND active=1").fetchone()
                    if not admins or admins[0] == 0:
                        add("FALLO", "No hay un Administrador activo en la base.")
                    elif admins[1] != admins[0]:
                        add("FALLO", "Uno o más Administradores activos no tienen TOTP habilitado.")
                    else:
                        add("OK", "Todos los Administradores activos tienen TOTP habilitado.")
        except (OSError, sqlite3.Error):
            add("FALLO", "No se pudo abrir la base existente en modo de solo lectura.")

    return checks


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path(os.environ.get("DATA_DIR", ROOT / "data")))
    parser.add_argument("--behind-proxy", action="store_true", help="declara TLS terminado en un proxy inverso; requiere CIDR explícitos")
    args = parser.parse_args()
    checks = evaluar(dict(os.environ), args.data_dir, args.behind_proxy)
    for level, message in checks:
        print(f"[{level}] {message}")
    failures = sum(level == "FALLO" for level, _ in checks)
    warnings = sum(level == "AVISO" for level, _ in checks)
    print(f"Resultado: {failures} fallo(s), {warnings} aviso(s). Sin cambios a archivos ni base de datos.")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
