#!/usr/bin/env python3
"""Valida el registro de excepciones de seguridad y su caducidad.

Una excepción sin responsable, control compensatorio o fecha de revisión es un
riesgo oculto. Una excepción caducada bloquea CI para forzar una decisión.
"""
from __future__ import annotations

import datetime as dt
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REGISTRO = ROOT / "security" / "excepciones_seguridad.json"
ID_RE = re.compile(r"^EXC-[A-Z0-9-]{3,}$")
ESTADOS = {"ACEPTADA", "EN_REVISION"}
CAMPOS = ("id", "titulo", "motivo", "control_compensatorio", "responsable",
          "fecha_alta", "fecha_revision", "estado", "referencias")


def fecha(valor: str, campo: str, errores: list[str]) -> dt.date | None:
    try:
        return dt.date.fromisoformat(str(valor))
    except (TypeError, ValueError):
        errores.append(f"{campo}: fecha inválida ({valor!r})")
        return None


def main() -> None:
    data = json.loads(REGISTRO.read_text(encoding="utf-8"))
    errores: list[str] = []
    avisos: list[str] = []
    if data.get("version") != 1:
        errores.append("version debe ser 1")
    excepciones = data.get("excepciones")
    if not isinstance(excepciones, list) or not excepciones:
        errores.append("excepciones debe ser una lista no vacía")
        excepciones = []

    hoy = dt.date.today()
    vistos: set[str] = set()
    for idx, exc in enumerate(excepciones, 1):
        if not isinstance(exc, dict):
            errores.append(f"#{idx}: no es un objeto")
            continue
        for campo in CAMPOS:
            if campo not in exc:
                errores.append(f"#{idx}: falta {campo}")
        ident = str(exc.get("id") or "")
        if not ID_RE.match(ident):
            errores.append(f"#{idx}: id inválido ({ident!r})")
        if ident in vistos:
            errores.append(f"id duplicado: {ident}")
        vistos.add(ident)
        for campo in ("titulo", "motivo", "control_compensatorio", "responsable"):
            if not str(exc.get(campo) or "").strip():
                errores.append(f"{ident}: {campo} vacío")
        estado = str(exc.get("estado") or "")
        if estado not in ESTADOS:
            errores.append(f"{ident}: estado inválido ({estado!r})")
        refs = exc.get("referencias")
        if not isinstance(refs, list) or not refs:
            errores.append(f"{ident}: referencias debe ser una lista no vacía")
        else:
            for ref in refs:
                if not (ROOT / str(ref)).exists():
                    errores.append(f"{ident}: referencia inexistente ({ref})")
        alta = fecha(exc.get("fecha_alta"), f"{ident}.fecha_alta", errores)
        revision = fecha(exc.get("fecha_revision"), f"{ident}.fecha_revision", errores)
        if alta and revision and revision < alta:
            errores.append(f"{ident}: fecha_revision anterior a fecha_alta")
        if revision:
            if revision < hoy:
                errores.append(f"{ident}: excepción caducada el {revision.isoformat()}; revísela o retírela")
            elif (revision - hoy).days <= 30:
                avisos.append(f"{ident}: revisión próxima el {revision.isoformat()}")

    for aviso in avisos:
        print(f"AVISO: {aviso}")
    if errores:
        for error in errores:
            print(f"ERROR: {error}")
        raise SystemExit(1)
    print(f"OK — {len(excepciones)} excepciones de seguridad vigentes, con responsable y control compensatorio")


if __name__ == "__main__":
    main()
