import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,sub} from '../src/ragdoll.ts';
import {BowmanCombat,bowDirection,bowReleaseProgress,bowLaunchWobble} from '../src/bowman.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {recordings} from '../src/recorded-audio.ts';
await RAPIER.init();
function labFixture(){
 const lab=new RagdollLab();lab.reset('standing',42,true,'grid');lab.setGravity(0);return lab;
}
const sqDist=(a,b)=>{const d=sub(a,b);return d.x*d.x+d.y*d.y+d.z*d.z;};
const init=lab=>{lab.world.propagateModifiedBodyPositionsToColliders();lab.step();};
function shoot(bow,position,target){
 const id=bow.launch(0,position,bowDirection(sub(target,position)));let hits=[],sound=[];
 for(let i=0;i<32;i++){
  bow.advance((...args)=>hits.push(args));
  sound.push(...bow.takeEvents());
 }
 return {a:bow.arrows.find(a=>a.id===id),hits,sound};
}
test('first actual collider catches the arrow; a lodged arrow follows a moving prop and is removed with it',()=>{
 const lab=labFixture(),bow=new BowmanCombat(lab);
 const box=lab.spawnProp('crate',v(1,1.3,1),0);init(lab);
 const {a,hits,sound}=shoot(bow,v(1,1.3,-4),v(1,1.3,1));
 assert.equal(a.stuck,true);assert.equal(hits.length,0);assert.equal(sound.at(-1).cue,'wood');assert.ok(sqDist(a.point,box.body.translation())<.35);
 assert.deepEqual(sound.at(-1).normal,v(0,0,-1));
 const p=a.point;box.body.setTranslation(add(box.body.translation(),v(.8,0,0)),true);init(lab);bow.advance(()=>{});
 assert.ok(sqDist(add(p,v(.8,0,0)),a.point)<.00003);
 lab.world.removeRigidBody(box.body);bow.advance(()=>{});assert.equal(bow.arrows.length,0);
});
test('direct arrow embeds in unarmored target, awards one hit, and physical-damage toggle suppresses HP only',()=>{
 for(const damage of [true,false]){
  const lab=labFixture();lab.addDummyAt(v(0,0,4),0,241,'blue');lab.addDummyAt(v(0,0,0),0,151,'red');init(lab);
  const match=new BoxingMatch(lab,true),body=lab.get('torso',1).body,p=body.translation(),pelvis=lab.get('pelvis',1).body,pre=body.linvel(),prePelvis=pelvis.linvel();
  match.bows.equip(0);match.bows.launch(0,add(p,v(0,0,-4)),v(0,0,1));
  for(let i=0;i<60;i++){match.capturePhysics(damage);match.afterStep();}
  assert.equal(match.arrowHits,damage?1:0);assert.equal(match.health[1]===100,!damage);
  if(damage){assert.ok(body.linvel().z-pre.z>.09);assert.ok(pelvis.linvel().z-prePelvis.z>.01);}
  else{assert.deepEqual(body.linvel(),pre);assert.deepEqual(pelvis.linvel(),prePelvis);}
  assert.equal(match.bows.arrows[0].stuck,true);assert.equal(match.bows.arrows[0].anchor.handle,lab.get('torso',1).collider.handle);
 }
});
test('production Footman armor and shield catch first hit without passing through to health',()=>{
 const lab=labFixture();const i=lab.addDummyAt(v(0,0,0),0,241,'blue');
 const match=new BoxingMatch(lab,true),kit=match.equipFootmanWeapons(i),armor=footmanArmor(lab);assert.ok(armor.equip(i));init(lab);
 const body=lab.get('torso',i).body.translation(),point=add(body,v(0,0,-.17)),back=shoot(match.bows,add(point,v(0,0,-3)),point);
 assert.equal(back.a.stuck,true);assert.equal(back.hits.length,0);assert.equal(back.sound.at(-1).cue,'metal');
 assert.ok(armor.attached(i).some(p=>p.colliders.some(c=>c.handle===back.a.anchor.handle)));
 const c=kit.shield.collider,centre=c.translation(),side=v(centre.x,centre.y,centre.z+3);
 const shield=shoot(match.bows,side,centre);assert.equal(shield.hits.length,0);assert.equal(shield.sound.at(-1).cue,'metal');
 assert.ok(kit.shield.colliders.some(q=>q.handle===shield.a.anchor.handle));
});
test('fixed scenery can take arrows; pool and lifetime stay bounded even for missed arrows',()=>{
 const lab=labFixture(),bow=new BowmanCombat(lab);
 const scenery=lab.world.createCollider(RAPIER.ColliderDesc.cuboid(3,3,.035).setTranslation(0,3,3));init(lab);
 const {a,hits,sound}=shoot(bow,v(0,2,0),v(0,2,4));
 assert.equal(a.anchor.handle,scenery.handle);assert.equal(hits.length,0);assert.equal(sound.at(-1).cue,'stone');
 for(let i=0;i<400;i++)bow.launch(0,v(0,14,0),v(0,1,0));
 assert.ok(bow.arrows.length<=96);
 for(let i=0;i<800;i++){bow.advance(()=>{});bow.takeEvents();}
 assert.equal(bow.arrows.length,0);assert.equal(bow.takeEvents().length,0);
});
test('7 Bowman cues retain 24 CC0 takes including the new recorded metal hit',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../audio/BOWMAN-SOURCES.json',import.meta.url)));
 const takes=Object.entries(recordings).filter(([k])=>k.startsWith('arrow-')).flatMap(([,takes])=>takes).filter(t=>t.bank==='bowman'||t.id==='arrow-metal-03');
 assert.equal(takes.length,24);
 assert.equal(takes.find(t=>t.id==='arrow-metal-03').bank,'shield-foley');
 const bank=takes.filter(t=>t.bank==='bowman').sort((a,b)=>a.start-b.start);
 assert.equal(bank.length,23);assert.equal(new Set(manifest.clips.map(c=>c.sha256)).size,24);
 let end=0;
 for(const take of bank){
  assert.ok(take.start-end>.08);end=take.start+take.duration;
  const clip=manifest.clips.find(c=>c.file===take.id+'.mp3');
  assert.equal(clip.spriteStartSeconds,take.start);assert.equal(clip.spriteDurationSeconds,take.duration);
  for(const layer of clip.layers)assert.match(JSON.stringify(layer),/publicdomain\/zero\/1.0/);
 }
 assert.ok(statSync(new URL('../audio/bowman.mp3',import.meta.url)).size<120000);
});

