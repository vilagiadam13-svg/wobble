import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4644');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:42,'render-quality':'50'})));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,grab}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',base).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(()=>{
   const {view,lab,clock,step}=window.__audit;
   clock.advance=()=>0;clock.setPaused(true);
   for(let i=0;i<120;i++){step();view.timberFX.update(1/60);}
   const logs=lab.props.filter(p=>p.def.name==='Log');
   if(logs.length!==5||lab.destruction.logsReleased||lab.destruction.bindings.length!==5)throw Error('wrong fixture before real pointer');
   const c=logs.reduce((s,p)=>s.add(p.body.translation()),view.camera.position.clone().set(0,0,0)).multiplyScalar(1/logs.length);
   view.controls.target.copy(c);view.camera.position.copy(c).add(view.camera.position.clone().set(3,3,7));view.controls.update();view.camera.updateMatrixWorld(true);
   lab.collapse();view.sync(lab,1,null);
   const r=view.renderer.domElement.getBoundingClientRect();
   for(const f of logs){
    const p=f.body.translation(),v=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera),cx=Math.round(r.left+(v.x+1)*r.width/2),cy=Math.round(r.top+(1-v.y)*r.height/2);
    for(const dx of [0,-15,15,-30,30])for(const dy of [0,-12,12,-24,24]){
     const x=cx+dx,y=cy+dy;
     if(x>=r.left+5&&x<=r.right-5&&y>=r.top+5&&y<=r.bottom-5&&view.pick(x,y)?.part===f)return {x,y};
    }
   }
   return null;
  });
  assert.ok(pick,'real visible bound log accepts native input');
  if(touch)await page.touchscreen.tap(pick.x,pick.y);else await page.mouse.click(pick.x,pick.y);
  await page.waitForFunction(()=>window.__audit.lab.destruction.logsReleased);
  const event=await page.evaluate(()=>{
   const {view,lab,step,grab}=window.__audit;
   if(grab.part||lab.destruction.bindings.length)throw Error('must release bound trap, not grab it');
   const found=[],emit=view.timberImpact.bind(view);
   view.timberImpact=e=>{if(e.kind==='blast')found.push(e.point);return emit(e);};
   for(let i=0;i<500&&!found.length;i++){step();if(!found.length)view.timberFX.update(1/60);}
   if(!found.length)return null;
   // Freeze only background presentation for an exact matched frame;
   // browser preference changes must not advance animation age in between.
   window.__audit.drawNow=view.render.bind(view);view.render=()=>{};
   const p=found[0],camera=view.camera;
   view.controls.target.set(p.x,p.y+.7,p.z);
   camera.position.copy(view.controls.target).add(camera.position.clone().set(5,3.8,7.4));
   view.controls.update();view.camera.updateMatrixWorld(true);lab.collapse();view.sync(lab,1,null);
   return {tick:lab.simulationTick,count:lab.destruction.blastCount,point:p,repairs:lab.integrityRepairs};
  });
  assert.ok(event&&event.count===1&&event.repairs===0,'real log contact ignites once');
  const sample=()=>page.evaluate(()=>{
   const {view,lab}=window.__audit,r=view.renderer,run=r.render;
   view.controls.update();const camera=view.camera,start=camera.position.clone();
   let during=null;
   r.render=function(scene,camera){during=camera.position.clone();return run.call(this,scene,camera);};
   try{
    const t=1500;view.lastFrame=t;window.__audit.drawNow(t);
   }finally{r.render=run;}
   return {reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,tick:lab.simulationTick,rawShake:view.timberFX.shakeOffset(start.clone()).length(),cameraOffset:during.distanceTo(start),restored:view.camera.position.distanceTo(start),layers:view.timberFX.blast.activeCount,draws:r.info.render.calls,bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len()};
  });
  const normal=await sample();await page.emulateMedia({reducedMotion:'reduce'});const reduced=await sample();
  await page.emulateMedia({reducedMotion:'no-preference'});const back=await sample();
  assert.equal(normal.reduced,false);assert.equal(reduced.reduced,true);assert.equal(back.reduced,false);
  assert.ok(normal.cameraOffset>.005&&normal.layers>0&&normal.rawShake>.005);
  assert.equal(reduced.cameraOffset,0);assert.ok(Math.abs(back.cameraOffset-normal.cameraOffset)<1e-8);
  assert.deepEqual({...reduced,reduced:false,cameraOffset:normal.cameraOffset},normal);
  assert.deepEqual(back,normal);
  assert.deepEqual(errors,[]);
  console.log('TRAP_REDUCED_MOTION_BROWSER_OK',JSON.stringify({touch,event,normal,reduced,back}));await page.close();
 }
}finally{await browser.close();}
