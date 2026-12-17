import * as THREE from 'three';
import type {ArenaDecoration} from './arena-layout.ts';

// The existing Heavy Stone palette is the art reference for environmental stone.
export const HEAVY_STONE_FACETS=[0x87908a,0x929b95,0x737e79,0xa3a9a0,0x818b87,0x6c7774] as const;
export const HEAVY_STONE_UNDERSIDE=0x687470;

// Rock-shaped green foliage and ivy use the same geometry, but are not stone.
export function isTimberStone(d:ArenaDecoration){
 return d.shape==='rock'&&(d.color===0x92908a||d.color===0x858680);
}

// Only vertex colours change. Keep the original triangulation, normals,
// ivy surface and collider hull; no new material or draw call.
export function timberStoneColors(g:THREE.BufferGeometry,seed:number){
 const count=g.getAttribute('position').count;
 if(g.index||count%3!==0)throw Error('Stone finish expects non-indexed triangles');
 const colors=new Float32Array(count*3),c=new THREE.Color();
 for(let i=0;i<count;i+=3){
  const triangle=i/3;
  c.setHex(HEAVY_STONE_FACETS[(triangle+Math.floor(triangle/3)+seed)%HEAVY_STONE_FACETS.length]);
  for(let k=0;k<3;k++){const j=(i+k)*3;colors[j]=c.r;colors[j+1]=c.g;colors[j+2]=c.b;}
 }
 return colors;
}
