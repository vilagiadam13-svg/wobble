// Browser integration of actual catalog placement and production fighter decisions.
// Read-only audit hook exposes deterministic stepping; it does not edit the fighters.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__duelAudit={view,lab,clock,step,audio,armor:()=>footmanArmor(lab),match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','grid');
 await page.locator('#advanced').evaluate(el=>el.open=true);
 await page.locator('#randomize').uncheck();
 await page.locator('#seed').fill('1640531537'); // first production spawn seed 42
 await page.locator('#reset').click();
 await page.locator('#ffa').check();
 await page.locator('#physical-damage').check();
 await page.locator('#remove-corpses').uncheck();
 async function spawn(team,z,yaw,count,kind){
  await page.locator('#team-'+team).click();await page.locator('#add-'+kind).click();
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const point=await page.evaluate(z=>{const a=window.__duelAudit,r=a.view.renderer.domElement.getBoundingClientRect();a.view.camera.updateMatrixWorld(true);const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);return {x:Math.round(r.left+(p.x+1)*r.width/2),y:Math.round(r.top+(1-p.y)*r.height/2)};},z);
  await page.mouse.click(point.x,point.y);
  for(let i=0;i<yaw;i++)await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyF');await page.waitForFunction(n=>window.__duelAudit.lab.dummyCount===n,count);
 }
 await page.locator('#audio-toggle').click();
 await page.waitForFunction(()=>window.__duelAudit.audio.active);
 await page.evaluate(()=>{const a=window.__duelAudit,play=a.audio.play.bind(a.audio);window.__ramAudio=[];window.__ramAttempted=[];a.audio.play=(cue,...args)=>{window.__ramAttempted.push(cue);const heard=play(cue,...args);if(heard)window.__ramAudio.push(cue);return heard;};});
 await spawn('red',-2.5,0,1,'ram');await spawn('blue',2.5,12,2,'dummy');
 const start=await page.evaluate(()=>{const a=window.__duelAudit;a.clock.setPaused(true);return {teams:[a.lab.team(0),a.lab.team(1)],equipment:[...a.lab.footmanWeapons.values()].map(w=>!!w.ram&&!!w.sword.joint&&!!w.shield.joint),armor:[a.armor().attached(0).length,a.armor().attached(1).length]};});
 assert.deepEqual(start,{teams:['red','blue'],equipment:[true],armor:[9,0]});
 const actions=new Set();
 let result;
 for(let i=0;i<135;i++){
  result=await page.evaluate(()=>{
   const a=window.__duelAudit,m=a.match(),seen=new Set();let peakSpeed=0;
   for(let j=0;j<8;j++){
    a.step();
    seen.add(m.fighters[0].action);
    const v=a.lab.get('pelvis',0).body.linvel();peakSpeed=Math.max(peakSpeed,Math.hypot(v.x,v.z));
   }
   return {seen:[...seen],health:m.health,charges:m.ramCharges,hits:m.ramHits,blocks:m.ramBlocks,
    last:m.lastZone,tick:a.lab.simulationTick,repairs:a.lab.integrityRepairs,peakSpeed,draws:a.view.renderer.info.render.calls,
    model:!!a.view.footmen.root.getObjectByName('ram-shield'),cap:!!a.view.footmen.root.getObjectByName('ram-kit-bucket-shell')};
  });
  assert.equal(result.repairs,0);
  for(const name of result.seen)actions.add(name);
  if(result.hits>0&&actions.has('recover'))break;
  await page.waitForTimeout(125); // Web Audio time must advance with scripted simulation ticks.
 }
 console.log('RAM_BROWSER',JSON.stringify({...result,actions:[...actions]}));
 assert.ok(result.charges>0&&result.hits>0&&result.hits<=result.charges&&result.health[1]<100);
 assert.ok(actions.has('windup')&&actions.has('strike')&&actions.has('recover'));
 assert.ok(result.model&&result.cap&&result.draws>0);
 const heard=await page.evaluate(()=>[...new Set(window.__ramAudio)]);
 const attempted=await page.evaluate(()=>[...new Set(window.__ramAttempted)]);
 // This test batches many 60 Hz simulation ticks into one AudioContext
 // interval, so ambient Foley may fill the bus. Semantic dispatch is exact;
 // the actual output gate is checked on the clean hit.
 assert.ok(heard.includes('ram-launch')&&attempted.includes('ram-launch')&&heard.includes('ram-hit')&&!attempted.includes('shield'),JSON.stringify({heard,attempted}));

 if(process.env.RAM_SCREENSHOT){
  await page.evaluate(()=>{
   const {view,lab}=window.__duelAudit,head=lab.get('head',0).body,at=head.translation(),q=head.rotation();
   view.controls.target.set(at.x,at.y-.57,at.z);
   view.camera.position.copy(view.camera.position.clone().set(1.0,.03,3.5).applyQuaternion(q).add(view.controls.target));
   view.controls.update();view.render(performance.now());
  });
  await page.screenshot({path:process.env.RAM_SCREENSHOT});
  await page.locator('#camera').click();
 }

 await page.locator('#reset').click();await page.waitForFunction(()=>window.__duelAudit.lab.dummyCount===0&&window.__duelAudit.lab.footmanWeapons.size===0&&window.__duelAudit.view.footmen.root.children.length===0);
 // Same deterministic setup with the actual physical-damage toggle off.
 await page.locator('#physical-damage').uncheck();
 await spawn('red',-2.5,0,1,'ram');await spawn('blue',2.5,12,2,'dummy');
 const ghost=await page.evaluate(()=>{
  const a=window.__duelAudit;a.clock.setPaused(true);
  for(let i=0;i<330;i++)a.step();
  const m=a.match();return {launches:m.ramCharges,hits:m.ramHits,blocks:m.ramBlocks,opponentHealth:m.health[1],repairs:a.lab.integrityRepairs};
 });
 assert.ok(ghost.launches>0,'negative control actually charged');
 assert.deepEqual({...ghost,launches:0},{launches:0,hits:0,blocks:0,opponentHealth:100,repairs:0});
 console.log('RAM_NEGATIVE_BROWSER',JSON.stringify(ghost),'RAM_AUDIO',JSON.stringify({heard,attempted}));
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
