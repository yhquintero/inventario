#!/usr/bin/env python3
"""Scheduled external watchdog. Explicit HTTPS webhook; no credentials or business data sent."""
import argparse
import json
import os
from pathlib import Path
import socket
import sqlite3
import ssl
import time
import urllib.request
from urllib.parse import urlsplit
from diagnose_runtime import NoRedirect


def alerts_from_events(rows):
    latest = {}
    for code, active in rows:
        if code in {'backup','backup_failed','disk','sync','tls'}:
            latest[code] = bool(active)
    return sorted(code for code, active in latest.items() if active)


def collect(url, ca=None, db=None):
    parsed = urlsplit(url)
    if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.path not in ('','/') or parsed.query or parsed.fragment:
        raise ValueError('A credential-free HTTPS origin is required')
    context = ssl.create_default_context(cafile=ca)
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=context))
    alerts, instance = [], None
    try:
        with opener.open(url.rstrip('/')+'/api/health', timeout=10) as response:
            health = json.loads(response.read(256*1024))
        if health.get('app') != 'NovaGest' or not health.get('ok'):
            raise ValueError('Not healthy NovaGest')
        instance = health.get('instanceId')
        if health.get('restartRequired'):
            alerts.append('restart_required')
        with socket.create_connection((parsed.hostname, parsed.port or 443), timeout=10) as raw:
            with context.wrap_socket(raw, server_hostname=parsed.hostname) as conn:
                expires = ssl.cert_time_to_seconds(conn.getpeercert()['notAfter'])
                if expires-time.time() < 30*86400:
                    alerts.append('public_tls_expiring')
    except (OSError, ValueError, KeyError):
        alerts.append('unreachable_or_invalid_tls')
    if db:
        try:
            con = sqlite3.connect(Path(db).resolve().as_uri()+'?mode=ro', uri=True, timeout=5)
            try:
                rows = con.execute('SELECT code,active FROM health_events ORDER BY id').fetchall()
                if not rows:
                    alerts.append('local_telemetry_unavailable')
                alerts.extend(alerts_from_events(rows))
            finally:
                con.close()
        except sqlite3.Error:
            alerts.append('local_telemetry_unavailable')
    return {'alerts':sorted(set(alerts)), 'instance':instance}


def notify(webhook, payload):
    parsed = urlsplit(webhook)
    if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.fragment:
        raise ValueError('Webhook must be HTTPS, without userinfo or fragment')
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=ssl.create_default_context()))
    request = urllib.request.Request(webhook, data=json.dumps(payload).encode(), headers={'Content-Type':'application/json'}, method='POST')
    with opener.open(request, timeout=10) as response:
        if not 200 <= response.status < 300:
            raise ValueError('Webhook rejected notification')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--url', required=True)
    p.add_argument('--ca')
    p.add_argument('--db', type=Path, help='Optional local DB, read-only; required for backup alerts')
    p.add_argument('--state', type=Path, required=True)
    p.add_argument('--send', action='store_true', help='Explicitly send to NOVAGEST_ALERT_WEBHOOK')
    a = p.parse_args()
    current = collect(a.url,a.ca,a.db)
    old = json.loads(a.state.read_text()) if a.state.exists() else {}
    if current['instance'] is None:
        current['instance'] = old.get('instance')
    restarted = bool(old.get('instance') and current['instance'] and old['instance'] != current['instance'])
    payload = {'product':'NovaGest','alerts':current['alerts'],'restarted':restarted,'recovered':sorted(set(old.get('alerts',[]))-set(current['alerts']))}
    changed = current != old
    print(json.dumps(payload))
    if a.send and changed:
        notify(os.environ['NOVAGEST_ALERT_WEBHOOK'], payload)
    # Dry-run must not suppress the next real notification.
    if a.send:
        a.state.parent.mkdir(parents=True, exist_ok=True)
        temp = a.state.with_suffix('.tmp')
        temp.write_text(json.dumps(current))
        os.replace(temp,a.state)
    return 1 if current['alerts'] else 0


if __name__ == '__main__':
    raise SystemExit(main())
