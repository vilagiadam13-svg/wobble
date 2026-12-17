import RAPIER from '@dimforge/rapier3d-compat';
import {FIXED_DT} from './clock.ts';
import {add,sub,mul,v,rotate,mulQ,inv,snapshot,rigCollisionBit,type V,type Pose,type Part,type RagdollLab} from './ragdoll.ts';

type Q={x:number;y:number;z:number;w:number};
const axisQ=(axis:V,a:number):Q=>({x:axis.x*Math.sin(a/2),y:axis.y*Math.sin(a/2),z:axis.z*Math.sin(a/2),w:Math.cos(a/2)});
const identity:Q={x:0,y:0,z:0,w:1};
const norm=(a:V)=>Math.hypot(a.x,a.y,a.z);
const bound=(a:V,n:number)=>norm(a)>n?mul(a,n/norm(a)):a;
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const unit=(a:V)=>norm(a)>1e-6?mul(a,1/norm(a)):v(0,0,1);
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
// Exact approved knight-motion viewer binds; body origin is palm/grip.
// Bind constants must be independent of ragdoll.ts initialization.
const bindMul=(a:Q,b:Q):Q=>({x:a.w*b.x+a.x*b.w+a.y*b.z-a.z*b.y,y:a.w*b.y-a.x*b.z+a.y*b.w+a.z*b.x,z:a.w*b.z+a.x*b.y-a.y*b.x+a.z*b.w,w:a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z});
const bindUnit=(x:number,y:number,z:number):V=>{const n=Math.hypot(x,y,z);return {x:x/n,y:y/n,z:z/n};};
const shieldNormal=bindUnit(.84,-.15,.52),shieldFrom={x:-shieldNormal.z,y:0,z:shieldNormal.x,w:1-shieldNormal.y};
const shieldN=Math.hypot(shieldFrom.x,shieldFrom.z,shieldFrom.w);
export const FOOTMAN_SWORD_BIND=bindMul(bindMul(axisQ({x:0,y:0,z:1},-1.35),axisQ({x:1,y:0,z:0},.62)),axisQ({x:0,y:1,z:0},1));
export const FOOTMAN_SHIELD_BIND=bindMul({x:-shieldFrom.x/shieldN,y:0,z:-shieldFrom.z/shieldN,w:shieldFrom.w/shieldN},axisQ({x:0,y:1,z:0},-.08));
export type FootmanItemKind='sword'|'shield';
export class FootmanItem{
 readonly body:RAPIER.RigidBody;readonly collider:RAPIER.Collider;readonly colliders:RAPIER.Collider[];
 readonly hand:Part;readonly kind:FootmanItemKind;readonly owner:number;readonly lab:RagdollLab;
 joint:RAPIER.ImpulseJoint|null;previous:Pose;current:Pose;
 private disposed=false;
 constructor(lab:RagdollLab,owner:number,kind:FootmanItemKind){
  this.lab=lab;this.owner=owner;this.kind=kind;this.hand=lab.get(kind==='sword'?'right hand':'left hand',owner);
  const bind=kind==='sword'?FOOTMAN_SWORD_BIND:FOOTMAN_SHIELD_BIND,p=this.hand.body.translation(),q=mulQ(this.hand.body.rotation(),bind);
  this.body=lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(q).setGravityScale(1).setLinearDamping(.18).setAngularDamping(.8).setCcdEnabled(true).setAdditionalSolverIterations(12));
  const groups=(0x4000<<16)|0xffff;
  const create=(desc:RAPIER.ColliderDesc,mass:number)=>lab.world.createCollider(desc.setMass(mass).setFriction(.55).setRestitution(.08).setCollisionGroups(groups),this.body);
  if(kind==='sword'){
   // Convex blade follows the approved diamond section and tapered tip.
   const vertices:number[]=[];
   for(const [y,w,d] of [[.134,.075,.026],[.727,.052,.019]])vertices.push(-w,y,0,0,y,d,w,y,0,0,y,-d);
   vertices.push(0,.955,0);
   const blade=RAPIER.ColliderDesc.convexHull(new Float32Array(vertices));if(!blade)throw Error('invalid sword blade hull');
   this.collider=create(blade,.58);
   this.colliders=[this.collider,create(RAPIER.ColliderDesc.cuboid(.155,.024,.0385).setTranslation(0,.111,0),.13),create(RAPIER.ColliderDesc.capsule(.077,.043).setTranslation(0,-.025,0),.19)];
  }else{
   // Convex physical shield follows the outer approved shield profile,
   // including thickness; there is no invisible blocking volume.
   const outline=[[0,-.46],[.25,-.28],[.35,-.06],[.39,.31],[.34,.46],[-.34,.46],[-.39,.31],[-.35,-.06],[-.25,-.28]],vertices:number[]=[];
   for(const [x,y] of outline)vertices.push(x,y,.116,x,y,.166,x*.88,y*.89,.191);
   const plate=RAPIER.ColliderDesc.convexHull(new Float32Array(vertices));if(!plate)throw Error('invalid shield hull');
   this.collider=create(plate,1.05);this.colliders=[this.collider,create(RAPIER.ColliderDesc.cuboid(.033,.125,.028),.15)];
  }
  for(const c of this.colliders)lab.registerWeaponCollider(c,owner);
  this.joint=lab.world.createImpulseJoint(RAPIER.JointData.fixed(v(0,0,0),bind,v(0,0,0),identity),this.hand.body,this.body,true);
  this.joint.setContactsEnabled(false);this.previous=this.current=snapshot(this.body);
 }
 capture(){this.previous=this.current;}
 sync(){this.current=snapshot(this.body);}
 get axis(){return rotate(v(0,1,0),this.body.rotation());}
 get tip(){return add(this.body.translation(),mul(this.axis,.955));}
 // Inertia-aware bounded angular assist. The torso receives the opposite
 // angular impulse. No teleportation or kinematic strike trajectory.
 steer(want:V,strength:number,attack=false){
  if(!this.joint)return;
  const axis=rotate(this.kind==='sword'?v(0,1,0):v(0,0,1),this.body.rotation()),desired=unit(want);
  const angle=Math.acos(Math.max(-1,Math.min(1,dot(axis,desired))));
  let e=cross(axis,desired);if(norm(e)<.001&&angle>2)e=cross(axis,Math.abs(axis.y)<.8?v(0,1,0):v(1,0,0));
  const target=bound(mul(unit(e),angle*(attack?12:7)),attack?14:7);
  const dw=bound(mul(sub(target,this.body.angvel()),.55),(attack?5:3)*strength);
  const frame=mulQ(this.body.rotation(),this.body.principalInertiaLocalFrame()),local=rotate(dw,inv(frame)),I=this.body.principalInertia();
  const impulse=bound(rotate(v(local.x*I.x,local.y*I.y,local.z*I.z),frame),(attack?.85:.38)*strength);
  this.body.applyTorqueImpulse(impulse,true);this.lab.get('torso',this.owner).body.applyTorqueImpulse(mul(impulse,-1),true);
 }
 drop(){
  if(!this.joint||this.disposed)return;
  this.lab.world.removeImpulseJoint(this.joint,true);this.joint=null;
  // Retain original owner exclusion while the grip overlaps the hand.
  // Other units and ground stay solid, with original release velocity.
  for(const c of this.colliders)c.setCollisionGroups((0x4000<<16)|(this.owner<12?0xffff^rigCollisionBit(this.owner):0xffff));
  this.body.setAdditionalSolverIterations(4);this.body.wakeUp();
 }
 dispose(){
  if(this.disposed)return;this.drop();this.disposed=true;
  for(const c of this.colliders)this.lab.unregisterWeaponCollider(c);
  this.lab.world.removeRigidBody(this.body);
 }
}
export class FootmanWeapons{
 readonly sword:FootmanItem;readonly shield:FootmanItem;readonly lab:RagdollLab;readonly unit:number;
 private disposed=false;
 constructor(lab:RagdollLab,unit:number){
  this.lab=lab;this.unit=unit;lab.enableFirmWrist(unit);
  this.sword=new FootmanItem(lab,unit,'sword');this.shield=new FootmanItem(lab,unit,'shield');
 }
 capture(){this.sword.capture();this.shield.capture();}
 sync(){this.sword.sync();this.shield.sync();}
 drop(){this.sword.drop();this.shield.drop();}
 dispose(){if(this.disposed)return;this.disposed=true;this.sword.dispose();this.shield.dispose();}
 // One physical arm target per hand, with bounded equal/opposite impulse.
 // phase 0..1 is the attack sweep; undefined is the default carry pose.
 drive(target:V,strength:number,phase?:number,guarded=false){
  if(this.disposed)return;
  const torso=this.lab.get('torso',this.unit),p=torso.body.translation(),dir=unit(v(target.x-p.x,0,target.z-p.z)),right=v(dir.z,0,-dir.x);
  const attack=phase!==undefined,u=Math.max(0,Math.min(1,phase??0)),ease=u*u*(3-2*u);
  const yaw=attack?.72-1.30*ease:.35;
  const radial=add(mul(dir,Math.cos(yaw)),mul(right,Math.sin(yaw)));
  const sweep=attack?Math.cos(Math.PI*u):.45;
  const swordDir=guarded&&attack?unit(add(radial,v(0,.52-.65*ease,0))):unit(add(mul(dir,.85),add(mul(right,sweep*(attack?1.05:.30)),v(0,attack?.12:.65,0))));
  const pull=(item:FootmanItem,goal:V,cap:number)=>{
   if(!item.joint)return;const hand=item.hand,relative=sub(hand.body.linvel(),torso.body.linvel());
   const impulse=mul(bound(sub(mul(sub(goal,hand.body.translation()),attack?500:300),mul(relative,24)),cap*strength),FIXED_DT);
   hand.body.applyImpulse(impulse,true);torso.body.applyImpulse(mul(impulse,-1),true);
  };
  if(guarded&&attack&&this.sword.joint){
   // Shoulder-driven cut. A palm-only pull left the blade pointed
   // outward/upward against two shields in the real guarded duel.
   // Drive the actual upper arm and forearm along a reachable arc.
   const shoulder=add(p,rotate(v(.39,.16,0),torso.body.rotation()));
   const reach=.53+.10*Math.sin(Math.PI*u),height=.15+.12*Math.sin(Math.PI*u)-.08*ease;
   const handGoal=add(shoulder,add(mul(radial,reach),v(0,height,0)));
   const upper=this.lab.get('right upper arm',this.unit),fore=this.lab.get('right forearm',this.unit);
   const offset=sub(handGoal,shoulder),axis=unit(offset),d=Math.max(.36,Math.min(.76,norm(offset))),a=.45,b=.47,along=(a*a-b*b+d*d)/(2*d);
   const down=v(0,-1,0),bend=unit(sub(down,mul(axis,dot(down,axis))));
   const elbow=add(shoulder,add(mul(axis,along),mul(bend,Math.sqrt(Math.max(0,a*a-along*along)))));
   for(const [part,goal,cap] of [[upper,mul(add(shoulder,elbow),.5),240],[fore,add(elbow,mul(sub(handGoal,elbow),.40)),200],[this.sword.hand,handGoal,270]] as [Part,V,number][]){
    const h=part.body.translation(),relative=sub(part.body.linvel(),add(torso.body.linvel(),cross(torso.body.angvel(),sub(h,p))));
    const impulse=mul(bound(sub(mul(sub(goal,h),520),mul(relative,26)),cap*strength),FIXED_DT);
    part.body.applyImpulse(impulse,true);torso.body.applyImpulseAtPoint(mul(impulse,-1),h,true);
   }
  }else pull(this.sword,add(p,add(mul(dir,attack?.60:.30),add(mul(right,.36+sweep*.14),v(0,attack?.04:-.32,0)))),attack?340:170);
  // A shield is a guard, not a second high-force actuator pushing against
  // an opposing shield every tick. Keep it nearer the body during a
  // guarded duel and yield under contact while maintaining real solidity.
  pull(this.shield,add(p,add(mul(dir,guarded?.20:.42),add(mul(right,guarded?-.43:-.36),v(0,guarded?-.23:-.10,0)))),guarded?70:190);
  this.sword.steer(swordDir,strength,attack);this.shield.steer(dir,strength*(guarded?.30:1));
 }
}
