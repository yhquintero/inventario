/** Real isolated server + browser requests; no production credentials or database. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {chromium} from 'playwright';
const child=spawn(process.env.PYTHON || 'python3',['tools/access_flow_fixture.py'],{stdio:['pipe','pipe','pipe']});
let browser;
try {
  const fixture=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Fixture startup timeout')),20000);
    child.on('exit',code=>{clearTimeout(timer);reject(new Error(`Fixture exit ${code}`));});
    createInterface({input:child.stdout}).on('line',line=>{if(line.startsWith('FIXTURE ')){clearTimeout(timer);resolve(JSON.parse(line.slice(8)));}});
    child.stderr.on('data',()=>{}); // Never echo credentials/response bodies.
  });
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})});
  const page=await browser.newPage();
  await page.goto(fixture.url+'/access-diagnostics.html');
  const result=await page.evaluate(async f=>{
    async function api(path,body){const r=await fetch('/api'+path,{method:body?'POST':'GET',headers:{'X-CP':'1','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};}
    const before=await api('/license/status');
    const invalid=await api('/license/activate',{key:'invalid'});
    const activated=await api('/license/activate',{key:f.key});
    const maintenance=await api('/maintenance/status');
    const challenge=await api('/login',{username:f.username,password:f.password,useChallenge:true});
    const login=await api('/login',{challengeId:challenge.data.challengeId,code:f.code});
    const check=await api('/operations/checklist');
    const reopen=await api('/operations/maintenance',{enabled:false,reason:'Browser isolated regression'});
    const history=await api('/operations/maintenance-history');
    return {before:before.data.valid,invalid:invalid.status,activated:activated.status,maintenance:maintenance.data.enabled,challenge:challenge.data.need2fa,login:login.status,check:check.status,reopen:reopen.data.maintenance?.enabled,audited:history.data.events?.some(e=>e.action==='MAINTENANCE_PREFLIGHT')};
  },fixture);
  assert.deepEqual(result,{before:false,invalid:400,activated:200,maintenance:true,challenge:true,login:200,check:200,reopen:0,audited:true});
  await page.locator('#refresh').click();
  await page.waitForFunction(()=>document.querySelector('#summary').textContent.includes('compatible'));
  await mkdir('artifacts/visual',{recursive:true});
  for(const width of [390,1440]) {
    await page.setViewportSize({width,height:1000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.screenshot({path:`artifacts/visual/access-diagnostics-${width}.png`,fullPage:true});
  }
  console.log('OK — real browser/server: activation, 2FA cookie session, checklist, reopening and audit; diagnostics rendered');
} finally {await browser?.close();child.stdin.end('\n');setTimeout(()=>child.kill(),2000).unref();}
