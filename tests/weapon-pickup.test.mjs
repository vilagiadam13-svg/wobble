import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,mulQ} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {GRIP_ROTATION} from '../src/thunder-bat.ts';
await RAPIER.init();
test('a safe unarmed Wobbler claims a loose weapon, but not during close combat or when mouse-held',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);l.addDummyAt(v(0,0,0),0,42,'red');l.addDummyAt(v(0,0,7),0,42,'blue');
 const m=new BoxingMatch(l,true),w=m.spawnLoose('thunder',v(0,.15,1.8));
 m.preparePickups();assert.ok(m.pickupTarget(0));assert.equal(m.goal(0).z, w.body.translation().z);
 m.preparePickups({unit:w.owner,body:w.body});assert.equal(m.pickupTarget(0),null);
 for(const p of l.units[1].values()){const q=p.body.translation();p.body.setTranslation(v(q.x,q.y,q.z-5.7),true);}
 m.preparePickups();assert.equal(m.pickupTarget(0),null);
 }finally{l.dispose();}
});
test('pickup transfers the existing physical weapon without losing recharge',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);l.addDummyAt(v(0,0,0),0,42,'red');l.addDummyAt(v(0,0,7),0,42,'blue');
 const m=new BoxingMatch(l,true),w=m.spawnLoose('thunder',v(0,.15,1));const slot=w.owner;
 const hand=l.get('right hand',0).body;w.body.setTranslation(hand.translation(),true);w.body.setRotation(mulQ(hand.rotation(),GRIP_ROTATION),true);w.discharge(true);
 const handle=w.body.handle,charge=w.remaining;
 assert.equal(m.tryPickup(0,w,1),true);assert.equal(l.weapons.get(0),w);assert.equal(l.weapons.has(slot),false);assert.equal(w.body.handle,handle);assert.equal(w.remaining,charge);assert.ok(w.joint);
 }finally{l.dispose();}
});
test('autonomous fighter approaches and attempts to collect a grounded weapon',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);l.addDummyAt(v(0,0,0),0,42,'red');l.addDummyAt(v(0,0,8),0,42,'blue');
 const m=new BoxingMatch(l,true),w=m.spawnLoose('thunder',v(.25,.17,2));const c=new ActiveRagdollController(l,0);
 let reach=0,minGap=Infinity;
 for(let k=0;k<1200&&!w.joint;k++){
  m.preparePickups();const q=m.pickupReach(0);if(q)reach++;
  c.step({goal:m.goal(0),combatTarget:m.pickupTarget(0)??m.target(0),pickup:q,brawlPose:m.stance(0)});
  m.beforeStep([c]);l.step();m.afterStep([c]);
  const a=l.get('right hand',0).body.translation(),b=w.body.translation();minGap=Math.min(minGap,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
 }
 console.log('WEAPON_PICKUP',JSON.stringify({reach,minGap,pickups:m.pickups,owner:w.owner,pelvis:l.get('pelvis',0).body.translation()}));
 assert.ok(reach>0,'fighter must approach weapon and enter reach phase');
 assert.equal(w.owner,0,'fighter must actually collect weapon');assert.ok(w.joint);
 }finally{l.dispose();}
});

test('peaceful allies receive bounded roam destinations and cancel when an enemy appears',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);l.addDummyAt(v(0,0,0),0,42,'red');l.addDummyAt(v(3,0,0),0,42,'red');
 const m=new BoxingMatch(l,true);
 for(let k=0;k<200;k++)m.prepareRoam(true);
 assert.ok(m.roamGoal(0));assert.ok(Math.abs(m.roamGoal(0).x)<=8.5&&Math.abs(m.roamGoal(0).z)<=8.5);
 const i=l.addDummyAt(v(0,0,7),0,42,'blue');m.addFighter(i);m.prepareRoam(true);assert.equal(m.roamGoal(0),null);
 }finally{l.dispose();}
});
test('newly spawned rotated Thunder keeps grip attached to hand through immediate turn',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);l.addDummyAt(v(0,0,0),Math.PI,42,'red');l.addDummyAt(v(0,0,5),0,42,'blue');
 const m=new BoxingMatch(l,true),w=m.equipThunder(0),c=new ActiveRagdollController(l,0);let gap=0;
 for(let k=0;k<180;k++){c.step({goal:m.goal(0),combatTarget:m.target(0),brawlPose:m.stance(0)});m.beforeStep([c]);l.step();const a=w.body.translation(),b=w.hand.body.translation();gap=Math.max(gap,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));}
 console.log('ROTATED_GRIP',gap);assert.ok(gap<.15);
 }finally{l.dispose();}
});

