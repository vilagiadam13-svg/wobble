import {FIXED_DT} from './clock.ts';
import {add,mul,rotate,sub,v,type Connection,type Part,type RagdollLab,type V} from './ragdoll.ts';

export type BalanceState='passive'|'balancing'|'fallen'|'recovering';
type Phase='stand'|'tuck'|'rise';
type Options={enabled?:boolean;recoveryEnabled?:boolean;strength?:number;grabbed?:boolean};
type MotorBinding={jointConfigureMotorPosition:(h:number,axis:number,pos:number,stiffness:number,damping:number)=>void;jointConfigureMotorModel:(h:number,axis:number,model:number)=>void};
type Motor={joint:Connection;role:string;raw:MotorBinding;axes:number[];kp:number;kd:number;lastTarget:number;lastGain:number};
const PROFILES:Record<string,[number,number]>={
 spine:[240,28],hip:[300,30],knee:[330,32],ankle:[160,20],
 shoulder:[65,12],elbow:[65,12],wrist:[28,7]
};
const POSE:Record<Phase,Record<string,number>>={
 stand:{spine:0,hip:-.055,knee:.11,ankle:-.055,shoulder:.04,elbow:-.17,wrist:0},
 tuck:{spine:.16,hip:-1.05,knee:1.7,ankle:-.4,shoulder:-.85,elbow:-1.0,wrist:0},
 rise:{spine:.03,hip:-.20,knee:.4,ankle:-.20,shoulder:-.28,elbow:-.35,wrist:0}
};
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(x,b));
const norm=(a:V)=>Math.hypot(a.x,a.y,a.z);
const bound=(a:V,max:number)=>{const n=norm(a);return n>max?mul(a,max/n):a;};
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const normalized=(a:V)=>{const n=norm(a);return n>1e-8?mul(a,1/n):v(0,1,0);};
const up=(p:Part)=>rotate(v(0,1,0),p.body.rotation());

