#!/usr/bin/env python3
"""Migración de auditoría en SQLite temporal, sin tocar instalaciones reales."""
import os, pathlib, subprocess, sys, tempfile
root = pathlib.Path(__file__).resolve().parent.parent
with tempfile.TemporaryDirectory(prefix="ng-migration-") as tmp:
    code = '''from server import novagest_server as s
s.CON.execute("CREATE TABLE audit(id INTEGER PRIMARY KEY, ts INTEGER, user TEXT, action TEXT, details TEXT, ip TEXT, prev TEXT, hash TEXT)")
s.CON.executemany("INSERT INTO audit(id,ts,user,action) VALUES(?,?,?,?)", [(1,1,"u","a"),(2,2,"u","b")]); s.CON.commit()
assert s.encadenar_auditoria() == 0
assert s.encadenar_auditoria(True) == 2
assert s.verificar_auditoria()["ok"]
assert s.encadenar_auditoria() == 0
s.CON.execute("UPDATE audit SET hash=NULL WHERE id=1"); s.CON.commit()
before = [tuple(x) for x in s.CON.execute("SELECT * FROM audit ORDER BY id")]
assert s.encadenar_auditoria() == 0
assert before == [tuple(x) for x in s.CON.execute("SELECT * FROM audit ORDER BY id")]
assert not s.verificar_auditoria()["ok"]
print("OK: legacy completo migra; cadena mixta se conserva sin modificar")
'''
    subprocess.run([sys.executable, '-c', code], cwd=root, env={**os.environ, 'DATA_DIR':tmp, 'PYTHONPATH':str(root)}, check=True)
