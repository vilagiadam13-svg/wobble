import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {fitBowDrawArm,fitBowPresentedDrawArm,createBowDrawPose} from '../src/bow-draw-arm.ts';
import {sphereEnvelopeClip,meshEnvelopeClips} from '../prototypes/equipment/pose-clearance.mjs';
import {createBowman} from '../prototypes/equipment/bowman-geometry.mjs';

const chest={center:[0,-.025,0],half:[.275,.247,.213],margin:.022,label:'drawing arm into jerkin'};
const localShot=new THREE.Vector3(.04,.07,1).normalize();
for(const yaw of [0,.83,Math.PI,-Math.PI/2])test('draw grip meets the nock and clears the jerkin at yaw '+yaw,()=>{
 const torso=new THREE.Group(),pose=createBowDrawPose(),r=new THREE.Vector3(0,0,1);
 torso.rotation.set(-.10,yaw,.12);torso.position.set(-4.4,1.66,3.8);
 const rig=createBowman();
 try{
  for(const z of [.58,.62,.65,.70,.74,.79]){
   const origin=new THREE.Vector3(-.292,.017,z).applyQuaternion(torso.quaternion).add(torso.position);
   const axis=localShot.clone().applyQuaternion(torso.quaternion);
   assert.ok(fitBowDrawArm(pose,torso,origin,axis,.39,.39,.469,.45),'natural fit must be reachable');
   const nock=origin.clone().addScaledVector(axis,-pose.depth);
   assert.ok(nock.distanceTo(pose.hand)<.036,'nock is inside the gripping hand, not hovering');
   assert.ok(sphereEnvelopeClip(pose.hand,torso,{...chest,radius:.083}).inside===0);
   assert.ok(r.clone().applyQuaternion(pose.qHand).y<-.80,'palm faces down');
   const fore=rig.mounts.get('right forearm');
   fore.position.copy(pose.forearm);fore.quaternion.copy(pose.qFore);
   const clip=meshEnvelopeClips(fore,torso,chest);
   assert.ok(clip.sampled>30&&clip.depth===0,JSON.stringify(clip));
  }
 }finally{rig.dispose();}
});
test('bad wobble cannot fit an impossible arm through the back or select a separated grip',()=>{
 const torso=new THREE.Group(),pose=createBowDrawPose();
 assert.equal(fitBowDrawArm(pose,torso,new THREE.Vector3(-.27,-.34,-.67),localShot,.39,.40,.469,.45),false);
});

test('a folded bow hand routes the projectile to the same forward grip a visible arm can reach',async()=>{
 const {bowFiringAnchor}=await import('../src/bow-firing-anchor.ts');
 const torso=new THREE.Group(),pose=createBowDrawPose();
 const regular=new THREE.Vector3(-.31,-.04,.61);
 assert.equal(bowFiringAnchor(regular,torso.position,torso.quaternion),regular);
 for(const bent of [new THREE.Vector3(-.3,-.56,.04),new THREE.Vector3(-.32,-.27,-.67)]){
  const routed=bowFiringAnchor(bent,torso.position,torso.quaternion);
  assert.ok(routed.z>.52&&routed.y>-.09);
  assert.ok(fitBowDrawArm(pose,torso,new THREE.Vector3(routed.x,routed.y,routed.z),localShot,.39,.39,.469,.45));
 }
});

test('forward overreach can use a small shoulder roll without clipping or moving the nock axis',()=>{
 const torso=new THREE.Group(),pose=createBowDrawPose(),rig=createBowman();
 try{
  const fixtures=[
   [[-.33113,-.14860,.82392],[.08164,-.01967,.99647]],
   [[-.32209,-.15083,.82308],[.14756,-.06091,.98718]],
   [[-.32967,-.15595,.82391],[.14619,-.14244,.97895]],
  ];
  for(const [a,d] of fixtures){
   const origin=new THREE.Vector3(...a),axis=new THREE.Vector3(...d).normalize();
   assert.equal(fitBowDrawArm(pose,torso,origin,axis,.39,.45,.469,.45),false);
   assert.ok(fitBowPresentedDrawArm(pose,torso,origin,axis,.45,.469,.45));
   assert.ok(origin.clone().addScaledVector(axis,-pose.depth).distanceTo(pose.hand)<.036);
   assert.equal(sphereEnvelopeClip(pose.hand,torso,{...chest,radius:.083}).inside,0);
   const sleeve=rig.mounts.get('right forearm');
   sleeve.position.copy(pose.forearm);sleeve.quaternion.copy(pose.qFore);
   assert.equal(meshEnvelopeClips(sleeve,torso,chest).depth,0);
  }
  assert.equal(fitBowPresentedDrawArm(pose,torso,new THREE.Vector3(-.27,-.34,-.67),localShot,.40,.469,.45),false);
 }finally{rig.dispose();}
});
