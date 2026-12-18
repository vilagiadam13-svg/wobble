import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();

function expected(lab){
 const body=new Map(),colliders=new Map();
 lab.world.forEachRigidBody(b=>{
  if(!b.isDynamic())return;
  const source=lab.props.some(p=>p.body.handle===b.handle&&['Heavy block','Log'].includes(p.def.name));
  body.set(b.handle,{p:source?b.translation():undefined,com:b.worldCom(),vel:b.linvel(),omega:b.angvel()});
  for(let i=0;i<b.numColliders();i++){
   const c=b.collider(i);colliders.set(c.handle,{p:c.translation(),q:c.rotation()});
  }
 });
 return {body,colliders};
}
test('reuse only destruction records; keep all new body and collider samples exact through lifecycle changes',()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,'grid');
  const a=l.spawnProp('block',v(0,4,0)),b=l.spawnProp('barrel',v(0,7,0)),d=l.destruction;
  const id=l.addDummyAt(v(2,0,1),0,42);
  d.capture(l);
  const heldRecords=new Set(d.motion.values()),heldPoses=new Set(d.colliderPose.values());
  const old=d.motion.get(a.body.handle).vel;
  a.body.setLinvel(v(2,0,4),true);a.body.setTranslation(v(3,3,3),true);
  l.world.propagateModifiedBodyPositionsToColliders();d.capture(l);
  const t=expected(l);
  assert.deepEqual([...d.motion],[...t.body]);assert.deepEqual([...d.colliderPose],[...t.colliders]);
  assert.ok([...d.motion.values()].every(item=>heldRecords.has(item)));
  assert.ok([...d.colliderPose.values()].every(item=>heldPoses.has(item)));
  assert.deepEqual([old.x,old.y,old.z],[0,0,0],'vectors already used by effects are not mutated');
  const gone=b.body.handle,goneCollider=b.collider.handle;assert.ok(l.removeProp(b));l.removeDummy(id);
  const replacement=l.spawnProp('crate',v(6,5,0),.7);
  const detached=expected(l);d.capture(l);
  assert.deepEqual([...d.motion],[...detached.body]);assert.deepEqual([...d.colliderPose],[...detached.colliders]);
  assert.equal(d.motion.has(gone),false);assert.equal(d.colliderPose.has(goneCollider),false);
  assert.equal(d.motion.get(replacement.body.handle).p,undefined,'must clear ground-only position from a reused record');
  l.reset('standing',11,true,'grid');
  d.capture(l);assert.equal(d.motion.size,0);assert.equal(d.colliderPose.size,0);
  assert.equal(d.motionRecords.length,0);assert.equal(d.poseRecords.length,0);
 }finally{l.dispose();}
});
