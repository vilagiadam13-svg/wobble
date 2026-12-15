import {FIXED_DT} from './clock.ts';
import {v,rotate,inv,add,sub,mul,mulQ,type Q,type V,type Part,type RagdollLab} from './ragdoll.ts';
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const bound=(a:V,max:number)=>{const n=Math.hypot(a.x,a.y,a.z);return n>max?mul(a,max/n):a;};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export function worldToLocal(p:Part,point:V){return rotate(sub(point,p.body.translation()),inv(p.body.rotation()));}
export function localToWorld(p:Part,local:V){return add(p.body.translation(),rotate(local,p.body.rotation()));}
export function limitTarget(p:V){return v(clamp(p.x,-10.5,10.5),clamp(p.y,.035,10),clamp(p.z,-10.5,10.5));}
export function clearance(p:Part,local:V,normal:V){const n=rotate(normal,inv(p.body.rotation())),s=p.def.size;const radius=p.def.form==='ball'?s.x/2:p.def.form==='capsule'?s.x/2+Math.abs(n.y)*(s.y-s.x)/2:p.def.form==='cylinder'?Math.hypot(n.x,n.z)*s.x/2+Math.abs(n.y)*s.y/2:(Math.abs(n.x)*s.x+Math.abs(n.y)*s.y+Math.abs(n.z)*s.z)/2;return Math.max(.02,radius+local.x*n.x+local.y*n.y+local.z*n.z+.035);}
export class MouseGrab{
 private active:{part:Part;local:V;target:V;previous:V;filtered:V;normal:V|null;orientation:Q|null}|null=null;
 get part(){return this.active?.part??null;}
 private target(){const a=this.active!;const p=a.normal?add(a.target,mul(a.normal,clearance(a.part,a.local,a.normal))):a.target;return limitTarget(v(p.x,Math.max(p.y,clearance(a.part,a.local,v(0,1,0))),p.z));}
 get points():[V,V]|null{const a=this.active;return a?[localToWorld(a.part,a.local),this.target()]:null;}
 begin(part:Part,point:V){const target=limitTarget(point);this.active={part,local:worldToLocal(part,point),target,previous:target,filtered:v(0,0,0),normal:null,orientation:null};part.body.wakeUp();}
 move(target:V,normal:V|null=null){if(this.active){this.active.target=target;this.active.normal=normal;}}
 rotateHeld(axis:V,angle:number){const a=this.active;if(!a)return;const n=Math.hypot(axis.x,axis.y,axis.z);if(n<1e-6)return;const t=Math.sin(angle/2)/n;a.orientation=mulQ({x:axis.x*t,y:axis.y*t,z:axis.z*t,w:Math.cos(angle/2)},a.orientation??a.part.body.rotation());}
 release(){this.active=null;}
 step(){const a=this.active;if(!a)return;const b=a.part.body,point=localToWorld(a.part,a.local),target=this.target(),velocity=add(b.linvel(),cross(b.angvel(),sub(point,b.translation())));const raw=bound(mul(sub(target,a.previous),1/FIXED_DT),16);a.filtered=add(mul(a.filtered,.45),mul(raw,.55));a.previous=target;const isLimb=a.part.unit>=0&&!/^(Thunder Bat|Spring Fist)$/.test(a.part.def.name);
 const acceleration=bound(add(mul(sub(target,point),isLimb?85:55),mul(sub(a.filtered,velocity),isLimb?16:10)),isLimb?140:90);
 // The grabbed limb carries a whole interconnected rig, not just its own mass.
 const gripMass=Math.max(b.mass(),isLimb?24:2);b.applyImpulseAtPoint(mul(acceleration,gripMass*FIXED_DT),point,true);if(a.orientation){const q=mulQ(a.orientation,inv(b.rotation())),sign=q.w<0?-1:1,err=v(q.x*sign*2,q.y*sign*2,q.z*sign*2),delta=bound(sub(mul(err,14),b.angvel()),8),frame=mulQ(b.rotation(),b.principalInertiaLocalFrame()),local=rotate(delta,inv(frame)),I=b.principalInertia();b.applyTorqueImpulse(bound(rotate(v(local.x*I.x,local.y*I.y,local.z*I.z),frame),Math.max(.5,b.mass()*.25)),true);}}
}
export function applySeed(lab:RagdollLab,seed:number,unit=0){let s=seed>>>0;const rand=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296*2-1;};for(const name of ['torso','left upper arm','right upper arm','left thigh','right thigh','head']){const p=lab.get(name,unit),m=p.body.mass(),l=name==='torso'?.19:.075,a=name==='torso'?.035:.018;p.body.applyImpulse(v(rand()*m*l,rand()*m*l*.35,rand()*m*l),true);p.body.applyTorqueImpulse(v(rand()*m*a,rand()*m*a,rand()*m*a),true);}}
