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

test('Spring housing combines equal materials without sharing object or readiness state',()=>{
 const first=makeSpringFist(),next=makeSpringFist();
 const triangles=m=>(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3;
 for(const [name,count,shadow] of [['spring-painted-sides',216,true],['spring-dark-frame',324,true],['spring-readiness-stars',72,false]]){
  const firstMesh=first.housing.getObjectByName(name),nextMesh=next.housing.getObjectByName(name);
  assert.ok(firstMesh&&nextMesh);
  assert.notEqual(firstMesh,nextMesh);assert.equal(firstMesh.geometry,nextMesh.geometry);
  assert.equal(triangles(firstMesh),count);assert.equal(firstMesh.castShadow,shadow);
 }
 const firstStars=first.housing.getObjectByName('spring-readiness-stars'),nextStars=next.housing.getObjectByName('spring-readiness-stars');
 const firstEnamel=first.housing.getObjectByName('spring-ready-enamel'),nextEnamel=next.housing.getObjectByName('spring-ready-enamel');
 first.showReady(true);next.showReady(false);
 assert.notEqual(firstStars.material,nextStars.material);
 assert.notEqual(firstEnamel.material,nextEnamel.material);
 assert.equal(firstStars.material.color.getHex(),0xf9bd38);
 assert.equal(nextStars.material.color.getHex(),0x8e7147);
});
