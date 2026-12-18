import * as THREE from 'three';
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js';
import type {FleshHit} from './flesh-impact.ts';
import {interpolateRotation} from './render-pose.ts';
import type {Part,RagdollLab} from './ragdoll.ts';
import type {BloodLevel} from './sandbox-config.ts';

export const CLOTHING_STAIN_CAP=30;
const VERTICES_PER_MARK=300,MAX_VERTICES=CLOTHING_STAIN_CAP*VERTICES_PER_MARK;
export type ClothingSurface={geometry:THREE.BufferGeometry;matrix:THREE.Matrix4};
type Patch={positions:Float32Array;uv:Float32Array};
type Mark=Patch&{part:Part;age:number;life:number;kind:FleshHit['kind']};
type Frame=readonly {flesh?:FleshHit}[];

export function mountClothingSurfaces(mount:THREE.Object3D|undefined,exclude?:THREE.Object3D):ClothingSurface[]{
 if(!mount)return [];
 mount.updateWorldMatrix(true,true);
 const inverse=mount.matrixWorld.clone().invert(),surfaces:ClothingSurface[]=[];
 mount.traverse(o=>{
  if(!(o instanceof THREE.Mesh)||!o.visible)return;
  for(let p:THREE.Object3D|null=o;p&&p!==mount;p=p.parent)if(p===exclude||!p.visible)return;
  surfaces.push({geometry:o.geometry,matrix:inverse.clone().multiply(o.matrixWorld)});
 });
 return surfaces;
}

const doubleSide=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
const along=new THREE.Vector3(0,0,1);
const valid=(part:Part,lab:RagdollLab)=>lab.units[part.unit]?.get(part.def.name)===part&&!lab.sinkingUnits.has(part.unit);
const clamp=THREE.MathUtils.clamp;
const allowed=(h:FleshHit)=>h.part.def.name!=='head'&&!h.part.def.name.endsWith('hand')&&(h.kind!=='blunt'||h.damage>=16);
class ClothingProjector{
 private readonly mesh=new THREE.Mesh<THREE.BufferGeometry>(new THREE.BufferGeometry(),doubleSide);
 private readonly ray=new THREE.Raycaster();
 private readonly inverse=new THREE.Quaternion();
 private readonly local=new THREE.Vector3();
 private readonly outward=new THREE.Vector3();
 private readonly normal=new THREE.Vector3();
 private readonly center=new THREE.Vector3();
 private readonly pose=new THREE.Quaternion();
 private readonly twist=new THREE.Quaternion();
 private readonly rotation=new THREE.Euler();
 private readonly size=new THREE.Vector3();
 private readonly normalMatrix=new THREE.Matrix3();

 project(h:FleshHit,surfaces:readonly ClothingSurface[],tick:number):Patch|undefined{
  const {p,q}=h.part.current;
  this.inverse.copy(q).invert();
  this.local.copy(h.point).sub(p).applyQuaternion(this.inverse);
  this.outward.copy(h.outward).applyQuaternion(this.inverse).normalize();
  if(![...this.local,...this.outward].every(Number.isFinite)||this.outward.lengthSq()<.9)return;
  // Search outward from the solved contact, then ray back onto the rendered
  // material. This reaches clothes wider than the collider without placing
  // a flat plane in mid-air or stamping an adjacent limb.
  this.ray.set(this.center.copy(this.local).addScaledVector(this.outward,.23),this.normal.copy(this.outward).negate());
  this.ray.far=.33;
  let surface:ClothingSurface|undefined,distance=Infinity,face:THREE.Vector3|undefined;
  for(const candidate of surfaces){
   this.mesh.geometry=candidate.geometry;this.mesh.matrixWorld.copy(candidate.matrix);
   const hit=this.ray.intersectObject(this.mesh,false)[0];
   if(!hit?.face||hit.distance>=distance)continue;
   const n=hit.face.normal.clone().applyNormalMatrix(this.normalMatrix.getNormalMatrix(candidate.matrix));
   if(Math.abs(n.dot(this.outward))<.32)continue;
   surface=candidate;distance=hit.distance;face=n;
  }
  if(!surface||!face)return;
  this.center.copy(this.ray.ray.origin).addScaledVector(this.ray.ray.direction,distance);
  if(face.dot(this.outward)<0)face.negate();
  this.pose.setFromUnitVectors(along,face).multiply(this.twist.setFromAxisAngle(along,tick*.771));
  this.rotation.setFromQuaternion(this.pose);
  let width=clamp(.065+h.damage*.003,.081,.139);
  if(h.part.def.name!=='torso'&&h.part.def.name!=='pelvis')width*=.76;
  this.size.set(width*(h.kind==='blade'?1.16:1),width*(h.kind==='blade'?.68:.88),.035);
  this.mesh.geometry=surface.geometry;this.mesh.matrixWorld.copy(surface.matrix);
  const clipped=new DecalGeometry(this.mesh,this.center,this.rotation,this.size);
  const positions=clipped.getAttribute('position').array as Float32Array,uv=clipped.getAttribute('uv').array as Float32Array;
  clipped.dispose();
  if(!positions.length||positions.length/3>VERTICES_PER_MARK)return;
  return {positions,uv};
 }
}