test('arrows ignore the exact shooter rig but not a replacement in the same slot',()=>{
 const lab=labFixture();
 try{
  const owner=lab.addDummyAt(v(0,0,0),0,241,'red');assert.equal(owner,0);init(lab);
  const match=new BoxingMatch(lab,true),p=lab.get('torso',owner).body.translation();
  assert.ok(match.bows.equip(owner));const old=match.bows.units.get(owner).ownColliders;
  match.bows.launch(owner,add(p,v(0,0,-3)),v(0,0,1));
  assert.equal(match.bows.arrows[0].ownColliders,old,'flight reuses the per-rig filter');
  assert.ok(lab.removeDummy(owner));
  assert.equal(lab.addDummyAt(v(0,0,0),0,241,'blue'),owner);init(lab);
  match.addFighter(owner);assert.ok(match.bows.equip(owner),'replacement starts with fresh state immediately');
  assert.notEqual(match.bows.units.get(owner).ownColliders,old);
  for(let i=0;i<60;i++){match.capturePhysics(true);match.afterStep();}
  assert.equal(match.arrowHits,1);
  assert.ok(match.health[owner]<100);
 } finally{lab.dispose();}
});

test('two actual arrows lodging in the same physics tick preserve both combat audio events',()=>{
 const lab=labFixture();
 try{
  const owner=lab.addDummyAt(v(0,0,-6),0,241,'red');
  const a=lab.addDummyAt(v(-3,0,1),0,252,'blue'),b=lab.addDummyAt(v(3,0,1),0,265,'blue');
  init(lab);const match=new BoxingMatch(lab,true);
  for(const slot of [a,b]){
   const p=lab.get('torso',slot).body.translation();
   match.bows.launch(owner,add(p,v(0,0,-.34)),v(0,0,1));
  }
  match.capturePhysics(true);match.afterStep();
  assert.equal(match.arrowHits,2);
  assert.deepEqual(new Set(match.frameImpacts.map(h=>h.victim)),new Set([a,b]));
  assert.equal(match.frameImpacts.filter(h=>h.sound==='arrow').length,2);
  assert.equal(match.lastImpact,match.frameImpacts.at(-1));
  match.capturePhysics(true);match.afterStep();
  assert.equal(match.frameImpacts.length,0,'no impacts replay on the next step');
 } finally{lab.dispose();}
});

