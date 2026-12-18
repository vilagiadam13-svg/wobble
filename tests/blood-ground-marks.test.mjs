import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {creekCenter} from '../src/timber-terrain.ts';
import {BloodGroundMarks,GROUND_BLOOD_CAP,fitBloodMark,projectBloodMark} from '../src/blood-ground-marks.ts';
await RAPIER.init();
test('a ground mark lands on actual floor, tilted ground and bridge deck, never water or props',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  lab.spawnProp('crate',v(0,1.3,0));lab.world.step();
  const floor=projectBloodMark(lab,v(0,2.4,0));
  assert.ok(floor&&floor.point.y<.03&&floor.normal.y>.98);
  assert.equal(projectBloodMark(lab,v(13,1,0)),undefined);
  assert.equal(projectBloodMark(lab,v(0,-.4,0)),undefined);
  lab.reset('standing',42,true,'timber');lab.world.step();
  const z=creekCenter(-7.0);
  assert.equal(projectBloodMark(lab,v(-7,1.2,z)),undefined,'creek water hides submerged bottom');
  const bridge=projectBloodMark(lab,v(-10,1.4,15.0));
  assert.ok(bridge&&bridge.point.y>lab.groundHeight(-10,15)+.25&&bridge.normal.y>.85,JSON.stringify(bridge));
  const tilted=projectBloodMark(lab,v(7,1.7,-.5));
  assert.ok(tilted&&tilted.normal.y<.99999&&tilted.normal.y>.59,JSON.stringify(tilted));
  assert.ok(Math.abs(tilted.point.y-lab.groundHeight(7,-.5))<.035);
 }finally{lab.dispose();}
});
test('confirmed drops wait, age, reuse a fixed budget and never add bodies',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');lab.world.step();
  const fx=new BloodGroundMarks(),bodies=lab.world.bodies.len(),colliders=lab.world.colliders.len();
  const frame=[{flesh:{part:{},point:v(0,1.5,0),outward:v(1,0,0),damage:24,kind:'blade'}}];
  fx.emitFrame(lab,1,frame,'off');assert.equal(fx.queued,0);
  fx.emitFrame(lab,1,frame,'standard');fx.emitFrame(lab,1,frame,'standard');assert.equal(fx.queued,2);
  assert.equal(fx.active,0,'no paint before the drop could arrive');fx.advance(.10);assert.equal(fx.active,0);
  for(let n=0;n<10;n++)fx.advance(.10);
  assert.equal(fx.active,2);
  for(let n=2;n<50;n++)fx.emitFrame(lab,n,[{flesh:{...frame[0].flesh,part:{}}}],'standard');
  assert.equal(fx.queued,GROUND_BLOOD_CAP);
  for(let n=0;n<160;n++)fx.advance(.1);
  assert.equal(fx.queued,0);assert.equal(fx.active,0);assert.equal(fx.mesh.visible,false);
  assert.equal(lab.world.bodies.len(),bodies);assert.equal(lab.world.colliders.len(),colliders);
  fx.emitFrame(lab,60,frame,'low');fx.clear();assert.equal(fx.queued,0);
 }finally{lab.dispose();}
});

test('full stamps fit stable terrain and a real deck, but shrink or reject at unsupported edges',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'timber');lab.world.step();
  const fit=(x,z,r=.14)=>{
   const center=projectBloodMark(lab,v(x,1.9,z));
   assert.ok(center,'record a valid center before checking its footprint');
   return fitBloodMark(lab,center,r);
  };
  assert.equal(fit(-10,15),1,'main crossing remains stainable');
  assert.equal(fit(7,-.5),1,'an ordinary uneven slope remains stainable');
  assert.equal(fit(-8.42,15),.6,'near the side of the real deck, shrink the footprint');
  assert.equal(fit(-8.38,15),0,'skip the narrow lip of the raised structure');
  assert.equal(projectBloodMark(lab,v(-7,1.2,creekCenter(-7))),undefined,'no creek deposit');

  lab.reset('standing',42,true,'grid');
  const upper=lab.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(3,.8,0));
  lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.5,.05,.5),upper);lab.world.step();
  assert.equal(fit(3,0,.1),1);
  assert.equal(fit(3.42,0,.1),.6);
  assert.equal(fit(3.48,0,.1),0,'lower floor must not count as support for an upper stamp');
  assert.equal(fit(3.53,0,.1),1,'lower floor beside the step remains independently stainable');
 }finally{lab.dispose();}
});
