import {WATER_Y} from './timber-terrain.ts';
import {footmanArmor} from './footman-armor.ts';
import {sub,mul,type Part,type RagdollLab,type V} from './ragdoll.ts';

export type FleshHitKind='blade'|'arrow'|'blunt'|'slam';
export type FleshHit={part:Part;point:V;outward:V;damage:number;kind:FleshHitKind;surfaceNormal?:V};
const unit=(n:V)=>{const a=Math.hypot(n.x,n.y,n.z);return a>1e-5?mul(n,1/a):null;};
const finite=(p:V)=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z);

// A render-only receipt for a genuinely scored contact. Minor hits,
// armor, blocks, and already-retired/recycled parts never earn it.
export function fleshHit(lab:RagdollLab,part:Part,point:V,inbound:V,damage:number,kind:FleshHitKind,blocked=false):FleshHit|undefined{
 if(blocked||!Number.isFinite(damage)||damage<(kind==='slam'?14:kind==='blunt'?13:kind==='arrow'?7:4)||!finite(point)||!finite(inbound))return;
 if((kind==='blunt'||kind==='slam')&&part.def.name!=='head'&&part.def.name!=='torso')return;
 if(kind==='slam'&&lab.arena==='timber'&&point.y<=WATER_Y+.025)return;
 if(lab.units[part.unit]?.get(part.def.name)!==part||lab.sinkingUnits.has(part.unit))return;
 const armor=footmanArmor(lab);
 if(armor.attached(part.unit).some(piece=>piece.part===part)||armor.contacts.some(hit=>hit.part===part))return;
 const reverse=unit(mul(inbound,-1)),offset=sub(point,part.body.translation()),dist=Math.hypot(offset.x,offset.y,offset.z);
 // Where the physical callback only had a centroid, keep the same hit
 // direction rather than paint a mark on the wrong side of the rig.
 const outward=dist>=.03?unit(offset)??reverse:reverse;
 if(!outward)return;
 return {part,point,outward,damage,kind,...(kind==='slam'&&reverse?{surfaceNormal:reverse}:{})};
}
