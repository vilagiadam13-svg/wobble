import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {PowderJugglerCombat} from '../src/powder-juggler.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();

function scene(cover,withAlly){
 const lab=new RagdollLab();lab.reset('standing',42,true,'grid');
 const j=lab.addDummyAt(v(0,0,0),0,42,'red');
 const blocked=lab.addDummyAt(v(0,0,4.1),Math.PI,167,'blue');
 const clear=lab.addDummyAt(v(2.4,0,4.7),Math.PI,19,'blue');
 if(withAlly)lab.addDummyAt(v(2.8,0,5.5),0,226,'red');
 if(cover){
  const wall=lab.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1.3,1.85));
  lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.66,1.30,.16),wall);
 }
 lab.world.step(); // populate the real ray-query broadphase
 const combat=new PowderJugglerCombat(lab);assert.ok(combat.equip(j));
 return {lab,j,blocked,clear,combat};
}
for(const [cover,withAlly,redirect] of [[true,false,true],[false,false,false],[true,true,false]])test('Powder seeks a safe clear lane only when cover requires it '+cover+'/'+withAlly,()=>{
 const {lab,j,blocked,combat}=scene(cover,withAlly);
 try{
  for(let n=0;n<115;n++)combat.step(j,blocked,true,1);
  const things=combat.takeEvents(),s=combat.units.get(j);
  assert.equal(s.redirects,Number(redirect));
  if(withAlly){
   assert.equal(s.shots,0);assert.equal(combat.toys.length,0);
   assert.ok(!things.some(t=>t.cue==='lob'));
   return;
  }
  assert.equal(s.shots,1);assert.equal(combat.toys.length,1);
  const [toy]=combat.toys;assert.ok(toy.body.isValid());assert.equal(toy.owner,j);
  assert.deepEqual(things.map(e=>e.cue),['prepare','lob']);
  const velocity=toy.body.linvel();
  if(redirect)assert.ok(velocity.x>1,'the actual toy travels toward the other lane');
  else assert.ok(Math.abs(velocity.x)<1,'keep throwing at the original target when it is safe');
  assert.ok(velocity.z>0);
 }finally{lab.dispose();}
});
