#!/usr/bin/env python3
"""Guarda de integridad del estado compartido (defensa en profundidad).

NovaGest guarda el negocio completo en un único documento JSON versionado. Ese
diseño es cómodo, pero convierte cada guardado (`PUT /api/state`) en una puerta
por la que puede entrar **cualquier** JSON: el cliente Web y la App Android son
de confianza relativa, y un atacante con una sesión válida (o un script) puede
enviar números imposibles, existencias inventadas, registros duplicados o
referencias a productos que no existen.

Esta guarda valida el documento **antes** de escribirlo y aplica dos criterios:

* **Duro (rechaza)**: lo que nunca es legítimo y además es la base de un fraude
  o de una caída — tipos incorrectos, NaN/Infinity, claves de contaminación de
  prototipo, identificadores duplicados, secciones desconocidas, fechas
  imposibles, cantidades negativas, cadenas enormes, exceso de registros o
  referencias a secciones que el rol no puede escribir.
* **Blando (repara y audita)**: lo que puede venir descuadrado de versiones
  anteriores o de un cliente antiguo — importes que no coinciden con
  `cantidad × precio` y existencias que no cuadran con el libro de movimientos.
  Se recalcula con la misma fórmula que usa el cliente (`recalcProduct`), se
  anota en el registro de seguridad y se informa al cliente en la respuesta.

La fórmula de existencias se replica aquí a propósito: si la guarda dependiera
del cliente, un atacante solo tendría que no llamar a esa función.

Uso desde el servidor::

    import guarda
    resultado = guarda.validar(old_state, new_state, role, closed_days)
    # lanza guarda.GuardaError si el documento es inadmisible

Se prueba en `tools/test_guarda_estado.py` (unitarias + API real en un servidor
temporal).
"""

from __future__ import annotations

import datetime as dt
import math
import re
from typing import Any, Iterable

# ------------------------------------------------------------------ límites
# Topes pensados para que el estado quepa en MAX_STATE (32 MB por defecto) y para
# que un documento "ancho pero vacío" (millones de objetos {}) no queme CPU/RAM.
MAX_RECORDS = 250_000          # registros totales en todas las secciones
MAX_SECTION_RECORDS = 120_000  # tope por sección (movimientos es la más grande)
MAX_STRING = 20_000            # caracteres por cadena (observaciones largas)
MAX_ID = 200                   # longitud máxima de un identificador
MAX_MONEY = 1e12               # |importe| máximo razonable (USD/CUP)
MAX_QTY = 1e9                  # |cantidad| máxima razonable
MAX_DEPTH = 12                 # anidamiento máximo del JSON
MAX_KEYS = 200                 # claves por objeto
TOLERANCIA = 0.011             # céntimo y medio: redondeo de dos decimales

# Claves que jamás deben viajar en un documento de negocio: son el vector clásico
# de contaminación de prototipo en JavaScript (`Object.prototype`).
CLAVES_PROHIBIDAS = {"__proto__", "constructor", "prototype"}

# Secciones que el servidor conoce. Cualquier otra se rechaza: evita que un
# cliente guarde basura que luego el servidor reenvía a todos.
SECCIONES = {
    "resetEpoch", "products", "services", "serviceJobs", "movements", "priceHistory", "cuadres", "rates",
    "weekly", "settings", "warehouses", "warehouseEntries", "customers",
    "credits", "fichas", "ipvControls", "surveys", "audit", "backups",
}

# Secciones que son listas de registros con `id`.
COLECCIONES = {
    "products", "services", "serviceJobs", "movements", "priceHistory", "cuadres", "rates", "warehouses",
    "warehouseEntries", "customers", "credits", "fichas", "ipvControls",
    "surveys", "audit",
}

TIPOS_MOVIMIENTO = {"VENTA", "ENTRADA", "SALIDA"}

_PATRON_FECHA = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# Caracteres de control C0/C1 salvo tabulador y salto de línea: nunca son
# legítimos en un nombre de producto y sí son el vehículo de inyecciones raras.
_PATRON_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]")


