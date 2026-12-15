import RAPIER from '@dimforge/rapier3d-compat';
import {FIXED_DT} from './clock.ts';
import {add,sub,mul,v,rotate,snapshot,type V,type Pose,type RagdollLab,type Part} from './ragdoll.ts';
export const BAT_SCALE=.82;
export const RECHARGE_TICKS=120;
const norm=(a:V)=>Math.hypot(a.x,a.y,a.z);
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const unit=(a:V)=>norm(a)>1e-6?mul(a,1/norm(a)):v(0,0,1);
const cap=(a:V,n:number)=>norm(a)>n?mul(a,n/norm(a)):a;
export class ThunderBat{
 readonly body:RAPIER.RigidBody;readonly collider:RAPIER.Collider;
 readonly owner:number;readonly hand:Part;readonly lab:RagdollLab;
 joint:RAPIER.ImpulseJoint|null;
 previous:Pose;current:Pose;remaining=0;discharges=0;
 constructor(lab:RagdollLab,owner:number){
  this.lab=lab;this.owner=owner;this.hand=lab.get('right hand',owner);
  const p=this.hand.body.translation();
  this.body=lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}).setLinearDamping(.10).setAngularDamping(.30).setCcdEnabled(true).setAdditionalSolverIterations(4));
  const bit=1<<owner;
  // Match the narrow model's axial extent. Single continuous capsule avoids
  // double-counting solver contacts. Own unit is excluded while gripping.
  this.collider=lab.world.createCollider(RAPIER.ColliderDesc.capsule(.83*BAT_SCALE-.10*BAT_SCALE,.10*BAT_SCALE).setTranslation(0,.625*BAT_SCALE,0).setMass(1.7).setFriction(.6).setRestitution(.12).setCollisionGroups((bit<<16)|(0xffff^bit)),this.body);
  this.joint=lab.world.createImpulseJoint(RAPIER.JointData.spherical(v(0,0,0),v(0,0,0)),this.hand.body,this.body,true);
  this.joint.setContactsEnabled(false);
  this.previous=this.current=snapshot(this.body);
 }
 get charged(){return this.remaining===0;}
 get charge(){return 1-this.remaining/RECHARGE_TICKS;}
 tick(){if(this.remaining>0)this.remaining--;}
 discharge(){if(!this.charged||!this.joint)return false;this.remaining=RECHARGE_TICKS;this.discharges++;return true;}
 get axis(){return rotate(v(0,1,0),this.body.rotation());}
 get tip(){return add(this.body.translation(),mul(this.axis,1.30*BAT_SCALE));}
 steer(desired:V,strength:number,attack=false){
  if(!this.joint)return;
  const axis=this.axis,want=unit(desired),omega=this.body.angvel(),torso=this.lab.get('torso',this.owner);
  let error=cross(axis,want);if(norm(error)<.02&&dot(axis,want)<-.9)error=cross(axis,v(1,0,0));
  const relative=sub(omega,torso.body.angvel());
  const torque=cap(sub(mul(error,attack?95:38),mul(relative,attack?5:7)),(attack?80:34)*strength);
  const impulse=mul(torque,FIXED_DT);
  this.body.applyTorqueImpulse(impulse,true);torso.body.applyTorqueImpulse(mul(impulse,-1),true);
 }
 contactMotion(part:Part){
  const origin=this.body.translation(),axis=this.axis,p=part.body.translation(),delta=sub(p,origin);
  const along=Math.max(-.12,Math.min(1.42*BAT_SCALE,dot(delta,axis)));
  const offset=mul(axis,along),point=add(origin,offset),normal=unit(sub(p,point));
  const velocity=add(this.body.linvel(),cross(this.body.angvel(),offset)),relative=sub(velocity,part.body.linvel());
  return {speed:Math.max(0,dot(relative,normal)),direction:norm(relative)>.2?unit(relative):normal,distance:norm(sub(p,point))};
 }
 drop(){
  if(!this.joint)return;
  this.lab.world.removeImpulseJoint(this.joint,true);this.joint=null;
  this.collider.setCollisionGroups((0x4000<<16)|0xffff);
 }
}
