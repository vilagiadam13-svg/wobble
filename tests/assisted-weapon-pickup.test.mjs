import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,sub,add,snapshot,mulQ} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
await RAPIER.init();
const norm=p=>Math.hypot(p.x,p.y,p.z);
for(const arena of ['grid','timber'])for(const kind of ['thunder','fist'])for(const seed of [42,167])test('naturally placed loose '+kind+' is acquired by a solo Wobbler: '+arena+' seed '+seed,()=>{
 const l=new RagdollLab();try{
  l.reset('standing',seed,true,arena);
  const x=0,z=arena==='grid'?-4:-7,id=l.addDummyAt(v(x,l.groundHeight(x,z),z),0,seed),m=new BoxingMatch(l,true),c=new ActiveRagdollController(l,id);
  const px=x+.50,pz=z+1.65,w=m.spawnLoose(kind,v(px,l.groundHeight(px,pz)+1.3,pz),seed===42?0:Math.PI*.65);
  assert.ok(w&&!w.joint);const handle=w.body.handle,collider=w.collider.handle,slot=w.owner;
  let minHand=Infinity,claims=0,reaches=0,walking=0,falls=0,prev=c.state,acquired=null;const rejected={},groundSamples=[];m.pickupDiagnostic=(reason,detail)=>{rejected[reason]=(rejected[reason]??0)+1;if(detail&&reason.endsWith(':ground')&&groundSamples.length<24)groundSamples.push({reason,...detail});};const trace=[];
  for(let t=0;t<1200;t++){
   m.preparePickups();m.prepareRoam(true);if(m.pickupTarget(id))claims++;if(m.pickupReach(id))reaches++;
   c.step({enabled:m.alive(id),strength:m.power(id),idle:true,goal:m.goal(id),combatTarget:m.pickupTarget(id)??m.target(id),pickup:m.pickupReach(id),brawlPose:m.stance(id),defensiveLean:m.lean(id)});
   m.beforeStep([c]);m.capturePhysics();l.step();m.afterStep([c]);l.resolveDestruction();
   const h=l.get('right hand',id).body.translation();minHand=Math.min(minHand,norm(sub(h,w.body.translation())));
   if(c.walking)walking++;if(c.state==='fallen'&&prev!=='fallen')falls++;if(t%30===0||c.state!==prev)trace.push({tick:t+1,pelvis:l.get('pelvis',id).body.translation(),hand:h,item:w.body.translation(),itemVelocity:w.body.linvel(),goal:m.goal(id),reach:m.pickupReach(id),state:c.state,support:c.supportCount,walking:c.walking,health:m.health[0]});prev=c.state;
   if(w.joint){acquired=t+1;break;}
  }
  console.log('AUTONOMOUS_PICKUP',JSON.stringify({arena,kind,seed,acquired,claims,reaches,minHand,walking,falls,repairs:l.integrityRepairs,health:m.health[0],rejected}));
  if(acquired===null){console.log('PICKUP_FAILURE_TRACE',JSON.stringify({arena,kind,seed,trace}));console.log('PICKUP_GROUND_CONTACTS',JSON.stringify({arena,kind,seed,groundSamples}));}
  assert.ok(acquired!==null,'solo fighter must actually acquire naturally placed item');
  const map=kind==='thunder'?l.weapons:l.fists;assert.equal(map.get(id),w);assert.equal(map.has(slot),false);assert.equal(w.body.handle,handle);assert.equal(w.collider.handle,collider);assert.equal(w.owner,id);
  assert.ok(norm(sub(w.body.translation(),l.get('right hand',id).body.translation()))<.12);assert.equal(l.integrityRepairs,0);assert.equal(m.health[0],100);
 }finally{l.dispose();}
});

import {assistPickup} from '../src/assisted-pickup.ts';
import {GRIP_ROTATION} from '../src/thunder-bat.ts';
test('assist rejects a real obstructed destination without mutating item transforms or velocity',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');const id=l.addDummyAt(v(0,0,0)),m=new BoxingMatch(l,true),h=l.get('right hand',id);
  const p=h.body.translation(),w=m.spawnLoose('thunder',add(p,v(.30,0,0)));assert.ok(w);
  w.body.setLinvel(v(0,0,0),true);w.body.setAngvel(v(0,0,0),true);
  const q=mulQ(h.body.rotation(),GRIP_ROTATION);
  // A fixed obstacle intersects the actual blade at the intended grip.
  const body=l.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x,p.y,p.z).setRotation(q));
  l.world.createCollider(RAPIER.ColliderDesc.cuboid(.18,.22,.18).setTranslation(0,.64,0),body);
  l.world.propagateModifiedBodyPositionsToColliders();
  const before=snapshot(w.body),vel=w.body.linvel(),omega=w.body.angvel(),handle=w.body.handle;
  assert.equal(assistPickup(l,w,h),false);assert.deepEqual(snapshot(w.body),before);assert.deepEqual(w.body.linvel(),vel);assert.deepEqual(w.body.angvel(),omega);assert.equal(w.body.handle,handle);assert.equal(w.joint,null);
 }finally{l.dispose();}
});
test('assist rejects a fast or distant item, and deterministic claims exclude held item',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');const a=l.addDummyAt(v(0,0,0),0,42,'red'),b=l.addDummyAt(v(2,0,0),0,42,'red'),m=new BoxingMatch(l,true),h=l.get('right hand',a);
  const w=m.spawnLoose('thunder',v(1,.17,1));assert.ok(w);
  m.preparePickups();assert.equal([m.pickupTarget(a),m.pickupTarget(b)].filter(Boolean).length,1);
  m.preparePickups({body:w.body,unit:w.owner});assert.equal(m.pickupTarget(a),null);assert.equal(m.pickupTarget(b),null);
  const far=snapshot(w.body);assert.equal(assistPickup(l,w,h),false);assert.deepEqual(snapshot(w.body),far);
  w.body.setTranslation(add(h.body.translation(),v(.15,0,0)),true);w.body.setLinvel(v(5,0,0),true);
  const fast=snapshot(w.body);assert.equal(assistPickup(l,w,h),false);assert.deepEqual(snapshot(w.body),fast);
 }finally{l.dispose();}
});
