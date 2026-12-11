import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { revealActiveSidebarItem } from '../web/js/views/core.js';
import { startTour } from '../web/js/ux.js';

const dom = new JSDOM(`<!doctype html><body>
<button data-act="tour">Ayuda</button><button data-act="drawer">Menú</button>
<aside class="rail"><a class="logo" href="#home">Nova</a><nav>
<a data-nav="inventory">Inventario</a><a data-nav="analytics" class="active" aria-current="page">Análisis</a>
</nav></aside><div class="kpis">Indicadores</div></body>`, { url: 'https://example.test' });
globalThis.window = dom.window; globalThis.document = dom.window.document;
globalThis.localStorage = dom.window.localStorage;
globalThis.innerWidth = 1200; globalThis.innerHeight = 800;
const rect = (top, bottom, width = 100) => ({top, bottom, left: 10, right: 10 + width, width, height: bottom - top});
for (const el of document.querySelectorAll('*')) el.getBoundingClientRect = () => rect(20, 50);
const nav = document.querySelector('nav'), active = nav.querySelector('.active');
nav.getBoundingClientRect = () => rect(100, 200);
active.getBoundingClientRect = () => rect(225, 245);
nav.scrollTop = 0;
assert.equal(revealActiveSidebarItem(nav), true);
assert.equal(nav.scrollTop, 53);
active.getBoundingClientRect = () => rect(75, 95);
assert.equal(revealActiveSidebarItem(nav), true);
assert.equal(nav.scrollTop, 20);
active.getBoundingClientRect = () => rect(125, 145);
assert.equal(revealActiveSidebarItem(nav), true);
assert.equal(nav.scrollTop, 20);
nav.getBoundingClientRect = () => rect(0, 0);
assert.equal(revealActiveSidebarItem(nav), false);
assert.equal(nav.scrollTop, 20);

// No todos los elementos están disponibles para todos los roles; atrás debe saltarlos.
const trigger = document.querySelector('[data-act=tour]'); trigger.focus();
startTour();
const next = () => document.querySelector('[data-tour=next]').click();
assert.match(document.querySelector('.tour').textContent, /Bienvenido/);
next(); assert.match(document.querySelector('.tour').textContent, /Menú principal/);
next(); assert.match(document.querySelector('.tour').textContent, /Indicadores/);
next(); assert.match(document.querySelector('.tour').textContent, /Inventario/);
document.querySelector('[data-tour=prev]').click();
assert.match(document.querySelector('.tour').textContent, /Indicadores/);
while (document.querySelector('[data-tour=next]')?.textContent !== 'Terminar') next();
next(); assert.equal(document.querySelector('.tour'), null);
assert.equal(document.activeElement, trigger);
startTour(); document.querySelector('.tour').dispatchEvent(new window.KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
assert.equal(document.querySelector('.tour'), null);
console.log('OK — barra lateral, elementos ocultos, recorrido, retroceso y teclado.');
