#!/usr/bin/env node
/** Estado ficticio: cambios durante una petición PUT nunca deben borrarse de la cola. */
import assert from 'node:assert/strict';
import {cpSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const tmp = mkdtempSync(join(tmpdir(), 'ng-pending-race-'));
try {
  cpSync('web/js', tmp, {recursive:true});
  writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
  const memory = new Map();
  globalThis.localStorage = globalThis.sessionStorage = {
    getItem: key => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: key => memory.delete(key),
  };
  const requests = [];
  globalThis.fetch = (url, options) => new Promise((resolve, reject) => requests.push({url, options, resolve, reject}));
  const {store} = await import(pathToFileURL(join(tmp, 'store.js')).href);
  const {readPending} = await import(pathToFileURL(join(tmp, 'merge.js')).href);
  const response = (body, status=200) => ({ok:status >= 200 && status < 300, status, json:async()=>body});
  store.state.session = {role:'ADMINISTRADOR',displayName:'Test'};
  store.state.products = []; store.state.movements = [];
  store.dirty = true; store.version = 1;
  const messages=[]; store.onNotice = msg => messages.push(msg);
  store.state.movements = [{id:'primero'}];
  const first = store.flush();
  assert.equal(requests.length, 1);
  store.state.movements = [{id:'primero'},{id:'segundo'}];
  store.dirty = true;
  requests[0].reject(new Error('no response'));
  assert.equal(await first, false);
  assert.deepEqual(readPending(localStorage).state.movements.map(m=>m.id), ['primero','segundo']);
  assert.match(messages.at(-1), /podría haberse aplicado/);
  // Reintento aceptado: una tercera modificación ocurre durante el PUT.
  const second = store.flush();
  assert.equal(requests.length, 2);
  store.state.movements = [{id:'primero'},{id:'segundo'},{id:'tercero'}];
  store.dirty = true;
  requests[1].resolve(response({ok:true,version:2}));
  assert.equal(await second, true);
  assert.equal(requests.length, 3);
  assert.deepEqual(readPending(localStorage).state.movements.map(m=>m.id), ['primero','segundo','tercero']);
  assert.deepEqual(JSON.parse(requests[2].options.body).state.movements.map(m=>m.id), ['primero','segundo','tercero']);
  requests[2].resolve(response({ok:true,version:3}));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(readPending(localStorage), null);
  assert.equal(store.version, 3);
  // El almacenamiento bloqueado debe avisarse sin afirmar que existe una copia.
  store.dirty = true;
  localStorage.setItem = () => { throw new Error('quota'); };
  const third = store.flush(); requests[3].reject(new Error('offline')); await third;
  assert.match(messages.at(-1), /no se pudo conservar la cola/);
  console.log('OK — cola conserva cambios concurrentes y comunica respuesta incierta y fallo de almacenamiento');
} finally { rmSync(tmp,{recursive:true,force:true}); }
