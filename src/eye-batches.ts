import * as THREE from 'three';
import type {WobblerEyes} from './wobbler-eyes.ts';

// Only globe and lid meshes have orthogonal scaled local axes. Pupils
// rotate inside the nonuniformly scaled eyeball: their matrix may shear,
// so keep those on the native Mesh path (Three's instanced normal
// approximation does not support shear). Never change expression geometry.
type Batch={mesh:THREE.InstancedMesh;used:number};
export class EyeBatches{
 readonly root=new THREE.Group();
 private batches=new Map<THREE.BufferGeometry,Map<string,Batch>>();
 private hidden=new Map<THREE.Mesh,number>();
 enabled=true;
 private capacity:number;
 constructor(capacity:number){this.capacity=capacity;this.root.name='eye-batches';}
 private restore(){
  for(const [mesh,mask] of this.hidden)mesh.layers.mask=mask;
  this.hidden.clear();
 }
 sync(eyes:readonly WobblerEyes[]){
  this.restore();
  for(const variants of this.batches.values())for(const batch of variants.values()){batch.used=0;batch.mesh.count=0;batch.mesh.visible=false;}
  if(!this.enabled)return;
  for(const face of eyes){
   if(!face.root.visible)continue;
   // Actual head, personality scale, eye socket and shell transforms.
   face.root.updateMatrixWorld(true);
   for(const eye of face.eyes)for(const source of [eye.globe,eye.upper,eye.lower]){
    if(!source.visible||!source.layers.mask)continue;
    const material=source.material;
    if(!(material instanceof THREE.MeshStandardMaterial)||material.transparent||source.castShadow||source.receiveShadow)continue;
    // The WobblerEyes source uses just these two opaque material families.
    // Keep uniform material colors (no approximation/quantized palette).
    const key=[material.color.r,material.color.g,material.color.b,material.roughness,material.metalness,source.layers.mask].join(':');
    let variants=this.batches.get(source.geometry);
    if(!variants){variants=new Map();this.batches.set(source.geometry,variants);}
    let batch=variants.get(key);
    if(!batch){
     const mesh=new THREE.InstancedMesh(source.geometry,material.clone(),this.capacity);
     mesh.name='eye-shell-batch';mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;
     mesh.layers.mask=source.layers.mask;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
     batch={mesh,used:0};variants.set(key,batch);this.root.add(mesh);
    }
    if(batch.used>=this.capacity)continue; // fail open, retain source
    batch.mesh.setMatrixAt(batch.used++,source.matrixWorld);
    this.hidden.set(source,source.layers.mask);source.layers.mask=0;
   }
  }
  for(const variants of this.batches.values())for(const batch of variants.values())if(batch.used){
   batch.mesh.count=batch.used;batch.mesh.visible=true;batch.mesh.instanceMatrix.needsUpdate=true;
  }
 }
}
