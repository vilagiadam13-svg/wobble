// Real Three/WebGL shadow-pass counting, pixel comparison against native
// always-update and matched submission timings. Local Chromium only.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password,'local only');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];await mkdir('audit-results',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1100,height:780},deviceScaleFactor:1});
 page.setDefaultTimeout(45000);page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__shadowAudit={view,lab,clock,step,grab,controllers,match:()=>match,Controller:ActiveRagdollController}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.evaluate(()=>{document.getElementById('randomize').checked=false;document.getElementById('seed').value='42';});
 await page.locator('#shadows').check();await page.selectOption('#render-quality','100');
 await page.evaluate(()=>{
  const a=window.__shadowAudit,{view}=a,r=view.renderer,shadow=view.sunlight.shadow;
  a.render=view.render.bind(view);view.render=()=>{}; // freeze only RAF-driven drawing, not production render()
  a.now=performance.now();a.binds=0;a.draw=(dt=0)=>{a.now+=dt;a.render(a.now);};
  const real=r.setRenderTarget.bind(r);r.setRenderTarget=(target,...rest)=>{if(target&&target===shadow.map)a.binds++;return real(target,...rest);};
  a.sync=()=>{a.lab.collapse();view.sync(a.lab,1,a.grab.points);};
  a.draw();const gl=r.getContext();
  a.pixels=()=>{const p=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,p);return p;};
  a.compare=()=>{
   shadow.autoUpdate=false;a.draw();const cached=a.pixels();
   shadow.autoUpdate=true;a.draw();const native=a.pixels();shadow.autoUpdate=false;
   let changed=0,max=0,nonUniform=0;for(let i=0;i<cached.length;i++){const d=Math.abs(cached[i]-native[i]);if(d){changed++;max=Math.max(max,d);}if(cached[i]!==cached[i%4])nonUniform++;}
   if(nonUniform<100)throw Error('pixel capture is blank/uniform');
   return {changed,max,bytes:cached.length,nonUniform};
  };
  a.window=(mode,n=10)=>{
   shadow.autoUpdate=mode==='native';a.draw();gl.finish();const start=a.binds,t=performance.now(),samples=[];
   for(let i=0;i<n;i++){const t0=performance.now();a.draw();gl.finish();samples.push(performance.now()-t0);}
   const elapsed=performance.now()-t;shadow.autoUpdate=false;
   return {mode,n,binds:a.binds-start,elapsed,mean:elapsed/n,samples};
  };
 });
 const reset=async(arena)=>{await page.selectOption('#arena',arena);await page.locator('#reset').click();await page.waitForFunction(a=>window.__shadowAudit.lab.arena===a&&window.__shadowAudit.view.arena===a&&window.__shadowAudit.clock.paused,arena);await page.evaluate(()=>{const a=window.__shadowAudit;a.sync();a.draw();});};
 const actual=async(label,action,expect)=>{
  const result=await page.evaluate(async({label,action})=>{
   const a=window.__shadowAudit,{view,lab,step}=a,start=a.binds;let movement=null;
   if(action==='camera'){view.camera.position.x+=2;view.controls.update();}
   if(action==='step'){step();a.sync();}
   if(action==='moving-prop'){const p=lab.props[0],x=p.body.translation(),before=view.propMeshes.get(p).position.clone();p.body.setTranslation({x:x.x+.35,y:x.y+.15,z:x.z},true);lab.world.propagateModifiedBodyPositionsToColliders();step();a.sync();const mesh=view.propMeshes.get(p),body=p.body.translation();movement={distance:mesh.position.distanceTo(before),error:Math.hypot(mesh.position.x-body.x,mesh.position.y-body.y,mesh.position.z-body.z)};if(movement.distance<.1||movement.error>1e-5)throw Error('fixture must actually change rendered pose');}
   if(action==='remove-prop'){lab.removeProp(lab.props[0]);a.sync();}
   if(action==='spawn-prop'){lab.spawnProp('crate',{x:0,y:1,z:0});a.sync();}
   if(action==='release'){if(!lab.destruction.releaseLogs(lab))throw Error('release fixture');}
   a.draw(action==='release'?16.67:0);const refreshes=a.binds-start;
   return {label,refreshes,movement,parity:a.compare(),size:[view.renderer.domElement.width,view.renderer.domElement.height],props:lab.props.length,units:lab.dummyCount};
  },{label,action});
  console.log('SHADOW_TRANSITION',JSON.stringify(result));assert.equal(result.parity.changed,0,label+' stale shadow pixel mismatch');assert.equal(result.refreshes,expect,label+' shadow target binds');return result;
 };
 await reset('timber');
 const env=await page.evaluate(()=>{
  const a=window.__shadowAudit,r=a.view.renderer,gl=r.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
  return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),ratio:r.getPixelRatio(),buffer:[r.domElement.width,r.domElement.height],shadowSize:a.view.sunlight.shadow.mapSize.toArray()};
 });console.log('SHADOW_ENV',JSON.stringify(env));
 // Actual cache decisions and renderer flags, including unsupported
 // caster detail, make an unexpected all-refresh result diagnosable.
 const diagnostic=await page.evaluate(()=>{
  const a=window.__shadowAudit,{view}=a,cache=view.shadowInvalidation,s=view.sunlight.shadow,visible=[];
  view.scene.traverseVisible(o=>{if(o.castShadow&&o.layers.test(view.camera.layers)){const m=o.material,g=o.geometry;visible.push({name:o.name,type:o.type,count:o.count,material:m?.type,transparent:m?.transparent,alphaTest:m?.alphaTest,alphaHash:m?.alphaHash,alphaMap:!!m?.alphaMap,displacement:!!m?.displacementMap,clipping:m?.clippingPlanes?.length,customDepth:!!o.customDepthMaterial,customDistance:!!o.customDistanceMaterial,morph:Object.keys(g?.morphAttributes??{}),positionVersion:g?.attributes.position?.version,indexVersion:g?.index?.version});}});
  const original=cache.changed.bind(cache),decisions=[];
  cache.changed=(scene,camera)=>{const prev=cache.casters.size,result=original(scene,camera);decisions.push({prev,result,valid:cache.valid,size:cache.casters.size,needs:s.needsUpdate});return result;};
  s.autoUpdate=false;const states=[];for(let i=0;i<4;i++){const t=a.binds;a.draw();states.push({binds:a.binds-t,auto:s.autoUpdate,needs:s.needsUpdate,valid:cache.valid,size:cache.casters.size});}
  cache.changed=original;return {visible,states,decisions,globalAuto:view.renderer.shadowMap.autoUpdate,globalNeeds:view.renderer.shadowMap.needsUpdate};
 });console.log('SHADOW_CACHE_DIAGNOSTIC',JSON.stringify(diagnostic));
 assert.ok(diagnostic.states.every(s=>s.valid&&s.size>0),'static Timber casters must be cacheable');
 const measure=async(label)=>{
  const result=await page.evaluate(label=>{const a=window.__shadowAudit;return {label,parity:a.compare(),windows:['native','cache','cache','native'].map(mode=>a.window(mode))};},label);
  console.log('SHADOW_STATIC_WINDOWS',JSON.stringify(result));assert.equal(result.parity.changed,0);
  for(const w of result.windows)assert.equal(w.binds,w.mode==='native'?w.n:0,label+' actual shadow pass count');
  return result;
 };
 await measure('timber-paused');await actual('camera-only','camera',0);
 await actual('prop-pose','moving-prop',1);await actual('prop-removed','remove-prop',1);await actual('prop-added','spawn-prop',1);
 // Rope release changes visible caster hierarchy and animated transparent
 // pieces; each active recoil frame must retain native shadow parity.
 await reset('timber');await actual('rope-release','release',1);
 for(let i=0;i<4;i++){const s=await page.evaluate(()=>{const a=window.__shadowAudit,t=a.binds;a.draw(50);return {binds:a.binds-t,parity:a.compare()};});assert.equal(s.binds,1);assert.equal(s.parity.changed,0);}
 const ropeSettled=await page.evaluate(()=>{const a=window.__shadowAudit;for(let i=0;i<20;i++)a.draw(50);const t=a.binds;a.draw();return {binds:a.binds-t,parity:a.compare()};});
 console.log('SHADOW_ROPE_SETTLED',JSON.stringify(ropeSettled));assert.equal(ropeSettled.binds,0);assert.equal(ropeSettled.parity.changed,0);
 // Actual solver movement / fracture / debris geometry in production sync.
 const moving=await page.evaluate(()=>{
  const a=window.__shadowAudit,{lab,step}=a,records=[];
  for(let i=0;i<12;i++){for(let k=0;k<8;k++)step();a.sync();const t=a.binds;a.draw();records.push({tick:lab.simulationTick,binds:a.binds-t,parity:a.compare()});}
  return records;
 });console.log('SHADOW_REAL_ROLL',JSON.stringify(moving));assert.ok(moving.some(x=>x.binds===1));assert.ok(moving.every(x=>x.parity.changed===0));
 await reset('grid');await measure('grid-empty');
 // Real fracture creates unique shell geometry; use the established actual
 // barrel solver fixture, then ray-pick a fragment and drag it physically.
 await page.locator('#mode-grab').click();
 await page.evaluate(()=>{
  const a=window.__shadowAudit,{lab,view}=a;lab.setGravity(0);
  const target=lab.spawnProp('barrel',{x:0,y:1,z:0}),striker=lab.spawnProp('block',{x:2,y:1,z:0});
  if(!target||!striker)throw Error('fracture fixture');a.target=target;a.striker=striker;
  view.camera.position.set(1.8,2.4,4.6);view.controls.target.set(0,1,0);view.controls.update();a.sync();a.draw();
 });
 const fractured=await page.evaluate(()=>{
  const a=window.__shadowAudit,{lab,view,step}=a,start=a.binds,old=view.propMeshes.get(a.target);
  a.striker.body.setLinvel({x:-12,y:0,z:0},true);for(let i=0;i<24;i++)step();a.sync();
  const pieces=lab.props.filter(p=>p.def.name==='Barrel fragment'),center=view.camera.position.clone().set(0,0,0);
  for(const p of pieces)center.add(view.camera.position.clone().copy(p.body.translation()));
  center.divideScalar(Math.max(1,pieces.length));view.controls.target.copy(center);view.camera.position.copy(center).add(view.camera.position.clone().set(1.8,2.4,4.6));view.controls.update();a.draw();
  return {broken:lab.destruction.barrelsBroken,pieces:pieces.length,oldDetached:old.parent===null,refreshes:a.binds-start,parity:a.compare()};
 });
 console.log('SHADOW_REAL_FRACTURE',JSON.stringify(fractured));assert.equal(fractured.broken,1);assert.ok(fractured.pieces>=5&&fractured.pieces<=6&&fractured.oldDetached);assert.equal(fractured.refreshes,1);assert.equal(fractured.parity.changed,0);
 await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
 const hit=await page.evaluate(()=>{
  const a=window.__shadowAudit,{view,clock}=a,r=view.renderer.domElement.getBoundingClientRect();
  const original=clock.setPaused;clock.setPaused=function(p){original.call(this,p);if(!p){this.setPaused=original;original.call(this,true);}};
  for(const [part,mesh] of view.propMeshes){if(part.def.name!=='Barrel fragment')continue;
   for(const panel of part.shell){const v=view.camera.position.clone().set(panel.p.x,panel.p.y,panel.p.z);mesh.localToWorld(v);v.project(view.camera);
    const x=Math.round(r.left+(v.x+1)*r.width/2),y=Math.round(r.top+(1-v.y)*r.height/2);
    if(x<r.left+10||x>r.right-70||y<r.top+10||y>r.bottom-10)continue;if(view.pick(x,y)?.part===part){a.fragment=part;return {x,y};}}
  }return null;
 });
 assert.ok(hit,'real fragment pick');await page.mouse.move(hit.x,hit.y);await page.mouse.down();
 const selected=await page.evaluate(()=>{const a=window.__shadowAudit;return a.grab.part===a.fragment&&a.view.selected===a.fragment&&a.clock.paused;});assert.equal(selected,true);
 await page.evaluate(()=>{const a=window.__shadowAudit;for(const p of a.lab.props){p.body.setLinvel({x:0,y:0,z:0},true);p.body.setAngvel({x:0,y:0,z:0},true);}a.fragmentStart=a.fragment.body.translation();});
 await page.mouse.move(hit.x+60,hit.y,{steps:5});
 const dragged=await page.evaluate(()=>{
  const a=window.__shadowAudit,t=a.binds;for(let i=0;i<35;i++)a.step();a.sync();a.draw();const p=a.fragment.body.translation(),s=a.fragmentStart;
  return {refreshes:a.binds-t,distance:Math.hypot(p.x-s.x,p.y-s.y,p.z-s.z),parity:a.compare()};
 });
 await page.mouse.up();console.log('SHADOW_HELD_FRAGMENT',JSON.stringify(dragged));assert.ok(dragged.distance>.1);assert.equal(dragged.refreshes,1);assert.equal(dragged.parity.changed,0);
 assert.ok(await page.evaluate(()=>!window.__shadowAudit.grab.part&&!window.__shadowAudit.view.selected));
 await reset('grid');await page.evaluate(()=>window.__shadowAudit.lab.setGravity(9.81));
 await page.evaluate(()=>{
  const a=window.__shadowAudit,{lab,controllers,match,Controller}=a;
  for(let i=0;i<6;i++){const id=lab.addDummyAt({x:(i%2?1:-1)*1.5,y:0,z:-2+Math.floor(i/2)*2},0,42+i,i%2?'red':'blue');if(id===null)throw Error('fighter fixture');controllers[id]=new Controller(lab,id);match().addFighter(id);if(i===0)match().equipThunder(id);if(i===1)match().equipFist(id);}
  a.sync();a.draw();
 });
 await measure('six-fighters-paused');
 const battle=await page.evaluate(()=>{const a=window.__shadowAudit,r=[];for(let i=0;i<8;i++){for(let k=0;k<4;k++)a.step();a.sync();const t=a.binds;a.draw();r.push({tick:a.lab.simulationTick,binds:a.binds-t,parity:a.compare()});}return r;});
 console.log('SHADOW_MOVING_BATTLE',JSON.stringify(battle));assert.ok(battle.every(x=>x.binds===1&&x.parity.changed===0));
 // Same user-visible checkbox as normal mode; shadow off must never render
 // shadow target, on must refresh first frame and reuse stable map thereafter.
 await page.locator('#shadows').uncheck();
 const off=await page.evaluate(()=>{const a=window.__shadowAudit,t=a.binds;a.draw();a.draw();return {binds:a.binds-t,enabled:a.view.renderer.shadowMap.enabled};});assert.deepEqual(off,{binds:0,enabled:false});
 await page.locator('#shadows').check();
 const on=await page.evaluate(()=>{const a=window.__shadowAudit,t=a.binds;a.draw();const first=a.binds-t;a.draw();return {first,second:a.binds-t-first,parity:a.compare()};});
 console.log('SHADOW_TOGGLE',JSON.stringify(on));assert.equal(on.first,1);assert.equal(on.second,0);assert.equal(on.parity.changed,0);
 await reset('timber');await measure('timber-reset');await page.locator('#viewport canvas').screenshot({path:'audit-results/shadow-cache-timber.png'});
 // Normal live mode: RAF and actual simulation continue. Verify meaningful
 // reduction when an empty arena is truly static, not a paused-only trick.
 await page.evaluate(()=>{const a=window.__shadowAudit;a.view.render=a.render;});
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','grid');await page.locator('#shadows').check();
 const live=await page.evaluate(async()=>{
  const {view,clock}=window.__shadowAudit,r=view.renderer,shadow=view.sunlight.shadow,real=r.setRenderTarget.bind(r);let binds=0;
  r.setRenderTarget=(t,...rest)=>{if(t&&t===shadow.map)binds++;return real(t,...rest);};
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));const start=binds,tick=clock.ticks;
  for(let i=0;i<12;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  return {binds:binds-start,tickBefore:tick,tickAfter:clock.ticks,paused:clock.paused};
 });console.log('SHADOW_LIVE_STATIC',JSON.stringify(live));assert.equal(live.paused,false);assert.ok(live.tickAfter>live.tickBefore);assert.equal(live.binds,0);
 await page.selectOption('#arena','timber');await page.waitForFunction(()=>window.__shadowAudit.lab.arena==='timber'&&window.__shadowAudit.view.arena==='timber');
 const timberLive=await page.evaluate(async()=>{
  const a=window.__shadowAudit,{view,lab,clock,step}=a,r=view.renderer,shadow=view.sunlight.shadow,real=r.setRenderTarget.bind(r);let binds=0;
  // Advance a fixed settling interval with the real solver, then sample
  // twelve actual normal-mode RAF frames while the clock runs.
  clock.setPaused(true);for(let i=0;i<600;i++)step();lab.collapse();view.sync(lab,1,null);clock.setPaused(false);
  r.setRenderTarget=(t,...rest)=>{if(t&&t===shadow.map)binds++;return real(t,...rest);};
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));const start=binds,tick=clock.ticks;
  for(let i=0;i<12;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  return {binds:binds-start,frames:12,tickBefore:tick,tickAfter:clock.ticks,paused:clock.paused,props:lab.props.length,sleeping:lab.props.filter(p=>p.body.isSleeping()).length};
 });console.log('SHADOW_LIVE_TIMBER_SETTLED',JSON.stringify(timberLive));assert.equal(timberLive.paused,false);assert.ok(timberLive.tickAfter>timberLive.tickBefore);assert.equal(timberLive.sleeping,timberLive.props,'settled fixture must really sleep');assert.equal(timberLive.binds,0,'identical physical snapshots must not refresh shadows in normal live Timber');
 assert.deepEqual(errors,[]);console.log('SHADOW_CACHE_AUDIT_OK');
}finally{await browser.close();}
