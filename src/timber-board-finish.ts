import * as THREE from 'three';
import type {ArenaDecoration} from './arena-layout.ts';

// The approved warm lumber tones, excluding dark hardware, roofs, cloth and plants.
const lumber=new Set([0x94613a,0xa57346,0xb58150,0x885738,0xc18d58]);
export function timberBoardFinish(d:ArenaDecoration,color:THREE.Color,axis:number,sign:number){
 if(d.shape!=='box'||!lumber.has(d.color))return color;
 const {x,y,z}=d.p,{x:sx,y:sy,z:sz}=d.size;
 const longest=sy>sx&&sy>=sz?1:sz>sx?2:0;
 const ratio=Math.max(sx,sy,sz)/Math.max(.0001,Math.min(sx,sy,sz));
 // Vary whole boards and their ends, never individual triangles: clipped
 // faces retain a continuous tone with no visible tessellation diagonals.
 const seed=(Math.imul(Math.round(x*1000),73856093)^Math.imul(Math.round(y*1000),19349663)^Math.imul(Math.round(z*1000),83492791))>>>0;
 const grain=((seed^(seed>>>11))&255)/255-.5;
 const cut=axis===longest&&ratio>2.2;
 const lit=axis===1&&sign===1?.028:0;
 const shade=1+grain*.19+(cut?.09:0)+lit;
 return color.clone().setRGB(color.r*shade*(cut?1.012:1),color.g*shade,color.b*shade*(cut?.97:1));
}
