import {TIMBER,type ArenaId} from './arena-layout.ts';
import {pathDistance} from './reference-paths.ts';
import {creekCenter,creekWidthScale,WATER_Y} from './timber-terrain.ts';
import type {BoxingMatch} from './boxing.ts';
import type {Part,RagdollLab,V} from './ragdoll.ts';
import type {StepSurface,WobbleAudio} from './wobble-audio.ts';

// Keeps footsteps on the actual material under the shoe. A bridge does
// not splash just because there is creek water lower on the same X/Z.
export function terrainStep(arena:ArenaId,point:V,supportY:number,material?:'wood'|'stone'|'body'):StepSurface{
 if(material)return material;
 if(arena==='grid')return 'stone';
 const {x,z}=point;
 if(supportY<WATER_Y-.025&&Math.abs(z-creekCenter(x))<=2.1*creekWidthScale(x))return 'water';
 const path=pathDistance(x,z);
 return path<1.17?'dirt':path<1.77?'gravel':'grass';
}
const foliage=TIMBER.decor.filter(d=>d.shape==='scrub'||d.shape==='rock'&&d.color===0x718747);
export class WorldAudio{
 private world:RagdollLab['world']|null=null;
 private solids=new Map<number,'wood'|'stone'>();
 private metalContact=new WeakMap<object,number>();
 reset(lab:RagdollLab){
  this.world=lab.world;this.solids.clear();this.metalContact=new WeakMap();
  for(let i=0;i<lab.staticColliders.length;i++){
   const block=TIMBER.blocks[i];
   // All fixed scenery without wood metadata is solid masonry/rock.
   this.solids.set(lab.staticColliders[i].handle,block?.bridge||block?.footMaterial==='wood'?'wood':'stone');
  }
 }
 foot(lab:RagdollLab,part:Part){
  const point=part.body.translation();let best=0;
  let kind:'wood'|'stone'|'body'|undefined;
  lab.world.contactPairsWith(part.collider,other=>{
   const scenery=this.solids.get(other.handle),body=other.parent();
   const prop=body?.isDynamic()?lab.propOfBody(body.handle):undefined;
   const unit=body?.isDynamic()&&!prop&&lab.limpUnits.size?lab.rigPartOfBody(body.handle)?.unit:undefined;
   const loose=unit!==undefined&&lab.limpUnits.has(unit);
   const material=scenery??(prop?(/Crate|Barrel|fragment|Log/.test(prop.def.name)?'wood':'stone'):loose?'body':undefined);
   if(other.handle!==lab.ground?.handle&&other.handle!==lab.terrain?.handle&&!material)return;
   lab.world.contactPair(part.collider,other,(man,flip)=>{
    const normal=man.normal(),up=flip?normal.y:-normal.y;
    if(up<.25)return;
    for(let i=0;i<man.numContacts();i++){
     const hit=man.contactImpulse(i);
     if(hit>best){best=hit;kind=material;}
    }
   });
  });
  const surface=terrainStep(lab.arena,point,kind||lab.arena==='grid'?0:lab.groundHeight(point.x,point.z),kind);
  const brush=lab.arena==='timber'&&surface==='grass'&&foliage.some(d=>Math.abs(d.p.y-point.y)<.6&&Math.hypot(d.p.x-point.x,d.p.z-point.z)<.55+Math.max(d.size.x,d.size.z)*.35);
  return {point,kind:surface,brush};
 }
 // Use only post-solver impacts. Does not set combat flags, create hits
 // or award any damage. Cooldown is per detached armor object or sword.
 impacts(lab:RagdollLab,match:BoxingMatch,audio:WobbleAudio){
  if(this.world!==lab.world)this.reset(lab);
  const tick=lab.simulationTick;
  for(const [i,w] of lab.footmanWeapons){
   const f=match.fighters[i],j=f?.targetId;
   if(!f?.striking||f.knightMove==='shove'||!w.sword.joint||j==null||!lab.enemies(i,j)||tick-(this.metalContact.get(w.sword)??-100)<12)continue;
   const other=lab.footmanWeapons.get(j);if(!other)continue;
   let peak=0,kind:'steel'|'shield'='steel';
   for(const item of [other.shield,other.sword])if(item.joint&&(item.kind!=='shield'||!match.parryOwnsClang(w.sword,item,f.serial)))lab.world.contactPair(w.sword.collider,item.collider,m=>{
    for(let k=0;k<m.numContacts();k++)if(m.contactImpulse(k)>peak){peak=m.contactImpulse(k);kind=item.kind==='shield'?'shield':'steel';}
   });
   if(peak>1.3){this.metalContact.set(w.sword,tick);audio.impact(w.sword.tip,Math.min(33,8+peak*1.6),kind);}
  }
 }
}
