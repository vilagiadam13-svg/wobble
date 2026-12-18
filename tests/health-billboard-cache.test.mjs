import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {HealthBillboards} from '../src/health-billboards.ts';
test('parked health bars skip uploads; injury changes only fill and camera rotation updates both matrices',()=>{
 const bars=new HealthBillboards(new THREE.Scene(),4),q=new THREE.Quaternion(),m=new THREE.Matrix4();
 const health=[100,80,40],colors=[0x6399df,0xe37561,0xe37561];
 const frames=()=>[bars.back.instanceMatrix.version,bars.fill.instanceMatrix.version,bars.fill.instanceColor.version];
 const update=(angle=0)=>{
  bars.setHealth(health);bars.begin();
  for(let i=0;i<3;i++)bars.anchor(i,new THREE.Vector3(i-1,2.4,i+1),.2,colors[i]);
  q.setFromAxisAngle(new THREE.Vector3(0,1,0),angle);bars.sync(q);
 };
 update();const old=frames(),pending=bars.fill.instanceMatrix.updateRanges.map(x=>({...x}));
 update();assert.deepEqual(frames(),old);assert.deepEqual(bars.fill.instanceMatrix.updateRanges,pending);
 health[1]=65;update();assert.deepEqual(frames(),[old[0],old[1]+1,old[2]]);
 colors[0]=0xff6633;update();assert.deepEqual(frames(),[old[0],old[1]+1,old[2]+1]);
 update(.7);assert.deepEqual(frames(),[old[0]+1,old[1]+2,old[2]+1]);
 bars.back.getMatrixAt(1,m);const expected=new THREE.Matrix4().compose(new THREE.Vector3(0,2.6,2),q,new THREE.Vector3(1,1,1));
 assert.ok(m.elements.every((x,i)=>Math.abs(x-expected.elements[i])<.000001));
 health[1]=0;update(.7);assert.equal(bars.back.count,2);bars.back.getMatrixAt(1,m);assert.equal(m.elements[12],1);
 health[1]=65;update(.7);assert.equal(bars.back.count,3);bars.back.getMatrixAt(2,m);assert.equal(m.elements[12],1);
 assert.ok(bars.fill.instanceColor.updateRanges.some(r=>r.count===9));
});
