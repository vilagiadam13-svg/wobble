import RAPIER from '@dimforge/rapier3d-compat';
import {add,sub,mul,rotate,v,type Part,type RagdollLab,type V,type Q} from './ragdoll.ts';
import {LOG_TRAP,RAM_TRAP,LOG_LEVER,logCentres} from './arena-layout.ts';
import {fractureGroups,panelVolume} from './crate-shell.ts';
type Motion={p:V;q:Q;com:V;vel:V;omega:V};
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const identity={x:0,y:0,z:0,w:1};
export function impactWork(impulse:number,closing:number){return closing>=3&&impulse>=2?.5*impulse*closing:0;}
export class ArenaDestruction{
 private motion=new Map<number,Motion>();private colliderPose=new Map<number,{p:V;q:Q}>();private stress=new Map<Part,number>();
 private logs:Part[]=[];private bindings:RAPIER.ImpulseJoint[]=[];private logStress=0;
 private logLever:Part|null=null;private ramLever:Part|null=null;ram:Part|null=null;private ramLatch:RAPIER.ImpulseJoint|null=null;
 cratesBroken=0;logsReleased=false;ramReleased=false;
 reset(){this.motion.clear();this.colliderPose.clear();this.stress.clear();this.logs=[];this.bindings=[];this.logStress=0;this.logLever=null;this.ramLever=null;this.ram=null;this.ramLatch=null;this.cratesBroken=0;this.logsReleased=false;this.ramReleased=false;}
 private makeLever(lab:RagdollLab,name:string,p:V){
  const ground=lab.ground?.parent();if(!ground)return null;
  const lever=lab.spawnCustomProp(name,'box',v(.22,.85,.22),2,0xa44b39,p,identity);if(!lever)return null;
  const joint=lab.world.createImpulseJoint(RAPIER.JointData.revolute(sub(add(p,v(0,-.425,0)),ground.translation()),v(0,-.425,0),v(1,0,0)),ground,lever.body,true) as RAPIER.RevoluteImpulseJoint;
  joint.setContactsEnabled(false);joint.setLimits(-.80,.80);joint.configureMotorPosition(0,20,3);
  return lever;
 }
 installLogs(lab:RagdollLab){
  const q={x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2};
  for(const p of logCentres()){const log=lab.spawnCustomProp('Log','cylinder',v(LOG_TRAP.radius*2,LOG_TRAP.logLength,LOG_TRAP.radius*2),LOG_TRAP.mass,0x98633c,p,q);if(log)this.logs.push(log);}
  const ground=lab.ground?.parent();if(!ground||this.logs.length!==3)return;
  for(const p of this.logs){const a=sub(p.body.translation(),ground.translation());this.bindings.push(lab.world.createImpulseJoint(RAPIER.JointData.fixed(a,q,v(0,0,0),identity),ground,p.body,true));}
  this.logLever=this.makeLever(lab,'Log lever',LOG_LEVER);
  const a=RAM_TRAP.angle,r={x:Math.sin(a/2),y:0,z:0,w:Math.cos(a/2)},offset=v(0,RAM_TRAP.length,0),p=sub(RAM_TRAP.pivot,rotate(offset,r));
  this.ram=lab.spawnCustomProp('Swing ram','box',RAM_TRAP.size,RAM_TRAP.mass,0x98633c,p,r);
  if(this.ram){
   const b=this.ram.body;
   const hinge=lab.world.createImpulseJoint(RAPIER.JointData.revolute(sub(RAM_TRAP.pivot,ground.translation()),offset,v(1,0,0)),ground,b,true);
   hinge.setContactsEnabled(false);
   this.ramLatch=lab.world.createImpulseJoint(RAPIER.JointData.fixed(sub(p,ground.translation()),r,v(0,0,0),identity),ground,b,true);
   this.ramLatch.setContactsEnabled(false);
   this.ramLever=this.makeLever(lab,'Ram lever',RAM_TRAP.lever);
  }
 }
 capture(lab:RagdollLab){
  this.motion.clear();this.colliderPose.clear();
  if(!lab.props.some(p=>p.def.name==='Crate')&&(this.logsReleased||!this.logs.length)&&(this.ramReleased||!this.ram))return;
  lab.world.forEachRigidBody(b=>{if(!b.isDynamic())return;this.motion.set(b.handle,{p:b.translation(),q:b.rotation(),com:b.worldCom(),vel:b.linvel(),omega:b.angvel()});
   for(let i=0;i<b.numColliders();i++){const c=b.collider(i);this.colliderPose.set(c.handle,{p:c.translation(),q:c.rotation()});}
  });
 }
 private velocity(b:RAPIER.RigidBody|null,point:V){const m=b?this.motion.get(b.handle):null;return m?add(m.vel,cross(m.omega,sub(point,m.com))):v(0,0,0);}
 private work(lab:RagdollLab,p:Part,ignore:Part[]=[]){
  let total=0;if(!this.motion.has(p.body.handle))return 0;
  for(const col of p.colliders??[p.collider])lab.world.contactPairsWith(col,b=>{
   if(ignore.some(x=>x.body.handle===b.parent()?.handle))return;
   const other=b.parent(),a=this.colliderPose.get(col.handle),m2=this.colliderPose.get(b.handle);if(!a)return;
   lab.world.contactPair(col,b,(m,flip)=>{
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
 private pulled(p:Part|null){return !!p&&Math.abs(rotate(v(0,1,0),p.body.rotation()).z)>.26;}
 resolve(lab:RagdollLab,held?:Part|null){
  for(const p of [...lab.props]){
   if(p.def.name!=='Crate'||!p.shell)continue;
   const work=this.work(lab,p),stress=(this.stress.get(p)??0)+Math.max(0,work-7);
   this.stress.set(p,stress);
   if(stress<30||held===p)continue;
   const groups=fractureGroups(lab.sceneSeed^Math.imul(-p.unit,2654435761));
   const debris=lab.props.filter(p=>p.def.name==='Wood fragment').length;
   if(debris+groups.length>24||lab.props.length+groups.length-1>64)continue;
   const pose=p.body.translation(),q=p.body.rotation(),vel=p.body.linvel(),omega=p.body.angvel(),mass=p.body.mass(),panels=p.shell;
   const volume=panels.reduce((s,p)=>s+panelVolume(p),0),com=p.body.worldCom();
   this.stress.delete(p);lab.removeProp(p);this.cratesBroken++;
   for(const ids of groups){
    const faces=ids.map(i=>panels[i]),vol=faces.reduce((s,p)=>s+panelVolume(p),0);
    const center=mul(faces.reduce((s,p)=>add(s,mul(p.p,panelVolume(p))),v(0,0,0)),1/vol);
    const shell=faces.map(p=>({...p,p:sub(p.p,center)}));
    const size=v(0,0,0);
    for(const f of shell){
     const x=rotate(v(f.size.x/2,0,0),f.q),y=rotate(v(0,f.size.y/2,0),f.q),z=rotate(v(0,0,f.size.z/2),f.q);
     for(const k of ['x','y','z'] as const)size[k]=Math.max(size[k],2*(Math.abs(f.p[k])+Math.abs(x[k])+Math.abs(y[k])+Math.abs(z[k])));
    }
    const r=rotate(center,q),position=add(pose,r),piece=lab.spawnCustomProp('Wood fragment','box',size,mass*vol/volume,0xab7747,position,q,shell);
    if(piece){piece.body.setLinvel(add(vel,cross(omega,sub(position,com))),true);piece.body.setAngvel(omega,true);}
   }
  }
  if(!this.logsReleased&&this.logs.length){
   this.logStress+=this.logs.reduce((sum,p)=>sum+Math.max(0,this.work(lab,p,this.logs)-9),0);
   if(this.logStress>=35||this.pulled(this.logLever)){for(const j of this.bindings)lab.world.removeImpulseJoint(j,true);this.bindings=[];this.logsReleased=true;for(const p of this.logs)p.body.wakeUp();}
  }
  if(!this.ramReleased&&this.ram&&this.ramLatch&&(this.pulled(this.ramLever)||this.work(lab,this.ram)>45)){
   lab.world.removeImpulseJoint(this.ramLatch,true);this.ramLatch=null;this.ramReleased=true;this.ram.body.wakeUp();
  }
 }
}