test('the actual arrow segment splashes once in Timber water but never through the bridge or dry ground',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'timber');lab.step();
  const bow=new BowmanCombat(lab),cases=[
   {x:-4,z:15.7,water:true},{x:2.5,z:15,water:false},{x:-4,z:5,water:false},
  ];
  for(const fixture of cases){
   const id=bow.launch(-1,v(fixture.x,1.35,fixture.z),v(0,-1,0)),sounds=[];
   for(let i=0;i<36;i++){bow.advance(()=>{});sounds.push(...bow.takeEvents().filter(e=>e.id===id));}
   assert.equal(sounds.filter(e=>e.cue==='water').length,Number(fixture.water),JSON.stringify({fixture,sounds}));
   assert.ok(bow.arrows.find(a=>a.id===id)?.stuck);
   if(fixture.x===2.5)assert.ok(sounds.some(e=>e.cue==='wood'),'bridge boards actually intercept the arrow');
  }
  assert.ok(recordings['arrow-water'].length>=4&&recordings['arrow-water'].every(t=>t.bank==='arrow-water'));
 }finally{lab.dispose();}
});

test('arrows lodged in immovable arena geometry reuse the solved world pose until expiry or removal',()=>{
 const lab=labFixture(),bow=new BowmanCombat(lab);
 try{
  init(lab);
  const a=shoot(bow,v(0,3,0),v(0,0,0)).a;
  assert.ok(a?.stuck&&a.settledOnArena,'shot actually lodged in the production ground');
  assert.equal(a.anchor.handle,lab.ground.handle);
  const p=a.point,d=a.direction;
  const trans=a.anchor.translation.bind(a.anchor),rot=a.anchor.rotation.bind(a.anchor);
  let queries=0;
  a.anchor.translation=()=>{queries++;return trans();};
  a.anchor.rotation=()=>{queries++;return rot();};
  for(let i=0;i<60;i++)bow.advance(()=>{});
  assert.equal(queries,0);
  assert.equal(a.point,p);assert.equal(a.direction,d);
  lab.world.removeCollider(a.anchor,false);
  bow.advance(()=>{});assert.equal(bow.arrows.length,0);
 }finally{lab.dispose();}
});

test('the early solved arrow arc can veto an ally even when the ordinary straight line is clear',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');
  for(const [i,[x,y,z,team]] of [[0,0,-5,'red'],[0,0,5.9,'blue'],[-.35,.48,-2.45,'red']].entries()){
   assert.equal(l.addDummyAt(v(x,y,z),0,42+i*997,team),i);
   for(const p of l.units[i].values())p.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
  }
  init(l);const b=new BowmanCombat(l);assert.ok(b.equip(0));
  const bow=b.units.get(0),target=l.get('torso',1);
  bow.cooldown=0;bow.draw=.999;bow.target=1;
  const hand=l.get('right hand',0).body,anchor=add(l.get('left hand',0).body.translation(),v(.35,0,-.35));
  hand.setTranslation(anchor,true);hand.setNextKinematicTranslation(anchor);
  b.step(0,target,true,1);
  assert.equal(bow.shots,0);assert.equal(bow.draw,.999);assert.ok(bow.allyRecheck>0);assert.deepEqual(b.takeEvents(),[]);
  const origin=add(l.get('left hand',0).body.translation(),v(0,.055,0));
  const straight=sub(add(target.body.translation(),v(0,.045,0)),origin);
  assert.equal(b.ray(bow.ownColliders,origin,bowDirection(straight),Math.hypot(straight.x,straight.y,straight.z)-.18),null);
  for(const p of l.units[2].values()){
   const at=p.body.translation(),next=v(at.x+3,at.y,at.z);
   p.body.setTranslation(next,true);p.body.setNextKinematicTranslation(next);
  }
  init(l);
  const loaded=add(l.get('left hand',0).body.translation(),v(.35,0,-.35));
  hand.setTranslation(loaded,true);hand.setNextKinematicTranslation(loaded);
  for(let n=0;n<22&&!bow.shots;n++)b.step(0,target,true,1);
  assert.equal(bow.shots,1);
  const hits=[];for(let n=0;n<36;n++)b.advance((owner,part)=>hits.push([owner,part.unit]));
  assert.deepEqual(hits,[[0,1]]);
  assert.equal(b.takeEvents().filter(e=>e.cue==='release').length,1);
 }finally{l.dispose();}
});

