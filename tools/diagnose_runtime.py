#!/usr/bin/env python3
"""Read-only comparison of the local server sources and a running NovaGest API."""
import argparse
import hashlib
import json
import ssl
import urllib.request
import urllib.error
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
REQUIRED = {'reset-preview', 'reset-totp', 'critical-approvals'}


def local_fingerprint():
    digest = hashlib.sha256()
    for path in sorted((ROOT / 'server').glob('*.py')):
        digest.update(path.name.encode())
        digest.update(path.read_bytes())
    return digest.hexdigest()


def diagnose(health, local):
    if not isinstance(health, dict) or health.get('app') != 'NovaGest':
        return 'WRONG_SERVICE', 'El puerto no responde como NovaGest. No detenga procesos sin identificarlos.'
    capabilities = health.get('capabilities')
    if not isinstance(capabilities, list) or not all(isinstance(item, str) for item in capabilities) or not REQUIRED.issubset(capabilities):
        return 'OLD_API', 'Esta API no declara el vaciado protegido actual. Actualice y reinicie el servidor, no solo la Web.'
    if health.get('restartRequired'):
        return 'RESTART_REQUIRED', 'Los archivos cambiaron después del arranque. Guarde el trabajo y reinicie desde el Panel.'
    if not health.get('codeFingerprint'):
        return 'UNVERIFIED_BUILD', 'La API tiene rutas de vaciado, pero aún no permite identificar su revisión. Actualice el servidor completo.'
    if health['codeFingerprint'] != local:
        return 'DIFFERENT_BUILD', 'La API ejecuta otra revisión o carpeta. Compruebe qué instancia ocupa el puerto antes de reiniciar.'
    return 'MATCH', 'La API coincide con los archivos de esta carpeta y declara las funciones de vaciado.'


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='https://localhost:8443')
    parser.add_argument('--ca', type=Path, help='CA PEM de confianza, si no está instalada en el sistema')
    args = parser.parse_args()
    url = urlsplit(args.url)
    if url.scheme not in ('http', 'https') or not url.netloc or url.username or url.password or url.query or url.fragment or url.path not in ('', '/'):
        parser.error('Indique solo el origen, sin credenciales, ruta, consulta ni fragmento.')
    if url.scheme != 'https' and url.hostname not in ('localhost','127.0.0.1','::1'):
        parser.error('HTTP solo está permitido para diagnóstico loopback.')
    context = ssl.create_default_context(cafile=str(args.ca) if args.ca else None)
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=context))
    try:
        with opener.open(args.url.rstrip('/') + '/api/health', timeout=10) as response:
            raw = response.read(256 * 1024 + 1)
        if len(raw) > 256 * 1024:
            raise ValueError('Respuesta excesiva')
        health = json.loads(raw)
        code, message = diagnose(health, local_fingerprint())
    except (OSError, ValueError, urllib.error.URLError) as error:
        print('NO_VERIFICADO:', str(error))
        print('Revise puerto/conexión y confianza en la CA. No se desactiva la verificación TLS.')
        return 2
    print(code + ': ' + message)
    print('Instancia:', health.get('instanceId','sin identificador'), '| versión declarada:', health.get('version','desconocida'))
    print('Renovación durante mantenimiento:', 'compatible' if 'license-maintenance-recovery' in health.get('capabilities', []) else 'NO CONFIRMADA: actualizar y reiniciar servidor')
    print('Reloj del servidor (Unix):', health.get('time', 'desconocido'))
    for path, fields in (('/api/license/status', ('valid','expiresAt','daysLeft')), ('/api/maintenance/status', ('enabled',))):
        try:
            with opener.open(args.url.rstrip('/') + path, timeout=10) as response:
                status = json.loads(response.read(256 * 1024))
            print(path, {field: status.get(field) for field in fields})
        except (OSError, ValueError):
            print(path, 'NO VERIFICADO')
    print('Este diagnóstico no borra datos, no envía credenciales y no detiene procesos.')
    return 0 if code == 'MATCH' else 1


if __name__ == '__main__':
    raise SystemExit(main())
