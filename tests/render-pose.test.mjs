import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {interpolateRotation} from '../src/render-pose.ts';
test('exactly equal Rapier snapshots remain constant across interpolation alpha',()=>{
 const a={x:.00002354,y:.4949747,z:.000057,w:.8689073};
 // Real float32 solvers can return a quaternion slightly short of unit length.
 const norm=Math.hypot(a.x,a.y,a.z,a.w);for(const k of Object.keys(a))a[k]=Math.fround(a[k]/norm*.99999997);
 const b={...a},out=new THREE.Quaternion(),scratch=new THREE.Quaternion();
 const matrix=new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().copy(b)).elements.slice();
 for(const alpha of [0,.001,.137,.51,.999,1]){
  interpolateRotation(out,a,b,alpha,scratch);assert.deepEqual(out.toArray(),[a.x,a.y,a.z,a.w]);
  assert.deepEqual(new THREE.Matrix4().makeRotationFromQuaternion(out).elements,matrix);
 }
});
test('genuinely moving pose uses the same native Three interpolation, without rounding',()=>{
 const a=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),.37),b=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),.53);
 const out=new THREE.Quaternion(),scratch=new THREE.Quaternion();
 for(const alpha of [0,.125,.5,.875,1]){
  const native=a.clone().slerp(b,alpha);
  assert.deepEqual(interpolateRotation(out,a,b,alpha,scratch).toArray(),native.toArray());
 }
 const tiny=a.clone();tiny.x+=1e-12;
 assert.deepEqual(interpolateRotation(out,a,tiny,.5,scratch).toArray(),a.clone().slerp(tiny,.5).toArray());
});
