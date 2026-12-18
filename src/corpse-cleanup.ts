import RAPIER from '@dimforge/rapier3d-compat';
import {FIXED_DT} from './clock.ts';
import {snapshot,type RagdollLab,type Part,type V} from './ragdoll.ts';

// Tunable policy, independent of weapons and future armour/inventory.
export const CORPSE_CLEANUP={trigger:8,retain:6,minAge:2.5,maxAge:8,maxConcurrent:2,minDelay:.35,maxDelay:1.10,minDuration:1.8,maxDuration:2.8} as const;
const VOID_RETIRE_Y=-8;
type Candidate={unit:number;age:number};
type Sinking={unit:number;elapsed:number;duration:number;depth:number;parts:{part:Part;start:V}[]};
export class CorpseCleanup{
 private state:number;
 private draining=false;
 private cooldown=0;
 private active=new Map<number,Sinking>();
 constructor(seed:number){this.state=(seed^0x9e3779b9)>>>0;}
 private random(){this.state=(Math.imul(this.state,1664525)+1013904223)>>>0;return this.state/4294967296;}
 get sinking(){return this.active.size;}
 step(lab:RagdollLab,dead:Candidate[],held:number|null,enabled:boolean,preserveLoot:(unit:number)=>boolean){
  const removed:number[]=[];
  // Finish animations already started, even if the option is disabled.
  for(const [unit,a] of this.active){
   if(!lab.units[unit]?.size){this.active.delete(unit);lab.sinkingUnits.delete(unit);continue;}
   a.elapsed=Math.min(a.duration,a.elapsed+FIXED_DT);
   const t=a.elapsed/a.duration,ease=t*t*(3-2*t);
   for(const {part,start} of a.parts){
    part.body.setTranslation({x:start.x,y:start.y-a.depth*ease,z:start.z},false);
    part.current=snapshot(part.body);
   }
   if(t>=1){if(lab.removeDummy(unit))removed.push(unit);this.active.delete(unit);}
  }
  // The battlefield has finite ground. A KO that has completely fallen
  // into the void cannot settle or return, even in a two-fighter match.
  // Stop simulating it below the playable world; this is not the optional
  // visible sinking effect, and never selects a living or held rig.
  for(const {unit} of dead){
   const rig=lab.units[unit];
   if(unit===held||!rig?.size||!lab.limpUnits.has(unit)||this.active.has(unit)||rig.get('pelvis')!.body.translation().y>=VOID_RETIRE_Y)continue;
   if([...rig.values()].every(p=>p.body.translation().y<VOID_RETIRE_Y)&&preserveLoot(unit)&&lab.removeDummy(unit))removed.push(unit);
  }
  if(!enabled){this.draining=false;this.cooldown=0;return removed;}
  const remaining=dead.filter(d=>lab.units[d.unit]?.size&&!this.active.has(d.unit));
  if(remaining.length>=CORPSE_CLEANUP.trigger)this.draining=true;
  if(remaining.length<=CORPSE_CLEANUP.retain){this.draining=false;this.cooldown=0;}
  if(!this.draining||this.active.size>=CORPSE_CLEANUP.maxConcurrent)return removed;
  this.cooldown=Math.max(0,this.cooldown-FIXED_DT);
  if(this.cooldown>0)return removed;
  // Random selection is independent of death order. Prefer settled bodies,
  // but an old corpse cannot block cleanup forever just because it twitches.
  const eligible=remaining.filter(d=>d.unit!==held&&d.age>=CORPSE_CLEANUP.minAge&&
   (d.age>=CORPSE_CLEANUP.maxAge||[...lab.units[d.unit].values()].every(p=>Math.hypot(...Object.values(p.body.linvel()))<.8)));
  if(!eligible.length)return removed;
  // Random permutation, skipping corpses whose loot cannot safely be detached.
  while(eligible.length){
   const i=Math.floor(this.random()*eligible.length),{unit}=eligible.splice(i,1)[0];
   if(!preserveLoot(unit))continue;
   lab.makeLimp(unit);lab.sinkingUnits.add(unit);
   const parts=[...lab.units[unit].values()].map(part=>({part,start:snapshot(part.body).p}));
   let depth=.65;
   for(const {part,start} of parts){
    const s=part.def.size,r=Math.hypot(s.x,s.y,s.z)/2;
    depth=Math.max(depth,start.y+r-lab.groundHeight(start.x,start.z)+.30);
    // Retired corpses are presentation-only. Disable all contacts before
    // changing their pose; never move living bodies or dropped equipment.
    part.collider.setEnabled(false);
    part.body.setLinvel({x:0,y:0,z:0},false);
    part.body.setAngvel({x:0,y:0,z:0},false);
    part.body.setBodyType(RAPIER.RigidBodyType.Fixed,false);
    part.previous=part.current=snapshot(part.body);
   }
   const duration=CORPSE_CLEANUP.minDuration+this.random()*(CORPSE_CLEANUP.maxDuration-CORPSE_CLEANUP.minDuration);
   this.active.set(unit,{unit,elapsed:0,duration,depth,parts});
   this.cooldown=CORPSE_CLEANUP.minDelay+this.random()*(CORPSE_CLEANUP.maxDelay-CORPSE_CLEANUP.minDelay);
   break;
  }
  return removed;
 }
}
