import type {FleshHit} from './flesh-impact.ts';
import {v,type Part,type RagdollLab,type V} from './ragdoll.ts';
import type {BloodLevel} from './sandbox-config.ts';

export const SHORT_TRAIL_LIMIT=12;
type Trail={contact:Part;pelvis:Part;start:number;anchor:V;previous:V;lastDrop:number;placed:number;limit:number;sign:1|-1};
type HitFrame=readonly {flesh?:FleshHit}[];
type Drop=(point:V,tick:number,restrained:boolean)=>boolean;

function owns(lab:RagdollLab,part:Part){
 const i=part.unit;
 return lab.units[i]?.get(part.def.name)===part&&!lab.sinkingUnits.has(i)&&!lab.limpUnits.has(i);
}

// Presentation only: a qualifying hit leases a short trail, never health
// drain. Distance is a net displacement, not accumulated idle wobble.
export class BloodShortTrails{
 private readonly active=new Map<Part,Trail>();
 private recent=new WeakMap<Part,number>();
 private lastTick=-1;
 get tracking(){return this.active.size;}
 clear(){this.active.clear();this.recent=new WeakMap();this.lastTick=-1;}
 step(lab:RagdollLab,tick:number,hits:HitFrame,level:BloodLevel,reducedMotion:boolean,drop:Drop){
  if(level==='off'){if(this.active.size)this.clear();return;}
  if(tick===this.lastTick)return;
  this.lastTick=tick;
  const restrained=level==='low'||reducedMotion,max=restrained?6:SHORT_TRAIL_LIMIT;
  const life=restrained?114:146,spacing=restrained?.74:.55;
  for(const key of this.active.keys()){
   if(this.active.size<=max)break;
   this.active.delete(key);
  }
  let frameBudget=restrained?1:2;
  for(const [pelvis,trail] of this.active){
   const now=pelvis.current.p,a=trail.anchor,b=trail.previous;
   const teleported=Math.hypot(now.x-b.x,now.z-b.z)>.57||Math.abs(now.y-b.y)>.62;
   const limit=Math.min(trail.limit,restrained?2:4);
   if(trail.placed>=limit||!owns(lab,pelvis)||!owns(lab,trail.contact)||tick-trail.start>=life||teleported){
    this.active.delete(pelvis);continue;
   }
   trail.previous=now;
   if(frameBudget<=0||tick-trail.lastDrop<16)continue;
   const dx=now.x-a.x,dz=now.z-a.z,dist=Math.hypot(dx,dz);
   if(dist<spacing)continue;
   // Place on the sampled path, slightly offset to one side. Advance
   // the anchor even when a surface rejects it, so no queue pools at
   // the water edge or dumps catch-up marks after rapid movement.
   const fraction=spacing/dist;
   const p=v(a.x+dx*fraction-dz/dist*.055*trail.sign,
    a.y+(now.y-a.y)*fraction+.055,
    a.z+dz*fraction+dx/dist*.055*trail.sign);
   trail.anchor=now;trail.lastDrop=tick;trail.sign=trail.sign===1?-1:1;
   frameBudget--;
   if(drop(p,tick,restrained)&&++trail.placed>=limit)this.active.delete(pelvis);
  }
  for(const {flesh} of hits){
   if(this.active.size>=max)break;
   if(!flesh||(flesh.kind==='blunt'||flesh.kind==='slam')||flesh.damage<(restrained?17:13)||!owns(lab,flesh.part))continue;
   const pelvis=lab.units[flesh.part.unit]?.get('pelvis');
   if(!pelvis||this.active.has(pelvis)||!owns(lab,pelvis))continue;
   const prior=this.recent.get(pelvis);
   if(prior!==undefined&&tick>=prior&&tick-prior<165)continue;
   this.recent.set(pelvis,tick);
   this.active.set(pelvis,{contact:flesh.part,pelvis,start:tick,anchor:pelvis.current.p,previous:pelvis.current.p,lastDrop:tick,placed:0,limit:restrained?2:4,sign:1});
  }
 }
}
