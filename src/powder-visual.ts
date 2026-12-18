import * as THREE from 'three';
import {createPowderJuggler,makeCartoonProp} from '../prototypes/equipment/powder-juggler-geometry.mjs';
import {createKnight} from '../prototypes/equipment/knight-geometry.mjs';
import {interpolateRotation} from './render-pose.ts';
import type {RagdollLab,Team,V} from './ragdoll.ts';
import {TOY_CAP,type PowderJugglerCombat} from './powder-juggler.ts';
import {markActiveInstances} from './active-instance-upload.ts';

const bodyNames=new Set(createKnight().pieces.filter(p=>p.kind==='body').map(p=>p.id));
const kits=new Map<Team,THREE.Group>(),toyTemplate=makeCartoonProp();
const quat=new THREE.Quaternion();
const puffTexture=new THREE.SphereGeometry(1,8,6);
// A compact camera-facing countdown, not a projected impact radius.
// The ring stays legible on a phone without filling the toy's center.
export function makePowderWarningTexture(){
 const size=48,data=new Uint8Array(size*size*4);
 const edge=(x:number,lo:number,hi:number)=>Math.max(0,Math.min(1,(x-lo)/(hi-lo)));
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const x=(i+.5-size*.5)/(size*.5),y=(j+.5-size*.5)/(size*.5),r=Math.hypot(x,y);
  const a=edge(r,.63,.70)*(1-edge(r,.79,.86))*.94;
  const notch=edge(r,.82,.86)*(1-edge(r,.92,.97))*(1-edge(Math.min(Math.abs(x),Math.abs(y)),.067,.105))*.53;
  const k=(i+j*size)*4;
  data[k]=data[k+1]=data[k+2]=255;data[k+3]=Math.round(255*Math.max(a,notch));
 }
 const map=new THREE.DataTexture(data,size,size);map.magFilter=map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
 return map;
}
const warningMaterial=new THREE.SpriteMaterial({map:makePowderWarningTexture(),color:0xffb95c,transparent:true,depthWrite:false,toneMapped:false});
export function powderWarningDiameter(age:number,fuse:number,alpha:number){
 const remaining=Math.max(0,Math.min(1,(fuse-age+1-alpha)/22));
 return .43+.27*remaining;
}
type Puff={age:number;mesh:THREE.Mesh<THREE.SphereGeometry,THREE.MeshBasicMaterial>};
function makeFlightBatches(){
 return toyTemplate.children.flatMap(source=>{
  if(!(source instanceof THREE.Mesh))return [];
  source.updateMatrix();
  const mesh=new THREE.InstancedMesh(source.geometry,source.material,TOY_CAP);
  mesh.name='flying-powder-'+source.name;mesh.count=0;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow=source.castShadow;mesh.receiveShadow=source.receiveShadow;mesh.frustumCulled=false;
  return [{mesh,local:source.matrix.clone()}];
 });
}
function getKit(team:Team){
 let template=kits.get(team);
 if(!template){
  const {root,mounts,socket,prop}=createPowderJuggler(team);
  for(const mount of mounts.values())for(const ch of [...mount.children])if(bodyNames.has(ch.name)){const mesh=ch as THREE.Mesh<THREE.BufferGeometry,THREE.Material>;mount.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();}
  socket.removeFromParent();prop.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();o.material.dispose();}});kits.set(team,root);template=root;
 }
 const root=template.clone(),toy=toyTemplate.clone();
 toy.visible=false;root.add(toy);
 return {root,toy,mounts:root.children.filter(o=>o.name.startsWith('mount:'))};
}
export function powderGhost(){return createPowderJuggler('red').root;}
export class PowderVisuals{
 readonly root=new THREE.Group();
 private readonly characters=new THREE.Group();
 private readonly projectiles=new THREE.Group();
 private readonly flight=new THREE.Group();
 private readonly batches=makeFlightBatches();
 private readonly instance=new THREE.Matrix4();
 private readonly effects=new THREE.Group();
 private readonly units=new Map<number,ReturnType<typeof getKit>>();
 private readonly toys=new Map<number,THREE.Group>();
 private readonly puffs:Puff[]=[];
 private state:PowderJugglerCombat|null=null;
 constructor(){
  this.flight.add(...this.batches.map(x=>x.mesh));
  this.root.add(this.characters,this.flight,this.projectiles,this.effects);
  for(let i=0;i<8;i++){const mesh=new THREE.Mesh(puffTexture,new THREE.MeshBasicMaterial({color:0xe9bc74,opacity:.22,transparent:true,depthWrite:false}));mesh.visible=false;this.puffs.push({age:1,mesh});this.effects.add(mesh);}
 }
 puff(p:V){const fx=this.puffs.find(e=>e.age>=1)??this.puffs.reduce((a,b)=>a.age>b.age?a:b);fx.age=0;fx.mesh.position.copy(p);fx.mesh.scale.setScalar(.18);fx.mesh.material.opacity=.27;fx.mesh.visible=true;}
 stepEffects(dt:number){for(const e of this.puffs)if(e.age<1){e.age=Math.min(1,e.age+dt*4.1);e.mesh.visible=e.age<1;e.mesh.scale.setScalar(.18+e.age*1.16);e.mesh.material.opacity=.27*(1-e.age);}}
 sync(lab:RagdollLab,state:PowderJugglerCombat|null,alpha:number){
  if(this.state!==state){
   this.state=state;this.units.clear();this.toys.clear();this.characters.clear();this.projectiles.clear();
   for(const {mesh} of this.batches)mesh.count=0;
   for(const e of this.puffs){e.age=1;e.mesh.visible=false;}
  }
  if(!state)return;
  for(const [i,kit] of this.units)if(!state.units.has(i)){kit.root.removeFromParent();this.units.delete(i);}
  for(const [i,s] of state.units){
   let kit=this.units.get(i);if(!kit){kit=getKit(lab.team(i)??'red');this.units.set(i,kit);this.characters.add(kit.root);}
   for(const obj of kit.mounts){const part=s.rig.get(obj.name.slice(6));if(!part)continue;
    obj.position.copy(part.previous.p).lerp(part.current.p,alpha);
    interpolateRotation(obj.quaternion,part.previous.q,part.current.q,alpha,quat);
   }
   kit.toy.visible=s.wind>0&&s.rig.size>0;
   if(kit.toy.visible)kit.toy.position.copy(state.handPoint(i));
  }
  const live=new Set(state.toys.map(t=>t.id));
  for(const [id,obj] of this.toys)if(!live.has(id)){obj.removeFromParent();this.toys.delete(id);}
  const count=state.toys.length;
  if(count>TOY_CAP)throw Error('Powder visual pool exceeds the physics cap');
  for(const [index,t] of state.toys.entries()){
   // Keep transparent warning sprites individually sortable (and identical
   // through reset) while the four opaque parts share draw calls.
   let mesh=this.toys.get(t.id);if(!mesh){mesh=new THREE.Group();mesh.add(new THREE.Sprite(warningMaterial));this.toys.set(t.id,mesh);this.projectiles.add(mesh);}
   mesh.position.copy(t.previous.p).lerp(t.current.p,alpha);interpolateRotation(mesh.quaternion,t.previous.q,t.current.q,alpha,quat);
   mesh.updateMatrix();
   for(const {mesh:batch,local} of this.batches)batch.setMatrixAt(index,this.instance.multiplyMatrices(mesh.matrix,local));
   const halo=mesh.children.at(-1)! as THREE.Sprite;
   halo.visible=t.warned;halo.scale.setScalar(powderWarningDiameter(t.age,t.fuse,alpha));
  }
  for(const {mesh} of this.batches){
   mesh.count=count;
   if(count)markActiveInstances(mesh.instanceMatrix,count);
  }
 }
}
