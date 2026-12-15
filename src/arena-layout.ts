import type {V,Q} from './ragdoll.ts';
import {CROSSINGS,BRIDGE_WIDTH} from './timber-terrain.ts';
export type ArenaId='grid'|'timber';
export type ArenaBlock={p:V;size:V;q:Q;walkable:boolean;bridge?:boolean};
export type ArenaDecoration={shape:'box'|'cylinder'|'cone';p:V;size:V;q:Q;color:number};
const v=(x:number,y:number,z:number):V=>({x,y,z});
const identity={x:0,y:0,z:0,w:1};
const pitch=(a:number):Q=>({x:Math.sin(a/2),y:0,z:0,w:Math.cos(a/2)});
const yaw=(a:number):Q=>({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)});
export const TIMBER_HALF=20;
export const arenaHalf=(arena:ArenaId)=>arena==='timber'?TIMBER_HALF:12;
export const LOG_TRAP={angle:.60,length:5.8,width:3.85,p:v(9,1.80,-5.1),stackOffset:-1.64,radius:.39,logLength:3.30,mass:250};
// Close-packed triangular stack in ramp coordinates. Upper logs sit in
// the valleys of the lower row, with a small solver clearance.
export function logCentres(){
 const {angle,p,radius}=LOG_TRAP,c=Math.cos(angle),s=Math.sin(angle),spacing=2*radius+.008;
 return [[-spacing,0],[0,0],[spacing,0],[-spacing/2,spacing*Math.sqrt(3)/2],[spacing/2,spacing*Math.sqrt(3)/2]].map(([t,h])=>{
  const n=.12+radius+h,u=t+LOG_TRAP.stackOffset;return v(p.x,p.y-u*s+n*c,p.z+u*c+n*s);
 });
}
export function timberLayout(){
 const blocks:ArenaBlock[]=[],decor:ArenaDecoration[]=[];
 const wood=[0x94613a,0xa57346,0xb58150,0x885738,0xc18d58],dark=0x60412b,roof=0x75462f;
 const visual=(shape:ArenaDecoration['shape'],p:V,size:V,color:number,q=identity)=>decor.push({shape,p,size,color,q});
 const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,q=identity)=>visual('box',v(x,y,z),v(w,h,d),c,q);
 const collider=(p:V,size:V,walkable=false,q=identity)=>blocks.push({p,size,q,walkable});
 // Continuous simple wall colliders; the individual pointed timbers are visual only.
 for(const side of [-1,1]){
  collider(v(side*17,1.35,-4.5),v(.54,2.7,22));
  for(let i=0;i<37;i++){const z=-15.3+i*.6,h=2.5+.13*Math.sin(i*3.1);
   visual('cylinder',v(side*17,h/2,z),v(.62,h,.62),wood[i%5]);
   visual('cone',v(side*17,h+.28,z),v(.64,.56,.64),wood[i%5]);
  }
  for(const y of [.65,1.85])box(side*16.67,y,-4.5,.19,.23,22,dark);
 }
 for(let i=0;i<57;i++){const x=-16.8+i*.6,h=2.7+.13*Math.cos(i*2.7);
  visual('cylinder',v(x,h/2,-15.5),v(.62,h,.62),wood[(i+2)%5]);
  visual('cone',v(x,h+.28,-15.5),v(.64,.56,.64),wood[(i+2)%5]);
 }
 collider(v(0,1.4,-15.5),v(34.6,2.8,.56));
 for(const y of [.7,1.9])box(0,y,-15.15,34.6,.24,.20,dark);
 // The front remains open toward the stream and workshop area.
 // Two timber watchtowers and a rear fighting deck. Solid support volumes
 // keep the prototype's planar AI out of unfinished elevated routes.
 for(const s of [-1,1]){
  const x=s*12.2,z=-13.1;
  collider(v(x,1.13,z),v(3.35,2.26,3.55));
  for(const dx of [-1.48,1.48])for(const dz of [-1.52,1.52]){
   box(x+dx,2.35,z+dz,.26,4.7,.26,dark);
   box(x+dx,.18,z+dz,.48,.36,.48,0x91806a);
  }
  for(let i=0;i<10;i++)box(x-1.5+i*.33,2.27,z,.31,.24,3.6,wood[i%5]);
  for(let i=0;i<9;i++)box(x-1.45+i*.36,1.03,z+1.57,.34,2.08,.17,wood[(i+1)%5]);
  for(const y of [.38,1.87,2.93]){
   box(x,y,z+1.73,3.5,.20,.22,dark);box(x,y,z-1.73,3.5,.20,.22,dark);
  }
  for(const dx of [-1.65,1.65])box(x+dx,2.93,z,.19,.18,3.5,dark);
  // Four-sided peaked roof, carved beam ends and team-colored cloth.
  visual('cone',v(x,4.95,z),v(4.35,1.65,4.35),roof,yaw(Math.PI/4));
  box(x,4.17,z,3.95,.22,3.95,dark);
  const c=s<0?0xc64e43:0x427fc2;
  box(x,3.42,z+1.88,.83,1.18,.055,c);box(x,3.98,z+1.94,1.05,.10,.10,0xc5a064);
  box(x,2.96,z+1.92,.76,.08,.07,0xd1ae70);
 }
 // Closed central gate, cross braces and iron fittings.
 for(let i=0;i<12;i++)box(-2.2+i*.4,1.50,-15.05,.38,3,.18,wood[(i+2)%5]);
 box(0,.65,-14.87,4.8,.24,.18,dark);box(0,2.35,-14.87,4.8,.24,.18,dark);
 for(const x of [-2.55,2.55])box(x,1.78,-14.87,.37,3.56,.45,dark);
 box(0,3.26,-14.86,5.55,.40,.48,dark);
 // Low timber ramp for the log trap: the released logs roll into the yard.
 const {angle,length,width,p}=LOG_TRAP;
 const ramp={p,size:v(width,.24,length),q:pitch(angle),walkable:true};
 blocks.push(ramp);
 for(let i=0;i<23;i++){const z=(i-11)*length/23;box(p.x,p.y-Math.sin(angle)*z,p.z+Math.cos(angle)*z,width,.24,length/23-.002,wood[i%5],ramp.q);}
 // Continuous underside beams and posts meet the actual inclined underside.
 const c=Math.cos(angle),sn=Math.sin(angle);
 for(const x of [-1.56,1.56]){
  const beam=v(p.x+x,p.y-.22*c,p.z-.22*sn);
  box(beam.x,beam.y,beam.z,.22,.20,length,dark,ramp.q);
  for(const t of [-2.62,-1.30,0,1.32,2.4]){
   const z=p.z+t*c-.32*sn,top=p.y-t*sn-.32*c;
   if(top>.10){box(p.x+x,top/2,z,.30,top,.34,dark);collider(v(p.x+x,top/2,z),v(.30,top,.34));}
  }
 }
 // Side platforms: continuous 2.26m deck level, connected ramp lanes.
 // Placeholder structures use actual collision volumes; no final art.
 const block=(p:V,size:V,color:number,walkable=false,q=identity)=>{collider(p,size,walkable,q);visual('box',p,size,color,q);};
 for(const side of [-1,1]){
  const x=side*14.75;
  block(v(x,1.16,-4.4),v(3,2.32,14.4),wood[1],true);
  for(let i=0;i<44;i++)box(x,2.29,-11.45+i*.32,3.08,.12,.30,wood[i%5]);
  // Rear connector meets the existing watchtower floor.
  block(v(side*13.85,2.13,-11.95),v(3.2,.26,2.6),wood[2],true);
  const a=Math.atan2(2.32,5.4),len=Math.hypot(2.32,5.4);
  block(v(x,1.06,5.5),v(3,.22,len),wood[2],true,pitch(a));
  for(let i=0;i<17;i++){const t=(i-8)*len/17;box(x,1.06+.16*Math.cos(a)-Math.sin(a)*t,5.5+.16*Math.sin(a)+Math.cos(a)*t,3.05,.10,len/17-.015,wood[i%5],pitch(a));}
  // Smaller forward lookout footprint, intentionally simple.
  block(v(side*17.65,1.55,7.1),v(2.5,3.1,2.5),dark,true);
  box(side*17.65,4.0,7.1,2.9,.25,2.9,wood[2]);
  visual('cone',v(side*17.65,4.65,7.1),v(3.3,1.15,3.3),roof,yaw(Math.PI/4));
 }
 // Central rock cover: deliberately asymmetric, open routes both sides.
 for(const [x,z,w,h,d] of [[-3.9,2.3,2.2,1.7,2],[-5.0,1.1,1.5,2.5,1.6],[-3.4,3.8,1.45,.85,1.4],[5.3,8.4,2.1,1.35,1.8]])
  block(v(x,h/2,z),v(w,h,d),0x8c9190);
 // Physical bridge decks span the cut channel. Small smooth approaches
 // meet flat banks. The underside is open; no invisible solid river fill.
 for(const x of CROSSINGS){
  const bridge=(p:V,size:V,q=identity)=>{
   blocks.push({p,size,q,walkable:true,bridge:true});visual('box',p,size,wood[1],q);
  };
  bridge(v(x,-.025,15),v(BRIDGE_WIDTH,.21,5.2));
  for(let i=0;i<20;i++)box(x,.086,12.53+i*.26,BRIDGE_WIDTH,.012,.25,wood[i%5]);
  const a=Math.atan2(.08,.75),len=Math.hypot(.08,.75);
  for(const z of [12.025,17.975])bridge(v(x,-.06,z),v(BRIDGE_WIDTH,.20,len),pitch(z<15?-a:a));
  for(const dx of [-1.4,1.4])box(x+dx,-.20,15,.20,.16,5.3,dark);
 }
 // Workshop, camp, and mine entrance reserved volumes.
 for(const x of [-16,-12.6])for(const z of [8.8,11.8])block(v(x,1.5,z),v(.30,3,.30),dark);
 box(-14.3,3.1,10.3,4.2,.30,3.8,roof);
 for(const x of [10.5,14])for(const z of [9.5,12])block(v(x,1.15,z),v(.18,2.3,.18),dark);
 box(12.25,2.45,10.75,4.1,.20,3.2,0xa54e3e);
 block(v(17.6,1.5,-11),v(3.3,3,4),0x777e7a);
 box(16.0,1.2,-9.8,1.1,2.4,.16,dark);
 // Simple tree silhouettes and outer rock masses establish the forest boundary.
 // Keep background vegetation non-colliding until the dedicated foliage pass.
 for(let i=0;i<36;i++){
  const side=i<12?-1:i<24?1:0,j=i%12,x=side?side*(18.9+.35*Math.sin(j*2.3)):-18.5+j*3.35,z=side?-17+j*3.15:-18.6;
  const h=4.2+.65*Math.sin(i*1.9);
  visual('cylinder',v(x,h*.22,z),v(.42,h*.44,.42),dark);
  for(let k=0;k<3;k++)visual('cone',v(x,h*(.45+k*.22),z),v(2.5-k*.52,h*.60,2.5-k*.52),[0x557c48,0x648e50,0x779a57][k]);
 }
 for(let i=0;i<74;i++){
  const t=i*2.399963,x=Math.sin(t)*(4+(i%12)*1.12),z=Math.cos(t)*(4+(i%11)*1.15);
  if(z>12.5)continue;
  visual('cylinder',v(x,.008,z),v(.7+(i%4)*.43,.012,.4+(i%5)*.24),i%3===0?0xc6a67c:0xd9b78c,yaw(t));
 }
 return {blocks,decor};
}
export const TIMBER=timberLayout();
export function arenaPlacementBlocked(arena:ArenaId,point:V,radius:number){
 if(arena==='grid')return false;
 for(const b of TIMBER.blocks){const dx=Math.max(0,Math.abs(point.x-b.p.x)-b.size.x/2),dz=Math.max(0,Math.abs(point.z-b.p.z)-b.size.z/2);if(Math.hypot(dx,dz)<radius+.06)return true;}
 return false;
}