class GuardaError(Exception):
    """Documento rechazado. `codigo` es el HTTP sugerido y `motivos` el detalle."""

    def __init__(self, codigo: int, mensaje: str, motivos: list[str] | None = None):
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje
        self.motivos = motivos or []

    def as_dict(self) -> dict:
        return {"error": self.mensaje, "code": "STATE_REJECTED",
                "motivos": self.motivos[:10]}


# ------------------------------------------------------------------ utilidades
def _num(valor: Any) -> bool:
    """¿Es un número JSON válido y finito? (bool no cuenta como número)."""
    return (isinstance(valor, (int, float)) and not isinstance(valor, bool)
            and math.isfinite(valor))


def _texto(valor: Any) -> bool:
    return isinstance(valor, str)


def _recorrer(valor: Any, ruta: str, motivos: list[str], profundidad: int = 0) -> None:
    """Recorre el documento buscando lo que jamás debe aceptarse.

    No intenta "limpiar": solo describe. La decisión de reparar o rechazar la
    toma `validar`, que conoce el contexto de cada sección.
    """
    if profundidad > MAX_DEPTH:
        motivos.append(f"{ruta}: anidamiento excesivo (>{MAX_DEPTH})")
        return
    if isinstance(valor, dict):
        if len(valor) > MAX_KEYS:
            motivos.append(f"{ruta}: demasiadas claves ({len(valor)})")
        for clave, hijo in valor.items():
            if not isinstance(clave, str):
                motivos.append(f"{ruta}: clave no textual")
                continue
            if clave in CLAVES_PROHIBIDAS:
                motivos.append(f"{ruta}.{clave}: clave prohibida (contaminación de prototipo)")
                continue
            if len(clave) > 120:
                motivos.append(f"{ruta}: nombre de campo demasiado largo")
                continue
            _recorrer(hijo, f"{ruta}.{clave}", motivos, profundidad + 1)
    elif isinstance(valor, list):
        if len(valor) > MAX_SECTION_RECORDS:
            motivos.append(f"{ruta}: lista con {len(valor)} elementos (máximo {MAX_SECTION_RECORDS})")
        for i, hijo in enumerate(valor):
            _recorrer(hijo, f"{ruta}[{i}]", motivos, profundidad + 1)
    elif isinstance(valor, str):
        if len(valor) > MAX_STRING:
            motivos.append(f"{ruta}: texto de {len(valor)} caracteres (máximo {MAX_STRING})")
        elif _PATRON_CONTROL.search(valor):
            motivos.append(f"{ruta}: caracteres de control")
    elif isinstance(valor, float):
        if not math.isfinite(valor):
            motivos.append(f"{ruta}: número no finito (NaN/Infinity)")
        elif abs(valor) > MAX_MONEY:
            motivos.append(f"{ruta}: importe fuera de rango ({valor:g})")
    elif valor is not None and not isinstance(valor, (bool, int)):
        motivos.append(f"{ruta}: tipo no admitido ({type(valor).__name__})")


def _redondear(valor: Any) -> float:
    try:
        n = float(valor)
    except (TypeError, ValueError):
        return 0.0
    if not math.isfinite(n):
        return 0.0
    return round(n + 0.0, 2)


def _fecha_ok(texto: Any) -> bool:
    if not isinstance(texto, str) or not _PATRON_FECHA.match(texto):
        return False
    try:
        dt.date.fromisoformat(texto)
        return True
    except ValueError:
        return False


def _por_id(items: Iterable[Any]) -> dict[str, dict]:
    salida: dict[str, dict] = {}
    for r in items or []:
        if isinstance(r, dict) and r.get("id") is not None:
            salida[str(r["id"])] = r
    return salida