test('ally trajectory probing is not run during reload or partial draw',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');l.addDummyAt(v(0,0,-3),0,42,'red');l.addDummyAt(v(0,0,3),0,561,'blue');l.step();
  const b=new BowmanCombat(l);assert.ok(b.equip(0));const bow=b.units.get(0),target=l.get('torso',1);
  const probe=b.allyInLaunchArc.bind(b);let probes=0;
  b.allyInLaunchArc=(...args)=>{probes++;return probe(...args);};
  bow.cooldown=1;
  for(let n=0;n<40;n++)b.step(0,target,true,1);
  assert.equal(probes,0);
  bow.cooldown=0;
  l.get('right hand',0).body.setTranslation(add(l.get('left hand',0).body.translation(),v(.35,0,-.35)),true);
  for(let n=0;n<20;n++)b.step(0,target,true,1);
  assert.equal(probes,0);assert.ok(bow.draw>0&&bow.draw<1);
  for(let n=0;n<24;n++)b.step(0,target,true,1);
  assert.equal(probes,1);assert.equal(bow.shots,1);
 }finally{l.dispose();}
});

test('only a real aimed release starts the short follow-through, never an aborted or manual projectile',()=>{
 const lab=labFixture();
 try{
  const owner=lab.addDummyAt(v(0,0,-3),0,241,'red'),enemy=lab.addDummyAt(v(0,0,3),Math.PI,167,'blue');
  init(lab);const bow=new BowmanCombat(lab);assert.ok(bow.equip(owner));
  const state=bow.units.get(owner),target=lab.get('torso',enemy);
  state.cooldown=0;
  bow.launch(owner,v(0,2,0),v(0,0,1));
  assert.equal(bowReleaseProgress(state,lab.simulationTick),null);
  for(let n=0;n<20;n++){bow.step(owner,target,true,1);lab.step();}
  assert.ok(state.draw>0);assert.equal(state.shots,0);
  bow.cancel();assert.equal(bowReleaseProgress(state,lab.simulationTick),null);
  // The hand is held next to the grip: a charged timer alone cannot fire.
  const right=lab.get('right hand',owner).body,left=lab.get('left hand',owner).body;
  for(let n=0;n<65;n++){
   right.setTranslation(add(left.translation(),v(.22,0,0)),true);
   bow.step(owner,target,true,1);
  }
  assert.equal(state.shots,0);
  assert.equal(state.draw,.999);
  assert.ok(!bow.takeEvents().some(e=>e.cue==='release'));
  // An actual physical change in hand position is now able to release.
  right.setTranslation(add(left.translation(),v(.30,0,-.35)),true);
  bow.step(owner,target,true,1);
  assert.equal(state.shots,1);
  const event=bow.takeEvents().find(e=>e.cue==='release');
  assert.ok(event&&state.release&&event.id===bow.arrows.at(-1).id);
  const {tick}=state.release;
  assert.equal(bowReleaseProgress(state,tick-1),null);
  assert.equal(bowReleaseProgress(state,tick),0);
  assert.ok(bowReleaseProgress(state,tick+5)>0);
  assert.equal(bowReleaseProgress(state,tick+11),null);
  bow.step(owner,target,false,1);assert.equal(bowReleaseProgress(state,tick+1),null);
 }finally{lab.dispose();}
});

test('steady and axial grip motion preserve aim while lateral wobble bends the real launch line only slightly',()=>{
 const line=v(0,0,1);
 for(const d of [v(0,0,0),v(.39,0,0),v(0,0,9)])assert.equal(bowLaunchWobble(line,d),line);
 assert.ok(bowLaunchWobble(line,v(1,0,0)).x>.025);
 const wild=bowLaunchWobble(line,v(-6,4,0));
 assert.ok(wild.x<0&&wild.y>0);
 assert.ok(Math.hypot(wild.x,wild.y)<.076);
});
