import type {CapturedColliderGeometry} from './physical-contacts.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import {FIXED_DT} from './clock.ts';
import {StaticSupportIndex} from './static-support-index.ts';
let timberSupportIndex:StaticSupportIndex|undefined;
import {rockHullVertices} from './reference-rock.ts';
import {TIMBER,TIMBER_PROP_LAYOUT,arenaHalf,type ArenaId} from './arena-layout.ts';
import {terrainHeight,collisionTerrainMeshData,terrainBase} from './timber-terrain.ts';
import {ArenaDestruction,type CheckedRigVelocity} from './arena-destruction.ts';
import {staveVertices,isBarrelLid} from './barrel-shell.ts';
import {cratePanels,panelVolume,type CratePanel} from './crate-shell.ts';
import {personality,beginDeathFace,type Face,type Personality} from './personality.ts';
import type {SpringFist} from './spring-fist.ts';
import type {ThunderBat} from './thunder-bat.ts';
import type {FootmanWeapons} from './footman-weapons.ts';
import {footmanArmor} from './footman-armor.ts';
export type V={x:number;y:number;z:number};export type Q=V&{w:number};
export type Pose={p:V;q:Q};export type DropPose='upright'|'side'|'standing';export type Form='box'|'ball'|'capsule'|'cylinder';
export type PartDef={name:string;form:Form;at:V;size:V;mass:number;color:number};
export type JointDef={name:string;parent:string;child:string;at:V;limits?:[number,number]};
export const v=(x:number,y:number,z:number):V=>({x,y,z});
export const sub=(a:V,b:V)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
export const add=(a:V,b:V)=>v(a.x+b.x,a.y+b.y,a.z+b.z);
export const mul=(a:V,s:number)=>v(a.x*s,a.y*s,a.z*s);
export const inv=(q:Q):Q=>({x:-q.x,y:-q.y,z:-q.z,w:q.w});
const rad=(n:number)=>n*Math.PI/180;
export const mulQ=(a:Q,b:Q):Q=>({x:a.w*b.x+a.x*b.w+a.y*b.z-a.z*b.y,y:a.w*b.y-a.x*b.z+a.y*b.w+a.z*b.x,z:a.w*b.z+a.x*b.y-a.y*b.x+a.z*b.w,w:a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z});
export const NECK_LIMITS=[[-40,40],[-60,60],[-30,30]] as const;
type RawLimits={jointSetLimits:(h:number,axis:number,min:number,max:number)=>void;jointLimitsEnabled:(h:number,axis:number)=>boolean};
function raw(j:RAPIER.ImpulseJoint){return (j as unknown as {rawSet:RawLimits}).rawSet;}
export function readNeckLimits(j:RAPIER.ImpulseJoint){return [3,4,5].map(a=>raw(j).jointLimitsEnabled(j.handle,a));}
function setNeck(j:RAPIER.ImpulseJoint){const r=raw(j);if(!r?.jointSetLimits)throw new Error('Unsupported Rapier neck binding');NECK_LIMITS.forEach(([a,b],i)=>r.jointSetLimits(j.handle,i+3,rad(a),rad(b)));}
export const parts:PartDef[]=[
{name:'pelvis',form:'box',at:v(0,1.22,0),size:v(.54,.28,.32),mass:12,color:0x42627f},
{name:'torso',form:'box',at:v(0,1.64,0),size:v(.57,.57,.30),mass:23,color:0x5d91be},
{name:'head',form:'ball',at:v(0,2.23,0),size:v(.50,.50,.50),mass:7,color:0xecc17a}];
export const joints:JointDef[]=[{name:'spine',parent:'pelvis',child:'torso',at:v(0,1.36,0),limits:[rad(-25),rad(25)]},{name:'neck',parent:'torso',child:'head',at:v(0,2.23,0)}];
for(const side of ['left','right']){
 const s=side==='left'?-1:1,x=.39*s,leg=.16*s,c=side==='left'?0x65b6a0:0xd9866d;
 const p=(name:string,form:Form,at:V,size:V,mass:number)=>parts.push({name:side+' '+name,form,at,size,mass,color:c});
 const j=(name:string,parent:string,child:string,at:V,limits?:[number,number])=>joints.push({name:side+' '+name,parent,child:side+' '+child,at,limits});
 p('upper arm','capsule',v(x,1.575,0),v(.18,.45,.18),2.4);p('forearm','capsule',v(x,1.1625,0),v(.15,.375,.15),1.6);p('hand','ball',v(x,.88,0),v(.18,.18,.18),.6);
 p('thigh','capsule',v(leg,.925,0),v(.22,.55,.22),7.5);p('shin','capsule',v(leg,.425,0),v(.18,.45,.18),4.5);p('foot','box',v(leg,.10,.075),v(.22,.20,.38),1);
 j('shoulder','torso','upper arm',v(x,1.8,0));j('elbow',side+' upper arm','forearm',v(x,1.35,0),[rad(-145),rad(8)]);j('wrist',side+' forearm','hand',v(x,.975,0),[rad(-45),rad(45)]);
 j('hip','pelvis','thigh',v(leg,1.2,0));j('knee',side+' thigh','shin',v(leg,.65,0),[rad(-8),rad(140)]);j('ankle',side+' shin','foot',v(leg,.2,0),[rad(-40),rad(40)]);
}
export function rotate(p:V,q:Q):V{const x=2*(q.y*p.z-q.z*p.y),y=2*(q.z*p.x-q.x*p.z),z=2*(q.x*p.y-q.y*p.x);return v(p.x+q.w*x+q.y*z-q.z*y,p.y+q.w*y+q.z*x-q.x*z,p.z+q.w*z+q.x*y-q.y*x);}
export function snapshot(b:RAPIER.RigidBody):Pose{const p=b.translation(),q=b.rotation();return {p:{x:p.x,y:p.y,z:p.z},q:{x:q.x,y:q.y,z:q.z,w:q.w}};}
// Identical rotate-then-add ordering to endpoints(), but the internal
// integrity scan does not need to publish either endpoint as an object.
function writeJointAnchor(out:V,pose:Pose,local:V){
 const {p,q}=pose,{x:a,y:b,z:c}=local;
 const x=2*(q.y*c-q.z*b),y=2*(q.z*a-q.x*c),z=2*(q.x*b-q.y*a);
 out.x=p.x+(a+q.w*x+q.y*z-q.z*y);
 out.y=p.y+(b+q.w*y+q.z*x-q.x*z);
 out.z=p.z+(c+q.w*z+q.x*y-q.y*x);
}
export type Part={def:PartDef;body:RAPIER.RigidBody;collider:RAPIER.Collider;previous:Pose;current:Pose;unit:number;colliders?:RAPIER.Collider[];shell?:CratePanel[];rig?:Map<string,Part>};
export type Connection={def:JointDef;a:Part;b:Part;la:V;lb:V;joint:RAPIER.ImpulseJoint};
export const adjacentContacts=(name:string)=>name==='neck'||name.endsWith('shoulder');
export function headTorsoGap(head:Part,torso:Part){const p=rotate(sub(head.body.translation(),torso.body.translation()),inv(torso.body.rotation())),s=torso.def.size,x=Math.abs(p.x)-s.x/2,y=Math.abs(p.y)-s.y/2,z=Math.abs(p.z)-s.z/2;return Math.hypot(Math.max(x,0),Math.max(y,0),Math.max(z,0))+Math.min(Math.max(x,y,z),0)-head.def.size.x/2;}
export function relativeHeadAngle(h:Part,t:Part){return 2*Math.acos(Math.min(1,Math.abs(mulQ(inv(t.body.rotation()),h.body.rotation()).w)));}
// The cube's farthest corner is still below the corresponding spherical
// limit. Non-finite components fail these comparisons and take the old path.
const insideVelocityCube=(r:V,extent:number)=>Math.abs(r.x)<=extent&&Math.abs(r.y)<=extent&&Math.abs(r.z)<=extent;
function neckElasticity(h:Part,t:Part){if(h.body.isSleeping()&&t.body.isSleeping())return;const tq=t.body.rotation(),q=mulQ(inv(tq),h.body.rotation()),n=Math.hypot(q.x,q.y,q.z),sign=q.w<0?-1:1,angle=2*Math.atan2(n,Math.abs(q.w));const error=rotate(n>1e-8?v(q.x*sign*angle/n,q.y*sign*angle/n,q.z*sign*angle/n):v(0,0,0),tq),speed=sub(h.body.angvel(),t.body.angvel());const torque=add(mul(error,-5),mul(speed,-.9));const k=FIXED_DT*Math.min(1,12/Math.max(1e-8,Math.hypot(torque.x,torque.y,torque.z)));h.body.applyTorqueImpulse(mul(torque,k),false);t.body.applyTorqueImpulse(mul(torque,-k),false);}
export function variedPart(def:PartDef,p:Personality):PartDef{
 const k=def.name.startsWith('left')?0:1;
 const scale=def.name==='head'?p.head:def.name.endsWith('hand')?p.hands[k]:/upper arm|forearm/.test(def.name)?p.arms[k]:/thigh|shin/.test(def.name)?p.legs[k]:def.name.endsWith('foot')?p.feet[k]:1;
 // Preserve bone lengths/anchors. Change actual collider dimensions, not just graphics.
 const size=v(def.size.x*scale,def.form==='ball'?def.size.y*scale:def.size.y,def.size.z*scale);
 return {...def,size,mass:def.mass*(def.form==='ball'?scale**3:scale**2)};
}
export const MAX_DUMMIES=32,MAX_PROPS=64,MAX_WEAPON_SLOTS=MAX_DUMMIES+32;
export type Team='red'|'blue';
export const TEAM_COLORS={red:0xd55444,blue:0x367dd5};
// Keep the original groups for the first 12 rigs. High slots share a group;
// exact weapon/owner exclusions use a contact hook, not a per-team mask.
export const rigCollisionBit=(unit:number)=>unit<12?1<<unit:0x2000;
export type PropKind='crate'|'barrel'|'block';
export class RagdollLab{
 teams=new Map<number,Team>();private rigOwners=new Map<number,Part>();private rigBodies=new Map<number,Part>();private propBodies=new Map<number,Part>();private weaponOwners=new Map<number,number>();private protectedBowColliders=new Set<number>();
 private ownerEvents:RAPIER.EventQueue|null=null;
 private hooks:RAPIER.PhysicsHooks={filterContactPair:(a,b)=>{const wa=this.weaponOwners.get(a),wb=this.weaponOwners.get(b);return (wa!==undefined&&(wa===this.rigOwners.get(b)?.unit||wa===wb)||wb!==undefined&&wb===this.rigOwners.get(a)?.unit)?null:RAPIER.SolverFlags.COMPUTE_IMPULSE;},filterIntersectionPair:()=>true};
 registerWeaponCollider(c:RAPIER.Collider,owner:number){if(owner<0||owner>=MAX_DUMMIES)return;this.weaponOwners.set(c.handle,owner);c.setActiveHooks(RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS);}
 unregisterWeaponCollider(c:RAPIER.Collider){this.weaponOwners.delete(c.handle);c.setActiveHooks(RAPIER.ActiveHooks.NONE);}
 setBowReleaseGrace(c:RAPIER.Collider,owner:number|null){
  if(owner===null){this.protectedBowColliders.delete(c.handle);if(c.isValid())this.unregisterWeaponCollider(c);else this.weaponOwners.delete(c.handle);}
  else{this.protectedBowColliders.add(c.handle);this.registerWeaponCollider(c,owner);}
 }
 rigOwnerOfCollider(handle:number){return this.rigOwners.get(handle)?.unit;}
 mountedGearOwnerOfCollider(handle:number){
  const owner=this.weaponOwners.get(handle);if(owner===undefined)return undefined;
  const footman=this.footmanWeapons.get(owner);
  if(footman&&(footman.sword.joint&&footman.sword.colliders.some(c=>c.handle===handle)||footman.shield.joint&&footman.shield.colliders.some(c=>c.handle===handle)))return owner;
  const bat=this.weapons.get(owner);
  if(bat?.joint&&(bat.collider.handle===handle||bat.handleCollider.handle===handle))return owner;
  const fist=this.fists.get(owner);
  if(fist?.joint&&(fist.collider.handle===handle||fist.housingCollider.handle===handle))return owner;
  return undefined;
 }
 rigPartOfCollider(handle:number){return this.rigOwners.get(handle);}
 rigPartOfBody(handle:number){return this.rigBodies.get(handle);}
 propOfBody(handle:number){return this.propBodies.get(handle);}
 team(unit:number){return this.teams.get(unit)??null;}
 enemies(a:number,b:number){if(a===b)return false;const t=this.team(a);return t===null||t!==this.team(b);}
 footmanWeapons=new Map<number,FootmanWeapons>();fists=new Map<number,SpringFist>();faces=new Map<number,Face>();weapons=new Map<number,ThunderBat>();limpUnits=new Set<number>();sinkingUnits=new Set<number>();private releasedRigs=new WeakSet<Map<string,Part>>();world:RAPIER.World;ground:RAPIER.Collider|null=null;terrain:RAPIER.Collider|null=null;parts:Part[]=[];props:Part[]=[];arena:ArenaId='grid';staticColliders:RAPIER.Collider[]=[];destruction=new ArenaDestruction();private propSerial=0;sceneSeed=0;joints:Connection[]=[];necks:Connection[]=[];units:Map<string,Part>[]=[];gravity=9.81;iterations=4;currentGap=0;peakGap=0;simulationTick=0;integrityRepairs=0;
 constructor(){this.world=this.makeWorld();}
 private makeWorld(){const w=new RAPIER.World(v(0,-this.gravity,0));w.timestep=FIXED_DT;w.numSolverIterations=this.iterations;return w;}
 get dummyCount(){return this.units.filter(m=>m.size>0).length;}
 reset(mode:DropPose='upright',variationSeed?:number,empty=false,arena:ArenaId='grid'){this.ownerEvents?.free();this.ownerEvents=null;this.world.free();this.world=this.makeWorld();this.arena=arena;this.staticColliders=[];this.destruction.reset();this.propSerial=0;this.sceneSeed=variationSeed??0;this.limpUnits.clear();this.sinkingUnits.clear();this.teams.clear();this.rigOwners.clear();this.rigBodies.clear();this.propBodies.clear();this.weaponOwners.clear();this.protectedBowColliders.clear();this.props=[];this.weapons.clear();this.fists.clear();this.footmanWeapons.clear();this.faces.clear();this.faceHeads.length=0;this.facePoints.fill(null);this.parts=[];this.joints=[];this.necks=[];this.units=[];this.currentGap=0;this.peakGap=0;this.simulationTick=0;this.integrityRepairs=0;this.terrain=null;const timber=arena==='timber',half=arenaHalf(arena);
 const g=this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,timber?0:-.5,0));
 const yard=timber?collisionTerrainMeshData():null;
 this.ground=this.world.createCollider((yard?RAPIER.ColliderDesc.trimesh(yard.vertices,yard.indices,RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES):RAPIER.ColliderDesc.cuboid(half,.5,half)).setFriction(.85),g);
 if(timber){this.terrain=this.ground;for(const b of TIMBER.blocks){const body=this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(b.p.x,b.p.y,b.p.z).setRotation(b.q));const desc=(b.shape==='rock'||b.shape==='cone')?RAPIER.ColliderDesc.convexHull(rockHullVertices(b.size,b.shape)):b.shape==='cylinder'?RAPIER.ColliderDesc.cylinder(b.size.y/2,b.size.x/2):RAPIER.ColliderDesc.cuboid(b.size.x/2,b.size.y/2,b.size.z/2);if(!desc)throw Error('Invalid fixed collider '+b.tag);this.staticColliders.push(this.world.createCollider(desc.setFriction(.82),body));}for(const p of TIMBER_PROP_LAYOUT){const base=terrainBase(p.x,p.z,p.kind==='crate'?.55:.36),height=p.kind==='crate'?.40:.46;this.spawnProp(p.kind,v(p.x,base+height+(p.level??0)*.79,p.z),p.yaw);}this.destruction.installLogs(this);}if(!empty)this.spawn(mode,0,0,0,variationSeed,0,this.groundHeight(0,0));}
 findObjectSpot():V|null{
  const occupied=[...this.parts.filter(p=>!this.sinkingUnits.has(p.unit)).map(p=>p.body),...this.props.map(p=>p.body),...Array.from(this.weapons.values(),w=>w.body),...Array.from(this.fists.values(),w=>w.body),...Array.from(this.footmanWeapons.values()).flatMap(w=>[w.sword,w.shield].filter(x=>x.available).map(x=>x.body))];
  for(const z of [-2.5,2.5,-5,5,-7.5,7.5])for(const x of [0,2.5,-2.5,5,-5,7.5,-7.5]){
   if(occupied.every(b=>{const p=b.translation();return Math.hypot(p.x-x,p.z-z)>1.65;}))return v(x,this.groundHeight(x,z)+1.3,z);
  }
  return null;
 }
 spawnProp(kind:PropKind,position?:V,yaw=0){
  if(this.props.length>=MAX_PROPS)return null;
  const p=position??this.findObjectSpot();if(!p)return null;
  const barrel=kind==='barrel',heavy=kind==='block';
  const size=barrel?v(.72,.90,.72):heavy?v(1.25,.78,.85):v(.78,.78,.78);
  const def:PartDef={name:barrel?'Barrel':heavy?'Heavy block':'Crate',form:barrel?'cylinder':'box',at:v(0,0,0),size,mass:barrel?12:heavy?250:8,color:barrel?0xb87349:heavy?0x82919b:0xc39a62};
  return this.spawnCustomProp(def.name,def.form,def.size,def.mass,def.color,p,{x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)},kind==='crate'?cratePanels(def.size):undefined);
 }
 spawnCustomProp(name:string,form:Form,size:V,mass:number,color:number,p:V,q:Q,shell?:CratePanel[]){
  if(this.props.length>=MAX_PROPS)return null;
  const def:PartDef={name,form,at:v(0,0,0),size,mass,color};
  const b=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(q).setLinearDamping(.12).setAngularDamping(.24).setCcdEnabled(true).setAdditionalSolverIterations(2));
  const shape=form==='cylinder'?RAPIER.ColliderDesc.cylinder(size.y/2,size.x/2):RAPIER.ColliderDesc.cuboid(size.x/2,size.y/2,size.z/2);
  const make=(desc:RAPIER.ColliderDesc,m:number)=>this.world.createCollider(desc.setMass(m).setFriction(.65).setRestitution(.12).setCollisionGroups((0x4000<<16)|0xffff),b);
  const volume=shell?.reduce((sum,p)=>sum+panelVolume(p),0)??1;
  const colliders=shell?shell.map(p=>{
   const desc=name==='Barrel fragment'?(isBarrelLid(p)?RAPIER.ColliderDesc.cylinder(p.size.y/2,p.size.x/2):RAPIER.ColliderDesc.convexHull(new Float32Array(staveVertices(p.size)))):RAPIER.ColliderDesc.cuboid(p.size.x*.495,p.size.y*.495,p.size.z*.495);
   if(!desc)throw Error('Invalid fragment collider');
   return make(desc.setTranslation(p.p.x,p.p.y,p.p.z).setRotation(p.q),mass*panelVolume(p)/volume);
  }):[make(shape,mass)];
  const pose=snapshot(b),part:Part={def,body:b,collider:colliders[0],colliders,shell,unit:-(++this.propSerial),previous:pose,current:pose};
  this.props.push(part);this.propBodies.set(b.handle,part);return part;
 }
 removeProp(p:Part){const i=this.props.indexOf(p);if(i<0)return false;this.props.splice(i,1);this.propBodies.delete(p.body.handle);this.world.removeRigidBody(p.body);return true;}
 resolveDestruction(held?:Part|null,recordAudio=false){this.destruction.resolve(this,held,recordAudio);}
 addDummyAt(position:V,yaw=0,variationSeed?:number,team?:Team){
  if(this.dummyCount>=MAX_DUMMIES||!Number.isFinite(position.x)||!Number.isFinite(position.z))return null;
  const slot=this.units.findIndex(m=>m.size===0),i=slot<0?this.units.length:slot;
  const id=this.spawn('standing',position.x,position.z,i,variationSeed,yaw,Number.isFinite(position.y)?position.y:0);if(team)this.teams.set(id,team);return id;
 }
 // A small equal-and-opposite separation impulse on nearby living rigs.
 // All body segments receive the same velocity delta to avoid tearing joints.
 spreadSpawn(unit:number){
  const rig=this.units[unit];if(!rig?.size)return;
  const centre=this.get('pelvis',unit).body.translation(),mass=[...rig.values()].reduce((s,p)=>s+p.body.mass(),0);
  let nearest:Map<string,Part>|null=null,delta=v(0,0,0),distance=1.18;
  for(let i=0;i<this.units.length;i++){if(i===unit||this.limpUnits.has(i))continue;const other=this.units[i],p=other?.get('pelvis')?.body.translation();if(!p||Math.abs(p.y-centre.y)>.45)continue;
   const d=v(centre.x-p.x,0,centre.z-p.z),n=Math.hypot(d.x,d.z);if(n>.001&&n<distance){nearest=other;delta=d;distance=n;}
  }
  if(!nearest)return;
  const otherMass=[...nearest.values()].reduce((s,p)=>s+p.body.mass(),0),j=mul(delta,Math.min(mass,otherMass)*.18/distance);
  for(const p of rig.values())p.body.applyImpulse(mul(j,p.body.mass()/mass),true);
  for(const p of nearest.values())p.body.applyImpulse(mul(j,-p.body.mass()/otherMass),true);
 }
 addDummy(mode:DropPose='upright',safe=false,variationSeed?:number){
  if(this.dummyCount>=MAX_DUMMIES)return null;
  const slot=this.units.findIndex(m=>m.size===0),i=slot<0?this.units.length:slot;
  const x=(i%2?1:-1)*Math.ceil(i/2)*1.8;
  if(!safe)return this.spawn(mode,x,0,i,variationSeed,0,this.groundHeight(x,0));
  const candidates=[v(x,0,0)];
  for(const radius of [1.8,3.2,4.6,6,8,10])for(let k=0;k<12;k++){const a=k*Math.PI/6+i*.19;candidates.push(v(radius*Math.cos(a),0,radius*Math.sin(a)));}
  const occupied=this.parts.filter(p=>!this.sinkingUnits.has(p.unit)&&(p.def.name==='pelvis'||p.def.name==='head'||p.def.name==='torso'));
  const spot=candidates.find(p=>Math.abs(p.x)<10.5&&Math.abs(p.z)<10.5&&occupied.every(b=>{const q=b.body.translation();return Math.hypot(p.x-q.x,p.z-q.z)>1.65;}));
  return spot?this.spawn(mode,spot.x,spot.z,i,variationSeed,0,this.groundHeight(spot.x,spot.z)):null;
 }
 removeDummy(unit:number){
  const map=this.units[unit];if(!map?.size)return false;
  footmanArmor(this).removeUnit(unit);
  this.footmanWeapons.get(unit)?.dispose();this.footmanWeapons.delete(unit);
  const fist=this.fists.get(unit);if(fist){this.unregisterWeaponCollider(fist.collider);this.unregisterWeaponCollider(fist.housingCollider);fist.dispose();this.fists.delete(unit);}
  const weapon=this.weapons.get(unit);if(weapon){weapon.drop();this.unregisterWeaponCollider(weapon.collider);this.unregisterWeaponCollider(weapon.handleCollider);this.world.removeRigidBody(weapon.body);this.weapons.delete(unit);}
  this.joints=this.joints.filter(j=>j.a.unit!==unit);this.necks=this.necks.filter(j=>j.a.unit!==unit);
  this.parts=this.parts.filter(p=>p.unit!==unit);
  for(const p of map.values()){this.rigOwners.delete(p.collider.handle);this.rigBodies.delete(p.body.handle);this.world.removeRigidBody(p.body);}
  map.clear();this.teams.delete(unit);this.faces.delete(unit);this.limpUnits.delete(unit);this.sinkingUnits.delete(unit);this.measure();return true;
 }
 private spawn(mode:DropPose,x:number,z:number,unit=this.units.length,variationSeed?:number,yaw=0,heightOffset=0){
  const style=personality(variationSeed??unit*1013+42);this.faces.set(unit,{style,age:0,x:0,y:0});
  const map=new Map<string,Part>();this.units[unit]=map;this.limpUnits.delete(unit);this.sinkingUnits.delete(unit);
  const a=mode==='side'?rad(75):0,q:Q=mulQ({x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)},{x:0,y:0,z:Math.sin(a/2),w:Math.cos(a/2)}),center=v(0,1.22,0),target=v(x,heightOffset+(mode==='side'?2.5:mode==='standing'?1.23:1.55),z);
  // A point height is insufficient for a shoe spanning an uphill triangle.
  // Lift only the newly created rig by the actual missing sole clearance.
  if(this.arena==='timber'&&mode==='standing'){
   let lift=0;
   for(const base of parts.filter(p=>p.name.endsWith('foot'))){
    const def=variationSeed===undefined?base:variedPart(base,style),p=add(target,rotate(sub(def.at,center),q));
    lift=Math.max(lift,this.footCentreHeight(def.size,p.x,p.z,yaw,p.y+.25)+.012-p.y);
   }
   target.y+=lift;
  }
  for(const base of parts){const def=variationSeed===undefined?base:variedPart(base,style);const p=add(target,rotate(sub(def.at,center),q));const b=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(q).setLinearDamping(.08).setAngularDamping(.28).setAdditionalSolverIterations(4));const foot=def.name.endsWith('foot');if(def.name==='head'||this.arena==='timber'&&(/foot|shin/.test(def.name)))b.enableCcd(true);const s=def.size,desc=def.form==='ball'?RAPIER.ColliderDesc.ball(s.x/2):def.form==='capsule'?RAPIER.ColliderDesc.capsule((s.y-s.x)/2,s.x/2):foot&&this.arena==='timber'?RAPIER.ColliderDesc.roundCuboid(s.x/2-.022,s.y/2-.022,s.z/2-.022,.022):RAPIER.ColliderDesc.cuboid(s.x/2,s.y/2,s.z/2);const collider=this.world.createCollider(desc.setCollisionGroups((rigCollisionBit(unit)<<16)|0xffff).setMass(def.mass).setFriction(def.name.endsWith('foot')?.85:.55).setRestitution(.03),b);const pose=snapshot(b),part={def,body:b,collider,previous:pose,current:pose,unit,rig:map};this.parts.push(part);map.set(def.name,part);this.rigOwners.set(collider.handle,part);this.rigBodies.set(b.handle,part);}
  for(const def of joints){const a=map.get(def.parent)!,b=map.get(def.child)!,la=sub(def.at,a.def.at),lb=sub(def.at,b.def.at),desc=def.limits?RAPIER.JointData.revolute(la,lb,v(1,0,0)):RAPIER.JointData.spherical(la,lb),joint=this.world.createImpulseJoint(desc,a.body,b.body,true);joint.setContactsEnabled(adjacentContacts(def.name));if(def.limits)(joint as RAPIER.RevoluteImpulseJoint).setLimits(...def.limits);const c={def,a,b,la,lb,joint};this.joints.push(c);if(def.name==='neck'){setNeck(joint);this.necks.push(c);}}
  if(mode==='upright'){const p=map.get('torso')!;p.body.applyImpulse(v(0,0,p.def.mass*.65),true);}this.measure();return unit;
 }
 // Armed hands need a multi-axis wrist. Replace just this wrist; all other
 // rigs retain their tested original hinge. Keep the Connection identity.
 enableWeaponWrist(unit:number){
  const c=this.joints.find(j=>j.a.unit===unit&&j.def.name==='right wrist');
  if(!c||!c.def.limits)return;
  this.world.removeImpulseJoint(c.joint,true);
  c.def={...c.def,limits:undefined};
  c.joint=this.world.createImpulseJoint(RAPIER.JointData.spherical(c.la,c.lb),c.a.body,c.b.body,true);
  c.joint.setContactsEnabled(false);
  const binding=raw(c.joint);
  for(const [i,limit] of [55,70,50].entries())binding.jointSetLimits(c.joint.handle,i+3,rad(-limit),rad(limit));
 }
 // Thunder uses a firm, nearly straight wrist hinge, unlike the free launcher wrist.
 enableFirmWrist(unit:number){
  const c=this.joints.find(j=>j.a.unit===unit&&j.def.name==='right wrist');if(!c)return;
  const limits:[number,number]=[rad(-12),rad(12)];
  if(!c.def.limits){this.world.removeImpulseJoint(c.joint,true);c.joint=this.world.createImpulseJoint(RAPIER.JointData.revolute(c.la,c.lb,v(1,0,0)),c.a.body,c.b.body,true);c.joint.setContactsEnabled(false);}
  c.def={...c.def,limits};(c.joint as RAPIER.RevoluteImpulseJoint).setLimits(...limits);
 }
 private readonly predictiveTimberRigs=new WeakMap<Map<string,Part>,boolean>();
 timberCombatFeet(unit:number,active:boolean){
  if(this.arena!=='timber')return;
  const rig=this.units[unit];if(!rig?.size||this.limpUnits.has(unit)||(this.predictiveTimberRigs.get(rig)??false)===active)return;
  this.predictiveTimberRigs.set(rig,active);
  for(const name of ['left foot','right foot','left shin','right shin']){
   const leg=rig.get(name)?.body;if(!leg?.isValid())continue;
   leg.enableCcd(!active);leg.setSoftCcdPrediction(active?.18:0);
  }
 }
 // A dead rig uses fresh anatomical joints without any motor axes or
 // warm-started motor impulses. Keep every body, anchor, pose and velocity.
 makeLimp(unit:number){
  const rig=this.units[unit];if(!rig?.size)return;
  this.footmanWeapons.get(unit)?.drop();
  this.limpUnits.add(unit);const face=this.faces.get(unit);if(face)beginDeathFace(face);if(this.releasedRigs.has(rig))return;
  this.releasedRigs.add(rig);
  for(const c of this.joints){
   if(c.a.unit!==unit)continue;
   this.world.removeImpulseJoint(c.joint,true);
   const desc=c.def.limits?RAPIER.JointData.revolute(c.la,c.lb,v(1,0,0)):RAPIER.JointData.spherical(c.la,c.lb);
   c.joint=this.world.createImpulseJoint(desc,c.a.body,c.b.body,true);
   c.joint.setContactsEnabled(adjacentContacts(c.def.name));
   if(c.def.limits)(c.joint as RAPIER.RevoluteImpulseJoint).setLimits(...c.def.limits);
   if(c.def.name==='neck')setNeck(c.joint);
   if(c.def.name==='right wrist'&&!c.def.limits)for(const [i,limit] of [55,70,50].entries())raw(c.joint).jointSetLimits(c.joint.handle,i+3,rad(-limit),rad(limit));
  }
  for(const p of rig.values()){
   p.body.setLinearDamping(.04);p.body.setAngularDamping(.10);p.body.wakeUp();
   // Early contact prediction gives the passive leg joints one shared
   // solver step instead of clamping individual toes or shins mid-step.
   if(this.arena==='timber'&&(/foot|shin/.test(p.def.name))){
    p.body.enableCcd(false);
    p.body.setSoftCcdPrediction(.18);
   }
  }
 }
 // Upper face of an oriented fixed block at a given horizontal point.
 // Reject side faces and surfaces above the query's permitted support height.
 groundHeight(x:number,z:number){return this.arena==='timber'?terrainHeight(x,z):0;}
 supportHeight(x:number,z:number,maxY=Infinity){
  const h=this.groundHeight(x,z);
  if(this.arena!=='timber')return h;
  return (timberSupportIndex??=new StaticSupportIndex(TIMBER.blocks)).height(x,z,maxY,h);
 }
 // Centre height for a level foot with its entire sole above the real
 // surface, including the uphill toe and heel. No collider inflation.
 footCentreHeight(size:V,x:number,z:number,yaw:number,maxY=Infinity){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  let h=this.supportHeight(x,z,maxY);
  for(const dx of [-size.x/2,0,size.x/2])for(const dz of [-size.z/2,0,size.z/2]){
   h=Math.max(h,this.supportHeight(x+dx*c+dz*s,z-dx*s+dz*c,maxY));
  }
  return h+size.y/2+.008;
 }
 get(name:string,unit=0){const p=this.units[unit]?.get(name);if(!p)throw new Error('Unknown body '+name);return p;}
 private readonly faceHeads:Part[]=[];
 private readonly facePoints:(V|null)[]=new Array(MAX_DUMMIES).fill(null);
 private readonly faceDistance=new Float64Array(MAX_DUMMIES);
 private readonly faceNearest=new Int16Array(MAX_DUMMIES);
 private updateFaces(){
  // The solver and any integrity repair have already captured every rig
  // pose. The intervening equipment ticks update only their own state.
  // Read those same poses without taking another trip through Rapier.
  const heads=this.faceHeads,points=this.facePoints,distances=this.faceDistance,near=this.faceNearest;
  heads.length=0;points.fill(null);distances.fill(64);near.fill(-1);
  for(const [i,rig] of this.units.entries()){
   if(this.limpUnits.has(i))continue;
   const head=rig.get('head');if(head){heads.push(head);points[i]=head.current.p;}
  }
  // Squared separation is symmetric. Visit each pair once in slot order;
  // strict comparisons retain the same first neighbor on exact ties.
  for(let a=0;a<heads.length;a++){
   const i=heads[a].unit,p=points[i]!;
   for(let b=a+1;b<heads.length;b++){
    const j=heads[b].unit,g=points[j]!;
    const dx=g.x-p.x,dy=g.y-p.y,dz=g.z-p.z,n=dx*dx+dy*dy+dz*dz;
    if(n<distances[i]){distances[i]=n;near[i]=b;}
    if(n<distances[j]){distances[j]=n;near[j]=a;}
   }
  }
  for(const [i,f] of this.faces){
   if(this.limpUnits.has(i)){beginDeathFace(f);f.death!.age=Math.min(f.style.deathDuration,f.death!.age+FIXED_DT);continue;}
   f.age+=FIXED_DT;
   const pose=this.get('head',i).current,p=points[i]??pose.p,q=pose.q,k=near[i];
   const nearest=k>=0?points[heads[k].unit]:null;
   let x=0,y=0;
   if(nearest){
    const d=rotate(sub(nearest,p),inv(q)),n=Math.max(.35,Math.hypot(d.x,d.z));
    x=Math.max(-.92,Math.min(.92,d.x/n));y=Math.max(-.8,Math.min(.8,d.y/n));
   }
   f.x+=(x-f.x)*.11;f.y+=(y-f.y)*.11;
  }
 }
 // Hard safety envelope, not a pose controller. The normal solver remains
 // responsible for all ordinary contacts, falls and throws. Only divergent
 // velocities and grossly separated anatomical anchors trigger intervention.
 private readonly checkedVelocities=new Map<number,CheckedRigVelocity>();
 private readonly checkedVelocityRecords:CheckedRigVelocity[]=[];
 private capRigVelocity(share=false){
  let slot=0;
  for(const p of this.parts){
   if(this.sinkingUnits.has(p.unit)||p.body.isSleeping())continue;
   const lin=p.body.linvel(),ang=p.body.angvel();
   let linearUnchanged=true,angularUnchanged=true;
   // Only the obvious interior skips hypot. Near or beyond a limit keep
   // the original rounded Euclidean measurement and its exact response.
   if(!insideVelocityCube(lin,32)){
    const speed=Math.hypot(lin.x,lin.y,lin.z);
    if(!Number.isFinite(speed)||speed>60){p.body.setLinvel(Number.isFinite(speed)?mul(lin,30/speed):v(0,0,0),false);linearUnchanged=false;}
   }
   if(!insideVelocityCube(ang,100)){
    const spin=Math.hypot(ang.x,ang.y,ang.z);
    if(!Number.isFinite(spin)||spin>180){p.body.setAngvel(Number.isFinite(spin)?mul(ang,75/spin):v(0,0,0),false);angularUnchanged=false;}
   }
   if(share){
    let sample=this.checkedVelocityRecords[slot];
    if(!sample)this.checkedVelocityRecords[slot]=sample={};
    // A clamped axis must be reread from Rapier, not reconstructed in JS:
    // the solver stores float-rounded values after the setter.
    sample.vel=linearUnchanged?lin:undefined;sample.omega=angularUnchanged?ang:undefined;
    this.checkedVelocities.set(p.body.handle,sample);slot++;
   }
  }
 }
 private readonly gapA=v(0,0,0);private readonly gapB=v(0,0,0);
 private jointGap(j:Connection,dominatedBelow=0){
  const a=this.gapA,b=this.gapB;
  writeJointAnchor(a,j.a.current,j.la);writeJointAnchor(b,j.b.current,j.lb);
  const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z;
  // Only rule out obvious losers. The rounded hypot still decides both
  // the exact visible maximum and all potential repairs. An invalid or
  // huge offset fails this comparison and follows the original path.
  if(dominatedBelow>0&&x*x+y*y+z*z<dominatedBelow)return 0;
  return Math.hypot(x,y,z);
 }
 private repairSeparatedRigs(){
  // After the solver, body poses do not change unless the integrity check
  // actually repairs a rig. Read each pose once for both the snapshot and
  // the anchor scan, not once per end of each joint and again for rendering.
  for(const p of this.parts)p.current=snapshot(p.body);
  let gap=0,dominatedBelow=0,affected:Set<number>|undefined;
  for(const j of this.joints){
   const distance=this.jointGap(j,dominatedBelow);
   const max=Math.max(gap,distance);
   if(max!==gap){
    gap=max;
    // Never use the shortcut for tiny (underflow-prone) distances or
    // above the smallest existing repair threshold. Retain margin for
    // rounding in both the squared sum and Math.hypot.
    const safe=Math.min(gap,.32);
    dominatedBelow=safe>1e-12?safe*safe*.999999999:0;
   }
   if(distance>.32&&!this.sinkingUnits.has(j.a.unit)&&distance>(this.limpUnits.has(j.a.unit)?.32:.48))(affected??=new Set()).add(j.a.unit);
  }
  if(!affected){
   this.currentGap=gap;this.peakGap=Math.max(this.peakGap,gap);
   return;
  }
  // Connections are created in parent-to-child order. Preserve the pelvis
  // and current articulated rotations, re-seat child anchors, then remove
  // only dangerous relative kinetic energy. Never reset a healthy rig.
  for(const i of affected){
   const rig=this.units[i],root=rig?.get('pelvis');if(!root)continue;
   const velocity=root.body.linvel();
   for(const j of this.joints)if(j.a.unit===i){
    const target=sub(add(j.a.body.translation(),rotate(j.la,j.a.body.rotation())),rotate(j.lb,j.b.body.rotation()));
    j.b.body.setTranslation(target,true);
    j.b.body.setLinvel(velocity,true);j.b.body.setAngvel(v(0,0,0),true);
   }
   for(const p of rig.values()){p.previous=snapshot(p.body);p.current=snapshot(p.body);}
   this.integrityRepairs++;
  }
  // The repair may have replaced some of the positions used in the scan.
  this.measure();
 }
 step(contactGeometry?:ReadonlyMap<number,CapturedColliderGeometry>){
  const armor=footmanArmor(this);
  for(const w of this.footmanWeapons.values())w.capture();
  for(const w of this.fists.values()){w.previous=w.current;w.glovePrevious=w.gloveCurrent;w.drive();}
  for(const w of this.weapons.values())w.previous=w.current;
  for(const p of this.parts)p.previous=p.current;
  for(const p of this.props)p.previous=p.current;
  for(const n of this.necks)if(!this.limpUnits.has(n.a.unit))neckElasticity(n.b,n.a);
  const sampleImpactMotion=this.destruction.needsMotion(this);
  // Only this pre-solver safety pass can share its unchanged readings with
  // immediately adjacent impact capture. Sleeping/sinking/non-rig bodies
  // and clamped components keep their normal fresh reads.
  this.capRigVelocity(sampleImpactMotion);
  try{this.destruction.capture(this,sampleImpactMotion?this.checkedVelocities:undefined,contactGeometry);}
  finally{this.checkedVelocities.clear();}
  armor.capture(this.destruction);
  // Rapier's JS pipeline only forwards custom hooks through stepWithEvents.
  // Allocate a queue lazily for equipment scenes; bare scenes retain the
  // exact original path and deterministic solver order.
  const equipped=this.protectedBowColliders.size>0||this.footmanWeapons.size>0||this.units.some((_,i)=>armor.has(i));
  if(equipped){this.ownerEvents??=new RAPIER.EventQueue(true);this.world.step(this.ownerEvents,this.hooks);}
  else this.world.step(undefined,this.hooks);
  this.capRigVelocity();this.repairSeparatedRigs();
  for(const w of this.footmanWeapons.values())w.sync();
  for(const w of this.fists.values()){w.current=snapshot(w.body);w.gloveCurrent=snapshot(w.glove);w.tick();}
  for(const w of this.weapons.values()){w.current=snapshot(w.body);w.tick();}
  for(const p of this.props)p.current=snapshot(p.body);
  this.updateFaces();this.simulationTick++;armor.resolve();
 }
 collapse(){
  footmanArmor(this).collapse();
  for(const w of this.footmanWeapons.values()){w.sync();w.capture();}
  for(const w of this.fists.values()){w.previous=w.current;w.glovePrevious=w.gloveCurrent;}
  for(const p of this.parts)p.previous=p.current;
  for(const p of this.props)p.previous=p.current;
  for(const w of this.weapons.values())w.previous=w.current;
 }
 endpoints(j:Connection):[V,V]{return [add(j.a.current.p,rotate(j.la,j.a.current.q)),add(j.b.current.p,rotate(j.lb,j.b.current.q))];}
 measure(){this.currentGap=0;for(const j of this.joints)this.currentGap=Math.max(this.currentGap,this.jointGap(j));this.peakGap=Math.max(this.peakGap,this.currentGap);}
 nudge(name:string){const p=this.get(name),c=p.body.translation();p.body.applyImpulseAtPoint(v(0,0,-p.body.mass()*3),v(c.x,c.y+.08,c.z),true);}
 setGravity(g:number){this.gravity=g;this.world.gravity=v(0,-g,0);for(const p of this.parts)p.body.wakeUp();for(const w of this.weapons.values())w.body.wakeUp();for(const w of this.footmanWeapons.values())for(const item of [w.sword,w.shield])if(item.available)item.body.wakeUp();}
 setIterations(n:number){this.iterations=n;this.world.numSolverIterations=n;for(const p of this.parts)p.body.wakeUp();}
 dispose(){this.ownerEvents?.free();this.ownerEvents=null;this.world.free();this.terrain=null;this.staticColliders=[];this.destruction.reset();this.teams.clear();this.rigOwners.clear();this.rigBodies.clear();this.propBodies.clear();this.weaponOwners.clear();this.protectedBowColliders.clear();this.props=[];this.weapons.clear();this.fists.clear();this.footmanWeapons.clear();this.faces.clear();this.faceHeads.length=0;this.facePoints.fill(null);this.parts=[];this.joints=[];this.units=[];this.necks=[];}
}