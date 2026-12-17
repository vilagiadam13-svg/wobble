import {terrainHeight} from './timber-terrain.ts';
import {FRONT_TIMBER,WORKSHOP} from './reference-anchors.ts';
export type TimberBundle={x:number;z:number;length:number;r:number;axis:'x'|'z';count:3|5};
export const TIMBER_BUNDLES:TimberBundle[]=[
 {x:WORKSHOP.x+.7,z:WORKSHOP.z-.25,length:1.35,r:.22,axis:'z',count:5},
 {x:-5.9,z:7.3,length:1.3,r:.22,axis:'z',count:5},
 // Rear storage stays on the yard side of the left stair, outside its rail envelope.
 {x:-4.5,z:-6.4,length:2.4,r:.325,axis:'x',count:3},
 {...FRONT_TIMBER,length:1.25,r:.24,axis:'z',count:5}
];
type Centre={u:number;y:number};
export function timberCentres(b:TimberBundle):Centre[]{
 const {r,length}=b;
 const base=(u:number)=>{let y=-Infinity;for(let i=0;i<=12;i++){const t=length*(i/12-.5);y=Math.max(y,terrainHeight(b.x+(b.axis==='z'?u:t),b.z+(b.axis==='z'?t:u)));}return y+r-.018;};
 const lower=(b.count===3?[-r,r]:[-2*r,0,2*r]).map(u=>({u,y:base(u)}));
 const upper:Centre[]=[];
 // Equal-circle intersection: each top log touches both lower logs even
 // when the underlying terrain gives them different centre heights.
 for(let i=1;i<lower.length;i++){
  const a=lower[i-1],c=lower[i],dx=c.u-a.u,dy=c.y-a.y,d=Math.hypot(dx,dy),h=Math.sqrt(Math.max(0,4*r*r-d*d/4));
  upper.push({u:(a.u+c.u)/2-dy*h/d,y:(a.y+c.y)/2+dx*h/d});
 }
 return [...lower,...upper];
}
export function timberPoint(b:TimberBundle,u:number,y:number,t=0){return {x:b.x+(b.axis==='z'?u:t),y,z:b.z+(b.axis==='z'?t:u)};}
export function timberRope(b:TimberBundle,t:number){
 const centres=timberCentres(b),points:{x:number;y:number;z:number}[]=[],r=b.r+.028;
 // Support points of the exact convex envelope of the circular cross
 // sections. When the supporting log changes, the straight segment is
 // tangent to the two neighbouring circles, not through the wood.
 for(let i=0;i<64;i++){
  const a=i*Math.PI/32,x=Math.cos(a),y=Math.sin(a);
  const c=centres.reduce((p,q)=>p.u*x+p.y*y>q.u*x+q.y*y?p:q);
  points.push(timberPoint(b,c.u+x*r,c.y+y*r,t));
 }
 return points;
}
