import type {V,Q} from './ragdoll.ts';
export type CratePanel={p:V;size:V;q:Q;face:number};
const v=(x:number,y:number,z:number):V=>({x,y,z});
const q=(x:number,y:number,z:number,w:number):Q=>({x,y,z,w});
const h=Math.SQRT1_2;
// Six non-overlapping wooden shell panels, local +Z is the exterior.
// Face dimensions are shared by intact art, fragment art and colliders.
export function cratePanels(size:V):CratePanel[]{
 const t=Math.min(size.x,size.y,size.z)*.095;
 const x=size.x,y=size.y,z=size.z;
 return [
 {p:v(0,0,(z-t)/2),size:v(x,y,t),q:q(0,0,0,1),face:0},
 {p:v(0,0,-(z-t)/2),size:v(x,y,t),q:q(0,1,0,0),face:1},
 {p:v((x-t)/2,0,0),size:v(z-2*t,y,t),q:q(0,h,0,h),face:2},
 {p:v(-(x-t)/2,0,0),size:v(z-2*t,y,t),q:q(0,-h,0,h),face:3},
 {p:v(0,(y-t)/2,0),size:v(x-2*t,z-2*t,t),q:q(-h,0,0,h),face:4},
 {p:v(0,-(y-t)/2,0),size:v(x-2*t,z-2*t,t),q:q(h,0,0,h),face:5}
 ];
}
export const panelVolume=(p:CratePanel)=>p.size.x*p.size.y*p.size.z;
// Keep one or two adjacent corners attached according to the scene seed
// and crate serial. Every original panel belongs to exactly one fragment.
export function fractureGroups(seed:number):number[][]{
 let n=seed>>>0;n^=n>>>16;n=Math.imul(n,0x7feb352d);n^=n>>>15;n=Math.imul(n,0x846ca68b);n^=n>>>16;
 const joins=(n>>>0)%3,offset=(n>>>4)&1;
 const pairs=offset?[[0,3],[1,2]]:[[0,2],[1,3]];
 const groups:number[][]=pairs.slice(0,joins),used=new Set(groups.flat());
 for(let i=0;i<6;i++)if(!used.has(i))groups.push([i]);
 return groups;
}
