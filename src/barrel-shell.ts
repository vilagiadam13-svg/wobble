import type {V} from './ragdoll.ts';
import type {CratePanel} from './crate-shell.ts';
export const STAVE_COUNT=12;
const TAU=Math.PI*2;
export const isBarrelLid=(p:CratePanel)=>p.face>=STAVE_COUNT;
// Twelve wooden staves and two circular lids. All geometry is defined in
// body-local metres so broken fragments retain their exact intact shape.
export function barrelPanels(size:V):CratePanel[]{
 const d=size.x,h=size.y,panels:CratePanel[]=[];
 for(let i=0;i<STAVE_COUNT;i++){
  const a=i*TAU/STAVE_COUNT;
  panels.push({face:i,p:{x:Math.sin(a)*d*.43,y:0,z:Math.cos(a)*d*.43},size:{x:d*.252,y:h*.94,z:d*.12},q:{x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)}});
 }
 for(const sign of [-1,1])panels.push({face:sign<0?12:13,p:{x:0,y:sign*h*.484,z:0},size:{x:d*.81,y:h*.032,z:d*.81},q:{x:0,y:0,z:0,w:1}});
 return panels;
}
// Convex tapered stave: slightly narrower and inset at each end, broad
// in the middle. Same vertices feed the visual mesh and Rapier hull.
export function staveVertices(size:V):number[]{
 const {x:w,y:h,z:t}=size,pts:number[]=[];
 for(const [y,s,shift] of [[-h/2,.84,-t*.58],[-h*.34,.96,-t*.15],[h*.34,.96,-t*.15],[h/2,.84,-t*.58]]){
  for(const x of [-1,1])for(const z of [-1,1])pts.push(x*w*s*(z<0?.75:1)/2,y,z*t/2+shift);
 }
 // The central bulge is the widest point.
 for(const x of [-1,1])for(const z of [-1,1])pts.push(x*w*(z<0?.75:1)/2,0,z*t/2);
 return pts;
}
export function barrelFractureGroups(seed:number):number[][]{
 let n=seed>>>0;n^=n>>>16;n=Math.imul(n,0x7feb352d);n^=n>>>15;
 const start=(n>>>0)%STAVE_COUNT,counts=(n&1)?[3,3,3,3]:[4,4,4],groups:number[][]=[];
 let k=start;
 for(const count of counts){groups.push(Array.from({length:count},()=>k++%STAVE_COUNT));}
 groups.push([12],[13]);return groups;
}
