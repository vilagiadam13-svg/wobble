import * as THREE from 'three';
import {markActiveInstances} from './active-instance-upload.ts';
import {faceExpression,type Face} from './personality.ts';
const white=new THREE.MeshStandardMaterial({color:0xfff5dc,roughness:.8});
const dark=new THREE.MeshStandardMaterial({color:0x343b3c,roughness:.75});
const globe=new THREE.SphereGeometry(1,24,16);
const STEPS=32;
// Shared curved shell segments. The aperture changes, not the eyeball shape.
// The pupil is a spherical surface patch, so it cannot poke through a lid.
const lids=new Map<number,[THREE.BufferGeometry,THREE.BufferGeometry]>();
export function lidGeometry(open:number){
 const index=Math.max(0,Math.min(STEPS,Math.round(open*STEPS)));
 let pair=lids.get(index);if(pair)return pair;
 const t=index/STEPS,upper=Math.acos(-.15+1.15*t),lower=Math.acos(-.15-.85*t);
 pair=[new THREE.SphereGeometry(1.075,24,12,0,Math.PI*2,0,upper),new THREE.SphereGeometry(1.075,24,12,0,Math.PI*2,lower,Math.PI-lower)];
 lids.set(index,pair);return pair;
}
const pupils=new Map<number,THREE.BufferGeometry>();
function pupilPatch(index:number){
 return new THREE.SphereGeometry(1.025,20,8,0,Math.PI*2,0,.445*index/20).rotateX(Math.PI/2);
}
function pupilGeometry(size:number){
 const index=Math.round(size*20);let g=pupils.get(index);if(!g){g=pupilPatch(index);pupils.set(index,g);}return g;
}
type Eye={root:THREE.Group;globe:THREE.Mesh;pupil:THREE.Mesh;upper:THREE.Mesh;lower:THREE.Mesh};
export class WobblerEyes{
 readonly root=new THREE.Group();
 readonly eyes:Eye[]=[];
 private upperMaterial=new THREE.MeshStandardMaterial({roughness:.72});
 private lowerMaterial=new THREE.MeshStandardMaterial({roughness:.72});
 private gaze=new THREE.Vector3();private forward=new THREE.Vector3(0,0,1);
 constructor(){
  for(const x of [-.098,.098]){
   const root=new THREE.Group();root.position.set(x,.045,.222);
   const eye=new THREE.Group();eye.scale.set(.078,.093,.041);root.add(eye);
   const eyeball=new THREE.Mesh(globe,white),pupil=new THREE.Mesh(pupilGeometry(1),dark);
   const [u,l]=lidGeometry(1),upper=new THREE.Mesh(u,this.upperMaterial),lower=new THREE.Mesh(l,this.lowerMaterial);
   upper.visible=lower.visible=false;eye.add(eyeball,pupil,upper,lower);this.root.add(root);
   this.eyes.push({root,globe:eyeball,pupil,upper,lower});
  }this.root.visible=false;
 }
 update(face:Face,skin:THREE.Color){
  this.upperMaterial.color.copy(skin);this.lowerMaterial.color.copy(skin).multiplyScalar(.95);
  const expression=faceExpression(face),look=expression.look;
  this.gaze.set(look.x*.43,look.y*.34,1).normalize();
  for(let k=0;k<2;k++){
   const e=this.eyes[k],size=face.style.eyes[k],open=expression.open[k];
   e.root.scale.setScalar(size);
   e.pupil.geometry=pupilGeometry(face.style.pupils[k]);e.pupil.quaternion.setFromUnitVectors(this.forward,this.gaze);
   const [upper,lower]=lidGeometry(open);e.upper.geometry=upper;e.lower.geometry=lower;
   e.upper.visible=e.lower.visible=open<.985;
  }
 }
}

