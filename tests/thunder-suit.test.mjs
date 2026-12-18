import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeThunderSuitDetail,makeThunderNinjaHead,thunderSuitColor} from '../src/thunder-suit.ts';

test('Thunder techwear has team cloth accents, bare hands and head, and one lightweight batch',()=>{
 for(const team of ['red','blue']){
  assert.equal(thunderSuitColor('head',team),undefined);
  assert.equal(thunderSuitColor('left hand',team),undefined);
  assert.notEqual(thunderSuitColor('torso',team),thunderSuitColor('right foot',team));
 }
 assert.notEqual(thunderSuitColor('torso','red'),thunderSuitColor('torso','blue'));
 const detail=makeThunderSuitDetail(32);
 assert.ok(detail.isInstancedMesh);
 assert.equal(detail.count,0);assert.equal(detail.visible,false);assert.equal(detail.castShadow,false);
 assert.equal(detail.instanceMatrix.count,32);
 const g=detail.geometry,p=g.getAttribute('position');
 assert.ok(p.count/3<=82);assert.ok([...p.array].every(Number.isFinite));
 assert.equal(p.count,g.getAttribute('normal').count);
 assert.equal(p.count,g.getAttribute('color').count);
});

test('fabric ninja wrap covers nose and chin but leaves both physical eye lines open',()=>{
 const m=makeThunderNinjaHead(16),g=m.geometry,r=new THREE.Raycaster(),direct=new THREE.Vector3(0,0,-1);
 assert.ok(g.getAttribute('position').count/3<220);
 const face=new THREE.Mesh(g,m.material);face.updateMatrixWorld(true);
 for(const x of [-.20,.20]){
  r.set(new THREE.Vector3(x,.095,1),direct);
  assert.ok(r.intersectObject(face).every(h=>h.point.z<.24));
 }
 r.set(new THREE.Vector3(0,-.20,1),direct);
 assert.ok(r.intersectObject(face).some(h=>h.point.z>.38));
 assert.equal(m.castShadow,false);
 assert.equal(m.count,0);
});
