import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeThunderBat,ThunderShellBatch} from '../src/thunder-bat-model.ts';

test('immutable bat shells batch without affecting charge materials, picks or the shadow path',()=>{
 const batch=new ThunderShellBatch(4),a=makeThunderBat(),b=makeThunderBat();
 const camera=new THREE.PerspectiveCamera(42,1,.05,30);camera.position.z=5;camera.updateMatrixWorld(true);
 a.group.position.set(-.42,-.45,.1);a.group.rotateZ(.24);b.group.position.set(.56,-.39,.2);b.group.rotateZ(-.35);
 for(const x of [a,b]){batch.register(x);x.group.updateMatrixWorld(true);}
 a.update(0);b.update(1);
 const dynamic=m=>m.name.startsWith('charge')||m.name==='tip';
 const charges=()=>[a,b].map(x=>x.group.children.filter(dynamic).map(m=>[m.visible,m.material.color.getHex(),m.material.emissiveIntensity]));
 const originals=charges();
 batch.sync(camera,false);
 for(const x of [a,b])assert.ok(x.group.children.filter(m=>!dynamic(m)).every(m=>!m.visible));
 for(const draw of batch.root.children){
  assert.equal(draw.count,2);const name=draw.name.split(':')[1];
  for(const [i,x] of [a,b].entries()){
   const source=x.group.children.find(m=>m.name===name),matrix=new THREE.Matrix4();
   draw.getMatrixAt(i,matrix);assert.deepEqual(matrix.elements,source.matrixWorld.elements.map(Math.fround));
   assert.equal(draw.geometry,source.geometry);assert.equal(draw.material,source.material);
  }
 }
 const versions=batch.root.children.map(m=>m.instanceMatrix.version);
 batch.sync(camera,false);assert.deepEqual(batch.root.children.map(m=>m.instanceMatrix.version),versions);
 assert.deepEqual(charges(),originals);
 // A visible bat group still exposes its original triangles to the
 // regular raycaster, even when the proxies don't submit to the renderer.
 const proxy=a.group.children.find(o=>o.name==='grip'),world=proxy.localToWorld(new THREE.Vector3(0,.01,0));
 const ray=new THREE.Raycaster(new THREE.Vector3(world.x,world.y,5),new THREE.Vector3(0,0,-1));
 assert.ok(ray.intersectObject(a.group,true).some(hit=>hit.object===proxy));
 batch.sync(camera,true);
 assert.ok(batch.root.children.every(m=>!m.visible&&m.count===0));
 for(const x of [a,b])assert.ok(x.group.children.every(m=>m.visible));
 assert.deepEqual(charges(),originals);
 batch.sync(camera,false);
 b.group.position.x=30;b.group.updateMatrixWorld(true);batch.sync(camera,false);
 assert.ok(batch.root.children.every(m=>m.count===1));a.group.visible=false;batch.sync(camera,false);
 assert.ok(batch.root.children.every(m=>!m.visible&&m.count===0));
});
