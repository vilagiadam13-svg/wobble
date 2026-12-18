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
const MAX_WEAR_MARKS=6;
type WearUniforms={
 armorWearCenter:{value:THREE.Vector4[]};armorWearNormal:{value:THREE.Vector4[]};armorWearGrain:{value:THREE.Vector3[]};
 armorWearShape:{value:THREE.Vector4[]};
};
type Wear={base:THREE.BufferGeometry;owned:boolean;material:THREE.MeshStandardMaterial|null;uniforms:WearUniforms|null;seen:WeakSet<ArmorMark>;marks:ArmorMark[];maxDent:number;maxDarkening:number};
type ArmorVisual={mesh:THREE.Mesh;wear:Wear;team:Team};
function newWear(mesh:THREE.Mesh):Wear{return {base:mesh.geometry,owned:false,material:null,uniforms:null,seen:new WeakSet(),marks:[],maxDent:0,maxDarkening:0};}
const vec=(p:V)=>new THREE.Vector3(p.x,p.y,p.z);

// Shade the original plate itself. Paint can't float above a dent or
// turn into a black, subpixel decal at the overview camera.
function brushedPlate(mesh:THREE.Mesh,wear:Wear){
 if(wear.uniforms)return wear.uniforms;
 const uniforms:WearUniforms={
  armorWearCenter:{value:Array.from({length:MAX_WEAR_MARKS},()=>new THREE.Vector4())},
  armorWearNormal:{value:Array.from({length:MAX_WEAR_MARKS},()=>new THREE.Vector4())},
  armorWearGrain:{value:Array.from({length:MAX_WEAR_MARKS},()=>new THREE.Vector3())},
  armorWearShape:{value:Array.from({length:MAX_WEAR_MARKS},()=>new THREE.Vector4())},
 };
 const material=(mesh.material as THREE.MeshStandardMaterial).clone();
 material.customProgramCacheKey=()=> 'wobble-brushed-armor-wear-v2';
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec3 vArmorWearPosition;\nvarying vec3 vArmorWearNormal;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvArmorWearPosition = position;\nvArmorWearNormal = normal;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
varying vec3 vArmorWearPosition;
varying vec3 vArmorWearNormal;
uniform vec4 armorWearCenter[${MAX_WEAR_MARKS}];
uniform vec4 armorWearNormal[${MAX_WEAR_MARKS}];
uniform vec3 armorWearGrain[${MAX_WEAR_MARKS}];
uniform vec4 armorWearShape[${MAX_WEAR_MARKS}];
`)
   .replace('#include <color_fragment>',`#include <color_fragment>
float armorSilver=0.0, armorLuster=0.0, armorDull=0.0;
vec3 surfaceNormal=normalize(vArmorWearNormal);
for(int i=0;i<${MAX_WEAR_MARKS};i++){
 vec4 mark=armorWearCenter[i], plane=armorWearNormal[i], style=armorWearShape[i];
 if(mark.w<=0.0)continue;
 vec3 along=armorWearGrain[i], offset=vArmorWearPosition-mark.xyz;
 vec3 across=cross(plane.xyz,along);
 float x=dot(offset,along)/style.x, y=dot(offset,across)/style.y;
 float depth=abs(dot(offset,plane.xyz));
 float facing=smoothstep(0.06,0.65,dot(surfaceNormal,plane.xyz));
 float surface=(1.0-smoothstep(0.037,0.092,depth))*facing*mark.w;
 float aa=clamp(fwidth(x)+fwidth(y),0.065,0.80);
 // Lose the finest highlight when even the full stroke is too small
 // to resolve. Its soft matte shoulder survives at battle distance.
 float resolve=1.0-smoothstep(0.48,1.48,max(fwidth(x),fwidth(y)));
 if(style.z<0.5){
  float r=length(vec2(x,y));
  float lip=(1.0-smoothstep(0.11,0.31+aa,abs(r-0.77)));
  float direction=smoothstep(-0.25,0.72,y-x*0.52);
  armorSilver=max(armorSilver,lip*direction*surface*0.46*resolve);
  armorDull=max(armorDull,(1.0-smoothstep(0.35,1.25+aa,r))*surface*0.85);
  armorLuster=max(armorLuster,lip*surface*0.35);
 }else{
  // Taper along the measured slide, with a subdued surrounding scuff
  // and a thin silver catch on only one edge of the raised metal.
  float bend=0.17*x*x-0.13*x;
  float taper=clamp(1.13-abs(x),0.05,1.0);
  float core=(1.0-smoothstep(taper*0.19,taper*0.64+aa,abs(y-bend+0.12)))*
      (1.0-smoothstep(0.79,1.05+aa,abs(x)));
  float haze=1.0-smoothstep(0.38,1.20+aa,length(vec2(x,y*0.65)));
  armorSilver=max(armorSilver,core*surface*style.w*resolve);
  armorLuster=max(armorLuster,haze*surface*0.54);
  armorDull=max(armorDull,haze*surface*0.33);
 }
}
diffuseColor.rgb*=1.0-0.10*armorDull;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.50,0.56,0.61),armorLuster*0.33);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.80,0.84,0.87),armorSilver*0.83);
`);
 };
 wear.material=material;wear.uniforms=uniforms;mesh.material=material;
 return uniforms;
}
function brushMarks(mesh:THREE.Mesh,wear:Wear){
 const u=brushedPlate(mesh,wear);
 for(let i=0;i<MAX_WEAR_MARKS;i++){
  const m=wear.marks[i];
  if(!m){u.armorWearCenter.value[i].set(0,0,0,0);continue;}
  const n=vec(m.normal).normalize(),side=m.grain?vec(m.grain):new THREE.Vector3();
  side.addScaledVector(n,-side.dot(n));
  if(side.lengthSq()<.001){
   side.crossVectors(new THREE.Vector3(0,1,0),n);
   if(side.lengthSq()<.001)side.crossVectors(new THREE.Vector3(1,0,0),n);
   side.normalize().addScaledVector(n.clone().cross(side),(m.point.x<0?-1:1)*.38);
  }
  u.armorWearGrain.value[i].copy(side).normalize();
  const dent=!m.kind||m.kind==='dent',cut=m.kind==='cut',power=Math.min(1,m.impulse*.09);
  u.armorWearShape.value[i].set(dent?.056+power*.047:cut?.125+power*.074:.089+power*.056,
   dent?.048+power*.031:cut?.021+power*.014:.033+power*.013,dent?0:1,cut?.95:.76);
  u.armorWearCenter.value[i].set(m.point.x,m.point.y,m.point.z,Math.min(.92,.40+m.impulse*.079));
  u.armorWearNormal.value[i].set(n.x,n.y,n.z,power);
 }
}
// Called only when the actual armor manager supplies a new contact mark.
// Shared pristine geometry is never mutated. Dents stay on the same visual
// across attachment, detachment, and compound shell/visor motion.
export function updateFootmanWear(mesh:THREE.Mesh,wear:Wear,marks:ArmorMark[]){
 let changed=false;for(const m of marks)if(!wear.seen.has(m)){wear.seen.add(m);wear.marks.push(m);changed=true;}
 if(!changed)return false;if(wear.marks.length>MAX_WEAR_MARKS)wear.marks.splice(0,wear.marks.length-MAX_WEAR_MARKS);
 if(!wear.owned){mesh.geometry=wear.base.clone();wear.owned=true;}
 const g=mesh.geometry,p=g.getAttribute('position'),c=g.getAttribute('color'),original=wear.base.getAttribute('position'),originalColors=wear.base.getAttribute('color'),a=new THREE.Vector3(),delta=new THREE.Vector3();
 wear.maxDent=wear.maxDarkening=0;
 const prepared=wear.marks.map(m=>({point:vec(m.point),normal:vec(m.normal).normalize(),impulse:m.impulse,dent:!m.kind||m.kind==='dent'}));
 for(let i=0;i<p.count;i++){
  a.fromBufferAttribute(original,i);delta.set(0,0,0);let darkening=0;
  for(const m of prepared){
   const radius=m.dent?.205:.158,d=a.distanceTo(m.point)/radius;
   const bowl=Math.max(0,1-d)**2,lip=m.dent?Math.max(0,1-Math.abs(d-.60)/.27)*Math.min(.008,m.impulse*.0011):0;
   const depth=m.dent?Math.min(.032,.008+m.impulse*.003):Math.min(.009,.002+m.impulse*.0011);
   delta.addScaledVector(m.normal,lip-depth*bowl);
   darkening=Math.max(darkening,Math.min(m.dent?.14:.064,.038+m.impulse*.008)*Math.max(0,1-d));
  }
  if(delta.length()>.040)delta.setLength(.040);wear.maxDent=Math.max(wear.maxDent,delta.length());wear.maxDarkening=Math.max(wear.maxDarkening,darkening);a.add(delta);p.setXYZ(i,a.x,a.y,a.z);c.setXYZ(i,originalColors.getX(i)*(1-darkening),originalColors.getY(i)*(1-darkening),originalColors.getZ(i)*(1-darkening));
 }
 p.needsUpdate=c.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();brushMarks(mesh,wear);return true;
}
export function makeFootmanWear(mesh:THREE.Mesh){return newWear(mesh);}
function disposeArmor(visual:ArmorVisual){visual.wear.material?.dispose();if(visual.wear.owned)visual.mesh.geometry.dispose();visual.mesh.removeFromParent();}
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
