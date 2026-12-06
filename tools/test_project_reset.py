"""Reset only a temporary DB. Never touches production data."""
import os
import sys
import tempfile
import json
from pathlib import Path
from unittest.mock import patch

with tempfile.TemporaryDirectory(prefix='ng-reset-test-') as tmp:
    os.environ.update(DATA_DIR=tmp, NOVAGEST_DEMO_USERS='1', REQUIRE_ADMIN_TOTP='0')
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'server'))
    import novagest_server as s
    s.init_db()
    state = {'products': [{'id': 'p1', 'name': 'Prueba'}], 'movements': [], 'settings': {'businessName': 'TEST'}, 'warehouses': []}
    s.q('UPDATE app_state SET version=7,data=? WHERE id=1', (json.dumps(state),))
    admin = s.q("SELECT * FROM users WHERE role='ADMINISTRADOR' LIMIT 1", one=True)
    password, secret = 'Reset-test-Only-2026!', 'JBSWY3DPEHPK3PXP'
    s.q('UPDATE users SET pw_hash=?,totp_enabled=1,totp_secret=?,totp_last=0 WHERE id=?', (s.hash_pw(password), secret, admin['id']))
    s.q("INSERT INTO users(username,display_name,role,active) VALUES('approver-test','Second admin','ADMINISTRADOR',1)")
    users = [dict(r) for r in s.q('SELECT * FROM users')]
    class H:
        def __init__(self, body): self.payload = body
        def body(self, **kw): return self.payload
        def err(self, code, text): self.status, self.result = code, {'error': text}
        def send_json(self, code, data, **kw): self.status, self.result = code, data
        def ip(self): return '127.0.0.1'
    user = {'role': 'ADMINISTRADOR', 'username': admin['username'], 'display_name': 'Admin'}
    def run(body, role='ADMINISTRADOR'):
        s.q('UPDATE users SET totp_last=0 WHERE id=?', (admin['id'],))
        h = H(body)
        s.reset_project(h, {**user, 'role': role}, '')
        return h
    payload = {'confirmation': 'VACIAR PROYECTO', 'version': 7, 'password': password, 'code': s.totp_at(secret, int(s.time.time() // 30)), 'previewId': s.reset_preview()['previewId']}
    s.q("INSERT INTO critical_requests(id,kind,target,label,requester,approver,expires) VALUES(?,?,?,?,?,?,?)", ('reset-test', 'reset', payload['previewId'], 'Test only', admin['username'], 'approver-test', s.now()+1800))
    payload['approvalId'] = 'reset-test'
    assert s.reset_preview()['counts']['products'] == 1
    assert run({**payload, 'password': 'wrong'}).status == 403
    assert run({**payload, 'code': '000000'}).status == 403
    assert run(payload, 'JEFE').status == 403
    assert run({**payload, 'confirmation': 'no'}).status == 400
    assert run({**payload, 'version': 6}).status == 409
    with patch.object(s, 'make_backup', side_effect=OSError('disk full')):
        assert run(payload).status == 503
    assert json.loads(s.q('SELECT data FROM app_state WHERE id=1', one=True)['data']) == state
    def race(*args):
        s.q('UPDATE app_state SET version=8 WHERE id=1')
        return 'fake'
    with patch.object(s, 'make_backup', side_effect=race), patch.object(s, 'read_backup', return_value={'version': 8}):
        assert run(payload).status == 409
    s.q('UPDATE app_state SET version=7 WHERE id=1')
    h = run(payload)
    assert h.status == 200, h.result
    assert s.q("SELECT consumed FROM critical_requests WHERE id='reset-test'",one=True)['consumed'] == 1
    row = s.q('SELECT * FROM app_state WHERE id=1', one=True)
    clean = json.loads(row['data'])
    assert clean['products'] == [] and clean['movements'] == [] and clean['resetEpoch']
    assert len(clean['warehouses']) == 1
    assert [{k:v for k,v in r.items() if k != 'totp_last'} for r in users] == [{k:v for k,v in dict(r).items() if k != 'totp_last'} for r in s.q('SELECT * FROM users')]
    assert s.read_backup(h.result['backup'])['state'] == state
    assert s.q("SELECT 1 FROM audit WHERE action='PROJECT_RESET'", one=True)
    assert s.validate_change(clean, clean, 'ADMINISTRADOR', set()) is None
    assert s.validate_change(clean, {**clean, 'resetEpoch': 'old'}, 'ADMINISTRADOR', set())[0] == 409
    replay = H({**payload, **s.reset_preview()})
    s.reset_project(replay, user, '')
    assert replay.status == 403  # el código ya consumido no autoriza otro vaciado
    assert run(payload).status == 409
    s.q('UPDATE users SET totp_enabled=0 WHERE id=?', (admin['id'],))
    assert run({**payload, **s.reset_preview()}).status == 403
    s.q('UPDATE users SET totp_enabled=1 WHERE id=?', (admin['id'],))
    s.q("DELETE FROM fails WHERE k=?", ("reset:" + admin["username"],))
    for _ in range(5):
        assert run({**payload, 'password':'incorrect'}).status == 403
    assert run(payload).status == 429
    with patch.object(s, 'now', return_value=100):
        s.exchange_status_record('elTOQUE', result={'publishedAt':'2026-12-04T12:00:00Z', 'source':'https://eltoque.com/tasas-de-cambio-cuba'})
    with patch.object(s, 'now', return_value=200):
        s.exchange_status_record('elTOQUE', error='HTTP 403')
    status = H({})
    s.exchange_status(status, user, '')
    assert status.result['sources']['elTOQUE']['lastSuccessAt'] == 100
    assert status.result['sources']['elTOQUE']['checkedAt'] == 200
    assert not status.result['sources']['elTOQUE']['available']
    s.CON.close()
print('OK — reset: RBAC, confirmation, backup failure, conflict, preservation, barrier and no retry.')
