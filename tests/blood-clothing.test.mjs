import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {BloodClothing,CLOTHING_STAIN_CAP,mountClothingSurfaces} from '../src/blood-clothing.ts';
import {RagdollLab,v,rotate,add} from '../src/ragdoll.ts';
await RAPIER.init();

const clad=new THREE.BoxGeometry(.4,.42,.4);
const base=new THREE.BoxGeometry(.4,.42,.3);
const inside={geometry:base,matrix:new THREE.Matrix4()},outside={geometry:clad,matrix:new THREE.Matrix4()};
function receipt(part,kind='blade',damage=20){
 const {p,q}=part.current;
 return {flesh:{part,kind,damage,point:add(p,rotate(v(.02,.015,.15),q)),outward:rotate(v(0,0,1),q)}};
}
function activeVertex(fx,i=0){
 const a=fx.mesh.geometry.getAttribute('position');
 return new THREE.Vector3(a.getX(i),a.getY(i),a.getZ(i));
}

test('clipped mark hits the actual jacket, interpolates with that part and does not add a solver body',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42);
  const fx=new BloodClothing(),part=lab.get('torso',0),counts=[lab.world.bodies.len(),lab.world.colliders.len()];
  const frame=[receipt(part)];
  fx.emitFrame(lab,1,frame,'off',()=>{throw Error('Off must not project');});
  assert.equal(fx.active,0);
  fx.emitFrame(lab,1,frame,'standard',()=>[inside,outside]);
  fx.emitFrame(lab,1,frame,'standard',()=>[inside,outside]);
  assert.equal(fx.active,1);
  fx.sync(lab,1);
  const vertices=fx.mesh.geometry.drawRange.count;
  assert.ok(vertices>0&&vertices<=300);
  const initial=activeVertex(fx);
  assert.ok(Math.abs(initial.z-(part.current.p.z+.20))<.0001,'use actual jacket, not underlying collider');
  for(let i=0;i<vertices;i++){
   const point=activeVertex(fx,i);
   assert.ok(Math.abs(point.z-initial.z)<.0001);
   assert.ok(Math.hypot(point.x-part.current.p.x,point.y-part.current.p.y)<.13);
  }
  part.previous=part.current;
  part.current={p:add(part.previous.p,v(2,0,0)),q:{x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2}};
  fx.sync(lab,.5);
  const local=initial.clone().sub(part.previous.p),q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/4);
  const midpoint=local.applyQuaternion(q).add(part.previous.p).add(new THREE.Vector3(1,0,0));
  assert.ok(activeVertex(fx).distanceTo(midpoint)<.0001);
  assert.deepEqual([lab.world.bodies.len(),lab.world.colliders.len()],counts);
  fx.advance(lab,13.4);fx.sync(lab,1);
  assert.ok(fx.mesh.geometry.getAttribute('stainOpacity').getX(0)<.5);
  fx.advance(lab,1.7);assert.equal(fx.active,0);assert.equal(fx.mesh.visible,false);
 }finally{lab.dispose();}
});

test('rejects faces, incidental hits and recycled rigs; enforces global cap, reduced motion and reset',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42);
  const fx=new BloodClothing(),prior=lab.get('torso',0),use=()=>[outside];
  fx.emitFrame(lab,1,[{},receipt(lab.get('head',0)),receipt(prior,'blunt',14)],'standard',()=>{throw Error('Non-clothing hit');});
  assert.equal(fx.active,0);
  fx.emitFrame(lab,2,[receipt(prior)],'standard',use);
  assert.equal(fx.active,1);
  assert.ok(lab.removeDummy(0));
  assert.equal(lab.addDummyAt(v(0,0,0)),0);
  fx.sync(lab,1);assert.equal(fx.mesh.visible,false);
  fx.advance(lab,1/60);
  fx.emitFrame(lab,3,[receipt(prior)],'standard',()=>{throw Error('Recycled rig');});
  assert.equal(fx.active,0);
  for(let i=1;i<=30;i++)lab.addDummyAt(v(i%7*2,0,Math.floor(i/7)*2));
  for(let i=0;i<=30;i++)fx.emitFrame(lab,4+i,[receipt(lab.get('torso',i))],'standard',use);
  assert.equal(fx.active,CLOTHING_STAIN_CAP);
  fx.emitFrame(lab,45,[],'standard',use,true);assert.equal(fx.active,16);
  fx.clear();assert.equal(fx.active,0);assert.equal(fx.mesh.visible,false);
  const part=lab.get('torso',3);fx.emitFrame(lab,6,[receipt(part)],'low',use);
  lab.sinkingUnits.add(3);fx.advance(lab,1/60);assert.equal(fx.active,0);
 }finally{lab.dispose();}
});

test('surface provider keeps only visible costume-local geometry, not moving gear',()=>{
 const root=new THREE.Group(),mount=new THREE.Group(),gear=new THREE.Group();
 const textile=new THREE.Mesh(clad),weapon=new THREE.Mesh(base);
 root.position.set(6,4,2);mount.position.set(2,3,7);
 root.add(mount);mount.add(textile,gear);gear.add(weapon);textile.position.set(.1,.2,.3);
 const [surface,...rest]=mountClothingSurfaces(mount,gear);
 assert.equal(rest.length,0);assert.equal(surface.geometry,clad);
 const offset=new THREE.Vector3().setFromMatrixPosition(surface.matrix);
 assert.ok(offset.distanceTo(new THREE.Vector3(.1,.2,.3))<1e-8);
});
