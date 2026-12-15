import RAPIER from '@dimforge/rapier3d-compat';
import {add,sub,mul,rotate,v,type Part,type RagdollLab,type V,type Q} from './ragdoll.ts';
type Motion={p:V;q:Q;com:V;vel:V;omega:V};
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
export function impactWork(impulse:number,closing:number){return closing>=3&&impulse>=2?.5*impulse*closing:0;}
export class ArenaDestruction{
 private motion=new Map<number,Motion>();private stress=new Map<Part,number>();
 private logs:Part[]=[];private bindings:RAPIER.ImpulseJoint[]=[];private logStress=0;
 cratesBroken=0;logsReleased=false;
 reset(){this.motion.clear();this.stress.clear();this.logs=[];this.bindings=[];this.logStress=0;this.cratesBroken=0;this.logsReleased=false;}
 installLogs(lab:RagdollLab){
  const q={x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2};
  for(let i=0;i<3;i++){const z=-6.40+i*.70,y=.46-(z+5.7)*.32+.46;
   const p=lab.spawnCustomProp('Log','cylinder',v( .66,2.85,.66),30,0x98633c,v(0,y,z),q);if(p)this.logs.push(p);
  }
  const ground=lab.ground?.parent();if(!ground||this.logs.length!==3)return;
  // Bind the bundle to the ramp until the lashings fail. Fixed constraints
  // preserve the starting pose; removal leaves actual velocity and gravity.
  for(const p of this.logs){const a=sub(p.body.translation(),ground.translation());this.bindings.push(lab.world.createImpulseJoint(RAPIER.JointData.fixed(a,q,v(0,0,0),{x:0,y:0,z:0,w:1}),ground,p.body,true));}
 }
 capture(lab:RagdollLab){
  this.motion.clear();
  if(!lab.props.some(p=>p.def.name==='Crate')&&(this.logsReleased||!this.logs.length))return;
  lab.world.forEachRigidBody(b=>{if(!b.isDynamic())return;this.motion.set(b.handle,{p:b.translation(),q:b.rotation(),com:b.worldCom(),vel:b.linvel(),omega:b.angvel()});});
 }
 private velocity(b:RAPIER.RigidBody|null,point:V){const m=b?this.motion.get(b.handle):null;return m?add(m.vel,cross(m.omega,sub(point,m.com))):v(0,0,0);}
 private work(lab:RagdollLab,p:Part,ignore:Part[]=[]){
  let total=0;const a=this.motion.get(p.body.handle);if(!a)return 0;
  lab.world.contactPairsWith(p.collider,b=>{
   if(ignore.some(x=>x.collider.handle===b.handle))return;
   const other=b.parent(),m2=other?this.motion.get(other.handle):null;
   lab.world.contactPair(p.collider,b,(m,flip)=>{
    const normal=flip?mul(m.normal(),-1):m.normal();
    for(let i=0;i<m.numContacts();i++){
     const pa=flip?m.localContactPoint2(i):m.localContactPoint1(i),pb=flip?m.localContactPoint1(i):m.localContactPoint2(i);
     const point=pa?add(a.p,rotate(pa,a.q)):a.p,otherPoint=m2&&pb?add(m2.p,rotate(pb,m2.q)):point;
     const closing=Math.max(0,dot(sub(this.velocity(p.body,point),this.velocity(other,otherPoint)),normal));
     total+=impactWork(Math.max(0,m.contactImpulse(i)),closing);
    }
   });
  });return total;
 }
 resolve(lab:RagdollLab,held?:Part|null){
  // Never remove a rigid body while the pointer holds it. Its accumulated
  // damage is retained and resolved as soon as the mouse releases it.
  for(const p of [...lab.props]){
   if(p.def.name!=='Crate')continue;
   const work=this.work(lab,p),stress=(this.stress.get(p)??0)+Math.max(0,work-7);
   this.stress.set(p,stress);
   if(stress<30||held===p)continue;
   const debris=lab.props.filter(p=>p.def.name==='Wood fragment').length;
   if(debris+4>24||lab.props.length+3>64)continue;
   const pose=p.body.translation(),q=p.body.rotation(),vel=p.body.linvel(),omega=p.body.angvel(),mass=p.body.mass();
   this.stress.delete(p);lab.removeProp(p);this.cratesBroken++;
   // Four massive pieces inherit the parent rigid body's velocity field.
   // No explosion or extra energy is inserted by the fracture.
   for(const x of [-.195,.195])for(const z of [-.195,.195]){
    const r=rotate(v(x,0,z),q),piece=lab.spawnCustomProp('Wood fragment','box',v(.38,.76,.38),mass/4,0xab7747,add(pose,r),q);
    if(piece){piece.body.setLinvel(add(vel,cross(omega,r)),true);piece.body.setAngvel(omega,true);}
   }
  }
  if(!this.logsReleased&&this.logs.length){
   this.logStress+=this.logs.reduce((sum,p)=>sum+Math.max(0,this.work(lab,p,this.logs)-9),0);
   if(this.logStress>=55){for(const j of this.bindings)lab.world.removeImpulseJoint(j,true);this.bindings=[];this.logsReleased=true;for(const p of this.logs)p.body.wakeUp();}
  }
 }
}
