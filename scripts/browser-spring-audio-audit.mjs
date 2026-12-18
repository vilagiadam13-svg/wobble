// Exercise the playable catalog and real Rapier contacts; the page hook only
// observes events and drives the real simulation in bounded, real-time batches.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try{
 const seed=Number(process.env.SPRING_AUDIT_SEED??'1640531537'); // first spawn is seed 42
 assert.ok(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff);
 const page=await browser.newPage({viewport:{width:1440,height:950}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,audio,match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 // The normal play page hides the debug controls. Configure a fixed seed,
 // then let the ordinary arena change/reset path apply it. Freeze the auto
 // driver so catalog layout and initial poses aren't set by renderer speed.
 await page.evaluate(seed=>{
  document.querySelector('#randomize').checked=false;
  document.querySelector('#seed').value=String(seed);
  window.__audit.clock.advance=()=>0;
 },seed);
 await page.selectOption('#arena','grid');
 assert.equal(await page.locator('#seed').inputValue(),String(seed));
 await page.locator('#audio-toggle').click();
 await page.waitForFunction(()=>window.__audit.audio.fixed.decoded.has('spring-ready'));

 await page.evaluate(()=>{
  const a=window.__audit;window.springAudit=[];
  let take=null;
  const get=a.audio.option.bind(a.audio),old=a.audio.play.bind(a.audio);
  a.audio.option=(...args)=>{const entry=get(...args);if(entry)take=entry.take;return entry;};
  a.audio.play=(cue,gain,...args)=>{
   take=null;const delivered=old(cue,gain,...args);
   if(delivered&&['spring','springfire','spring-ready'].includes(cue)){
    const w=a.lab.fists.get(0);
    window.springAudit.push({cue,gain,take:take?.id,bank:take?.bank,tick:a.lab.simulationTick,shots:w?.shots,ready:w?.ready,age:w?.age,hits:a.match()?.fistHits});
   }
   return delivered;
  };
 });
 async function spawn(team,type,z,yaw,count){
  await page.locator('#team-'+team).click();await page.locator('#add-'+type).click();
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const point=await page.evaluate(z=>{const a=window.__audit,r=a.view.renderer.domElement.getBoundingClientRect();a.view.camera.updateMatrixWorld(true);const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);return {x:Math.round(r.left+(p.x+1)*r.width/2),y:Math.round(r.top+(1-p.y)*r.height/2)};},z);
  await page.mouse.click(point.x,point.y);for(let i=0;i<yaw;i++)await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyF');await page.waitForFunction(n=>window.__audit.lab.dummyCount===n,count);
 }
 await spawn('red','fist',-1.7,0,1);await spawn('blue','dummy',1.65,12,2);
 await page.evaluate(()=>{
  const a=window.__audit;a.clock.setPaused(true);
  a.view.camera.position.set(0,3,5);a.view.controls.target.set(0,1,0);a.view.controls.update();
 });
 let result;
 for(let i=0;i<380;i++){
  result=await page.evaluate(()=>{
   const a=window.__audit,w=a.lab.fists.get(0);
   a.audio.listener(a.view.camera.position,a.view.controls.target);
   for(let j=0;j<4;j++)a.clock.singleStep(a.step);
   return {events:window.springAudit,shots:w.shots,hits:a.match().fistHits,tick:a.lab.simulationTick};
  });
  if(result.hits>0&&['spring','springfire','spring-ready'].every(c=>result.events.some(e=>e.cue===c)))break;
  // Advance wall-clock time so the mixer admits the real launch/hit/latch sequence.
  await new Promise(resolve=>setTimeout(resolve,58));
 }
 console.log('SPRING_AUDIO_BROWSER',JSON.stringify(result));
 assert.ok(result.shots>0&&result.hits>0);
 const fire=result.events.find(e=>e.cue==='springfire');
 const ready=result.events.find(e=>e.cue==='spring-ready'&&e.shots===fire?.shots);
 const contact=result.events.find(e=>e.cue==='spring');
 assert.ok(fire?.take?.startsWith('springfire-')&&contact?.hits>=1,JSON.stringify(result));
 assert.ok(ready?.take?.startsWith('spring-ready-')&&ready.bank==='spring-ready'&&ready.age===0,JSON.stringify(result));
 assert.ok(ready.gain<fire.gain&&ready.tick-fire.tick>=95,JSON.stringify(result));
 assert.equal(result.events.filter(e=>e.cue==='spring-ready'&&e.shots===ready.shots).length,1);
 assert.deepEqual(errors,[]);
 console.log('SPRING_AUDIO_BROWSER_OK');
}finally{await browser.close();}
