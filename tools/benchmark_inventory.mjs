/** Deterministic synthetic names. Measures calculation only, not rendering or network. */
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {normName} from '../web/js/calc.js';
const products=Array.from({length:50000},(_,id)=>({id,name:`Artículo de prueba ${id} categoría ${id%50}`}));
const samples=[];
let count;
for(let i=0;i<35;i++){
 const start=performance.now();
 count=products.filter(p=>normName(p.name).includes('CATEGORIA 12')).length;
 if(i>=5)samples.push(performance.now()-start);
}
assert.equal(count,1000);
samples.sort((a,b)=>a-b);
console.log(JSON.stringify({scope:'normalized-name filter only; no UI or API',rows:products.length,samples:samples.length,p50Ms:samples[14],p95Ms:samples[28],node:process.version},null,2));
