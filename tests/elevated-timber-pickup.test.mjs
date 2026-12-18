import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {evaluatePlacement,placementPosition} from '../src/sandbox-catalog.ts';
await RAPIER.init();

function scene(l,x,z,bx,bz,high){
 l.reset('standing',42,true,'timber');
 const deck=l.supportHeight(x,z,4),floor=l.supportHeight(bx,bz,4),yaw=Math.atan2(bx-x,bz-z),batYaw=Math.PI/2;
 const setup=v(x,high?deck:l.groundHeight(x,z),z),foeRaw=v(0,l.groundHeight(0,-6),-6);
 const p=evaluatePlacement(l,'plain',setup,yaw).point,q=evaluatePlacement(l,'loose-bat',v(bx,floor,bz),batYaw).point,foe=evaluatePlacement(l,'plain',foeRaw,0).point;
 assert.ok(q&&foe&&p);
 const id=l.addDummyAt(p,yaw,42,'red');
 l.addDummyAt(foe,0,42^7113,'blue');l.spreadSpawn(id);
 const c=new ActiveRagdollController(l,id),m=new BoxingMatch(l,true);
 for(let n=0;n<55;n++){c.step();m.manualStep();m.capturePhysics();l.step();m.afterStep([c]);l.resolveDestruction();}
 const bat=m.spawnLoose('thunder',placementPosition('loose-bat',q,batYaw),batYaw);
 assert.ok(bat&&!bat.joint&&bat.body.translation().y>1.2);
 return {c,m,bat,deck,id};
}
test('a resting bat on the same broad landing can be collected without leaving it',()=>{
 const l=new RagdollLab();
 try{
  const {c,m,bat,deck,id}=scene(l,13.8,-7.4,15.1,-7.1,true);
  m.preparePickups();
  assert.equal(m.pickupClaims.get(id),bat);
  assert.equal(m.goal(id).y,deck);
  const old=bat.body,base=bat.body.translation().y;
  let lift=base,fallen=0;
  for(let n=0;n<650&&!bat.joint;n++){
   m.preparePickups();
   const target=m.pickupTarget(id),g=m.goal(id);
   c.step({enabled:true,recoveryEnabled:true,strength:m.power(id),idle:true,combatTarget:target??m.target(id),pickup:m.pickupReach(id),goal:g,brawlPose:m.stance(id),defensiveLean:m.lean(id)});
   m.beforeStep([c]);m.capturePhysics();l.step();m.afterStep([c]);l.resolveDestruction();
   fallen+=Number(c.state==='fallen');lift=Math.max(lift,bat.body.translation().y);
   assert.ok(l.get('pelvis',id).body.translation().y>deck+.60);
  }
  assert.ok(bat.joint?.isValid()&&bat.owner===id&&old===bat.body&&lift>base+.20);
  assert.equal(m.pickups,1);assert.equal(fallen,0);assert.equal(l.integrityRepairs,0);
 }finally{l.dispose();}
});

test('a bat along the line of descent is ignored rather than diverting the fighter',()=>{
 const l=new RagdollLab();
 try{
  const {m,id}=scene(l,16.8,-6.8,15.2,-6.98,true);
  m.preparePickups();
  assert.equal(m.pickupClaims.has(id),false);
  assert.ok(m.goal(id).y<.45);
 }finally{l.dispose();}
});

test('the same elevated handle never makes the actor underneath claim it',()=>{
 const l=new RagdollLab();
 try{
  const {m,id,bat,deck}=scene(l,13.8,-7.4,15.1,-7.1,false);
  const p=l.get('pelvis',id).body.translation(),q=bat.body.translation();
  assert.ok(p.y<deck&&Math.hypot(p.x-q.x,p.z-q.z)<1.35);
  m.preparePickups();
  assert.equal(m.pickupClaims.has(id),false);
  assert.equal(m.pickupReach(id),null);
 }finally{l.dispose();}
});
