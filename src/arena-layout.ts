import type {V,Q} from './ragdoll.ts';
import {CROSSINGS,BRIDGE_WIDTH,creekCenter,terrainHeight} from './timber-terrain.ts';
export type ArenaId='grid'|'timber';
export type ArenaBlock={p:V;size:V;q:Q;walkable:boolean;bridge?:boolean};
export type ArenaDecoration={shape:'box'|'cylinder'|'cone'|'rock';p:V;size:V;q:Q;color:number};
const v=(x:number,y:number,z:number):V=>({x,y,z});
const identity={x:0,y:0,z:0,w:1};
const pitch=(a:number):Q=>({x:Math.sin(a/2),y:0,z:0,w:Math.cos(a/2)});
const yaw=(a:number):Q=>({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)});
// Landmark coordinates inferred from the selected forest-fort reference.
// Keep them explicit so subsequent art passes replace, rather than relocate, assets.
export const LANDMARKS={
 mainRock:v(0,0,3.8),smallRock:v(5.3,0,8.4),
 mine:{mouth:v(15.4,0,6.2),backX:19.2,width:3.0,height:2.9},
 shed:v(-12.6,0,10.0),camp:v(12.25,0,10.75),
 crane:v(-11.8,0,7.3),storedLogs:v(-6.7,0,-5.1)
};
export const TIMBER_PROPS: {kind:'crate'|'barrel';p:V;yaw:number}[]=[
 {kind:'crate',p:v(-5.3,.40,-3.5),yaw:0}, // keep clear test/throw lane to its east
 {kind:'crate',p:v(4.5,.40,3.8),yaw:.3},
 {kind:'barrel',p:v(5.2,.46,-5),yaw:0},
 {kind:'barrel',p:v(-6,.46,4.2),yaw:0},
 {kind:'crate',p:v(-2.7,.40,-9.6),yaw:.12},
 {kind:'crate',p:v(-2.7,1.19,-9.6),yaw:.12},
 {kind:'crate',p:v(4.6,.40,-6.8),yaw:-.12},
 {kind:'crate',p:v(4.6,1.19,-6.8),yaw:-.12},
 {kind:'barrel',p:v(3.55,.46,-7.0),yaw:.3},
 {kind:'barrel',p:v(5.65,.46,-6.8),yaw:0},
 {kind:'barrel',p:v(-13.7,.46,-7.3),yaw:0},
 {kind:'barrel',p:v(3.8,.46,-12.25),yaw:0},
 {kind:'crate',p:v(-2.3,.40,5.25),yaw:.25},
 {kind:'barrel',p:v(-3.3,.46,4.7),yaw:0},
 {kind:'crate',p:v(-4.4,.40,9.3),yaw:-.16},
 {kind:'barrel',p:v(6.6,.46,8.9),yaw:0},
 {kind:'crate',p:v(10.0,.40,9.0),yaw:.15},
 {kind:'barrel',p:v(10.0,.46,10.1),yaw:0},
 {kind:'crate',p:v(14.55,.40,10.8),yaw:.1},
 {kind:'barrel',p:v(14.2,.46,4.45),yaw:0},
 {kind:'barrel',p:v(14.2,.46,7.95),yaw:0},
];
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
// Spatial anchors read from the selected reference's composition; ground
// coordinates are estimates, not an inverse reconstruction of its camera.
export const LANDMARKS={
 centralRock:v(-.4,0,3.0),smallRock:v(3.9,0,9.0),
 workshop:v(-10.8,0,10.3),camp:v(11.9,0,11.0),
 mine:v(17.6,0,6.8),crane:v(-12.2,0,3.5)
};
export const TIMBER_PROP_LAYOUT:{kind:'crate'|'barrel';x:number;z:number;yaw:number;level?:number}[]=[
 {kind:'crate',x:-8.6,z:2.1,yaw:-.18},
 {kind:'crate',x:-2.7,z:-9.1,yaw:.12},{kind:'crate',x:-2.7,z:-9.1,yaw:.12,level:1},
 {kind:'crate',x:4.7,z:-5.5,yaw:.20},{kind:'crate',x:5.6,z:-5.9,yaw:-.12},
 {kind:'crate',x:-2.7,z:4.9,yaw:.12},{kind:'crate',x:-4.8,z:9.6,yaw:.27},
 {kind:'crate',x:9.5,z:10.1,yaw:.22},
 {kind:'crate',x:14.5,z:11.2,yaw:-.16},
 {kind:'barrel',x:-13.5,z:-6.9,yaw:0},{kind:'barrel',x:3.9,z:-6.2,yaw:0},
 {kind:'barrel',x:6.4,z:-5.6,yaw:0},{kind:'barrel',x:-3.8,z:4.6,yaw:0},
 {kind:'barrel',x:2.6,z:4.0,yaw:0},{kind:'barrel',x:5.4,z:9.0,yaw:0},
 {kind:'barrel',x:10.1,z:11.3,yaw:0},{kind:'barrel',x:15.5,z:8.7,yaw:0}
];
export function timberLayout(){
 const blocks:ArenaBlock[]=[],decor:ArenaDecoration[]=[];
 const wood=[0x94613a,0xa57346,0xb58150,0x885738,0xc18d58],dark=0x60412b,roof=0x75462f;
 const visual=(shape:ArenaDecoration['shape'],p:V,size:V,color:number,q=identity)=>decor.push({shape,p,size,color,q});
 const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,q=identity)=>visual('box',v(x,y,z),v(w,h,d),c,q);
 const collider=(p:V,size:V,walkable=false,q=identity)=>blocks.push({p,size,q,walkable});
 // Reference silhouette: the gate sits between two dominant towers;
 // the palisade bends outward and forward on either side of the clearing.
 const wallPoints=[[-17.2,3.8],[-17.8,-4.8],[-14.5,-11.2],[-8,-14],[-2.65,-14],[2.65,-14],[8,-14],[14.5,-11.2],[17.8,-4.8],[17.2,3.8]];
 const segment=(ax:number,az:number,bx:number,bz:number,y:number,h:number,w:number,color:number,physical=true,walkable=false)=>{
  const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz),q=yaw(Math.atan2(dx,dz)),p=v((ax+bx)/2,y,(az+bz)/2),size=v(w,h,len);
  if(physical)collider(p,size,walkable,q);visual('box',p,size,color,q);
 };
 for(let i=1;i<wallPoints.length;i++){
  const [ax,az]=wallPoints[i-1],[bx,bz]=wallPoints[i];if(ax===-2.65&&bx===2.65)continue;const len=Math.hypot(bx-ax,bz-az),n=Math.ceil(len/.58),q=yaw(Math.atan2(bx-ax,bz-az));
  const mid=v((ax+bx)/2,1.52,(az+bz)/2);
  collider(mid,v(.55,3.04,len+.12),false,q);
  for(let k=0;k<n;k++){
   const t=(k+.5)/n,x=ax+(bx-ax)*t,z=az+(bz-az)*t,h=2.85+.11*Math.sin((k+i*9)*2.1);
   visual('cylinder',v(x,h/2,z),v(.63,h,.63),wood[(i+k)%5]);
   visual('cone',v(x,h+.30,z),v(.64,.60,.64),0xc79962);
  }
  for(const y of [.64,2.1])segment(ax,az,bx,bz,y,.21,.76,dark,false);
 }
 // Main gate fills the actual opening in the wall, not a second wall overlay.
 collider(v(0,1.7,-13.55),v(5.3,3.4,.36));
 for(let i=0;i<13;i++)box(-2.4+i*.4,1.70,-13.55,.38,3.4,.22,wood[(i+2)%5]);
 for(const x of [-2.7,2.7]){box(x,2,-13.48,.46,4,.65,dark);box(x,4.05,-13.48,.65,.25,.78,wood[4]);box(x,2.8,-13.05,.62,1.3,.07,0x426db0);}
 box(0,3.73,-13.48,6.1,.48,.60,dark);
 for(const y of [.62,2.8])box(0,y,-13.38,4.9,.25,.23,dark);
 const tower=(x:number,z:number,deck:number,width:number,main:boolean)=>{
  const a=width/2-.23,top=deck+(main?2.45:2.05);
  for(const dx of [-a,a])for(const dz of [-a,a]){
   box(x+dx,top/2,z+dz,.30,top,.30,dark);
   collider(v(x+dx,top/2,z+dz),v(.30,top,.30));
   box(x+dx,.18,z+dz,.55,.36,.55,0x91806a);
  }
  collider(v(x,deck-.13,z),v(width,.26,width),true);box(x,deck-.13,z,width,.26,width,wood[2]);
  for(let i=0;i<9;i++)box(x-width/2+(i+.5)*width/9,deck+.015,z,width/9-.012,.03,width,wood[i%5]);
  for(const y of [deck+.44,deck+1.02]){
   box(x,y,z+a,width,.12,.15,dark);box(x,y,z-a,width,.12,.15,dark);
   for(const dx of [-a,a])box(x+dx,y,z,.15,.12,width,dark);
  }
  // X-braces on the lower frame, to establish the open timber silhouette.
  const brace=Math.atan2(2*a,deck-.55),q1={x:0,y:0,z:Math.sin(brace/2),w:Math.cos(brace/2)},q2={...q1,z:-q1.z};
  for(const dz of [-a,a])for(const q of [q1,q2])box(x,deck/2,z+dz,.17,Math.hypot(2*a,deck-.55),.18,wood[1],q);
  box(x,top,z,width+.46,.22,width+.46,dark);
  visual('cone',v(x,top+.88,z),v((width+1)*Math.SQRT2,1.76,(width+1)*Math.SQRT2),roof,yaw(Math.PI/4));
  box(x,deck-.55,z+a+.20,.83,1.3,.06,0x416eb5);
  if(main){box(x,top+2.1,z,.075,.9,.075,dark);box(x+.40,top+2.4,z,.85,.35,.05,0x416eb5);}
 };
 // Reference asymmetry: two rear gate towers, an isolated foreground
 // left lookout and a right lookout terminating the long raised gallery.
 tower(-7.3,-12.1,3.25,3.35,true);tower(7.3,-12.1,3.25,3.35,true);
 tower(-16.1,5.6,2.7,2.65,false);tower(16.1,3.7,3.25,2.65,false);
 // Each path is specified by its actual deck top endpoints. Rotate slope
 // around local X, then yaw into the plan direction. No separate invisible
 // staircase: the blockout mesh and collision use the same transform.
 const gallery=(a:V,b:V,width:number,posts=true)=>{
  const dx=b.x-a.x,dz=b.z-a.z,run=Math.hypot(dx,dz),dy=b.y-a.y,len=Math.hypot(run,dy),angle=-Math.atan2(dy,run),heading=Math.atan2(dx,dz);
  const c=Math.cos(heading/2),s=Math.sin(heading/2),u=Math.sin(angle/2),w=Math.cos(angle/2);
  const q={x:c*u,y:s*w,z:-s*u,w:c*w},nx=dz/run,nz=-dx/run,normal=v(Math.sin(heading)*Math.sin(angle),Math.cos(angle),Math.cos(heading)*Math.sin(angle));
  const p=v((a.x+b.x)/2-normal.x*.13,(a.y+b.y)/2-normal.y*.13,(a.z+b.z)/2-normal.z*.13);
  const size=v(width,.26,len);collider(p,size,true,q);visual('box',p,size,wood[2],q);
  const n=Math.ceil(len/.31);
  for(let i=0;i<n;i++){const t=(i+.5)/n;box(a.x+dx*t+normal.x*.016,a.y+dy*t+normal.y*.016,a.z+dz*t+normal.z*.016,width,.032,len/n-.008,wood[i%5],q);}
  for(const k of [-1,1]){
   const ox=nx*k*(width/2-.13),oz=nz*k*(width/2-.13);
   if(posts)for(const t of [.18,.52,.86]){
    const x=a.x+dx*t+ox,z=a.z+dz*t+oz,top=a.y+dy*t-.26;
    if(top>.25){box(x,top/2,z,.24,top,.24,dark);collider(v(x,top/2,z),v(.24,top,.24));}
    box(x,a.y+dy*t+.43,z,.14,.86,.14,dark);
   }
   const rail=v((a.x+b.x)/2+ox,(a.y+b.y)/2+.82,(a.z+b.z)/2+oz);
   visual('box',rail,v(.14,.12,len),dark,q);
  }
 };
 const landing=(x:number,z:number,y:number,w:number,d:number)=>{
  collider(v(x,y-.13,z),v(w,.26,d),true);box(x,y-.13,z,w,.26,d,wood[2]);
 };
 // Left: main tower -> inward stair landing -> rising gallery toward
 // the rear-left cliff. The foreground lookout has its own short deck.
 landing(-11,-9.6,3.25,2.9,3.0);
 gallery(v(-7.3,3.25,-12.1),v(-11,3.25,-9.6),2.65);
 gallery(v(-11,3.25,-9.6),v(-14.65,3.25,-10.6),2.65);
 gallery(v(-14.65,3.25,-10.6),v(-15.5,4.35,-12.8),2.5);
 landing(-15.5,-12.8,4.35,2.8,2.5);
 // Stair enters the yard diagonally, as in the reference, not along wall.
 gallery(v(-11,3.25,-9.6),v(-8.1,0,-3.4),2.45,true);
 landing(-13.1,5.6,2.7,2.65,2.65);
 gallery(v(-16.1,2.7,5.6),v(-13.1,2.7,5.6),2.25);
 gallery(v(-13.1,2.7,5.6),v(-9.8,0,5.6),2.1);
 // Right: long connected gallery from main tower to side lookout.
 landing(11.9,-9.3,3.25,2.9,3.0);
 gallery(v(7.3,3.25,-12.1),v(11.9,3.25,-9.3),2.65);
 gallery(v(11.9,3.25,-9.3),v(15.7,3.25,-5.7),2.65);
 landing(15.7,-5.7,3.25,2.9,2.9);
 gallery(v(15.7,3.25,-5.7),v(16.1,3.25,3.7),2.65);
 gallery(v(15.7,3.25,-5.7),v(13.2,0,1.1),2.35);
 // Right access ramp ends near, but outside, the log trap's roll lane.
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
 // Landmark rock pile: central, layered silhouette with open lanes.
 const block=(p:V,size:V,color:number,walkable=false,q=identity)=>{collider(p,size,walkable,q);visual('box',p,size,color,q);};
 const rock=(x:number,z:number,w:number,h:number,d:number,angle=0)=>{
  const y=terrainHeight(x,z),p=v(x,y+h/2,z),size=v(w,h,d),q=yaw(angle);
  collider(p,v(w*.82,h*.88,d*.82),false,q);visual('rock',p,size,0x92908a,q);
 };
 for(const [x,z,w,h,d,a] of [[-1.6,2.9,2.1,2.9,2.1,.2],[-2.5,3.7,1.7,1.45,1.9,-.3],[.1,3.6,2.1,2.2,1.9,.5],[-1.1,4.5,1.7,1.12,1.4,.2],[-.5,2.1,2.1,3.6,1.9,-.2],[1.2,4.3,1.5,1.25,1.4,.16],[.8,2.2,1.4,2.5,1.5,.4],[3.5,8.8,1.6,1.5,1.6,.3],[4.5,9.2,1.3,.9,1.3,-.25],[3.2,9.8,1.25,.65,1.2,.2],[6.4,6.4,1.3,.65,1.2,.5]])rock(x,z,w,h,d,a);
 // Natural cliff silhouettes wrap around the fort rather than forming
 // a second rectangular wall. They also reserve future mine/waterfall art.
 for(const [x,z,w,h,d,a] of [[-18,-10,3.8,5.3,4,.2],[-16.5,-14,4.1,6.2,4,-.3],[-12.8,-17.5,4.3,4.6,3,.3],[16.9,-13,4,5.3,4,-.1],[18.4,-8.5,2.7,4.5,4,.2],[-18.4,9.3,3.2,3.3,2.8,.1],[-18.8,12.5,2.1,2.5,2.7,.1],[18,18,3.8,2.6,3,.3],[-17.7,18.1,3.4,2.1,3,-.4]])rock(x,z,w,h,d,a);
 // Waterfall head: simple turquoise face, not flowing water or gameplay.
 box(-18.05,1.18,creekCenter(-18.05),1.9,3.0,.07,0x72aeb7);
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
 // Reference foreground: open wood shed with gabled roof and stored logs,
 // red supply canopy to the right, and an actual recessed mine mouth.
 const shed=LANDMARKS.workshop;
 for(const dx of [-1.9,1.9])for(const dz of [-1.45,1.45]){
  block(v(shed.x+dx,1.35,shed.z+dz),v(.27,2.7,.27),dark);
 }
 for(const dz of [-1.45,1.45])box(shed.x,2.62,shed.z+dz,4.15,.22,.25,dark);
 for(const side of [-1,1])box(shed.x,2.97,shed.z+side*.88,4.6,.20,2.02,roof,pitch(side*.39));
 // Back wall only: accessible from the yard.
 block(v(shed.x,1.25,shed.z-1.48),v(3.9,2.5,.15),wood[1]);
 const logStack=(x:number,z:number,length:number,r:number)=>{
  const q={x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2};
  for(const [dx,h] of [[-2*r,r],[0,r],[2*r,r],[-r,r+Math.sqrt(3)*r],[r,r+Math.sqrt(3)*r]]){
   visual('cylinder',v(x+dx,h+terrainHeight(x,z),z),v(r*2,length,r*2),wood[1],q);
   visual('cylinder',v(x+dx,h+terrainHeight(x,z),z+length/2+.006),v(r*1.82,.012,r*1.82),0xd6b17c,q);
  }
  collider(v(x,terrainHeight(x,z)+r*1.35,z),v(r*6,r*2.7,length));
 };
 logStack(shed.x+.7,shed.z-.25,1.35,.22);
 logStack(-7.3,8.0,1.3,.22);
 const camp=LANDMARKS.camp;
 for(const dx of [-1.85,1.85])for(const dz of [-1.35,1.35])block(v(camp.x+dx,1.35,camp.z+dz),v(.18,2.7,.18),dark);
 for(const side of [-1,1])box(camp.x,2.96,camp.z+side*.72,4.15,.10,1.62,0xa54e3e,pitch(side*.32));
 block(v(camp.x,.68,camp.z-.50),v(2.7,.16,.85),wood[2],true);
 for(const dx of [-1.1,1.1])for(const dz of [-.78,-.22])box(camp.x+dx,.30,camp.z+dz,.13,.60,.13,dark);
 // Mine faces the foreground. Walk-in alcove (2.55m wide, 3m deep)
 // has a real roof and side/back colliders, never a solid black front wall.
 const mine=LANDMARKS.mine,mx=mine.x,mz=mine.z;
 for(const side of [-1,1]){
  const x=mx+side*1.65;
  block(v(x,1.7,mz),v(.78,3.4,3.7),0x777e7a);
  for(const dz of [-1.3,.2,1.6])visual('rock',v(x,1.55,mz+dz),v(1.05,3.6,1.8),0x92908a,yaw(side*.13));
  box(mx+side*1.28,1.48,mz+1.9,.25,2.96,.32,dark);
  box(mx+side*1.32,1.95,mz+2.10,.15,.22,.15,0xd49448);
 }
 block(v(mx,1.65,mz-1.85),v(3.1,3.3,.32),0x302a25);
 block(v(mx,3.24,mz),v(4.0,.48,3.85),0x777e7a);
 for(const dx of [-1.35,0,1.35])visual('rock',v(mx+dx,3.66,mz-.15),v(1.65,1.1,3.7),0x92908a,yaw(dx*.12));
 box(mx,3.03,mz+1.9,3.1,.28,.35,dark);
 // Reference crane footprint only, no revived swing-ram or new trap.
 const crane=LANDMARKS.crane;
 block(v(crane.x,1.9,crane.z),v(.36,3.8,.36),dark);
 box(crane.x+1.12,3.65,crane.z,2.6,.30,.34,wood[1]);
 box(crane.x+.65,2.85,crane.z,.18,1.7,.18,dark,{x:0,y:0,z:-.37,w:Math.sqrt(1-.37*.37)});
 box(crane.x+2.17,2.78,crane.z,.04,1.46,.04,0x927c58);
 visual('rock',v(crane.x+2.17,1.86,crane.z),v(.95,1.02,.93),0x92908a);
 // Forest backdrop with irregular depth, height and spacing. Trees beyond
 // the playable slab are scenery only; near silhouettes follow the terrain.
 let seed=8147;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<105;i++){
  const side=i<35?-1:i<70?1:0,j=i%35;
  const x=side?side*(19.5+rand()*8): -26+j*1.53+(rand()-.5)*1.6;
  const z=side?-22+j*1.22+(rand()-.5)*1.8:-18.5-rand()*8;
  const y=Math.abs(x)>20||Math.abs(z)>20?-1.25:terrainHeight(x,z),h=4.4+rand()*3.2,r=2.0+rand()*1.25;
  visual('cylinder',v(x,y+h*.23,z),v(.42,h*.46,.42),dark);
  for(let k=0;k<3;k++)visual('cone',v(x,y+h*(.43+k*.23),z),v(r*(1-k*.19),h*.58,r*(1-k*.19)),[0x4d713e,0x658449,0x7e9856][k],yaw(rand()*6.28));
 }
 // Secondary stored timber bundle from the reference, a static blockout
 // landmark only (the right-hand five-log trap remains the interactive one).
 for(const [dy,dz] of [[.33,-.36],[.33,.36],[.96,0]]){
  const q={x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2};
  visual('cylinder',v(LANDMARKS.storedLogs.x,dy,LANDMARKS.storedLogs.z+dz),v(.65,2.4,.65),wood[1],q);
 }
 collider(v(LANDMARKS.storedLogs.x,.63,LANDMARKS.storedLogs.z),v(2.4,1.25,1.4));
 // Front timber reserve from the reference, separate from the trap.
 logStack(3.7,18.75,1.65,.24);
 return {blocks,decor};
}
export const TIMBER=timberLayout();
export function arenaPlacementBlocked(arena:ArenaId,point:V,radius:number){
 if(arena==='grid')return false;
 for(const b of TIMBER.blocks){const dx=Math.max(0,Math.abs(point.x-b.p.x)-b.size.x/2),dz=Math.max(0,Math.abs(point.z-b.p.z)-b.size.z/2);if(Math.hypot(dx,dz)<radius+.06)return true;}
 return false;
} // Left foreground timber shed: open front, wood pile inside, simple
 // roof mass and support footprint (not the final workshop asset).
 const shed=LANDMARKS.shed;
 for(const dx of [-1.85,1.85])for(const dz of [-1.15,1.15])block(v(shed.x+dx,1.25,shed.z+dz),v(.26,2.5,.26),dark);
 for(const side of [-1,1])box(shed.x,2.76,shed.z+side*.88,4.3,.22,2.12,roof,pitch(side*.30));
 for(const y of [.27,.78,1.29])for(const dx of [-.85,-.28,.29,.86]){
  visual('cylinder',v(shed.x+dx,y,shed.z-.45),v(.50,1.50,.50),wood[1],pitch(Math.PI/2));
 }
 collider(v(shed.x,.80,shed.z-.45),v(2.25,1.6,1.5));
 // Foreground red camp: canopy and worktable. Leave approaches open.
 const camp=LANDMARKS.camp;
 for(const dx of [-1.75,1.75])for(const dz of [-1.25,1.25])block(v(camp.x+dx,1.15,camp.z+dz),v(.18,2.3,.18),dark);
 for(const side of [-1,1])box(camp.x,2.48,camp.z+side*.69,4.15,.12,1.58,0xa54e3e,pitch(side*.17));
 block(v(camp.x,.68,camp.z+.15),v(2.15,.20,.85),wood[2]);
 for(const dx of [-.8,.8])for(const dz of [-.14,.44])block(v(camp.x+dx,.30,camp.z+dz),v(.16,.60,.16),dark);
 // Mine in the right foreground cliff: a real walk-in recess, not a dark
 // plane at the entrance. Three fixed rock volumes and a roof leave a
 // clear 3m wide x 2.9m high opening facing the yard.
 const mine=LANDMARKS.mine,{mouth,backX,width:mw,height:mh}=mine;
 const depth=backX-mouth.x,centerX=(backX+mouth.x)/2;
 for(const side of [-1,1]){
  const z=mouth.z+side*(mw/2+.63);
  block(v(centerX,1.75,z),v(depth,3.5,1.26),0x858580);
  visual('rock',v(mouth.x+.45,1.9,z),v(1.7,3.8,1.55),0x92908a,yaw(side*.12));
  box(mouth.x+.05,1.45,mouth.z+side*(mw/2+.08),.32,2.9,.32,dark);
 }
 block(v(centerX,mh+.52,mouth.z),v(depth,1.04,mw+2.52),0x81827e);
 visual('rock',v(centerX,4.05,mouth.z),v(depth+.5,1.55,mw+2.75),0x92908a,yaw(.08));
 block(v(backX-.15,1.45,mouth.z),v(.30,2.9,mw),0x393631);
 box(mouth.x+.05,mh+.13,mouth.z,.44,.28,mw+.62,dark);
 // Lamp markers frame the entrance; lighting and final mine art later.
 for(const side of [-1,1])box(mouth.x-.22,1.9,mouth.z+side*1.52,.18,.32,.19,0xf2ab52);
 // Reference crane footprint near the left tower. Static silhouette only:
 // no lever, swinging ram or new trap. Hanging load added after approval.
 const crane=LANDMARKS.crane;
 block(v(crane.x,1.75,crane.z),v(.35,3.5,.35),dark);
 box(crane.x,3.46,crane.z-1.1,.32,.32,2.6,wood[1]);
 box(crane.x,.16,crane.z,.95,.32,.95,0x91806a);
 // Stump placeholders anchor the camp/workshop and the left tower.
 for(const [x,z,r,h] of [[-14.2,3.7,.38,.55],[-7.5,9.0,.35,.48],[8.2,11.3,.43,.70],[13.2,7.8,.32,.68]]){
  visual('cylinder',v(x,h/2,z),v(r*2,h,r*2),wood[1]);collider(v(x,h/2,z),v(r*1.6,h,r*1.6));
 }
 // Forest backdrop with irregular depth, height and spacing. Trees beyond
 // the playable slab are scenery only; near silhouettes follow the terrain.
 let seed=8147;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<105;i++){
  const side=i<35?-1:i<70?1:0,j=i%35;
  const x=side?side*(19.5+rand()*8): -26+j*1.53+(rand()-.5)*1.6;
  const z=side?-22+j*1.22+(rand()-.5)*1.8:-18.5-rand()*8;
  const y=Math.abs(x)>20||Math.abs(z)>20?-1.25:terrainHeight(x,z),h=4.4+rand()*3.2,r=2.0+rand()*1.25;
  visual('cylinder',v(x,y+h*.23,z),v(.42,h*.46,.42),dark);
  for(let k=0;k<3;k++)visual('cone',v(x,y+h*(.43+k*.23),z),v(r*(1-k*.19),h*.58,r*(1-k*.19)),[0x4d713e,0x658449,0x7e9856][k],yaw(rand()*6.28));
 }
 // Secondary stored timber bundle from the reference, a static blockout
 // landmark only (the right-hand five-log trap remains the interactive one).
 for(const [dy,dz] of [[.33,-.36],[.33,.36],[.96,0]]){
  const q={x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2};
  visual('cylinder',v(-8,dy,-5.5+dz),v(.65,2.4,.65),wood[1],q);
 }
 collider(v(-8,.63,-5.5),v(2.4,1.25,1.4));
 // Front timber reserve from the reference, separate from the trap.
 logStack(3.7,18.75,1.65,.24);
 return {blocks,decor};
}
export const TIMBER=timberLayout();
export function arenaPlacementBlocked(arena:ArenaId,point:V,radius:number){
 if(arena==='grid')return false;
 for(const b of TIMBER.blocks){const dx=Math.max(0,Math.abs(point.x-b.p.x)-b.size.x/2),dz=Math.max(0,Math.abs(point.z-b.p.z)-b.size.z/2);if(Math.hypot(dx,dz)<radius+.06)return true;}
 return false;
}
