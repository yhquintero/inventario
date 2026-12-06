#!/usr/bin/env python3
"""Offline signed releases, isolated smoke test and atomic activation. No in-place DB migration."""
import argparse
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import secrets
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import ssl
import socket
import urllib.request
from urllib.parse import urlsplit
from diagnose_runtime import NoRedirect
import zipfile
from cryptography.hazmat.primitives import serialization
from release_manifest import verify, version_tuple

MAX_BYTES = 256 * 1024 * 1024


@contextmanager
def lock(root):
    root.mkdir(parents=True, exist_ok=True)
    path = root / '.manager-lock'
    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    try:
        os.close(fd)
        yield
    finally:
        path.unlink()


def atomic_json(path, value):
    temp = path.with_suffix('.tmp')
    with temp.open('w', encoding='utf8') as stream:
        json.dump(value, stream, indent=2)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temp, path)


def extract(archive, destination):
    """Strict portable paths; bounded files; no data, secrets, links or special files."""
    with zipfile.ZipFile(archive) as z:
        entries = z.infolist()
        if len(entries) > 10000 or sum(i.file_size for i in entries) > MAX_BYTES:
            raise ValueError('Archive exceeds limits')
        seen = set()
        for entry in entries:
            p = PurePosixPath(entry.filename)
            mode = entry.external_attr >> 16
            if (not p.parts or p.is_absolute() or any(x in ('.', '..') for x in entry.filename.split('/'))
                    or '\\' in entry.filename or ':' in entry.filename
                    or any(x.startswith('.') or x == '__pycache__' or x.endswith((' ', '.')) for x in p.parts)
                    or p.suffix.lower() in ('.pyc', '.pyo', '.pem', '.key', '.db')
                    or p.parts[0] not in ('server', 'web', 'tools', 'requirements.txt')
                    or any(x.upper().split('.')[0] in {'CON','PRN','AUX','NUL',*[f'COM{i}' for i in range(10)],*[f'LPT{i}' for i in range(10)]} for x in p.parts)
                    or (stat.S_IFMT(mode) not in (0, stat.S_IFREG, stat.S_IFDIR))):
                raise ValueError('Unsafe archive path/type: ' + entry.filename)
            key = str(p).casefold()
            if key in seen:
                raise ValueError('Duplicate archive path')
            seen.add(key)
        for entry in entries:
            target = destination.joinpath(*PurePosixPath(entry.filename).parts)
            if entry.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                with z.open(entry) as src, target.open('xb') as dst:
                    shutil.copyfileobj(src, dst)
    if not (destination / 'server/novagest_server.py').is_file() or not (destination / 'web/index.html').is_file():
        raise ValueError('Missing server or Web entry point')


def inventory(folder):
    return {str(p.relative_to(folder)).replace('\\', '/'): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(folder.rglob('*')) if p.is_file()}


def smoke(folder):
    # Only signed code is executed. Disposable DB, no inherited deployment secrets.
    with tempfile.TemporaryDirectory(prefix='ng-update-probe-') as data:
        env = {k: v for k, v in os.environ.items() if k in ('PATH','SYSTEMROOT','WINDIR','TEMP','TMP','HOME')}
        env.update(DATA_DIR=data, NOVAGEST_DEMO_USERS='0', NOVAGEST_ADMIN_PASSWORD=secrets.token_urlsafe(32), PYTHONDONTWRITEBYTECODE='1')
        subprocess.run([sys.executable, '-B', '-c',
                        "import sys;sys.path.insert(0,'server');import novagest_server as s;s.init_db();s.migrate_state();assert s.q('PRAGMA integrity_check',one=True)[0]=='ok';s.CON.close()"],
                       cwd=folder, env=env, check=True, timeout=60, stdout=subprocess.DEVNULL)


def state(root):
    path = root / 'active.json'
    return json.loads(path.read_text()) if path.exists() else {'current': None, 'previous': None}


def checked_release(root, version):
    version_tuple(version)
    folder = root / 'releases' / version
    expected = json.loads((root / 'records' / (version + '.json')).read_text())
    if inventory(folder) != expected['files']:
        raise ValueError('Installed release changed; refusing to run/rollback')
    return folder


def install(root, archive, envelope, key, current, schema):
    if (root / '.git').exists():
        raise ValueError('Use a separate managed installation, never a Git checkout')
    if archive.stat().st_size > MAX_BYTES:
        raise ValueError('Archive exceeds compressed size limit')
    with lock(root):
        old = state(root)
        if old['current'] and old['current'] != current:
            raise ValueError('Installed version differs from --current')
        if old['current']:
            record = json.loads((root / 'records' / (old['current'] + '.json')).read_text())
            if record['manifest']['schema'] != schema:
                raise ValueError('Automatic activation only supports the same schema; migrate separately with a verified backup')
        # Copy before verification to prevent changing the source between verify and extract.
        with tempfile.TemporaryDirectory(prefix='stage-', dir=root) as stage:
            stage = Path(stage)
            artifact = stage / archive.name
            shutil.copyfile(archive, artifact)
            signed = verify(envelope, artifact, key, current, schema)
            version = signed['version']
            destination = root / 'releases' / version
            if destination.exists():
                raise ValueError('Release already staged; use a new version')
            candidate = stage / 'candidate'
            candidate.mkdir()
            extract(artifact, candidate)
            smoke(candidate)  # failure leaves the old active pointer untouched
            files = inventory(candidate)
            destination.parent.mkdir(exist_ok=True)
            (root / 'records').mkdir(exist_ok=True)
            candidate.rename(destination)
            atomic_json(root / 'records' / (version + '.json'), {'manifest': signed, 'files': files})
            atomic_json(root / 'active.json', {'current': version, 'previous': old['current']})
            return version


