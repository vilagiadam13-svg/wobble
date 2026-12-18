import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createTricksterWardrobe} from '../prototypes/equipment/trickster-bruiser-geometry.mjs';
import type {Team} from './ragdoll.ts';

const fabric=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.94,flatShading:true});
const teams=['red','blue'] as const;
const geometry=new Map<Team,THREE.BufferGeometry>();
const names=['head','torso','pelvis','left upper arm','right upper arm','left forearm','right forearm','left shin','right shin','left foot','right foot'];
const mounts=new Map(names.map((name,i)=>[name,i]));
function wardrobe(team:Team){
 const previous=geometry.get(team);if(previous)return previous;
 const pieces:THREE.BufferGeometry[]=[];
 for(const [name,mount] of createTricksterWardrobe(team)){
  const index=mounts.get(name);if(index===undefined)continue;
  mount.traverse(o=>{
   if(!(o instanceof THREE.Mesh))return;
   const source=o.geometry as THREE.BufferGeometry,g=source.index?source.toNonIndexed():source.clone(),m=o.material as THREE.MeshStandardMaterial,n=g.getAttribute('position').count;
   const c=new Float32Array(n*3),tone=m.vertexColors?g.getAttribute('color'):undefined;
   for(let i=0;i<n;i++){c[i*3]=(tone?.getX(i)??1)*m.color.r;c[i*3+1]=(tone?.getY(i)??1)*m.color.g;c[i*3+2]=(tone?.getZ(i)??1)*m.color.b;}
   g.deleteAttribute('uv');g.setAttribute('color',new THREE.BufferAttribute(c,3));
   // A garment piece follows one solved rigid body. Skinning here is
   // just one draw per whole outfit, without deforming any garment.
   const indices=new Uint16Array(n*4),weights=new Float32Array(n*4);
   for(let i=0;i<n;i++){indices[i*4]=index;weights[i*4]=1;}
   g.setAttribute('skinIndex',new THREE.BufferAttribute(indices,4));
   g.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
   g.applyMatrix4(o.matrixWorld);pieces.push(g);source.dispose();m.dispose();
  });
 }
 const merged=mergeGeometries(pieces);
 for(const g of pieces)g.dispose();
 if(!merged)throw Error('Jester mount geometry layout mismatch');
 geometry.set(team,merged);return merged;
}
type Entry={mesh:THREE.SkinnedMesh; bones:THREE.Bone[];team:Team;frame:number};
export class SpringWardrobe{
 readonly root=new THREE.Group();
 private readonly rigs=new Map<number,Entry>();
 private frame=0;
 private readonly cap:number;
 constructor(cap:number){this.cap=cap;this.root.name='spring-jester-wardrobe';}
 uses(name:string){return mounts.has(name);}
 begin(){this.frame++;}
 push(team:Team,unit:number,name:string,p:THREE.Vector3,q:THREE.Quaternion){
  const mount=mounts.get(name);if(mount===undefined)return;
  let kit=this.rigs.get(unit);
  if(!kit||kit.team!==team){
   if(!kit&&this.rigs.size>=this.cap)return;
   if(kit){kit.mesh.removeFromParent();kit.mesh.skeleton.dispose();}
   const bones=names.map(name=>{const bone=new THREE.Bone();bone.name='jester-'+name;return bone;});
   const mesh=new THREE.SkinnedMesh(wardrobe(team),fabric);
   mesh.name='spring-jester-'+team;
   mesh.add(...bones);mesh.bind(new THREE.Skeleton(bones));mesh.frustumCulled=false;mesh.receiveShadow=true;
   this.root.add(mesh);kit={mesh,bones,team,frame:this.frame};this.rigs.set(unit,kit);
  }
  kit.frame=this.frame;
  kit.bones[mount].position.copy(p);kit.bones[mount].quaternion.copy(q);
 }
 finish(){
  for(const [unit,kit] of this.rigs)if(kit.frame!==this.frame){
   kit.mesh.removeFromParent();kit.mesh.skeleton.dispose();this.rigs.delete(unit);
  }
 }
}
