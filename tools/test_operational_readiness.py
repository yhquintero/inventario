"""Synthetic local load + encrypted backup/read drill. Never opens production data."""
import concurrent.futures
import json
import os
from pathlib import Path
import secrets
import statistics
import sys
import tempfile
import threading
import time
import urllib.request

with tempfile.TemporaryDirectory(prefix='ng-readiness-') as directory:
    os.environ.update(DATA_DIR=directory, NOVAGEST_DEMO_USERS='0', NOVAGEST_ADMIN_PASSWORD=secrets.token_urlsafe(32), REQUIRE_ADMIN_TOTP='0')
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'))
    import novagest_server as s
    s.init_db()
    state = {'products':[{'id':str(i),'name':'SYNTHETIC '+str(i)} for i in range(1000)],'movements':[]}
    s.q('UPDATE app_state SET data=?,version=1 WHERE id=1',(json.dumps(state),))
    class Quiet(s.Api):
        def log_message(self,*args): pass
    server = s.ThreadingHTTPServer(('127.0.0.1',0), Quiet)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    def probe(_):
        start=time.perf_counter()
        with urllib.request.urlopen(f'http://127.0.0.1:{server.server_port}/api/health',timeout=10) as response:
            assert json.load(response)['ok']
        return (time.perf_counter()-start)*1000
    try:
        start=time.perf_counter()
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            timings=list(pool.map(probe,range(100)))
        elapsed=time.perf_counter()-start
        start=time.perf_counter()
        name=s.make_backup('readiness','synthetic-test')
        decoded=s.read_backup(name)
        assert decoded['state']==state and decoded['version']==1
        recovery=time.perf_counter()-start
        report={'scope':'Synthetic local health HTTP and encrypted backup roundtrip; NOT production RTO/RPO',
                'requests':100,'workers':4,'errors':0,'p50Ms':statistics.median(timings),
                'p95Ms':sorted(timings)[94],'requestsPerSecond':100/elapsed,
                'backupRoundtripSeconds':recovery,'syntheticProducts':1000}
        output=Path('artifacts/readiness');output.mkdir(parents=True,exist_ok=True)
        (output/'report.json').write_text(json.dumps(report,indent=2))
        assert report['p95Ms'] < 2000, report
        assert recovery < 30, report
        print(json.dumps(report,indent=2))
    finally:
        server.shutdown();server.server_close();s.CON.close()
