#!/usr/bin/env python3
"""
Módulo de Gestión Económica, Contable y Financiera Dual (NCIF Cuba + NIIF/IFRS) de NovaGest.

Se integra nativamente con `novagest_server.py`: comparte `novagest.db`, sesiones,
bitácora encadenada SHA-256 (`audit`), bloqueo de días cerrados (`closed_days`) y
decorador `@route` con separación de privilegios RBAC:
  - `roles` (lectura/informes: `REPORTS_FINANCIAL` -> Admin, Jefe, Supervisor, Económico, Contador, Auditor)
  - `roles_write` (escritura/contabilización: `FINANCE_EDIT` -> Admin, Jefe, Supervisor, Económico, Contador)
"""
from __future__ import annotations

import calendar
import datetime as dt
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation
import hashlib
import json
import math
import os
import re
import sqlite3
import uuid
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlencode, urlparse

try:
    from finanzas_estandares import (
        CUENTAS_ESTANDAR_DUAL,
        PERFIL_DEFECTO,
        PLANTILLAS_OPERACION,
        TIPOS_ENTIDAD_INFO,
        calcular_liquidacion_tributaria,
        clasificar_elemento_ncif,
        interpretar_comando_contable,
        money,
    )
    from tls_ecc import (
        ecdsa_sign_token,
        ecdsa_verify_token,
        ensure_ecc_signing_keypair,
        public_key_jwk_p256,
    )
except ImportError:  # pragma: no cover
    from server.finanzas_estandares import (
        CUENTAS_ESTANDAR_DUAL,
        PERFIL_DEFECTO,
        PLANTILLAS_OPERACION,
        TIPOS_ENTIDAD_INFO,
        calcular_liquidacion_tributaria,
        clasificar_elemento_ncif,
        interpretar_comando_contable,
        money,
    )
    from server.tls_ecc import (
        ecdsa_sign_token,
        ecdsa_verify_token,
        ensure_ecc_signing_keypair,
        public_key_jwk_p256,
    )


NATURALEZAS = {
    "ACTIVO": "DEUDOR",
    "GASTO": "DEUDOR",
    "COSTO": "DEUDOR",
    "PASIVO": "ACREEDOR",
    "PATRIMONIO": "ACREEDOR",
    "INGRESO": "ACREEDOR",
}


class _DiaCerrado(Exception):
    """El día se cerró entre la comprobación previa y la transacción contable."""


class _PeriodoCerrado(Exception):
    """El período contable está cerrado o bloqueado."""


class _AsientoReversado(Exception):
    """El asiento ya fue reversado por otra transacción."""

# Nodos jerárquicos superiores + cuentas de movimiento duales NCIF Cuba / NIIF Internacional
GRUPOS_JERARQUICOS = [
    ("1", "ACTIVO", "ACTIVO", None, 1, None, None, None),
    ("11", "Activo corriente", "ACTIVO", "1", 1, None, None, None),
    ("1101", "Efectivo y equivalentes", "ACTIVO", "11", 1, None, None, None),
    ("1102", "Bancos y cuentas digitales", "ACTIVO", "11", 1, None, None, None),
    ("110201", "Cuenta bancaria operativa", "ACTIVO", "1102", 1, None, None, "EFECTIVO_BANCO"),
    ("1103", "Cuentas por cobrar", "ACTIVO", "11", 1, None, None, None),
    ("1104", "Inventarios", "ACTIVO", "11", 1, None, None, None),
    ("1105", "Pagos anticipados y créditos fiscales", "ACTIVO", "11", 1, None, None, None),
    ("12", "Activo no corriente", "ACTIVO", "1", 0, None, None, None),
    ("1201", "Propiedad, planta y equipo", "ACTIVO", "12", 0, None, None, None),
    ("2", "PASIVO", "PASIVO", None, 1, None, None, None),
    ("21", "Pasivo corriente", "PASIVO", "2", 1, None, None, None),
    ("2101", "Cuentas por pagar comerciales", "PASIVO", "21", 1, None, None, None),
    ("2102", "Obligaciones fiscales y laborales", "PASIVO", "21", 1, None, None, None),
    ("2103", "Pasivos diferidos y anticipos", "PASIVO", "21", 1, None, None, None),
    ("22", "Pasivo no corriente", "PASIVO", "2", 0, None, None, None),
    ("2201", "Préstamos a largo plazo", "PASIVO", "22", 0, None, None, None),
    ("3", "PATRIMONIO", "PATRIMONIO", None, 0, None, None, None),
    ("31", "Patrimonio neto", "PATRIMONIO", "3", 0, None, None, None),
    ("3101", "Capital social", "PATRIMONIO", "31", 0, None, None, None),
    ("3102", "Reservas", "PATRIMONIO", "31", 0, None, None, None),
    ("3103", "Resultados acumulados", "PATRIMONIO", "31", 0, None, None, None),
    ("3104", "Distribuciones y extracciones", "PATRIMONIO", "31", 0, None, None, None),
    ("4", "INGRESOS", "INGRESO", None, 1, None, None, None),
    ("41", "Ingresos operacionales", "INGRESO", "4", 1, None, None, None),
    ("4101", "Ventas e ingresos principales", "INGRESO", "41", 1, None, None, None),
    ("4201", "Otros ingresos financieros", "INGRESO", "4", 1, None, None, None),
    ("5", "COSTOS Y GASTOS", "GASTO", None, 1, "FIJO", None, None),
    ("5101", "Costo de ventas y materiales", "COSTO", "5", 1, "VARIABLE", "MATERIAS_PRIMAS", "OPERACION"),
    ("5201", "Gastos operativos y de administración", "GASTO", "5", 1, "FIJO", None, "OPERACION"),
    ("5301", "Gastos financieros", "GASTO", "5", 1, "VARIABLE", "OTROS_MONETARIOS", "OPERACION"),
    ("6", "COSTOS DE MERCANCÍA", "COSTO", None, 1, "VARIABLE", "MATERIAS_PRIMAS", "OPERACION"),
    ("61", "Costo comercial", "COSTO", "6", 1, "VARIABLE", "MATERIAS_PRIMAS", "OPERACION"),
    ("6101", "Costo de la mercancía vendida", "COSTO", "61", 1, "VARIABLE", "MATERIAS_PRIMAS", "OPERACION"),
    ("610101", "Compras y costo de ventas comercial", "COSTO", "6101", 1, "VARIABLE", "MATERIAS_PRIMAS", "OPERACION"),
]

RE_ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
RE_MONTH = re.compile(r"^\d{4}-\d{2}$")
RE_SAFE_HOST = re.compile(r"^[a-zA-Z0-9._-]+(?::\d{1,5})?$")
FRECUENCIAS = ("SEMANAL", "QUINCENAL", "MENSUAL", "TRIMESTRAL", "ANUAL")
CAMPOS_REGLA_TRIBUTARIA = (
    "impuesto_ventas_pct", "fuerza_trabajo_pct", "seguridad_social_pct",
    "aporte_territorial_pct", "utilidades_pct", "iva_pct", "impuesto_sociedades_pct",
)


def _qp(h) -> dict[str, str]:
    return {k: v[0] for k, v in parse_qs(urlparse(h.path).query).items()}


_MIGRACIONES_COLUMNAS = {
    ("fin_cuentas", "elemento_ncif"): (
        "PRAGMA table_info(fin_cuentas)",
        "ALTER TABLE fin_cuentas ADD COLUMN elemento_ncif TEXT",
    ),
    ("fin_cuentas", "flujo_categoria"): (
        "PRAGMA table_info(fin_cuentas)",
        "ALTER TABLE fin_cuentas ADD COLUMN flujo_categoria TEXT",
    ),
    ("fin_asientos", "referencia"): (
        "PRAGMA table_info(fin_asientos)",
        "ALTER TABLE fin_asientos ADD COLUMN referencia TEXT DEFAULT ''",
    ),
    ("fin_asientos", "origen"): (
        "PRAGMA table_info(fin_asientos)",
        "ALTER TABLE fin_asientos ADD COLUMN origen TEXT DEFAULT 'MANUAL'",
    ),
    ("fin_asientos", "origen_ref"): (
        "PRAGMA table_info(fin_asientos)",
        "ALTER TABLE fin_asientos ADD COLUMN origen_ref TEXT",
    ),
    ("fin_asientos", "moneda"): (
        "PRAGMA table_info(fin_asientos)",
        "ALTER TABLE fin_asientos ADD COLUMN moneda TEXT DEFAULT 'USD'",
    ),
    ("fin_asientos", "tasa_cambio"): (
        "PRAGMA table_info(fin_asientos)",
        "ALTER TABLE fin_asientos ADD COLUMN tasa_cambio REAL DEFAULT 1.0",
    ),
    ("fin_asientos", "reversado_por"): (
        "PRAGMA table_info(fin_asientos)",
        "ALTER TABLE fin_asientos ADD COLUMN reversado_por INTEGER",
    ),
    ("fin_asientos", "reversa_a"): (
        "PRAGMA table_info(fin_asientos)",
        "ALTER TABLE fin_asientos ADD COLUMN reversa_a INTEGER",
    ),
    ("fin_asientos", "hash_prev"): (
        "PRAGMA table_info(fin_asientos)",
        "ALTER TABLE fin_asientos ADD COLUMN hash_prev TEXT",
    ),
    ("fin_asientos", "hash_libro"): (
        "PRAGMA table_info(fin_asientos)",
        "ALTER TABLE fin_asientos ADD COLUMN hash_libro TEXT",
    ),
}


def _hash_asiento_canonico(asiento: dict[str, Any], lineas: list[tuple], hash_prev: str) -> str:
    """Hash determinista de un asiento y sus líneas para la cadena de integridad del libro."""
    payload = {
        "prev": hash_prev or "",
        "fecha": str(asiento.get("fecha") or ""),
        "descripcion": str(asiento.get("descripcion") or ""),
        "referencia": str(asiento.get("referencia") or ""),
        "origen": str(asiento.get("origen") or ""),
        "origen_ref": asiento.get("origen_ref"),
        "moneda": str(asiento.get("moneda") or ""),
        "tasa_cambio": round(float(asiento.get("tasa_cambio") or 1.0), 8),
        "reversa_a": asiento.get("reversa_a"),
        "lineas": sorted([
            [int(c), int(k) if k is not None else None, round(float(d), 2), round(float(hb), 2)]
            for c, k, d, hb in lineas
        ]),
    }
    crudo = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(crudo.encode("utf-8")).hexdigest()


def _encadenar_libro(con: sqlite3.Connection) -> int:
    """Completa la cadena de hash de asientos heredados (solo filas sin hash)."""
    prev = ""
    completados = 0
    for row in con.execute("SELECT * FROM fin_asientos ORDER BY id").fetchall():
        a = dict(row)
        lineas = con.execute(
            "SELECT cuenta_id, centro_id, debe, haber FROM fin_lineas WHERE asiento_id=? ORDER BY id",
            (a["id"],),
        ).fetchall()
        esperado = _hash_asiento_canonico(
            a, [(l[0], l[1], l[2], l[3]) for l in lineas], prev,
        )
        if a.get("hash_libro"):
            prev = a["hash_libro"]
            continue
        con.execute(
            "UPDATE fin_asientos SET hash_prev=?, hash_libro=? WHERE id=?",
            (prev, esperado, a["id"]),
        )
        prev = esperado
        completados += 1
    return completados


def _ensure_column(con: sqlite3.Connection, table: str, col: str, _ddl: str = "") -> None:
    sql_pragma, sql_alter = _MIGRACIONES_COLUMNAS[(table, col)]
    cols = {r[1] for r in con.execute(sql_pragma).fetchall()}
    if col not in cols:
        con.execute(sql_alter)


def init_db(con: sqlite3.Connection) -> None:
    """Crea y actualiza las tablas `fin_*` y siembra el catálogo dual NCIF Cuba + NIIF/IFRS."""
    con.executescript("""
    CREATE TABLE IF NOT EXISTS fin_cuentas(
      id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, nombre TEXT NOT NULL,
      naturaleza TEXT NOT NULL, saldo_normal TEXT NOT NULL, padre TEXT,
      corriente INTEGER DEFAULT 0, tipo_costo TEXT, elemento_ncif TEXT,
      flujo_categoria TEXT, activa INTEGER DEFAULT 1);
    CREATE TABLE IF NOT EXISTS fin_centros(
      id INTEGER PRIMARY KEY, codigo TEXT UNIQUE NOT NULL, nombre TEXT NOT NULL,
      responsable TEXT DEFAULT '', activa INTEGER DEFAULT 1);
    CREATE TABLE IF NOT EXISTS fin_asientos(
      id INTEGER PRIMARY KEY, fecha TEXT NOT NULL, descripcion TEXT DEFAULT '',
      referencia TEXT DEFAULT '', origen TEXT DEFAULT 'MANUAL', origen_ref TEXT,
      moneda TEXT DEFAULT 'USD', tasa_cambio REAL DEFAULT 1.0,
      reversado_por INTEGER, reversa_a INTEGER,
      hash_prev TEXT, hash_libro TEXT,
      created_at INTEGER, created_by TEXT);
    CREATE TABLE IF NOT EXISTS fin_lineas(
      id INTEGER PRIMARY KEY, asiento_id INTEGER NOT NULL REFERENCES fin_asientos(id) ON DELETE CASCADE,
      cuenta_id INTEGER NOT NULL REFERENCES fin_cuentas(id), centro_id INTEGER REFERENCES fin_centros(id),
      debe REAL DEFAULT 0, haber REAL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS fin_lineas_asiento ON fin_lineas(asiento_id);
    CREATE INDEX IF NOT EXISTS fin_lineas_cuenta ON fin_lineas(cuenta_id);
    CREATE INDEX IF NOT EXISTS fin_asientos_fecha ON fin_asientos(fecha);
    CREATE TABLE IF NOT EXISTS fin_metricas(
      periodo TEXT PRIMARY KEY, visitantes INTEGER DEFAULT 0, registros INTEGER DEFAULT 0,
      compras INTEGER DEFAULT 0, clientes_nuevos INTEGER DEFAULT 0, usuarios_activos INTEGER DEFAULT 0,
      gasto_marketing REAL DEFAULT 0, costo_infra REAL DEFAULT 0, mrr REAL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS fin_qr(
      id INTEGER PRIMARY KEY CHECK(id=1), titular TEXT DEFAULT '', banco TEXT DEFAULT '',
      cuenta TEXT DEFAULT '', moneda TEXT DEFAULT 'USD', referencia TEXT DEFAULT '');
    CREATE TABLE IF NOT EXISTS fin_bank_refs(
      id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('own_card','beneficiary')),
      payload BLOB NOT NULL, created_at INTEGER NOT NULL, created_by TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS fin_bank_refs_kind ON fin_bank_refs(kind);
    CREATE TABLE IF NOT EXISTS fin_perfil(
      id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS fin_recurrentes(
      id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, categoria TEXT DEFAULT '', monto REAL NOT NULL,
      moneda TEXT DEFAULT 'USD', frecuencia TEXT NOT NULL, cuenta_id INTEGER REFERENCES fin_cuentas(id),
      centro_id INTEGER REFERENCES fin_centros(id), almacen TEXT DEFAULT '', comprobante TEXT DEFAULT '',
      inicio TEXT NOT NULL, fin TEXT DEFAULT '', proximo TEXT NOT NULL, activo INTEGER DEFAULT 1,
      created_at INTEGER);
    CREATE TABLE IF NOT EXISTS fin_presupuestos(
      id INTEGER PRIMARY KEY, tipo_periodo TEXT NOT NULL, periodo TEXT NOT NULL,
      cuenta_id INTEGER NOT NULL REFERENCES fin_cuentas(id), centro_id INTEGER REFERENCES fin_centros(id),
      monto REAL NOT NULL, moneda TEXT DEFAULT 'USD',
      UNIQUE(tipo_periodo,periodo,cuenta_id,centro_id));
    CREATE TABLE IF NOT EXISTS fin_restaura(
      id INTEGER PRIMARY KEY CHECK(id=1), permitir INTEGER NOT NULL DEFAULT 0);
    INSERT OR IGNORE INTO fin_restaura(id, permitir) VALUES(1, 0);
    CREATE TABLE IF NOT EXISTS fin_periodos(
      periodo TEXT PRIMARY KEY, estado TEXT NOT NULL DEFAULT 'ABIERTO',
      cerrado_por TEXT, cerrado_at INTEGER, motivo TEXT DEFAULT '', asiento_id INTEGER);
    """)
    _ensure_column(con, "fin_cuentas", "elemento_ncif", "TEXT")
    _ensure_column(con, "fin_cuentas", "flujo_categoria", "TEXT")
    _ensure_column(con, "fin_asientos", "referencia", "TEXT DEFAULT ''")
    _ensure_column(con, "fin_asientos", "origen", "TEXT DEFAULT 'MANUAL'")
    _ensure_column(con, "fin_asientos", "origen_ref", "TEXT")
    _ensure_column(con, "fin_asientos", "moneda", "TEXT DEFAULT 'USD'")
    _ensure_column(con, "fin_asientos", "tasa_cambio", "REAL DEFAULT 1.0")
    _ensure_column(con, "fin_asientos", "reversado_por", "INTEGER")
    _ensure_column(con, "fin_asientos", "reversa_a", "INTEGER")
    _ensure_column(con, "fin_asientos", "hash_prev", "TEXT")
    _ensure_column(con, "fin_asientos", "hash_libro", "TEXT")
    con.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_fin_asientos_origen_ref "
        "ON fin_asientos(origen_ref) WHERE origen_ref IS NOT NULL AND origen_ref != ''"
    )

    # Cadena de integridad: rellenar asientos heredados antes de activar los triggers.
    con.execute("UPDATE fin_restaura SET permitir=1 WHERE id=1")
    _encadenar_libro(con)
    con.execute("UPDATE fin_restaura SET permitir=0 WHERE id=1")
    con.executescript("""
    CREATE TRIGGER IF NOT EXISTS fin_asientos_inmutable_delete
    BEFORE DELETE ON fin_asientos
    WHEN (SELECT permitir FROM fin_restaura WHERE id=1) = 0
    BEGIN SELECT RAISE(ABORT, 'El libro contable es inmutable: use la reversión'); END;

    CREATE TRIGGER IF NOT EXISTS fin_lineas_inmutable_delete
    BEFORE DELETE ON fin_lineas
    WHEN (SELECT permitir FROM fin_restaura WHERE id=1) = 0
    BEGIN SELECT RAISE(ABORT, 'El libro contable es inmutable: use la reversión'); END;

    CREATE TRIGGER IF NOT EXISTS fin_lineas_inmutable_update
    BEFORE UPDATE ON fin_lineas
    WHEN (SELECT permitir FROM fin_restaura WHERE id=1) = 0
    BEGIN SELECT RAISE(ABORT, 'El libro contable es inmutable: use la reversión'); END;

    CREATE TRIGGER IF NOT EXISTS fin_asientos_inmutable_update
    BEFORE UPDATE ON fin_asientos
    WHEN (SELECT permitir FROM fin_restaura WHERE id=1) = 0
     AND NOT (
       OLD.id=NEW.id AND OLD.fecha IS NEW.fecha AND OLD.descripcion IS NEW.descripcion
       AND OLD.referencia IS NEW.referencia AND OLD.origen IS NEW.origen
       AND OLD.origen_ref IS NEW.origen_ref AND OLD.moneda IS NEW.moneda
       AND OLD.tasa_cambio IS NEW.tasa_cambio AND OLD.reversa_a IS NEW.reversa_a
       AND OLD.hash_prev IS NEW.hash_prev AND OLD.hash_libro IS NEW.hash_libro
       AND OLD.created_at IS NEW.created_at AND OLD.created_by IS NEW.created_by
     )
    BEGIN SELECT RAISE(ABORT, 'El libro contable es inmutable: use la reversión'); END;
    """)

    if not con.execute("SELECT 1 FROM fin_cuentas LIMIT 1").fetchone():
        for cod, nom, nat, padre, corr, tc, elem, flujo in GRUPOS_JERARQUICOS:
            con.execute(
                """INSERT OR IGNORE INTO fin_cuentas
                   (codigo,nombre,naturaleza,saldo_normal,padre,corriente,tipo_costo,elemento_ncif,flujo_categoria)
                   VALUES (?,?,?,?,?,?,?,?,?)""",
                (cod, nom, nat, NATURALEZAS[nat], padre, corr, tc, elem, flujo),
            )
        for fila in CUENTAS_ESTANDAR_DUAL:
            con.execute(
                """INSERT OR IGNORE INTO fin_cuentas
                   (codigo,nombre,naturaleza,saldo_normal,padre,corriente,tipo_costo,elemento_ncif,flujo_categoria)
                   VALUES (?,?,?,?,?,?,?,?,?)""",
                fila,
            )
        con.executemany(
            "INSERT OR IGNORE INTO fin_centros(codigo,nombre,responsable) VALUES(?,?,?)",
            [
                ("GEN", "General", "Dirección"),
                ("VEN", "Comercial y Punto de Venta", "Jefe Comercial"),
                ("ALM", "Logística y Almacenes", "Jefe Almacén"),
                ("ADM", "Administración y Finanzas", "Económico"),
            ],
        )

    con.execute("INSERT OR IGNORE INTO fin_qr(id) VALUES(1)")
    con.execute(
        "INSERT OR IGNORE INTO fin_perfil(id, data) VALUES(1, ?)",
        (json.dumps(PERFIL_DEFECTO, ensure_ascii=False),),
    )
    con.commit()


