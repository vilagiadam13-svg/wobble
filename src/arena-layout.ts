import type {V,Q} from './ragdoll.ts';
import {WORKSHOP,CAMP,CRANE,RIGHT_STAIR_FOOT,CRANE_STONE_OFFSET} from './reference-anchors.ts';
import {timberCrossingFinish} from './timber-bridge-finish.ts';
import {timberGateHardware} from './timber-gate-hardware.ts';
import {timberMineLight,timberMineTrim} from './timber-mine-trim.ts';
import {referenceSmallLandmarks} from './reference-landmarks-detail.ts';
import {TIMBER_BUNDLES,timberCentres,timberPoint} from './reference-timber.ts';
import {GALLERY_GRADES,gradeStart} from './reference-galleries.ts';
import {rockIvy} from './reference-rock.ts';
import {CROSSINGS,BRIDGE_WIDTH,creekCenter,terrainHeight,sceneryHeight} from './timber-terrain.ts';
export type ArenaId='grid'|'timber';
export type ArenaBlock={p:V;size:V;q:Q;walkable:boolean;bridge?:boolean;shape?:'cylinder'|'rock'|'cone';tag?:string;navIgnore?:boolean;footMaterial?:'wood'|'stone'};
export type ArenaDecoration={shape:'box'|'cylinder'|'cone'|'rock'|'scrub';p:V;size:V;q:Q;color:number;solid?:{shape?:'cylinder'|'rock'|'cone';tag:string;navIgnore?:boolean;bridge?:boolean}};
const v=(x:number,y:number,z:number):V=>({x,y,z});
const identity={x:0,y:0,z:0,w:1};
const pitch=(a:number):Q=>({x:Math.sin(a/2),y:0,z:0,w:Math.cos(a/2)});
const yaw=(a:number):Q=>({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)});
export const TIMBER_HALF=20;
export const arenaHalf=(arena:ArenaId)=>arena==='timber'?TIMBER_HALF:12;
export const LOG_TRAP={angle:.60,length:5.8,width:3.85,p:v(10.65,1.80,.65),yaw:-30*Math.PI/180,stackOffset:-1.64,radius:.39,logLength:3.30,mass:250};
// Close-packed triangular stack in ramp coordinates. Upper logs sit in
// the valleys of the lower row, with a small solver clearance.
export function logTrapPoint(point:V):V{
 const {p,yaw:a}=LOG_TRAP,c=Math.cos(a),s=Math.sin(a),x=point.x-p.x,z=point.z-p.z;
 return v(p.x+x*c+z*s,point.y,p.z-x*s+z*c);
}
export function logTrapRotation(q:Q):Q{
 const s=Math.sin(LOG_TRAP.yaw/2),c=Math.cos(LOG_TRAP.yaw/2);
 return {x:c*q.x+s*q.z,y:c*q.y+s*q.w,z:c*q.z-s*q.x,w:c*q.w-s*q.y};
}
export function localLogCentres(){
 const {angle,p,radius}=LOG_TRAP,c=Math.cos(angle),s=Math.sin(angle),spacing=2*radius+.008;
 return [[-spacing,0],[0,0],[spacing,0],[-spacing/2,spacing*Math.sqrt(3)/2],[spacing/2,spacing*Math.sqrt(3)/2]].map(([t,h])=>{
  const n=.12+radius+h,u=t+LOG_TRAP.stackOffset;return v(p.x,p.y-u*s+n*c,p.z+u*c+n*s);
 });
}
export function logCentres(){return localLogCentres().map(logTrapPoint);}
// Spatial anchors read from the selected reference's composition; ground
// coordinates are estimates, not an inverse reconstruction of its camera.
export const LANDMARKS={
 centralRock:v(.15,0,4.0),smallRock:v(4.0,0,10.2),
 workshop:v(WORKSHOP.x,0,WORKSHOP.z),camp:v(CAMP.x,0,CAMP.z),
 mine:v(18.7,0,-.2),crane:v(CRANE.x,0,CRANE.z)
};
// The entrance local +Z axis points diagonally inward toward the yard.
export const MINE_YAW=-55*Math.PI/180;
export const RIGHT_LOOKOUT=v(16.1,3.25,-3.9);
export function minePoint(x:number,y:number,z:number):V{
 const m=LANDMARKS.mine,c=Math.cos(MINE_YAW),s=Math.sin(MINE_YAW);
 return v(m.x+x*c+z*s,m.y+y,m.z-x*s+z*c);
}
const mineCos=Math.cos(MINE_YAW),mineSin=Math.sin(MINE_YAW);
export function mineLanternSpill(x:number,z:number,height?:number){
 const dx=x-LANDMARKS.mine.x,dz=z-LANDMARKS.mine.z;
 if(Math.abs(dx)>5||Math.abs(dz)>5)return 0;
 return timberMineLight(dx*mineCos-dz*mineSin,dx*mineSin+dz*mineCos,height);
}
export function mineThreshold(x:number,z:number){
 const dx=x-LANDMARKS.mine.x,dz=z-LANDMARKS.mine.z;
 if(Math.abs(dx)>5||Math.abs(dz)>5)return 0;
 const lateral=dx*mineCos-dz*mineSin,depth=dx*mineSin+dz*mineCos;
 const fadeToApproach=Math.max(0,Math.min(1,(depth-.85)/1.35));
 const inner=1.42-.54*fadeToApproach;
 const edge=Math.max((Math.abs(lateral)-inner)/.62,(depth-1.95)/2.3,(-1.85-depth)/.86);
 const t=Math.max(0,Math.min(1,edge));
 return 1-t*t*(3-2*t);
}
export const TIMBER_PROP_LAYOUT:{kind:'crate'|'barrel';x:number;z:number;yaw:number;level?:number}[]=[
 {kind:'crate',x:-8.6,z:2.1,yaw:-.18},
 {kind:'crate',x:-2.7,z:-9.1,yaw:.12},{kind:'crate',x:-2.7,z:-9.1,yaw:.12,level:1},
 {kind:'crate',x:4.7,z:-5.5,yaw:.20},{kind:'crate',x:5.6,z:-5.9,yaw:-.12},
 {kind:'crate',x:-2.55,z:6.4,yaw:.12},{kind:'crate',x:-4.8,z:9.6,yaw:.27},
 {kind:'crate',x:8.5,z:12.2,yaw:.22},
 {kind:'crate',x:14.4,z:12.8,yaw:-.16},
 {kind:'crate',x:15.2,z:7.8,yaw:.12},{kind:'crate',x:15.2,z:7.8,yaw:.12,level:1},
 {kind:'crate',x:15.4,z:13.2,yaw:-.14},{kind:'crate',x:16.8,z:4.9,yaw:.15},
 {kind:'barrel',x:-13.5,z:-6.9,yaw:0},{kind:'barrel',x:3.9,z:-6.2,yaw:0},
 {kind:'barrel',x:6.4,z:-5.6,yaw:0},{kind:'barrel',x:-3.25,z:5.6,yaw:0},
 {kind:'barrel',x:3.15,z:5.0,yaw:0},{kind:'barrel',x:5.9,z:10.6,yaw:0},
 {kind:'barrel',x:8.3,z:10.8,yaw:0},{kind:'barrel',x:17.2,z:3.85,yaw:0},{kind:'barrel',x:WORKSHOP.x-2.7,z:WORKSHOP.z+.6,yaw:0}
];
export function timberLayout(){
 const blocks:ArenaBlock[]=[],decor:ArenaDecoration[]=[];
 const wood=[0x94613a,0xa57346,0xb58150,0x885738,0xc18d58],dark=0x60412b,roof=0x75462f;
 const visual=(shape:ArenaDecoration['shape'],p:V,size:V,color:number,q=identity)=>decor.push({shape,p,size,color,q});
 const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,q=identity)=>visual('box',v(x,y,z),v(w,h,d),c,q);
 const solidBox=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,tag:string,q=identity,navIgnore=false)=>{box(x,y,z,w,h,d,c,q);decor[decor.length-1].solid={tag,navIgnore};};
 const collider=(p:V,size:V,walkable=false,q=identity,footMaterial?:'wood'|'stone',tag?:string)=>blocks.push({p,size,q,walkable,...(footMaterial?{footMaterial}:{}),...(tag?{tag}:{})});
 // Keep decks, roofs and rails level. Extend each supporting post down
 // into the local surface, with a small embedded footing.
 const supportPost=(x:number,z:number,top:number,w:number,d:number,color:number)=>{
  const base=Math.min(top-.05,terrainHeight(x,z)-.06),h=top-base,p=v(x,base+h/2,z),size=v(w,h,d);
  collider(p,size);visual('box',p,size,color);
 };
 // Reference silhouette: the gate sits between two dominant towers;
 // the palisade bends outward and forward on either side of the clearing.
 const wallPoints=[[-17.5,-.4],[-17.8,-4.8],[-14.5,-11.2],[-8,-14],[-2.65,-14],[2.65,-14],[8,-14],[14.5,-11.2],[17.8,-4.8],[17.6,-3.0]];
 const segment=(ax:number,az:number,bx:number,bz:number,y:number,h:number,w:number,color:number,physical=true,walkable=false)=>{
  const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz),q=yaw(Math.atan2(dx,dz)),p=v((ax+bx)/2,y,(az+bz)/2),size=v(w,h,len);
  if(physical)collider(p,size,walkable,q);visual('box',p,size,color,q);
 };
 for(let i=1;i<wallPoints.length;i++){
  const [ax,az]=wallPoints[i-1],[bx,bz]=wallPoints[i];if(ax===-2.65&&bx===2.65)continue;const len=Math.hypot(bx-ax,bz-az),n=Math.ceil(len/.58),q=yaw(Math.atan2(bx-ax,bz-az));
  let base=0;for(let k=0;k<=n;k++){const t=k/n;base=Math.min(base,terrainHeight(ax+(bx-ax)*t,az+(bz-az)*t)-.08);}
  const mid=v((ax+bx)/2,(3.04+base)/2,(az+bz)/2);
  collider(mid,v(.55,3.04-base,len+.12),false,q);
  for(let k=0;k<n;k++){
   const t=(k+.5)/n,x=ax+(bx-ax)*t,z=az+(bz-az)*t,h=2.85+.11*Math.sin((k+i*9)*2.1);
   const bottom=Math.min(terrainHeight(x,z)-.06,base);
   visual('cylinder',v(x,(h+bottom)/2,z),v(.63,h-bottom,.63),wood[(i+k)%5]);
   visual('cone',v(x,h+.30,z),v(.64,.60,.64),0xc79962);
  }
  for(const y of [.64,2.1])segment(ax,az,bx,bz,y,.21,.76,dark,false);
 }
 // Main gate fills the actual opening in the wall, not a second wall overlay.
 collider(v(0,1.7,-13.55),v(5.3,3.4,.36),false,identity,'wood','main-gate');
 for(let i=0;i<13;i++)box(-2.4+i*.4,1.70,-13.55,.38,3.4,.22,wood[(i+2)%5]);
 for(const x of [-2.7,2.7]){solidBox(x,2,-13.48,.46,4,.65,dark,'gate-post');solidBox(x,4.05,-13.48,.65,.25,.78,wood[4],'gate-cap',identity,true);box(x,2.8,-13.05,.62,1.3,.07,0x426db0);}
 solidBox(0,3.73,-13.48,6.1,.48,.60,dark,'gate-lintel',identity,true);
 // The braces protrude past the gate slab's yard-facing surface. Add
 // only the exposed slice: the slab already fills their hidden volume.
 // Its existing conservative navigation samples cover this projection.
 const gateFront=-13.55+.36/2,braceFront=-13.38+.23/2;
 const gateBraces:typeof blocks=[];
 for(const y of [.62,2.8]){
  box(0,y,-13.38,4.9,.25,.23,dark);
  gateBraces.push({p:v(0,y,(gateFront+braceFront)/2),size:v(4.9,.25,braceFront-gateFront),q:identity,walkable:false,tag:'gate-brace',navIgnore:true});
 }
 decor.push(...timberGateHardware());
 // Connected deck nodes. At joints, rails must leave a corridor rather
 // than run across the path. Keep the existing deck and stair geometry.
 const junctions=[
  {x:-7.3,z:-12.1,half:3.35/2},{x:7.3,z:-12.1,half:3.35/2},
  {x:-17,z:2.1,half:2.65/2},{x:16.1,z:-3.9,half:2.65/2},
  {x:-11,z:-9.6,half:1.45},{x:-14.65,z:-10.6,half:1.35},{x:-15.5,z:-12.8,half:1.25},
  {x:-14,z:3.8,half:1.325},{x:11.9,z:-9.3,half:1.45},{x:15.7,z:-5.7,half:1.45}
 ];
 const exits=[{x:-7.3,z:-12.1,dx:-3.7,dz:2.5,w:2.65},
  {x:7.3,z:-12.1,dx:4.6,dz:2.8,w:2.65},
  {x:-17,z:2.1,dx:3,dz:1.7,w:2.25},
  {x:16.1,z:-3.9,dx:-.4,dz:-1.8,w:2.65}];
 const tower=(x:number,z:number,deck:number,width:number,main:boolean)=>{
  const a=width/2-.23,top=deck+(main?2.45:2.05);
  for(const dx of [-a,a])for(const dz of [-a,a]){
   // Move the corner support along the deck edge when it crowds a
   // diagonal gallery entrance. The roof remains supported at four points.
   const shift=x===-7.3&&dx<0&&dz>0?.55:x===-17&&dx>0&&dz>0?-.55:0;
   const px=x+dx+shift,pz=z+dz+(x===16.1&&dx<0&&dz<0?.55:0);
   supportPost(px,pz,top,.30,.30,dark);
   box(px,terrainHeight(px,pz)+.18,pz,.55,.36,.55,0x91806a);
  }
  collider(v(x,deck-.13,z),v(width,.26,width),true,identity,'wood');box(x,deck-.13,z,width,.26,width,wood[2]);
  for(let i=0;i<9;i++)box(x-width/2+(i+.5)*width/9,deck+.015,z,width/9-.012,.03,width,wood[i%5]);
  const exit=exits.find(e=>e.x===x&&e.z===z)!;
  // Cut the exact interval where the connecting deck crosses a rail.
  // The split is calculated in the exit's local forward/lateral frame.
  const length=Math.hypot(exit.dx,exit.dz),fx=exit.dx/length,fz=exit.dz/length;
  for(const y of [deck+.44,deck+1.02])for(const axis of ['x','z'] as const)for(const side of [-1,1]){
   const point=(t:number)=>({x:axis==='x'?x+t:x+side*a,z:axis==='x'?z+side*a:z+t});
   const open=(t:number)=>{const p=point(t),dx=p.x-x,dz=p.z-z;return dx*fx+dz*fz>0&&Math.abs(dx*fz-dz*fx)<exit.w/2+.18;};
   // Small segments are merged, yielding at most two solid rail pieces.
   const n=100,step=width/n;let start:number|null=null;
   for(let i=0;i<=n;i++){const t=-width/2+i*step,keep=i<n&&!open(t+step/2);
    if(keep&&start===null)start=t;
    if(!keep&&start!==null){const len=t-start;if(len>.14){const p=point((t+start)/2);solidBox(p.x,y,p.z,axis==='x'?len:.15,.12,axis==='z'?len:.15,dark,'tower-rail',identity,true);}start=null;}
   }
  }
  // X-braces on the lower frame, to establish the open timber silhouette.
  const brace=Math.atan2(2*a,deck-.55),q1={x:0,y:0,z:Math.sin(brace/2),w:Math.cos(brace/2)},q2={...q1,z:-q1.z};
  for(const dz of [-a,a])for(const q of [q1,q2])solidBox(x,deck/2,z+dz,.17,Math.hypot(2*a,deck-.55),.18,wood[1],'tower-brace',q,true);
  solidBox(x,top,z,width+.46,.22,width+.46,dark,'tower-roof-base',identity,true);
  visual('cone',v(x,top+.88,z),v((width+1)*Math.SQRT2,1.76,(width+1)*Math.SQRT2),roof,yaw(Math.PI/4));decor[decor.length-1].solid={tag:'tower-roof',shape:'cone',navIgnore:true};
  box(x,deck-.55,z+a+.20,.83,1.3,.06,0x416eb5);
  if(main){box(x,top+2.1,z,.075,.9,.075,dark);box(x+.40,top+2.4,z,.85,.35,.05,0x416eb5);}
 };
 // Reference asymmetry: two rear gate towers, an isolated foreground
 // left lookout and a right lookout terminating the long raised gallery.
 tower(-7.3,-12.1,3.25,3.35,true);tower(7.3,-12.1,3.25,3.35,true);
 tower(-17.0,2.1,2.7,2.65,false);tower(RIGHT_LOOKOUT.x,RIGHT_LOOKOUT.z,RIGHT_LOOKOUT.y,2.65,false);
 // Each path is specified by its actual deck top endpoints. Rotate slope
 // around local X, then yaw into the plan direction. No separate invisible
 // staircase: the blockout mesh and collision use the same transform.
 const gallery=(a:V,b:V,width:number,posts=true,skipStartPost=false)=>{
  const dx=b.x-a.x,dz=b.z-a.z,run=Math.hypot(dx,dz),dy=b.y-a.y,len=Math.hypot(run,dy),angle=-Math.atan2(dy,run),heading=Math.atan2(dx,dz);
  const c=Math.cos(heading/2),s=Math.sin(heading/2),u=Math.sin(angle/2),w=Math.cos(angle/2);
  const q={x:c*u,y:s*w,z:-s*u,w:c*w},nx=dz/run,nz=-dx/run,normal=v(Math.sin(heading)*Math.sin(angle),Math.cos(angle),Math.cos(heading)*Math.sin(angle));
  const p=v((a.x+b.x)/2-normal.x*.13,(a.y+b.y)/2-normal.y*.13,(a.z+b.z)/2-normal.z*.13);
  const size=v(width,.26,len);collider(p,size,true,q,'wood');visual('box',p,size,wood[2],q);
  const n=Math.ceil(len/.31);
  for(let i=0;i<n;i++){const t=(i+.5)/n;box(a.x+dx*t+normal.x*.016,a.y+dy*t+normal.y*.016,a.z+dz*t+normal.z*.016,width,.032,len/n-.008,wood[i%5],q);}
  for(const k of [-1,1]){
   const ox=nx*k*(width/2-.13),oz=nz*k*(width/2-.13);
   // Trim each side independently to the edge of a connected landing.
   // This avoids rails and posts inside shared, walkable junctions.
   const outside=(t:number)=>{
    const x=a.x+dx*t+ox,z=a.z+dz*t+oz;
    if(a.x===11.9&&b.x===15.7){
     const sx=RIGHT_STAIR_FOOT.x-b.x,sz=RIGHT_STAIR_FOOT.z-b.z;
     const u=Math.max(0,Math.min(1,((x-b.x)*sx+(z-b.z)*sz)/(sx*sx+sz*sz)));
     if(Math.hypot(x-b.x-sx*u,z-b.z-sz*u)<.68)return false;
    }
    return !junctions.some(j=>(Math.hypot(j.x-a.x,j.z-a.z)<.01||Math.hypot(j.x-b.x,j.z-b.z)<.01)&&Math.abs(a.x+dx*t+ox-j.x)<j.half+.06&&Math.abs(a.z+dz*t+oz-j.z)<j.half+.06);};
   let from=0,to=1;while(from<1&&!outside(from))from+=.01;while(to>0&&!outside(to))to-=.01;
   if(to-from<.04)continue;
   if(posts)for(const t of [from,(from+to)/2,to]){
    if(skipStartPost&&t<.001)continue;
    const x=a.x+dx*t+ox,z=a.z+dz*t+oz,top=a.y+dy*t-.26/Math.cos(angle)+.035;
    if(top>terrainHeight(x,z)+.20)supportPost(x,z,top,.24,.24,dark);
    solidBox(x,a.y+dy*t+.43,z,.14,.86,.14,dark,'gallery-rail-post',identity,true);
   }
   const mid=(from+to)/2,rail=v(a.x+dx*mid+ox,a.y+dy*mid+.82,a.z+dz*mid+oz);
   visual('box',rail,v(.14,.12,len*(to-from)),dark,q);decor[decor.length-1].solid={tag:'gallery-rail',navIgnore:true};
  }
 };
 const landing=(x:number,z:number,y:number,w:number,d:number)=>{
  collider(v(x,y-.13,z),v(w,.26,d),true,identity,'wood');box(x,y-.13,z,w,.26,d,wood[2]);
 };
 // Left: main tower -> inward stair landing -> rising gallery toward
 // the rear-left cliff. The foreground lookout has its own short deck.
 landing(-11,-9.6,3.25,2.9,3.0);
 gallery(v(-7.3,3.25,-12.1),v(-11,3.25,-9.6),2.65);
 gallery(v(-11,3.25,-9.6),v(-14.65,3.25,-10.6),2.65);
 landing(-14.65,-10.6,3.25,2.7,2.7);

 landing(-15.5,-12.8,3.9,2.8,2.5);
 // Stair enters the yard diagonally, as in the reference, not along wall.

 landing(-14.0,3.8,2.7,2.65,2.65);
 gallery(v(-17.0,2.7,2.1),v(-14.0,2.7,3.8),2.25);

 // Right: long connected gallery from main tower to side lookout.
 landing(11.9,-9.3,3.25,2.9,3.0);
 gallery(v(7.3,3.25,-12.1),v(11.9,3.25,-9.3),2.65);
 gallery(v(11.9,3.25,-9.3),v(15.7,3.25,-5.7),2.65);
 landing(15.7,-5.7,3.25,2.9,2.9);
 gallery(v(15.7,3.25,-5.7),RIGHT_LOOKOUT,2.65);
 // At a high landing the old inclined deck began at its centre, so
 // the level landing overhung the slope and created a drop. Extend
 // the level surface to the overlap boundary, then begin the incline.
 for(const g of GALLERY_GRADES){const start=gradeStart(g);gallery(g.high,start,g.width);gallery(start,g.low,g.width,true,true);}

 // Descend along the rear of the trap, outside its ramp and rolling lane.
 // Low timber ramp for the log trap: the released logs roll into the yard.
 const {angle,length,width,p}=LOG_TRAP;
 const ramp={p,size:v(width,.24,length),q:logTrapRotation(pitch(angle)),walkable:true,footMaterial:'wood' as const};
 const trapBox=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,q=identity)=>visual('box',logTrapPoint(v(x,y,z)),v(w,h,d),color,logTrapRotation(q));
 blocks.push(ramp);
 for(let i=0;i<23;i++){const z=(i-11)*length/23;trapBox(p.x,p.y-Math.sin(angle)*z,p.z+Math.cos(angle)*z,width,.24,length/23-.002,wood[i%5],pitch(angle));}
 // Continuous underside beams and posts meet the actual inclined underside.
 const c=Math.cos(angle),sn=Math.sin(angle);
 for(const x of [-1.56,1.56]){
  const beam=v(p.x+x,p.y-.22*c,p.z-.22*sn);
  trapBox(beam.x,beam.y,beam.z,.22,.20,length,dark,pitch(angle));
  for(const t of [-2.62,-1.30,0,1.32,2.4]){
   const z=p.z+t*c-.32*sn,top=p.y-t*sn-.32*c;
   if(top>.10){const at=logTrapPoint(v(p.x+x,0,z)),base=terrainHeight(at.x,at.z)-.05,h=top-base;if(h>.04){trapBox(p.x+x,base+h/2,z,.30,h,.34,dark);collider(logTrapPoint(v(p.x+x,base+h/2,z)),v(.30,h,.34),false,logTrapRotation(identity));}}
  }
 }
 // Landmark rock pile: central, layered silhouette with open lanes.
 const block=(p:V,size:V,color:number,walkable=false,q=identity)=>{collider(p,size,walkable,q);visual('box',p,size,color,q);};
 const rock=(x:number,z:number,w:number,h:number,d:number,angle=0)=>{
  const y=terrainHeight(x,z)-.065,p=v(x,y+h/2,z),size=v(w,h,d),q=yaw(angle);
  // Sink the fixed footprint slightly into the local terrain so there
  // is no collision gap below rocks on sloping ground.
  visual('rock',p,size,0x92908a,q);decor[decor.length-1].solid={tag:'landmark-rock',shape:'rock'};
  if((x===.05&&z===3.1)||(x===-17.6&&z===-15)||(x===18.4&&z===-8.5))decor.push(...rockIvy(decor[decor.length-1]));
 };
 for(const [x,z,w,h,d,a] of [[-1.05,3.9,2.1,2.9,2.1,.2],[-1.95,4.7,1.7,1.45,1.9,-.3],[.65,4.6,2.1,2.2,1.9,.5],[-.55,5.5,1.7,1.12,1.4,.2],[.05,3.1,2.1,3.6,1.9,-.2],[1.75,5.3,1.5,1.25,1.4,.16],[1.35,3.2,1.4,2.5,1.5,.4],[3.6,10.0,1.6,1.5,1.6,.3],[4.6,10.4,1.3,.9,1.3,-.25],[3.3,11.0,1.25,.65,1.2,.2],[6.4,6.4,1.3,.65,1.2,.5]])rock(x,z,w,h,d,a);
 // Natural cliff silhouettes wrap around the fort rather than forming
 // a second rectangular wall. They also reserve future mine/waterfall art.
 for(const [x,z,w,h,d,a] of [[-18,-10,3.8,5.3,4,.2],[-17.6,-15,4.1,6.2,4,-.3],[-12.8,-17.5,4.3,4.6,3,.3],[16.9,-13,4,5.3,4,-.1],[18.4,-8.5,2.7,4.5,4,.2],[-18.4,9.3,3.2,3.3,2.8,.1],[-18.8,12.5,2.1,2.5,2.7,.1],[18,18,3.8,2.6,3,.3],[-17.7,18.1,3.4,2.1,3,-.4]])rock(x,z,w,h,d,a);
 // Reference creek source: a raised rock shelf at the left edge, water
 // descending toward the bend beside the shed. Placeholder volumes only.
 const falls={x:-19.1,z:creekCenter(-19.1),top:2.55};
 // Side rock shoulders leave the water face visibly open.
 for(const [x,z,w,h,d,r] of [[-19.35,8.5,2.4,3.8,2.5,.1],[-19.4,13.8,2.3,2.8,2.0,-.18],[-18.7,9.4,1.3,2.4,1.4,.4]])rock(x,z,w,h,d,r);
 const waterColor=0x70adb7;
 let shelfBase=Infinity;
 for(let i=0;i<=6;i++)for(let j=0;j<=12;j++)shelfBase=Math.min(shelfBase,terrainHeight(-19.57+(i/6-.5)*1.05,falls.z+(j/12-.5)*2.4));
 shelfBase-=.06;
 solidBox(-19.57,(falls.top+shelfBase)/2,falls.z,1.05,falls.top-shelfBase,2.4,0x858680,'waterfall-shelf');
 box(-19.45,falls.top-.08,falls.z,1.05,.16,2.4,waterColor);
 // Vertical sheet oriented across the creek, bottom reaches the pool.
 box(-18.95,(falls.top-.34)/2,falls.z,.075,falls.top+.34,2.25,waterColor);
 // Waterwheel stands beside the left face. Its axle and support are
 // reserved geometry; no motor, fluid simulation or new trap in this pass.
 const wheel=v(-18.55,1.52,falls.z-1.42),wheelQ=pitch(Math.PI/2);
 visual('cylinder',wheel,v(2.35,.48,2.35),wood[1],wheelQ);decor[decor.length-1].solid={tag:'waterwheel',shape:'cylinder'};
 visual('cylinder',v(wheel.x,wheel.y,wheel.z+.26),v(1.76,.045,1.76),dark,wheelQ);
 visual('cylinder',v(wheel.x,wheel.y,wheel.z+.30),v(.41,.70,.41),wood[2],wheelQ);
 for(let i=0;i<8;i++){
  const t=i*Math.PI/4,q={x:0,y:0,z:Math.sin(t/2),w:Math.cos(t/2)};
  box(wheel.x-.56*Math.sin(t),wheel.y+.56*Math.cos(t),wheel.z+.30,.17,1.03,.095,wood[2],q);
  box(wheel.x-1.12*Math.sin(t),wheel.y+1.12*Math.cos(t),wheel.z,.40,.16,.68,wood[2],q);
 }
 // The wheel rotates about Z; its axle must meet bearings on either
 // side of that axis, rather than disconnected posts beside its rim.
 visual('cylinder',wheel,v(.23,1.72,.23),dark,wheelQ);decor[decor.length-1].solid={tag:'wheel-axle',shape:'cylinder',navIgnore:true};
 for(const side of [-1,1]){
  const z=wheel.z+side*.72;
  solidBox(wheel.x,(terrainHeight(wheel.x,z)-.06+wheel.y)/2,z,.28,wheel.y-terrainHeight(wheel.x,z)+.06,.28,dark,'wheel-support');
  solidBox(wheel.x,wheel.y,z,.34,.32,.28,wood[2],'wheel-bearing',identity,true);
 }
 // Shore boulders define bends without closing the existing crossings.
 for(const [x,z,w,h,d,r] of [[-16.5,15.2,1.3,.85,1.1,.3],[-13.8,16.9,1.0,.62,.9,-.2],[-7.0,17.5,1.1,.70,1.0,.2],[-4.7,13.2,1.05,.6,.95,-.2],[-.6,17.6,.9,.54,.8,.2],[10.8,14.4,1.1,.65,1.1,.4],[13.2,19.15,1.5,.85,1.0,-.3]])rock(x,z,w,h,d,r);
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
  for(const dx of [-1.4,1.4])solidBox(x+dx,-.20,15,.20,.16,5.2,dark,'bridge-beam',identity,true);
  decor.push(...timberCrossingFinish(x,BRIDGE_WIDTH,CROSSINGS.indexOf(x)));
 }
 // The curved low foreground fence closes the visual composition rather
 // than outlining the full square slab. Breaks retain both bridge exits
 // and the southern approach. Terrain-relative posts and rails.
 const fence=(pts:number[][])=>{
  for(let i=0;i<pts.length;i++){
   const [x,z]=pts[i],y=terrainHeight(x,z);
   block(v(x,y+.54,z),v(.20,1.24,.20),dark);
   if(i===0)continue;
   const [ax,az]=pts[i-1],ay=terrainHeight(ax,az),dx=x-ax,dz=z-az,run=Math.hypot(dx,dz),dy=y-ay,len=Math.hypot(run,dy);
   const heading=Math.atan2(dx,dz),angle=-Math.atan2(dy,run),c=Math.cos(heading/2),sn=Math.sin(heading/2),u=Math.sin(angle/2),w=Math.cos(angle/2);
   const q={x:c*u,y:sn*w,z:-sn*u,w:c*w};
   for(const h of [.30,.77]){const p=v((ax+x)/2,(ay+y)/2+h,(az+z)/2),size=v(.14,.16,len);collider(p,size,false,q);visual('box',p,size,wood[1],q);}
  }
 };
 fence([[-18.2,16.9],[-16.5,18.1],[-14.5,18.85],[-12.6,19.3]]);
 fence([[-7.4,19.4],[-5.3,19.5],[-3.1,19.55],[-.3,19.5]]);
 fence([[9.7,19.55],[11.8,19.5],[13.9,19.65],[16.0,19.7],[18.0,19.65]]);
 // Reference foreground: open wood shed with gabled roof and stored logs,
 // red supply canopy to the right, and an actual recessed mine mouth.
 const shed=LANDMARKS.workshop;
 for(const dx of [-1.9,1.9])for(const dz of [-1.45,1.45]){
  supportPost(shed.x+dx,shed.z+dz,2.7,.27,.27,dark);
 }
 for(const dz of [-1.45,1.45])solidBox(shed.x,2.62,shed.z+dz,4.15,.22,.25,dark,'shed-beam',identity,true);
 for(const side of [-1,1])solidBox(shed.x,2.97,shed.z+side*.88,4.6,.20,2.02,roof,'shed-roof',pitch(side*.39),true);
 // Back wall only: accessible from the yard.
 const shedBackY=Math.min(terrainHeight(shed.x-1.95,shed.z-1.48),terrainHeight(shed.x+1.95,shed.z-1.48),0)-.05;
 block(v(shed.x,(2.5+shedBackY)/2,shed.z-1.48),v(3.9,2.5-shedBackY,.15),wood[1]);
 // The decorative log bundles and their colliders share the same exact
 // terrain-aware circle packing. Ropes use these centres as well.
 for(const bundle of TIMBER_BUNDLES){
  const q=bundle.axis==='z'?{x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}:{x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2};
  for(const c of timberCentres(bundle)){
   const r=bundle.r,length=bundle.length;
   visual('cylinder',timberPoint(bundle,c.u,c.y),v(r*2,length,r*2),wood[1],q);decor[decor.length-1].solid={tag:'stored-log',shape:'cylinder'};
   for(const side of [-1,1])visual('cylinder',timberPoint(bundle,c.u,c.y,side*(length/2+.006)),v(r*1.82,.012,r*1.82),0xd6b17c,q);
  }
 }
 const camp=LANDMARKS.camp;
 for(const dx of [-1.85,1.85])for(const dz of [-1.35,1.35])supportPost(camp.x+dx,camp.z+dz,2.7,.18,.18,dark);
 for(const side of [-1,1]){
  solidBox(camp.x,2.68,camp.z+side*1.35,3.88,.18,.18,dark,'camp-eave',identity,true);
 }
 solidBox(camp.x,3.13,camp.z,3.88,.14,.14,dark,'camp-ridge',identity,true);
 for(const side of [-1,1])for(const x of [camp.x-1.85,camp.x+1.85]){
  solidBox(x,2.90,camp.z+side*.675,.14,.14,1.43,dark,'camp-rafter',pitch(side*.32),true);
 }
 block(v(camp.x,.68,camp.z-.50),v(2.7,.16,.85),wood[2],true);
 for(const dx of [-1.1,1.1])for(const dz of [-.78,-.22])supportPost(camp.x+dx,camp.z+dz,.60,.13,.13,dark);
 // Reference mine: yaw the complete entrance, including its physical
 // side/back walls, roof, trim and markers. Local +Z faces the yard.
 const mineQ=yaw(MINE_YAW);
 const mineBox=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,physical=false,overhead=false)=>{
  const p=minePoint(x,y,z),size=v(w,h,d);
  if(physical){
   collider(p,size,false,mineQ);
   // The flat route planner shouldn't project a lifted beam onto the
   // walking lane. Keep the actual beam solid for placement and contact.
   if(overhead)blocks[blocks.length-1].navIgnore=true;
  }
  visual('box',p,size,color,mineQ);
 };
 for(const side of [-1,1]){
  const x=side*1.65;
  mineBox(x,1.7,0,.78,3.4,3.7,0x777e7a,true);
  for(const z of [-1.3,.2,1.6]){visual('rock',minePoint(x,1.55,z),v(1.05,3.6,1.8),0x92908a,yaw(MINE_YAW+side*.13));decor[decor.length-1].solid={tag:'mine-side-rock',shape:'rock'};}
  mineBox(side*1.28,1.48,1.9,.25,2.96,.32,dark,true);
 }
 mineBox(0,1.65,-1.85,3.1,3.3,.32,0x302a25,true);
 mineBox(0,3.24,0,4,.48,3.85,0x777e7a,true,true);
 for(const x of [-1.35,0,1.35]){visual('rock',minePoint(x,3.66,-.15),v(1.65,1.1,3.7),0x92908a,yaw(MINE_YAW+x*.12));decor[decor.length-1].solid={tag:'mine-roof-rock',shape:'rock',navIgnore:true};}
 mineBox(0,3.03,1.9,3.1,.28,.35,dark,true,true);
 decor.push(...timberMineTrim(minePoint,MINE_YAW));
 // Cliff mass behind the recess, entirely outside the walk-in volume.
 const rearRock=minePoint(0,2.0,-3.0);rearRock.y=sceneryHeight(rearRock.x,rearRock.z)+1.88;
 visual('rock',rearRock,v(4.5,4.0,2.4),0x92908a,mineQ);decor[decor.length-1].solid={tag:'mine-rear-rock',shape:'rock'};
 // Reference crane footprint only, no revived swing-ram or new trap.
 const crane=LANDMARKS.crane;
 supportPost(crane.x,crane.z,3.8,.36,.36,dark);
 solidBox(crane.x+.92,3.65,crane.z,2.2,.30,.34,wood[1],'crane-beam',identity,true);
 solidBox(crane.x+.65,2.85,crane.z,.18,1.7,.18,dark,'crane-brace',{x:0,y:0,z:-.37,w:Math.sqrt(1-.37*.37)},true);
 box(crane.x+CRANE_STONE_OFFSET,2.78,crane.z,.04,1.46,.04,0x927c58);
 visual('rock',v(crane.x+CRANE_STONE_OFFSET,1.86,crane.z),v(.95,1.02,.93),0x92908a);decor[decor.length-1].solid={tag:'crane-stone',shape:'rock'};
 // Forest backdrop with irregular depth, height and spacing. Trees beyond
 // the playable slab are scenery only; near silhouettes follow the terrain.
 let seed=8147;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<105;i++){
  const side=i<35?-1:i<70?1:0,j=i%35;
  const rawX=side?side*(19.5+rand()*8): -26+j*1.53+(rand()-.5)*1.6;
  const rawZ=side?-22+j*1.22+(rand()-.5)*1.8:-18.5-rand()*8;
  // Backdrop trunks are outside the physical battlefield, rooted on its scenery floor.
  const x=side?side*Math.max(20.65,Math.abs(rawX)):rawX,z=side?rawZ:Math.min(-20.65,rawZ);
  const y=sceneryHeight(x,z),h=4.4+rand()*3.2,r=2.0+rand()*1.25;
  visual('cylinder',v(x,y+h*.23,z),v(.42,h*.46,.42),dark);
  for(let k=0;k<3;k++)visual('cone',v(x,y+h*(.43+k*.23),z),v(r*(1-k*.19),h*.58,r*(1-k*.19)),[0x4d713e,0x658449,0x7e9856][k],yaw(rand()*6.28));
 }
 // Foreground and rear cliff groups frame the map in depth, without
 // introducing new collision obstacles in the approved battle lanes.
 for(const [x,z,w,h,d,r] of [[-21,-11,5.8,7.2,5.1,.3],[-17,-19.8,4.6,6.6,4.2,-.25],[-9,-21.5,5.6,4.5,4.5,.2],[13,-20.3,5.1,6.1,4.1,.3],[20,-13.7,4.8,6.8,4.6,-.2],[21.4,6.6,4.6,5.1,5.8,.15],[-21.8,18.2,5.6,3.7,4.6,.2],[20.7,20.2,4.7,3.5,4.3,-.25],[-13.8,22.0,5.4,2.4,3.7,.1]]){
  const q=yaw(r),rx=(Math.abs(Math.cos(r))*w+Math.abs(Math.sin(r))*d)/2,rz=(Math.abs(Math.sin(r))*w+Math.abs(Math.cos(r))*d)/2;
  // Edge cliffs that intrude into the combat slab are solid. Fully distant scenery is not.
  const inside=Math.abs(x)-rx<20&&Math.abs(z)-rz<20;
  visual('rock',v(x,sceneryHeight(x,z)+h/2-.08,z),v(w,h,d),0x858680,q);
  if(inside)decor[decor.length-1].solid={tag:'edge-cliff',shape:'rock'};
 }
 // Pine silhouettes at the front corners are the reference's framing
 // elements. Keep the centre of the review camera unobstructed.
 for(const [x,z,h,r] of [[-22.1,19.5,8.0,3.9],[-19.9,23.1,6.8,3.4],[-15.7,24.5,5.4,2.7],[21.1,18.9,8.2,4.0],[19.9,23.3,7.3,3.5],[15.9,24.4,5.0,2.8],[-12.6,22.3,4.7,2.8],[-4.0,24.0,4.3,2.5],[10.5,23.3,4.9,2.8]]){
  const y=sceneryHeight(x,z);
  visual('cylinder',v(x,y+h*.23,z),v(.54,h*.46,.54),dark);
  for(let k=0;k<3;k++)visual('cone',v(x,y+h*(.43+k*.23),z),v(r*(1-k*.19),h*.58,r*(1-k*.19)),[0x4d713e,0x658449,0x7e9856][k],yaw(rand()*6.28));
 }
 // Low broadleaf bank scrub. Keep it on dry
 // bank terrain, away from bridge decks and their approaches.
 for(let i=0;i<48;i++){
  const x=-19+rand()*38,z=creekCenter(x)+(rand()<.5?-1:1)*(2.65+rand()*1.1);
  if(z>19.65||z<8||CROSSINGS.some(c=>Math.abs(x-c)<2.4))continue;
  const y=terrainHeight(x,z);if(y<-.1)continue;
  visual('scrub',v(x,y+.16,z),v(.35+rand()*.45,.32,.38+rand()*.4),0x718747,yaw(rand()*6.28));
 }
 decor.push(...referenceSmallLandmarks());
 // One source of truth for newly physical decoration: collider uses the same pose and size.
 for(const d of decor)if(d.solid){const {tag,shape,navIgnore,bridge}=d.solid;blocks.push({p:d.p,size:d.size,q:d.q,walkable:false,tag,shape,navIgnore,bridge});}
 // Keep every pre-existing static collider index stable; append new detail last.
 blocks.push(...gateBraces);
 return {blocks,decor};
}
export const TIMBER=timberLayout();
export function arenaPlacementBlocked(arena:ArenaId,point:V,radius:number){
 if(arena==='grid')return false;
 for(const b of TIMBER.blocks){const dx=Math.max(0,Math.abs(point.x-b.p.x)-b.size.x/2),dz=Math.max(0,Math.abs(point.z-b.p.z)-b.size.z/2);if(Math.hypot(dx,dz)<radius+.06)return true;}
 return false;
}