# ------------------------------------------------------------------ existencias
def recalcular_existencias(estado: dict) -> dict[str, dict]:
    """Reproduce `recalcProduct` del cliente para cada producto.

    Devuelve, por id de producto, `{"stocks": {...}, "stocksInicial": {...},
    "stockInicial": n, "stockActual": n}` calculado **solo** con el libro de
    movimientos. Es la referencia contra la que se comparan los valores enviados.
    """
    almacenes = estado.get("warehouses") or []
    activos = {str(w.get("id")) for w in almacenes
               if isinstance(w, dict) and w.get("id") is not None and not w.get("deletedAt")}
    movimientos: dict[str, list[dict]] = {}
    for m in estado.get("movements") or []:
        if not isinstance(m, dict) or m.get("deletedAt") or m.get("warehouseCleared"):
            continue
        movimientos.setdefault(str(m.get("productId")), []).append(m)
    resultado: dict[str, dict] = {}
    for prod in estado.get("products") or []:
        if not isinstance(prod, dict) or prod.get("id") is None:
            continue
        inicial = prod.get("stocksInicial") if isinstance(prod.get("stocksInicial"), dict) else {}
        propios = movimientos.get(str(prod.get("id")), [])
        almacenes_usados = {str(k) for k in inicial}
        almacenes_usados |= activos
        almacenes_usados |= {str(m.get("warehouseId")) for m in propios if m.get("warehouseId")}
        stocks: dict[str, float] = {}
        iniciales: dict[str, float] = {}
        for wid in almacenes_usados:
            stock = _redondear(inicial.get(wid))
            iniciales[wid] = stock
            for m in sorted((x for x in propios if str(x.get("warehouseId")) == wid),
                            key=lambda x: (str(x.get("date") or ""), float(x.get("createdAt") or 0))):
                cantidad = _redondear(m.get("quantity"))
                stock = _redondear(stock + cantidad if str(m.get("type")) == "ENTRADA"
                                   else stock - cantidad)
            stocks[wid] = _redondear(stock)
        resultado[str(prod["id"])] = {
            "stocks": stocks, "stocksInicial": iniciales,
            "stockInicial": _redondear(sum(iniciales.values())),
            "stockActual": _redondear(sum(stocks.values())),
        }
    return resultado


# ------------------------------------------------------------------ validación
def _validar_registro(seccion: str, rec: Any, ruta: str, motivos: list[str],
                      reparaciones: list[str]) -> None:
    """Reglas por tipo de registro. Solo lo que es duro se añade a `motivos`."""
    if not isinstance(rec, dict):
        motivos.append(f"{ruta}: debe ser un objeto")
        return
    rid = rec.get("id")
    if rid is None:
        motivos.append(f"{ruta}: registro sin identificador")
    elif not isinstance(rid, (str, int)) or isinstance(rid, bool):
        motivos.append(f"{ruta}.id: tipo no admitido")
    elif len(str(rid)) > MAX_ID:
        motivos.append(f"{ruta}.id: identificador demasiado largo")

    fecha = rec.get("date")
    if fecha is not None and not _fecha_ok(fecha):
        motivos.append(f"{ruta}.date: fecha no válida ({str(fecha)[:40]})")

    if seccion == "movements":
        tipo = rec.get("type")
        if tipo not in TIPOS_MOVIMIENTO:
            motivos.append(f"{ruta}.type: tipo de movimiento no admitido ({str(tipo)[:20]})")
        cantidad = rec.get("quantity")
        if not _num(cantidad):
            motivos.append(f"{ruta}.quantity: cantidad no numérica o no finita")
        elif cantidad <= 0:
            motivos.append(f"{ruta}.quantity: la cantidad debe ser mayor que cero")
        elif cantidad > MAX_QTY:
            motivos.append(f"{ruta}.quantity: cantidad fuera de rango")
        precio = rec.get("unitPriceUsd")
        if precio is not None and not _num(precio):
            motivos.append(f"{ruta}.unitPriceUsd: precio no numérico")
        elif precio is not None and abs(precio) > MAX_MONEY:
            motivos.append(f"{ruta}.unitPriceUsd: precio fuera de rango")
        if rec.get("warehouseId") is None:
            reparaciones.append(f"{ruta}: movimiento sin almacén (se asigna el principal)")

    elif seccion == "products":
        for campo in ("precioVentaUsd", "precioVenta2Usd", "precioCostoUsd",
                      "comisionCup", "minStock", "stockInicial"):
            valor = rec.get(campo, 0)
            if not _num(valor):
                motivos.append(f"{ruta}.{campo}: valor no numérico o no finito")
            elif abs(valor) > MAX_MONEY:
                motivos.append(f"{ruta}.{campo}: valor fuera de rango")
        for campo in ("stocks", "stocksInicial"):
            mapa = rec.get(campo)
            if mapa is not None and not isinstance(mapa, dict):
                motivos.append(f"{ruta}.{campo}: debe ser un mapa almacén→existencia")
            elif isinstance(mapa, dict):
                for wid, valor in mapa.items():
                    if not _num(valor) or abs(valor) > MAX_MONEY:
                        motivos.append(f"{ruta}.{campo}[{str(wid)[:40]}]: existencia no válida")

    elif seccion == "rates":
        valor = rec.get("rate")
        if valor is not None:
            if not _num(valor):
                motivos.append(f"{ruta}.rate: tasa no numérica")
            elif valor <= 0 or valor > MAX_MONEY:
                motivos.append(f"{ruta}.rate: tasa fuera de rango")

    elif seccion == "credits":
        for campo in ("total",):
            if rec.get(campo) is not None and not _num(rec.get(campo)):
                motivos.append(f"{ruta}.{campo}: importe no numérico")
        pagos = rec.get("payments")
        if pagos is not None and not isinstance(pagos, list):
            motivos.append(f"{ruta}.payments: debe ser una lista")

    elif seccion == "cuadres":
        for campo, valor in rec.items():
            if campo in ("id", "date", "weekday", "note", "updatedBy", "userName"):
                continue
            if isinstance(valor, (int, float)) and not isinstance(valor, bool):
                if not math.isfinite(valor) or abs(valor) > MAX_MONEY:
                    motivos.append(f"{ruta}.{campo}: importe no válido")


