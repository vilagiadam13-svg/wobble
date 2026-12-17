import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {markActiveInstances} from '../src/active-instance-upload.ts';
test('dirty matrix and color ranges cover the exact active prefix without replacing allocation',()=>{
 for(const size of [16,3]){
  const a=new THREE.InstancedBufferAttribute(new Float32Array(64*size),size),original=a.array;let version=a.version;
  for(const count of [1,32,12,64,2]){
   markActiveInstances(a,count);
   assert.deepEqual(a.updateRanges,[{start:0,count:count*size}]);
   assert.equal(a.version,++version);assert.equal(a.array,original);assert.equal(a.count,64);
  }
  markActiveInstances(a,0);assert.deepEqual(a.updateRanges,[]);assert.equal(a.version,version);
 }
});
test('reject invalid counts instead of uploading an incomplete or out-of-bounds active prefix',()=>{
 const a=new THREE.InstancedBufferAttribute(new Float32Array(4*16),16);
 for(const count of [-1,5,1.5,NaN,Infinity])assert.throws(()=>markActiveInstances(a,count),RangeError);
 assert.equal(a.version,0);assert.deepEqual(a.updateRanges,[]);
});
