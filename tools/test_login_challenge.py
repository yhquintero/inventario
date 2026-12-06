"""Disposable DB: temporary second-factor challenges, no production accounts."""
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch
with tempfile.TemporaryDirectory() as tmp:
    os.environ.update(DATA_DIR=tmp,NOVAGEST_DEMO_USERS='1',REQUIRE_ADMIN_TOTP='0')
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'))
    import novagest_server as s
    s.init_db()
    user=s.q("SELECT * FROM users WHERE role='ADMINISTRADOR' LIMIT 1",one=True)
    password='Challenge-test-2026!';secret='JBSWY3DPEHPK3PXP'
    s.q('UPDATE users SET pw_hash=?,totp_enabled=1,totp_secret=? WHERE id=?',(s.hash_pw(password),secret,user['id']))
    class H:
        headers={}
        def __init__(self,payload,ip='127.0.0.1'):self.payload=payload;self.address=ip
        def body(self):return self.payload
        def ip(self):return self.address
        def err(self,status,error):self.status=status;self.result={'error':error}
        def send_json(self,status,result,**kw):self.status=status;self.result=result
        def cookie(self,*a,**kw):return 'fixture'
    def call(payload,ip='127.0.0.1'):
        h=H(payload,ip);s.ROUTES[('POST','/api/login')](h,'');return h
    def issue():
        r=call({'username':user['username'],'password':password,'useChallenge':True})
        assert r.status==200 and r.result['need2fa'];return r.result['challengeId']
    token=issue()
    assert password not in str(s.LOGIN_CHALLENGES) and token not in s.LOGIN_CHALLENGES
    code=s.totp_at(secret,int(s.time.time()//30))
    assert call({'challengeId':token,'code':code},'127.0.0.2').status==401
    wrong=call({'challengeId':token,'code':'invalid'})
    assert wrong.status==401 and wrong.result['challengeId']==token
    assert call({'challengeId':token,'code':code}).status==200
    assert call({'challengeId':token,'code':code}).status==401
    token=issue()
    with patch.object(s,'now',return_value=s.now()+301):
        assert call({'challengeId':token,'code':code}).status==401
    old=issue();new=issue()
    assert call({'challengeId':old,'code':code}).status==401
    s.q('UPDATE users SET active=0 WHERE id=?',(user['id'],))
    assert call({'challengeId':new,'code':code}).status==401
    s.q('UPDATE users SET active=1 WHERE id=?',(user['id'],))
    token=issue()
    s.q('UPDATE users SET pw_hash=? WHERE id=?',(s.hash_pw('Changed-password-2026!'),user['id']))
    assert call({'challengeId':token,'code':code}).status==401
    s.q('UPDATE users SET pw_hash=?,recovery=? WHERE id=?',(s.hash_pw(password),s.json.dumps([s.hashlib.sha256(b'RECOVERY123').hexdigest()]),user['id']))
    token=issue()
    assert call({'challengeId':token,'code':'RECOVERY123'}).status==200
    assert s.q('SELECT recovery FROM users WHERE id=?',(user['id'],),one=True)['recovery']=='[]'
    token=issue()
    for _ in range(5):
        assert call({'challengeId':token,'code':'invalid'}).status==401
    assert call({'challengeId':token,'code':code}).status==429
    s.CON.close()
print('OK — 2FA challenges: no password storage, single use, expiry, IP/account binding and invalidation')
