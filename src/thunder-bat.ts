import RAPIER from '@dimforge/rapier3d-compat';
import {FIXED_DT} from './clock.ts';
import {add,sub,mul,v,rotate,snapshot,mulQ,inv,rigCollisionBit,type V,type Pose,type RagdollLab,type Part} from './ragdoll.ts';
export const BAT_SCALE=.82;
export const BAT_BARREL_MASS=.70,BAT_GRIP_MASS=.26;
export const BAT_RETREAT_DISTANCE=1.38,BAT_APPROACH_DISTANCE=1.90;
export const RECHARGE_TICKS=240;
// Forward-angled grip: the barrel points away from the elbow without a bent wrist.
export const GRIP_ROTATION={x:Math.sin(3*Math.PI/8),y:0,z:0,w:Math.cos(3*Math.PI/8)};
export const STRIKE_MIN=.54*BAT_SCALE,STRIKE_MAX=1.457*BAT_SCALE;
export const electricKnockback=(impulse:number)=>2*Math.min(290,200+impulse*4);
export const litSegments=(charge:number)=>Math.max(0,Math.min(4,Math.floor(charge*4+1e-8)));
const norm=(a:V)=>Math.hypot(a.x,a.y,a.z);
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const unit=(a:V)=>norm(a)>1e-6?mul(a,1/norm(a)):v(0,0,1);
const cap=(a:V,n:number)=>norm(a)>n?mul(a,n/norm(a)):a;
export class ThunderBat{
 readonly body:RAPIER.RigidBody;readonly collider:RAPIER.Collider;readonly handleCollider:RAPIER.Collider;
 owner:number;hand:Part;readonly lab:RagdollLab;
 joint:RAPIER.ImpulseJoint|null;
 turnOffset=0;
 previous:Pose;current:Pose;remaining=0;discharges=0;private releasedTicks=0;
 constructor(lab:RagdollLab,owner:number,position?:V,yaw=0){
  this.lab=lab;this.owner=owner;
  if(!position)lab.enableFirmWrist(owner);
  const hand=position?null:lab.get('right hand',owner);
  const p=position??hand!.body.translation(),rotation=hand?mulQ(hand.body.rotation(),GRIP_ROTATION):mulQ({x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)},{x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});
  this.body=lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(rotation).setGravityScale(1).setLinearDamping(.18).setAngularDamping(.95).setCcdEnabled(true).setAdditionalSolverIterations(4));
  const bit=position||owner>=12?0x4000:rigCollisionBit(owner);
  // Two solid colliders; only the distal barrel can score attack damage.
  const groups=(bit<<16)|(position||owner>=12?0xffff:0xffff^bit),radius=.102*BAT_SCALE;
  this.collider=lab.world.createCollider(RAPIER.ColliderDesc.capsule((STRIKE_MAX-STRIKE_MIN)/2-radius,radius).setTranslation(0,(STRIKE_MIN+STRIKE_MAX)/2,0).setMass(BAT_BARREL_MASS).setFriction(.6).setRestitution(.12).setCollisionGroups(groups),this.body);
  const low=-.205*BAT_SCALE,high=STRIKE_MIN,gr=.065*BAT_SCALE;
  this.handleCollider=lab.world.createCollider(RAPIER.ColliderDesc.capsule((high-low)/2-gr,gr).setTranslation(0,(low+high)/2,0).setMass(BAT_GRIP_MASS).setFriction(.6).setRestitution(.08).setCollisionGroups(groups),this.body);
  this.previous=this.current=snapshot(this.body);
  this.hand=hand??{unit:owner,body:this.body,collider:this.collider,def:{name:'Thunder Bat',form:'capsule',at:v(0,0,0),size:v(.18,1.37,.18),mass:this.body.mass(),color:0xffffff},previous:this.previous,current:this.current};
  this.joint=hand?lab.world.createImpulseJoint(RAPIER.JointData.fixed(v(0,0,0),GRIP_ROTATION,v(0,0,0),{x:0,y:0,z:0,w:1}),hand.body,this.body,true):null;
  this.joint?.setContactsEnabled(false);if(hand){lab.registerWeaponCollider(this.collider,owner);lab.registerWeaponCollider(this.handleCollider,owner);}
 }
 attach(owner:number){
  if(this.joint)return false;const hand=this.lab.get('right hand',owner);
  if(norm(sub(hand.body.translation(),this.body.translation()))>.22)return false;
  this.lab.enableFirmWrist(owner);this.owner=owner;this.hand=hand;
  const groups=owner<12?(rigCollisionBit(owner)<<16)|(0xffff^rigCollisionBit(owner)):(0x4000<<16)|0xffff;for(const c of [this.collider,this.handleCollider]){c.setCollisionGroups(groups);this.lab.unregisterWeaponCollider(c);this.lab.registerWeaponCollider(c,owner);}
  this.joint=this.lab.world.createImpulseJoint(RAPIER.JointData.fixed(v(0,0,0),GRIP_ROTATION,v(0,0,0),{x:0,y:0,z:0,w:1}),hand.body,this.body,true);
  this.joint.setContactsEnabled(false);this.releasedTicks=0;return true;
 }
 get charged(){return this.remaining===0;}
 get charge(){return 1-this.remaining/RECHARGE_TICKS;}
 tick(){if(this.remaining>0)this.remaining--;if(!this.joint)this.releasedTicks++;}
 discharge(manual=false){if(!this.charged||(!this.joint&&!manual))return false;this.remaining=RECHARGE_TICKS;this.discharges++;return true;}
 get axis(){return rotate(v(0,1,0),this.body.rotation());}
 get tip(){return add(this.body.translation(),mul(this.axis,1.30*BAT_SCALE));}
 steer(desired:V,strength:number,attack=false,feed:V=v(0,0,0),powerSwing=false){
  if(!this.joint)return;
  const axis=this.axis,want=unit(desired),omega=this.body.angvel(),torso=this.lab.get('torso',this.owner);
  let error=cross(axis,want);const angle=Math.acos(Math.max(-1,Math.min(1,dot(axis,want))));
  if(norm(error)<.02&&dot(axis,want)<-.9)error=cross(axis,Math.abs(axis.y)<.8?v(0,1,0):v(1,0,0));
  error=mul(unit(error),angle);
  // Control the third rotational axis too: a directional vector alone leaves
  // free roll about the barrel. Keep the local back of the grip facing down.
  const back=rotate(v(0,0,1),this.body.rotation()),down=v(0,-1,0);
  const desiredBack=sub(down,mul(axis,dot(down,axis)));
  const rollError=norm(desiredBack)>.15?Math.atan2(dot(axis,cross(back,unit(desiredBack))),dot(back,unit(desiredBack))):0;
  error=add(error,mul(axis,rollError*.85));
  // Angular velocity servo in the principal inertia frame. A slender bat has
  // very little axial inertia: a uniform torque gain causes violent spin.
  // Limit commanded speed and acceleration, then scale impulse by inertia.
  const rawFeed=attack?cap(feed,powerSwing?16:10):torso.body.angvel();
  const transverse=sub(rawFeed,mul(axis,dot(rawFeed,axis)));
  const goal=cap(add(mul(error,powerSwing?17:attack?13:9),transverse),powerSwing?21:attack?15:9);
  const change=sub(goal,omega),axial=mul(axis,dot(change,axis));
  const delta=add(cap(mul(sub(change,axial),.66),powerSwing?7.5*strength:attack?5*strength:3.5*strength),cap(axial,18*strength));
  const frame=mulQ(this.body.rotation(),this.body.principalInertiaLocalFrame());
  const local=rotate(delta,inv(frame)),inertia=this.body.principalInertia();
  const impulse=cap(rotate(v(local.x*inertia.x,local.y*inertia.y,local.z*inertia.z),frame),powerSwing?2.0*strength:attack?1.4*strength:.65*strength);
  this.body.applyTorqueImpulse(impulse,true);torso.body.applyTorqueImpulse(mul(impulse,-1),true);
 }
 // Dissipate excess angular motion in the bat's inertia frame, rather than
 // snapping its pose or letting the low-inertia shaft whip uncontrollably.
 brakeSwing(strength:number){
  if(!this.joint)return;
  const omega=this.body.angvel(),speed=norm(omega);
  if(speed<=30)return;
  const delta=mul(omega,(30-speed)/speed);
  const frame=mulQ(this.body.rotation(),this.body.principalInertiaLocalFrame()),local=rotate(delta,inv(frame)),inertia=this.body.principalInertia();
  const impulse=cap(rotate(v(local.x*inertia.x,local.y*inertia.y,local.z*inertia.z),frame),3.0*strength);
  this.body.applyTorqueImpulse(impulse,true);
  this.lab.get('torso',this.owner).body.applyTorqueImpulse(mul(impulse,-1),true);
 }
 contactMotion(part:Part){
  const origin=this.body.translation(),axis=this.axis,p=part.body.translation(),delta=sub(p,origin);
  const along=Math.max(STRIKE_MIN,Math.min(STRIKE_MAX,dot(delta,axis)));
  const offset=mul(axis,along),point=add(origin,offset),normal=unit(sub(p,point));
  const velocity=add(this.body.linvel(),cross(this.body.angvel(),sub(point,this.body.worldCom()))),relative=sub(velocity,part.body.linvel());
  return {speed:Math.max(0,dot(relative,normal)),direction:norm(relative)>.2?unit(relative):normal,distance:norm(sub(p,point))};
 }
 drop(){
  if(!this.joint)return;
  this.lab.world.removeImpulseJoint(this.joint,true);this.joint=null;
  // Keep former-owner collision exclusion: the grip starts inside the fist.
  // Re-enabling that contact instantly injects separation impulses into the item.
  // Ground and other units remain solid, and the item retains its momentum.
  const groups=(0x4000<<16)|(this.owner<12?0xffff^rigCollisionBit(this.owner):0xffff);
  this.collider.setCollisionGroups(groups);this.handleCollider.setCollisionGroups(groups);
  this.body.setGravityScale(1,true);this.body.wakeUp();
 }
}
