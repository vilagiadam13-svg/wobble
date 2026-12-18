import {v,rotate,add,MAX_DUMMIES,MAX_PROPS,MAX_WEAPON_SLOTS,type V,type RagdollLab,type PropKind} from './ragdoll.ts';
import RAPIER from '@dimforge/rapier3d-compat';
export type CatalogKind='plain'|'thunder'|'fist'|'footman'|'ram'|'bowman'|'powder'|'crate'|'barrel'|'block'|'loose-bat'|'loose-fist';
export type CatalogEntry={kind:CatalogKind;label:string;category:'Wobblers'|'Weapons'|'Props';radius:number;height:number;offset:number;size:V;button:string};
export const CATALOG:CatalogEntry[]=[
 {kind:'plain',label:'Wobbler',category:'Wobblers',radius:.76,height:0,offset:0,size:v(1.15,2.5,.65),button:'add-dummy'},
 {kind:'thunder',label:'Thunder Wobbler',category:'Wobblers',radius:1.10,height:0,offset:0,size:v(1.15,2.5,.65),button:'add-thunder'},
 {kind:'fist',label:'Spring Wobbler',category:'Wobblers',radius:.88,height:0,offset:0,size:v(1.15,2.5,.65),button:'add-fist'},
 {kind:'footman',label:'Footman',category:'Wobblers',radius:1.28,height:0,offset:0,size:v(1.8,2.7,1.3),button:'add-footman'},
 {kind:'ram',label:'The Ram',category:'Wobblers',radius:1.28,height:0,offset:0,size:v(1.8,2.7,1.3),button:'add-ram'},
 {kind:'bowman',label:'Bowman',category:'Wobblers',radius:1.04,height:0,offset:0,size:v(1.4,2.7,.95),button:'add-bowman'},
 {kind:'powder',label:'Powder Juggler',category:'Wobblers',radius:1.04,height:0,offset:0,size:v(1.38,2.7,.95),button:'add-powder'},
 {kind:'loose-bat',label:'Thunder Bat',category:'Weapons',radius:.76,height:.12,offset:-.50,size:v(.18,.18,1.37),button:'spawn-bat'},
 {kind:'loose-fist',label:'Spring Fist',category:'Weapons',radius:.42,height:.19,offset:-.16,size:v(.34,.38,.72),button:'spawn-fist'},
 {kind:'crate',label:'Crate',category:'Props',radius:.58,height:.405,offset:0,size:v(.78,.78,.78),button:'spawn-crate'},
 {kind:'barrel',label:'Barrel',category:'Props',radius:.39,height:.465,offset:0,size:v(.72,.90,.72),button:'spawn-barrel'},
 {kind:'block',label:'Heavy stone',category:'Props',radius:.79,height:.405,offset:0,size:v(1.25,.78,.85),button:'spawn-block'},
];
export const entry=(kind:CatalogKind)=>CATALOG.find(e=>e.kind===kind)!;
export const isFighter=(k:CatalogKind):k is 'plain'|'thunder'|'fist'|'footman'|'ram'|'bowman'|'powder'=>k==='plain'||k==='thunder'||k==='fist'||k==='footman'||k==='ram'||k==='bowman'||k==='powder';
export const isProp=(k:CatalogKind):k is PropKind=>k==='crate'||k==='barrel'||k==='block';
export function yawRotation(yaw:number){return {x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)};}
export function placementPosition(kind:CatalogKind,point:V,yaw:number){const e=entry(kind);return add(v(point.x,(point.y??0)+e.height,point.z),rotate(v(0,0,e.offset),yawRotation(yaw)));}
export function capacity(lab:RagdollLab,kind:CatalogKind){
 if(isFighter(kind))return lab.dummyCount<MAX_DUMMIES;
 if(isProp(kind))return lab.props.length<MAX_PROPS;
 return [...lab.weapons.keys(),...lab.fists.keys()].filter(i=>i>=MAX_DUMMIES).length<MAX_WEAPON_SLOTS-MAX_DUMMIES;
}
type Placement={point:V|null;reason:string|null};
const solid=(c:RAPIER.Collider)=>c.isEnabled()&&!c.isSensor();
// Pick the actual first solid surface along the cursor ray, including non-walkable
// roofs and loose bodies. Direct collider queries also see newly spawned bodies
// before the next fixed step; never reuse the AI walkable-only ray for spawning.
export function cursorSurface(lab:RagdollLab,origin:V,direction:V,maxDistance:number):V|null{
 if(![origin.x,origin.y,origin.z,direction.x,direction.y,direction.z,maxDistance].every(Number.isFinite)||maxDistance<=0)return null;
 const n=Math.hypot(direction.x,direction.y,direction.z);if(n<1e-8)return null;
 const d=v(direction.x/n,direction.y/n,direction.z/n),ray=new RAPIER.Ray(origin,d);
 let nearest=maxDistance,found=false;
 lab.world.forEachCollider(c=>{if(!solid(c))return;const t=c.castRay(ray,nearest,true);if(t>=0&&t<=nearest){nearest=t;found=true;}});
 return found?v(origin.x+d.x*nearest,origin.y+d.y*nearest,origin.z+d.z*nearest):null;
}
// The cursor is authoritative. A small vertical sole/footprint correction on
// natural terrain is allowed, but never search sideways or choose a nearby roof.
export function evaluatePlacement(lab:RagdollLab,kind:CatalogKind,point:V|null,yaw=0):Placement{
 if(!capacity(lab,kind))return {point:null,reason:'Entity limit reached'};
 if(!point||![point.x,point.y,point.z,yaw].every(Number.isFinite))return {point:null,reason:'Move cursor over arena'};
 const e=entry(kind),q=yawRotation(yaw),ground=lab.groundHeight(point.x,point.z);
 let y=point.y;
 if(!isFighter(kind)&&lab.arena==='timber'&&Math.abs(point.y-ground)<.08){
  // Only the actual object's local footprint, not unrelated structure bounds.
  const a=rotate(v(e.size.x/2,0,0),q),b=rotate(v(0,0,e.size.z/2),q);
  for(const i of [-1,0,1])for(const j of [-1,0,1])y=Math.max(y,lab.groundHeight(point.x+i*a.x+j*b.x,point.z+i*a.z+j*b.z));
 }else if(point.y>ground+.08)y+=.025;
 const base=v(point.x,y,point.z);
 // Reject genuinely occupied volume in place rather than teleporting the new
 // entity. A deliberately aimed-at top surface is valid when the volume above
 // it is clear. Slightly inset envelope avoids treating supporting contact as
 // penetration. Natural terrain is handled by the footprint/sole logic.
 const fighter=isFighter(kind),half=v(Math.max(.02,e.size.x/2-.025),Math.max(.02,e.size.y/2-.035),Math.max(.02,e.size.z/2-.025));
 const centre=v(base.x,base.y+(fighter?e.size.y/2+.035:e.height),base.z),shape=new RAPIER.Cuboid(half.x,half.y,half.z);
 let blocked=false;
 lab.world.forEachCollider(c=>{if(blocked||!solid(c)||c.handle===lab.ground?.handle||c.handle===lab.terrain?.handle)return;if(c.intersectsShape(shape,centre,q))blocked=true;});
 return blocked?{point:null,reason:'Blocked at cursor'}:{point:base,reason:null};
}
export function placementStatus(lab:RagdollLab,kind:CatalogKind,point:V|null,yaw=0):string|null{return evaluatePlacement(lab,kind,point,yaw).reason;}
export function resolvePlacement(lab:RagdollLab,kind:CatalogKind,point:V,yaw=0):V|null{return evaluatePlacement(lab,kind,point,yaw).point;}
