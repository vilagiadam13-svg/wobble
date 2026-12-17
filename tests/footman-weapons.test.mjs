import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,sub,mulQ} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {FOOTMAN_SWORD_BIND,FOOTMAN_SHIELD_BIND} from '../src/footman-weapons.ts';
await RAPIER.init();
const norm=p=>Math.hypot(p.x,p.y,p.z);
const angle=(a,b)=>2*Math.acos(Math.min(1,Math.abs(a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w)));
const counts=l=>{let bodies=0,colliders=0,joints=0;l.world.forEachRigidBody(()=>bodies++);l.world.forEachCollider(()=>colliders++);l.world.impulseJoints.forEach(()=>joints++);return {bodies,colliders,joints};};
test('Footman equipment has two real dynamic bodies, exact approved palm binds and lifecycle',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');const empty=counts(l);
  const i=l.addDummyAt(v(0,0,0),0,42),m=new BoxingMatch(l,true),bare=counts(l),w=m.equipFootmanWeapons(i);
  assert.ok(w);assert.equal(m.equipFootmanWeapons(i),null);assert.equal(m.equipThunder(i),null);assert.equal(m.equipFist(i),null);
  assert.deepEqual(counts(l),{bodies:bare.bodies+2,colliders:bare.colliders+5,joints:bare.joints+2});
  for(const [item,bind] of [[w.sword,FOOTMAN_SWORD_BIND],[w.shield,FOOTMAN_SHIELD_BIND]]){
   assert.ok(item.body.isDynamic()&&item.joint);assert.ok(norm(sub(item.body.translation(),item.hand.body.translation()))<.0001);
   assert.ok(angle(item.body.rotation(),mulQ(item.hand.body.rotation(),bind))<.001);
  }
  const c=new ActiveRagdollController(l,i);let peakGrip=0,peakGap=0,ownContacts=0;
  for(let k=0;k<240;k++){
   c.step({brawlPose:'ready'});m.beforeStep([c]);m.capturePhysics();l.step();m.afterStep([c]);
   for(const item of [w.sword,w.shield]){
    peakGrip=Math.max(peakGrip,norm(sub(item.body.translation(),item.hand.body.translation())));
    for(const col of item.colliders)l.world.contactPairsWith(col,other=>{if([...l.units[i].values()].some(p=>p.collider.handle===other.handle))l.world.contactPair(col,other,man=>{for(let j=0;j<man.numContacts();j++)if(man.contactImpulse(j)>.001)ownContacts++;});});
   }
   peakGap=Math.max(peakGap,l.currentGap);
  }
  console.log('FOOTMAN_GRIP',JSON.stringify({peakGrip,peakGap,ownContacts,repairs:l.integrityRepairs}));
  assert.ok(peakGrip<.12);assert.equal(ownContacts,0);assert.equal(l.integrityRepairs,0);
  const before=[w.sword.body.linvel(),w.shield.body.linvel()];l.makeLimp(i);
  assert.equal(w.sword.joint,null);assert.equal(w.shield.joint,null);assert.deepEqual([w.sword.body.linvel(),w.shield.body.linvel()],before);
  assert.equal(counts(l).bodies,bare.bodies+2);
  l.removeDummy(i);assert.deepEqual(counts(l),empty);assert.equal(l.footmanWeapons.size,0);
  const j=l.addDummyAt(v(0,0,0));m.addFighter(j);assert.ok(m.equipFootmanWeapons(j));l.reset('standing',42,true,'grid');assert.equal(l.footmanWeapons.size,0);assert.deepEqual(counts(l),empty);
 }finally{l.dispose();}
});
test('a moving real sword blade damages on solver contact; no remote hit',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');l.setGravity(0);const a=l.addDummyAt(v(-6,0,0),0,42,'red'),b=l.addDummyAt(v(0,0,0),0,42,'blue'),m=new BoxingMatch(l,true),w=m.equipFootmanWeapons(a);assert.ok(w);
  w.drop();const blade=w.sword.body,torso=l.get('torso',b).body.translation();
  blade.setTranslation(v(torso.x-2,torso.y,torso.z),true);blade.setRotation({x:0,y:0,z:-Math.SQRT1_2,w:Math.SQRT1_2},true);
  blade.setLinvel(v(0,0,0),true);blade.setAngvel(v(0,0,0),true);l.world.propagateModifiedBodyPositionsToColliders();
  for(let i=0;i<5;i++){m.manualStep();m.capturePhysics();l.step();m.afterStep();}
  assert.deepEqual(m.health,[100,100]);
  blade.setLinvel(v(12,0,0),true);
  let contacts=0,peak=0;const actual=[],read=m.physical.read.bind(m.physical);
  m.physical.read=lab=>{const hits=read(lab);for(const h of hits)if(h.key.includes('footman:'+a+':sword'))actual.push({unit:h.part.unit,damage:h.damage,speed:h.speed,impulse:h.impulse});return hits;};
  for(let i=0;i<35;i++){
   m.manualStep();m.capturePhysics();l.step();
   for(const p of l.units[b].values())l.world.contactPair(w.sword.collider,p.collider,man=>{for(let k=0;k<man.numContacts();k++){const j=man.contactImpulse(k);if(j>0){contacts++;peak=Math.max(peak,j);}}});
   m.afterStep();if(m.health[b]<100)break;
  }
  console.log('FOOTMAN_BLADE',JSON.stringify({contacts,peak,actual,health:m.health}));
  assert.ok(contacts>0&&peak>0);assert.ok(actual.some(h=>h.unit===b&&h.damage>0));assert.ok(m.health[b]<100);
 }finally{l.dispose();}
});
test('shield is solid at its actual approved convex face, without a remote blocking field',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');l.setGravity(0);const a=l.addDummyAt(v(-6,0,0)),m=new BoxingMatch(l,true),w=m.equipFootmanWeapons(a);assert.ok(w);w.drop();
  w.shield.body.setTranslation(v(0,3,0),true);w.shield.body.setRotation({x:0,y:0,z:0,w:1},true);w.shield.body.setLinvel(v(0,0,0),true);w.shield.body.setAngvel(v(0,0,0),true);
  const striker=l.spawnProp('block',v(0,3,2));assert.ok(striker);striker.body.setLinvel(v(0,0,-8),true);l.world.propagateModifiedBodyPositionsToColliders();
  let peak=0;for(let i=0;i<35;i++){l.step();l.world.contactPair(w.shield.collider,striker.collider,man=>{for(let k=0;k<man.numContacts();k++)peak=Math.max(peak,man.contactImpulse(k));});if(peak>0)break;}
  console.log('FOOTMAN_SHIELD',JSON.stringify({peak,velocity:w.shield.body.linvel()}));assert.ok(peak>0&&w.shield.body.linvel().z<0);
 }finally{l.dispose();}
});
test('actual Footman AI approaches and physically sweeps sword against another rig',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');const a=l.addDummyAt(v(0,0,-2.5),0,42,'red'),b=l.addDummyAt(v(0,0,2.5),Math.PI,167,'blue'),m=new BoxingMatch(l,true),w=m.equipFootmanWeapons(a);assert.ok(w);
  const cs=[new ActiveRagdollController(l,a),new ActiveRagdollController(l,b)];let strikes=0,contact=0,peak=0,closest=5,repairs=0;
  for(let i=0;i<1200;i++){
   m.preparePickups();m.prepareRoam(true);
   for(const c of cs)c.step({enabled:m.alive(c.unit),strength:m.power(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit)});
   m.beforeStep(cs);if(m.fighters[a].action==='strike')strikes++;m.capturePhysics();l.step();
   for(const p of l.units[b].values())l.world.contactPair(w.sword.collider,p.collider,man=>{for(let k=0;k<man.numContacts();k++){const j=man.contactImpulse(k);if(j>0){contact++;peak=Math.max(peak,j);}}});
   m.afterStep(cs);l.resolveDestruction();
   closest=Math.min(closest,norm(sub(l.get('pelvis',a).body.translation(),l.get('pelvis',b).body.translation())));repairs=l.integrityRepairs;
   if(contact>0&&strikes>0&&m.hits>0||m.finished)break;
  }
  console.log('FOOTMAN_AI',JSON.stringify({strikes,contact,peak,closest,repairs,health:m.health,hits:m.hits}));assert.ok(strikes>0&&contact>0&&peak>0);assert.equal(repairs,0);
 }finally{l.dispose();}
});

