#!/usr/bin/env python3
"""Purga secretos del historial Git sin tocar el remoto por accidente.

Modos:
  --simulacro (por defecto)  clona el repositorio en un directorio temporal,
                             reescribe el clon y verifica que no queden secretos.
  --aplicar                  exige --confirmar PURGAR y reescribe el repositorio
                             actual (antes crea un bundle de respaldo). El
                             force-push al remoto sigue siendo una acción manual.

Nunca imprime valores de secretos: solo rutas y recuentos.
"""
from __future__ import annotations

import argparse
import fnmatch
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

SECRET_PATHS = (
    ".env",
    "keystore.properties",
    "server/data/novagest.db",
    "tools/data/novagest.db",
    "server/data/novagest-fin-ecc.key",
    "tools/data/novagest-fin-ecc.key",
)
SECRET_GLOBS = ("*.key", "*.db", "*.jks", "*.p12", "*.keystore")
ALLOWED = {
    ".env.example",
    "server/license_public_keys.pem",
}


def run(cmd: list[str], cwd: Path, check: bool = True) -> subprocess.CompletedProcess[str]:
    env = dict(os.environ)
    # El ejecutable instalado por pip puede no estar en PATH.
    extra = [
        Path.home() / ".local" / "bin",
        Path.home() / "AppData" / "Roaming" / "Python" / "Python312" / "Scripts",
    ]
    for scripts in extra:
        if scripts.is_dir():
            env["PATH"] = f"{scripts}{os.pathsep}{env.get('PATH', '')}"
    res = subprocess.run(cmd, cwd=str(cwd), text=True, capture_output=True, env=env)
    if check and res.returncode != 0:
        raise SystemExit(f"Falló: {' '.join(cmd)}\n{res.stdout}\n{res.stderr}")
    return res


def is_secret(path: str) -> bool:
    normal = path.replace("\\", "/")
    while normal.startswith("./"):
        normal = normal[2:]
    normal = normal.lstrip("/")
    if normal in ALLOWED or normal.startswith("venv/"):
        return False
    if normal in SECRET_PATHS:
        return True
    return any(fnmatch.fnmatch(normal, pattern) for pattern in SECRET_GLOBS)


def secret_paths_in_history(repo: Path) -> list[str]:
    res = run(["git", "log", "--all", "--pretty=format:", "--name-only"], repo)
    paths = {line.strip() for line in res.stdout.splitlines() if line.strip()}
    return sorted(path for path in paths if is_secret(path))


def filter_repo(repo: Path, paths: list[str]) -> None:
    cmd = ["git", "filter-repo", "--force", "--invert-paths"]
    for path in paths:
        cmd += ["--path", path]
    run(cmd, repo)


def clone_mirror(repo: Path, target: Path) -> None:
    # Sin --no-local: en Windows el empaquetado completo puede agotar memoria;
    # la clonación local reutiliza objetos y filter-repo solo reescribe el clon.
    run(["git", "clone", "--mirror", str(repo), str(target)], target.parent)


def remote_url(repo: Path) -> str:
    res = run(["git", "remote", "get-url", "origin"], repo, check=False)
    return res.stdout.strip() if res.returncode == 0 else ""


def simulate(repo: Path) -> dict:
    before = secret_paths_in_history(repo)
    if not before:
        return {"modo": "simulacro", "antes": [], "despues": [], "ok": True,
                "nota": "No hay rutas secretas en el historial analizado."}
    with tempfile.TemporaryDirectory(prefix="novagest-purga-") as tmp:
        mirror = Path(tmp) / "repo.git"
        clone_mirror(repo, mirror)
        filter_repo(mirror, before)
        after = secret_paths_in_history(mirror)
    return {
        "modo": "simulacro",
        "rutas_retiradas": before,
        "rutas_restantes": after,
        "ok": not after,
    }


def apply(repo: Path, confirm: str) -> dict:
    if confirm != "PURGAR":
        raise SystemExit("Para reescribir el repositorio use --confirmar PURGAR")
    if run(["git", "status", "--porcelain"], repo).stdout.strip():
        raise SystemExit("El árbol de trabajo debe estar limpio antes de purgar el historial.")
    before = secret_paths_in_history(repo)
    if not before:
        return {"modo": "aplicar", "antes": [], "despues": [], "ok": True}
    origin = remote_url(repo)
    backup = repo.parent / f"novagest-respaldo-antes-purga-{os.getpid()}.bundle"
    run(["git", "bundle", "create", str(backup), "--all"], repo)
    filter_repo(repo, before)
    if origin:
        run(["git", "remote", "add", "origin", origin], repo, check=False)
    after = secret_paths_in_history(repo)
    return {
        "modo": "aplicar",
        "rutas_retiradas": before,
        "rutas_restantes": after,
        "respaldo": str(backup),
        "origin": origin,
        "ok": not after,
        "siguiente": "Revise el bundle, rote las credenciales y haga force-push coordinado con --force-with-lease.",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", default=str(Path(__file__).resolve().parents[1]))
    parser.add_argument("--aplicar", action="store_true")
    parser.add_argument("--confirmar", default="")
    args = parser.parse_args()
    repo = Path(args.repo).resolve()
    if not (repo / ".git").exists() and not (repo / "HEAD").exists():
        raise SystemExit(f"No parece un repositorio Git: {repo}")
    result = apply(repo, args.confirmar) if args.aplicar else simulate(repo)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
