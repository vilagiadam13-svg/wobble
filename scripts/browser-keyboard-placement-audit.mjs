import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const url=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)&&!url.username&&!url.password);
const baseline=process.env.BASELINE_AUDIT_URL?new URL(process.env.BASELINE_AUDIT_URL):null;
assert.ok(!baseline||baseline.protocol==='http:'&&['127.0.0.1','localhost'].includes(baseline.hostname)&&!baseline.username&&!baseline.password);
const chrome=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const rows=[],errors=[];
async function boot(origin,arena,touch=false){
 const page=await chrome.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true}:{viewport:{width:1440,height:900}});
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena',arena);
 await page.evaluate(()=>{window.__audit.clock.advance=()=>0;});
 return page;
}
const count=p=>p.evaluate(()=>window.__audit.lab.props.length);
const selection=p=>p.evaluate(async()=>{
 const {view,lab}=window.__audit;
 const {evaluatePlacement,placementPosition}=await import('/src/sandbox-catalog.ts');
 const p=view.placementPoint(),r=evaluatePlacement(lab,'block',p,view.placementYaw);
 return {cursor:view.keyboardAim?.toArray()??null,point:p&&{x:p.x,y:p.y,z:p.z},reason:r.reason,
  position:r.point&&placementPosition('block',r.point,view.placementYaw),yaw:view.placementYaw};
});
const state=p=>p.evaluate(()=>{
 const {lab}=window.__audit;
 const b=lab.props.at(-1)?.body;
 return b?{position:b.translation(),rotation:b.rotation(),repairs:lab.integrityRepairs}:null;
});
async function select(p,method='keyboard'){
 const tile=p.locator('#spawn-block');
 if(method==='tap')await tile.tap();
 else if(method==='click')await tile.click();
 else{await tile.focus();await p.keyboard.press('Enter');}
 await p.locator('#viewport canvas').scrollIntoViewIfNeeded();
}
async function project(p,x,z){
 return p.evaluate(({x,z})=>{
  const {view,lab}=window.__audit,r=view.renderer.domElement.getBoundingClientRect();
  view.camera.updateMatrixWorld(true);
  const a=view.camera.position.clone().set(x,lab.groundHeight(x,z),z).project(view.camera);
  return [r.left+(a.x+1)*r.width/2,r.top+(1-a.y)*r.height/2].map(Math.round);
 },{x,z});
}
function realPlacement(actual,planned){
 assert.ok(actual&&planned.position);
 for(const axis of ['x','y','z'])assert.ok(Math.abs(actual.position[axis]-planned.position[axis])<1e-5,axis);
 assert.ok(Math.abs(actual.rotation.y-Math.sin(planned.yaw/2))<1e-6);
 assert.equal(actual.repairs,0);
}
try{
 if(baseline){
  const p=await boot(baseline,'grid');await select(p);
  await p.keyboard.press('ArrowDown');await p.keyboard.press('KeyF');
  assert.equal(await count(p),0,'baseline cannot aim or place by keyboard alone');
  rows.push({build:'baseline',keyboardPlacements:0});
  await p.close();
 }
 for(const arena of ['grid','timber']){
  const p=await boot(url,arena),before=await count(p);
  await select(p);assert.ok(await p.locator('#viewport canvas').evaluate(e=>e===document.activeElement));
  assert.equal(await p.locator('#spawn-block').getAttribute('aria-pressed'),'true');
  await p.keyboard.press('KeyF');assert.equal(await count(p),before,'F does not guess an aim');
  await p.keyboard.press('ArrowDown');let a=await selection(p);
  assert.deepEqual(a.cursor,[0,-.065]);assert.equal(await count(p),before);
  for(const key of ['ArrowDown','ArrowDown','ArrowLeft','ArrowLeft','ArrowLeft','ArrowLeft','ArrowDown']){
   if(!a.reason)break;
   await p.keyboard.press(key);a=await selection(p);
  }
  assert.ok(a.point&&!a.reason,'keyboard must reach a legal surface: '+JSON.stringify(a));
  await p.keyboard.press('KeyE');a=await selection(p);
  assert.equal(a.yaw,Math.PI/12);assert.equal(a.reason,null);
  assert.equal(await p.locator('.keyboard-placement-reticle').isVisible(),true);
  // A solid next to the exact ray, not on it, occupies the intended volume.
  // This keeps stacking on an intentionally aimed visible top surface legal.
  const obstruction=await p.evaluate(async a=>{
   const {view,lab}=window.__audit;
   const {evaluatePlacement}=await import('/src/sandbox-catalog.ts');
   const right=view.camera.position.clone().setFromMatrixColumn(view.camera.matrixWorld,0).setY(0).normalize();
   for(const offset of [.7,.85,1,.6,-.7,-.85,-1,-.6]){
    const p={x:a.position.x+right.x*offset,y:a.position.y,z:a.position.z+right.z*offset};
    const prop=lab.spawnProp('block',p,a.yaw);if(!prop)continue;
    const point=view.placementPoint();
    if(point&&Math.hypot(point.x-a.point.x,point.y-a.point.y,point.z-a.point.z)<1e-8&&evaluatePlacement(lab,'block',point,a.yaw).reason==='Blocked at cursor'){window.__audit.obstruction=prop;return true;}
    if(!lab.removeProp(prop))throw Error('obstruction did not clear');
   }
   return false;
  },a);
  assert.equal(obstruction,true,'test must produce a real side overlap without moving the ray');
  assert.equal((await selection(p)).reason,'Blocked at cursor');
  await p.keyboard.press('KeyF');assert.equal(await count(p),before+1,'valid obstruction must not relocate the new object');
  assert.equal(await p.locator('#placement-status').textContent(),'Blocked at cursor');
  await p.evaluate(()=>{const a=window.__audit;a.lab.removeProp(a.obstruction);});
  await p.keyboard.down('KeyF');await p.keyboard.down('KeyF');await p.keyboard.up('KeyF');
  assert.equal(await count(p),before+1);realPlacement(await state(p),a);
  await p.keyboard.press('ArrowRight');const moved=await selection(p);
  assert.ok(moved.cursor[0]>a.cursor[0]);assert.equal(await count(p),before+1);
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('#spawn-block').getAttribute('aria-pressed'),'false');
  assert.ok(await p.locator('#spawn-block').evaluate(e=>e===document.activeElement));
  assert.equal((await selection(p)).cursor,null);assert.equal(await p.locator('.keyboard-placement-reticle').isVisible(),false);assert.equal(await count(p),before+1);
  rows.push({build:'candidate',arena,input:'keyboard',placed:1,point:a.point,yaw:a.yaw,rejectedOverlap:true,returnedFocus:true});
  if(arena==='grid'){
   await select(p);await p.keyboard.press('ArrowLeft');assert.ok((await selection(p)).cursor);
   const coords=await project(p,-1.7,-1.1);await p.mouse.move(...coords);const mouse=await selection(p);
   assert.equal(mouse.cursor,null);assert.equal(await p.locator('.keyboard-placement-reticle').isVisible(),false);assert.equal(mouse.reason,null);
   assert.ok(Math.hypot(mouse.point.x+1.7,mouse.point.z+1.1)<.06);
   await p.mouse.click(...coords);assert.equal(await count(p),before+1,'mouse click still only aims');
   await p.keyboard.press('KeyF');assert.equal(await count(p),before+2);realPlacement(await state(p),mouse);
   rows.push({build:'candidate',arena,input:'mouse takes aim back',placed:1,point:mouse.point});
  }
  await p.close();
 }
 const p=await boot(url,'grid',true);await select(p,'tap');
 const target=await project(p,-1.2,-1.1);await p.touchscreen.tap(...target);
 assert.equal(await count(p),1);
 const touch=await selection(p);realPlacement(await state(p),{position:{x:touch.point.x,y:touch.point.y+.405,z:touch.point.z},yaw:0});
 assert.equal(touch.cursor,null);assert.ok(Math.hypot(touch.point.x+1.2,touch.point.z+1.1)<.07);
 rows.push({build:'candidate',arena:'grid',input:'native touch',placed:1,point:touch.point});
 await p.close();
 assert.deepEqual(errors,[]);
 console.log('KEYBOARD_PLACEMENT_BROWSER',JSON.stringify(rows));
}finally{await chrome.close();}
