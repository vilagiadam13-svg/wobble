import {Color,Frustum,InstancedMesh,Matrix4,Sphere,type Camera,type Scene} from 'three';
import {markActiveInstances} from './active-instance-upload.ts';
import type {Part,Form} from './ragdoll.ts';

type Shape=Form|'shoe';
type BodyMeshes=Record<Shape,InstancedMesh>;
const forms:Shape[]=['box','ball','capsule','cylinder','shoe'];
const MIN_CULLED=55;
const MIN_CULLED_SHARE=.34;

// A close framing can leave most of a large roster outside the camera.
// Keep the original instancers for all raycasts and for shadow casting.
// Switch only the *draw submission* to a packed copy of still-visible
// instances. Sizes, transforms, colors and the original meshes stay exact.
export class BodyFrustumBatch{
 private readonly cameraView=new Matrix4();
 private readonly previous=new Matrix4();
 private readonly frustum=new Frustum();
 private readonly sphere=new Sphere();
 private readonly matrix=new Matrix4();
 private readonly color=new Color();
 private readonly radius=new WeakMap<Part,number>();
 private readonly copied=new Map<Shape,InstancedMesh>();
 private readonly indices=new Map<Shape,number[]>(forms.map(k=>[k,[]]));
 private revision=-1;
 private system:Camera['coordinateSystem']|null=null;
 private active=false;
 private shadowPass=false;
 private readonly activeColorCounts=new Map<InstancedMesh,number>();
 private readonly colorHooks=new WeakSet<InstancedMesh>();
 restoreColorCounts(){
  if(!this.activeColorCounts.size)return;
  for(const [m,count] of this.activeColorCounts)m.count=count;
  this.activeColorCounts.clear();
 }
 private addColorHook(m:InstancedMesh){
  if(this.colorHooks.has(m))return;
  this.colorHooks.add(m);
  const before=m.onBeforeRender,after=m.onAfterRender;
  m.onBeforeRender=(...args)=>{
   before.apply(m,args);
   if(!this.active||!this.shadowPass||!m.castShadow)return;
   // This hook runs only in the main pass. The original instances cast
   // every shadow before the packed copy draws the visible color subset.
   this.activeColorCounts.set(m,m.count);m.count=0;
  };
  m.onAfterRender=(...args)=>{
   const count=this.activeColorCounts.get(m);
   if(count!==undefined){m.count=count;this.activeColorCounts.delete(m);}
   after.apply(m,args);
  };
 }
 private lastParts=0;
 get submitted(){return this.active?[...this.copied.values()].reduce((s,m)=>s+m.count,0):this.lastParts;}
 restore(source:BodyMeshes){
  this.restoreColorCounts();
  if(this.active){
   for(const k of forms){source[k].visible=true;const m=this.copied.get(k);if(m)m.visible=false;}
   this.active=false;
  }
  this.revision=-1;
 }
 sync(scene:Scene,camera:Camera,source:BodyMeshes,parts:Record<Shape,Part[]>,revision:number,near:boolean,shadows:boolean){
  let total=0;for(const k of forms)total+=source[k].count;
  this.lastParts=total;
  if(!near||total<8*15){this.restore(source);return;}
  this.cameraView.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  if(this.revision===revision&&this.shadowPass===shadows&&this.system===camera.coordinateSystem&&this.previous.equals(this.cameraView))return;
  this.revision=revision;this.shadowPass=shadows;this.system=camera.coordinateSystem;this.previous.copy(this.cameraView);
  this.frustum.setFromProjectionMatrix(this.cameraView,camera.coordinateSystem);
  let kept=0;
  for(const k of forms){
   const selected=this.indices.get(k)!,m=source[k],a=m.instanceMatrix.array;
   selected.length=0;
   for(let i=0;i<m.count;i++){
    const p=parts[k][i],d=p.def.size,base=i*16;
    let r=this.radius.get(p);
    if(r===undefined){r=Math.hypot(d.x,d.y,d.z)*.5+.003;this.radius.set(p,r);}
    this.sphere.center.set(a[base+12],a[base+13],a[base+14]);this.sphere.radius=r;
    if(this.frustum.intersectsSphere(this.sphere)){selected.push(i);kept++;}
   }
  }
  if(total-kept<Math.max(MIN_CULLED,total*MIN_CULLED_SHARE)){
   this.restore(source);this.revision=revision;return;
  }
  this.active=true;
  for(const k of forms){
   const selected=this.indices.get(k)!,from=source[k];
   from.visible=shadows&&from.castShadow;
   if(from.visible)this.addColorHook(from);
   let m=this.copied.get(k);
   if(!selected.length){if(m){m.visible=false;m.count=0;}continue;}
   if(!m){
    m=new InstancedMesh(from.geometry,from.material,from.instanceMatrix.count);
    m.name='camera-body-'+k;m.frustumCulled=false;
    m.boundingSphere=from.boundingSphere;m.receiveShadow=from.receiveShadow;
    m.renderOrder=from.renderOrder;m.instanceMatrix.setUsage(from.instanceMatrix.usage);
    this.copied.set(k,m);scene.add(m);
   }
   if(m.geometry!==from.geometry)m.geometry=from.geometry;
   m.visible=true;m.count=selected.length;
   for(let i=0;i<selected.length;i++){
    const slot=selected[i];from.getMatrixAt(slot,this.matrix);m.setMatrixAt(i,this.matrix);
    if(from.instanceColor){from.getColorAt(slot,this.color);m.setColorAt(i,this.color);}
   }
   markActiveInstances(m.instanceMatrix,m.count);
   if(m.instanceColor)markActiveInstances(m.instanceColor,m.count);
  }
 }
}
