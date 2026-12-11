#!/usr/bin/env python3
"""
Servidor de NovaGest: API + archivos estáticos.

- SQLite (data/novagest.db): usuarios, sesiones, estado compartido (Web + App), días cerrados, auditoría.
  (Las instalaciones previas a NovaGest conservan su archivo data/cuadre.db automáticamente.)
- Contraseñas PBKDF2-SHA256 (600 000 iteraciones por defecto; `PW_ITERS` configurable) · bloqueo tras 5 fallos · sesiones con caducidad.
- Verificación en dos pasos TOTP (Google/Microsoft Authenticator) + códigos de recuperación.
- Permisos y días cerrados validados EN EL SERVIDOR.
- Copias automáticas diarias cifradas (Fernet/AES-128-CBC+HMAC), se conservan 30.
- HTTPS nativo (SSL_CERT/SSL_KEY) o detrás de proxy (Caddy/Nginx con Let's Encrypt).

Variables: PORT, DATA_DIR, SSL_CERT, SSL_KEY, BACKUP_KEY, TRUST_PROXY (0), SESSION_IDLE_MIN (20),
SESSION_MAX_HOURS (12), BACKUP_HOUR (2), BACKUP_KEEP (30).
"""
import base64, datetime as dt, gzip, hashlib, hmac, json, math, os, re, secrets, shutil, sqlite3, struct, sys, threading, time
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import urlparse, parse_qs, quote
import urllib.request
import unicodedata
import ipaddress

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# S-14: el módulo de copia externa vive junto al servidor; se importa por ruta para que
# funcione igual arrancando desde la raíz que desde `server/`.
if os.path.join(ROOT, "server") not in sys.path:
    sys.path.insert(0, os.path.join(ROOT, "server"))
import copias_externas
import divisa  # noqa: E402
import eltoque  # noqa: E402
import financiero  # noqa: E402  · módulo económico-financiero (contabilidad)
import tls_ecc  # noqa: E402     · TLS de curva elíptica (ECDHE/ECDSA P-256) y firmas digitales
import warehouse_clear  # noqa: E402
import guarda  # noqa: E402  · validación de integridad del estado (defensa en profundidad)

def server_code_fingerprint():
    """Fingerprint executable sources, never data, credentials or filesystem paths."""
    digest = hashlib.sha256()
    folder = os.path.join(ROOT, "server")
    for filename in sorted(os.listdir(folder)):
        if filename.endswith(".py"):
            digest.update(filename.encode())
            with open(os.path.join(folder, filename), "rb") as stream:
                digest.update(stream.read())
    return digest.hexdigest()


LOADED_CODE_FINGERPRINT = server_code_fingerprint()


WEB = os.path.join(ROOT, "web")
DATA = os.environ.get("DATA_DIR", os.path.join(ROOT, "data"))
BACKUPS = os.path.join(DATA, "backups")
CERT, KEY = os.environ.get("SSL_CERT"), os.environ.get("SSL_KEY")
if not (CERT and KEY) and os.environ.get("SSL_AUTO_ECC", "0") == "1":
    _ecc_tls = tls_ecc.ensure_ecc_tls_cert(os.path.join(ROOT, "certs"))
    CERT, KEY = _ecc_tls["cert"], _ecc_tls["key"]
HTTPS = bool(CERT and KEY)
ALLOW_EMBED = os.environ.get("NOVAGEST_ALLOW_EMBED", "0") == "1"
TRUST_PROXY = os.environ.get("TRUST_PROXY", "0") == "1"
TRUSTED_PROXY_NETWORKS = tuple(ipaddress.ip_network(part.strip()) for part in os.environ.get("TRUSTED_PROXY_CIDRS", "127.0.0.1/32,::1/128").split(",") if part.strip())
IDLE = int(os.environ.get("SESSION_IDLE_MIN", "20")) * 60
MAXAGE = int(os.environ.get("SESSION_MAX_HOURS", "12")) * 3600
# Límites de tamaño de las peticiones (S-11). El estado es el único que crece de verdad.
# El estado se recorta antes de guardarse (compactar_estado), así que 32 MB de tope
# dan de sobra para una base con 168 municipios y cientos de productos.
MAX_BODY = int(os.environ.get("MAX_BODY_MB", "48")) * 1024 * 1024
MAX_STATE = int(os.environ.get("MAX_STATE_MB", "32")) * 1024 * 1024
# Defensa frente a conexiones que retienen hilos dejando cabeceras/cuerpos abiertos.
REQUEST_TIMEOUT_SECONDS = max(5, min(300, int(os.environ.get("REQUEST_TIMEOUT_SECONDS", "60"))))
# Limita los hilos simultáneos por proceso; el resto recibe 503 y puede reintentar.
MAX_CONCURRENT_REQUESTS = max(8, min(512, int(os.environ.get("MAX_CONCURRENT_REQUESTS", "64"))))
GZIP_MIN = 1024  # por debajo de esto comprimir no compensa
BACKUP_HOUR = int(os.environ.get("BACKUP_HOUR", "2"))
BACKUP_KEEP = int(os.environ.get("BACKUP_KEEP", "30"))
ISSUER = "NovaGest"
ROLES = ("ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "CONTADOR", "AUDITOR", "ALMACENERO", "VENDEDOR")
ADMINS = {"ADMINISTRADOR", "JEFE"}

# ══════════════════════════════════════════════════════════════════════════════
# CACHÉ DE CONSULTAS FRECUENTES (IN-02, ciclo 2)
# Almacena en memoria los resultados de consultas de lectura frecuente
# (productos, almacenes, clientes, sesiones activas) con TTL para evitar
# golpes repetidos a SQLite en el mostrador.
# ══════════════════════════════════════════════════════════════════════════════
_cache: dict[str, tuple[float, Any]] = {}   # clave -> (expiracion_ts, valor)
_CACHE_TTL_DEFAULT = int(os.environ.get("CACHE_TTL_SECONDS", "30"))  # 30 s por defecto
_CACHE_MAX_ENTRIES = int(os.environ.get("CACHE_MAX_ENTRIES", "500"))


def cache_get(clave: str) -> Any | None:
    """Devuelve el valor en caché si existe y no expiró, o None."""
    entrada = _cache.get(clave)
    if entrada is None:
        return None
    expira, valor = entrada
    if time.time() > expira:
        del _cache[clave]
        return None
    return valor


def cache_set(clave: str, valor: Any, ttl: int | None = None) -> None:
    """Guarda un valor en caché con TTL. Limpia entradas viejas si se supera el máximo."""
    global _cache
    if len(_cache) >= _CACHE_MAX_ENTRIES:
        # Elimina el 20% de las entradas más antiguas
        claves_ordenadas = sorted(_cache.items(), key=lambda kv: kv[1][0])
        borrar = claves_ordenadas[: max(1, len(claves_ordenadas) // 5)]
        for k, _ in borrar:
            del _cache[k]
    _cache[clave] = (time.time() + (ttl or _CACHE_TTL_DEFAULT), valor)


def cache_clear(patron: str | None = None) -> int:
    """Limpia entradas de caché. Si se da patrón (substring), solo las que coincidan.
    Devuelve el número de entradas eliminadas."""
    global _cache
    if patron is None:
        n = len(_cache)
        _cache = {}
        return n
    claves = [k for k in _cache if patron in k]
    for k in claves:
        del _cache[k]
    return len(claves)


# Estado de modo degradado (IN-04): si la BD falla, el servidor responde en modo
# solo lectura con los últimos datos conocidos en caché.
MODO_DEGRADADO = False
MODO_DEGRADADO_HASTA = 0.0

# ═════════════════════════════════════════════════════════════════════════════
# MÉTRICAS DE LATENCIA Y RESPUESTAS (ciclo 2)
# Mide p50/p95/p99 de latencia y tasas 4xx/5xx por ruta para /api/metrics.
# ═════════════════════════════════════════════════════════════════════════════
from collections import deque
_METRICAS_LATENCIA: dict[str, deque] = {}   # ruta -> deque de latencias en ms
_METRICAS_RESPUESTAS: dict[str, dict[int, int]] = {}   # ruta -> {codigo_http: conteo}
_METRICAS_LOCK = threading.Lock()
_METRICAS_MAX_MUESTRAS = 5000   # muestras máximas por ruta


def _medir_latencia(ruta: str, metodo: str, codigo: int, latencia_ms: float):
    """Registra una métrica de latencia y código de respuesta."""
    clave = f"{metodo} {ruta}"
    with _METRICAS_LOCK:
        if clave not in _METRICAS_LATENCIA:
            _METRICAS_LATENCIA[clave] = deque(maxlen=_METRICAS_MAX_MUESTRAS)
            _METRICAS_RESPUESTAS[clave] = {}
        _METRICAS_LATENCIA[clave].append(latencia_ms)
        _METRICAS_RESPUESTAS[clave][codigo] = _METRICAS_RESPUESTAS[clave].get(codigo, 0) + 1


def _percentil(valores: list[float], p: int) -> float:
    """Calcula el percentil p de una lista de valores."""
    if not valores:
        return 0.0
    s = sorted(valores)
    k = (len(s) - 1) * p / 100
    f = int(k)
    c = f + 1
    if c >= len(s):
        return float(s[-1])
    d = k - f
    return float(s[f] * (1 - d) + s[c] * d)


def obtener_metricas_latencia() -> dict:
    """Devuelve un resumen de métricas de latencia y códigos de respuesta."""
    with _METRICAS_LOCK:
        resultado = {}
        for clave, muestras in _METRICAS_LATENCIA.items():
            if not muestras:
                continue
            lista = list(muestras)
            respuestas = _METRICAS_RESPUESTAS.get(clave, {})
            total = sum(respuestas.values())
            errores_4xx = sum(v for c, v in respuestas.items() if 400 <= c < 500)
            errores_5xx = sum(v for c, v in respuestas.items() if 500 <= c < 600)
            resultado[clave] = {
                "muestras": len(lista),
                "latenciaMs": {
                    "p50": round(_percentil(lista, 50), 2),
                    "p95": round(_percentil(lista, 95), 2),
                    "p99": round(_percentil(lista, 99), 2),
                    "promedio": round(sum(lista) / len(lista), 2),
                },
                "respuestas": {
                    "total": total,
                    "tasa4xxPct": round(errores_4xx / total * 100, 2) if total else 0.0,
                    "tasa5xxPct": round(errores_5xx / total * 100, 2) if total else 0.0,
                },
            }
        return resultado


def resetear_metricas_latencia():
    """Reinicia las métricas de latencia (para pruebas o reinicio periódico)."""
    with _METRICAS_LOCK:
        _METRICAS_LATENCIA.clear()
        _METRICAS_RESPUESTAS.clear()

# ═════════════════════════════════════════════════════════════════════════════

# ------------------------------------------------------------------ licencia de uso
APP_VERSION = "1.1.0"
# Identificador efímero: correlaciona salud HTTP y registros de un mismo proceso, sin identificar al cliente.
SERVER_INSTANCE_ID = secrets.token_hex(8)
LICENSE_PRODUCT = os.environ.get("LICENSE_PRODUCT", "NovaGest")
LICENSE_FILE = os.path.join(DATA, "license.key")
LICENSE_EXEMPT = {"/api/maintenance/status", "/api/health", "/api/license/status", "/api/license/activate", "/api/license/verify", "/api/license/request", "/api/legal"}
# Licencia por término (solicitud por WhatsApp, como en DrywallMaterialsCalculator):
# el cliente elige un plazo, envía sus datos por WhatsApp y recibe la clave firmada.
# Número destino configurable: LICENSE_WHATSAPP / NOVAGEST_WHATSAPP / WHATSAPP_NUMBER
# (solo dígitos, con código de país, ej. 5351234567). Si está vacío, las apps abren
# WhatsApp sin número fijo (el usuario elige el contacto), igual que la referencia.
LICENSE_WHATSAPP = re.sub(r"\D", "", os.environ.get("LICENSE_WHATSAPP") or os.environ.get("NOVAGEST_WHATSAPP") or os.environ.get("WHATSAPP_NUMBER") or "")
LICENSE_TERMS = [
    {"id": "DIA", "label": "1 día", "days": 1, "type": "FULL"},
    {"id": "SEMANA", "label": "1 semana", "days": 7, "type": "FULL"},
    {"id": "MES", "label": "1 mes", "days": 30, "type": "FULL"},
    {"id": "TRIMESTRE", "label": "3 meses", "days": 90, "type": "FULL"},
    {"id": "SEMESTRE", "label": "6 meses", "days": 180, "type": "FULL"},
    {"id": "ANIO", "label": "1 año", "days": 365, "type": "FULL"},
    {"id": "DOS_ANIOS", "label": "2 años", "days": 730, "type": "FULL"},
    {"id": "PERMANENTE", "label": "Permanente", "days": 0, "type": "LIFETIME"},
]


def license_term(term_id):
    """Devuelve el plazo pedido (o 1 mes por defecto)."""
    return next((t for t in LICENSE_TERMS if t["id"] == str(term_id or "").upper()), None) or LICENSE_TERMS[2]


def license_fmt_date(when=None):
    """Fecha en el mismo formato que «es-CU» de la Web: 12/10/2026, 9:27:10 p.m."""
    d = dt.datetime.fromtimestamp(int(when or now()))
    h12 = d.hour % 12 or 12
    ampm = "a.m." if d.hour < 12 else "p.m."
    return f"{d.day:02d}/{d.month:02d}/{d.year}, {h12}:{d.minute:02d}:{d.second:02d} {ampm}"


def license_request_message(client_name, device_id, term, product=None, version=None, when=None):
    """Texto de la solicitud de licencia (idéntico al que se envía por WhatsApp)."""
    t = term if isinstance(term, dict) else license_term(term)
    product, version = product or LICENSE_PRODUCT, version or APP_VERSION
    plazo = f"{t['label']} ({t['days']} días) · {t['type']}" if t["days"] else f"{t['label']} · {t['type']}"
    return "\n".join([
        f"Hola, solicito activar mi Licencia de {product}.",
        "",
        f"👤 Usuario: {str(client_name or '').strip()}",
        f"🆔 ID Dispositivo: {device_id}",
        f"📦 Producto: {product} v{version}",
        f"📅 Plan: {plazo}",
        f"🕒 Fecha Actual: {license_fmt_date(when)}",
    ])


def license_public_config():
    """Datos públicos para solicitar la licencia por WhatsApp (sin secretos)."""
    return {
        "product": LICENSE_PRODUCT,
        "version": APP_VERSION,
        "whatsapp": LICENSE_WHATSAPP,
        "terms": LICENSE_TERMS,
    }

# Quién puede modificar cada sección del estado compartido
WRITE = {
    "products": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ALMACENERO"},
    "services": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ALMACENERO"},
    "serviceJobs": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ALMACENERO"},
    "movements": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ALMACENERO", "VENDEDOR"},
    "priceHistory": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ALMACENERO"},
    "cuadres": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "CONTADOR"},
    "rates": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "CONTADOR"},
    "weekly": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO"},
    "settings": {"ADMINISTRADOR", "JEFE"},
    "warehouses": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ALMACENERO"},
    "warehouseEntries": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ALMACENERO"},
    "suppliers": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ALMACENERO"},
    "supplierReceipts": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ALMACENERO"},
    "customers": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "ALMACENERO", "VENDEDOR"},
    "credits": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "ALMACENERO", "VENDEDOR"},
    # Fichas de Costo y Controles IPV (módulo «Fichas de costo · IPV»)
    "fichas": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "CONTADOR"},
    "ipvControls": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "CONTADOR"},
    "surveys": set(ROLES),
    "audit": set(ROLES),
}
CLOSE_DAY = {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO"}
# Las descargas del estado también obedecen perfiles de solo lectura. Una sección que
# no llega al cliente se conserva sin cambios cuando este guarda su estado compartido.
READ = {
    "resetEpoch": set(ROLES),
    "products": set(ROLES),
    "services": set(ROLES),
    "serviceJobs": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "ALMACENERO", "VENDEDOR"},
    "movements": set(ROLES),
    "cuadres": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "CONTADOR", "AUDITOR", "ALMACENERO"},
    "audit": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "CONTADOR", "AUDITOR"},
    "rates": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "CONTADOR"},
    "priceHistory": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "CONTADOR", "AUDITOR", "ALMACENERO"},
    "weekly": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "CONTADOR", "AUDITOR"},
    "settings": {"ADMINISTRADOR", "JEFE"},
    "warehouses": set(ROLES),
    "warehouseEntries": set(ROLES),
    "suppliers": set(ROLES),
    "supplierReceipts": set(ROLES),
    "customers": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "ALMACENERO", "VENDEDOR"},
    "credits": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "ALMACENERO", "VENDEDOR"},
    "fichas": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "CONTADOR", "AUDITOR", "ALMACENERO"},
    "ipvControls": {"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "CONTADOR", "AUDITOR", "ALMACENERO"},
    "surveys": set(ROLES),
}
def state_for_role(state, role):
    """Devuelve únicamente secciones de estado visibles para el perfil autorizado."""
    if not isinstance(state, dict): return state
    return {key: value for key, value in state.items() if key not in READ or role in READ[key]}

def readable_state_sections(state, role):
    """Nombres de secciones legibles; incluye el contrato inicial antes del primer seed."""
    sections = state.keys() if isinstance(state, dict) else WRITE.keys()
    return sorted(key for key in sections if key not in READ or role in READ[key])

MOV_CORE = ("date", "productId", "type", "quantity", "unitPriceUsd", "unitCostUsd", "importedAmountUsd", "importedCommissionCup", "importBatchKey", "sourceSheet", "sourceRow", "sourceFormat", "sourceFile", "center", "domicilioCup", "deletedAt", "notes", "warehouseId")
WAREHOUSE_DEFAULT_ID = "w_principal"

os.makedirs(BACKUPS, exist_ok=True)


def _db_tiene_tablas(ruta):
    """¿El archivo es una base SQLite con al menos una tabla? (un archivo vacío no cuenta)."""
    try:
        if not os.path.exists(ruta) or os.path.getsize(ruta) == 0:
            return False
        con = sqlite3.connect(ruta, timeout=10)  # existe: no se crea nada
        try:
            return con.execute("SELECT 1 FROM sqlite_master WHERE type='table' LIMIT 1").fetchone() is not None
        finally:
            con.close()
    except sqlite3.Error:
        return False


def resolve_db_path(data_dir):
    """Base de datos de la instalación: data/novagest.db o, en instalaciones antiguas,
    data/cuadre.db. Si novagest.db existe pero está vacía (sin tablas; p. ej. la creó
    otra herramienta) y cuadre.db tiene datos, se sigue usando cuadre.db: así nunca se
    «pierden» de vista los datos de una instalación existente. La misma regla la usan
    tools/generate_license.py y el generador de licencias (license_studio.py)."""
    nueva = os.path.join(data_dir, "novagest.db")
    antigua = os.path.join(data_dir, "cuadre.db")
    if os.path.exists(antigua) and (not os.path.exists(nueva) or (not _db_tiene_tablas(nueva) and _db_tiene_tablas(antigua))):
        return antigua  # instalación existente: conserva su base de datos
    return nueva


DB_PATH = resolve_db_path(DATA)
# Conexión global para inicialización, backup y operaciones de arranque.
CON = sqlite3.connect(DB_PATH, timeout=30, check_same_thread=False)
CON.row_factory = sqlite3.Row
try:
    _m = CON.execute("PRAGMA journal_mode").fetchone()[0]
    if str(_m).lower() != "wal":
        CON.execute("PRAGMA journal_mode=WAL")
except sqlite3.OperationalError:
    pass
CON.execute("PRAGMA synchronous=NORMAL")
CON.execute("PRAGMA cache_size=-64000")
CON.execute("PRAGMA temp_store=MEMORY")
CON.execute("PRAGMA mmap_size=268435456")
CON.execute("PRAGMA foreign_keys=ON")
CON.commit()

# Lock solo para escritura (DML). Las lecturas usan conexión propia por hilo.
_write_lock = threading.Lock()
_lock = threading.RLock()  # Reentrante para permitir bloqueos anidados (_CHAIN_LOCK → _lock)
_thread_local = threading.local()


def db():
    """Devuelve una conexión SQLite propia por hilo con PRAGMA optimizados.

    Cada hilo tiene su propia conexión, así no hay lock global en lecturas.
    Las escrituras se serializan con _write_lock para evitar «database is locked».
    """
    con = getattr(_thread_local, "con", None)
    if con is None:
        con = sqlite3.connect(DB_PATH, timeout=30, check_same_thread=False)
        con.row_factory = sqlite3.Row
        try:
            modo = con.execute("PRAGMA journal_mode").fetchone()[0]
            if str(modo).lower() != "wal":
                con.execute("PRAGMA journal_mode=WAL")
        except sqlite3.OperationalError:
            pass
        con.execute("PRAGMA synchronous=NORMAL")
        con.execute("PRAGMA cache_size=-64000")
        con.execute("PRAGMA temp_store=MEMORY")
        con.execute("PRAGMA mmap_size=268435456")
        con.execute("PRAGMA foreign_keys=ON")
        _thread_local.con = con
    return con


_ESCRITURA_RE = re.compile(r"^\s*(INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER|BEGIN|COMMIT|ROLLBACK)\b", re.IGNORECASE)


def q(sql, args=(), one=False):
    """Ejecuta una consulta usando la conexión propia del hilo.

    Detecta automáticamente sentencias de escritura (INSERT/UPDATE/DELETE, etc.)
    y hace commit. Las lecturas no bloquean escrituras ni viceversa.
    """
    con = db()
    es_escritura = bool(_ESCRITURA_RE.match(sql or ""))
    if es_escritura:
        with _write_lock:
            cur = con.execute(sql, args)
            rows = cur.fetchall() if cur.description is not None else []
            con.commit()
    else:
        cur = con.execute(sql, args)
        rows = cur.fetchall() if cur.description is not None else []
    return (rows[0] if rows else None) if one else rows


def now():
    return int(time.time())


# ------------------------------------------------------------------ licencia de uso
def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def _b64url_decode(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def get_license_secret() -> bytes:
    # Prioridad: LICENSE_SECRET > LICENSE_KEY > BACKUP_KEY (variables de entorno).
    # En producción los secretos NUNCA deben viajar en archivos del disco.
    for env_key in ("LICENSE_SECRET", "LICENSE_KEY", "BACKUP_KEY"):
        v = os.environ.get(env_key)
        if not v:
            continue
        v = v.strip()
        try:
            raw = base64.urlsafe_b64decode(v + "=" * (-len(v) % 4))
            if len(raw) == 32:
                return raw
        except Exception:
            pass
        print(f"[SEGURIDAD] Usando secreto de licencia desde variable de entorno {env_key}.", flush=True)
        return v.encode()
    # Fallback solo para compatibilidad con instalaciones existentes: Advertencia clara.
    if os.path.exists(LICENSE_FILE):
        print(f"[ADVERTENCIA] Secreto de licencia leído desde archivo {LICENSE_FILE}. "
              f"Configure LICENSE_SECRET/LICENSE_KEY/BACKUP_KEY como variable de entorno para producción.", flush=True)
        try:
            data = open(LICENSE_FILE, "rb").read().strip()
        except OSError as exc:
            raise RuntimeError("No se puede leer el secreto persistente de licencia") from exc
        try:
            raw = base64.urlsafe_b64decode(data + b"=" * (-len(data) % 4))
            if len(raw) == 32:
                return raw
        except Exception:
            pass
        if not data:
            raise RuntimeError("El archivo de secreto de licencia está vacío")
        return data
    # Generar nuevo secreto solo si puede persistirse; nunca firmar con una clave efímera.
    print(f"[ADVERTENCIA] Generando nuevo secreto de licencia (no hay LICENSE_* ni archivo). "
          f"Configure LICENSE_SECRET como variable de entorno para producción.", flush=True)
    os.makedirs(DATA, exist_ok=True)
    secret = secrets.token_bytes(32)
    try:
        with open(LICENSE_FILE, "xb") as f:
            f.write(base64.urlsafe_b64encode(secret))
        os.chmod(LICENSE_FILE, 0o600)
    except FileExistsError:
        return get_license_secret()
    except OSError as exc:
        raise RuntimeError("No se puede guardar el secreto de licencia en DATA_DIR") from exc
    return secret


def get_license_ecc_keys():
    """Obtiene el par de claves ECDSA P-256 (o solo la clave pública en servidores cliente) para licencias `NG2-`."""
    return tls_ecc.ensure_ecc_signing_keypair(DATA, prefix="license-ecc")


def create_license_token_ecc(payload: dict) -> str:
    """Emite una clave de licencia asimétrica de curva elíptica `NG2-<payload>.<firma_ecdsa_p256>`."""
    priv, _pub = get_license_ecc_keys()
    if priv is None:
        raise RuntimeError("Este nodo solo posee la clave pública de verificación y no puede emitir licencias ECDSA.")
    return "NG2-" + tls_ecc.ecdsa_sign_token(payload, priv, domain="NOVAGEST-LIC-V2")


def sign_license_payload(payload_b64: str) -> str:
    secret = get_license_secret()
    sig = hmac.new(secret, payload_b64.encode(), hashlib.sha256).digest()
    return _b64url_encode(sig)


def create_license_token(payload: dict, use_ecc: bool = False) -> str:
    if use_ecc or os.environ.get("LICENSE_USE_ECC", "0") == "1":
        return create_license_token_ecc(payload)
    # payload debe ser serializable
    json_bytes = json.dumps(payload, separators=(",", ":"), ensure_ascii=False, sort_keys=True).encode()
    b64 = _b64url_encode(json_bytes)
    sig = sign_license_payload(b64)
    return f"{b64}.{sig}"


def verify_license_token(token: str):
    try:
        if not token:
            return None
        t = token.strip().replace(" ", "").replace("\n", "").replace("\r", "").replace("\t", "")
        # Licencias asimétricas de Curva Elíptica ECDSA P-256 (NG2-)
        if t.upper().startswith("NG2-"):
            raw_ng2 = t[4:]
            _priv, pub = get_license_ecc_keys()
            return tls_ecc.ecdsa_verify_token(raw_ng2, pub, domain="NOVAGEST-LIC-V2")

        # Licencias clásicas compatibles (NG- / CP-)
        for pref in ("NG-", "CP-"):
            if t.upper().startswith(pref):
                t = t[len(pref):]
                break
        if "." not in t:
            if len(t) > 50:
                b64_part = t[:-43]
                sig_part = t[-43:]
                t = f"{b64_part}.{sig_part}"
            else:
                return None
        if "." not in t:
            return None
        b64, sig = t.rsplit(".", 1)
        def clean_b64url(s):
            return "".join(c for c in s if c.isalnum() or c in "-_")
        b64 = clean_b64url(b64)
        sig = clean_b64url(sig)
        if not b64 or not sig:
            return None
        expected = sign_license_payload(b64)
        if not hmac.compare_digest(expected, sig):
            return None
        payload_json = _b64url_decode(b64)
        payload = json.loads(payload_json)
        return payload
    except Exception:
        return None


def format_license_key(token: str) -> str:
    # Formato legible: conserva prefijos NG2-, NG- o CP- intactos
    try:
        raw = token.strip()
        if raw.upper().startswith(("NG2-", "NG-", "CP-")):
            return raw
        return f"NG-{raw}"
    except Exception:
        return token


def format_license_pretty(token: str) -> str:
    try:
        raw = token.strip()
        pref_out = "NG-"
        for pref in ("NG2-", "NG-", "CP-"):
            if raw.upper().startswith(pref):
                pref_out = "NG2-" if pref == "NG2-" else "NG-"
                raw = raw[len(pref):]
                break
        def group(s):
            return " ".join(s[i:i+4] for i in range(0, len(s), 4))
        if "." in raw:
            b64, sig = raw.split(".", 1)
            return f"{pref_out}{group(b64)} . {group(sig)}"
        return pref_out + group(raw)
    except Exception:
        return token


def generate_license_payload(client_name="NovaGest", product=None, license_type="FULL", days=365, max_users=20, max_devices=10, features=None, license_id=None):
    product = product or LICENSE_PRODUCT
    issued = now()
    expires = 0 if str(days).upper() in ("0", "NEVER", "LIFETIME", "PERMANENTE") else issued + int(days) * 86400
    return {
        "license_id": license_id or secrets.token_hex(8).upper(),
        "client_name": client_name,
        "product": product,
        "type": license_type,
        "issued_at": issued,
        "expires_at": expires,
        "max_users": int(max_users),
        "max_devices": int(max_devices),
        "features": features or ["*"],
        "version": 1,
    }


def get_active_license_info():
    try:
        rows = q("SELECT * FROM licenses WHERE active=1 ORDER BY expires_at DESC, issued_at DESC")
    except Exception:
        rows = []
    ts = now()
    for r in rows:
        exp = r["expires_at"]
        if exp != 0 and exp < ts:
            continue
        payload = verify_license_token(r["key"])
        # Permitir licencias TRIAL- legacy sin firma si no expiraron
        if not payload and not str(r["key"]).startswith("TRIAL-"):
            # Firma inválida, posible cambio de secreto -> invalida
            continue
        # Si tiene payload, valida expiración del payload también
        if payload:
            p_exp = payload.get("expires_at", 0)
            if p_exp != 0 and p_exp < ts:
                continue
        # Actualiza last_verified
        try:
            q("UPDATE licenses SET last_verified=? WHERE id=?", (ts, r["id"]))
        except Exception:
            pass
        return {
            "valid": True,
            "db_row": dict(r),
            "payload": payload or {
                "client_name": r["client_name"],
                "product": r["product"],
                "type": r["type"],
                "issued_at": r["issued_at"],
                "expires_at": r["expires_at"],
                "max_users": r["max_users"],
                "max_devices": r["max_devices"],
                "features": json.loads(r["features"] or '["*"]'),
                "license_id": r["key"][:16],
            },
        }
    return {"valid": False, "reason": "No hay licencia activa válida", "db_row": None, "payload": None}


def check_license_active():
    info = get_active_license_info()
    if info["valid"]:
        return info
    return {"valid": False, "reason": info.get("reason", "Licencia no válida"), "db_row": None, "payload": None}


# ------------------------------------------------------------------ solicitudes de licencia
LICENSE_REQUEST_STATUS = ("pendiente", "atendida", "descartada")


def license_request_public(row, with_message=True):
    """Solicitud lista para el panel de gestión (Web/Android)."""
    if not row:
        return None
    r = dict(row)
    data = {
        "id": r["id"],
        "clientName": r["client_name"],
        "deviceId": r["device_id"],
        "deviceInfo": r["device_info"],
        "product": r["product"],
        "version": r["version"],
        "term": r["term"],
        "termLabel": r["term_label"],
        "type": r["license_type"],
        "days": r["days"],
        "phone": r["phone"] or "",
        "channel": r["channel"] or "web",
        "status": r["status"] or "pendiente",
        "createdAt": r["created_at"],
        "handledAt": r["handled_at"],
        "handledBy": r["handled_by"],
        "licenseId": r["license_id"],
        "licensePreview": r["license_preview"],
        "ip": r["ip"],
        "createdText": license_fmt_date(r["created_at"]),
    }
    if with_message:
        data["message"] = r["message"] or license_request_message(r["client_name"], r["device_id"], r["term"] or "MES", r["product"], r["version"], r["created_at"])
    return data


def license_request_counts():
    rows = q("SELECT status, COUNT(*) as c FROM license_requests GROUP BY status")
    counts = {s: 0 for s in LICENSE_REQUEST_STATUS}
    for r in rows:
        counts[r["status"] if r["status"] in counts else "pendiente"] += int(r["c"] or 0)
    counts["total"] = sum(counts.values())
    return counts


def license_requests_list(status=None, limit=100):
    limit = max(1, min(int(limit or 100), 500))
    if status and status in LICENSE_REQUEST_STATUS:
        rows = q("SELECT * FROM license_requests WHERE status=? ORDER BY created_at DESC, id DESC LIMIT ?", (status, limit))
    else:
        rows = q("SELECT * FROM license_requests ORDER BY CASE status WHEN 'pendiente' THEN 0 ELSE 1 END, created_at DESC, id DESC LIMIT ?", (limit,))
    return [license_request_public(r) for r in rows]


def register_license_request(b, ip="", user_agent=""):
    """Guarda una solicitud de licencia (Web o Android). Devuelve la fila creada."""
    name = str(b.get("client_name") or b.get("clientName") or b.get("name") or b.get("usuario") or "").strip()[:120]
    if not name:
        raise ValueError("Indique el nombre o la empresa que solicita la licencia.")
    term = license_term(b.get("term") or b.get("term_id") or b.get("plan"))
    device_id = str(b.get("device_id") or b.get("deviceId") or "").strip()[:120] or ip
    device_info = str(b.get("device_info") or b.get("deviceInfo") or user_agent or "")[:300]
    phone = re.sub(r"[^\d+]", "", str(b.get("phone") or b.get("telefono") or ""))[:24]
    channel = str(b.get("channel") or ("android" if "Android" in device_info else "web")).strip().lower()[:20] or "web"
    product = str(b.get("product") or LICENSE_PRODUCT).strip()[:60]
    version = str(b.get("version") or APP_VERSION).strip()[:20]
    ts = now()
    message = str(b.get("message") or "").strip()[:2000] or license_request_message(name, device_id, term, product, version, ts)
    # Evita duplicados si el usuario pulsa dos veces «Solicitar por WhatsApp» con los mismos datos.
    dup = q("SELECT * FROM license_requests WHERE device_id=? AND client_name=? AND term=? AND status='pendiente' ORDER BY id DESC LIMIT 1",
            (device_id, name, term["id"]), one=True)
    if dup and ts - int(dup["created_at"] or 0) < 180:
        return dup, True
    q("INSERT INTO license_requests(client_name, device_id, device_info, product, version, term, term_label, license_type, days, phone, message, channel, ip, status, created_at) "
      "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'pendiente',?)",
      (name, device_id, device_info, product, version, term["id"], term["label"], term["type"], term["days"], phone, message, channel, ip, ts))
    row = q("SELECT * FROM license_requests WHERE device_id=? AND client_name=? AND term=? ORDER BY id DESC LIMIT 1", (device_id, name, term["id"]), one=True)
    return row, False


# ------------------------------------------------------------------ contraseñas
# H2 (auditoría 2026): OWASP recomienda >= 600 000 iteraciones de PBKDF2-SHA256.
PW_ITERS = int(os.environ.get("PW_ITERS", "600000"))


def hash_pw(pw, iters=None):
    iters = iters or PW_ITERS
    salt = secrets.token_hex(16)
    h = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt.encode(), iters).hex()
    return f"pbkdf2${iters}${salt}${h}"


