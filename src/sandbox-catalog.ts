import {v,rotate,add,MAX_DUMMIES,MAX_PROPS,MAX_WEAPON_SLOTS,type V,type RagdollLab,type PropKind} from './ragdoll.ts';
import {arenaPlacementBlocked} from './arena-layout.ts';
export type CatalogKind='plain'|'thunder'|'fist'|'crate'|'barrel'|'block'|'loose-bat'|'loose-fist';
export type CatalogEntry={kind:CatalogKind;label:string;category:'Wobblers'|'Weapons'|'Props';radius:number;height:number;offset:number;size:V;button:string};
export const CATALOG:CatalogEntry[]=[
 {kind:'plain',label:'Wobbler',category:'Wobblers',radius:.76,height:0,offset:0,size:v(1.15,2.5,.65),button:'add-dummy'},
 {kind:'thunder',label:'Thunder Wobbler',category:'Wobblers',radius:1.10,height:0,offset:0,size:v(1.15,2.5,.65),button:'add-thunder'},
 {kind:'fist',label:'Spring Wobbler',category:'Wobblers',radius:.88,height:0,offset:0,size:v(1.15,2.5,.65),button:'add-fist'},
 {kind:'loose-bat',label:'Thunder Bat',category:'Weapons',radius:.76,height:.12,offset:-.50,size:v(.18,.18,1.37),button:'spawn-bat'},
 {kind:'loose-fist',label:'Spring Fist',category:'Weapons',radius:.42,height:.19,offset:-.16,size:v(.34,.38,.72),button:'spawn-fist'},
 {kind:'crate',label:'Crate',category:'Props',radius:.58,height:.405,offset:0,size:v(.78,.78,.78),button:'spawn-crate'},
 {kind:'barrel',label:'Barrel',category:'Props',radius:.39,height:.465,offset:0,size:v(.72,.90,.72),button:'spawn-barrel'},
 {kind:'block',label:'Heavy stone',category:'Props',radius:.79,height:.405,offset:0,size:v(1.25,.78,.85),button:'spawn-block'},
];
export const entry=(kind:CatalogKind)=>CATALOG.find(e=>e.kind===kind)!;
export const isFighter=(k:CatalogKind):k is 'plain'|'thunder'|'fist'=>k==='plain'||k==='thunder'||k==='fist';
export const isProp=(k:CatalogKind):k is PropKind=>k==='crate'||k==='barrel'||k==='block';
export function yawRotation(yaw:number){return {x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)};}
export function placementPosition(kind:CatalogKind,point:V,yaw:number){const e=entry(kind);return add(v(point.x,e.height,point.z),rotate(v(0,0,e.offset),yawRotation(yaw)));}
export function capacity(lab:RagdollLab,kind:CatalogKind){
 if(isFighter(kind))return lab.dummyCount<MAX_DUMMIES;
 if(isProp(kind))return lab.props.length<MAX_PROPS;
 return [...lab.weapons.keys(),...lab.fists.keys()].filter(i=>i>=MAX_DUMMIES).length<MAX_WEAPON_SLOTS-MAX_DUMMIES;
}
export function placementStatus(lab:RagdollLab,kind:CatalogKind,point:V|null):string|null{
 if(!capacity(lab,kind))return 'Entity limit reached';
 if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.z))return 'Move cursor over arena';
 const r=entry(kind).radius;
 const bound=lab.arena==='timber'?10.25:11.8;if(Math.abs(point.x)+r>bound||Math.abs(point.z)+r>bound)return 'Outside arena';
 if(arenaPlacementBlocked(lab.arena,point,r))return 'Static structure · choose the yard';
 const near=(p:V,rad:number)=>Math.hypot(p.x-point.x,p.z-point.z)<r+rad+.04;
 for(const p of [...lab.parts,...lab.props]){
  const pos=p.body.translation(),s=p.def.size,axis=rotate(v(0,1,0),p.body.rotation());
  const rad=p.def.form==='ball'?s.x/2:p.def.form==='capsule'?s.x/2+Math.hypot(axis.x,axis.z)*(s.y-s.x)/2:p.def.form==='cylinder'?Math.max(s.x/2,s.y/2*Math.hypot(axis.x,axis.z)):Math.hypot(s.x,s.z)/2+s.y/2*Math.hypot(axis.x,axis.z);
  if(near(pos,rad))return 'Space occupied';
 }
 for(const w of lab.weapons.values())if(near(add(w.body.translation(),{x:w.axis.x*.5,y:0,z:w.axis.z*.5}),.70))return 'Space occupied';
 for(const w of lab.fists.values())if(near(w.body.translation(),.24)||near(w.glove.translation(),.22))return 'Space occupied';
 return null;
}
