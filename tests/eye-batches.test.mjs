import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {EyeBatches} from '../src/eye-batches.ts';
import {WobblerEyes} from '../src/wobbler-eyes.ts';
import {personality,beginDeathFace} from '../src/personality.ts';
const face=(seed,color,closed=false)=>{
 const eye=new WobblerEyes(),style=personality(seed),f={style,age:closed?style.blinkPeriod-style.blinkOffset+.08:style.blinkPeriod-style.blinkOffset+1,x:.4,y:-.3};
 eye.root.visible=true;eye.root.position.set(seed,.2,1);eye.root.rotation.set(.2,.3,.1);eye.root.scale.setScalar(style.head);
 eye.update(f,new THREE.Color(color));return {eye,f};
};
test('exact globe and visible lid variants batch with same geometry, material color and world pose; pupils stay native',()=>{
 const a=face(42,0xe6a28d,true),b=face(43,0xe6a28d,true),batch=new EyeBatches(64);
 const expected=[];for(const {eye} of [a,b]){eye.root.updateMatrixWorld(true);for(const e of eye.eyes)for(const m of [e.globe,e.upper,e.lower])if(m.visible)expected.push({source:m,geometry:m.geometry,color:m.material.color.toArray(),matrix:m.matrixWorld.elements.map(Math.fround)});}
 batch.sync([a.eye,b.eye]);const active=batch.root.children.filter(x=>x.visible);assert.equal(active.length,3);assert.equal(active.reduce((n,x)=>n+x.count,0),expected.length);
 for(const x of expected){assert.equal(x.source.layers.mask,0);const m=active.find(m=>m.geometry===x.geometry&&m.material.color.toArray().every((v,i)=>v===x.color[i]));assert.ok(m);assert.ok(Array.from({length:m.count},(_,i)=>Array.from(m.instanceMatrix.array.slice(i*16,i*16+16))).some(q=>q.every((v,i)=>v===x.matrix[i])));}
 for(const {eye} of [a,b])for(const e of eye.eyes)assert.equal(e.pupil.layers.mask,1);
 batch.enabled=false;batch.sync([a.eye,b.eye]);assert.ok(batch.root.children.every(m=>!m.visible&&m.count===0));for(const x of expected)assert.equal(x.source.layers.mask,1);
});
test('blink, asymmetric death, selection and removal retire old counts and preserve visibility',()=>{
 const a=face(1,0x9abbe1),b=face(2,0xe6a28d),batch=new EyeBatches(64);
 batch.sync([a.eye,b.eye]);assert.equal(batch.root.children.filter(x=>x.visible).length,1);assert.equal(batch.root.children.find(x=>x.visible).count,4);
 beginDeathFace(a.f);a.f.death.age=1;a.eye.update(a.f,new THREE.Color(0xf8dd95));b.eye.root.visible=false;batch.sync([a.eye,b.eye]);
 const visible=a.eye.eyes.flatMap(e=>[e.globe,e.upper,e.lower]).filter(m=>m.visible);
 assert.equal(batch.root.children.filter(x=>x.visible).reduce((n,x)=>n+x.count,0),visible.length);
 assert.ok(b.eye.eyes.every(e=>e.globe.layers.mask===1));a.eye.root.visible=false;batch.sync([a.eye,b.eye]);assert.ok(batch.root.children.every(x=>!x.visible&&x.count===0));
});