// The solid whites share geometry and material; pupils and eyelids stay
// separate to preserve gaze, curved poses and character skin shading.
export class WobblerEyeWhiteBatch{
 readonly mesh:THREE.InstancedMesh;
 private readonly entries:WobblerEyes[]=[];
 private readonly pv=new THREE.Matrix4();
 private readonly frustum=new THREE.Frustum();
 private readonly last:Float64Array;
 constructor(maxEyes:number){
  this.mesh=new THREE.InstancedMesh(globe,white,maxEyes);
  this.mesh.name='wobbler-eye-white-batch';
  this.mesh.count=0;this.mesh.visible=false;this.mesh.frustumCulled=false;
  this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  this.last=new Float64Array(maxEyes*16).fill(NaN);
 }
 register(wobbler:WobblerEyes){
  this.entries.push(wobbler);
  for(const eye of wobbler.eyes)eye.globe.visible=false;
 }
 // Invoked after Three updated the object's world matrices, before it
 // walks either render list. Match the old per-eye camera frustum tests.
 sync(camera:THREE.Camera){
  this.pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  this.frustum.setFromProjectionMatrix(this.pv,camera.coordinateSystem);
  let count=0,dirty=false;
  for(const wobbler of this.entries)if(wobbler.root.visible)for(const {globe} of wobbler.eyes){
   if(!globe.layers.test(camera.layers)||!this.frustum.intersectsObject(globe))continue;
   const matrix=globe.matrixWorld,at=count*16;
   let equal=true;
   for(let j=0;j<16;j++)if(this.last[at+j]!==matrix.elements[j]){equal=false;break;}
   if(!equal){this.last.set(matrix.elements,at);this.mesh.setMatrixAt(count,matrix);dirty=true;}
   count++;
  }
  this.mesh.count=count;this.mesh.visible=count>0;
  if(dirty)markActiveInstances(this.mesh.instanceMatrix,count);
 }
}

type PupilDrawBatch={
 mesh:THREE.InstancedMesh;
 normal:readonly [THREE.InstancedBufferAttribute,THREE.InstancedBufferAttribute,THREE.InstancedBufferAttribute];
 last:Float64Array;
 apertures:THREE.InstancedBufferAttribute;
 lastApertures:Float64Array;
 count:number;dirty:boolean;apertureDirty:boolean;
};

