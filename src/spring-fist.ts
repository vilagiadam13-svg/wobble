import RAPIER from '@dimforge/rapier3d-compat';
import {v,add,sub,mul,rotate,inv,mulQ,snapshot,type V,type Pose,type RagdollLab,type Part} from './ragdoll.ts';
import {FIXED_DT} from './clock.ts';
const len=(a:V)=>Math.hypot(a.x,a.y,a.z),dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z,cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const unit=(a:V)=>len(a)>1e-6?mul(a,1/len(a)):v(0,0,1),cap=(a:V,n:number)=>len(a)>n?mul(a,n/len(a)):a;
export const REST=.33,TRAVEL=.87;
export class SpringFist{
 readonly owner:number;readonly hand:Part;readonly lab:RagdollLab;readonly body:RAPIER.RigidBody;readonly glove:RAPIER.RigidBody;readonly collider:RAPIER.Collider;readonly housingCollider:RAPIER.Collider;
 joint:RAPIER.ImpulseJoint|null;rail:RAPIER.PrismaticImpulseJoint;
 previous:Pose;current:Pose;glovePrevious:Pose;gloveCurrent:Pose;
 age=0;firing=false;hit=false;shots=0;hits=0;private aim:V|null=null;
 constructor(lab:RagdollLab,owner:number){
 this.lab=lab;this.owner=owner;lab.enableWeaponWrist(owner);this.hand=lab.get('right hand',owner);
 const p=this.hand.body.translation(),q=this.hand.body.rotation(),g=add(p,rotate(v(0,0,REST),q));
 this.body=lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(q).setGravityScale(1).setLinearDamping(.25).setAngularDamping(.8).setAdditionalSolverIterations(6));
 this.glove=lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(g.x,g.y,g.z).setRotation(q).setGravityScale(1).setLinearDamping(.12).setAngularDamping(.7).setCcdEnabled(true).setAdditionalSolverIterations(6));
 const groups=((1<<owner)<<16)|(0xffff^(1<<owner));
 this.housingCollider=lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.14,.135,.16).setMass(.85).setCollisionGroups(groups),this.body);
 this.collider=lab.world.createCollider(RAPIER.ColliderDesc.ball(.17).setMass(.85).setRestitution(.12).setCollisionGroups(groups),this.glove);
 const id={x:0,y:0,z:0,w:1};
 this.joint=lab.world.createImpulseJoint(RAPIER.JointData.fixed(v(0,0,0),id,v(0,0,0),id),this.hand.body,this.body,true);this.joint.setContactsEnabled(false);
 this.rail=lab.world.createImpulseJoint(RAPIER.JointData.prismatic(v(0,0,REST),v(0,0,0),v(0,0,1)),this.body,this.glove,true) as RAPIER.PrismaticImpulseJoint;this.rail.setLimits(0,TRAVEL);this.rail.setContactsEnabled(false);
 this.previous=this.current=snapshot(this.body);this.glovePrevious=this.gloveCurrent=snapshot(this.glove);
 }
 get axis(){return rotate(v(0,0,1),this.body.rotation());}
 get extension(){return Math.max(0,Math.min(TRAVEL,dot(sub(this.glove.translation(),this.body.translation()),this.axis)-REST));}
 get ready(){return this.age<=0&&this.extension<.12&&!!this.joint;}
 fire(dir:V){if(!this.ready)return false;this.age=1.08;this.aim=unit(dir);this.hit=false;this.shots++;return true;}
 steer(desired:V,strength:number){if(!this.joint)return;const axis=this.axis,want=unit(this.aim??desired),err=cross(axis,want),angle=Math.acos(Math.max(-1,Math.min(1,dot(axis,want)))),e=mul(len(err)>.0001?unit(err):v(0,1,0),angle);
 const target=cap(mul(e,10),9),delta=cap(mul(sub(target,this.body.angvel()),.65),3.5*strength),frame=mulQ(this.body.rotation(),this.body.principalInertiaLocalFrame()),local=rotate(delta,inv(frame)),I=this.body.principalInertia();
 const impulse=cap(rotate(v(local.x*I.x,local.y*I.y,local.z*I.z),frame),.6*strength);this.body.applyTorqueImpulse(impulse,true);this.lab.get('torso',this.owner).body.applyTorqueImpulse(mul(impulse,-1),true);}
 drive(){if(!this.joint)return;const elapsed=1.08-this.age;this.firing=this.age>0&&elapsed<.18&&!this.hit;const target=this.firing?TRAVEL:0,axis=this.axis,vel=dot(sub(this.glove.linvel(),this.body.linvel()),axis),desired=Math.max(-5,Math.min(12,(target-this.extension)*28)),impulse=mul(axis,Math.max(-5,Math.min(7,(desired-vel)*.85)));this.glove.applyImpulse(impulse,true);this.body.applyImpulse(mul(impulse,-1),true);}
 tick(){this.age=Math.max(0,this.age-FIXED_DT);if(this.age===0)this.aim=null;}
 contactMotion(part:Part){const delta=sub(part.body.translation(),this.glove.translation()),normal=unit(delta),rel=sub(this.glove.linvel(),part.body.linvel());return {speed:Math.max(0,dot(rel,normal)),direction:unit(rel),distance:len(delta)};}
 drop(){if(!this.joint)return;this.lab.world.removeImpulseJoint(this.joint,true);this.joint=null;this.firing=false;this.age=0;this.aim=null;this.body.wakeUp();this.glove.wakeUp();}
 dispose(){this.drop();this.lab.world.removeRigidBody(this.glove);this.lab.world.removeRigidBody(this.body);}
}
