import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {writeChangedMatrix,flushChangedMatrices} from '../src/active-instance-upload.ts';
const make=()=>new THREE.InstancedBufferAttribute(new Float32Array(16*8),16);
const matrix=x=>new THREE.Matrix4().makeTranslation(x,0,0).elements;
test('unchanged Float32 representations do not dirty or rewrite matrix rows',()=>{
 const a=make();assert.equal(writeChangedMatrix(a,1,matrix(1.123456789)),true);assert.equal(flushChangedMatrices(a),true);
 assert.equal(a.version,1);assert.deepEqual(a.updateRanges,[{start:16,count:16}]);
 a.clearUpdateRanges();assert.equal(writeChangedMatrix(a,1,matrix(Math.fround(1.123456789))),false);
 assert.equal(flushChangedMatrices(a),false);assert.equal(a.version,1);assert.deepEqual(a.updateRanges,[]);
});
test('multiple dirty rows and repeated syncs preserve unuploaded spans, including shrink/reuse',()=>{
 const a=make();
 writeChangedMatrix(a,5,matrix(4));flushChangedMatrices(a);
 writeChangedMatrix(a,1,matrix(2));flushChangedMatrices(a);
 assert.deepEqual(a.updateRanges,[{start:16,count:80}]);assert.equal(a.version,2);
 // A sync with no changes cannot discard a pending upload.
 assert.equal(flushChangedMatrices(a),false);assert.deepEqual(a.updateRanges,[{start:16,count:80}]);
 a.clearUpdateRanges();writeChangedMatrix(a,5,matrix(9));flushChangedMatrices(a);
 assert.deepEqual(a.updateRanges,[{start:80,count:16}]);assert.equal(a.array[92],9);
});
test('exact signed zero is retained and changed rows match native matrix writing',()=>{
 const a=make(),values=matrix(-0);assert.equal(writeChangedMatrix(a,0,values),true);flushChangedMatrices(a);
 assert.ok(Object.is(a.array[12],-0));const native=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),8);
 native.setMatrixAt(0,new THREE.Matrix4().fromArray(values));
 assert.deepEqual(Array.from(a.array.slice(0,16)),Array.from(native.instanceMatrix.array.slice(0,16)));
});
