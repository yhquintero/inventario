"""Reproducible review regressions; disposable data and fictional users only."""
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

with tempfile.TemporaryDirectory(prefix='ng-security-review-') as tmp:
    os.environ.update(DATA_DIR=tmp,NOVAGEST_DEMO_USERS='1',REQUIRE_ADMIN_TOTP='0',ALLOW_LEGACY_QUESTION_RECOVERY='1')
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'))
    import novagest_server as s
    s.init_db()
    user=dict(s.q("SELECT * FROM users WHERE role='ADMINISTRADOR' LIMIT 1",one=True))
    actor={**user,'user_id':user['id'],'sid':'current'}
    password='Review-password-2026!';secret='JBSWY3DPEHPK3PXP'
    s.q('UPDATE users SET pw_hash=?,totp_enabled=1,totp_secret=?,answer_hash=?,totp_last=0 WHERE id=?',(s.hash_pw(password),secret,s.hash_pw('answer'),user['id']))
    class H:
        def __init__(self,path,method,payload,actor):self.path=path;self.command=method;self.payload=payload;self.actor=actor
        def body(self,**kw):return self.payload
        def auth(self):return self.actor
        def ip(self):return '127.0.0.1'
        def err(self,status,message):self.status=status;self.result={'error':message}
        def send_json(self,status,result,**kw):self.status=status;self.result=result
    def call(path,method='POST',payload=None,who=actor,ident=''):
        h=H(path,method,payload or {},who);s.ROUTES[(method,path)](h,ident);return h
    assert call('/api/2fa/setup',payload={'password':password}).status==409
    s.q("UPDATE users SET totp_pending='OLDPENDING' WHERE id=?",(user['id'],))
    assert call('/api/2fa/enable',payload={'code':'000000'}).status==409
    s.q('UPDATE users SET totp_enabled=0 WHERE id=?',(user['id'],))
    assert call('/api/2fa/setup').status==403
    configured=call('/api/2fa/setup',payload={'password':password})
    assert configured.status==200 and configured.result['secret']
    with patch.object(s,'now',return_value=s.now()+601):
        assert call('/api/2fa/enable',payload={'code':'000000'}).status==400
    assert call('/api/2fa/enable',payload={'code':'000000'},who={**actor,'sid':'other-session'}).status==400
    for _ in range(4): assert call('/api/2fa/enable',payload={'code':'invalid'}).status==400
    assert call('/api/2fa/enable',payload={'code':'invalid'}).status==429
    configured=call('/api/2fa/setup',payload={'password':password})

    for sid in ('current','other'):
        s.q('INSERT INTO sessions(id,token_hash,user_id,created,last_seen) VALUES(?,?,?,?,?)',(sid,sid,user['id'],s.now(),s.now()))
    code=s.totp_at(configured.result['secret'],int(s.time.time()//30))
    assert call('/api/2fa/enable',payload={'code':code}).status==200
    assert not s.q("SELECT 1 FROM sessions WHERE id='other'",one=True)
    s.audit(user['username'],'LOGIN','fictional','127.0.0.1')
    s.audit('other-person','LOGIN','must not leak','192.0.2.5')
    assert call('/api/security/overview','GET',who=None).status==401
    overview=call('/api/security/overview','GET').result
    assert overview['recoveryRemaining']==8
    assert all('ip' not in event for event in overview['events']), 'personal security history must not expose full IP addresses'
    sessions=call('/api/sessions','GET').result['sessions']
    assert all('ip' not in session for session in sessions), 'session inventory must not expose full IP addresses'
    app_source=(Path(__file__).resolve().parents[1]/'web/js/app.js').read_text(encoding='utf-8')
    security_ui=app_source[app_source.index('function securityCard()'):app_source.index('function legalCard()')]
    assert 'event.ip' not in security_ui and 'x.ip' not in security_ui and '<th>IP</th>' not in security_ui
    current_auth_docs=[Path(__file__).resolve().parents[1]/'server/novagest_server.py',Path(__file__).resolve().parents[1]/'SECURITY.md',Path(__file__).resolve().parents[1]/'README.md']
    current_auth_docs += sorted((Path(__file__).resolve().parents[1]/'docs/readme').glob('README_*.md'))
    current_auth_text='\n'.join(path.read_text(encoding='utf-8') for path in current_auth_docs)
    assert 'PW_ITERS' in current_auth_text and '600 000' in current_auth_text and '600,000' in current_auth_text
    assert 'PBKDF2-SHA256 (210 000 iteraciones)' not in current_auth_text
    assert 'PBKDF2-SHA256 (210.000 iterações)' not in current_auth_text
    assert 'PBKDF2-SHA256 passwords (210,000 iterations)' not in current_auth_text
    assert 'totp_secret' not in str(overview) and 'recoveryCodes' not in overview
    plan={'startsAt':s.now()+60,'endsAt':s.now()+3600,'message':'Aviso público ficticio'}
    assert call('/api/operations/maintenance-plan',payload=plan,who={**actor,'role':'JEFE'}).status==403
    assert call('/api/operations/maintenance-plan',payload={**plan,'endsAt':0}).status==400
    assert call('/api/operations/maintenance-plan',payload=plan).status==200
    public=call('/api/maintenance/status','GET').result
    assert all(public['plan'][key]==value for key,value in plan.items()) and 'updated_by' not in str(public) and not public['enabled']
    notice=public['plan']['noticeId']
    assert call('/api/operations/acknowledge',payload={'noticeId':'stale'}).status==409
    assert call('/api/operations/acknowledge',payload={'noticeId':notice}).status==200
    assert call('/api/operations/acknowledge',payload={'noticeId':notice}).status==200
    history=call('/api/operations/maintenance-history','GET').result
    assert len(history['acknowledgements'])==1
    assert call('/api/operations/maintenance-history','GET',who={**actor,'role':'JEFE'}).status==403
    assert call('/api/operations/maintenance-plan',payload={'clear':True}).status==200
    assert call('/api/maintenance/status','GET').result['plan'] is None
    s.q('UPDATE users SET totp_secret=?,totp_last=0 WHERE id=?',(secret,user['id']))
    with patch.object(s,'ALLOW_LEGACY_QUESTION_RECOVERY',False):
        assert call('/api/recover',payload={'username':user['username']}).status==403
        assert call('/api/question','GET').result['question'] is None
    recovery={'username':user['username'],'answer':'answer','code':'invalid','newPassword':'Another-password-2026!'}
    for _ in range(5): assert call('/api/recover',payload=recovery).status==400
    assert call('/api/recover',payload=recovery).status==429
    s.q("DELETE FROM fails WHERE k='recover|127.0.0.1'")
    recovery['code']=s.totp_at(secret,int(s.time.time()//30))
    assert call('/api/recover',payload=recovery).status==200
    assert call('/api/recover',payload=recovery).status==400, 'TOTP recovery replay accepted'
    staff=dict(s.q("SELECT * FROM users WHERE role='JEFE' LIMIT 1",one=True))
    s.LOGIN_CHALLENGES['pending-test']={'username':staff['username']}
    assert call('/api/users/:id','PUT',{'active':False},ident=str(staff['id'])).status==200
    assert 'pending-test' not in s.LOGIN_CHALLENGES
    assert call('/api/users/:id','PUT',{'active':True},ident=str(staff['id'])).status==200
    assert 'pending-test' not in s.LOGIN_CHALLENGES
    proxy=object.__new__(s.Api)
    proxy.headers={'X-Forwarded-For':'1.2.3.4, 198.51.100.10','X-Forwarded-Proto':'https'}
    with patch.object(s,'TRUST_PROXY',True),patch.object(s,'HTTPS',False):
        proxy.client_address=('203.0.113.1',123)
        assert proxy.ip()=='203.0.113.1' and not proxy.secure()
        proxy.client_address=('127.0.0.1',123)
        assert proxy.ip()=='198.51.100.10' and proxy.secure()
        proxy.headers['X-Forwarded-For']='malformed'
        assert proxy.ip()=='127.0.0.1'
    s.CON.close()
print('OK — authenticator replacement denied; setup reauth; sessions revoked; personal privacy; plan RBAC; recovery limits/replay; trusted proxy boundary')
