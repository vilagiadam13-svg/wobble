import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
await RAPIER.init();

test('reuse the same pre-solver center of mass only for matching rigs, and still read every compound pose',()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,'timber');
  for(let i=0;i<8;i++){
   const x=(i-3.5)*1.5,z=-4;l.addDummyAt(v(x,l.groundHeight(x,z),z),0,42+i,'red');
  }
  for(const i of [4,5,6,7])l.makeLimp(i);
  const match=new BoxingMatch(l,true);
  assert.ok(match.equipFootmanWeapons(0));assert.ok(footmanArmor(l).equip(0));
  assert.ok(match.equipFist(1));assert.ok(match.equipThunder(2));
  match.capturePhysics(true);
  const source=match.contactColliderGeometry(),d=l.destruction,proto=Object.getPrototypeOf(l.parts[0].body);
  const legacy=new Map([...source].map(([key,{collider,pos,rot}])=>[key,{collider,pos,rot}]));
  // Change the Spring collider and the rig velocities after phase one.
  // Both phases retain the actual collider snapshot contract on transforms.
  l.fists.get(1).collider.setRadius(.20);
  l.get('torso',0).body.applyImpulse(v(.33,.9,-.41),true);
  const operation=proto.worldCom,topology=proto.numColliders;
  let previous,after;
  const report=geometry=>{
   let centers=0,counts=0;
   proto.worldCom=function(){centers++;return operation.call(this);};
   proto.numColliders=function(){counts++;return topology.call(this);};
   try{
    d.capture(l,undefined,geometry);
    return {centers,counts,poses:structuredClone([...d.colliderPose]),motion:structuredClone([...d.motion])};
   }finally{proto.worldCom=operation;proto.numColliders=topology;}
  };
  previous=report(legacy);after=report(source);
  assert.deepEqual(after.motion,previous.motion);
  assert.deepEqual(after.poses,previous.poses);
  assert.equal(after.counts,after.motion.length);
  assert.equal(previous.centers-after.centers,l.parts.length);
  assert.ok(after.centers>0);
  assert.ok(after.poses.length>after.motion.length,'compound collider poses were not skipped');
  console.log('CROWD_CENTER_READS',JSON.stringify({before:previous.centers,after:after.centers,topology:after.counts,colliders:after.poses.length}));
 }finally{l.dispose();}
});
