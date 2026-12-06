const summary=document.querySelector('#summary'), output=document.querySelector('#report');
let report;
async function read(path) {
  try {
    const r=await fetch(path,{cache:'no-store',credentials:'same-origin',headers:{'X-CP':'1'},signal:AbortSignal.timeout(10000)});
    if(!r.ok) return null;
    return await r.json();
  } catch {return null;}
}
async function refresh(){
  document.querySelector('#refresh').disabled=true;
  document.querySelector('#export').disabled=true;
  summary.textContent='Consultando…';
  const [health,license,maintenance]=await Promise.all(['/api/health','/api/license/status','/api/maintenance/status'].map(read));
  const compatible=health?.capabilities?.includes('license-maintenance-recovery')===true;
  report={web:{diagnosticRevision:84},checkedAt:new Date().toISOString(),server:{identified:health?.app==='NovaGest',fingerprint:typeof health?.codeFingerprint==='string' && /^[a-f0-9]{64}$/.test(health.codeFingerprint)?health.codeFingerprint:null,version:typeof health?.version==='string'?health.version.slice(0,40):null,revision:typeof health?.apiRevision==='number'?health.apiRevision:null,restartRequired:health?.restartRequired===true,renewalDuringMaintenance:compatible,time:typeof health?.time==='number'?health.time:null},license:{verified:typeof license?.valid==='boolean',valid:license?.valid===true,expiresAt:typeof license?.expiresAt==='number'?license.expiresAt:null},maintenance:{verified:typeof maintenance?.enabled==='boolean',enabled:maintenance?.enabled===true}};
  summary.textContent=!health?'Servidor sin verificar':health.restartRequired?'REINICIO PENDIENTE':!compatible?'SERVIDOR ANTIGUO O CAPACIDAD NO CONFIRMADA':'Servidor compatible con renovación durante mantenimiento';
  document.querySelector('#server-state').textContent=!report.server.identified?'Sin verificar':report.server.restartRequired?'Reinicio pendiente':compatible?'Compatible':'Revisión no confirmada';
  document.querySelector('#license-state').textContent=!report.license.verified?'Sin verificar':report.license.valid?'Válida':'Requiere activación';
  document.querySelector('#maintenance-state').textContent=!report.maintenance.verified?'Sin verificar':report.maintenance.enabled?'Mantenimiento activo':'Disponible';
  document.querySelector('#build-state').textContent=`Web: diagnóstico v84 · API: ${report.server.revision ?? 'desconocida'} · versión ${report.server.version ?? 'desconocida'} · huella ${report.server.fingerprint?.slice(0,12) ?? 'no disponible'}`;
  output.textContent=JSON.stringify(report,null,2);
  document.querySelector('#refresh').disabled=false;
  document.querySelector('#export').disabled=false;
}
document.querySelector('#refresh').onclick=refresh;
document.querySelector('#export').onclick=()=>{if(!report)return;const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='novagest-access-diagnostics.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
refresh();
