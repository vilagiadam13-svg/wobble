import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {TIMBER} from '../src/arena-layout.ts';
import {terrainMeshData,terrainHeight,creekCenter,creekWidthScale,CROSSINGS,waterMeshData} from '../src/timber-terrain.ts';
test('reference creek varies in width with ordered terrain rows and fixed bridge sections',()=>{
 const td=terrainMeshData(),n=41;
 for(let i=0;i<n;i++)for(let row=1;row<9;row++)assert.ok(td.vertices[(row*n+i)*3+2]>td.vertices[((row-1)*n+i)*3+2]);
 for(const x of CROSSINGS)assert.equal(creekWidthScale(x),1);
 assert.ok(Math.max(...Array.from({length:41},(_,i)=>creekWidthScale(i-20)))-Math.min(...Array.from({length:41},(_,i)=>creekWidthScale(i-20)))>.15);
 const water=waterMeshData();for(let i=0;i<n;i++){const x=i-20;assert.ok(Math.abs((water.vertices[i*6+2]+water.vertices[i*6+5])/2-creekCenter(x))<.00001);}
});
test('waterfall, wheel, foreground fence and forest framing occupy reference zones',()=>{
 const d=TIMBER.decor;
 assert.ok(d.some(p=>p.shape==='box'&&p.p.x<-18&&p.color===0x70adb7&&p.size.y>2.5));
 assert.ok(d.some(p=>p.shape==='cylinder'&&p.p.x<-18&&p.size.x===2.35&&p.p.y>1));
 assert.ok(TIMBER.blocks.filter(p=>p.p.z>16&&p.size.y===1.24).length>=9);
 assert.ok(d.filter(p=>p.shape==='cone'&&p.p.z>18&&p.size.y>2.8).length>=18);
});
