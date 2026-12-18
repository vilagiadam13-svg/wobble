import * as THREE from 'three';
import {createKnight,RIG,type KnightPiece} from '../prototypes/equipment/knight-geometry.mjs';
import {footmanArmor,type ArmorPiece,type ArmorMark,type ArmorDebris} from './footman-armor.ts';
import {FOOTMAN_SWORD_BIND,FOOTMAN_SHIELD_BIND,type FootmanItem} from './footman-weapons.ts';
import {ramKitGeometry} from './ram-kit-model.ts';
import {ramShieldGeometry,ramCrestMaterial} from './ram-shield-model.ts';
import {markActiveInstances} from './active-instance-upload.ts';
import {MAX_DUMMIES,v,type Part,type Pose,type RagdollLab,type Team,type V} from './ragdoll.ts';

// Exact approved armor and equipment art. Bare Wobbler bodies and animated
// eyes remain in the existing instanced renderer, not duplicated here.
type Model={data:KnightPiece;geometry:THREE.BufferGeometry};
const models=new Map<Team,Map<string,Model>>();
const nominal=new Map(RIG.map(([name,,,size])=>[name,size]));
const metal=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.67,metalness:.13,flatShading:true});
const trim=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.86,flatShading:true});
const scratchMaterial=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.82,metalness:.1,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
function geometry(piece:KnightPiece){
 const positions:number[]=[],colors:number[]=[];
 piece.faces.forEach((face,i)=>{const c=new THREE.Color(piece.colors[i]);for(const idx of face){positions.push(...piece.vertices[idx]);colors.push(c.r,c.g,c.b);}});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;
}
function makeRamShield(team:Team){const mesh=new THREE.Mesh(ramShieldGeometry(team),metal);mesh.name='ram-shield';mesh.castShadow=mesh.receiveShadow=true;return mesh;}
function makeArmorPiece(team:Team,id:string,ram=false){
 const model=ram?ramKitGeometry(team,id):null;
 if(!model)return makeFootmanPiece(team,id);
 const mesh=new THREE.Mesh(model,trim);mesh.name='ram-kit-'+id;mesh.castShadow=mesh.receiveShadow=true;return mesh;
}
function model(team:Team,id:string){
 let list=models.get(team);if(!list){list=new Map();for(const p of createKnight(team).pieces)if(p.kind!=='body')list.set(p.id,{data:p,geometry:geometry(p)});models.set(team,list);}
 const m=list.get(id);if(!m)throw Error('Missing approved Footman piece '+id);return m;
}
export function makeFootmanPiece(team:Team,id:string){
 const m=model(team,id),mesh=new THREE.Mesh(m.geometry,m.data.kind==='trim'?trim:metal);mesh.name=id;mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
export function footmanNominalSize(part:string){return nominal.get(part);}
const quat=new THREE.Quaternion();
function pose(mesh:THREE.Mesh,a:Pose,b:Pose,alpha:number){
 mesh.position.set(a.p.x+(b.p.x-a.p.x)*alpha,a.p.y+(b.p.y-a.p.y)*alpha,a.p.z+(b.p.z-a.p.z)*alpha);
 mesh.quaternion.copy(a.q).slerp(quat.copy(b.q),alpha);
}
function partScale(part:Part):V{const s=nominal.get(part.def.name);return s?v(part.def.size.x/s[0],part.def.size.y/s[1],part.def.size.z/s[2]):v(1,1,1);}
type Wear={base:THREE.BufferGeometry;owned:boolean;seen:WeakSet<ArmorMark>;marks:ArmorMark[];maxDent:number;maxDarkening:number};
type ArmorVisual={mesh:THREE.Mesh;wear:Wear;team:Team};
function newWear(mesh:THREE.Mesh):Wear{return {base:mesh.geometry,owned:false,seen:new WeakSet(),marks:[],maxDent:0,maxDarkening:0};}
const vec=(p:V)=>new THREE.Vector3(p.x,p.y,p.z);
function clearScratches(mesh:THREE.Mesh){const old=mesh.getObjectByName('impact-scuffs') as THREE.Mesh|undefined;if(old){old.removeFromParent();old.geometry.dispose();}}
// Project thin scuff ribbons onto the already-dented surface in nominal
// part-local space. No extra physics object or shadow caster.
function scuffs(mesh:THREE.Mesh,marks:ArmorMark[]){
 clearScratches(mesh);
 const proxy=new THREE.Mesh(mesh.geometry,metal),ray=new THREE.Raycaster(),positions:number[]=[],colors:number[]=[];
 proxy.updateMatrixWorld(true);
 const project=(p:THREE.Vector3,n:THREE.Vector3)=>{ray.set(p.clone().addScaledVector(n,.30),n.clone().negate());ray.near=0;ray.far=.48;const h=ray.intersectObject(proxy,false)[0];return h&&h.point.distanceTo(p)<.16?h.point.addScaledVector(n,.0017):null;};
 const dark=new THREE.Color(0x282e31),light=new THREE.Color(0xe4e5d7);
 const emit=(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,color:THREE.Color)=>{for(const p of [a,b,c]){positions.push(p.x,p.y,p.z);colors.push(color.r,color.g,color.b);}};
 // At most six marks, two dark/highlight ribbons per mark, five segments.
 for(const mark of marks){const n=vec(mark.normal).normalize(),u=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),n);if(u.lengthSq()<.001)u.crossVectors(new THREE.Vector3(1,0,0),n);u.normalize();const along=u.clone().multiplyScalar(.86).addScaledVector(n.clone().cross(u),.51).normalize(),across=n.clone().cross(along).normalize();
  for(let j=0;j<2;j++){const center=vec(mark.point).addScaledVector(across,(j-.5)*.021),length=.10+j*.03+Math.min(.035,mark.impulse*.003);
   for(const [offset,width,color] of [[0,.010,dark],[.006,.0035,light]] as const)for(let k=0;k<5;k++){
    const taper=(t:number)=>.28+.72*Math.sin(Math.PI*t),a=center.clone().addScaledVector(along,length*(k/5-.5)).addScaledVector(across,offset),b=center.clone().addScaledVector(along,length*((k+1)/5-.5)).addScaledVector(across,offset),aw=width*taper(k/5),bw=width*taper((k+1)/5);
    const q=[project(a.clone().addScaledVector(across,-aw/2),n),project(b.clone().addScaledVector(across,-bw/2),n),project(b.clone().addScaledVector(across,bw/2),n),project(a.clone().addScaledVector(across,aw/2),n)];
    if(q.some(p=>!p))continue;const [p0,p1,p2,p3]=q as THREE.Vector3[];if(p0.distanceTo(p1)>.055||p2.distanceTo(p3)>.055||p0.distanceTo(p3)>.035||p1.distanceTo(p2)>.035)continue;emit(p0,p1,p2,color);emit(p0,p2,p3,color);
   }
  }
 }
 if(positions.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();const m=new THREE.Mesh(g,scratchMaterial);m.name='impact-scuffs';m.castShadow=false;mesh.add(m);}
}
// Called only when the actual armor manager supplies a new contact mark.
// Shared pristine geometry is never mutated. Dents stay on the same visual
// across attachment, detachment, and compound shell/visor motion.
export function updateFootmanWear(mesh:THREE.Mesh,wear:Wear,marks:ArmorMark[]){
 let changed=false;for(const m of marks)if(!wear.seen.has(m)){wear.seen.add(m);wear.marks.push(m);changed=true;}
 if(!changed)return false;if(wear.marks.length>6)wear.marks.splice(0,wear.marks.length-6);
 if(!wear.owned){mesh.geometry=wear.base.clone();wear.owned=true;}
 const g=mesh.geometry,p=g.getAttribute('position'),c=g.getAttribute('color'),original=wear.base.getAttribute('position'),originalColors=wear.base.getAttribute('color'),a=new THREE.Vector3(),delta=new THREE.Vector3();
 wear.maxDent=wear.maxDarkening=0;
 const prepared=wear.marks.map(m=>({point:vec(m.point),normal:vec(m.normal).normalize(),impulse:m.impulse}));
 for(let i=0;i<p.count;i++){
  a.fromBufferAttribute(original,i);delta.set(0,0,0);let darkening=0;
  for(const m of prepared){const d=a.distanceTo(m.point),weight=Math.max(0,1-d/.25)**2;delta.addScaledVector(m.normal,-Math.min(.032,.009+m.impulse*.003)*weight);darkening=Math.max(darkening,Math.min(.58,.30+m.impulse*.025)*Math.max(0,1-d/.25));}
  if(delta.length()>.040)delta.setLength(.040);wear.maxDent=Math.max(wear.maxDent,delta.length());wear.maxDarkening=Math.max(wear.maxDarkening,darkening);a.add(delta);p.setXYZ(i,a.x,a.y,a.z);c.setXYZ(i,originalColors.getX(i)*(1-darkening),originalColors.getY(i)*(1-darkening),originalColors.getZ(i)*(1-darkening));
 }
 p.needsUpdate=c.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();scuffs(mesh,wear.marks);return true;
}
export function makeFootmanWear(mesh:THREE.Mesh){return newWear(mesh);}
function disposeArmor(visual:ArmorVisual){clearScratches(visual.mesh);if(visual.wear.owned)visual.mesh.geometry.dispose();visual.mesh.removeFromParent();}
type Pick={pick:{part:Part;point:THREE.Vector3;label:string};distance:number};
type Pickable=
 {mesh:THREE.Mesh;label:string;part:Part}|
 {mesh:THREE.Mesh;label:string;debris:ArmorDebris;previous:Pose;current:Pose}|
 {mesh:THREE.Mesh;label:string;item:FootmanItem;unit:number;previous:Pose;current:Pose};
