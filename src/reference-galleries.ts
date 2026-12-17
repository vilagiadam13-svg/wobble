import {LEFT_FRONT_STAIR_FOOT,RIGHT_STAIR_FOOT} from './reference-anchors.ts';
import type {V} from './ragdoll.ts';
type Grade={name:string;high:V;low:V;width:number;flat:number};
export const GALLERY_GRADES:Grade[]=[
 {name:'left cliff',high:{x:-15.5,y:3.9,z:-12.8},low:{x:-14.65,y:3.25,z:-10.6},width:2.5,flat:1.62},
 {name:'left stair',high:{x:-11,y:3.25,z:-9.6},low:{x:-8.1,y:0,z:-3.4},width:2.45,flat:2.0},
 {name:'left front',high:{x:-14,y:2.7,z:3.8},low:{...LEFT_FRONT_STAIR_FOOT,y:0},width:2.1,flat:1.80},
 {name:'right stair',high:{x:15.7,y:3.25,z:-5.7},low:{...RIGHT_STAIR_FOOT,y:0},width:2.35,flat:2.58}
];
export function gradeStart(g:Grade):V{
 const dx=g.low.x-g.high.x,dz=g.low.z-g.high.z,run=Math.hypot(dx,dz);
 return {x:g.high.x+dx*g.flat/run,y:g.high.y,z:g.high.z+dz*g.flat/run};
}
export function gradePoint(g:Grade,t:number):V{
 const run=Math.hypot(g.low.x-g.high.x,g.low.z-g.high.z),u=Math.max(0,(t*run-g.flat)/(run-g.flat));
 return {x:g.high.x+(g.low.x-g.high.x)*t,y:g.high.y+(g.low.y-g.high.y)*u,z:g.high.z+(g.low.z-g.high.z)*t};
}
