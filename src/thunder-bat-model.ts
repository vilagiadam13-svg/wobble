import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {BAT_SCALE,litSegments} from './thunder-bat.ts';
import {markActiveInstances} from './active-instance-upload.ts';
// Original simplified eight-facet art from the studio V2 workshop
// (7c8d2ce3, makeSimplifiedBat). Same local grip bind and four charge cells.
// Play uses the recovered geometry; collision and force stay in thunder-bat.
const palette:Record<string,[number,number]>={shell:[0x8e6947,.88],edge:[0x707b7a,.88],grip:[0x684d3c,.88],recess:[0x435356,.88],cyan:[0x45dcff,.55]};
const groups=new Map<string,THREE.BufferGeometry[]>();
function lathe(key:string,rings:number[][]){
 const indexed=new THREE.LatheGeometry(rings.map(([y,r])=>new THREE.Vector2(r*BAT_SCALE,(y-.205)*BAT_SCALE)),8);
 const g=indexed.toNonIndexed();indexed.dispose();g.deleteAttribute('uv');
 const parts=groups.get(key)??[];parts.push(g);groups.set(key,parts);
}
lathe('shell',[[0,0],[0,.055],[.05,.055],[.08,.044],[.38,.049],[.54,.065],[.73,.085],[.76,0]]);
lathe('grip',[[.05,.048],[.37,.048]]);
lathe('edge',[[.68,.083],[.74,.088],[.78,.074]]);
lathe('recess',[[.74,.057],[1.24,.057]]);
for(let i=0;i<4;i++){const y=.766+i*.108;lathe('charge'+i,[[y,.058],[y+.008,.069],[y+.086,.069],[y+.101,.058]]);}
lathe('edge',[[1.18,.072],[1.25,.103],[1.54,.103],[1.64,.056],[1.65,0]]);
lathe('tip',[[1.64,.035],[1.656,.035],[1.662,.025],[1.662,0]]);
const shapes=[...groups].map(([key,gs])=>({key,geo:mergeGeometries(gs)!}));
for(const gs of groups.values())for(const g of gs)g.dispose();groups.clear();
// Only fixed materials are shared. Each bat still owns its actual charge.
const staticMaterials=new Map<string,THREE.MeshStandardMaterial>();
function batMaterial(key:string,glowing:boolean){
 const cached=glowing?undefined:staticMaterials.get(key);if(cached)return cached;
 const [color,roughness]=palette[glowing?'cyan':key];
 const material=new THREE.MeshStandardMaterial({color,roughness,metalness:0,flatShading:true,emissive:glowing?0x45dcff:0x000000,emissiveIntensity:glowing?1.35:0});
 if(!glowing)staticMaterials.set(key,material);
 return material;
}
export function makeThunderBat(){
 const group=new THREE.Group(),charges:THREE.MeshStandardMaterial[]=[];let tip:THREE.MeshStandardMaterial|null=null;
 for(const {key,geo} of shapes){
  const glowing=key.startsWith('charge')||key==='tip',mat=batMaterial(key,glowing);
  const m=new THREE.Mesh(geo,mat);m.name=key;m.castShadow=true;group.add(m);
  if(key.startsWith('charge'))charges[Number(key.slice(6))]=mat;if(key==='tip')tip=mat;
 }
 const model={group,update(charge:number){for(let i=0;i<4;i++){const on=i<litSegments(charge);charges[i].color.setHex(on?0x45dcff:0x294c55);charges[i].emissiveIntensity=on?1.35:0;}if(tip)tip.emissiveIntensity=charge>=1?1.8:0;}};
 model.update(1);return model;
}

// Bat shells are immutable, unlike their charge segments. Original
// geometry remains available to the existing weapon picking ray.
type ShellBucket={draw:THREE.InstancedMesh;last:Float64Array;n:number;changed:boolean};
export class ThunderShellBatch{
 readonly root=new THREE.Group();
 private readonly parts=new Map<string,ShellBucket>();
 private readonly bats:ReturnType<typeof makeThunderBat>[]=[];
 private readonly pv=new THREE.Matrix4();
 private readonly frustum=new THREE.Frustum();private lastShadows:boolean|null=null;
 constructor(maxBats:number){
  this.root.name='thunder-shell-batches';
  for(const {key,geo} of shapes){
   if(key.startsWith('charge')||key==='tip')continue;
   const draw=new THREE.InstancedMesh(geo,batMaterial(key,false),maxBats);
   draw.name='thunder-shell-batch:'+key;
   draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
   draw.count=0;draw.visible=false;draw.castShadow=true;draw.frustumCulled=false;
   this.parts.set(key,{draw,last:new Float64Array(maxBats*16).fill(NaN),n:0,changed:false});
   this.root.add(draw);
  }
 }
 register(bat:ReturnType<typeof makeThunderBat>){
  this.bats.push(bat);
 }
 sync(camera:THREE.Camera,shadows:boolean){
  if(this.lastShadows!==shadows){
   this.lastShadows=shadows;
   // Keep the original shadow render/silhouette when the optional sun
   // shadow pass is enabled; batch only the ordinary no-shadow path.
   for(const bat of this.bats)for(const object of bat.group.children)if(this.parts.has(object.name))object.visible=shadows;
   if(shadows)for(const b of this.parts.values()){b.draw.count=0;b.draw.visible=false;}
  }
  if(shadows)return;
  this.pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  this.frustum.setFromProjectionMatrix(this.pv,camera.coordinateSystem);
  for(const item of this.parts.values()){item.n=0;item.changed=false;}
  for(const bat of this.bats)if(bat.group.visible)for(const object of bat.group.children){
   const b=this.parts.get(object.name);if(!b||!(object instanceof THREE.Mesh))continue;
   if(!this.frustum.intersectsObject(object))continue;
   const matrix=object.matrixWorld,slot=b.n++,at=slot*16;
   let equal=true;
   for(let j=0;j<16;j++)if(b.last[at+j]!==matrix.elements[j]){equal=false;break;}
   if(equal)continue;
   b.last.set(matrix.elements,at);b.draw.setMatrixAt(slot,matrix);b.changed=true;
  }
  for(const b of this.parts.values()){
   b.draw.count=b.n;b.draw.visible=b.n>0;
   if(b.changed)markActiveInstances(b.draw.instanceMatrix,b.n);
  }
 }
}
