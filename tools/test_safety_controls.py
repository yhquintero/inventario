"""Dual approval and persistent health controls: temporary database only."""
import os
import sys
import json
import tempfile
from pathlib import Path
from unittest.mock import patch

with tempfile.TemporaryDirectory(prefix='ng-safety-') as directory:
    os.environ.update(DATA_DIR=directory, NOVAGEST_DEMO_USERS='1', REQUIRE_ADMIN_TOTP='0')
    sys.path.insert(0,str(Path(__file__).resolve().parents[1] / 'server'))
    import novagest_server as s
    s.init_db()
    first = dict(s.q("SELECT * FROM users WHERE role='ADMINISTRADOR' LIMIT 1",one=True))
    s.q("INSERT INTO users(username,display_name,role,active) VALUES('second','Second administrator','ADMINISTRADOR',1)")
    second = dict(s.q("SELECT * FROM users WHERE username='second'",one=True))
    s.q('UPDATE app_state SET version=1,data=? WHERE id=1',(json.dumps({'products':[],'movements':[]}),))
    class H:
        def __init__(self,path,method,user,payload): self.path,self.command,self.user,self.payload = path,method,user,payload
        def auth(self): return self.user
        def body(self,**kw): return self.payload
        def ip(self): return '127.0.0.1'
        def err(self,code,message): self.code,self.result = code,{'error':message}
        def send_json(self,code,data,**kw): self.code,self.result = code,data
    def call(path,method='GET',user=first,payload=None):
        h=H(path,method,user,payload or {})
        s.ROUTES[(method,path)](h,'')
        return h
    assert call('/api/operations/requests',user={**first,'role':'JEFE'}).code == 403
    assert call('/api/operations/requests','POST',payload={'kind':'reset','previewId':'old'}).code == 409
    requested = call('/api/operations/requests','POST',payload={'kind':'reset','previewId':s.reset_preview()['previewId']})
    ident=requested.result['requestId']
    assert call('/api/operations/approve','POST',payload={'id':ident}).code == 403
    assert call('/api/operations/approve','POST',second,{'id':ident}).code == 200
    target=s.reset_preview()['previewId']
    assert call('/api/operations/check-approval','POST',payload={'id':ident,'previewId':target}).code == 200
    assert call('/api/operations/check-approval','POST',user={**first,'role':'JEFE'},payload={'id':ident,'previewId':target}).code == 403
    assert call('/api/operations/check-approval','POST',payload={'id':ident,'previewId':'old'}).code == 409
    s.require_critical_approval(ident,'reset',target,first['username'])
    listed=call('/api/operations/requests').result['requests'][0]
    assert listed['matchesCurrent'] and listed['counts'] == s.reset_preview()['counts']
    with patch.object(s,'reset_preview',return_value={'previewId':'changed','counts':{}}):
        assert call('/api/operations/approve','POST',second,{'id':ident}).code == 409

    def rejects(*args):
        try: s.require_critical_approval(*args)
        except ValueError: return
        raise AssertionError('Approval unexpectedly accepted')
    rejects(ident,'restore',target,first['username'])
    rejects(ident,'reset','changed',first['username'])
    rejects(ident,'reset',target,second['username'])
    s.q('UPDATE critical_requests SET expires=? WHERE id=?',(s.now()-1,ident))
    rejects(ident,'reset',target,first['username'])
    s.q('UPDATE critical_requests SET expires=?,consumed=1 WHERE id=?',(s.now()+1800,ident))
    rejects(ident,'reset',target,first['username'])
    s.q('UPDATE critical_requests SET consumed=0 WHERE id=?',(ident,))
    s.q("UPDATE users SET active=0 WHERE username='second'")
    rejects(ident,'reset',target,first['username'])
    with patch.object(s,'disk_health',return_value={'librePct':2}):
        events=s.sample_health_events()
        assert any(e['code']=='disk' and e['active'] for e in events)
        n=s.q('SELECT COUNT(*) n FROM health_events',one=True)['n']
        s.sample_health_events()
        assert s.q('SELECT COUNT(*) n FROM health_events',one=True)['n']==n
    with patch.object(s,'disk_health',return_value={'librePct':80}):
        s.sample_health_events()
        assert s.q("SELECT active FROM health_events WHERE code='disk' ORDER BY id DESC LIMIT 1",one=True)['active']==0
    assert not s.preparation_checklist()['backupRecent']
    # A reset marker must survive migration without repopulating municipalities.
    s.q('UPDATE app_state SET data=? WHERE id=1',(json.dumps({'products':[],'movements':[],'warehouses':[],'resetEpoch':'clean'}),))
    s.q('DELETE FROM schema_migrations WHERE name=?',(s.CUBA_MIGRATION,))
    s.migrate_state()
    state=json.loads(s.q('SELECT data FROM app_state WHERE id=1',one=True)['data'])
    assert state['products']==[] and len(state['warehouses'])==1
    s.CON.close()
print('OK — two distinct administrators, binding, expiry, replay, health transitions and empty-state migration.')
