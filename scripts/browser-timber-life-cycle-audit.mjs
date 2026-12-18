import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:40423');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  page.on('pageerror',e=>errors.push(String(e)));
  const action=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'42','render-quality':'50',ffa:true,'remove-corpses':true,shadows:false})));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,metrics,controllers,grab,audio,match:()=>match,goal:()=>goal}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>{
   const {clock,lab}=window.__audit;clock.advance=()=>0;
   window.__emptyWorld={bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len(),joints:lab.world.impulseJoints.len()};
  });
  await page.locator('#ffa').check();
  await page.locator('#remove-corpses').check();
  await action('performance-trial');
  assert.match(await page.locator('#crowd-trial-note').textContent(),/Loaded 20 Wobblers/);
  const proof=await page.evaluate(maxTicks=>{
   const {lab,clock,match,step}=window.__audit,m=match();
   if(lab.simulationTick!==0||lab.dummyCount!==20)throw Error('fresh honest lineup required');
   const gear=[...lab.weapons.values(),...lab.fists.values()].map(item=>({item,body:item.body,startingOwner:item.owner,loose:null,returned:null,ownerRetired:null}));
   let peakDead=0,peakSinking=0,invalidSink=0,lastPickups=0,initialBodies=lab.world.bodies.len(),lastLiving=m.living,battleEnd=null;
   const downs=[],sinks=[],gone=[],pickups=[],seenDead=new Set(),seenSink=new Map(),history=[];
   for(let i=1;i<=maxTicks;i++){
    clock.singleStep(step);
    if(i===1&&lab.simulationTick===0)throw Error('fixed tick did not advance');
    peakDead=Math.max(peakDead,lab.limpUnits.size);
    peakSinking=Math.max(peakSinking,lab.sinkingUnits.size);
    for(const id of lab.limpUnits)if(!seenDead.has(id)){
     seenDead.add(id);const p=lab.get('pelvis',id).body.translation();
     downs.push({id,i,health:m.health[id],impacts:m.hits,cause:m.lastZone,y:p.y});
    }
    for(const id of lab.sinkingUnits){
     const p=lab.get('head',id);if(!seenSink.has(id)){
      const row={id,i,from:p.body.translation().y,last:p.body.translation().y};sinks.push(row);seenSink.set(id,row);
     }else seenSink.get(id).last=p.body.translation().y;
     if(p.collider.isEnabled()||m.alive(id))invalidSink++;
    }
    for(const [id,row] of seenSink)if(!lab.units[id]?.size&&!row.removed){row.removed=i;gone.push({id,i,sunk:row.from-row.last});}
    for(const g of gear){
     const {item,body,startingOwner}=g;
     if(!body.isValid())continue;
     if(!item.joint&&g.loose===null)g.loose={i,id:item.owner,y:body.translation().y};
     if(g.loose&&item.joint&&g.returned===null)g.returned={i,id:item.owner,valid:item.joint.isValid(),isAlive:m.alive(item.owner)};
     if(!lab.units[startingOwner]?.size&&!g.ownerRetired)g.ownerRetired={i,sameBody:item.body===body,preserved:lab.weapons.get(item.owner)===item||lab.fists.get(item.owner)===item};
    }
    if(m.pickups!==lastPickups){pickups.push({i,count:m.pickups});lastPickups=m.pickups;}
    if(i%600===0||lastLiving!==m.living){history.push([i,m.living,m.hits,lab.limpUnits.size,lab.sinkingUnits.size]);lastLiving=m.living;}
    if(m.finished&&battleEnd===null)battleEnd={i,team:m.winningTeam,living:m.living};
   }
   const testBat=gear.find(g=>g.startingOwner===5&&g.loose&&g.ownerRetired&&g.body.isValid());
   if(testBat)window.__lifeCycleBat={bat:testBat.item,body:testBat.body,owner:testBat.item.owner,retired:testBat.ownerRetired.i,
    rehomes:gear.filter(g=>g.ownerRetired?.preserved).length};
   return {tick:lab.simulationTick,living:m.living,battleEnd,hits:m.hits,eliminations:m.eliminations,peakDead,peakSinking,invalidSink,downs,sinks,gone,pickups,
    gear:gear.map(({item,body,...data})=>({...data,bodyStillValid:body.isValid()})),history,repairs:lab.integrityRepairs,initialBodies,remainingBodies:lab.world.bodies.len()};
  },Number(process.env.AUDIT_TICKS??2600));
  console.log('TIMBER_LIFE_CYCLE',JSON.stringify({touch,...proof}));
  assert.deepEqual(proof.battleEnd,{i:2411,team:'red',living:3});
  await page.evaluate(()=>window.__audit.metrics());
  assert.equal(await page.locator('#fight-status').textContent(),'RED wins · 3 survivors');
  assert.ok(proof.hits>0&&proof.eliminations>=12&&proof.downs.length>=12&&proof.invalidSink===0&&proof.repairs===0,JSON.stringify(proof));
  assert.ok(proof.sinks.length>=5&&proof.gone.length>=5&&proof.gone.every(g=>g.sunk>.50)&&proof.peakSinking<=2,JSON.stringify(proof.gone));
  assert.ok(proof.gear.filter(g=>g.loose&&g.ownerRetired?.preserved&&g.ownerRetired?.sameBody&&g.bodyStillValid).length>=2);
  assert.ok(await page.evaluate(()=>window.__lifeCycleBat?.bat.owner>=32),'actual defeated owner must leave recoverable loot');
  await page.locator('#ffa').uncheck();
  await action('audio-toggle');
  await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.fixed.ready('contact-details'));
  await page.evaluate(()=>{
   const {audio}=window.__audit,play=audio.play.bind(audio),option=audio.option.bind(audio);let take=null;
   window.__regripAudio=[];
   audio.option=(...args)=>{const entry=option(...args);if(entry)take=entry.take;return entry;};
   audio.play=(cue,...args)=>{take=null;const did=play(cue,...args);
    if(did&&(cue==='release'||cue==='pickup'))window.__regripAudio.push({cue,id:take?.id,bank:take?.bank});
    return did;
   };
  });
  await action('add-dummy');
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const spawn=await page.evaluate(async()=>{
   const {lab,view}=window.__audit,{evaluatePlacement}=await import('/src/sandbox-catalog.ts');
   const occupied=lab.units.flatMap((u,id)=>u.size?[{id,p:u.get('pelvis').body.translation()}]:[]);
   for(const [x,z] of [[0,5],[0,7],[-2,5],[3,7],[-4,6],[1,-8],[0,-3]]){
    const y=lab.groundHeight(x,z);
    if(occupied.some(o=>Math.hypot(o.p.x-x,o.p.z-z)<2.7)||!evaluatePlacement(lab,'plain',{x,y,z},0).point)continue;
    view.camera.position.set(x+.18,y+8.9,z+.74);view.controls.target.set(x,y,z);view.controls.update();view.camera.updateMatrixWorld(true);
    const r=view.renderer.domElement.getBoundingClientRect(),p=view.camera.position.clone().set(x,y,z).project(view.camera);
    return {cursor:{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2},ids:occupied.map(p=>p.id)};
   }
   throw Error('no legal open location for a new receiver');
  });
  if(touch)await page.touchscreen.tap(spawn.cursor.x,spawn.cursor.y);
  else{await page.mouse.click(spawn.cursor.x,spawn.cursor.y);await page.keyboard.press('KeyF');}
  const receiver=await page.evaluate(ids=>window.__audit.lab.units.findIndex((u,i)=>u.size&&!ids.includes(i)),spawn.ids);
  assert.ok(receiver>=0&&proof.gone.some(g=>g.id===receiver),'reuse an actually retired slot via the normal catalog');
  await action('mode-grab');
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(async receiver=>{
   const a=window.__audit,{lab,view,step}=a,w=window.__lifeCycleBat.bat;
   const {mulQ}=await import('/src/ragdoll.ts'),{GRIP_ROTATION}=await import('/src/thunder-bat.ts');
   for(let i=0;i<60;i++)step();
   const h=lab.get('right hand',receiver).body,at=h.translation(),q=mulQ(h.rotation(),GRIP_ROTATION);
   const p={x:at.x+.155,y:at.y,z:at.z+.025};
   // Fixture-stage this same surviving bat near the hand. The following
   // mouse/touch handoff, grip, interpolation and reset are real controls.
   w.body.setTranslation(p,true);w.body.setRotation(q,true);w.body.setLinvel(h.linvel(),true);w.body.setAngvel(h.angvel(),true);
   w.previous=w.current={p:w.body.translation(),q:w.body.rotation()};
   lab.collapse();view.sync(lab,1,null);view.scene.updateMatrixWorld(true);
   const r=view.renderer.domElement.getBoundingClientRect();
   for(const [x,z] of [[0,4],[-3,4],[4,2],[5,0],[4,-2]]){
    view.camera.position.set(p.x+x,p.y+.56,p.z+z);view.controls.target.set(p.x,p.y,p.z);view.controls.update();view.camera.updateMatrixWorld(true);
    const c=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera),center={x:r.left+(c.x+1)*r.width/2,y:r.top+(1-c.y)*r.height/2};
    for(const dx of [0,4,-4,8,-8,14,-14,22,-22])for(const dy of [0,4,-4,8,-8,14,-14]){
     const px=center.x+dx,py=center.y+dy;if(view.pick(px,py)?.part.body===w.body){a.audio.listener(view.camera.position,view.controls.target);return {x:px,y:py};}
    }
   }
   return null;
  },receiver);
  assert.ok(pick,'a rendered pick of the preserved original bat');
  const cdp=touch?await page.context().newCDPSession(page):null;
  const event=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{...p,id:1}]:[]});
  const down=async()=>{if(touch)await event('touchStart',pick);else{await page.mouse.move(pick.x,pick.y);await page.mouse.down();}};
  const up=()=>touch?event('touchEnd'):page.mouse.up();
  const state=()=>page.evaluate(receiver=>{
   const {lab,grab,match}=window.__audit,{bat,body,owner}=window.__lifeCycleBat,m=match();
   const p=body.translation(),h=lab.get('right hand',receiver).body.translation();
   return {receiver,held:grab.part?.body===body,same:bat.body===body,owner:bat.owner,taking:m.batGrasps.get(receiver)?.manual===true,
    valid:!!bat.joint?.isValid(),slotCleared:!lab.weapons.has(owner),count:m.pickups,gap:Math.hypot(p.x-h.x,p.y-h.y,p.z-h.z),repairs:lab.integrityRepairs};
  },receiver);
  const old=await state();
  await down();assert.equal((await state()).held,true);
  if(touch)await event('touchCancel');else{await page.keyboard.press('Escape');await page.mouse.up();}
  assert.deepEqual([(await state()).held,(await state()).valid],[false,false]);
  await down();
  if(touch)await event('touchMove',{x:pick.x-3,y:pick.y});else await page.mouse.move(pick.x-3,pick.y);
  await page.evaluate(()=>{for(let n=0;n<3;n++)window.__audit.step();});
  const held=await state();assert.ok(held.held&&held.gap<.22,JSON.stringify(held));
  await up();
  const released=await state();
  assert.ok(!released.held&&(released.taking||released.valid),JSON.stringify({held,released}));
  await page.evaluate(()=>{const a=window.__audit;for(let n=0;n<83&&!window.__lifeCycleBat.bat.joint;n++)a.step();});
  const grip=await state();
  const cue=await page.evaluate(()=>{const a=window.__audit;for(let i=0;i<4;i++)a.step();return window.__regripAudio;});
  console.log('TIMBER_LIFE_CYCLE_REGRIP',JSON.stringify({touch,old,held,released,grip,cue}));
  assert.deepEqual([grip.same,grip.owner,grip.valid,grip.slotCleared,grip.taking,grip.count-old.count,grip.repairs],[true,receiver,true,true,false,1,0]);
  assert.equal(held.gap,released.gap,'a player release did not snap the bat onto the hand');
  assert.equal(cue.filter(c=>c.cue==='pickup'&&c.bank==='contact-details'&&c.id?.startsWith('pickup-')).length,1);
  assert.equal(cue.filter(c=>c.cue==='release').length,0);
  await page.locator('#ffa').check();
  await action('reset');
  const reset=await page.evaluate(()=>{
   const {lab,match,goal,clock,grab}=window.__audit,m=match();
   return {actors:lab.dummyCount,dead:lab.limpUnits.size,sinking:lab.sinkingUnits.size,bats:lab.weapons.size,spring:lab.fists.size,knights:lab.footmanWeapons.size,
    bows:m.bows.units.size,looseBows:m.bows.drops.loose.length,powder:m.powder.toys.length,claims:m.pickupClaims.size,grips:m.batGrasps.size,hits:m.hits,ko:m.eliminations,
    released:lab.destruction.logsReleased,arena:lab.arena,tick:lab.simulationTick,goal:goal(),paused:clock.paused,
    world:{bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len(),joints:lab.world.impulseJoints.len()},holding:!!grab.part};
  });
  console.log('TIMBER_LIFE_CYCLE_RESET',JSON.stringify({touch,...reset}));
  const emptyWorld=await page.evaluate(()=>window.__emptyWorld);
  assert.deepEqual(reset,{actors:0,dead:0,sinking:0,bats:0,spring:0,knights:0,bows:0,looseBows:0,powder:0,claims:0,grips:0,hits:0,ko:0,released:false,arena:'timber',tick:0,goal:null,paused:true,world:emptyWorld,holding:false});
  await action('performance-trial');
  const replay=await page.evaluate(()=>{const {lab,clock,step,match}=window.__audit;
   for(let i=0;i<120;i++)clock.singleStep(step);
   const m=match();return {tick:lab.simulationTick,teams:m.teamCounts,dead:lab.limpUnits.size,grips:m.batGrasps.size,repairs:lab.integrityRepairs};});
  assert.equal(replay.tick,120);
  assert.deepEqual(replay.teams,{red:10,blue:10,neutral:0});assert.equal(replay.dead,0);assert.equal(replay.repairs,0);
  await action('reset');
  const second=await page.evaluate(()=>{const {lab,match,grab}=window.__audit;return {
   bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len(),joints:lab.world.impulseJoints.len(),
   actors:lab.dummyCount,previousKO:match().eliminations,holding:!!grab.part};});
  assert.deepEqual(second,{...emptyWorld,actors:0,previousKO:0,holding:false});
  console.log('TIMBER_LIFE_CYCLE_REPLAY',JSON.stringify({touch,replay,second}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
