import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {BoxingMatch} from '../src/boxing.ts';
await RAPIER.init();

function compare(lab,armor,expectReuse){
 armor.capture();const body=[...armor.motions],colliders=[...armor.poses],owners=[...armor.owners];
 const d=lab.destruction;d.capture(lab);
 let bodyHits=0,colliderHits=0,bodyMiss=0;
 armor.capture({
  capturedBodyMotion(handle){const m=d.capturedBodyMotion(handle);if(m)bodyHits++;else bodyMiss++;return m;},
  capturedColliderPose(handle){const p=d.capturedColliderPose(handle);if(p)colliderHits++;return p;}
 });
 assert.deepEqual([...armor.motions].map(([key,{com,vel,omega}])=>[key,{com,vel,omega}]),body);
 assert.deepEqual([...armor.poses],colliders);assert.deepEqual([...armor.owners],owners);
 assert.equal(armor.contacts.length,0);
 if(expectReuse){assert.ok(bodyHits>=15&&colliderHits>=5);assert.ok(bodyMiss>0,'non-dynamic kinematic motions still use world access');}
 else assert.deepEqual([bodyHits,colliderHits],[0,0]);
 return [bodyHits,colliderHits,bodyMiss];
}
for(const arena of ['grid','timber'])test('reuse exact destruction samples at the armor boundary in '+arena,()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,arena);
  const a=footmanArmor(l);
  const id=l.addDummyAt(v(0,l.groundHeight(0,-7),-7),0,42,'red'),m=new BoxingMatch(l,true);
  assert.ok(m.equipFootmanWeapons(id));assert.ok(a.equip(id));
  const k=l.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicVelocityBased().setTranslation(2,7,-4).setLinvel(3,.2,1));
  assert.ok(k.isKinematic());l.world.createCollider(RAPIER.ColliderDesc.ball(.3),k);
  // Grid begins with no breakable objects; this also checks the fully
  // uncached call path, including a direct armor.capture() user.
  if(arena==='grid')compare(l,a,false);
  const p=l.spawnProp('barrel',v(3,6,0));
  const first=compare(l,a,true);
  p.body.setLinvel(v(7,-2,0),true);p.body.setAngvel(v(1,2,-3),true);
  l.step();l.resolveDestruction();
  assert.ok(l.integrityRepairs===0);
  assert.deepEqual(compare(l,a,true),first);
  assert.ok(l.removeProp(p));
  compare(l,a,arena==='timber');
 }finally{l.dispose();}
});
