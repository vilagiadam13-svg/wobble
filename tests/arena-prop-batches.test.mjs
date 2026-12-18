import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {ArenaPropBatches} from '../src/arena-prop-batches.ts';
import {makeArenaProp} from '../src/arena-prop-models.ts';

test('intact arena props share only exact geometry and keep individual pick proxies',()=>{
 const groups=new ArenaPropBatches(),a=makeArenaProp('crate'),b=makeArenaProp('crate'),stone=makeArenaProp('block');
 a.position.set(-2,.4,0);b.position.set(1,.4,0);stone.position.set(3,.4,0);
 for(const x of [a,b,stone])x.updateMatrixWorld(true);
 groups.begin();for(const x of [a,b,stone])groups.instance(x);groups.finish();groups.root.updateMatrixWorld(true);
 assert.equal(groups.root.children.length,1);const [batch]=groups.root.children;
 assert.equal(batch.count,2);assert.equal(batch.geometry,a.geometry);assert.equal(batch.material,a.material);
 assert.ok(batch.castShadow&&batch.receiveShadow);assert.equal(stone.visible,true);
 assert.equal(a.visible,false);assert.equal(b.visible,false);
 const mat=new THREE.Matrix4();batch.getMatrixAt(1,mat);assert.ok(mat.elements.every((x,i)=>Math.abs(x-b.matrix.elements[i])<.00001));
 const ray=new THREE.Raycaster(new THREE.Vector3(-2,.4,3),new THREE.Vector3(0,0,-1));
 assert.equal(ray.intersectObject(a,false)[0]?.object,a);
 groups.begin();groups.instance(a);groups.finish();assert.equal(a.visible,true);assert.equal(batch.count,0);assert.equal(groups.root.children.length,0);
 groups.begin();groups.instance(a);groups.instance(b);groups.finish();assert.equal(groups.root.children[0],batch);
 groups.begin();groups.finish();assert.equal(groups.root.children.length,0);
});
