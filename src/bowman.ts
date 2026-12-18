import {bowFiringAnchor} from './bow-firing-anchor.ts';
import {BowDrops,type LooseBow} from './bow-drop.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import {add,sub,mul,rotate,inv,v,type V,type RagdollLab,type Part,type Team} from './ragdoll.ts';
import {FIXED_DT} from './clock.ts';
import {footmanArmor} from './footman-armor.ts';
import {TIMBER} from './arena-layout.ts';
import {creekEntry,mapMaterial} from './object-audio.ts';
const len=(a:V)=>Math.hypot(a.x,a.y,a.z);

const SPEED=22;
const COVER_PATIENCE=.40;
const COVER_GRACE=.55;
export const MAX_BOW_ARROWS=96;
export const BOW_RANGE=12;
export type BowKit='classic'|'frost';
export const FROST_CHILL_TICKS=180,FROST_FREEZE_TICKS=48,FROST_THAW_TICKS=24,FROST_RECOVERY_TICKS=60,FROST_THAW_DAMAGE=8,FROST_PACE=.63;
type FrostPhase=1|2|3|4; // chill, deep chill, frozen, thawing
type FrostStatus={rig:Map<string,Part>;phase:FrostPhase;from:number;until:number;ready:number};
const RELEASE_TICKS=11;
// After a genuine launch, keep the shot line for a short visible
// follow-through instead of snapping both arms straight to idle.
export function bowReleaseProgress(bow:BowState,tick:number){
 const elapsed=tick-(bow.release?.tick??-Infinity);
 return bow.armed&&bow.release&&bow.draw===0&&elapsed>=0&&elapsed<RELEASE_TICKS?elapsed/RELEASE_TICKS:null;
}
export const bowDirection=(d:V)=>mul(d,1/Math.max(.00001,len(d)));
export function bowLaunchWobble(axis:V,drift:V){
 if(len(drift)<=.44)return axis;
 const forward=axis.x*drift.x+axis.y*drift.y+axis.z*drift.z;
 const lateral=sub(drift,mul(axis,forward)),n=len(lateral);
 return n>.4?bowDirection(add(axis,mul(lateral,Math.min(.075,(n-.4)*.048)/n))):axis;
}
export type BowState={kit:BowKit;release:{tick:number;aim:V}|null;rig:Map<string,Part>;ownColliders:ReadonlySet<number>;draw:number;cooldown:number;shots:number;aim:V;target:number|null;armed:boolean;down:number;blockedTarget:Part|null;blockedTime:number;laneUntil:number};
export type Arrow={id:number;owner:number;frost?:{team:Team};ownColliders:ReadonlySet<number>;point:V;flightFrom?:V;direction:V;velocity:V;age:number;wet:boolean;stuck:boolean;anchor:RAPIER.Collider|null;arenaAnchor:boolean;settledOnArena:boolean;local:V;localDir:V};
export type BowSurfaceEvent={cue:'metal'|'wood'|'stone';point:V;id:number;normal:V};
export type BowEvent=BowSurfaceEvent|{cue:'draw'|'release'|'fly'|'flesh'|'water'|'frost-hit'|'frost-freeze'|'frost-thaw';point:V;id:number};
export class BowmanCombat{
 units=new Map<number,BowState>();
 arrows:Arrow[]=[];
 events:BowEvent[]=[];
 next=0;
 private static readonly EMPTY:ReadonlySet<number>=new Set();
 readonly lab:RagdollLab;
 readonly drops:BowDrops;
 // A numeric slot can be reused after a corpse retires. Authorize the exact
 // drop from the equipped rig, not another bow near the same index.
 private chilled?:Map<number,FrostStatus>;
 private readonly origins=new WeakMap<LooseBow,{unit:number;rig:Map<string,Part>}>();
 constructor(lab:RagdollLab){this.lab=lab;this.drops=new BowDrops(lab);}
 private handles(rig:Map<string,Part>|undefined):ReadonlySet<number>{
  if(!rig?.size)return BowmanCombat.EMPTY;
  return new Set([...rig.values()].filter(p=>p.collider.isValid()).map(p=>p.collider.handle));
 }
 equip(i:number,kit:BowKit='classic'){
  const rig=this.lab.units[i];if(!rig?.size||this.units.get(i)?.rig===rig)return false;
  this.units.set(i,{kit,release:null,rig,ownColliders:this.handles(rig),draw:0,cooldown:.37+(i%5)*.11,shots:0,aim:v(0,0,1),target:null,armed:true,down:0,blockedTarget:null,blockedTime:0,laneUntil:0});
  return true;
 }
 applyChill(arrow:Arrow,part:Part,point=part.body.translation()){
  const i=part.unit,rig=this.lab.units[i],team=this.lab.team(i),tick=this.lab.simulationTick;
  if(!arrow.frost||!team||team===arrow.frost.team||rig!==part.rig||!rig?.size||this.lab.limpUnits.has(i))return false;
  const old=this.frostStatus(i);
  if(old&&old.phase>=3&&tick<old.ready)return false;
  const phase:FrostPhase=old&&tick<old.until&&old.phase<3?(old.phase===1?2:3):1;
  const until=tick+(phase===3?FROST_FREEZE_TICKS:FROST_CHILL_TICKS);
  (this.chilled??=new Map()).set(i,{rig,phase,from:tick,until,ready:until+(phase===3?FROST_RECOVERY_TICKS:0)});
  this.events.push({cue:phase===3?'frost-freeze':'frost-hit',point,id:arrow.id});
  return true;
 }
 frostStatus(i:number){
  const c=this.chilled?.get(i);
  return c&&this.lab.units[i]===c.rig&&c.rig.size&&!this.lab.limpUnits.has(i)?c:undefined;
 }
 chillLeft(i:number){const c=this.frostStatus(i);return c?Math.max(0,c.until-this.lab.simulationTick):0;}
 frozen(i:number){const c=this.frostStatus(i);return !!c&&c.phase===3&&this.lab.simulationTick<c.until;}
 walkPace(i:number){
  const c=this.frostStatus(i),left=this.chillLeft(i);
  if(!left||!c)return 1;
  return c.phase===1?FROST_PACE:c.phase===2?.32:c.phase===3?0:1-left/FROST_THAW_TICKS*.52;
 }
 *frosted(){if(this.chilled)for(const i of this.chilled.keys())if(this.chillLeft(i)>0)yield i;}
 private tickChill(onThaw?:(i:number,point:V)=>void){
  if(!this.chilled)return;
  const tick=this.lab.simulationTick;
  for(const [i,c] of this.chilled){
   if(!this.frostStatus(i)||c.ready<=tick){this.chilled.delete(i);continue;}
   if(c.phase!==3||c.until>tick)continue;
   c.phase=4;c.from=tick;c.until=tick+FROST_THAW_TICKS;
   const point=c.rig.get('torso')!.body.translation();
   this.events.push({cue:'frost-thaw',point,id:i});
   onThaw?.(i,point);
  }
 }
 hasBow(i:number){return this.units.get(i)?.armed===true;}
 drop(i:number,held?:Part|null){
  const bow=this.units.get(i),hand=bow?.rig.get('left hand');
  if(!bow?.armed||!hand?.body.isValid())return null;
  const item=this.drops.release(hand,bow.draw>0?bow.aim:null,held);
  this.origins.set(item,{unit:i,rig:bow.rig});
  bow.release=null;bow.draw=0;bow.target=null;bow.armed=false;bow.down=0;this.clearLane(bow);
  return item;
 }
 /**
  * Only called after a deliberate pointer release and after the grab detaches.
  * The bow's wooden center grip, not its tips or pointer target, must reach
  * the hand. A loose bow never magnetizes to an archer on a simulation tick.
  */
 returnReleasedBow(part:Part,canReceive:(i:number)=>boolean){
  const item=this.drops.loose.find(w=>w.part===part);
  const origin=item&&this.origins.get(item);if(!item||!origin||item.protected||!part.body.isValid())return false;
  const {unit,rig}=origin,bow=this.units.get(unit),hand=rig.get('left hand');
  if(!bow||bow.armed||bow.rig!==rig||this.lab.units[unit]!==rig||!hand?.body.isValid()||!canReceive(unit))return false;
  const grip=add(hand.body.translation(),v(0,.055,0)),delta=sub(part.body.translation(),grip),distance=len(delta);
  if(distance>.28||len(sub(part.body.linvel(),hand.body.linvel()))>3.2)return false;
  if(distance>.025&&this.lab.world.castRay(new RAPIER.Ray(grip,mul(delta,1/distance)),distance,true,undefined,undefined,undefined,undefined,
   c=>!c.isSensor()&&!bow.ownColliders.has(c.handle)&&c.parent()?.handle!==part.body.handle))return false;
  if(!this.drops.take(item))return false;
  this.origins.delete(item);
  bow.armed=true;bow.release=null;bow.draw=0;bow.target=null;bow.down=0;bow.cooldown=Math.max(bow.cooldown,.42);
  return true;
 }
 updateDrop(i:number,down:boolean,held?:Part|null){
  const b=this.units.get(i);if(!b?.armed)return;
  b.down=down?b.down+FIXED_DT:0;
  if(b.down>=.72)this.drop(i,held);
 }
 private ray(ownColliders:ReadonlySet<number>,origin:V,direction:V,range:number,accept?:(c:RAPIER.Collider)=>boolean){
  return this.lab.world.castRayAndGetNormal(new RAPIER.Ray(origin,direction),range,true,undefined,undefined,undefined,undefined,c=>!c.isSensor()&&!ownColliders.has(c.handle)&&(!accept||accept(c)));
 }
 private bodyTarget(c:RAPIER.Collider){ return this.lab.rigPartOfCollider(c.handle); }
 private cue(c:RAPIER.Collider,part:Part|undefined):BowSurfaceEvent['cue']|'flesh'{
  if(part)return 'flesh';
  if(this.drops.loose.some(w=>w.part.colliders?.some(k=>k.handle===c.handle)))return 'wood';
  for(const w of this.lab.footmanWeapons.values())if(w.shield.available&&w.shield.colliders.some(k=>k.handle===c.handle)||w.sword.available&&w.sword.colliders.some(k=>k.handle===c.handle))return 'metal';
  const armor=footmanArmor(this.lab);
  if(armor.debris.some(d=>d.colliders.some(k=>k.handle===c.handle))||[...this.lab.footmanWeapons.keys()].some(i=>armor.attached(i).some(p=>p.colliders.some(k=>k.handle===c.handle))))return 'metal';
  const parent=c.parent(),prop=parent?this.lab.propOfBody(parent.handle):undefined;
  if(prop&&(prop.collider.handle===c.handle||prop.colliders?.some(k=>k.handle===c.handle)))return /crate|barrel|wood|log/i.test(prop.def.name)?'wood':'stone';
  const at=this.lab.staticColliders.findIndex(k=>k.handle===c.handle),block=this.lab.arena==='timber'&&at>=0?TIMBER.blocks[at]:null;
  return block&&['wood','scrub'].includes(mapMaterial(block))?'wood':'stone';
 }
 private aimingObstruction(shooter:number,c:RAPIER.Collider){
  // Allies do not stop the decision to shoot. The actual flight ray
  // intentionally has no such filter, so they and their gear can still be hit.
  const body=c.parent();
  const owner=this.lab.rigOwnerOfCollider(c.handle)??(body&&this.lab.rigPartOfBody(body.handle)?.unit)??this.lab.mountedGearOwnerOfCollider(c.handle);
  return owner==null||owner===shooter||this.lab.enemies(shooter,owner);
 }
 private clearLane(bow:BowState){
  bow.blockedTarget=null;bow.blockedTime=0;bow.laneUntil=0;
 }
 cancel(){
  for(const bow of this.units.values()){bow.release=null;bow.draw=0;bow.target=null;this.clearLane(bow);}
 }
 wantsClearLane(i:number,target:Part|null){
  const bow=this.units.get(i);
  return !!bow?.armed&&!!target&&bow.blockedTarget===target&&bow.laneUntil>0;
 }
 step(i:number,target:Part|null,enabled:boolean,facing:number,armAssist=false){
  const bow=this.units.get(i);if(!bow?.armed)return;
  if(!enabled)bow.release=null;
  bow.cooldown=Math.max(0,bow.cooldown-FIXED_DT);
  if(target&&!this.lab.enemies(i,target.unit))target=null;
  const torso=this.lab.get('torso',i).body,grip=this.lab.get('left hand',i).body.translation();
  if(bow.blockedTarget&&bow.blockedTarget!==target)this.clearLane(bow);
  bow.laneUntil=Math.max(0,bow.laneUntil-FIXED_DT);
  if(!enabled||!target||(facing<.72&&bow.laneUntil===0)){bow.draw=0;bow.target=null;if(!bow.laneUntil)bow.blockedTime=Math.max(0,bow.blockedTime-FIXED_DT);return;}
  const p=torso.translation(),q=target.body.translation(),d=sub(q,p),range=len(d);
  if(range<2||range>BOW_RANGE){bow.draw=0;bow.target=null;this.clearLane(bow);return;}
  // Use current target motion, with bounded lead so a stumble cannot throw
  // aim across the arena. Swept tests decide what the arrow actually hits.
  const rawOrigin=add(grip,v(0,.055,0)),origin=armAssist&&bow.draw>.12?bowFiringAnchor(rawOrigin,p,torso.rotation()):rawOrigin;
  const lead=mul(target.body.linvel(),Math.min(.48,range/SPEED)*.72);
  const dest=add(q,v(Math.max(-.55,Math.min(.55,lead.x)),.045+Math.max(-.22,Math.min(.22,lead.y)),Math.max(-.55,Math.min(.55,lead.z))));
  const line=sub(dest,origin),los=this.ray(bow.ownColliders,origin,bowDirection(line),len(line)-.18,c=>this.aimingObstruction(i,c));
  if(los){const part=this.bodyTarget(los.collider);const w=this.lab.footmanWeapons.get(target.unit);const armor=!!w&&[w.shield,w.sword].some(item=>item.available&&item.colliders.some(k=>k.handle===los.collider.handle))||footmanArmor(this.lab).attached(target.unit).some(p=>p.colliders.some(k=>k.handle===los.collider.handle));
   if(!armor&&(!part||part.unit!==target.unit)){
    // Only actual cover makes an anchored Bowman change position.
    // Ground under a low target can still cancel the shot without pursuit.
    const collider=los.collider,parent=collider.parent();
    if(!part&&collider.handle!==this.lab.ground?.handle&&
     (this.lab.staticColliders.some(c=>c.handle===collider.handle)||parent&&this.lab.propOfBody(parent.handle))){
     bow.blockedTarget=target;bow.blockedTime=Math.min(COVER_PATIENCE,bow.blockedTime+FIXED_DT);
     if(bow.blockedTime===COVER_PATIENCE)bow.laneUntil=COVER_GRACE;
    }else this.clearLane(bow);
    bow.draw=0;bow.target=null;return;
   }}
  this.clearLane(bow);
  if(facing<.72){bow.draw=0;bow.target=null;return;}
  bow.aim=bowDirection(add(line,v(0,.5*this.lab.gravity*(len(line)/SPEED)**2,0)));
  if(bow.cooldown>0)return;
  if(bow.target!==target.unit){bow.target=target.unit;bow.draw=0;}
  if(bow.draw===0)this.events.push({cue:'draw',point:origin,id:-1-i});
  bow.draw=Math.min(1,bow.draw+FIXED_DT/.68);
  if(bow.draw<1)return;
  // A full timer asks for release; actual separation down the shot
  // line still earns it. A physically pinned draw is not a fake shot.
  const held=sub(rawOrigin,this.lab.get('right hand',i).body.translation());
  const pull=held.x*bow.aim.x+held.y*bow.aim.y+held.z*bow.aim.z;
  if(pull<.23){bow.draw=.999;return;}
  const handVelocity=this.lab.get('left hand',i).body.linvel(),drift=sub(handVelocity,torso.linvel());
  // An unsteady aiming arm can push the shot slightly wide. The same
  // final launch line is used by actual flight.
  // A settled hand keeps the intended line; no random hit/miss roll.
  bow.aim=bowLaunchWobble(bow.aim,drift);
  const id=this.launch(i,origin,bow.aim);
  this.events.push({cue:'release',point:origin,id});
  bow.release={tick:this.lab.simulationTick,aim:bow.aim};bow.shots++;bow.draw=0;bow.cooldown=(bow.kit==='frost'?1.65:.91)+(i%6)*.07;bow.target=null;
 }
 launch(owner:number,point:V,aim:V){
  if(this.arrows.length>=MAX_BOW_ARROWS)this.arrows.shift();
  const id=++this.next;
  const bow=this.units.get(owner),team=bow?.kit==='frost'?this.lab.team(owner):null;
  this.arrows.push({id,owner,...(team?{frost:{team}}:{}),ownColliders:this.units.get(owner)?.ownColliders??this.handles(this.lab.units[owner]),point,direction:aim,velocity:mul(aim,SPEED),age:0,wet:false,stuck:false,anchor:null,arenaAnchor:false,settledOnArena:false,local:v(0,0,0),localDir:v(0,0,0)});
  return id;
 }
 advance(apply:(owner:number,part:Part,point:V,direction:V,speed:number,arrow:Arrow)=>void,onThaw?:(i:number,point:V)=>void){
  this.tickChill(onThaw);
  for(const [i,b] of this.units)if(this.lab.units[i]!==b.rig||!b.rig.size)this.units.delete(i);
  for(let i=this.arrows.length-1;i>=0;i--){
   const a=this.arrows[i];a.age+=FIXED_DT;
   if(a.stuck){
    if(a.age>12||!a.anchor?.isValid()){this.arrows.splice(i,1);continue;}
    if(!a.settledOnArena){
     const p=a.anchor.translation(),q=a.anchor.rotation();a.point=add(p,rotate(a.local,q));a.direction=rotate(a.localDir,q);
     // Keep the first post-impact reconstruction bit-for-bit unchanged.
     // Arena solids do not move; authored/pushable props and fighters can.
     a.settledOnArena=a.arenaAnchor;
    }
    continue;
   }
   if(a.age>2.7){this.arrows.splice(i,1);continue;}
   if(a.age>=.16&&a.age<.16+FIXED_DT)this.events.push({cue:'fly',point:a.point,id:a.id});
   const accel=v(0,-this.lab.gravity*FIXED_DT,0),delta=mul(add(a.velocity,mul(accel,.5)),FIXED_DT);
   a.velocity=add(a.velocity,accel);
   a.direction=bowDirection(delta);
   const h=this.ray(a.ownColliders,a.point,a.direction,len(delta));
   const point=h?add(a.point,mul(a.direction,h.timeOfImpact)):add(a.point,delta);
   if(this.lab.arena==='timber'&&!a.wet){
    // Use the actually travelled segment. A bridge/plank intercept on
    // this same step wins over a water plane behind it.
    const wet=creekEntry(this.lab,a.point,point);
    if(wet){a.wet=true;this.events.push({cue:'water',point:wet,id:a.id});}
   }
   if(!h){a.flightFrom=a.point;a.point=point;continue;}
   a.flightFrom=undefined;
   const c=h.collider,part=this.bodyTarget(c);
   a.point=add(point,mul(a.direction,part ? .16 : .085));
   a.age=0;a.stuck=true;a.anchor=c;
   a.arenaAnchor=c.handle===this.lab.ground?.handle||this.lab.staticColliders.some(s=>s.handle===c.handle);
   const inverse=inv(c.rotation());a.local=rotate(sub(a.point,c.translation()),inverse);a.localDir=rotate(a.direction,inverse);
   const cue=this.cue(c,part);
   this.events.push(cue==='flesh'?{cue,point,id:a.id}:{cue,point,id:a.id,normal:v(h.normal.x,h.normal.y,h.normal.z)});
   if(part)apply(a.owner,part,point,a.direction,len(a.velocity),a);
  }
 }
 takeEvents(){return this.events.splice(0);}
}
