import {mountClothingSurfaces} from './blood-clothing.ts';
import * as THREE from 'three';
import {createPowderJuggler,makeCartoonProp,makeCartoonStem,bakePowderGarments} from '../prototypes/equipment/powder-juggler-geometry.mjs';
import {createKnight,RIG} from '../prototypes/equipment/knight-geometry.mjs';
import {interpolateRotation} from './render-pose.ts';
import type {Part,RagdollLab,Team,V} from './ragdoll.ts';
import {TOY_CAP,type PowderJugglerCombat} from './powder-juggler.ts';
import {LogTrapBlastFX} from './log-trap-blast-fx.ts';
import {markActiveInstances} from './active-instance-upload.ts';

const bodyNames=new Set(createKnight().pieces.filter(p=>p.kind==='body').map(p=>p.id));
const nominal=new Map(RIG.map(([name,,,size])=>[name,size] as const));
const kits=new Map<Team,THREE.Group>(),toyTemplate=makeCartoonProp();
const quat=new THREE.Quaternion();
const stem=makeCartoonStem(),STEM_STEPS=7;
const stemPoints=stem.getSpacedPoints(STEM_STEPS);
const stemGeometry=new THREE.CylinderGeometry(.017,.017,1,6,1);
const cordMaterial=new THREE.MeshStandardMaterial({color:0xc2a47e,roughness:.96,flatShading:true});
const emberGeometry=new THREE.IcosahedronGeometry(.034,0);
const emberMaterial=new THREE.MeshBasicMaterial({color:0xffae3e,toneMapped:false});
const stemUp=new THREE.Vector3(0,1,0);
function fuseBatch(name:string,g:THREE.BufferGeometry,m:THREE.Material,cap:number){
 const mesh=new THREE.InstancedMesh(g,m,cap);
 mesh.name=name;mesh.count=0;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;
 return mesh;
}
export function powderFuseRemaining(age:number,fuse:number,alpha:number){
 return THREE.MathUtils.clamp((fuse-age+1-alpha)/22,0,1);
}
function makeFlightBatches(){
 return toyTemplate.children.flatMap(source=>{
  if(!(source instanceof THREE.Mesh)||source.name==='curled-stem'||source.name==='fuse-knot')return [];
  source.updateMatrix();
  const mesh=new THREE.InstancedMesh(source.geometry,source.material,TOY_CAP);
  mesh.name='flying-powder-'+source.name;mesh.count=0;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow=source.castShadow;mesh.receiveShadow=source.receiveShadow;mesh.frustumCulled=false;
  return [{mesh,local:source.matrix.clone()}];
 });
}
function getKit(team:Team,rig:Map<string,Part>){
 let template=kits.get(team);
 if(!template){
  const {root,mounts,socket,prop}=createPowderJuggler(team);
  for(const mount of mounts.values())for(const ch of [...mount.children])if(bodyNames.has(ch.name)){const mesh=ch as THREE.Mesh<THREE.BufferGeometry,THREE.Material>;mount.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();}
  socket.removeFromParent();prop.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();o.material.dispose();}});bakePowderGarments(mounts);kits.set(team,root);template=root;
 }
 const root=template.clone(),toy=toyTemplate.clone();
 toy.visible=false;root.add(toy);
 const mounts=root.children.filter(o=>o.name.startsWith('mount:'));
 // Casts have fixed nominal garment meshes but the physical head, limbs
 // and shoes vary per fighter. Fit once before the kit's first frame.
 for(const mount of mounts){
  const name=mount.name.slice(6),size=rig.get(name)?.def.size,base=nominal.get(name);
  if(size&&base)mount.scale.set(size.x/base[0],size.y/base[1],size.z/base[2]);
 }
 return {root,toy,mounts,rig};
}
export function powderGhost(){return createPowderJuggler('red').root;}
export class PowderVisuals{
 readonly root=new THREE.Group();
 private readonly characters=new THREE.Group();
 private readonly projectiles=new THREE.Group();
 private readonly cord=fuseBatch('flying-powder-cord',stemGeometry,cordMaterial,TOY_CAP*STEM_STEPS);
 private readonly ember=fuseBatch('flying-powder-ember',emberGeometry,emberMaterial,TOY_CAP);
 private readonly flightPose=new THREE.Object3D();
 private readonly fusePose=new THREE.Object3D();
 private readonly fuseEnd=new THREE.Vector3();
 private readonly fuseDirection=new THREE.Vector3();
 private readonly flight=new THREE.Group();
 private readonly batches=makeFlightBatches();
 private readonly instance=new THREE.Matrix4();
 private readonly effects=new THREE.Group();
 private readonly units=new Map<number,ReturnType<typeof getKit>>();

