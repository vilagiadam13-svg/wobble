import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { RagdollLab, v, add, sub, mul, rotate } from '../src/ragdoll.ts';
import { footmanArmor } from '../src/footman-armor.ts';
await RAPIER.init();

const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const dot = (a,b) => a.x*b.x+a.y*b.y+a.z*b.z;
const finite = p => [p.x,p.y,p.z].every(Number.isFinite);
function fixture(slot, tilt=0) {
 const lab = new RagdollLab();
 lab.reset('standing',42,true,'grid');
 for(let i=0;i<slot;i++)assert.equal(lab.addDummyAt(v(-9+3*(i%6),0,-9+3*Math.floor(i/6))),i);
 assert.equal(lab.addDummyAt(v(0,0,0),0,42),slot);
 for(let i=0;i<slot;i++)lab.removeDummy(i);
 // Fixed rig makes the re-hook reproducible: its head does not simply
 // move out from under the newly dynamic shell between solver frames.
 for(const p of lab.units[slot].values())p.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
 const head = lab.get('head',slot);
 if(tilt)head.body.setRotation({x:0,y:0,z:Math.sin(tilt/2),w:Math.cos(tilt/2)},true);
 const manager = footmanArmor(lab);
 assert.ok(manager.equip(slot));
 lab.world.propagateModifiedBodyPositionsToColliders();
 return {lab,manager,head,slot};
}
function breakPart({lab,manager,head,slot},id) {
 const armor=manager.pieces(slot).find(p=>p.id===id);
 const q=head.body.rotation(),origin=head.body.translation();
 const local=id==='bucket-shell'?v(0,.35*armor.scale.y,0):v(0,-.12*armor.scale.y,.36*armor.scale.z);
 const line=rotate(id==='bucket-shell'?v(0,1,0):v(0,0,1),q);
 const start=add(add(origin,rotate(local,q)),mul(line,.65)),speed=24;
 const b=lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(start.x,start.y,start.z)
  .setLinvel(-line.x*speed,-line.y*speed,-line.z*speed).setCcdEnabled(true).setGravityScale(0));
 const source=lab.world.createCollider(RAPIER.ColliderDesc.ball(.045).setMass(3).setRestitution(.12),b);
 let actual=false;
 for(let i=0;i<45;i++){
  lab.step();
  if(manager.contacts.some(h=>h.id===id&&h.source.handle===source.handle&&h.broken)){actual=true;break;}
 }
 lab.world.removeRigidBody(b);
 assert.ok(actual,'armor must break through a real solver hit');
 const d=manager.debris.find(d=>d.members.includes(armor));
 assert.ok(d?.body.isDynamic()&&d.graceUntil>0,'detached armor starts as real dynamic debris with grace');
 assert.ok(distance(d.body.translation(),origin)<.025,'not teleported out of the worn pose');
 return d;
}
for(const [slot,tilt] of [[0,0],[12,.55]])test('detached crown and visor fall off a head instead of re-hooking (slot '+slot+')',()=>{
 const f=fixture(slot,tilt),{lab,head}=f;
 try{
  const d=breakPart(f,'bucket-shell'),origin=head.body.translation(),up=rotate(v(0,1,0),head.body.rotation());
  assert.deepEqual(d.members.map(m=>m.id),['bucket-shell','faceplate']);
  let peak=0,stepsBelow=0,groundContact=false,graceEndedAt=null;
  for(let i=0;i<150;i++){
   lab.step();
   const pos=d.body.translation();
   assert.ok(finite(pos));
   peak=Math.max(peak,dot(sub(pos,origin),up));
   if(pos.y<origin.y-.42)stepsBelow++;
   if(!d.graceUntil)graceEndedAt??=lab.simulationTick-d.born;
   for(const c of d.colliders)lab.world.contactPair(c,lab.ground,m=>{if(m.numSolverContacts()>0)groundContact=true;});
  }
  console.log('HELMET_SHED',JSON.stringify({slot,tilt,peak,stepsBelow,groundContact,graceEndedAt,position:d.body.translation()}));
  assert.ok(peak>.08,'crown travels out along the head opening');
  assert.ok(groundContact&&stepsBelow>50,'the detached helmet has to reach the ground, not perch on the owner');
  assert.ok(graceEndedAt>10&&graceEndedAt<90,'owner exclusion extends past the original ten ticks only until the shell clears');
  assert.equal(lab.integrityRepairs,0);
 }finally{lab.dispose();}
});


test('visor peels forward and falls while the intact helmet remains the head armor',()=>{
 const f=fixture(0),{lab,manager,head}=f;
 try{
  const d=breakPart(f,'faceplate'),origin=head.body.translation(),front=rotate(v(0,0,1),head.body.rotation());
  assert.deepEqual(d.members.map(m=>m.id),['faceplate']);
  let travel=0,groundContact=false;
  for(let i=0;i<120;i++){
   lab.step();
   travel=Math.max(travel,dot(sub(d.body.translation(),origin),front));
   for(const c of d.colliders)lab.world.contactPair(c,lab.ground,m=>{if(m.numSolverContacts()>0)groundContact=true;});
  }
  assert.ok(travel>.50&&groundContact,'shed visor must clear the remaining shell and hit the floor');
  assert.equal(d.graceUntil,0);
  assert.ok(manager.attached(0).some(m=>m.id==='bucket-shell'));
  assert.equal(lab.integrityRepairs,0);
 }finally{lab.dispose();}
});
