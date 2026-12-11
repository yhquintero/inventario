#!/usr/bin/env python3
"""Prueba el purgador de secretos sobre un repositorio Git sintético.

No usa el repositorio real ni el remoto: crea commits con `.env` y una base
SQLite ficticia, ejecuta el modo simulacro y comprueba que las rutas secretas
desaparecen del clon reescrito y que los archivos normales sobreviven.
"""
from __future__ import annotations

import importlib.util
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("ng_purga", ROOT / "tools" / "purgar_historial_secretos.py")
purga = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(purga)


def git(repo: Path, *args: str) -> None:
    subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True, text=True)


def main() -> None:
    with tempfile.TemporaryDirectory(prefix="ng-purga-sintetica-") as tmp:
        repo = Path(tmp) / "repo"
        repo.mkdir()
        git(repo, "init", "-q")
        git(repo, "config", "user.email", "prueba@example.invalid")
        git(repo, "config", "user.name", "Prueba")
        (repo / "README.md").write_text("contenido normal\n", encoding="utf-8")
        git(repo, "add", "README.md")
        git(repo, "commit", "-qm", "normal")
        (repo / ".env").write_text("TOKEN=ficticio\n", encoding="utf-8")
        git(repo, "add", ".env")
        git(repo, "commit", "-qm", "env ficticio")
        (repo / "server" / "data").mkdir(parents=True)
        (repo / "server" / "data" / "novagest.db").write_bytes(b"SQLite format 3\x00ficticio")
        git(repo, "add", "server/data/novagest.db")
        git(repo, "commit", "-qm", "db ficticia")

        resultado = purga.simulate(repo)
        assert resultado["ok"] is True, resultado
        retiradas = set(resultado["rutas_retiradas"])
        assert ".env" in retiradas, retiradas
        assert "server/data/novagest.db" in retiradas, retiradas
        assert not resultado["rutas_restantes"], resultado

        # El archivo normal no se toca en una copia sin secretos.
        normal = Path(tmp) / "normal"
        normal.mkdir()
        git(normal, "init", "-q")
        git(normal, "config", "user.email", "prueba@example.invalid")
        git(normal, "config", "user.name", "Prueba")
        (normal / "README.md").write_text("contenido normal\n", encoding="utf-8")
        git(normal, "add", "README.md")
        git(normal, "commit", "-qm", "normal")
        limpio = purga.simulate(normal)
        assert limpio["ok"] is True and not limpio["antes"], limpio

        try:
            purga.apply(normal, "")
        except SystemExit as exc:
            assert "PURGAR" in str(exc), exc
        else:  # pragma: no cover
            raise AssertionError("apply sin confirmación debió abortar")

    print("OK — purgador de secretos: simulación elimina .env y bases, conserva archivos normales")


if __name__ == "__main__":
    main()