 private arenaLab:RagdollLab|null=null;
 readonly blast=new LogTrapBlastFX(true,(x,z)=>this.arenaLab?.groundHeight(x,z)??0);
 private state:PowderJugglerCombat|null=null;
 constructor(){
  this.flight.add(...this.batches.map(x=>x.mesh));
  this.root.add(this.characters,this.flight,this.projectiles,this.effects);
  this.projectiles.add(this.cord,this.ember);
  this.effects.add(this.blast.group);
 }
 burst(lab:RagdollLab,p:V,velocity:V){
  this.arenaLab=lab;
  if(this.blast.emit({kind:'blast',point:p,strength:.90,velocity}))this.blast.update(1/120);
 }
 stepEffects(dt:number){this.blast.update(dt);}
 clothingSurfaces(part:Part){
  const kit=this.units.get(part.unit);
  if(!kit||this.state?.units.get(part.unit)?.rig.get(part.def.name)!==part)return [];
  return mountClothingSurfaces(kit.mounts.find(o=>o.name==='mount:'+part.def.name));
 }
 sync(lab:RagdollLab,state:PowderJugglerCombat|null,alpha:number){
  if(this.state!==state){
   this.state=state;this.units.clear();this.characters.clear();this.cord.count=this.ember.count=0;
   for(const {mesh} of this.batches)mesh.count=0;
   this.blast.clear();this.arenaLab=lab;
  }
  if(!state)return;
  for(const [i,kit] of this.units)if(!state.units.has(i)){kit.root.removeFromParent();this.units.delete(i);}
  for(const [i,s] of state.units){
   let kit=this.units.get(i);if(!kit||kit.rig!==s.rig){kit?.root.removeFromParent();kit=getKit(lab.team(i)??'red',s.rig);this.units.set(i,kit);this.characters.add(kit.root);}
   for(const obj of kit.mounts){const part=s.rig.get(obj.name.slice(6));if(!part)continue;
    obj.position.copy(part.previous.p).lerp(part.current.p,alpha);
    interpolateRotation(obj.quaternion,part.previous.q,part.current.q,alpha,quat);
   }
   kit.toy.visible=s.wind>0&&s.rig.size>0;
   if(kit.toy.visible)kit.toy.position.copy(state.handPoint(i));
  }
  const count=state.toys.length;
  if(count>TOY_CAP)throw Error('Powder visual pool exceeds the physics cap');
  let cords=0,embers=0;
  for(const [index,t] of state.toys.entries()){
   const flight=this.flightPose,pose=this.fusePose;
   flight.position.copy(t.previous.p).lerp(t.current.p,alpha);
   interpolateRotation(flight.quaternion,t.previous.q,t.current.q,alpha,quat);
   flight.updateMatrix();
   for(const {mesh:batch,local} of this.batches)batch.setMatrixAt(index,this.instance.multiplyMatrices(flight.matrix,local));
   const tail=t.warned?powderFuseRemaining(t.age,t.fuse,alpha)*STEM_STEPS:STEM_STEPS;
   // Cord and ember share the exact same moving endpoint in the toy frame.
   this.fuseEnd.copy(stemPoints[0]);
   for(let j=0;j<STEM_STEPS&&j<tail;j++){
    const start=stemPoints[j];
    this.fuseEnd.lerpVectors(start,stemPoints[j+1],Math.min(1,tail-j));
    const delta=this.fuseDirection.subVectors(this.fuseEnd,start);
    pose.position.lerpVectors(start,this.fuseEnd,.5);
    pose.scale.set(1,delta.length()+.002,1);
    pose.quaternion.setFromUnitVectors(stemUp,delta.normalize());pose.updateMatrix();
    this.cord.setMatrixAt(cords++,this.instance.multiplyMatrices(flight.matrix,pose.matrix));
   }
   if(t.warned){
    pose.position.copy(this.fuseEnd);pose.quaternion.identity();pose.scale.set(.90,1.15,.90);pose.updateMatrix();
    this.ember.setMatrixAt(embers++,this.instance.multiplyMatrices(flight.matrix,pose.matrix));
   }
  }
  this.cord.count=cords;this.ember.count=embers;
  if(cords)markActiveInstances(this.cord.instanceMatrix,cords);
  if(embers)markActiveInstances(this.ember.instanceMatrix,embers);
  for(const {mesh} of this.batches){
   mesh.count=count;
   if(count)markActiveInstances(mesh.instanceMatrix,count);
  }
 }
}
