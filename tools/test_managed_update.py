import json
import os
import secrets
import socket
from pathlib import Path
import tempfile
from unittest.mock import patch, Mock
import zipfile
from cryptography.hazmat.primitives.asymmetric import ec
from release_manifest import sign
from managed_update import install, rollback, state, checked_release, extract, lock, run_managed, start_checked

with tempfile.TemporaryDirectory(prefix='ng-updates-') as tmp:
    base=Path(tmp); root=base/'managed'; key=ec.generate_private_key(ec.SECP256R1())
    archive=base/'release.zip'
    def package(version, broken=False):
        with zipfile.ZipFile(archive,'w') as z:
            for p in Path('server').glob('*.py'):
                z.write(p,str(p))
            z.writestr('web/index.html','<!doctype html><title>Signed fixture</title>')
            if broken:
                z.writestr('server/broken.py','not valid python')
        return sign(archive,version,1,key)
    envelope=package('1.0.0')
    assert install(root,archive,envelope,key.public_key(),'0.0.0',1)=='1.0.0'
    assert checked_release(root,'1.0.0').exists()
    with socket.socket() as probe:
        probe.bind(('127.0.0.1',0)); port=probe.getsockname()[1]
    data=base/'startup-data';data.mkdir()
    env={k:v for k,v in os.environ.items() if k in ('PATH','SYSTEMROOT','WINDIR','TEMP','TMP','HOME')}
    env.update(DATA_DIR=str(data),PORT=str(port),NOVAGEST_DEMO_USERS='0',NOVAGEST_ADMIN_PASSWORD=secrets.token_urlsafe(32),PYTHONDONTWRITEBYTECODE='1')
    child=start_checked(root/'releases/1.0.0',env,f'http://127.0.0.1:{port}')
    try:
        assert child.poll() is None
        try: start_checked(root/'releases/1.0.0',env,f'http://127.0.0.1:{port}')
        except ValueError: pass
        else: raise AssertionError('Occupied port reused')
    finally:
        child.terminate();child.wait(timeout=10)

    envelope=package('1.1.0')
    with patch('managed_update.smoke',side_effect=RuntimeError('simulated startup failure')):
        try: install(root,archive,envelope,key.public_key(),'1.0.0',1)
        except RuntimeError: pass
        else: raise AssertionError('Bad candidate activated')
    assert state(root)['current']=='1.0.0'
    assert install(root,archive,envelope,key.public_key(),'1.0.0',1)=='1.1.0'
    assert rollback(root)=='1.0.0'
    with lock(root):
        try: rollback(root)
        except FileExistsError: pass
        else: raise AssertionError('Concurrent manager permitted')
    child=Mock();child.wait.return_value=0;child.poll.return_value=0
    with patch('managed_update.start_checked',side_effect=[RuntimeError('startup failed'),child]) as starts:
        assert run_managed(root,base/'data','https://localhost:8443') == 0
        assert starts.call_count == 2
    assert state(root)['current']=='1.1.0'
    assert rollback(root)=='1.0.0'
    (root/'releases/1.1.0/web/index.html').write_text('tampered')
    try: rollback(root)
    except ValueError: pass
    else: raise AssertionError('Tampered rollback accepted')
    for name in ('../escape','web/../../escape','web/COn.txt','web/a\\b','data/db','/web/evil'):
        with zipfile.ZipFile(archive,'w') as z: z.writestr(name,'bad')
        try: extract(archive,base/'invalid')
        except ValueError: pass
        else: raise AssertionError(name)
print('OK — signed install, isolated real DB smoke, failed activation preserves previous, verified rollback, lock and unsafe paths')