test('high-slot held equipment uses speculative CCD and restores hard CCD on physical drop',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');
  for(let k=0;k<12;k++)assert.equal(l.addDummyAt(v(-9+3*(k%6),0,-9+3*Math.floor(k/6))),k);
  const a=l.addDummyAt(v(0,0,0),0,42,'red'),b=l.addDummyAt(v(0,0,3),Math.PI,167,'blue');
  for(let k=0;k<12;k++)l.removeDummy(k);
  assert.equal(a,12);assert.equal(b,13);
  const m=new BoxingMatch(l,true),w=m.equipFootmanWeapons(a);assert.ok(w);
  for(const item of [w.sword,w.shield]){
   assert.equal(item.body.isCcdEnabled(),false);assert.ok(Math.abs(item.body.softCcdPrediction()-.18)<1e-6);
  }
  const velocities=[w.sword.body.linvel(),w.shield.body.linvel()];w.drop();
  for(const item of [w.sword,w.shield]){
   assert.equal(item.joint,null);assert.equal(item.body.isCcdEnabled(),true);assert.equal(item.body.softCcdPrediction(),0);
  }
  assert.deepEqual([w.sword.body.linvel(),w.shield.body.linvel()],velocities);
  // A dropped blade from high slot must still strike a different high-slot rig.
  const body=w.sword.body,p=l.get('torso',b).body.translation();
  body.setTranslation(v(p.x-2,p.y,p.z),true);body.setRotation({x:0,y:0,z:-Math.SQRT1_2,w:Math.SQRT1_2},true);
  body.setLinvel(v(12,0,0),true);body.setAngvel(v(0,0,0),true);l.world.propagateModifiedBodyPositionsToColliders();
  let hit=0;for(let i=0;i<35;i++){
   m.manualStep();m.capturePhysics();l.step();
   for(const part of l.units[b].values())l.world.contactPair(w.sword.collider,part.collider,man=>{for(let k=0;k<man.numContacts();k++)hit+=Math.max(0,man.contactImpulse(k));});
   m.afterStep();if(hit>0)break;
  }
  assert.ok(hit>0,'dropped high-slot blade retains actual enemy collision');
 }finally{l.dispose();}
});
