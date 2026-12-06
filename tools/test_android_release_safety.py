#!/usr/bin/env python3
"""Guards against exposing demo passwords in the Play/release login screen."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
source = (ROOT / "app/src/main/java/com/novagest/inventario/ui/auth/Auth.kt").read_text(encoding="utf-8")
card = source.index('Text("Cuentas de demostración')
guard = source.rfind("if (BuildConfig.DEBUG)", 0, card)
assert guard >= 0, "el panel de credenciales demo debe estar tras BuildConfig.DEBUG"
opening = source.index("{", guard)
depth = 0
closing = None
for index in range(opening, len(source)):
    char = source[index]
    if char == "{":
        depth += 1
    elif char == "}":
        depth -= 1
        if depth == 0:
            closing = index
            break
assert closing is not None and card < closing, "la tarjeta completa de demos debe quedar solo en debug"
block = source[opening:closing]
for credential in ("Admin123!", "Jefe123!", "Eco123!", "Alma123!", "Super123!!", "Contador123!", "Auditor123!", "Vende123!!"):
    assert credential in block, f"credencial de demo no aislada por el guard: {credential}"
assert len(re.findall(r'if\s*\(BuildConfig\.DEBUG\)', source[:card])) >= 1
print("OK — credenciales de demo y su tarjeta solo se renderizan en builds debug")
