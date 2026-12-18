import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4190');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try {
 const page=await browser.newPage({viewport:{width:1440,height:950},deviceScaleFactor:1});
 page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{
  window.__powderAudioStarts=[];
  const original=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(at,offset,duration){
   if(offset!==undefined)window.__powderAudioStarts.push({offset,duration,bank:this.buffer});
   return original.apply(this,arguments);
  };
 });
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__powderAudit={view,lab,clock,step,controllers,audio,match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.evaluate(()=>{const a=window.__powderAudit;a.clock.advance=()=>0;document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='1640531537';});
 await page.selectOption('#arena','grid');
 await page.locator('#reset').click();
 await page.evaluate(()=>window.__powderAudit.clock.setPaused(true));
 await page.locator('#audio-toggle').click();
 await page.waitForFunction(()=>document.querySelector('#audio-toggle').getAttribute('aria-pressed')==='true'&&window.__powderAudit.audio.fixed.ready('powder')&&window.__powderAudit.audio.fixed.ready('powder-blast')&&window.__powderAudit.audio.fixed.ready('powder-fuse'));
 async function spawn(team,z,yaw,count,button){
  await page.locator('#team-'+team).click();await page.locator('#'+button).click();
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const point=await page.evaluate(z=>{const a=window.__powderAudit,r=a.view.renderer.domElement.getBoundingClientRect();a.view.camera.updateMatrixWorld(true);const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);return {x:Math.round(r.left+(p.x+1)*r.width/2),y:Math.round(r.top+(1-p.y)*r.height/2)};},z);
  await page.mouse.click(point.x,point.y);
  for(let i=0;i<yaw;i++)await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyF');await page.waitForFunction(n=>window.__powderAudit.lab.dummyCount===n,count);
 }

 await spawn('red',-2.55,0,1,'add-powder');await spawn('blue',2.55,12,2,'add-powder');
 await page.locator('#mode-camera').click();
 const res=await page.evaluate(async()=>{
  const a=window.__powderAudit,m=a.match(),cues=new Set(),take=m.powder.takeEvents.bind(m.powder);
  a.view.camera.position.set(0,3,5);a.view.controls.target.set(0,1,0);a.view.controls.update();a.audio.listener(a.view.camera.position,a.view.controls.target);
  let latestBlast=null;
  m.powder.takeEvents=()=>{const events=take();for(const event of events){cues.add(event.cue);if(event.cue==='pop')latestBlast=event.point;}return events;};
  let held=false,flight=false,warning=false,puff=false,max=0;
  a.clock.setPaused(true);
  for(let i=0;i<850;i++){
   a.step();max=Math.max(max,m.powder.toys.length);
   if(i%2===0){a.lab.collapse();a.view.sync(a.lab,1,null);
    held ||= [...a.view.powderVisuals.units.values()].some(k=>k.toy.visible);
    flight ||= a.view.powderVisuals.cord.count>0;
    warning ||= a.view.powderVisuals.ember.count>0;
    puff ||= a.view.powderVisuals.effects.children.some(k=>k.visible);}
   if(m.powderHits>0&&puff)break;
   if(i%18===17)await new Promise(r=>setTimeout(r,45));
  }
  const layers=a.view.powderVisuals.blast.counts;
  if(!latestBlast)throw Error('missing real blast frame');
  a.view.camera.position.set(latestBlast.x+5.4,latestBlast.y+2.7,latestBlast.z+2.6);
  a.view.controls.target.set(latestBlast.x,latestBlast.y+.8,latestBlast.z);
  a.view.controls.update();
  for(let i=0;i<5;i++)a.step();
  a.lab.collapse();a.view.sync(a.lab,1,null);a.view.render(performance.now());
  const frame=a.view.renderer.domElement.toDataURL();
  return {frame,layers,cues:[...cues],health:m.health,hits:m.powderHits,held,flight,warning,puff,max,repairs:a.lab.integrityRepairs,render:a.view.renderer.info.render.calls};
 });
 const {frame,...proof}=res;
 console.log('POWDER_BROWSER',JSON.stringify(proof));
 assert.ok(res.layers.flash>0&&res.layers.core>0&&res.layers.sparks>0);
 await writeFile('../wobble-powder-live-blast.png',Buffer.from(frame.split(',')[1],'base64'));
 const starts=await page.evaluate(async ()=>{
  const {recordings}=await import('/src/recorded-audio.ts');
  const mix=window.__powderAudit.audio.fixed.decoded;
  return [...['prepare','lob','drop','bounce','warning','pop'].map(phase=>'powder-'+phase),'powder-thump'].filter(cue=>recordings[cue].some(t=>window.__powderAudioStarts.some(x=>x.bank===mix.get(t.bank)&&Math.abs(x.offset-t.start)<.00001&&Math.abs(x.duration-t.duration)<.001)));
 });
 console.log('POWDER_AUDIO',JSON.stringify(starts));
 for(const cue of ['prepare','lob','bounce','warning'])assert.ok(starts.includes('powder-'+cue),'dedicated toy bank played '+cue);
 assert.ok(starts.includes('powder-thump'),'dedicated recorded blast played');
 assert.ok(!starts.includes('powder-pop'),'no double layer on normal delivery');
 assert.ok(res.held&&res.flight&&res.warning&&res.puff&&res.render>0);
 assert.ok(res.hits>0&&res.health.some(h=>h<=97.5)&&res.max<=2);assert.equal(res.repairs,0);
 for(const cue of ['prepare','lob','warning','pop'])assert.ok(res.cues.includes(cue),cue);
 await page.locator('#reset').click();await page.waitForFunction(()=>window.__powderAudit.lab.dummyCount===0&&window.__powderAudit.match().powder.toys.length===0&&window.__powderAudit.view.powderVisuals.cord.count===0&&window.__powderAudit.view.powderVisuals.ember.count===0);
 const [viewer]=await Promise.all([page.waitForEvent('popup'),page.locator('#powder-preview').click()]);
 viewer.on('pageerror',e=>errors.push(String(e)));
 await viewer.waitForLoadState('networkidle');assert.equal(new URL(viewer.url()).pathname,'/prototypes/equipment/powder-juggler.html');
 const mobile=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 mobile.on('pageerror',e=>errors.push(String(e)));
 await mobile.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});
 await mobile.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await mobile.selectOption('#arena','grid');
 await mobile.locator('#add-powder').tap();await mobile.locator('#viewport canvas').scrollIntoViewIfNeeded();
 const xy=await mobile.evaluate(()=>{const r=document.querySelector('#viewport canvas').getBoundingClientRect();return {x:r.left+r.width*.51,y:r.top+r.height*.66};});
 await mobile.touchscreen.tap(xy.x,xy.y);
 await mobile.waitForFunction(()=>document.querySelector('#dummy-count').textContent.startsWith('1 /'));
 const debug=await browser.newPage({viewport:{width:1280,height:840}});
 debug.on('pageerror',e=>errors.push(String(e)));await debug.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await debug.locator('#loading').waitFor({state:'hidden',timeout:45000});assert.ok(await debug.locator('#add-powder').isEnabled());
 assert.deepEqual(errors,[]);console.log('POWDER_BROWSER_OK');
}finally{await browser.close();}
