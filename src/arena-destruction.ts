import RAPIER from '@dimforge/rapier3d-compat';
import {add,sub,mul,rotate,v,type Part,type RagdollLab,type V,type Q} from './ragdoll.ts';
import {LOG_TRAP,logCentres,logTrapRotation} from './arena-layout.ts';
import {barrelPanels,barrelFractureGroups} from './barrel-shell.ts';
import {fractureGroups,panelVolume} from './crate-shell.ts';
type Motion={p:V;q:Q;com:V;vel:V;omega:V};
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const identity={x:0,y:0,z:0,w:1};
export function impactWork(impulse:number,closing:number){return closing>=3&&impulse>=2?.5*impulse*closing:0;}
export type TimberEffect={point:V;strength:number;kind:'slam'|'roll'|'blast';velocity:V};
export function timberSlamStrength(impulse:number,closing:number){
 if(closing<1.6||impulse<30)return 0;
 return Math.min(1,Math.max(0,(.5*impulse*closing-45)/420));
}
// Fictional one-shot game effect at the foot of the timber ramp. All
// distances and velocity changes here are gameplay parameters, not a
// real-world explosive model. The actual solver supplies the contact.
export const TRAP_BLAST_RADIUS=4.2;
export const TRAP_BLAST_TOE=LOG_TRAP.length/2*Math.cos(LOG_TRAP.angle)+.12*Math.sin(LOG_TRAP.angle);
export function trapBlastEligible(point:V,velocity:V,impulse:number){
 const a=LOG_TRAP.yaw,c=Math.cos(a),s=Math.sin(a),x=point.x-LOG_TRAP.p.x,z=point.z-LOG_TRAP.p.z;
 const along=x*s+z*c,side=x*c-z*s,forward=velocity.x*s+velocity.z*c;
 return [point.x,point.y,point.z,velocity.x,velocity.y,velocity.z,impulse].every(Number.isFinite)&&
  along>=TRAP_BLAST_TOE-.12&&along<=TRAP_BLAST_TOE+3&&Math.abs(side)<=LOG_TRAP.width/2+.4&&forward>=1.5&&impulse>=20;
}
export class ArenaDestruction{
 private motion=new Map<number,Motion>();private colliderPose=new Map<number,{p:V;q:Q}>();private stress=new Map<Part,number>();
 private logs:Part[]=[];private bindings:RAPIER.ImpulseJoint[]=[];private logStress=0;
 private effects:TimberEffect[]=[];private effectTick=0;private lastSlam=new Map<Part,number>();private lastRoll=new Map<Part,number>();
 drainEffects(){return this.effects.splice(0);}
 cratesBroken=0;barrelsBroken=0;logsReleased=false;blastTriggered=false;
 reset(){this.effects=[];this.effectTick=0;this.lastSlam.clear();this.lastRoll.clear();this.motion.clear();this.colliderPose.clear();this.stress.clear();this.logs=[];this.bindings=[];this.logStress=0;this.cratesBroken=0;this.barrelsBroken=0;this.logsReleased=false;this.blastTriggered=false;}
 releaseLogs(lab:RagdollLab){
  if(this.logsReleased||this.logs.length!==5)return false;
  for(const j of this.bindings)lab.world.removeImpulseJoint(j,true);
  this.bindings=[];this.logsReleased=true;for(const p of this.logs)p.body.wakeUp();return true;
 }
 installLogs(lab:RagdollLab){
  const q=logTrapRotation({x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2});
  for(const p of logCentres()){const log=lab.spawnCustomProp('Log','cylinder',v(LOG_TRAP.radius*2,LOG_TRAP.logLength,LOG_TRAP.radius*2),LOG_TRAP.mass,0x98633c,p,q);if(log)this.logs.push(log);}
  const ground=lab.ground?.parent();if(!ground||this.logs.length!==5)return;
  for(const p of this.logs){const a=sub(p.body.translation(),ground.translation());this.bindings.push(lab.world.createImpulseJoint(RAPIER.JointData.fixed(a,q,v(0,0,0),identity),ground,p.body,true));}
 }
 capture(lab:RagdollLab){
  this.motion.clear();this.colliderPose.clear();
  if(!lab.props.some(p=>p.def.name==='Crate'||p.def.name==='Barrel'||p.def.name==='Heavy block')&&!this.logs.length)return;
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
     // impactWork returns zero below 2 N·s. Avoid computing two
     // world-space points and relative velocity for resting contacts.
     const impulse=Math.max(0,m.contactImpulse(i));if(impulse<2)continue;
     const pa=flip?m.localContactPoint2(i):m.localContactPoint1(i),pb=flip?m.localContactPoint1(i):m.localContactPoint2(i);
     const point=pa?add(a.p,rotate(pa,a.q)):a.p,otherPoint=m2&&pb?add(m2.p,rotate(pb,m2.q)):point;
     const closing=Math.max(0,dot(sub(this.velocity(p.body,point),this.velocity(other,otherPoint)),normal));
     total+=impactWork(impulse,closing);
    }
   });
  });return total;
 }
 private triggerBlast(lab:RagdollLab,point:V,velocity:V,held?:Part|null){
  if(this.blastTriggered)return;
  this.blastTriggered=true;
  const delta=(p:V,horizontal:number,vertical:number):V|null=>{
   const dx=p.x-point.x,dy=p.y-point.y,dz=p.z-point.z,distance=Math.hypot(dx,dy,dz);
   if(!Number.isFinite(distance)||distance>=TRAP_BLAST_RADIUS)return null;
   const falloff=1-distance/TRAP_BLAST_RADIUS,radial=Math.hypot(dx,dz);
   // At the exact center choose the downhill direction deterministically.
   const x=radial>1e-5?dx/radial:Math.sin(LOG_TRAP.yaw),z=radial>1e-5?dz/radial:Math.cos(LOG_TRAP.yaw);
   return v(x*horizontal*falloff,vertical*falloff,z*horizontal*falloff);
  };
  // One bounded velocity budget per rig, apportioned by body mass. Apply
  // the same velocity delta to all limbs, so a nearby rig is not torn apart
  // by a different per-limb radial force. No scripted HP or KO.
  for(let i=0;i<lab.units.length;i++){
   const rig=lab.units[i],pelvis=rig?.get('pelvis');if(!pelvis||lab.sinkingUnits.has(i)||held?.unit===i)continue;
   const dv=delta(pelvis.body.translation(),5.8,3.2);if(!dv)continue;
   for(const p of rig.values())if(p.body.isDynamic())p.body.applyImpulse(mul(dv,p.body.mass()),true);
  }
  for(const p of lab.props){
   if(p===held||this.logs.includes(p)||!p.body.isDynamic())continue;
   const dv=delta(p.body.worldCom(),3.4,2.1);if(!dv)continue;
   // Small loose objects move readily; heavy stone retains its weight.
   // Cap total impulse as well as velocity change for props.
   p.body.applyImpulse(mul(dv,Math.min(p.body.mass(),45)),true);
  }
  this.effects.push({kind:'blast',point,strength:1,velocity});
 }
 private groundEffects(lab:RagdollLab,held?:Part|null){
  this.effectTick++;if(!lab.ground)return;
  let blast:{point:V;velocity:V;impulse:number}|null=null;
  const heavy=lab.props.filter(p=>p.def.name==='Heavy block'||this.logsReleased&&p.def.name==='Log');
  for(const p of heavy){
   const motion=this.motion.get(p.body.handle);if(!motion)continue;
   let impulse=0,closing=0,point:V|null=null,contact=false;
   for(const surface of new Set([lab.ground,lab.terrain])){if(!surface)continue;lab.world.contactPair(p.collider,surface,(m,flip)=>{
    for(let i=0;i<m.numContacts();i++){
     const j=Math.max(0,m.contactImpulse(i));if(j<=0)continue;contact=true;impulse+=j;
     const local=flip?m.localContactPoint1(i):m.localContactPoint2(i);
     const groundPoint=local?add(surface.translation(),rotate(local,surface.rotation())):v(motion.p.x,0,motion.p.z);
     // Only the five actual released trap logs may activate the one-shot
     // effect, and only on a real downstream terrain solver contact.
     if(!this.blastTriggered&&this.logsReleased&&p!==held&&this.logs.includes(p)&&local&&trapBlastEligible(groundPoint,motion.vel,j)&&(!blast||j>blast.impulse))
      blast={point:groundPoint,velocity:motion.vel,impulse:j};
     const speed=Math.max(0,-this.velocity(p.body,groundPoint).y);
     if(!point||speed>closing){closing=speed;point=groundPoint;}
    }
   });}
   if(!contact||!point)continue;
   const strength=timberSlamStrength(impulse,closing),speed=Math.hypot(motion.vel.x,motion.vel.z);
   if(strength>.04&&this.effectTick-(this.lastSlam.get(p)??-100)>=18){
    this.lastSlam.set(p,this.effectTick);this.lastRoll.set(p,this.effectTick);this.effects.push({kind:'slam',point,strength,velocity:motion.vel});
   }else if(speed>1.3&&Math.hypot(motion.omega.x,motion.omega.y,motion.omega.z)>.8&&this.effectTick-(this.lastRoll.get(p)??-100)>=12){
    this.lastRoll.set(p,this.effectTick);this.effects.push({kind:'roll',point,strength:Math.min(.5,speed*.08),velocity:motion.vel});
   }
  }
  // TypeScript does not track assignments made inside contact callbacks.
  const trigger=blast as {point:V;velocity:V;impulse:number}|null;
  if(trigger)this.triggerBlast(lab,trigger.point,trigger.velocity,held);
  if(this.effects.length>20)this.effects.splice(0,this.effects.length-20);
 }
 private retireEscapedFragments(lab:RagdollLab,held?:Part|null){
  // No age limit: reachable debris remains physical indefinitely. This
  // plane is well below the lowest playable ground in both current arenas.
  // Never retire a fragment during a grab, in zero/upward gravity, or
  // while it is moving upward toward the playable space.
  if(!(lab.gravity>0))return;
  for(const p of [...lab.props]){
   if(p===held||(p.def.name!=='Wood fragment'&&p.def.name!=='Barrel fragment')||!p.body.isDynamic())continue;
   if(p.body.translation().y>=-20||p.body.linvel().y>0)continue;
   this.motion.delete(p.body.handle);
   for(const c of p.colliders??[p.collider])this.colliderPose.delete(c.handle);
   this.stress.delete(p);
   lab.removeProp(p);
  }
 }
 resolve(lab:RagdollLab,held?:Part|null){
  this.groundEffects(lab,held);
  this.retireEscapedFragments(lab,held);
  for(const p of [...lab.props]){
   const barrel=p.def.name==='Barrel';if(!barrel&&(p.def.name!=='Crate'||!p.shell))continue;
   const work=this.work(lab,p),stress=(this.stress.get(p)??0)+Math.max(0,work-(barrel?12:7));
   this.stress.set(p,stress);
   if(stress<(barrel?55:30)||held===p)continue;
   const seed=lab.sceneSeed^Math.imul(-p.unit,2654435761),groups=barrel?barrelFractureGroups(seed):fractureGroups(seed);
   const debris=lab.props.filter(p=>p.def.name==='Wood fragment'||p.def.name==='Barrel fragment').length;
   if(debris+groups.length>24||lab.props.length+groups.length-1>64)continue;
   const pose=p.body.translation(),q=p.body.rotation(),vel=p.body.linvel(),omega=p.body.angvel(),mass=p.body.mass(),panels=barrel?barrelPanels(p.def.size):p.shell!;
   const volume=panels.reduce((s,p)=>s+panelVolume(p),0),com=p.body.worldCom();
   this.stress.delete(p);lab.removeProp(p);if(barrel)this.barrelsBroken++;else this.cratesBroken++;
   const pieces=groups.map(ids=>{
    const faces=ids.map(i=>panels[i]),vol=faces.reduce((s,p)=>s+panelVolume(p),0);
    const center=mul(faces.reduce((s,p)=>add(s,mul(p.p,panelVolume(p))),v(0,0,0)),1/vol);
    const length=Math.hypot(center.x,center.y,center.z);
    const outward=length>.001?mul(center,1/length):v(0,0,0);
    return {faces,vol,center,outward};
   });
   // Release the compressed shell when the bands fail. Use a small,
   // work-limited, mass-balanced separation velocity, not an explosion.
   const burst=barrel?Math.min(3.0,Math.sqrt(Math.max(0,stress-55)*.12/mass)+1.2):0;
   const average=mul(pieces.reduce((sum,p)=>add(sum,mul(p.outward,p.vol)),v(0,0,0)),1/volume);
   for(const {faces,vol,center,outward} of pieces){
    const shell=faces.map(p=>({...p,p:sub(p.p,center)}));
    const size=v(0,0,0);
    for(const f of shell){
     const x=rotate(v(f.size.x/2,0,0),f.q),y=rotate(v(0,f.size.y/2,0),f.q),z=rotate(v(0,0,f.size.z/2),f.q);
     for(const k of ['x','y','z'] as const)size[k]=Math.max(size[k],2*(Math.abs(f.p[k])+Math.abs(x[k])+Math.abs(y[k])+Math.abs(z[k])));
    }
    const r=rotate(center,q),position=add(pose,r),piece=lab.spawnCustomProp(barrel?'Barrel fragment':'Wood fragment','box',size,mass*vol/volume,0xab7747,position,q,shell);
    if(piece){piece.body.setLinvel(add(add(vel,cross(omega,sub(position,com))),rotate(mul(sub(outward,average),burst),q)),true);piece.body.setAngvel(omega,true);}
   }
  }
  if(!this.logsReleased&&this.logs.length){
   this.logStress+=this.logs.reduce((sum,p)=>sum+Math.max(0,this.work(lab,p,this.logs)-9),0);
   if(this.logStress>=35)this.releaseLogs(lab);
  }
 }
}
