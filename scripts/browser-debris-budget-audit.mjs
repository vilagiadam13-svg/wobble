// Real gravity-on impacts; separate stress-only fixture isolates capacity.
// Run on local Vite with optional Playwright. No gameplay changes.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password,'local only');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const report=(tag,value)=>console.log(tag,JSON.stringify(value));
async function init(page){
 const errors=[],consoleErrors=[];page.setDefaultTimeout(45000);
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,step,clock}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.evaluate(()=>{document.getElementById('randomize').checked=false;document.getElementById('seed').value='42';});
 return {errors,consoleErrors};
}
async function reset(page){
 await page.selectOption('#arena','grid');await page.locator('#reset').click();
 await page.waitForFunction(()=>{const {lab,clock,view}=window.__audit;return lab.arena==='grid'&&lab.sceneSeed===42&&clock.paused&&lab.props.length===0&&view.propMeshes.size===0;});
 assert.equal(await page.evaluate(()=>window.__audit.lab.gravity),9.81);
}
async function counts(page){
 return page.evaluate(()=>{const {lab,view}=window.__audit,w=lab.world,fragments=lab.props.filter(p=>/^(Wood|Barrel) fragment$/.test(p.def.name));let bodies=0,colliders=0,joints=0;w.forEachRigidBody(()=>bodies++);w.forEachCollider(()=>colliders++);w.impulseJoints.forEach(()=>joints++);
  return {bodies,colliders,joints,props:lab.props.length,propMeshes:view.propMeshes.size,fragments:fragments.length,visibleFragments:fragments.filter(p=>view.propMeshes.get(p)?.visible).length,wood:fragments.filter(p=>p.def.name==='Wood fragment').length,barrel:fragments.filter(p=>p.def.name==='Barrel fragment').length,cratesBroken:lab.destruction.cratesBroken,barrelsBroken:lab.destruction.barrelsBroken};
 });
}
async function sync(page){await page.evaluate(()=>{const {lab,view}=window.__audit;lab.collapse();view.sync(lab,1,null);});}
async function impact(page,kind,speed){
 await reset(page);const baseline=await counts(page);
 const result=await page.evaluate(({kind,speed})=>{
  const {lab,step}=window.__audit,barrel=kind==='barrel';
  // Resting heights from the real object shapes. Settle the two actors
  // separately before arranging the initial horizontal impact trajectory.
  const target=lab.spawnProp(kind,{x:0,y:barrel?.465:.40,z:0});
  const striker=lab.spawnProp('block',{x:3,y:.40,z:0});
  if(!target||!striker)throw Error('fixture spawn failed');
  for(let i=0;i<120;i++)step();
  const settled=lab.props.includes(target)&&lab.destruction.cratesBroken===0&&lab.destruction.barrelsBroken===0;
  if(!settled)return {settled:false};
  const pos=target.body.translation(),mass=target.body.mass(),gap=speed===1?.025:.55;
  const x=pos.x+(target.def.size.x+striker.def.size.x)/2+gap;
  striker.body.setTranslation({x,y:.40,z:pos.z},true);striker.body.setRotation({x:0,y:0,z:0,w:1},true);
  striker.body.setAngvel({x:0,y:0,z:0},true);striker.body.setLinvel({x:-speed,y:0,z:0},true);
  lab.world.propagateModifiedBodyPositionsToColliders();
  // Observe actual contact manifolds immediately before destruction removes
  // a body. The wrapper only records impulses; original resolver still runs.
  const original=lab.destruction.resolve,trace={contactTicks:0,maxImpulse:0,firstContact:null,firstBreak:null};
  lab.destruction.resolve=function(world,held){
   if(world.props.includes(target)&&world.props.includes(striker)){
    let impulse=0;
    for(const a of target.colliders??[target.collider])for(const b of striker.colliders??[striker.collider])world.world.contactPair(a,b,m=>{for(let j=0;j<m.numContacts();j++)impulse+=Math.max(0,m.contactImpulse(j));});
    if(impulse>0){trace.contactTicks++;trace.maxImpulse=Math.max(trace.maxImpulse,impulse);trace.firstContact??=world.simulationTick;}
   }
   const result=original.call(this,world,held);
   if(!world.props.includes(target))trace.firstBreak??=world.simulationTick;
   return result;
  };
  const floorHits=new Set(),duration=speed===1?90:180;
  const startTick=lab.simulationTick;
  try{
   for(let i=0;i<duration;i++){
    step();
    for(const p of lab.props.filter(p=>/^(Wood|Barrel) fragment$/.test(p.def.name)))for(const c of p.colliders??[p.collider])lab.world.contactPair(c,lab.ground,m=>{if(m.numSolverContacts()>0)floorHits.add(p.unit);});
   }
  }finally{lab.destruction.resolve=original;}
  const pieces=lab.props.filter(p=>p.def.name===(barrel?'Barrel fragment':'Wood fragment'));
  return {settled,gravity:lab.gravity,speed,startTick,endTick:lab.simulationTick,trace,intact:lab.props.includes(target),cratesBroken:lab.destruction.cratesBroken,barrelsBroken:lab.destruction.barrelsBroken,originalMass:mass,fragmentMass:pieces.reduce((sum,p)=>sum+p.body.mass(),0),colliders:pieces.reduce((sum,p)=>sum+(p.colliders?.length??1),0),faces:pieces.flatMap(p=>p.shell.map(s=>s.face)).sort((a,b)=>a-b),pieces:pieces.map(p=>({unit:p.unit,dynamic:p.body.isDynamic(),position:p.body.translation(),velocity:p.body.linvel()})),floorContacts:floorHits.size};
 },{kind,speed});
 report('DEBRIS_IMPACT',{kind,speed,...result});assert.equal(result.settled,true);assert.equal(result.gravity,9.81);assert.ok(result.trace.contactTicks>0&&result.trace.maxImpulse>0,'must measure an actual target/striker solver contact');
 assert.equal(result.endTick-result.startTick,speed===1?90:180);
 if(speed===1){assert.equal(result.intact,true);assert.equal(result.cratesBroken,0);assert.equal(result.barrelsBroken,0);assert.equal(result.pieces.length,0);}
 else{
  const barrel=kind==='barrel',expectedFaces=barrel?14:6;
  assert.equal(result.intact,false);assert.equal(result.cratesBroken,barrel?0:1);assert.equal(result.barrelsBroken,barrel?1:0);
  assert.ok(result.trace.firstBreak>=result.trace.firstContact,'heavy fracture follows contact');assert.ok(result.pieces.length>=(barrel?5:4)&&result.pieces.length<=6);
  assert.equal(result.colliders,expectedFaces);assert.deepEqual(result.faces,Array.from({length:expectedFaces},(_,i)=>i));
  assert.ok(Math.abs(result.fragmentMass-result.originalMass)<.001,'mass conserved');
  assert.ok(result.floorContacts>0,'at least one fragment physically contacts ground');
  for(const p of result.pieces){assert.ok(p.dynamic&&Object.values(p.position).every(Number.isFinite)&&Object.values(p.velocity).every(Number.isFinite));if(Math.abs(p.position.x)<11&&Math.abs(p.position.z)<11)assert.ok(p.position.y>-.25,'fragment center must not fall through inside grid');}
 }
 await sync(page);const rendered=await counts(page);report('DEBRIS_RENDER',{kind,speed,...rendered});
 assert.equal(rendered.propMeshes,rendered.props);assert.equal(rendered.fragments,result.pieces.length);assert.equal(rendered.visibleFragments,rendered.fragments);
 await reset(page);assert.deepEqual(await counts(page),baseline,kind+' impact reset baseline');
}
async function budget(page){
 await reset(page);const baseline=await counts(page);
 const first=await page.evaluate(()=>{
  const {lab,step}=window.__audit,targets=[];
  for(let i=0;i<8;i++){const p=lab.spawnProp(i%2?'crate':'barrel',{x:i*2-7,y:4,z:0});if(!p)throw Error('capacity fixture');targets.push(p);}
  // Budget-only deterministic stress injection (same idea as unit fixture).
  // Actual light/heavy contact evidence is supplied by the separate cases.
  for(const p of targets)lab.destruction.stress.set(p,1000);
  step();
  return {targetsRemaining:targets.filter(p=>lab.props.includes(p)).length};
 });
 await sync(page);const after=await counts(page);report('DEBRIS_BUDGET_START',{fixture:'stress injection, not contact evidence',...first,...after});
 assert.ok(after.fragments>=18&&after.fragments<=24);assert.ok(after.wood>0&&after.barrel>0&&first.targetsRemaining>0);
 assert.equal(after.visibleFragments,after.fragments);assert.equal(after.propMeshes,after.props);
 const settled=await page.evaluate(()=>{
  const {lab,step}=window.__audit;
  let max=0,finite=true;
  for(let i=0;i<180;i++){step();const pieces=lab.props.filter(p=>/^(Wood|Barrel) fragment$/.test(p.def.name));max=Math.max(max,pieces.length);finite&&=pieces.every(p=>p.body.isDynamic()&&Object.values(p.body.translation()).every(Number.isFinite));}
  return {max,finite,props:lab.props.length,cratesBroken:lab.destruction.cratesBroken,barrelsBroken:lab.destruction.barrelsBroken};
 });
 await sync(page);const end=await counts(page);report('DEBRIS_BUDGET_END',{...settled,...end});
 assert.ok(settled.max<=24&&settled.finite&&settled.props<=64);
 assert.equal(end.fragments,after.fragments);assert.equal(end.cratesBroken,after.cratesBroken);assert.equal(end.barrelsBroken,after.barrelsBroken);
 assert.equal(end.visibleFragments,end.fragments);assert.equal(end.propMeshes,end.props);assert.equal(end.bodies,baseline.bodies+end.props,'one body per physical prop');
 await reset(page);assert.deepEqual(await counts(page),baseline,'mixed debris reset baseline');
}
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}}),diagnostics=await init(page);
 try{for(const kind of ['crate','barrel'])for(const speed of [1,12])await impact(page,kind,speed);await budget(page);assert.notEqual(await page.locator('#status').textContent(),'Error');}
 finally{report('DEBRIS_DIAGNOSTICS',diagnostics);assert.deepEqual(diagnostics.errors,[]);assert.deepEqual(diagnostics.consoleErrors,[]);}
 report('DEBRIS_BUDGET_AUDIT_OK',{seed:42,gravity:9.81,impactSpeeds:[1,12],budgetFixture:'mixed stress injection'});
}finally{await browser.close();}