def rollback(root):
    with lock(root):
        old = state(root)
        if not old['previous']:
            raise ValueError('No previous managed release')
        folder = checked_release(root, old['previous'])
        smoke(folder)
        atomic_json(root / 'active.json', {'current': old['previous'], 'previous': old['current']})
        return old['previous']


def code_fingerprint(folder):
    digest = hashlib.sha256()
    for path in sorted((folder/'server').glob('*.py')):
        digest.update(path.name.encode())
        digest.update(path.read_bytes())
    return digest.hexdigest()


def start_checked(folder, env, url, ca=None, timeout=30):
    """Verify the child against its code fingerprint, without disabling TLS."""
    parsed = urlsplit(url)
    if parsed.hostname not in ('localhost','127.0.0.1','::1') or parsed.scheme not in ('http','https') or parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path not in ('','/'):
        raise ValueError('Managed startup health URL must be a loopback origin without credentials')
    port = parsed.port or (443 if parsed.scheme == 'https' else 80)
    if int(env.get('PORT','8080')) != port:
        raise ValueError('Health URL port must match the server PORT environment variable')
    try:
        with socket.create_connection((parsed.hostname,port),timeout=1):
            raise ValueError('Port already occupied; refusing to reuse another process')
    except OSError:
        pass
    opener = urllib.request.build_opener(NoRedirect(),urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=ca)))
    expected = code_fingerprint(folder)
    child = subprocess.Popen([sys.executable,'-B','server/novagest_server.py'],cwd=folder,env=env)
    try:
        deadline = time.monotonic()+timeout
        while time.monotonic() < deadline and child.poll() is None:
            try:
                with opener.open(url.rstrip('/')+'/api/health',timeout=2) as response:
                    health=json.loads(response.read(256*1024))
                if health.get('ok') and health.get('app') == 'NovaGest' and health.get('codeFingerprint') == expected and not health.get('restartRequired') and child.poll() is None:
                    return child
            except (OSError, ValueError):
                pass
            time.sleep(.25)
        raise RuntimeError('Managed server failed the startup health check')
    except BaseException:
        if child.poll() is None:
            child.terminate()
            try: child.wait(timeout=10)
            except subprocess.TimeoutExpired: child.kill(); child.wait()
        raise


def run_managed(root, data, url, ca=None):
    with lock(root):
        active = state(root)
        folder = checked_release(root,active['current'])
        env = {**os.environ,'DATA_DIR':str(data),'PYTHONDONTWRITEBYTECODE':'1'}
        try:
            child = start_checked(folder,env,url,ca)
        except RuntimeError:
            # Startup failure only: never restore/overwrite the operational database.
            if not active['previous']:
                raise
            previous = checked_release(root,active['previous'])
            smoke(previous)
            child = start_checked(previous,env,url,ca)
            atomic_json(root/'active.json',{'current':active['previous'],'previous':active['current']})
            print('Startup failed; previous code restarted and health verified.',flush=True)
        try:
            return child.wait()
        finally:
            if child.poll() is None:
                child.terminate()
                try: child.wait(timeout=10)
                except subprocess.TimeoutExpired: child.kill(); child.wait()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('mode', choices=['install','rollback','run'])
    p.add_argument('--root', type=Path, required=True)
    p.add_argument('--artifact', type=Path)
    p.add_argument('--manifest', type=Path)
    p.add_argument('--key', type=Path, help='Pinned release public key, provisioned out of band')
    p.add_argument('--current')
    p.add_argument('--health-url', help='run: loopback health origin matching PORT, HTTPS recommended')
    p.add_argument('--ca', help='Trusted PEM CA for managed startup')
    p.add_argument('--schema', type=int)
    p.add_argument('--data', type=Path, help='Existing shared data directory, outside releases')
    a = p.parse_args()
    root = a.root.resolve()
    if a.mode == 'install':
        if not all((a.artifact,a.manifest,a.key,a.current,a.schema)):
            p.error('install requires artifact, manifest, key, current and schema')
        print('Activated:', install(root, a.artifact.resolve(), json.loads(a.manifest.read_text()), serialization.load_pem_public_key(a.key.read_bytes()), a.current, a.schema))
    elif a.mode == 'rollback':
        print('Rolled back code:', rollback(root))
    else:
        if not a.data or not a.data.resolve().is_dir() or root == a.data.resolve() or root in a.data.resolve().parents:
            p.error('--data must be an existing directory outside the managed installation')
        if not a.health_url:
            p.error('run requires --health-url matching PORT')
        raise SystemExit(run_managed(root,a.data.resolve(),a.health_url,a.ca))


if __name__ == '__main__':
    main()
