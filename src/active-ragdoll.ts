import {FIXED_DT} from './clock.ts';
import {inv,mul,rotate,sub,v,type Connection,type Part,type Q,type RagdollLab,type V} from './ragdoll.ts';

export type BalanceState='passive'|'balancing'|'fallen'|'recovering';
type PosePhase='stand'|'tuck'|'extend';
type Options={enabled?:boolean;recoveryEnabled?:boolean;strength?:number;grabbed?:boolean};
type Profile={stiffness:number;damping:number;maxTorque:number};
const PROFILES:Record<string,Profile>={
 spine:{stiffness:22,damping:4.8,maxTorque:34},
 hip:{stiffness:17,damping:3.8,maxTorque:27},
 knee:{stiffness:18,damping:3.8,maxTorque:23},
 ankle:{stiffness:10,damping:2.6,maxTorque:14},
 shoulder:{stiffness:7,damping:1.9,maxTorque:11},
 elbow:{stiffness:9,damping:2.3,maxTorque:12},
 wrist:{stiffness:4.5,damping:1.4,maxTorque:7}
};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const length=(p:V)=>Math.hypot(p.x,p.y,p.z);
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const unit=(p:V)=>{const n=length(p);return n>1e-8?mul(p,1/n):v(0,0,0);};
const bound=(p:V,max:number)=>{const n=length(p);return n>max?mul(p,max/n):p;};
const mulQ=(a:Q,b:Q):Q=>({x:a.w*b.x+a.x*b.w+a.y*b.z-a.z*b.y,y:a.w*b.y-a.x*b.z+a.y*b.w+a.z*b.x,z:a.w*b.z+a.x*b.y-a.y*b.x+a.z*b.w,w:a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z});
const axisX=(angle:number):Q=>({x:Math.sin(angle/2),y:0,z:0,w:Math.cos(angle/2)});
const ANGLES:Record<PosePhase,Record<string,number>>={
 stand:{spine:0,hip:.025,knee:.07,ankle:-.015,shoulder:0,elbow:.16,wrist:0},
 tuck:{spine:.08,hip:.55,knee:1.0,ankle:-.3,shoulder:-.28,elbow:.65,wrist:.04},
 extend:{spine:0,hip:-.1,knee:.12,ankle:.02,shoulder:-.08,elbow:.2,wrist:0}
};
function roleOf(j:Connection){return j.def.name.split(' ').pop()??'';}
function jointError(parent:Part,child:Part,target:Q){
 const relative=mulQ(inv(parent.body.rotation()),child.body.rotation());
 const error=mulQ(relative,inv(target));
 const sign=error.w<0?-1:1,w=clamp(error.w*sign,0,1);
 const n=Math.hypot(error.x,error.y,error.z);
 if(n<1e-8)return v(0,0,0);
 const angle=2*Math.atan2(n,w);
 return rotate(v(error.x*sign*angle/n,error.y*sign*angle/n,error.z*sign*angle/n),parent.body.rotation());
}
function applyJointPD(j:Connection,target:Q,profile:Profile,strength:number){
 const error=jointError(j.a,j.b,target),relativeVelocity=sub(j.b.body.angvel(),j.a.body.angvel());
 const torque=bound(v(-error.x*profile.stiffness*strength-relativeVelocity.x*profile.damping*strength,-error.y*profile.stiffness*strength-relativeVelocity.y*profile.damping*strength,-error.z*profile.stiffness*strength-relativeVelocity.z*profile.damping*strength),profile.maxTorque*strength);
 const impulse=mul(torque,FIXED_DT);
 j.b.body.applyTorqueImpulse(impulse,true);
 j.a.body.applyTorqueImpulse(mul(impulse,-1),true);
}
function uprightTorque(part:Part,kp:number,kd:number,maxTorque:number,strength:number){
 const up=rotate(v(0,1,0),part.body.rotation()),angle=Math.acos(clamp(up.y,-1,1));
 if(angle<.012)return;
 let axis=cross(up,v(0,1,0));
 if(length(axis)<1e-5){
  if(up.y>.99)return;
  axis=cross(up,v(0,0,1));
  if(length(axis)<1e-5)axis=rotate(v(1,0,0),part.body.rotation());
 }
 axis=unit(axis);
 const omega=part.body.angvel();
 const torque=bound(v(axis.x*kp*angle-omega.x*kd,-omega.y*kd*.12,axis.z*kp*angle-omega.z*kd),maxTorque*strength);
 part.body.applyTorqueImpulse(mul(torque,FIXED_DT),true);
}

