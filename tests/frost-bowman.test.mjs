import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import {RagdollLab,v,add,sub} from '../src/ragdoll.ts';
import {BowmanCombat,bowDirection,FROST_CHILL_TICKS,FROST_RECOVERY_TICKS,FROST_FREEZE_TICKS,FROST_THAW_TICKS,FROST_THAW_DAMAGE,FROST_PACE} from '../src/bowman.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {createBowman} from '../prototypes/equipment/bowman-geometry.mjs';
import {createFrostBowman} from '../prototypes/equipment/frost-bowman-geometry.mjs';
await RAPIER.init();
function fight({kit='frost',targetTeam='blue',blocked=false}={}){
 const lab=new RagdollLab();lab.reset('standing',42,true,'grid');lab.setGravity(0);
 lab.addDummyAt(v(0,0,-6),0,42,'red');
 lab.addDummyAt(v(0,0,0),Math.PI,167,targetTeam);
 const match=new BoxingMatch(lab,true);
 assert.ok(match.bows.equip(0,kit));
 if(blocked)lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.8,2,.12).setTranslation(0,1.3,-1));
 lab.step();
 const fire=()=>match.bows.launch(0,add(lab.get('torso',1).body.translation(),v(0,0,-2.8)),v(0,0,1));
 const step=(n,physical=true)=>{for(let i=0;i<n;i++){match.capturePhysics(physical);lab.step();match.afterStep();}};
 return {lab,match, fire,step};
}
test('real Frost arrows stack, freeze, deliver exactly one thaw hit and cannot lock a target permanently',()=>{
 const frost=fight(),classic=fight({kit:'classic'});
 try{
  frost.fire();classic.fire();frost.step(12);classic.step(12);
  assert.equal(frost.match.arrowHits,1);assert.equal(classic.match.arrowHits,1);
  assert.ok(frost.match.health[1]>classic.match.health[1]&&frost.match.health[1]<100);
  const bows=frost.match.bows;
  assert.equal(bows.walkPace(1),FROST_PACE);
  assert.equal(classic.match.bows.walkPace(1),1);
  assert.ok(bows.chillLeft(1)>0&&bows.chillLeft(1)<=FROST_CHILL_TICKS);
  frost.fire();frost.step(12);assert.equal(frost.match.arrowHits,2);assert.equal(bows.walkPace(1),.32);
  frost.fire();frost.step(12);assert.equal(frost.match.arrowHits,3);
  assert.ok(bows.frozen(1));assert.equal(bows.walkPace(1),0);
  assert.ok(bows.chillLeft(1)>0&&bows.chillLeft(1)<=FROST_FREEZE_TICKS);
  const end=bows.frostStatus(1).until;
  frost.fire();frost.step(12);assert.equal(frost.match.arrowHits,4);
  assert.equal(bows.frostStatus(1).until,end,'fourth arrow cannot extend the freeze');
  assert.deepEqual(bows.takeEvents().filter(e=>e.cue.startsWith('frost-')).map(e=>e.cue),['frost-hit','frost-hit','frost-freeze']);
  const frozenHP=frost.match.health[1];
  frost.step(bows.chillLeft(1));assert.equal(bows.frozen(1),false);
  assert.equal(bows.frostStatus(1).phase,4);assert.equal(frost.match.lastZone,'Frost thaw');
  assert.equal(frost.match.health[1],frozenHP-FROST_THAW_DAMAGE);
  assert.equal(bows.walkPace(1),.48);
  frost.step(FROST_THAW_TICKS);
  assert.equal(bows.walkPace(1),1);
  assert.equal(frost.match.health[1],frozenHP-FROST_THAW_DAMAGE);
  assert.equal(bows.takeEvents().filter(e=>e.cue==='frost-thaw').length,1);
  const part=frost.lab.get('torso',1),arrow=bows.arrows[0];
  assert.equal(bows.applyChill(arrow,part),false,'thaw immunity prevents a new stack');
  frost.step(FROST_RECOVERY_TICKS-FROST_THAW_TICKS);
  assert.equal(bows.applyChill(arrow,part),true);assert.equal(bows.walkPace(1),FROST_PACE);
 }finally{frost.lab.dispose();classic.lab.dispose();}
});
test('allies are still hittable, but cover, disabled damage and allied hits never slow',()=>{
 for(const data of [{targetTeam:'red'}, {blocked:true}, {enabled:false}]){
  const r=fight(data);try{r.fire();r.step(18,data.enabled??true);
   assert.equal(r.match.bows.walkPace(1),1);
   assert.equal(r.match.arrowHits,data.blocked||data.enabled===false?0:1);
  }finally{r.lab.dispose();}
 }
});
test('actual Knight shield intercepts a Frost arrow before it can apply chill',()=>{
 const {lab,match,step}=fight();
 try{
  const kit=match.equipFootmanWeapons(1);assert.ok(footmanArmor(lab).equip(1));
  lab.step();
  const centre=kit.shield.collider.translation(),from=add(centre,v(0,0,-2.9));
  match.bows.launch(0,from,bowDirection(sub(centre,from)));step(14);
  const arrow=match.bows.arrows[0];assert.ok(arrow?.stuck&&arrow.frost);
  assert.ok(kit.shield.colliders.some(c=>c.handle===arrow.anchor?.handle));
  assert.equal(match.bows.walkPace(1),1);assert.equal(match.health[1],100);
 }finally{lab.dispose();}
});
test('a slowed rig physically covers less ground using the normal planted gait',()=>{
 const r=fight(),control=fight();
 try{
  r.lab.setGravity(9.81);control.lab.setGravity(9.81);
  const states=[r,control].map(({lab,match})=>({lab,match,c:new ActiveRagdollController(lab,1)}));
  for(let i=0;i<60;i++)for(const {lab,c} of states){c.step({idle:false});lab.step();}
  const part=r.lab.get('torso',1),id=r.match.bows.launch(0,v(0,4,0),v(1,0,0));
  const effect=r.match.bows.arrows.find(a=>a.id===id);assert.ok(r.match.bows.applyChill(effect,part));
  const starts=states.map(({lab})=>lab.get('pelvis',1).body.translation().z);
  for(let n=0;n<65;n++)for(const {lab,match,c} of states){c.step({idle:false,goal:v(0,0,-4),walkPace:match.bows.walkPace(1)});lab.step();}
  const d=states.map(({lab},i)=>starts[i]-lab.get('pelvis',1).body.translation().z);
  assert.ok(d[1]>.40&&d[0]>.2&&d[0]<d[1]*.83,JSON.stringify(d));
  assert.ok(states.every(({lab,c})=>!lab.integrityRepairs&&c.state==='balancing'));
  const early=part.rig;assert.ok(r.lab.removeDummy(1));assert.equal(r.lab.addDummyAt(v(3,0,0),0,88,'blue'),1);
  assert.notEqual(r.lab.units[1],early);assert.equal(r.match.bows.walkPace(1),1,'recycled slots are not chilled');
 }finally{r.lab.dispose();control.lab.dispose();}
});
test('manual drag remains physical while frozen, and retirement cannot carry thaw damage into a new rig',()=>{
 const r=fight();
 try{
  const {lab,match}=r,part=lab.get('torso',1),b=match.bows;
  const shot=b.launch(0,v(0,4,0),v(1,0,0));
  const effect=b.arrows.find(a=>a.id===shot);
  for(let n=0;n<3;n++)assert.equal(b.applyChill(effect,part),true);
  assert.ok(b.frozen(1));assert.equal(part.body.isDynamic(),true);
  const x=part.body.translation().x;
  part.body.applyImpulse(v(14,0,0),true);r.step(7);
  assert.ok(part.body.translation().x>x+.01,'freeze does not make the struck body kinematic');
  assert.equal(lab.removeDummy(1),true);
  assert.equal(lab.addDummyAt(v(3,0,0),0,88,'blue'),1);
  match.addFighter(1);
  b.takeEvents();r.step(FROST_FREEZE_TICKS+FROST_THAW_TICKS);
  assert.equal(match.health[1],100);
  assert.equal(b.takeEvents().some(e=>e.cue==='frost-thaw'),false);
 }finally{r.lab.dispose();}
});
test('winter model has a distinct open-face helmet with small sculpted horns',()=>{
 const b=createFrostBowman(),classic=createBowman();
 try{
  const head=b.mounts.get('head'),helmet=head.getObjectByName('frost-viking-helmet');
  assert.ok(helmet&&b.root.getObjectByName('winter-fur-mantle')&&b.root.getObjectByName('winter-embroidered-back-patch'));
  assert.ok(!head.getObjectByName('hood-crown')&&classic.root.getObjectByName('hood-crown'));
  for(const phase of ['ready','draw']){
   b.setPose(phase);classic.setPose(phase);
   const fit=b.stats(),old=classic.stats();assert.ok(fit.eyeVisible&&fit.finite);
   assert.equal(fit.gripError,old.gripError);assert.equal(fit.drawDistance,old.drawDistance);
   for(const side of ['left','right']){
    const horn=head.getObjectByName(side+'-small-carved-horn');assert.ok(horn);
    horn.geometry.computeBoundingBox();const {min,max}=horn.geometry.boundingBox;
    assert.ok(max.x-min.x<.19&&max.y<.41&&Math.max(Math.abs(min.x),Math.abs(max.x))<.43);
   }
   for(const x of [-.098,.098]){
    const origin=head.localToWorld(new THREE.Vector3(x,.045,.65));
    const pupil=head.localToWorld(new THREE.Vector3(x,.045,.265));
    const ray=new THREE.Raycaster(origin,pupil.clone().sub(origin).normalize(),0,origin.distanceTo(pupil));
    assert.deepEqual(ray.intersectObject(helmet,true),[],'helmet must not cover an eye from front');
   }
  }
  assert.ok(b.weapon.getObjectByName('nocked-arrow-head'));
 }finally{b.dispose();classic.dispose();}
});
test('Frost skirmish swaps just one archer and preserves the ordinary demo',async()=>{
 const {planDemoBattle,planFrostSkirmish}=await import('../src/demo-battle.ts');
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,'timber');
  const a=planDemoBattle(l),b=planFrostSkirmish(l);
  assert.ok(a&&b&&l.dummyCount===0);
  assert.deepEqual(b.map(p=>p.kind==='frost-bowman'?{...p,kind:'bowman'}:p),a);
  assert.equal(b.filter(p=>p.kind==='frost-bowman').length,1);
  assert.equal(planDemoBattle(l).some(p=>p.kind==='frost-bowman'),false);
 }finally{l.dispose();}
});
