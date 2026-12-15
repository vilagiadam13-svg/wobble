import type {V,Q} from './ragdoll.ts';
export type ArenaId='grid'|'timber';
export type ArenaBlock={p:V;size:V;q:Q;walkable:boolean};
export type ArenaDecoration={shape:'box'|'cylinder'|'cone';p:V;size:V;q:Q;color:number};
const v=(x:number,y:number,z:number):V=>({x,y,z});
const identity={x:0,y:0,z:0,w:1};
const pitch=(a:number):Q=>({x:Math.sin(a/2),y:0,z:0,w:Math.cos(a/2)});
const yaw=(a:number):Q=>({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)});
export const LOG_TRAP={angle:.52,length:4,width:3.85,p:v(0,1.10,-5.7),radius:.39,logLength:3.30,mass:50};
export const RAM_TRAP={pivot:v(4.4,4,.65),length:2.6,angle:-1.05,size:v(2.85,.75,.75),mass:78,lever:v(2.4,.53,1.45)};
export const LOG_LEVER=v(2.45,.53,-4.75);
export function logCentres(){
 const {angle,p,radius}=LOG_TRAP,c=Math.cos(angle),s=Math.sin(angle);
 return [-1.43,-.55,.33].map(t=>v(p.x,p.y-t*s+(.12+radius)*c,p.z+t*c+(.12+radius)*s));
}
export function timberLayout(){
 const blocks:ArenaBlock[]=[],decor:ArenaDecoration[]=[];
 const wood=[0x94613a,0xa57346,0xb58150,0x885738,0xc18d58],dark=0x60412b,roof=0x75462f;
 const visual=(shape:ArenaDecoration['shape'],p:V,size:V,color:number,q=identity)=>decor.push({shape,p,size,color,q});
 const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,q=identity)=>visual('box',v(x,y,z),v(w,h,d),c,q);
 const collider=(p:V,size:V,walkable=false,q=identity)=>blocks.push({p,size,q,walkable});
 // Continuous simple wall colliders; the individual pointed timbers are visual only.
 for(const side of [-1,1]){
  collider(v(side*10.6,1.35,0),v(.54,2.7,21.6));
  for(let i=0;i<36;i++){const z=-10.5+i*.6,h=2.5+.13*Math.sin(i*3.1);
   visual('cylinder',v(side*10.6,h/2,z),v(.62,h,.62),wood[i%5]);
   visual('cone',v(side*10.6,h+.28,z),v(.64,.56,.64),wood[i%5]);
  }
  for(const y of [.65,1.85])box(side*10.27,y,0,.19,.23,21.6,dark);
 }
 for(let i=0;i<36;i++){const x=-10.5+i*.6,h=2.7+.13*Math.cos(i*2.7);
  visual('cylinder',v(x,h/2,-10.65),v(.62,h,.62),wood[(i+2)%5]);
  visual('cone',v(x,h+.28,-10.65),v(.64,.56,.64),wood[(i+2)%5]);
 }
 collider(v(0,1.4,-10.65),v(21.6,2.8,.56));
 for(const y of [.7,1.9])box(0,y,-10.3,21.6,.24,.20,dark);
 // Low front fence leaves the battle readable from the default camera.
 collider(v(0,.48,10.65),v(21.6,.96,.48));
 for(let i=0;i<36;i++){const x=-10.5+i*.6;visual('cylinder',v(x,.48,10.65),v(.54,.96,.54),wood[i%5]);visual('cone',v(x,1.11,10.65),v(.55,.30,.55),wood[i%5]);}
 box(0,.58,10.34,21.6,.18,.18,dark);
 // Two timber watchtowers and a rear fighting deck. Solid support volumes
 // keep the prototype's planar AI out of unfinished elevated routes.
 for(const s of [-1,1]){
  const x=s*8.15,z=-8.5;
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
 for(let i=0;i<12;i++)box(-2.2+i*.4,1.50,-10.20,.38,3,.18,wood[(i+2)%5]);
 box(0,.65,-10.02,4.8,.24,.18,dark);box(0,2.35,-10.02,4.8,.24,.18,dark);
 for(const x of [-2.55,2.55])box(x,1.78,-10.02,.37,3.56,.45,dark);
 box(0,3.26,-10.01,5.55,.40,.48,dark);
 // Low timber ramp for the log trap: the released logs roll into the yard.
 const {angle,length,width,p}=LOG_TRAP;
 const ramp={p,size:v(width,.24,length),q:pitch(angle),walkable:true};
 blocks.push(ramp);
 for(let i=0;i<16;i++){const z=(i-7.5)*length/16;box(0,p.y-Math.sin(angle)*z,p.z+Math.cos(angle)*z,width,.24,length/16-.012,wood[i%5],ramp.q);}
 for(const x of [-1.72,1.72]){box(x,p.y-.16,p.z,.18,.25,length,dark,ramp.q);box(x,.65,p.z-1.30,.26,1.3,.30,dark);}
 // Open A-frame for the suspended ram. Only the posts and beam collide.
 const pivot=RAM_TRAP.pivot;
 for(const x of [pivot.x-1.82,pivot.x+1.82]){
  collider(v(x,2,pivot.z),v(.26,4,.32));box(x,2,pivot.z,.26,4,.32,dark);
  box(x,.15,pivot.z,.50,.30,.55,0x928171);
  for(const z of [-.9,.9])box(x,.85,pivot.z+z*.5,.20,1.9,.20,wood[1],pitch(z*.45));
 }
 collider(v(pivot.x,pivot.y+.13,pivot.z),v(4.05,.26,.38));
 box(pivot.x,pivot.y+.13,pivot.z,4.05,.26,.38,dark);
 for(const l of [LOG_LEVER,RAM_TRAP.lever])box(l.x,.07,l.z,.50,.14,.56,0x75634d);
 // Raised side decks behind solid retaining walls, reserved for later
 // multi-level pathfinding; the arena proper stays open and navigable.
 for(const s of [-1,1]){
  const x=s*9.15;
  collider(v(x,.63,-2.5),v(2.4,1.26,7.7));
  for(let i=0;i<24;i++)box(x,1.24,-6.2+i*.32,2.5,.18,.30,wood[i%5]);
  for(let i=0;i<8;i++){const z=-6+i;box(x-s*1.17,.54,z,.23,1.08,.22,dark);}
  box(x-s*1.18,1.60,-2.5,.14,.14,7.7,dark);
 }
 // Ground accents: irregular flat dusty patches and small grass tufts at edges.
 for(let i=0;i<60;i++){
  const t=i*2.399963,x=Math.sin(t)*(3+(i%9)*.74),z=Math.cos(t)*(3+(i%8)*.72);
  visual('cylinder',v(x,.008,z),v(.40+(i%4)*.26,.012,.22+(i%5)*.11),i%3===0?0xcba778:0xd9b78c,yaw(t));
 }
 for(let i=0;i<28;i++){const x=(i%2?1:-1)*(9.5+.3*Math.sin(i)),z=-9+(i%14)*1.3;
  for(let j=0;j<3;j++)visual('cone',v(x+j*.09,.10,z+.05*j),v(.10,.20+.04*j,.10),0x8c9560);}
 return {blocks,decor};
}
export const TIMBER=timberLayout();
export function arenaPlacementBlocked(arena:ArenaId,point:V,radius:number){
 if(arena==='grid')return false;
 for(const b of TIMBER.blocks){const dx=Math.max(0,Math.abs(point.x-b.p.x)-b.size.x/2),dz=Math.max(0,Math.abs(point.z-b.p.z)-b.size.z/2);if(Math.hypot(dx,dz)<radius+.06)return true;}
 return false;
}
