import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {makePerformanceRigGeometry,RigRenderTier} from '../src/rig-render-tier.ts';
const count=g=>(g.index?.count??g.attributes.position.count)/3;
test('Performance bodies reduce triangle count while preserving their original dimensions',()=>{
 const low=makePerformanceRigGeometry();
 const base={box:new RoundedBoxGeometry(1,1,1,2,.07),ball:new THREE.SphereGeometry(.5,24,16),capsule:new THREE.CapsuleGeometry(.5,1.5,6,12),cylinder:new THREE.CylinderGeometry(.5,.5,1,16),shoe:new RoundedBoxGeometry(1,1,1,3,.23),joint:new THREE.SphereGeometry(1,12,8)};
 for(const key of Object.keys(base)){
  const hi=base[key],g=low[key];hi.computeBoundingBox();g.computeBoundingBox();
  assert.ok(g.boundingBox.min.distanceTo(hi.boundingBox.min)<.013,key);
  assert.ok(g.boundingBox.max.distanceTo(hi.boundingBox.max)<.013,key);
  assert.ok(count(g)<count(hi),key);
  g.dispose();hi.dispose();
 }
});

test('draw swaps never leave coarse geometry on the actual picking meshes',()=>{
 const material=new THREE.MeshBasicMaterial(),geometry=new THREE.BoxGeometry(),batches={};
 for(const k of ['box','ball','capsule','cylinder','shoe'])batches[k]=new THREE.InstancedMesh(geometry,material,12);
 const joint=new THREE.InstancedMesh(geometry,material,12),meshes=[...Object.values(batches),joint];
 const tier=new RigRenderTier(batches,joint),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
 const exact=()=>meshes.every(m=>m.geometry===geometry),original=meshes.map(m=>m.instanceMatrix);
 const picked=new THREE.Matrix4().makeTranslation(3,4,5);batches.ball.setMatrixAt(0,picked);
 tier.render({render:()=>assert.ok(exact())},scene,camera,false);
 assert.throws(()=>tier.render({render:()=>{assert.ok(!exact());throw Error('interrupted draw');}},scene,camera,true),/interrupted draw/);
 assert.ok(exact());assert.deepEqual(meshes.map(m=>m.instanceMatrix),original);
 const restored=new THREE.Matrix4();batches.ball.getMatrixAt(0,restored);assert.ok(picked.equals(restored));
});
