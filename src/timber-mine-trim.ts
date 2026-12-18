import type {ArenaDecoration} from './arena-layout.ts';
import type {Q,V} from './ragdoll.ts';

const darkIron=0x343936, wornIron=0x606357, bolt=0x837b5d;
const amber=0xe5a945, glass=0xf5c876;
const lanternSide=1.325,lanternDepth=2.227;

// Two soft baked pools share their lateral and depth anchors with the
// fixtures. Keep them out of the mine's back wall and the surrounding path.
export function timberMineLight(lateral:number,depth:number,height?:number){
 const wall=height!==undefined,u=(Math.abs(lateral)-lanternSide)/(wall?1.00:1.30),z=(depth-lanternDepth)/(wall?1.44:1.87);
 const y=wall?(height-1.69)/1.67:0;
 const t=Math.max(0,1-u*u-z*z-y*y);
 return t*t*(3-2*t);
}

// Authored in mine-local space; the entrance and its trim use the same
// yaw in the arena. All hardware is cosmetic, outside the clear opening.
export function timberMineTrim(project:(x:number,y:number,z:number)=>V,yaw:number):ArenaDecoration[]{
 const pieces:ArenaDecoration[]=[];
 const a=yaw*.5,rotate=(roll:number):Q=>{
  const c=Math.cos(roll*.5),s=Math.sin(roll*.5);
  return {x:Math.sin(a)*s,y:Math.sin(a)*c,z:Math.cos(a)*s,w:Math.cos(a)*c};
 };
 const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,roll=0)=>{
  pieces.push({shape:'box',p:project(x,y,z),size:{x:w,y:h,z:d},q:rotate(roll),color});
 };
 for(const sign of [-1,1]){
  const x=sign*lanternSide;
  // A black bracket and cap give the lantern a readable silhouette.
  box(x,2.13,2.082,.14,.13,.055,darkIron);
  box(x,2.105,2.167,.052,.045,.15,wornIron);
  box(x,2.057,lanternDepth,.055,.119,.052,darkIron);
  box(x,1.987,lanternDepth,.192,.065,.150,wornIron);
  box(x,1.917,lanternDepth,.213,.082,.169,darkIron);
  box(x,1.789,lanternDepth,.144,.177,.114,amber);
  box(x,1.792,2.290,.113,.132,.016,glass);
  box(x,1.683,lanternDepth,.210,.055,.161,darkIron);
  for(const u of [-1,1])for(const w of [-1,1])box(x+u*.083,1.792,lanternDepth+w*.063,.024,.20,.024,wornIron);
  // Hammered straps at the top and feet read as part of the timber joint,
  // not free-floating metal on the rock or extra obstacles in the doorway.
  box(sign*1.27,2.972,2.094,.405,.10,.045,darkIron,-sign*.07);
  box(sign*1.26,2.856,2.089,.135,.220,.041,darkIron,sign*.08);
  for(const y of [2.792,2.894,2.972])box(sign*1.26,y,2.12,.038,.038,.018,bolt);
  box(sign*1.29,.34,2.073,.245,.21,.036,darkIron);
  for(const u of [-1,1])box(sign*1.29+u*.071,.373,2.1,.033,.036,.023,bolt);
 }
 return pieces;
}
