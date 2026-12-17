import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {coplanarBoxGeometry} from '../src/coplanar-boxes.ts';
const box=(x,color)=>({shape:'box',p:{x,y:0,z:0},size:{x:2,y:1,z:2},q:{x:0,y:0,z:0,w:1},color});
test('overlapping deck faces are emitted once, with later plank color taking priority',()=>{
 const g=coplanarBoxGeometry([box(0,0x885738),box(1,0xc18d58)]),p=g.getAttribute('position'),n=g.getAttribute('normal'),c=g.getAttribute('color');
 let area=0,painted=0;const top=new THREE.Color(0xc18d58);
 for(let i=0;i<p.count;i+=3)if(n.getY(i)>.99){
  const [a,b,d]=[i,i+1,i+2].map(j=>new THREE.Vector3().fromBufferAttribute(p,j));const A=b.sub(a).cross(d.sub(a)).length()/2;area+=A;if(Math.abs(c.getX(i)-top.r)<1e-6)painted+=A;
 }
 assert.ok(Math.abs(area-6)<1e-5);assert.ok(Math.abs(painted-4)<1e-5);g.dispose();
});