def pw_needs_rehash(stored):
    """True si el hash guardado usa menos iteraciones que las vigentes (rehash en login)."""
    try:
        return int(str(stored).split("$")[1]) < PW_ITERS
    except Exception:
        return False


def check_pw(pw, stored):
    try:
        _, iters, salt, h = stored.split("$")
        return hmac.compare_digest(hashlib.pbkdf2_hmac("sha256", pw.encode(), salt.encode(), int(iters)).hex(), h)
    except Exception:
        return False


def pw_policy(pw):
    if len(pw or "") < 8: return "La contraseña debe tener al menos 8 caracteres."
    if len(pw) > 128: return "La contraseña no puede superar 128 caracteres."
    if not re.search(r"\d", pw): return "La contraseña debe incluir un número."
    if not re.search(r"[A-Z]", pw): return "La contraseña debe incluir una mayúscula."
    return None


# ------------------------------------------------------------------ TOTP (RFC 6238)
def totp_at(secret, step):
    key = base64.b32decode(secret + "=" * (-len(secret) % 8))
    d = hmac.new(key, struct.pack(">Q", step), hashlib.sha1).digest()
    o = d[-1] & 0x0F
    return f"{(struct.unpack('>I', d[o:o + 4])[0] & 0x7FFFFFFF) % 1_000_000:06d}"


