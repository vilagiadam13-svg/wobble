import RAPIER from '@dimforge/rapier3d-compat';
import {v,add,sub,mul,rotate,inv,mulQ,snapshot,rigCollisionBit,type V,type Pose,type RagdollLab,type Part} from './ragdoll.ts';
import {FIXED_DT} from './clock.ts';
const len=(a:V)=>Math.hypot(a.x,a.y,a.z),dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z,cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const unit=(a:V)=>len(a)>1e-6?mul(a,1/len(a)):v(0,0,1),cap=(a:V,n:number)=>len(a)>n?mul(a,n/len(a)):a;
export const REST=.33,TRAVEL=1.65,SHOT_TIME=1.60,FIRE_TIME=.29;
export const AIM_TIME=.045;
export const gloveScale=(extension:number)=>{const u=Math.max(0,Math.min(1,extension/TRAVEL));return 1+.85*u;};
export const fistKnockback=(impulse:number)=>Math.min(760,520+impulse*6);
export const SPLASH_RADIUS=1.85;
export const BOING_TIME=.20;
export function splashStrength(distance:number){return Math.max(0,1-distance/SPLASH_RADIUS);}
export function boingShape(time:number){const t=Math.max(0,Math.min(1,time/BOING_TIME));return t>=1?0:Math.sin(t*Math.PI*4)*(1-t)**2;}
export class SpringFist{
 owner:number;hand:Part;readonly lab:RagdollLab;readonly body:RAPIER.RigidBody;readonly glove:RAPIER.RigidBody;readonly collider:RAPIER.Collider;readonly housingCollider:RAPIER.Collider;
 joint:RAPIER.ImpulseJoint|null;rail:RAPIER.PrismaticImpulseJoint;
 previous:Pose;current:Pose;glovePrevious:Pose;gloveCurrent:Pose;
 age=0;firing=false;hit=false;shots=0;hits=0;parried=0;wasOutgoing=false;boingAge=BOING_TIME;boingStart=0;private boingDone=false;aimTime=0;aimTarget=-1;shotRange=0;minAimDot=1;previousScale=1;currentScale=1;private aim:V|null=null;private manual=false;
 constructor(lab:RagdollLab,owner:number,position?:V,yaw=0){
 this.lab=lab;this.owner=owner;if(!position)lab.enableWeaponWrist(owner);
 const hand=position?null:lab.get('right hand',owner),p=position??hand!.body.translation(),q=hand?.body.rotation()??{x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)},g=add(p,rotate(v(0,0,REST),q));
 this.body=lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(q).setGravityScale(1).setLinearDamping(.25).setAngularDamping(.8).setAdditionalSolverIterations(6));
 this.glove=lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(g.x,g.y,g.z).setRotation(q).setGravityScale(1).setLinearDamping(.12).setAngularDamping(.7).setCcdEnabled(true).setAdditionalSolverIterations(6));
 const groups=position||owner>=12?(0x4000<<16)|0xffff:(rigCollisionBit(owner)<<16)|(0xffff^rigCollisionBit(owner));
 this.housingCollider=lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.14,.135,.16).setMass(.85).setCollisionGroups(groups),this.body);
 this.collider=lab.world.createCollider(RAPIER.ColliderDesc.ball(.17).setMass(.85).setRestitution(.12).setCollisionGroups(groups),this.glove);
 if(hand){lab.registerWeaponCollider(this.housingCollider,owner);lab.registerWeaponCollider(this.collider,owner);}
 const id={x:0,y:0,z:0,w:1};
 this.joint=hand?lab.world.createImpulseJoint(RAPIER.JointData.fixed(v(0,0,0),id,v(0,0,0),id),hand.body,this.body,true):null;this.joint?.setContactsEnabled(false);
 this.rail=lab.world.createImpulseJoint(RAPIER.JointData.prismatic(v(0,0,REST),v(0,0,0),v(0,0,1)),this.body,this.glove,true) as RAPIER.PrismaticImpulseJoint;this.rail.setLimits(0,TRAVEL);this.rail.setContactsEnabled(false);
 this.previous=this.current=snapshot(this.body);this.glovePrevious=this.gloveCurrent=snapshot(this.glove);
 this.hand=hand??{unit:owner,body:this.body,collider:this.housingCollider,def:{name:'Spring Fist',form:'box',at:v(0,0,0),size:v(.29,.27,.36),mass:this.body.mass(),color:0xffffff},previous:this.previous,current:this.current};
 }
 attach(owner:number){
  if(this.joint||this.age>0||this.extension>.12)return false;const hand=this.lab.get('right hand',owner);
  if(len(sub(hand.body.translation(),this.body.translation()))>.22)return false;
  this.lab.enableWeaponWrist(owner);this.owner=owner;this.hand=hand;
  const groups=(0x4000<<16)|0xffff;for(const c of [this.collider,this.housingCollider]){c.setCollisionGroups(groups);this.lab.unregisterWeaponCollider(c);this.lab.registerWeaponCollider(c,owner);}
  const id={x:0,y:0,z:0,w:1};this.joint=this.lab.world.createImpulseJoint(RAPIER.JointData.fixed(v(0,0,0),id,v(0,0,0),id),hand.body,this.body,true);
  this.joint.setContactsEnabled(false);return true;
 }
 get axis(){return rotate(v(0,0,1),this.body.rotation());}
 private extensionAlong(axis:V){return Math.max(0,Math.min(TRAVEL,dot(sub(this.glove.translation(),this.body.translation()),axis)-REST));}
 get extension(){return this.extensionAlong(this.axis);}
 isReadyAt(extension?:number){return this.age<=0&&(extension??this.extension)<.12;}
 get ready(){return this.isReadyAt()&&!!this.joint;}
 fire(dir:V,manual=false){if(!(manual?this.isReadyAt():this.ready))return false;this.manual=manual;this.age=SHOT_TIME;this.aim=unit(dir);this.hit=false;this.boingDone=false;this.boingAge=BOING_TIME;this.shots++;this.aimTime=0;this.firing=true;return true;}
 get outgoing(){return (!!this.joint||this.manual)&&this.age>0&&SHOT_TIME-this.age<FIRE_TIME&&!this.hit;}
 get scale(){return gloveScale(this.extension);}
 startBoing(extension?:number){if(this.boingDone)return;this.boingDone=true;this.boingAge=0;this.boingStart=extension??this.extension;}
 finishHit(parry=false){this.hit=true;this.firing=false;if(parry)this.parried++;else this.hits++;this.startBoing();}
 steer(desired:V,strength:number){if(!this.joint)return;const axis=this.axis,want=unit(this.aim??desired),err=cross(axis,want),angle=Math.acos(Math.max(-1,Math.min(1,dot(axis,want)))),e=mul(len(err)>.0001?unit(err):v(0,1,0),angle);
 const target=cap(mul(e,13),11),delta=cap(mul(sub(target,this.body.angvel()),.72),4.5*strength),frame=mulQ(this.body.rotation(),this.body.principalInertiaLocalFrame()),local=rotate(delta,inv(frame)),I=this.body.principalInertia();
 const offset=sub(this.glove.worldCom(),this.body.worldCom()),perp=sub(delta,mul(axis,dot(delta,axis)));
 // The launcher and glove rotate as one constrained assembly. Account for
 // the glove's offset mass when applying a bounded angular correction.
 const extra=Math.min(.65,.075+this.glove.mass()*dot(offset,offset)*.55);
 const impulse=cap(add(rotate(v(local.x*I.x,local.y*I.y,local.z*I.z),frame),mul(perp,extra)),.95*strength);this.body.applyTorqueImpulse(impulse,true);this.lab.get('torso',this.owner).body.applyTorqueImpulse(mul(impulse,-1),true);}
 drive(){
 // Nothing moves either rail body until the impulses at the end of
 // this drive. Reuse its exact current extension and axis throughout.
 const axis=this.axis,extension=this.extensionAlong(axis);
 this.previousScale=this.currentScale;this.currentScale=gloveScale(extension);this.collider.setRadius(.17*this.currentScale);const outgoing=this.outgoing;this.wasOutgoing=outgoing;this.firing=outgoing;
 if(this.age>0&&!this.boingDone&&!outgoing)this.startBoing(extension);
 const t=Math.min(1,this.boingAge/BOING_TIME),bounce=this.boingAge<BOING_TIME?Math.max(0,this.boingStart*(1-t)+.20*boingShape(this.boingAge)):0;
 const target=this.firing?TRAVEL:bounce,vel=dot(sub(this.glove.linvel(),this.body.linvel()),axis),desired=Math.max(-7,Math.min(15,(target-extension)*32)),impulse=mul(axis,Math.max(-5,Math.min(8,(desired-vel)*.85)));this.glove.applyImpulse(impulse,true);this.body.applyImpulse(mul(impulse,-1),true);}
 tick(){this.boingAge=Math.min(BOING_TIME,this.boingAge+FIXED_DT);this.age=Math.max(0,this.age-FIXED_DT);if(this.age===0){this.aim=null;this.manual=false;}this.firing=this.outgoing;}
 contactMotion(part:Part){const delta=sub(part.body.translation(),this.glove.translation()),normal=unit(delta),rel=sub(this.glove.linvel(),part.body.linvel());return {speed:Math.max(0,dot(rel,normal)),direction:unit(rel),distance:len(delta)};}
 drop(){if(!this.joint)return;this.lab.world.removeImpulseJoint(this.joint,true);this.joint=null;this.manual=false;this.firing=false;this.wasOutgoing=false;this.boingAge=BOING_TIME;this.age=0;this.aim=null;this.aimTime=0;this.body.wakeUp();this.glove.wakeUp();}
 dispose(){this.drop();this.lab.world.removeRigidBody(this.glove);this.lab.world.removeRigidBody(this.body);}
}
