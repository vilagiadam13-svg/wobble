import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {HealthBillboards} from '../src/health-billboards.ts';
test('health batch matches camera billboard size, left anchoring, colors, and active order',()=>{
 const scene=new THREE.Scene(),bars=new HealthBillboards(scene,16),position=new THREE.Vector3(1,2,3);
 const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),1.2);
 bars.setHealth([100,50,0]);bars.begin();
 bars.anchor(0,position,1,0xd55444);bars.anchor(1,position,1.5,0x367dd5);bars.anchor(2,position,2,0xd55444);
 bars.sync(q);assert.equal(scene.children.length,2);
 assert.equal(bars.back.count,2);assert.equal(bars.fill.count,2);
 assert.equal(bars.back.renderOrder,10);assert.equal(bars.fill.renderOrder,11);assert.ok(!bars.fill.material.depthTest&&!bars.fill.material.depthWrite);
 const m=new THREE.Matrix4(),p=new THREE.Vector3(),r=new THREE.Quaternion(),s=new THREE.Vector3();
 bars.fill.getMatrixAt(1,m);m.decompose(p,r,s);
 assert.ok(Math.abs(s.x-.5)<1e-6&&Math.abs(q.dot(r))>.999999);
 assert.ok(p.distanceTo(new THREE.Vector3(1,3.5,3).add(new THREE.Vector3(-.18,0,.002).applyQuaternion(q)))<.000001);
 const c=new THREE.Color();bars.fill.getColorAt(1,c);assert.equal(c.getHex(),0x367dd5);
 bars.begin();bars.sync(q);assert.equal(bars.back.count,0);assert.equal(bars.fill.count,0);
});
