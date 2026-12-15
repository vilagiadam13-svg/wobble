import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {TIMBER,LOG_TRAP} from '../src/arena-layout.ts';
import {creekCenter,terrainHeight,terrainMeshData,waterMeshData,CROSSINGS} from '../src/timber-terrain.ts';
test('reference blockout has two main towers, angled walls, connected wings and a central rock landmark',()=>{
 const b=TIMBER.blocks;
 for(const x of [-7.3,7.3])assert.ok(b.some(p=>p.walkable&&p.p.x===x&&p.p.z===-12.1&&Math.abs(p.p.y-3.12)<.001));
 assert.ok(b.filter(p=>Math.abs(p.q.y)>.05&&p.size.y>3&&p.size.x===.55).length>=4);
 assert.ok(b.filter(p=>p.walkable&&Math.abs(p.p.y-3.12)<.001).length>=6);
 assert.ok(TIMBER.decor.filter(p=>p.shape==='rock'&&Math.abs(p.p.x)<4&&p.p.z>1&&p.p.z<5).length>=5);
 assert.equal(LOG_TRAP.mass,250);
 assert.ok(TIMBER.decor.filter(p=>p.shape==='cone'&&p.size.y>2&&Math.abs(p.p.x)>20).length>70);
});
test('curved creek geometry and numerical height agree at actual triangle intersections',()=>{
 assert.ok(creekCenter(-20)<creekCenter(-10)-3);assert.ok(creekCenter(15)>creekCenter(0)+1);
 const data=terrainMeshData(),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(data.vertices,3));g.setIndex(new THREE.BufferAttribute(data.indices,1));
 const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));m.updateMatrixWorld(true);
 for(let i=0;i<120;i++){
  const x=-19.8+(i*7.138)%39.6,z=8.02+(i*3.721)%11.95;
  const h=new THREE.Raycaster(new THREE.Vector3(x,10,z),new THREE.Vector3(0,-1,0)).intersectObject(m)[0];
  assert.ok(h);assert.ok(Math.abs(h.point.y-terrainHeight(x,z))<.0001,JSON.stringify({x,z,actual:h.point.y,expected:terrainHeight(x,z)}));
 }
 for(const x of CROSSINGS)assert.ok(Math.abs(creekCenter(x)-15)<.01);
 const water=waterMeshData();assert.ok(water.vertices.length>200);assert.ok(water.indices.length>200);
});
