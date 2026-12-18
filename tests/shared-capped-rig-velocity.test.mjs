import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();

test('pre-solver impact capture shares only unchanged awake rig velocities',()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,false,'grid');
  const box=l.spawnProp('crate',v(4,4,0));
  const part=n=>l.get(n).body;
  const normal=part('pelvis'),fast=part('left foot'),spin=part('right foot'),sleep=part('right hand'),fallback=part('left hand');
  normal.setLinvel(v(7,-3,6),true);normal.setAngvel(v(-60,45,20),true);
  fast.setLinvel(v(80,61,19),true);fast.setAngvel(v(6,7,9),true);
  spin.setLinvel(v(3,-2,7),true);spin.setAngvel(v(170,-130,63),true);
  sleep.sleep();
  const fallbackUnit=l.addDummyAt(v(5,0,1),0,17);
  l.sinkingUnits.add(fallbackUnit);
  const sinking=l.get('pelvis',fallbackUnit).body;
  sinking.setLinvel(v(2,5,4),true);sinking.setAngvel(v(6,0,10),true);
  // Inspect the exact first capture (after caps and before Rapier steps).
  const d=l.destruction,call=d.capture;
  let checks=0;
  d.capture=function(lab,sharing){
   assert.ok(sharing.has(normal.handle)&&sharing.has(fallback.handle));
   assert.ok(sharing.get(normal.handle).vel&&sharing.get(normal.handle).omega);
   assert.equal(sharing.get(fast.handle).vel,undefined);assert.ok(sharing.get(fast.handle).omega);
   assert.equal(sharing.get(spin.handle).omega,undefined);assert.ok(sharing.get(spin.handle).vel);
   assert.equal(sharing.has(sleep.handle),false);
   assert.equal(sharing.has(sinking.handle),false);assert.equal(sharing.has(box.body.handle),false);
   const result=call.call(this,lab,sharing);
   for(const body of [normal,fast,spin,sleep,sinking,box.body]){
    const record=d.capturedBodyMotion(body.handle);
    assert.deepEqual(record.vel,body.linvel(),'preserve exact solver-rounded linear velocity');
    assert.deepEqual(record.omega,body.angvel(),'preserve exact solver-rounded angular velocity');
   }
   assert.ok(Math.abs(Math.hypot(...Object.values(fast.linvel()))-30)<1e-5);
   assert.ok(Math.abs(Math.hypot(...Object.values(spin.angvel()))-75)<1e-5);
   checks++;return result;
  };
  l.step();assert.equal(checks,1);assert.equal(l.checkedVelocities.size,0);
  d.capture=call;
  l.reset('standing',7,false,'grid');
  l.step();assert.equal(l.checkedVelocities.size,0);assert.equal(d.motion.size,0);
 }finally{l.dispose();}
});
