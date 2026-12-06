import os
import sys
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory(prefix='ng-user-boundary-') as tmp:
    os.environ.update(DATA_DIR=tmp,NOVAGEST_DEMO_USERS='1',REQUIRE_ADMIN_TOTP='0')
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'))
    import novagest_server as s
    s.init_db()
    admin = dict(s.q("SELECT * FROM users WHERE role='ADMINISTRADOR' LIMIT 1",one=True))
    jefe = dict(s.q("SELECT * FROM users WHERE role='JEFE' LIMIT 1",one=True))
    class H:
        def __init__(self,payload,user): self.payload,self.user = payload,user; self.path='/api/users';self.command='POST'
        def auth(self):return self.user
        def body(self,**kwargs):return self.payload
        def ip(self):return '127.0.0.1'
        def err(self,status,msg):self.status,self.result=status,{'error':msg}
        def send_json(self,status,data,**kwargs):self.status,self.result=status,data
    def call(method, data, actor, target=''):
        h=H(data,actor)
        s.ROUTES[(method,'/api/users' + ('/:id' if target else ''))](h,str(target))
        return h
    assert call('POST',{'role':'ADMINISTRADOR','username':'eviladmin','password':'Strong-test-Only123!'},jefe).status==403
    for change in ({'role':'ADMINISTRADOR'},{'password':'Strong-test-Only123!'},{'reset2fa':True},{'active':False}):
        assert call('PUT',change,jefe,admin['id']).status==403
    assert call('PUT',{'role':'ADMINISTRADOR'},jefe,jefe['id']).status==403
    before=dict(s.q('SELECT * FROM users WHERE id=?',(jefe['id'],),one=True))
    assert call('PUT',{'displayName':'should not persist','password':'x'},admin,jefe['id']).status==400
    assert dict(s.q('SELECT * FROM users WHERE id=?',(jefe['id'],),one=True))==before
    s.q('INSERT INTO sessions(id,token_hash,user_id,created,last_seen) VALUES(?,?,?,?,?)',('boundary','boundary',admin['id'],s.now(),s.now()))
    s.q("UPDATE users SET totp_pending='obsolete',totp_last=123 WHERE id=?",(admin['id'],))
    assert call('PUT',{'reset2fa':True},admin,admin['id']).status==200
    reset=s.q('SELECT * FROM users WHERE id=?',(admin['id'],),one=True)
    assert reset['totp_pending'] is None and reset['totp_last']==0
    assert not s.q('SELECT 1 FROM sessions WHERE id=?',('boundary',),one=True)
    assert s.server_code_fingerprint()==s.LOADED_CODE_FINGERPRINT
    s.CON.close()
print('OK — JEFE cannot promote/take over ADMINISTRADOR; invalid updates are inert; 2FA reset revokes sessions')
