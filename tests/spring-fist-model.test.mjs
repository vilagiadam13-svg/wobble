import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeSpringFist} from '../src/spring-fist-model.ts';

test('Spring Fist bandage X follows the real faceted glove surface',()=>{
 const {glove}=makeSpringFist();
 const patch=glove.getObjectByName('glove-bandage-x'),knuckles=glove.getObjectByName('glove-knuckles');
 assert.ok(patch&&knuckles);
 assert.equal(patch.children.length,2);
 glove.updateMatrixWorld(true);
 const normal=new THREE.Vector3(.8,.26,.7).normalize(),ray=new THREE.Raycaster();
 for(const [index,strip] of patch.children.entries()){
  const verts=strip.geometry.getAttribute('position');
  assert.ok(verts.count>40);
  for(let i=0;i<verts.count;i++){
   const p=new THREE.Vector3().fromBufferAttribute(verts,i);
   ray.set(p.clone().addScaledVector(normal,.08),normal.clone().negate());
   const surface=ray.intersectObject(knuckles,false)[0];
   assert.ok(surface,'all patch vertices project onto the glove');
   const gap=p.clone().sub(surface.point).dot(normal);
   assert.ok(Math.abs(gap-(.002+index*.0012))<.0001,'strip must hug the surface');
  }
  assert.ok(new THREE.Vector3().fromBufferAttribute(strip.geometry.getAttribute('normal'),0).dot(normal)>0,'outward-facing strip');
 }
});
