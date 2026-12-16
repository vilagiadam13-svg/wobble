import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeLogGeometry,makeArenaProp} from '../src/arena-prop-models.ts';
import {configureArenaSun} from '../src/arena-lighting.ts';
test('log is closed, with flat outward-facing end grain and no raised rings',()=>{
 const g=makeLogGeometry(),p=g.getAttribute('position'),n=g.getAttribute('normal'),c=g.getAttribute('color');
 const edges=new Map(),key=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1e6)).join('/');
 let caps=0;for(let i=0;i<p.count;i+=3){
  for(const [a,b] of [[i,i+1],[i+1,i+2],[i+2,i]]){const k=[key(a),key(b)].sort().join('|');edges.set(k,(edges.get(k)??0)+1);}
  if([i,i+1,i+2].every(j=>p.getY(j)===.5||p.getY(j)===-.5)&&p.getY(i)===p.getY(i+1)&&p.getY(i)===p.getY(i+2)){
   caps++;assert.ok(n.getY(i)*Math.sign(p.getY(i))>.999);
  }
 }
 assert.ok(caps>100);assert.ok([...edges.values()].every(x=>x===2),'watertight trunk with no duplicate or open edges');
 assert.equal(g.boundingBox.min.y,-.5);assert.equal(g.boundingBox.max.y,.5);
 assert.equal(p.count,c.count);assert.ok(p.count<3000);
 const m=makeArenaProp('log');m.updateMatrixWorld(true);
 for(const sign of [-1,1]){
  const ray=new THREE.Raycaster(new THREE.Vector3(.05,sign*2,.03),new THREE.Vector3(0,-sign,0));
  const hit=ray.intersectObject(m)[0];assert.ok(hit);assert.ok(Math.abs(hit.point.y-sign*.5)<1e-6);
 }
 assert.ok(m.castShadow&&m.receiveShadow);
});
test('full fort lies inside the directional shadow frustum on desktop and mobile',()=>{
 for(const coarse of [false,true]){
  const light=new THREE.DirectionalLight();
  configureArenaSun(light,'timber',coarse);
  const c=light.shadow.camera;
  for(const x of [-20,20])for(const y of [0,6])for(const z of [-20,20]){
   const p=new THREE.Vector3(x,y,z).project(c);
   assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<1,JSON.stringify(p));
  }
  assert.equal(light.shadow.mapSize.x,coarse?1024:2048);
 }
});
