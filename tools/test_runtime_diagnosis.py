from diagnose_runtime import diagnose, REQUIRED
base = {'app':'NovaGest','capabilities':list(REQUIRED),'codeFingerprint':'abc'}
assert diagnose(base,'abc')[0]=='MATCH'
assert diagnose({**base,'restartRequired':True},'abc')[0]=='RESTART_REQUIRED'
assert diagnose(base,'other')[0]=='DIFFERENT_BUILD'
assert diagnose({'app':'NovaGest'},'abc')[0]=='OLD_API'
assert diagnose({'app':'Other'},'abc')[0]=='WRONG_SERVICE'
assert diagnose({**base,'codeFingerprint':None},'abc')[0]=='UNVERIFIED_BUILD'
assert diagnose({**base,'capabilities':[{}]},'abc')[0]=='OLD_API'
assert diagnose({**base,'capabilities':123},'abc')[0]=='OLD_API'
print('OK — runtime mismatch, restart, old API and wrong service detection')
