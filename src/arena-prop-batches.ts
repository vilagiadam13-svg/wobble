import * as THREE from 'three';
import {markActiveInstances} from './active-instance-upload.ts';
import {MAX_PROPS} from './ragdoll.ts';

type Entry={sources:THREE.Mesh[];inView:THREE.Mesh[];batch:THREE.InstancedMesh|null;material:THREE.Material;dirty:boolean};
// Keep ordinary meshes as accurate mouse/touch raycast proxies. Draw their
// shared opaque geometry in batches without changing props or collision.
export class ArenaPropBatches{
 readonly root=new THREE.Group();
 private readonly byGeometry=new Map<THREE.BufferGeometry,Entry>();
 private readonly frustum=new THREE.Frustum();
 private readonly projection=new THREE.Matrix4();
 private readonly previousProjection=new THREE.Matrix4();
 private collected=true;private priorCull:boolean|null=null;
 moved(source:THREE.Mesh){const e=this.byGeometry.get(source.geometry);if(e){e.dirty=true;this.collected=true;}}
 begin(){this.collected=true;for(const e of this.byGeometry.values()){e.sources.length=0;e.dirty=true;}}
 instance(source:THREE.Mesh){
  source.visible=true;
  const {geometry,material}=source;
  if(Array.isArray(material)||material.transparent||material.alphaTest>0)return;
  let e=this.byGeometry.get(geometry);
  if(!e){e={sources:[],inView:[],batch:null,material,dirty:true};this.byGeometry.set(geometry,e);}
  if(e.material===material&&e.sources.length<MAX_PROPS){e.sources.push(source);e.dirty=true;this.collected=true;}
 }
 finish(camera?:THREE.Camera){
  let viewChanged=this.priorCull!==!!camera;
  if(camera){
   // Same sphere/frustum test as WebGLRenderer for the old prop meshes.
   camera.updateMatrixWorld();
   this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
   viewChanged||=!this.previousProjection.equals(this.projection);
   if(viewChanged){this.previousProjection.copy(this.projection);this.frustum.setFromProjectionMatrix(this.projection);}
  }
  if(!this.collected&&!viewChanged)return;
  this.collected=false;this.priorCull=!!camera;
  for(const [geometry,e] of this.byGeometry){
   if(!viewChanged&&!e.dirty)continue;
   e.dirty=false;
   const sources=e.inView;sources.length=0;
   for(const proxy of e.sources){
    proxy.visible=true;
    if(!camera||!proxy.frustumCulled||this.frustum.intersectsObject(proxy))sources.push(proxy);
   }
   if(sources.length<2){
    if(e.batch){e.batch.count=0;e.batch.visible=false;e.batch.removeFromParent();}
    continue;
   }
   if(!e.batch){
    e.batch=new THREE.InstancedMesh(geometry,e.material,MAX_PROPS);
    e.batch.name='batch-'+sources[0].name;
    e.batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
   }
   const b=e.batch;
   if(b.parent!==this.root)this.root.add(b);
   b.visible=true;b.count=sources.length;
   b.castShadow=sources[0].castShadow;b.receiveShadow=sources[0].receiveShadow;
   for(let i=0;i<b.count;i++){b.setMatrixAt(i,sources[i].matrix);sources[i].visible=false;}
   markActiveInstances(b.instanceMatrix,b.count);b.computeBoundingSphere();
  }
 }
}
