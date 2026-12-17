import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.AUDIT_URL||'http://127.0.0.1:4173';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text();
  assert.ok(source.includes('function controls()'));
  await route.fulfill({response,body:source.replace('function controls()','window.__audit={view,lab,clock}; function controls()')});
 });
 await page.goto(base+'/ragdoll.html?debug=1',{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:30000});
 await page.selectOption('#arena','timber');
 await page.evaluate(()=>window.__audit.clock.setPaused(true));
 // Reduce software-renderer load only in this test fixture, not user defaults.
 await page.selectOption('#render-quality','50');await page.locator('#shadows').uncheck();
 await page.waitForFunction(()=>window.__audit.view.arena==='timber'&&window.__audit.view.lab===window.__audit.lab);
 await page.locator('#add-dummy').click();
 await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
 async function project(x,y,z){
  return page.evaluate(({x,y,z})=>{
   const {view}=window.__audit,r=view.renderer.domElement.getBoundingClientRect();
   view.camera.updateMatrixWorld(true);
   const p=view.camera.position.clone().set(x,y,z).project(view.camera);
   return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
  },{x,y,z});
 }
 async function inspect(p){
  const target=await page.evaluate(({x,y})=>{const el=document.elementFromPoint(x,y),canvas=window.__audit.view.renderer.domElement;return {canvas:el===canvas,tag:el?.tagName,id:el?.id,rect:canvas.getBoundingClientRect().toJSON()};},p);
  assert.ok(target.canvas,JSON.stringify({p,target}));
  await page.mouse.move(p.x,p.y);
  await page.mouse.click(p.x,p.y);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const result=await page.evaluate(async()=>{
   const {view,lab}=window.__audit;
   
   // Independent direct collider ray query using Rapier's structural ray fields.
   view.ray(view.client.x,view.client.y);
   const ray=view.rays.ray,physicsRay={origin:{x:ray.origin.x,y:ray.origin.y,z:ray.origin.z},dir:{x:ray.direction.x,y:ray.direction.y,z:ray.direction.z}};
   let t=Infinity;
   lab.world.forEachCollider(c=>{if(c.isEnabled()&&!c.isSensor()){const d=c.castRay(physicsRay,view.camera.far,true);if(d>=0)t=Math.min(t,d);}});
   const expected=Number.isFinite(t)?ray.at(t,ray.origin.clone()):null;
   const root=view.placement.root;
   const camera={p:view.camera.position.toArray(),target:view.controls.target.toArray(),dir:ray.direction.toArray(),origin:ray.origin.toArray(),groundCast:lab.ground.castRay(physicsRay,view.camera.far,true),colliders:lab.world.colliders.len()};
   return {expected:expected&&{x:expected.x,y:expected.y,z:expected.z},ghost:{x:root.position.x,y:root.position.y,z:root.position.z},visible:root.visible,status:document.querySelector('#placement-status').textContent,mode:view.mode,placing:view.placing,overArena:view.overArena,client:{x:view.client.x,y:view.client.y},arena:view.arena,camera};
  });
  console.log('CURSOR_POINTER_TRACE',JSON.stringify({p,target,result}));return result;
 }
 // Set an oblique camera for a yard point; actual click uses the real pointer.
 await page.evaluate(()=>{const {view}=window.__audit;view.resetCamera();});
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 const ground=await page.evaluate(()=>window.__audit.lab.groundHeight(-2,-3));
 const aim=await project(-2,ground,-3),before=await inspect(aim);
 assert.ok(before.visible&&before.expected,JSON.stringify(before));assert.ok(Math.hypot(before.ghost.x-before.expected.x,before.ghost.z-before.expected.z)<.001);
 assert.ok(Math.abs(before.expected.y-ground)<.15,'yard ray must remain on yard, not nearby roof');
 assert.ok(Math.abs(before.ghost.y-before.expected.y)<.06);
 await page.mouse.click(aim.x,aim.y);await page.keyboard.press('KeyF');
 const spawned=await page.evaluate(()=>{const {lab}=window.__audit;return {count:lab.dummyCount,p:lab.get('pelvis',0).body.translation()};});
 assert.equal(spawned.count,1);assert.ok(Math.hypot(spawned.p.x-before.expected.x,spawned.p.z-before.expected.z)<.04);
 // Point at a genuine tower roof from above. Its ghost can be blocked if the
 // sloped surface would intersect the rig, but the XZ may never drift.
 const roof=await page.evaluate(async()=>{const {TIMBER}=await import('/src/arena-layout.ts');return TIMBER.blocks.find(b=>b.tag==='tower-roof').p;});
 await page.evaluate(p=>{const {view}=window.__audit;view.camera.position.set(p.x+.5,p.y+12,p.z+1);view.controls.target.set(p.x,p.y,p.z);view.controls.update();},roof);
 const roofAim=await project(roof.x,roof.y+.65,roof.z),roofState=await inspect(roofAim);
 assert.ok(roofState.visible&&roofState.expected&&roofState.expected.y>2,JSON.stringify(roofState));
 assert.ok(Math.hypot(roofState.ghost.x-roofState.expected.x,roofState.ghost.z-roofState.expected.z)<.001);
 assert.ok(Math.abs(roofState.ghost.y-roofState.expected.y)<.08);
 await page.screenshot({path:'/tmp/exact-cursor-roof.png',timeout:90000});
 assert.deepEqual(errors,[]);
 console.log('EXACT_CURSOR_PLACEMENT_OK',JSON.stringify({yard:before,spawned,roof:roofState}));
}catch(error){const page=browser.contexts()[0]?.pages()[0];if(page)await page.screenshot({path:'/tmp/exact-cursor-roof.png',timeout:10000}).catch(()=>{});throw error;}finally{await browser.close();}
