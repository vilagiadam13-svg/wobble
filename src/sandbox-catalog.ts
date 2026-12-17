import {v,rotate,add,MAX_DUMMIES,MAX_PROPS,MAX_WEAPON_SLOTS,type V,type RagdollLab,type PropKind} from './ragdoll.ts';
import {TIMBER} from './arena-layout.ts';
export type CatalogKind='plain'|'thunder'|'fist'|'footman'|'crate'|'barrel'|'block'|'loose-bat'|'loose-fist';
export type CatalogEntry={kind:CatalogKind;label:string;category:'Wobblers'|'Weapons'|'Props';radius:number;height:number;offset:number;size:V;button:string};
export const CATALOG:CatalogEntry[]=[
 {kind:'plain',label:'Wobbler',category:'Wobblers',radius:.76,height:0,offset:0,size:v(1.15,2.5,.65),button:'add-dummy'},
 {kind:'thunder',label:'Thunder Wobbler',category:'Wobblers',radius:1.10,height:0,offset:0,size:v(1.15,2.5,.65),button:'add-thunder'},
 {kind:'fist',label:'Spring Wobbler',category:'Wobblers',radius:.88,height:0,offset:0,size:v(1.15,2.5,.65),button:'add-fist'},
 {kind:'footman',label:'Footman',category:'Wobblers',radius:1.28,height:0,offset:0,size:v(1.8,2.7,1.3),button:'add-footman'},
 {kind:'loose-bat',label:'Thunder Bat',category:'Weapons',radius:.76,height:.12,offset:-.50,size:v(.18,.18,1.37),button:'spawn-bat'},
 {kind:'loose-fist',label:'Spring Fist',category:'Weapons',radius:.42,height:.19,offset:-.16,size:v(.34,.38,.72),button:'spawn-fist'},
 {kind:'crate',label:'Crate',category:'Props',radius:.58,height:.405,offset:0,size:v(.78,.78,.78),button:'spawn-crate'},
 {kind:'barrel',label:'Barrel',category:'Props',radius:.39,height:.465,offset:0,size:v(.72,.90,.72),button:'spawn-barrel'},
 {kind:'block',label:'Heavy stone',category:'Props',radius:.79,height:.405,offset:0,size:v(1.25,.78,.85),button:'spawn-block'},
];
export const entry=(kind:CatalogKind)=>CATALOG.find(e=>e.kind===kind)!;
export const isFighter=(k:CatalogKind):k is 'plain'|'thunder'|'fist'|'footman'=>k==='plain'||k==='thunder'||k==='fist'||k==='footman';
export const isProp=(k:CatalogKind):k is PropKind=>k==='crate'||k==='barrel'||k==='block';
export function yawRotation(yaw:number){return {x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)};}
export function placementPosition(kind:CatalogKind,point:V,yaw:number){const e=entry(kind);return add(v(point.x,(point.y??0)+e.height,point.z),rotate(v(0,0,e.offset),yawRotation(yaw)));}
export function capacity(lab:RagdollLab,kind:CatalogKind){
 if(isFighter(kind))return lab.dummyCount<MAX_DUMMIES;
 if(isProp(kind))return lab.props.length<MAX_PROPS;
 return [...lab.weapons.keys(),...lab.fists.keys()].filter(i=>i>=MAX_DUMMIES).length<MAX_WEAPON_SLOTS-MAX_DUMMIES;
}
export function placementStatus(lab:RagdollLab,kind:CatalogKind,point:V|null):string|null{
 if(!capacity(lab,kind))return 'Entity limit reached';
 if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.z))return 'Move cursor over arena';
 return null;
}
type Footprint={x:number;z:number;rx:number;rz:number;top:number};
function occupied(lab:RagdollLab,structures=false):Footprint[]{
 const items:Footprint[]=[];
 const box=(p:V,s:V,q:{x:number;y:number;z:number;w:number})=>{
  const a=rotate(v(s.x/2,0,0),q),b=rotate(v(0,s.y/2,0),q),c=rotate(v(0,0,s.z/2),q);
  items.push({x:p.x,z:p.z,rx:Math.abs(a.x)+Math.abs(b.x)+Math.abs(c.x),rz:Math.abs(a.z)+Math.abs(b.z)+Math.abs(c.z),top:p.y+Math.abs(a.y)+Math.abs(b.y)+Math.abs(c.y)});
 };
 if(structures){if(lab.arena==='timber')for(const b of TIMBER.blocks)box(b.p,b.size,b.q);return items;}
 for(const p of [...lab.parts,...lab.props])if(!lab.sinkingUnits.has(p.unit)){const s=p.def.size,armored=lab.footmanWeapons.has(p.unit)&&/head|torso|pelvis|upper arm|forearm/.test(p.def.name);box(p.body.translation(),armored?v(s.x+.17,s.y+.14,s.z+.17):s,p.body.rotation());}
 for(const w of lab.weapons.values()){const p=add(w.body.translation(),rotate(v(0,.50,0),w.body.rotation()));box(p,v(.20,1.37,.20),w.body.rotation());}
 for(const w of lab.fists.values()){box(w.body.translation(),v(.36,.40,.65),w.body.rotation());box(w.glove.translation(),v(.4,.4,.4),w.glove.rotation());}
 for(const w of lab.footmanWeapons.values()){for(const [item,offset,size] of [[w.sword,v(0,.40,0),v(.32,1.14,.12)],[w.shield,v(0,0,.15),v(.78,.92,.16)]] as const)box(add(item.body.translation(),rotate(offset,item.body.rotation())),size,item.body.rotation());}
 return items;
}
// Resolve occupancy automatically without spawning interpenetrating rigid bodies.
// Props stack vertically; fighters use the closest viable ground position.
export function resolvePlacement(lab:RagdollLab,kind:CatalogKind,point:V,yaw=0):V|null{
 if(placementStatus(lab,kind,point))return null;
 const items=occupied(lab),structures=occupied(lab,true),e=entry(kind);
 if(!isFighter(kind)){
  const pos=placementPosition(kind,point,yaw),a=rotate(v(e.size.x/2,0,0),yawRotation(yaw)),b=rotate(v(0,0,e.size.z/2),yawRotation(yaw));
  const rx=Math.abs(a.x)+Math.abs(b.x),rz=Math.abs(a.z)+Math.abs(b.z);
  let base=lab.groundHeight(point.x,point.z);if(lab.arena==='timber')for(const dx of [-rx,0,rx])for(const dz of [-rz,0,rz])base=Math.max(base,lab.groundHeight(point.x+dx,point.z+dz));for(const o of [...items,...structures])if(Math.abs(o.x-pos.x)<o.rx+rx&&Math.abs(o.z-pos.z)<o.rz+rz)base=Math.max(base,o.top+.025);
  return v(point.x,base,point.z);
 }
 const clearance=kind==='footman'?.90:.48;
 const overlaps=(o:Footprint,p:V)=>Math.abs(o.x-p.x)<o.rx+clearance&&Math.abs(o.z-p.z)<o.rz+clearance;
 const roof=structures.filter(o=>overlaps(o,point)).reduce((h,o)=>Math.max(h,o.top+.05),-Infinity);
 if(Number.isFinite(roof)){const base=items.filter(o=>overlaps(o,point)).reduce((h,o)=>Math.max(h,o.top+.05),roof);return v(point.x,base,point.z);}
 const clear=(p:V)=>[...items,...structures].every(o=>o.top<.12||!overlaps(o,p));
 if(clear(point))return v(point.x,lab.groundHeight(point.x,point.z),point.z);
 // Local deterministic rings keep repeated clicks in a tight crowd without
 // injecting overlapping-collider impulses or teleporting existing bodies.
 for(let ring=1;ring<=20;ring++){
  const radius=ring*.45,n=Math.max(12,Math.ceil(radius*2*Math.PI/.40));
  for(let k=0;k<n;k++){const a=yaw+k*2*Math.PI/n+ring*.31,p=v(point.x+Math.sin(a)*radius,0,point.z+Math.cos(a)*radius);
   if(clear(p))return v(p.x,lab.groundHeight(p.x,p.z),p.z);
  }
 }
 // Extremely crowded yard: let gravity settle a new fighter from above.
 let base=lab.groundHeight(point.x,point.z);for(const o of items)if(Math.abs(o.x-point.x)<o.rx+Math.max(.5,clearance)&&Math.abs(o.z-point.z)<o.rz+Math.max(.5,clearance))base=Math.max(base,o.top+.05);
 return v(point.x,base,point.z);
}
