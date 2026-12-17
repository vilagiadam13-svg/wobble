// #88 same-pose native eye meshes vs exact instanced globe/lid variants.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const report={scenes:[],strictFailures:[],notes:['Identical seeded paused poses. Only globe/lid batching switches; pupils remain native.','CPU submission and GL finish measured, not actual device FPS.','No LOD, shadow, resolution, simulation or material change.']};
await mkdir('audit-results',{recursive:true});const save=()=>writeFile('audit-results/eye-batches.json',JSON.stringify(report,null,2)+'\n');
try{
 const page=await browser.newPage({viewport:{width:1100,height:780},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__eyeAudit={view,lab,clock,step,controllers,match:()=>match,Controller:ActiveRagdollController}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.evaluate(()=>{
  const a=window.__eyeAudit,{view}=a,r=view.renderer,gl=r.getContext();
  a.set=enabled=>{view.eyeBatches.enabled=enabled;view.eyeBatches.sync(view.eyes);};
  a.render=view.render.bind(view);view.render=()=>{};a.now=performance.now();a.draw=()=>a.render(a.now);
  a.sync=()=>{a.lab.collapse();view.setHealth(a.match().health);view.sync(a.lab,1,null);};
  a.capture=()=>{
   a.draw();const p=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,p);
   return {pixels:p,draws:r.info.render.calls,triangles:r.info.render.triangles};
  };
  a.parity=()=>{
   a.set(false);const native=a.capture();a.set(true);const batched=a.capture();
   let changed=0,large=0,max=0,sum=0,nonuniform=0;const changedPixels=new Set();
   for(let i=0;i<native.pixels.length;i++){const d=Math.abs(native.pixels[i]-batched.pixels[i]);if(d){changed++;changedPixels.add(Math.floor(i/4));}if(d>2)large++;max=Math.max(max,d);sum+=d;if(native.pixels[i]!==native.pixels[i%4])nonuniform++;}
   const pixelBounds=[Infinity,Infinity,-Infinity,-Infinity],width=gl.drawingBufferWidth;
   for(const idx of changedPixels){const x=idx%width,y=Math.floor(idx/width);pixelBounds[0]=Math.min(pixelBounds[0],x);pixelBounds[1]=Math.min(pixelBounds[1],y);pixelBounds[2]=Math.max(pixelBounds[2],x);pixelBounds[3]=Math.max(pixelBounds[3],y);}
   return {changed,changedPixels:changedPixels.size,pixelBounds:changedPixels.size?pixelBounds:null,large,max,meanAbs:sum/native.pixels.length,nonuniform,bytes:native.pixels.length,native:{draws:native.draws,triangles:native.triangles},batched:{draws:batched.draws,triangles:batched.triangles},activeBatches:view.eyeBatches.root.children.filter(x=>x.visible).map(x=>x.count)};
  };
  a.measure=enabled=>{
   a.set(enabled);a.draw();gl.finish();const sync=[],submit=[],frame=[];
   for(let i=0;i<12;i++){let t=performance.now();a.sync();sync.push(performance.now()-t);t=performance.now();a.draw();submit.push(performance.now()-t);gl.finish();frame.push(performance.now()-t);}
   return {enabled,sync,submit,frame};
  };
 });
 const reset=async arena=>{await page.selectOption('#arena',arena);await page.locator('#reset').click();await page.waitForFunction(a=>window.__eyeAudit.lab.arena===a&&window.__eyeAudit.view.arena===a&&window.__eyeAudit.clock.paused,arena);await page.locator('#shadows').check();};
 const check=(p,label)=>{
  assert.ok(p.nonuniform>100,label+' nonblank');
  // Continue collecting all cases even when the ORIGINAL strict gate fails.
  // This is a diagnostic run, not acceptance of raster or culling differences.
  if(p.native.triangles!==p.batched.triangles||p.changed!==0)report.strictFailures.push({label,parity:p});
 };
 for(const arena of ['grid','timber'])for(const [living,dead] of [[1,0],[7,0],[7,8]]){
  await reset(arena);
  const result=await page.evaluate(({arena,living,dead})=>{
   const a=window.__eyeAudit,{lab,view,step,Controller,controllers}=a,m=a.match();
   document.getElementById('remove-corpses').checked=false;
   const spawn=(x,z,index,isDead)=>{
    const team=index%2?'blue':'red',id=lab.addDummyAt({x,y:lab.groundHeight(x,z),z},0,42+index,team);if(id===null)throw Error('spawn');
    controllers[id]=new Controller(lab,id);m.addFighter(id);if(isDead){m.fighters[id].hp=0;m.defeat(id,controllers);}return id;
   };
   for(let i=0;i<dead;i++)spawn(i%2?-1.5:1.5,(Math.floor(i/2)-1.5)*3,i,true);
   for(let i=0;i<180;i++)step();
   const ids=[];for(let i=0;i<living;i++)ids.push(spawn(living===1?0:i%2?-5:5,(Math.floor(i/2)-1.5)*2,dead+i,false));
   // Controlled blink/gaze samples on actual seeded personalities.
   for(const [i,id] of ids.entries()){const f=lab.faces.get(id);f.age=f.style.blinkPeriod-f.style.blinkOffset+(i%3===0?.08:1);f.x=.45;f.y=-.3;}
   a.sync();view.camera.position.set(12,13,18);view.controls.target.set(0,1,0);view.controls.update();a.draw();
   const state={units:lab.dummyCount,living:m.living,dead:lab.limpUnits.size,props:lab.props.length,tick:lab.simulationTick,render:[view.renderer.domElement.width,view.renderer.domElement.height]};
   const parity=a.parity(),windows=[false,true,true,false].map(enabled=>a.measure(enabled));a.set(true);
   const p=lab.get('head',ids[0]);view.selected=p;const head=p.body.translation();view.camera.position.set(head.x+.3,head.y+.12,head.z+1.35);view.controls.target.set(head.x,head.y,head.z);view.controls.update();a.sync();const close=a.parity();
   const face=lab.faces.get(ids[0]);face.age=face.style.blinkPeriod-face.style.blinkOffset+1;a.sync();const closeOpen=a.parity();
   return {arena,living,dead,state,parity,windows,close,closeOpen};
  },{arena,living,dead});
  assert.equal(result.state.units,living+dead);assert.equal(result.state.living,living);assert.equal(result.state.dead,dead);
  report.scenes.push(result);await save();console.log('EYE_BATCH_WINDOW',JSON.stringify(result));
  // Capture before asserting, so a failed pixel comparison has evidence.
  if(living===1||living+dead===15){for(const enabled of [false,true]){await page.evaluate(enabled=>{const a=window.__eyeAudit;a.set(enabled);a.draw();},enabled);await page.locator('#viewport canvas').screenshot({path:'audit-results/eye-'+arena+'-'+living+'-'+dead+'-'+(enabled?'batch':'native')+'.png'});}}
  check(result.parity,arena+' '+living+'+'+dead+' scene');check(result.close,arena+' '+living+'+'+dead+' close selected/blink/gaze');check(result.closeOpen,arena+' '+living+'+'+dead+' close open/gaze');
  if(living>1)assert.ok(result.parity.batched.draws<result.parity.native.draws,'actual draw reduction');
 }
 await reset('grid');const after=await page.evaluate(()=>{const a=window.__eyeAudit;a.sync();return {parity:a.parity(),units:a.lab.dummyCount};});
 check(after.parity,'reset');assert.equal(after.units,0);assert.equal(after.parity.activeBatches.length,0);
 assert.deepEqual(errors,[]);console.log('EYE_BATCH_DIAGNOSTIC',JSON.stringify({strictFailures:report.strictFailures.length,scenes:report.scenes.length}));assert.deepEqual(report.strictFailures,[],'original strict gate must pass; diagnostic differences are not accepted');console.log('EYE_BATCH_AUDIT_OK',JSON.stringify(after));
}finally{await save();await browser.close();}
