import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password,'local only');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const key='wobble.lab.preferences.v1',failures=[];
const legacy={arena:'grid','spawn-team':'blue',shadows:true,'render-quality':'75',randomize:false,seed:'314159',gravity:'3.2',solver:'1','active-balance':false,'auto-recovery':false,'muscle-strength':'0.25','idle-motion':false,ffa:false,'physical-damage':false,'remove-corpses':false,colliders:true,anchors:true,speed:.25,preset:'side',advanced:true};
const state=page=>page.evaluate(key=>{
 const {view,lab,clock}=window.__playAudit;
 const val=id=>document.getElementById(id).value,check=id=>document.getElementById(id).checked;
 const rect=view.renderer.domElement.getBoundingClientRect();let stored=null,storageDenied=false;try{stored=JSON.parse(localStorage.getItem(key));}catch{storageDenied=true;}
 return {playable:document.body.classList.contains('playable'),paused:clock.paused,ticks:clock.ticks,simTick:lab.simulationTick,arena:lab.arena,viewArena:view.arena,count:lab.dummyCount,props:lab.props.length,
  shadows:check('shadows'),runtimeShadows:view.renderer.shadowMap.enabled,sunShadows:view.sunlight.castShadow,quality:val('render-quality'),ratio:view.renderer.getPixelRatio(),dpr:devicePixelRatio,coarse:matchMedia('(pointer:coarse)').matches,
  speed:clock.speed,gravity:val('gravity'),runtimeGravity:lab.world.gravity.y,solver:val('solver'),seed:val('seed'),preset:val('preset'),strength:val('muscle-strength'),team:val('spawn-team'),
  checks:Object.fromEntries(['randomize','active-balance','auto-recovery','idle-motion','ffa','physical-damage','remove-corpses','colliders','anchors'].map(id=>[id,check(id)])),
  debugVisible:view.debug.visible,anchorsVisible:view.dots.visible,advanced:document.getElementById('advanced').open,
  stored,storageDenied,css:[rect.width,rect.height],viewport:[innerWidth,innerHeight],scrollWidth:document.documentElement.scrollWidth,
  status:document.getElementById('status').textContent};
},key);
function assertGraphics(s,shadows,quality){
 assert.equal(s.shadows,shadows);assert.equal(s.runtimeShadows,shadows);assert.equal(s.sunShadows,shadows);
 assert.equal(s.quality,quality);assert.equal(s.ratio,Math.min(s.dpr,s.coarse?1:1.5)*Number(quality)/100);
}
async function live(page,arena){
 await page.waitForFunction(arena=>{const a=window.__playAudit;return a.lab.arena===arena&&a.view.arena===arena&&!a.clock.paused&&a.clock.ticks>0;},arena,{timeout:45000});
 const s=await state(page);assert.equal(s.status,'Running');assert.equal(s.playable,true);return s;
}
async function boot(page,debug=false){
 await page.goto(new URL('/ragdoll.html'+(debug?'?debug=1':''),base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.waitForFunction(()=>!!window.__playAudit);
}
async function reload(page){
 await page.reload({waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.waitForFunction(()=>!!window.__playAudit);
}
async function instrument(page,initial=null){
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__playAudit={view,lab,clock,match:()=>match}; '+anchor)});
 });
 if(initial)await page.addInitScript(({key,initial})=>{
  if(!sessionStorage.getItem('play-audit-seeded')){localStorage.setItem(key,JSON.stringify(initial));sessionStorage.setItem('play-audit-seeded','1');}
 },{key,initial});
 return errors;
}
async function assertHidden(page){
 const hidden=['pause','step','active-balance','auto-recovery','idle-motion','muscle-strength','advanced','gravity','solver','seed','preset','head','chest','colliders','anchors','export-config','import-config','ffa','physical-damage','remove-corpses','mode-goal','clear-goal'];
 for(const id of hidden)assert.equal(await page.locator('#'+id).isVisible(),false,id+' must be hidden in normal mode');
 assert.equal(await page.locator('.menubar').isVisible(),false);
 assert.equal(await page.locator('.telemetry').isVisible(),false);
 assert.equal(await page.locator('#play-fps').isVisible(),true);
 assert.equal(await page.locator('#status').isVisible(),true);
 const focusable=await page.evaluate(ids=>ids.filter(id=>{const e=document.getElementById(id);e.focus();return document.activeElement===e;}),hidden);
 assert.deepEqual(focusable,[]);
}
async function place(page,touch,x=0,z=0){
 const before=(await state(page)).count;
 const tile=page.locator('#add-dummy');if(touch)await tile.tap();else await tile.click();
 await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
 const point=await page.evaluate(({x,z})=>{
  const {view,lab}=window.__playAudit,r=view.renderer.domElement.getBoundingClientRect();
  view.camera.updateMatrixWorld(true);
  const a=view.camera.position.clone().set(x,lab.groundHeight(x,z),z).project(view.camera);
  return {x:Math.round(r.left+(a.x+1)*r.width/2),y:Math.round(r.top+(1-a.y)*r.height/2)};
 },{x,z});
 if(touch)await page.touchscreen.tap(point.x,point.y);else{
  await page.mouse.click(point.x,point.y);assert.equal((await state(page)).count,before);await page.keyboard.press('KeyF');
 }
 await page.waitForFunction(n=>window.__playAudit.lab.dummyCount===n+1,before,{timeout:15000});
}
function assertLiveDefaults(s){
 assert.equal(s.speed,1);assert.equal(s.gravity,'9.81');assert.ok(Math.abs(s.runtimeGravity+9.81)<1e-4);
 assert.equal(s.solver,'4');assert.equal(s.preset,'standing');assert.equal(s.strength,'1');assert.equal(s.advanced,false);
 assert.deepEqual(s.checks,{randomize:true,'active-balance':true,'auto-recovery':true,'idle-motion':true,ffa:true,'physical-damage':true,'remove-corpses':true,colliders:false,anchors:false});
 assert.equal(s.debugVisible,false);assert.equal(s.anchorsVisible,false);
}
function assertDebugPrefs(s){
 for(const [id,v] of Object.entries(legacy))if(!['arena','spawn-team','shadows','render-quality'].includes(id))assert.equal(s.stored[id],v,id+' legacy debug key changed');
}
try{
 await mkdir('audit-results',{recursive:true});
 const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 const errors=await instrument(page,legacy);
 await boot(page);
 let s=await live(page,'grid');assertGraphics(s,true,'75');assertLiveDefaults(s);assert.deepEqual(s.stored,legacy,'startup must not overwrite v1 record');
 assert.equal(s.team,'blue');await assertHidden(page);
 await page.locator('#shadows').uncheck();
 await page.selectOption('#render-quality','50');
 s=await state(page);assertGraphics(s,false,'50');assertDebugPrefs(s);
 for(let i=0;i<2;i++){await reload(page);s=await live(page,'grid');assertGraphics(s,false,'50');assertDebugPrefs(s);}
 await place(page,false);await page.locator('#reset').click();s=await live(page,'grid');assert.equal(s.count,0);assertGraphics(s,false,'50');
 await page.selectOption('#arena','timber');s=await live(page,'timber');assertGraphics(s,false,'50');assert.equal(s.count,0);
 await page.locator('#shadows').check();await page.selectOption('#render-quality','100');
 for(let i=0;i<2;i++){await reload(page);s=await live(page,'timber');assertGraphics(s,true,'100');assertDebugPrefs(s);}
 await page.locator('#reset').click();s=await live(page,'timber');assertGraphics(s,true,'100');
 assert.ok(s.css[0]>s.viewport[0]*.7&&s.css[1]>s.viewport[1]*.65,'desktop stage is not dominant');
 assert.ok(s.scrollWidth<=s.viewport[0]+1);
 await page.screenshot({path:'audit-results/playable-desktop.png'});
 await page.selectOption('#arena','grid');s=await live(page,'grid');assertGraphics(s,true,'100');
 await page.locator('#team-red').click();s=await state(page);assert.equal(s.stored['spawn-team'],'red');
 await page.locator('#shadows').uncheck();await place(page,false);
 await page.screenshot({path:'audit-results/playable-desktop-placement.png'});
 // Explicit mode must restore internal controls and the old experimental state.
 await boot(page,true);s=await state(page);assert.equal(s.playable,false);assert.equal(s.paused,true);
 assert.equal(s.ticks,0);assert.equal(s.speed,.25);assert.equal(s.gravity,'3.2');assert.ok(Math.abs(s.runtimeGravity+3.2)<1e-4);assert.equal(s.seed,'314159');assert.equal(s.preset,'side');
 assert.equal(s.checks['active-balance'],false);assert.equal(s.checks.ffa,false);assert.equal(s.advanced,true);
 assert.equal(await page.locator('#pause').isVisible(),true);assert.equal(await page.locator('#step').isVisible(),true);assert.equal(await page.locator('#play-fps').isVisible(),false);
 await page.locator('#step').click();assert.equal((await state(page)).ticks,1);
 await page.screenshot({path:'audit-results/playable-debug.png'});
 await boot(page);s=await live(page,'grid');assertLiveDefaults(s);assertGraphics(s,false,'100');assertDebugPrefs(s);assert.deepEqual(errors,[]);
 console.log('PLAYABLE_DESKTOP_OK',JSON.stringify({graphics:s.quality,shadows:s.shadows,debugPreserved:true,css:s.css,errors}));
 await page.close();
 const mobile=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const mobileErrors=await instrument(mobile);await boot(mobile);s=await live(mobile,'timber');
 assertGraphics(s,false,'100');assertLiveDefaults(s);assert.equal(s.stored,null,'fresh startup must not overwrite storage');
 await assertHidden(mobile);
 await mobile.selectOption('#arena','grid');await live(mobile,'grid');
 await mobile.selectOption('#render-quality','50');await place(mobile,true,-1.7,-1.7);
 await mobile.locator('#viewport canvas').scrollIntoViewIfNeeded();
 s=await state(mobile);assertGraphics(s,false,'50');assert.ok(s.scrollWidth<=s.viewport[0]+1);assert.ok(s.css[0]>s.viewport[0]*.9);
 await mobile.screenshot({path:'audit-results/playable-mobile.png'});
 await mobile.screenshot({path:'audit-results/playable-mobile-full.png',fullPage:true});
 const mobileLayout=await mobile.evaluate(()=>{
  const title=document.querySelector('.brand h1'),group=document.querySelector('.team-buttons'),g=group.getBoundingClientRect();
  const buttons=[...group.querySelectorAll('button')].map(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right};});
  const version=document.querySelector('.version'),header=document.querySelector('.topbar'),v=version.getBoundingClientRect(),h=header.getBoundingClientRect();
  return {titleFits:title.scrollWidth<=title.clientWidth+1,teamsFit:buttons.every(r=>r.left>=g.left-1&&r.right<=g.right+1),versionFits:v.bottom<=h.bottom+1&&v.left>=h.left&&v.right<=h.right};
 });
 assert.deepEqual(mobileLayout,{titleFits:true,teamsFit:true,versionFits:true});
 assert.equal(await mobile.locator('#place-confirm').textContent(),'Place');
 assert.match(await mobile.locator('#touch-hint').textContent(),/Tap terrain/);
 // Preserve the actual #30 reproduction: orbit, then stable scroll and
 // real tap on Place. Record trusted delivery and the production method call,
 // which must occur exactly once even when Chromium omits the native click.
 const cdp=await mobile.context().newCDPSession(mobile);
 const twoFrames=()=>mobile.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const start=await mobile.locator('#viewport canvas').boundingBox();
 const p={x:Math.round(start.x+start.width*.5),y:Math.round(start.y+start.height*.5)};
 const gesture=(type,points=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(p=>({x:p.x,y:p.y,id:p.id??0,radiusX:2,radiusY:2,force:1}))});
 // Preserve normal-mode live startup evidence above; hold the solver only for exact occupied-anchor input assertions.
 await mobile.evaluate(()=>window.__playAudit.clock.setPaused(true));
 await mobile.locator('#add-dummy').tap();await mobile.locator('#viewport canvas').scrollIntoViewIfNeeded();
 const beforeOrbit=(await state(mobile)).count;
 await gesture('touchStart',[p]);await gesture('touchMove',[{x:p.x+36,y:p.y}]);await gesture('touchMove',[{x:p.x+55,y:p.y+8}]);await gesture('touchEnd');
 await twoFrames();
 assert.equal((await state(mobile)).count,beforeOrbit,'orbit must not place');
 const ready=await mobile.evaluate(()=>({status:document.getElementById('placement-status').textContent,ghost:window.__playAudit.view.placement.root.visible}));
 assert.ok(ready.ghost&&ready.status.startsWith('Ready'),JSON.stringify(ready));
 const confirm=mobile.locator('#place-confirm');
 await mobile.evaluate(()=>{
  const {view,lab}=window.__playAudit,b=document.getElementById('place-confirm');
  window.__confirmTrace={events:[],calls:[],spawns:[]};
  const trace=window.__confirmTrace;
  const snapshot=()=>{const p=view.touchPlacement;return {count:lab.dummyCount,cache:p?{x:p.x,y:p.y,z:p.z}:null,status:document.getElementById('placement-status').textContent,ghost:view.placement.root.visible};};
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','touchstart','touchend','touchcancel','click','keydown','keyup'])document.addEventListener(name,e=>{
   if(!(e.target instanceof Node)||!b.contains(e.target))return;
   trace.events.push({name,trusted:e.isTrusted,pointerType:e.pointerType??null,id:e.pointerId??null,detail:e.detail??null,key:e.key??null,prevented:e.defaultPrevented,count:lab.dummyCount});
  },true);
  const original=view.confirmPlacement;
  view.confirmPlacement=function(...args){trace.calls.push(snapshot());return original.apply(this,args);};
  const spawn=view.events.place;
  view.events.place=function(point,yaw){trace.spawns.push({point:{x:point.x,y:point.y,z:point.z},count:lab.dummyCount});return spawn.call(this,point,yaw);};
 });
 async function checkPlace(label,expected,input,requiredEvent,expectedCalls=expected){
  await confirm.scrollIntoViewIfNeeded();await twoFrames();
  const rect=await confirm.boundingBox();assert.ok(rect&&rect.width>30&&rect.height>20);
  const q={x:Math.round(rect.x+rect.width/2),y:Math.round(rect.y+rect.height/2)};
  const before=await mobile.evaluate(({x,y})=>{
   const t=window.__confirmTrace;t.events.length=t.calls.length=t.spawns.length=0;
   const {view,lab}=window.__playAudit,hit=document.elementFromPoint(x,y),button=document.getElementById('place-confirm');
   return {count:lab.dummyCount,hit:!!hit&&button.contains(hit),cache:view.touchPlacement?{...view.touchPlacement}:null,status:document.getElementById('placement-status').textContent};
  },q);
  assert.ok(before.hit,label+' button must be actual hit target');
  try{
   await input(q);
   // Observe delayed compatibility click as well as synchronous pointerup.
   await mobile.waitForTimeout(400);await twoFrames();
  }finally{
   const trace=await mobile.evaluate(()=>window.__confirmTrace);
   const after=(await state(mobile)).count;
   console.log('PLAYABLE_PLACE_TRACE',JSON.stringify({label,expected,before,after,trace}));
   assert.equal(after,before.count+expected,label+' spawn count');
   assert.equal(trace.calls.length,expectedCalls,label+' confirm method count');
   assert.equal(trace.spawns.length,expected,label+' placement callback count');
   if(requiredEvent)assert.ok(trace.events.some(e=>e.name===requiredEvent&&e.trusted),label+' missing trusted '+requiredEvent);
   if(expected&&before.cache)assert.deepEqual(trace.spawns[0].point,before.cache,label+' cached point changed');
  }
 }
 try{
  await checkPlace('orbit-then-touch',1,q=>mobile.touchscreen.tap(q.x,q.y),'pointerup');
  await checkPlace('repeat-touch-blocked',0,q=>mobile.touchscreen.tap(q.x,q.y),'pointerup',1);
  await checkPlace('swipe-on-button',0,async q=>{await gesture('touchStart',[q]);await gesture('touchMove',[{x:q.x,y:q.y-45}]);await gesture('touchMove',[{x:q.x,y:q.y-70}]);await gesture('touchEnd');},'pointerdown');
  await checkPlace('cancel-on-button',0,async q=>{await gesture('touchStart',[q]);await gesture('touchCancel');},'pointerdown');
  await checkPlace('two-finger-button',0,async q=>{await gesture('touchStart',[q]);await gesture('touchStart',[q,{x:q.x+18,y:q.y,id:1}]);await gesture('touchEnd');},'pointerdown');
  // A fresh user-selected anchor for each successful input. Repeated placement at
  // an occupied exact anchor must not shift the new fighter to a nearby position.
  async function aimFresh(x,z){
   await mobile.locator('#add-dummy').tap();await mobile.locator('#viewport canvas').scrollIntoViewIfNeeded();
   await mobile.evaluate(()=>window.__playAudit.view.resetCamera());
   await twoFrames();
   const q=await mobile.evaluate(({x,z})=>{const {view}=window.__playAudit;const r=view.renderer.domElement.getBoundingClientRect();view.camera.updateMatrixWorld(true);const a=view.camera.position.clone().set(x,0,z).project(view.camera);return {x:Math.round(r.left+(a.x+1)*r.width/2),y:Math.round(r.top+(1-a.y)*r.height/2)};},{x,z});
   const before=(await state(mobile)).count;
   await gesture('touchStart',[q]);await gesture('touchMove',[{x:q.x+12,y:q.y}]);await gesture('touchEnd');await twoFrames();
   assert.equal((await state(mobile)).count,before,'aiming orbit does not spawn');
   const a=await mobile.evaluate(()=>({status:document.getElementById('placement-status').textContent,cache:window.__playAudit.view.touchPlacement}));assert.ok(a.cache&&a.status.startsWith('Ready'),JSON.stringify(a));
  }
  await aimFresh(1.7,-1.4);await checkPlace('mouse-after-touch',1,q=>mobile.mouse.click(q.x,q.y),'click');
  await aimFresh(-1.7,1.4);await checkPlace('keyboard-enter',1,async()=>{await confirm.focus();await mobile.keyboard.press('Enter');},'click');
  await aimFresh(1.7,1.4);await checkPlace('keyboard-space',1,async()=>{await confirm.focus();await mobile.keyboard.press('Space');},'click');
  console.log('PLAYABLE_MOBILE_EXPLICIT_PLACE_OK',JSON.stringify({before:beforeOrbit,after:(await state(mobile)).count,layout:mobileLayout}));
 }catch(error){console.log('PLAYABLE_EXPLICIT_PLACE_FAILURE',String(error));await mobile.screenshot({path:'audit-results/playable-place-failure.png',fullPage:true});failures.push(error);}
 await cdp.detach();
 await mobile.setViewportSize({width:852,height:393});
 await mobile.waitForFunction(()=>{const v=window.__playAudit.view;return v.renderer.getSize(v.pointer.clone()).x===v.host.clientWidth&&v.renderer.getSize(v.pointer.clone()).y===v.host.clientHeight;});
 s=await state(mobile);assertGraphics(s,false,'50');assert.ok(s.scrollWidth<=s.viewport[0]+1);
 await mobile.screenshot({path:'audit-results/playable-mobile-landscape.png'});
 await mobile.locator('#reset').click();s=await live(mobile,'grid');assert.equal(s.count,0);assertGraphics(s,false,'50');
 await reload(mobile);s=await live(mobile,'grid');assertGraphics(s,false,'50');assert.deepEqual(mobileErrors,[]);
 console.log('PLAYABLE_MOBILE_OK',JSON.stringify({quality:s.quality,shadows:s.shadows,css:s.css,errors:mobileErrors}));
 await mobile.close();
 // Corrupt local records must not lock all future writes. Each iteration
 // starts with an actual invalid record and repairs it via the visible UI.
 const recovery=await browser.newPage({viewport:{width:1000,height:700},deviceScaleFactor:1});
 const recoveryErrors=await instrument(recovery);await boot(recovery);
 for(const raw of ['{','[]','null']){
  await recovery.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key,raw});
  await reload(recovery);s=await live(recovery,'timber');assertLiveDefaults(s);assertGraphics(s,false,'100');
  assert.equal(await recovery.evaluate(key=>localStorage.getItem(key),key),raw,'startup must not silently overwrite invalid storage');
  assert.equal(await recovery.locator('#play-storage-warning').isVisible(),true);
  await recovery.selectOption('#arena','grid');await live(recovery,'grid');
  await recovery.locator('#shadows').check();await recovery.selectOption('#render-quality','50');
  s=await state(recovery);assertGraphics(s,true,'50');
  assert.deepEqual(s.stored,{arena:'grid','spawn-team':'red',shadows:true,'render-quality':'50'});
  assert.equal(await recovery.locator('#play-storage-warning').isVisible(),false);
  await reload(recovery);s=await live(recovery,'grid');assertGraphics(s,true,'50');
  console.log('PLAYABLE_CORRUPT_STORAGE_RECOVERED',JSON.stringify({raw,stored:s.stored}));
 }
 assert.deepEqual(recoveryErrors,[]);await recovery.close();
 const denied=await browser.newPage({viewport:{width:1000,height:700},deviceScaleFactor:1});
 const deniedErrors=await instrument(denied);
 await denied.addInitScript(key=>{
  const get=Storage.prototype.getItem,set=Storage.prototype.setItem;
  Storage.prototype.getItem=function(k){if(k===key)throw new DOMException('Denied fixture','SecurityError');return get.call(this,k);};
  Storage.prototype.setItem=function(k,v){if(k===key)throw new DOMException('Denied fixture','SecurityError');return set.call(this,k,v);};
 },key);
 await boot(denied);s=await live(denied,'timber');assertGraphics(s,false,'100');assert.equal(s.storageDenied,true);
 assert.equal(await denied.locator('#play-storage-warning').isVisible(),true);
 await denied.selectOption('#arena','grid');await live(denied,'grid');
 await denied.locator('#shadows').check();await denied.selectOption('#render-quality','50');
 s=await state(denied);assertGraphics(s,true,'50');assert.equal(s.storageDenied,true);
 assert.equal(await denied.locator('#play-storage-warning').isVisible(),true);
 assert.match(await denied.locator('#play-storage-warning').textContent(),/unavailable/);
 assert.deepEqual(deniedErrors,[]);await denied.close();console.log('PLAYABLE_DENIED_STORAGE_OK');
 if(failures.length)throw new AggregateError(failures,'Explicit Place regression failed; other sections completed');
 console.log('PLAYABLE_UI_AUDIT_OK');
}finally{await browser.close();}
