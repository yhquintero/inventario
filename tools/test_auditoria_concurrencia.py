#!/usr/bin/env python3
"""Regresión: procesos independientes escriben sobre la misma SQLite temporal."""
import os
import pathlib
import sqlite3
import subprocess
import sys
import tempfile

root = pathlib.Path(__file__).resolve().parent.parent
with tempfile.TemporaryDirectory(prefix="ng-audit-concurrent-") as directory:
    env = {**os.environ, "DATA_DIR": directory, "PYTHONPATH": str(root)}
    db = sqlite3.connect(pathlib.Path(directory) / "novagest.db")
    db.execute("CREATE TABLE audit(id INTEGER PRIMARY KEY, ts INTEGER, user TEXT, action TEXT, details TEXT, ip TEXT, prev TEXT, hash TEXT)")
    db.commit()
    db.close()
    code = """from server import novagest_server as s
import sys
for i in range(150): s.audit(sys.argv[1], 'TEST', str(i))
s.CON.close()
"""
    workers = [subprocess.Popen([sys.executable, "-c", code, str(i)], env=env, cwd=root, stdout=subprocess.PIPE, stderr=subprocess.PIPE) for i in range(4)]
    for worker in workers:
        out, err = worker.communicate(timeout=90)
        if worker.returncode:
            raise AssertionError(f"writer failed: {out!r} {err!r}")
    verify = """from server import novagest_server as s
r=s.verificar_auditoria()
assert r['ok'] and r['checked']==600, r
print('OK: 600 eventos de cuatro procesos encadenados')
"""
    subprocess.run([sys.executable, "-c", verify], env=env, cwd=root, check=True, timeout=30)
