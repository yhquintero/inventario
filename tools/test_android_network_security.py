#!/usr/bin/env python3
"""Regresion: la politica de confianza TLS de release no debe heredar la de debug."""
from pathlib import Path
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ANDROID = "{http://schemas.android.com/apk/res/android}"


def parse(path: str):
    return ET.parse(ROOT / path).getroot()


release = parse("app/src/main/res/xml/network_security_config.xml")
release_base = release.find("base-config")
assert release_base is not None
assert release_base.get("cleartextTrafficPermitted") == "false", "release debe bloquear HTTP claro"
release_sources = [node.get("src") for node in release_base.findall("./trust-anchors/certificates")]
assert release_sources == ["system"], f"release no debe confiar CA de usuario: {release_sources}"

# Android combina source sets por variante; la política debug puede ser más
# permisiva, pero debe vivir fuera de src/main y nunca sustituir la release.
debug_path = ROOT / "app/src/debug/res/xml/network_security_config.xml"
assert debug_path.is_file(), "falta política TLS explícita para debug"
debug = ET.parse(debug_path).getroot()
debug_base = debug.find("base-config")
assert debug_base is not None
assert debug_base.get("cleartextTrafficPermitted") == "true", "debug conserva HTTP solo para laboratorio local"
debug_sources = [node.get("src") for node in debug_base.findall("./trust-anchors/certificates")]
assert debug_sources == ["system", "user"], f"debug debe documentar el trust local: {debug_sources}"

manifest = parse("app/src/main/AndroidManifest.xml")
application = manifest.find("application")
assert application is not None
assert application.get(ANDROID + "allowBackup") == "false", "no habilitar backup automático de datos locales"
assert application.get(ANDROID + "networkSecurityConfig") == "@xml/network_security_config"

build = (ROOT / "app/build.gradle.kts").read_text(encoding="utf-8")
assert re.search(r"debug\s*\{[^}]*applicationIdSuffix\s*=\s*\"\.debug\"", build, re.S)
assert re.search(r"targetSdk\s*=\s*36\b", build), "revisar el target API antes de publicar en Play"
for secret_name in ("NOVAGEST_UPLOAD_STORE_FILE", "NOVAGEST_UPLOAD_STORE_PASSWORD", "NOVAGEST_UPLOAD_KEY_ALIAS", "NOVAGEST_UPLOAD_KEY_PASSWORD"):
    assert secret_name in build, f"CI debe poder suministrar {secret_name} sin guardar secretos en Git"
assert "Firma release incompleta" in build and "uploadSigningValues.all" in build, "la firma parcial debe fallar cerrada"
assert "signingEnvironmentSelected" in build and "if (signingEnvironmentSelected)" in build, "CI y configuración local no deben mezclarse silenciosamente"
assert "NOVAGEST_REQUIRE_RELEASE_SIGNING" in build and "Este build exige firma release" in build, "el modo Play debe rechazar releases sin firmar"
assert "storeFile" in build and "storeType" in build, "Gradle debe configurar keystore y formato"
print("OK — release usa TLS y CA del sistema solamente; debug conserva CA local, y la firma acepta secretos de CI con validación completa")