# Compatibilidad por si algún script externo invoca init_schema
init_schema = init_db


def _filtro_fecha(desde: str | None, hasta: str | None) -> tuple[str, list[Any]]:
    cond, args = "", []
    if desde:
        cond += " AND a.fecha>=?"
        args.append(desde)
    if hasta:
        cond += " AND a.fecha<=?"
        args.append(hasta)
    return cond, args


def saldo(cuenta: dict[str, Any], debe: float, haber: float) -> float:
    d = money(debe)
    hb = money(haber)
    return money(d - hb) if cuenta["saldo_normal"] == "DEUDOR" else money(hb - d)


def cuadra_cents(a: float, b: float) -> bool:
    """Igualdad contable exacta al céntimo (evita que 0.01 se pierda por coma flotante)."""
    return int(round(float(a) * 100)) == int(round(float(b) * 100))


def movimientos(q, desde=None, hasta=None, cuenta_id=None, centro_id=None) -> list[dict[str, Any]]:
    cond, args = _filtro_fecha(desde, hasta)
    if cuenta_id:
        cond += " AND l.cuenta_id=?"
        args.append(cuenta_id)
    if centro_id:
        cond += " AND l.centro_id=?"
        args.append(centro_id)
    rows = q(
        "SELECT l.cuenta_id, c.codigo, c.nombre, c.naturaleza, c.saldo_normal, c.corriente,"
        " c.tipo_costo, c.elemento_ncif, c.flujo_categoria,"
        " COALESCE(SUM(l.debe),0) debe, COALESCE(SUM(l.haber),0) haber FROM fin_lineas l"
        " JOIN fin_asientos a ON a.id=l.asiento_id JOIN fin_cuentas c ON c.id=l.cuenta_id"
        f" WHERE 1=1{cond} GROUP BY l.cuenta_id ORDER BY c.codigo",
        args,
    )
    out = []
    for r in rows:
        d = dict(r)
        d["debe"] = money(d["debe"])
        d["haber"] = money(d["haber"])
        d["saldo"] = saldo(d, d["debe"], d["haber"])
        out.append(d)
    return out


def total_por_naturaleza(q, desde=None, hasta=None, cuenta_id=None, centro_id=None):
    movs = movimientos(q, desde, hasta, cuenta_id, centro_id)
    totales: dict[str, float] = {}
    for m in movs:
        s = m["saldo"]
        # Contra-cuentas (p.ej. Depreciación Acumulada ACTIVO con saldo ACREEDOR o Extracciones PATRIMONIO DEUDOR) restan de su grupo
        if (m["naturaleza"] == "ACTIVO" and m["saldo_normal"] == "ACREEDOR") or (
            m["naturaleza"] == "PATRIMONIO" and m["saldo_normal"] == "DEUDOR"
        ):
            s = -s
        totales[m["naturaleza"]] = money(totales.get(m["naturaleza"], 0.0) + s)
    return totales, movs


def cuadre_ok(movs: list[dict[str, Any]]) -> dict[str, Any]:
    debe = money(sum(money(m.get("debe", 0)) for m in movs))
    haber = money(sum(money(m.get("haber", 0)) for m in movs))
    dif = money(debe - haber)
    return {"debe": debe, "haber": haber, "diferencia": dif, "cuadra": abs(dif) < 0.01}


def _cargar_perfil(q) -> dict[str, Any]:
    row = q("SELECT data FROM fin_perfil WHERE id=1", one=True)
    perfil = dict(PERFIL_DEFECTO)
    if row and row["data"]:
        try:
            saved = json.loads(row["data"])
            if isinstance(saved, dict):
                perfil.update(saved)
        except Exception:
            pass
    perfil["entidad_info"] = TIPOS_ENTIDAD_INFO.get(
        perfil.get("tipo_entidad", "MIPYME_PRIVADA"),
        TIPOS_ENTIDAD_INFO["MIPYME_PRIVADA"],
    )
    return perfil


def _calcular_balance_acumulado(q, desde: str | None, hasta: str | None, cuenta_id=None, centro_id=None, perfil=None) -> dict[str, Any]:
    """Balance General ACUMULATIVO a la fecha de corte `hasta` (`a.fecha <= hasta`), conforme a NIC 1 y NCIF Cuba.
    Soluciona el fallo clásico de filtrar activos/pasivos solo por `desde..hasta`."""
    corte = hasta or date.today().isoformat()
    tot_acum, movs_acum = total_por_naturaleza(q, None, corte, cuenta_id, centro_id)

    # Resultado neto acumulado anterior a `desde` (utilidades retenidas implícitas) + resultado del período `[desde, hasta]`
    if desde and RE_ISO_DATE.match(str(desde)):
        prev_day = (date.fromisoformat(desde) - timedelta(days=1)).isoformat()
        t_prev, _ = total_por_naturaleza(q, None, prev_day, cuenta_id, centro_id)
        util_previa = money(t_prev.get("INGRESO", 0.0) - t_prev.get("COSTO", 0.0) - t_prev.get("GASTO", 0.0))
        t_per, _ = total_por_naturaleza(q, desde, corte, cuenta_id, centro_id)
        util_periodo = money(t_per.get("INGRESO", 0.0) - t_per.get("COSTO", 0.0) - t_per.get("GASTO", 0.0))
    else:
        util_previa = 0.0
        util_periodo = money(tot_acum.get("INGRESO", 0.0) - tot_acum.get("COSTO", 0.0) - tot_acum.get("GASTO", 0.0))

    def filtrar(nat: str, corr: int | None = None) -> list[dict[str, Any]]:
        out = []
        for m in movs_acum:
            if m["naturaleza"] != nat or abs(m["saldo"]) < 0.005:
                continue
            if corr is not None and int(m["corriente"] or 0) != corr:
                continue
            pres = -m["saldo"] if (
                (nat == "ACTIVO" and m["saldo_normal"] == "ACREEDOR")
                or (nat == "PATRIMONIO" and m["saldo_normal"] == "DEUDOR")
            ) else m["saldo"]
            out.append({**m, "saldo_presentacion": money(pres)})
        return out

    ac_list = filtrar("ACTIVO", 1)
    anc_list = filtrar("ACTIVO", 0)
    pc_list = filtrar("PASIVO", 1)
    pnc_list = filtrar("PASIVO", 0)
    pat_list = filtrar("PATRIMONIO", None)

    tot_ac = money(sum(x["saldo_presentacion"] for x in ac_list))
    tot_anc = money(sum(x["saldo_presentacion"] for x in anc_list))
    activos = money(tot_ac + tot_anc)

    tot_pc = money(sum(x["saldo_presentacion"] for x in pc_list))
    tot_pnc = money(sum(x["saldo_presentacion"] for x in pnc_list))
    pasivos = money(tot_pc + tot_pnc)

    pat_base = money(sum(x["saldo_presentacion"] for x in pat_list))
    patrimonio_total = money(pat_base + util_previa + util_periodo)
    pct_res = float((perfil or {}).get("reserva_legal_pct", 5.0))
    reserva_sug = money(max(0.0, util_periodo) * (pct_res / 100.0))

    return {
        "desde": desde or "",
        "hasta": corte,
        "activos": activos,
        "pasivos": pasivos,
        "patrimonio": patrimonio_total,
        "utilidad_ejercicio": util_periodo,
        "utilidades_retenidas_previas": util_previa,
        "reserva_legal_sugerida": reserva_sug,
        "total_activos_corrientes": tot_ac,
        "total_activos_no_corrientes": tot_anc,
        "total_activos": activos,
        "total_pasivos_corrientes": tot_pc,
        "total_pasivos_no_corrientes": tot_pnc,
        "total_pasivos": pasivos,
        "total_patrimonio": patrimonio_total,
        "total_pasivos_patrimonio": money(pasivos + patrimonio_total),
        "diferencia": money(activos - (pasivos + patrimonio_total)),
        "cuadra": abs(activos - (pasivos + patrimonio_total)) < 0.01,
        "activos_corrientes": ac_list,
        "activos_no_corrientes": anc_list,
        "pasivos_corrientes": pc_list,
        "pasivos_no_corrientes": pnc_list,
        "patrimonio_cuentas": pat_list,
        "detalle": [m for m in movs_acum if m["naturaleza"] in ("ACTIVO", "PASIVO", "PATRIMONIO")],
    }


def _calcular_resultados(q, desde: str | None, hasta: str | None, cuenta_id=None, centro_id=None, perfil=None) -> dict[str, Any]:
    t, movs = total_por_naturaleza(q, desde, hasta, cuenta_id, centro_id)
    ingresos = money(t.get("INGRESO", 0.0))
    costos = money(t.get("COSTO", 0.0))
    gastos = money(t.get("GASTO", 0.0))
    utilidad_bruta = money(ingresos - costos)
    utilidad = money(ingresos - costos - gastos)

    gastos_list = [m for m in movs if m["naturaleza"] == "GASTO" and abs(m["saldo"]) >= 0.005]
    costos_list = [m for m in movs if m["naturaleza"] == "COSTO" and abs(m["saldo"]) >= 0.005]
    ingresos_list = [m for m in movs if m["naturaleza"] == "INGRESO" and abs(m["saldo"]) >= 0.005]

    depreciacion = money(sum(
        m["saldo"] for m in gastos_list
        if clasificar_elemento_ncif(m["codigo"], m["nombre"], m["naturaleza"], m.get("elemento_ncif")) == "DEPRECIACION"
    ))
    gastos_fin = money(sum(
        m["saldo"] for m in gastos_list
        if str(m["codigo"]).startswith("53") or "FINANCIER" in m["nombre"].upper()
    ))
    gastos_op_caja = money(gastos - depreciacion - gastos_fin)
    ebitda = money(utilidad_bruta - gastos_op_caja)
    ebit = money(ebitda - depreciacion)

    # 5 Elementos del Gasto NCIF Cuba
    elem_tot = {
        "MATERIAS_PRIMAS": 0.0,
        "COMBUSTIBLE_ENERGIA": 0.0,
        "SALARIOS": 0.0,
        "DEPRECIACION": 0.0,
        "OTROS_MONETARIOS": 0.0,
    }
    for m in costos_list + gastos_list:
        ek = clasificar_elemento_ncif(m["codigo"], m["nombre"], m["naturaleza"], m.get("elemento_ncif"))
        elem_tot[ek] = money(elem_tot.get(ek, 0.0) + m["saldo"])

    liq = calcular_liquidacion_tributaria(
        perfil=perfil or PERFIL_DEFECTO,
        ingresos_operativos=ingresos,
        gastos_salarios=elem_tot["SALARIOS"],
        utilidad_antes_impuestos=utilidad,
        compras_gravables=costos,
    )
    imp_est = liq["impuesto_utilidades_estimado"]
    otros_trib = liq.get("cuba_onat", {}).get("tributos_operativos")
    neta_post_imp = None if imp_est is None else money(utilidad - imp_est)
    # "Neta" solo si se descuentan TODOS los tributos estimados; si falta la base
    # de alguno se devuelve None en vez de una cifra que parezca completa.
    neta_final = None if (imp_est is None or otros_trib is None) else money(utilidad - imp_est - otros_trib)

    cond_mes, args_mes = _filtro_fecha(desde, hasta)
    if centro_id:
        cond_mes += " AND l.centro_id=?"
        args_mes.append(centro_id)
    mensual = q(
        "SELECT substr(a.fecha,1,7) mes, c.naturaleza, c.codigo, c.nombre, c.elemento_ncif,"
        " COALESCE(SUM(l.debe-l.haber),0) d, COALESCE(SUM(l.haber-l.debe),0) h"
        " FROM fin_lineas l JOIN fin_asientos a ON a.id=l.asiento_id JOIN fin_cuentas c ON c.id=l.cuenta_id"
        f" WHERE c.naturaleza IN('INGRESO','COSTO','GASTO'){cond_mes}"
        " GROUP BY mes, c.naturaleza, c.codigo, c.nombre, c.elemento_ncif ORDER BY mes",
        args_mes,
    )
    ev: dict[str, dict[str, float]] = {}
    for r in mensual:
        e = ev.setdefault(r["mes"], {
            "ingresos": 0.0, "costos": 0.0, "gastos": 0.0,
            "depreciacion": 0.0, "gastos_financieros": 0.0,
        })
        if r["naturaleza"] == "INGRESO":
            e["ingresos"] = money(e["ingresos"] + r["h"])
        elif r["naturaleza"] == "COSTO":
            e["costos"] = money(e["costos"] + r["d"])
        else:
            gasto = money(r["d"])
            e["gastos"] = money(e["gastos"] + gasto)
            if clasificar_elemento_ncif(r["codigo"], r["nombre"], r["naturaleza"], r["elemento_ncif"]) == "DEPRECIACION":
                e["depreciacion"] = money(e["depreciacion"] + gasto)
            if str(r["codigo"]).startswith("53") or "FINANCIER" in str(r["nombre"]).upper():
                e["gastos_financieros"] = money(e["gastos_financieros"] + gasto)
    for e in ev.values():
        e["utilidad"] = money(e["ingresos"] - e["costos"] - e["gastos"])
        # EBITDA real: excluye depreciación/amortización y gastos financieros.
        e["ebitda"] = money(e["ingresos"] - e["costos"] - (e["gastos"] - e["depreciacion"] - e["gastos_financieros"]))
        e["ebit"] = money(e["ebitda"] - e["depreciacion"])

    return {
        "desde": desde or "",
        "hasta": hasta or "",
        "ingresos": ingresos,
        "costos": costos,
        "gastos": gastos,
        "utilidad_bruta": utilidad_bruta,
        "margen_bruto_pct": money((utilidad_bruta / ingresos) * 100.0) if ingresos else 0.0,
        "gastos_operativos_caja": gastos_op_caja,
        "ebitda": ebitda,
        "margen_ebitda_pct": money((ebitda / ingresos) * 100.0) if ingresos else 0.0,
        "depreciacion_amortizacion": depreciacion,
        "ebit": ebit,
        "gastos_financieros": gastos_fin,
        "utilidad": utilidad,
        "utilidad_antes_impuestos": utilidad,
        "utilidad_neta": neta_final,
        "impuesto_utilidades_estimado": imp_est,
        "otros_tributos_estimados": otros_trib,
        "total_tributos_estimados": None if (imp_est is None or otros_trib is None) else money(imp_est + otros_trib),
        "utilidad_despues_impuestos": neta_post_imp,
        "margen_neto_pct": None if imp_est is None else (money((neta_post_imp / ingresos) * 100.0) if ingresos else 0.0),
        "ingresos_lista": ingresos_list,
        "costos_lista": costos_list,
        "gastos_lista": gastos_list,
        "elementos_gasto_ncif": [
            {"codigo": "E1", "clave": "MATERIAS_PRIMAS", "nombre": "Materias primas y materiales", "monto": elem_tot["MATERIAS_PRIMAS"]},
            {"codigo": "E2", "clave": "COMBUSTIBLE_ENERGIA", "nombre": "Combustibles, energía y agua", "monto": elem_tot["COMBUSTIBLE_ENERGIA"]},
            {"codigo": "E3", "clave": "SALARIOS", "nombre": "Fuerza de trabajo (Salarios)", "monto": elem_tot["SALARIOS"]},
            {"codigo": "E4", "clave": "DEPRECIACION", "nombre": "Depreciación y amortización", "monto": elem_tot["DEPRECIACION"]},
            {"codigo": "E5", "clave": "OTROS_MONETARIOS", "nombre": "Otros gastos monetarios y tributos", "monto": elem_tot["OTROS_MONETARIOS"]},
        ],
        "detalle": [m for m in movs if m["naturaleza"] in ("INGRESO", "COSTO", "GASTO")],
        "evolucion": [{"periodo": k, **v} for k, v in sorted(ev.items())],
    }


def _es_cuenta_efectivo(codigo: str, flujo_cat: str | None) -> tuple[bool, bool]:
    """Devuelve `(es_efectivo, es_banco)` para cuentas de Caja y Banco."""
    cod = str(codigo or "")
    if flujo_cat == "EFECTIVO_CAJA" or cod == "110101":
        return True, False
    if flujo_cat == "EFECTIVO_BANCO" or cod.startswith("1102") or cod in ("110102", "110103"):
        return True, True
    if cod.startswith("1101") and len(cod) >= 6:
        return True, cod != "110101"
    return False, False


def _calcular_flujo_efectivo(q, desde: str | None, hasta: str | None,
                            cuenta_id=None, centro_id=None) -> dict[str, Any]:
    """Estado de Flujos de Efectivo (NIC 7 / NCIF Cuba) + Índice de Bancarización BCC."""
    hoy_s = date.today().isoformat()
    d_ini = desde if (desde and RE_ISO_DATE.match(str(desde))) else f"{date.today().year}-01-01"
    d_fin = hasta if (hasta and RE_ISO_DATE.match(str(hasta))) else hoy_s
    prev_day = (date.fromisoformat(d_ini) - timedelta(days=1)).isoformat()

    def tesoreria_al(corte: str) -> tuple[float, float]:
        # El corte debe aplicarse a la línea, no solo al JOIN del asiento: con un
        # LEFT JOIN las líneas de asientos posteriores al corte seguían sumando.
        filtros, args = "", [corte]
        if cuenta_id:
            filtros += " AND l.cuenta_id = ?"
            args.append(cuenta_id)
        if centro_id:
            filtros += " AND l.centro_id = ?"
            args.append(centro_id)
        rows = q(
            """SELECT c.codigo, c.flujo_categoria,
                      COALESCE(SUM(CASE WHEN a.id IS NOT NULL THEN l.debe - l.haber ELSE 0 END), 0) neto
               FROM fin_cuentas c
               LEFT JOIN fin_lineas l ON l.cuenta_id = c.id
               LEFT JOIN fin_asientos a ON a.id = l.asiento_id AND a.fecha <= ?
               WHERE c.activa = 1""" + filtros + """
               GROUP BY c.id""",
            tuple(args),
        )
        caja = banco = 0.0
        for r in rows:
            es_ef, es_bco = _es_cuenta_efectivo(r["codigo"], r["flujo_categoria"])
            if not es_ef:
                continue
            if es_bco:
                banco = money(banco + r["neto"])
            else:
                caja = money(caja + r["neto"])
        return caja, banco

    caja_ini, banco_ini = tesoreria_al(prev_day)
    caja_fin, banco_fin = tesoreria_al(d_fin)
    ef_ini = money(caja_ini + banco_ini)
    ef_fin = money(caja_fin + banco_fin)

    cond_lineas, args_lineas = " AND a.fecha BETWEEN ? AND ?", [d_ini, d_fin]
    if cuenta_id:
        cond_lineas += " AND l.cuenta_id=?"
        args_lineas.append(cuenta_id)
    if centro_id:
        cond_lineas += " AND l.centro_id=?"
        args_lineas.append(centro_id)
    lineas = q(
        """SELECT l.asiento_id, l.debe, l.haber, c.codigo, c.naturaleza, c.corriente, c.flujo_categoria
           FROM fin_lineas l
           JOIN fin_asientos a ON a.id = l.asiento_id
           JOIN fin_cuentas c ON c.id = l.cuenta_id
           WHERE 1=1""" + cond_lineas,
        args_lineas,
    )
    por_asiento: dict[int, list[dict[str, Any]]] = {}
    for ln in lineas:
        por_asiento.setdefault(ln["asiento_id"], []).append(dict(ln))

    f_op = f_inv = f_fin = cobros_op = pagos_op = 0.0
    for lns in por_asiento.values():
        ef_delta = money(sum(
            (ln["debe"] - ln["haber"]) for ln in lns
            if _es_cuenta_efectivo(ln["codigo"], ln["flujo_categoria"])[0]
        ))
        if abs(ef_delta) < 0.005:
            continue
        contra = [ln for ln in lns if not _es_cuenta_efectivo(ln["codigo"], ln["flujo_categoria"])[0]]
        es_inv = any(
            ln["flujo_categoria"] == "INVERSION" or (ln["naturaleza"] == "ACTIVO" and int(ln["corriente"] or 0) == 0)
            for ln in contra
        )
        es_fin = any(
            ln["flujo_categoria"] == "FINANCIACION"
            or ln["naturaleza"] == "PATRIMONIO"
            or (ln["naturaleza"] == "PASIVO" and int(ln["corriente"] or 0) == 0)
            for ln in contra
        )
        if es_inv:
            f_inv = money(f_inv + ef_delta)
        elif es_fin:
            f_fin = money(f_fin + ef_delta)
        else:
            f_op = money(f_op + ef_delta)
            if ef_delta > 0:
                cobros_op = money(cobros_op + ef_delta)
            else:
                pagos_op = money(pagos_op + abs(ef_delta))

    var_neta = money(f_op + f_inv + f_fin)
    liq_pos = max(0.0, caja_fin) + max(0.0, banco_fin)
    bancarizacion_pct = money((max(0.0, banco_fin) / liq_pos) * 100.0) if liq_pos > 0 else 0.0

    return {
        "desde": d_ini,
        "hasta": d_fin,
        "operacion": {
            "cobros_operativos": cobros_op,
            "pagos_operativos": -pagos_op,
            "flujo_neto": f_op,
        },
        "inversion": {"flujo_neto": f_inv},
        "financiacion": {"flujo_neto": f_fin},
        "variacion_neta": var_neta,
        "efectivo_inicial": ef_ini,
        "efectivo_final": ef_fin,
        "caja_final": caja_fin,
        "banco_final": banco_fin,
        "indice_bancarizacion_pct": bancarizacion_pct,
        "conciliado": abs((ef_ini + var_neta) - ef_fin) < 0.02,
    }


