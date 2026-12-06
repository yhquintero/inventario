/** Real Web UI with fictional API fixtures. Screenshots + geometry, JavaScript and contrast gates. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';
import { reference } from './visual_reference.mjs';
import { ROLE_ORDER, can } from '../web/js/calc.js';

const root = resolve('web'), output = resolve('artifacts/visual');
await mkdir(output, {recursive:true});
const mime = {'.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.woff2':'font/woff2'};
const server = createServer(async(req,res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://test').pathname.replace(/^\/$/,'/index.html'));
  if (!path.startsWith(root + sep)) {res.writeHead(403); res.end(); return;}
  try {res.setHeader('Content-Type',mime[extname(path)] || 'application/octet-stream'); res.end(await readFile(path));}
  catch {res.writeHead(404); res.end();}
});
await new Promise(r => server.listen(0,'127.0.0.1',r));
let browser;
const reports = [];
try {
  browser = await chromium.launch({headless:true, ...(process.env.CHROMIUM_EXECUTABLE_PATH ? {executablePath:process.env.CHROMIUM_EXECUTABLE_PATH} : {})});
  for (const role of ROLE_ORDER) for (const theme of ['light','dark']) for (const width of [1440,390]) {
    const context = await browser.newContext({viewport:{width,height:900}, serviceWorkers:'block', reducedMotion:'reduce'});
    await context.addInitScript(() => localStorage.setItem('novagest.tour','1'));
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date('2026-12-04T12:00:00Z'));
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const state = {
      products:[{id:'fixture',name:'ARTÍCULO FICTICIO PARA PRUEBAS',category:'General',stockInicial:12,stockActual:12,stocks:{w_principal:12},stocksInicial:{w_principal:12},precioVentaUsd:10,precioCostoUsd:5,minStock:1,comisionCup:0,observaciones:'Datos ficticios',createdAt:1}], movements:[], cuadres:[], rates:[], priceHistory:[], audit:[], customers:[], credits:[], fichas:[], ipvControls:[], surveys:[], warehouseEntries:[], weekly:{},
      warehouses:[{id:'w_principal',name:'ALMACÉN PRINCIPAL',code:'PRI',active:true,isDefault:true}, {id:'pinar',name:'PINAR DEL RÍO',location:'PINAR DEL RÍO, Pinar del Río',active:true}, {id:'artemisa',name:'ARTEMISA',location:'ARTEMISA, Artemisa',active:true}],
      settings:{businessName:'NEGOCIO FICTICIO · Prueba visual',theme,lowStockAlerts:false,sessionMinutes:60}
    };
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname;
      const body = path === '/api/license/status' ? {valid:true,hasLicense:true,clientName:'Prueba visual',type:'FULL',expiresAt:0,daysLeft:-1,features:['*']} :
        path === '/api/me' ? {user:{id:1,username:'visual',displayName:'Usuario ficticio',role,totpEnabled:true}} :
        path === '/api/state' ? {version:1,state,full:true,closedDays:[]} :
        path === '/api/health' ? {ok:true,instanceId:'visual',version:'test',salud:{uptimeSegundos:100}} : {ok:true};
      await route.fulfill({json:body});
    });
    const routes = ['home', ...(can(role,'INVENTORY_VIEW') ? ['inventory'] : []), ...(can(role,'VALUES_IMPORT') ? ['importValues'] : [])];
    for (const section of routes) {
      await page.goto(`http://127.0.0.1:${server.address().port}/#${section}`);
      try { await page.locator('.shell').waitFor(); }
      catch (error) {
        await page.screenshot({path:resolve(output,`${role}-${theme}-${width}-${section}-startup-failure.png`)});
        await writeFile(resolve(output,'startup-errors.json'),JSON.stringify({errors,body:await page.locator('body').innerText()},null,2));
        throw error;
      }
      await page.locator('.ng-coach summary img').waitFor();
      if (role === 'ADMINISTRADOR' && theme === 'dark' && section === 'home') {
        const icon = page.locator('.ng-coach > summary');
        assert.equal(await icon.getAttribute('aria-label'), 'Nova, tutor guiado. Abrir ayuda');
        assert.equal(await icon.locator('.coach-tooltip').isVisible(), false);
        await icon.focus();
        assert.equal(await icon.locator('.coach-tooltip').isVisible(), true);
        await page.keyboard.press('Enter');
        await page.locator('.ng-coach > section').waitFor();
        await page.locator('.ng-coach > section details summary').click();
        await page.getByRole('button',{name:'Arriba izquierda'}).click();
        // Un fotograma de margen: el movimiento se aplica en el manejador del
        // clic y no debe medirse a mitad de la escritura de estilos.
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const moved = await page.locator('.ng-coach').boundingBox();
        assert.ok(moved.x < 12 && moved.y < 12,
          `Keyboard-accessible positioning (x=${Math.round(moved.x)}, y=${Math.round(moved.y)})`);
        await page.keyboard.press('Escape');
        const start = await icon.boundingBox();
        // Un arrastre sintético de ratón (page.mouse) deja de llegar al asa en
        // cuanto el puntero sale de ella: sin una captura real del sistema, el
        // evento se entrega al elemento de debajo y el movimiento se corta a los
        // pocos píxeles. Se envían por eso PointerEvent al asa, que es exactamente
        // lo que el navegador entrega bajo captura, y se comprueba el resultado
        // (posición, persistencia y que el panel no se abra al arrastrar).
        const dragNova = async () => {
          await page.evaluate(([x, y, w]) => {
            const asa = document.querySelector('.ng-coach > summary');
            const r = asa.getBoundingClientRect();
            const ev = (tipo, cx, cy) => asa.dispatchEvent(new PointerEvent(tipo, {
              pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: tipo === 'pointerup' ? 0 : 1,
              clientX: cx, clientY: cy, bubbles: true, cancelable: true
            }));
            ev('pointerdown', r.left + 28, r.top + 28);
            for (let i = 1; i <= 8; i++) ev('pointermove', r.left + 28 + i * 12, r.top + 28 + i * 12);
            ev('pointerup', Math.min(w - 35, r.left + 124), r.top + 124);
          }, [start.x, start.y, width]);
          await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
          return page.locator('.ng-coach').boundingBox();
        };
        const dragged = await dragNova();
        assert.ok(dragged.y > start.y + 40,
          `Pointer drag moves Nova (de y=${Math.round(start.y)} a y=${Math.round(dragged.y)})`);
        assert.equal(await page.locator('.ng-coach').evaluate(el=>el.open),false, 'Dragging must not open the panel');
        await page.reload(); await page.locator('.shell').waitFor();
        const restored = await page.locator('.ng-coach').boundingBox();
        assert.ok(Math.abs(restored.y-dragged.y)<2, 'Position survives reload');
      }
      await page.evaluate(() => document.fonts.ready);
      const tag = `${role}-${theme}-${width}-${section}`;
      const heading = await page.locator('.tb-title').boundingBox();
      const bar = await page.locator('.topbar').boundingBox();
      assert.ok(Math.abs(heading.x+heading.width/2-bar.x-bar.width/2)<3, 'Heading not centered');
      assert.equal(await page.locator('.tb-title > .hint').evaluate(el => getComputedStyle(el).whiteSpace),'nowrap');

      const geometry = await page.evaluate(() => {
        const coach = document.querySelector('.ng-coach').getBoundingClientRect();
        return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,coach:{left:coach.left,right:coach.right,bottom:coach.bottom},height:innerHeight};
      });
      assert.ok(geometry.overflow <= 2, `${tag}: page overflow ${geometry.overflow}`);
      assert.ok(geometry.coach.left >= 0 && geometry.coach.right <= width + 1 && geometry.coach.bottom <= 901, `${tag}: tutor clipped`);
      const image = await page.screenshot({path:resolve(output,tag+'.png'),animations:'disabled',caret:'hide'});
      const baseline = await reference(tag,image,{browser:browser.version(),platform:process.platform,fixture:1},process.env.VISUAL_REFERENCE_DIR,process.env.CAPTURE_VISUAL_REFERENCE === '1');
      if (section === 'inventory') {
        await page.locator('[data-act="reorder-open"]').click();
        const box = await page.locator('.reorder-modal').boundingBox();
        assert.ok(box.x >= 0 && box.y >= 0 && box.x+box.width <= width+1 && box.y+box.height <= 901, `${tag}: modal clipped`);
        await page.screenshot({path:resolve(output,tag+'-modal.png')});
        const dialog = page.getByRole('dialog', {name:'Reposición sugerida'});
        await dialog.waitFor();
        const buttons = dialog.locator('button:visible:not([disabled])');
        await buttons.last().focus();
        await page.keyboard.press('Tab');
        assert.ok(await dialog.evaluate(el => el.contains(document.activeElement)), `${tag}: Tab escaped dialog`);
        await buttons.first().focus();
        await page.keyboard.press('Shift+Tab');
        assert.ok(await dialog.evaluate(el => el.contains(document.activeElement)), `${tag}: Shift+Tab escaped dialog`);
        await page.keyboard.press('Escape');
        assert.equal(await page.getByRole('dialog').count(),0,`${tag}: Escape did not close dialog`);
      }
      if (width > 860) {
        await page.locator('[data-act="drawer"]').click();
        assert.equal(await page.locator('#primaryRail').isVisible(),false);
        await page.locator('[data-act="drawer"]').click();
      }
      await page.addScriptTag({path:resolve('tools/node_modules/axe-core/axe.min.js')});
      const contrast = await page.evaluate(async () => {
        const result = await window.axe.run(document, {runOnly:{type:'rule',values:['color-contrast']}});
        return result.violations.map(v => ({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)}));
      });
      reports.push({tag,geometry,contrast,baseline,errors:[...errors]});
      assert.deepEqual(errors,[],`${tag}: JS errors`);
      assert.deepEqual(contrast,[],`${tag}: insufficient text contrast`);
    }
    await context.close();
  }
  for (const maintenance of [false,true]) for (const width of [1280,390]) {
    const context = await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
    const page = await context.newPage();
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      const body = path === '/api/maintenance/status' ? {ok:true,enabled:maintenance} : path === '/api/license/status' ? {valid:true,hasLicense:true,clientName:'Prueba',type:'FULL',daysLeft:-1,features:['*']} : path === '/api/me' ? {user:null} : path === '/api/login' ? {need2fa:true,challengeId:'fictional-challenge'} : {ok:true};
      return route.fulfill({json:body});
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.locator('#loginForm').waitFor();
    assert.equal(await page.getByText(maintenance ? 'Acceso de Administradores' : 'Entrar a la tienda',{exact:true}).count(),1);
    await page.locator('[data-act="license-manage"]').click();
    await page.locator('.license-management-open').waitFor();
    assert.equal(await page.locator('#loginForm').count(),0,'License management must remove login form');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+2),'License management overflow');
    await page.screenshot({path:resolve(output,`license-management-${maintenance}-${width}.png`)});
    await page.locator('[data-act="license-close"]').click();
    await page.locator('#loginForm').waitFor();
    await page.screenshot({path:resolve(output,`${maintenance?'maintenance-login':'normal-login'}-${width}.png`)});
    const account = 'usuario<prueba>&'; // Escaping regression, fictional API fixture only.
    await page.locator('#loginForm [name="username"]').fill(account);
    await page.locator('#loginForm [name="password"]').fill('Fictional-password-2026!');
    await page.locator('[data-act="password-visibility"]').click();
    assert.equal(await page.locator('#loginPassword').getAttribute('type'),'text');
    await page.locator('[data-act="password-visibility"]').click();
    assert.equal(await page.locator('#loginPassword').getAttribute('type'),'password');
    await page.locator('#loginPassword').evaluate(el => el.dispatchEvent(new KeyboardEvent('keydown',{key:'A',modifierCapsLock:true,bubbles:true})));
    assert.equal(await page.locator('#loginCapsLock').isVisible(),true);

    await page.locator('#loginForm button[type="submit"], #loginForm button.btn:not([type])').first().click();
    await page.locator('#code2fa').waitFor();
    assert.equal(await page.locator('#twoFactorAccount bdi').innerText(),account);
    assert.equal(await page.locator('#twoFactorAccount prueba').count(),0);
    assert.equal(await page.locator('#code2fa').getAttribute('aria-describedby'),'twoFactorAccount');
    assert.equal(await page.locator('.shell').count(),0,'2FA pending is not an authenticated session');
    await page.locator('.two-factor-help summary').click();
    await page.locator('#code2fa').fill('000000');
    const requestPromise = page.waitForRequest(r => r.url().endsWith('/api/login'));
    await page.locator('#loginForm button.btn:not([type])').first().click();
    const payload = (await requestPromise).postDataJSON();
    assert.equal(payload.challengeId,'fictional-challenge');
    assert.equal('password' in payload,false,'Never retransmit the password with the code');
    await page.locator('#code2fa').waitFor();

    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+2),'2FA overflow');
    await page.screenshot({path:resolve(output,`two-factor-${maintenance}-${width}.png`)});
    await page.locator('[data-act="back-login"]').click();
    await page.locator('#loginForm [name="username"]').waitFor();
    assert.equal(await page.locator('#twoFactorAccount').count(),0,'Cancel must clear pending identity');

    await context.close();
  }
  // A restored administrator session must see the maintenance landing before the app.
  {
    let availability = true;
    const context = await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
    const page = await context.newPage();
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/maintenance/status' && availability === 'error') return route.fulfill({status:503,json:{error:'Unavailable fixture'}});
      const body = path === '/api/maintenance/status' ? {ok:true,enabled:availability,plan:{startsAt:1796385600,endsAt:1896389200,message:'<img src=x onerror=alert(1)>'}} :
        path === '/api/license/status' ? {valid:true,type:'FULL',daysLeft:-1,features:['*']} :
        path === '/api/me' ? {user:{id:1,username:'admin-test',displayName:'Administrador ficticio',role:'ADMINISTRADOR',totpEnabled:true}} :
        path === '/api/state' ? {version:1,full:true,closedDays:[],state:{products:[],movements:[],warehouses:[],settings:{theme:'dark'}}} : {ok:true};
      return route.fulfill({json:body});
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.locator('.maintenance-gate').waitFor();
    assert.equal(await page.locator('.shell').count(),0);
    assert.deepEqual(await page.locator('.maintenance-actions button').evaluateAll(buttons => buttons.map(b => b.dataset.act)), ['maintenance-enter','logout','maintenance-refresh']);
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({width,height:900});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `maintenance gate overflow at ${width}`);
      for (const button of await page.locator('.maintenance-actions button').all()) assert.equal(await button.isVisible(), true);
    }
    await page.setViewportSize({width:1280,height:900});
    assert.equal(await page.locator('.maintenance-plan img').count(),0,'Public notice must be escaped');
    assert.ok((await page.locator('.maintenance-plan').innerText()).includes('<img src=x onerror=alert(1)>'));
    await page.locator('[data-act="maintenance-refresh"]').click();
    await page.locator('#maintenanceFeedback').filter({hasText:'El mantenimiento continúa'}).waitFor();
    availability = 'error';
    await page.locator('[data-act="maintenance-refresh"]').click();
    await page.locator('#maintenanceFeedback').filter({hasText:'No se pudo verificar'}).waitFor();
    assert.equal(await page.locator('.maintenance-gate').count(),1,'Network failure must not reopen access');
    assert.equal(await page.locator('[data-act="maintenance-refresh"]').isDisabled(),false);
    availability = true;
    await page.screenshot({path:resolve(output,'maintenance-admin-gate.png')});
    await page.locator('[data-act="maintenance-enter"]').click();
    await page.locator('.shell').waitFor();
    await page.reload();
    await page.locator('.maintenance-gate').waitFor();
    availability = false;
    await page.locator('[data-act="maintenance-refresh"]').click();
    await page.locator('.shell').waitFor();
    assert.equal(await page.locator('.maintenance-gate').count(),0);
    // Re-open the gate and ensure the middle action actually signs out.
    availability = true;
    await page.reload();
    await page.locator('.maintenance-gate').waitFor();
    await page.locator('.maintenance-actions [data-act="logout"]').click();
    await page.locator('#loginForm').waitFor();
    assert.equal(await page.locator('.maintenance-gate').count(),0);
    await context.close();
  }
  console.log(`OK — ${reports.length} role/theme/viewport views captured and geometry checked.`);
} finally {
  await writeFile(resolve(output,'report.json'),JSON.stringify(reports,null,2));
  await browser?.close();
  await new Promise(r => server.close(r));
}
