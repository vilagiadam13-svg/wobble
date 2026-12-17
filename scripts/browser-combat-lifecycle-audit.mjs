// Integrated browser fixtures: controlled setup, then production input/step paths.
// Not an autonomous fight benchmark. Run with local Vite + optional Playwright.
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
  await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,step,clock,grab,controllers,match:()=>match,Controller:ActiveRagdollController}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.waitForFunction(()=>!!window.__audit);
 await page.evaluate(()=>{document.getElementById('randomize').checked=false;document.getElementById('seed').value='42';});
 return {errors,consoleErrors};
}
async function reset(page,arena){
 await page.selectOption('#arena',arena);await page.locator('#reset').click();
 await page.waitForFunction(name=>{const {lab,clock,view}=window.__audit;return lab.arena===name&&lab.sceneSeed===42&&lab.dummyCount===0&&clock.paused&&view.propMeshes.size===lab.props.length&&Object.values(view.batches).every(m=>m.count===0)&&view.bats.every(m=>!m.group.visible)&&view.fists.every(m=>!m.housing.visible&&!m.glove.visible);},arena);
}
async function counts(page){
 return page.evaluate(()=>{const {lab,view,grab}=window.__audit,w=lab.world;let bodies=0,colliders=0,joints=0;w.forEachRigidBody(()=>bodies++);w.forEachCollider(()=>colliders++);w.impulseJoints.forEach(()=>joints++);
  return {arena:lab.arena,bodies,colliders,joints,units:lab.dummyCount,parts:lab.parts.length,props:lab.props.length,bat:lab.weapons.size,fist:lab.fists.size,propMeshes:view.propMeshes.size,instances:Object.values(view.batches).reduce((n,m)=>n+m.count,0),batsVisible:view.bats.filter(m=>m.group.visible).length,fistsVisible:view.fists.filter(m=>m.housing.visible||m.glove.visible).length,held:!!grab.part,selected:!!view.selected};
 });
}
async function sync(page){await page.evaluate(()=>{const {lab,view,grab}=window.__audit;lab.collapse();view.sync(lab,1,grab.points);});}
async function pickup(page){
 await reset(page,'grid');const baseline=await counts(page);
 await page.locator('#ffa').check();await page.locator('#active-balance').check();
 const initial=await page.evaluate(async()=>{
  const {lab,match,controllers,Controller}=window.__audit,m=match();
  const {mulQ}=await import('/src/ragdoll.ts'),{GRIP_ROTATION}=await import('/src/thunder-bat.ts');
  for(const [x,z,team] of [[0,0,'red'],[0,7,'blue']]){
   const id=lab.addDummyAt({x,y:0,z},0,42,team);if(id===null)throw Error('fixture spawn failed');
   m.addFighter(id);controllers[id]=new Controller(lab,id);
  }
  const w=m.spawnLoose('thunder',{x:0,y:.15,z:1});if(!w)throw Error('loose bat failed');
  const hand=lab.get('right hand',0).body;
  // Known reachable grip pose from weapon-pickup.test.mjs. Only initial
  // physical state is arranged here; never call tryPickup/attach manually.
  w.body.setTranslation(hand.translation(),true);w.body.setRotation(mulQ(hand.rotation(),GRIP_ROTATION),true);
  w.body.setLinvel({x:0,y:0,z:0},true);w.body.setAngvel({x:0,y:0,z:0},true);w.discharge(true);
  lab.world.propagateModifiedBodyPositionsToColliders();
  window.__pickupFixture={w,oldSlot:w.owner,handle:w.body.handle,charge:w.remaining};
  return {owner:w.owner,handle:w.body.handle,charge:w.remaining,position:w.body.translation(),pickups:m.pickups,hasJoint:!!w.joint,tick:lab.simulationTick};
 });
 assert.equal(initial.pickups,0);assert.equal(initial.hasJoint,false);assert.ok(initial.charge>0);
 const result=await page.evaluate(()=>{
  const {lab,match,step}=window.__audit,m=match(),f=window.__pickupFixture;
  let ticks=0;while(!f.w.joint&&ticks<12){step();ticks++;}
  return {ticks,simulationTick:lab.simulationTick,owner:f.w.owner,handle:f.w.body.handle,sameObject:lab.weapons.get(0)===f.w,oldSlotPresent:lab.weapons.has(f.oldSlot),joint:!!f.w.joint,charge:f.w.remaining,pickups:m.pickups};
 });
 report('LIFECYCLE_PICKUP',{initial,result});
 assert.equal(result.owner,0);assert.equal(result.handle,initial.handle);assert.equal(result.sameObject,true);assert.equal(result.oldSlotPresent,false);assert.equal(result.joint,true);assert.equal(result.pickups,1);
 assert.ok(result.charge>0&&result.charge<=initial.charge,'pickup must not reset cooldown');
 assert.equal(result.simulationTick-initial.tick,result.ticks);
 await sync(page);await page.waitForFunction(()=>window.__audit.view.bats[0].group.visible);
 await reset(page,'grid');assert.deepEqual(await counts(page),baseline,'pickup reset baseline');
}
async function trap(page){
 await reset(page,'timber');const baseline=await counts(page);
 await page.locator('#mode-grab').click();await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
 const initial=await page.evaluate(()=>{
  const {lab,view}=window.__audit,logs=lab.props.filter(p=>p.def.name==='Log');
  const center=logs.reduce((s,p)=>{const a=p.body.translation();return s.add(view.camera.position.clone().set(a.x,a.y,a.z));},view.camera.position.clone().set(0,0,0)).multiplyScalar(1/logs.length);
  view.controls.target.copy(center);view.camera.position.copy(center).add(view.camera.position.clone().set(3,3,7));view.controls.update();view.camera.updateMatrixWorld(true);view.sync(lab,1,null);
  window.__logFixture=logs.map(p=>({p,start:p.body.translation(),handle:p.body.handle}));
  return {count:logs.length,released:lab.destruction.logsReleased,bindings:lab.destruction.bindings.length,tick:lab.simulationTick};
 });
 assert.equal(initial.count,5);assert.equal(initial.bindings,5);assert.equal(initial.released,false);
 const hit=await page.evaluate(()=>{
  const {view}=window.__audit,r=view.renderer.domElement.getBoundingClientRect();
  for(const f of window.__logFixture){
   const p=f.p.body.translation(),v=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera),cx=Math.round(r.left+(v.x+1)*r.width/2),cy=Math.round(r.top+(1-v.y)*r.height/2);
   for(const dx of [0,-15,15,-30,30])for(const dy of [0,-12,12,-24,24]){
    const x=cx+dx,y=cy+dy;if(x<r.left+5||x>r.right-5||y<r.top+5||y>r.bottom-5)continue;
    if(view.pick(x,y)?.part===f.p)return {x,y};
   }
  }return null;
 });
 assert.ok(hit,'visible log must be pickable by production raycaster');
 // Trap pointer handler starts time. Pause synchronously on that call so
 // the binding count is measured before any uncontrolled physics tick.
 await page.evaluate(()=>{const {clock}=window.__audit,original=clock.setPaused;clock.setPaused=function(p){original.call(this,p);if(!p){this.setPaused=original;original.call(this,true);}};});
 await page.mouse.click(hit.x,hit.y);
 const released=await page.evaluate(()=>{const {lab,grab,clock}=window.__audit;return {released:lab.destruction.logsReleased,bindings:lab.destruction.bindings.length,tick:lab.simulationTick,paused:clock.paused,held:!!grab.part,handles:lab.props.filter(p=>p.def.name==='Log').map(p=>p.body.handle)};});
 report('LIFECYCLE_TRAP_RELEASE',{initial,released});
 assert.equal(released.released,true);assert.equal(released.bindings,0);assert.equal(released.tick,initial.tick);assert.equal(released.paused,true);assert.equal(released.held,false);assert.equal(released.handles.length,5);
 assert.equal((await counts(page)).joints,baseline.joints-5);
 const moved=await page.evaluate(()=>{const {lab,step}=window.__audit;for(let i=0;i<90;i++)step();return {tick:lab.simulationTick,logs:window.__logFixture.map(f=>{const q=f.p.body.translation();return {sameHandle:f.p.body.handle===f.handle,distance:Math.hypot(q.x-f.start.x,q.y-f.start.y,q.z-f.start.z),position:q};}),bindings:lab.destruction.bindings.length,released:lab.destruction.logsReleased};});
 report('LIFECYCLE_TRAP_MOVEMENT',moved);assert.equal(moved.tick-initial.tick,90);assert.equal(moved.bindings,0);assert.equal(moved.released,true);assert.ok(moved.logs.every(x=>x.sameHandle&&Number.isFinite(x.distance)));assert.ok(moved.logs.some(x=>x.distance>.1),'released logs must physically move');
 await reset(page,'timber');assert.deepEqual(await counts(page),baseline,'trap reset restores five joints and baseline');
 assert.equal(await page.evaluate(()=>window.__audit.lab.destruction.logsReleased),false);
}
async function corpses(page){
 await reset(page,'grid');const baseline=await counts(page);
 await page.locator('#ffa').uncheck();await page.locator('#physical-damage').uncheck();await page.locator('#remove-corpses').check();
 const initial=await page.evaluate(()=>{
  const {lab,match,controllers,Controller}=window.__audit,m=match(),weapons=[];
  for(let i=0;i<9;i++){
   const id=lab.addDummyAt({x:(i%4)*3-4.5,y:0,z:Math.floor(i/4)*3-6},0,42+i,'red');if(id!==i)throw Error('fixture slot');
   m.addFighter(id);controllers[id]=new Controller(lab,id);
  }
  for(let i=0;i<8;i++){const w=i%2?m.equipFist(i):m.equipThunder(i);weapons.push({w,handle:w.body.handle,id:i});}
  // Explicit pre-aged corpse setup, same as the unit fixture: no fabricated
  // retirement result. Production step handles the actual sink and removal.
  for(let i=0;i<8;i++){m.fighters[i].hp=0;m.defeat(i,controllers);m.fighters[i].deadAge=9;}
  window.__corpseFixture=weapons;return {units:lab.dummyCount,limp:lab.limpUnits.size,parts:lab.parts.length,live:m.living};
 });
 assert.equal(initial.units,9);assert.equal(initial.limp,8);assert.equal(initial.live,1);
 await sync(page);const populated=await counts(page);
 let observed=false,removed=[],maxSinking=0;
 for(let block=0;block<10;block++){
  const result=await page.evaluate(()=>{
   const {lab,step}=window.__audit;let observed=false,maxSinking=0;
   for(let i=0;i<60;i++){step();maxSinking=Math.max(maxSinking,lab.sinkingUnits.size);for(const id of lab.sinkingUnits){if(!lab.get('head',id).collider.isEnabled())observed=true;else throw Error('sinking corpse collider enabled');}}
   return {observed,maxSinking,removed:Array.from({length:8},(_,i)=>i).filter(i=>!lab.units[i]?.size)};
  });
  observed||=result.observed;maxSinking=Math.max(maxSinking,result.maxSinking);removed=result.removed;
  if(removed.length===2)break;
 }
 await sync(page);const clean=await counts(page);
 const result=await page.evaluate(()=>{const {lab,match,view}=window.__audit,m=match();return {limp:lab.limpUnits.size,sinking:lab.sinkingUnits.size,living:m.living,survivor:m.alive(8),loot:window.__corpseFixture.map(({w,handle,id})=>({id,owner:w.owner,sameHandle:w.body.handle===handle,registered:(lab.weapons.get(w.owner)??lab.fists.get(w.owner))===w,joint:!!w.joint,visible:w.owner<view.bats.length&&(lab.weapons.get(w.owner)===w?view.bats[w.owner].group.visible:view.fists[w.owner].housing.visible)}))};});
 report('LIFECYCLE_CORPSES',{initial,populated,removed,observed,maxSinking,clean,result});
 assert.equal(removed.length,2);assert.equal(observed,true);assert.ok(maxSinking<=2);assert.equal(result.limp,6);assert.equal(result.sinking,0);assert.equal(result.living,1);assert.equal(result.survivor,true);
 assert.equal(clean.parts,populated.parts-30);assert.equal(clean.bodies,populated.bodies-30);assert.equal(clean.colliders,populated.colliders-30);assert.equal(clean.joints,populated.joints-28);assert.equal(clean.instances,clean.parts);
 assert.equal(clean.bat+clean.fist,8);assert.ok(result.loot.every(x=>x.sameHandle&&x.registered&&!x.joint&&x.visible));for(const id of removed)assert.ok(result.loot.find(x=>x.id===id).owner>=32,'retired corpse loot must be in loose slot');
 await reset(page,'grid');assert.deepEqual(await counts(page),baseline,'corpse and loot reset baseline');
}
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}}),diagnostics=await init(page);
 try{await pickup(page);await trap(page);await corpses(page);assert.notEqual(await page.locator('#status').textContent(),'Error');}
 finally{report('LIFECYCLE_DIAGNOSTICS',diagnostics);assert.deepEqual(diagnostics.errors,[]);assert.deepEqual(diagnostics.consoleErrors,[]);}
 report('COMBAT_LIFECYCLE_AUDIT_OK',{seed:42,pickup:'controlled initial grip/production step',trap:'real rendered mouse click',corpse:'pre-aged fixture/production step'});
}finally{await browser.close();}
