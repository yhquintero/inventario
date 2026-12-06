import assert from 'node:assert/strict';
import {csvCell} from '../web/js/csv-safe.js';
import {previsionCsv} from '../web/js/forecast.js';
for (const input of ['=1+1','+1','-1','@cmd',' \t=1','\tformula','\rfoo','\nfoo','\ufeff=2']) {
  const output = csvCell(input);
  assert.match(output, /^"?'/, input);
}
assert.equal(csvCell(-2), '-2');
assert.equal(csvCell('arroz, "fino"'), '"arroz, ""fino"""');
assert.equal(csvCell('=1;2',';'), '"\'=1;2"');
assert.equal(csvCell('hola\rmundo'), '"hola\rmundo"');
const f = {nombre:'=1+1',categoria:'normal',stock:1,minimo:0,vendidos:{30:0,60:0,90:0},porDia:{30:0},ritmo:0,tendencia:'',diasRestantes:1,puntoPedido:1,sugerido:1,costoUnitario:1,costo:1,urgencia:''};
assert.match(previsionCsv([f]), /\n'=1\+1,normal,/);
console.log('OK — protección de CSV, separadores, controles y números');
