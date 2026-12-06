#!/usr/bin/env python3
"""Pruebas del escáner de seguridad (tools/escanear_seguridad.py).

Verifica que las reglas detectan patrones reales en código de muestra y que no
marcan falsos positivos obvios (tests, claves de almacenamiento, TOTP RFC 6238).

Uso: python3 tools/test_escanear_seguridad.py
"""
import json
import re
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import escanear_seguridad as esc

ok = 0
total = 0


def check(nombre, cond):
    global ok, total
    total += 1
    if cond:
        ok += 1
        print(f"  ok  {nombre}")
    else:
        print(f"  FALLA  {nombre}")


def regla(rid):
    return next(r for _, _, _, _, r, _, _ in esc.REGLAS if _ == rid) if False else next(x[4] for x in esc.REGLAS if x[0] == rid)


check("SQL-001 detecta f-string en execute", bool(re.search(regla("SQL-001"), 'cur.execute(f"SELECT {x}")')))
check("SEC-001 detecta secreto hardcodeado", bool(re.search(regla("SEC-001"), 'secret = "Abcdef1234567890+/="')))
check("evidencia SEC-001 redacta literales", "REDACTED" in esc.evidencia_segura("SEC-001", 'secret = "FAKE-SECRET-VALUE-123456"') and "FAKE-SECRET" not in esc.evidencia_segura("SEC-001", 'secret = "FAKE-SECRET-VALUE-123456"'))
check("evidencia KOT-001 redacta claves", "REDACTED" in esc.evidencia_segura("KOT-001", 'private const val FIELD_KEY = "FAKE-FIELD-KEY-123456"') and "FAKE-FIELD-KEY" not in esc.evidencia_segura("KOT-001", 'private const val FIELD_KEY = "FAKE-FIELD-KEY-123456"'))
check("CRY-001 detecta hashlib.md5", bool(re.search(regla("CRY-001"), 'hashlib.md5(b"x")')))
check("CRY-001 detecta hashlib.sha1 directo", bool(re.search(regla("CRY-001"), 'hashlib.sha1(b"x")')))
check("XSS-001 detecta innerHTML con ${...}", bool(re.search(regla("XSS-001"), 'el.innerHTML = `<b>${dato}</b>`')))
check("AND-001 detecta cleartext=true", bool(re.search(regla("AND-001"), 'cleartextTrafficPermitted="true"')))
check("AND-002 detecta CA de usuario en XML", bool(re.search(regla("AND-002"), '<certificates src="user" />')))
check("AND-002 no marca CA del sistema", not re.search(regla("AND-002"), '<certificates src="system" />'))
check("AND-003 detecta getSharedPreferences", bool(re.search(regla("AND-003"), 'context.getSharedPreferences("x", Context.MODE_PRIVATE)')))

# --- Reglas de la guarda de integridad (INP-001 / INP-003 / JSN-001) ---
# Cuerpo de petición leído de la red y parseado sin `parse_constant`: debe marcarse.
check("INP-001 marca un cuerpo de red sin parse_constant",
      bool(re.search(regla("INP-001"), 'obj = json.loads(self.rfile.read(n) or b"{}")')))
check("INP-001 no marca el cuerpo protegido con parse_constant",
      not re.search(regla("INP-001"), 'obj = json.loads(self.rfile.read(n) or b"{}", parse_constant=_no)'))
check("INP-001 no marca la lectura de la propia base (datos de confianza)",
      not re.search(regla("INP-001"), 'estado = json.loads(r["data"])'))
check("INP-003 apunta al handler que sirve el estado",
      bool(re.search(regla("INP-003"), 'def state_get(h, u, _):')))
# El escáner aplica INP-003 al fichero entero y exime el saneado explícito.
_fuente = (Path(__file__).resolve().parent.parent / "server" / "novagest_server.py").read_text(encoding="utf-8")
check("INP-003 queda eximido porque el estado se sirve saneado", "guarda.sanear(" in _fuente)
check("JSN-001 marca Math.random en un identificador",
      bool(re.search(regla("JSN-001"), 'id = "web-" + Math.random().toString(36).slice(2)')))
check("JSN-001 no marca un muestreo visual aleatorio",
      not re.search(regla("JSN-001"), 'const parts = Array.from({ length: 180 }, () => Math.random())'))

check("CRY-001 no marca HMAC-SHA1 de TOTP (RFC 6238)", not re.search(regla("CRY-001"), 'hmac.new(key, msg, hashlib.sha1)'))
check("SEC-001 no marca nombre de clave de storage", not re.search(regla("SEC-001"), 'const TOKEN = "novagest.token";'))
check("XSS-001 no marca innerHTML escapado", not re.search(regla("XSS-001"), 'el.innerHTML = `<b>${esc(dato)}</b>`'))
check("XSS-001 marca interpolación insegura aunque otra esté escapada",
      bool(re.search(regla("XSS-001"), 'el.innerHTML = `${esc(a)} ${b}`')))

excepciones = esc.excepciones_revisadas()
transfer_exceptions = [e["justificacion"].lower() for e in excepciones if e["archivo"].endswith("TransfermovilBackup.kt")]
check("excepciones criptográficas de formato legado quedan registradas", len(transfer_exceptions) >= 2)
check("el reporte recoge justificación, no literales de código", all("private const val" not in e and "cipher.getinstance" not in e for e in transfer_exceptions))
check("la clave de compatibilidad se limita explícitamente a descifrado", any("solo para descifrar" in e for e in transfer_exceptions))
check("AES-ECB se limita explícitamente a descifrado", any("solo descifrado" in e for e in transfer_exceptions))

hal = esc.escanear()
check(f"el repositorio queda en 0 hallazgos sin excepción (actual: {len(hal)})", len(hal) == 0)
mock_vuln = {"dependencies": [{"name": "fictional-pkg", "version": "1.0", "vulns": [{"id": "PYSEC-TEST", "fix_versions": ["1.1"]}]}], "fixes": []}
with patch.object(esc.subprocess, "run", return_value=SimpleNamespace(returncode=1, stdout=json.dumps(mock_vuln), stderr="")):
    dep_findings = esc.pip_audit()
check("el escáner interpreta vulnerabilidades en formato JSON de pip-audit", len(dep_findings) == 1 and dep_findings[0]["id"] == "DEP-PYSEC-TEST")
for h in hal[:5]:
    print("   restante:", h["id"], h["archivo"], h["linea"])

print(f"\n{ok}/{total} comprobaciones correctas")
sys.exit(0 if ok == total else 1)
