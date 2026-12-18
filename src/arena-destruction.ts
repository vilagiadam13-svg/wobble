import type {CapturedColliderGeometry} from './physical-contacts.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import {add,sub,mul,rotate,v,type Part,type RagdollLab,type V,type Q} from './ragdoll.ts';
import {LOG_TRAP,logCentres,logTrapRotation} from './arena-layout.ts';
import {barrelPanels,barrelFractureGroups} from './barrel-shell.ts';
import {fractureGroups,panelVolume} from './crate-shell.ts';
type Motion={p?:V;com:V;vel:V;omega:V};
export type CheckedRigVelocity={vel?:V;omega?:V};
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const identity={x:0,y:0,z:0,w:1};
export function impactWork(impulse:number,closing:number){return closing>=3&&impulse>=2?.5*impulse*closing:0;}
export type TimberEffect={point:V;strength:number;kind:'slam'|'roll'|'blast';velocity:V;material?:'rock'|'log'};
export type PropAudio={kind:'crate'|'cratebreak'|'barrel'|'barrelbreak'|'barrelroll';point:V;energy:number};
export function timberSlamStrength(impulse:number,closing:number){
 if(closing<1.6||impulse<30)return 0;
 return Math.min(1,Math.max(0,(.5*impulse*closing-45)/420));
}
// Game-only impact effect; the physics solver supplies actual contact work.
export const TRAP_BLAST_RADIUS=6.5;
export const IMPACT_LOG_RECHARGE=36;
export const IMPACT_LOG_QUIET=6;
const BLAST_LANDING_SOLVER_TICKS=120,BLAST_LANDING_ITERATIONS=24;
export function impactLogEligible(impulse:number,closing:number){
 return Number.isFinite(impulse)&&Number.isFinite(closing)&&impulse>=20&&closing>=2.2&&impactWork(impulse,closing)>=45;
}
export class ArenaDestruction{
 private motion=new Map<number,Motion>();private colliderPose=new Map<number,{p:V;q:Q}>();private stress=new Map<Part,number>();
 private readonly motionRecords:Motion[]=[];private readonly poseRecords:{p:V;q:Q}[]=[];private readonly groundSources=new Set<number>();
 private logs:Part[]=[];private bindings:RAPIER.ImpulseJoint[]=[];private logStress=0;private impactEpisodes=new Map<number,number>();private lastBlast=-100;private recoilChain=0;
 private landingSolvers=new Map<number,{original:number;until:number}>();
 private effects:TimberEffect[]=[];private effectTick=0;private lastSlam=new Map<Part,number>();private lastRoll=new Map<Part,number>();
 private propAudio:PropAudio[]=[];private lastPropAudio=new WeakMap<Part,number>();
 drainEffects(){return this.effects.splice(0);}
 drainPropAudio(){return this.propAudio.splice(0);}
 cratesBroken=0;barrelsBroken=0;logsReleased=false;blastTriggered=false;blastCount=0;
 // Uses the same fracture limits and held-object guard as impact damage.
 addPowderStress(part:Part,amount:number){
  if(!(amount>0)||!(part.def.name==='Barrel'||part.def.name==='Crate'&&part.shell))return;
  this.stress.set(part,Math.min(180,(this.stress.get(part)??0)+amount));
 }
 isImpactLog(part:Part){return this.logs.length===5&&this.logs[1]===part;}
 reset(){this.effects=[];this.propAudio=[];this.lastPropAudio=new WeakMap();this.effectTick=0;this.lastSlam.clear();this.lastRoll.clear();this.motion.clear();this.colliderPose.clear();this.motionRecords.length=this.poseRecords.length=0;this.groundSources.clear();this.stress.clear();this.logs=[];this.bindings=[];this.logStress=0;this.cratesBroken=0;this.barrelsBroken=0;this.logsReleased=false;this.blastTriggered=false;this.blastCount=0;this.impactEpisodes.clear();this.lastBlast=-100;this.recoilChain=0;this.landingSolvers.clear();}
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
 needsMotion(lab:RagdollLab){return this.logs.length>0||lab.props.some(p=>p.def.name==='Crate'||p.def.name==='Barrel'||p.def.name==='Heavy block');}
 capture(lab:RagdollLab,checked?:ReadonlyMap<number,CheckedRigVelocity>,geometry?:ReadonlyMap<number,CapturedColliderGeometry>){
  this.motion.clear();this.colliderPose.clear();
  if(!checked&&!this.needsMotion(lab))return;
  // Body orientation is never consumed; body position is used only by the
  // ground-effect fallback when a manifold lacks its local contact point.
  // Keep the original iteration and every dynamic collider pose/velocity.
  const groundSources=this.groundSources;
  groundSources.clear();
  for(const p of lab.props)if(p.def.name==='Heavy block'||p.def.name==='Log')groundSources.add(p.body.handle);
  let bodyIndex=0,colliderIndex=0;
  // Records live only through the current physics step. Reuse the
  // wrappers, not the sampled world transforms or body handles.
  lab.world.forEachRigidBody(b=>{
   if(!b.isDynamic())return;
   const fresh=checked?.get(b.handle);
   // Normal rig limbs have the same pose and mass properties through the
   // intervening impulses. The Spring glove can change collider radius,
   // so it (and all unowned objects) must still read its actual center.
   const rig=geometry?lab.rigPartOfBody(b.handle):undefined;
   const priorBody=rig?geometry?.get(rig.collider.handle):undefined;
   const center=priorBody?.part===rig&&priorBody?.body===b?priorBody?.com:undefined;
   const p=groundSources.has(b.handle)?b.translation():undefined,com=center??b.worldCom(),vel=fresh?.vel??b.linvel(),omega=fresh?.omega??b.angvel();
   let motion=this.motionRecords[bodyIndex];
   if(motion){motion.p=p;motion.com=com;motion.vel=vel;motion.omega=omega;}
   else this.motionRecords[bodyIndex]=motion={p,com,vel,omega};
   this.motion.set(b.handle,motion);bodyIndex++;
   const colliders=b.numColliders();
   for(let i=0;i<colliders;i++){
    const c=b.collider(i),handle=c.handle,sample=geometry?.get(handle),prior=sample?.collider===c?sample:undefined;
    const p=prior?.pos??c.translation(),q=prior?.rot??c.rotation();
    let pose=this.poseRecords[colliderIndex];
    if(pose){pose.p=p;pose.q=q;}else this.poseRecords[colliderIndex]=pose={p,q};
    this.colliderPose.set(handle,pose);colliderIndex++;
   }
  });
 }
 // Read-only samples for another pass immediately following capture.
 // Their records are reusable and never held beyond this solver step.
 capturedBodyMotion(handle:number):Readonly<Motion>|undefined{return this.motion.get(handle);}
 capturedColliderPose(handle:number):Readonly<{p:V;q:Q}>|undefined{return this.colliderPose.get(handle);}
 private velocity(b:RAPIER.RigidBody|null,point:V){const m=b?this.motion.get(b.handle):null;return m?add(m.vel,cross(m.omega,sub(point,m.com))):v(0,0,0);}
 private work(lab:RagdollLab,p:Part,ignore:Part[]=[],hear?:(energy:number,point:V)=>void){
  let total=0;if(!this.motion.has(p.body.handle))return 0;
  for(const col of p.colliders??[p.collider])lab.world.contactPairsWith(col,b=>{
   if(ignore.some(x=>x.body.handle===b.parent()?.handle))return;
   const other=b.parent(),a=this.colliderPose.get(col.handle),m2=this.colliderPose.get(b.handle);if(!a)return;
   lab.world.contactPair(col,b,(m,flip)=>{
    const normal=flip?mul(m.normal(),-1):m.normal();
    for(let i=0;i<m.numContacts();i++){
     // impactWork returns zero below 2 N·s. Avoid computing two
     // world-space points and relative velocity for resting contacts.
     const impulse=Math.max(0,m.contactImpulse(i));if(impulse<(hear?.65:2))continue;
     const pa=flip?m.localContactPoint2(i):m.localContactPoint1(i),pb=flip?m.localContactPoint1(i):m.localContactPoint2(i);
     const point=pa?add(a.p,rotate(pa,a.q)):a.p,otherPoint=m2&&pb?add(m2.p,rotate(pb,m2.q)):point;
     const closing=Math.max(0,dot(sub(this.velocity(p.body,point),this.velocity(other,otherPoint)),normal));
     total+=impactWork(impulse,closing);
    if(hear&&closing>.85)hear(.5*impulse*closing,point);
    }
   });
  });return total;
 }
 private boostLandingSolver(body:RAPIER.RigidBody){
  // The actual armed landing trace separated a shin/foot joint by .483m
  // after launch. Increase solver accuracy for that connected rig's
  // landing window, not the impulse or global solver settings.
  const key=body.handle,old=this.landingSolvers.get(key);
  if(old){old.until=this.effectTick+BLAST_LANDING_SOLVER_TICKS;return;}
  const original=body.additionalSolverIterations();
  body.setAdditionalSolverIterations(Math.max(original,BLAST_LANDING_ITERATIONS));
  this.landingSolvers.set(key,{original,until:this.effectTick+BLAST_LANDING_SOLVER_TICKS});
 }
 private restoreLandingSolvers(lab:RagdollLab){
  for(const [handle,entry] of this.landingSolvers){
   const body=lab.world.getRigidBody(handle);
   if(!body){this.landingSolvers.delete(handle);continue;}
   if(this.effectTick>=entry.until){body.setAdditionalSolverIterations(entry.original);this.landingSolvers.delete(handle);}
  }
 }
 // Cartoon sandbox recoil: the marked log remains reusable, but its
 // own burst launches it and other released logs. Mass-scaled solver
 // impulses (not teleports) preserve the original collider identities.
 private launchLogs(lab:RagdollLab,point:V,velocity:V,held?:Part|null){
  if(!this.logsReleased)return;
  for(const [i,p] of this.logs.entries()){
   const body=p.body;if(body===held?.body||!body.isDynamic()||!lab.props.includes(p))continue;
   const com=body.worldCom(),offset=sub(com,point),distance=Math.hypot(offset.x,offset.y,offset.z),source=this.isImpactLog(p);
   if(!Number.isFinite(distance)||(!source&&distance>=8))continue;
   const horizontal=Math.hypot(offset.x,offset.z),fallback=Math.hypot(velocity.x,velocity.z);
   const dir=horizontal>.05?v(offset.x/horizontal,0,offset.z/horizontal):fallback>.05?v(-velocity.x/fallback,0,-velocity.z/fallback):v(-Math.sin(LOG_TRAP.yaw),0,-Math.cos(LOG_TRAP.yaw));
   const falloff=source?1:1-distance/8,vel=body.linvel();
   // Only add available velocity in the launch direction. Never stack
   // unbounded upward or radial increments on a fast-moving log.
   // A continuous self-propelled bounce sequence spends its launch budget.
   // Every eligible impact still emits the full visual burst and launches
   // other objects; a fresh throw or quiet interval restores source recoil.
   const recoil=source?Math.pow(.58,this.recoilChain):1;
   const radial=Math.max(0,Math.min((source?2.8:10)*falloff*recoil,14-dot(vel,dir)));
   const lift=Math.max(0,Math.min((source?6.4:7.2)*falloff*recoil,10-vel.y));
   const dv=add(mul(dir,radial),v(0,lift,0)),impulse=mul(dv,body.mass());
   const w=body.angvel(),spin=Math.hypot(w.x,w.y,w.z);
   const lever=rotate(v(0,(i%2===0?1:-1)*.34*Math.max(0,1-spin/9),0),body.rotation());
   body.applyImpulseAtPoint(impulse,add(com,lever),true);
  }
 }
 private triggerBlast(lab:RagdollLab,point:V,velocity:V,held?:Part|null){
  this.recoilChain=this.blastTriggered&&this.effectTick-this.lastBlast<120?Math.max(0,Math.min(8,this.recoilChain+1)):0;
  this.blastTriggered=true;this.blastCount++;this.lastBlast=this.effectTick;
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
   // A rig already in its launch/landing window must not receive another
   // full impulse on every bounce of the source. Its real collisions and
   // ordinary ragdoll damage remain enabled, as do all log launches.
   if(this.landingSolvers.has(pelvis.body.handle))continue;
   const requested=delta(pelvis.body.translation(),9.5,4.8);if(!requested)continue;
   // Repeated bursts must not indefinitely add speed to an airborne rig.
   // Use the pelvis velocity to limit the shared outward/lift increment,
   // then distribute the same delta to every connected body as before.
   const vel=pelvis.body.linvel(),h=Math.hypot(requested.x,requested.z),dir=h>1e-5?v(requested.x/h,0,requested.z/h):v(0,0,0);
   const radial=Math.max(0,Math.min(h,14-dot(vel,dir))),lift=Math.max(0,Math.min(requested.y,8-vel.y));
   const dv=add(mul(dir,radial),v(0,lift,0));
   if(Math.hypot(dv.x,dv.y,dv.z)>3)this.boostLandingSolver(pelvis.body);
   for(const p of rig.values())if(p.body.isDynamic())p.body.applyImpulse(mul(dv,p.body.mass()),true);
   // Attached equipment shares the rig's velocity increment, avoiding a
   // needless shock at the wrist or the fist's internal rail.
   const bat=lab.weapons.get(i),fist=lab.fists.get(i);
   if(bat?.joint&&bat.body!==held?.body)bat.body.applyImpulse(mul(dv,bat.body.mass()),true);
   if(fist?.joint&&fist.body!==held?.body)for(const b of [fist.body,fist.glove])b.applyImpulse(mul(dv,b.mass()),true);
  }
  for(const p of lab.props){
   if(p.body===held?.body||this.logs.includes(p)||!p.body.isDynamic())continue;
   const dv=delta(p.body.worldCom(),6,3);if(!dv)continue;
   // Small loose objects move readily; heavy stone retains its weight.
   // Cap total impulse as well as velocity change for props.
   p.body.applyImpulse(mul(dv,Math.min(p.body.mass(),45)),true);
  }
  this.launchLogs(lab,point,velocity,held);
  // Loose weapons respond like other movable objects, without creating
  // a body or changing their charge/extension state.
  for(const w of lab.weapons.values())if(!w.joint&&w.body!==held?.body){
   const dv=delta(w.body.worldCom(),6,3);if(dv)w.body.applyImpulse(mul(dv,w.body.mass()),true);
  }
  for(const w of lab.fists.values())if(!w.joint&&w.body!==held?.body&&w.glove!==held?.body){
   const dv=delta(w.body.worldCom(),6,3);if(dv)for(const b of [w.body,w.glove])b.applyImpulse(mul(dv,b.mass()),true);
  }
  this.effects.push({kind:'blast',point,strength:1,velocity});
 }
 private impactEffect(lab:RagdollLab,held?:Part|null){
  // A qualifying contact episode is consumed even during recharge. There
  // is never a deferred timer burst on an old contact.
  for(const [key,t] of this.impactEpisodes)if(this.effectTick-t>IMPACT_LOG_QUIET)this.impactEpisodes.delete(key);
  const p=this.logs[1];if(!this.logsReleased||!p||!lab.props.includes(p)||!p.body.isDynamic())return;
  if(held?.body===p.body)this.recoilChain=-1;
  const motion=this.motion.get(p.body.handle),a=this.colliderPose.get(p.collider.handle);if(!motion||!a)return;
  let best:{point:V;work:number}|null=null;
  lab.world.contactPairsWith(p.collider,other=>{
   const body=other.parent();if(body===p.body)return;
   const b=this.colliderPose.get(other.handle),key=body?.handle??other.handle;
   let strongest:{point:V;work:number}|null=null;
   lab.world.contactPair(p.collider,other,(m,flip)=>{
    const normal=flip?mul(m.normal(),-1):m.normal();
    for(let i=0;i<m.numContacts();i++){
     const impulse=Math.max(0,m.contactImpulse(i));if(impulse<20)continue;
     const pa=flip?m.localContactPoint2(i):m.localContactPoint1(i),pb=flip?m.localContactPoint1(i):m.localContactPoint2(i);
     if(!pa||!pb)continue;
     const at=add(a.p,rotate(pa,a.q)),bt=b?add(b.p,rotate(pb,b.q)):add(other.translation(),rotate(pb,other.rotation()));
     const closing=Math.max(0,dot(sub(this.velocity(p.body,at),this.velocity(body,bt)),normal));
     if(!impactLogEligible(impulse,closing))continue;
     const work=impactWork(impulse,closing),point=add(other.translation(),rotate(pb,other.rotation()));
     if(!strongest||work>strongest.work)strongest={point,work};
    }
   });
   const hit=strongest as {point:V;work:number}|null;if(!hit)return;
   const fresh=!this.impactEpisodes.has(key);
   this.impactEpisodes.set(key,this.effectTick);
   if(fresh&&(!best||hit.work>best.work))best=hit;
  });
  const hit=best as {point:V;work:number}|null;
  if(hit&&held?.body!==p.body&&this.effectTick-this.lastBlast>=IMPACT_LOG_RECHARGE)this.triggerBlast(lab,hit.point,motion.vel,held);
 }
 private groundEffects(lab:RagdollLab,held?:Part|null){
  this.effectTick++;this.restoreLandingSolvers(lab);if(!lab.ground)return;
  const heavy=lab.props.filter(p=>p.def.name==='Heavy block'||this.logsReleased&&p.def.name==='Log');
  for(const p of heavy){
   const motion=this.motion.get(p.body.handle);if(!motion)continue;
   let impulse=0,closing=0,point:V|null=null,contact=false;
   for(const surface of new Set([lab.ground,lab.terrain])){if(!surface)continue;lab.world.contactPair(p.collider,surface,(m,flip)=>{
    for(let i=0;i<m.numContacts();i++){
     const j=Math.max(0,m.contactImpulse(i));if(j<=0)continue;contact=true;impulse+=j;
     const local=flip?m.localContactPoint1(i):m.localContactPoint2(i);
     const groundPoint=local?add(surface.translation(),rotate(local,surface.rotation())):v(motion.p!.x,0,motion.p!.z);
     const speed=Math.max(0,-this.velocity(p.body,groundPoint).y);
     if(!point||speed>closing){closing=speed;point=groundPoint;}
    }
   });}
   if(!contact||!point)continue;
   const strength=timberSlamStrength(impulse,closing),speed=Math.hypot(motion.vel.x,motion.vel.z);
   if(strength>.04&&this.effectTick-(this.lastSlam.get(p)??-100)>=18){
    this.lastSlam.set(p,this.effectTick);this.lastRoll.set(p,this.effectTick);this.effects.push({kind:'slam',point,strength,velocity:motion.vel,material:p.def.name==='Log'?'log':'rock'});
   }else if(speed>1.3&&Math.hypot(motion.omega.x,motion.omega.y,motion.omega.z)>.8&&this.effectTick-(this.lastRoll.get(p)??-100)>=12){
    this.lastRoll.set(p,this.effectTick);this.effects.push({kind:'roll',point,strength:Math.min(.5,speed*.08),velocity:motion.vel,material:p.def.name==='Log'?'log':'rock'});
   }
  }
  this.impactEffect(lab,held);
  if(this.effects.length>20)this.effects.splice(0,this.effects.length-20);
 }
 private retireEscapedProps(lab:RagdollLab,held?:Part|null){
  // Reachable props remain physical indefinitely. Loose cargo and debris
  // below both maps cannot come back under ordinary gravity. Trap logs
  // keep their separate mechanism lifecycle.
  if(!(lab.gravity>0))return;
  for(const p of [...lab.props]){
   const kind=p.def.name;
   if(p.body===held?.body||(kind!=='Wood fragment'&&kind!=='Barrel fragment'&&kind!=='Crate'&&kind!=='Barrel'&&kind!=='Heavy block')||!p.body.isDynamic())continue;
   if(p.body.translation().y>=-20||p.body.linvel().y>0)continue;
   this.motion.delete(p.body.handle);
   for(const c of p.colliders??[p.collider])this.colliderPose.delete(c.handle);
   this.stress.delete(p);this.lastSlam.delete(p);this.lastRoll.delete(p);this.lastPropAudio.delete(p);
   lab.removeProp(p);
  }
 }
 resolve(lab:RagdollLab,held?:Part|null,recordAudio=false){
  this.propAudio.length=0;
  this.groundEffects(lab,held);
  this.retireEscapedProps(lab,held);
  for(const p of [...lab.props]){
   const barrel=p.def.name==='Barrel';if(!barrel&&(p.def.name!=='Crate'||!p.shell))continue;
   const soundReady=recordAudio&&this.effectTick-(this.lastPropAudio.get(p)??-100)>=11;
   let heardEnergy=0,heardPoint:V|null=null;
   const work=this.work(lab,p,[],soundReady?(energy,point)=>{if(energy>heardEnergy){heardEnergy=energy;heardPoint=point;}}:undefined);
   const stress=(this.stress.get(p)??0)+Math.max(0,work-(barrel?12:7));
   this.stress.set(p,stress);
   const mayBreak=stress>=(barrel?55:30)&&held!==p;
   if(soundReady&&!mayBreak&&heardEnergy>.9){
    this.lastPropAudio.set(p,this.effectTick);
    if(this.propAudio.length<12)this.propAudio.push({kind:barrel?'barrel':'crate',point:heardPoint??p.body.translation(),energy:Math.min(.78,Math.sqrt(heardEnergy/48))});
   }
   if(!mayBreak){
    if(recordAudio&&barrel&&this.propAudio.length<12&&this.effectTick-(this.lastPropAudio.get(p)??-100)>=24){
     const u=p.body.linvel(),w=p.body.angvel(),speed=Math.hypot(u.x,u.z);
     if(speed>1.15&&Math.hypot(w.x,w.z)>1.7&&lab.ground){
      let onGround=false;
      lab.world.contactPair(p.collider,lab.ground,m=>{if(m.numSolverContacts()>0)onGround=true;});
      if(onGround){this.lastPropAudio.set(p,this.effectTick);this.propAudio.push({kind:'barrelroll',point:p.body.translation(),energy:Math.min(.57,speed*.13)});}
     }
    }
    continue;
   }
   const seed=lab.sceneSeed^Math.imul(-p.unit,2654435761),groups=barrel?barrelFractureGroups(seed):fractureGroups(seed);
   const debris=lab.props.filter(p=>p.def.name==='Wood fragment'||p.def.name==='Barrel fragment').length;
   if(debris+groups.length>24||lab.props.length+groups.length-1>64)continue;
   const pose=p.body.translation(),q=p.body.rotation(),vel=p.body.linvel(),omega=p.body.angvel(),mass=p.body.mass(),panels=barrel?barrelPanels(p.def.size):p.shell!;
   const volume=panels.reduce((s,p)=>s+panelVolume(p),0),com=p.body.worldCom();
   if(recordAudio&&this.propAudio.length<12)this.propAudio.push({kind:barrel?'barrelbreak':'cratebreak',point:pose,energy:Math.min(1,stress/65)});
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
