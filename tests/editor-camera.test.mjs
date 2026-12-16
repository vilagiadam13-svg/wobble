import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {lookTarget,cameraMove} from '../src/editor-camera.ts';
test('right-drag rotates the viewing direction without moving the camera',()=>{
 const c=new THREE.PerspectiveCamera();c.position.set(0,10,10);const t=new THREE.Vector3();c.lookAt(t);
 const a=lookTarget(c,t,100,0);assert.ok(Math.abs(a.x)>1);assert.deepEqual(c.position.toArray(),[0,10,10]);assert.ok(Math.abs(a.distanceTo(c.position)-t.distanceTo(c.position))<1e-8);
});
test('editor travel is camera-relative, normalized, zoom-aware and boostable',()=>{
 const c=new THREE.PerspectiveCamera();c.position.set(0,10,10);const t=new THREE.Vector3();c.lookAt(t);
 const w=cameraMove(c,t,new Set(['KeyW']),.1),diag=cameraMove(c,t,new Set(['KeyW','KeyD']),.1),fast=cameraMove(c,t,new Set(['KeyW','ShiftLeft']),.1);
 assert.ok(w.z<0&&Math.abs(w.y)<1e-8);assert.ok(diag.x>0);assert.ok(Math.abs(w.length()-diag.length())<1e-8);assert.ok(Math.abs(fast.length()/w.length()-2.5)<1e-8);
});