// The pupil rotates under a nonuniform eyeball scale. Its linear transform
// can have shear, so supply the exact inverse transpose rather than using
// Three's default approximated normal transform for instanced meshes.
const pupilBatchMaterial=dark.clone();
pupilBatchMaterial.onBeforeCompile=shader=>{
 const replacement=THREE.ShaderChunk.defaultnormal_vertex.replace(
  'mat3 im = mat3( instanceMatrix );\n\ttransformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );\n\ttransformedNormal = im * transformedNormal;',
  'mat3 im = mat3( instanceMatrix );\n\ttransformedNormal = mat3( pupilNormalX, pupilNormalY, pupilNormalZ ) * transformedNormal;',
 );
 // Each shape's original Float32 vertices and normals are small enough
 // for one immutable lookup table. No approximation to the gaze shape.
 shader.uniforms.pupilPatchTable={value:patchTable()};
 shader.vertexShader='attribute vec3 pupilNormalX;\nattribute vec3 pupilNormalY;\nattribute vec3 pupilNormalZ;\nattribute float pupilVertex;\nattribute float pupilAperture;\nuniform highp sampler2D pupilPatchTable;\n'+shader.vertexShader
  .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
   float pupilTableRow = 2.0 * floor(pupilAperture * (20.0 / 0.445) + 0.5);
   vec2 pupilUV = vec2(pupilVertex, (pupilTableRow + 0.5) / ${patchRowCount}.0);
   vec3 pupilPosition = texture2D(pupilPatchTable, pupilUV).xyz;
   objectNormal = texture2D(pupilPatchTable, pupilUV + vec2(0.0, 1.0 / ${patchRowCount}.0)).xyz;`)
  .replace('#include <defaultnormal_vertex>',replacement)
  .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed = pupilPosition;');
};
pupilBatchMaterial.customProgramCacheKey=()=> 'wobbler-pupil-sampled-aperture-v3';
const patchRowCount=82;
let pupilTable:THREE.DataTexture|undefined;
function patchTable(){
 if(pupilTable)return pupilTable;
 const count=pupilGeometry(1).getAttribute('position').count;
 const data=new Float32Array(count*patchRowCount*4);
 for(let index=0;index<patchRowCount/2;index++){
  const cached=pupils.get(index),geometry=cached??pupilPatch(index);
  for(const [row,key] of ['position','normal'].entries()){
   const attr=geometry.getAttribute(key);
   for(let i=0;i<count;i++){
    const at=((index*2+row)*count+i)*4;
    data[at]=attr.getX(i);data[at+1]=attr.getY(i);data[at+2]=attr.getZ(i);
   }
  }
  if(!cached)geometry.dispose();
 }
 pupilTable=new THREE.DataTexture(data,count,patchRowCount,THREE.RGBAFormat,THREE.FloatType);
 pupilTable.needsUpdate=true;return pupilTable;
}
function patchVertices(count:number){
 return new THREE.BufferAttribute(Float32Array.from({length:count},(_,i)=>(i+.5)/count),1);
}

export class WobblerPupilBatch{
 readonly root=new THREE.Group();
 private readonly entries:WobblerEyes[]=[];
 private readonly batches=new Map<THREE.BufferGeometry,PupilDrawBatch>();
 private readonly pv=new THREE.Matrix4();
 private readonly frustum=new THREE.Frustum();
 private readonly normal=new THREE.Matrix3();
 private readonly maxEyes:number;
 constructor(maxEyes:number){this.maxEyes=maxEyes;this.root.name='wobbler-pupil-batches';}
 register(wobbler:WobblerEyes){
  this.entries.push(wobbler);
  for(const eye of wobbler.eyes)eye.pupil.visible=false;
 }
 private batch():PupilDrawBatch{
  const source=pupilGeometry(1),cached=this.batches.get(source);if(cached)return cached;
  const geometry=source.clone(),mesh=new THREE.InstancedMesh(geometry,pupilBatchMaterial,this.maxEyes);
  const apertures=new THREE.InstancedBufferAttribute(new Float32Array(this.maxEyes),1);
  apertures.setUsage(THREE.DynamicDrawUsage);geometry.setAttribute('pupilAperture',apertures);
  geometry.setAttribute('pupilVertex',patchVertices(geometry.getAttribute('position').count));
  const attr=()=>new THREE.InstancedBufferAttribute(new Float32Array(this.maxEyes*3),3);
  const x=attr(),y=attr(),z=attr();
  for(const [name,attr] of [['pupilNormalX',x],['pupilNormalY',y],['pupilNormalZ',z]] as const){
   attr.setUsage(THREE.DynamicDrawUsage);geometry.setAttribute(name,attr);
  }
  mesh.name='wobbler-pupil-batch';mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.root.add(mesh);
  const b:PupilDrawBatch={mesh,normal:[x,y,z],last:new Float64Array(this.maxEyes*16).fill(NaN),
   apertures,lastApertures:new Float64Array(this.maxEyes).fill(NaN),count:0,dirty:false,apertureDirty:false};
  this.batches.set(source,b);return b;
 }
 sync(camera:THREE.Camera){
  this.pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  this.frustum.setFromProjectionMatrix(this.pv,camera.coordinateSystem);
  for(const b of this.batches.values()){b.count=0;b.dirty=false;b.apertureDirty=false;}
  for(const wobbler of this.entries)if(wobbler.root.visible)for(const {pupil} of wobbler.eyes){
   if(!pupil.layers.test(camera.layers)||!this.frustum.intersectsObject(pupil))continue;
   const b=this.batch(),matrix=pupil.matrixWorld,slot=b.count++,at=slot*16;
   const angle=(pupil.geometry as THREE.SphereGeometry).parameters.thetaLength;
   if(angle!==b.lastApertures[slot]){b.lastApertures[slot]=angle;b.apertures.setX(slot,angle);b.apertureDirty=true;}
   let equal=true;
   for(let j=0;j<16;j++)if(b.last[at+j]!==matrix.elements[j]){equal=false;break;}
   if(equal)continue;
   b.last.set(matrix.elements,at);b.mesh.setMatrixAt(slot,matrix);
   const normal=this.normal.getNormalMatrix(matrix).elements;
   for(let j=0;j<3;j++)b.normal[j].setXYZ(slot,normal[j*3],normal[j*3+1],normal[j*3+2]);
   b.dirty=true;
  }
  for(const b of this.batches.values()){
   b.mesh.count=b.count;b.mesh.visible=b.count>0;
   if(b.dirty){markActiveInstances(b.mesh.instanceMatrix,b.count);for(const n of b.normal)markActiveInstances(n,b.count);}
   if(b.apertureDirty)markActiveInstances(b.apertures,b.count);
  }
 }
}
