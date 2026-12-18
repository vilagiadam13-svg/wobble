import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {BAT_SCALE,litSegments} from './thunder-bat.ts';
import {markActiveInstances} from './active-instance-upload.ts';
// Exact V2 design profiles from the approved render. Same vertices, facets,
// grip-relative origin and 4 separate core segments; no replacement asset.
const palette:Record<string,[string,number,number]>={shell:['#d7e5df',.84,.04],edge:['#8baeb5',.7,.14],grip:['#344d60',.94,0],wrap:['#415c6b',.94,0],cyan:['#45dcff',.4,.04],ceramic:['#408fba',.78,.03],recess:['#1c4d69',.77,.05]};
const groups=new Map<string,THREE.BufferGeometry[]>();
function mesh(key:string,V:number[][],F:number[][]){
 const positions:number[]=[];
 // Correct winding for outward normals, matching trimesh.fix_normals.
 let volume=0;for(const [a,b,c] of F){const p=new THREE.Vector3(...V[a]),q=new THREE.Vector3(...V[b]),r=new THREE.Vector3(...V[c]);volume+=p.dot(q.cross(r));}
 for(const tri of F){const order=volume<0?[tri[0],tri[2],tri[1]]:tri;for(const i of order)positions.push(V[i][0]*BAT_SCALE,(V[i][1]-.205)*BAT_SCALE,V[i][2]*BAT_SCALE);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();
 const a=groups.get(key)??[];a.push(g);groups.set(key,a);
}
function lathe(key:string,rings:number[][],n=10,rot=Math.PI/10){
 const V=rings.flatMap(([y,r])=>Array.from({length:n},(_,i)=>{const a=rot+i*2*Math.PI/n;return [r*Math.sin(a),y,r*Math.cos(a)];}));
 const F:number[][]=[];
 for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n;F.push([a,b,b+n],[a,b+n,a+n]);}
 for(let i=1;i<n-1;i++){const a=(rings.length-1)*n;F.push([0,i+1,i],[a,a+i,a+i+1]);}mesh(key,V,F);
}
lathe('shell',[[0,.046],[.014,.059],[.044,.059],[.064,.046]],12);
lathe('grip',[[.045,.044],[.065,.048],[.30,.044],[.365,.048],[.385,.044]],12);
for(let i=0;i<7;i++){const y=.078+i*.039;lathe('wrap',[[y,.048],[y+.006,.050],[y+.027,.049],[y+.031,.047]],12);}
lathe('shell',[[.36,.046],[.405,.051],[.48,.054],[.57,.064],[.66,.077],[.70,.088],[.735,.080]]);
lathe('edge',[[.692,.082],[.722,.088],[.753,.073],[.778,.060]]);
lathe('recess',[[.739,.052],[.79,.055],[1.205,.055],[1.23,.063]],8);
for(let i=0;i<4;i++){const y=.766+i*.108;lathe('charge'+i,[[y,.054],[y+.012,.066],[y+.086,.066],[y+.101,.054]],8,Math.PI/8);}
for(let i=0;i<3;i++){
 const a=Math.PI/2+i*2*Math.PI/3,rings=[[.716,.078,.018],[.76,.086,.016],[.84,.089,.011],[1.06,.094,.011],[1.19,.100,.017],[1.245,.097,.022]],V:number[][]=[],F:number[][]=[];
 for(const [y,r,w] of rings)for(const [x,z] of [[-w,0],[-w*.8,.012],[w*.8,.012],[w,0],[w*.72,-.012],[-w*.72,-.012]])V.push([Math.sin(a)*(r+z)+Math.cos(a)*x,y,Math.cos(a)*(r+z)-Math.sin(a)*x]);
 for(let j=0;j<rings.length-1;j++)for(let k=0;k<6;k++){const x=j*6+k,z=j*6+(k+1)%6;F.push([x,z,z+6],[x,z+6,x+6]);}
 for(let k=1;k<5;k++){const last=(rings.length-1)*6;F.push([0,k+1,k],[last,last+k,last+k+1]);}mesh('shell',V,F);
}
lathe('edge',[[1.18,.063],[1.213,.086],[1.242,.10],[1.275,.102]]);
lathe('shell',[[1.25,.100],[1.32,.104],[1.48,.104],[1.57,.097],[1.624,.078],[1.64,.054]]);
lathe('ceramic',[[1.468,.104],[1.475,.105],[1.499,.103],[1.508,.102]]);
lathe('edge',[[1.618,.069],[1.64,.055],[1.65,.042]]);
lathe('tip',[[1.646,.035],[1.656,.035],[1.662,.025]],8);
const shapes=[...groups].map(([key,gs])=>({key,geo:mergeGeometries(gs)!}));
for(const gs of groups.values())for(const g of gs)g.dispose();groups.clear();
 // The fixed shell palette never changes. Keep mutable charge and tip materials per weapon.
const staticMaterials=new Map<string,THREE.MeshStandardMaterial>();
function batMaterial(key:string,glowing:boolean){
 const cached=glowing?undefined:staticMaterials.get(key);if(cached)return cached;
 const [color,roughness,metalness]=palette[glowing?'cyan':key];
 const material=new THREE.MeshStandardMaterial({color,roughness,metalness,flatShading:true,emissive:glowing?0x45dcff:0x000000,emissiveIntensity:glowing?1.35:0});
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
 return {group,update(charge:number){for(let i=0;i<4;i++){const on=i<litSegments(charge);charges[i].color.setHex(on?0x45dcff:0x1c4d69);charges[i].emissiveIntensity=on?1.35:0;}if(tip)tip.emissiveIntensity=charge>=1?1.8:0;}};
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
