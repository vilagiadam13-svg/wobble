// Browser integration of original audio, live impacts and Spring-only comic effects.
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
  await route.fulfill({response,body:source.replace(anchor,'window.__duelAudit={view,lab,clock,step,audio,objectAudio,armor:()=>footmanArmor(lab),match:()=>match}; '+anchor)});
 });
 await page.addInitScript(()=>{
  window.__drawnWords=[];
  const old=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){window.__drawnWords.push(text);return old.call(this,text,...args);};
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 const toggle=page.locator('#audio-toggle');
 assert.equal(await toggle.textContent(),'Enable sound');
 assert.equal(await page.evaluate(()=>window.__duelAudit.audio.ctx),null,'nothing autoplays');
 assert.deepEqual(await page.evaluate(()=>window.__drawnWords.filter(x=>x.endsWith('!'))),['BANG!']);
 await page.evaluate(()=>{
  const a=window.__duelAudit;
  const play=a.audio.play.bind(a.audio);window.__heard=new Set();
  a.audio.play=(kind,...args)=>{const heard=play(kind,...args);if(heard)window.__heard.add(kind);return heard;};
 });
 await page.selectOption('#arena','timber');
 await toggle.click();
 await page.waitForFunction(()=>window.__duelAudit.audio.active&&window.__duelAudit.audio.wind?.buffer.length>160000);
 // The overview camera is ~60 m away. Get into the yard to audition
 // actual positional birds, rather than expecting distant cues to play.
 await page.evaluate(()=>{const v=window.__duelAudit.view;v.camera.position.set(0,4,1);v.controls.target.set(0,1,-2);v.controls.update();});
 await page.waitForFunction(()=>window.__heard.has('bird'),undefined,{timeout:20000});
 assert.equal(await toggle.getAttribute('aria-pressed'),'true');
 const distance=await page.evaluate(async()=>{
  const {acousticDistance,limiterCurve}=await import('/src/sound-mix.ts');
  const a=window.__duelAudit;
  const stats=[1,8,22,45,90].map(r=>acousticDistance(r,'steel'));
  return {stats,ceiling:Math.max(...limiterCurve()),beds:a.audio.loops.size,assets:[...a.audio.fixed.decoded.keys()].sort()};
 });
 assert.ok(distance.stats[0].gain>distance.stats[1].gain&&distance.stats[1].gain>distance.stats[2].gain);
 assert.equal(distance.stats[4].gain,0);
 assert.ok(distance.ceiling<.85&&distance.beds===3&&['voices','steps','impacts','contact-props','contact-details','thunder','ram','bowman','powder','wind','stream','birds','waterfall','timber-contacts'].every(bank=>distance.assets.includes(bank)));
 await page.locator('#audio-volume').evaluate(e=>{e.value='43';e.dispatchEvent(new Event('input',{bubbles:true}));});
 const sprites=await page.evaluate(()=>{
  const {view}=window.__duelAudit,p={x:0,y:1,z:0},d={x:0,y:0,z:1};
  const visible=()=>view.springComics.filter(c=>c.sprite.visible).length;
  view.clearImpacts();view.impact(p,d,19,false,false,true);const metal=visible();
  view.impact(p,d,30,true,false,false);const thunder=visible();
  view.impact(p,d,30,false,true,false);const spring=visible();
  view.clearImpacts();return {metal,thunder,spring};
 });
 assert.deepEqual(sprites,{metal:0,thunder:0,spring:1});
 await page.selectOption('#arena','grid');
 await page.locator('#advanced').evaluate(el=>el.open=true);
 await page.locator('#randomize').uncheck();
 await page.locator('#seed').fill('1640531537'); // first production spawn seed 42
 await page.locator('#reset').click();
 await page.locator('#ffa').check();
 await page.locator('#physical-damage').check();
 await page.locator('#remove-corpses').uncheck();
 async function spawn(team,z,yaw,count){
  await page.locator('#team-'+team).click();await page.locator('#add-footman').click();
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const point=await page.evaluate(z=>{const a=window.__duelAudit,r=a.view.renderer.domElement.getBoundingClientRect();a.view.camera.updateMatrixWorld(true);const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);return {x:Math.round(r.left+(p.x+1)*r.width/2),y:Math.round(r.top+(1-p.y)*r.height/2)};},z);
  await page.mouse.click(point.x,point.y);
  for(let i=0;i<yaw;i++)await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyF');await page.waitForFunction(n=>window.__duelAudit.lab.dummyCount===n,count);
 }
 await spawn('red',-2.5,0,1);await spawn('blue',2.5,12,2);
 const start=await page.evaluate(()=>{const a=window.__duelAudit;a.clock.setPaused(true);return {teams:[a.lab.team(0),a.lab.team(1)],equipment:[...a.lab.footmanWeapons.values()].map(w=>!!w.sword.joint&&!!w.shield.joint),armor:[a.armor().attached(0).length,a.armor().attached(1).length]};});
 assert.deepEqual(start,{teams:['red','blue'],equipment:[true,true],armor:[10,10]});


 let result;
 for(let i=0;i<60;i++){
  result=await page.evaluate(()=>{
   const a=window.__duelAudit,m=a.match();
   for(let j=0;j<30;j++)a.step();
   a.lab.collapse();a.view.sync(a.lab,1,null);a.view.render(performance.now());
   return {sounds:[...window.__heard],clock:a.audio.ctx.state,shoves:m.knightShoveHits,steel:m.knightSteelHits,live:a.audio.playing.length,repairs:a.lab.integrityRepairs};
  });
  assert.equal(result.repairs,0);assert.ok(result.live<=18);assert.ok(!result.sounds.includes('cry'));
  if(['bird','plate','shield','footstep-stone','gear'].every(k=>result.sounds.includes(k)))break;
 }
 console.log('WOBBLE_SOUND_BROWSER',JSON.stringify(result));
 for(const k of ['bird','plate','shield','footstep-stone','gear'])assert.ok(result.sounds.includes(k),'production cue '+k);
 await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'false');
 assert.equal(await page.evaluate(()=>window.__duelAudit.audio.playing.length),0);
 await page.reload();await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 assert.equal(await toggle.textContent(),'Enable sound');assert.equal(await page.evaluate(()=>window.__duelAudit.audio.ctx),null);
 assert.equal(await page.locator('#audio-volume').inputValue(),'43');
 assert.deepEqual(errors,[]);
 const phone=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const mobileErrors=[];phone.on('pageerror',e=>mobileErrors.push(String(e)));
 await phone.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});
 await phone.locator('#loading').waitFor({state:'hidden',timeout:45000});
 const mobileAudio=phone.locator('#audio-toggle');
 await mobileAudio.tap();
 await phone.waitForFunction(()=>document.querySelector('#audio-toggle').getAttribute('aria-pressed')==='true');
 assert.equal(await phone.evaluate(()=>localStorage.getItem('wobble.sound.enabled.v1')),'on');
 await phone.reload({waitUntil:'networkidle'});await phone.locator('#loading').waitFor({state:'hidden',timeout:45000});
 assert.equal(await mobileAudio.textContent(),'Resume sound');
 await phone.locator('#camera').tap(); // A gameplay gesture resumes the remembered sound preference.
 await phone.waitForFunction(()=>document.querySelector('#audio-toggle').getAttribute('aria-pressed')==='true');
 await mobileAudio.tap();assert.equal(await phone.evaluate(()=>localStorage.getItem('wobble.sound.enabled.v1')),'off');
 assert.deepEqual(mobileErrors,[]);
 console.log('WOBBLE_SOUND_BROWSER_OK');
}finally{await browser.close();}