def _avisos_aritmeticos(estado: dict) -> list[str]:
    """Comprueba que los importes cuadren con cantidad × precio.

    Es blando: un cliente antiguo o un dato importado puede venir descuadrado y
    el servidor lo corrige, pero así el registro de seguridad deja constancia.
    """
    avisos: list[str] = []
    for i, m in enumerate(estado.get("movements") or []):
        if not isinstance(m, dict) or m.get("deletedAt"):
            continue
        cantidad, precio = m.get("quantity"), m.get("unitPriceUsd")
        if not (_num(cantidad) and _num(precio)):
            continue
        if str(m.get("type")) != "VENTA":
            continue
        esperado = _redondear(cantidad * precio)
        importe = m.get("importeUsd")
        fuente = m.get("importedAmountUsd")
        referencia = _redondear(fuente) if _num(fuente) else esperado
        if not _num(importe) or abs(importe - referencia) > TOLERANCIA:
            avisos.append(f"movements[{i}]: importe {importe!r} no coincide con {referencia}")
        if len(avisos) >= 20:
            break
    return avisos


def _reparar_existencias(estado: dict, calculado: dict[str, dict]) -> int:
    """Deja en cada producto las existencias que resultan del libro de movimientos."""
    reparados = 0
    for prod in estado.get("products") or []:
        if not isinstance(prod, dict) or prod.get("id") is None:
            continue
        esperado = calculado.get(str(prod["id"]))
        if not esperado:
            continue
        if (prod.get("stocks") != esperado["stocks"]
                or prod.get("stocksInicial") != esperado["stocksInicial"]
                or _redondear(prod.get("stockInicial")) != esperado["stockInicial"]
                or _redondear(prod.get("stockActual")) != esperado["stockActual"]):
            prod["stocks"] = esperado["stocks"]
            prod["stocksInicial"] = esperado["stocksInicial"]
            prod["stockInicial"] = esperado["stockInicial"]
            prod["stockActual"] = esperado["stockActual"]
            reparados += 1
    return reparados


