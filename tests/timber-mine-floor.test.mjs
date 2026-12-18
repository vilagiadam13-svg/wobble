import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {minePoint,mineThreshold} from '../src/arena-layout.ts';
import {paintGround} from '../src/reference-ground.ts';

test('packed stone fades from the mine mouth into the unchanged terrain color buffer',()=>{
 const points=[[0,0],[.65,1.9],[0,2.7],[0,4.4],[2.2,0],[0,-3]];
 const xyz=points.flatMap(([x,z])=>Object.values(minePoint(x,.4,z)));
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
 const threshold=points.map(([x,z])=>{const p=minePoint(x,0,z);return mineThreshold(p.x,p.z);});
 assert.equal(threshold[0],1);assert.equal(threshold[1],1);
 assert.ok(threshold[2]>.5&&threshold[2]<1);assert.deepEqual(threshold.slice(3),[0,0,0]);
 paintGround(g);
 assert.deepEqual([...g.getAttribute('position').array],xyz.map(Math.fround));
 const color=g.getAttribute('color'),turf=g.getAttribute('timberTurf');
 assert.equal(turf.getX(0),0);assert.equal(turf.getX(1),0);
 assert.ok(color.getX(0)>color.getY(0));
 assert.ok(turf.getX(3)>0||turf.getX(4)>0||turf.getX(5)>0);
});