// One bounded submission. The visible triangle patches are clipped once on a
// hit, then reposed with the same interpolation as the garment every frame.
export class BloodClothing{
 readonly mesh:THREE.Mesh;
 private readonly positions=new THREE.BufferAttribute(new Float32Array(MAX_VERTICES*3),3).setUsage(THREE.DynamicDrawUsage);
 private readonly uv=new THREE.BufferAttribute(new Float32Array(MAX_VERTICES*2),2).setUsage(THREE.DynamicDrawUsage);
 private readonly opacity=new THREE.BufferAttribute(new Float32Array(MAX_VERTICES),1).setUsage(THREE.DynamicDrawUsage);
 private readonly marks:Mark[]=[];
 private readonly projector=new ClothingProjector();
 private assigned=new WeakMap<Part,number>();
 private readonly point=new THREE.Vector3();
 private readonly position=new THREE.Vector3();
 private readonly pose=new THREE.Quaternion();
 private readonly nextQ=new THREE.Quaternion();
 private recentTick=-1;
 get active(){return this.marks.length;}
 constructor(){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',this.positions);g.setAttribute('uv',this.uv);g.setAttribute('stainOpacity',this.opacity);g.setDrawRange(0,0);
  const material=new THREE.MeshBasicMaterial({color:0x68232b,transparent:true,side:THREE.DoubleSide,forceSinglePass:true,
   depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  material.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float stainOpacity; varying float vStainOpacity; varying vec2 vStainUV;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvStainOpacity=stainOpacity; vStainUV=uv;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vStainOpacity; varying vec2 vStainUV;')
    .replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=vStainUV*2.0-1.0; p.y+=0.19*p.x; p.x+=0.041;
      float angle=atan(p.y,p.x+0.00001);
      float edge=0.65+0.103*sin(angle*3.0+1.4)+0.085*sin(angle*5.0-0.8);
      float core=1.0-smoothstep(edge-0.14,edge,length(p*vec2(0.94,1.14)));
      float dotA=1.0-smoothstep(0.064,0.12,length(p-vec2(0.73,0.22)));
      diffuseColor.a*=vStainOpacity*max(core,dotA*0.68);
      if(diffuseColor.a<0.014)discard;`);
  };
  material.customProgramCacheKey=()=> 'wobble-clothing-blood-1';
  this.mesh=new THREE.Mesh(g,material);this.mesh.name='blood-clothing-stains';this.mesh.visible=false;this.mesh.frustumCulled=false;this.mesh.renderOrder=2;
 }
 clear(){this.marks.length=0;this.assigned=new WeakMap();this.recentTick=-1;this.mesh.geometry.setDrawRange(0,0);this.mesh.visible=false;}
 advance(lab:RagdollLab,dt:number){
  let live=0;
  for(const mark of this.marks){
   mark.age+=dt;
   if(mark.age<mark.life&&valid(mark.part,lab))this.marks[live++]=mark;
  }
  this.marks.length=live;
  if(!live){this.mesh.geometry.setDrawRange(0,0);this.mesh.visible=false;}
 }
 emitFrame(lab:RagdollLab,tick:number,hits:Frame,level:BloodLevel,surfaces:(part:Part)=>ClothingSurface[],reducedMotion=false){
  if(level==='off'||tick===this.recentTick)return;
  this.recentTick=tick;
  const restrained=level==='low'||reducedMotion,cap=restrained?16:CLOTHING_STAIN_CAP;
  if(this.marks.length>cap)this.marks.splice(0,this.marks.length-cap);
  let budget=restrained?1:3;
  for(const {flesh:h} of hits){
   if(budget<=0)break;
   if(!h||!allowed(h)||!valid(h.part,lab))continue;
   const last=this.assigned.get(h.part);
   if(last!==undefined&&tick>=last&&tick-last<24)continue;
   const forPart=this.marks.filter(m=>m.part===h.part);
   if(forPart.length>=(restrained?1:2))continue;
   budget--;
   const patch=this.projector.project(h,surfaces(h.part),tick);
   if(!patch)continue;
   this.assigned.set(h.part,tick);
   if(this.marks.length>=cap)this.marks.shift();
   this.marks.push({...patch,part:h.part,kind:h.kind,age:0,life:restrained?9:15});
  }
 }
 sync(lab:RagdollLab,alpha:number){
  if(!this.marks.length)return;
  let v=0;
  for(const m of this.marks){
   if(!valid(m.part,lab))continue;
   const {previous:a,current:b}=m.part;
   this.position.copy(a.p).lerp(b.p,alpha);
   interpolateRotation(this.pose,a.q,b.q,alpha,this.nextQ);
   const opacity=(m.kind==='blunt'?.57:.82)*clamp((m.life-m.age)/3.2,0,1);
   for(let i=0;i<m.positions.length;i+=3){
    this.point.fromArray(m.positions,i).applyQuaternion(this.pose).add(this.position);
    this.positions.setXYZ(v,this.point.x,this.point.y,this.point.z);
    const j=i/3*2;this.uv.setXY(v,m.uv[j],m.uv[j+1]);this.opacity.setX(v++,opacity);
   }
  }
  this.mesh.geometry.setDrawRange(0,v);this.mesh.visible=v>0;
  if(v)for(const a of [this.positions,this.uv,this.opacity]){
   a.clearUpdateRanges();a.addUpdateRange(0,v*a.itemSize);a.needsUpdate=true;
  }
 }
}
