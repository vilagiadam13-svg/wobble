import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {mineLanternSpill,minePoint} from '../src/arena-layout.ts';
import {paintGround} from '../src/reference-ground.ts';

const uv=(u,z)=>minePoint(u,0,z);
const weight=(u,z,height)=>{const a=uv(u,z);return mineLanternSpill(a.x,a.z,height);};
test('both mine lanterns make localized, symmetric falloff on the entrance only',()=>{
 for(const side of [-1,1]){
  assert.ok(weight(side*1.325,2.227)>.999);
  const a=weight(side*1.325,3.0),b=weight(side*1.325,3.5);
  assert.ok(a>.8&&a>b&&b>0);
  assert.equal(weight(side*1.325,4.2),0);
 }
 assert.equal(weight(0,2.227),0);
 assert.equal(weight(1.325,-.2),0);
 assert.equal(mineLanternSpill(0,0),0);
 assert.ok(weight(1.325,2.227,1.69)>.999);
 assert.equal(weight(1.325,2.227,3.8),0);
});
test('warm spill paints existing ground vertices without changing positions or topology',()=>{
 const points=[uv(1.325,2.227),uv(-1.325,2.227),uv(0,2.227),uv(1.325,.2)];
 const g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(points.flatMap(p=>[p.x,p.y,p.z]),3));
 try{
  g.setIndex([0,2,1,1,2,3]);const vertex=[...g.attributes.position.array],indices=[...g.index.array];
  paintGround(g);
  assert.deepEqual([...g.attributes.position.array],vertex);
  assert.deepEqual([...g.index.array],indices);
  const colors=g.attributes.color;
  for(const i of [0,1]){assert.ok(colors.getX(i)>colors.getY(i));assert.ok(colors.getX(i)>colors.getX(3));}
 }finally{g.dispose();}
});
