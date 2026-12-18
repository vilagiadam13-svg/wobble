import type RAPIER from '@dimforge/rapier3d-compat';
import {add,sub,mul,v,rotate,inv,mulQ,type V,type RagdollLab,type Part} from './ragdoll.ts';
import type {ThunderBat} from './thunder-bat.ts';
import type {SpringFist} from './spring-fist.ts';
import type {FootmanItem} from './footman-weapons.ts';
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const zero=v(0,0,0);
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
// Normal effective mass includes the leverage of the contact relative to COM.
function inverseMassAt(body:RAPIER.RigidBody|null,offset:V,normal:V){
 if(!body||body.isFixed())return 0;
 const frame=mulQ(body.rotation(),body.principalInertiaLocalFrame()),r=rotate(cross(offset,normal),inv(frame)),I=body.principalInertia();
 return 1/body.mass()+(I.x>1e-8?r.x*r.x/I.x:0)+(I.y>1e-8?r.y*r.y/I.y:0)+(I.z>1e-8?r.z*r.z/I.z:0);
}
export type CapturedColliderGeometry=Readonly<Pick<ObjectInfo,'collider'|'pos'|'rot'>&Partial<Pick<ObjectInfo,'part'|'body'|'com'>>>;
type ObjectInfo={collider:RAPIER.Collider;body:RAPIER.RigidBody|null;part?:Part;bat?:ThunderBat;fist?:SpringFist;barrel?:boolean;glove?:boolean;footmanItem?:FootmanItem;blade?:boolean;pos:V;com:V;vel:V;omega:V;rot:{x:number;y:number;z:number;w:number}};
type LandingContact={part:Part;point:V;outward:V;work:number};
export type PhysicalImpact={part:Part;impulse:number;speed:number;direction:V;damage:number;bat?:ThunderBat;fist?:SpringFist;knightStrike?:FootmanItem;contactPoint?:V;floor?:boolean;landing?:LandingContact;key:string};
// E = 1/2 mu v_n²; also cap by actual solver work J*v_n/2.
// Limb contacts tolerate considerably more energy than head/torso contacts.
// Values are arcade injury calibration, not medical injury thresholds.
export function collisionDamage(impulse:number,speed:number,zone:string,effectiveMass=Infinity){
 if(!Number.isFinite(impulse)||!Number.isFinite(speed)||speed<3.2||impulse<2)return 0;
 const energy=Math.min(.5*effectiveMass*speed*speed,.5*impulse*speed);
 const threshold=zone==='head'?10:zone==='torso'?12:zone==='pelvis'?15:zone.endsWith('foot')||zone.endsWith('hand')?22:18;
 const excess=Math.max(0,energy-threshold);
 return Math.min(42,Math.pow(excess,.85)*.65);
}
// Massive objects transfer load into the connected rig, rather than only
// into the isolated contacted limb. Calibrate high-energy hits above the
// normal 42 HP ceiling; no special trap kill switch or proximity damage.
export function heavyImpactDamage(impulse:number,speed:number,zone:string,sourceMass:number,rigMass:number){
 if(!Number.isFinite(impulse)||!Number.isFinite(speed)||speed<2.2||impulse<3||rigMass<=0||sourceMass<rigMass*1.5)return 0;
 const ratio=sourceMass/rigMass,mu=sourceMass*rigMass/(sourceMass+rigMass);
 const energy=Math.min(.5*mu*speed*speed,.5*impulse*speed);
 const threshold=zone==='head'||zone==='torso'?18:zone==='pelvis'?24:35;
 // Additional load is bounded by the mass ratio, with diminishing returns.
 return Math.min(100,Math.max(0,energy-threshold)*Math.min(1.65,.65+.35*Math.sqrt(ratio)));
}
export class PhysicalContacts{
 private entries=new Map<number,ObjectInfo>();
 // One reusable record per active collider. Nothing outside a capture
 // keeps these wrappers across steps; snapshots of the vectors are fresh.
 private entryRecords:ObjectInfo[]=[];private recordWorld:RagdollLab['world']|null=null;
 private geometryWorld:RagdollLab['world']|null=null;private geometryTick=-1;
 colliderGeometry(lab:RagdollLab):ReadonlyMap<number,CapturedColliderGeometry>|undefined{
  return this.geometryWorld===lab.world&&this.geometryTick===lab.simulationTick?this.entries:undefined;
 }
 private fixedEntries=new Map<number,ObjectInfo>();private fixedWorld:RagdollLab['world']|null=null;private fixedList:RagdollLab['staticColliders']|null=null;private fixedCount=-1;private fixedGround:RAPIER.Collider|null=null;private fixedTerrain:RAPIER.Collider|null=null;
 private cooling=new Map<string,number>();private tick=0;
 private groundMotion=new Map<number,{down:number;torsoDown:number;upright:number;velocity:V;torsoVelocity:V}>();
 capture(lab:RagdollLab){
  this.geometryWorld=lab.world;this.geometryTick=lab.simulationTick;
  this.tick++;for(const [k,t] of this.cooling)if(t<=this.tick)this.cooling.delete(k);
  this.entries.clear();this.groundMotion.clear();let recordIndex=0;
  if(this.recordWorld!==lab.world){this.recordWorld=lab.world;this.entryRecords.length=0;}
  for(const [i,parts] of lab.units.entries()){
   const pelvis=parts.get('pelvis'),torso=parts.get('torso');if(!pelvis||!torso)continue;
   const velocity=pelvis.body.linvel(),torsoVelocity=torso.body.linvel();
   this.groundMotion.set(i,{down:-velocity.y,torsoDown:-torsoVelocity.y,upright:rotate(v(0,1,0),torso.body.rotation()).y,velocity,torsoVelocity});
  }
  const motion=(body:RAPIER.RigidBody)=>({com:body.worldCom(),vel:body.linvel(),omega:body.angvel()});
  const addEntry=(collider:RAPIER.Collider,body:RAPIER.RigidBody|null,part?:Part,extra?:Partial<ObjectInfo>,shared?:ReturnType<typeof motion>,target=this.entries)=>{
   // The ground/fall check already read the pelvis and torso linear
   // velocity earlier in this same unsolved pass; nothing moves in between.
   const name=part?.def.name,root=part&&(name==='pelvis'||name==='torso')?this.groundMotion.get(part.unit):undefined;
   const linear=root&&(name==='pelvis'?root.velocity:root.torsoVelocity);
   const pos=collider.translation(),com=shared?.com??body?.worldCom()??pos,
    vel=shared?.vel??linear??body?.linvel()??v(0,0,0),omega=shared?.omega??body?.angvel()??v(0,0,0),rot=collider.rotation();
   let record=target===this.entries?this.entryRecords[recordIndex]:undefined;
   if(record){record.collider=collider;record.body=body;record.pos=pos;record.com=com;record.vel=vel;record.omega=omega;record.rot=rot;}
   else record={collider,body,pos,com,vel,omega,rot};
   record.part=part;record.bat=extra?.bat;record.fist=extra?.fist;record.barrel=extra?.barrel;
   record.glove=extra?.glove;record.footmanItem=extra?.footmanItem;record.blade=extra?.blade;
   if(target===this.entries)this.entryRecords[recordIndex++]=record;
   target.set(collider.handle,record);
  };
  // Fixed terrain and landmark transforms cannot change during a world lifetime.
  // Avoid thousands of repeated JS/WASM snapshots as the map gains colliders.
  if(this.fixedWorld!==lab.world||this.fixedList!==lab.staticColliders||this.fixedCount!==lab.staticColliders.length||this.fixedGround!==lab.ground||this.fixedTerrain!==lab.terrain){
   this.fixedEntries.clear();this.fixedWorld=lab.world;this.fixedList=lab.staticColliders;this.fixedCount=lab.staticColliders.length;this.fixedGround=lab.ground;this.fixedTerrain=lab.terrain;
   if(lab.ground)addEntry(lab.ground,null,undefined,undefined,undefined,this.fixedEntries);if(lab.terrain)addEntry(lab.terrain,null,undefined,undefined,undefined,this.fixedEntries);
   for(const collider of lab.staticColliders)addEntry(collider,collider.parent(),undefined,undefined,undefined,this.fixedEntries);
  }
  for(const p of lab.parts)if(!lab.sinkingUnits.has(p.unit))addEntry(p.collider,p.body,p);
  // Compound colliders have different local poses, but share the same
  // rigid-body kinematics before the solver. Sample the body only once.
  for(const p of lab.props){const state=motion(p.body);for(const c of p.colliders??[p.collider])addEntry(c,p.body,undefined,undefined,state);}
  for(const w of lab.weapons.values()){const state=motion(w.body);addEntry(w.collider,w.body,undefined,{bat:w,barrel:true},state);addEntry(w.handleCollider,w.body,undefined,undefined,state);}
  for(const w of lab.fists.values()){addEntry(w.housingCollider,w.body);addEntry(w.collider,w.glove,undefined,{fist:w,glove:true});}
  for(const w of lab.footmanWeapons.values())for(const item of [w.sword,w.shield]){
   if(!item.available)continue;
   const state=motion(item.body);
   for(const c of item.colliders)addEntry(c,item.body,undefined,{footmanItem:item,blade:item.kind==='sword'&&c===item.collider},state);
  }
  this.entryRecords.length=recordIndex;
 }
 read(lab:RagdollLab,recipients?:ReadonlySet<number>):PhysicalImpact[]{
  const results:PhysicalImpact[]=[];
  const floorHits=new Map<number,{work:number;impulse:number;speed:number;part:Part;direction:V;key:string;landing?:LandingContact}>();
  for(const a of this.entries.values()){
   // Filter only victims. Every captured body stays available as a
   // source, including a fast-moving defeated ragdoll or loose gear.
   if(!a.part||recipients&&!recipients.has(a.part.unit))continue;
   lab.world.contactPairsWith(a.collider,col=>{
    const b=this.entries.get(col.handle)??this.fixedEntries.get(col.handle);if(!b||a.body===b.body)return;
    // Internal rig contacts are joint/pose corrections, not external impacts.
    if(b.part?.unit===a.part!.unit)return;
    const fixed=!b.body||b.body.isFixed();
    if(fixed){
     const motion=this.groundMotion.get(a.part!.unit);if(!motion)return;
     // A fast-moving foot during active balance is not a falling body.
     // Use descent of the central mass, or a tumbling upper body, as well.
     const fall=motion.down>2.6||motion.torsoDown>2.6&&motion.upright<.72;
     if(!fall&&Math.max(Math.hypot(motion.velocity.x,motion.velocity.y,motion.velocity.z),Math.hypot(motion.torsoVelocity.x,motion.torsoVelocity.y,motion.torsoVelocity.z))<4.5)return;
    }
    if(b.bat?.joint&&b.bat.owner===a.part!.unit||b.fist?.joint&&b.fist.owner===a.part!.unit)return;
    if(b.footmanItem?.joint&&b.footmanItem.owner===a.part!.unit)return;
    const source=b.footmanItem?'footman:'+b.footmanItem.owner+':'+b.footmanItem.kind:b.part?'unit:'+b.part.unit:b.bat?'bat:'+b.bat.owner:b.fist?'fist:'+b.fist.owner:'object:'+b.collider.handle;
    const key=a.part!.unit+'/'+source;if(this.cooling.has(key))return;
    let impulse=0,speed=0,sourceApproach=0,direction=v(0,1,0),bestA=zero,bestB=zero,bestNormal=zero,bestPoint=zero,bestSurface:V|undefined;
    lab.world.contactPair(a.collider,b.collider,(m,flipped)=>{
     const n=m.normal(),normal=flipped?mul(n,-1):n;
     for(let k=0;k<m.numContacts();k++){
      const j=Math.max(0,m.contactImpulse(k));if(j<=0)continue;impulse+=j;
      // Use the pre-solver velocities, including rotational tip velocity.
      const pa=m.localContactPoint1(k),pb=m.localContactPoint2(k);
      const la=flipped?pb:pa,lb=flipped?pa:pb;
      const pointA=la?add(a.pos,rotate(la,a.rot)):a.pos;
      const pointB=lb?add(b.pos,rotate(lb,b.rot)):b.pos;
      const offsetA=sub(pointA,a.com),offsetB=sub(pointB,b.com);
      const va=add(a.vel,cross(a.omega,offsetA)),vb=add(b.vel,cross(b.omega,offsetB));
      const rel=sub(va,vb),closing=Math.max(0,dot(rel,normal));
      if(closing>speed){speed=closing;sourceApproach=Math.max(0,-dot(vb,normal));direction=mul(normal,-1);bestA=offsetA;bestB=offsetB;bestNormal=normal;bestPoint=pointA;bestSurface=lb?pointB:undefined;}
     }
    });
    // A low passive corpse is a movable stepping surface, not an
    // attacker. Limb motor speed alone must not score a strike against
    // the walking fighter. Retain real falling/central-body impacts and
    // a thrown corpse whose contact point approaches at damaging speed.
    if(b.part&&lab.limpUnits.has(b.part.unit)){
     const motion=this.groundMotion.get(a.part!.unit),sourceMotion=this.groundMotion.get(b.part.unit);
     if(motion&&sourceMotion){
      const fall=motion.down>2.6||motion.torsoDown>2.6&&motion.upright<.72;
      const bodyClosing=Math.max(-dot(motion.velocity,direction),-dot(motion.torsoVelocity,direction));
      const sourceSpeed=Math.hypot(sourceMotion.velocity.x,sourceMotion.velocity.y,sourceMotion.velocity.z);
      if(!fall&&bodyClosing<4.5&&sourceApproach<3.2&&sourceSpeed<2.6)return;
     }
    }
    if(fixed&&(b.collider===lab.ground||b.collider===lab.terrain||direction.y>.45)){
     const motion=this.groundMotion.get(a.part!.unit);if(!motion)return;
     const fall=motion.down>2.6||motion.torsoDown>2.6&&motion.upright<.72;
     if(!fall||a.vel.y> -3.2)return;
     speed=Math.min(speed,Math.max(0,-a.vel.y));
     // A landing loads the connected body through multiple contacts. Sum the
     // measured normal work instead of treating each foot as an isolated body.
     if(speed>=3.2&&impulse>=1){const i=a.part!.unit,work=.5*impulse*speed,old=floorHits.get(i);
      const part=a.part!;
      // Keep total landing damage exactly as before. The separate visual
      // receipt needs a hard head/torso contact, not a loaded shoe.
      const landing=bestSurface&&direction.y>=.50&&speed>=4.6&&impulse>=4
       &&(part.def.name==='head'||part.def.name==='torso')?{part,point:bestSurface,outward:direction,work}:undefined;
      if(old){old.work+=work;old.impulse+=impulse;if(speed>old.speed){old.speed=speed;old.part=part;old.direction=direction;}if(landing&&landing.work>(old.landing?.work??0))old.landing=landing;}
      else floorHits.set(i,{work,impulse,speed,part,direction,key,landing});
     }return;
    }
    // A linked rig has additional effective inertia at impact which the single
    // rigid-body estimate cannot see. For hard external impacts use solver
    // work as an upper bound and allow a fraction of that coupled mass.
    if(fixed){
     const motion=this.groundMotion.get(a.part!.unit);
     if(!motion||speed<4.5||Math.max(-dot(motion.velocity,direction),-dot(motion.torsoVelocity,direction))<4.5)return;
    }
    const bladeWork=!!b.blade&&impulse>=.8&&speed>=2.2;
    const bodyWork=Number.isFinite(impulse)&&Number.isFinite(speed)&&impulse>=2&&speed>=3.2;
    let coupled=0;
    // Inertia is only used for body/edge work and only at the winning
    // manifold point. Resting pairs and the floor's separate aggregate
    // need no rigid body inertia queries.
    if(bladeWork||bodyWork){
     const inverse=inverseMassAt(a.body,bestA,bestNormal)+inverseMassAt(b.body,bestB,bestNormal);
     const effectiveMass=inverse>0?1/inverse:0;
     coupled=Math.max(effectiveMass,.25*(a.body?.mass()??0));
    }
    let damage=collisionDamage(impulse,speed,a.part!.def.name,coupled);
    // Blade geometry alone receives the modest sword edge calibration;
    // actual solver work and closing speed are still necessary. Shield,
    // pommel and grip remain ordinary blunt collisions.
    let knightStrike:FootmanItem|undefined;
    if(bladeWork){
     const work=Math.min(.5*coupled*speed*speed,.5*impulse*speed);
     if(b.footmanItem?.committedEdge&&sourceApproach>=1.8&&lab.enemies(b.footmanItem.owner,a.part!.unit))knightStrike=b.footmanItem;
     damage=Math.max(damage,Math.min(42,Math.max(0,work-(knightStrike?2.45:3))*(knightStrike?2.45:1.25)));
    }
    if(b.body?.isDynamic()&&!b.part&&!b.bat&&!b.fist&&b.body.mass()>100){
     const rigMass=[...lab.units[a.part!.unit].values()].reduce((sum,p)=>sum+p.body.mass(),0);
     damage=Math.max(damage,heavyImpactDamage(impulse,speed,a.part!.def.name,b.body.mass(),rigMass));
    }
    const electric=b.barrel&&b.bat?.charged&&impulse>=.65&&speed>=.8;
    const spring=b.glove&&b.fist?.wasOutgoing&&!b.fist.hit&&impulse>=1&&speed>=2.2;
    if(damage>0||electric||spring)results.push({part:a.part!,impulse,speed,direction,damage,bat:b.barrel?b.bat:undefined,fist:b.glove?b.fist:undefined,knightStrike,contactPoint:knightStrike?bestPoint:undefined,key});
   });
  }
  for(const [i,h] of floorHits){const rig=lab.units[i],mass=[...rig.values()].reduce((sum,p)=>sum+p.body.mass(),0),motion=this.groundMotion.get(i)!;
   const down=Math.max(motion.down,motion.upright<.72?motion.torsoDown:0),energy=Math.min(h.work,.5*mass*down*down);
   const damage=Math.min(42,Math.pow(Math.max(0,energy-10),.85)*.65);
   if(damage>0)results.push({part:h.part,impulse:h.impulse,speed:h.speed,direction:h.direction,damage,floor:true,landing:h.landing,key:h.key});
  }
  return results;
 }
 consume(key:string){this.cooling.set(key,this.tick+12);}
}
