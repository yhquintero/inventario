from unittest.mock import patch
from monitor_external import alerts_from_events, collect, notify

assert alerts_from_events([('backup',1),('disk',1),('backup',0),('customer-secret',1)]) == ['disk']
for url in ('http://example.com','https://user:pass@example.com','https://example.com/path'):
    try: collect(url)
    except ValueError: pass
    else: raise AssertionError('Invalid origin accepted')
with patch('urllib.request.OpenerDirector.open',side_effect=OSError('offline')):
    assert collect('https://localhost')['alerts'] == ['unreachable_or_invalid_tls']
for webhook in ('http://example.com','https://user:pass@example.com'):
    try: notify(webhook,{'product':'NovaGest'})
    except ValueError: pass
    else: raise AssertionError('Unsafe webhook accepted')
print('OK — external monitor: latest transitions, redacted codes, offline status, HTTPS-only inputs')
