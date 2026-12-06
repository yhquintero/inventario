import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const storage=new Map();
globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
if(!globalThis.navigator) globalThis.navigator={userAgent:'test'};
const module=await import('data:text/javascript;base64,'+Buffer.from(await readFile(new URL('../web/js/license.js',import.meta.url),'utf8')).toString('base64'));
globalThis.fetch=async()=>({status:423,ok:false,json:async()=>({maintenance:true,error:'blocked'})});
assert.equal((await module.activateLicense('fictional')).reason,'MAINTENANCE_ACTIVATION_BLOCKED');
globalThis.fetch=async()=>({status:503,ok:false,json:async()=>({})});
assert.equal((await module.fetchLicenseStatus()).unavailable,true);
globalThis.fetch=async()=>({status:200,ok:true,json:async()=>({valid:false,hasLicense:true})});
assert.equal((await module.fetchLicenseStatus()).unavailable,undefined);
assert.equal(module.isLicenseExpiringSoon({valid:true,daysLeft:30},30),true);
assert.equal(module.isLicenseExpiringSoon({valid:true,daysLeft:-1},30),false);
console.log('OK — maintenance-specific activation, transient errors vs invalid license, early warning');
for(const valid of [true,false]) {
  globalThis.fetch=async(path,options)=>path==='/api/license/activate'
    ? {status:423,ok:false,json:async()=>({maintenance:true})}
    : {status:200,ok:true,json:async()=>({valid,clientName:'fictional'})};
  const result=await module.activateLicense('fictional');
  assert.equal(result.ok,valid);
  if(valid) assert.equal(result.alreadyActive,true);
}
globalThis.fetch=async(path)=>{if(path==='/api/license/status')throw new Error('offline');return {status:423,ok:false,json:async()=>({maintenance:true})};};
assert.equal((await module.activateLicense('fictional')).ok,false,'Cached license must not bypass authoritative check');
console.log('OK — fresh active-license recovery; invalid/offline status cannot bypass maintenance activation');
