// Run in a local Vite browser. Default is an explicitly labeled visual-only
// event injection. AUDIT_TRAP_INTEGRATED=1 requires real released-log events;
// it must fail rather than synthesize a missing gameplay trigger.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password,'local only');
const repeat=process.env.AUDIT_TRAP_REPEAT==='1',integrated=repeat||process.env.AUDIT_TRAP_INTEGRATED==='1',mode=repeat?'repeat-impact':integrated?'integrated':'visual-only';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const report=(tag,value)=>console.log(tag,JSON.stringify(value));
const errors=[],consoleErrors=[];
await mkdir('audit-results',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:850},deviceScaleFactor:1});
 page.setDefaultTimeout(45000);page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,step,clock,grab,controllers,match:()=>match,Controller:ActiveRagdollController}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.evaluate(()=>{document.getElementById('randomize').checked=false;document.getElementById('seed').value='42';});
 const reset=async()=>{
  await page.selectOption('#arena','timber');await page.locator('#reset').click();
  await page.waitForFunction(()=>{const {lab,clock,view}=window.__audit;return lab.arena==='timber'&&lab.sceneSeed===42&&clock.paused&&lab.dummyCount===0&&view.propMeshes.size===lab.props.length&&view.timberFX.activeCount===0;});
 };
 await reset();
 const baseline=await page.evaluate(async()=>{
  const {lab,view}=window.__audit;const fx=view.timberFX;
  const original=fx.update.bind(fx);fx.update=()=>{}; // freeze only cosmetics for deterministic captures
  window.__fxAudit={advance:original,events:[],contacts:[]};
  const {add,rotate}=await import('/src/ragdoll.ts');
  // Observe the actual post-solver contact manifold before the resolver
  // removes any target. No synthetic gameplay events or source impulses.
  const resolve=lab.resolveDestruction.bind(lab);lab.resolveDestruction=(...args)=>{
   const contacts=[];
   for(const p of lab.props.filter(p=>p.def.name==='Log'&&(typeof lab.destruction.isImpactLog!=='function'||lab.destruction.isImpactLog(p))))lab.world.contactPairsWith(p.collider,other=>{
    lab.world.contactPair(p.collider,other,(m,flip)=>{
     for(let i=0;i<m.numContacts();i++){
      const impulse=m.contactImpulse(i),local=flip?m.localContactPoint1(i):m.localContactPoint2(i);
      if(impulse<20||!local)continue;
      contacts.push({point:add(other.translation(),rotate(local,other.rotation())),impulse,source:p.body.handle,target:other.handle,ground:other.handle===lab.ground?.handle||other.handle===lab.terrain?.handle});
     }
    });
   });
   window.__fxAudit.contacts=contacts;
   const logs=lab.props.filter(p=>p.def.name==='Log'),before=logs.map(p=>({p,handle:p.body.handle,vel:p.body.linvel(),spin:p.body.angvel(),position:p.body.worldCom()}));
   const result=resolve(...args),difference=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
   window.__fxAudit.launches=before.map(x=>({handle:x.handle,marked:lab.destruction.isImpactLog?.(x.p)??false,position:x.position,delta:difference(x.p.body.linvel(),x.vel),spin:difference(x.p.body.angvel(),x.spin)}));
   return result;
  };
  const real=view.timberImpact.bind(view);view.timberImpact=e=>{
   let contact=null;
   if(e.kind==='blast'){
    const distance=c=>Math.hypot(c.point.x-e.point.x,c.point.y-e.point.y,c.point.z-e.point.z);
    const closest=window.__fxAudit.contacts.slice().sort((a,b)=>distance(a)-distance(b))[0];
    if(closest)contact={...closest,error:distance(closest)};
   }
   window.__fxAudit.events.push({tick:lab.simulationTick,kind:e.kind,point:{...e.point},strength:e.strength,velocity:{...e.velocity},contact,launches:e.kind==='blast'?window.__fxAudit.launches:undefined});real(e);
  };
  const count=()=>{let bodies=0,colliders=0,joints=0;lab.world.forEachRigidBody(()=>bodies++);lab.world.forEachCollider(()=>colliders++);lab.world.impulseJoints.forEach(()=>joints++);return {bodies,colliders,joints,props:lab.props.length,units:lab.dummyCount,meshes:view.propMeshes.size};};
  window.__fxAudit.count=count;return count();
 });
 const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const capture=async(name)=>{await frame();await page.locator('#viewport canvas').screenshot({path:'audit-results/trap-'+mode+'-'+name+'.png',timeout:45000});};
 const focus=async(point)=>page.evaluate(point=>{
  const {view,lab,grab}=window.__audit;
  lab.collapse();view.sync(lab,1,grab.points);view.controls.target.set(point.x,point.y+.75,point.z);view.camera.position.set(point.x+5.4,point.y+3.8,point.z+7.5);view.camera.fov=45;view.camera.updateProjectionMatrix();view.controls.update();view.camera.updateMatrixWorld(true);
 },point);
 const state=()=>page.evaluate(()=>{
  const {view,lab,clock}=window.__audit,fx=view.timberFX;
  let finite=true,draws=0,triangles=0;
  for(const {mesh,slots} of Object.values(fx.blast.pools)){
   if(mesh.count>slots.length)throw Error('instance cap');
   if(mesh.visible&&mesh.count){draws++;triangles+=(mesh.geometry.index?.count??mesh.geometry.getAttribute('position').count)*mesh.count/3;}
   for(let i=0;i<mesh.count*16;i++)if(!Number.isFinite(mesh.instanceMatrix.array[i]))finite=false;
  }
  return {tick:lab.simulationTick,paused:clock.paused,world:window.__fxAudit.count(),layers:fx.blast.counts,active:fx.blast.activeCount,attached:fx.blast.group.parent===fx.group,draws,triangles,finite,renderer:{calls:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles},camera:view.camera.position.toArray(),shake:fx.shakeOffset(view.camera.position.clone()).length()};
 });
 const phases=async(label,point)=>{
  await focus(point);
  await page.evaluate(()=>{window.__audit.view.timberFX.blast.group.visible=false;});
  await frame();const before=await state();await capture(label+'-baseline');
  await page.evaluate(()=>{window.__audit.view.timberFX.blast.group.visible=true;});
  let elapsed=0;
  for(const [name,n] of [['onset',2],['expansion',8],['smoke',26],['decay',68]]){
   await page.evaluate(n=>{for(let i=0;i<n;i++)window.__fxAudit.advance(1/60);},n);elapsed+=n/60;
   await frame();const s=await state();report('TRAP_FX_PHASE',{mode,label,name,elapsed,...s});
   assert.equal(s.tick,before.tick);assert.equal(s.paused,true);assert.deepEqual(s.world,before.world,'cosmetics cannot create or remove physics objects');assert.ok(s.finite&&s.active<=104&&s.draws<=6&&s.shake<=.142);
   // Paired native draws within one JS task: camera, ropes, all other
   // objects, shadow state and physics pose are identical. Render() itself
   // updates camera shake/rope animation, so comparing separate RAFs can
   // misattribute unrelated frustum changes to the effect.
   const paired=await page.evaluate(()=>{
    const {view}=window.__audit,g=view.timberFX.blast.group,visible=g.visible;
    try{
     g.visible=false;view.renderer.render(view.scene,view.camera);const off=view.renderer.info.render.calls;
     g.visible=visible;view.renderer.render(view.scene,view.camera);const on=view.renderer.info.render.calls;
     return {off,on,delta:on-off};
    }finally{g.visible=visible;}
   });
   report('TRAP_FX_PAIRED_DRAWS',{mode,label,name,expected:s.draws,...paired});
   assert.equal(paired.delta,s.draws,'only the visible blast instance layers add draws at the exact same camera/scene state');
   assert.ok(paired.delta<=6,'bounded extra renderer calls at fixed scene');
   if(name==='onset')assert.ok(s.layers.flash>0&&s.layers.core>0&&s.layers.smoke===0);
   if(name==='expansion')assert.ok(s.layers.core>0&&s.layers.smoke>0&&s.layers.chips>0);
   if(name==='smoke')assert.ok(s.layers.smoke>0&&s.layers.flash===0&&s.layers.core===0);
   if(name==='decay'){assert.equal(s.active,0);assert.equal(s.attached,false);assert.equal(s.draws,0);}
   else await capture(label+'-'+name);
  }
  return before.world;
 };
 if(integrated){
  // Baseline must remain silent while bound; then real rendered pointer click.
  const initial=await page.evaluate(()=>{
   const {lab,view,step}=window.__audit;for(let i=0;i<120;i++){step();window.__fxAudit.advance(1/60);}
   const logs=lab.props.filter(p=>p.def.name==='Log');
   const c=logs.reduce((s,p)=>{const a=p.body.translation();return s.add(view.camera.position.clone().set(a.x,a.y,a.z));},view.camera.position.clone().set(0,0,0)).multiplyScalar(1/logs.length);
   view.controls.target.copy(c);view.camera.position.copy(c).add(view.camera.position.clone().set(3,3,7));view.controls.update();view.camera.updateMatrixWorld(true);lab.collapse();view.sync(lab,1,null);
   window.__fxAudit.logs=logs.map(p=>({p,handle:p.body.handle,start:p.body.translation()}));
   return {count:logs.length,bindings:lab.destruction.bindings.length,tick:lab.simulationTick,events:[...window.__fxAudit.events]};
  });
  assert.equal(initial.count,5);assert.equal(initial.bindings,5);assert.equal(initial.events.filter(e=>e.kind==='blast').length,0);
  if(repeat)assert.equal(await page.evaluate(()=>window.__fxAudit.logs.filter(f=>window.__audit.lab.destruction.isImpactLog?.(f.p)).length),1,'repeat mode requires exactly one registered impact log');
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const hit=await page.evaluate(()=>{
   const {view,clock}=window.__audit,r=view.renderer.domElement.getBoundingClientRect();
   const original=clock.setPaused;clock.setPaused=function(p){original.call(this,p);if(!p){this.setPaused=original;original.call(this,true);}};
   for(const f of window.__fxAudit.logs){const p=f.p.body.translation(),v=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera),cx=Math.round(r.left+(v.x+1)*r.width/2),cy=Math.round(r.top+(1-v.y)*r.height/2);
    for(const dx of [0,-15,15,-30,30])for(const dy of [0,-12,12,-24,24]){const x=cx+dx,y=cy+dy;if(x<r.left+5||x>r.right-5||y<r.top+5||y>r.bottom-5)continue;if(view.pick(x,y)?.part===f.p)return {x,y};}}
   return null;
  });
  assert.ok(hit,'real visible log pick');await page.mouse.click(hit.x,hit.y);
  const release=await page.evaluate(()=>{const {lab,clock,grab}=window.__audit;return {released:lab.destruction.logsReleased,bindings:lab.destruction.bindings.length,tick:lab.simulationTick,paused:clock.paused,held:!!grab.part};});
  assert.deepEqual(release,{released:true,bindings:0,tick:initial.tick,paused:true,held:false});
  const first=await page.evaluate(()=>{
   const {lab,step}=window.__audit,fx=window.__fxAudit;
   for(let i=0;i<600;i++){
    step();const blast=fx.events.find(e=>e.kind==='blast');if(blast)return {blast,tick:lab.simulationTick,events:fx.events};fx.advance(1/60);
   }return {blast:null,tick:lab.simulationTick,events:fx.events};
  });
  report('TRAP_REAL_TRIGGER',first);assert.ok(first.blast,'integrated mode must observe a real blast, never inject one');
  assert.equal(first.blast.tick,first.tick);assert.ok(first.blast.strength>0&&first.blast.strength<=1);assert.ok(Object.values(first.blast.point).every(Number.isFinite));assert.ok(first.blast.contact&&first.blast.contact.error<.002&&first.blast.contact.impulse>=20,'real blast point must match actual solver contact');
  if(process.env.AUDIT_TRAP_CARTOON==='1'){
   const launches=first.blast.launches,source=launches.find(x=>x.marked),near=launches.filter(x=>!x.marked&&Math.hypot(x.position.x-first.blast.point.x,x.position.y-first.blast.point.y,x.position.z-first.blast.point.z)<6);
   assert.ok(source&&source.delta.y>=3&&Math.hypot(source.delta.x,source.delta.y,source.delta.z)<=Math.hypot(7,8)+.002,'marked source physically recoils');
   assert.ok(near.length>=2&&near.filter(x=>x.delta.y>2&&Math.hypot(x.delta.x,x.delta.z)>2).length>=2,'natural release launches multiple ordinary logs');
   report('CARTOON_REAL_LOG_LAUNCH',{source,near});
  }
  await phases('actual-log',first.blast.point);
  let naturalSteps=0;
  if(process.env.AUDIT_TRAP_CARTOON==='1'){
   // Actual animated aftermath: unlike the phase screenshots above, the
   // physical solver progresses along with the particles. Capture the
   // original logs in flight, not a frozen impact pose.
   for(const at of [12,30,60]){
    const flight=await page.evaluate(n=>{
     const {lab,step,view}=window.__audit,fx=window.__fxAudit;
     for(let i=0;i<n;i++){step();fx.advance(1/60);}
     lab.collapse();view.sync(lab,1,null);
     return {tick:lab.simulationTick,logs:fx.logs.map(f=>({same:lab.props.includes(f.p)&&f.p.body.handle===f.handle,position:f.p.body.translation(),velocity:f.p.body.linvel(),spin:f.p.body.angvel()}))};
    },at-naturalSteps);
    naturalSteps=at;
    assert.ok(flight.logs.every(x=>x.same&&Object.values(x.position).every(Number.isFinite)));
    report('CARTOON_ACTUAL_FLIGHT',{afterImpactTicks:at,...flight});
    await capture('actual-flight-'+at);
   }
  }
  const after=await page.evaluate(n=>{const {lab,step}=window.__audit,fx=window.__fxAudit;for(let i=0;i<n;i++){step();fx.advance(1/60);}return {events:fx.events,logs:fx.logs.map(f=>{const p=f.p.body.translation();return {same:lab.props.includes(f.p)&&f.p.body.handle===f.handle,moved:Math.hypot(p.x-f.start.x,p.y-f.start.y,p.z-f.start.z)};})};},600-naturalSteps);
  const types=Object.fromEntries(['blast','slam','roll'].map(k=>[k,after.events.filter(e=>e.kind===k).length]));report('TRAP_INTEGRATED_RESULT',{types,logs:after.logs});
  assert.ok(types.slam>0&&types.roll>0);assert.ok(after.logs.every(p=>p.same&&p.moved>.1));
  const natural=after.events.filter(e=>e.kind==='blast');
  assert.ok(natural.every(e=>e.contact&&e.contact.error<.002&&e.contact.impulse>=20));
  if(!repeat)assert.equal(types.blast,1);
  else{
   assert.ok(natural.length>=1);
   const sourceHandle=await page.evaluate(()=>window.__fxAudit.logs.find(f=>window.__audit.lab.destruction.isImpactLog(f.p)).handle);
   assert.ok(natural.every((e,i)=>e.contact.source===sourceHandle&&(!i||e.tick-natural[i-1].tick>=36)));
   // Natural runout is variable, so require further distinct contacts in
   // a controlled fixture. The same source body persists throughout.
   const runImpact=async(kind)=>page.evaluate(async kind=>{
    const {lab,view,step}=window.__audit,fx=window.__fxAudit;
    const {LOG_TRAP,TIMBER}=await import('/src/arena-layout.ts');
    const src=fx.logs.find(f=>lab.destruction.isImpactLog(f.p)),p=src.p;
    const count=()=>fx.events.filter(e=>e.kind==='blast').length;
    const pose=(p,xyz,vel)=>{
     p.body.setTranslation(xyz,true);p.body.setRotation({x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2},true);
     p.body.setLinvel(vel,true);p.body.setAngvel({x:0,y:0,z:0},true);lab.world.propagateModifiedBodyPositionsToColliders();
    };
    if(kind==='ground')fx.logs.filter(f=>f!==src).forEach((f,i)=>pose(f.p,{x:-18+i*4,y:65,z:-15},{x:0,y:0,z:0}));
    // Quiet airborne gap is longer than recharge; no deferred timer burst.
    pose(p,{x:0,y:70,z:-3},{x:0,y:0,z:0});const quiet=count();
    for(let i=0;i<90;i++){step();fx.advance(1/60);}
    if(count()!==quiet)throw Error('quiet airborne gap produced a blast');
    let target=null;
    if(kind==='ground'){
     // Natural cartoon launches may rearrange the yard. Find a genuinely
     // clear terrain patch, not the now-occupied historical impact point.
     const candidates=[];for(let z=-8;z<=6;z+=2)for(let x=-12;x<=12;x+=2)candidates.push({x,z});
     const clear=candidates.find(({x,z})=>TIMBER.blocks.every(b=>Math.hypot(x-b.p.x,z-b.p.z)>Math.hypot(b.size.x,b.size.y,b.size.z)/2+2.1)&&lab.props.every(q=>q===p||Math.hypot(x-q.body.translation().x,z-q.body.translation().z)>2.7));
     if(!clear)throw Error('no clear terrain fixture');
     const {x,z}=clear;
     pose(p,{x,y:lab.groundHeight(x,z)+1.2,z},{x:0,y:-6,z:0});
    }else{
     target=lab.spawnProp('block',{x:0,y:45,z:2});if(!target)throw Error('prop fixture spawn');
     pose(p,{x:0,y:45,z:-1},{x:0,y:0,z:10});
    }
    const start=count(),startTick=lab.simulationTick;let hit=null;
    for(let i=0;i<60;i++){
     step();
     if(count()>start){hit=fx.events.filter(e=>e.kind==='blast').at(-1);break;}
     fx.advance(1/60);
    }
    lab.collapse();view.sync(lab,1,null);
    return {kind,hit,startTick,quiet:count()-start,source:src.handle,target:target?.collider.handle??null,same:lab.props.includes(p)&&p.body.handle===src.handle,afterCount:count()};
   },kind);
   const ground=await runImpact('ground');report('TRAP_REPEAT_ACTUAL',ground);
   assert.ok(ground.hit&&ground.same&&ground.quiet===1&&ground.hit.contact?.ground&&ground.hit.contact.source===sourceHandle&&ground.hit.contact.error<.002&&ground.hit.contact.impulse>=20);
   await phases('repeat-ground',ground.hit.point);
   const prop=await runImpact('prop');report('TRAP_REPEAT_ACTUAL',prop);
   assert.ok(prop.hit&&prop.same&&prop.quiet===1&&prop.hit.contact?.target===prop.target&&!prop.hit.contact.ground&&prop.hit.contact.source===sourceHandle&&prop.hit.contact.error<.002&&prop.hit.contact.impulse>=20);
   assert.ok(prop.hit.tick-ground.hit.tick>=36);
   // Cosmetic timing and draw limits are unchanged for airborne impacts.
   await phases('repeat-prop',prop.hit.point);
   const end=await page.evaluate(()=>{const {lab,step}=window.__audit,fx=window.__fxAudit;const before=fx.events.filter(e=>e.kind==='blast').length;for(let i=0;i<25;i++){step();fx.advance(1/60);}return {before,after:fx.events.filter(e=>e.kind==='blast').length,sourceStillPresent:fx.logs.every(f=>lab.props.includes(f.p)&&f.p.body.handle===f.handle)};});
   assert.equal(end.after,end.before,'persistent/recharge contacts must not spam bursts');assert.ok(end.sourceStillPresent);
   report('TRAP_REPEAT_RUNTIME_OK',{sourceHandle,naturalCount:natural.length,ground:ground.hit,prop:prop.hit,end});
  }
 }else{
  const point=await page.evaluate(async()=>{
   const {LOG_TRAP}=await import('/src/arena-layout.ts'),{terrainHeight}=await import('/src/timber-terrain.ts');
   const {p,yaw,length,angle}=LOG_TRAP,toe=length*.5*Math.cos(angle)+.12*Math.sin(angle)+.8;
   const x=p.x+Math.sin(yaw)*toe,z=p.z+Math.cos(yaw)*toe;return {x,y:terrainHeight(x,z),z};
  });
  report('TRAP_VISUAL_ONLY',{point,note:'synthetic event solely for geometry/phase inspection; not a real trap trigger'});
  const inject=()=>page.evaluate(point=>{const {view}=window.__audit;view.timberImpact({kind:'blast',point,strength:1,velocity:{x:-2,y:0,z:4}});},point);
  await inject();await phases('isolated',point);
  // Second capture with ten nominal fighters, same fixed paused scene. This
  // is a render-load check, not a physical blast/health test.
  await page.evaluate(point=>{
   const {lab,view,controllers,match,Controller}=window.__audit;
   for(let i=0;i<10;i++){const x=point.x+(i%2===0?-3.2:3.2),z=point.z-3+Math.floor(i/2)*1.5,team=i%2===0?'red':'blue';const id=lab.addDummyAt({x,y:lab.groundHeight(x,z),z},0,42+i,team);if(id===null)throw Error('crowd fixture');controllers[id]=new Controller(lab,id);match().addFighter(id);}
   lab.collapse();view.sync(lab,1,null);
  },point);
  assert.equal((await state()).world.units,10);
  await inject();await phases('ten-fighters',point);
 }
 await reset();const clean=await state();assert.deepEqual(clean.world,baseline);assert.equal(clean.active,0);assert.equal(clean.attached,false);assert.equal(clean.shake,0);
 assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);report('TRAP_FX_AUDIT_OK',{mode,seed:42,baseline,clean,errors,consoleErrors});
}finally{report('TRAP_FX_DIAGNOSTICS',{mode,errors,consoleErrors});await browser.close();}