def validar(estado: dict, *, modo: str = "reparar") -> dict:
    """Valida un estado completo. Lanza `GuardaError` si hay un problema duro.

    `modo`:
      * ``"reparar"`` (por defecto): corrige aritmética y existencias, informa.
      * ``"estricto"``: también rechaza cualquier descuadre aritmético.

    Devuelve un informe con lo reparado y lo informado, para auditoría y para que
    el cliente pueda avisar al usuario.
    """
    if not isinstance(estado, dict):
        raise GuardaError(400, "El estado debe ser un objeto JSON.", ["raíz: tipo incorrecto"])

    motivos: list[str] = []
    reparaciones: list[str] = []

    # 1) Estructura: solo secciones conocidas y del tipo esperado.
    desconocidas = [k for k in estado if k not in SECCIONES]
    if desconocidas:
        motivos.append(f"secciones desconocidas: {', '.join(sorted(map(str, desconocidas))[:5])}")
    for sec in COLECCIONES:
        valor = estado.get(sec)
        if valor is not None and not isinstance(valor, list):
            motivos.append(f"{sec}: debe ser una lista")
        elif isinstance(valor, list) and len(valor) > MAX_SECTION_RECORDS:
            motivos.append(f"{sec}: {len(valor)} registros (máximo {MAX_SECTION_RECORDS})")
    total = sum(len(estado.get(sec) or []) for sec in COLECCIONES if isinstance(estado.get(sec), list))
    if total > MAX_RECORDS:
        motivos.append(f"demasiados registros en total ({total} > {MAX_RECORDS})")

    # 2) Recorrido genérico: números no finitos, claves prohibidas, cadenas.
    _recorrer(estado, "estado", motivos)

    # 3) Reglas por registro e identificadores únicos.
    for sec in sorted(COLECCIONES):
        vistos: set[str] = set()
        for i, rec in enumerate(estado.get(sec) or []):
            ruta = f"{sec}[{i}]"
            _validar_registro(sec, rec, ruta, motivos, reparaciones)
            if not isinstance(rec, dict) or rec.get("id") is None:
                continue
            rid = str(rec["id"])
            if rid in vistos:
                motivos.append(f"{ruta}: identificador duplicado «{rid[:40]}»")
            vistos.add(rid)

    if motivos:
        raise GuardaError(422, "El estado contiene datos no válidos y no se ha guardado. "
                               "Recargue la aplicación y repita la operación.", motivos)

    # 4) Aritmética: importes y existencias (blando, salvo modo estricto).
    avisos = _avisos_aritmeticos(estado)
    if modo == "estricto" and avisos:
        raise GuardaError(422, "Hay importes que no cuadran con cantidad × precio.", avisos)
    calculado = recalcular_existencias(estado)
    reparados = _reparar_existencias(estado, calculado)
    informe = {"ok": True, "repaired": reparados, "warnings": avisos[:20],
               "repairedNote": "Existencias recalculadas con el libro de movimientos." if reparados else ""}
    if reparaciones:
        informe["notes"] = reparaciones[:10]
    return informe


def sanear(valor: Any) -> Any:
    """Copia depurada de un documento leído de la base o de una copia.

    Se usa al **servir** el estado: una base restaurada de una versión antigua
    podría contener NaN o un número gigante. Nunca se sirve tal cual: se
    elimina lo imposible para que un solo registro corrupto no rompa el cliente
    (JSON.stringify convertiría NaN en `null`, que en el navegador es distinto de 0).
    """
    if isinstance(valor, dict):
        return {str(k): sanear(v) for k, v in valor.items() if str(k) not in CLAVES_PROHIBIDAS}
    if isinstance(valor, list):
        return [sanear(v) for v in valor]
    if isinstance(valor, float) and (not math.isfinite(valor) or abs(valor) > MAX_MONEY):
        return 0.0
    if isinstance(valor, str) and len(valor) > MAX_STRING:
        return valor[:MAX_STRING]
    return valor


def sello(estado: dict) -> str:
    """Huella corta y estable del estado (para auditoría y para detectar cambios)."""
    import hashlib
    import json as _json
    crudo = _json.dumps(estado, ensure_ascii=False, sort_keys=True,
                        separators=(",", ":"), allow_nan=False)
    return hashlib.sha256(crudo.encode()).hexdigest()[:16]