const label=(id:string)=>id.replaceAll('-',' ');
function synthetic(body:Part['body'],collider:Part['collider'],unit:number,name:string,size:V,previous:Pose,current:Pose):Part{
 return {unit,body,collider,def:{name,form:'box',at:v(0,0,0),size,mass:body.mass(),color:0xffffff},previous,current};
}
function bounds(mesh:THREE.Mesh){const g=mesh.geometry;if(!g.boundingBox)g.computeBoundingBox();const s=g.boundingBox!.getSize(new THREE.Vector3()).multiply(mesh.scale);return v(Math.max(.04,s.x),Math.max(.04,s.y),Math.max(.04,s.z));}
export class FootmanVisuals{
 readonly root=new THREE.Group();
 private armor=new Map<ArmorPiece,ArmorVisual>();
 private weapons=new Map<FootmanItem,THREE.Mesh>();
 private parryGlints=new Map<FootmanItem,{base:THREE.MeshStandardMaterial;flash:THREE.MeshStandardMaterial}>();
 private tabards=new Map<Part,THREE.Mesh>();
 private pickables:Pickable[]=[];
 // Cached pristine geometry bundles same blueprint, team colors, and
 // material. Damaged and detached pieces keep their individually worn meshes.
 private pristine=new Map<THREE.BufferGeometry,{batch:THREE.InstancedMesh|null;parts:THREE.Mesh[]}>();
 private readonly ramCrests=new Map<FootmanItem,ReturnType<typeof ramCrestMaterial>>();
 private showRamBrace(item:FootmanItem,mesh:THREE.Mesh,progress:number){
  let crest=this.ramCrests.get(item);
  if(!crest){
   crest=ramCrestMaterial(metal);this.ramCrests.set(item,crest);mesh.material=crest.material;
  }
  crest.strength.value=progress>0?.29*Math.min(1,progress)**1.65:0;
 }
 private showParryGlint(item:FootmanItem,mesh:THREE.Mesh,tick:number){
  const age=tick-item.lastParryFlashTick,ready=item.hasRiposte(tick);
  let glint=this.parryGlints.get(item);
  if(!item.joint||item.kind!=='sword'||item.ram||!ready&&(age<0||age>=36)){
   if(glint)mesh.material=glint.base;
   return;
  }
  if(!glint){
   if(!(mesh.material instanceof THREE.MeshStandardMaterial))return;
   const base=mesh.material,flash=base.clone();
   // This is a material-only cue. Still the same blade, draw, and casts.
   flash.emissive.setHex(0xffcb70);this.parryGlints.set(item,glint={base,flash});
  }
  glint.flash.emissiveIntensity=Math.max(ready?.16:0,age>=0&&age<36?.33*(1-age/36)**1.4:0);
  mesh.material=glint.flash;
 }
 private gather(mesh:THREE.Mesh){
  let entry=this.pristine.get(mesh.geometry);
  if(!entry){entry={batch:null,parts:[]};this.pristine.set(mesh.geometry,entry);}
  if((entry.batch?.material??entry.parts[0]?.material??mesh.material)===mesh.material)entry.parts.push(mesh);
 }
 private submitPristine(){
  for(const entry of this.pristine.values()){
   const {parts}=entry;
   if(parts.length<2){if(entry.batch){entry.batch.count=0;entry.batch.visible=false;entry.batch.removeFromParent();}continue;}
   if(!entry.batch){
    const sample=parts[0],batch=new THREE.InstancedMesh(sample.geometry,sample.material,MAX_DUMMIES);
    batch.name='pristine-armor-'+sample.name;batch.castShadow=sample.castShadow;batch.receiveShadow=sample.receiveShadow;
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);entry.batch=batch;
   }
   const batch=entry.batch;
   if(batch.parent!==this.root)this.root.add(batch);
   batch.count=Math.min(parts.length,MAX_DUMMIES);batch.visible=true;
   for(let i=0;i<batch.count;i++){batch.setMatrixAt(i,parts[i].matrix);parts[i].visible=false;}
   markActiveInstances(batch.instanceMatrix,batch.count);
   batch.computeBoundingSphere();
  }
 }
 sync(lab:RagdollLab,alpha:number){
  const manager=footmanArmor(lab);
  // The manager synchronizes on queries, including an empty reset. Do not
  // read old debris body handles before that query has run.
  manager.has(0);
  for(const entry of this.pristine.values())entry.parts.length=0;
  const seen=new Set<ArmorPiece>(),seenWeapons=new Set<FootmanItem>(),seenTabards=new Set<Part>();this.pickables.length=0;
  const team=(unit:number):Team=>lab.team(unit)==='red'?'red':'blue';
  const display=(p:ArmorPiece,a:Pose,b:Pose,debris?:ArmorDebris)=>{
   seen.add(p);let visual=this.armor.get(p);
   if(!visual){const t=team(p.unit),mesh=makeArmorPiece(t,p.id,p.ram);visual={mesh,wear:newWear(mesh),team:t};this.armor.set(p,visual);this.root.add(mesh);}
   const {mesh,wear}=visual;mesh.scale.copy(p.scale);pose(mesh,a,b,alpha);updateFootmanWear(mesh,wear,p.marks);mesh.updateMatrixWorld(true);
   mesh.visible=true;if(!debris&&!wear.owned)this.gather(mesh);
   if(debris)this.pickables.push({mesh,debris,previous:a,current:b,label:'Detached '+label(p.id)});
   else this.pickables.push({mesh,part:p.part,label:'Footman '+label(p.id)});
  };
  for(let i=0;i<lab.units.length;i++){
   if(!manager.has(i))continue;
   for(const p of manager.attached(i))display(p,p.part.previous,p.part.current);
   const pelvis=lab.units[i]?.get('pelvis');if(pelvis){seenTabards.add(pelvis);let mesh=this.tabards.get(pelvis);if(!mesh){mesh=makeFootmanPiece(team(i),'short-tabard');this.tabards.set(pelvis,mesh);this.root.add(mesh);}mesh.scale.copy(partScale(pelvis));pose(mesh,pelvis.previous,pelvis.current,alpha);mesh.updateMatrixWorld(true);mesh.visible=true;this.gather(mesh);}
  }
  for(const d of manager.debris)for(const p of d.members)display(p,d.previous,d.current,d);
  this.submitPristine();
  for(const [unit,equipment] of lab.footmanWeapons)for(const item of [equipment.sword,equipment.shield]){
   if(!item.available)continue;
   seenWeapons.add(item);let mesh=this.weapons.get(item);if(!mesh){mesh=item.ram?makeRamShield(team(unit)):makeFootmanPiece(team(unit),item.kind==='sword'?'footman-sword':'heraldic-shield');this.weapons.set(item,mesh);this.root.add(mesh);}
   // B's actual physical weapon body origin is the palm-local bind. Do
   // not double-apply the bind or freeze released items onto the hand.
   pose(mesh,item.previous,item.current,alpha);mesh.updateMatrixWorld(true);
   if(item.ram)this.showRamBrace(item,mesh,item.joint&&equipment.ramBraceTick===lab.simulationTick?equipment.ramBraceProgress:0);
   else this.showParryGlint(item,mesh,lab.simulationTick);
   const name=item.kind==='sword'?'Footman Sword':item.ram?'Ram Shield':'Footman Shield';
   this.pickables.push({mesh,item,unit,previous:item.previous,current:item.current,label:name});
  }
  for(const [p,visual] of this.armor)if(!seen.has(p)){disposeArmor(visual);this.armor.delete(p);}
  for(const [item,mesh] of this.weapons)if(!seenWeapons.has(item)){mesh.removeFromParent();this.weapons.delete(item);this.parryGlints.get(item)?.flash.dispose();this.parryGlints.delete(item);this.ramCrests.get(item)?.material.dispose();this.ramCrests.delete(item);}
  for(const [part,mesh] of this.tabards)if(!seenTabards.has(part)){mesh.removeFromParent();this.tabards.delete(part);}
 }
 pick(ray:THREE.Raycaster):Pick|null{
  let nearest:THREE.Intersection|undefined,chosen:Pickable|undefined;
  for(const entry of this.pickables){
   const hit=ray.intersectObject(entry.mesh,false)[0];
   if(!hit||nearest&&hit.distance>=nearest.distance)continue;
   const body='part' in entry?entry.part.body:'debris' in entry?entry.debris.body:entry.item.body;
   if(!body.isValid())continue;
   chosen=entry;nearest=hit;
  }
  if(!chosen||!nearest)return null;
  // Render sync only needs the real display meshes. Build an artificial
  // grab descriptor (including mass and exact visible bounds) once for an
  // actual ray hit, not for every shield, sword, and fragment every frame.
  const part='part' in chosen?chosen.part:'debris' in chosen?
   synthetic(chosen.debris.body,chosen.debris.colliders[0],-1000000-chosen.debris.serial,'Armor debris',bounds(chosen.mesh),chosen.previous,chosen.current):
   synthetic(chosen.item.body,chosen.item.collider,chosen.unit,chosen.label,bounds(chosen.mesh),chosen.previous,chosen.current);
  return {pick:{part,point:nearest.point.clone(),label:chosen.label},distance:nearest.distance};
 }
}
// Placement ghost uses the exact approved surfaces and physical bind
// orientation, but is purely visual and shares cached geometry.
export function makeFootmanGhost(ram=false){
 const g=new THREE.Group();for(const p of createKnight('blue').pieces){if(p.kind==='body'||ram&&p.id==='faceplate')continue;const mount=RIG.find(r=>r[0]===p.part);if(!mount)continue;const mesh=ram&&p.id==='heraldic-shield'?makeRamShield('blue'):makeArmorPiece('blue',p.id,ram);mesh.position.set(...mount[2]);if(p.id==='footman-sword')mesh.quaternion.copy(FOOTMAN_SWORD_BIND);if(p.id==='heraldic-shield')mesh.quaternion.copy(FOOTMAN_SHIELD_BIND);g.add(mesh);}return g;
}
