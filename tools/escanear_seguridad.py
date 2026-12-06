#!/usr/bin/env python3
"""Escáner avanzado de vulnerabilidades de NovaGest (web + servidor + Android).

Analiza estáticamente todo el código del repositorio buscando patrones de
vulnerabilidad conocidos (OWASP Top 10, MASVS, CWE) y, si está disponible,
encadena `pip-audit` para la cadena de suministro. Genera un informe Markdown
con severidad CVSS aproximada, evidencia (archivo:línea) y remediación.

Uso:
    python3 tools/escanear_seguridad.py                 # informe en consola
    python3 tools/escanear_seguridad.py --md REPORTE.md # también a archivo
    python3 tools/escanear_seguridad.py --json          # salida JSON

No sustituye a un pentest profesional; es una primera línea automatizada (SAST).
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# (id, severidad, cwe, título, regex, extensiones, remediación)
REGLAS = [
    ("SQL-001", "ALTA", "CWE-89", "Posible inyección SQL (f-string/% en execute)",
     r'(?:execute|executescript)\(\s*f["\']', {".py"},
     "Usa siempre parámetros (?) como hace q(); nunca interpoles valores en el SQL."),
    ("XSS-001", "ALTA", "CWE-79", "innerHTML con interpolación ${...} sin esc()",
     r'\.(?:innerHTML|outerHTML|insertAdjacentHTML)\s*=[^;\n]*\$\{(?!esc\()', {".js"},
     "Escapa con esc() antes de pintar; el CSP sin unsafe-inline ya es segunda barrera."),
    ("SEC-001", "CRÍTICA", "CWE-798", "Secreto hardcodeado (clave/contraseña/token literal)",
     r'(?i)(api[_-]?key|secret|password|passwd|token)\s*=\s*["\'][A-Za-z0-9+/=_\-]{16,}["\']', {".py", ".js", ".kt", ".kts", ".yml", ".yaml", ".toml"},
     "Mueve el secreto a variable de entorno o archivo fuera del repo (gitignored)."),
    ("CRY-001", "ALTA", "CWE-327", "Hash/cifrado débil (MD5, SHA1 directo, DES, ECB, RC4)",
     r'hashlib\.(md5|sha1)\(|Cipher\.getInstance\(["\'](?:DES|ECB|RC4)|\bECB\b', {".py", ".kt", ".java"},
     "Usa AES-256-GCM o SHA-256+; nunca MD5/SHA1 para seguridad ni ECB. (HMAC-SHA1 de TOTP es el RFC 6238 y no se marca.)"),
    ("CRY-002", "MEDIA", "CWE-330", "Aleatorio no criptográfico (random. para tokens/claves)",
     r'(?<!secrets\.)\brandom\.(?:random|randint|choice|randrange)\b', {".py"},
     "Usa secrets.token_* / secrets.choice para cualquier valor de seguridad."),
    ("WEB-001", "MEDIA", "CWE-693", "Cabecera de seguridad ausente en el servidor",
     r'^(?!.*(Strict-Transport|X-Content-Type|X-Frame|Referrer-Policy|Content-Security))', {"server/novagest_server.py"},
     "Verifica que headers_common envía CSP, nosniff, X-Frame-Options, Referrer-Policy y HSTS bajo TLS."),
    ("WEB-002", "ALTA", "CWE-1004", "CORS permisivo (Access-Control-Allow-Origin: *)",
     r'Access-Control-Allow-Origin["\']?\s*[:=]\s*["\']\*', {".py"},
     "NUNCA uses '*': limita al origen propio (la app es same-origin)."),
    ("WEB-003", "MEDIA", "CWE-352", "Mutación sin protección CSRF",
     r'def route\(self, method\):', {"server/novagest_server.py"},
     "Toda mutación debe exigir la cabecera X-CP (ya implementado: verificar que no se relaje)."),
    ("AND-001", "ALTA", "CWE-757", "Tráfico claro permitido en Android (cleartext)",
     r'cleartextTrafficPermitted\s*=\s*["\']true', {".xml"},
     "Mantén cleartextTrafficPermitted=false; solo HTTPS."),
    ("AND-002", "MEDIA", "CWE-295", "La política Android confía en CA instaladas por el usuario",
     r'<certificates\b[^>]*\bsrc\s*=\s*["\']user["\']', {".xml"},
     "En release confía solo en CA del sistema. CA de usuario se permite únicamente en source set debug para desarrollo local."),
    ("AND-003", "MEDIA", "CWE-312", "SharedPreferences sin cifrar para datos sensibles",
     r'getSharedPreferences\(', {".kt"},
     "Usa EncryptedSharedPreferences (ya en SessionManager/LicenseManager); nunca guardes tokens en claro."),
    ("SRV-001", "MEDIA", "CWE-1188", "Arranque inseguro por defecto (bind 0.0.0.0 sin TLS forzado)",
     r'ThreadingHTTPServer\(\("0\.0\.0\.0"', {"server/novagest_server.py"},
     "REQUIRE_HTTPS=1 en producción; exponer solo tras Caddy (443)."),
    ("SRV-002", "MEDIA", "CWE-400", "Sin límite de tamaño de petición",
     r'MAX_BODY\s*=', {"server/novagest_server.py"},
     "MAX_BODY existe (30 MB); mantener y ajustar por entorno."),
    ("SRV-003", "BAJA", "CWE-532", "Posible dato sensible en logs",
     r'print\([^)]*(?:password|token|secret|clave)', {".py"},
     "No imprimas secretos; usa audit() con datos mínimos."),
    ("WEB-004", "MEDIA", "CWE-79", "eval / new Function / document.write",
     r'\beval\(|new Function\(|document\.write', {".js", ".mjs"},
     "Prohibido: elimina cualquier eval; usa JSON.parse y DOM seguro."),
    # Solo los cuerpos de petición (lectura de la red o del fichero subido por el
    # usuario) deben usar `parse_constant`: lo que ya está en la propia base es de
    # confianza y pasa antes por guarda.sanear().
    ("INP-001", "ALTA", "CWE-1321", "Cuerpo de petición JSON sin rechazar NaN/Infinity",
     r'json\.loads\((?=[^;\n]*(?:self\.rfile|request\.body|rfile|sys\.stdin))(?![^;\n]*parse_constant)',
     {".py"},
     "Usa parse_constant=... al leer JSON de la red: NaN/Infinity son válidos en Python pero el "
     "navegador los convierte en null y todos los totales quedan mal sin error visible."),
    ("INP-003", "ALTA", "CWE-20", "Estado servido sin sanear",
     r'def state_get\(',
     {"server/novagest_server.py"},
     "Sirve el estado a través de guarda.sanear(): una base restaurada o editada por detrás no "
     "debe poder romper a todos los clientes con un NaN o un número gigante."),
    ("INP-002", "CRÍTICA", "CWE-20", "Mutación de estado sin guarda de integridad",
     r'@route\("(?:PUT|POST)", "/api/state"\)',
     {"server/novagest_server.py"},
     "Todo guardado del estado debe pasar por guarda.validar() y auditar el rechazo; sin esta "
     "capa el cliente puede inventar existencias, importes, fechas e identificadores."),
    ("JSN-001", "MEDIA", "CWE-330", "Identificador generado con Math.random",
     r'(?:id|uid|token|nonce|code)\s*[:=][^;\n]*Math\.random\(',
     {".js", ".mjs"},
     "Usa crypto.getRandomValues (Web Crypto). Un identificador predecible permite adivinar el "
     "de un registro ajeno o forzar colisiones entre equipos."),
    ("KOT-001", "MEDIA", "CWE-321", "Clave criptográfica fija o débil en código",
     r'(?i)(?:val|var)\s+\w*(?:key|secret|passphrase)\s*=\s*["\'][^"\']+["\']', {".kt"},
     "Deriva la clave del Keystore (ver DatabaseKey.kt); nunca literales."),
]

EXCLUIR_DIRS = {".git", "venv", ".venv", "node_modules", "build", ".gradle", "__pycache__", "docs", "xlsx"}
# Fixtures de pruebas de interfaz: se ejecutan como script (no empiezan por test_) y
# contienen a propósito credenciales y TOTP ficticios de una instalación temporal.
EXCLUIR_FIXTURES = {"access_flow_fixture.py"}
EXCLUIR_FILES = {"escanear_seguridad.py", "test_escanear_seguridad.py", "auditoria_seguridad.py", "xlsx.full.min.js", "qrcode.mjs"}


def lineas_coinciden(texto: str, regex: str):
    for i, linea in enumerate(texto.splitlines(), 1):
        if re.search(regex, linea):
            yield i, linea.strip()[:160]


def evidencia_segura(rid: str, linea: str) -> str:
    """Redacta valores literales de credenciales/claves antes de emitir evidencia."""
    if rid == "SEC-001":
        linea = re.sub(r"""(?i)((?:api[_-]?key|secret|password|passwd|token)\s*=\s*)["'][^"']+["']""", r'\1"[REDACTED]"', linea)
    elif rid == "KOT-001":
        linea = re.sub(r"""(?i)((?:val|var)\s+\w*(?:key|secret|passphrase)\s*=\s*)["'][^"']+["']""", r'\1"[REDACTED]"', linea)
    return linea[:160]

def escanear() -> list[dict]:
    hallazgos = []
    for rid, sev, cwe, titulo, regex, exts, fix in REGLAS:
        for path in sorted(ROOT.rglob("*")):
            if not path.is_file():
                continue
            rel = path.relative_to(ROOT)
            if any(part in EXCLUIR_DIRS for part in rel.parts):
                continue
            if path.name in EXCLUIR_FILES or path.name in EXCLUIR_FIXTURES or path.suffix not in exts:
                continue
            rels = str(rel)
            es_test = (
                "/test/" in rels
                or "/androidTest/" in rels
                or path.name.startswith(("test_", "smoke_", "cobertura"))
            )
            if es_test and rid != "SEC-001":
                continue  # el código de pruebas no es producción
            try:
                texto = path.read_text(encoding="utf-8", errors="ignore")
            except Exception:
                continue
            if rid == "WEB-001" and "novagest_server.py" not in rels:
                continue
            for n, linea in lineas_coinciden(texto, regex):
                if "nosec" in linea:
                    continue  # anotación explícita de falso positivo revisado
                # --- falsos positivos razonables ---
                if rid == "SEC-001" and ("os.environ" in linea or "getenv" in linea or "input(" in linea):
                    continue
                if rid == "SEC-001" and es_test:
                    continue  # fixture de prueba (p. ej. clave del motor en tests)
                if rid == "SEC-001" and re.search(r'(?i)(token|key)\s*=\s*["\'][a-z0-9.]+["\']', linea):
                    continue  # nombre de clave de almacenamiento ("novagest.token"), no un secreto
                if rid == "WEB-001" and any(h in texto for h in ("Content-Security-Policy", "Strict-Transport", "X-Content-Type-Options")):
                    continue
                if rid == "SRV-002" and "MAX_BODY" in texto:
                    continue
                if rid == "AND-001" and "src/debug/" in rels:
                    continue  # cleartext solo en build debug (desarrollo local), nunca en release
                if rid == "AND-002" and "src/debug/" in rels:
                    continue  # la CA de usuario se admite solo para desarrollo, no en release
                if rid == "WEB-003" and "X-CP" in texto:
                    continue
                if rid == "INP-003" and "guarda.sanear(" in texto:
                    continue  # el handler sirve el estado ya saneado
                if rid == "SRV-003" and re.search(r'(?i)sin mostrarla|no se imprime|oculta', linea):
                    continue  # el mensaje avisa de que NO se muestra el secreto
                if rid == "SRV-001" and "REQUIRE_HTTPS" in texto:
                    continue
                hallazgos.append({
                    "id": rid, "severidad": sev, "cwe": cwe, "titulo": titulo,
                    "archivo": rels, "linea": n, "evidencia": evidencia_segura(rid, linea), "remediacion": fix,
                })
    return hallazgos


def excepciones_revisadas() -> list[dict]:
    """Recoge la justificación de cada anotación nosec sin copiar la línea de código.

    El inventario mantiene visibles las excepciones aceptadas en el informe y evita
    volcar literales de claves/credenciales que pueden aparecer antes del comentario.
    """
    excepciones = []
    for path in sorted(ROOT.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(ROOT)
        if any(part in EXCLUIR_DIRS for part in rel.parts) or path.suffix not in {".py", ".js", ".mjs", ".kt", ".kts", ".xml"}:
            continue
        try:
            lines = path.read_text(encoding="utf-8", errors="ignore").splitlines()
        except Exception:
            continue
        for number, line in enumerate(lines, 1):
            match = re.search(r"\bnosec(?:\s+[A-Z0-9-]+)?\s*:\s*(.*)$", line, re.IGNORECASE)
            if match:
                excepciones.append({
                    "archivo": str(rel),
                    "linea": number,
                    "justificacion": match.group(1).strip()[:240],
                })
    return excepciones


def pip_audit() -> list[dict]:
    try:
        out = subprocess.run([sys.executable, "-m", "pip_audit", "-r", "requirements.txt", "--format", "json"],
                             capture_output=True, text=True, timeout=120, cwd=ROOT)
        if out.returncode != 0 and "No module named" in out.stderr:
            return [{"id": "DEP-000", "severidad": "INFO", "cwe": "CWE-1104",
                     "titulo": "pip-audit no instalado en este entorno",
                     "archivo": "requirements.txt", "linea": 0, "evidencia": "pip install pip-audit",
                     "remediacion": "Ejecutar en CI (ya hay paso pip-audit) o local: pip install pip-audit"}]
        data = json.loads(out.stdout)
        dependencies = data.get("dependencies", []) if isinstance(data, dict) else data
        vulns = []
        for dep in dependencies if isinstance(dependencies, list) else []:
            if isinstance(dep, dict) and "vulns" in dep:
                for vuln in dep.get("vulns", []):
                    item = {**vuln, "name": dep.get("name"), "version": dep.get("version")}
                    vulns.append({"id": "DEP-" + str(item.get("id", "?")), "severidad": "ALTA" if item.get("fix_versions") else "MEDIA",
                                  "cwe": "CWE-1104", "titulo": f"Dependencia vulnerable: {item.get('name')} {item.get('version')}",
                                  "archivo": "requirements.txt", "linea": 0,
                                  "evidencia": str(item.get("description") or item.get("id", ""))[:160],
                                  "remediacion": f"Actualizar a {', '.join(map(str, item.get('fix_versions', []))) or 'última versión'}"})
            elif isinstance(dep, dict) and dep.get("id"):
                vulns.append({"id": "DEP-" + str(dep.get("id")), "severidad": "ALTA" if dep.get("fix_versions") else "MEDIA",
                              "cwe": "CWE-1104", "titulo": f"Dependencia vulnerable: {dep.get('name')} {dep.get('version')}",
                              "archivo": "requirements.txt", "linea": 0,
                              "evidencia": str(dep.get("description") or dep.get("id"))[:160],
                              "remediacion": f"Actualizar a {', '.join(map(str, dep.get('fix_versions', []))) or 'última versión'}"})
        if out.returncode and not vulns:
            return [{"id": "DEP-ERR", "severidad": "INFO", "cwe": "CWE-1104", "titulo": "pip-audit finalizó con error no clasificado",
                     "archivo": "requirements.txt", "linea": 0, "evidencia": "", "remediacion": "Revisar la salida de pip-audit de forma segura"}]
        return vulns
    except Exception as e:
        return [{"id": "DEP-ERR", "severidad": "INFO", "cwe": "CWE-1104", "titulo": f"pip-audit no pudo ejecutarse: {e}",
                 "archivo": "requirements.txt", "linea": 0, "evidencia": "", "remediacion": "Revisar en CI"}]


def main():
    args = sys.argv[1:]
    hallazgos = escanear()
    if "--sin-deps" not in args:
        hallazgos += pip_audit()
    excepciones = excepciones_revisadas()
    orden = {"CRÍTICA": 0, "ALTA": 1, "MEDIA": 2, "BAJA": 3, "INFO": 4}
    hallazgos.sort(key=lambda h: (orden.get(h["severidad"], 9), h["id"]))
    if "--json" in args:
        print(json.dumps({"hallazgos": hallazgos, "excepciones_documentadas": excepciones}, ensure_ascii=False, indent=2))
        return 0 if not hallazgos else 1

    resumen = f"{len(hallazgos)} hallazgos sin excepción; {len(excepciones)} excepciones anotadas"
    print(f"# Escáner de seguridad NovaGest — {resumen}\n")
    for h in hallazgos:
        print(f"## [{h['severidad']}] {h['id']} · {h['titulo']} ({h['cwe']})")
        print(f"   - {h['archivo']}:{h['linea']}")
        print(f"   - Evidencia: `{h['evidencia']}`")
        print(f"   - Remediación: {h['remediacion']}\n")
    if excepciones:
        print("## Excepciones documentadas (`nosec`) — requieren revisión en cada cambio")
        for item in excepciones:
            print(f"   - {item['archivo']}:{item['linea']} — {item['justificacion']}")
    if "--md" in args:
        i = args.index("--md")
        md = f"# Escáner de seguridad NovaGest — {resumen}\n\n"
        for h in hallazgos:
            md += f"## [{h['severidad']}] {h['id']} · {h['titulo']} ({h['cwe']})\n- {h['archivo']}:{h['linea']}\n- Evidencia: `{h['evidencia']}`\n- Remediación: {h['remediacion']}\n\n"
        if excepciones:
            md += "## Excepciones documentadas (`nosec`)\n\n"
            md += "Son excepciones visibles, no declaraciones de seguridad ni supresiones silenciosas; revisar con cada cambio y retirar cuando desaparezca la necesidad.\n\n"
            for item in excepciones:
                md += f"- `{item['archivo']}:{item['linea']}` — {item['justificacion']}\n"
        Path(args[i + 1]).write_text(md, encoding="utf-8")
        print(f"Informe guardado en {args[i + 1]}")
    return 0 if not hallazgos else 1


if __name__ == "__main__":
    sys.exit(main())
