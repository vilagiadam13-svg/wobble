// Run in a local Vite browser. Default is an explicitly labeled visual-only
// event injection. AUDIT_TRAP_INTEGRATED=1 requires real released-log events;
// it must fail rather than synthesize a missing gameplay trigger.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password,'local only');
const integrated=process.env.AUDIT_TRAP_INTEGRATED==='1',mode=integrated?'integrated':'visual-only';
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
 const baseline=await page.evaluate(()=>{
  const {lab,view}=window.__audit;const fx=view.timberFX;
  const original=fx.update.bind(fx);fx.update=()=>{}; // freeze only cosmetics for deterministic captures
  window.__fxAudit={advance:original,events:[]};
  const real=view.timberImpact.bind(view);view.timberImpact=e=>{window.__fxAudit.events.push({tick:lab.simulationTick,kind:e.kind,point:{...e.point},strength:e.strength,velocity:{...e.velocity}});real(e);};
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
   assert.ok(s.renderer.calls-before.renderer.calls<=6,'bounded extra renderer calls at fixed scene');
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
  assert.equal(first.blast.tick,first.tick);assert.ok(first.blast.strength>0&&first.blast.strength<=1);assert.ok(Object.values(first.blast.point).every(Number.isFinite));
  await phases('actual-log',first.blast.point);
  const after=await page.evaluate(()=>{const {lab,step}=window.__audit,fx=window.__fxAudit;for(let i=0;i<600;i++){step();fx.advance(1/60);}return {events:fx.events,logs:fx.logs.map(f=>{const p=f.p.body.translation();return {same:lab.props.includes(f.p)&&f.p.body.handle===f.handle,moved:Math.hypot(p.x-f.start.x,p.y-f.start.y,p.z-f.start.z)};})};});
  const types=Object.fromEntries(['blast','slam','roll'].map(k=>[k,after.events.filter(e=>e.kind===k).length]));report('TRAP_INTEGRATED_RESULT',{types,logs:after.logs});
  assert.equal(types.blast,1);assert.ok(types.slam>0&&types.roll>0);assert.ok(after.logs.every(p=>p.same&&p.moved>.1));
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
