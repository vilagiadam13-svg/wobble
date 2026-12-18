import {FIXED_DT} from './clock.ts';
import {REST as FIST_REST} from './spring-fist.ts';
import {arenaHalf,type ArenaId} from './arena-layout.ts';
import {v,rotate,inv,add,sub,mul,mulQ,type Q,type V,type Part,type RagdollLab} from './ragdoll.ts';
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const bound=(a:V,max:number)=>{const n=Math.hypot(a.x,a.y,a.z);return n>max?mul(a,max/n):a;};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const isBat=(p:Part)=>p.def.name==='Thunder Bat';
const isSword=(p:Part)=>p.def.name==='Footman Sword';
const isShield=(p:Part)=>p.def.name==='Footman Shield';
// Actual asymmetric bat collider: capsule from -.205 to 1.457, scaled .82.
function batExtent(n:V){const low=-.205*.82,split=.54*.82,high=1.457*.82,gr=.065*.82,br=.102*.82;return Math.max(gr+Math.max((low+gr)*-n.y,(split-gr)*-n.y),br+Math.max((split+br)*-n.y,(high-br)*-n.y));}
export function worldToLocal(p:Part,point:V){return rotate(sub(point,p.body.translation()),inv(p.body.rotation()));}
export function localToWorld(p:Part,local:V){return add(p.body.translation(),rotate(local,p.body.rotation()));}
// Keep Grid's original limits; Timber's playable slab extends to ±20 m.
export function limitTarget(p:V,arena:ArenaId='grid'){const half=arena==='timber'?arenaHalf(arena)-.15:10.5;return v(clamp(p.x,-half,half),clamp(p.y,arena==='timber'?-1.25:.035,arena==='timber'?16:10),clamp(p.z,-half,half));}
export function clearance(p:Part,local:V,normal:V,orientation=p.body.rotation()){const n=rotate(normal,inv(orientation)),s=p.def.size;const radius=isBat(p)?batExtent(n):isSword(p)?Math.max(.155*Math.abs(n.x)+.0385*Math.abs(n.z)-.111*n.y+.024*Math.abs(n.y),.075*Math.abs(n.x)+.026*Math.abs(n.z)+Math.max(-.955*n.y,-.134*n.y),.054*Math.hypot(n.x,n.z)+Math.max(.145*n.y,-.105*n.y)):isShield(p)?Math.max(...[[0,-.46],[.25,-.28],[.35,-.06],[.39,.31],[.34,.46],[-.34,.46],[-.39,.31],[-.35,-.06],[-.25,-.28]].flatMap(([x,y])=>[-x*n.x-y*n.y-.116*n.z,-x*n.x-y*n.y-.166*n.z,-x*.88*n.x-y*.89*n.y-.191*n.z]),.033*Math.abs(n.x)+.125*Math.abs(n.y)+.028*Math.abs(n.z)):p.def.form==='ball'?s.x/2:p.def.form==='capsule'?s.x/2+Math.abs(n.y)*(s.y-s.x)/2:p.def.form==='cylinder'?Math.hypot(n.x,n.z)*s.x/2+Math.abs(n.y)*s.y/2:(Math.abs(n.x)*s.x+Math.abs(n.y)*s.y+Math.abs(n.z)*s.z)/2;return Math.max(.02,radius+local.x*n.x+local.y*n.y+local.z*n.z+.035);}
export class MouseGrab{
 private arena:ArenaId='grid';
 private active:{part:Part;local:V;target:V;previous:V;filtered:V;normal:V|null;orientation:Q|null}|null=null;
 get part(){return this.active?.part??null;}
 private target(){const a=this.active!;const p=a.normal?add(a.target,mul(a.normal,clearance(a.part,a.local,a.normal,a.orientation??undefined))):a.target;const minY=this.arena==='timber'?-1.25:0;return limitTarget(v(p.x,Math.max(p.y,minY+clearance(a.part,a.local,v(0,1,0),a.orientation??undefined)),p.z),this.arena);}
 get points():[V,V]|null{const a=this.active;return a?[localToWorld(a.part,a.local),this.target()]:null;}
 begin(part:Part,point:V,arena:ArenaId='grid'){this.arena=arena;const target=limitTarget(point,arena);this.active={part,local:worldToLocal(part,point),target,previous:target,filtered:v(0,0,0),normal:null,orientation:null};part.body.wakeUp();}
 move(target:V,normal:V|null=null){if(this.active){this.active.target=target;this.active.normal=normal;}}
 rotateHeld(axis:V,angle:number){const a=this.active;if(!a)return;const n=Math.hypot(axis.x,axis.y,axis.z);if(n<1e-6)return;const t=Math.sin(angle/2)/n;a.orientation=mulQ({x:axis.x*t,y:axis.y*t,z:axis.z*t,w:Math.cos(angle/2)},a.orientation??a.part.body.rotation());}
 release(){this.active=null;}
 step(){const a=this.active;if(!a)return;const b=a.part.body,point=localToWorld(a.part,a.local),target=this.target(),velocity=add(b.linvel(),cross(b.angvel(),sub(point,b.worldCom())));const raw=bound(mul(sub(target,a.previous),1/FIXED_DT),isBat(a.part)?10:16);a.filtered=add(mul(a.filtered,.45),mul(raw,.55));a.previous=target;
 // A rotation command explicitly locks the current target orientation.
 // Before Q/E (or R/T), objects remain free to pivot about the mouse anchor.
 // Locked mode controls COM and angle separately to preserve the anchor.
 const isLimb=a.part.unit>=0&&!/^(Thunder Bat|Spring Fist(?: glove)?|Footman Sword|Footman Shield|Ram Shield)$/.test(a.part.def.name);
 if(!isLimb&&a.orientation){
  const q=b.rotation(),com=b.worldCom(),localCom=rotate(sub(com,b.translation()),inv(q));
  const desiredCom=add(target,rotate(sub(localCom,a.local),a.orientation));
  const accel=bound(add(mul(sub(desiredCom,com),65),mul(sub(a.filtered,b.linvel()),15)),75);
  const fist=/^Spring Fist(?: glove)?$/.test(a.part.def.name);
  // The loose fist is two equal-mass bodies linked by a prismatic rail.
  // Either end alone has roughly half the supported mass.
  b.applyImpulse(mul(add(accel,v(0,8,0)),b.mass()*(fist?2:1)*FIXED_DT),true);
  const error=mulQ(a.orientation,inv(q)),sgn=error.w<0?-1:1;
  const desiredOmega=bound(v(error.x*sgn*24,error.y*sgn*24,error.z*sgn*24),9);
  const delta=bound(mul(sub(desiredOmega,b.angvel()),.70),12);
  const frame=mulQ(q,b.principalInertiaLocalFrame()),local=rotate(delta,inv(frame)),I=b.principalInertia();
  let torque=rotate(v(local.x*I.x,local.y*I.y,local.z*I.z),frame);
  if(fist){
   // Approximate the other end's additional inertia about the held body
   // using the normal rest offset and near-equal mass. Do not lock
   // or modify the rail itself; physical recoil/extension remains free.
   const dw=rotate(delta,inv(q)),m=b.mass(),sphere=.4*m*.17*.17,radial=m*FIST_REST*FIST_REST+sphere;
   torque=add(torque,mul(rotate(v(dw.x*radial,dw.y*radial,dw.z*sphere),q),.6));
  }
  b.applyTorqueImpulse(bound(torque,Math.max(2,b.mass()*.25)),true);
  return;
 }
 const acceleration=bound(add(mul(sub(target,point),isLimb?85:55),mul(sub(a.filtered,velocity),isLimb?16:10)),isLimb?140:90);
 // The grabbed limb carries a whole interconnected rig, not just its own mass.
 const gripMass=isLimb?Math.max(b.mass(),24):b.mass();
 const impulse=mul(acceleration,gripMass*FIXED_DT);
 // Retain full lifting force, but spread excess impulse over the connected
 // rig instead of injecting it all through a tiny hand or foot.
 if(isLimb&&a.part.rig){
  const local=bound(impulse,b.mass()*3.2),rest=sub(impulse,local),rig=a.part.rig;
  b.applyImpulseAtPoint(local,point,true);
  const mass=[...rig.values()].reduce((sum,p)=>sum+p.body.mass(),0);
  for(const p of rig.values())p.body.applyImpulse(mul(rest,p.body.mass()/mass),true);
 }else{
  // Free pivot: the mouse applies force only at the selected material
  // point. Limit the angular velocity change using the body's inertia,
  // rather than freezing its orientation or injecting a separate motor.
  const lever=sub(point,b.worldCom()),frame=mulQ(b.rotation(),b.principalInertiaLocalFrame()),I=b.principalInertia();
  const tau=rotate(cross(lever,impulse),inv(frame));
  const dw=v(I.x>1e-8?tau.x/I.x:0,I.y>1e-8?tau.y/I.y:0,I.z>1e-8?tau.z/I.z:0);
  const n=Math.hypot(dw.x,dw.y,dw.z),scale=n>8?8/n:1;
  b.applyImpulseAtPoint(mul(impulse,scale),point,true);
 }if(a.orientation){const q=mulQ(a.orientation,inv(b.rotation())),sign=q.w<0?-1:1,err=v(q.x*sign*2,q.y*sign*2,q.z*sign*2),delta=bound(sub(mul(err,14),b.angvel()),8),frame=mulQ(b.rotation(),b.principalInertiaLocalFrame()),local=rotate(delta,inv(frame)),I=b.principalInertia();b.applyTorqueImpulse(bound(rotate(v(local.x*I.x,local.y*I.y,local.z*I.z),frame),Math.max(.5,b.mass()*.25)),true);}}
}
export function applySeed(lab:RagdollLab,seed:number,unit=0){let s=seed>>>0;const rand=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296*2-1;};for(const name of ['torso','left upper arm','right upper arm','left thigh','right thigh','head']){const p=lab.get(name,unit),m=p.body.mass(),l=name==='torso'?.19:.075,a=name==='torso'?.035:.018;p.body.applyImpulse(v(rand()*m*l,rand()*m*l*.35,rand()*m*l),true);p.body.applyTorqueImpulse(v(rand()*m*a,rand()*m*a,rand()*m*a),true);}}
