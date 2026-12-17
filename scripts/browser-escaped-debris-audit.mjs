// Baseline diagnostic by default. AUDIT_ESCAPED_CLEANUP=1 asserts the
// reviewed #51 policy; AUDIT_ESCAPED_UI=1 additionally requires #58's
// actual catalog refresh and render registry cleanup. Synthetic budget
// setup is labeled separately from real solver impact.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password,'local only');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const report=(tag,value)=>console.log(tag,JSON.stringify(value));
const requireUI=process.env.AUDIT_ESCAPED_UI==='1',requireCleanup=requireUI||process.env.AUDIT_ESCAPED_CLEANUP==='1';
const errors=[],consoleErrors=[];
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 page.setDefaultTimeout(45000);page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,step,clock,controls}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.evaluate(()=>{document.getElementById('randomize').checked=false;document.getElementById('seed').value='42';});
 const reset=async()=>{await page.selectOption('#arena','grid');await page.locator('#reset').click();await page.waitForFunction(()=>{const {lab,clock,view}=window.__audit;return lab.arena==='grid'&&lab.sceneSeed===42&&clock.paused&&lab.props.length===0&&view.propMeshes.size===0;});};
 const snapshot=()=>page.evaluate(()=>{
  const {lab,view}=window.__audit,w=lab.world;lab.collapse();view.sync(lab,1,null);
  let bodies=0,colliders=0,joints=0;w.forEachRigidBody(()=>bodies++);w.forEachCollider(()=>colliders++);w.impulseJoints.forEach(()=>joints++);
  const debris=lab.props.filter(p=>/^(Wood|Barrel) fragment$/.test(p.def.name)).map(p=>{const q=p.body.translation();return {unit:p.unit,handle:p.body.handle,name:p.def.name,position:q,escaped:q.y< -10&&(Math.abs(q.x)>12||Math.abs(q.z)>12),registered:view.propMeshes.has(p),dynamic:p.body.isDynamic()};});
  return {tick:lab.simulationTick,gravity:lab.gravity,bodies,colliders,joints,props:lab.props.length,meshes:view.propMeshes.size,cratesBroken:lab.destruction.cratesBroken,barrelsBroken:lab.destruction.barrelsBroken,debris};
 });
 await reset();const baseline=await snapshot();assert.equal(baseline.gravity,9.81);assert.equal(baseline.props,0);
 const impact=await page.evaluate(()=>{
  const {lab,step}=window.__audit;
  const target=lab.spawnProp('barrel',{x:0,y:.465,z:0}),striker=lab.spawnProp('block',{x:3,y:.40,z:0});
  if(!target||!striker)throw Error('fixture spawn');
  for(let i=0;i<120;i++)step();
  const pos=target.body.translation(),x=pos.x+(target.def.size.x+striker.def.size.x)/2+.55;
  striker.body.setTranslation({x,y:.40,z:pos.z},true);striker.body.setRotation({x:0,y:0,z:0,w:1},true);striker.body.setAngvel({x:0,y:0,z:0},true);striker.body.setLinvel({x:-12,y:0,z:0},true);
  lab.world.propagateModifiedBodyPositionsToColliders();
  let firstContact=null,impulseMax=0;const original=lab.destruction.resolve;
  lab.destruction.resolve=function(world,held){
   if(world.props.includes(target)&&world.props.includes(striker))world.world.contactPair(target.collider,striker.collider,m=>{let impulse=0;for(let i=0;i<m.numContacts();i++)impulse+=Math.max(0,m.contactImpulse(i));if(impulse>0){firstContact??=world.simulationTick;impulseMax=Math.max(impulseMax,impulse);}});
   return original.call(this,world,held);
  };
  try{for(let i=0;i<180;i++)step();}finally{lab.destruction.resolve=original;}
  return {firstContact,impulseMax,broken:lab.destruction.barrelsBroken,targetRemoved:!lab.props.includes(target)};
 });
 assert.ok(impact.firstContact!==null&&impact.impulseMax>0);assert.equal(impact.broken,1);assert.equal(impact.targetRemoved,true);
 const afterImpact=await snapshot();report('ESCAPED_IMPACT',{impact,...afterImpact});
 assert.ok(afterImpact.debris.length>=5&&afterImpact.debris.length<=6);
 const escapedInitial=afterImpact.debris.filter(p=>p.escaped);
 await page.evaluate(()=>{for(let i=0;i<600;i++)window.__audit.step();});
 const later=await snapshot();report('ESCAPED_600_TICKS',later);
 assert.equal(later.tick-afterImpact.tick,600);
 const stillEscaped=later.debris.filter(p=>p.escaped&&escapedInitial.some(x=>x.handle===p.handle));
 const persisted=stillEscaped.length;
 assert.ok(later.debris.every(p=>Object.values(p.position).every(Number.isFinite)));
 if(requireCleanup){
  assert.ok(escapedInitial.length>0,'real impact must actually produce escaped originals');
  assert.equal(persisted,0,'escaped original bodies must be reclaimed');
  for(const p of escapedInitial)assert.ok(!later.debris.some(x=>x.handle===p.handle));
  const reachable=afterImpact.debris.filter(p=>p.position.y> -1);
  assert.ok(reachable.length>0&&reachable.every(p=>later.debris.some(x=>x.handle===p.handle&&x.registered)),'reachable original pieces remain registered');
  assert.equal(later.bodies,afterImpact.bodies-escapedInitial.length);assert.equal(later.props,afterImpact.props-escapedInitial.length);assert.equal(later.meshes,later.props);assert.ok(later.colliders<afterImpact.colliders);
 }
 // Isolate capacity accounting, using the exact same real escaped pieces.
 const capacity=await page.evaluate(async()=>{
  const {lab,step,view}=window.__audit;
  const {fractureGroups}=await import('/src/crate-shell.ts'),{barrelFractureGroups}=await import('/src/barrel-shell.ts'),{capacity}=await import('/src/sandbox-catalog.ts');
  const targets=[];
  for(let i=0;i<8;i++){const p=lab.spawnProp(i%2?'crate':'barrel',{x:i*2-7,y:4,z:5});if(!p)throw Error('budget fixture');targets.push(p);}
  for(const p of targets)lab.destruction.stress.set(p,1000);
  step();lab.collapse();view.sync(lab,1,null);
  const debris=lab.props.filter(p=>/^(Wood|Barrel) fragment$/.test(p.def.name)),escaped=debris.filter(p=>{const q=p.body.translation();return q.y< -10&&(Math.abs(q.x)>12||Math.abs(q.z)>12);});
  const candidates=targets.filter(p=>lab.props.includes(p)).map(p=>{
   const seed=lab.sceneSeed^Math.imul(-p.unit,2654435761),groups=(p.def.name==='Barrel'?barrelFractureGroups(seed):fractureGroups(seed)).length;
   return {unit:p.unit,name:p.def.name,groups,stress:lab.destruction.stress.get(p),budgetBlocks:debris.length+groups>24,couldFitWithoutEscaped:debris.length-escaped.length+groups<=24,propCapAllows:lab.props.length+groups-1<=64};
  });
  const result={fixture:'mixed stress injection for budget, not real impact evidence',debris:debris.length,escaped:escaped.length,props:lab.props.length,meshes:view.propMeshes.size,remaining:candidates,placementCapacity:capacity(lab,'crate')};
  // Separate non-contact capacity fixture: add inert separated high-altitude
  // blocks without stepping. Does the public catalog reject even with slots
  // consumed by irretrievably escaped pieces?
  let additions=0;while(lab.props.length<64){if(!lab.spawnProp('block',{x:0,y:50+additions*3,z:0}))throw Error('capacity fill');additions++;}
  result.full={props:lab.props.length,additionalBlocks:additions,capacity:capacity(lab,'crate'),escapedStillRegistered:escaped.filter(p=>lab.props.includes(p)).length};
  return result;
 });
 report('ESCAPED_CAPACITY',capacity);
 assert.ok(capacity.debris<=24);assert.equal(capacity.meshes,capacity.props);assert.equal(capacity.full.props,64);assert.equal(capacity.full.capacity,false);
 const blockedOnlyByEscaped=capacity.remaining.filter(x=>x.budgetBlocks&&x.couldFitWithoutEscaped&&x.propCapAllows);
 report('ESCAPED_DIAGNOSIS',{initialEscaped:escapedInitial.length,persisted600Ticks:persisted,escapedCountedInCapacity:capacity.full.escapedStillRegistered,blockedOnlyByEscaped,mode:requireCleanup?'fixed policy regression':'baseline diagnostic'});
 if(requireUI){
  // Controlled initial state at the public capacity cap. Use actual
  // existing fracture mesh, not a synthetic removal. Refresh controls
  // once to establish the disabled baseline; never call controls after
  // the actual Step click, which must take the production refresh path.
  const before=await page.evaluate(()=>{
   const {lab,view,controls}=window.__audit;lab.collapse();view.sync(lab,1,null);controls();
   const p=lab.props.find(p=>p.def.name==='Barrel fragment'||p.def.name==='Wood fragment'),mesh=view.propMeshes.get(p);
   if(!p||!mesh)throw Error('real fragment mesh missing');
   const handle=p.body.handle,colliders=p.body.numColliders();let disposed=0;mesh.geometry.addEventListener('dispose',()=>disposed++);
   window.__cleanupFixture={p,mesh,handle,colliders,disposed:()=>disposed};
   p.body.setTranslation({x:30,y:-25,z:0},true);p.body.setLinvel({x:0,y:-1,z:0},true);lab.world.propagateModifiedBodyPositionsToColliders();
   let bodies=0,cols=0;lab.world.forEachRigidBody(()=>bodies++);lab.world.forEachCollider(()=>cols++);
   return {props:lab.props.length,meshes:view.propMeshes.size,bodies,colliders:cols,tick:lab.simulationTick,buttonDisabled:document.getElementById('spawn-crate').disabled};
  });
  assert.equal(before.props,64);assert.equal(before.meshes,64);assert.equal(before.buttonDisabled,true);
  await page.locator('#step').click();
  await page.waitForFunction(()=>{const {lab,view}=window.__audit,f=window.__cleanupFixture;return !lab.props.includes(f.p)&&!view.propMeshes.has(f.p)&&!document.getElementById('spawn-crate').disabled;});
  const after=await page.evaluate(()=>{
   const {lab,view}=window.__audit,f=window.__cleanupFixture;let bodies=0,cols=0;lab.world.forEachRigidBody(()=>bodies++);lab.world.forEachCollider(()=>cols++);
   return {props:lab.props.length,meshes:view.propMeshes.size,bodies,colliders:cols,tick:lab.simulationTick,buttonDisabled:document.getElementById('spawn-crate').disabled,bodyGone:!lab.world.getRigidBody(f.handle),disposed:f.disposed(),sceneGone:f.mesh.parent===null,removedColliders:f.colliders};
  });
  report('ESCAPED_UI_REFRESH',{before,after});assert.equal(after.tick,before.tick+1);assert.equal(after.props,63);assert.equal(after.meshes,63);assert.equal(after.bodies,before.bodies-1);assert.equal(after.colliders,before.colliders-after.removedColliders);assert.equal(after.buttonDisabled,false);assert.equal(after.bodyGone,true);assert.equal(after.disposed,1);assert.equal(after.sceneGone,true);
  await page.locator('#spawn-crate').click();assert.equal(await page.locator('#placement-tools').isVisible(),true,'reopened catalog actually selectable');
 }
 await reset();assert.deepEqual(await snapshot(),baseline,'reset must free all bodies, colliders and registries');
 assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);report('ESCAPED_DEBRIS_AUDIT_OK',{seed:42,persisted600Ticks:persisted,blockedOnlyByEscaped:blockedOnlyByEscaped.length,errors,consoleErrors});
}finally{report('ESCAPED_DIAGNOSTICS',{errors,consoleErrors});await browser.close();}
