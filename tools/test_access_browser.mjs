/** Real isolated server + browser requests; no production credentials or database. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {chromium} from 'playwright';
const child=spawn(process.env.PYTHON || 'python3',['tools/access_flow_fixture.py'],{stdio:['pipe','pipe','pipe']});
/** Causa del fallo del fixture (`FIXTURE-ERROR ...`), sin credenciales. */
let fixtureError='';
createInterface({input:child.stderr}).on('line',line=>{
  if(line.startsWith('FIXTURE-ERROR ')) fixtureError=line.slice(14);
});
let browser;
try {
  const fixture=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Fixture startup timeout')),20000);
    child.on('exit',code=>{clearTimeout(timer);reject(new Error(`Fixture exit ${code}${fixtureError?` · ${fixtureError}`:' · revisa stderr del fixture'}`));});
    createInterface({input:child.stdout}).on('line',line=>{if(line.startsWith('FIXTURE ')){clearTimeout(timer);resolve(JSON.parse(line.slice(8)));}});
    child.stderr.on('data',()=>{}); // Never echo credentials/response bodies.
  });
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})});
  const page=await browser.newPage();
  await page.goto(fixture.url+'/');
  await page.locator('#licenseKey').fill('invalid');
  await page.locator('#licenseForm button[type="submit"], #licenseForm button.btn.full').click();
  await page.locator('#licenseForm .error').waitFor();
  await page.context().setOffline(true);
  await page.locator('#licenseKey').fill(fixture.key);
  await page.locator('#licenseForm button.btn.full').click();
  await page.getByText('Sin conexión con el servidor.',{exact:true}).waitFor();
  await page.context().setOffline(false);
  await page.locator('#licenseForm button.btn.full').click();
  await page.locator('#loginForm input[name="username"]').fill(fixture.username);
  await page.locator('#loginPassword').fill(fixture.password);
  await page.locator('#loginForm button.btn.full:not([type="button"])').click();
  await page.locator('#code2fa').fill('invalid');
  await page.locator('#loginForm button.btn.full:not([type="button"])').click();
  await page.waitForFunction(()=>document.body.textContent.includes('Código de verificación incorrecto'));
  await page.locator('#code2fa').fill(fixture.code);
  await page.locator('#loginForm button.btn.full:not([type="button"])').click();
  await page.locator('[data-act="maintenance-enter"]').click();
  await page.goto(fixture.url+'/#operations');
  await page.locator('#maintenanceReason').fill('Browser UI isolated regression');
  await page.locator('[data-act="maintenance-toggle"]').click();
  await page.locator('[data-act="confirm-yes"]').click();
  await page.waitForFunction(()=>document.body.textContent.includes('Mantenimiento no activo'));
  // Un refresco no debe borrar lo que el operador está escribiendo.
  await page.locator('#maintenanceReason').fill('Motivo conservado');
  await page.locator('[data-act="operations-refresh"]').click();
  await page.waitForFunction(()=>document.querySelector('.content')?.textContent.includes('Sesiones con pendientes:'));
  assert.equal(await page.locator('#maintenanceReason').inputValue(), 'Motivo conservado');
  await page.goto(fixture.url+'/#inventory');
  await page.locator('[data-act="project-reset"]').click();
  await page.locator('[data-act="reset-request"]').click();
  await page.waitForFunction(()=>document.querySelector('#resetApproval')?.value.length > 0);
  const approval = await page.locator('#resetApproval').inputValue();
  await page.locator('#resetPassword').fill('contraseña de prueba');
  await page.locator('#resetCode').fill('123456');
  await page.locator('#resetConfirmation').fill('VACIAR PROYECTO');
  // El aviso de solicitud se oculta tras 3,2 s y dispara otro render.
  await page.waitForTimeout(3700);
  assert.equal(await page.locator('#resetApproval').inputValue(), approval);
  assert.equal(await page.locator('#resetPassword').inputValue(), 'contraseña de prueba');
  assert.equal(await page.locator('#resetCode').inputValue(), '123456');
  assert.equal(await page.locator('#resetConfirmation').inputValue(), 'VACIAR PROYECTO');
  // V-08: la ventana tiene dos botones que cierran (la ✕ nueva y «Cancelar»);
  // se pulsa la ✕, que es la que el usuario ve arriba a la derecha.
  await page.locator('#resetProjectForm [data-act="close-modal"].cerrar-btn').click();
  const history=await page.evaluate(async()=>{const r=await fetch('/api/operations/maintenance-history',{headers:{'X-CP':'1'}});return r.json();});
  assert.ok(history.events.some(e=>e.action==='MAINTENANCE_PREFLIGHT'));
  await page.goto(fixture.url+'/access-diagnostics.html');
  await page.locator('#refresh').click();
  await page.waitForFunction(()=>document.querySelector('#summary').textContent.includes('compatible'));
  await mkdir('artifacts/visual',{recursive:true});
  for(const width of [390,1440]) {
    await page.setViewportSize({width,height:1000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.screenshot({path:`artifacts/visual/access-diagnostics-${width}.png`,fullPage:true});
  }
  console.log('OK — real UI clicks: invalid license, network loss, activation, wrong/correct 2FA, checklist confirmation and audited reopening');
} finally {await browser?.close();child.stdin.end('\n');setTimeout(()=>child.kill(),2000).unref();}
