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

test('no-shadow prop batches cull exact off-camera instances and refresh as the camera moves',()=>{
 const groups=new ArenaPropBatches(),sources=Array.from({length:3},()=>makeArenaProp('crate'));
 const camera=new THREE.PerspectiveCamera(42,1,.05,30);
 camera.position.set(0,0,3);camera.lookAt(0,0,0);
 for(const [i,p] of sources.entries()){p.position.x=i===2?18:(i-.5)*.8;p.updateMatrixWorld(true);}
 groups.begin();for(const p of sources)groups.instance(p);
 groups.finish(camera);
 const [batch]=groups.root.children;
 assert.equal(batch.count,2);assert.equal(sources[2].visible,true);
 const upload=batch.instanceMatrix.version;groups.finish(camera);assert.equal(batch.instanceMatrix.version,upload);
 camera.position.x=18;camera.lookAt(18,0,0);groups.finish(camera);
 assert.equal(groups.root.children.length,0);assert.ok(sources.every(p=>p.visible));
 groups.finish();assert.equal(groups.root.children[0].count,3);assert.ok(sources.every(p=>!p.visible));
});

test('moving an intact prop only uploads its own batch until the view changes',()=>{
 const groups=new ArenaPropBatches(),sources=[
  ...Array.from({length:3},()=>makeArenaProp('crate')),
  ...Array.from({length:3},()=>makeArenaProp('block'))
 ];
 const camera=new THREE.PerspectiveCamera(42,1,.05,30);
 camera.position.set(0,0,9);camera.lookAt(0,0,0);
 groups.begin();for(const [i,p] of sources.entries()){p.position.x=(i-2.5)*.8;p.updateMatrixWorld(true);groups.instance(p);}
 groups.finish(camera);
 const [crates,blocks]=groups.root.children,counts=()=>[crates.instanceMatrix.version,blocks.instanceMatrix.version];
 const before=counts();
 sources[4].position.y+=.16;sources[4].updateMatrixWorld(true);groups.moved(sources[4]);groups.finish(camera);
 assert.deepEqual(counts(),[before[0],before[1]+1]);
 const m=new THREE.Matrix4();blocks.getMatrixAt(1,m);assert.ok(Math.abs(m.elements[13]-.16)<1e-6);
 camera.position.y=.2;camera.lookAt(0,0,0);groups.finish(camera);
 assert.deepEqual(counts(),[before[0]+1,before[1]+2]);
 groups.finish();assert.deepEqual(counts(),[before[0]+2,before[1]+3]);
 groups.begin();groups.finish();assert.equal(groups.root.children.length,0);
});
