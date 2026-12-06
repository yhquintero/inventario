"""Isolated HTTP fixture for browser access tests. Never starts against user data."""
import os, sys, tempfile, json, threading
from pathlib import Path
with tempfile.TemporaryDirectory(prefix='ng-access-e2e-') as tmp:
    os.environ.update(DATA_DIR=tmp,NOVAGEST_DEMO_USERS='1',REQUIRE_ADMIN_TOTP='1',SSL_AUTO_ECC='0')
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'))
    try:
        import novagest_server as s
    except Exception as e:  # nunca imprimir credenciales: solo la causa
        print(f"FIXTURE-ERROR {type(e).__name__}: {e}", file=sys.stderr, flush=True)
        raise
    s.init_db()
    user=s.q("SELECT * FROM users WHERE role='ADMINISTRADOR' LIMIT 1",one=True)
    password='Fictional-E2E-2026!'; secret='JBSWY3DPEHPK3PXP'
    s.q('UPDATE users SET pw_hash=?,totp_enabled=1,totp_secret=?,totp_last=0 WHERE id=?',(s.hash_pw(password),secret,user['id']))
    s.q("UPDATE operation_control SET enabled=1,reason='E2E isolated fixture' WHERE id=1")
    key=s.create_license_token(s.generate_license_payload())
    httpd=s.ThreadingHTTPServer(('127.0.0.1',0),s.Api)
    threading.Thread(target=httpd.serve_forever,daemon=True).start()
    print('FIXTURE '+json.dumps({'url':f'http://127.0.0.1:{httpd.server_port}','key':key,'username':user['username'],'password':password,'code':s.totp_at(secret,int(s.time.time()//30))}),flush=True)
    try: sys.stdin.readline()
    finally: httpd.shutdown();httpd.server_close();s.CON.close()
