import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4636'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4637')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 for(const [version,url] of urls.entries()){
  const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:42,'render-quality':'50',ffa:false})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,grab,audio,step,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const audio=page.locator('#audio-toggle');
  await audio.click();await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.fixed.ready('contact-details'));
  await page.evaluate(async()=>{
   const a=window.__audit;
   const {ActiveRagdollController}=await import('/src/active-ragdoll.ts');
   a.clock.advance=()=>0;a.clock.setPaused(true);
   const id=a.lab.addDummyAt({x:0,y:0,z:0},0,42,'red'),m=a.match();
   m.addFighter(id);a.controllers[id]=new ActiveRagdollController(a.lab,id);
   window.__weapon=m.equipFist(id);
   const aa=a.audio,play=aa.play.bind(aa),option=aa.option.bind(aa);let take=null;window.__equipment=[];
   aa.option=(...args)=>{const entry=option(...args);if(entry)take=entry.take;return entry;};
   aa.play=(cue,...args)=>{take=null;const did=play(cue,...args);if(did&&(cue==='drop'||cue==='pickup'))window.__equipment.push({cue,bank:take?.bank,id:take?.id});return did;};
   for(let i=0;i<80;i++)a.step();
   a.lab.collapse();a.view.sync(a.lab,1,null);
  });
  // Both variants have a known mounted item before the mute.
  const baseline=await page.evaluate(()=>({held:!!window.__weapon?.joint,tick:window.__audit.lab.simulationTick}));
  assert.equal(baseline.held,true);
  await audio.click();await page.waitForFunction(()=>!window.__audit.audio.active);
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(()=>{
   const {view,audio}=window.__audit,w=window.__weapon,p=w.glove.translation(),r=view.renderer.domElement.getBoundingClientRect();
   for(const [dx,dz] of [[4,3],[4,-2],[6,0],[-4,3],[0,6]]){
    view.camera.position.set(p.x+dx,p.y+.75,p.z+dz);view.controls.target.set(p.x,p.y,p.z);view.controls.update();view.camera.updateMatrixWorld(true);
    audio.listener(view.camera.position,view.controls.target);
    const q=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera),x=r.left+(q.x+1)*r.width/2,y=r.top+(1-q.y)*r.height/2;
    for(const ox of [0,4,-4,8,-8,12,-12])for(const oy of [0,4,-4,8,-8,12,-12])if(view.pick(x+ox,y+oy)?.part.body===w.glove)return {x:x+ox,y:y+oy};
   }
   return null;
  });
  assert.ok(pick,'genuine visible Spring glove');
  await page.mouse.move(pick.x,pick.y);await page.mouse.down();
  await page.waitForFunction(()=>window.__audit.grab.part?.body===window.__weapon.glove);
  await page.keyboard.press('KeyG');await page.mouse.up();
  const muted=await page.evaluate(()=>({tick:window.__audit.lab.simulationTick,held:!!window.__weapon.joint,events:window.__equipment}));
  assert.deepEqual(muted,{tick:baseline.tick,held:false,events:[]});
  await audio.click();await page.waitForFunction(()=>window.__audit.audio.active);
  const resumed=await page.evaluate(()=>{
   for(let i=0;i<3;i++)window.__audit.step();
   return {events:window.__equipment,repairs:window.__audit.lab.integrityRepairs};
  });
  assert.equal(resumed.events.length,version?0:1,JSON.stringify({version,resumed}));
  assert.ok(resumed.events.every(e=>e.cue==='drop'&&e.bank==='contact-details'&&e.id?.startsWith('drop-')));
  assert.equal(resumed.repairs,0);assert.deepEqual(errors,[]);
  console.log('MUTED_EQUIPMENT_FOLEY_BROWSER_OK',JSON.stringify({version,originalMuteTick:muted.tick,...resumed}));
  await page.close();
 }
}finally{await browser.close();}
