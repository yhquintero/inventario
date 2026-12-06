"""Operational controls tested only against an isolated database."""
import json
import os
from pathlib import Path
import sys
import tempfile
from unittest.mock import patch

with tempfile.TemporaryDirectory(prefix='ng-operations-') as tmp:
    os.environ.update(DATA_DIR=tmp, NOVAGEST_DEMO_USERS='1', REQUIRE_ADMIN_TOTP='0')
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'server'))
    import novagest_server as s
    s.init_db()
    admin = dict(s.q("SELECT * FROM users WHERE role='ADMINISTRADOR' LIMIT 1", one=True))
    s.q("INSERT INTO sessions(id,token_hash,user_id,created,last_seen,ip,ua) VALUES(?,?,?,?,?,?,?)", ('test-session','test-hash',admin['id'],s.now(),s.now(),'127.0.0.1','test-client'))
    state = {'products':[{'id':'one','name':'Sample'}], 'movements':[], 'warehouses':[], 'settings':{}}
    s.q('UPDATE app_state SET data=?,version=3 WHERE id=1', (json.dumps(state),))
    user = {**admin, 'sid':'test-session', 'user_id':admin['id']}
    class H:
        def __init__(self, method, path, payload, role):
            self.command, self.path, self.payload, self.role = method, path, payload, role
            self.headers = {}
        def auth(self): return {**user, 'role':self.role}
        def body(self, **kw): return self.payload
        def err(self, code, message): self.status, self.result = code, {'error':message}
        def send_json(self, code, result, **kw): self.status, self.result = code, result
        def ip(self): return '127.0.0.1'
    def call(method, path, payload=None, role='ADMINISTRADOR'):
        h = H(method,path,payload or {},role)
        s.ROUTES[(method,path)](h,'')
        return h
    assert call('POST','/api/operations/maintenance', {'enabled':True,'reason':'test'}, 'JEFE').status == 403
    assert call('POST','/api/operations/maintenance', {'enabled':True,'reason':'test'}).status == 200
    assert s.q('SELECT enabled FROM operation_control WHERE id=1', one=True)['enabled'] == 1
    # Regression: expiry + maintenance must not trap users before admin login.
    assert not s.maintenance_blocks('POST','/api/license/request',None)
    assert call('POST','/api/license/verify', {'key':'invalid'}).result['valid'] is False
    assert call('POST','/api/license/activate', {'key':'invalid'}).status == 400
    expired=s.create_license_token({**s.generate_license_payload(), 'expires_at':s.now()-60})
    assert call('POST','/api/license/verify', {'key':expired}).result['expired'] is True
    assert call('POST','/api/license/activate', {'key':expired}).status == 400
    valid=s.create_license_token(s.generate_license_payload())
    assert call('POST','/api/license/verify', {'key':valid}).result['valid'] is True
    assert call('POST','/api/license/activate', {'key':valid}).status == 200
    assert s.get_active_license_info()['valid']
    public_license=call('GET','/api/license/status').result
    assert 'formattedKey' not in public_license and valid not in json.dumps(public_license), 'Public status leaked activation token'
    assert s.maintenance_enabled(), 'License activation must not reopen the business'
    assert call('PUT','/api/state', {'version':3,'state':state}).status == 423
    assert call('PUT','/api/state', {'version':3,'state':state}, 'VENDEDOR').status == 423
    assert not s.maintenance_blocks('GET','/api/state',user)
    assert call('GET','/api/maintenance/status').result == {'ok':True,'enabled':True,'plan':None}
    assert call('GET','/api/operations/status').result['noticeStatus']['state'] == 'not_published'
    assert 'noticeStatus' not in call('GET','/api/operations/status',role='JEFE').result
    assert call('GET','/api/state',role='VENDEDOR').status == 423
    assert call('GET','/api/state').status == 200
    state = json.loads(s.q('SELECT data FROM app_state WHERE id=1',one=True)['data'])
    staff=s.q("SELECT * FROM users WHERE role='JEFE' LIMIT 1",one=True)
    s.q('UPDATE users SET pw_hash=? WHERE id=?',(s.hash_pw('Maintenance-test-2026!'),staff['id']))
    count=s.q('SELECT COUNT(*) n FROM sessions',one=True)['n']
    assert call('POST','/api/login',{'username':staff['username'],'password':'Maintenance-test-2026!'}).status == 423
    assert s.q('SELECT COUNT(*) n FROM sessions',one=True)['n'] == count
    s.q('UPDATE users SET pw_hash=?,totp_enabled=1 WHERE id=?',(s.hash_pw('Admin-maintenance-2026!'),admin['id']))
    assert call('POST','/api/login',{'username':admin['username'],'password':'Admin-maintenance-2026!'}).result == {'need2fa':True}
    assert call('GET','/api/operations/status',role='JEFE').result['maintenance'] == {'enabled':1,'plan':None}


    assert s.maintenance_blocks('POST','/api/fin/asientos',user)
    assert not s.maintenance_blocks('POST','/api/backups/rehearse',user)
    assert call('POST','/api/devices/report', {'clientVersion':'Web test','stateVersion':3,'pending':True}).status == 200
    assert call('GET','/api/devices', role='JEFE').status == 403
    devices = call('GET','/api/devices').result['devices']
    assert devices[0]['pending'] == 1 and devices[0]['client_version'] == 'Web test'
    backup = s.make_backup('rehearsal-test',admin['username'])
    def snapshot():
        return {t:[dict(r) for r in s.q('SELECT * FROM ' + t)] for t in ('app_state','users','sessions','state_records','fin_cuentas','fin_asientos')}
    before = snapshot()
    result = call('POST','/api/backups/rehearse', {'name':backup})
    assert result.status == 200, result.result
    assert result.result['counts']['products'] == 1
    assert snapshot() == before, 'The rehearsal changed production data'
    with patch.object(s, 'read_backup', return_value={'state':state,'users':[{'invalid':True}]}):
        assert call('POST','/api/backups/rehearse', {'name':backup}).status == 400
    assert snapshot() == before
    assert call('POST','/api/backups/rehearse', {'name':backup}, 'JEFE').status == 403
    # Reopening before the estimated end must retire the started notice.
    plan = {'startsAt':s.now()-60,'endsAt':s.now()+3600,'message':'Aviso de prueba'}
    assert call('POST','/api/operations/maintenance-plan',plan).status == 200
    assert call('GET','/api/maintenance/status').result['plan']['message'] == plan['message']
    assert call('GET','/api/operations/status').result['noticeStatus']['state'] == 'published'
    assert call('POST','/api/operations/maintenance', {'enabled':False,'reason':'finished'}).status == 200
    assert call('GET','/api/maintenance/status').result['plan'] is None
    assert call('GET','/api/operations/status').result['maintenance']['plan'] is None
    assert call('GET','/api/operations/status').result['noticeStatus']['state'] == 'not_published'
    # The old stored row is still present: legacy installs are handled too.
    assert s.q('SELECT 1 FROM maintenance_plan WHERE id=1',one=True)
    # Republishing an identical notice is an explicit new decision.
    assert call('POST','/api/operations/maintenance-plan',plan).result['plan']['message'] == plan['message']
    # A future announcement is not removed by a previous or early reopening.
    future = {'startsAt':s.now()+3600,'endsAt':s.now()+7200,'message':'Próxima revisión'}
    assert call('POST','/api/operations/maintenance-plan',future).status == 200
    assert call('POST','/api/operations/maintenance', {'enabled':True,'reason':'test future'}).status == 200
    assert call('POST','/api/operations/maintenance', {'enabled':False,'reason':'finished early'}).status == 200
    assert call('GET','/api/maintenance/status').result['plan']['message'] == future['message']
    assert call('GET','/api/operations/status').result['noticeStatus']['state'] == 'scheduled'
    with patch.object(s, 'now', return_value=future['endsAt']+1):
        assert call('GET','/api/operations/status').result['noticeStatus']['state'] == 'expired'
        s.q('UPDATE operation_control SET enabled=1 WHERE id=1')
        assert call('GET','/api/operations/status').result['noticeStatus']['state'] == 'overdue_active'
        s.q('UPDATE operation_control SET enabled=0 WHERE id=1')
    assert call('POST','/api/operations/maintenance-plan',{'clear':True}).status == 200
    assert call('GET','/api/maintenance/status').result['plan'] is None
    assert s.q("SELECT 1 FROM audit WHERE action='MAINTENANCE_PREFLIGHT'",one=True), 'Reopening must record server-side preflight'
    assert not s.maintenance_blocks('PUT','/api/state',user)
    # Exercise the same extracted restore path on this disposable DB, not production.
    s.q('UPDATE app_state SET data=? WHERE id=1', (json.dumps({'products':[]}),))
    s.q("INSERT INTO users(username,display_name,role,active) VALUES('approver-test','Second admin','ADMINISTRADOR',1)")
    s.q("INSERT INTO critical_requests(id,kind,target,label,requester,approver,expires) VALUES(?,?,?,?,?,?,?)", ('restore-test','restore',s.backup_digest(s.read_backup(backup)),backup,admin['username'],'approver-test',s.now()+1800))
    restore = H('POST','/api/backups/' + backup,{'approvalId':'restore-test'},'ADMINISTRADOR')
    s.ROUTES[('POST','/api/backups/:id')](restore,backup)
    assert restore.status == 200, restore.result
    assert json.loads(s.q('SELECT data FROM app_state WHERE id=1',one=True)['data']) == state
    assert s.q('SELECT count(*) n FROM sessions',one=True)['n'] == 0
    s.CON.close()
print('OK — maintenance, authorization, device reporting and isolated restore rehearsal.')
