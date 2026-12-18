// Exercise the playable catalog and real Rapier contacts; the page hook only
// observes events and lets the audit advance time without rendering every tick.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:950}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,audio,match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','grid');
 await page.locator('#audio-toggle').click();
 await page.waitForFunction(()=>window.__audit.audio.fixed.decoded.has('thunder'));
 await page.evaluate(()=>{
  const a=window.__audit;window.events=[];
  const old=a.audio.play.bind(a.audio);
  a.audio.play=(cue,gain,rank,p,...tail)=>{
   const delivered=old(cue,gain,rank,p,...tail);
   if(/electric|thunder/.test(cue))window.events.push({cue,rank,gain,tick:a.lab.simulationTick,physical:a.match()?.electricHits,delivered});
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
 await page.evaluate(()=>{const a=window.__audit;a.clock.setPaused(true);a.audio.listener({x:0,y:4,z:7},{x:0,y:1,z:0});});
 let result;
 for(let i=0;i<110;i++){
  result=await page.evaluate(()=>{
   const a=window.__audit;for(let j=0;j<20;j++)a.step();
   const m=a.match(),w=a.lab.weapons.get(0);
   return {events:window.events,bats:m.batHits,physical:m.electricHits,discharges:w.discharges,finished:m.finished};
  });
  if(result.events.some(e=>e.cue==='thunder-strike'&&e.delivered)&&result.events.some(e=>e.cue==='thunder-ready'&&e.delivered))break;
 }
 console.log('THUNDER_AUDIO_BROWSER',JSON.stringify(result));
 const strikes=result.events.filter(e=>e.cue==='thunder-strike');
 const ready=result.events.filter(e=>e.cue==='thunder-ready');
 assert.equal(result.discharges,result.physical);
 assert.equal(strikes.length,result.discharges);
 assert.ok(strikes.some(e=>e.delivered),'charged hit should play in the arena');
 assert.ok(ready.some(e=>e.delivered),'recovery should play its own cue');
 assert.ok(strikes.every(e=>e.rank===5));
 assert.ok(ready.every(e=>e.rank===0&&e.gain<strikes[0].gain));
 assert.ok(ready[0].tick-strikes[0].tick>=240,'ready cue cannot be mistaken for contact or play before recharge');
 assert.ok(!result.events.some(e=>e.cue==='electric'),'old common zap does not double or replace either sound');
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
