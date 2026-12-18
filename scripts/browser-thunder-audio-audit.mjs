// Exercise the playable catalog and real Rapier contacts; the page hook only
// observes events and drives the real simulation in bounded, real-time batches.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try{
 const seed=Number(process.env.THUNDER_AUDIT_SEED??'1640531537'); // first spawn is seed 42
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
 await page.waitForFunction(()=>window.__audit.audio.fixed.decoded.has('thunder'));
 await page.evaluate(()=>{
  const a=window.__audit;window.events=[];window.recovery=[];window.arcReceipts=[];
  const emit=a.view.thunderFX.emit.bind(a.view.thunderFX);
  a.view.thunderFX.emit=(...args)=>{
   const emitted=emit(...args);
   if(emitted){a.view.thunderFX.sync(0);window.arcReceipts.push({tick:a.lab.simulationTick,visible:a.view.thunderFX.mesh.visible,vertices:a.view.thunderFX.mesh.geometry.drawRange.count});}
   return emitted;
  };
  const old=a.audio.play.bind(a.audio);
  a.audio.play=(cue,gain,rank,p,...tail)=>{
   let support;
   if(/electric|thunder/.test(cue))support={voices:a.audio.playing.map(({bus,score})=>({bus,score})),distance:a.audio.spatial(p).dist,wall:a.audio.ctx.currentTime};
   const delivered=old(cue,gain,rank,p,...tail);
   if(support)window.events.push({cue,rank,gain,tick:a.lab.simulationTick,physical:a.match()?.electricHits,delivered,...support});
   return delivered;
  };
 });
 async function spawn(team,type,z,yaw,count){
  await page.locator('#team-'+team).click();await page.locator('#add-'+type).click();
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const point=await page.evaluate(z=>{const a=window.__audit,r=a.view.renderer.domElement.getBoundingClientRect();a.view.camera.updateMatrixWorld(true);const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);return {x:Math.round(r.left+(p.x+1)*r.width/2),y:Math.round(r.top+(1-p.y)*r.height/2)};},z);
  await page.mouse.click(point.x,point.y);
  for(let i=0;i<yaw;i++)await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyF');await page.waitForFunction(n=>window.__audit.lab.dummyCount===n,count);
 }
 await spawn('red','thunder',-2,0,1);
 await spawn('blue','dummy',2,12,2);
 await page.evaluate(()=>{
  const a=window.__audit;
  a.clock.setPaused(true);
  a.view.camera.position.set(0,3,5);
  a.view.controls.target.set(0,1,0);
  a.view.controls.update();
 });
 const tickSize=3, normalFrameMs=tickSize*1000/60;
 let result;
 const begin=Date.now();
 for(let i=0;i<420;i++){
  result=await page.evaluate(tickSize=>{
   const a=window.__audit,m=a.match(),w=a.lab.weapons.get(0);
   a.audio.listener(a.view.camera.position,a.view.controls.target);
   for(let j=0;j<tickSize;j++){
    if(w.remaining===1)window.recovery.push({tick:a.lab.simulationTick+1,held:!!w.joint,range:a.audio.nearby(w.body.translation(),25),distance:a.audio.spatial(w.body.translation()).dist,worldAudio:a.audio.active});
    a.clock.singleStep(a.step);
   }
   return {events:window.events,arcs:window.arcReceipts,recovery:window.recovery,bats:m.batHits,physical:m.electricHits,discharges:w.discharges,finished:m.finished,tick:a.lab.simulationTick};
  },tickSize);
  if(result.events.some(e=>e.cue==='thunder-strike'&&e.delivered)&&result.events.some(e=>e.cue==='thunder-ready'&&e.delivered))break;
  // AudioContext uses wall time, so don't pack seconds of production Foley
  // into a few milliseconds. Never make up time with back-to-back batches.
  await new Promise(resolve=>setTimeout(resolve,normalFrameMs));
 }
 console.log('THUNDER_AUDIO_BROWSER',JSON.stringify({seed,wallMs:Date.now()-begin,...result}));
 const strikes=result.events.filter(e=>e.cue==='thunder-strike');
 const ready=result.events.filter(e=>e.cue==='thunder-ready');
 assert.equal(result.discharges,result.physical);
 assert.equal(result.arcs.length,result.discharges);
 assert.ok(result.arcs.every(a=>a.visible&&a.vertices>=36));
 assert.equal(strikes.length,result.discharges);
 assert.ok(strikes.some(e=>e.delivered),'charged hit should play in the arena');
 assert.ok(ready.some(e=>e.delivered),'recovery should play its own cue');
 assert.ok(strikes.every(e=>e.rank===5));
 assert.ok(ready.every(e=>e.rank===0&&e.gain<strikes[0].gain));
 assert.equal(ready[0].tick-strikes[0].tick,240,'ready cue runs exactly at full recharge');
 assert.ok(ready[0].wall-strikes[0].wall>=3.9,'audio timeline must have room to finish prior cues');
 assert.ok(!result.events.some(e=>e.cue==='electric'),'old common zap does not double or replace either sound');
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