def _construir_origen_seguro(h) -> str:
    """Protege enlaces/QR de cobro contra envenenamiento de cabecera HTTP `Host`."""
    pub = (os.environ.get("PUBLIC_ORIGIN") or "").strip().rstrip("/")
    if pub:
        parsed = urlparse(pub)
        if parsed.scheme in ("http", "https") and parsed.netloc:
            return f"{parsed.scheme}://{parsed.netloc}"
    proto = "https" if (hasattr(h, "secure") and h.secure()) else "http"
    raw_host = (h.headers.get("Host") or "localhost").split(",")[0].strip()
    allowed_env = [x.strip().lower() for x in (os.environ.get("ALLOWED_HOSTS") or "").split(",") if x.strip()]
    if not RE_SAFE_HOST.match(raw_host):
        raw_host = "localhost"
    elif allowed_env:
        host_only = raw_host.split(":")[0].lower()
        if host_only not in allowed_env and raw_host.lower() not in allowed_env:
            raw_host = allowed_env[0]
    return f"{proto}://{raw_host}"


def registrar(route, q, audit, now, roles, transaction=None, roles_write=None, data_dir=None,
              encrypt_bank_data=None, decrypt_bank_data=None):
    """Registra todos los endpoints `/api/fin/*` en el enrutador principal de NovaGest."""
    roles_read = set(roles)
    roles_mut = set(roles_write) if roles_write is not None else set(roles)

    ecc_dir = Path(data_dir) if data_dir else Path(os.environ.get("DATA_DIR") or (Path(__file__).resolve().parent.parent / "data"))
    ecc_priv, ecc_pub = ensure_ecc_signing_keypair(ecc_dir, prefix="novagest-fin-ecc")
    ecc_jwk = public_key_jwk_p256(ecc_pub)

    def _dia_cerrado(fecha_iso: str) -> bool:
        return bool(q("SELECT 1 FROM closed_days WHERE date=?", (fecha_iso,), one=True))

    def _periodo_de(fecha_iso: str) -> str:
        return str(fecha_iso or "")[:7]

    def _estado_periodo(periodo: str) -> str:
        row = q("SELECT estado FROM fin_periodos WHERE periodo=?", (periodo,), one=True)
        return str(row["estado"]).upper() if row and row["estado"] else "ABIERTO"

    def _ip_of(h) -> str:
        return h.ip() if hasattr(h, "ip") else ""

    # ---------------- Perfil Normativo y Tributario (NCIF Cuba / NIIF Global) ----------------
    @route("GET", "/api/fin/perfil", roles=roles_read)
    def perfil_get(h, u, ident):
        return h.send_json(200, {
            "perfil": _cargar_perfil(q),
            "tipos_entidad": TIPOS_ENTIDAD_INFO,
            "seguridad_ecc": {
                "algoritmo": "ECDSA-P256-SHA256",
                "curva": "secp256r1",
                "publicKeyJwk": ecc_jwk,
                "firmadorActivo": ecc_priv is not None,
            },
        })

    @route("PUT", "/api/fin/perfil", roles=roles_mut)
    def perfil_put(h, u, ident):
        b = h.body()
        actual = _cargar_perfil(q)
        actual.pop("entidad_info", None)
        marco = str(b.get("marco") or actual["marco"]).strip().upper()
        if marco not in ("CUBA_NCIF", "NIIF_GLOBAL", "DUAL"):
            return h.err(400, "Marco normativo inválido (use CUBA_NCIF, NIIF_GLOBAL o DUAL)")
        tipo = str(b.get("tipo_entidad") or actual["tipo_entidad"]).strip().upper()
        if tipo not in TIPOS_ENTIDAD_INFO:
            return h.err(400, "Tipo de entidad inválido")
        campos_num = (
            "tasa_oficial", "tasa_operativa", "impuesto_ventas_pct", "fuerza_trabajo_pct",
            "seguridad_social_pct", "aporte_territorial_pct", "utilidades_pct",
            "iva_pct", "reserva_legal_pct", "bancarizacion_umbral_cup",
        )
        for k in campos_num:
            if k in b:
                try:
                    val = float(b[k])
                    if not math.isfinite(val) or val < 0 or (k.startswith("tasa_") and val <= 0):
                        raise ValueError()
                except (TypeError, ValueError):
                    return h.err(400, f"Valor numérico inválido en {k}")
                actual[k] = money(val)
        actual["marco"] = marco
        actual["tipo_entidad"] = tipo
        nueva_funcional = str(b.get("moneda_funcional") or actual["moneda_funcional"]).strip().upper()[:8]
        if not re.fullmatch(r"[A-Z]{2,8}", nueva_funcional or ""):
            return h.err(400, "Moneda funcional inválida (código ISO de 2 a 8 letras)")
        if nueva_funcional != str(actual.get("moneda_funcional") or "").strip().upper() and q("SELECT 1 FROM fin_asientos LIMIT 1", one=True):
            return h.err(409, "No se puede cambiar la moneda funcional con asientos registrados; requiere una migración contable formal")
        actual["moneda_funcional"] = nueva_funcional
        actual["moneda_nacional"] = str(b.get("moneda_nacional") or actual["moneda_nacional"]).strip().upper()[:8]
        q("INSERT OR REPLACE INTO fin_perfil(id, data) VALUES(1, ?)", (json.dumps(actual, ensure_ascii=False),))
        audit(u["username"], "fin_perfil_actualizar", f"{marco} · {tipo}", _ip_of(h))
        return h.send_json(200, {"ok": True, "perfil": _cargar_perfil(q)})

    # ---------------- Reglas tributarias validadas por el titular ----------------
    # El sistema no inventa modelos ni tasas: mientras un régimen no tenga una regla
    # VALIDADA con referencia legal y vigencia, los cálculos dependientes devuelven
    # null (TCP) o se marcan como ESTIMACIÓN.
    @route("GET", "/api/fin/tributos/reglas", roles=roles_read)
    def tributos_reglas_get(h, u, ident):
        perfil = _cargar_perfil(q)
        reglas = perfil.get("reglas_tributarias")
        if not isinstance(reglas, dict):
            reglas = {}
        return h.send_json(200, {
            "reglas": reglas,
            "tipos_entidad": TIPOS_ENTIDAD_INFO,
            "campos": list(CAMPOS_REGLA_TRIBUTARIA),
            "hoy": date.today().isoformat(),
        })

    @route("PUT", "/api/fin/tributos/reglas/:tipo", roles=roles_mut)
    def tributos_reglas_put(h, u, ident):
        if u["role"] != "ADMINISTRADOR":
            return h.err(403, "Solo un administrador puede validar reglas tributarias")
        tipo = str(ident or "").strip().upper()
        if tipo not in TIPOS_ENTIDAD_INFO:
            return h.err(400, "Tipo de entidad inválido")
        b = h.body() if hasattr(h, "body") else {}
        estado = str(b.get("estado") or "PENDIENTE").strip().upper()
        if estado not in ("VALIDADO", "PENDIENTE"):
            return h.err(400, "Estado inválido (use VALIDADO o PENDIENTE)")
        actual = _cargar_perfil(q)
        actual.pop("entidad_info", None)
        reglas = actual.get("reglas_tributarias")
        if not isinstance(reglas, dict):
            reglas = {}
        if estado == "PENDIENTE":
            reglas[tipo] = {"estado": "PENDIENTE"}
            actual["reglas_tributarias"] = reglas
            q("INSERT OR REPLACE INTO fin_perfil(id, data) VALUES(1, ?)",
              (json.dumps(actual, ensure_ascii=False),))
            audit(u["username"], "fin_regla_tributaria_pendiente", tipo, _ip_of(h))
            return h.send_json(200, {"ok": True, "regla": reglas[tipo]})

        referencia = str(b.get("referencia_legal") or "").strip()[:300]
        if len(referencia) < 8:
            return h.err(400, "Una regla VALIDADA exige referencia legal explícita (mínimo 8 caracteres)")
        desde = str(b.get("vigente_desde") or "").strip()
        hasta = str(b.get("vigente_hasta") or "").strip()
        try:
            if not RE_ISO_DATE.match(desde) or date.fromisoformat(desde).isoformat() != desde:
                raise ValueError()
            if hasta and (not RE_ISO_DATE.match(hasta) or date.fromisoformat(hasta).isoformat() != hasta):
                raise ValueError()
            if hasta and hasta < desde:
                raise ValueError()
        except ValueError:
            return h.err(400, "Vigencia inválida: use fechas AAAA-MM-DD y hasta >= desde")
        parametros_brutos = b.get("parametros")
        if not isinstance(parametros_brutos, dict) or not parametros_brutos:
            return h.err(400, "La regla VALIDADA exige parámetros numéricos explícitos")
        parametros: dict[str, float] = {}
        for clave, valor in parametros_brutos.items():
            if clave not in CAMPOS_REGLA_TRIBUTARIA:
                return h.err(400, f"Parámetro tributario no permitido: {clave}")
            try:
                numero = float(valor)
            except (TypeError, ValueError, OverflowError):
                return h.err(400, f"Valor no numérico en {clave}")
            if not math.isfinite(numero) or numero < 0 or numero > 100:
                return h.err(400, f"Porcentaje fuera de rango en {clave} (0-100)")
            parametros[clave] = money(numero)
        reglas[tipo] = {
            "estado": "VALIDADO",
            "referencia_legal": referencia,
            "vigente_desde": desde,
            "vigente_hasta": hasta,
            "parametros": parametros,
            "validado_por": u["username"],
            "validado_at": now(),
        }
        actual["reglas_tributarias"] = reglas
        q("INSERT OR REPLACE INTO fin_perfil(id, data) VALUES(1, ?)",
          (json.dumps(actual, ensure_ascii=False),))
        audit(u["username"], "fin_regla_tributaria_validar", f"{tipo} · {referencia[:120]}", _ip_of(h))
        return h.send_json(200, {"ok": True, "regla": reglas[tipo]})

    # ---------------- Plan de Cuentas y Plantillas Estándar ----------------
    @route("GET", "/api/fin/cuentas", roles=roles_read)
    def fin_cuentas_get(h, u, ident):
        rows = q("SELECT * FROM fin_cuentas ORDER BY codigo")
        return h.send_json(200, {"cuentas": [dict(r) for r in rows]})

    @route("POST", "/api/fin/cuentas", roles=roles_mut)
    def fin_cuentas_post(h, u, ident):
        b = h.body()
        codigo = str(b.get("codigo", "")).strip()[:24]
        nat = str(b.get("naturaleza", "")).upper()
        tipo_costo = str(b.get("tipo_costo") or "").strip().upper()
        elem = str(b.get("elemento_ncif") or "").strip().upper() or None
        flujo = str(b.get("flujo_categoria") or "").strip().upper() or None
        if not codigo or nat not in NATURALEZAS:
            return h.err(400, "Código y naturaleza válidos son obligatorios")
        if tipo_costo not in ("", "FIJO", "VARIABLE"):
            return h.err(400, "Tipo de costo inválido")
        sn = str(b.get("saldo_normal") or NATURALEZAS[nat]).upper()
        if sn not in ("DEUDOR", "ACREEDOR"):
            sn = NATURALEZAS[nat]
        try:
            cid = q(
                """INSERT INTO fin_cuentas
                   (codigo,nombre,naturaleza,saldo_normal,padre,corriente,tipo_costo,elemento_ncif,flujo_categoria)
                   VALUES (?,?,?,?,?,?,?,?,?)""",
                (codigo, str(b.get("nombre") or codigo).strip()[:140], nat, sn,
                 b.get("padre") or None, 1 if b.get("corriente", True) else 0, tipo_costo or None, elem, flujo),
            )
        except sqlite3.IntegrityError:
            return h.err(409, "Ya existe una cuenta con ese código")
        audit(u["username"], "fin_cuenta_crear", f"{codigo} ({nat})", _ip_of(h))
        return h.send_json(201, {"ok": True, "id": cid})

    @route("POST", "/api/fin/cuentas/plantilla", roles=roles_mut)
    def fin_cuentas_plantilla(h, u, ident):
        """Fusiona sin borrar datos existentes el catálogo dual NCIF Cuba + NIIF Internacional."""
        if transaction is None:
            return h.err(500, "Transacciones financieras no disponibles")

        def aplicar(cur):
            nuevas = 0
            for cod, nom, nat, padre, corr, tc, elem, flujo in GRUPOS_JERARQUICOS:
                cur.execute(
                    """INSERT OR IGNORE INTO fin_cuentas
                       (codigo,nombre,naturaleza,saldo_normal,padre,corriente,tipo_costo,elemento_ncif,flujo_categoria)
                       VALUES (?,?,?,?,?,?,?,?,?)""",
                    (cod, nom, nat, NATURALEZAS[nat], padre, corr, tc, elem, flujo),
                )
                nuevas += cur.rowcount
            for fila in CUENTAS_ESTANDAR_DUAL:
                cur.execute(
                    """INSERT OR IGNORE INTO fin_cuentas
                       (codigo,nombre,naturaleza,saldo_normal,padre,corriente,tipo_costo,elemento_ncif,flujo_categoria)
                       VALUES (?,?,?,?,?,?,?,?,?)""",
                    fila,
                )
                nuevas += cur.rowcount
            return nuevas

        insertadas = transaction(aplicar)
        audit(u["username"], "fin_plantilla_cuentas", f"nuevas={insertadas}", _ip_of(h))
        return h.send_json(200, {"ok": True, "insertadas": insertadas})

    @route("PUT", "/api/fin/cuentas/:id", roles=roles_mut)
    def fin_cuentas_put(h, u, ident):
        b = h.body()
        tipo_costo = str(b.get("tipo_costo") or "").strip().upper()
        if tipo_costo not in ("", "FIJO", "VARIABLE"):
            return h.err(400, "Tipo de costo inválido")
        nombre = str(b.get("nombre", "")).strip()[:140]
        if not nombre:
            return h.err(400, "El nombre de la cuenta es obligatorio")
        q("UPDATE fin_cuentas SET nombre=?, corriente=?, tipo_costo=?, activa=? WHERE id=?",
          (nombre, 1 if b.get("corriente") else 0, tipo_costo or None, 1 if b.get("activa", 1) else 0, ident))
        audit(u["username"], "fin_cuenta_actualizar", f"#{ident} {nombre}", _ip_of(h))
        return h.send_json(200, {"ok": True})

    @route("DELETE", "/api/fin/cuentas/:id", roles=roles_mut)
    def fin_cuentas_del(h, u, ident):
        q("UPDATE fin_cuentas SET activa=0 WHERE id=?", (ident,))
        audit(u["username"], "fin_cuenta_desactivar", f"#{ident}", _ip_of(h))
        return h.send_json(200, {"ok": True})

    # ---------------- Centros de Costo ----------------
    @route("GET", "/api/fin/centros", roles=roles_read)
    def centros_get(h, u, ident):
        return h.send_json(200, {"centros": [dict(r) for r in q("SELECT * FROM fin_centros ORDER BY codigo")]})

    @route("POST", "/api/fin/centros", roles=roles_mut)
    def centros_post(h, u, ident):
        b = h.body()
        cod = str(b.get("codigo") or "").strip()[:20]
        nom = str(b.get("nombre") or "").strip()[:100]
        if not cod or not nom:
            return h.err(400, "Código y nombre son obligatorios")
        try:
            cid = q("INSERT INTO fin_centros(codigo,nombre,responsable) VALUES(?,?,?)",
                    (cod, nom, str(b.get("responsable") or "")[:100]))
        except sqlite3.IntegrityError:
            return h.err(409, "Ya existe un centro con ese código")
        audit(u["username"], "fin_centro_crear", f"{cod} · {nom}", _ip_of(h))
        return h.send_json(201, {"ok": True, "id": cid})

    # ---------------- Libro Diario (Asientos por Partida Doble sin N+1 + Reversión + Días Cerrados) ----------------
    @route("GET", "/api/fin/asientos", roles=roles_read)
    def asientos_get(h, u, ident):
        p = _qp(h)
        cond, args = _filtro_fecha(p.get("desde"), p.get("hasta"))
        if p.get("origen"):
            cond += " AND a.origen=?"
            args.append(p["origen"])
        if p.get("texto"):
            cond += " AND (a.descripcion LIKE ? OR a.referencia LIKE ?)"
            args.extend([f"%{p['texto']}%", f"%{p['texto']}%"])
        if p.get("cuenta"):
            cond += " AND EXISTS(SELECT 1 FROM fin_lineas l WHERE l.asiento_id=a.id AND l.cuenta_id=?)"
            args.append(p["cuenta"])
        if p.get("centro"):
            cond += " AND EXISTS(SELECT 1 FROM fin_lineas l WHERE l.asiento_id=a.id AND l.centro_id=?)"
            args.append(p["centro"])
        try:
            limit = max(1, min(int(p.get("limit") or 1000), 5000))
            offset = max(0, int(p.get("offset") or 0))
        except ValueError:
            limit, offset = 1000, 0
        asientos = [dict(r) for r in q(
            f"SELECT a.* FROM fin_asientos a WHERE 1=1{cond} ORDER BY a.fecha DESC, a.id DESC LIMIT ? OFFSET ?",
            [*args, limit, offset],
        )]
        if asientos:
            ids = [a["id"] for a in asientos]
            ph = ",".join("?" * len(ids))
            todas_lineas = q(
                f"SELECT l.*, c.codigo, c.nombre cuenta_nombre, ce.codigo centro_codigo "
                f"FROM fin_lineas l JOIN fin_cuentas c ON c.id=l.cuenta_id "
                f"LEFT JOIN fin_centros ce ON ce.id=l.centro_id "
                f"WHERE l.asiento_id IN ({ph}) ORDER BY l.id",
                ids,
            )
            por_asiento: dict[int, list[dict[str, Any]]] = {}
            for r in todas_lineas:
                por_asiento.setdefault(r["asiento_id"], []).append(dict(r))
            for a in asientos:
                a["lineas"] = por_asiento.get(a["id"], [])
                a["cuadre"] = cuadre_ok(a["lineas"])
        return h.send_json(200, {"asientos": asientos})

    def _crear_asiento_interno(
        h, u, fecha: str, descripcion: str, lineas: list[dict[str, Any]],
        referencia: str = "", origen: str = "MANUAL", origen_ref: str | None = None,
        moneda: str = "", tasa_cambio: float = 1.0, reversa_a: int | None = None,
    ):
        if not isinstance(lineas, list) or len(lineas) < 2:
            return None, (400, "Un asiento necesita al menos 2 líneas")
        try:
            fecha_s = str(fecha or "").strip()
            if date.fromisoformat(fecha_s).isoformat() != fecha_s:
                raise ValueError("fecha debe ser AAAA-MM-DD")
            normalizadas = []
            for linea in lineas:
                if not isinstance(linea, dict):
                    raise ValueError("línea inválida")
                cuenta = int(linea.get("cuenta_id"))
                centro = linea.get("centro_id")
                centro = int(centro) if centro not in (None, "") else None
                debe_l = float(linea.get("debe") or 0)
                haber_l = float(linea.get("haber") or 0)
                if (
                    isinstance(linea.get("debe"), bool)
                    or isinstance(linea.get("haber"), bool)
                    or not all(math.isfinite(x) and x >= 0 for x in (debe_l, haber_l))
                    or (debe_l > 0 and haber_l > 0)
                    or (debe_l == 0 and haber_l == 0)
                ):
                    raise ValueError("importe de línea inválido")
                normalizadas.append((cuenta, centro, money(debe_l), money(haber_l)))
        except (TypeError, ValueError, OverflowError):
            return None, (400, "Fecha, cuentas o importes del asiento no son válidos")

        # FIN-02: el libro se lleva en una única moneda funcional. Si el comprobante
        # viene en otra moneda, sus importes ya deben estar convertidos y la tasa
        # aplicada tiene que ser explícita; nunca se asume 1:1 ni se inventa una tasa.
        perfil = _cargar_perfil(q)
        funcional = str(perfil.get("moneda_funcional") or "USD").strip().upper()[:8]
        moneda_s = str(moneda or funcional).strip().upper()[:8]
        try:
            tasa = float(tasa_cambio if tasa_cambio is not None else 1.0)
        except (TypeError, ValueError, OverflowError):
            return None, (400, "Tasa de cambio inválida")
        if not math.isfinite(tasa) or tasa <= 0:
            return None, (400, "Tasa de cambio inválida")
        if moneda_s != funcional and abs(tasa - 1.0) < 1e-12:
            return None, (400, f"El libro se lleva en {funcional}: indique la tasa de conversión explícita (distinta de 1) para {moneda_s} o registre el asiento en {funcional}")

        if _dia_cerrado(fecha_s):
            return None, (423, f"El día {fecha_s} está cerrado; no se pueden registrar ni alterar asientos en esa fecha")

        periodo_s = _periodo_de(fecha_s)
        estado_p = _estado_periodo(periodo_s)
        if estado_p in ("CERRADO", "BLOQUEADO"):
            return None, (423, f"El período {periodo_s} está {estado_p.lower()}; reabra el período o registre el asiento en una fecha abierta")
        if estado_p == "CERRANDO" and str(origen or "").upper() != "CIERRE_PERIODO":
            return None, (423, f"El período {periodo_s} se está cerrando; reintente en unos segundos")

        if any(not q("SELECT 1 FROM fin_cuentas WHERE id=? AND activa=1", (cuenta,), one=True) for cuenta, *_ in normalizadas):
            return None, (400, "Una cuenta no existe o está inactiva")
        if any(centro is not None and not q("SELECT 1 FROM fin_centros WHERE id=?", (centro,), one=True) for _, centro, *_ in normalizadas):
            return None, (400, "Un centro de costo no existe")

        debe = money(sum(x[2] for x in normalizadas))
        haber = money(sum(x[3] for x in normalizadas))
        if not cuadra_cents(debe, haber):
            return None, (422, f"El asiento no cuadra: debe={debe:.2f} haber={haber:.2f}")
        if transaction is None:
            return None, (500, "Transacciones financieras no disponibles")

        def insertar(cur):
            # Revalidar dentro de BEGIN IMMEDIATE: otra petición pudo cerrar el día
            # entre la comprobación previa y la apertura de la transacción (TOCTOU).
            if cur.execute("SELECT 1 FROM closed_days WHERE date=?", (fecha_s,)).fetchone():
                raise _DiaCerrado(fecha_s)
            est = cur.execute("SELECT estado FROM fin_periodos WHERE periodo=?", (periodo_s,)).fetchone()
            est = str(est[0]).upper() if est and est[0] else "ABIERTO"
            if est in ("CERRADO", "BLOQUEADO") or (est == "CERRANDO" and str(origen or "").upper() != "CIERRE_PERIODO"):
                raise _PeriodoCerrado(periodo_s)
            if reversa_a:
                original = cur.execute("SELECT reversado_por FROM fin_asientos WHERE id=?", (reversa_a,)).fetchone()
                if not original or original[0] is not None:
                    raise _AsientoReversado()
            cab = {
                "fecha": fecha_s, "descripcion": str(descripcion or "")[:500],
                "referencia": str(referencia or "")[:80], "origen": str(origen or "MANUAL")[:32],
                "origen_ref": origen_ref, "moneda": moneda_s,
                "tasa_cambio": tasa, "reversa_a": reversa_a,
            }
            prev_row = cur.execute("SELECT hash_libro FROM fin_asientos ORDER BY id DESC LIMIT 1").fetchone()
            hash_prev = (prev_row[0] if prev_row and prev_row[0] else "")
            hash_libro = _hash_asiento_canonico(cab, normalizadas, hash_prev)
            cur.execute(
                """INSERT INTO fin_asientos
                   (fecha,descripcion,referencia,origen,origen_ref,moneda,tasa_cambio,reversa_a,hash_prev,hash_libro,created_at,created_by)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
                (fecha_s, cab["descripcion"], cab["referencia"], cab["origen"], origen_ref,
                 cab["moneda"], cab["tasa_cambio"], reversa_a, hash_prev, hash_libro, now(), u["username"]),
            )
            aid = cur.lastrowid
            for cuenta, centro, debe_l, haber_l in normalizadas:
                cur.execute(
                    "INSERT INTO fin_lineas(asiento_id,cuenta_id,centro_id,debe,haber) VALUES(?,?,?,?,?)",
                    (aid, cuenta, centro, debe_l, haber_l),
                )
            if reversa_a:
                cur.execute("UPDATE fin_asientos SET reversado_por=? WHERE id=?", (aid, reversa_a))
            return aid

        try:
            aid = transaction(insertar)
        except _DiaCerrado:
            return None, (423, f"El día {fecha_s} está cerrado; no se pueden registrar ni alterar asientos en esa fecha")
        except _PeriodoCerrado:
            return None, (423, f"El período {periodo_s} está cerrado o bloqueado; no se pueden registrar asientos en esa fecha")
        except _AsientoReversado:
            return None, (409, "El asiento ya fue reversado o no existe")
        except sqlite3.IntegrityError:
            return None, (409, "Este comprobante u operación ya fue contabilizado")
        audit(u["username"], "fin_asiento_crear", f"#{aid} {fecha_s} ({origen}) debe={debe:.2f}", _ip_of(h))
        return {"ok": True, "id": aid, "cuadre": {"debe": debe, "haber": haber, "cuadra": True}}, None

    @route("POST", "/api/fin/asientos", roles=roles_mut)
    def asientos_post(h, u, ident):
        b = h.body()
        res, err = _crear_asiento_interno(
            h, u,
            fecha=b.get("fecha"),
            descripcion=b.get("descripcion", ""),
            lineas=b.get("lineas"),
            referencia=b.get("referencia", ""),
            origen="MANUAL",
            moneda=b.get("moneda"),
            tasa_cambio=b.get("tasa_cambio", 1.0),
        )
        if err:
            return h.err(err[0], err[1])
        return h.send_json(201, res)

    @route("POST", "/api/fin/asientos/:id/reversar", roles=roles_mut)
    def asientos_reversar(h, u, ident):
        if not str(ident).isdigit():
            return h.err(400, "Identificador de asiento inválido")
        orig = q("SELECT * FROM fin_asientos WHERE id=?", (int(ident),), one=True)
        if not orig:
            return h.err(404, "Asiento no encontrado")
        if orig["reversado_por"]:
            return h.err(409, f"El asiento #{ident} ya fue reversado por el asiento #{orig['reversado_por']}")
        b = h.body()
        fecha_rev = str(b.get("fecha") or orig["fecha"]).strip()
        motivo = b.get("motivo")
        if not isinstance(motivo, str) or not motivo.strip() or len(motivo.strip()) > 500:
            return h.err(400, "Indique un motivo de reversión de 1 a 500 caracteres")
        motivo = motivo.strip()
        lineas_orig = q("SELECT cuenta_id, centro_id, debe, haber FROM fin_lineas WHERE asiento_id=? ORDER BY id", (int(ident),))
        lineas_inv = [
            {"cuenta_id": r["cuenta_id"], "centro_id": r["centro_id"], "debe": r["haber"], "haber": r["debe"]}
            for r in lineas_orig
        ]
        res, err = _crear_asiento_interno(
            h, u, fecha=fecha_rev, descripcion=motivo, lineas=lineas_inv,
            referencia=f"REV-{ident}", origen="REVERSION", reversa_a=int(ident),
        )
        if err:
            return h.err(err[0], err[1])
        return h.send_json(201, {**res, "reversa_a": int(ident)})

    @route("DELETE", "/api/fin/asientos/:id", roles=roles_mut)
    def asientos_del(h, u, ident):
        if not str(ident).isdigit():
            return h.err(400, "Identificador de asiento inválido")
        orig = q("SELECT id, fecha FROM fin_asientos WHERE id=?", (int(ident),), one=True)
        if not orig:
            return h.err(404, "Asiento no encontrado")
        # Un asiento contabilizado es inmutable: la única corrección admitida es
        # la reversión, que deja rastro y mantiene íntegros reversa_a/reversado_por.
        return h.err(409, "Los asientos contabilizados no se pueden borrar; use la reversión para corregirlos")

    @route("GET", "/api/fin/libro/verificar", roles=roles_read)
    def libro_verificar(h, u, ident):
        """Recalcula la cadena de hash del libro y señala el primer asiento roto."""
        prev, roturas, total = "", [], 0
        for a in q("SELECT * FROM fin_asientos ORDER BY id"):
            total += 1
            lineas = q(
                "SELECT cuenta_id, centro_id, debe, haber FROM fin_lineas WHERE asiento_id=? ORDER BY id",
                (a["id"],),
            )
            esperado = _hash_asiento_canonico(
                dict(a),
                [(l["cuenta_id"], l["centro_id"], l["debe"], l["haber"]) for l in lineas],
                prev,
            )
            if (a["hash_prev"] or "") != prev:
                roturas.append({"asiento_id": a["id"], "fecha": a["fecha"], "motivo": "Enlace previo roto"})
            elif (a["hash_libro"] or "") != esperado:
                roturas.append({"asiento_id": a["id"], "fecha": a["fecha"], "motivo": "Hash del asiento no coincide"})
            prev = a["hash_libro"] or esperado
        return h.send_json(200, {"ok": not roturas, "total": total, "roturas": roturas})

    # ---------------- Períodos Contables: cierre, bloqueo y reapertura auditada (FIN-06 / CON-04) ----------------
    def _rango_periodo(periodo: str) -> tuple[str, str]:
        inicio = date.fromisoformat(periodo + "-01")
        siguiente = date(inicio.year + (1 if inicio.month == 12 else 0), (inicio.month % 12) + 1, 1)
        return inicio.isoformat(), (siguiente - timedelta(days=1)).isoformat()

    @route("GET", "/api/fin/periodos", roles=roles_read)
    def periodos_get(h, u, ident):
        resumen = {
            r["periodo"]: dict(r)
            for r in q(
                "SELECT substr(a.fecha,1,7) periodo, COUNT(DISTINCT a.id) asientos,"
                " COALESCE(SUM(l.debe),0) debe, COALESCE(SUM(l.haber),0) haber"
                " FROM fin_asientos a LEFT JOIN fin_lineas l ON l.asiento_id=a.id"
                " GROUP BY substr(a.fecha,1,7)"
            )
        }
        for row in q("SELECT * FROM fin_periodos"):
            resumen.setdefault(row["periodo"], {"periodo": row["periodo"], "asientos": 0, "debe": 0, "haber": 0}).update({
                "estado": row["estado"],
                "cerrado_por": row["cerrado_por"],
                "cerrado_at": row["cerrado_at"],
                "motivo": row["motivo"],
                "asiento_cierre": row["asiento_id"],
            })
        for valor in resumen.values():
            valor.setdefault("estado", "ABIERTO")
            valor["debe"] = money(valor.get("debe") or 0)
            valor["haber"] = money(valor.get("haber") or 0)
        return h.send_json(200, {
            "periodos": sorted(resumen.values(), key=lambda x: x["periodo"], reverse=True),
            "actual": date.today().isoformat()[:7],
        })

    @route("POST", "/api/fin/periodos/:periodo/cerrar", roles=roles_mut)
    def periodo_cerrar(h, u, ident):
        periodo = str(ident or "").strip()
        if not RE_MONTH.match(periodo):
            return h.err(400, "Período inválido (use AAAA-MM)")
        estado = _estado_periodo(periodo)
        if estado in ("CERRADO", "BLOQUEADO", "CERRANDO"):
            return h.err(409, f"El período {periodo} ya está {estado.lower()}")
        b = h.body() if hasattr(h, "body") else {}
        motivo = str(b.get("motivo") or "Cierre contable del período")[:300]
        inicial, final = _rango_periodo(periodo)
        filas = q(
            "SELECT c.id, c.codigo, c.naturaleza, c.saldo_normal,"
            " COALESCE(SUM(l.debe),0) debe, COALESCE(SUM(l.haber),0) haber"
            " FROM fin_lineas l JOIN fin_asientos a ON a.id=l.asiento_id"
            " JOIN fin_cuentas c ON c.id=l.cuenta_id"
            " WHERE a.fecha BETWEEN ? AND ? AND c.naturaleza IN ('INGRESO','COSTO','GASTO')"
            " GROUP BY c.id ORDER BY c.codigo",
            (inicial, final),
        )
        lineas: list[dict[str, Any]] = []
        for r in filas:
            s = saldo(dict(r), r["debe"], r["haber"])
            if abs(s) < 0.01:
                continue
            if r["naturaleza"] == "INGRESO":
                lineas.append({"cuenta_id": r["id"], "debe": s, "haber": 0} if s > 0
                              else {"cuenta_id": r["id"], "debe": 0, "haber": -s})
            else:
                lineas.append({"cuenta_id": r["id"], "debe": 0, "haber": s} if s > 0
                              else {"cuenta_id": r["id"], "debe": -s, "haber": 0})
        cierre = q("SELECT id FROM fin_cuentas WHERE codigo='310301' AND activa=1", one=True)
        if lineas and not cierre:
            return h.err(409, "Falta la cuenta 310301 Utilidades Retenidas para registrar el cierre")
        total_debe = money(sum(x["debe"] for x in lineas))
        total_haber = money(sum(x["haber"] for x in lineas))
        diferencia = money(total_debe - total_haber)
        if lineas and not cuadra_cents(total_debe, total_haber):
            if diferencia > 0:
                lineas.append({"cuenta_id": cierre["id"], "debe": 0, "haber": diferencia})
            else:
                lineas.append({"cuenta_id": cierre["id"], "debe": -diferencia, "haber": 0})

        def marcar_cerrando(cur):
            cur.execute("INSERT OR IGNORE INTO fin_periodos(periodo,estado) VALUES(?, 'CERRANDO')", (periodo,))
            cur.execute(
                "UPDATE fin_periodos SET estado='CERRANDO', cerrado_por=NULL, cerrado_at=NULL,"
                " motivo='', asiento_id=NULL WHERE periodo=?",
                (periodo,),
            )

        transaction(marcar_cerrando)
        asiento_id = None
        if lineas:
            activo = q(
                "SELECT id FROM fin_asientos WHERE origen='CIERRE_PERIODO'"
                " AND referencia LIKE ? AND reversado_por IS NULL ORDER BY id DESC LIMIT 1",
                (f"CIERRE-{periodo}%",), one=True,
            )
            if activo:
                asiento_id = activo["id"]
            else:
                n = q(
                    "SELECT COUNT(*) c FROM fin_asientos WHERE origen='CIERRE_PERIODO' AND referencia LIKE ?",
                    (f"CIERRE-{periodo}%",), one=True,
                )["c"]
                ref = f"CIERRE-{periodo}" if not n else f"CIERRE-{periodo}-R{n + 1}"
                res, err = _crear_asiento_interno(
                    h, u, fecha=final, descripcion=f"Cierre contable {periodo}",
                    lineas=lineas, referencia=ref, origen="CIERRE_PERIODO", origen_ref=ref,
                )
                if err:
                    transaction(lambda cur: cur.execute(
                        "UPDATE fin_periodos SET estado='ABIERTO', motivo=? WHERE periodo=?",
                        (f"Cierre fallido: {err[1][:200]}", periodo),
                    ))
                    return h.err(err[0], err[1])
                asiento_id = res["id"]
        transaction(lambda cur: cur.execute(
            "UPDATE fin_periodos SET estado='CERRADO', cerrado_por=?, cerrado_at=?, motivo=?, asiento_id=?"
            " WHERE periodo=?",
            (u["username"], now(), motivo, asiento_id, periodo),
        ))
        audit(u["username"], "fin_periodo_cerrar", f"{periodo} asiento={asiento_id} debe={total_debe:.2f} haber={total_haber:.2f}", _ip_of(h))
        return h.send_json(201, {"ok": True, "periodo": periodo, "estado": "CERRADO", "asiento_cierre": asiento_id})

    @route("POST", "/api/fin/periodos/:periodo/reabrir", roles=roles_mut)
    def periodo_reabrir(h, u, ident):
        if u["role"] != "ADMINISTRADOR":
            return h.err(403, "Solo un administrador puede reabrir un período cerrado")
        periodo = str(ident or "").strip()
        if not RE_MONTH.match(periodo):
            return h.err(400, "Período inválido (use AAAA-MM)")
        estado = _estado_periodo(periodo)
        if estado == "BLOQUEADO":
            return h.err(409, "El período está bloqueado de forma definitiva; no se puede reabrir")
        if estado != "CERRADO":
            return h.err(409, f"El período {periodo} no está cerrado")
        b = h.body() if hasattr(h, "body") else {}
        motivo = str(b.get("motivo") or "Reapertura autorizada")[:300]
        fila = q("SELECT asiento_id FROM fin_periodos WHERE periodo=?", (periodo,), one=True)
        cierre_id = fila["asiento_id"] if fila else None

        transaction(lambda cur: cur.execute(
            "UPDATE fin_periodos SET estado='ABIERTO' WHERE periodo=?", (periodo,),
        ))
        reversion = None
        if cierre_id:
            orig = q("SELECT * FROM fin_asientos WHERE id=?", (cierre_id,), one=True)
            if orig and orig["reversado_por"]:
                reversion = orig["reversado_por"]
            elif orig:
                lineas_orig = q(
                    "SELECT cuenta_id, centro_id, debe, haber FROM fin_lineas WHERE asiento_id=? ORDER BY id",
                    (cierre_id,),
                )
                lineas_inv = [
                    {"cuenta_id": r["cuenta_id"], "centro_id": r["centro_id"], "debe": r["haber"], "haber": r["debe"]}
                    for r in lineas_orig
                ]
                res, err = _crear_asiento_interno(
                    h, u, fecha=date.today().isoformat(),
                    descripcion=f"Reversión del cierre {periodo}: {motivo}",
                    lineas=lineas_inv, referencia=f"REV-CIERRE-{periodo}",
                    origen="REVERSION", reversa_a=cierre_id,
                )
                if err:
                    transaction(lambda cur: cur.execute(
                        "UPDATE fin_periodos SET estado='CERRADO' WHERE periodo=?", (periodo,),
                    ))
                    return h.err(err[0], err[1])
                reversion = res["id"]
        transaction(lambda cur: cur.execute(
            "UPDATE fin_periodos SET estado='REABIERTO', cerrado_por=?, cerrado_at=?, motivo=? WHERE periodo=?",
            (u["username"], now(), motivo, periodo),
        ))
        audit(u["username"], "fin_periodo_reabrir", f"{periodo} cierre={cierre_id} reversion={reversion} · {motivo[:120]}", _ip_of(h))
        return h.send_json(200, {"ok": True, "periodo": periodo, "estado": "REABIERTO", "reversion": reversion})

    @route("POST", "/api/fin/periodos/:periodo/bloquear", roles=roles_mut)
    def periodo_bloquear(h, u, ident):
        if u["role"] != "ADMINISTRADOR":
            return h.err(403, "Solo un administrador puede bloquear un período")
        periodo = str(ident or "").strip()
        if not RE_MONTH.match(periodo):
            return h.err(400, "Período inválido (use AAAA-MM)")
        estado = _estado_periodo(periodo)
        if estado == "BLOQUEADO":
            return h.err(409, "El período ya está bloqueado")
        b = h.body() if hasattr(h, "body") else {}
        motivo = str(b.get("motivo") or "Bloqueo definitivo")[:300]
        transaction(lambda cur: (
            cur.execute("INSERT OR IGNORE INTO fin_periodos(periodo,estado) VALUES(?, 'BLOQUEADO')", (periodo,)),
            cur.execute(
                "UPDATE fin_periodos SET estado='BLOQUEADO', cerrado_por=?, cerrado_at=?, motivo=? WHERE periodo=?",
                (u["username"], now(), motivo, periodo),
            ),
        ))
        audit(u["username"], "fin_periodo_bloquear", f"{periodo} · {motivo[:120]}", _ip_of(h))
        return h.send_json(200, {"ok": True, "periodo": periodo, "estado": "BLOQUEADO"})

    # ---------------- Modos Modernos de Captura sin Excel (Smart Cards + Comando Rápido + Auto-Sync POS) ----------------
    @route("GET", "/api/fin/plantillas-operacion", roles=roles_read)
    def plantillas_operacion_get(h, u, ident):
        return h.send_json(200, {"plantillas": PLANTILLAS_OPERACION, "perfil": _cargar_perfil(q)})

    def _resolver_cuenta_por_codigo(by_cod: dict[str, dict[str, Any]], codigo: str) -> dict[str, Any] | None:
        if codigo in by_cod:
            return by_cod[codigo]
        # Fallback compatible con instalaciones que usan 110201 para Banco o 610101 para Costo de Ventas
        alternativas = {
            "110102": ("110201", "110101"),
            "510101": ("610101", "510101"),
            "520104": ("510201", "520101"),
            "520102": ("520101",),
            "520103": ("520101",),
            "520107": ("520101",),
        }
        for alt in alternativas.get(codigo, ()):
            if alt in by_cod:
                return by_cod[alt]
        return None

    def _ejecutar_operacion_guiada(h, u, b: dict[str, Any]):
        pid = str(b.get("plantilla_id") or b.get("plantilla") or "").strip().lower()
        plantilla = next((p for p in PLANTILLAS_OPERACION if p["id"] == pid), None)
        if not plantilla:
            return h.err(400, "Seleccione un tipo de operación válido")
        try:
            monto = float(b.get("monto") or 0)
            if not math.isfinite(monto) or monto <= 0:
                raise ValueError()
        except (TypeError, ValueError):
            return h.err(400, "Indique un importe positivo válido")

        canal = str(b.get("canal") or plantilla.get("canal_defecto") or "banco").strip().lower()
        if canal not in ("caja", "banco", "credito"):
            canal = "banco"
        fecha_s = str(b.get("fecha") or date.today().isoformat()).strip()[:10]
        centro_id = int(b["centro_id"]) if b.get("centro_id") not in (None, "", 0, "0") else None
        perfil = _cargar_perfil(q)
        funcional = str(perfil.get("moneda_funcional") or "USD").strip().upper()[:8]
        moneda = str(b.get("moneda") or funcional).strip().upper()[:8]
        if moneda == funcional:
            tasa = 1.0
            monto_contable = money(monto)
        else:
            if not b.get("convertir_a_funcional", True):
                return h.err(400, f"El libro se lleva en {funcional}: active la conversión o registre el importe en {funcional}")
            crudo_tasa = b.get("tasa_cambio")
            if crudo_tasa in (None, ""):
                if moneda == str(perfil.get("moneda_nacional") or "").strip().upper():
                    crudo_tasa = perfil.get("tasa_operativa")
                else:
                    return h.err(400, f"Indique una tasa de cambio explícita para convertir {moneda} a {funcional}")
            try:
                tasa = float(crudo_tasa)
                if not math.isfinite(tasa) or tasa <= 0:
                    raise ValueError()
            except (TypeError, ValueError, OverflowError):
                return h.err(400, "Tasa de cambio inválida: no se inventa ni se asume una tasa")
            monto_contable = money(monto / tasa)

        by_cod = {r["codigo"]: dict(r) for r in q("SELECT id, codigo, nombre FROM fin_cuentas WHERE activa=1")}
        cod_d = plantilla.get(f"debe_{canal}") or plantilla.get("debe")
        cod_h = plantilla.get(f"haber_{canal}") or plantilla.get("haber")
        cta_d = _resolver_cuenta_por_codigo(by_cod, cod_d)
        cta_h = _resolver_cuenta_por_codigo(by_cod, cod_h)
        if not cta_d or not cta_h:
            return h.err(409, "Active primero el Catálogo Estándar Dual desde «Plan de Cuentas → Aplicar Estándar»")

        nota = str(b.get("descripcion") or "").strip()
        desc = f"{plantilla['titulo']} · {nota}" if nota else f"{plantilla['titulo']} ({canal.upper()})"
        lineas = [
            {"cuenta_id": cta_d["id"], "codigo": cta_d["codigo"], "cuenta_nombre": cta_d["nombre"], "centro_id": centro_id, "debe": monto_contable, "haber": 0.0},
            {"cuenta_id": cta_h["id"], "codigo": cta_h["codigo"], "cuenta_nombre": cta_h["nombre"], "centro_id": centro_id, "debe": 0.0, "haber": monto_contable},
        ]
        if b.get("preview"):
            return h.send_json(200, {
                "preview": True,
                "fecha": fecha_s,
                "descripcion": desc[:240],
                "canal": canal,
                "monto_original": money(monto),
                "moneda": moneda,
                "monto_contable": monto_contable,
                "lineas": lineas,
            })

        res, err = _crear_asiento_interno(
            h, u, fecha=fecha_s, descripcion=desc, lineas=lineas,
            referencia=str(b.get("referencia") or ""), origen="SMART_CARD",
            moneda=moneda, tasa_cambio=tasa,
        )
        if err:
            return h.err(err[0], err[1])
        return h.send_json(201, {**res, "descripcion": desc[:240], "monto_contable": monto_contable, "lineas": lineas})

    @route("POST", "/api/fin/operacion-guiada", roles=roles_mut)
    def operacion_guiada_post(h, u, ident):
        return _ejecutar_operacion_guiada(h, u, h.body())

    @route("POST", "/api/fin/comando-rapido", roles=roles_mut)
    def comando_rapido_post(h, u, ident):
        b = h.body()
        parsed = interpretar_comando_contable(str(b.get("comando") or ""))
        if not parsed:
            return h.err(400, "Escriba una operación con monto, ej.: «venta banco 1250 Kit solar» o «nomina banco 850»")
        return _ejecutar_operacion_guiada(h, u, {
            **parsed,
            "fecha": b.get("fecha") or date.today().isoformat(),
            "centro_id": b.get("centro_id"),
            "moneda": b.get("moneda"),
            "tasa_cambio": b.get("tasa_cambio"),
            "convertir_a_funcional": b.get("convertir_a_funcional", True),
            "preview": bool(b.get("preview")),
        })

    @route("POST", "/api/fin/sincronizar-operaciones", roles=roles_mut)
    def sincronizar_operaciones_post(h, u, ident):
        """Contabiliza automáticamente las ventas, costo de mercancía y gastos diarios desde Operaciones/POS."""
        b = h.body()
        desde = str(b.get("desde") or f"{date.today().year}-01-01").strip()[:10]
        hasta = str(b.get("hasta") or date.today().isoformat()).strip()[:10]
        preview = bool(b.get("preview"))
        if not RE_ISO_DATE.match(desde) or not RE_ISO_DATE.match(hasta) or desde > hasta:
            return h.err(400, "Rango de fechas inválido (AAAA-MM-DD)")

        # FIN-02: el POS registra en USD. Si la moneda funcional es otra (p. ej. CUP),
        # se exige una tasa explícita; jamás se contabiliza mezclando monedas.
        perfil_sync = _cargar_perfil(q)
        funcional_sync = str(perfil_sync.get("moneda_funcional") or "USD").strip().upper()[:8]
        factor_sync = 1.0
        tasa_sync = 1.0
        moneda_sync = funcional_sync
        if funcional_sync != "USD":
            if funcional_sync != str(perfil_sync.get("moneda_nacional") or "").strip().upper():
                return h.err(409, f"El POS registra en USD y la moneda funcional es {funcional_sync}; defina una política de conversión explícita")
            try:
                tasa_sync = float(b.get("tasa_cambio") or perfil_sync.get("tasa_operativa") or 0)
                if not math.isfinite(tasa_sync) or tasa_sync <= 0:
                    raise ValueError()
            except (TypeError, ValueError, OverflowError):
                return h.err(409, f"Configure la tasa {funcional_sync}/USD antes de sincronizar; no se inventa una tasa")
            factor_sync = tasa_sync
            moneda_sync = "USD"

        st_row = q("SELECT data FROM app_state WHERE id=1", one=True)
        try:
            st = json.loads(st_row["data"] or "{}") if st_row else {}
        except Exception:
            st = {}

        products = {p.get("id"): p for p in (st.get("products") or []) if isinstance(p, dict)}
        movs = [
            m for m in (st.get("movements") or [])
            if isinstance(m, dict) and not m.get("deletedAt") and m.get("type") == "VENTA"
            and desde <= str(m.get("date") or "") <= hasta
        ]
        cuadres = {
            str(c.get("date")): c for c in (st.get("cuadres") or [])
            if isinstance(c, dict) and desde <= str(c.get("date") or "") <= hasta
        }

        by_cod = {r["codigo"]: dict(r) for r in q("SELECT id, codigo, nombre FROM fin_cuentas WHERE activa=1")}
        c_caja = _resolver_cuenta_por_codigo(by_cod, "110101")
        c_banco = _resolver_cuenta_por_codigo(by_cod, "110102")
        c_inv = _resolver_cuenta_por_codigo(by_cod, "110401")
        c_venta = _resolver_cuenta_por_codigo(by_cod, "410101")
        c_costo = _resolver_cuenta_por_codigo(by_cod, "510101")
        c_gasto = _resolver_cuenta_por_codigo(by_cod, "520104")
        if not all((c_caja, c_banco, c_inv, c_venta, c_costo, c_gasto)):
            return h.err(409, "Faltan cuentas contables base para la sincronización automática")

        por_dia: dict[str, list[dict[str, Any]]] = {}
        for m in movs:
            por_dia.setdefault(str(m["date"]), []).append(m)

        creados = omitidos = cerrados = sin_tasa = 0
        errores: list[dict[str, Any]] = []
        plan: list[dict[str, Any]] = []
        for f_dia in sorted(set(por_dia.keys()) | set(cuadres.keys())):
            ref_key = f"SYNC_POS:{f_dia}"
            if q("SELECT 1 FROM fin_asientos WHERE origen_ref=?", (ref_key,), one=True):
                omitidos += 1
                continue
            if _dia_cerrado(f_dia):
                cerrados += 1
                continue

            ms = por_dia.get(f_dia, [])
            cd = cuadres.get(f_dia, {})
            tasa_d = float(cd.get("cupUsd") or 0)
            cup_en_juego = (
                float(cd.get("comisionesCup") or 0) + float(cd.get("domiciliosCup") or 0)
                + float(cd.get("gastosCup") or 0) + float(cd.get("mnTarjetaCup") or 0)
                + float(cd.get("transfermovilCup") or 0) + float(cd.get("enzonaCup") or 0)
            )
            if cup_en_juego > 0 and tasa_d <= 0:
                # Sin tasa no se convierte: antes se asumía 320 y se contabilizaba
                # una cifra inventada. Se omite el día y se informa el motivo.
                sin_tasa += 1
                errores.append({"fecha": f_dia, "motivo": "Cuadre con importes en CUP sin tasa CUP/USD; no se inventa la tasa"})
                continue
            tasa_div = tasa_d if tasa_d > 0 else None
            venta_d = money(sum(
                float(m.get("importeUsd") or (float(m.get("quantity") or 0) * float(m.get("unitPriceUsd") or 0)))
                for m in ms
            )) or money(cd.get("venta") or 0)
            costo_d = money(sum(
                float(m.get("costoUsd") or (float(m.get("quantity") or 0) * float((products.get(m.get("productId")) or {}).get("precioCostoUsd") or 0)))
                for m in ms
            ))
            gastos_cup = float(cd.get("comisionesCup") or 0) + float(cd.get("domiciliosCup") or 0) + float(cd.get("gastosCup") or 0)
            gastos_d = money(
                (gastos_cup / tasa_div if tasa_div else 0.0)
                + float(cd.get("gastosCombosUsd") or 0)
            )
            if factor_sync != 1.0:
                venta_d = money(venta_d * factor_sync)
                costo_d = money(costo_d * factor_sync)
                gastos_d = money(gastos_d * factor_sync)
            if venta_d <= 0 and gastos_d <= 0:
                continue

            banco_cup = float(cd.get("mnTarjetaCup") or 0) + float(cd.get("transfermovilCup") or 0) + float(cd.get("enzonaCup") or 0)
            banco_d = money(
                float(cd.get("zelle") or 0) + float(cd.get("mlc") or 0)
                + (banco_cup / tasa_div if tasa_div else 0.0)
            )
            if factor_sync != 1.0:
                banco_d = money(banco_d * factor_sync)
            banco_d = min(venta_d, max(0.0, banco_d))
            caja_d = money(max(0.0, venta_d - banco_d))

            lineas_s: list[dict[str, Any]] = []
            if venta_d > 0:
                if banco_d > 0:
                    lineas_s.append({"cuenta_id": c_banco["id"], "debe": banco_d, "haber": 0.0})
                if caja_d > 0:
                    lineas_s.append({"cuenta_id": c_caja["id"], "debe": caja_d, "haber": 0.0})
                lineas_s.append({"cuenta_id": c_venta["id"], "debe": 0.0, "haber": venta_d})
            if costo_d > 0:
                lineas_s.append({"cuenta_id": c_costo["id"], "debe": costo_d, "haber": 0.0})
                lineas_s.append({"cuenta_id": c_inv["id"], "debe": 0.0, "haber": costo_d})
            if gastos_d > 0:
                lineas_s.append({"cuenta_id": c_gasto["id"], "debe": gastos_d, "haber": 0.0})
                lineas_s.append({"cuenta_id": c_caja["id"], "debe": 0.0, "haber": gastos_d})

            if len(lineas_s) >= 2:
                if preview:
                    plan.append({
                        "fecha": f_dia, "venta": venta_d, "costo": costo_d, "gastos": gastos_d,
                        "debe": money(sum(x["debe"] for x in lineas_s)),
                        "haber": money(sum(x["haber"] for x in lineas_s)),
                        "moneda_funcional": funcional_sync,
                        "lineas": lineas_s,
                    })
                    continue
                res, err = _crear_asiento_interno(
                    h, u, fecha=f_dia,
                    descripcion=f"Sincronización automática POS y Cuadre ({f_dia})",
                    lineas=lineas_s, referencia=f"POS-{f_dia}",
                    origen="SYNC_POS", origen_ref=ref_key,
                    moneda=moneda_sync, tasa_cambio=tasa_sync,
                )
                if res and not err:
                    creados += 1
                elif err:
                    errores.append({"fecha": f_dia, "motivo": err[1]})

        return h.send_json(200, {
            "ok": True,
            "preview": preview,
            "plan": plan,
            "asientos_creados": creados,
            "dias_ya_sincronizados": omitidos,
            "dias_cerrados_omitidos": cerrados,
            "dias_sin_tasa_omitidos": sin_tasa,
            "dias_con_error": len(errores),
            "errores": errores,
        })

    @route("GET", "/api/fin/conciliacion-pos", roles=roles_read)
    def conciliacion_pos(h, u, ident):
        """Concilia ventas POS, asientos SYNC_POS y cuentas de tesorería (caja/banco) por día."""
        desde = str(_qp(h).get("desde") or f"{date.today().year}-01-01").strip()[:10]
        hasta = str(_qp(h).get("hasta") or date.today().isoformat()).strip()[:10]
        if not RE_ISO_DATE.match(desde) or not RE_ISO_DATE.match(hasta) or desde > hasta:
            return h.err(400, "Rango de fechas inválido (AAAA-MM-DD)")
        fila = q("SELECT data FROM app_state WHERE id=1", one=True)
        try:
            st = json.loads(fila["data"] or "{}") if fila else {}
        except Exception:
            st = {}
        movs = [
            m for m in (st.get("movements") or [])
            if isinstance(m, dict) and not m.get("deletedAt") and m.get("type") == "VENTA"
            and desde <= str(m.get("date") or "") <= hasta
        ]
        cuadres = {
            str(c.get("date")): c for c in (st.get("cuadres") or [])
            if isinstance(c, dict) and desde <= str(c.get("date") or "") <= hasta
        }
        pos_venta: dict[str, float] = {}
        for m in movs:
            dia = str(m.get("date"))
            importe = float(m.get("importeUsd") or (float(m.get("quantity") or 0) * float(m.get("unitPriceUsd") or 0)))
            pos_venta[dia] = money(pos_venta.get(dia, 0.0) + importe)
        for dia, c in cuadres.items():
            if dia not in pos_venta and float(c.get("venta") or 0) > 0:
                pos_venta[dia] = money(float(c.get("venta") or 0))

        libro = {
            r["fecha"]: dict(r)
            for r in q(
                "SELECT a.fecha,"
                " COALESCE(SUM(CASE WHEN c.naturaleza='INGRESO' THEN l.haber-l.debe ELSE 0 END),0) venta,"
                " COALESCE(SUM(CASE WHEN c.codigo='110101' THEN l.debe-l.haber ELSE 0 END),0) caja,"
                " COALESCE(SUM(CASE WHEN c.codigo='110102' THEN l.debe-l.haber ELSE 0 END),0) banco"
                " FROM fin_asientos a JOIN fin_lineas l ON l.asiento_id=a.id"
                " JOIN fin_cuentas c ON c.id=l.cuenta_id"
                " WHERE a.fecha BETWEEN ? AND ? AND a.origen='SYNC_POS'"
                " GROUP BY a.fecha",
                (desde, hasta),
            )
        }
        dias = sorted(set(pos_venta) | set(libro))
        filas: list[dict[str, Any]] = []
        for dia in dias:
            cd = cuadres.get(dia, {})
            cup = (float(cd.get("mnTarjetaCup") or 0) + float(cd.get("transfermovilCup") or 0)
                   + float(cd.get("enzonaCup") or 0))
            tasa_cup = float(cd.get("cupUsd") or 0)
            pos_banco = money(float(cd.get("zelle") or 0) + float(cd.get("mlc") or 0))
            sin_tasa = cup > 0 and tasa_cup <= 0
            if cup > 0 and tasa_cup > 0:
                pos_banco = money(pos_banco + cup / tasa_cup)
            venta_pos = money(pos_venta.get(dia, 0.0))
            libro_d = libro.get(dia)
            libro_venta = money(libro_d["venta"]) if libro_d else 0.0
            libro_caja = money(libro_d["caja"]) if libro_d else 0.0
            libro_banco = money(libro_d["banco"]) if libro_d else 0.0
            pos_caja = money(max(0.0, venta_pos - pos_banco)) if not sin_tasa else None
            dif_venta = money(venta_pos - libro_venta)
            if sin_tasa:
                estado = "sin_tasa"
            elif not libro_d and venta_pos > 0:
                estado = "sin_asiento"
            elif not venta_pos and libro_d:
                estado = "sin_pos"
            elif abs(dif_venta) >= 0.01:
                estado = "diferencia"
            else:
                estado = "cuadra"
            filas.append({
                "fecha": dia,
                "pos_venta": venta_pos,
                "libro_venta": libro_venta,
                "diferencia_venta": dif_venta,
                "pos_banco": None if sin_tasa else pos_banco,
                "libro_banco": libro_banco,
                "pos_caja": pos_caja,
                "libro_caja": libro_caja,
                "asiento": bool(libro_d),
                "estado": estado,
            })
        totales = {
            "pos_venta": money(sum(x["pos_venta"] for x in filas)),
            "libro_venta": money(sum(x["libro_venta"] for x in filas)),
            "diferencia_venta": money(sum(x["diferencia_venta"] for x in filas)),
            "libro_banco": money(sum(x["libro_banco"] for x in filas)),
            "libro_caja": money(sum(x["libro_caja"] for x in filas)),
        }
        return h.send_json(200, {
            "desde": desde,
            "hasta": hasta,
            "dias": filas,
            "totales": totales,
            "cuadra": not any(x["estado"] != "cuadra" for x in filas),
            "pendientes": sum(1 for x in filas if x["estado"] != "cuadra"),
        })

    # ---------------- Gastos Recurrentes, Presupuestos y Análisis ----------------
    @route("GET", "/api/fin/recurrentes", roles=roles_read)
    def recurrentes_get(h, u, ident):
        rows = q("SELECT r.*, c.codigo cuenta_codigo, ce.nombre centro_nombre FROM fin_recurrentes r "
                 "LEFT JOIN fin_cuentas c ON c.id=r.cuenta_id LEFT JOIN fin_centros ce ON ce.id=r.centro_id "
                 "ORDER BY r.activo DESC,r.proximo,r.nombre")
        return h.send_json(200, {"gastos": [dict(r) for r in rows]})

    @route("POST", "/api/fin/recurrentes", roles=roles_mut)
    def recurrentes_post(h, u, ident):
        b = h.body()
        nombre = str(b.get("nombre", "")).strip()[:120]
        frecuencia = str(b.get("frecuencia", "")).upper()
        monto = b.get("monto")
        inicio, proximo = str(b.get("inicio", "")), str(b.get("proximo", ""))
        if not nombre or frecuencia not in FRECUENCIAS:
            return h.err(400, "Nombre y frecuencia válidos son obligatorios")
        try:
            if isinstance(monto, bool):
                raise ValueError()
            monto = float(monto)
            date.fromisoformat(inicio)
            date.fromisoformat(proximo)
            fin = str(b.get("fin", "") or "")
            if fin:
                date.fromisoformat(fin)
            cuenta = int(b.get("cuenta_id") or 0) or None
            centro = int(b.get("centro_id") or 0) or None
        except (TypeError, ValueError):
            return h.err(400, "Monto, fechas o cuenta/centro inválidos")
        if not math.isfinite(monto) or monto <= 0 or (fin and fin < inicio):
            return h.err(400, "El monto debe ser positivo y el fin no puede preceder al inicio")
        if cuenta and not q("SELECT 1 FROM fin_cuentas WHERE id=? AND activa=1 AND naturaleza IN ('GASTO','COSTO')", (cuenta,), one=True):
            return h.err(400, "La cuenta debe ser una cuenta de gasto activa")
        if centro and not q("SELECT 1 FROM fin_centros WHERE id=? AND activa=1", (centro,), one=True):
            return h.err(400, "Centro de costo inválido")
        rid = q(
            "INSERT INTO fin_recurrentes(nombre,categoria,monto,moneda,frecuencia,cuenta_id,centro_id,almacen,comprobante,inicio,fin,proximo,created_at) "
            "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (nombre, str(b.get("categoria", ""))[:80], money(monto),
             str(b.get("moneda", "USD")).upper()[:8], frecuencia, cuenta, centro, str(b.get("almacen", ""))[:100],
             str(b.get("comprobante", ""))[:500], inicio, fin, proximo, now()),
        )
        audit(u["username"], "fin_recurrente_crear", f"{nombre} {monto:.2f} {frecuencia}", _ip_of(h))
        return h.send_json(201, {"ok": True, "id": rid})

    @route("PUT", "/api/fin/recurrentes/:id", roles=roles_mut)
    def recurrentes_put(h, u, ident):
        if not str(ident).isdigit():
            return h.err(400, "Identificador inválido")
        b = h.body()
        if "activo" in b and len(b) == 1:
            q("UPDATE fin_recurrentes SET activo=? WHERE id=?", (int(bool(b["activo"])), int(ident)))
        else:
            campos = {
                "nombre": str(b.get("nombre", "")).strip()[:120],
                "categoria": str(b.get("categoria", ""))[:80],
                "monto": b.get("monto"),
                "moneda": str(b.get("moneda", "USD")).upper()[:8],
                "frecuencia": str(b.get("frecuencia", "")).upper(),
                "almacen": str(b.get("almacen", ""))[:100],
                "comprobante": str(b.get("comprobante", ""))[:500],
                "inicio": str(b.get("inicio", "")),
                "fin": str(b.get("fin", "") or ""),
                "proximo": str(b.get("proximo", "")),
                "cuenta_id": int(b.get("cuenta_id") or 0) or None,
                "centro_id": int(b.get("centro_id") or 0) or None,
            }
            try:
                campos["monto"] = money(float(campos["monto"]))
                date.fromisoformat(campos["inicio"])
                date.fromisoformat(campos["proximo"])
                if campos["fin"]:
                    date.fromisoformat(campos["fin"])
            except (TypeError, ValueError):
                return h.err(400, "Datos o fechas inválidos")
            if (not campos["nombre"] or not math.isfinite(campos["monto"]) or campos["monto"] <= 0
                    or campos["frecuencia"] not in FRECUENCIAS
                    or (campos["fin"] and campos["fin"] < campos["inicio"])):
                return h.err(400, "Datos del gasto recurrente inválidos")
            if campos["cuenta_id"] and not q("SELECT 1 FROM fin_cuentas WHERE id=? AND activa=1 AND naturaleza IN ('GASTO','COSTO')", (campos["cuenta_id"],), one=True):
                return h.err(400, "La cuenta debe ser una cuenta de gasto activa")
            if campos["centro_id"] and not q("SELECT 1 FROM fin_centros WHERE id=? AND activa=1", (campos["centro_id"],), one=True):
                return h.err(400, "Centro de costo inválido")
            q("UPDATE fin_recurrentes SET nombre=:nombre,categoria=:categoria,monto=:monto,moneda=:moneda,frecuencia=:frecuencia,"
              "almacen=:almacen,comprobante=:comprobante,inicio=:inicio,fin=:fin,proximo=:proximo,cuenta_id=:cuenta_id,centro_id=:centro_id WHERE id=:id",
              {**campos, "id": int(ident)})
        audit(u["username"], "fin_recurrente_actualizar", f"#{ident}", _ip_of(h))
        return h.send_json(200, {"ok": True})

    @route("DELETE", "/api/fin/recurrentes/:id", roles=roles_mut)
    def recurrentes_del(h, u, ident):
        if not str(ident).isdigit():
            return h.err(400, "Identificador inválido")
        q("DELETE FROM fin_recurrentes WHERE id=?", (int(ident),))
        audit(u["username"], "fin_recurrente_borrar", f"#{ident}", _ip_of(h))
        return h.send_json(200, {"ok": True})

    @route("GET", "/api/fin/presupuestos", roles=roles_read)
    def presupuestos_get(h, u, ident):
        rows = q("SELECT p.*, c.codigo cuenta_codigo,c.nombre cuenta_nombre,ce.nombre centro_nombre FROM fin_presupuestos p "
                 "JOIN fin_cuentas c ON c.id=p.cuenta_id LEFT JOIN fin_centros ce ON ce.id=p.centro_id "
                 "ORDER BY p.periodo DESC,c.codigo")
        out = []
        for row in rows:
            r = dict(row)
            try:
                if r["tipo_periodo"] == "MES":
                    start = date.fromisoformat(r["periodo"] + "-01")
                    end = (start.replace(day=28) + timedelta(days=4)).replace(day=1) - timedelta(days=1)
                else:
                    y, w = map(int, r["periodo"].split("-W"))
                    start = date.fromisocalendar(y, w, 1)
                    end = start + timedelta(days=6)
                cond, args = _filtro_fecha(start.isoformat(), end.isoformat())
                extra = " AND l.cuenta_id=?"
                args.append(r["cuenta_id"])
                if r["centro_id"]:
                    extra += " AND l.centro_id=?"
                    args.append(r["centro_id"])
                actual = money(q(
                    "SELECT COALESCE(SUM(l.debe-l.haber),0) v FROM fin_lineas l JOIN fin_asientos a ON a.id=l.asiento_id "
                    "JOIN fin_cuentas c ON c.id=l.cuenta_id WHERE c.naturaleza IN ('GASTO','COSTO')" + cond + extra,
                    args, one=True,
                )["v"])
                r.update({
                    "actual": actual,
                    "desviacion": money(actual - r["monto"]),
                    "porcentaje": round((actual - r["monto"]) * 100 / r["monto"], 2) if r["monto"] else None,
                })
            except (ValueError, TypeError):
                r.update({"actual": 0.0, "desviacion": -r["monto"], "porcentaje": None})
            out.append(r)
        return h.send_json(200, {"presupuestos": out})

    @route("POST", "/api/fin/presupuestos", roles=roles_mut)
    def presupuestos_post(h, u, ident):
        b = h.body()
        tipo = str(b.get("tipo_periodo", "")).upper()
        periodo = str(b.get("periodo", ""))
        funcional = str(_cargar_perfil(q).get("moneda_funcional") or "USD").strip().upper()[:8]
        moneda = str(b.get("moneda") or funcional).strip().upper()[:8] or funcional
        try:
            if isinstance(b.get("monto"), bool):
                raise ValueError()
            cuenta = int(b.get("cuenta_id"))
            centro = int(b.get("centro_id") or 0) or None
            monto = float(b.get("monto"))
            if tipo == "MES":
                datetime.strptime(periodo, "%Y-%m")
            elif tipo == "SEMANA":
                year, week = map(int, periodo.split("-W"))
                date.fromisocalendar(year, week, 1)
            else:
                raise ValueError()
        except (TypeError, ValueError):
            return h.err(400, "Período, cuenta o monto inválidos")
        if not math.isfinite(monto) or monto <= 0:
            return h.err(400, "El presupuesto debe ser positivo")
        if not q("SELECT 1 FROM fin_cuentas WHERE id=? AND naturaleza IN ('GASTO','COSTO') AND activa=1", (cuenta,), one=True):
            return h.err(400, "Elige una cuenta de gasto activa")
        if centro and not q("SELECT 1 FROM fin_centros WHERE id=? AND activa=1", (centro,), one=True):
            return h.err(400, "Centro de costo inválido")
        monto = money(monto)
        existing = q(
            "SELECT id FROM fin_presupuestos WHERE tipo_periodo=? AND periodo=? AND cuenta_id=? AND COALESCE(centro_id,0)=COALESCE(?,0)",
            (tipo, periodo, cuenta, centro), one=True,
        )
        if existing:
            q("UPDATE fin_presupuestos SET monto=?,moneda=? WHERE id=?", (monto, moneda, existing["id"]))
        else:
            # Corregido: persiste `moneda` enviada por el usuario en vez de forzar "USD"
            q("INSERT INTO fin_presupuestos(tipo_periodo,periodo,cuenta_id,centro_id,monto,moneda) VALUES(?,?,?,?,?,?)",
              (tipo, periodo, cuenta, centro, monto, moneda))
        audit(u["username"], "fin_presupuesto_guardar", f"{tipo} {periodo} cuenta={cuenta} monto={monto:.2f} {moneda}", _ip_of(h))
        return h.send_json(200, {"ok": True})

    @route("DELETE", "/api/fin/presupuestos/:id", roles=roles_mut)
    def presupuestos_del(h, u, ident):
        if not str(ident).isdigit():
            return h.err(400, "Identificador inválido")
        q("DELETE FROM fin_presupuestos WHERE id=?", (int(ident),))
        audit(u["username"], "fin_presupuesto_borrar", f"#{ident}", _ip_of(h))
        return h.send_json(200, {"ok": True})

    @route("GET", "/api/fin/comparativa", roles=roles_read)
    def comparativa(h, u, ident):
        p = _qp(h)
        desde, hasta = p.get("desde"), p.get("hasta")
        try:
            d1, d2 = date.fromisoformat(desde), date.fromisoformat(hasta)
            if d2 < d1 or (d2 - d1).days > 366:
                raise ValueError()
        except (TypeError, ValueError):
            return h.err(400, "Indica un período válido de hasta 367 días")
        mode = p.get("modo", "rango")
        if mode == "semana":
            prev1, prev2 = d1 - timedelta(days=7), d2 - timedelta(days=7)
        elif mode == "mes":
            prev_month_end = d1 - timedelta(days=1)
            prev1 = prev_month_end.replace(day=1)
            prev2 = prev1.replace(day=min(d2.day, prev_month_end.day))
        else:
            length = (d2 - d1).days + 1
            prev2 = d1 - timedelta(days=1)
            prev1 = prev2 - timedelta(days=length - 1)
        center = p.get("centro")

        def totals(a, b):
            ts, _ = total_por_naturaleza(q, a.isoformat(), b.isoformat(), None, center)
            v = {"ingresos": ts.get("INGRESO", 0.0), "costos": ts.get("COSTO", 0.0), "gastos": ts.get("GASTO", 0.0)}
            v["utilidad"] = money(v["ingresos"] - v["costos"] - v["gastos"])
            return v

        cur, prev = totals(d1, d2), totals(prev1, prev2)
        return h.send_json(200, {
            "actual": {"desde": d1.isoformat(), "hasta": d2.isoformat(), **cur},
            "anterior": {"desde": prev1.isoformat(), "hasta": prev2.isoformat(), **prev},
            "variacion": {k: money(cur[k] - prev[k]) for k in cur},
            "porcentaje": {k: round((cur[k] - prev[k]) * 100 / abs(prev[k]), 2) if prev[k] else None for k in cur},
        })

    @route("GET", "/api/fin/pronostico-caja", roles=roles_read)
    def pronostico_caja(h, u, ident):
        p = _qp(h)
        try:
            semanas = int(p.get("semanas", 4))
        except ValueError:
            semanas = 4
        semanas = max(4, min(13, semanas))
        hoy = date.today()
        efectivo = q(
            "SELECT COALESCE(SUM(CASE WHEN c.saldo_normal='DEUDOR' THEN l.debe-l.haber ELSE l.haber-l.debe END),0) saldo "
            "FROM fin_lineas l JOIN fin_cuentas c ON c.id=l.cuenta_id "
            "WHERE c.codigo IN('110101','110102','110103','110201')",
            one=True,
        )["saldo"]
        state = q("SELECT data FROM app_state WHERE id=1", one=True)
        credits = []
        try:
            data = json.loads(state["data"] or "{}") if state else {}
            credits = data.get("credits", [])
        except (ValueError, TypeError):
            pass
        receivables = []
        for c in credits:
            pending = max(0.0, float(c.get("totalUsd", 0) or 0) - float(c.get("paidUsd", 0) or 0))
            if pending <= 0 or c.get("deletedAt"):
                continue
            due = c.get("dueDate") or c.get("date") or hoy.isoformat()
            try:
                due_date = date.fromisoformat(due)
            except (TypeError, ValueError):
                due_date = hoy
            receivables.append((max(due_date, hoy), money(pending)))
        recurrentes = [dict(r) for r in q("SELECT * FROM fin_recurrentes WHERE activo=1")]
        rows, balance = [], money(efectivo or 0)

        def avanzar(due_d, frecuencia, dia_base):
            if frecuencia == "SEMANAL":
                return due_d + timedelta(days=7)
            if frecuencia == "QUINCENAL":
                return due_d + timedelta(days=15)
            months = 1 if frecuencia == "MENSUAL" else 3 if frecuencia == "TRIMESTRAL" else 12
            month_index = due_d.year * 12 + due_d.month - 1 + months
            year, month = divmod(month_index, 12)
            month += 1
            last_day = calendar.monthrange(year, month)[1]
            return date(year, month, min(dia_base, last_day))

        for week in range(semanas):
            start = hoy + timedelta(days=week * 7)
            end = start + timedelta(days=6)
            cobros = money(sum(amount for due_d, amount in receivables if start <= due_d <= end))
            gastos = 0.0
            gastos_por_moneda: dict[str, float] = {}
            detalles = []
            for r in recurrentes:
                try:
                    due_d = date.fromisoformat(r["proximo"])
                except (TypeError, ValueError):
                    continue
                moneda = str(r.get("moneda") or "USD").upper()
                dia_base = due_d.day
                while due_d < start:
                    due_d = avanzar(due_d, r["frecuencia"], dia_base)
                while due_d <= end and (not r["fin"] or due_d.isoformat() <= r["fin"]):
                    importe = money(r["monto"])
                    gastos_por_moneda[moneda] = money(gastos_por_moneda.get(moneda, 0.0) + importe)
                    if moneda == "USD":
                        gastos = money(gastos + importe)
                        detalles.append(r["nombre"])
                    due_d = avanzar(due_d, r["frecuencia"], dia_base)
            balance = money(balance + cobros - gastos)
            rows.append({
                "desde": start.isoformat(), "hasta": end.isoformat(),
                "saldo_inicial": money(balance - cobros + gastos),
                "cobros_fiados": cobros, "gastos_recurrentes": gastos,
                "gastos_por_moneda": gastos_por_moneda,
                "saldo_proyectado": balance, "gastos": detalles,
            })
        return h.send_json(200, {
            "semanas": semanas, "saldo_inicial": money(efectivo or 0), "moneda": "USD",
            "estimacion": "Incluye saldo contable de caja/banco en USD, fiados pendientes por fecha de vencimiento y gastos recurrentes USD activos; gastos en otras monedas se informan aparte. No predice ventas futuras.",
            "periodos": rows,
        })

    @route("GET", "/api/fin/cuentas-cobrar-antiguedad", roles=roles_read)
    def antiguedad_cobrar(h, u, ident):
        state = q("SELECT data FROM app_state WHERE id=1", one=True)
        try:
            data = json.loads(state["data"] or "{}") if state else {}
            credits = data.get("credits", [])
            customers = data.get("customers", [])
        except (ValueError, TypeError):
            credits, customers = [], []
        names = {c.get("id"): c.get("name", "Cliente") for c in customers if isinstance(c, dict)}
        today = date.today()
        buckets = {"vigente": 0.0, "1_30": 0.0, "31_60": 0.0, "61_mas": 0.0}
        rows = []
        for c in credits:
            if not isinstance(c, dict):
                continue
            pending = money(max(0.0, float(c.get("totalUsd", 0) or 0) - float(c.get("paidUsd", 0) or 0)))
            if pending <= 0 or c.get("deletedAt"):
                continue
            due = c.get("dueDate") or ""
            try:
                days = (today - date.fromisoformat(due)).days if due else -1
            except (TypeError, ValueError):
                days = -1
            key = "vigente" if days <= 0 else "1_30" if days <= 30 else "31_60" if days <= 60 else "61_mas"
            buckets[key] = money(buckets[key] + pending)
            rows.append({
                "cliente": names.get(c.get("customerId"), c.get("customerName", "Cliente")),
                "concepto": str(c.get("concept", ""))[:160],
                "vence": due, "dias_vencido": max(0, days), "pendiente": pending,
                "estado": "VENCIDO" if days > 0 else "VIGENTE",
            })
        rows.sort(key=lambda r: (-r["dias_vencido"], r["vence"]))
        return h.send_json(200, {"total": money(sum(buckets.values())), "tramos": buckets, "cuentas": rows})

    # ---------------- Estados Financieros e Informes ----------------
    def _params(h):
        p = _qp(h)
        return (p.get("desde"), p.get("hasta"), p.get("cuenta"), p.get("centro"))

    @route("GET", "/api/fin/balance-comprobacion", roles=roles_read)
    def balance_comprobacion(h, u, ident):
        desde, hasta, cuenta, centro = _params(h)
        movs = movimientos(q, desde, hasta, cuenta, centro)
        cond_ini, args_ini = " AND a.fecha<?", [desde or "0000-00-00"]
        if cuenta:
            cond_ini += " AND l.cuenta_id=?"
            args_ini.append(cuenta)
        if centro:
            cond_ini += " AND l.centro_id=?"
            args_ini.append(centro)
        inicial = q(
            "SELECT l.cuenta_id, c.saldo_normal, COALESCE(SUM(l.debe),0) debe, COALESCE(SUM(l.haber),0) haber "
            "FROM fin_lineas l JOIN fin_asientos a ON a.id=l.asiento_id "
            "JOIN fin_cuentas c ON c.id=l.cuenta_id WHERE 1=1" + cond_ini + " GROUP BY l.cuenta_id",
            args_ini,
        )
        ini = {r["cuenta_id"]: saldo(dict(r), r["debe"], r["haber"]) for r in inicial}
        filas = []
        vistos = set()
        for m in movs:
            s_ini = ini.get(m["cuenta_id"], 0.0)
            s_fin = money(s_ini + m["saldo"])
            filas.append({**m, "saldo_inicial": s_ini, "saldo_final": s_fin})
            vistos.add(m["cuenta_id"])
        for c in q("SELECT * FROM fin_cuentas WHERE activa=1 ORDER BY codigo"):
            if c["id"] not in vistos:
                s_ini = ini.get(c["id"], 0.0)
                filas.append({
                    "cuenta_id": c["id"], "codigo": c["codigo"], "nombre": c["nombre"],
                    "naturaleza": c["naturaleza"], "saldo_normal": c["saldo_normal"],
                    "debe": 0.0, "haber": 0.0, "saldo_inicial": s_ini, "saldo_final": s_ini,
                })
        filas.sort(key=lambda f: f["codigo"])
        def columnas(clave: str) -> tuple[float, float]:
            deudor = acreedor = 0.0
            for f in filas:
                raw = f[clave] if f["saldo_normal"] == "DEUDOR" else -f[clave]
                if raw > 0:
                    deudor += raw
                else:
                    acreedor += -raw
            return money(deudor), money(acreedor)
        ini_deudor, ini_acreedor = columnas("saldo_inicial")
        fin_deudor, fin_acreedor = columnas("saldo_final")
        totales = {
            "saldo_inicial_deudor": ini_deudor,
            "saldo_inicial_acreedor": ini_acreedor,
            "debe": money(sum(f["debe"] for f in filas)),
            "haber": money(sum(f["haber"] for f in filas)),
            "saldo_final_deudor": fin_deudor,
            "saldo_final_acreedor": fin_acreedor,
        }
        return h.send_json(200, {
            "filas": filas,
            "cuadre": cuadre_ok(movs),
            "totales": totales,
            # La columna deudora y la acreedora deben coincidir al cierre y a la apertura.
            "saldos_cuadran": (
                abs(ini_deudor - ini_acreedor) < 0.01
                and abs(fin_deudor - fin_acreedor) < 0.01
            ),
        })

    @route("GET", "/api/fin/estado-resultados", roles=roles_read)
    def estado_resultados(h, u, ident):
        desde, hasta, cuenta, centro = _params(h)
        return h.send_json(200, _calcular_resultados(q, desde, hasta, cuenta, centro, _cargar_perfil(q)))

    @route("GET", "/api/fin/balance-general", roles=roles_read)
    def balance_general(h, u, ident):
        desde, hasta, cuenta, centro = _params(h)
        return h.send_json(200, _calcular_balance_acumulado(q, desde, hasta, cuenta, centro, _cargar_perfil(q)))

    @route("GET", "/api/fin/flujo-efectivo", roles=roles_read)
    def flujo_efectivo_get(h, u, ident):
        desde, hasta, cuenta, centro = _params(h)
        return h.send_json(200, _calcular_flujo_efectivo(q, desde, hasta, cuenta, centro))

    @route("GET", "/api/fin/impuestos", roles=roles_read)
    def impuestos_get(h, u, ident):
        desde, hasta, cuenta, centro = _params(h)
        perfil = _cargar_perfil(q)
        er = _calcular_resultados(q, desde, hasta, cuenta, centro, perfil)
        salarios = next((e["monto"] for e in er["elementos_gasto_ncif"] if e["clave"] == "SALARIOS"), 0.0)
        liq = calcular_liquidacion_tributaria(
            perfil=perfil,
            ingresos_operativos=er["ingresos"],
            gastos_salarios=salarios,
            utilidad_antes_impuestos=er["utilidad"],
            compras_gravables=er["costos"],
        )
        return h.send_json(200, {"desde": desde or "", "hasta": hasta or "", "liquidacion": liq})

    @route("GET", "/api/fin/estados-completos", roles=roles_read)
    def estados_completos_get(h, u, ident):
        """Dossier ejecutivo integral NCIF Cuba + NIIF Internacional con Sello Criptográfico ECDSA P-256."""
        desde, hasta, cuenta, centro = _params(h)
        d_ini = desde or f"{date.today().year}-01-01"
        d_fin = hasta or date.today().isoformat()
        perfil = _cargar_perfil(q)
        bg = _calcular_balance_acumulado(q, d_ini, d_fin, cuenta, centro, perfil)
        er = _calcular_resultados(q, d_ini, d_fin, cuenta, centro, perfil)
        fe = _calcular_flujo_efectivo(q, d_ini, d_fin)
        salarios = next((e["monto"] for e in er["elementos_gasto_ncif"] if e["clave"] == "SALARIOS"), 0.0)
        imp = calcular_liquidacion_tributaria(
            perfil=perfil,
            ingresos_operativos=er["ingresos"],
            gastos_salarios=salarios,
            utilidad_antes_impuestos=er["utilidad"],
            compras_gravables=er["costos"],
        )

        aportes = money(sum(x["saldo_presentacion"] for x in bg["patrimonio_cuentas"] if str(x["codigo"]).startswith("3101")))
        reservas = money(sum(x["saldo_presentacion"] for x in bg["patrimonio_cuentas"] if str(x["codigo"]).startswith("3102")))
        extracciones = money(sum(abs(x["saldo_presentacion"]) for x in bg["patrimonio_cuentas"] if str(x["codigo"]).startswith("3104")))
        patrimonio_cambios = {
            "capital_aportado": aportes,
            "reservas_acumuladas": reservas,
            "resultados_acumulados_previos": bg["utilidades_retenidas_previas"],
            "utilidad_ejercicio": bg["utilidad_ejercicio"],
            "extracciones_dividendos": -extracciones,
            "patrimonio_final": bg["total_patrimonio"],
        }

        sankey = {
            "ingresos": max(0.0, er["ingresos"]),
            "flujos": [
                {"destino": "Costo de Ventas", "monto": max(0.0, er["costos"]), "tono": "amber"},
                {"destino": "Gastos Operativos", "monto": max(0.0, er["gastos_operativos_caja"]), "tono": "violet"},
                {"destino": "Deprec. y Financieros", "monto": max(0.0, er["depreciacion_amortizacion"] + er["gastos_financieros"]), "tono": "cyan"},
                *([{"destino": "Tributos Estimados", "monto": max(0.0, imp["impuesto_utilidades_estimado"]), "tono": "rose"}] if imp["impuesto_utilidades_estimado"] is not None else []),
                *([{"destino": "Utilidad Neta Libre", "monto": max(0.0, er["utilidad_despues_impuestos"]), "tono": "emerald"}] if er["utilidad_despues_impuestos"] is not None else []),
            ],
        }

        resumen_canonico = json.dumps({
            "desde": d_ini, "hasta": d_fin,
            "activos": bg["total_activos"], "pasivos": bg["total_pasivos"], "patrimonio": bg["total_patrimonio"],
            "ingresos": er["ingresos"], "ebitda": er["ebitda"], "utilidad": er["utilidad"],
            "efectivo": fe["efectivo_final"],
        }, sort_keys=True, separators=(",", ":")).encode("utf-8")
        sha_hex = hashlib.sha256(resumen_canonico).hexdigest()
        emitido_iso = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
        firma_token = ecdsa_sign_token(
            {"desde": d_ini, "hasta": d_fin, "sha256": sha_hex, "emitidoIso": emitido_iso, "iat": now()},
            ecc_priv,
            domain="NOVAGEST-FIN-DOSSIER-V1",
        ) if ecc_priv else ""

        return h.send_json(200, {
            "desde": d_ini,
            "hasta": d_fin,
            "perfil": perfil,
            "balance": bg,
            "resultados": er,
            "flujo_efectivo": fe,
            "patrimonio_cambios": patrimonio_cambios,
            "impuestos": imp,
            "sankey": sankey,
            "sello_ecc": {
                "algoritmo": "ECDSA-P256-SHA256",
                "curva": "secp256r1",
                "sha256": sha_hex,
                "emitidoIso": emitido_iso,
                "token": firma_token,
                "publicKeyJwk": ecc_jwk,
            },
        })

    @route("GET", "/api/fin/dossier/verificar", need=False)
    def dossier_verificar(h, u, ident):
        """Verificación pública del sello ECDSA del dossier financiero emitido."""
        p = _qp(h)
        token = str(p.get("t") or p.get("token") or "").strip()
        if not token:
            return h.send_json(200, {"verificado": False, "motivo": "Falta el sello ECDSA del dossier", "publicKeyJwk": ecc_jwk})
        datos = ecdsa_verify_token(token, ecc_pub, domain="NOVAGEST-FIN-DOSSIER-V1")
        if not datos:
            return h.send_json(200, {"verificado": False, "motivo": "Firma ECDSA P-256 inválida o dossier manipulado", "publicKeyJwk": ecc_jwk})
        esperado = str(p.get("sha256") or "").strip().lower()
        if esperado and str(datos.get("sha256") or "").lower() != esperado:
            return h.send_json(200, {
                "verificado": False,
                "motivo": "El hash declarado no coincide con el sello firmado",
                "sha256_firmado": datos.get("sha256"),
                "publicKeyJwk": ecc_jwk,
            })
        return h.send_json(200, {
            "verificado": True,
            "algoritmo": "ECDSA-P256-SHA256",
            "curva": "secp256r1",
            "datos": datos,
            "publicKeyJwk": ecc_jwk,
        })

    @route("GET", "/api/fin/fondo-inversion", roles=roles_read)
    def fondo_inversion(h, u, ident):
        desde, hasta, cuenta, centro = _params(h)
        perfil = _cargar_perfil(q)
        t, movs = total_por_naturaleza(q, desde, hasta, cuenta, centro)
        ingresos = money(t.get("INGRESO", 0.0))
        egresos = money(t.get("GASTO", 0.0) + t.get("COSTO", 0.0))
        f_cond, f_args = _filtro_fecha(desde, hasta)
        inv_activos = q(
            "SELECT COALESCE(SUM(l.debe-l.haber),0) v FROM fin_lineas l JOIN fin_asientos a ON a.id=l.asiento_id"
            " JOIN fin_cuentas c ON c.id=l.cuenta_id WHERE c.naturaleza='ACTIVO' AND c.corriente=0" + f_cond,
            f_args,
        )
        inversion = money(inv_activos[0]["v"] if inv_activos else 0.0)
        variacion = money(ingresos - egresos - inversion)
        es_estatal = perfil.get("tipo_entidad") == "EMPRESA_ESTATAL"
        return h.send_json(200, {
            "titulo_normativo": "Estado del Fondo de Inversión Estatal (NCIF)" if es_estatal else "Estado de Reservas, Capital e Inversión",
            "ingresos": ingresos, "egresos": egresos,
            "inversion_activos": inversion, "variacion_fondo": variacion,
            "detalle": movs,
        })

    @route("GET", "/api/fin/punto-equilibrio", roles=roles_read)
    def punto_equilibrio(h, u, ident):
        p = _qp(h)
        desde, hasta, _, _ = _params(h)
        f_cond, f_args = _filtro_fecha(desde, hasta)
        cf = money(q(
            "SELECT COALESCE(SUM(l.debe-l.haber),0) v FROM fin_lineas l JOIN fin_asientos a ON a.id=l.asiento_id"
            " JOIN fin_cuentas c ON c.id=l.cuenta_id WHERE c.tipo_costo='FIJO'" + f_cond, f_args,
        )[0]["v"])
        cv = money(q(
            "SELECT COALESCE(SUM(l.debe-l.haber),0) v FROM fin_lineas l JOIN fin_asientos a ON a.id=l.asiento_id"
            " JOIN fin_cuentas c ON c.id=l.cuenta_id WHERE c.tipo_costo='VARIABLE'" + f_cond, f_args,
        )[0]["v"])
        ing = money(q(
            "SELECT COALESCE(SUM(l.haber-l.debe),0) v FROM fin_lineas l JOIN fin_asientos a ON a.id=l.asiento_id"
            " JOIN fin_cuentas c ON c.id=l.cuenta_id WHERE c.naturaleza='INGRESO'" + f_cond, f_args,
        )[0]["v"])
        try:
            precio = float(p["precio"]) if p.get("precio") not in (None, "") else None
            cvu = float(p.get("cvu") or 0)
        except (TypeError, ValueError):
            precio, cvu = None, 0.0
        if precio is not None and (not math.isfinite(precio) or precio <= 0):
            precio = None
        margen_unit = (precio - cvu) if precio is not None else None
        peb_unidades = round(cf / margen_unit, 2) if (margen_unit and margen_unit > 0) else None
        margen_contrib = (ing - cv) / ing if ing > 0 else None
        peb_moneda = money(cf / margen_contrib) if (margen_contrib and margen_contrib > 0) else None
        return h.send_json(200, {
            "costos_fijos": cf, "costos_variables": cv, "ingresos": ing,
            "precio_unitario": precio, "costo_variable_unitario": cvu,
            "peb_unidades": peb_unidades, "peb_moneda": peb_moneda,
            "margen_contribucion": margen_contrib,
        })

    @route("GET", "/api/fin/cuentas-t", roles=roles_read)
    def cuentas_t(h, u, ident):
        desde, hasta, cuenta, centro = _params(h)
        movs = {m["cuenta_id"]: m for m in movimientos(q, desde, hasta, cuenta, centro)}
        out = []
        for c in q("SELECT * FROM fin_cuentas WHERE activa=1 ORDER BY codigo"):
            m = movs.get(c["id"], {"debe": 0.0, "haber": 0.0})
            out.append({
                "cuenta_id": c["id"], "codigo": c["codigo"], "nombre": c["nombre"],
                "naturaleza": c["naturaleza"], "saldo_normal": c["saldo_normal"],
                "debe": m["debe"], "haber": m["haber"], "saldo": saldo(dict(c), m["debe"], m["haber"]),
            })
        return h.send_json(200, {"cuentas": out, "cuadre": cuadre_ok(list(movs.values()))})

    @route("GET", "/api/fin/libro-mayor", roles=roles_read)
    def libro_mayor(h, u, ident):
        p = _qp(h)
        if not p.get("cuenta"):
            return h.err(400, "Indica ?cuenta=<id>")
        cuenta = q("SELECT * FROM fin_cuentas WHERE id=?", (p["cuenta"],), one=True)
        if not cuenta:
            return h.err(404, "Cuenta no encontrada")
        cond, args = _filtro_fecha(p.get("desde"), p.get("hasta"))
        if p.get("centro"):
            cond += " AND l.centro_id=?"
            args.append(p["centro"])
        lineas = q(
            "SELECT l.id, a.fecha, a.descripcion, a.id asiento_id, l.centro_id, l.debe, l.haber"
            " FROM fin_lineas l JOIN fin_asientos a ON a.id=l.asiento_id"
            f" WHERE l.cuenta_id=?{cond} ORDER BY a.fecha, l.id",
            (p["cuenta"],) + tuple(args),
        )
        saldo_ini = q(
            "SELECT COALESCE(SUM(l.debe),0) d, COALESCE(SUM(l.haber),0) h FROM fin_lineas l"
            " JOIN fin_asientos a ON a.id=l.asiento_id WHERE l.cuenta_id=? AND a.fecha<?",
            (p["cuenta"], p.get("desde") or "0000-00-00"), one=True,
        )
        ac = saldo(dict(cuenta), saldo_ini["d"], saldo_ini["h"])
        filas = []
        for l in lineas:
            ac = money(ac + saldo(dict(cuenta), l["debe"], l["haber"]))
            filas.append({**dict(l), "saldo": ac})
        return h.send_json(200, {
            "cuenta": dict(cuenta),
            "saldo_inicial": saldo(dict(cuenta), saldo_ini["d"], saldo_ini["h"]),
            "lineas": filas, "saldo_final": ac,
        })

    # ---------------- Márgenes y Ratios Financieros (con Balance Acumulado a fecha `hasta`) ----------------
    @route("GET", "/api/fin/margenes", roles=roles_read)
    def margenes(h, u, ident):
        desde, hasta, cuenta, centro = _params(h)
        er = _calcular_resultados(q, desde, hasta, cuenta, centro, _cargar_perfil(q))
        ing, cos, gas, antes_imp = er["ingresos"], er["costos"], er["gastos"], er["utilidad"]
        bruto = money(ing - cos)
        pct = lambda v: round(v / ing * 100, 2) if (ing and v is not None) else None
        neto = er["utilidad_despues_impuestos"]
        evolucion = [
            {
                "periodo": e["periodo"],
                "margen_bruto": round((e["ingresos"] - e["costos"]) / e["ingresos"] * 100, 2) if e["ingresos"] else None,
                "margen_ebitda": round(e["ebitda"] / e["ingresos"] * 100, 2) if e["ingresos"] else None,
                "margen_operativo": round(e["ebit"] / e["ingresos"] * 100, 2) if e["ingresos"] else None,
                "margen_antes_impuestos": round(e["utilidad"] / e["ingresos"] * 100, 2) if e["ingresos"] else None,
                # Sin base tributaria mensual validada no se publica un "neto" falso.
                "margen_neto": None,
            }
            for e in er["evolucion"]
        ]
        return h.send_json(200, {
            "formulas": {
                "bruto": "(Ingresos - Costo de ventas) / Ingresos",
                "ebitda": "EBITDA / Ingresos",
                "operativo": "EBIT / Ingresos",
                "antes_impuestos": "(Ingresos - Costos - Gastos) / Ingresos",
                "neto": "Utilidad después del impuesto s/ utilidades / Ingresos",
            },
            "margen_bruto": pct(bruto),
            "margen_ebitda": pct(er["ebitda"]),
            "margen_operativo": pct(er["ebit"]),
            "margen_antes_impuestos": pct(antes_imp),
            "margen_neto": pct(neto),
            "valores": {"ingresos": ing, "costo_ventas": cos, "gastos": gas, "ebitda": er["ebitda"], "utilidad": antes_imp},
            "evolucion": evolucion,
        })

    @route("GET", "/api/fin/ratios", roles=roles_read)
    def ratios(h, u, ident):
        desde, hasta, cuenta, centro = _params(h)
        try:
            for valor in (desde, hasta):
                if valor and date.fromisoformat(valor).isoformat() != valor:
                    raise ValueError("fecha no canónica")
            if desde and hasta and desde > hasta:
                raise ValueError("rango invertido")
        except ValueError:
            return h.err(400, "Indique fechas válidas AAAA-MM-DD y un rango ordenado")
        corte = hasta or date.today().isoformat()
        perfil = _cargar_perfil(q)
        bg = _calcular_balance_acumulado(q, desde, corte, cuenta, centro, perfil)
        er = _calcular_resultados(q, desde, hasta, cuenta, centro, perfil)
        fe = _calcular_flujo_efectivo(q, desde, corte)

        ing, cos, gas, utilidad, ebitda = er["ingresos"], er["costos"], er["gastos"], er["utilidad"], er["ebitda"]
        ac, anc = bg["total_activos_corrientes"], bg["total_activos_no_corrientes"]
        pc, pnc = bg["total_pasivos_corrientes"], bg["total_pasivos_no_corrientes"]
        activos = bg["total_activos"]
        pasivos = bg["total_pasivos"]
        pat = bg["total_patrimonio"]

        def subtotal_codigo_acum(prefijo: str) -> float | None:
            patron = prefijo + "%"
            if not q("SELECT 1 FROM fin_cuentas WHERE codigo LIKE ? LIMIT 1", (patron,), one=True):
                return None
            cond_c, args_c = " AND a.fecha<=?", [corte]
            if centro:
                cond_c += " AND l.centro_id=?"
                args_c.append(centro)
            fila = q(
                "SELECT COALESCE(SUM(CASE WHEN c.saldo_normal='DEUDOR' THEN l.debe-l.haber ELSE l.haber-l.debe END),0) saldo"
                " FROM fin_lineas l JOIN fin_asientos a ON a.id=l.asiento_id JOIN fin_cuentas c ON c.id=l.cuenta_id"
                f" WHERE c.codigo LIKE ?{cond_c}",
                [patron, *args_c], one=True,
            )
            return money(fila["saldo"])

        cxc = subtotal_codigo_acum("1103")
        inventario = subtotal_codigo_acum("1104")
        out = []

        def add(cat, nombre, formula, valor, interp):
            out.append({
                "categoria": cat, "nombre": nombre, "formula": formula,
                "valor": None if valor is None else round(valor, 4), "interpretacion": interp,
            })

        lc = ac / pc if pc else None
        add("Liquidez", "Liquidez corriente", "Activo corriente / Pasivo corriente", lc,
            "Capacidad de cubrir obligaciones a corto plazo. Meta saludable ≥ 1.5." if lc is not None else "Sin pasivo corriente registrado.")
        rp = (ac - inventario) / pc if pc and inventario is not None else None
        add("Liquidez", "Razón rápida", "(Activo corriente - Inventario) / Pasivo corriente", rp,
            "Prueba ácida de liquidez inmediata sin depender de vender inventario. Meta ≥ 1.0." if rp is not None else "Sin pasivo corriente o falta mapear inventario (1104*).")
        # Aproximación basada en saldo final e ingresos totales, no un DSO clásico
        # (que requiere ventas a crédito y saldo medio de cuentas por cobrar).
        dias_periodo = None
        if desde and hasta:
            try:
                inicio, fin = date.fromisoformat(desde), date.fromisoformat(hasta)
                if inicio.isoformat() == desde and fin.isoformat() == hasta and fin >= inicio:
                    dias_periodo = (fin - inicio).days + 1
            except ValueError:
                pass
        dias = (cxc / ing * dias_periodo) if dias_periodo and ing > 0 and cxc is not None and cxc >= 0 else None
        add("Eficiencia operativa", "Días de cobro", "CxC al cierre / ingresos totales del período × días naturales", dias,
            (f"Aproximación con saldo final y ventas totales ({dias_periodo} días); no es DSO clásico con ventas a crédito y saldo medio."
             if dias is not None else "No disponible: indique fechas válidas y ordenadas, ingresos positivos y saldo de CxC no negativo."))
        rot = ing / activos if activos else None
        add("Eficiencia operativa", "Rotación de activos", "Ingresos / Activos totales", rot,
            "Productividad del activo total instalado." if rot is not None else "Sin activos registrados.")
        endeud = (pasivos / activos * 100) if activos else None
        add("Solvencia", "Endeudamiento total", "Pasivos totales / Activos totales x 100", endeud,
            "Proporción de activos financiada por terceros. Saludable ≤ 60 %." if endeud is not None else "Sin activos registrados.")
        m_ebitda = (ebitda / ing * 100) if ing else None
        add("Rentabilidad", "Margen EBITDA", "EBITDA / Ingresos x 100", m_ebitda,
            "Generación operativa de caja antes de depreciación, intereses e impuestos." if m_ebitda is not None else "Sin ingresos en el período.")
        roa = utilidad / activos * 100 if activos else None
        add("Rentabilidad", "ROA (sobre activos)", "Utilidad / Activos x 100", roa,
            "Rentabilidad económica sobre los recursos totales." if roa is not None else "Sin activos registrados.")
        roe = utilidad / pat * 100 if pat else None
        add("Rentabilidad", "ROE (sobre patrimonio)", "Utilidad / Patrimonio x 100", roe,
            "Retorno financiero para los titulares/socios.")
        mn = utilidad / ing * 100 if ing else None
        add("Rentabilidad", "Margen neto", "Utilidad / Ingresos x 100", mn,
            "Porcentaje neto ganado por cada unidad monetaria vendida.")
        add("Bancarización", "Índice de bancarización", "Efectivo en Banco / Efectivo Total x 100",
            fe["indice_bancarizacion_pct"],
            "Proporción de tesorería custodiada en cuentas bancarias y pasarelas electrónicas.")
        return h.send_json(200, {"ratios": out})

    # ---------------- Indicadores Web / Servidor / App ----------------
    @route("GET", "/api/fin/metricas", roles=roles_read)
    def metricas_get(h, u, ident):
        return h.send_json(200, {"metricas": [dict(r) for r in q("SELECT * FROM fin_metricas ORDER BY periodo")]})

    @route("POST", "/api/fin/metricas", roles=roles_mut)
    def metricas_post(h, u, ident):
        b = h.body()
        periodo = str(b.get("periodo", "")).strip()
        if not RE_MONTH.match(periodo):
            return h.err(400, "Indica un período válido AAAA-MM")
        try:
            ints = []
            for k in ("visitantes", "registros", "compras", "clientes_nuevos", "usuarios_activos"):
                v = b.get(k, 0)
                if isinstance(v, bool):
                    raise ValueError()
                iv = int(v or 0)
                if iv < 0:
                    raise ValueError()
                ints.append(iv)
            floats = []
            for k in ("gasto_marketing", "costo_infra", "mrr"):
                v = b.get(k, 0)
                if isinstance(v, bool):
                    raise ValueError()
                fv = float(v or 0)
                if not math.isfinite(fv) or fv < 0:
                    raise ValueError()
                floats.append(money(fv))
        except (TypeError, ValueError):
            return h.err(400, "Los indicadores deben ser números no negativos válidos")

        q("INSERT OR REPLACE INTO fin_metricas(periodo,visitantes,registros,compras,clientes_nuevos,usuarios_activos,gasto_marketing,costo_infra,mrr)"
          " VALUES(?,?,?,?,?,?,?,?,?)",
          (periodo, *ints, *floats))
        audit(u["username"], "fin_metricas_guardar", periodo, _ip_of(h))
        return h.send_json(201, {"ok": True})

    @route("GET", "/api/fin/indicadores", roles=roles_read)
    def indicadores(h, u, ident):
        p = _qp(h)
        cond, args = "", []
        if p.get("desde"):
            cond += " AND periodo>=?"
            args.append(p["desde"])
        if p.get("hasta"):
            cond += " AND periodo<=?"
            args.append(p["hasta"])
        filas = [dict(r) for r in q(f"SELECT * FROM fin_metricas WHERE 1=1{cond} ORDER BY periodo", args)]
        out = []
        for m in filas:
            conv = m["compras"] / m["visitantes"] * 100 if m["visitantes"] else None
            cac = m["gasto_marketing"] / m["clientes_nuevos"] if m["clientes_nuevos"] else None
            arpu = m["mrr"] / m["usuarios_activos"] if m["usuarios_activos"] else None
            infra_u = m["costo_infra"] / m["usuarios_activos"] if m["usuarios_activos"] else None
            inversion = m["gasto_marketing"] + m["costo_infra"]
            roi = (m["mrr"] - inversion) / inversion * 100 if inversion else None
            out.append({
                **m, "tasa_conversion": conv, "cac": cac, "arpu": arpu,
                "costo_infra_usuario": infra_u, "roi": roi,
                "margen_contribucion": (m["mrr"] - m["costo_infra"]) if m["mrr"] else None,
            })
        return h.send_json(200, {"indicadores": out})

    # ---------------- Directorio bancario Transfermóvil (cifrado en reposo) ----------------
    bank_schema = "novagest.transfermovil-import.v1"

    def bank_text(value, limit=160):
        if not isinstance(value, (str, int)) or isinstance(value, bool):
            return ""
        return str(value).strip()[:limit]

    def normalize_bank_rows(body):
        if not isinstance(body, dict) or body.get("schema") != bank_schema:
            raise ValueError("Formato de intercambio NovaGest no reconocido")
        own, beneficiaries = body.get("own_accounts"), body.get("beneficiaries")
        if not isinstance(own, list) or not isinstance(beneficiaries, list) or len(own) > 500 or len(beneficiaries) > 500:
            raise ValueError("Colecciones bancarias inválidas o demasiado grandes")
        records = []
        for kind, rows in (("own_card", own), ("beneficiary", beneficiaries)):
            for row in rows:
                if not isinstance(row, dict):
                    raise ValueError("Fila bancaria inválida; no se guardó ningún dato")
                account = row.get("account_number")
                pattern = r"\d{16}" if kind == "own_card" else r"\d{8,20}"
                if not isinstance(account, str) or not re.fullmatch(pattern, account):
                    raise ValueError("Número de cuenta inválido; no se guardó ningún dato")
                if kind == "own_card":
                    currency = bank_text(row.get("currency"), 8).upper()
                    if currency and currency not in ("CUP", "USD", "MLC", "EUR"):
                        raise ValueError("Moneda no reconocida; no se guardó ningún dato")
                    payload = {"alias": bank_text(row.get("alias")), "account_number": account,
                               "currency": currency, "branch": bank_text(row.get("branch"), 40),
                               "notification_mobile": bank_text(row.get("notification_mobile"), 32)}
                else:
                    payload = {"display_name": bank_text(row.get("display_name")), "account_number": account,
                               "mobile": bank_text(row.get("mobile"), 32)}
                records.append((kind, payload))
        return records

    def normalize_bank_record(body):
        if not isinstance(body, dict):
            raise ValueError("Registro bancario inválido")
        kind = body.get("kind")
        row = {k: v for k, v in body.items() if k != "kind"}
        exchange = {
            "schema": bank_schema,
            "own_accounts": [row] if kind == "own_card" else [],
            "beneficiaries": [row] if kind == "beneficiary" else [],
        }
        records = normalize_bank_rows(exchange)
        if len(records) != 1:
            raise ValueError("Selecciona un tipo de cuenta válido")
        return records[0]

    def bank_duplicate(cur, kind, account_number, exclude_id=None):
        for row in cur.execute("SELECT id,kind,payload FROM fin_bank_refs WHERE kind=?", (kind,)):
            if exclude_id and row["id"] == exclude_id:
                continue
            payload = bank_payload(row)
            if payload.get("account_number") == account_number:
                return True
        return False

    def bank_payload(row):
        payload = json.loads(decrypt_bank_data(bytes(row["payload"])).decode("utf-8"))
        if not isinstance(payload, dict):
            raise ValueError("Registro cifrado inválido")
        return payload

    def bank_safe_item(row, payload):
        account = str(payload.get("account_number") or "")
        allowed = ("alias", "currency", "branch") if row["kind"] == "own_card" else ("display_name",)
        visible = {k: payload[k] for k in allowed if k in payload}
        return {"id": row["id"], **visible, "last4": account[-4:], "masked_account": "•••• " + account[-4:]}

    @route("GET", "/api/fin/bank-references", roles=roles_mut | {"ALMACENERO"})
    def fin_bank_refs_get(h, u, ident):
        if not callable(decrypt_bank_data):
            return h.err(503, "Almacenamiento cifrado de datos bancarios no disponible.")
        own, beneficiaries = [], []
        try:
            for row in q("SELECT id,kind,payload FROM fin_bank_refs ORDER BY kind,created_at,id"):
                payload = bank_payload(row)
                item = bank_safe_item(row, payload)
                (own if row["kind"] == "own_card" else beneficiaries).append(item)
        except Exception:
            return h.err(500, "No se pudo abrir el directorio bancario; no se devolvieron datos parciales.")
        return h.send_json(200, {"schema": bank_schema, "own_accounts": own, "beneficiaries": beneficiaries})

    @route("GET", "/api/fin/bank-references/:id/reveal", roles=roles_mut)
    def fin_bank_ref_reveal(h, u, ident):
        if not callable(decrypt_bank_data):
            return h.err(503, "Almacenamiento cifrado de datos bancarios no disponible.")
        if not re.fullmatch(r"[a-f0-9]{32}", str(ident or "")):
            return h.err(404, "Cuenta o beneficiario no encontrado.")
        row = q("SELECT id,kind,payload FROM fin_bank_refs WHERE id=?", (ident,), one=True)
        if not row:
            return h.err(404, "Cuenta o beneficiario no encontrado.")
        try:
            payload = bank_payload(row)
        except Exception:
            return h.err(500, "No se pudo abrir el registro bancario.")
        audit(u["username"], "fin_banco_revelar", f"{row['kind']} id={ident}", _ip_of(h))
        return h.send_json(200, {"id": row["id"], "kind": row["kind"], **payload})

    @route("GET", "/api/fin/bank-references/export", roles=roles_mut)
    def fin_bank_refs_export(h, u, ident):
        if not callable(decrypt_bank_data):
            return h.err(503, "Almacenamiento cifrado de datos bancarios no disponible.")
        own, beneficiaries = [], []
        try:
            for row in q("SELECT id,kind,payload FROM fin_bank_refs ORDER BY kind,created_at,id"):
                payload = bank_payload(row)
                item = {"id": row["id"], **payload}
                (own if row["kind"] == "own_card" else beneficiaries).append(item)
        except Exception:
            return h.err(500, "No se pudo abrir el directorio bancario; no se devolvieron datos parciales.")
        audit(u["username"], "fin_bancos_exportar", f"cuentas={len(own)} beneficiarios={len(beneficiaries)}", _ip_of(h))
        return h.send_json(200, {"schema": bank_schema, "own_accounts": own, "beneficiaries": beneficiaries})

    @route("POST", "/api/fin/bank-references/import", roles=roles_mut)
    def fin_bank_refs_import(h, u, ident):
        if not callable(encrypt_bank_data) or not callable(decrypt_bank_data) or transaction is None:
            return h.err(503, "Importación cifrada no disponible.")
        try:
            body = h.body()
            records = normalize_bank_rows(body)
            encrypted = [(kind, payload, encrypt_bank_data(json.dumps(payload, ensure_ascii=False, allow_nan=False).encode("utf-8")))
                         for kind, payload in records]
        except (ValueError, TypeError, UnicodeError) as exc:
            return h.err(400, str(exc)[:180])
        if not encrypted:
            return h.err(400, "El archivo no contiene cuentas propias ni beneficiarios.")

        def merge(cur):
            seen = set()
            for row in cur.execute("SELECT kind,payload FROM fin_bank_refs"):
                data = json.loads(decrypt_bank_data(bytes(row["payload"])).decode("utf-8"))
                seen.add((row["kind"], data.get("account_number")))
            inserted = {"own_card": 0, "beneficiary": 0}
            duplicates = {"own_card": 0, "beneficiary": 0}
            for kind, payload, cipher in encrypted:
                key = (kind, payload["account_number"])
                if key in seen:
                    duplicates[kind] += 1
                    continue
                cur.execute("INSERT INTO fin_bank_refs(id,kind,payload,created_at,created_by) VALUES(?,?,?,?,?)",
                            (uuid.uuid4().hex, kind, sqlite3.Binary(cipher), now(), u["username"]))
                seen.add(key)
                inserted[kind] += 1
            return inserted, duplicates

        try:
            inserted, duplicates = transaction(merge)
        except Exception:
            return h.err(500, "No se completó la importación; la transacción fue revertida.")
        audit(u["username"], "fin_bancos_importar",
              f"cuentas={inserted['own_card']} beneficiarios={inserted['beneficiary']} duplicados={sum(duplicates.values())}", _ip_of(h))
        skipped_rows = body.get("unreadable", 0) if isinstance(body, dict) else 0
        skipped_rows = max(0, min(1000, int(skipped_rows))) if isinstance(skipped_rows, int) and not isinstance(skipped_rows, bool) else 0
        return h.send_json(200, {"ok": True, "inserted": inserted, "duplicates": duplicates, "unreadable": skipped_rows})

    @route("POST", "/api/fin/bank-references", roles=roles_mut)
    def fin_bank_ref_create(h, u, ident):
        if not callable(encrypt_bank_data) or not callable(decrypt_bank_data) or not callable(transaction):
            return h.err(503, "Gestión cifrada de cuentas no disponible.")
        try:
            kind, payload = normalize_bank_record(h.body())
            cipher = encrypt_bank_data(json.dumps(payload, ensure_ascii=False, allow_nan=False).encode("utf-8"))
        except (ValueError, TypeError, UnicodeError) as exc:
            return h.err(400, str(exc)[:180])
        except Exception:
            return h.err(503, "No se pudo preparar el registro cifrado.")
        ref_id = uuid.uuid4().hex

        def create(cur):
            if bank_duplicate(cur, kind, payload["account_number"]):
                return False
            cur.execute("INSERT INTO fin_bank_refs(id,kind,payload,created_at,created_by) VALUES(?,?,?,?,?)",
                        (ref_id, kind, sqlite3.Binary(cipher), now(), u["username"]))
            return True

        try:
            inserted = transaction(create)
        except Exception:
            return h.err(500, "No se pudo guardar la cuenta; no se completó ningún cambio.")
        if not inserted:
            return h.err(409, "Ya existe una cuenta con ese número y tipo.")
        audit(u["username"], "fin_banco_crear", f"{kind} id={ref_id}", _ip_of(h))
        return h.send_json(201, {"ok": True, "id": ref_id})

    @route("PUT", "/api/fin/bank-references/:id", roles=roles_mut)
    def fin_bank_ref_update(h, u, ident):
        if not re.fullmatch(r"[a-f0-9]{32}", str(ident or "")):
            return h.err(404, "Cuenta o beneficiario no encontrado.")
        if not callable(encrypt_bank_data) or not callable(decrypt_bank_data) or not callable(transaction):
            return h.err(503, "Gestión cifrada de cuentas no disponible.")
        try:
            kind, payload = normalize_bank_record(h.body())
            cipher = encrypt_bank_data(json.dumps(payload, ensure_ascii=False, allow_nan=False).encode("utf-8"))
        except (ValueError, TypeError, UnicodeError) as exc:
            return h.err(400, str(exc)[:180])
        except Exception:
            return h.err(503, "No se pudo preparar el registro cifrado.")

        def update(cur):
            existing = cur.execute("SELECT id FROM fin_bank_refs WHERE id=?", (ident,)).fetchone()
            if not existing:
                return "missing"
            if bank_duplicate(cur, kind, payload["account_number"], exclude_id=ident):
                return "duplicate"
            cur.execute("UPDATE fin_bank_refs SET kind=?,payload=? WHERE id=?",
                        (kind, sqlite3.Binary(cipher), ident))
            return "updated"

        try:
            result = transaction(update)
        except Exception:
            return h.err(500, "No se pudo actualizar la cuenta; no se completó ningún cambio.")
        if result == "missing":
            return h.err(404, "Cuenta o beneficiario no encontrado.")
        if result == "duplicate":
            return h.err(409, "Ya existe otra cuenta con ese número y tipo.")
        audit(u["username"], "fin_banco_actualizar", f"{kind} id={ident}", _ip_of(h))
        return h.send_json(200, {"ok": True, "id": ident})

    @route("DELETE", "/api/fin/bank-references/:id", roles=roles_mut)
    def fin_bank_ref_delete(h, u, ident):
        if not re.fullmatch(r"[a-f0-9]{32}", str(ident or "")):
            return h.err(404, "Cuenta o beneficiario no encontrado.")
        if not callable(transaction):
            return h.err(503, "Eliminación de cuentas no disponible.")

        def remove_one(cur):
            row = cur.execute("SELECT kind FROM fin_bank_refs WHERE id=?", (ident,)).fetchone()
            if not row:
                return None
            cur.execute("DELETE FROM fin_bank_refs WHERE id=?", (ident,))
            return row["kind"]

        try:
            kind = transaction(remove_one)
        except Exception:
            return h.err(500, "No se pudo eliminar la cuenta.")
        if kind is None:
            return h.err(404, "Cuenta o beneficiario no encontrado.")
        audit(u["username"], "fin_banco_eliminar", f"{kind} id={ident}", _ip_of(h))
        return h.send_json(200, {"ok": True, "id": ident})

    @route("DELETE", "/api/fin/bank-references", roles=roles_mut)
    def fin_bank_refs_delete_all(h, u, ident):
        if not callable(transaction):
            return h.err(503, "Eliminación de cuentas no disponible.")

        def remove_all(cur):
            count = cur.execute("SELECT COUNT(*) FROM fin_bank_refs").fetchone()[0]
            cur.execute("DELETE FROM fin_bank_refs")
            return int(count)

        try:
            deleted = transaction(remove_all)
        except Exception:
            return h.err(500, "No se pudo vaciar el directorio; la operación fue revertida.")
        audit(u["username"], "fin_bancos_eliminar_todos", f"registros={deleted}", _ip_of(h))
        return h.send_json(200, {"ok": True, "deleted": deleted})

    # ---------------- QR de Cobro Autenticado con Curva Elíptica ECDSA P-256 ----------------
    @route("GET", "/api/fin/qr", roles=roles_read)
    def qr_get(h, u, ident):
        cfg = dict(q("SELECT * FROM fin_qr WHERE id=1", one=True) or {})
        return h.send_json(200, {"config": cfg, **cfg})

    @route("PUT", "/api/fin/qr", roles=roles_mut)
    def qr_put(h, u, ident):
        b = h.body()
        titular = str(b.get("titular", "")).strip()[:120]
        banco = str(b.get("banco", "")).strip()[:80]
        cuenta = str(b.get("cuenta", "")).strip()[:80]
        moneda = str(b.get("moneda", "USD")).strip().upper()[:8] or "USD"
        ref = str(b.get("referencia", "")).strip()[:80]
        q("UPDATE fin_qr SET titular=?, banco=?, cuenta=?, moneda=?, referencia=? WHERE id=1",
          (titular, banco, cuenta, moneda, ref))
        audit(u["username"], "fin_qr_actualizar", f"{banco} · {moneda}", _ip_of(h))
        return h.send_json(200, {"ok": True})

    @route("GET", "/api/fin/qr/pago", roles=roles_read)
    def qr_pago(h, u, ident):
        """Genera un enlace y payload QR firmado con ECDSA P-256 contra phishing e inyección de Host."""
        cfg = q("SELECT * FROM fin_qr WHERE id=1", one=True)
        if not cfg:
            return h.err(404, "Configura primero los datos de cobro")
        p = _qp(h)
        monto = str(p.get("monto", "")).strip()
        concepto = str(p.get("concepto", "")).strip()[:120]
        ref = str(p.get("ref", cfg["referencia"])).strip()[:80]
        moneda = str(p.get("moneda", cfg["moneda"] or "USD")).strip().upper()[:8]
        if moneda not in {"CUP", "USD", "EUR", "MLC"}:
            return h.err(400, "Moneda no admitida para la solicitud QR.")
        if monto:
            if not re.fullmatch(r"(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?", monto):
                return h.err(400, "El monto debe ser positivo y tener hasta dos decimales, sin separadores de miles.")
            try:
                amount = Decimal(monto)
            except InvalidOperation:
                return h.err(400, "Monto inválido para la solicitud QR.")
            if not amount.is_finite() or amount <= 0:
                return h.err(400, "El monto debe ser mayor que cero.")
        origin = _construir_origen_seguro(h)
        ts = now()
        datos_firmados = {
            "v": 2,
            "titular": cfg["titular"],
            "banco": cfg["banco"],
            "cuenta": cfg["cuenta"],
            "moneda": moneda,
            "monto": monto,
            "concepto": concepto,
            "ref": ref,
            "iat": ts,
            "exp": ts + 86400 * 7,
        }
        # Sin firma no se emite un QR alternativo con la cuenta en texto plano:
        # eso anularía la protección anti-phishing y filtraría datos bancarios.
        if ecc_priv is None:
            return h.err(503, "Emisión de QR temporalmente no disponible: no hay firmador ECC activo.")
        try:
            token = ecdsa_sign_token(datos_firmados, ecc_priv, domain="NOVAGEST-QR-PAY-V2")
        except Exception:
            audit(u["username"], "fin_qr_firma_fallo", "No se pudo firmar una solicitud QR", _ip_of(h))
            return h.err(503, "Emisión de QR temporalmente no disponible. No se generó ningún código sin firma.")
        if not token:
            audit(u["username"], "fin_qr_firma_fallo", "El firmador ECC no devolvió una firma", _ip_of(h))
            return h.err(503, "Emisión de QR temporalmente no disponible. No se generó ningún código sin firma.")
        url = f"{origin}/fin-pago.html?" + urlencode({"t": token})
        return h.send_json(200, {
            "url": url,
            "payload": url,
            "token": token,
            "algoritmo": "ECDSA-P256-SHA256",
            "publicKeyJwk": ecc_jwk,
            "datos": {
                "titular": cfg["titular"], "banco": cfg["banco"],
                "cuenta": cfg["cuenta"], "moneda": moneda,
                "monto": monto, "concepto": concepto, "referencia": ref,
            },
        })

    @route("GET", "/api/fin/qr/verificar", need=False)
    def qr_verificar(h, u, ident):
        """Endpoint público para que cualquier cliente verifique la firma ECDSA P-256 al escanear el QR."""
        p = _qp(h)
        token = str(p.get("t") or "").strip()
        if not token:
            return h.send_json(200, {"verificado": False, "motivo": "Enlace sin sello criptográfico ECC.", "publicKeyJwk": ecc_jwk})
        datos = ecdsa_verify_token(token, ecc_pub, domain="NOVAGEST-QR-PAY-V2")
        if not datos:
            return h.send_json(200, {"verificado": False, "motivo": "Firma ECDSA P-256 inválida o datos manipulados.", "publicKeyJwk": ecc_jwk})
        if int(datos.get("exp") or 0) < now():
            return h.send_json(200, {"verificado": False, "motivo": "El código QR de cobro ha expirado.", "publicKeyJwk": ecc_jwk})
        return h.send_json(200, {
            "verificado": True,
            "algoritmo": "ECDSA-P256-SHA256",
            "curva": "secp256r1",
            "datos": datos,
            "publicKeyJwk": ecc_jwk,
        })
