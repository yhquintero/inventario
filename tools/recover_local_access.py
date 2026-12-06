#!/usr/bin/env python3
"""Recuperación por la API normal: sin modificar SQLite ni omitir licencia, rol o 2FA."""
import argparse
import getpass
import json
import ssl
import urllib.request
import urllib.error
from urllib.parse import urlsplit
from diagnose_runtime import NoRedirect


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', required=True, help='Origen real del servidor en este equipo')
    parser.add_argument('--ca', help='CA PEM confiable para HTTPS')
    args = parser.parse_args()
    origin = urlsplit(args.url)
    if origin.hostname not in ('localhost','127.0.0.1','::1') or origin.scheme not in ('http','https') or origin.username or origin.password or origin.path not in ('','/') or origin.query or origin.fragment:
        parser.error('Solo se acepta un origen loopback sin credenciales ni ruta.')
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=args.ca)))
    token = None
    def request(path, body=None):
        headers = {'X-CP':'1', 'X-CP-Client':'android', 'Content-Type':'application/json'}
        if token: headers['Authorization']='Bearer '+token
        req=urllib.request.Request(args.url.rstrip('/')+'/api'+path, headers=headers, data=json.dumps(body).encode() if body is not None else None)
        try:
            with opener.open(req, timeout=15) as response: return json.loads(response.read(256*1024))
        except urllib.error.HTTPError as error:
            raise RuntimeError(f'HTTP {error.code}: operación rechazada. Si es 423 al activar, actualiza y reinicia el servidor; si es 401/403 revisa credenciales, rol y 2FA.') from None
    try:
        license_status=request('/license/status')
        if not license_status.get('valid'):
            print('La API no confirma licencia válida. Se verificará y activará la clave sin mostrarla.')
            key=getpass.getpass('Licencia (oculta): ')
            if not request('/license/verify', {'key':key}).get('valid'):
                raise RuntimeError('Licencia rechazada: no se realizará ninguna reapertura.')
            request('/license/activate', {'key':key,'device_id':'local-recovery'})
            del key
        if not request('/license/status').get('valid'):
            raise RuntimeError('Activación no confirmada; operación detenida.')
        print('Licencia válida confirmada por el servidor. Mantenimiento todavía no modificado.')
        body={'username':input('Administrador: ').strip(), 'password':getpass.getpass('Contraseña: '), 'useChallenge':True}
        login=request('/login', body)
        if login.get('need2fa'):
            code=getpass.getpass('Código 2FA o recuperación: ')
            login=request('/login', {'challengeId':login['challengeId'],'code':code}) if login.get('challengeId') else request('/login', {**body,'code':code})
        body.clear()
        token=login.get('token')
        if not token or login.get('user',{}).get('role')!='ADMINISTRADOR':
            raise RuntimeError('Se requiere sesión de Administrador válida.')
        status=request('/operations/status')
        if not status.get('maintenance',{}).get('enabled'):
            print('Mantenimiento ya inactivo. Puedes volver al acceso Web.'); return 0
        print('Antes de reabrir, comprueba copias, dispositivos y cambios pendientes. No se sincronizan ni borran datos desde esta herramienta.')
        reason=input('Motivo de reapertura (se audita): ').strip()
        if not reason or input('Escribe REABRIR para confirmar: ')!='REABRIR':
            print('Cancelado; mantenimiento conservado.'); return 1
        result=request('/operations/maintenance', {'enabled':False,'reason':'Recuperación local: '+reason})
        if result.get('maintenance',{}).get('enabled') != 0 and result.get('maintenance',{}).get('enabled') is not False:
            raise RuntimeError('No se confirmó reapertura; revisar estado.')
        print('Reapertura confirmada y auditada. Entra en la Web y revisa pendientes.'); return 0
    except (OSError, ValueError, RuntimeError) as error:
        print(str(error)); return 2
    finally:
        if token:
            try: request('/logout', {})
            except (OSError, ValueError, RuntimeError): pass

if __name__=='__main__':
    raise SystemExit(main())