export class ActiveRagdollController{
 readonly unit:number;
 state:BalanceState='balancing';
 strength=1;
 supportCount=0;
 private readonly pelvis:Part;
 private readonly torso:Part;
 private readonly feet:Part[];
 private readonly connections:Connection[];
 private fallTime=0;
 private recoveryDelay=0;
 private recoveryTime=0;
 private stableTime=0;
 private lab:RagdollLab;
 constructor(lab:RagdollLab,unitIndex=0){
  this.lab=lab;
  this.unit=unitIndex;
  this.pelvis=lab.get('pelvis',unitIndex);
  this.torso=lab.get('torso',unitIndex);
  this.feet=[lab.get('left foot',unitIndex),lab.get('right foot',unitIndex)];
  this.connections=lab.joints.filter(j=>j.a.unit===unitIndex&&roleOf(j)!=='neck');
 }
 get label(){return this.state==='passive'?'Passive':this.state==='fallen'?'Down':this.state==='recovering'?'Trying to stand':'Balancing';}
 get tiltDegrees(){
  const a=rotate(v(0,1,0),this.pelvis.body.rotation()).y,b=rotate(v(0,1,0),this.torso.body.rotation()).y;
  return Math.acos(clamp(Math.min(a,b),-1,1))*180/Math.PI;
 }
 reset(){this.state='balancing';this.fallTime=0;this.recoveryDelay=0;this.recoveryTime=0;this.stableTime=0;this.supportCount=0;}
 private isDown(){
  const p=this.pelvis.body.translation(),t=this.torso.body.translation();
  const pu=rotate(v(0,1,0),this.pelvis.body.rotation()).y,tu=rotate(v(0,1,0),this.torso.body.rotation()).y;
  return p.y<.76||(t.y<1.08&&tu<.58)||(pu<.12&&p.y<1.02);
 }
 private readSupport(){
  const contacts=this.feet.filter(f=>{const p=f.body.translation(),vel=f.body.linvel();return p.y<.205&&vel.y<1.25;});
  this.supportCount=contacts.length;
  if(!contacts.length)return null;
  let x=0,z=0;
  for(const f of contacts){const p=f.body.translation();x+=p.x;z+=p.z;}
  return v(x/contacts.length,0,z/contacts.length);
 }
 private centreOfMass(){
  let total=0,x=0,z=0;
  for(const p of this.lab.parts){if(p.unit!==this.unit)continue;const m=p.body.mass(),c=p.body.translation();total+=m;x+=c.x*m;z+=c.z*m;}
  return total>0?v(x/total,0,z/total):v(0,0,0);
 }
 private applyBalance(support:V,strength:number){
  const com=this.centreOfMass(),omega=this.pelvis.body.angvel();
  const dx=clamp(com.x-support.x,-.42,.42),dz=clamp(com.z-support.z,-.42,.42);
  const torque=bound(v(-dz*8.5-omega.x*1.6,0,-dx*8.5-omega.z*1.6),13*strength);
  this.pelvis.body.applyTorqueImpulse(mul(torque,FIXED_DT),true);
 }
 private applyPose(phase:PosePhase,strength:number){
  for(const j of this.connections){const role=roleOf(j),profile=PROFILES[role];if(!profile)continue;applyJointPD(j,axisX(ANGLES[phase][role]??0),profile,strength);}
 }
 private upright(strength:number,recovering:boolean){
  const scale=recovering?1.32:1;
  uprightTorque(this.pelvis,24*scale,5.2,46,strength);
  uprightTorque(this.torso,17*scale,4.2,34,strength);
 }
 private stableAndSupported(){
  const p=this.pelvis.body.translation(),t=this.torso.body.translation();
  const pu=rotate(v(0,1,0),this.pelvis.body.rotation()).y,tu=rotate(v(0,1,0),this.torso.body.rotation()).y;
  return this.supportCount>0&&p.y>.82&&t.y>1.24&&pu>.76&&tu>.72;
 }
 step(options:Options={}){
  const enabled=options.enabled??true,recoveryEnabled=options.recoveryEnabled??true,grabbed=options.grabbed??false;
  const strength=clamp(options.strength??this.strength,.25,2);this.strength=strength;
  if(!enabled){this.state='passive';this.resetTimers();return;}
  if(this.state==='passive')this.state='balancing';
  if(grabbed&&(this.state==='recovering'||this.state==='fallen')){this.state='balancing';this.fallTime=0;this.recoveryDelay=0;this.recoveryTime=0;this.stableTime=0;}
  const down=this.isDown();
  if(!grabbed&&this.state!=='recovering'){
   if(down){this.fallTime+=FIXED_DT;if(this.state==='balancing'&&this.fallTime>.24){this.state='fallen';this.recoveryDelay=0;}}
   else{this.fallTime=0;if(this.state==='fallen'){this.state='balancing';this.recoveryDelay=0;}}
  }else if(grabbed)this.fallTime=0;
  if(this.state==='fallen'){
   if(!recoveryEnabled||grabbed){this.recoveryDelay=0;return;}
   if(down){this.recoveryDelay+=FIXED_DT;if(this.recoveryDelay>.38){this.state='recovering';this.recoveryTime=0;this.stableTime=0;}}
   else{this.state='balancing';this.recoveryDelay=0;}
  }
  if(this.state==='recovering'){
   if(!recoveryEnabled){this.state='fallen';this.recoveryDelay=0;return;}
   if(grabbed){this.state='balancing';this.recoveryTime=0;this.stableTime=0;}
   else{this.recoveryTime+=FIXED_DT;if(this.recoveryTime>4.8){this.state='fallen';this.recoveryDelay=0;this.stableTime=0;return;}}
  }
  if(this.state==='fallen')return;
  const support=this.readSupport();
  const phase:PosePhase=this.state!=='recovering'?'stand':this.recoveryTime<.72?'tuck':this.recoveryTime<2.35?'extend':'stand';
  this.applyPose(phase,strength);
  this.upright(strength,this.state==='recovering');
  if(support&&this.state==='balancing')this.applyBalance(support,strength);
  if(this.state==='recovering'){
   if(this.stableAndSupported())this.stableTime+=FIXED_DT;else this.stableTime=0;
   if(this.stableTime>.42){this.state='balancing';this.fallTime=0;this.recoveryDelay=0;this.recoveryTime=0;this.stableTime=0;}
  }
 }
 private resetTimers(){this.fallTime=0;this.recoveryDelay=0;this.recoveryTime=0;this.stableTime=0;}
}
