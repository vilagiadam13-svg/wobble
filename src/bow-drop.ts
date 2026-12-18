import RAPIER from '@dimforge/rapier3d-compat';
import {FIXED_DT} from './clock.ts';
import {add,sub,mul,v,snapshot,type Part,type Pose,type Q,type V,type RagdollLab} from './ragdoll.ts';

export const LOOSE_BOW_CAP=16;
export const LOOSE_BOW_LIFE=28;
const limbs=[[-.785,-.19],[-.575,-.020],[-.29,.041],[0,0],[.29,.041],[.575,-.020],[.785,-.19]] as const;
const mag=(p:V)=>Math.hypot(p.x,p.y,p.z);
const bound=(p:V,n:number)=>mul(p,Math.min(1,n/Math.max(.0001,mag(p))));
export function bowHoldPose(hand:Part,aim:V|null):Pose{
 const {p,q}=snapshot(hand.body);
 if(!aim)return {p:add(p,v(0,.055,0)),q};
 // Match Three's bow aim (+Z to normalized direction) when leaving the hand.
 const w=1+aim.z,n=Math.hypot(aim.y,aim.x,w);
 const facing:Q=n<.000001?{x:0,y:-1,z:0,w:0}:{x:-aim.y/n,y:aim.x/n,z:0,w:w/n};
 return {p:add(p,v(0,.055,0)),q:facing};
}
export type BowKnock={cue:'bow-wood'|'bow-string';point:V;id:number;strength:number};
export type LooseBow={id:number;part:Part;age:number;preVelocity:V;lastKnock:number;lastString:number;protected:boolean};
export class BowDrops{
 readonly loose:LooseBow[]=[];
 private serial=0;
 private readonly lab:RagdollLab;
 private readonly knocks:BowKnock[]=[];
 constructor(lab:RagdollLab){this.lab=lab;}
 release(hand:Part,aim:V|null,held?:Part|null){
  if(this.loose.length>=LOOSE_BOW_CAP)this.remove(this.loose.find(w=>w.part!==held)??this.loose[0]);
  const pose=bowHoldPose(hand,aim),p=pose.p;
  const speed=bound(hand.body.linvel(),6),spin=bound(hand.body.angvel(),9);
  const body=this.lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(pose.q).setLinvel(speed.x,speed.y,speed.z).setAngvel(spin).setLinearDamping(.22).setAngularDamping(.55).setCcdEnabled(true));
  const colliders:RAPIER.Collider[]=[];
  for(let i=1;i<limbs.length;i++){
   const [ay,az]=limbs[i-1],[by,bz]=limbs[i],angle=Math.atan2(bz-az,by-ay),r=i===3||i===4?.052:.035;
   const desc=RAPIER.ColliderDesc.capsule(Math.hypot(by-ay,bz-az)*.5,r)
    .setTranslation(0,(ay+by)*.5,(az+bz)*.5).setRotation({x:Math.sin(angle/2),y:0,z:0,w:Math.cos(angle/2)})
    .setMass(.105).setRestitution(.22).setFriction(.68);
   // No dangerous launch from bow tips intersecting the body at release.
   // Red and blue share an identical shape. The string is visual, not solid.
   const collider=this.lab.world.createCollider(desc.setCollisionGroups((0x4000<<16)|0xffff),body);
   colliders.push(collider);this.lab.setBowReleaseGrace(collider,hand.unit);
  }
  const id=++this.serial,part:Part={unit:-1000-id,def:{name:'Loose Bow',at:v(0,0,0),size:v(.11,1.66,.35),form:'capsule',mass:.63,color:0x9b6840},body,collider:colliders[0],colliders,previous:pose,current:pose};
  const item:LooseBow={id,part,age:0,preVelocity:speed,lastKnock:-2,lastString:-2,protected:true};
  this.loose.push(item);
  return item;
 }
 take(w:LooseBow){
  if(!this.loose.includes(w)||!w.part.body.isValid())return false;
  this.remove(w);return true;
 }
 private remove(w:LooseBow){
  const at=this.loose.indexOf(w);if(at>=0)this.loose.splice(at,1);
  if(w.protected)for(const c of w.part.colliders??[])this.lab.setBowReleaseGrace(c,null);
  if(w.part.body.isValid())this.lab.world.removeRigidBody(w.part.body);
 }
 step(held?:Part|null){
  for(const w of [...this.loose]){
   const {part}=w;
   if(!part.body.isValid()){this.remove(w);continue;}
   w.age+=FIXED_DT;
   part.previous=part.current;part.current=snapshot(part.body);
   if(w.age>LOOSE_BOW_LIFE&&part!==held||part.current.p.y< -4){this.remove(w);continue;}
   // Terrain, props and other fighters collide immediately. Only the exact
   // owner rig is excluded during this brief spawn separation.
   if(w.protected&&w.age>=.16){for(const c of part.colliders??[])this.lab.setBowReleaseGrace(c,null);w.protected=false;}
   const velocity=part.body.linvel();
   if(w.age>FIXED_DT&&!part.body.isSleeping()&&w.age-w.lastKnock>.125){
    const shift=mag(sub(velocity,w.preVelocity));let impulse=0;
    if(shift>.32||mag(w.preVelocity)>1.3)for(const c of part.colliders??[]){
     this.lab.world.contactPairsWith(c,o=>this.lab.world.contactPair(c,o,m=>{
      for(let j=0;j<m.numContacts();j++)impulse=Math.max(impulse,m.contactImpulse(j));
     }));
    }
    if(impulse>.075&&(shift>.30||mag(w.preVelocity)>1.45)){
     w.lastKnock=w.age;const point=part.current.p,strength=Math.min(.48,.16+impulse*.23);
     this.knocks.push({cue:'bow-wood',point,id:w.id,strength});
     if(impulse>.24&&w.age-w.lastString>.38){w.lastString=w.age;this.knocks.push({cue:'bow-string',point,id:w.id,strength:strength*.45});}
    }
   }
   w.preVelocity=velocity;
  }
 }
 takeEvents(){return this.knocks.splice(0);}
}
