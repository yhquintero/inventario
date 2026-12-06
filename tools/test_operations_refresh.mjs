#!/usr/bin/env node
// Alternating authenticated and public maintenance responses must not cause redraws.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const tmp = mkdtempSync(join(tmpdir(), 'ng-operations-refresh-'));
try {
  cpSync('web/js', tmp, { recursive: true });
  writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
  globalThis.localStorage = globalThis.sessionStorage = { getItem: () => null, removeItem() {}, setItem() {} };
  let enabled = 0;
  globalThis.fetch = async url => {
    const data = url === '/api/operations/status' ? {ok:true, maintenance:{id:1,enabled,reason:'',plan:null}} :
      url === '/api/state/version' ? {version:1,closed:0} : {ok:true};
    return {ok:true,status:200,json:async()=>data};
  };
  const {store} = await import(pathToFileURL(join(tmp, 'store.js')).href);
  store.state.session = {role:'ADMINISTRADOR'};
  store.version = 1;
  store.maintenance = {id:1,enabled:false,reason:'',plan:null};
  let renders = 0;
  store.subscribe(() => renders++);
  await store.poll();
  assert.equal(renders, 0, '0 and false describe the same status');
  assert.equal(store.maintenance.enabled, false);
  enabled = 1;
  await store.poll();
  assert.equal(renders, 1, 'real maintenance change must still be notified');
  assert.equal(store.maintenance.enabled, true);
  await store.poll();
  assert.equal(renders, 1, 'unchanged status must not repeatedly redraw');
  console.log('OK — maintenance polling normalizes SQLite booleans without suppressing changes');
} finally { rmSync(tmp, {recursive:true,force:true}); }
