import type {V} from './ragdoll.ts';

type RingHit={point:V;power:number;electric?:boolean;springFx?:boolean;sound?:string;victim?:number;directPunch?:boolean};
const separateSq=.22**2;
const ring=(h:RingHit)=>!h.electric&&h.sound!=='powder';
const apart=(a:RingHit,b:RingHit)=>
 // Two different victims of scored contacts can be very close in a
 // clinch. Don't hide an actual strike just for sharing screen space.
 ((a.directPunch||b.directPunch)&&a.victim!==undefined&&b.victim!==undefined&&a.victim!==b.victim)||
 ((a.point.x-b.point.x)**2+(a.point.y-b.point.y)**2+(a.point.z-b.point.z)**2)>=separateSq;
function strongest<T extends RingHit>(frame:readonly T[],last:T,a?:T){
 let best:T|undefined,rank=-Infinity;
 for(const hit of frame){
  if(hit===last||hit===a||!ring(hit)||!apart(hit,last)||a&&!apart(hit,a))continue;
  const r=hit.power+(hit.springFx?8:0);
  if(r>rank){rank=r;best=hit;}
 }
 return best;
}
// Keep the previous latest eligible ring, and recapture up to two
// distinct contacts lost to the last-hit overwrite. Dedicated electrical
// arcs and powder cues still own their visual events. No new mesh pool.
export function forEachImpactRing<T extends RingHit>(frame:readonly T[],last:T,emit:(hit:T)=>void){
 if(frame.length>1){
  const first=strongest(frame,last),second=first?strongest(frame,last,first):undefined;
  if(second)emit(second);
  if(first)emit(first);
 }
 if(ring(last))emit(last);
}
