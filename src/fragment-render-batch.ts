import {BatchedMesh,type Scene,type Mesh} from 'three';

// Real fracture pieces have different geometry but one opaque material.
// Use WebGL multi-draw only when the device supports it. The original
// geometries remain accurate raycast/physics proxies or shadowed draws.
export class FragmentRenderBatch{
 private sources:Mesh[]=[];
 private readonly slots=new Map<Mesh,number>();
 private group:BatchedMesh|null=null;
 private active=false;
 configure(scene:Scene,sources:Mesh[],supported:boolean){
  if(this.sources.length===sources.length&&sources.every((s,i)=>s===this.sources[i]))return;
  this.show(false);
  if(this.group){scene.remove(this.group);this.group.dispose();this.group=null;}
  this.slots.clear();this.sources=sources;
  if(!supported||sources.length<3||sources.length>24)return;
  const material=sources[0].material;
  if(Array.isArray(material)||material.transparent||material.alphaTest!==0||sources.some(m=>m.material!==material||m.geometry.index))return;
  const count=sources.reduce((sum,m)=>sum+m.geometry.getAttribute('position').count,0);
  const batch=new BatchedMesh(sources.length,count,0,material);
  batch.name='arena-fragment-multidraw';batch.frustumCulled=false;batch.visible=false;
  // Three still applies each fragment's original frustum and material
  // order tests, then submits the visible ranges in a single call.
  for(const source of sources){
   const id=batch.addInstance(batch.addGeometry(source.geometry));
   batch.setMatrixAt(id,source.matrixWorld);this.slots.set(source,id);
  }
  this.group=batch;scene.add(batch);
 }
 moved(source:Mesh){
  const id=this.slots.get(source);if(id!==undefined)this.group?.setMatrixAt(id,source.matrixWorld);
 }
 show(enabled:boolean){
  const active=!!this.group&&enabled;
  if(this.active===active)return;
  this.active=active;
  if(this.group)this.group.visible=active;
  for(const m of this.sources)m.visible=!active;
 }
}
