import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__pickupAudit={view,lab,clock,step,place,selectKind,controllers,match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href);
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','grid');
 const trial=await page.evaluate(()=>{
  const a=window.__pickupAudit;
  document.querySelector('#randomize').checked=false;
  document.querySelector('#seed').value='42';
  document.querySelector('#reset').click();
  a.clock.setPaused(true);
  const spawn=(kind,x,z,yaw,team)=>{
   if(team)document.querySelector('#team-'+team).click();
   a.selectKind(kind);a.place({x,y:0,z},yaw);
  };
  spawn('plain',0,-2,0,'red');spawn('plain',0,8,Math.PI,'blue');spawn('loose-bat',.25,0,0);
  const m=a.match(),w=[...a.lab.weapons.values()][0];
  if(a.lab.dummyCount!==2||!w||w.joint)throw Error('catalog fixture failed: '+document.querySelector('#placement-status').textContent);
  const old=w.owner,handle=w.body.handle;
  // Hold the distant control opponent stationary to isolate the real
  // autonomous walk and grip of the red fighter. No position or grip is set.
  a.controllers[1].step=()=>{};
  let claims=0,reachable=0;
  for(let i=0;i<1200&&!w.joint;i++){
   a.clock.singleStep(a.step);
   claims+=Number(!!m.pickupTarget(0));reachable+=Number(!!m.pickupReach(0));
  }
  return {old,handle,stillSame:handle===w.body.handle,owner:w.owner,claims,reachable,pickups:m.pickups,
   attached:!!w.joint,oldGone:!a.lab.weapons.has(old),repairs:a.lab.integrityRepairs,tick:a.lab.simulationTick};
 });
 assert.ok(trial.claims>0&&trial.reachable>0,JSON.stringify(trial));
 assert.ok(trial.stillSame&&trial.owner===0&&trial.attached&&trial.oldGone,JSON.stringify(trial));
 assert.equal(trial.pickups,1);assert.equal(trial.repairs,0);assert.deepEqual(errors,[]);
 console.log('WEAPON_PICKUP_BROWSER_OK',JSON.stringify(trial));
}finally{await browser.close();}
