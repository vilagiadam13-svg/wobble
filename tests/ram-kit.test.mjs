import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,add,rotate,v} from '../src/ragdoll.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {ramKitGeometry} from '../src/ram-kit-model.ts';
await RAPIER.init();

test('Ram armor leaves both forward eye rays open with less head collision volume than Footman',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  const unit=lab.addDummyAt(v(0,0,0)),manager=footmanArmor(lab);
  assert.ok(manager.equip(unit,true));
  const pieces=manager.attached(unit),cap=pieces.find(p=>p.id==='bucket-shell');
  assert.equal(pieces.length,9);assert.ok(cap.ram);assert.equal(cap.colliders.length,3);
  assert.ok(!pieces.some(p=>p.id==='faceplate'));
  const head=lab.get('head',unit).body,q=head.rotation(),p=head.translation();
  lab.world.propagateModifiedBodyPositionsToColliders();
  for(const x of [-.098,.098]){
   const ray=new RAPIER.Ray(add(p,rotate(v(x,.045,.58),q)),rotate(v(0,0,-1),q));
   assert.ok(cap.colliders.every(c=>c.castRay(ray,.34,true)<0));
  }
  assert.ok(ramKitGeometry('red','bucket-shell').boundingBox.max.y>.32);
  assert.ok(ramKitGeometry('blue','left-pauldron').boundingBox.min.x>=-.21);
 }finally{lab.dispose();}
});
