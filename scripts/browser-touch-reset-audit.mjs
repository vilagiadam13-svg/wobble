import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname),'local dev server only');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const report=(tag,value)=>console.log(tag,JSON.stringify(value));
async function init(page){
 const errors=[],consoleErrors=[];page.setDefaultTimeout(45000);
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text();
  assert.ok(source.includes('function controls()'),'production audit hook anchor');
  await route.fulfill({response,body:source.replace('function controls()','window.__audit={view,lab,step,clock,grab}; function controls()')});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.waitForFunction(()=>!!window.__audit);
 // Fix the seed via existing inputs before resetting the actual scene.
 await page.evaluate(()=>{document.getElementById('randomize').checked=false;document.getElementById('seed').value='42';});
 return {errors,consoleErrors};
}
async function arena(page,name){
 await page.selectOption('#arena',name);await page.locator('#reset').click();
 await page.waitForFunction(name=>{const {lab,clock,view}=window.__audit;return lab.arena===name&&lab.sceneSeed===42&&clock.paused&&lab.dummyCount===0&&view.propMeshes.size===lab.props.length;},name);
}
async function aim(page,x,z,y=null){
 await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
 const point=await page.evaluate(({x,z,y})=>{const {view,lab}=window.__audit,r=view.renderer.domElement.getBoundingClientRect();view.camera.updateMatrixWorld(true);const v=view.camera.position.clone().set(x,y??lab.groundHeight(x,z),z).project(view.camera);return {x:Math.round(r.left+(v.x+1)*r.width/2),y:Math.round(r.top+(1-v.y)*r.height/2),rect:{left:r.left,right:r.right,top:r.top,bottom:r.bottom}};},{x,z,y});
 assert.ok(point.x>point.rect.left+4&&point.x<point.rect.right-4&&point.y>point.rect.top+4&&point.y<point.rect.bottom-4,'projected input on canvas: '+JSON.stringify(point));
 return point;
}
const count=page=>page.evaluate(()=>window.__audit.lab.dummyCount);
const props=page=>page.evaluate(()=>window.__audit.lab.props.length);
async function expectCount(page,expected,label){
 const actual=await count(page);report('TOUCH_RESET_COUNT',{label,expected,actual});assert.equal(actual,expected,label);
}
async function gesture(cdp,type,points=[]){await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(p=>({x:p.x,y:p.y,id:p.id??0,radiusX:2,radiusY:2,force:1}))});}
async function ghost(page){return page.evaluate(()=>{const v=window.__audit.view,g=v.placement.root,p=v.touchPlacement;return {visible:g.visible,position:g.position.toArray(),cached:p?{x:p.x,y:p.y,z:p.z}:null};});}
async function touchCases(page,cdp,name){
 await arena(page,name);
 await page.locator('#add-dummy').tap();const p=await aim(page,-1.2,-3);
 await page.touchscreen.tap(p.x,p.y);await expectCount(page,1,name+' valid touch tap');
 // Use real CDP touch points, not synthetic DOM pointer handlers.
 await gesture(cdp,'touchStart',[p]);await gesture(cdp,'touchMove',[{x:p.x+36,y:p.y}]);await gesture(cdp,'touchMove',[{x:p.x+60,y:p.y+8}]);await gesture(cdp,'touchEnd');await expectCount(page,1,name+' swipe');
 const g=await ghost(page);
 await page.locator('#place-confirm').tap();
 const explicit=await page.evaluate(()=>{const {lab,view}=window.__audit;return {count:lab.dummyCount,positions:lab.units.map(u=>u.get('pelvis')?.body.translation()),cached:view.touchPlacement};});
 report('TOUCH_EXPLICIT_PLACE',{arena:name,ghostBefore:g,result:explicit}); // Cached-anchor behavior is not a fixed policy yet.
 assert.ok(explicit.count===1||explicit.count===2,'explicit Place must not duplicate a single action');
 const n=explicit.count;
 await page.locator('#camera').tap();const q=await aim(page,1.2,-3);
 const a={x:q.x-20,y:q.y,id:1},b={x:q.x+20,y:q.y,id:2};
 await gesture(cdp,'touchStart',[a,b]);await gesture(cdp,'touchMove',[{...a,x:a.x-15},{...b,x:b.x+15}]);await gesture(cdp,'touchEnd');await expectCount(page,n,name+' pinch');
 await gesture(cdp,'touchStart',[q]);await gesture(cdp,'touchCancel');await expectCount(page,n,name+' canceled touch (CDP)');
 const touches=await page.evaluate(()=>({pointers:window.__audit.view.placementTouches.size,tap:window.__audit.view.touchTap}));
 assert.equal(touches.pointers,0);assert.equal(touches.tap,null);
 await page.locator('#camera').tap();const after=await aim(page,2,-1);
 await page.touchscreen.tap(after.x,after.y);await expectCount(page,n+1,name+' next tap after cancel');
 await page.setViewportSize({width:852,height:393});
 await page.waitForFunction(()=>{const {view}=window.__audit,r=view.renderer.domElement.getBoundingClientRect();return Math.abs(view.camera.aspect-r.width/r.height)<.02;});
 await page.locator('#camera').tap();const landscape=await aim(page,-2,-1);
 await page.touchscreen.tap(landscape.x,landscape.y);await expectCount(page,n+2,name+' landscape tap');
 await page.setViewportSize({width:393,height:852});
 await page.waitForFunction(()=>{const {view}=window.__audit,r=view.renderer.domElement.getBoundingClientRect();return Math.abs(view.camera.aspect-r.width/r.height)<.02;});
 await page.locator('#camera').tap();const portrait=await aim(page,0,-1);
 await page.touchscreen.tap(portrait.x,portrait.y);await expectCount(page,n+3,name+' portrait return tap');
}
async function snapshot(page){
 return page.evaluate(()=>{const {lab,view,grab,clock}=window.__audit,w=lab.world;
  let bodies=0,colliders=0,joints=0,multibodyJoints=0;
  w.forEachRigidBody(()=>bodies++);w.forEachCollider(()=>colliders++);w.impulseJoints.forEach(()=>joints++);w.multibodyJoints.forEach(()=>multibodyJoints++);
  return {arena:lab.arena,seed:lab.sceneSeed,bodies,colliders,joints,multibodyJoints,units:lab.dummyCount,parts:lab.parts.length,props:lab.props.length,weapons:lab.weapons.size,fists:lab.fists.size,propMeshes:view.propMeshes.size,instances:Object.values(view.batches).reduce((n,m)=>n+m.count,0),batsVisible:view.bats.filter(m=>m.group.visible).length,fistsVisible:view.fists.filter(m=>m.housing.visible||m.glove.visible).length,selected:view.selected!==null,held:grab.part!==null,pointerHeld:view.held!==null,paused:clock.paused};
 });
}
async function desktopPlace(page,kind,x,z,measure){
 const before=await measure(page);await page.locator('#'+kind).click();const p=await aim(page,x,z);
 await page.mouse.click(p.x,p.y);assert.equal(await measure(page),before,kind+' desktop click must not spawn');
 await page.keyboard.press('KeyF');assert.equal(await measure(page),before+1,kind+' F must spawn exactly one');
}
const weapons=page=>page.evaluate(()=>window.__audit.lab.weapons.size);
async function resetCases(page,name){
 await arena(page,name);
 await page.waitForFunction(()=>{const {view,lab}=window.__audit;return view.propMeshes.size===lab.props.length&&Object.values(view.batches).every(m=>m.count===0)&&view.bats.every(m=>!m.group.visible)&&view.fists.every(m=>!m.housing.visible&&!m.glove.visible);});
 const baseline=await snapshot(page);report('RESET_BASELINE',baseline);
 for(let cycle=1;cycle<=3;cycle++){
  await desktopPlace(page,'add-dummy',-1.6,-3,count);
  await desktopPlace(page,'spawn-bat',1.8,-3,weapons);
  await desktopPlace(page,'spawn-crate',0,-1,props);
  await page.waitForFunction(()=>{const {lab,view}=window.__audit;return view.propMeshes.size===lab.props.length&&Object.values(view.batches).reduce((n,m)=>n+m.count,0)===lab.parts.length&&view.bats.some(m=>m.group.visible);});
  const populated=await snapshot(page);report('RESET_POPULATED',{cycle,...populated});
  assert.ok(populated.bodies>baseline.bodies&&populated.colliders>baseline.colliders&&populated.joints>baseline.joints,'actual world must contain spawned entities');
  await page.locator('#mode-grab').click();
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(()=>{const {view,lab}=window.__audit,p=lab.props.at(-1),r=view.renderer.domElement.getBoundingClientRect();view.camera.updateMatrixWorld(true);const pos=p.body.translation(),v=view.camera.position.clone().set(pos.x,pos.y,pos.z).project(view.camera);const x=Math.round(r.left+(v.x+1)*r.width/2),y=Math.round(r.top+(1-v.y)*r.height/2);if(view.pick(x,y)?.part===p)return {x,y};return null;});
  assert.ok(pick,'spawned crate selectable by production raycaster');
  await page.mouse.move(pick.x,pick.y);await page.mouse.down();
  assert.equal(await page.evaluate(()=>!!window.__audit.grab.part&&!!window.__audit.view.selected),true,'active real mouse grab before reset');
  // Invoke actual UI reset handler while pointer held; a normal click would
  // release it first. This is intentionally a programmatic button activation.
  await page.evaluate(()=>document.getElementById('reset').click());await page.mouse.up();
  await page.waitForFunction(()=>{const {view,lab}=window.__audit;return lab.dummyCount===0&&view.propMeshes.size===lab.props.length&&Object.values(view.batches).every(m=>m.count===0)&&view.bats.every(m=>!m.group.visible)&&view.fists.every(m=>!m.housing.visible&&!m.glove.visible);});
  const clean=await snapshot(page);report('RESET_CLEAN',{cycle,...clean});
  assert.deepEqual(clean,baseline,name+' reset cycle '+cycle+' must return to clean world and mesh registry');
 }
}
async function checked(page,label,fn){
 const diagnostics=await init(page);
 try{await fn();assert.notEqual(await page.locator('#status').textContent(),'Error');}
 finally{report('TOUCH_RESET_DIAGNOSTICS',{label,...diagnostics});assert.deepEqual(diagnostics.errors,[],'uncaught page errors');}
}
try{
 const mobile=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const cdp=await mobile.context().newCDPSession(mobile);
 await checked(mobile,'emulated touch',async()=>{for(const name of ['grid','timber'])await touchCases(mobile,cdp,name);});
 await mobile.close();
 const desktop=await browser.newPage({viewport:{width:1280,height:800}});
 await checked(desktop,'desktop',async()=>{for(const name of ['grid','timber'])await resetCases(desktop,name);});
 report('TOUCH_RESET_AUDIT_OK',{seed:42,arenas:['grid','timber'],mobile:'Chromium emulated touch / CDP',desktop:'Chromium mouse/keyboard',resetCyclesPerArena:3});
}finally{await browser.close();}