test('empty pickup scans skip targeting, then claim the exact grounded item and release held or fast items',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true);
  l.addDummyAt(v(0,0,0),0,42,'red');
  l.addDummyAt(v(1.7,0,0),0,43,'red');
  l.addDummyAt(v(0,0,8),Math.PI,44,'blue');
  const m=new BoxingMatch(l,true);
  const target=m.target.bind(m);let targetReads=0;
  m.target=(...a)=>{targetReads++;return target(...a);};
  m.preparePickups();assert.equal(targetReads,0);
  assert.ok(m.equipThunder(2));
  m.preparePickups();assert.equal(targetReads,0,'attached kit is not a pickup candidate');
  const w=m.spawnLoose('thunder',v(0,.15,1.8));
  assert.ok(w);
  m.preparePickups();
  assert.ok(targetReads>0);
  assert.deepEqual(m.pickupTarget(0),w.body.translation(),'closest fighter gets the same real body');
  assert.equal(m.pickupTarget(1),null,'other fighter cannot reserve the same gear');
  targetReads=0;
  m.preparePickups({unit:w.owner,body:w.body});
  assert.equal(m.pickupTarget(0),null);assert.equal(targetReads,0);
  w.body.setLinvel(v(2,0,0),true);
  m.preparePickups();assert.equal(m.pickupTarget(0),null);assert.equal(targetReads,0);
  w.body.setLinvel(v(0,0,0),true);
  w.body.setTranslation(v(.2,.3,1.9),true);
  m.preparePickups();
  assert.deepEqual(m.pickupTarget(0),w.body.translation(),'each new phase sees the current equipment position');
 }finally{l.dispose();}
});

test('one pre-solver opponent pose phase preserves ties, eligibility and later moved positions',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true);
  l.addDummyAt(v(0,0,0),0,42,'red');
  l.addDummyAt(v(-3,0,0),0,42,'blue');
  l.addDummyAt(v(3,0,0),0,42,'blue');
  const m=new BoxingMatch(l,true);
  const a=l.get('pelvis',0).body,b=l.get('pelvis',1).body,c=l.get('pelvis',2).body;
  b.setTranslation(v(-3,a.translation().y,0),true);c.setTranslation(v(3,a.translation().y,0),true);
  const proto=Object.getPrototypeOf(a),old=proto.translation;
  let reads=0;proto.translation=function(){reads++;return old.call(this);};
  try{
   assert.equal(m.opponent(0),1,'left index wins exact tie');reads=0;
   m.withOpponentPosePhase(()=>{
    for(let i=0;i<8;i++)assert.equal(m.opponent(0),1);
    assert.equal(reads,3,'each actual pelvis read once, not once per candidate comparison');
    m.fighters[1].hp=0;
    assert.equal(m.opponent(0),2,'a previously sampled defeated fighter cannot be targeted');
    m.fighters[1].hp=100;
   });
   c.setTranslation(v(1,a.translation().y,0),true);
   assert.equal(m.opponent(0),2,'manual reposition is seen outside the phase');
   m.withOpponentPosePhase(()=>{
    assert.equal(m.opponent(0),2);
    m.fighters[0].knightMove='slash';m.fighters[0].launchDir=v(-1,0,0);m.fighters[0].targetId=1;
    assert.equal(m.opponent(0),1,'a committed live attack keeps its exact existing target');
   });
  }finally{proto.translation=old;}
 }finally{l.dispose();}
});


test('same-phase opponent distances are reused without changing ties or surviving opponents',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true);
  l.addDummyAt(v(0,0,0),0,42,'red');
  l.addDummyAt(v(-3,0,0),0,42,'blue');
  l.addDummyAt(v(3,0,0),0,42,'blue');
  const m=new BoxingMatch(l,true),a=l.get('pelvis',0).body,b=l.get('pelvis',1).body,c=l.get('pelvis',2).body;
  b.setTranslation(v(-3,a.translation().y,0),true);c.setTranslation(v(3,a.translation().y,0),true);
  const old=Math.hypot;let norms=0;
  Math.hypot=(...x)=>{norms++;return old(...x);};
  try{
   m.withOpponentPosePhase(()=>{
    for(let i=0;i<8;i++)assert.equal(m.opponent(0),1,'exact tie still goes to lower index');
    assert.equal(norms,2,'one exact length per pair');
    m.fighters[1].hp=0;assert.equal(m.opponent(0),2);
    m.fighters[1].hp=100;
   });
   c.setTranslation(v(1,a.translation().y,0),true);norms=0;
   m.withOpponentPosePhase(()=>{
    assert.equal(m.opponent(0),2,'the next phase reads the new location');
    assert.equal(norms,2);
   });
  }finally{Math.hypot=old;}
 }finally{l.dispose();}
});

test('a player holding either spring body prevents an autonomous grab of that same loose fist',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true);
  l.addDummyAt(v(0,0,0),0,42,'red');
  l.addDummyAt(v(0,0,8),Math.PI,43,'blue');
  const m=new BoxingMatch(l,true),w=m.spawnLoose('fist',v(0,.18,1.8));
  assert.ok(w);
  m.preparePickups();assert.deepEqual(m.pickupTarget(0),w.body.translation());
  m.preparePickups({unit:w.owner,body:w.glove});assert.equal(m.pickupTarget(0),null);
  m.preparePickups({unit:w.owner,body:w.body});assert.equal(m.pickupTarget(0),null);
  m.preparePickups();assert.deepEqual(m.pickupTarget(0),w.body.translation());
 }finally{l.dispose();}
});