export class ActiveRagdollController{
 readonly unit:number;
 state:BalanceState='balancing';strength=1;supportCount=0;
 private lab:RagdollLab;private pelvis:Part;private torso:Part;private feet:Part[];private hands:Part[];private members:Part[];
 private motors:Motor[];private downTime=0;private phaseTime=0;private stableTime=0;private lastGain=-1;
 constructor(lab:RagdollLab,unitIndex=0){
  this.lab=lab;this.unit=unitIndex;
  this.pelvis=lab.get('pelvis',unitIndex);this.torso=lab.get('torso',unitIndex);
  this.feet=[lab.get('left foot',unitIndex),lab.get('right foot',unitIndex)];
  this.hands=[lab.get('left hand',unitIndex),lab.get('right hand',unitIndex)];
  this.members=lab.parts.filter(p=>p.unit===unitIndex);
  this.motors=[];
  for(const j of lab.joints){
   if(j.a.unit!==unitIndex)continue;
   const role=j.def.name.split(' ').pop()!,profile=PROFILES[role];if(!profile)continue;
   const raw=(j.joint as unknown as {rawSet:MotorBinding}).rawSet;
   const axes=j.def.limits?[3]:[3,4,5];
   for(const axis of axes)raw.jointConfigureMotorModel(j.joint.handle,axis,0);
   this.motors.push({joint:j,role,raw,axes,kp:profile[0],kd:profile[1],lastTarget:Infinity,lastGain:Infinity});
  }
 }
 get label(){return this.state==='passive'?'Passive':this.state==='fallen'?'Down':this.state==='recovering'?'Trying to stand':this.supportCount?'Balancing':'Airborne';}
 get tiltDegrees(){return Math.acos(clamp(Math.min(up(this.pelvis).y,up(this.torso).y),-1,1))*180/Math.PI;}
 reset(){this.state='balancing';this.downTime=this.phaseTime=this.stableTime=0;this.supportCount=0;}
 private contact(p:Part){
  const g=this.lab.ground;if(!g)return false;
  let grounded=false;
  this.lab.world.contactPair(p.collider,g,m=>{for(let i=0;i<m.numSolverContacts();i++)if(m.solverContactDist(i)<.035)grounded=true;});
  return grounded;
 }
 private pose(phase:Phase,gain:number,blend=0){
  for(const m of this.motors){
   const angle=POSE[phase][m.role]*(1-blend)+POSE.stand[m.role]*blend;
   if(angle===m.lastTarget&&gain===m.lastGain)continue;
   for(const axis of m.axes)m.raw.jointConfigureMotorPosition(m.joint.joint.handle,axis,axis===3?angle:0,m.kp*gain,m.kd*Math.sqrt(gain));
   m.lastTarget=angle;m.lastGain=gain;
  }
 }
 private com(){
  let mass=0,p=v(0,0,0),velocity=v(0,0,0);
  for(const part of this.members){const m=part.body.mass();mass+=m;p=add(p,mul(part.body.translation(),m));velocity=add(velocity,mul(part.body.linvel(),m));}
  return {mass,p:mul(p,1/mass),velocity:mul(velocity,1/mass)};
 }
 private midpoint(contacts:Part[]){let p=v(0,0,0);for(const f of contacts)p=add(p,f.body.translation());return mul(p,1/contacts.length);}
 // A bounded gameplay posture assist; only available while the body contacts the floor.
 // Do not directly alter transforms or add any net linear impulse to the ragdoll.
 private align(part:Part,target:V,kp:number,kd:number,cap:number){
  const current=up(part),angle=Math.acos(clamp(current.x*target.x+current.y*target.y+current.z*target.z,-1,1));
  let axis=cross(current,target);
  if(norm(axis)<1e-5&&angle>1)axis=rotate(v(1,0,0),part.body.rotation());
  const error=mul(normalized(axis),angle);
  const omega=part.body.angvel();
  const torque=bound(v(kp*error.x-kd*omega.x,0,kp*error.z-kd*omega.z),cap);
  part.body.applyTorqueImpulse(mul(torque,FIXED_DT),true);
 }
 // Leg/arm support is an equal-and-opposite actuator pair, not a force against a fixed
 // anchor. Real foot/hand contacts must carry its reaction. Strength caps every impulse.
 private support(body:Part,contacts:Part[],force:V,maxForce:number){
  if(!contacts.length)return;
  const impulse=mul(bound(force,maxForce),FIXED_DT);
  body.body.applyImpulse(impulse,true);
  for(const foot of contacts)foot.body.applyImpulse(mul(impulse,-1/contacts.length),true);
 }
 step(options:Options={}){
  const enabled=options.enabled??true,recoveryEnabled=options.recoveryEnabled??true,grabbed=options.grabbed??false;
  const strength=clamp(options.strength??this.strength,.25,2);this.strength=strength;
  if(!enabled){if(this.state!=='passive'||this.lastGain!==0)this.pose('stand',0);this.lastGain=0;this.state='passive';this.supportCount=0;return;}
  if(this.state==='passive')this.reset();
  this.lastGain=strength;
  const feet=this.feet.filter(f=>this.contact(f));this.supportCount=feet.length;
  const pelvis=this.pelvis.body.translation(),torso=this.torso.body.translation();
  const upright=Math.min(up(this.pelvis).y,up(this.torso).y);
  const down=pelvis.y<.69||(torso.y<1.10&&upright<.55);
  const stable=feet.length>0&&pelvis.y>1.0&&torso.y>1.38&&upright>.88;
  if(grabbed){this.state='balancing';this.downTime=this.phaseTime=this.stableTime=0;}
  else if(this.state==='balancing'){
   this.downTime=down?this.downTime+FIXED_DT:0;
   if(this.downTime>.28){this.state='fallen';this.phaseTime=0;}
  }
  if(this.state==='fallen'){
   this.pose('stand',.12*strength);
   if(!recoveryEnabled)return;
   this.phaseTime+=FIXED_DT;
   if(this.phaseTime<.45)return;
   this.state='recovering';this.phaseTime=this.stableTime=0;
  }
  const recovering=this.state==='recovering';
  if(recovering&&!recoveryEnabled){this.state='fallen';this.phaseTime=0;this.pose('stand',.12*strength);return;}
  if(recovering){
   this.phaseTime+=FIXED_DT;
   this.stableTime=stable?this.stableTime+FIXED_DT:0;
   if(this.stableTime>.45){this.reset();}
   else if(this.phaseTime>7){this.state='fallen';this.phaseTime=0;this.pose('stand',.12*strength);return;}
  }
  const com=this.com(),gravity=Math.max(0,this.lab.gravity);
  const handContacts=recovering?this.hands.filter(p=>this.contact(p)):[];
  const anyGround=feet.length>0||handContacts.length>0||(recovering&&this.members.some(p=>this.contact(p)));
  const crouching=recovering&&this.phaseTime<.85;
  const blend=recovering?clamp((this.phaseTime-1.6)/1.4,0,1):0;
  this.pose(crouching?'tuck':recovering?'rise':'stand',strength*(crouching?.7:1),blend);
  if(!anyGround||gravity<.1)return;
  const centre=feet.length?this.midpoint(feet):handContacts.length?this.midpoint(handContacts):com.p;
  const offset=sub(com.p,centre);
  const target=normalized(v(clamp(-offset.x*.7-com.velocity.x*.18,-.22,.22),1,clamp(-offset.z*.7-com.velocity.z*.18,-.22,.22)));
  // Correcting torso/pelvis orientation is intentionally a bounded external *angular*
  // assist for this game prototype, gated on floor contact; no aerial auto-uprighting.
  this.align(this.pelvis,target,210,15,145*strength);
  this.align(this.torso,target,240,20,160*strength);
  if(feet.length){
   const p=this.pelvis.body.linvel(),dx=centre.x-pelvis.x,dz=centre.z-.05-pelvis.z;
   const targetHeight=crouching?.72:recovering?(.86+.35*blend):1.20;
   const lift=clamp(com.mass*(gravity+24*(targetHeight-pelvis.y)-7*p.y),0,com.mass*gravity*1.65*strength);
   const lateral=bound(v(com.mass*(10*dx-4*p.x),0,com.mass*(10*dz-4*p.z)),com.mass*gravity*.30*strength);
   this.support(this.pelvis,feet,v(lateral.x,lift,lateral.z),com.mass*gravity*1.8*strength);
  }else if(recovering&&handContacts.length){
   const p=this.torso.body.linvel(),lift=clamp(com.mass*(gravity*.65+13*(1.15-torso.y)-4*p.y),0,com.mass*gravity*.9*strength);
   this.support(this.torso,handContacts,v(0,lift,0),com.mass*gravity*.9*strength);
  }
 }
}