def totp_verify(secret, code, last_step=0):
    code = re.sub(r"\D", "", str(code or ""))
    if len(code) != 6: return None
    cur = int(time.time() // 30)
    for s in (cur - 1, cur, cur + 1):
        if s > last_step and hmac.compare_digest(totp_at(secret, s), code):
            return s
    return None


# ------------------------------------------------------------------ esquema
def init_db():
    CON.executescript("""
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY, username TEXT UNIQUE COLLATE NOCASE, display_name TEXT, email TEXT,
      role TEXT, active INTEGER DEFAULT 1, pw_hash TEXT, question TEXT, answer_hash TEXT,
      totp_secret TEXT, totp_pending TEXT, totp_enabled INTEGER DEFAULT 0, totp_last INTEGER DEFAULT 0,
      recovery TEXT DEFAULT '[]', created_at INTEGER, last_login INTEGER, pw_changed INTEGER);
    CREATE TABLE IF NOT EXISTS sessions(
      id TEXT PRIMARY KEY, token_hash TEXT UNIQUE, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      created INTEGER, last_seen INTEGER, ip TEXT, ua TEXT);
    CREATE TABLE IF NOT EXISTS app_state(id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER, data TEXT, updated_at INTEGER, updated_by TEXT);
    CREATE TABLE IF NOT EXISTS closed_days(date TEXT PRIMARY KEY, closed_by TEXT, closed_at INTEGER, note TEXT, snapshot TEXT);
    CREATE TABLE IF NOT EXISTS audit(
      id INTEGER PRIMARY KEY, ts INTEGER, user TEXT, action TEXT, details TEXT, ip TEXT,
      prev TEXT, hash TEXT);
    CREATE TABLE IF NOT EXISTS fails(k TEXT PRIMARY KEY, n INTEGER, until INTEGER);
    CREATE TABLE IF NOT EXISTS licenses(
      id INTEGER PRIMARY KEY,
      key TEXT UNIQUE,
      client_name TEXT,
      product TEXT,
      type TEXT,
      issued_at INTEGER,
      expires_at INTEGER,
      max_users INTEGER DEFAULT 10,
      max_devices INTEGER DEFAULT 5,
      features TEXT DEFAULT '[\"*\"]',
      active INTEGER DEFAULT 1,
      created_by TEXT,
      created_at INTEGER,
      last_verified INTEGER,
      metadata TEXT);
    CREATE TABLE IF NOT EXISTS license_activations(
      id INTEGER PRIMARY KEY,
      license_key TEXT,
      license_id INTEGER REFERENCES licenses(id) ON DELETE CASCADE,
      device_id TEXT,
      device_info TEXT,
      ip TEXT,
      activated_at INTEGER,
      last_seen INTEGER,
      active INTEGER DEFAULT 1);
    CREATE TABLE IF NOT EXISTS license_requests(
      id INTEGER PRIMARY KEY,
      client_name TEXT,
      device_id TEXT,
      device_info TEXT,
      product TEXT,
      version TEXT,
      term TEXT,
      term_label TEXT,
      license_type TEXT,
      days INTEGER,
      phone TEXT,
      message TEXT,
      channel TEXT,
      ip TEXT,
      status TEXT DEFAULT 'pendiente',
      handled_at INTEGER,
      handled_by TEXT,
      license_id INTEGER,
      license_preview TEXT,
      created_at INTEGER);
    CREATE INDEX IF NOT EXISTS license_requests_status ON license_requests(status, created_at DESC);
    CREATE TABLE IF NOT EXISTS schema_migrations(name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS state_records(
        section TEXT NOT NULL,
        rid TEXT NOT NULL,
        ver INTEGER NOT NULL,
        deleted INTEGER NOT NULL DEFAULT 0,
        hash TEXT,
        PRIMARY KEY(section, rid));
    CREATE INDEX IF NOT EXISTS state_records_ver ON state_records(ver);
    -- Índices de rendimiento para consultas frecuentes del mostrador (IN-01)
    -- NOTA: los índices sobre tablas creadas en financiero.init_db() (movements, products, cuadres)
    -- se crean después de esa llamada (ver líneas posteriores).
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_last_seen ON sessions(last_seen);
    CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit(ts);
    CREATE INDEX IF NOT EXISTS idx_audit_user ON audit(user);
    CREATE INDEX IF NOT EXISTS idx_audit_action ON audit(action);
    CREATE INDEX IF NOT EXISTS idx_closed_days_date ON closed_days(date);
    CREATE TABLE IF NOT EXISTS print_log(
        id INTEGER PRIMARY KEY,
        ts INTEGER,
        user TEXT,
        sale_id TEXT,
        code TEXT,
        width INTEGER,
        kind TEXT,
        copies INTEGER,
        ip TEXT
    );
    CREATE TABLE IF NOT EXISTS audit_anchors(
        id INTEGER PRIMARY KEY,
        ts INTEGER,
        head TEXT,
        lineas INTEGER,
        user TEXT,
        ip TEXT,
        firma TEXT,
        nota TEXT,
        tsa_ts INTEGER,
        tsa_url TEXT,
        tsa_sha256 TEXT,
        tsa_estado TEXT,
        tsa_detalle TEXT,
        tsa_token TEXT);
    CREATE TABLE IF NOT EXISTS legal_info(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT, updated_at INTEGER, updated_by TEXT);
    CREATE TABLE IF NOT EXISTS rate_hits(k TEXT PRIMARY KEY, hits TEXT);
    """)
    CON.commit()
    CON.executescript("""
    CREATE TABLE IF NOT EXISTS operation_control(id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER NOT NULL DEFAULT 0, reason TEXT DEFAULT '', updated_by TEXT DEFAULT '', updated_at INTEGER DEFAULT 0);
    INSERT OR IGNORE INTO operation_control(id) VALUES(1);
    CREATE TABLE IF NOT EXISTS maintenance_plan(id INTEGER PRIMARY KEY CHECK(id=1), starts INTEGER NOT NULL, ends INTEGER NOT NULL, message TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS maintenance_ack(user_id INTEGER NOT NULL, username TEXT NOT NULL, notice_id TEXT NOT NULL, ack_at INTEGER NOT NULL, PRIMARY KEY(user_id,notice_id));
    CREATE TABLE IF NOT EXISTS critical_requests(id TEXT PRIMARY KEY, kind TEXT NOT NULL, target TEXT NOT NULL, label TEXT NOT NULL, requester TEXT NOT NULL, approver TEXT, expires INTEGER NOT NULL, consumed INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS rehearsal_results(name TEXT PRIMARY KEY, digest TEXT NOT NULL, tested_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS health_events(id INTEGER PRIMARY KEY, code TEXT NOT NULL, active INTEGER NOT NULL, observed_at INTEGER NOT NULL, message TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS device_reports(session_id TEXT PRIMARY KEY, client_version TEXT, state_version INTEGER, pending INTEGER, reported_at INTEGER);
    """)
    financiero.init_db(CON)  # tablas fin_* del módulo económico-financiero

    # Crear índices de rendimiento sobre las tablas fin_* creadas por financiero.init_db().
    # (Antes se intentaban índices sobre movements/products/cuadres, que son estado JSON
    # y no tablas SQL: solo producían 8 avisos en cada arranque.)
    _indices_post_init = [
        ("idx_fin_asientos_fecha", "CREATE INDEX IF NOT EXISTS idx_fin_asientos_fecha ON fin_asientos(fecha)"),
        ("idx_fin_asientos_origen_ref", "CREATE INDEX IF NOT EXISTS idx_fin_asientos_origen_ref ON fin_asientos(origen_ref)"),
        ("idx_fin_lineas_asiento", "CREATE INDEX IF NOT EXISTS idx_fin_lineas_asiento ON fin_lineas(asiento_id)"),
        ("idx_fin_lineas_cuenta", "CREATE INDEX IF NOT EXISTS idx_fin_lineas_cuenta ON fin_lineas(cuenta_id)"),
        ("idx_fin_lineas_centro", "CREATE INDEX IF NOT EXISTS idx_fin_lineas_centro ON fin_lineas(centro_id)"),
    ]
    for _nombre, _sql in _indices_post_init:
        try:
            CON.execute(_sql)
        except sqlite3.OperationalError as _e:
            print(f"[AVISO] No se pudo crear índice {_nombre}: {_e}", flush=True)
    CON.commit()

    legacy_auditoria = migrar_auditoria()
    encadenar_auditoria(legacy_auditoria)
    migrar_anclajes()
    # No se activa ninguna licencia durante el arranque. La primera activación
    # debe llegar explícitamente a /api/license/activate con una clave válida.
    if not q("SELECT 1 FROM users LIMIT 1", one=True):
        # Inicio seguro por defecto: solo se crean usuarios demo cuando se habilitan
        # explícitamente para pruebas locales; producción requiere una clave inicial.
        if os.environ.get("NOVAGEST_DEMO_USERS", "0") != "1":
            admin_pw = os.environ.get("NOVAGEST_ADMIN_PASSWORD", "")
            if len(admin_pw) < 10:
                raise SystemExit("NOVAGEST_DEMO_USERS=0 exige NOVAGEST_ADMIN_PASSWORD (mín. 10 caracteres) para crear el primer administrador.")
            q("INSERT INTO users(username,display_name,email,role,pw_hash,question,answer_hash,created_at,pw_changed) VALUES(?,?,?,?,?,?,?,?,?)",
              (os.environ.get("NOVAGEST_ADMIN_USER", "admin"), "Administrador", "", "ADMINISTRADOR", hash_pw(admin_pw), "", "", now(), now()))
            audit(None, "BOOTSTRAP", "Administrador inicial creado desde el entorno (sin usuarios de demostración)")
            print("[SEGURIDAD] Sin usuarios demo: administrador creado desde NOVAGEST_ADMIN_PASSWORD.", flush=True)
            demo = []
        else:
            print("[SEGURIDAD] Usuarios de demostración creados (SOLO pruebas locales): cambie las contraseñas o use NOVAGEST_DEMO_USERS=0 en producción.", flush=True)
            demo = [("admin", "Yosvany Hernández", "admin@novagest.app", "ADMINISTRADOR", "Admin123!"),
                ("jefe", "Jefe de Tienda", "jefe@novagest.app", "JEFE", "Jefe123!"),
                ("economico", "Área Económica", "economia@novagest.app", "ECONOMICO", "Eco123!"),
                ("almacenero", "Almacén Central", "almacen@novagest.app", "ALMACENERO", "Alma123!"),
                ("supervisor", "Supervisor de Pruebas", "supervisor@novagest.app", "SUPERVISOR", "Super123!!"),
                ("contador", "Contabilidad de Pruebas", "contador@novagest.app", "CONTADOR", "Contador123!"),
                ("auditor", "Auditor de Pruebas", "auditor@novagest.app", "AUDITOR", "Auditor123!"),
                ("vendedor", "Vendedor de Pruebas", "vendedor@novagest.app", "VENDEDOR", "Vende123!!")]
        for u, n, e, r, p in demo:
            q("INSERT INTO users(username,display_name,email,role,pw_hash,question,answer_hash,created_at,pw_changed) VALUES(?,?,?,?,?,?,?,?,?)",
              (u, n, e, r, hash_pw(p), "¿Ciudad de la tienda?", hash_pw("pinar"), now(), now()))
        audit(None, "BOOTSTRAP", "Usuarios iniciales creados (cambie las contraseñas de demostración)")
    # Al habilitar DEMO_USERS en una base de pruebas ya existente, agregar solo las cuentas
    # de prueba faltantes. Nunca cambiar contraseñas ni roles de usuarios ya creados.
    if os.environ.get("NOVAGEST_DEMO_USERS", "0") == "1":
        cuentas_demo_adicionales = [
            ("supervisor", "Supervisor de Pruebas", "supervisor@novagest.app", "SUPERVISOR", "Super123!!"),
            ("contador", "Contabilidad de Pruebas", "contador@novagest.app", "CONTADOR", "Contador123!"),
            ("auditor", "Auditor de Pruebas", "auditor@novagest.app", "AUDITOR", "Auditor123!"),
            ("vendedor", "Vendedor de Pruebas", "vendedor@novagest.app", "VENDEDOR", "Vende123!!"),
        ]
        for u, nombre, correo, rol_demo, clave_demo in cuentas_demo_adicionales:
            if not q("SELECT 1 FROM users WHERE username=? COLLATE NOCASE", (u,), one=True):
                q("INSERT INTO users(username,display_name,email,role,pw_hash,question,answer_hash,created_at,pw_changed) VALUES(?,?,?,?,?,?,?,?,?)",
                  (u, nombre, correo, rol_demo, hash_pw(clave_demo), "¿Ciudad de la tienda?", hash_pw("pinar"), now(), now()))
                audit(None, "BOOTSTRAP_DEMO_USER", f"Cuenta demo local creada para el rol {rol_demo}")
    if not q("SELECT 1 FROM app_state", one=True):
        q("INSERT INTO app_state(id,version,data,updated_at) VALUES(1,0,NULL,?)", (now(),))


# ------------------------------------------------------------------ auditoría encadenada (S-01)
# Cada línea del registro de seguridad guarda el hash de la anterior. Si alguien cambia o
# borra una fila por detrás (SQLite, copia manipulada), la cadena deja de cuadrar y el aviso
# aparece en la pantalla de Seguridad. El hash no esconde nada: es una huella SHA-256 de los
# datos de la línea más el hash anterior, en orden de `id`.
_CHAIN_LOCK = threading.Lock()


def _hash_auditoria(prev, ts, user, action, details, ip):
    """Huella SHA-256 de una línea de auditoría encadenada a la anterior."""
    base = "\x1f".join([prev or "", str(ts or 0), user or "", action or "", details or "", ip or ""])
    return hashlib.sha256(base.encode("utf-8")).hexdigest()


def migrar_auditoria():
    """Añade las columnas `prev` y `hash` a bases de datos creadas antes de S-01."""
    columnas = {r["name"] for r in q("PRAGMA table_info(audit)")}
    with _lock:
        if "prev" not in columnas:
            CON.execute("ALTER TABLE audit ADD COLUMN prev TEXT")
        if "hash" not in columnas:
            CON.execute("ALTER TABLE audit ADD COLUMN hash TEXT")
        CON.commit()
    return "prev" not in columnas and "hash" not in columnas


def encadenar_auditoria(legacy_detectado=False):
    """Migración conservadora: solo un registro enteramente anterior al encadenado.

    Un historial mixto puede indicar un daño; no se reescribe automáticamente.
    La reserva del escritor SQLite abarca lectura y cambios, incluso entre procesos.
    """
    with _CHAIN_LOCK, _lock:
        try:
            CON.execute("BEGIN IMMEDIATE")
            filas = CON.execute("SELECT id, ts, user, action, details, ip, prev, hash FROM audit ORDER BY id").fetchall()
            con_hash = sum(bool(f["hash"]) for f in filas)
            if filas and not con_hash and not legacy_detectado:
                CON.rollback()
                print("[SEGURIDAD] Auditoría sin hashes con columnas existentes: no se modificó; preserve evidencia y revise la cadena.", flush=True)
                return 0
            if con_hash and con_hash != len(filas):
                CON.rollback()
                print("[SEGURIDAD] Auditoría con hashes ausentes en historial mixto: no se modificó; preserve evidencia y revise la cadena.", flush=True)
                return 0
            if con_hash:
                CON.commit()
                return 0
            prev, cambios = "", []
            for fila in filas:
                h = _hash_auditoria(prev, fila["ts"], fila["user"], fila["action"], fila["details"], fila["ip"])
                cambios.append((prev, h, fila["id"]))
                prev = h
            if cambios:
                CON.executemany("UPDATE audit SET prev=?, hash=? WHERE id=?", cambios)
            CON.commit()
            return len(cambios)
        except Exception:
            CON.rollback()
            raise


def audit(user, action, details="", ip=""):
    """Añade una línea al registro de seguridad, encadenada a la anterior."""
    with _CHAIN_LOCK:
        with _lock:
            # El bloqueo de Python solo protege este proceso. Reservar el escritor de
            # SQLite ANTES de leer la cabeza evita que dos procesos enlacen a la misma.
            try:
                CON.execute("BEGIN IMMEDIATE")
                ultima = CON.execute("SELECT hash FROM audit ORDER BY id DESC LIMIT 1").fetchone()
                prev = (ultima["hash"] if ultima else "") or ""
                ts = now()
                h = _hash_auditoria(prev, ts, user, action, details, ip)
                CON.execute("INSERT INTO audit(ts,user,action,details,ip,prev,hash) VALUES(?,?,?,?,?,?,?)",
                            (ts, user, action, details, ip, prev, h))
                CON.commit()
            except Exception:
                CON.rollback()
                raise


def verificar_auditoria(desde=1, hasta=None):
    """Recorre la cadena y devuelve el resultado de la comprobación.

    Devuelve `ok`, el número de líneas revisadas, el `head` (último hash) y, si algo no
    cuadra, la primera línea rota con el motivo: `hash` (datos cambiados) o `enlace`
    (falta o sobra una línea en medio).
    """
    filas = q("SELECT id, ts, user, action, details, ip, prev, hash FROM audit ORDER BY id")
    prev = ""
    revisadas = 0
    for fila in filas:
        if hasta is not None and fila["id"] > hasta:
            break
        if fila["id"] < desde:
            prev = fila["hash"] or ""
            continue
        revisadas += 1
        esperado = _hash_auditoria(prev, fila["ts"], fila["user"], fila["action"], fila["details"], fila["ip"])
        if (fila["prev"] or "") != (prev or ""):
            return {"ok": False, "checked": revisadas, "brokenAt": fila["id"], "reason": "enlace",
                    "detail": "la línea no apunta al hash de la anterior", "head": prev, "total": len(filas)}
        if esperado != (fila["hash"] or ""):
            return {"ok": False, "checked": revisadas, "brokenAt": fila["id"], "reason": "hash",
                    "detail": "los datos de la línea no coinciden con su hash", "head": prev, "total": len(filas)}
        prev = fila["hash"] or ""
    return {"ok": True, "checked": revisadas, "brokenAt": None, "reason": "", "detail": "",
            "head": prev, "total": len(filas)}


def public_user(r):
    return {"id": r["id"], "username": r["username"], "displayName": r["display_name"], "email": r["email"],
            "role": r["role"], "active": bool(r["active"]), "totpEnabled": bool(r["totp_enabled"]),
            "lastLogin": r["last_login"], "createdAt": r["created_at"], "securityQuestion": r["question"]}


# ------------------------------------------------------------------ copias cifradas
def _backup_aead_key():
    """Clave AES-256 independiente de las licencias, estable entre reinicios."""
    configured = os.environ.get("BACKUP_KEY", "").strip()
    if configured:
        material = configured.encode()
    else:
        path = os.path.join(DATA, "backup-aead.key")
        os.makedirs(DATA, exist_ok=True)
        if not os.path.exists(path):
            try:
                with open(path, "xb") as f:
                    f.write(secrets.token_bytes(32))
                os.chmod(path, 0o600)
            except FileExistsError:
                pass
        try:
            material = open(path, "rb").read()
        except OSError as exc:
            raise RuntimeError("No se puede leer la clave persistente de copias") from exc
        if len(material) < 32:
            raise RuntimeError("La clave persistente de copias está dañada")
    return hashlib.sha256(b"novagest-backup-gcm-v2\0" + material).digest()


def _backup_aead_key_legacy():
    """Clave histórica usada por NGGCM1 antes de separar los secretos."""
    return hashlib.sha256(b"novagest-backup-gcm" + get_license_secret()).digest()


def cifrar_copia(datos: bytes) -> bytes:
    """Copia nueva: b'NGGCM1' + nonce(12) + AES-256-GCM. Cifrado autenticado (AEAD)."""
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    nonce = os.urandom(12)
    return b"NGGCM1" + nonce + AESGCM(_backup_aead_key()).encrypt(nonce, datos, None)


def descifrar_copia(blob: bytes) -> bytes:
    """Acepta el formato nuevo (NGGCM1/AES-GCM) y el legado (Fernet/AES-CBC+HMAC)."""
    if blob[:6] == b"NGGCM1":
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        try:
            return AESGCM(_backup_aead_key()).decrypt(blob[6:18], blob[18:], None)
        except Exception:
            # Migración transparente de copias cifradas con la clave de licencia.
            return AESGCM(_backup_aead_key_legacy()).decrypt(blob[6:18], blob[18:], None)
    return fernet().decrypt(blob)


def cifrar_dato_bancario(datos: bytes) -> bytes:
    """Cifra un registro financiero sensible con clave derivada y AES-GCM autenticado."""
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    key = hashlib.sha256(b"novagest-bank-record-v1\\0" + _backup_aead_key()).digest()
    nonce = os.urandom(12)
    return b"NGBANK1" + nonce + AESGCM(key).encrypt(nonce, datos, b"fin-bank-record:v1")


def descifrar_dato_bancario(blob: bytes) -> bytes:
    """Abre solo registros NGBANK1; no hay fallback de cifrado sin autenticación."""
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    if not isinstance(blob, (bytes, bytearray)) or bytes(blob[:7]) != b"NGBANK1" or len(blob) < 35:
        raise ValueError("Formato de registro bancario cifrado inválido")
    key = hashlib.sha256(b"novagest-bank-record-v1\\0" + _backup_aead_key()).digest()
    return AESGCM(key).decrypt(bytes(blob[7:19]), bytes(blob[19:]), b"fin-bank-record:v1")


def fernet():
    from cryptography.fernet import Fernet
    key = os.environ.get("BACKUP_KEY")
    if not key:
        kp = os.path.join(DATA, "backup.key")
        if not os.path.exists(kp):
            with open(kp, "wb") as f: f.write(Fernet.generate_key())
            os.chmod(kp, 0o600)
        key = open(kp, "rb").read().strip()
    return Fernet(key)


def make_backup(kind="auto", user="sistema"):
    st = q("SELECT version,data FROM app_state WHERE id=1", one=True)
    payload = {
        "createdAt": now(), "kind": kind, "version": st["version"],
        "state": guarda.sanear(json.loads(st["data"])) if st["data"] else None,
        "closedDays": [dict(r) for r in q("SELECT * FROM closed_days")],
        "users": [dict(r) for r in q("SELECT * FROM users")],
        "licenses": [dict(r) for r in q("SELECT * FROM licenses")],
        "licenseActivations": [dict(r) for r in q("SELECT * FROM license_activations")],
        "finAccounts": [dict(r) for r in q("SELECT * FROM fin_cuentas")],
        "finCenters": [dict(r) for r in q("SELECT * FROM fin_centros")],
        "finEntries": [dict(r) for r in q("SELECT * FROM fin_asientos")],
        "finLines": [dict(r) for r in q("SELECT * FROM fin_lineas")],
        "finMetrics": [dict(r) for r in q("SELECT * FROM fin_metricas")],
        "finQr": [dict(r) for r in q("SELECT * FROM fin_qr")],
        "finBankRefs": [{**dict(r), "payload": base64.b64encode(bytes(r["payload"])).decode("ascii")}
                         for r in q("SELECT id,kind,payload,created_at,created_by FROM fin_bank_refs")],
        "finRecurring": [dict(r) for r in q("SELECT * FROM fin_recurrentes")],
        "finBudgets": [dict(r) for r in q("SELECT * FROM fin_presupuestos")],
        "finProfile": [dict(r) for r in q("SELECT * FROM fin_perfil")],
    }
    # `allow_nan=False`: una copia que no se puede volver a leer como JSON estándar
    # no sirve de nada; mejor fallar al crearla (y quedar en el registro) que al restaurar.
    blob = cifrar_copia(gzip.compress(json.dumps(payload, ensure_ascii=False, allow_nan=False).encode()))
    name = dt.datetime.now().strftime(f"novagest_%Y-%m-%d_%H%M%S_{kind}.bak")
    ruta = os.path.join(BACKUPS, name)
    with open(ruta, "wb") as f: f.write(blob)
    # S-14: la copia recién hecha se abre para comprobar que sirve de algo antes de darla por buena.
    revision = copias_externas.verificar_archivo(ruta, abrir_copia)
    if revision["ok"]:
        audit(user, "BACKUP_VERIFIED", f"{name} · se puede restaurar · sha256:{revision['sha256'][:16]}")
    else:
        audit(user, "BACKUP_UNREADABLE", f"{name} · {revision['motivo']}: {revision['detalle']}")
    replicar_copia(blob, name, user)
    files = sorted(f for f in os.listdir(BACKUPS) if f.endswith(".bak"))
    for old in files[:-BACKUP_KEEP]: os.remove(os.path.join(BACKUPS, old))
    audit(user, "BACKUP", f"{name} ({len(blob)} bytes) sha256:{hashlib.sha256(blob).hexdigest()[:16]}")
    return name


# Última réplica externa (S-14): se guarda para enseñarla en Copias y en /api/health.
ULTIMA_REPLICA = {"parte": None}


def replicar_copia(blob, name, user="sistema"):
    """Manda la copia a los destinos externos configurados y anota el resultado.

    Un destino caído no interrumpe nada: la copia local ya está escrita y verificada,
    y los demás destinos se intentan igual.
    """
    destinos = copias_externas.leer_config()
    if not destinos:
        ULTIMA_REPLICA["parte"] = None
        return None
    parte = copias_externas.replicar(blob, name, destinos, abrir=abrir_copia)
    ULTIMA_REPLICA["parte"] = parte
    audit(user, "BACKUP_EXTERNAL" if parte["todoBien"] else "BACKUP_EXTERNAL_FAILED",
          copias_externas.resumen_texto(parte))
    return parte


def abrir_copia(blob):
    """Descifra y descomprime una copia. Es lo que usa la verificación de S-14.

    Rechaza `NaN`/`Infinity`: son válidos para Python pero no para el JSON
    estándar. Una copia manipulada no debe poder meter números imposibles que
    luego se sirvieran a los clientes.
    """
    def _no_admitido(valor):
        raise ValueError(f"La copia contiene un valor no permitido: {valor}")
    return json.loads(gzip.decompress(descifrar_copia(blob)), parse_constant=_no_admitido)


def read_backup(name):
    # Acepta el prefijo actual y el legado (antes de renombrar a NovaGest).
    if not re.fullmatch(r"(?:novagest|cuadre)_[\w\-]+\.bak", name): raise ValueError("nombre inválido")
    with open(os.path.join(BACKUPS, name), "rb") as f:
        return abrir_copia(f.read())


def aplicar_retencion():
    """H11 (auditoría 2026): política de retención configurable con RETENTION_DAYS.

    0 (por defecto) = no se borra nada. Con N > 0 se purgan los registros operativos
    (impresiones y límites de peticiones) con más de N días; los datos de negocio y la
    auditoría encadenada NO se tocan (la cadena de auditoría no admite huecos).
    """
    dias = int(os.environ.get("RETENTION_DAYS", "0"))
    if dias <= 0:
        return
    corte = now() - dias * 86400
    q("DELETE FROM print_log WHERE ts < ?", (corte,))
    # rate_hits guarda una lista JSON de marcas de tiempo: se purga si la más reciente es antigua.
    for r in q("SELECT k, hits FROM rate_hits"):
        try:
            marcas = [x for x in json.loads(r["hits"]) if now() - x < dias * 86400]
        except Exception:
            marcas = []
        if not marcas:
            q("DELETE FROM rate_hits WHERE k=?", (r["k"],))
        elif len(marcas) != len(json.loads(r["hits"])):
            q("UPDATE rate_hits SET hits=? WHERE k=?", (json.dumps(marcas), r["k"]))
    audit("sistema", "RETENCION", f"purga de registros operativos > {dias} días")


def backup_loop():
    while True:
        try:
            aplicar_retencion()
            today = dt.date.today().strftime("%Y-%m-%d")
            has_today = any(f.startswith(f"novagest_{today}") and f.endswith("_auto.bak") for f in os.listdir(BACKUPS))
            if not has_today and dt.datetime.now().hour >= BACKUP_HOUR:
                make_backup("auto")
        except Exception as e:
            print("backup error:", e, flush=True)
            try:
                audit("sistema", "BACKUP_FAILED", "Falló la copia automática; revise disco y permisos.")
            except Exception:
                print("No se pudo registrar el fallo de copia.", flush=True)
        try:
            sample_health_events()
        except Exception:
            print("No se pudo registrar la muestra de salud.", flush=True)
        time.sleep(600)


# ------------------------------------------------------------------ validación del estado
def by_id(items):
    return {x.get("id"): x for x in (items or []) if isinstance(x, dict)}

# Todos los municipios de Cuba (168: 167 en 15 provincias + Isla de la Juventud).
# Las mismas denominaciones que la semilla Web; Herradura no es un municipio.
# Formato: (provincia, municipio, código corto). Pinar del Río va primero y conserva
# sus códigos históricos. «San Luis» existe en Pinar del Río y en Santiago de Cuba:
# el de Santiago se crea como «SAN LUIS, SANTIAGO DE CUBA» para que el nombre sea único.
CUBA_MUNICIPALITIES = (
    ("Pinar del Río", "PINAR DEL RÍO", "PRI"),
    ("Pinar del Río", "CONSOLACIÓN DEL SUR", "CON"),
    ("Pinar del Río", "SAN LUIS", "SLU"),
    ("Pinar del Río", "SAN JUAN Y MARTÍNEZ", "SJM"),
    ("Pinar del Río", "GUANE", "GUA"),
    ("Pinar del Río", "MANTUA", "MAN"),
    ("Pinar del Río", "MINAS DE MATAHAMBRE", "MIN"),
    ("Pinar del Río", "VIÑALES", "VIN"),
    ("Pinar del Río", "LA PALMA", "LAP"),
    ("Pinar del Río", "LOS PALACIOS", "LOS"),
    ("Pinar del Río", "SANDINO", "SAN"),
    ("Artemisa", "ARTEMISA", "ART"),
    ("Artemisa", "ALQUÍZAR", "ALQ"),
    ("Artemisa", "BAUTA", "BAU"),
    ("Artemisa", "CAIMITO", "CAI"),
    ("Artemisa", "GUANAJAY", "GUAA"),
    ("Artemisa", "GÜIRA DE MELENA", "GUI"),
    ("Artemisa", "MARIEL", "MAR"),
    ("Artemisa", "SAN ANTONIO DE LOS BAÑOS", "SAD"),
    ("Artemisa", "BAHÍA HONDA", "BAH"),
    ("Artemisa", "SAN CRISTÓBAL", "SANA"),
    ("Artemisa", "CANDELARIA", "CAN"),
    ("La Habana", "ARROYO NARANJO", "ARR"),
    ("La Habana", "BOYEROS", "BOY"),
    ("La Habana", "CENTRO HABANA", "CEN"),
    ("La Habana", "CERRO", "CER"),
    ("La Habana", "COTORRO", "COT"),
    ("La Habana", "DIEZ DE OCTUBRE", "DIE"),
    ("La Habana", "GUANABACOA", "GUAL"),
    ("La Habana", "HABANA DEL ESTE", "HAB"),
    ("La Habana", "HABANA VIEJA", "HABL"),
    ("La Habana", "LA LISA", "LAL"),
    ("La Habana", "MARIANAO", "MARL"),
    ("La Habana", "PLAYA", "PLA"),
    ("La Habana", "PLAZA DE LA REVOLUCIÓN", "PDL"),
    ("La Habana", "REGLA", "REG"),
    ("La Habana", "SAN MIGUEL DEL PADRÓN", "SMD"),
    ("Mayabeque", "BATABANÓ", "BAT"),
    ("Mayabeque", "BEJUCAL", "BEJ"),
    ("Mayabeque", "GÜINES", "GUIM"),
    ("Mayabeque", "JARUCO", "JAR"),
    ("Mayabeque", "MADRUGA", "MAD"),
    ("Mayabeque", "MELENA DEL SUR", "MEL"),
    ("Mayabeque", "NUEVA PAZ", "NUE"),
    ("Mayabeque", "QUIVICÁN", "QUI"),
    ("Mayabeque", "SAN JOSÉ DE LAS LAJAS", "SJD"),
    ("Mayabeque", "SAN NICOLÁS DE BARI", "SND"),
    ("Mayabeque", "SANTA CRUZ DEL NORTE", "SCD"),
    ("Matanzas", "CALIMETE", "CAL"),
    ("Matanzas", "CÁRDENAS", "CAR"),
    ("Matanzas", "CIÉNAGA DE ZAPATA", "CIE"),
    ("Matanzas", "COLÓN", "COL"),
    ("Matanzas", "JAGÜEY GRANDE", "JAG"),
    ("Matanzas", "JOVELLANOS", "JOV"),
    ("Matanzas", "LIMONAR", "LIM"),
    ("Matanzas", "LOS ARABOS", "LOSM"),
    ("Matanzas", "MARTÍ", "MARM"),
    ("Matanzas", "MATANZAS", "MAT"),
    ("Matanzas", "PEDRO BETANCOURT", "PED"),
    ("Matanzas", "PERICO", "PER"),
    ("Matanzas", "UNIÓN DE REYES", "UNI"),
    ("Villa Clara", "CAIBARIÉN", "CAIV"),
    ("Villa Clara", "CAMAJUANÍ", "CAM"),
    ("Villa Clara", "CIFUENTES", "CIF"),
    ("Villa Clara", "CORRALILLO", "COR"),
    ("Villa Clara", "ENCRUCIJADA", "ENC"),
    ("Villa Clara", "MANICARAGUA", "MANV"),
    ("Villa Clara", "PLACETAS", "PLAV"),
    ("Villa Clara", "QUEMADO DE GÜINES", "QUE"),
    ("Villa Clara", "RANCHUELO", "RAN"),
    ("Villa Clara", "REMEDIOS", "REM"),
    ("Villa Clara", "SAGUA LA GRANDE", "SAG"),
    ("Villa Clara", "SANTA CLARA", "SANV"),
    ("Villa Clara", "SANTO DOMINGO", "SANT"),
    ("Cienfuegos", "ABREUS", "ABR"),
    ("Cienfuegos", "AGUADA DE PASAJEROS", "AGU"),
    ("Cienfuegos", "CIENFUEGOS", "CIEC"),
    ("Cienfuegos", "CRUCES", "CRU"),
    ("Cienfuegos", "CUMANAYAGUA", "CUM"),
    ("Cienfuegos", "PALMIRA", "PAL"),
    ("Cienfuegos", "RODAS", "ROD"),
    ("Cienfuegos", "SANTA ISABEL DE LAS LAJAS", "SID"),
    ("Sancti Spíritus", "CABAIGUÁN", "CAB"),
    ("Sancti Spíritus", "FOMENTO", "FOM"),
    ("Sancti Spíritus", "JATIBONICO", "JAT"),
    ("Sancti Spíritus", "LA SIERPE", "LAS"),
    ("Sancti Spíritus", "SANCTI SPÍRITUS", "SANS"),
    ("Sancti Spíritus", "TAGUASCO", "TAG"),
    ("Sancti Spíritus", "TRINIDAD", "TRI"),
    ("Sancti Spíritus", "YAGUAJAY", "YAG"),
    ("Ciego de Ávila", "CIRO REDONDO", "CIR"),
    ("Ciego de Ávila", "BARAGUÁ", "BAR"),
    ("Ciego de Ávila", "BOLIVIA", "BOL"),
    ("Ciego de Ávila", "CHAMBAS", "CHA"),
    ("Ciego de Ávila", "CIEGO DE ÁVILA", "CDA"),
    ("Ciego de Ávila", "FLORENCIA", "FLO"),
    ("Ciego de Ávila", "MAJAGUA", "MAJ"),
    ("Ciego de Ávila", "MORÓN", "MOR"),
    ("Ciego de Ávila", "PRIMERO DE ENERO", "PDE"),
    ("Ciego de Ávila", "VENEZUELA", "VEN"),
    ("Camagüey", "CAMAGÜEY", "CAMC"),
    ("Camagüey", "CARLOS MANUEL DE CÉSPEDES", "CMD"),
    ("Camagüey", "ESMERALDA", "ESM"),
    ("Camagüey", "FLORIDA", "FLOC"),
    ("Camagüey", "GUAIMARO", "GUAC"),
    ("Camagüey", "JIMAGUAYÚ", "JIM"),
    ("Camagüey", "MINAS", "MINC"),
    ("Camagüey", "NAJASA", "NAJ"),
    ("Camagüey", "NUEVITAS", "NUEC"),
    ("Camagüey", "SANTA CRUZ DEL SUR", "SANC"),
    ("Camagüey", "SIBANICÚ", "SIB"),
    ("Camagüey", "SIERRA DE CUBITAS", "SIE"),
    ("Camagüey", "VERTIENTES", "VER"),
    ("Las Tunas", "AMANCIO RODRÍGUEZ", "AMA"),
    ("Las Tunas", "COLOMBIA", "COLL"),
    ("Las Tunas", "JESÚS MENÉNDEZ", "JES"),
    ("Las Tunas", "JOBABO", "JOB"),
    ("Las Tunas", "LAS TUNAS", "LASL"),
    ("Las Tunas", "MAJIBACOA", "MAJL"),
    ("Las Tunas", "MANATÍ", "MANL"),
    ("Las Tunas", "PUERTO PADRE", "PUE"),
    ("Holguín", "ANTILLA", "ANT"),
    ("Holguín", "BÁGUANOS", "BAG"),
    ("Holguín", "BANES", "BAN"),
    ("Holguín", "CACOCUM", "CAC"),
    ("Holguín", "CALIXTO GARCÍA", "CALH"),
    ("Holguín", "CUETO", "CUE"),
    ("Holguín", "FRANK PAÍS", "FRA"),
    ("Holguín", "GIBARA", "GIB"),
    ("Holguín", "HOLGUÍN", "HOL"),
    ("Holguín", "MAYARÍ", "MAY"),
    ("Holguín", "MOA", "MOA"),
    ("Holguín", "RAFAEL FREYRE", "RAF"),
    ("Holguín", "SAGUA DE TÁNAMO", "SDT"),
    ("Holguín", "URBANO NORIS", "URB"),
    ("Granma", "BARTOLOMÉ MASÓ", "BARG"),
    ("Granma", "BAYAMO", "BAY"),
    ("Granma", "BUEY ARRIBA", "BUE"),
    ("Granma", "CAMPECHUELA", "CAMG"),
    ("Granma", "CAUTO CRISTO", "CAU"),
    ("Granma", "GUISA", "GUIG"),
    ("Granma", "JIGUANÍ", "JIG"),
    ("Granma", "MANZANILLO", "MANG"),
    ("Granma", "MEDIA LUNA", "MED"),
    ("Granma", "NIQUERO", "NIQ"),
    ("Granma", "PILÓN", "PIL"),
    ("Granma", "RÍO CAUTO", "RIO"),
    ("Granma", "YARA", "YAR"),
    ("Santiago de Cuba", "CONTRAMAESTRE", "CONS"),
    ("Santiago de Cuba", "GUAMÁ", "GUAS"),
    ("Santiago de Cuba", "JULIO ANTONIO MELLA", "JUL"),
    ("Santiago de Cuba", "PALMA SORIANO", "PALS"),
    ("Santiago de Cuba", "SAN LUIS", "SANL"),
    ("Santiago de Cuba", "SANTIAGO DE CUBA", "SDC"),
    ("Santiago de Cuba", "SEGUNDO FRENTE", "SEG"),
    ("Santiago de Cuba", "SONGO LA MAYA", "SON"),
    ("Santiago de Cuba", "TERCER FRENTE", "TER"),
    ("Guantánamo", "BARACOA", "BARA"),
    ("Guantánamo", "CAIMANERA", "CAIG"),
    ("Guantánamo", "EL SALVADOR", "ELS"),
    ("Guantánamo", "GUANTÁNAMO", "GUAG"),
    ("Guantánamo", "IMÍAS", "IMI"),
    ("Guantánamo", "MAISÍ", "MAI"),
    ("Guantánamo", "MANUEL TAMES", "MANU"),
    ("Guantánamo", "NICETO PÉREZ", "NIC"),
    ("Guantánamo", "SAN ANTONIO DEL SUR", "SANG"),
    ("Guantánamo", "YATERAS", "YAT"),
    ("Isla de la Juventud", "ISLA DE LA JUVENTUD", "ISL"),
)
CUBA_PROVINCES = tuple(dict.fromkeys(prov for prov, _n, _c in CUBA_MUNICIPALITIES))
TOTAL_MUNICIPIOS = len(CUBA_MUNICIPALITIES)  # 168
# Compatibilidad: los 11 de Pinar del Río, en el mismo orden de siempre.
PINAR_MUNICIPALITIES = tuple((n, c) for prov, n, c in CUBA_MUNICIPALITIES if prov == "Pinar del Río")
PINAR_MIGRATION = "pinar_municipios_2026_1"
CUBA_MIGRATION = "cuba_municipios_2026_1"

# Presupuesto del historial de entradas (Entradas) que se guarda en el estado.
# El detalle de cada entrada (items) pesa: con 168 municipios y 262 productos el
# historial llegó a 9 MB. Se recorta lo más antiguo para que el estado quepa en
# el límite de tamaño del servidor (MAX_STATE) y los cambios se puedan guardar.
ENTRIES_BUDGET = int(os.environ.get("ENTRIES_BUDGET_MB", "2")) * 1024 * 1024


def _tamano_json(valor):
    try:
        return len(json.dumps(valor, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    except (TypeError, ValueError):
        return 0


def _tamano_entrada(entrada):
    """Tamaño aproximado de una entrada del historial (rápido: no serializa)."""
    items = entrada.get("items") if isinstance(entrada, dict) else None
    return 300 + (len(items) * 220 if isinstance(items, list) else 0)


def compactar_estado(st):
    """Deja el estado dentro de un tamaño que el servidor puede guardar.

    - Quita de los productos las existencias de almacenes ya borrados: no sirven
      para nada más y son el mayor peso muerto del estado.
    - Recorta el historial de entradas: primero el detalle de las entradas ya
      deshechas (su detalle no permite deshacer nada más) y luego el de las más
      antiguas; si aun así no cabe, descarta las entradas más antiguas (se
      conserva el registro de qué pasó y cuándo, se pierde el detalle fino).

    Es la contraparte del recorte que hace el cliente (web/js/store.js).
    """
    if not isinstance(st, dict):
        return st
    almacenes = st.get("warehouses")
    productos = st.get("products")
    if isinstance(almacenes, list) and isinstance(productos, list):
        muertos = {str(w.get("id")) for w in almacenes if isinstance(w, dict) and w.get("deletedAt")}
        if muertos:
            for p in productos:
                if not isinstance(p, dict):
                    continue
                for campo in ("stocks", "stocksInicial"):
                    mapa = p.get(campo)
                    if not isinstance(mapa, dict):
                        continue
                    for clave in [k for k in mapa if str(k) in muertos]:
                        del mapa[clave]
    entradas = st.get("warehouseEntries")
    if isinstance(entradas, list) and len(entradas) > 1:
        # El presupuesto se reparte: primero los registros (qué pasó y cuándo) y,
        # con lo que quede, el detalle (items) de las entradas más recientes, que
        # es lo que permite deshacer. Si ni así cabe, se descartan las más antiguas.
        for e in entradas:
            if isinstance(e, dict) and e.get("undoneAt") and e.get("items"):
                e["items"] = []
                e["detalleRecortado"] = True
        disponible = ENTRIES_BUDGET - len(entradas) * 300
        while len(entradas) > 1 and disponible < 0:
            vieja = entradas.pop()
            disponible += 300 + _tamano_entrada(vieja)
        for e in entradas:
            if not isinstance(e, dict):
                continue
            items = e.get("items")
            d = len(items) * 220 if isinstance(items, list) else 0
            if not d:
                continue
            if disponible >= d:
                disponible -= d
                continue
            # El detalle de una entrada invalidada por una limpieza no sirve para
            # nada (no se puede deshacer) y es el mayor peso del estado: se recorta.
            e["items"] = []
            e["detalleRecortado"] = True
        st["warehouseEntries"] = entradas
    return st


def ensure_warehouses(st):
    """Convierte datos antiguos sin inventar ni redistribuir existencias."""
    if not isinstance(st, dict):
        return st, False
    changed = False
    for key in ("warehouses", "warehouseEntries"):
        if not isinstance(st.get(key), list):
            st[key] = []
            changed = True
    if "excelDailyReports" in st:
        st.pop("excelDailyReports", None)
        changed = True
    ws = st["warehouses"]
    active = [w for w in ws if isinstance(w, dict) and not w.get("deletedAt")]
    if not active:
        # Si ya existe un ID histórico borrado, no se debe reutilizar.
        ids = {str(w.get("id")) for w in ws if isinstance(w, dict)}
        wid = WAREHOUSE_DEFAULT_ID if WAREHOUSE_DEFAULT_ID not in ids else "w_" + secrets.token_hex(12)
        default = {"id": wid, "name": "ALMACÉN PRINCIPAL", "code": "PRI", "location": "",
                   "notes": "Creado al convertir datos anteriores.", "active": True, "isDefault": True,
                   "createdAt": now() * 1000, "createdBy": "sistema", "deletedAt": None}
        ws.append(default)
        active.append(default)
        changed = True
    active_ids = {str(w.get("id")) for w in active if w.get("id") is not None}
    default = next((w for w in active if w.get("isDefault")), active[0])
    wid = default["id"]
    for p in st.get("products") or []:
        if not isinstance(p, dict):
            continue
        if not isinstance(p.get("stocks"), dict):
            p["stocks"] = {}
            changed = True
        if not isinstance(p.get("stocksInicial"), dict):
            p["stocksInicial"] = {}
            changed = True
        if not p["stocksInicial"]:
            p["stocksInicial"][wid] = p.get("stockInicial") or 0
            changed = True
        if wid not in p["stocks"] and wid in p["stocksInicial"]:
            p["stocks"][wid] = p.get("stockActual", p["stocksInicial"][wid]) or 0
            changed = True
        # Almacenes borrados ya no tienen existencia visible: purga también sus
        # claves antiguas y recalcula los totales para corregir el catálogo cargado.
        orphaned = False
        for mapping in (p["stocks"], p["stocksInicial"]):
            for stock_id in list(mapping):
                if str(stock_id) not in active_ids:
                    del mapping[stock_id]
                    orphaned = True
        if orphaned:
            try:
                p["stockActual"] = warehouse_clear._total(p["stocks"].values())
                p["stockInicial"] = warehouse_clear._total(p["stocksInicial"].values())
            except warehouse_clear.ClearError:
                # No fallar la carga completa por datos numéricos antiguos inválidos.
                pass
            changed = True
    for m in st.get("movements") or []:
        if isinstance(m, dict) and not m.get("warehouseId"):
            m["warehouseId"] = wid
            changed = True
    return st, changed


def _municipality_key(name):
    text = unicodedata.normalize("NFKD", str(name or ""))
    text = "".join(c for c in text if not unicodedata.combining(c)).upper()
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"^ALMACEN\s+", "", text)
    text = re.sub(r"\s*\(CENTRAL\)$", "", text).strip()
    if "," in text:
        text = text.split(",")[0].strip()
    return re.sub(r"\s*\([^)]*\)$", "", text).strip()


def _norm_text(text):
    text = unicodedata.normalize("NFKD", str(text or ""))
    text = "".join(c for c in text if not unicodedata.combining(c)).upper()
    return re.sub(r"\s+", " ", text).strip()


def _province_key(location):
    loc = str(location or "")
    if "," not in loc:
        return ""
    return _norm_text(loc.rsplit(",", 1)[-1])


def _municipal_warehouse_name(province, name):
    duplicated = sum(1 for _p, n, _c in CUBA_MUNICIPALITIES if _municipality_key(n) == _municipality_key(name)) > 1
    return f"{name}, {province.upper()}" if duplicated and _norm_text(province) != "PINAR DEL RIO" else name


def _matches_municipality(warehouse, province, name):
    if not isinstance(warehouse, dict):
        return False
    key = _municipality_key(warehouse.get("name"))
    expected = _municipality_key(name)
    alias = expected == "CONSOLACION DEL SUR" and key == "CONSOLACION"
    alias_lajas = expected == "SANTA ISABEL DE LAS LAJAS" and key == "LAJAS"
    alias_amancio = expected == "AMANCIO RODRIGUEZ" and key == "AMANCIO"
    if not (key == expected or alias or alias_lajas or alias_amancio):
        return False
    prov = _province_key(warehouse.get("location"))
    expected_prov = _norm_text(province)
    if prov == expected_prov:
        return True
    if prov:
        return False
    # Sin provincia declarada: solo vale si el nombre no está duplicado en Cuba
    # (San Luis sí lo está: sin provincia se entiende el de Pinar del Río, el histórico).
    duplicated = sum(1 for _p, n, _c in CUBA_MUNICIPALITIES if _municipality_key(n) == expected) > 1
    return not duplicated or expected_prov == "PINAR DEL RIO"


def _es_registro_municipal(w):
    """¿Un almacén es un registro municipal del catálogo de Cuba?

    Los almacenes creados por el módulo de almacenes siempre llevan `location`
    (`«Municipio, Provincia»`) y `code`. Un huérfano borrado de una versión previa
    (solo nombre, p. ej. «ALMACÉN MANTUA», sin ubicación ni código) no se trata
    como municipio: no impide que la migración cree el almacén oficial del
    municipio, pero un municipio que el administrador eliminó sí se conserva
    borrado y nunca resucita al reiniciar.
    """
    return isinstance(w, dict) and bool(w.get("location") or w.get("code"))


def add_cuba_municipalities(st):
    """Añade solo municipios ausentes. Nunca asigna mercancía a los nuevos.

    Un almacén municipal que el administrador eliminó (tiene deletedAt) se da
    por existente: nunca se resucita automáticamente al reiniciar el servidor,
    así que un municipio borrado se queda borrado hasta que alguien lo vuelva a
    crear con «Crear los 168 municipios».
    """
    conocidos = [w for w in st["warehouses"] if _es_registro_municipal(w)]
    timestamp = now() * 1000
    created = []
    for province, name, code in CUBA_MUNICIPALITIES:
        if any(_matches_municipality(w, province, name) for w in conocidos):
            continue
        wh_name = _municipal_warehouse_name(province, name)
        wid = "w_" + secrets.token_hex(12)
        w = {"id": wid, "name": wh_name, "code": code, "location": f"{name}, {province}",
             "notes": "Sin inventario inicial; importe los valores de este municipio.",
             "active": True, "isDefault": False, "createdAt": timestamp,
             "createdBy": "sistema", "deletedAt": None}
        st["warehouses"].append(w)
        conocidos.append(w)
        st["warehouseEntries"].append({
            "id": "e_" + secrets.token_hex(12), "ts": timestamp,
            "date": dt.date.today().isoformat(), "warehouseId": wid, "warehouseName": wh_name,
            "kind": "CREACION", "source": "migración", "userName": "sistema",
            "summary": f"Almacén «{wh_name}» creado sin existencias; pendiente de importar valores",
            "items": [], "counts": {"productos": 0}, "undoneAt": None,
        })
        for p in st.get("products") or []:
            if isinstance(p, dict):
                if not isinstance(p.get("stocks"), dict):
                    p["stocks"] = {}
                if not isinstance(p.get("stocksInicial"), dict):
                    p["stocksInicial"] = {}
                p["stocks"][wid] = 0
                p["stocksInicial"][wid] = 0
        created.append(wh_name)
    return created


# Compatibilidad con el nombre anterior (migración de Pinar del Río).
def add_pinar_municipalities(st):
    return add_cuba_municipalities(st)


def migrate_state():
    """Migra una sola vez una BD existente, de forma atómica e idempotente."""
    with _lock:
        r = q("SELECT version,data FROM app_state WHERE id=1", one=True)
        if not r or not r["data"]:
            return
        st, changed = ensure_warehouses(json.loads(r["data"]))
        if not isinstance(st, dict):
            raise ValueError("El estado guardado no es un objeto; no se puede migrar.")
        # El estado se deja dentro de un tamaño que el servidor puede volver a
        # guardar: si no, el cliente no podría enviar ningún cambio (413) y
        # todo se perdería al recargar.
        if len(r["data"]) > ENTRIES_BUDGET * 2:
            compactar_estado(st)
            changed = True
        # Migración de Cuba (168): una sola vez por base. Las bases que ya traían los
        # 11 de Pinar del Río conservan esos almacenes y solo reciben los 157 que faltan.
        done = q("SELECT 1 FROM schema_migrations WHERE name=?", (CUBA_MIGRATION,), one=True)
        created = add_cuba_municipalities(st) if not done and not st.get("resetEpoch") else []
        changed = changed or bool(created)
        try:
            CON.execute("BEGIN IMMEDIATE")
            if changed:
                version = r["version"] + 1
                CON.execute("UPDATE app_state SET version=?,data=?,updated_at=?,updated_by=? WHERE id=1",
                            (version, json.dumps(st, ensure_ascii=False, separators=(",", ":")), now(), "migración de almacenes"))
                index_state_changes(st, version, transactional=True)
            if not done:
                CON.execute("INSERT INTO schema_migrations(name,applied_at) VALUES(?,?)", (CUBA_MIGRATION, now()))
            CON.commit()
        except Exception:
            CON.rollback()
            raise
    if changed:
        audit("sistema", "MIGRATE", f"Almacenes municipales creados sin existencias: {', '.join(created) or 'conversión de datos antiguos'}")


def core(m):
    # Omit fields absent in legacy records so a safe metadata migration does not
    # make an otherwise unchanged closed-day movement look edited.
    return {k: m[k] for k in MOV_CORE if k in m}


def core_changed(old, new):
    previous = core(old)
    current = core(new)
    # Compare fields that were already persisted. Newly introduced fields can be
    # backfilled once; subsequent changes are checked like every other core field.
    return any(previous[key] != current.get(key) for key in previous)


def comparable_cleaned(rec):
    """Lo que no puede cambiar en un registro que ya fue limpiado.

    El detalle (`items`) y la marca de recorte (`detalleRecortado`) sí pueden:
    el servidor recorta el historial para que el estado quepa en el tamaño que
    acepta, y el detalle de una entrada que ya no se puede deshacer no sirve
    para nada. Todo lo demás tiene que seguir igual.
    """
    if not isinstance(rec, dict):
        return rec
    return {k: v for k, v in rec.items() if k not in ("items", "detalleRecortado")}


def validate_change(old, new, role, closed):
    """Devuelve (código HTTP, mensaje) si el cambio no está permitido, o None."""
    if not isinstance(new, dict): return 400, "Estado inválido."
    # Evita que una copia offline o un cliente anterior resucite movimientos borrados
    # o deshaga una entrada invalidada por una limpieza administrativa.
    for section, marker in (("movements", "warehouseCleared"), ("warehouseEntries", "invalidatedAt")):
        previous = by_id(old.get(section))
        current = by_id(new.get(section))
        for rid, record in previous.items():
            if not record.get(marker):
                continue
            ahora = current.get(rid)
            if ahora is None or comparable_cleaned(ahora) != comparable_cleaned(record):
                return 409, "Esta versión intenta restaurar datos limpiados. Recargue la aplicación y revise los cambios pendientes."
    # Las facturas comerciales emitidas quedan inmutables también frente a clientes modificados.
    prior_jobs = by_id(old.get("serviceJobs"))
    current_jobs = by_id(new.get("serviceJobs"))
    invoice_numbers = set()
    credit_note_numbers = set()
    for rid, job in current_jobs.items():
        if not isinstance(job, dict):
            continue
        prior_job = prior_jobs.get(rid) if isinstance(prior_jobs.get(rid), dict) else {}
        history = job.get("history", [])
        old_history = prior_job.get("history", [])
        if (not isinstance(history, list) or not isinstance(old_history, list)
                or history[:len(old_history)] != old_history or len(history) > 1000):
            return 409, "El historial del trabajo no puede modificarse ni eliminarse."
        if len(history) > 1:
            return 400, "Solo se permite un evento de cancelación por trabajo."
        for entry in history:
            if (not isinstance(entry, dict) or set(entry) != {"id", "type", "reason", "at", "by"}
                    or not isinstance(entry.get("id"), str) or not 1 <= len(entry["id"]) <= 100
                    or entry.get("type") != "CANCELLED"
                    or not isinstance(entry.get("reason"), str) or not 3 <= len(entry["reason"]) <= 500
                    or not isinstance(entry.get("by"), str) or len(entry["by"]) > 120
                    or not isinstance(entry.get("at"), (int, float)) or isinstance(entry.get("at"), bool)):
                return 400, "Evento de historial del trabajo inválido."
        if bool(history) != (job.get("status") == "CANCELLED"):
            return 400, "Un evento de cancelación debe coincidir con el estado cancelado."
        if job.get("status") == "CANCELLED":
            if prior_job.get("status") != "CANCELLED" and prior_job.get("status") not in {"PLANNED", "IN_PROGRESS"}:
                return 409, "Solo se pueden cancelar trabajos planificados o en curso."
            if (not history or history[-1].get("type") != "CANCELLED"
                    or job.get("cancelReason") != history[-1]["reason"]
                    or job.get("cancelledAt") != history[-1]["at"]
                    or job.get("cancelledBy") != history[-1]["by"]):
                return 400, "La cancelación del trabajo requiere un motivo y evento de auditoría."
        elif prior_job.get("status") == "CANCELLED":
            return 409, "Un trabajo cancelado no puede reabrirse ni sobrescribir su historial."
        payments = job.get("invoicePayments", [])
        credits = job.get("invoiceCredits", [])
        prior_payments = prior_job.get("invoicePayments", [])
        prior_credits = prior_job.get("invoiceCredits", [])
        if (not isinstance(payments, list) or not isinstance(credits, list)
                or not isinstance(prior_payments, list) or not isinstance(prior_credits, list)
                or payments[:len(prior_payments)] != prior_payments
                or credits[:len(prior_credits)] != prior_credits
                or len(payments) > 10000 or len(credits) > 10000):
            return 409, "Los pagos y notas de crédito son un historial inmutable; no se pueden editar ni retirar."
        if not isinstance(job.get("invoice"), dict):
            if payments or credits:
                return 400, "No se pueden registrar pagos o notas sin una factura comercial."
            continue
        invoice = job["invoice"]
        if prior_job.get("invoice") is None and (payments or credits):
            return 400, "Registra pagos o notas después de emitir la factura comercial."
        seen_events = set()
        paid_total = Decimal("0")
        credited_total = Decimal("0")
        for event, kind in [(item, "payment") for item in payments] + [(item, "credit") for item in credits]:
            if (not isinstance(event, dict) or not isinstance(event.get("id"), str)
                    or not 1 <= len(event["id"]) <= 100 or event["id"] in seen_events
                    or not isinstance(event.get("amount"), (int, float)) or isinstance(event.get("amount"), bool)
                    or not math.isfinite(event["amount"]) or event["amount"] <= 0 or event["amount"] > guarda.MAX_MONEY
                    or not isinstance(event.get("at"), (int, float)) or isinstance(event.get("at"), bool)
                    or not math.isfinite(event["at"]) or event["at"] < 0 or event["at"] > 1e15
                    or not isinstance(event.get("by"), str) or not event["by"] or len(event["by"]) > 120):
                return 400, "Evento de pago o nota de crédito inválido."
            seen_events.add(event["id"])
            if kind == "payment":
                if (set(event) != {"id", "amount", "date", "reference", "at", "by"}
                        or not guarda._fecha_ok(event.get("date"))
                        or not isinstance(event.get("reference"), str) or len(event["reference"]) > 300):
                    return 400, "El registro explícito del pago no es válido."
                paid_total += Decimal(str(event["amount"]))
            else:
                is_void = event.get("void") is True
                base_credit_fields = {"id", "number", "amount", "reason", "at", "by"}
                valid_credit_fields = set(event) == base_credit_fields or (is_void and set(event) == base_credit_fields | {"void"})
                if (not valid_credit_fields
                        or not isinstance(event.get("number"), str) or not re.fullmatch(r"NC-[A-Z0-9-]{8,60}", event["number"])
                        or event["number"] in credit_note_numbers
                        or not isinstance(event.get("reason"), str) or not 3 <= len(event["reason"]) <= 500):
                    return 400, "La nota de crédito debe incluir una referencia única y un motivo."
                credit_note_numbers.add(event["number"])
                if is_void:
                    try:
                        full_void = (not payments and len(credits) == 1 and Decimal(str(invoice.get("prepaid", 0))) == 0
                                     and Decimal(str(event["amount"])) == Decimal(str(invoice.get("total"))))
                    except (InvalidOperation, ValueError, TypeError):
                        full_void = False
                    if not full_void:
                        return 400, "La anulación comercial solo puede cubrir el total antes de registrar pagos o ajustes."
                credited_total += Decimal(str(event["amount"]))
        try:
            if paid_total + credited_total > Decimal(str(invoice.get("total", 0))) + Decimal("0.001"):
                return 400, "Los pagos y notas de crédito no pueden superar el total de la factura."
        except (InvalidOperation, ValueError, TypeError):
            return 400, "El saldo de pagos y notas no es válido."
        invoice_fields = {"documentType", "number", "issueDate", "dueDate", "currency", "description", "lines", "quantity", "unitPrice", "subtotal", "discount", "taxableAmount", "taxRate", "taxAmount", "total", "prepaid", "amountDue", "paymentAccountId", "paymentAccountLabel", "notes", "issuedAt", "issuedBy"}
        if set(invoice) - invoice_fields:
            return 400, "La factura comercial contiene campos no admitidos."
        if (len(str(invoice.get("paymentAccountLabel") or "")) > 140
                or len(str(invoice.get("notes") or "")) > 1000
                or len(str(invoice.get("issuedBy") or "")) > 120
                or len(str(invoice.get("paymentAccountId") or "")) > 64
                or not isinstance(invoice.get("issuedBy"), str)
                or not isinstance(invoice.get("notes"), str)
                or not isinstance(invoice.get("paymentAccountLabel"), str)
                or not isinstance(invoice.get("issuedAt"), (int, float))
                or isinstance(invoice.get("issuedAt"), bool)
                or not math.isfinite(invoice.get("issuedAt"))
                or invoice.get("issuedAt") < 0 or invoice.get("issuedAt") > 1e15):
            return 400, "La factura comercial supera un límite de texto."
        number = invoice.get("number")
        if not isinstance(number, str) or not re.fullmatch(r"COM-\d{8}-[A-F0-9]{12}", number):
            return 400, "La referencia de factura comercial no es válida."
        if number in invoice_numbers:
            return 400, "La referencia de factura comercial está duplicada."
        invoice_numbers.add(number)
        if invoice.get("documentType") != "COMMERCIAL_INVOICE_NOT_TAX" or invoice.get("paymentAccountNumber") or invoice.get("accountNumber"):
            return 400, "Tipo de documento no admitido o se detectó un dato bancario completo."
        if not invoice.get("paymentAccountId") and invoice.get("paymentAccountLabel"):
            return 400, "La factura no puede mostrar una cuenta Transfermóvil que no haya sido vinculada."
        if (invoice.get("currency") not in {"USD", "CUP", "MLC", "EUR"}
                or not isinstance(invoice.get("description"), str) or not invoice.get("description", "").strip()
                or len(invoice.get("description", "")) > 2000
                or not guarda._fecha_ok(invoice.get("issueDate"))
                or not guarda._fecha_ok(invoice.get("dueDate"))
                or invoice.get("dueDate", "") < invoice.get("issueDate", "")):
            return 400, "La fecha, moneda o descripción de factura comercial no es válida."
        numeric = ("quantity", "unitPrice", "subtotal", "discount", "taxableAmount", "taxRate", "taxAmount", "total", "prepaid", "amountDue")
        if any(not isinstance(invoice.get(key), (int, float)) or isinstance(invoice.get(key), bool)
               or not math.isfinite(invoice.get(key)) or invoice.get(key) < 0 or invoice.get(key) > guarda.MAX_MONEY for key in numeric):
            return 400, "Los importes de factura deben ser números finitos no negativos dentro del límite permitido."
        if invoice.get("quantity", 0) > guarda.MAX_QTY or invoice.get("taxRate", 0) > 100:
            return 400, "La cantidad o tasa impositiva supera el límite permitido."
        try:
            dec = lambda value: Decimal(str(value))
            cents = lambda value: value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            q_invoice, price_invoice = dec(invoice["quantity"]), dec(invoice["unitPrice"])
            lines = invoice.get("lines")
            if lines is not None:
                if not isinstance(lines, list) or not 1 <= len(lines) <= 5:
                    return 400, "La factura debe incluir de 1 a 5 líneas."
                line_total = Decimal("0")
                for line in lines:
                    if (not isinstance(line, dict) or set(line) != {"description", "quantity", "unitPrice"}
                            or not isinstance(line.get("description"), str) or not 1 <= len(line["description"].strip()) <= 500
                            or any(not isinstance(line.get(key), (int, float)) or isinstance(line.get(key), bool)
                                   or not math.isfinite(line[key]) or line[key] < 0 or line[key] > guarda.MAX_MONEY for key in ("quantity", "unitPrice"))
                            or line.get("quantity", 0) <= 0 or line.get("quantity", 0) > guarda.MAX_QTY):
                        return 400, "Una línea de factura no es válida."
                    line_total += cents(dec(line["quantity"]) * dec(line["unitPrice"]))
                sub_invoice = cents(line_total)
                if q_invoice != 1 or price_invoice != sub_invoice:
                    return 400, "El total de las líneas no coincide con el subtotal de factura."
            else:
                sub_invoice = cents(q_invoice * price_invoice)
            taxable_invoice = cents(sub_invoice - dec(invoice["discount"]))
            tax_invoice = cents(taxable_invoice * dec(invoice["taxRate"]) / Decimal("100"))
            total_invoice = cents(taxable_invoice + tax_invoice)
            prepaid_invoice = dec(invoice["prepaid"])
            due_invoice = cents(total_invoice - prepaid_invoice)
        except (InvalidOperation, ValueError, TypeError):
            return 400, "Los importes de factura no son válidos."
        if (q_invoice <= 0 or dec(invoice["taxRate"]) > 100 or dec(invoice["discount"]) > sub_invoice
                or abs(dec(invoice["subtotal"]) - sub_invoice) > Decimal("0.001")
                or abs(dec(invoice["taxableAmount"]) - taxable_invoice) > Decimal("0.001")
                or abs(dec(invoice["taxAmount"]) - tax_invoice) > Decimal("0.001")
                or abs(dec(invoice["total"]) - total_invoice) > Decimal("0.001")
                or prepaid_invoice > total_invoice
                or abs(dec(invoice["amountDue"]) - due_invoice) > Decimal("0.001")):
            return 400, "El desglose y los totales de la factura comercial no coinciden."
        previous_invoice = (prior_jobs.get(rid) or {}).get("invoice") if isinstance(prior_jobs.get(rid), dict) else None
        if previous_invoice is None and job.get("status") == "CANCELLED":
            return 400, "No se puede emitir una factura nueva para un trabajo cancelado."
        if previous_invoice is None and (dec(invoice["taxRate"]) != 0 or dec(invoice["taxAmount"]) != 0):
            return 400, "No se habilitan cálculos fiscales sin confirmar jurisdicción y requisitos locales."
        if previous_invoice is None and dec(invoice["prepaid"]) != 0:
            return 400, "Registra los anticipos como pagos recibidos conciliados después de emitir la factura."
        if previous_invoice is None and invoice.get("paymentAccountId"):
            account_id = invoice.get("paymentAccountId")
            if not isinstance(account_id, str) or not re.fullmatch(r"[a-f0-9]{32}", account_id):
                return 400, "La referencia de cuenta Transfermóvil no es válida."
            account_row = q("SELECT kind FROM fin_bank_refs WHERE id=?", (account_id,), one=True)
            if not account_row or account_row["kind"] != "own_card":
                return 400, "La cuenta de pago debe existir en el directorio propio Transfermóvil."
        if previous_invoice is not None and json.dumps(previous_invoice, sort_keys=True) != json.dumps(invoice, sort_keys=True):
            return 409, "Una factura comercial emitida es inmutable; no se permite alterarla ni retirarla."
    for rid, previous in prior_jobs.items():
        previous_invoice = previous.get("invoice") if isinstance(previous, dict) else None
        current = current_jobs.get(rid)
        if previous_invoice is not None and (not isinstance(current, dict) or json.dumps(previous_invoice, sort_keys=True) != json.dumps(current.get("invoice"), sort_keys=True)):
            return 409, "Una factura comercial emitida es inmutable; no se permite alterarla ni retirarla."
        if isinstance(previous, dict) and previous.get("status") == "CANCELLED":
            if not isinstance(current, dict) or current.get("status") != "CANCELLED":
                return 409, "Un trabajo cancelado no se puede eliminar ni reabrir; archívalo sin borrar el registro."
    old_products = by_id(old.get("products"))
    for rid, product in by_id(new.get("products")).items():
        prior = old_products.get(rid, {}).get("warehouseClearEpochs", {})
        epochs = product.get("warehouseClearEpochs", {})
        if prior and (not isinstance(epochs, dict) or not isinstance(prior, dict) or any(epochs.get(wid) != epoch for wid, epoch in prior.items())):
            return 409, "Hay cambios pendientes anteriores a una limpieza. Recargue y revise antes de guardar."
    if new.get("resetEpoch") != old.get("resetEpoch"):
        return 409, "La marca de vaciado solo puede cambiarse desde la operación administrativa."
    for k in new:
        if k not in WRITE and k not in ("backups", "resetEpoch"): return 400, f"Sección desconocida: {k}"
    for sec, roles in WRITE.items():
        if json.dumps(old.get(sec), sort_keys=True) != json.dumps(new.get(sec), sort_keys=True) and role not in roles:
            return 403, f"Tu rol ({role}) no puede modificar «{sec}»."
    if role == "VENDEDOR":
        anteriores = by_id(old.get("movements"))
        nuevos = by_id(new.get("movements"))
        if any(rid not in nuevos or json.dumps(anteriores[rid], sort_keys=True) != json.dumps(nuevos[rid], sort_keys=True)
               for rid in anteriores):
            return 403, "El rol VENDEDOR solo puede registrar ventas nuevas; no puede editar ni borrar movimientos existentes."
        if any(m.get("type") != "VENTA" for rid, m in nuevos.items() if rid not in anteriores):
            return 403, "El rol VENDEDOR solo puede registrar movimientos de tipo VENTA."
    # Días cerrados: movimientos y cuadres inmutables
    om, nm = by_id(old.get("movements")), by_id(new.get("movements"))
    for i in set(om) | set(nm):
        a, b = om.get(i), nm.get(i)
        dates = {x.get("date") for x in (a, b) if x}
        if dates & closed and (a is None or b is None or core_changed(a, b)):
            d = sorted(dates & closed)[0]
            return 423, f"El día {d} está cerrado. Pide a un administrador que lo reabra."
    oc = {c.get("date"): c for c in old.get("cuadres") or []}
    ncs = {c.get("date"): c for c in new.get("cuadres") or []}
    for d in closed:
        strip = lambda c: {k: v for k, v in (c or {}).items() if k not in ("updatedBy",)}
        if json.dumps(strip(oc.get(d)), sort_keys=True) != json.dumps(strip(ncs.get(d)), sort_keys=True):
            return 423, f"El cuadre del {d} está cerrado."
    return None


# ------------------------------------------------------------------ HTTP
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8", ".woff2": "font/woff2"}
# Sin 'unsafe-inline': los estilos en línea se migraron a clases/data-* + CSSOM
# y ningún script en línea se ejecuta. Ver docs/CUMPLIMIENTO.md y MEJORA_CONTINUA.
# Páginas independientes (no forman parte de la SPA) que usan estilos en línea.
DIAGNOSTIC_PAGES = {"access-diagnostics.html", "recovery.html"}
CSP = ("default-src 'self'; script-src 'self'; style-src 'self'; "
       "font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'")
# Diagnósticos de acceso y recuperación: son páginas independientes de la SPA y
# necesitan hablar con la API del propio servidor aunque se abran por una IP de la
# red local distinta de la del `Host` que ven (por ejemplo al diagnosticar por qué
# no entra el móvil). `connect-src 'self' http: https:` permite ese sondeo de solo
# lectura; el resto de la política (sin scripts ni estilos en línea) se mantiene.
CSP_DIAGNOSTICO = ("default-src 'self'; script-src 'self'; style-src 'self'; "
                   "font-src 'self'; img-src 'self' data:; connect-src 'self' http: https:; "
                   "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'")

# Límite de peticiones por IP (además del bloqueo por cuenta que ya existe):
# (método, ruta) -> (máximo, ventana en segundos)
_RATE_CLEANUP_AT = 0


def cleanup_rate_hits(t=None):
    """Elimina ventanas antiguas para que una IP/ruta distinta no haga crecer SQLite sin límite."""
    global _RATE_CLEANUP_AT
    t = now() if t is None else t
    if t - _RATE_CLEANUP_AT < 60:
        return
    with _lock:
        if not CON.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='rate_hits'").fetchone():
            return
        for row in CON.execute("SELECT k,hits FROM rate_hits").fetchall():
            try:
                hits = [int(x) for x in json.loads(row["hits"] or "[]") if t - int(x) < 3600]
            except (TypeError, ValueError, json.JSONDecodeError):
                hits = []
            if hits:
                CON.execute("UPDATE rate_hits SET hits=? WHERE k=?", (json.dumps(hits), row["k"]))
            else:
                CON.execute("DELETE FROM rate_hits WHERE k=?", (row["k"],))
        CON.commit()
        _RATE_CLEANUP_AT = t


RATE_LIMITS = {
    ("GET", "/api/exchange/divisa"): (12, 60),
    # Probar claves a ciegas (activar/verificar) es barato para el atacante y caro
    # para el servidor: se limita por IP como el acceso.
    ("POST", "/api/license/activate"): (20, 3600),
    ("POST", "/api/license/verify"): (30, 3600),
    ("POST", "/api/login"): (30, 60),
    ("POST", "/api/recover"): (10, 3600),
    ("POST", "/api/license/request"): (10, 3600),
}
# 2FA obligatoria para ADMINISTRADOR (con vía de activación: ver route()).
REQUIRE_ADMIN_TOTP = os.environ.get("REQUIRE_ADMIN_TOTP", "1") == "1"
ALLOW_LEGACY_QUESTION_RECOVERY = os.environ.get("ALLOW_LEGACY_QUESTION_RECOVERY", "0") == "1"
TOTP_GRACE_PATHS = {"/api/me", "/api/logout", "/api/2fa/setup", "/api/2fa/enable", "/api/password", "/api/sessions", "/api/legal"}


class Api(BaseHTTPRequestHandler):
    server_version = "NovaGest"
    sys_version = ""

    def setup(self):
        # Timeout de inactividad por conexión: evita hilos ocupados indefinidamente
        # por clientes que envían cabeceras o cuerpos a velocidad extremadamente baja.
        self.request.settimeout(REQUEST_TIMEOUT_SECONDS)
        super().setup()

    # ---------- utilidades
    def trusted_proxy(self):
        if not TRUST_PROXY: return False
        try:
            peer = ipaddress.ip_address(self.client_address[0])
            return any(peer in network for network in TRUSTED_PROXY_NETWORKS)
        except ValueError:
            return False

    def ip(self):
        if self.trusted_proxy() and self.headers.get("X-Forwarded-For"):
            parts = self.headers["X-Forwarded-For"].split(",")
            if len(parts) <= 16:
                try:
                    for part in reversed(parts):
                        address = ipaddress.ip_address(part.strip())
                        if not any(address in network for network in TRUSTED_PROXY_NETWORKS):
                            return str(address)
                except ValueError:
                    pass
        return self.client_address[0]

    def secure(self):
        return HTTPS or (self.trusted_proxy() and self.headers.get("X-Forwarded-Proto", "").lower() == "https")

    def origen_propio(self):
        """¿La mutación viene de este mismo sitio?

        `Sec-Fetch-Site` (navegadores modernos) vale `same-origin`/`none` en lo
        legítimo y `cross-site` en un ataque CSRF. Si no viene, se compara
        `Origin`/`Referer` con el `Host` de la petición. Sin ninguna de las dos
        (App Android, scripts autorizados con Bearer) se acepta: la cabecera
        X-CP ya impide que un formulario de otro sitio lo consiga.
        """
        sitio = (self.headers.get("Sec-Fetch-Site") or "").strip().lower()
        if sitio:
            return sitio in ("same-origin", "none", "same-site-for-legacy")
        origen = (self.headers.get("Origin") or "").strip().lower()
        if not origen:
            referer = (self.headers.get("Referer") or "").strip().lower()
            if not referer:
                return True
            try:
                origen = "{}://{}".format(*urlparse(referer)[0:2])
            except Exception:
                return False
        extras = {o.strip().lower().rstrip("/") for o in os.environ.get("NOVAGEST_EXTRA_ORIGINS", "").split(",") if o.strip()}
        host = (self.headers.get("Host") or "").strip().lower()
        return origen in extras or urlparse(origen).netloc == host

    def headers_common(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        if not ALLOW_EMBED:
            self.send_header("X-Frame-Options", "SAMEORIGIN")
            self.send_header("Cross-Origin-Opener-Policy", "same-origin")
            self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Permissions-Policy", "geolocation=(), microphone=(), camera=(self)")
        self.send_header("X-Permitted-Cross-Domain-Policies", "none")
        base_csp = CSP_DIAGNOSTICO if getattr(self, "_csp_diagnostico", False) else CSP
        csp_val = base_csp.replace("frame-ancestors 'self'", "frame-ancestors 'self' https:") if ALLOW_EMBED else base_csp
        self.send_header("Content-Security-Policy", csp_val)
        self.send_header("Vary", "Accept-Encoding")
        if self.secure(): self.send_header("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload")

    def accepts_gzip(self):
        return "gzip" in (self.headers.get("Accept-Encoding") or "").lower()

    def send_json(self, code, obj, cookies=(), extra_headers=None):
        body = json.dumps(obj, ensure_ascii=False).encode()
        encoded = self.maybe_gzip(body)
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        for c in cookies: self.send_header("Set-Cookie", c)
        if extra_headers:
            for hk, hv in extra_headers.items():
                self.send_header(hk, str(hv))
        self.headers_common()
        if encoded is not None:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(encoded if encoded is not None else body)))
        self.end_headers()
        if getattr(self, "command", "GET") != "HEAD":
            self.wfile.write(encoded if encoded is not None else body)
        # Medir latencia para métricas (ciclo 2)
        try:
            t0 = getattr(self, "_t0_medicion", None)
            if t0 is not None:
                latencia_ms = (time.perf_counter() - t0) * 1000
                _medir_latencia(urlparse(self.path).path, getattr(self, "command", "GET"), code, latencia_ms)
        except Exception:
            pass

    def send_bytes(self, code, datos, tipo, nombre=None):
        """Respuesta binaria (token de sellado de tiempo, S-13)."""
        self.send_response(code)
        self.send_header("Content-Type", tipo)
        self.send_header("Cache-Control", "no-store")
        if nombre:
            self.send_header("Content-Disposition", f'attachment; filename="{nombre}"')
        self.headers_common()
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        if getattr(self, "command", "GET") != "HEAD":
            self.wfile.write(datos)

    def maybe_gzip(self, body, min_bytes=GZIP_MIN):
        """Comprime si el cliente lo acepta y el cuerpo lo justifica (S-11)."""
        if len(body) < min_bytes or not self.accepts_gzip():
            return None
        return gzip.compress(body, 6)

    def err(self, code, msg):
        self.send_json(code, {"error": msg})

    def body(self, max_bytes=None):
        raw_length = self.headers.get("Content-Length") or "0"
        try:
            n = int(raw_length)
        except (TypeError, ValueError):
            raise ValueError("Content-Length inválido")
        tope = MAX_BODY if max_bytes is None else max_bytes
        if n < 0:
            raise ValueError("Content-Length inválido")
        if n > tope: raise PayloadTooLarge(tope)
        tipo = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if n and tipo and tipo != "application/json":
            raise ValueError("El cuerpo debe enviarse como application/json")
        try:
            # parse_constant rechaza Infinity/NaN: son válidos para Python pero no
            # para el JSON estándar y romperían a cualquier cliente JavaScript.
            obj = json.loads(
                self.rfile.read(n) or b"{}",
                parse_constant=lambda c: (_ for _ in ()).throw(ValueError(f"Valor no admitido: {c}")),
            )
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError("El cuerpo debe ser JSON válido") from exc
        if not isinstance(obj, dict):
            raise ValueError("El cuerpo JSON debe ser un objeto")
        return obj

    def cookie(self, token, clear=False):
        # SameSite=Lax por defecto (la Web es del mismo origen y Android usa Bearer).
        # Solo si la Web se embebe en otro sitio: SESSION_SAMESITE=None (exige HTTPS).
        samesite = os.environ.get("SESSION_SAMESITE", "Lax")
        if samesite not in ("Lax", "Strict", "None"): samesite = "Lax"
        attrs = "Path=/; HttpOnly"
        if self.secure(): attrs += f"; Secure; SameSite={samesite}" + ("; Partitioned" if samesite == "None" else "")
        else: attrs += "; SameSite=Strict"
        return f"cp_session={'' if clear else token}; {attrs}; Max-Age={0 if clear else MAXAGE}"

    def token(self):
        a = self.headers.get("Authorization", "")
        if a.startswith("Bearer "): return a[7:].strip()
        for part in (self.headers.get("Cookie") or "").split(";"):
            k, _, v = part.strip().partition("=")
            if k == "cp_session": return v
        return None

    def auth(self):
        t = self.token()
        if not t: return None
        th = hashlib.sha256(t.encode()).hexdigest()
        s = q("SELECT s.*, u.* , s.id AS sid FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?", (th,), one=True)
        if not s: return None
        n = now()
        if not s["active"] or n - s["last_seen"] > IDLE or n - s["created"] > MAXAGE:
            q("DELETE FROM sessions WHERE token_hash=?", (th,))
            return None
        if n - s["last_seen"] > 30: q("UPDATE sessions SET last_seen=? WHERE token_hash=?", (n, th))
        return s

    # ---------- enrutado
    def do_HEAD(self): self.route("HEAD")
    def do_GET(self): self.route("GET")
    def do_POST(self): self.route("POST")
    def do_PUT(self): self.route("PUT")
    def do_DELETE(self): self.route("DELETE")

    def route(self, method):
        path = urlparse(self.path).path
        # La ruta anterior se mantiene para clientes en caché y comparte el mismo límite.
        if path == "/api/exchange/diviza":
            path = "/api/exchange/divisa"
        self._t0_medicion = time.perf_counter()
        if not path.startswith("/api/"):
            return self.static(path, head_only=(method == "HEAD")) if method in ("GET", "HEAD") else self.err(405, "Método no permitido")
        effective_method = "GET" if method == "HEAD" else method
        # --- LICENCIA DE USO: verificación obligatoria siempre primero ---
        if path not in LICENSE_EXEMPT and not path.startswith("/api/license/"):
            lic = check_license_active()
            if not lic["valid"]:
                return self.send_json(402, {"error": "Licencia no válida o expirada. Active una licencia para continuar.", "licenseError": True, "reason": lic.get("reason", ""), "code": "LICENSE_REQUIRED"})
        # CSRF: toda petición que modifica exige la cabecera X-CP (un formulario de otro sitio no puede ponerla)
        if effective_method != "GET" and self.headers.get("X-CP") != "1":
            return self.err(403, "Falta cabecera anti-CSRF")
        # Segunda barrera CSRF: el navegador envía Origin en toda mutación. La App
        # Android y las herramientas no lo envían y siguen funcionando; si viene,
        # tiene que ser este mismo origen (o el declarado en NOVAGEST_EXTRA_ORIGINS
        # para una Web embebida legítima).
        if effective_method != "GET" and not self.origen_propio():
            return self.send_json(403, {"error": "Origen no permitido para modificar datos.", "code": "BAD_ORIGIN"})
        # Modo degradado (S-05): solo lectura cuando el servidor está en modo degradado.
        # El endpoint /api/modo-degradado está excluido para poder desactivarlo.
        if MODO_DEGRADADO and effective_method != "GET" and path != "/api/modo-degradado":
            return self.send_json(503, {"error": "Servidor en modo degradado: solo lectura disponible.", "code": "MODO_DEGRADADO"})
        # Límite de peticiones por IP: rutas sensibles tienen su propio tope (RATE_LIMITS)
        # y el resto de mutaciones (POST/PUT/DELETE) lleva un tope por defecto (H8, auditoría 2026).
        limit = RATE_LIMITS.get((effective_method, path)) or ((int(os.environ.get("RATE_MUT_MAX", "120")), 60) if effective_method != "GET" else None)
        if limit:
            max_hits, window = limit
            t = now()
            cleanup_rate_hits(t)
            k = f"{effective_method} {path}|{self.ip()}"
            row = q("SELECT hits FROM rate_hits WHERE k=?", (k,), one=True)
            hits = [x for x in (json.loads(row["hits"]) if row else []) if t - x < window]
            if len(hits) >= max_hits:
                retry = max(1, window - (t - hits[0]))
                self.send_json(429, {"error": f"Demasiadas peticiones. Espera {retry} s."}, extra_headers={"Retry-After": retry})
                return
            hits.append(t)
            q("INSERT OR REPLACE INTO rate_hits(k,hits) VALUES(?,?)", (k, json.dumps(hits)))
        try:
            h = ROUTES.get((effective_method, path))
            ident = path.rsplit("/", 1)[-1]
            if not h:
                # A path parameter may occur before a fixed suffix, e.g.
                # /api/fin/bank-references/:id/reveal. Match route segments
                # explicitly so the identifier passed to the handler is the
                # actual :id value rather than the literal suffix.
                parts = path.strip("/").split("/")
                for (route_method, route_path), candidate in ROUTES.items():
                    if route_method != effective_method:
                        continue
                    route_parts = route_path.strip("/").split("/")
                    if len(parts) != len(route_parts):
                        continue
                    params = {}
                    for route_part, actual_part in zip(route_parts, parts):
                        if route_part.startswith(":"):
                            if not actual_part:
                                break
                            params[route_part[1:]] = actual_part
                        elif route_part != actual_part:
                            break
                    else:
                        h = candidate
                        ident = params.get("id") or next(iter(params.values()))
                        break
            if not h: return self.err(404, "No encontrado")
            h(self, ident)
        except PayloadTooLarge as e:
            self.err(413, str(e))
        except ValueError as e:
            self.err(400, str(e))
        except Exception as e:
            print("ERROR", method, path, repr(e), flush=True)
            self.err(500, "Error interno")

    def static(self, path, head_only=False):
        if path in ("", "/"): path = "/index.html"
        full = os.path.realpath(os.path.join(WEB, path.lstrip("/")))
        # /.well-known/ es la única ruta oculta pública permitida (security.txt)
        oculta_ok = path == "/.well-known/security.txt"
        if not full.startswith(os.path.realpath(WEB) + os.sep) or ("/." in path and not oculta_ok) or not os.path.isfile(full):
            return self.err(404, "No encontrado")
        st = os.stat(full)
        etag = f'W/"{st.st_size:x}-{st.st_mtime_ns:x}"'
        inm = self.headers.get("If-None-Match") or ""
        if etag in [t.strip() for t in inm.split(",") if t.strip()]:
            self.send_response(304)
            self.send_header("ETag", etag)
            self.send_header("Cache-Control", "no-cache")
            self.headers_common()
            self.end_headers()
            return
        self._csp_diagnostico = os.path.basename(full) in DIAGNOSTIC_PAGES
        mime = MIME.get(os.path.splitext(full)[1], "application/octet-stream")
        # Solo se almacena en memoria texto comprimible y pequeño. Los binarios y
        # archivos grandes se envían por bloques para evitar duplicar su tamaño en RAM.
        compressible = any(t in mime for t in ("javascript", "json", "html", "css", "svg", "text/"))
        data = None
        encoded = None
        if compressible and st.st_size <= 2 * 1024 * 1024:
            with open(full, "rb") as fh:
                data = fh.read()
            encoded = self.maybe_gzip(data)
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-cache")
        self.send_header("ETag", etag)
        self.headers_common()
        if encoded is not None: self.send_header("Content-Encoding", "gzip")
        content_length = len(encoded) if encoded is not None else st.st_size
        self.send_header("Content-Length", str(content_length))
        self.end_headers()
        if not head_only:
            if encoded is not None:
                self.wfile.write(encoded)
            elif data is not None:
                self.wfile.write(data)
            else:
                with open(full, "rb") as fh:
                    shutil.copyfileobj(fh, self.wfile, length=64 * 1024)

    def log_message(self, fmt, *args):
        # HTTPServer pasa códigos HTTPStatus (no cadenas) en algunos send_error;
        # filtrar args[0] como texto provocaba TypeError al usar el operador "in".
        try:
            message = fmt % args if args else fmt
        except (TypeError, ValueError):
            message = f"{fmt} {args!r}"
        message = str(message)
        if "/api/state/version" not in message:
            print("[%s] boot=%s %s %s" % (self.log_date_time_string(), SERVER_INSTANCE_ID, self.ip(), message), flush=True)


class PayloadTooLarge(Exception):
    """Petición más grande de lo permitido (S-11): se responde 413, no 500."""

    def __init__(self, limit):
        self.limit = limit
        super().__init__(f"La petición supera el máximo permitido ({limit // (1024 * 1024)} MB). Divídala o revise los datos.")


class BoundedThreadingHTTPServer(ThreadingHTTPServer):
    """Evita crear hilos ilimitados cuando llegan demasiadas conexiones simultáneas."""
    request_queue_size = 64
    daemon_threads = True

    def __init__(self, server_address, handler_class, max_workers=MAX_CONCURRENT_REQUESTS):
        self._request_slots = threading.BoundedSemaphore(max_workers)
        super().__init__(server_address, handler_class)

    def process_request(self, request, client_address):
        if not self._request_slots.acquire(blocking=False):
            body = b"Servicio temporalmente ocupado.\n"
            response = (
                b"HTTP/1.1 503 Service Unavailable\r\n"
                b"Connection: close\r\nRetry-After: 5\r\n"
                b"Content-Type: text/plain; charset=utf-8\r\nContent-Length: "
                + str(len(body)).encode("ascii") + b"\r\n\r\n" + body
            )
            try:
                request.sendall(response)
            except OSError:
                pass
            finally:
                self.shutdown_request(request)
            return
        try:
            worker = threading.Thread(target=self.process_request_thread, args=(request, client_address), daemon=True)
            worker.start()
        except Exception:
            self._request_slots.release()
            self.handle_error(request, client_address)
            self.shutdown_request(request)

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self._request_slots.release()


ROUTES = {}


_OPERATIONS_LOCK = threading.RLock()


def maintenance_enabled():
    row = q("SELECT enabled FROM operation_control WHERE id=1", one=True)
    return bool(row and row["enabled"])


def maintenance_blocks(method, path, user):
    if method in ("GET", "HEAD"):
        return False
    control = q("SELECT enabled FROM operation_control WHERE id=1", one=True)
    if not control or not control["enabled"]:
        return False
    # License renewal must remain reachable before login. These handlers still
    # validate signatures/expiry; they must never reopen operational writes.
    if path in ("/api/license/verify", "/api/license/activate", "/api/license/request"):
        return False
    if path in ("/api/login", "/api/logout", "/api/logout-all", "/api/devices/report", "/api/operations/acknowledge"):
        return False
    if user and user["role"] == "ADMINISTRADOR" and (path in TOTP_GRACE_PATHS or path in ("/api/operations/maintenance-plan", "/api/operations/maintenance", "/api/operations/requests", "/api/operations/approve", "/api/operations/check-approval", "/api/operations/checklist", "/api/project/reset", "/api/backups", "/api/backups/rehearse") or path == "/api/backups/:id"):
        return False
    return True


def route(method, path, need=True, roles=None):
    def deco(fn):
        def wrap(h, ident):
            u = None
            if need:
                u = h.auth()
                if not u: return h.err(401, "Sesión caducada. Vuelve a entrar.")
                if roles and u["role"] not in roles: return h.err(403, "No tienes permiso.")
                if u["role"] != "ADMINISTRADOR" and path not in ("/api/logout", "/api/logout-all", "/api/operations/status", "/api/devices/report", "/api/operations/acknowledge") and maintenance_enabled():
                    return h.send_json(423, {"error": "Web en mantenimiento activo. Solo los Administradores tienen acceso. Tus cambios pendientes se conservan.", "maintenance": True})
                # 2FA obligatoria para ADMINISTRADOR: sin activarla solo puede
                # entrar, ver sus datos, cambiar contraseña y activar el 2FA.
                if REQUIRE_ADMIN_TOTP and u["role"] == "ADMINISTRADOR" and not u["totp_enabled"]:
                    req_path = urlparse(h.path).path
                    is_state_read = req_path == "/api/state" and h.command in ("GET", "HEAD")
                    if req_path not in TOTP_GRACE_PATHS and not is_state_read:
                        return h.err(403, "Tu rol (Administrador) exige activar la verificación en dos pasos. Hazlo en Ajustes → Seguridad.")
            if method not in ("GET", "HEAD"):
                # Drain in-flight API writes before enabling maintenance; avoid check/write races.
                with _OPERATIONS_LOCK:
                    if maintenance_blocks(method, path, u):
                        return h.send_json(423, {"error": "Mantenimiento activo: no se admiten cambios. Conserva tus cambios pendientes y avisa al administrador.", "maintenance": True})
                    return fn(h, u, ident)
            return fn(h, u, ident)
        # Metadatos de política para pruebas automáticas de autorización; no exponen
        # secretos y mantienen visible la decisión junto al registro de cada ruta.
        wrap._nova_route_policy = {
            "method": method,
            "path": path,
            "authenticated": bool(need),
            "roles": frozenset(roles) if roles is not None else None,
        }
        ROUTES[(method, path)] = wrap
        return fn
    return deco


# ------------------------------------------------------------------ licencia de uso (verificación obligatoria primero)
@route("GET", "/api/license/status", need=False)
def license_status(h, _, __):
    info = get_active_license_info()
    if info["valid"]:
        p = info["payload"]
        db_row = info["db_row"]
        exp = p.get("expires_at", 0) if p else db_row["expires_at"]
        days_left = -1
        if exp != 0:
            days_left = max(0, (exp - now()) // 86400)
        h.send_json(200, {
            "valid": True,
            "hasLicense": True,
            "clientName": p.get("client_name", db_row["client_name"]) if p else db_row["client_name"],
            "product": p.get("product", db_row["product"]) if p else db_row["product"],
            "type": p.get("type", db_row["type"]) if p else db_row["type"],
            "issuedAt": p.get("issued_at", db_row["issued_at"]) if p else db_row["issued_at"],
            "expiresAt": exp,
            "daysLeft": days_left,
            "maxUsers": p.get("max_users", db_row["max_users"]) if p else db_row["max_users"],
            "maxDevices": p.get("max_devices", db_row["max_devices"]) if p else db_row["max_devices"],
            "features": p.get("features", json.loads(db_row["features"] or '["*"]')) if p else json.loads(db_row["features"] or '["*"]'),
            "licenseId": p.get("license_id", "") if p else db_row["key"][:12],
            # Public status must not disclose the reusable activation token.
            **license_public_config(),
        })
    else:
        # Verifica si hay licencias expiradas para dar más contexto
        rows = q("SELECT * FROM licenses ORDER BY expires_at DESC LIMIT 1")
        last = dict(rows[0]) if rows else None
        h.send_json(200, {
            "valid": False,
            "hasLicense": bool(last),
            "reason": info.get("reason", "Sin licencia"),
            "lastLicense": {
                "clientName": last["client_name"],
                "type": last["type"],
                "expiresAt": last["expires_at"],
                "expired": last["expires_at"] != 0 and last["expires_at"] < now(),
            } if last else None,
            **license_public_config(),
        })


@route("POST", "/api/license/verify", need=False)
def license_verify(h, _, __):
    b = h.body()
    key = str(b.get("license_key") or b.get("key") or "").strip()
    if not key:
        return h.err(400, "Debe proporcionar la clave de licencia.")
    payload = verify_license_token(key)
    if not payload:
        return h.send_json(200, {"valid": False, "error": "Clave de licencia no válida o firma incorrecta."})
    exp = payload.get("expires_at", 0)
    if exp != 0 and exp < now():
        return h.send_json(200, {"valid": False, "error": "La licencia está expirada.", "expired": True, "payload": payload})
    h.send_json(200, {"valid": True, "payload": payload, "formattedKey": format_license_key(key)})


@route("POST", "/api/license/request", need=False)
def license_request_create(h, _, __):
    """Registra la solicitud de licencia (paso 1 del flujo WhatsApp) para que el administrador la vea en «Gestionar»."""
    b = h.body()
    try:
        row, duplicate = register_license_request(b, h.ip(), h.headers.get("User-Agent", ""))
    except ValueError as e:
        return h.err(400, str(e))
    req = license_request_public(row)
    if not duplicate:
        audit(req["clientName"], "LICENSE_REQUEST",
              f"Solicitud de licencia · {req['termLabel']} ({req['type']}) · {req['channel']} · {req['deviceId']} · {h.ip()}", h.ip())
    h.send_json(200, {
        "ok": True,
        "id": req["id"],
        "duplicate": duplicate,
        "status": req["status"],
        "request": req,
        "whatsapp": LICENSE_WHATSAPP,
    })


@route("GET", "/api/license/requests", roles=ADMINS)
def license_requests_get(h, u, _):
    """Listado de solicitudes de licencia (panel de gestión)."""
    qs = parse_qs(urlparse(h.path).query)
    status = (qs.get("status") or [None])[0]
    try:
        limit = int((qs.get("limit") or ["100"])[0])
    except (TypeError, ValueError):
        limit = 100
    h.send_json(200, {
        "ok": True,
        "requests": license_requests_list(status, limit),
        "counts": license_request_counts(),
        **license_public_config(),
    })


@route("POST", "/api/license/requests/purge", roles=ADMINS)
def license_requests_purge(h, u, _):
    """Borra las solicitudes ya atendidas o descartadas (deja las pendientes)."""
    b = h.body()
    if str(b.get("confirm") or "").strip().upper() not in ("ELIMINAR", "CONFIRMO", "DELETE", "SI", "SÍ"):
        return h.err(400, "Confirme la eliminación de las solicitudes atendidas.")
    status = str(b.get("status") or "").strip().lower()
    if status in ("pendiente", "atendida", "descartada"):
        q("DELETE FROM license_requests WHERE status=?", (status,))
    else:
        q("DELETE FROM license_requests WHERE status<>'pendiente'")
    audit(u["username"], "LICENSE_REQUEST_PURGE", f"Solicitudes de licencia eliminadas ({status or 'atendidas y descartadas'})", h.ip())
    h.send_json(200, {"ok": True, "counts": license_request_counts(), "requests": license_requests_list()})


@route("POST", "/api/license/requests/:id", roles=ADMINS)
def license_request_update(h, u, ident):
    """Marca una solicitud como pendiente, atendida o descartada (y guarda notas)."""
    try:
        req_id = int(ident)
    except (TypeError, ValueError):
        return h.err(400, "Identificador de solicitud no válido.")
    row = q("SELECT * FROM license_requests WHERE id=?", (req_id,), one=True)
    if not row:
        return h.err(404, "Solicitud no encontrada.")
    b = h.body()
    status = str(b.get("status") or "").strip().lower()
    if status and status not in LICENSE_REQUEST_STATUS:
        return h.err(400, "Estado no válido (pendiente, atendida o descartada).")
    values, args = [], []
    if status:
        values.append("status=?")
        args.append(status)
        values.append("handled_at=?")
        args.append(now())
        values.append("handled_by=?")
        args.append(u["username"])
    args.append(req_id)
    q(f"UPDATE license_requests SET {', '.join(values)} WHERE id=?", tuple(args))
    audit(u["username"], "LICENSE_REQUEST_STATUS", f"Solicitud #{req_id} · {row['client_name']} · {status or 'sin cambios'}", h.ip())
    h.send_json(200, {"ok": True, "request": license_request_public(q("SELECT * FROM license_requests WHERE id=?", (req_id,), one=True)),
                      "counts": license_request_counts()})


@route("DELETE", "/api/license/requests/:id", roles=ADMINS)
def license_request_delete(h, u, ident):
    """Elimina una solicitud de licencia del historial."""
    try:
        req_id = int(ident)
    except (TypeError, ValueError):
        return h.err(400, "Identificador de solicitud no válido.")
    row = q("SELECT * FROM license_requests WHERE id=?", (req_id,), one=True)
    if not row:
        return h.err(404, "Solicitud no encontrada.")
    q("DELETE FROM license_requests WHERE id=?", (req_id,))
    audit(u["username"], "LICENSE_REQUEST_DELETE", f"Solicitud eliminada · #{req_id} · {row['client_name']} · {row['term_label']}", h.ip())
    h.send_json(200, {"ok": True, "deleted": 1, "id": req_id, "counts": license_request_counts(), "requests": license_requests_list()})


@route("POST", "/api/license/activate", need=False)
def license_activate(h, _, __):
    b = h.body()
    raw_key = str(b.get("license_key") or b.get("key") or "").strip()
    if not raw_key:
        return h.err(400, "Debe proporcionar la clave de licencia.")
    # Limpieza: permite formato con guiones y prefijo (NG- o CP- heredado)
    key = raw_key.strip()
    payload = verify_license_token(key)
    if not payload:
        audit("anon", "LICENSE_FAIL", f"Intento de activación fallido: firma inválida · {h.ip()}", h.ip())
        return h.err(400, "Clave de licencia no válida. Verifique que la copió completa (incluyendo el punto).")
    exp = payload.get("expires_at", 0)
    if exp != 0 and exp < now():
        return h.err(400, f"La licencia expiró el {dt.datetime.fromtimestamp(exp).strftime('%d/%m/%Y')}.")
    # Verifica si ya existe
    existing = q("SELECT * FROM licenses WHERE key=?", (key,), one=True)
    if existing:
        # Reactiva si estaba inactiva
        q("UPDATE licenses SET active=1, last_verified=?, client_name=?, product=?, type=?, issued_at=?, expires_at=?, max_users=?, max_devices=?, features=? WHERE id=?",
          (now(), payload.get("client_name", existing["client_name"]), payload.get("product", existing["product"]),
           payload.get("type", existing["type"]), payload.get("issued_at", existing["issued_at"]),
           payload.get("expires_at", existing["expires_at"]), payload.get("max_users", existing["max_users"]),
           payload.get("max_devices", existing["max_devices"]), json.dumps(payload.get("features", ["*"]), ensure_ascii=False),
           existing["id"]))
        lic_id = existing["id"]
    else:
        # Desactiva otras licencias del mismo producto si es FULL/ENTERPRISE (solo una activa a la vez)
        if payload.get("type") in ("FULL", "ENTERPRISE", "LIFETIME"):
            q("UPDATE licenses SET active=0 WHERE product=?", (payload.get("product", LICENSE_PRODUCT),))
        q("INSERT INTO licenses(key, client_name, product, type, issued_at, expires_at, max_users, max_devices, features, active, created_by, created_at, last_verified, metadata) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          (key, payload.get("client_name", "Cliente"), payload.get("product", LICENSE_PRODUCT), payload.get("type", "FULL"),
           payload.get("issued_at", now()), payload.get("expires_at", 0), payload.get("max_users", 20), payload.get("max_devices", 10),
           json.dumps(payload.get("features", ["*"]), ensure_ascii=False), 1, "activacion", now(), now(),
           json.dumps({"activated_from": h.ip(), "license_id": payload.get("license_id")}, ensure_ascii=False)))
        lic_row = q("SELECT * FROM licenses WHERE key=?", (key,), one=True)
        lic_id = lic_row["id"] if lic_row else 0
    # Registra activación de dispositivo
    device_id = str(b.get("device_id") or b.get("deviceId") or "")[:100] or h.ip()
    device_info = str(b.get("device_info") or b.get("deviceInfo") or h.headers.get("User-Agent", ""))[:300]
    q("INSERT INTO license_activations(license_key, license_id, device_id, device_info, ip, activated_at, last_seen, active) VALUES(?,?,?,?,?,?,?,?)",
      (key, lic_id, device_id, device_info, h.ip(), now(), now(), 1))
    audit("sistema", "LICENSE_ACTIVATE", f"Licencia activada · {payload.get('license_id')} · {payload.get('client_name')} · tipo {payload.get('type')} · {h.ip()}", h.ip())
    # La solicitud pendiente de este equipo queda atendida al activar su clave
    try:
        q("UPDATE license_requests SET status='atendida', handled_at=?, handled_by='activación' WHERE device_id=? AND status='pendiente'",
          (now(), device_id))
    except Exception as e:
        print(f"[LICENCIA] No se pudo cerrar la solicitud del equipo {device_id}: {e}", flush=True)
    # Respuesta con info completa
    info = get_active_license_info()
    p = info["payload"] if info["valid"] else payload
    exp_final = p.get("expires_at", 0)
    days_left = -1 if exp_final == 0 else max(0, (exp_final - now()) // 86400)
    h.send_json(200, {
        "ok": True,
        "valid": True,
        "clientName": p.get("client_name"),
        "product": p.get("product"),
        "type": p.get("type"),
        "expiresAt": exp_final,
        "daysLeft": days_left,
        "licenseId": p.get("license_id"),
        "formattedKey": format_license_key(key),
        "message": f"Licencia activada correctamente para {p.get('client_name')}."
    })


@route("GET", "/api/license/info", roles=ADMINS)
def license_info(h, u, _):
    licenses = [dict(r) for r in q("SELECT * FROM licenses ORDER BY active DESC, expires_at DESC")]
    activations = [dict(r) for r in q("SELECT * FROM license_activations ORDER BY last_seen DESC LIMIT 100")]
    # Oculta parte de la clave por seguridad, muestra formateada parcial
    for lic in licenses:
        lic["formattedKey"] = format_license_key(lic["key"])
        lic["keyPreview"] = lic["key"][:20] + "..." + lic["key"][-10:] if len(lic["key"]) > 35 else lic["key"]
        # No exponer clave completa a no-admin? Admin sí puede verla, pero la ocultamos parcialmente en listado
        # Para admin completo, la clave completa se devuelve solo si se pide detalle
    active = get_active_license_info()
    h.send_json(200, {
        "licenses": licenses,
        "activations": activations,
        "requests": license_requests_list(limit=100),
        "requestCounts": license_request_counts(),
        "active": {
            "valid": active["valid"],
            "payload": active.get("payload"),
            "db_row": {k: v for k, v in (active["db_row"] or {}).items() if k != "key"} if active.get("db_row") else None,
        },
        **license_public_config(),
    })


@route("POST", "/api/license/generate", roles=ADMINS)
def license_generate(h, u, _):
    b = h.body()
    # Generar a partir de una solicitud recibida (panel «Gestionar → Solicitudes»):
    # el cliente y el plazo salen de la propia solicitud.
    req_row = None
    req_id = b.get("request_id") or b.get("requestId") or b.get("solicitud")
    if req_id not in (None, "", 0, "0"):
        try:
            req_row = q("SELECT * FROM license_requests WHERE id=?", (int(req_id),), one=True)
        except (TypeError, ValueError):
            req_row = None
        if not req_row:
            return h.err(404, "La solicitud de licencia indicada no existe.")
    client = str(b.get("client_name") or b.get("clientName") or (req_row["client_name"] if req_row else "") or "NovaGest").strip()[:120]
    # Licencia por término: si viene `term` (DIA/SEMANA/MES/…/PERMANENTE) manda sobre type/days.
    term = next((t for t in LICENSE_TERMS if t["id"] == str(b.get("term") or (req_row["term"] if req_row else "") or "").upper()), None)
    ltype = str(b.get("type") or (term["type"] if term else "FULL")).upper()
    if ltype not in ("TRIAL", "FULL", "ENTERPRISE", "LIFETIME"):
        ltype = "FULL"
    days = b.get("days")
    if days is None and term:
        days = term["days"]
    if days is None:
        days = 365 if ltype != "LIFETIME" else 0
    try:
        days_int = int(days)
    except Exception:
        if str(days).upper() in ("NEVER", "LIFETIME", "PERMANENTE", "0"):
            days_int = 0
        else:
            days_int = 365
    max_users = int(b.get("max_users") or b.get("maxUsers") or 20)
    max_devices = int(b.get("max_devices") or b.get("maxDevices") or 10)
    features = b.get("features") or ["*"]
    payload = generate_license_payload(client_name=client, product=LICENSE_PRODUCT, license_type=ltype, days=days_int, max_users=max_users, max_devices=max_devices, features=features)
    token = create_license_token(payload)
    # Guarda como inactiva hasta que se active (o activa directamente si se pide)
    auto_activate = bool(b.get("activate"))
    q("INSERT INTO licenses(key, client_name, product, type, issued_at, expires_at, max_users, max_devices, features, active, created_by, created_at, last_verified, metadata) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      (token, payload["client_name"], payload["product"], payload["type"], payload["issued_at"], payload["expires_at"],
       payload["max_users"], payload["max_devices"], json.dumps(payload["features"], ensure_ascii=False),
       1 if auto_activate else 0, u["username"], now(), now(),
       json.dumps({"generated_by": u["username"], "license_id": payload["license_id"]}, ensure_ascii=False)))
    if auto_activate:
        q("UPDATE licenses SET active=0 WHERE id<>? AND product=?", (q("SELECT id FROM licenses WHERE key=?", (token,), one=True)["id"], LICENSE_PRODUCT))
    audit(u["username"], "LICENSE_GENERATE", f"Licencia generada · {payload['license_id']} · {client} · {ltype} · {days_int}d", h.ip())
    # La solicitud que originó la clave queda marcada como atendida
    if req_row:
        preview = f"{token[:18]}…{token[-8:]}" if len(token) > 30 else token
        q("UPDATE license_requests SET status='atendida', handled_at=?, handled_by=?, license_id=?, license_preview=? WHERE id=?",
          (now(), u["username"], q("SELECT id FROM licenses WHERE key=?", (token,), one=True)["id"], preview, req_row["id"]))
        audit(u["username"], "LICENSE_REQUEST_DONE", f"Solicitud #{req_row['id']} atendida con la licencia {payload['license_id']}", h.ip())
    h.send_json(200, {
        "ok": True,
        "license_key": token,
        "formattedKey": format_license_key(token),
        "payload": payload,
        "requestId": req_row["id"] if req_row else None,
        "request": license_request_public(q("SELECT * FROM license_requests WHERE id=?", (req_row["id"],), one=True)) if req_row else None,
        "counts": license_request_counts(),
    })


@route("DELETE", "/api/license/:id", roles={"ADMINISTRADOR"})
def license_delete(h, u, ident):
    """Elimina DEFINITIVAMENTE una licencia y sus activaciones (solo ADMINISTRADOR)."""
    try:
        lic_id = int(ident)
    except (TypeError, ValueError):
        return h.err(400, "Identificador de licencia no válido.")
    row = q("SELECT * FROM licenses WHERE id=?", (lic_id,), one=True)
    if not row:
        return h.err(404, "Licencia no encontrada.")
    q("DELETE FROM license_activations WHERE license_id=?", (lic_id,))
    q("DELETE FROM licenses WHERE id=?", (lic_id,))
    audit(u["username"], "LICENSE_DELETE",
          f"Licencia eliminada · id {lic_id} · {row['client_name']} · {row['type']} · activa={'Sí' if row['active'] else 'No'}", h.ip())
    h.send_json(200, {"ok": True, "deleted": 1, "id": lic_id, "clientName": row["client_name"], "active": bool(row["active"])})


@route("POST", "/api/license/delete-all", roles={"ADMINISTRADOR"})
def license_delete_all(h, u, _):
    """Elimina TODAS las licencias creadas y sus activaciones (solo ADMINISTRADOR)."""
    b = h.body()
    if str(b.get("confirm") or "").strip().upper() not in ("ELIMINAR", "CONFIRMO", "DELETE", "SI", "SÍ"):
        return h.err(400, "Confirme la eliminación de todas las licencias.")
    total = q("SELECT COUNT(*) as c FROM licenses", one=True)
    n_lic = int(total["c"]) if total else 0
    acts = q("SELECT COUNT(*) as c FROM license_activations", one=True)
    n_act = int(acts["c"]) if acts else 0
    q("DELETE FROM license_activations")
    q("DELETE FROM licenses")
    audit(u["username"], "LICENSE_DELETE_ALL",
          f"Eliminadas TODAS las licencias · {n_lic} licencia(s) · {n_act} activación(es)", h.ip())
    h.send_json(200, {"ok": True, "deleted": n_lic, "activations": n_act})


# ------------------------------------------------------------------ autenticación
LEGAL_FIELDS = (
    "razonSocial", "idFiscal", "domicilio", "contacto", "privacidad", "pais",
    "retencion", "reembolso", "alojamiento", "privacidadRoles", "privacidadBase",
    "privacidadPlazo", "licenciaTransferencia", "pagos", "servicio", "jurisdiccion",
    "limitaciones", "reembolsoPlazo", "cookiesRevision",
)
LEGAL_LONG_FIELDS = {
    "retencion", "reembolso", "privacidadRoles", "privacidadBase", "privacidadPlazo",
    "licenciaTransferencia", "pagos", "servicio", "jurisdiccion", "limitaciones", "cookiesRevision",
}


@route("GET", "/api/legal", need=False)
def legal_get(h, _, __):
    """Datos legales públicos del negocio (sin secretos) para #legal y el pie."""
    r = q("SELECT data FROM legal_info WHERE id=1", one=True)
    h.send_json(200, {"legal": json.loads(r["data"]) if r and r["data"] else {}})


@route("PUT", "/api/legal", roles=ADMINS)
def legal_put(h, u, _):
    b = h.body()
    data = {}
    for k in LEGAL_FIELDS:
        v = re.sub(r"[<>]", "", str(b.get(k, "") or "")).strip()
        data[k] = v[:1000] if k in LEGAL_LONG_FIELDS else v[:300]
    q("INSERT OR REPLACE INTO legal_info(id,data,updated_at,updated_by) VALUES(1,?,?,?)",
      (json.dumps(data, ensure_ascii=False), now(), u["display_name"]))
    audit(u["username"], "LEGAL_UPDATE", "Datos legales del negocio actualizados", h.ip())
    h.send_json(200, {"ok": True, "legal": data})


STARTED_AT = time.time()  # para la métrica de tiempo en marcha (S-09)


def backup_health():
    """Copias de seguridad: cuántas hay y cuánto hace de la última (S-09)."""
    archivos = sorted(f for f in os.listdir(BACKUPS) if f.endswith(".bak")) if os.path.isdir(BACKUPS) else []
    ultima = archivos[-1] if archivos else None
    hace = None
    if ultima:
        try:
            hace = round((time.time() - os.path.getmtime(os.path.join(BACKUPS, ultima))) / 3600, 1)
        except OSError:
            hace = None
    return {"total": len(archivos), "ultima": ultima, "haceHoras": hace}


def disk_health():
    """Espacio libre donde vive la base de datos (S-05)."""
    try:
        uso = shutil.disk_usage(DATA)
        libre_pct = round(uso.free * 100 / uso.total, 1) if uso.total else 0.0
        return {"totalBytes": uso.total, "libreBytes": uso.free, "librePct": libre_pct}
    except OSError:
        return {"totalBytes": 0, "libreBytes": 0, "librePct": 0.0}


def license_health(info=None):
    """Días que le quedan a la licencia activa, para avisar antes de que venza (S-05)."""
    if info is None:
        info = get_active_license_info()
    if not info["valid"]:
        return {"tipo": None, "vence": None, "diasRestantes": None}
    payload = info.get("payload") or {}
    exp = payload.get("expires_at") or 0
    if not exp:
        return {"tipo": payload.get("type"), "vence": None, "diasRestantes": None}
    dias = max(0, int((exp - now()) // 86400))
    return {"tipo": payload.get("type"), "vence": int(exp), "diasRestantes": dias}


def public_maintenance_plan():
    row = q("SELECT starts,ends,message FROM maintenance_plan WHERE id=1", one=True)
    if not row: return None
    plan = {"startsAt": row["starts"], "endsAt": row["ends"], "message": row["message"]}
    plan["noticeId"] = hashlib.sha256(json.dumps(plan,sort_keys=True).encode()).hexdigest()
    # Un anuncio ya iniciado queda retirado al finalizar el mantenimiento, incluso
    # en instalaciones anteriores que conservaron la fila. Solo inferimos esto
    # cuando la auditoría identifica exactamente este anuncio y la finalización
    # ocurrió después de su publicación. Un aviso futuro o republicado se conserva.
    if not maintenance_enabled():
        last_plan = q("SELECT id,details FROM audit WHERE action='MAINTENANCE_PLAN' ORDER BY id DESC LIMIT 1", one=True)
        last_change = q("SELECT id,ts,details FROM audit WHERE action='MAINTENANCE' ORDER BY id DESC LIMIT 1", one=True)
        if last_plan and last_change and last_change["id"] > last_plan["id"] and last_change["details"].startswith("Finalizado:") and plan["startsAt"] <= last_change["ts"]:
            try:
                published = json.loads(last_plan["details"])
            except (ValueError, TypeError):
                published = None
            if isinstance(published, dict) and published.get("noticeId") == plan["noticeId"]:
                return None
    return plan


@route("GET", "/api/maintenance/status", need=False)
def maintenance_public_status(h, u, _):
    # Public availability only: never expose the internal reason or operator.
    h.send_json(200, {"ok": True, "enabled": maintenance_enabled(), "plan": public_maintenance_plan()})


@route("GET", "/api/health", need=False)
def health(h, u, _):
    """Liveness pública y detalles operativos solo para Administrador/Jefe (S-09).

    El ping público es deliberadamente mínimo: no inspecciona licencia, backups,
    disco ni tablas de actividad. Así una comprobación frecuente desde el panel
    no hace trabajo administrativo innecesario ni retrasa el arranque del login.
    """
    t0 = time.perf_counter()
    q("SELECT 1", one=True)  # confirma que la conexión SQLite básica responde
    latencia = round((time.perf_counter() - t0) * 1000, 2)
    respuesta = {"ok": True, "app": "NovaGest", "version": APP_VERSION, "https": h.secure(),
                 "apiRevision": 2, "codeFingerprint": LOADED_CODE_FINGERPRINT,
                 "restartRequired": server_code_fingerprint() != LOADED_CODE_FINGERPRINT,
                 "capabilities": ["reset-preview", "reset-totp", "operations", "rehearsal", "critical-approvals", "license-maintenance-recovery"],
                 "instanceId": SERVER_INSTANCE_ID, "time": now(), "salud": {"estado": "ok", "uptimeSegundos": int(time.time() - STARTED_AT),
                                             "latenciaMs": latencia}}
    sesion = h.auth()
    if sesion and sesion["role"] in ADMINS and (sesion["role"] == "ADMINISTRADOR" or not maintenance_enabled()):
        lic = get_active_license_info()
        copias = backup_health()
        cerrados = q("SELECT COUNT(*) n FROM closed_days", one=True)["n"] or 0
        conectados = q("SELECT COUNT(*) n FROM sessions WHERE last_seen > ?", (now() - IDLE,), one=True)["n"] or 0
        disco = disk_health()
        licencia = license_health(lic)
        bd_bytes = os.path.getsize(DB_PATH) if os.path.exists(DB_PATH) else 0
        wal_bytes = os.path.getsize(DB_PATH + "-wal") if os.path.exists(DB_PATH + "-wal") else 0
        avisos = []
        if not lic["valid"]:
            avisos.append("licencia")
        if copias["ultima"] is None:
            avisos.append("sin-copias")
        elif (copias["haceHoras"] or 0) > 48:
            avisos.append("copias-viejas")
        if disco["libreBytes"] and (disco["librePct"] < 10 or disco["libreBytes"] < 500 * 1024 * 1024):
            avisos.append("disco-bajo")
        externa = copias_externas.estado_salud(ULTIMA_REPLICA["parte"], copias_externas.leer_config())
        if externa["problema"]:
            avisos.append("copia-externa")
        if licencia["diasRestantes"] is not None and licencia["diasRestantes"] <= 15:
            avisos.append("licencia-vence")
        # Los detalles de licencia, actividad, almacenamiento y destinos de copia
        # nunca se calculan ni se devuelven para visitantes sin rol administrativo.
        respuesta["salud"].update({
            "estado": "aviso" if avisos else "ok", "avisos": avisos,
            "bdBytes": bd_bytes, "walBytes": wal_bytes, "copias": copias,
            "diasCerrados": cerrados, "sesionesActivas": conectados, "disco": disco,
            "licencia": licencia,
            "tlsEcc": tls_ecc.inspect_tls_cert(CERT) if CERT else {"presente": False, "modo": "proxy/http"},
            "copiaExterna": {"configurados": externa["configurados"],
                "destinos": [{"tipo": d["tipo"], "destino": d["destino"]} for d in externa["destinos"]],
                "ultimo": None if not externa["ultimo"] else {
                    "cuando": externa["ultimo"]["cuando"], "correctos": externa["ultimo"]["correctos"],
                    "fallidos": externa["ultimo"]["fallidos"], "todoBien": externa["ultimo"]["todoBien"]}}})
    h.send_json(200, respuesta)


def new_session(h, user):
    tok = secrets.token_urlsafe(32)
    sid = secrets.token_hex(8)
    q("INSERT INTO sessions(id,token_hash,user_id,created,last_seen,ip,ua) VALUES(?,?,?,?,?,?,?)",
      (sid, hashlib.sha256(tok.encode()).hexdigest(), user["id"], now(), now(), h.ip(), (h.headers.get("User-Agent") or "")[:200]))
    q("UPDATE users SET last_login=? WHERE id=?", (now(), user["id"]))
    return tok


# Ephemeral second-factor challenges: hashes only, invalidated by restart/account changes.
LOGIN_CHALLENGES = {}
TOTP_ENROLLMENTS = {}

def invalidate_login_challenges(username):
    for key, item in list(LOGIN_CHALLENGES.items()):
        if item["username"] == username:
            LOGIN_CHALLENGES.pop(key, None)


def login_fingerprint(user):
    return hashlib.sha256((user["pw_hash"] + str(user["totp_secret"]) + str(user["totp_enabled"]) + user["role"]).encode()).hexdigest()


@route("POST", "/api/login", need=False)
def login(h, _, __):
    b = h.body()
    challenge_id = str(b.get("challengeId") or "")
    challenge = None
    if challenge_id:
        challenge = LOGIN_CHALLENGES.get(hashlib.sha256(challenge_id.encode()).hexdigest())
        if not challenge or challenge["expires"] <= now() or challenge["ip"] != h.ip():
            return h.err(401, "La verificación caducó o no es válida. Vuelve a introducir usuario y contraseña.")
    username = challenge["username"] if challenge else str(b.get("username", "")).strip()
    k = f"{username.lower()}|{h.ip()}"
    f = q("SELECT * FROM fails WHERE k=?", (k,), one=True)
    if f and f["until"] > now():
        return h.err(429, f"Demasiados intentos. Espera {max(1, (f['until'] - now()) // 60)} min.")
    user = q("SELECT * FROM users WHERE username=?", (username,), one=True)
    identity_ok = bool(user and user["active"] and (hmac.compare_digest(challenge["fingerprint"], login_fingerprint(user)) if challenge else check_pw(str(b.get("password", "")), user["pw_hash"])))
    if not identity_ok:
        # (el flujo de fallo sigue abajo)
        n = (f["n"] if f else 0) + 1
        q("INSERT OR REPLACE INTO fails(k,n,until) VALUES(?,?,?)", (k, 0 if n >= 5 else n, now() + 300 if n >= 5 else 0))
        audit(username, "LOGIN_FAIL", f"intento {n}/5", h.ip())
        return h.err(401, "Demasiados intentos. Cuenta bloqueada 5 minutos." if n >= 5 else f"Usuario o contraseña incorrectos. Intentos restantes: {5 - n}.")
    if user["role"] != "ADMINISTRADOR" and maintenance_enabled():
        return h.send_json(423, {"error": "Web en mantenimiento activo. Solo los Administradores pueden entrar.", "maintenance": True})
    # H2: si la contraseña es correcta pero el hash es antiguo, se rehasea con las iteraciones vigentes.
    if not challenge and pw_needs_rehash(user["pw_hash"]):
        q("UPDATE users SET pw_hash=? WHERE id=?", (hash_pw(str(b.get("password", ""))), user["id"]))
    if user["totp_enabled"]:
        code = b.get("code")
        if not code:
            if b.get("useChallenge"):
                for key, item in list(LOGIN_CHALLENGES.items()):
                    if item["expires"] <= now() or item["username"] == username:
                        LOGIN_CHALLENGES.pop(key, None)
                if len(LOGIN_CHALLENGES) >= 4096:
                    return h.err(503, "Demasiadas verificaciones pendientes. Intenta más tarde.")
                token = secrets.token_urlsafe(32)
                # Fetch again: a legacy password hash may just have been upgraded.
                current = q("SELECT * FROM users WHERE id=?", (user["id"],), one=True)
                LOGIN_CHALLENGES[hashlib.sha256(token.encode()).hexdigest()] = {"username": username, "fingerprint": login_fingerprint(current), "ip": h.ip(), "expires": now()+300}
                return h.send_json(200, {"need2fa": True, "challengeId": token, "expiresIn": 300})
            return h.send_json(200, {"need2fa": True})
        step = totp_verify(user["totp_secret"], code, user["totp_last"])
        if step: q("UPDATE users SET totp_last=? WHERE id=?", (step, user["id"]))
        else:
            rec = json.loads(user["recovery"] or "[]")
            hc = hashlib.sha256(re.sub(r"\W", "", str(code)).upper().encode()).hexdigest()
            if hc in rec:
                rec.remove(hc)
                q("UPDATE users SET recovery=? WHERE id=?", (json.dumps(rec), user["id"]))
                audit(user["username"], "2FA_RECOVERY", f"Código de recuperación usado ({len(rec)} restantes)", h.ip())
            else:
                n = (f["n"] if f else 0) + 1
                q("INSERT OR REPLACE INTO fails(k,n,until) VALUES(?,?,?)", (k, 0 if n >= 5 else n, now() + 300 if n >= 5 else 0))
                audit(username, "2FA_FAIL", "", h.ip())
                return h.send_json(401, {"error": "Código de verificación incorrecto o ya utilizado.", "need2fa": True, **({"challengeId": challenge_id} if challenge else {})})
    for key, item in list(LOGIN_CHALLENGES.items()):
        if item["username"] == username:
            LOGIN_CHALLENGES.pop(key, None)
    q("DELETE FROM fails WHERE k=?", (k,))
    tok = new_session(h, user)
    audit(user["username"], "LOGIN", h.headers.get("User-Agent", "")[:80], h.ip())
    respuesta = {"user": public_user(user), "idleMinutes": IDLE // 60}
    # Solo el cliente Android necesita el token Bearer; los navegadores usan
    # exclusivamente la cookie HttpOnly para no persistir secretos en JavaScript.
    if h.headers.get("X-CP-Client", "").lower() == "android":
        respuesta["token"] = tok
    h.send_json(200, respuesta, cookies=[h.cookie(tok)])


@route("POST", "/api/logout")
def logout(h, u, _):
    q("DELETE FROM sessions WHERE id=?", (u["sid"],))
    audit(u["username"], "LOGOUT", "", h.ip())
    h.send_json(200, {"ok": True}, cookies=[h.cookie("", clear=True)])


@route("POST", "/api/logout-all")
def logout_all(h, u, _):
    q("DELETE FROM sessions WHERE user_id=? AND id<>?", (u["user_id"], u["sid"]))
    audit(u["username"], "LOGOUT_ALL", "Cerró las demás sesiones", h.ip())
    h.send_json(200, {"ok": True})


@route("GET", "/api/me")
def me(h, u, _):
    usr = q("SELECT * FROM users WHERE id=?", (u["user_id"],), one=True)
    h.send_json(200, {"user": public_user(usr), "idleMinutes": IDLE // 60, "https": h.secure()})


def backup_digest(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def require_critical_approval(request_id, kind, target, username):
    row = q("SELECT * FROM critical_requests WHERE id=?", (str(request_id or ""),), one=True)
    if not row or row["kind"] != kind or row["requester"] != username:
        raise ValueError("Solicite aprobación desde esta cuenta y use el ID de esa solicitud.")
    if row["consumed"]:
        raise ValueError("Esta aprobación ya se utilizó. Revise el resultado antes de solicitar otra.")
    if row["expires"] <= now():
        raise ValueError("La solicitud caducó (30 minutos). Cree otra y solicite aprobación nuevamente.")
    if row["target"] != target:
        raise ValueError("Los datos cambiaron desde la solicitud. Abra una vista previa nueva y solicite otra aprobación.")
    if not row["approver"] or row["approver"] == username:
        raise ValueError("Pendiente: otro Administrador debe aprobar el ID en Centro de operaciones, desde su propia cuenta.")
    approver = q("SELECT 1 FROM users WHERE username=? AND role='ADMINISTRADOR' AND active=1", (row["approver"],), one=True)
    if not approver:
        raise ValueError("El aprobador ya no es un Administrador activo.")


@route("GET", "/api/operations/requests", roles={"ADMINISTRADOR"})
def critical_list(h, u, _):
    rows = q("SELECT id,kind,target,label,requester,approver,expires,consumed FROM critical_requests WHERE expires>? AND consumed=0 ORDER BY expires DESC LIMIT 100", (now(),))
    preview = reset_preview()
    requests = []
    for row in rows:
        item = dict(row)
        if item["kind"] == "reset":
            item["matchesCurrent"] = item["target"] == preview["previewId"]
            item["counts"] = preview["counts"] if item["matchesCurrent"] else None
        requests.append(item)
    h.send_json(200, {"ok": True, "requests": requests})


@route("POST", "/api/operations/requests", roles={"ADMINISTRADOR"})
def critical_request(h, u, _):
    b = h.body()
    if b.get("kind") == "reset":
        target, label = reset_preview()["previewId"], "Vaciar datos operativos del proyecto"
        # Los clientes antiguos pueden omitirlo; los nuevos no solicitan aprobación
        # para una revisión distinta de la que tiene abierta el solicitante.
        if "previewId" in b and b["previewId"] != target:
            return h.err(409, "Los datos cambiaron. Cierre el diálogo, revise una vista previa nueva y solicite otra aprobación.")
    elif b.get("kind") == "restore" and isinstance(b.get("name"), str):
        target, label = backup_digest(read_backup(b["name"])), b["name"]
    else:
        return h.err(400, "Operación inválida.")
    existing = q("SELECT id FROM critical_requests WHERE requester=? AND kind=? AND target=? AND consumed=0 AND expires>?", (u["username"], b["kind"], target, now()), one=True)
    if existing:
        return h.send_json(200, {"ok": True, "requestId": existing["id"]})
    ident = secrets.token_hex(16)
    q("INSERT INTO critical_requests(id,kind,target,label,requester,expires) VALUES(?,?,?,?,?,?)", (ident, b["kind"], target, label, u["username"], now()+1800))
    audit(u["username"], "CRITICAL_REQUEST", ident + " · " + label, h.ip())
    h.send_json(200, {"ok": True, "requestId": ident})


@route("POST", "/api/operations/check-approval", roles={"ADMINISTRADOR"})
def critical_check(h, u, _):
    """Read-only preflight: never verifies or consumes passwords/TOTP."""
    b = h.body()
    preview = reset_preview()
    if b.get("previewId") != preview["previewId"]:
        return h.err(409, "La vista previa cambió. Cierre este diálogo y ábralo de nuevo.")
    try:
        require_critical_approval(b.get("id"), "reset", preview["previewId"], u["username"])
    except ValueError as exc:
        return h.err(403, str(exc))
    h.send_json(200, {"ok": True, "message": "Aprobación vigente para estos datos. Use su contraseña y un código 2FA nuevo; se comprobará todo nuevamente al ejecutar."})


@route("POST", "/api/operations/approve", roles={"ADMINISTRADOR"})
def critical_approve(h, u, _):
    b = h.body()
    row = q("SELECT * FROM critical_requests WHERE id=?", (str(b.get("id", "")),), one=True)
    if not row or row["requester"] == u["username"] or row["consumed"] or row["expires"] <= now():
        return h.err(403, "Debe aprobar otro Administrador; la solicitud debe estar vigente y sin ejecutar.")
    if row["kind"] == "reset" and row["target"] != reset_preview()["previewId"]:
        return h.err(409, "Los datos cambiaron. El solicitante debe revisar una vista previa nueva y solicitar otra aprobación.")
    q("UPDATE critical_requests SET approver=? WHERE id=?", (u["username"], row["id"]))
    audit(u["username"], "CRITICAL_APPROVE", row["id"], h.ip())
    h.send_json(200, {"ok": True})


def preparation_checklist():
    backup = backup_health()
    recent = backup["haceHoras"] is not None and backup["haceHoras"] <= 24
    rehearsal = False
    if backup["ultima"]:
        tested = q("SELECT * FROM rehearsal_results WHERE name=?", (backup["ultima"],), one=True)
        try:
            rehearsal = bool(tested and tested["digest"] == backup_digest(read_backup(backup["ultima"])))
        except Exception:
            # An unreadable/corrupt encrypted copy is not a successful rehearsal.
            pass
    rows = q("SELECT d.pending,d.reported_at FROM sessions s LEFT JOIN device_reports d ON d.session_id=s.id WHERE s.last_seen>?", (now()-IDLE,))
    unknown = sum(1 for r in rows if not r["reported_at"] or now()-r["reported_at"] > 90)
    pending = sum(1 for r in rows if r["pending"])
    return {"backupRecent": recent, "backupName": backup["ultima"], "rehearsed": rehearsal,
            "unknownSessions": unknown, "pendingSessions": pending,
            "ready": recent and rehearsal and unknown == 0 and pending == 0,
            "note": "Lista orientativa: los equipos sin sesión o desconectados requieren confirmación humana."}


def sample_health_events():
    backup, disk = backup_health(), disk_health()
    warnings = {"backup": (backup["haceHoras"] is None or backup["haceHoras"] > 24, "Sin copia local reciente (24 horas)."),
                "disk": (disk["librePct"] < 10, "Disco con menos de 10% libre."),
                "sync": (bool(q("SELECT 1 FROM device_reports d JOIN sessions s ON s.id=d.session_id WHERE d.pending=1 AND d.reported_at>? LIMIT 1", (now()-90,), one=True)), "Clientes reportan cambios pendientes de sincronización.")}
    last_backup = q("SELECT action FROM audit WHERE action IN ('BACKUP_FAILED','BACKUP_UNREADABLE','BACKUP_VERIFIED') ORDER BY id DESC LIMIT 1", one=True)
    warnings["backup_failed"] = (bool(last_backup and last_backup["action"] != "BACKUP_VERIFIED"), "La última verificación o creación automática de copia falló.")
    cert = tls_ecc.inspect_tls_cert(CERT) if CERT else {}
    if CERT:
        try:
            expires = dt.datetime.fromisoformat(cert["expiraIso"])
            soon = (expires - dt.datetime.now(dt.timezone.utc)).total_seconds() < 30*86400
        except (KeyError, ValueError, TypeError):
            soon = True
        warnings["tls"] = (soon, "Certificado HTTPS local no inspeccionable o con menos de 30 días de validez.")
    with _lock:
        for code, (active, message) in warnings.items():
            last = q("SELECT active FROM health_events WHERE code=? ORDER BY id DESC LIMIT 1", (code,), one=True)
            if not last or bool(last["active"]) != active:
                q("INSERT INTO health_events(code,active,observed_at,message) VALUES(?,?,?,?)", (code, int(active), now(), message))
        q("DELETE FROM health_events WHERE id NOT IN (SELECT id FROM health_events ORDER BY id DESC LIMIT 500)")
    return [dict(r) for r in q("SELECT * FROM health_events ORDER BY id DESC LIMIT 100")]


@route("GET", "/api/operations/checklist", roles={"ADMINISTRADOR"})
def operations_checklist(h, u, _):
    h.send_json(200, {"ok": True, "checklist": preparation_checklist(), "events": sample_health_events(), "observedAt": now(), "tlsScope": "Solo certificado local; el proxy externo se supervisa por separado."})


@route("GET", "/api/operations/status")
def operations_status(h, u, _):
    control = dict(q("SELECT * FROM operation_control WHERE id=1", one=True))
    control["plan"] = public_maintenance_plan()
    response = {"ok": True, "maintenance": control if u["role"] == "ADMINISTRADOR" else {"enabled": control["enabled"], "plan": control["plan"]}}
    if u["role"] == "ADMINISTRADOR":
        plan, observed = control["plan"], now()
        if plan is None:
            state = "not_published"
        elif plan["startsAt"] > observed:
            state = "scheduled"
        elif plan["endsAt"] <= observed:
            state = "overdue_active" if control["enabled"] else "expired"
        else:
            state = "published"
        response["noticeStatus"] = {"state": state, "observedAt": observed}
    h.send_json(200, response)


@route("POST", "/api/operations/maintenance-plan", roles={"ADMINISTRADOR"})
def maintenance_plan_set(h, u, _):
    b = h.body()
    if b.get("clear") is True:
        q("DELETE FROM maintenance_plan WHERE id=1")
    else:
        start, end, message = b.get("startsAt"), b.get("endsAt"), b.get("message")
        if type(start) is not int or type(end) is not int or not now()-86400 <= start <= now()+90*86400 or not max(start,now()) < end <= start+7*86400 or not isinstance(message,str) or not 1 <= len(message.strip()) <= 300:
            return h.err(400, "Indique inicio y fin estimados válidos (máximo siete días) y un aviso público de 1–300 caracteres.")
        q("INSERT OR REPLACE INTO maintenance_plan VALUES(1,?,?,?)", (start,end,message.strip()))
    # Registrar el aviso explícitamente publicado, no el resultado filtrado por
    # una finalización anterior (podría ser una republicación idéntica).
    row = q("SELECT starts,ends,message FROM maintenance_plan WHERE id=1", one=True)
    published = None
    if row:
        published = {"startsAt": row["starts"], "endsAt": row["ends"], "message": row["message"]}
        published["noticeId"] = hashlib.sha256(json.dumps(published, sort_keys=True).encode()).hexdigest()
    audit(u["username"], "MAINTENANCE_PLAN", json.dumps(published,ensure_ascii=False), h.ip())
    h.send_json(200, {"ok": True, "plan": public_maintenance_plan()})


@route("POST", "/api/operations/acknowledge")
def acknowledge_maintenance(h, u, _):
    plan = public_maintenance_plan()
    if not plan or h.body().get("noticeId") != plan["noticeId"]:
        return h.err(409, "El aviso cambió. Actualiza antes de confirmar su lectura.")
    q("INSERT OR IGNORE INTO maintenance_ack VALUES(?,?,?,?)", (u["user_id"],u["username"],plan["noticeId"],now()))
    q("DELETE FROM maintenance_ack WHERE ack_at<?", (now()-90*86400,))
    h.send_json(200, {"ok": True, "noticeId": plan["noticeId"]})


@route("GET", "/api/operations/maintenance-history", roles={"ADMINISTRADOR"})
def maintenance_history(h, u, _):
    events = q("SELECT ts,user,action,details FROM audit WHERE action IN ('MAINTENANCE','MAINTENANCE_PLAN','MAINTENANCE_PREFLIGHT') ORDER BY id DESC LIMIT 50")
    plan = public_maintenance_plan()
    acknowledgements = q("SELECT username,ack_at FROM maintenance_ack WHERE notice_id=? ORDER BY ack_at DESC", (plan["noticeId"],)) if plan else []
    h.send_json(200, {"ok": True, "events":[dict(row) for row in events], "acknowledgements":[dict(row) for row in acknowledgements]})


@route("GET", "/api/security/overview")
def personal_security(h, u, _):
    user = q("SELECT totp_enabled,recovery,pw_changed FROM users WHERE id=?", (u["user_id"],), one=True)
    events = q("SELECT ts,action FROM audit WHERE user=? AND action IN ('LOGIN','LOGIN_FAIL','2FA_FAIL','PASSWORD_CHANGE','PASSWORD_RESET','2FA_ON','2FA_OFF','SESSION_REVOKE') ORDER BY id DESC LIMIT 20", (u["username"],))
    h.send_json(200, {"ok": True, "totpEnabled": bool(user["totp_enabled"]), "recoveryRemaining": len(json.loads(user["recovery"] or "[]")), "passwordChangedAt": user["pw_changed"], "events": [dict(row) for row in events]})


@route("POST", "/api/operations/maintenance", roles={"ADMINISTRADOR"})
def maintenance_set(h, u, _):
    b = h.body()
    if type(b.get("enabled")) is not bool or not isinstance(b.get("reason"), str) or not b["reason"].strip():
        return h.err(400, "Indique estado y motivo del mantenimiento.")
    reason = b["reason"].strip()[:300]
    if not b["enabled"]:
        # Every client, including local recovery, must run the same preflight.
        # Failure stops reopening; incomplete checks are recorded, not hidden.
        checklist = preparation_checklist()
        audit(u["username"], "MAINTENANCE_PREFLIGHT", json.dumps({"checklist": checklist, "reason": reason}, ensure_ascii=False), h.ip())
    q("UPDATE operation_control SET enabled=?,reason=?,updated_by=?,updated_at=? WHERE id=1", (int(b["enabled"]), reason, u["username"], now()))
    audit(u["username"], "MAINTENANCE", ("Activado: " if b["enabled"] else "Finalizado: ") + reason, h.ip())
    operations_status(h, u, _)


@route("POST", "/api/devices/report")
def device_report(h, u, _):
    b = h.body()
    version, pending = b.get("stateVersion"), b.get("pending")
    if type(version) is not int or version < 0 or type(pending) is not bool or not isinstance(b.get("clientVersion"), str):
        return h.err(400, "Reporte de dispositivo inválido.")
    q("DELETE FROM device_reports WHERE session_id NOT IN (SELECT id FROM sessions)")
    q("INSERT OR REPLACE INTO device_reports VALUES(?,?,?,?,?)", (u["sid"], b["clientVersion"][:40], version, int(pending), now()))
    h.send_json(200, {"ok": True})


@route("GET", "/api/devices", roles={"ADMINISTRADOR"})
def device_center(h, u, _):
    rows = q("""SELECT s.id,s.last_seen,s.created,s.ua,u.username,u.role,
        d.client_version,d.state_version,d.pending,d.reported_at
        FROM sessions s JOIN users u ON u.id=s.user_id
        LEFT JOIN device_reports d ON d.session_id=s.id
        WHERE s.last_seen>? ORDER BY s.last_seen DESC""", (now() - IDLE,))
    h.send_json(200, {"ok": True, "observedAt": now(), "devices": [dict(r) for r in rows]})


@route("GET", "/api/sessions")
def sessions(h, u, _):
    rows = q("SELECT id,created,last_seen,ua FROM sessions WHERE user_id=? ORDER BY last_seen DESC", (u["user_id"],))
    h.send_json(200, {"sessions": [dict(r, current=(r["id"] == u["sid"])) for r in rows]})


@route("DELETE", "/api/sessions/:id")
def kill_session(h, u, sid):
    q("DELETE FROM sessions WHERE id=? AND user_id=?", (sid, u["user_id"]))
    audit(u["username"], "SESSION_REVOKE", sid, h.ip())
    h.send_json(200, {"ok": True})


@route("POST", "/api/password")
def change_pw(h, u, _):
    b = h.body()
    usr = q("SELECT * FROM users WHERE id=?", (u["user_id"],), one=True)
    if not check_pw(b.get("current", ""), usr["pw_hash"]): return h.err(400, "La contraseña actual no es correcta.")
    e = pw_policy(b.get("new"))
    if e: return h.err(400, e)
    q("UPDATE users SET pw_hash=?, pw_changed=? WHERE id=?", (hash_pw(b["new"]), now(), usr["id"]))
    q("DELETE FROM sessions WHERE user_id=? AND id<>?", (usr["id"], u["sid"]))
    audit(usr["username"], "PASSWORD_CHANGE", "", h.ip())
    h.send_json(200, {"ok": True})


@route("GET", "/api/question", need=False)
def question(h, _, __):
    if not ALLOW_LEGACY_QUESTION_RECOVERY:
        return h.send_json(200, {"question": None, "assisted": True, "message": "Solicita recuperación a un Administrador autorizado. No se revelan preguntas ni existencia de cuentas."})
    un = parse_qs(urlparse(h.path).query).get("u", [""])[0]
    r = q("SELECT question FROM users WHERE username=? AND active=1", (un,), one=True)
    h.send_json(200, {"question": r["question"] if r else "¿Ciudad de la tienda?"})  # La pregunta personalizada puede revelar existencia; sustituir por recuperación no enumerable.


@route("POST", "/api/recover", need=False)
def recover(h, _, __):
    if not ALLOW_LEGACY_QUESTION_RECOVERY:
        return h.err(403, "La recuperación mediante preguntas está deshabilitada. Contacta con un Administrador autorizado; no compartas contraseñas ni códigos.")
    b = h.body()
    k = f"recover|{h.ip()}"
    f = q("SELECT * FROM fails WHERE k=?", (k,), one=True)
    if f and f["until"] > now(): return h.err(429, "Demasiados intentos. Espera unos minutos.")
    usr = q("SELECT * FROM users WHERE username=? AND active=1", (str(b.get("username", "")).strip(),), one=True)
    if not usr or not check_pw(str(b.get("answer", "")).strip().lower(), usr["answer_hash"]):
        n = (f["n"] if f else 0) + 1
        q("INSERT OR REPLACE INTO fails(k,n,until) VALUES(?,?,?)", (k, 0 if n >= 5 else n, now() + 600 if n >= 5 else 0))
        return h.err(400, "Datos de recuperación incorrectos.")
    step = None
    if usr["totp_enabled"]:
        step = totp_verify(usr["totp_secret"], b.get("code"), usr["totp_last"])
        if not step:
            n = (f["n"] if f else 0) + 1
            q("INSERT OR REPLACE INTO fails(k,n,until) VALUES(?,?,?)", (k, 0 if n >= 5 else n, now()+600 if n >= 5 else 0))
            return h.send_json(400, {"error": "Código de recuperación de cuenta incorrecto o ya utilizado.", "need2fa": True})
    e = pw_policy(b.get("newPassword"))
    if e: return h.err(400, e)
    q("UPDATE users SET pw_hash=?, pw_changed=? WHERE id=?", (hash_pw(b["newPassword"]), now(), usr["id"]))
    q("DELETE FROM sessions WHERE user_id=?", (usr["id"],))
    if step: q("UPDATE users SET totp_last=? WHERE id=?", (step, usr["id"]))
    q("DELETE FROM fails WHERE k=?", (k,))
    invalidate_login_challenges(usr["username"])
    audit(usr["username"], "PASSWORD_RESET", "Recuperación por pregunta", h.ip())
    h.send_json(200, {"ok": True})


def verify_security_change(h, user, body, with_totp=False):
    key = "security:" + user["username"] + "|" + h.ip()
    failed = q("SELECT * FROM fails WHERE k=?", (key,), one=True)
    if failed and failed["until"] > now():
        h.err(429, "Demasiados intentos. Espere cinco minutos.")
        return False
    valid = check_pw(str(body.get("password", "")), user["pw_hash"])
    if with_totp and user["totp_enabled"]:
        valid = valid and bool(totp_verify(user["totp_secret"], body.get("code"), user["totp_last"]))
    if not valid:
        n = (failed["n"] if failed else 0) + 1
        q("INSERT OR REPLACE INTO fails(k,n,until) VALUES(?,?,?)", (key,0 if n>=5 else n,now()+300 if n>=5 else 0))
        h.err(403, "Contraseña o código incorrecto o ya utilizado.")
        return False
    q("DELETE FROM fails WHERE k=?", (key,))
    return True


# ------------------------------------------------------------------ 2FA
@route("POST", "/api/2fa/setup")
def tfa_setup(h, u, _):
    usr = q("SELECT * FROM users WHERE id=?", (u["user_id"],), one=True)
    if usr["totp_enabled"]:
        return h.err(409, "2FA ya está activo. No se puede sustituir desde una sesión; primero desactívelo con contraseña y código vigente.")
    if not verify_security_change(h, usr, h.body()): return
    secret = base64.b32encode(secrets.token_bytes(20)).decode().rstrip("=")
    q("UPDATE users SET totp_pending=? WHERE id=?", (secret, u["user_id"]))
    for ident, record in list(TOTP_ENROLLMENTS.items()):
        if record["expires"] <= now(): TOTP_ENROLLMENTS.pop(ident, None)
    TOTP_ENROLLMENTS[u["user_id"]] = {"sid":u["sid"], "expires":now()+600, "attempts":0, "fingerprint":login_fingerprint(usr)}
    uri = f"otpauth://totp/{quote(ISSUER)}:{quote(u['username'])}?secret={secret}&issuer={quote(ISSUER)}&algorithm=SHA1&digits=6&period=30"
    h.send_json(200, {"secret": secret, "uri": uri})


@route("POST", "/api/2fa/enable")
def tfa_enable(h, u, _):
    b = h.body()
    usr = q("SELECT * FROM users WHERE id=?", (u["user_id"],), one=True)
    if usr["totp_enabled"]: return h.err(409, "2FA ya está activo; no se permite sustituir el autenticador.")
    enrollment = TOTP_ENROLLMENTS.get(u["user_id"])
    if not usr["totp_pending"] or not enrollment or enrollment["expires"] <= now() or enrollment["sid"] != u["sid"] or enrollment["fingerprint"] != login_fingerprint(usr):
        return h.err(400, "Configuración caducada o de otra sesión. Genera un nuevo QR con tu contraseña.")
    step = totp_verify(usr["totp_pending"], b.get("code"))
    if not step:
        enrollment["attempts"] += 1
        if enrollment["attempts"] >= 5:
            TOTP_ENROLLMENTS.pop(u["user_id"], None)
            q("UPDATE users SET totp_pending=NULL WHERE id=?", (u["user_id"],))
            return h.err(429, "Se agotaron los intentos. Genera otro QR con tu contraseña.")
        return h.err(400, "Código incorrecto. Revisa la hora del teléfono.")
    TOTP_ENROLLMENTS.pop(u["user_id"], None)
    codes = [f"{secrets.token_hex(2)}-{secrets.token_hex(2)}".upper() for _ in range(8)]
    q("UPDATE users SET totp_secret=totp_pending, totp_pending=NULL, totp_enabled=1, totp_last=?, recovery=? WHERE id=?",
      (step, json.dumps([hashlib.sha256(c.replace("-", "").encode()).hexdigest() for c in codes]), usr["id"]))
    q("DELETE FROM sessions WHERE user_id=? AND id<>?", (usr["id"], u["sid"]))
    audit(usr["username"], "2FA_ON", "", h.ip())
    h.send_json(200, {"ok": True, "recoveryCodes": codes})


@route("POST", "/api/2fa/disable")
def tfa_disable(h, u, _):
    b = h.body()
    usr = q("SELECT * FROM users WHERE id=?", (u["user_id"],), one=True)
    if not verify_security_change(h, usr, b, with_totp=True): return
    q("UPDATE users SET totp_enabled=0, totp_secret=NULL, totp_pending=NULL, totp_last=0, recovery='[]' WHERE id=?", (usr["id"],))
    q("DELETE FROM sessions WHERE user_id=? AND id<>?", (usr["id"], u["sid"]))
    invalidate_login_challenges(usr["username"])
    audit(usr["username"], "2FA_OFF", "", h.ip())
    h.send_json(200, {"ok": True})


# ------------------------------------------------------------------ usuarios (admin)
@route("GET", "/api/users", roles=ADMINS)
def users(h, u, _):
    # El listado de usuarios (nombres, correos, roles, 2FA) es de administración:
    # la Web solo lo muestra en «Usuarios», que exige USERS_VIEW = ADMINISTRADOR/JEFE.
    # Antes no había `roles=` y cualquier rol autenticado podía leerlo.
    h.send_json(200, {"users": [public_user(r) for r in q("SELECT * FROM users ORDER BY id")]})


@route("POST", "/api/users", roles=ADMINS)
def user_create(h, u, _):
    b = h.body()
    if b.get("role") not in ROLES: return h.err(400, "Rol inválido.")
    if b["role"] == "ADMINISTRADOR" and u["role"] != "ADMINISTRADOR":
        return h.err(403, "Solo Administrador puede crear otra cuenta Administrador.")
    if not re.fullmatch(r"[\w.\-]{3,32}", b.get("username", "")): return h.err(400, "Usuario inválido (3–32 letras/números).")
    e = pw_policy(b.get("password"))
    if e: return h.err(400, e)
    if q("SELECT 1 FROM users WHERE username=?", (b["username"],), one=True): return h.err(409, "Ese usuario ya existe.")
    q("INSERT INTO users(username,display_name,email,role,pw_hash,question,answer_hash,created_at,pw_changed) VALUES(?,?,?,?,?,?,?,?,?)",
      (b["username"], b.get("displayName") or b["username"], b.get("email", ""), b["role"], hash_pw(b["password"]),
       b.get("securityQuestion") or "¿Ciudad de la tienda?", hash_pw(str(b.get("answer") or secrets.token_hex(8)).strip().lower()), now(), now()))
    audit(u["username"], "USER_CREATE", f"{b['username']} ({b['role']})", h.ip())
    h.send_json(200, {"ok": True})


@route("PUT", "/api/users/:id", roles=ADMINS)
def user_update(h, u, ident):
    b = h.body()
    usr = q("SELECT * FROM users WHERE id=?", (ident,), one=True)
    if not usr: return h.err(404, "No encontrado.")
    role = b.get("role", usr["role"])
    active = int(b.get("active", usr["active"]))
    if role not in ROLES: return h.err(400, "Rol inválido.")
    if u["role"] != "ADMINISTRADOR" and (usr["role"] == "ADMINISTRADOR" or role == "ADMINISTRADOR"):
        return h.err(403, "Solo Administrador puede modificar cuentas Administrador o conceder ese rol.")
    password_hash = None
    if b.get("password"):
        e = pw_policy(b["password"])
        if e: return h.err(400, e)
        password_hash = hash_pw(b["password"])
    if usr["role"] == "ADMINISTRADOR" and (role != "ADMINISTRADOR" or not active):
        if not q("SELECT 1 FROM users WHERE role='ADMINISTRADOR' AND active=1 AND id<>?", (usr["id"],), one=True):
            return h.err(400, "No se puede quitar al último administrador.")
    q("UPDATE users SET display_name=?, email=?, role=?, active=? WHERE id=?",
      (b.get("displayName", usr["display_name"]), b.get("email", usr["email"]), role, active, usr["id"]))
    if password_hash:
        q("UPDATE users SET pw_hash=?, pw_changed=? WHERE id=?", (password_hash, now(), usr["id"]))
    if b.get("reset2fa"): q("UPDATE users SET totp_enabled=0, totp_secret=NULL, totp_pending=NULL, totp_last=0, recovery='[]' WHERE id=?", (usr["id"],))
    if not active or b.get("password") or b.get("reset2fa") or role != usr["role"]:
        q("DELETE FROM sessions WHERE user_id=?", (usr["id"],))
        invalidate_login_challenges(usr["username"])
        TOTP_ENROLLMENTS.pop(usr["id"], None)
    audit(u["username"], "USER_UPDATE", f"{usr['username']} rol={role} activo={active}", h.ip())
    h.send_json(200, {"ok": True})


# ------------------------------------------------------------------ estado compartido
def closed_set():
    return {r["date"] for r in q("SELECT date FROM closed_days")}


# Secciones del estado que se indexan por registro para poder enviar solo lo que cambió (S-03).
DELTA_SECTIONS = ("products", "services", "serviceJobs", "movements", "priceHistory", "cuadres", "rates",
                  "warehouses", "warehouseEntries", "customers", "credits", "suppliers", "supplierReceipts", "fichas", "ipvControls",
                  "surveys", "audit")
# Versiones que se conservan en el índice; un cliente más atrasado recibe el estado completo.
DELTA_KEEP = int(os.environ.get("DELTA_KEEP_VERSIONS", "400"))


def _record_hash(rec):
    """Huella estable de un registro (claves ordenadas) para saber si cambió."""
    return hashlib.sha256(json.dumps(rec, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()[:20]  # SHA-256 (antes SHA-1, escáner 2026)


def index_state_changes(state, ver, transactional=False, connection=None):
    """Apunta qué registros cambiaron en esta versión del estado (S-03).

    Compara el estado recién guardado con el índice y anota, por sección y registro,
    la versión en la que cambió. Los registros que desaparecen quedan como borrados
    (`deleted=1`) para poder avisar de ellos en una descarga incremental.
    """
    if not isinstance(state, dict):
        return
    def query(sql, args=()):
        if transactional:
            return (connection or CON).execute(sql, args).fetchall()
        return q(sql, args)

    with _lock:
        for sec in DELTA_SECTIONS:
            filas = state.get(sec)
            actuales = {}
            if isinstance(filas, list):
                for rec in filas:
                    if isinstance(rec, dict) and rec.get("id") is not None:
                        actuales[str(rec["id"])] = _record_hash(rec)
            previos = {str(r["rid"]): r for r in query("SELECT rid,hash,deleted,ver FROM state_records WHERE section=?", (sec,))}
            for rid, h in actuales.items():
                viejo = previos.get(rid)
                if viejo is None or viejo["deleted"] or viejo["hash"] != h:
                    query("INSERT INTO state_records(section,rid,ver,deleted,hash) VALUES(?,?,?,0,?) "
                      "ON CONFLICT(section,rid) DO UPDATE SET ver=excluded.ver, deleted=0, hash=excluded.hash",
                      (sec, rid, ver, h))
            for rid, viejo in previos.items():
                if rid not in actuales and not viejo["deleted"]:
                    query("UPDATE state_records SET ver=?, deleted=1, hash=NULL WHERE section=? AND rid=?", (ver, sec, rid))
        # Poda: lo muy antiguo ya solo se sirve como estado completo.
        query("DELETE FROM state_records WHERE ver < ?", (max(0, ver - DELTA_KEEP),))


def delta_since(state, ver, since):
    """Cambios posteriores a `since`, listos para enviar al cliente (S-03)."""
    filas = q("SELECT section,rid,ver,deleted FROM state_records WHERE ver > ? ORDER BY ver", (since,))
    por_id = {}
    for sec in DELTA_SECTIONS:
        for rec in (state.get(sec) or []):
            if isinstance(rec, dict) and rec.get("id") is not None:
                por_id[(sec, str(rec["id"]))] = rec
    cambios, borrados = {}, {}
    for f in filas:
        clave = (f["section"], str(f["rid"]))
        if f["deleted"] or clave not in por_id:
            borrados.setdefault(f["section"], []).append(str(f["rid"]))
        else:
            cambios.setdefault(f["section"], []).append(por_id[clave])
    return {"state": cambios, "deleted": borrados,
            "changed": sum(len(v) for v in cambios.values()),
            "removed": sum(len(v) for v in borrados.values())}


@route("GET", "/api/state")
def state_get(h, u, _):
    """Estado del negocio. Con `?since=N` devuelve solo lo que cambió desde esa versión (S-03).

    Mantiene el modo incremental: clientes con versión N piden solo las diferencias y
    los atrasados (o con `full=1`) reciben todo el estado. Cada respuesta filtra secciones
    según READ para el rol; `full=true` significa todo lo visible para ese perfil, nunca
    secciones que no tiene permiso para consultar.
    """
    qs = parse_qs(urlparse(h.path).query)
    try:
        since = int((qs.get("since") or ["-1"])[0])
    except ValueError:
        since = -1
    quiere_full = (qs.get("full") or ["0"])[0] in ("1", "true", "si", "sí")
    changed = False
    with _lock:
        r = q("SELECT * FROM app_state WHERE id=1", one=True)
        if r["data"]:
            st, changed = ensure_warehouses(json.loads(r["data"]))
            if changed:
                v = r["version"] + 1
                q("UPDATE app_state SET version=?, data=?, updated_at=?, updated_by=? WHERE id=1",
                  (v, json.dumps(st, ensure_ascii=False, separators=(",", ":")), now(), "conversión a almacenes"))
                index_state_changes(st, v)
                r = q("SELECT * FROM app_state WHERE id=1", one=True)
    if changed:
        audit(u["username"], "MIGRATE", "Datos convertidos al módulo de almacenes", h.ip())
    cerrados = [dict(x, snapshot=None) for x in q("SELECT date,closed_by,closed_at,note FROM closed_days ORDER BY date DESC")]
    estado = guarda.sanear(json.loads(r["data"])) if r["data"] else None
    visible = state_for_role(estado, u["role"])
    base = {"version": r["version"], "updatedBy": r["updated_by"], "updatedAt": r["updated_at"], "closedDays": cerrados,
            "readableSections": readable_state_sections(estado, u["role"])}
    if since >= 0 and not quiere_full and estado is not None:
        if since == r["version"]:
            return h.send_json(200, {**base, "since": since, "full": False, "unchanged": True, "state": None,
                                     "deleted": {}, "changed": 0, "removed": 0})
        if since > r["version"]:
            # El cliente dice ir por delante (p. ej. tras restaurar una copia): se le manda todo.
            return h.send_json(200, {**base, "since": since, "full": True, "unchanged": False, "state": visible,
                                     "deleted": {}, "changed": None, "removed": 0,
                                     "note": f"Tu versión ({since}) va por delante de la del servidor ({r['version']}): se envía el estado completo."})
        if since < r["version"] - DELTA_KEEP:
            # Demasiado atrasado para dar garantías: se envía todo.
            return h.send_json(200, {**base, "since": since, "full": True, "unchanged": False, "state": visible,
                                     "deleted": {}, "changed": None, "removed": 0,
                                     "note": f"La versión {since} es más antigua que las {DELTA_KEEP} últimas: se envía el estado completo."})
        delta = delta_since(estado, r["version"], since)
        delta["state"] = {k: v for k, v in delta["state"].items() if u["role"] in READ.get(k, set(ROLES))}
        delta["deleted"] = {k: v for k, v in delta["deleted"].items() if u["role"] in READ.get(k, set(ROLES))}
        delta["changed"] = sum(map(len, delta["state"].values()))
        delta["removed"] = sum(map(len, delta["deleted"].values()))
        return h.send_json(200, {**base, "since": since, "full": False, "unchanged": False, "delta": True, **delta})
    h.send_json(200, {**base, "full": True, "unchanged": False, "state": visible, "deleted": {}, "changed": None, "removed": 0})


_EXCHANGE_STATUS_LOCK = threading.Lock()
_EXCHANGE_STATUS = {}


def exchange_status_record(source, result=None, error=None):
    with _EXCHANGE_STATUS_LOCK:
        status = _EXCHANGE_STATUS.setdefault(source, {})
        status.update(checkedAt=now(), error=error, available=error is None)
        if result is not None:
            status.update(lastSuccessAt=now(), publishedAt=result.get("publishedAt"), source=result.get("source"))


@route("GET", "/api/exchange/status", roles=ADMINS | {"ECONOMICO", "CONTADOR", "SUPERVISOR"})
def exchange_status(h, u, _):
    with _EXCHANGE_STATUS_LOCK:
        sources = {name: dict(_EXCHANGE_STATUS.get(name, {})) for name in ("elTOQUE", "Divisa")}
    sources["elTOQUE"]["retryAfterSeconds"] = eltoque.retry_after_seconds()
    h.send_json(200, {"ok": True, "sources": sources, "observedAt": now(), "scope": "Estado de este proceso; se reinicia con el servidor."})


@route("GET", "/api/exchange/eltoque", roles=ADMINS | {"ECONOMICO", "CONTADOR", "SUPERVISOR"})
def exchange_eltoque(h, u, _):
    """Devuelve una referencia validada; no escribe en la base de datos."""
    try:
        result = eltoque.fetch_rates()
    except eltoque.RateError as exc:
        exchange_status_record("elTOQUE", error=str(exc))
        return h.err(502, str(exc))
    exchange_status_record("elTOQUE", result=result)
    h.send_json(200, {"ok": True, **result})


@route("GET", "/api/exchange/divisa", roles=ADMINS | {"ECONOMICO", "CONTADOR", "SUPERVISOR"})
def exchange_divisa(h, u, _):
    """Obtiene una referencia gratuita para revisión, sin escribir tasas."""
    try:
        result = divisa.fetch_rates()
    except divisa.RateError as exc:
        exchange_status_record("Divisa", error=str(exc))
        return h.err(502, str(exc))
    exchange_status_record("Divisa", result=result)
    h.send_json(200, {"ok": True, **result})


def revisar_integridad(estado):
    """Comprueba el estado guardado sin modificarlo (informe para el titular).

    Devuelve una lista de hallazgos con severidad. Es la versión «de consulta» de
    la guarda: sirve para detectar a posteriori ediciones hechas por detrás
    (SQLite abierto a mano, copia retocada) sin bloquear la operación normal.
    """
    hallazgos = []
    if not isinstance(estado, dict):
        return [{"severidad": "alta", "tipo": "documento", "detalle": "El estado guardado no es un objeto."}]
    # 1) Estructura y contenido no válido.
    try:
        guarda.validar(json.loads(json.dumps(estado)), modo="reparar")
    except guarda.GuardaError as exc:
        for motivo in exc.motivos[:20]:
            hallazgos.append({"severidad": "alta", "tipo": "estructura", "detalle": motivo})
    # 2) Importes descuadrados.
    for aviso in guarda._avisos_aritmeticos(estado)[:20]:
        hallazgos.append({"severidad": "media", "tipo": "importe", "detalle": aviso})
    # 3) Existencias distintas de las que resultan del libro de movimientos.
    calculado = guarda.recalcular_existencias(estado)
    for prod in estado.get("products") or []:
        if not isinstance(prod, dict) or prod.get("id") is None:
            continue
        esperado = calculado.get(str(prod["id"]))
        if not esperado:
            continue
        if abs(guarda._redondear(prod.get("stockActual")) - esperado["stockActual"]) > guarda.TOLERANCIA:
            hallazgos.append({"severidad": "alta", "tipo": "existencias",
                              "detalle": f"«{str(prod.get('name'))[:60]}»: guardado {prod.get('stockActual')}, "
                                         f"libro de movimientos {esperado['stockActual']}"})
    # 4) Movimientos que apuntan a productos o almacenes inexistentes.
    productos = {str(p.get("id")) for p in estado.get("products") or [] if isinstance(p, dict)}
    almacenes = {str(w.get("id")) for w in estado.get("warehouses") or [] if isinstance(w, dict)}
    for mov in estado.get("movements") or []:
        if not isinstance(mov, dict) or mov.get("deletedAt"):
            continue
        if mov.get("productId") is not None and str(mov.get("productId")) not in productos:
            hallazgos.append({"severidad": "media", "tipo": "referencia",
                              "detalle": f"movimiento {str(mov.get('id'))[:30]} con producto inexistente"})
        if mov.get("warehouseId") and str(mov.get("warehouseId")) not in almacenes:
            hallazgos.append({"severidad": "baja", "tipo": "referencia",
                              "detalle": f"movimiento {str(mov.get('id'))[:30]} con almacén inexistente"})
    return hallazgos[:60]


@route("GET", "/api/integrity/verify", roles=ADMINS | {"ECONOMICO", "CONTADOR", "AUDITOR", "SUPERVISOR"})
def integrity_verify(h, u, _):
    """Informe de integridad de los datos guardados (solo lectura)."""
    r = q("SELECT version,data,updated_at,updated_by FROM app_state WHERE id=1", one=True)
    estado = json.loads(r["data"]) if r and r["data"] else {}
    hallazgos = revisar_integridad(estado)
    por_severidad = {}
    for hallazgo in hallazgos:
        por_severidad[hallazgo["severidad"]] = por_severidad.get(hallazgo["severidad"], 0) + 1
    h.send_json(200, {
        "ok": not any(x["severidad"] in ("alta", "critica") for x in hallazgos),
        "version": r["version"] if r else 0,
        "updatedAt": r["updated_at"] if r else None,
        "updatedBy": r["updated_by"] if r else None,
        "checkedAt": now(),
        "resumen": por_severidad,
        "hallazgos": hallazgos,
        "sello": guarda.sello(estado) if isinstance(estado, dict) else None,
        "nota": "Comprobación de solo lectura: no modifica los datos. Ejecútela tras una "
                "restauración o cuando sospeche de cambios externos.",
    })


@route("GET", "/api/state/version")
def state_version(h, u, _):
    r = q("SELECT version,updated_by,updated_at FROM app_state WHERE id=1", one=True)
    h.send_json(200, {"version": r["version"], "updatedBy": r["updated_by"], "closed": len(closed_set())})


@route("PUT", "/api/state")
def state_put(h, u, _):
    try:
        b = h.body(max_bytes=MAX_STATE)
    except PayloadTooLarge:
        return h.err(413, f"El estado de la base es demasiado grande para guardarlo (máximo {MAX_STATE // (1024 * 1024)} MB). "
                          "Limpia los almacenes que no uses o recorta el historial de entradas (Copias → estado).")
    informe = {}
    with _lock:
        r = q("SELECT * FROM app_state WHERE id=1", one=True)
        if int(b.get("version", -1)) != r["version"]:
            return h.send_json(409, {"error": "Otro usuario guardó cambios antes. Se recargarán los datos.", "version": r["version"]})
        new = b.get("state")
        if r["data"] is not None and isinstance(new, dict):
            # Clientes con vistas de estado por rol omiten secciones no autorizadas;
            # conservarlas aquí evita borrar datos ocultos en un guardado legítimo.
            # Si alguien las incluye y altera a mano, validate_change sigue rechazando
            # el cambio porque el rol no figura en WRITE[sección].
            old = json.loads(r["data"]) or {}
            if old.get("resetEpoch") and new.get("resetEpoch") != old["resetEpoch"]:
                return h.err(409, "El proyecto fue vaciado. Actualice el cliente y revise sus cambios offline; no se permite restaurarlos automáticamente.")
            for k in WRITE:
                if k not in new and k in old:
                    new[k] = old[k]
        # El estado se guarda limpio: sin existencias de almacenes ya borrados y
        # con el historial de entradas dentro de su presupuesto. Sin esto el estado
        # crece sin límite y el guardado acaba rechazándose por tamaño (413), con
        # lo que los cambios se pierden al recargar.
        if r["data"] is None:
            if u["role"] not in ADMINS: return h.err(403, "Solo un administrador puede inicializar los datos.")
        else:
            bad = validate_change(json.loads(r["data"]), new, u["role"], closed_set())
            if bad: return h.err(*bad)
        # Un estado nulo borraría el negocio: solo la operación administrativa de
        # vaciado puede hacerlo, y esta ruta nunca la sustituye.
        if isinstance(new, dict) or new is None:
            if new is None:
                return h.err(400, "El estado no puede quedar vacío desde este guardado. "
                                  "Use «Vaciar proyecto» con su aprobación para borrar los datos.")
        if isinstance(new, dict):
            # Guarda de integridad (defensa en profundidad): rechaza tipos imposibles,
            # NaN/Infinity, claves de contaminación de prototipo, identificadores
            # duplicados y fechas inválidas; recalcula importes y existencias con el
            # libro de movimientos. Lo que repara se audita y se informa al cliente.
            try:
                informe = guarda.validar(new, modo=os.environ.get("STATE_GUARD_MODE", "reparar"))
            except guarda.GuardaError as exc:
                audit(u["username"], "STATE_REJECTED",
                      f"Guardado bloqueado: {exc.mensaje} · {'; '.join(exc.motivos[:3])}", h.ip())
                return h.send_json(exc.codigo, {**exc.as_dict(), "version": r["version"]})
            compactar_estado(new)
        v = r["version"] + 1
        q("UPDATE app_state SET version=?, data=?, updated_at=?, updated_by=? WHERE id=1",
          (v, json.dumps(new, ensure_ascii=False, separators=(",", ":")), now(), u["display_name"]))
        index_state_changes(new, v)
    if r["data"] is None: audit(u["username"], "SEED", "Datos iniciales cargados desde el Excel", h.ip())
    if informe.get("repaired"):
        audit(u["username"], "STATE_REPAIRED",
              f"{informe['repaired']} producto(s) con existencias corregidas por el libro de movimientos · v{v}", h.ip())
    if informe.get("warnings"):
        audit(u["username"], "STATE_WARN",
              f"Importes descuadrados detectados: {informe['warnings'][0][:120]}", h.ip())
    h.send_json(200, {"ok": True, "version": v, "integrity": informe})


RESET_TABLES = {"closedDays": "closed_days", "finEntries": "fin_asientos", "finLines": "fin_lineas",
                "finMetrics": "fin_metricas", "finRecurring": "fin_recurrentes", "finBudgets": "fin_presupuestos"}


def reset_preview():
    with _lock:
        row = q("SELECT version,data FROM app_state WHERE id=1", one=True)
        state = json.loads(row["data"]) if row["data"] else {}
        tables = {k: [dict(r) for r in q("SELECT * FROM " + t)] for k, t in RESET_TABLES.items()}
        counts = {k: len(state.get(k) or []) for k in ("products", "services", "serviceJobs", "movements", "cuadres", "rates", "priceHistory",
                  "warehouses", "warehouseEntries", "customers", "credits", "suppliers", "supplierReceipts", "fichas", "ipvControls", "surveys", "weekly", "audit")}
        counts.update({k: len(v) for k, v in tables.items()})
        fingerprint = hashlib.sha256(json.dumps([row["version"], state, tables], sort_keys=True).encode()).hexdigest()
        return {"version": row["version"], "previewId": fingerprint, "counts": counts}


@route("GET", "/api/project/reset-preview", roles={"ADMINISTRADOR"})
def project_reset_preview(h, u, _):
    h.send_json(200, {"ok": True, **reset_preview()})


@route("POST", "/api/project/reset", roles={"ADMINISTRADOR"})
def reset_project(h, u, _):
    """Borrado operativo explícito con copia verificada y barrera anti-fusión offline."""
    if u["role"] != "ADMINISTRADOR":
        return h.err(403, "Solo Administrador puede vaciar el proyecto.")
    b = h.body()
    if not isinstance(b, dict) or b.get("confirmation") != "VACIAR PROYECTO" or type(b.get("version")) is not int:
        return h.err(400, "Confirme VACIAR PROYECTO y la versión revisada.")
    # Reautenticación independiente, limitada por cuenta y con TOTP de un solo uso.
    with _lock:
        usr = q("SELECT * FROM users WHERE username=?", (u["username"],), one=True)
        key = "reset:" + u["username"]
        failed = q("SELECT * FROM fails WHERE k=?", (key,), one=True)
        if failed and failed["until"] > now():
            return h.err(429, "Demasiados intentos de vaciado. Espere cinco minutos.")
        step = None
        if usr and usr["active"] and usr["role"] == "ADMINISTRADOR" and check_pw(str(b.get("password", "")), usr["pw_hash"]):
            if not usr["totp_enabled"]:
                return h.err(403, "Active la verificación en dos pasos en Ajustes antes de vaciar el proyecto.")
            step = totp_verify(usr["totp_secret"], b.get("code"), usr["totp_last"])
        if not step:
            attempts = (failed["n"] if failed else 0) + 1
            q("INSERT OR REPLACE INTO fails(k,n,until) VALUES(?,?,?)", (key, 0 if attempts >= 5 else attempts, now() + 300 if attempts >= 5 else 0))
            return h.err(403, "Contraseña o código de verificación incorrecto o ya utilizado. Use su contraseña (no la del aprobador) y espere un código 2FA nuevo. Compruebe la hora automática del teléfono y del servidor.")
        preview = reset_preview()
        if b.get("previewId") != preview["previewId"] or b["version"] != preview["version"]:
            return h.err(409, "La vista previa cambió. Ábrala de nuevo antes de confirmar.")
        try:
            require_critical_approval(b.get("approvalId"), "reset", preview["previewId"], u["username"])
        except ValueError as exc:
            return h.err(403, str(exc))
        q("UPDATE users SET totp_last=? WHERE id=?", (step, usr["id"]))
        q("DELETE FROM fails WHERE k=?", (key,))
    expected = b["version"]
    tables = RESET_TABLES
    with _lock:
        if reset_preview()["previewId"] != b["previewId"]:
            return h.err(409, "La vista previa cambió después de verificar la identidad. Revísela de nuevo.")
        row = q("SELECT version,data FROM app_state WHERE id=1", one=True)
        if not row or row["version"] != expected:
            return h.err(409, "Los datos cambiaron. Recargue antes de vaciar.")
        original = json.loads(row["data"]) if row["data"] else None
        snapshot = {key: [dict(r) for r in q("SELECT * FROM " + table)] for key, table in tables.items()}
    try:
        backup = make_backup("pre-reset-" + secrets.token_hex(6), u["username"])
        verified = read_backup(backup)
        if verified.get("version") != expected or verified.get("state") != original or any(verified.get(k) != v for k, v in snapshot.items()):
            return h.err(409, "Los datos cambiaron durante la copia; no se borró nada.")
    except Exception:
        return h.err(503, "No se pudo verificar la copia previa; no se borró nada.")
    clean = {key: [] for key in ("products", "services", "serviceJobs", "movements", "cuadres", "audit", "rates", "priceHistory",
             "warehouses", "warehouseEntries", "customers", "credits", "suppliers", "supplierReceipts", "fichas", "ipvControls", "surveys")}
    clean.update(weekly={}, settings=(original or {}).get("settings", {}), resetEpoch=secrets.token_hex(16))
    clean, _changed = ensure_warehouses(clean)
    with _CHAIN_LOCK, _lock:
        try:
            CON.execute("BEGIN IMMEDIATE")
            row = CON.execute("SELECT version FROM app_state WHERE id=1").fetchone()
            if not row or row["version"] != expected or any([dict(r) for r in CON.execute("SELECT * FROM " + table)] != snapshot[key] for key, table in tables.items()):
                CON.rollback()
                return h.err(409, "Los datos cambiaron después de la copia; no se borró nada.")
            require_critical_approval(b.get("approvalId"), "reset", preview["previewId"], u["username"])
            version = expected + DELTA_KEEP + 1  # fuerza descarga completa a clientes atrasados
            CON.execute("UPDATE app_state SET version=?,data=?,updated_at=?,updated_by=? WHERE id=1",
                        (version, json.dumps(clean, ensure_ascii=False), now(), u["display_name"]))
            CON.execute("UPDATE fin_restaura SET permitir=1 WHERE id=1")
            for table in ("fin_lineas", "fin_asientos", "fin_metricas", "fin_recurrentes", "fin_presupuestos", "fin_periodos", "closed_days", "state_records"):
                CON.execute("DELETE FROM " + table)
            CON.execute("UPDATE fin_restaura SET permitir=0 WHERE id=1")
            index_state_changes(clean, version, transactional=True)
            CON.execute("DELETE FROM sessions")
            CON.execute("UPDATE critical_requests SET consumed=1 WHERE id=?", (b["approvalId"],))
            last = CON.execute("SELECT hash FROM audit ORDER BY id DESC LIMIT 1").fetchone()
            prev = (last["hash"] if last else "") or ""
            ts, ip, text = now(), h.ip(), "Vaciado operativo; copia previa: " + backup
            digest = _hash_auditoria(prev, ts, u["username"], "PROJECT_RESET", text, ip)
            CON.execute("INSERT INTO audit(ts,user,action,details,ip,prev,hash) VALUES(?,?,?,?,?,?,?)",
                        (ts, u["username"], "PROJECT_RESET", text, ip, prev, digest))
            CON.commit()
        except Exception:
            CON.rollback()
            return h.err(500, "No se pudo vaciar; se revirtieron los cambios.")
    h.send_json(200, {"ok": True, "backup": backup, "version": version})


@route("POST", "/api/warehouses/clear", roles={"ADMINISTRADOR"})
def clear_warehouse(h, u, _):
    """Limpieza por almacén con copia verificada, versión y auditoría atómica."""
    b = h.body()
    if not isinstance(b, dict) or type(b.get("version")) is not int:
        return h.err(400, "Confirme la limpieza y proporcione la versión.")
    municipal = "municipalityIds" in b
    if municipal:
        ids = b.get("municipalityIds")
        # La confirmación es «LIMPIAR N MUNICIPIOS» con N = total de Cuba (168).
        # Se acepta también el texto histórico de 11 por compatibilidad con clientes viejos.
        expected_confirmation = f"LIMPIAR {len(ids) if isinstance(ids, list) else 0} MUNICIPIOS"
        if b.get("confirmation") not in (expected_confirmation, "LIMPIAR 11 MUNICIPIOS") or not isinstance(ids, list) or len(ids) != TOTAL_MUNICIPIOS or any(not isinstance(x, str) or not x for x in ids) or len(set(ids)) != TOTAL_MUNICIPIOS:
            return h.err(400, f"Confirme la limpieza de los {TOTAL_MUNICIPIOS} municipios y revise su selección.")
    elif b.get("confirmation") != "LIMPIAR" or not isinstance(b.get("warehouseId"), str) or not b["warehouseId"]:
        return h.err(400, "Confirme la limpieza y proporcione el almacén.")
    else:
        ids = [b["warehouseId"]]
    expected = b["version"]
    timestamp = int(time.time() * 1000)
    operation_id = secrets.token_hex(12)
    with _lock:
        row = q("SELECT version,data FROM app_state WHERE id=1", one=True)
        if not row or not row["data"]:
            return h.err(409, "No hay inventario guardado para limpiar.")
        if row["version"] != expected:
            return h.err(409, "El inventario cambió. Recargue y revise antes de limpiar.")
        state = json.loads(row["data"])
        closed = closed_set()
        if municipal:
            active = [w for w in state.get("warehouses", []) if isinstance(w, dict) and not w.get("deletedAt") and w.get("active") is not False]
            resolved = []
            for province, name, _code in CUBA_MUNICIPALITIES:
                matches = [w for w in active if _matches_municipality(w, province, name)]
                if len(matches) != 1 or not isinstance(matches[0].get("id"), str):
                    return h.err(409, f"Se necesita exactamente un almacén activo para {name}, {province}; revise los nombres.")
                resolved.append(matches[0]["id"])
            if len(set(resolved)) != TOTAL_MUNICIPIOS or set(resolved) != set(ids):
                return h.err(409, "Los municipios cambiaron desde la revisión. Recargue y confirme de nuevo.")
            ids = resolved
        prepared = state
        results = []
        try:
            for index, wid in enumerate(ids):
                prepared, detail = warehouse_clear.prepare(prepared, wid, closed, timestamp, u["display_name"], f"{operation_id}_{index}")
                results.append({"id": wid, **detail})
        except warehouse_clear.ClearError as exc:
            return h.err(exc.status, f"{next((w.get('name') for w in state.get('warehouses', []) if isinstance(w, dict) and w.get('id') == wid), wid)}: {exc}")
        details = {"changed": any(r["changed"] for r in results),
                   "products": sum(r["products"] for r in results), "movements": sum(r["movements"] for r in results),
                   "warehouse": f"{TOTAL_MUNICIPIOS} municipios" if municipal else (results[0].get("warehouse") or "Almacén"),
                   "warehouses": results if municipal else None}
    if not details["changed"]:
        return h.send_json(200, {"ok": True, "version": expected, **details})
    # Sin mantener _lock: make_backup también registra auditoría (_CHAIN_LOCK → _lock).
    try:
        backup = make_backup("pre-clear-" + secrets.token_hex(4), u["username"])
        verified = read_backup(backup)
        backup_closed = {d["date"] for d in verified.get("closedDays", [])}
        if verified.get("version") != expected or verified.get("state") != state or backup_closed != closed:
            return h.err(409, "La base cambió durante la copia. Recargue y vuelva a revisar la limpieza.")
    except Exception:
        return h.err(503, "No se pudo crear y verificar la copia previa; no se limpió el inventario.")

    # Misma jerarquía de bloqueos que audit(): _CHAIN_LOCK antes de _lock.
    with _CHAIN_LOCK, _lock:
        current = CON.execute("SELECT version FROM app_state WHERE id=1").fetchone()
        current_closed = {r["date"] for r in CON.execute("SELECT date FROM closed_days").fetchall()}
        if not current or current["version"] != expected or current_closed != closed:
            return h.err(409, "La base o los días cerrados cambiaron. Recargue antes de limpiar.")
        date = dt.datetime.fromtimestamp(timestamp / 1000, divisa._havana_zone()).date().isoformat()
        new_entry_ids = {f"e_clear_{operation_id}_{i}" for i, r in enumerate(results) if r["changed"]}
        for entry in prepared["warehouseEntries"]:
            if entry.get("id") in new_entry_ids:
                entry["date"] = date
        entity_id = ",".join(ids) if municipal else ids[0]
        prepared.setdefault("audit", []).insert(0, {"id": "a_clear_" + operation_id, "userId": u["id"],
            "userName": u["username"], "action": "CLEAR", "entity": "warehouse", "entityId": entity_id,
            "details": f"Limpieza · {details['warehouse']} · {details['products']} productos · {details['movements']} movimientos · copia {backup}", "timestamp": timestamp})
        version = expected + 1
        try:
            CON.execute("BEGIN IMMEDIATE")
            CON.execute("UPDATE app_state SET version=?,data=?,updated_at=?,updated_by=? WHERE id=1",
                (version, json.dumps(prepared, ensure_ascii=False, separators=(",", ":")), now(), u["display_name"]))
            index_state_changes(prepared, version, transactional=True)
            last = CON.execute("SELECT hash FROM audit ORDER BY id DESC LIMIT 1").fetchone()
            prev = (last["hash"] if last else "") or ""
            ts, ip = now(), h.ip()
            text = f"{entity_id} · {details['warehouse']} · {details['products']} productos · {details['movements']} movimientos · copia {backup}"
            digest = _hash_auditoria(prev, ts, u["username"], "WAREHOUSE_CLEAR", text, ip)
            CON.execute("INSERT INTO audit(ts,user,action,details,ip,prev,hash) VALUES(?,?,?,?,?,?,?)",
                (ts, u["username"], "WAREHOUSE_CLEAR", text, ip, prev, digest))
            CON.commit()
        except Exception:
            CON.rollback()
            return h.err(500, "No se pudo completar la limpieza; no se guardaron cambios.")
    h.send_json(200, {"ok": True, "version": version, "backup": backup, **details})


# ------------------------------------------------------------------ cierre del día
@route("POST", "/api/days/close", roles=CLOSE_DAY)
def day_close(h, u, _):
    b = h.body()
    d = str(b.get("date", ""))
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", d): return h.err(400, "Fecha inválida.")
    if q("SELECT 1 FROM closed_days WHERE date=?", (d,), one=True): return h.err(409, "Ese día ya está cerrado.")
    st = json.loads(q("SELECT data FROM app_state WHERE id=1", one=True)["data"] or "{}")
    snap = {"cuadre": next((c for c in (st.get("cuadres") or []) if c.get("date") == d), None),
            "movements": [m for m in (st.get("movements") or []) if m.get("date") == d]}
    q("INSERT INTO closed_days(date,closed_by,closed_at,note,snapshot) VALUES(?,?,?,?,?)",
      (d, u["display_name"], now(), str(b.get("note", ""))[:300], json.dumps(snap, ensure_ascii=False)))
    audit(u["username"], "DAY_CLOSE", f"{d} · {b.get('note', '')}", h.ip())
    h.send_json(200, {"ok": True})


@route("POST", "/api/days/reopen", roles={"ADMINISTRADOR"})
def day_reopen(h, u, _):
    b = h.body()
    reason = str(b.get("reason", "")).strip()
    if len(reason) < 5: return h.err(400, "Indica el motivo de la reapertura (mín. 5 caracteres).")
    q("DELETE FROM closed_days WHERE date=?", (b.get("date"),))
    audit(u["username"], "DAY_REOPEN", f"{b.get('date')} · motivo: {reason}", h.ip())
    h.send_json(200, {"ok": True})


# ------------------------------------------------------------------ copias
@route("GET", "/api/backups", roles=ADMINS)
def backups_list(h, u, _):
    out = []
    for f in sorted(os.listdir(BACKUPS), reverse=True):
        if f.endswith(".bak"):
            st = os.stat(os.path.join(BACKUPS, f))
            out.append({"name": f, "size": st.st_size, "createdAt": int(st.st_mtime), "kind": "auto" if "_auto" in f else "manual"})
    h.send_json(200, {"backups": out, "keep": BACKUP_KEEP, "hour": BACKUP_HOUR})


@route("POST", "/api/backups", roles=ADMINS)
def backups_create(h, u, _):
    h.send_json(200, {"ok": True, "name": make_backup("manual", u["username"])})


# ------------------------------------------------------------------ copia externa (S-14)
@route("GET", "/api/backups/external", roles=ADMINS)
def backups_external_status(h, u, _):
    """Destinos externos configurados y cómo fue la última réplica.

    Nunca devuelve contraseñas: de cada destino sale el tipo, dónde está y si usa
    credenciales.
    """
    config = copias_externas.leer_config()
    h.send_json(200, copias_externas.estado_salud(ULTIMA_REPLICA["parte"], config))


@route("POST", "/api/backups/external", roles=ADMINS)
def backups_external_run(h, u, _):
    """Reenvía la copia más reciente (o la indicada) a los destinos externos.

    Sirve para probar la carpeta de red o el WebDAV sin esperar a la copia de mañana, y
    para recuperar un destino que estaba caído.
    """
    body = h.body() or {}
    config = copias_externas.leer_config()
    if not config:
        return h.send_json(400, {"error": "No hay destinos externos configurados. "
                                          "Defina BACKUP_MIRROR_DIRS o BACKUP_WEBDAV_URL y reinicie el servidor."})
    nombre = (body.get("name") or "").strip()
    if nombre:
        try:
            nombre = copias_externas.nombre_seguro(nombre)
        except ValueError:
            return h.send_json(400, {"error": "Nombre de copia inválido."})
        if not os.path.exists(os.path.join(BACKUPS, nombre)):
            return h.send_json(404, {"error": "Esa copia no existe."})
    else:
        copias = sorted(f for f in os.listdir(BACKUPS) if f.endswith(".bak"))
        if not copias:
            return h.send_json(404, {"error": "Todavía no hay copias que enviar."})
        nombre = copias[-1]
    with open(os.path.join(BACKUPS, nombre), "rb") as f:
        blob = f.read()
    parte = replicar_copia(blob, nombre, u["username"])
    h.send_json(200, {"ok": bool(parte and parte["todoBien"]), "parte": parte,
                      "destinos": [copias_externas.limpiar_destino(d) for d in config]})


@route("GET", "/api/backups/:id", roles={"ADMINISTRADOR"})
def backups_download(h, u, name):
    data = read_backup(name)
    data.pop("users", None)  # nunca se descargan hashes de contraseñas
    audit(u["username"], "BACKUP_DOWNLOAD", name, h.ip())
    h.send_json(200, data)


def restore_into(cur, data, display_name):
    row = cur.execute("SELECT version FROM app_state WHERE id=1").fetchone()
    v = (row["version"] if row else 0) + 1
    cur.execute("UPDATE app_state SET version=?, data=?, updated_at=?, updated_by=? WHERE id=1",
                (v, json.dumps(data["state"], ensure_ascii=False) if data.get("state") else None,
                 now(), display_name))
    cur.execute("DELETE FROM state_records")
    index_state_changes(data.get("state") or {}, v, transactional=True, connection=cur.connection)
    cur.execute("DELETE FROM closed_days")
    # Las sesiones no se restauran nunca: se invalidan todas tras recuperar datos.
    cur.execute("DELETE FROM sessions")
    if "users" in data:
        cur.execute("DELETE FROM users")
        for usr in data.get("users", []):
            cur.execute("""INSERT INTO users
                (id,username,display_name,email,role,active,pw_hash,question,answer_hash,totp_secret,totp_pending,
                 totp_enabled,totp_last,recovery,created_at,last_login,pw_changed)
                VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (usr.get("id"), usr["username"], usr.get("display_name", usr["username"]), usr.get("email", ""),
                 usr.get("role", "ALMACENERO"), usr.get("active", 1), usr.get("pw_hash", ""), usr.get("question", ""),
                 usr.get("answer_hash", ""), usr.get("totp_secret"), usr.get("totp_pending"), usr.get("totp_enabled", 0),
                 usr.get("totp_last", 0), usr.get("recovery", "[]"), usr.get("created_at"), usr.get("last_login"), usr.get("pw_changed")))
    cur.executemany("INSERT INTO closed_days(date,closed_by,closed_at,note,snapshot) VALUES(?,?,?,?,?)",
        [(c["date"], c["closed_by"], c["closed_at"], c.get("note"), c.get("snapshot"))
         for c in data.get("closedDays", [])])
    # Esquema vigente. Acepta nombres de backups antiguos y falla toda la
    # restauración (rollback) si una fila contiene datos incompatibles.
    for lic in data.get("licenses", []):
        key = lic.get("key") or lic.get("token")
        if not key:
            continue
        cur.execute("""INSERT OR IGNORE INTO licenses
            (id,key,client_name,product,type,issued_at,expires_at,max_users,max_devices,features,active,created_by,created_at,last_verified,metadata)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (lic.get("id"), key, lic.get("client_name", ""), lic.get("product", LICENSE_PRODUCT),
             lic.get("type", "FULL"), lic.get("issued_at"), lic.get("expires_at"),
             lic.get("max_users", 10), lic.get("max_devices", 5), lic.get("features", '["*"]'),
             int(lic.get("active", lic.get("status", "active") not in (0, False, "inactive", "revoked"))),
             lic.get("created_by"), lic.get("created_at"), lic.get("last_verified"), lic.get("metadata")))
    for act in data.get("licenseActivations", []):
        license_key = act.get("license_key")
        license_id = act.get("license_id")
        if not license_key and license_id is not None:
            licrow = cur.execute("SELECT key FROM licenses WHERE id=?", (license_id,)).fetchone()
            license_key = licrow["key"] if licrow else None
        cur.execute("""INSERT OR IGNORE INTO license_activations
            (id,license_key,license_id,device_id,device_info,ip,activated_at,last_seen,active)
            VALUES(?,?,?,?,?,?,?,?,?)""",
            (act.get("id"), license_key, license_id, act.get("device_id"), act.get("device_info"),
             act.get("ip", ""), act.get("activated_at"), act.get("last_seen"), int(act.get("active", 1))))

    # Backups recientes llevan el módulo financiero completo. Los backups
    # anteriores carecen de estas claves: en ese caso se preservan las fin_* actuales.
    if "finAccounts" in data:
        # La restauración reemplaza los datos financieros y elimina primero dependencias FK.
        # El bypass explícito permite el reemplazo; fuera de esta transacción el libro es inmutable.
        cur.execute("UPDATE fin_restaura SET permitir=1 WHERE id=1")
        for sql in ("DELETE FROM fin_lineas", "DELETE FROM fin_asientos", "DELETE FROM fin_presupuestos",
                    "DELETE FROM fin_recurrentes", "DELETE FROM fin_centros", "DELETE FROM fin_cuentas",
                    "DELETE FROM fin_metricas", "DELETE FROM fin_qr", "DELETE FROM fin_periodos"):
            cur.execute(sql)
        cur.executemany("INSERT INTO fin_cuentas(id,codigo,nombre,naturaleza,saldo_normal,padre,corriente,tipo_costo,elemento_ncif,flujo_categoria,activa) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
            [(r["id"], r["codigo"], r["nombre"], r["naturaleza"], r["saldo_normal"], r.get("padre"), r.get("corriente", 0), r.get("tipo_costo"), r.get("elemento_ncif"), r.get("flujo_categoria", r.get("grupo_niif")), r.get("activa", 1)) for r in data["finAccounts"]])
        cur.executemany("INSERT INTO fin_centros(id,codigo,nombre,responsable,activa) VALUES(?,?,?,?,?)",
            [(r["id"], r["codigo"], r["nombre"], r.get("responsable", ""), r.get("activa", 1)) for r in data.get("finCenters", [])])
        cur.executemany("INSERT INTO fin_asientos(id,fecha,descripcion,referencia,origen,origen_ref,moneda,tasa_cambio,reversado_por,reversa_a,hash_prev,hash_libro,created_at,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            [(r["id"], r["fecha"], r.get("descripcion", ""), r.get("referencia", ""), r.get("origen", "MANUAL"), r.get("origen_ref"), r.get("moneda", r.get("moneda_orig", "USD")), r.get("tasa_cambio", 1.0), r.get("reversado_por"), r.get("reversa_a"), r.get("hash_prev"), r.get("hash_libro"), r.get("created_at"), r.get("created_by")) for r in data.get("finEntries", [])])
        cur.executemany("INSERT INTO fin_lineas(id,asiento_id,cuenta_id,centro_id,debe,haber) VALUES(?,?,?,?,?,?)",
            [(r["id"], r["asiento_id"], r["cuenta_id"], r.get("centro_id"), r.get("debe", 0), r.get("haber", 0)) for r in data.get("finLines", [])])
        cur.executemany("INSERT INTO fin_metricas(periodo,visitantes,registros,compras,clientes_nuevos,usuarios_activos,gasto_marketing,costo_infra,mrr) VALUES(?,?,?,?,?,?,?,?,?)",
            [(r["periodo"], r.get("visitantes", 0), r.get("registros", 0), r.get("compras", 0), r.get("clientes_nuevos", 0), r.get("usuarios_activos", 0), r.get("gasto_marketing", 0), r.get("costo_infra", 0), r.get("mrr", 0)) for r in data.get("finMetrics", [])])
        cur.executemany("INSERT INTO fin_qr(id,titular,banco,cuenta,moneda,referencia) VALUES(?,?,?,?,?,?)",
            [(r["id"], r.get("titular", ""), r.get("banco", ""), r.get("cuenta", ""), r.get("moneda", "USD"), r.get("referencia", "")) for r in data.get("finQr", [])])
        # Este registro ya está cifrado con la clave de datos del servidor; los respaldos
        # anteriores que no traen la sección lo preservan en vez de borrarlo.
        if "finBankRefs" in data:
            cur.execute("DELETE FROM fin_bank_refs")
            cur.executemany("INSERT INTO fin_bank_refs(id,kind,payload,created_at,created_by) VALUES(?,?,?,?,?)",
                [(r["id"], r["kind"], sqlite3.Binary(base64.b64decode(r["payload"], validate=True)),
                  r["created_at"], r["created_by"]) for r in data.get("finBankRefs", [])])
        cur.executemany("INSERT INTO fin_recurrentes(id,nombre,categoria,monto,moneda,frecuencia,cuenta_id,centro_id,almacen,comprobante,inicio,fin,proximo,activo,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            [(r["id"], r["nombre"], r.get("categoria", ""), r["monto"], r.get("moneda", "USD"), r["frecuencia"], r.get("cuenta_id"), r.get("centro_id"), r.get("almacen", ""), r.get("comprobante", ""), r["inicio"], r.get("fin", ""), r["proximo"], r.get("activo", 1), r.get("created_at")) for r in data.get("finRecurring", [])])
        cur.executemany("INSERT INTO fin_presupuestos(id,tipo_periodo,periodo,cuenta_id,centro_id,monto,moneda) VALUES(?,?,?,?,?,?,?)",
            [(r["id"], r["tipo_periodo"], r["periodo"], r["cuenta_id"], r.get("centro_id"), r["monto"], r.get("moneda", "USD")) for r in data.get("finBudgets", [])])
        if "finProfile" in data and data["finProfile"]:
            cur.execute("DELETE FROM fin_perfil")
            filas_perfil = data["finProfile"] if isinstance(data["finProfile"], list) else [{"id": 1, "data": json.dumps(data["finProfile"], ensure_ascii=False)}]
            cur.executemany(
                "INSERT INTO fin_perfil(id,data) VALUES(?,?)",
                [(int(r.get("id", 1)), r["data"] if isinstance(r.get("data"), str) else json.dumps(r, ensure_ascii=False)) for r in filas_perfil],
            )
        cur.execute("UPDATE fin_restaura SET permitir=0 WHERE id=1")
    return v


@route("POST", "/api/backups/rehearse", roles={"ADMINISTRADOR"})
def backups_rehearse(h, u, _):
    b = h.body()
    if not isinstance(b.get("name"), str):
        return h.err(400, "Seleccione una copia.")
    data = read_backup(b["name"])
    # Anonymous in-memory SQLite clone: never changes the live database or sessions.
    scratch = sqlite3.connect(":memory:")
    scratch.row_factory = sqlite3.Row
    try:
        with _lock:
            CON.backup(scratch)
        scratch.execute("PRAGMA foreign_keys=ON")
        scratch.execute("BEGIN IMMEDIATE")
        version = restore_into(scratch.cursor(), data, u["display_name"])
        if scratch.execute("PRAGMA integrity_check").fetchone()[0] != "ok" or scratch.execute("PRAGMA foreign_key_check").fetchall():
            raise ValueError("La copia no supera las comprobaciones de integridad o referencias.")
        scratch.commit()
        state = json.loads(scratch.execute("SELECT data FROM app_state WHERE id=1").fetchone()[0] or '{}')
        counts = {k: len(state.get(k) or []) for k in ("products", "movements", "customers", "cuadres")}
        counts["users"] = scratch.execute("SELECT count(*) FROM users").fetchone()[0]
    except (ValueError, KeyError, TypeError, sqlite3.Error):
        return h.err(400, "La restauración de ensayo falló. No se modificaron los datos operativos.")
    finally:
        scratch.close()
    q("INSERT OR REPLACE INTO rehearsal_results VALUES(?,?,?)", (b["name"], backup_digest(data), now()))
    audit(u["username"], "BACKUP_REHEARSAL", b["name"], h.ip())
    h.send_json(200, {"ok": True, "counts": counts, "integrity": "ok", "note": "Restaurada en SQLite temporal; producción sin cambios, salvo este registro de auditoría."})


@route("POST", "/api/backups/:id", roles={"ADMINISTRADOR"})
def backups_restore(h, u, name):
    data = read_backup(name)
    b = h.body()
    try:
        require_critical_approval(b.get("approvalId"), "restore", backup_digest(data), u["username"])
    except ValueError as exc:
        return h.err(403, str(exc))
    try:
        guarda.validar(data.get("state") or {}, modo=os.environ.get("STATE_GUARD_MODE", "reparar"))
    except guarda.GuardaError as exc:
        audit(u["username"], "BACKUP_RESTORE_REJECTED",
              f"{name}: {exc.mensaje} · {'; '.join(exc.motivos[:3])}", h.ip())
        return h.send_json(exc.codigo, {"error": "La copia contiene datos no válidos y no se ha restaurado. " + exc.mensaje,
                                        "motivos": exc.motivos[:10], "code": "BACKUP_REJECTED"})
    make_backup("pre-restore", u["username"])


    def authorized_restore(cur):
        require_critical_approval(b.get("approvalId"), "restore", backup_digest(data), u["username"])
        v = restore_into(cur, data, u["display_name"])
        cur.execute("UPDATE critical_requests SET consumed=1 WHERE id=?", (b["approvalId"],))
        return v
    v = financial_transaction(authorized_restore)
    audit(u["username"], "BACKUP_RESTORE", name, h.ip())
    h.send_json(200, {"ok": True, "version": v})


@route("GET", "/api/changelog")
def changelog(h, u, _):
    """Novedades dentro de la app: entradas del CHANGELOG.md del repo (solo lectura)."""
    try:
        txt = open(os.path.join(ROOT, "CHANGELOG.md"), encoding="utf-8").read()
    except OSError:
        return h.send_json(200, {"entries": []})
    entries, cur = [], None
    for line in txt.splitlines():
        if line.startswith("## "):
            if cur: entries.append(cur)
            cur = {"titulo": line[3:].strip(), "puntos": []}
        elif cur and line.startswith("- "):
            cur["puntos"].append(line[2:].strip())
        if len(entries) >= 6 and cur is None: break
    if cur: entries.append(cur)
    h.send_json(200, {"entries": entries[:6]})


@route("GET", "/api/metrics", roles=ADMINS | {"ECONOMICO", "CONTADOR", "AUDITOR", "SUPERVISOR"})
def metrics(h, u, _):
    """Métricas 100% locales y agregadas (sin datos personales ni envíos fuera).
    
    Incluye métricas de latencia (p50/p95/p99) y tasas 4xx/5xx por ruta
    para monitoreo de rendimiento del servidor.
    """
    r = q("SELECT version, data, updated_at FROM app_state WHERE id=1", one=True)
    st = json.loads(r["data"]) if r and r["data"] else {}
    conteos = {k: len(st.get(k) or []) for k in ("products", "movements", "customers", "credits", "fichas", "ipvControls", "warehouses")}
    copias = [f for f in os.listdir(BACKUPS) if f.endswith(".bak")] if os.path.isdir(BACKUPS) else []
    lic = get_active_license_info()
    metricas_latencia = obtener_metricas_latencia()
    h.send_json(200, {
        "appVersion": "1.1.0", "stateVersion": r["version"] if r else 0,
        "conteos": conteos,
        "usuariosPorRol": {row["role"]: row["n"] for row in q("SELECT role, COUNT(*) n FROM users WHERE active=1 GROUP BY role")},
        "copias": {"total": len(copias), "ultima": max(copias) if copias else None},
        "bdBytes": os.path.getsize(DB_PATH) if os.path.exists(DB_PATH) else 0,
        "licencia": {"tipo": (lic.get("payload") or {}).get("type"), "valida": bool(lic.get("valid"))},
        "latencia": metricas_latencia,
        "modoDegradado": MODO_DEGRADADO,
    })


@route("POST", "/api/modo-degradado", roles={"ADMINISTRADOR"})
def modo_degradado(h, u, _):
    """Activa o desactiva el modo degradado del servidor (S-05, ciclo 2).
    
    En modo degradado, la Web entra en modo lectura con datos locales y
    banner claro cuando el servidor no responde. Este endpoint permite
    activarlo/desactivarlo manualmente para pruebas o mantenimiento.
    """
    global MODO_DEGRADADO, MODO_DEGRADADO_HASTA
    b = h.body()
    activar = bool(b.get("activar", False))
    minutos = int(b.get("minutos", 0) or 0)
    
    if activar:
        MODO_DEGRADADO = True
        MODO_DEGRADADO_HASTA = now() + minutos * 60 if minutos > 0 else 0.0
        audit(u["username"], "MODO_DEGRADADO_ACTIVADO", f"minutos={minutos}", h.ip())
        return h.send_json(200, {"ok": True, "modoDegradado": True, "hasta": MODO_DEGRADADO_HASTA})
    else:
        MODO_DEGRADADO = False
        MODO_DEGRADADO_HASTA = 0.0
        audit(u["username"], "MODO_DEGRADADO_DESACTIVADO", "", h.ip())
        return h.send_json(200, {"ok": True, "modoDegradado": False})


PRINT_KINDS = {"ticket", "reimpresion", "prueba"}


@route("POST", "/api/prints", roles={"ADMINISTRADOR", "JEFE", "SUPERVISOR", "ECONOMICO", "CONTADOR", "AUDITOR", "ALMACENERO", "VENDEDOR"})
def print_record(h, u, _):
    """Registra que se imprimió un ticket (S-10).

    Solo guarda la referencia de la venta y el código de verificación: ni el
    contenido del ticket ni datos del cliente. Sirve para responder «¿quién
    sacó este papel y cuándo?».
    """
    b = h.body()
    sale_id = str(b.get("saleId", "")).strip()[:60]
    code = str(b.get("code", "")).strip().upper()[:12]
    width = 80 if int(b.get("width", 58) or 58) == 80 else 58
    kind = str(b.get("kind", "ticket")).strip().lower()
    if kind not in PRINT_KINDS: kind = "ticket"
    copies = max(1, min(20, int(b.get("copies", 1) or 1)))
    if not sale_id and not code:
        return h.err(400, "Falta la venta o el código del ticket.")
    q("INSERT INTO print_log(ts,user,sale_id,code,width,kind,copies,ip) VALUES(?,?,?,?,?,?,?,?)",
      (now(), u["username"], sale_id, code, width, kind, copies, h.ip()))
    h.send_json(200, {"ok": True})


@route("GET", "/api/prints", roles=ADMINS | {"ECONOMICO", "CONTADOR", "AUDITOR", "SUPERVISOR"})
def print_list(h, u, _):
    """Últimas impresiones registradas, de la más reciente a la más antigua (S-10)."""
    qs = parse_qs(urlparse(h.path).query)
    try:
        limit = max(1, min(500, int((qs.get("limit") or ["100"])[0])))
    except ValueError:
        limit = 100
    donde, args = "", []
    if qs.get("sale") and re.fullmatch(r"[\w\-]{1,60}", qs["sale"][0]):
        donde, args = " WHERE sale_id=?", [qs["sale"][0]]
    filas = q(f"SELECT ts,user,sale_id,code,width,kind,copies FROM print_log{donde} ORDER BY id DESC LIMIT ?",
              (*args, limit))
    total = q("SELECT COUNT(*) n FROM print_log", one=True)["n"] or 0
    h.send_json(200, {"total": total, "prints": [dict(x) for x in filas]})


@route("GET", "/api/security-log", roles=ADMINS | {"ECONOMICO", "CONTADOR", "AUDITOR", "SUPERVISOR"})
def sec_log(h, u, _):
    """Registro de seguridad paginado (S-03).

    Parámetros: `limit` (1-500, por defecto 200), `page` (desde 1), `offset` (alternativa a
    `page`) y `q` (texto libre en la acción, el usuario o el detalle).
    """
    qs = parse_qs(urlparse(h.path).query)

    def entero(nombre, defecto, minimo, maximo):
        try:
            valor = int((qs.get(nombre) or [str(defecto)])[0])
        except ValueError:
            return defecto
        return max(minimo, min(maximo, valor))

    limit = entero("limit", 200, 1, 500)
    page = entero("page", 1, 1, 100000)
    offset = entero("offset", (page - 1) * limit, 0, 10 ** 7)
    texto = ((qs.get("q") or [""])[0] or "").strip()[:80]
    donde, args = "", []
    if texto:
        donde = " WHERE action LIKE ? OR user LIKE ? OR details LIKE ?"
        args = [f"%{texto}%"] * 3
    total = q(f"SELECT COUNT(*) n FROM audit{donde}", tuple(args), one=True)["n"] or 0
    rows = q(f"SELECT id,ts,user,action,details,ip,hash FROM audit{donde} ORDER BY id DESC LIMIT ? OFFSET ?",
             (*args, limit, offset))
    paginas = max(1, (total + limit - 1) // limit)
    # S-01: se enseña el hash corto y el id de cada línea; con ellos se puede comprobar la cadena.
    registros = []
    for r in rows:
        fila = dict(r)
        fila["hashShort"] = (fila.get("hash") or "")[:12]
        fila.pop("hash", None)
        registros.append(fila)
    h.send_json(200, {"log": registros, "total": total, "page": page, "pages": paginas,
                      "limit": limit, "offset": offset, "hasMore": offset + len(rows) < total})


@route("GET", "/api/security-log/verify", roles=ADMINS | {"ECONOMICO", "CONTADOR", "AUDITOR", "SUPERVISOR"})
def sec_log_verify(h, u, _):
    """Comprueba la cadena del registro de seguridad (S-01).

    Recorre todas las líneas y confirma que cada una apunta a la anterior y que sus datos
    coinciden con su hash. Devuelve `ok`, cuántas líneas revisó y, si algo no cuadra, cuál.
    """
    qs = parse_qs(urlparse(h.path).query)
    desde = 1
    hasta = None
    try:
        if qs.get("from"):
            desde = max(1, int(qs["from"][0]))
        if qs.get("to"):
            hasta = max(1, int(qs["to"][0]))
    except ValueError:
        pass
    resultado = verificar_auditoria(desde, hasta)
    resultado["from"], resultado["to"] = desde, hasta
    resultado["checkedAt"] = now()
    h.send_json(200, resultado)


@route("GET", "/api/security-log/anchors", roles=ADMINS | {"ECONOMICO", "CONTADOR", "AUDITOR", "SUPERVISOR"})
def sec_anchors(h, u, _):
    """Lista los anclajes firmados del sello y comprueba si siguen valiendo (S-12)."""
    datos = verificar_anclajes()
    datos["comprobadoEn"] = now()
    h.send_json(200, datos)


@route("POST", "/api/security-log/anchor", roles=ADMINS | {"ECONOMICO", "CONTADOR", "SUPERVISOR"})
def sec_anchor(h, u, _):
    """Ancla el sello actual del registro: queda una línea firmada e independiente (S-12)."""
    cuerpo = h.body()
    nuevo, estado, sello = crear_anclaje(u["username"], h.ip(), str(cuerpo.get("note") or ""))
    if nuevo is None:
        h.send_json(409, {"ok": False,
                          "error": "No se ancla un registro que no cuadra. Revise la cadena antes de sellarla.",
                          "chain": estado})
        return
    filas = q("SELECT COUNT(*) n FROM audit", one=True)["n"] or 0
    h.send_json(200, {"ok": True, "id": nuevo, "lineas": filas, "head": estado.get("head"),
                      "headShort": (estado.get("head") or "")[:12],
                      "firmado": True, "checked": estado.get("checked"),
                      "tsa": {k: v for k, v in sello.items() if k != "token"}})


@route("GET", "/api/security-log/anchor-token/:id", roles=ADMINS | {"ECONOMICO", "CONTADOR", "AUDITOR", "SUPERVISOR"})
def sec_anchor_token(h, u, aid):
    """Descarga el token de tiempo (DER) de un anclaje, para verificarlo con `openssl ts`."""
    try:
        aid = int(aid)
    except (TypeError, ValueError):
        h.send_json(400, {"ok": False, "error": "El anclaje indicado no es válido."})
        return
    fila = q("SELECT id, tsa_token FROM audit_anchors WHERE id=?", (aid,), one=True)
    if not fila:
        h.send_json(404, {"ok": False, "error": "Ese anclaje no existe."})
        return
    if not fila["tsa_token"]:
        h.send_json(404, {"ok": False, "error": "Ese anclaje no tiene sello de tiempo."})
        return
    try:
        crudo = base64.b64decode(fila["tsa_token"])
    except Exception:
        h.send_json(500, {"ok": False, "error": "El token guardado no se puede leer."})
        return
    h.send_bytes(200, crudo, "application/timestamp-reply", f"anclaje-{aid}.tsr")


@route("DELETE", "/api/security-log/anchor/:id", roles=ADMINS)
def sec_anchor_delete(h, u, aid):
    """Borra un anclaje (solo Administrador y Jefe). Se registra en la auditoría."""
    try:
        aid = int(aid)
    except (TypeError, ValueError):
        h.send_json(400, {"ok": False, "error": "El anclaje indicado no es válido."})
        return
    row = q("SELECT id, lineas, head FROM audit_anchors WHERE id=?", (aid,), one=True)
    if not row:
        h.send_json(404, {"ok": False, "error": "Ese anclaje no existe."})
        return
    with _lock:
        CON.execute("DELETE FROM audit_anchors WHERE id=?", (aid,))
        CON.commit()
    audit(u["username"], "AUDIT_ANCHOR_DELETE", f"anclaje #{aid} · {row['lineas']} líneas · {(row['head'] or '')[:12]}", h.ip())
    h.send_json(200, {"ok": True, "deleted": 1})


# ------------------------------------------------------------------ anclaje del sello (S-12)
def _clave_anclaje() -> bytes:
    """Clave de las firmas de anclaje.

    Usa `NOVAGEST_ANCHOR_KEY` si está definida; si no, deriva una del secreto de licencia, para
    que una instalación normal no tenga que configurar nada más.
    """
    propia = os.environ.get("NOVAGEST_ANCHOR_KEY", "").strip()
    if propia:
        return propia.encode()
    return hmac.new(get_license_secret(), b"novagest-audit-anchor", hashlib.sha256).digest()


def _firmar_anclaje(ts, head, lineas) -> str:
    base = f"{ts}|{head}|{lineas}".encode()
    return hmac.new(_clave_anclaje(), base, hashlib.sha256).hexdigest()


# ------------------------------------------------- sello de tiempo RFC 3161 (S-13)
# Una firma HMAC dice «este sello lo hizo quien tiene la clave», pero no dice CUÁNDO: el reloj
# del servidor lo pone él mismo. Para eso está una **autoridad de sellado de tiempo** (TSA,
# RFC 3161): el servidor le manda la huella SHA-256 de la firma del anclaje y la TSA devuelve,
# firmado con su certificado, la fecha y hora en que lo recibió. Se guarda el token tal cual,
# para que un tercero pueda verificarlo por fuera con `openssl ts -verify`.
OID_SHA256 = "2.16.840.1.101.3.4.2.1"
OID_TSTINFO = "1.2.840.113549.1.9.16.1.4"


def _der_len(n):
    if n < 0x80:
        return bytes([n])
    crudo = n.to_bytes((n.bit_length() + 7) // 8, "big")
    return bytes([0x80 | len(crudo)]) + crudo


def _der(tag, cuerpo: bytes) -> bytes:
    return bytes([tag]) + _der_len(len(cuerpo)) + cuerpo


def _der_int(valor: int) -> bytes:
    if valor == 0:
        return _der(0x02, b"\x00")
    crudo = valor.to_bytes((valor.bit_length() + 8) // 8, "big")
    return _der(0x02, crudo)


def _der_oid(puntos: str) -> bytes:
    partes = [int(x) for x in puntos.split(".")]
    cuerpo = bytes([40 * partes[0] + partes[1]])
    for n in partes[2:]:
        trozos = [n & 0x7F]
        n >>= 7
        while n:
            trozos.append(0x80 | (n & 0x7F))
            n >>= 7
        cuerpo += bytes(reversed(trozos))
    return _der(0x06, cuerpo)


def _der_seq(*partes) -> bytes:
    return _der(0x30, b"".join(partes))


def _der_octets(datos: bytes) -> bytes:
    return _der(0x04, datos)


def _der_parse(crudo: bytes):
    """Lee una secuencia DER y devuelve [(etiqueta, valor)] del mismo nivel.

    Solo lo justo para entender una respuesta de sellado: etiquetas de un byte, longitud corta
    o larga. No se interpreta el contenido de los tipos que no se usan.
    """
    fuera, i = [], 0
    while i < len(crudo):
        tag = crudo[i]
        i += 1
        if i >= len(crudo):
            break
        n = crudo[i]
        i += 1
        if n & 0x80:
            largo = n & 0x7F
            n = int.from_bytes(crudo[i:i + largo], "big")
            i += largo
        fuera.append((tag, crudo[i:i + n]))
        i += n
    return fuera


def _der_texto_a_epoch(texto: bytes):
    """`20261026143700Z` (GeneralizedTime) → segundos desde 1970, en UTC."""
    t = texto.decode("ascii", "ignore").strip()
    if t.endswith("Z"):
        t = t[:-1]
    t = t.split(".")[0]
    try:
        return int(dt.datetime.strptime(t, "%Y%m%d%H%M%S").replace(tzinfo=dt.timezone.utc).timestamp())
    except ValueError:
        return None


def _tsa_peticion(digest: bytes) -> bytes:
    """TimeStampReq con la huella y un número aleatorio (nonce) para emparejar la respuesta."""
    imprint = _der_seq(_der_seq(_der_oid(OID_SHA256), b"\x05\x00"), _der_octets(digest))
    nonce = secrets.randbits(63) + 1
    return _der_seq(_der_int(1), imprint, _der_int(nonce), _der(0x01, b"\xff"))


def _tsa_leer_respuesta(crudo: bytes):
    """Saca de una TimeStampResp el estado, la hora sellada y la huella que firmó la TSA.

    Devuelve un diccionario con `ok`, `estado`, `detalle`, `ts` y `imprint`.
    """
    try:
        raiz = _der_parse(crudo)
        if not raiz or raiz[0][0] != 0x30:
            return {"ok": False, "estado": "respuesta_invalida", "detalle": "La respuesta no es una estructura DER."}
        partes = _der_parse(raiz[0][1])
        estado_txt = ""
        if partes and partes[0][0] == 0x30:
            estado_info = _der_parse(partes[0][1])
            estado = int.from_bytes(estado_info[0][1], "big") if estado_info and estado_info[0][0] == 0x02 else -1
            for tag, valor in estado_info[1:]:
                if tag in (0x30, 0x0C):
                    estado_txt = valor.decode("utf-8", "ignore")
            if estado not in (0, 1):
                return {"ok": False, "estado": "rechazada",
                        "detalle": f"La autoridad de sellado rechazó la petición (estado {estado}). {estado_txt}".strip()}
        if len(partes) < 2 or partes[1][0] != 0x30:
            return {"ok": False, "estado": "sin_token", "detalle": "La autoridad no devolvió el token de tiempo."}
        info = _der_parse(partes[1][1])
        if len(info) < 2 or info[1][0] != 0xA0:
            return {"ok": False, "estado": "token_invalido", "detalle": "El token no es un ContentInfo de CMS."}
        firmado = _der_parse(info[1][1])[0][1]
        trozos = _der_parse(firmado)
        if len(trozos) < 3 or trozos[2][0] != 0x30:
            return {"ok": False, "estado": "token_invalido", "detalle": "El token no trae el contenido firmado."}
        contenido = _der_parse(trozos[2][1])
        if len(contenido) < 2 or contenido[1][0] != 0xA0:
            return {"ok": False, "estado": "token_invalido", "detalle": "El token no trae el TSTInfo."}
        interno = _der_parse(contenido[1][1])
        if not interno or interno[0][0] != 0x04:
            return {"ok": False, "estado": "token_invalido", "detalle": "El TSTInfo no está en claro."}
        # interno[0] es el OCTET STRING; dentro va el TSTInfo como SEQUENCE.
        tst = _der_parse(_der_parse(interno[0][1])[0][1])
        if len(tst) < 5:
            return {"ok": False, "estado": "token_invalido", "detalle": "El TSTInfo está incompleto."}
        imprint = ""
        if tst[2][0] == 0x30:
            dentro = _der_parse(tst[2][1])
            if len(dentro) >= 2 and dentro[1][0] == 0x04:
                imprint = dentro[1][1].hex()
        ts = _der_texto_a_epoch(tst[4][1]) if tst[4][0] == 0x18 else None
        return {"ok": True, "estado": "sellado", "detalle": estado_txt, "ts": ts, "imprint": imprint}
    except Exception as e:  # token raro: no se rompe la creación del anclaje
        return {"ok": False, "estado": "token_ilegible", "detalle": f"No se pudo leer el token de tiempo: {e}"}


def sellar_tiempo(firma_hex, url=None, timeout=8):
    """Pide a la autoridad de sellado (RFC 3161) la hora firmada de una firma de anclaje.

    Sin `NOVAGEST_TSA_URL` no se inventa nada: se devuelve `estado: "sin_tsa"` y el anclaje
    sigue siendo válido, solo que sin hora de un tercero.
    """
    url = (url or os.environ.get("NOVAGEST_TSA_URL", "")).strip()
    if not url:
        return {"ok": False, "estado": "sin_tsa", "ts": None,
                "detalle": "Sin autoridad de sellado configurada (NOVAGEST_TSA_URL)."}
    digest = hashlib.sha256(bytes.fromhex(firma_hex)).digest()
    pedido = _tsa_peticion(digest)
    try:
        req = urllib.request.Request(url, data=pedido, method="POST",
                                     headers={"Content-Type": "application/timestamp-query",
                                              "Accept": "application/timestamp-reply"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            crudo = r.read(262144)
    except Exception as e:
        return {"ok": False, "estado": "error", "ts": None,
                "detalle": f"No se pudo contactar la autoridad de sellado: {e}"}
    leido = _tsa_leer_respuesta(crudo)
    if leido.get("ok") and leido.get("imprint") and leido["imprint"] != digest.hex():
        leido = {"ok": False, "estado": "no_coincide", "ts": leido.get("ts"),
                 "detalle": "El token no corresponde a la firma de este anclaje."}
    leido["url"] = url
    leido["sha256"] = hashlib.sha256(crudo).hexdigest()
    # Solo se guarda el token si la autoridad lo concedió: de una respuesta rechazada o rota
    # no hay nada que verificar después, y guardarla daría un «sello roto» falso.
    if leido.get("ok"):
        leido["token"] = base64.b64encode(crudo).decode("ascii")
    else:
        leido.pop("token", None)
    return leido


def migrar_anclajes():
    """Añade las columnas del sello de tiempo a bases creadas con el anclaje de S-12."""
    columnas = {r["name"] for r in q("PRAGMA table_info(audit_anchors)")}
    nuevas = {"tsa_ts": "INTEGER", "tsa_url": "TEXT", "tsa_sha256": "TEXT",
              "tsa_estado": "TEXT", "tsa_detalle": "TEXT", "tsa_token": "TEXT"}
    with _lock:
        for nombre, tipo in nuevas.items():
            if nombre not in columnas:
                CON.execute(f"ALTER TABLE audit_anchors ADD COLUMN {nombre} {tipo}")  # nosec: columnas de migración internas, no entrada de usuario
        CON.commit()


def crear_anclaje(user, ip="", nota=""):
    """Fija el estado actual de la cadena en una línea firmada e independiente.

    La cadena sola detecta cambios y borrados **intermedios**; este anclaje detecta además que
    se hayan borrado las últimas líneas, porque la firma dice cuántas había y cuál era el
    último hash en ese momento.
    """
    estado = verificar_auditoria()
    if not estado.get("ok"):
        return None, estado, {"ok": False, "estado": "sin_anclaje",
                              "detalle": "No se sella un registro que no cuadra."}
    filas = q("SELECT COUNT(*) n FROM audit", one=True)["n"] or 0
    ts = now()
    head = estado.get("head") or ""
    firma = _firmar_anclaje(ts, head, filas)
    with _lock:
        cur = CON.execute(
            "INSERT INTO audit_anchors(ts,head,lineas,user,ip,firma,nota) VALUES(?,?,?,?,?,?,?)",
            (ts, head, filas, user, ip, firma, nota[:200]))
        CON.commit()
        nuevo = cur.lastrowid
    # Sello de tiempo de un tercero (RFC 3161), si hay autoridad configurada. Si falla, el
    # anclaje vale igual: se guarda el motivo y se puede volver a intentar con otro anclaje.
    sello = sellar_tiempo(firma)
    with _lock:
        CON.execute(
            "UPDATE audit_anchors SET tsa_ts=?, tsa_url=?, tsa_sha256=?, tsa_estado=?, tsa_detalle=?, tsa_token=? WHERE id=?",
            (sello.get("ts"), sello.get("url"), sello.get("sha256"), sello.get("estado"),
             (sello.get("detalle") or "")[:300], sello.get("token"), nuevo))
        CON.commit()
    audit(user, "AUDIT_ANCHOR", f"anclaje #{nuevo} · {filas} líneas · {head[:12]}", ip)
    return nuevo, estado, sello


def verificar_anclajes():
    """Comprueba cada anclaje: su firma y que la cadena siga teniendo esas líneas.

    Devuelve la lista con `ok` por anclaje y un resumen. Un anclaje roto significa que el
    registro cambió después de haberlo sellado.
    """
    anclajes = q("SELECT id, ts, head, lineas, user, nota, firma, tsa_ts, tsa_url, tsa_sha256, "
                 "tsa_estado, tsa_detalle, tsa_token FROM audit_anchors ORDER BY id")
    resultado = []
    for a in anclajes:
        firma_ok = hmac.compare_digest(a["firma"] or "", _firmar_anclaje(a["ts"], a["head"], a["lineas"]))
        # Sello de tiempo: se relee el token guardado y se comprueba que la huella que firmó la
        # autoridad es la de ESTA firma. La validez de su certificado se verifica por fuera.
        tsa_ok = None
        if a["tsa_token"]:
            try:
                leido = _tsa_leer_respuesta(base64.b64decode(a["tsa_token"]))
                esperado = hashlib.sha256(bytes.fromhex(a["firma"] or "")).hexdigest()
                tsa_ok = bool(leido.get("ok")) and (leido.get("imprint") or esperado) == esperado
            except Exception:
                tsa_ok = False
        # Se recorre el prefijo anclado entero: se recalcula el hash de cada línea con sus datos.
        # Así se detecta tanto un cambio de datos como que falten líneas del final.
        estado = verificar_auditoria(1, a["lineas"])
        # `total` es cuántas líneas hay ahora en la tabla: si son menos que las ancladas, se borraron.
        completo = int(estado.get("total") or 0) >= int(a["lineas"] or 0)
        cadena_ok = completo and bool(estado.get("ok")) and estado.get("head") == (a["head"] or "")
        sano = firma_ok and cadena_ok and tsa_ok is not False
        resultado.append({
            "id": a["id"], "ts": a["ts"], "lineas": a["lineas"], "user": a["user"], "nota": a["nota"] or "",
            "head": a["head"], "headShort": (a["head"] or "")[:12],
            "firmaOk": firma_ok, "lineasOk": completo, "cadenaOk": cadena_ok,
            "tsaOk": tsa_ok, "tsa": None if not a["tsa_estado"] else {
                "estado": a["tsa_estado"], "ts": a["tsa_ts"], "url": a["tsa_url"] or "",
                "sha256": a["tsa_sha256"] or "", "detalle": a["tsa_detalle"] or "",
                "token": a["tsa_token"] or "",
            },
            "ok": sano,
            "motivo": "" if sano else (
                "la firma no corresponde a estos datos" if not firma_ok else
                "faltan líneas del registro" if not completo else
                "el sello de tiempo no corresponde a este anclaje" if tsa_ok is False else
                "la cadena cambió después del anclaje"),
        })
    sellados = sum(1 for x in resultado if x["tsaOk"])
    return {"anchors": resultado, "total": len(resultado),
            "ok": all(x["ok"] for x in resultado) if resultado else True,
            "tsa": {"configurada": bool(os.environ.get("NOVAGEST_TSA_URL", "").strip()),
                    "url": os.environ.get("NOVAGEST_TSA_URL", "").strip(), "sellados": sellados}}


# Módulo económico-financiero: endpoints /api/fin/* (mismo enrutador y roles)
def financial_transaction(work):
    """Ejecuta un bloque contable atómico en la conexión SQLite compartida."""
    with _lock:
        CON.execute("BEGIN IMMEDIATE")
        try:
            result = work(CON.cursor())
            CON.commit()
            return result
        except Exception:
            CON.rollback()
            raise


ROLES_FIN_WRITE = ADMINS | {"ECONOMICO", "CONTADOR"}
ROLES_FIN_READ = ROLES_FIN_WRITE | {"SUPERVISOR", "AUDITOR"}

financiero.registrar(
    route, q, audit, now,
    ROLES_FIN_READ,
    financial_transaction,
    roles_write=ROLES_FIN_WRITE,
    data_dir=DATA,
    encrypt_bank_data=cifrar_dato_bancario,
    decrypt_bank_data=descifrar_dato_bancario,
)


def _validar_certificado_https(cert_path: str, key_path: str) -> tuple[bool, str, dict]:
    """Valida que el certificado y la clave HTTPS existan, sean ECC P-256/P-384 y coincidan.
    Devuelve (es_valido, mensaje_descriptivo, info_del_certificado)."""
    from pathlib import Path
    if not Path(cert_path).is_file():
        return False, f"Certificado no encontrado: {cert_path}", {}
    if not Path(key_path).is_file():
        return False, f"Clave privada no encontrada: {key_path}", {}
    try:
        info = tls_ecc.inspect_tls_cert(cert_path)
        if not info.get("presente"):
            return False, f"No se pudo leer el certificado: {cert_path}", info
        if info.get("error"):
            return False, f"Certificado inválido: {info['error']}", info
        if not info.get("esCurvaEliptica"):
            return False, f"El certificado no es ECC (es {info.get('algoritmo', '?')}); HTTPS requiere ECDSA P-256/P-384", info
        ahora = dt.datetime.now(dt.timezone.utc)
        exp = dt.datetime.fromisoformat(info["expiraIso"])
        if not exp > ahora:
            return False, f"Certificado caducado (expiró {info['expiraIso']})", info
        if exp - ahora < dt.timedelta(days=7):
            return False, f"Advertencia: certificado expira pronto ({info['expiraIso']})", info
        # Verificar que la clave privada coincida con el certificado construyendo el contexto SSL
        try:
            ctx_test = tls_ecc.create_ecc_ssl_context(cert_path, key_path)
        except ValueError as ve:
            return False, f"Clave privada no coincide con el certificado o certificado inválido: {ve}", info
        except Exception as exc:
            return False, f"No se pudo construir el contexto SSL: {exc}", info
        return True, f"Certificado ECC válido ({info.get('algoritmo', 'ECC')}, expira {info['expiraIso'][:10]})", info
    except Exception as exc:
        return False, f"Error validando certificado: {exc}", {}


def _regenerar_certificado_https(certs_dir: str, cert_path: str, key_path: str) -> tuple[bool, str]:
    """Intenta regenerar un certificado ECDSA P-256 válido en la ruta indicada.
    Devuelve (exito, mensaje)."""
    try:
        from pathlib import Path
        carpeta = Path(certs_dir)
        carpeta.mkdir(parents=True, exist_ok=True)
        resultado = tls_ecc.ensure_ecc_tls_cert(certs_dir)
        nuevo_cert = resultado.get("cert", cert_path)
        nuevo_key = resultado.get("key", key_path)
        # Copiar a las rutas esperadas si son diferentes
        if str(nuevo_cert) != cert_path:
            import shutil
            shutil.copy2(nuevo_cert, cert_path)
        if str(nuevo_key) != key_path:
            import shutil
            shutil.copy2(nuevo_key, key_path)
        # Validar el nuevo certificado
        ok, msg, info = _validar_certificado_https(cert_path, key_path)
        if ok:
            return True, f"Certificado regenerado: {msg}"
        return False, f"Certificado regenerado pero no válido: {msg}"
    except Exception as exc:
        return False, f"No se pudo regenerar el certificado: {exc}"


def _arrancar_servidor_httpd(httpd, port: int, use_https: bool, cert_path: str, key_path: str) -> bool:
    """Intenta envolver el socket con SSL si se pide HTTPS. Devuelve True si el servidor quedó listo."""
    global HTTPS
    if not use_https:
        return True
    # Validar certificado existente
    ok, msg, info = _validar_certificado_https(cert_path, key_path)
    if ok:
        print(f"[TLS] {msg}", flush=True)
        try:
            ctx = tls_ecc.create_ecc_ssl_context(cert_path, key_path)
            httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
            return True
        except Exception as exc:
            print(f"[TLS] No se pudo envolver el socket: {exc}", flush=True)
    else:
        print(f"[TLS] Certificado no válido: {msg}", flush=True)

    # Intentar regenerar el certificado automáticamente
    certs_dir = os.path.dirname(cert_path) or "certs"
    print("[TLS] Intentando regenerar certificado ECDSA P-256 automáticamente...", flush=True)
    ok2, msg2 = _regenerar_certificado_https(certs_dir, cert_path, key_path)
    if ok2:
        print(f"[TLS] {msg2}", flush=True)
        try:
            ctx = tls_ecc.create_ecc_ssl_context(cert_path, key_path)
            httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
            return True
        except Exception as exc:
            print(f"[TLS] No se pudo envolver el socket tras regenerar: {exc}", flush=True)
    else:
        print(f"[TLS] {msg2}", flush=True)

    # Si se exige HTTPS, no arrancar
    if os.environ.get("REQUIRE_HTTPS", "0") == "1":
        print("=" * 78, flush=True)
        print("REQUIRE_HTTPS=1: no se arranca sin certificado TLS válido.", flush=True)
        print("=" * 78, flush=True)
        raise SystemExit(2)

    # Fallback a HTTP
    print("=" * 78, flush=True)
    print("AVISO: fallback a HTTP plano (sin cifrado TLS).", flush=True)
    print("Configure SSL_CERT/SSL_KEY con un certificado ECDSA válido para habilitar HTTPS.", flush=True)
    print("=" * 78, flush=True)
    HTTPS = False
    return True


@route("GET", "/api/openapi.json")
def openapi_json(h, u, _):
    """Documento OpenAPI 3.0 generado desde el propio registro de rutas (sin duplicar contratos)."""
    paths: dict[str, dict] = {}
    for (method, ruta), fn in sorted(ROUTES.items()):
        if not ruta.startswith("/api/") or ruta == "/api/openapi.json":
            continue
        abierta = re.sub(r":([A-Za-z_][A-Za-z0-9_]*)", r"{\1}", ruta)
        politica = getattr(fn, "_nova_route_policy", {})
        params = [
            {"name": m.group(1), "in": "path", "required": True, "schema": {"type": "string"}}
            for m in re.finditer(r"\{([A-Za-z_][A-Za-z0-9_]*)\}", abierta)
        ]
        if method not in ("GET", "HEAD"):
            params.append({"name": "X-CP", "in": "header", "required": True,
                           "description": "Cabecera anti-CSRF obligatoria en mutaciones.", "schema": {"type": "string", "enum": ["1"]}})
        roles = politica.get("roles")
        descripcion = "Requiere sesión" if politica.get("authenticated", True) else "Público"
        if roles:
            descripcion += f" · roles: {', '.join(sorted(roles))}"
        op_id = re.sub(r"[^A-Za-z0-9]+", "_", f"{method}_{ruta}").strip("_").lower()
        operacion = {
            "operationId": op_id,
            "summary": descripcion,
            "tags": [ruta.strip("/").split("/")[1]],
            "responses": {
                "200": {"description": "Respuesta correcta"},
                "400": {"description": "Solicitud inválida"},
                "401": {"description": "Sesión requerida"},
                "403": {"description": "Permiso insuficiente"},
            },
            "security": [{"cookieAuth": []}, {"bearerAuth": []}] if politica.get("authenticated", True) else [],
        }
        if params:
            operacion["parameters"] = params
        paths.setdefault(abierta, {})[method.lower()] = operacion
    return h.send_json(200, {
        "openapi": "3.0.3",
        "info": {
            "title": "NovaGest API",
            "version": APP_VERSION,
            "description": "Inventario, operaciones y contabilidad NCIF Cuba + NIIF. Documento generado desde las rutas activas.",
        },
        "servers": [{"url": "/"}],
        "tags": [{"name": t} for t in sorted({p.strip("/").split("/")[1] for p in paths})],
        "components": {
            "securitySchemes": {
                "cookieAuth": {"type": "apiKey", "in": "cookie", "name": "cp_session"},
                "bearerAuth": {"type": "http", "scheme": "bearer"},
            }
        },
        "paths": paths,
    })


def main():
    global HTTPS
    init_db()
    migrate_state()
    threading.Thread(target=backup_loop, daemon=True).start()
    port = int(os.environ.get("PORT", "8080"))
    httpd = BoundedThreadingHTTPServer(("0.0.0.0", port), Api)

    if not _arrancar_servidor_httpd(httpd, port, HTTPS, CERT, KEY):
        raise SystemExit(2)

    cert_meta = tls_ecc.inspect_tls_cert(CERT) if HTTPS and CERT else {}
    ecc_tag = f" · TLS {cert_meta.get('algoritmo', 'activo')}" if HTTPS else ""
    proto = "https" if HTTPS else "http"
    print(f"NovaGest en {proto}://0.0.0.0:{port}{ecc_tag} · datos en {DATA} · arranque {SERVER_INSTANCE_ID}", flush=True)

    try:
        httpd.serve_forever()
    except Exception as exc:
        print(f"[ERROR] El servidor se detuvo inesperadamente: {exc}", flush=True)
        raise


if __name__ == "__main__":
    main()
