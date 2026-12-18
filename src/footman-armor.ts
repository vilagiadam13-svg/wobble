import type {ArenaDestruction} from './arena-destruction.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import {add,sub,mul,v,rotate,inv,snapshot,parts,rigCollisionBit,type V,type Q,type Pose,type Part,type RagdollLab} from './ragdoll.ts';

export const ARMOR_IDS=['bucket-shell','faceplate','breastplate','backplate','left-pauldron','right-pauldron','left-bracer','right-bracer','left-tasset','right-tasset'] as const;
export type ArmorId=typeof ARMOR_IDS[number];
type Point=[number,number,number];
type Proxy=Point[];
type Spec={part:string;mass:number;strength:number;proxies:Proxy[]};
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const len=(a:V)=>Math.hypot(a.x,a.y,a.z);
const finite=(a:V)=>[a.x,a.y,a.z].every(Number.isFinite);
const unit=(a:V)=>len(a)>1e-8?mul(a,1/len(a)):v(0,0,1);
const cap=(a:V,n:number)=>len(a)>n?mul(a,n/len(a)):a;
const plate=(points:Point[],thickness=.018):Proxy=>[...points,...points.map(([x,y,z])=>[x,y,z-Math.sign(z)*thickness] as Point)];
// Collision proxies are intentionally simpler than approved V5 art. Keep
// the eye slit and entire removable front opening physically unfilled.
// No collider spans the whole head, or an adjacent articulation joint.
const profile=[[-.205,.265],[-.112,.294],[0,.307],[.112,.294],[.205,.265],[.285,.148],[.297,-.04],[.244,-.208],[.116,-.285],[0,-.304],[-.116,-.285],[-.244,-.208],[-.297,-.04],[-.285,.148]];
const rings=[[.32,.361,-.045],[.69,.303,-.025],[.91,.222,-.012],[1.015,.145,0],[1.04,.105,0],[1.016,.083,0],[1,-.065,0],[.94,-.207,-.005],[.98,-.250,-.012]];
function shellPoint(k:number,i:number):Point{const [s,y,zoff]=rings[k],[x,z]=profile[i%profile.length];return [x*s,y+(k===5?.012*Math.abs(x)/.297:0),z*s+zoff];}
const crown:Proxy=[...rings.slice(0,6).flatMap((_,k)=>profile.map((_,i)=>shellPoint(k,i))),[0,.398,-.048]];
const cheek=(lo:number,hi:number):Proxy=>{
 const a:Point[]=[];for(let k=5;k<rings.length;k++)for(let i=lo;i<=hi;i++)a.push(shellPoint(k,i));
 return [...a,...a.map(([x,y,z])=>[x*.936,y,(z+.025)*.936-.025] as Point)];
};
// The Ram is open-faced: no visor and three shorter fitted shell
// volumes, not a helmet-sized hidden collider across the eyes.
const ramCap:Proxy=Array.from({length:3},(_,k)=>{
 const [x,y,z]=[[.277,.102,.268],[.257,.205,.251],[.174,.282,.168]][k];
 return Array.from({length:12},(_,i)=>[Math.cos(i*Math.PI/6)*x,y,Math.sin(i*Math.PI/6)*z-.021] as Point);
}).flat();
ramCap.push([0,.323,-.028]);
const ramEar=(side:number):Proxy=>Array.from({length:8},(_,i)=>[side*.281,.137*Math.cos(i*Math.PI/4)-.012,.119*Math.sin(i*Math.PI/4)-.074] as Point).flatMap(([x,y,z])=>[[x-side*.067,y,z],[x+side*.038,y*.82,z]] as Point[]);
function visor():Proxy{
 const rows=[[.013,1.04,.327,.065],[-.024,1.025,.364,.095],[-.091,1,.359,.094],[-.128,.985,.345,.083],[-.153,.966,.333,.075],[-.204,.91,.305,.059],[-.249,.84,.263,.042]];
 const p:Point[]=rows.flatMap(([y,w,z,d],k)=>[-.205,0,.205].map(x=>[x*w,y+(k===0?.013*Math.abs(x)/.205:k===6?.026*Math.abs(x)/.205:0),z-d*Math.abs(x)/.205] as Point));
 return plate(p,.019);
}
function cuirass(front:boolean):Proxy{
 const s=front?1:-1,outline:Point[]=[[-.245,-.263,.132],[.245,-.263,.132],[.318,-.125,.069],[.318,.145,.082],[.235,.269,.153],[.115,.232,.186],[-.115,.232,.186],[-.235,.269,.153],[-.318,.145,.082],[-.318,-.125,.069]];
 const p=outline.map(([x,y,z])=>[x,y,s*z] as Point);
 for(const [x,y,z] of outline){const X=x*.88;p.push([X,y*.88,s*((front?.272:.238)-Math.abs(X)*.27+(z-.13)*.25)]);}
 p.push([0,-.231,s*(front?.267:.229)],[0,.015,s*(front?.285:.247)],[0,.204,s*(front?.269:.231)]);
 return plate(p,.016);
}
function shoulder(s:number):Proxy{
 // A sloped shoulder cap, not a box around the whole upper arm.
 const p:Point[]=[];for(const [y,r] of [[.243,.099],[.105,.206],[-.06,.165]])for(let i=0;i<=6;i++){const a=-Math.PI*.56+i*Math.PI*1.12/6;p.push([s*Math.cos(a)*r,y,Math.sin(a)*r*.90]);}
 return [...p,...p.map(([x,y,z])=>[x*.87,y,z*.87] as Point)];
}
function bracer():Proxy{
 const p:Point[]=[];for(const [y,x,z] of [[-.135,.096,.102],[.128,.119,.122]])for(let i=0;i<8;i++){const a=i*Math.PI/4;p.push([x*Math.cos(a),y,z*Math.sin(a)]);}return p;
}
function tasset(s:number):Proxy{
 const x=s*.155;return plate([[x-.119,.052,.186],[x+.119,.052,.186],[x+.112*.86,-.155,.244],[x,-.168,.261],[x-.112*.86,-.155,.244],[x,-.055,.264]],.013);
}
// Provisional royal Knight durability: ~1.8× original plate thresholds.
// Mass, contact wear, coverage, debris and flesh routing are unchanged.
export const ARMOR_SPECS:Record<ArmorId,Spec>={
 'bucket-shell':{part:'head',mass:1.10,strength:40,proxies:[crown,cheek(4,7),cheek(7,10),cheek(10,14)]},
 faceplate:{part:'head',mass:.55,strength:20,proxies:[visor()]},
 breastplate:{part:'torso',mass:1.35,strength:50,proxies:[cuirass(true)]},
 backplate:{part:'torso',mass:1.10,strength:43,proxies:[cuirass(false)]},
 'left-pauldron':{part:'left upper arm',mass:.35,strength:23,proxies:[shoulder(-1)]},
 'right-pauldron':{part:'right upper arm',mass:.35,strength:23,proxies:[shoulder(1)]},
 'left-bracer':{part:'left forearm',mass:.24,strength:18,proxies:[bracer()]},
 'right-bracer':{part:'right forearm',mass:.24,strength:18,proxies:[bracer()]},
 'left-tasset':{part:'pelvis',mass:.30,strength:20,proxies:[tasset(-1)]},
 'right-tasset':{part:'pelvis',mass:.30,strength:20,proxies:[tasset(1)]},
};
const RAM_CAP_SPEC={...ARMOR_SPECS['bucket-shell'],proxies:[ramCap,ramEar(-1),ramEar(1)]};
const armorSpec=(id:ArmorId,ram=false)=>ram&&id==='bucket-shell'?RAM_CAP_SPEC:ARMOR_SPECS[id];
export type ArmorMarkKind='dent'|'scrape'|'cut';
export type ArmorMark={point:V;normal:V;impulse:number;kind?:ArmorMarkKind;grain?:V};
export type ArmorPiece={id:ArmorId;unit:number;part:Part;scale:V;colliders:RAPIER.Collider[];damage:number;strength:number;marks:ArmorMark[];ram?:boolean;attached:boolean;lastWearTick:number};
export type ArmorDebris={unit:number;members:ArmorPiece[];body:RAPIER.RigidBody;colliders:RAPIER.Collider[];previous:Pose;current:Pose;born:number;graceUntil:number;serial:number};
export type ArmorContact={unit:number;id:ArmorId;part:Part;source:RAPIER.Collider;sourceUnit:number|null;impulse:number;speed:number;point:V;normal:V;slide:V;broken:boolean};
type Motion={com:V;vel:V;omega:V};
type ColliderPose={p:V;q:Q};
const MAX_DEBRIS=40,DEBRIS_TICKS=1800,GRACE_TICKS=10;
const headArmor=(id:ArmorId)=>id==='bucket-shell'||id==='faceplate';
function helmetRelease(id:ArmorId,q:Q,impact:V,unitId:number){
 const local=rotate(impact,inv(q));
 if(id==='faceplate'){
  // The faceplate exits the front opening, rather than back into the shell.
  return mul(rotate(unit(v(-local.x*.23,.18,1)),q),2.02);
 }
 // Treat the crown as a fitted bucket. Pop it up off its opening and
 // sideways so it won't simply fall straight back onto the same head.
 // For a centered strike, pick a stable side independent of random state.
 const side=Math.abs(local.x)>.12?(local.x>0?-1:1):unitId%2===0?1:-1;
 return mul(rotate(unit(v(.66*side,.78,-local.z*.23)),q),2.46);
}
// Resolve the nominal dimensions lazily: ragdoll.ts imports this manager
// when the lifecycle hooks are integrated, so do not read its exports at
// module evaluation time.
const scaleFor=(p:Part)=>{const s=parts.find(x=>x.name===p.def.name)!.size;return v(p.def.size.x/s.x,p.def.size.y/s.y,p.def.size.z/s.z);};
function desc(points:Proxy,s:V){const a=new Float32Array(points.flatMap(([x,y,z])=>[x*s.x,y*s.y,z*s.z]));const d=RAPIER.ColliderDesc.convexHull(a);if(!d)throw new Error('Invalid footman armor proxy');return d;}
function localPoint(p:ArmorPiece,point:V){const q=rotate(sub(point,p.part.body.translation()),inv(p.part.body.rotation()));return v(q.x/p.scale.x,q.y/p.scale.y,q.z/p.scale.z);}
function motion(b:RAPIER.RigidBody):Motion{return {com:b.worldCom(),vel:b.linvel(),omega:b.angvel()};}
const stationary:Motion={com:{x:0,y:0,z:0},vel:{x:0,y:0,z:0},omega:{x:0,y:0,z:0}};
const velocity=(m:Motion,p:V)=>add(m.vel,cross(m.omega,sub(p,m.com)));
export class FootmanArmor{
 private world:RagdollLab['world'];private rigs=new Map<number,Map<string,Part>>();private units=new Map<number,ArmorPiece[]>();
 private owners=new Map<number,number>();private motions=new Map<number,Motion>();private poses=new Map<number,ColliderPose>();private captureTick=-1;private resolvedTick=-1;private serial=0;
 readonly debris:ArmorDebris[]=[];readonly contacts:ArmorContact[]=[];
 readonly lab:RagdollLab;
 constructor(lab:RagdollLab){this.lab=lab;this.world=lab.world;}
 syncWorld(){if(this.world===this.lab.world)return;this.world=this.lab.world;this.rigs.clear();this.units.clear();this.owners.clear();this.motions.clear();this.poses.clear();this.debris.length=this.contacts.length=0;this.captureTick=this.resolvedTick=-1;this.serial=0;}
 attached(unit:number){this.syncWorld();return (this.units.get(unit)??[]).filter(p=>p.attached);}
 pieces(unit:number){this.syncWorld();return this.units.get(unit)??[];}
 has(unit:number){this.syncWorld();return this.units.has(unit);}
 // Unique low slots retain their broadphase exclusion. Higher slots share
 // the armor-only membership bit, but must accept each other; the exact
 // owner hook (with EventQueue) rejects only same-unit contacts.
 private mountedGroups(unit:number){const bit=unit<12?rigCollisionBit(unit):0x8000;return ((bit<<16)|(unit<12?0xffff^bit:0xffff))>>>0;}
 private register(c:RAPIER.Collider,unit:number){this.lab.registerWeaponCollider(c,unit);}
 private unregister(c:RAPIER.Collider){this.lab.unregisterWeaponCollider(c);}
 equip(unit:number,ram=false){
  this.syncWorld();const rig=this.lab.units[unit];if(!rig?.size||this.units.has(unit))return false;
  const equipped:ArmorPiece[]=[];
  try{for(const id of ARMOR_IDS){
   if(ram&&id==='faceplate')continue;
   const spec=armorSpec(id,ram),part=rig.get(spec.part)!;if(!part)throw new Error('Missing armor mount '+spec.part);
   const scale=scaleFor(part),p:ArmorPiece={id,unit,part,scale,colliders:[],damage:0,strength:spec.strength,marks:[],ram,attached:true,lastWearTick:-Infinity};
   equipped.push(p);
   for(const proxy of spec.proxies){const c=this.world.createCollider(desc(proxy,scale).setMass(spec.mass/spec.proxies.length).setFriction(.48).setRestitution(.08).setCollisionGroups(this.mountedGroups(unit)),part.body);p.colliders.push(c);this.register(c,unit);}
  }}catch(e){for(const p of equipped)for(const c of p.colliders){this.unregister(c);this.world.removeCollider(c,true);}for(const part of new Set(equipped.map(p=>p.part)))part.body.recomputeMassPropertiesFromColliders();throw e;}
  for(const part of new Set(equipped.map(p=>p.part)))part.body.recomputeMassPropertiesFromColliders();
  this.rigs.set(unit,rig);this.units.set(unit,equipped);return true;
 }
 // Must be called before the game's removeDummy() destroys the parent
 // bodies; slot identity is checked to prevent transferring old equipment.
 removeUnit(unit:number){
  this.syncWorld();const mounted=this.units.get(unit)?.filter(p=>p.attached)??[];for(const p of mounted)for(const c of p.colliders){this.unregister(c);this.world.removeCollider(c,true);}
  for(const part of new Set(mounted.map(p=>p.part)))part.body.recomputeMassPropertiesFromColliders();
  this.units.delete(unit);this.rigs.delete(unit);
  for(const d of this.debris)if(d.unit===unit&&d.graceUntil>0)this.endGrace(d);
 }
 private endGrace(d:ArmorDebris){if(d.graceUntil===0)return;for(const c of d.colliders){this.unregister(c);c.setCollisionGroups((0x4000<<16)|0xffff);}d.graceUntil=0;}
 private clearHelmetOwner(d:ArmorDebris){
  const first=d.members[0],rig=this.rigs.get(d.unit);
  if(!rig||this.lab.units[d.unit]!==rig||rig.get('head')!==first.part)return true;
  const p=d.body.translation(),head=first.part.body;
  const rel=rotate(sub(p,head.translation()),inv(head.rotation()));
  // The shell can surround a head without its thin lobes actually
  // overlapping. Require lateral clearance from above as well, so it
  // cannot perch on the very next falling step.
  const scale=Math.max(first.scale.x,first.scale.y,first.scale.z);
  if(rel.y>-.51*scale&&Math.hypot(rel.x,rel.z)<.55*scale)return false;
  const close=(other:RAPIER.Collider)=>{
   const at=other.translation();if(len(sub(p,at))>1.30)return false;
   return d.colliders.some(c=>c.contactShape(other.shape,at,other.rotation(),.035)!==null);
  };
  for(const part of rig.values())if(close(part.collider))return false;
  for(const piece of this.units.get(d.unit)??[])if(piece.attached&&piece.colliders.some(close))return false;
  const gear=this.lab.footmanWeapons.get(d.unit);
  if(gear)for(const item of [gear.sword,gear.shield])if(item.joint&&item.colliders.some(close))return false;
  return true;
 }
 private removeDebris(d:ArmorDebris){this.endGrace(d);this.world.removeRigidBody(d.body);const i=this.debris.indexOf(d);if(i>=0)this.debris.splice(i,1);}
 capture(shared?:Pick<ArenaDestruction,'capturedBodyMotion'|'capturedColliderPose'>){
  this.syncWorld();this.contacts.length=0;this.captureTick=this.lab.simulationTick;this.motions.clear();this.poses.clear();this.owners.clear();
  if(!this.units.size&&!this.debris.length)return;
  // Stale unit maps must be removed by the lifecycle hook before deletion.
  // Never query freed Rapier handles if an integrator omitted that hook.
  for(const [i,rig] of this.rigs)if(this.lab.units[i]!==rig||!rig.size){this.units.delete(i);this.rigs.delete(i);}
  for(const p of this.lab.parts)this.owners.set(p.body.handle,p.unit);
  for(const w of this.lab.weapons.values())if(w.joint)this.owners.set(w.body.handle,w.owner);
  for(const w of this.lab.fists.values())if(w.joint){this.owners.set(w.body.handle,w.owner);this.owners.set(w.glove.handle,w.owner);}
  // Optional until the independently authored sword/shield slice is
  // composed. This avoids a runtime import cycle and identifies the actual
  // attacking Footman, not the victim or a dropped item.
  type HeldItem={body:RAPIER.RigidBody;joint:unknown};
  const medieval=(this.lab as RagdollLab&{footmanWeapons?:Map<number,{sword:HeldItem;shield:HeldItem}>}).footmanWeapons;
  if(medieval)for(const [i,w] of medieval)for(const item of [w.sword,w.shield])if(item.joint)this.owners.set(item.body.handle,i);
  for(const d of this.debris){d.previous=d.current;if(d.graceUntil>0)this.owners.set(d.body.handle,d.unit);}
  if(!this.units.size)return;
  // The preceding destruction capture samples the same pre-solver
  // dynamic bodies. It intentionally omits kinematics and empty arenas;
  // keep exact standalone reads whenever a sample isn't present.
  this.world.forEachRigidBody(b=>{if(!b.isFixed())this.motions.set(b.handle,shared?.capturedBodyMotion(b.handle)??motion(b));});
  for(const ps of this.units.values())for(const p of ps)if(p.attached)for(const c of p.colliders){
   this.poses.set(c.handle,shared?.capturedColliderPose(c.handle)??{p:c.translation(),q:c.rotation()});
  }
 }
 private contact(p:ArmorPiece,c:RAPIER.Collider,other:RAPIER.Collider):ArmorContact|null{
  const b=other.parent();if(!b||b.handle===p.part.body.handle||this.owners.get(b.handle)===p.unit)return null;
  const aMotion=this.motions.get(p.part.body.handle)??stationary,bMotion=this.motions.get(b.handle)??stationary,pose=this.poses.get(c.handle);
  if(!pose)return null;let impulse=0,speed=0,point=c.translation(),normal=unit(sub(other.translation(),point)),strongest=-1,slide=v(0,0,0);
  this.world.contactPair(c,other,(m,flipped)=>{
   const n=flipped?mul(m.normal(),-1):m.normal();
   for(let i=0;i<m.numContacts();i++){
    const j=Math.max(0,m.contactImpulse(i));if(j<=0||!Number.isFinite(j))continue;impulse+=j;
    const loc=flipped?m.localContactPoint2(i):m.localContactPoint1(i);
    const before=loc?add(pose.p,rotate(loc,pose.q)):pose.p;
    const relative=sub(velocity(aMotion,before),velocity(bMotion,before)),normalSpeed=dot(relative,n);
    const closing=Math.max(0,normalSpeed);speed=Math.max(speed,closing);
    if(j>strongest){
     strongest=j;normal=n;point=loc?add(c.translation(),rotate(loc,c.rotation())):c.translation();
     slide=sub(relative,mul(n,normalSpeed));
    }
   }
  });
  return impulse>.12&&finite(point)&&finite(normal)?{unit:p.unit,id:p.id,part:p.part,source:other,sourceUnit:this.owners.get(b.handle)??null,impulse,speed,point,normal,slide,broken:false}:null;
 }
 private release(p:ArmorPiece,hit:ArmorContact){
  const members=[p],visor=this.units.get(p.unit)?.find(x=>x.id==='faceplate'&&x.attached);
  if(p.id==='bucket-shell'&&visor)members.push(visor);
  const parent=p.part.body,origin=snapshot(parent),old=motion(parent),mass=members.reduce((n,x)=>n+ARMOR_SPECS[x.id].mass,0);
  // Remove exactly the mounted colliders that become a new dynamic assembly.
  // The head/torso/arm rig body and all joints are left intact.
  for(const m of members){for(const c of m.colliders){this.unregister(c);this.world.removeCollider(c,true);}m.colliders=[];m.attached=false;}
  parent.recomputeMassPropertiesFromColliders();
  while(this.debris.length>=MAX_DEBRIS)this.removeDebris(this.debris[0]);
  const b=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(origin.p.x,origin.p.y,origin.p.z).setRotation(origin.q).setLinearDamping(.12).setAngularDamping(.28).setCcdEnabled(true).setAdditionalSolverIterations(2));
  const colliders:RAPIER.Collider[]=[];
  for(const m of members){const spec=armorSpec(m.id,m.ram);for(const proxy of spec.proxies){const c=this.world.createCollider(desc(proxy,m.scale).setMass(spec.mass/spec.proxies.length).setFriction(.66).setRestitution(.24).setCollisionGroups(this.mountedGroups(m.unit)),b);colliders.push(c);this.register(c,m.unit);}}
  b.recomputeMassPropertiesFromColliders();
  const inherited=cap(velocity(old,b.worldCom()),20);b.setLinvel(inherited,true);b.setAngvel(cap(old.omega,15),true);
  // Preserve the measured strike reaction and separation at break time.
  const push=mul(unit(hit.normal),Math.min(mass*1.8,hit.impulse*.16));b.applyImpulseAtPoint(push,hit.point,true);
  if(parent.isDynamic())parent.applyImpulseAtPoint(mul(push,-1),hit.point,true);
  b.setAngvel(cap(b.angvel(),18),true);
  const pose=snapshot(b);this.debris.push({unit:p.unit,members,body:b,colliders,previous:pose,current:pose,born:this.lab.simulationTick,graceUntil:this.lab.simulationTick+GRACE_TICKS,serial:++this.serial});hit.broken=true;
 }
 resolve(){
  this.syncWorld();const tick=this.lab.simulationTick;if(this.captureTick!==tick-1||this.resolvedTick===tick)return;this.resolvedTick=tick;
  // Read every manifold before removing any colliders. One maximum actual
  // solver impulse per piece/source prevents overlapping proxies from
  // multiplying wear. Keep independent flesh contacts for combat routing.
  const hits=new Map<ArmorPiece,Map<number,ArmorContact>>();
  for(const ps of this.units.values())for(const p of ps)if(p.attached)for(const c of p.colliders)this.world.contactPairsWith(c,other=>{
   const h=this.contact(p,c,other);if(!h)return;let map=hits.get(p);if(!map){map=new Map();hits.set(p,map);}const old=map.get(other.handle);if(!old||h.impulse>old.impulse)map.set(other.handle,h);
  });
  for(const [p,map] of hits){for(const h of map.values())this.contacts.push(h);
   if(!p.attached)continue;
   const h=[...map.values()].filter(h=>h.impulse>=.8&&h.speed>=1.15).sort((a,b)=>b.impulse*b.speed-a.impulse*a.speed)[0];
   if(!h||tick-p.lastWearTick<7)continue;
   p.lastWearTick=tick;
   // A deliberate enemy cut works the plate more than an incidental rub.
   // Preserve the actual solver-contact threshold and at most one wear
   // event per piece in the existing refractory interval; no HP overflow.
   const blade=h.sourceUnit===null?null:this.lab.footmanWeapons.get(h.sourceUnit)?.sword;
   const committed=blade?.committedEdge&&blade.collider===h.source&&h.sourceUnit!==null&&this.lab.enemies(h.sourceUnit,p.unit);
   const concentrated=committed?1+Math.min(1.5,Math.max(0,h.speed-2.0)*.24+Math.max(0,h.impulse-1.6)*.12):1;
   p.damage=Math.min(p.strength,p.damage+h.impulse*Math.min(1.7,.65+h.speed*.12)*concentrated);
   const inverse=inv(p.part.body.rotation()),n=rotate(h.normal,inverse),s=rotate(h.slide,inverse);
   // Positions and tangents use inverse model scale; normals use the
   // transpose. This is purely a render receipt, not a wear/damage change.
   const normal=unit(v(n.x*p.scale.x,n.y*p.scale.y,n.z*p.scale.z));
   const tangent=v(s.x/p.scale.x,s.y/p.scale.y,s.z/p.scale.z);
   const along=sub(tangent,mul(normal,dot(tangent,normal))),travel=len(h.slide);
   const kind:ArmorMarkKind=committed?'cut':travel>=1.1&&travel>h.speed*.64?'scrape':'dent';
   const grain=finite(along)&&len(along)>.22?unit(along):undefined;
   p.marks.push({point:localPoint(p,h.point),normal,impulse:h.impulse,kind,grain});if(p.marks.length>3)p.marks.shift();
   if(p.damage>=p.strength)this.release(p,h);
  }
  for(const d of [...this.debris]){if(d.graceUntil>0&&tick>=d.graceUntil){
    if(!headArmor(d.members[0].id)||this.clearHelmetOwner(d))this.endGrace(d);
    else if(tick===d.graceUntil){
     // Only debris that did not clear during ordinary release needs help.
     // Let the measured hit resolve as usual, then unhook the caught piece
     // once in the direction of its fitted opening without kicking the rig.
     const p=d.members[0],head=p.part.body;
     const move=helmetRelease(p.id,head.rotation(),sub(head.translation(),d.body.translation()),d.unit);
     if(len(move)>.01){
      const axis=unit(move),relative=sub(d.body.linvel(),head.linvel());
      d.body.applyImpulse(mul(axis,Math.min(1.2,Math.max(0,len(move)-dot(relative,axis)))*d.body.mass()),true);
     }
    }
   }d.current=snapshot(d.body);
   const p=d.current.p;if(!finite(p)||p.y< -6||Math.abs(p.x)>30||Math.abs(p.z)>30||tick-d.born>=DEBRIS_TICKS)this.removeDebris(d);
  }
 }
 // This is a true plate contact, not a guessed body-zone percentage.
 // Combat must not use it to suppress a separate, real exposed flesh hit.
 contactFor(unit:number,sourceHandle:number){return this.contacts.filter(h=>h.unit===unit&&h.source.handle===sourceHandle);}
 collapse(){this.syncWorld();for(const d of this.debris)d.previous=d.current;}
}
const managers=new WeakMap<RagdollLab,FootmanArmor>();
export function footmanArmor(lab:RagdollLab){let a=managers.get(lab);if(!a){a=new FootmanArmor(lab);managers.set(lab,a);}a.syncWorld();return a;}
