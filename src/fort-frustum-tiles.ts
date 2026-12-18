import * as THREE from 'three';

type Tile={indices:Uint32Array;bounds:THREE.Box3};
// Reuse one submission, not a draw per tile. Near views with substantial
// off-screen scenery select an index prefix of the original immutable
// vertex stream and upload it only when the visible cell set changes.
const CELL=12,MAX_CLOSE_CAMERA_SQ=48**2,MIN_SAVED_TRIANGLES=12000,MIN_SAVED_FRACTION=.35;

export class FortFrustumTiles {
 readonly mesh:THREE.Mesh;
 private readonly full:THREE.Mesh;
 private tiles:Tile[]|null=null;
 private readonly pv=new THREE.Matrix4();
 private readonly previous=new THREE.Matrix4();
 private readonly frustum=new THREE.Frustum();
 private previousSystem:THREE.CoordinateSystem|null=null;
 private previousShadowPass=false;
 private colorRangeSaved=false;
 private rangeStart=0;
 private rangeCount=Infinity;
 private shadowOnly=false;
 private readonly supportsColorOnly: boolean;
 private readonly visible:number[]=[];
 private readonly submitted:number[]=[];
 private readonly total:number;
 private index:THREE.BufferAttribute|null=null;
 private active=false;
 private readonly minSaved:number;
 get activeTiles(){return this.active?this.submitted.length:0;}
 constructor(full:THREE.Mesh,meshName='timber-static-visible-triangles',minSaved=MIN_SAVED_TRIANGLES){
  this.full=full;this.minSaved=minSaved;this.supportsColorOnly=full.castShadow;
  const source=full.geometry,position=source.getAttribute('position');
  if(source.index||position.count%3)throw new Error('Timber tiles require the original triangle stream');
  this.total=position.count/3;
  const geometry=new THREE.BufferGeometry();
  for(const [name,attribute] of Object.entries(source.attributes))geometry.setAttribute(name,attribute);
  geometry.setDrawRange(0,0);
  this.mesh=new THREE.Mesh(geometry,full.material);
  this.mesh.name=meshName;this.mesh.receiveShadow=full.receiveShadow;this.mesh.castShadow=false;this.mesh.visible=false;this.mesh.frustumCulled=false;
  if(this.supportsColorOnly){
   const before=full.onBeforeRender,after=full.onAfterRender;
   full.onBeforeRender=(...args)=>{
    before.apply(full,args);
    if(!this.shadowOnly)return;
    const g=full.geometry;
    this.rangeStart=g.drawRange.start;this.rangeCount=g.drawRange.count;this.colorRangeSaved=true;
    // Three calls this on the color pass, separately from onBeforeShadow.
    // The full caster is still visible and untouched during the depth pass.
    g.setDrawRange(g.attributes.position.count+1,0);
   };
   full.onAfterRender=(...args)=>{this.restoreColorRange();after.apply(full,args);};
  }
 }
 private prepare(){
  if(this.tiles&&this.index)return {tiles:this.tiles,index:this.index};
  const position=this.full.geometry.getAttribute('position');
  const bins=new Map<string,{indices:number[];bounds:THREE.Box3}>();
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  for(let i=0;i<position.count;i+=3){
   a.fromBufferAttribute(position,i);b.fromBufferAttribute(position,i+1);c.fromBufferAttribute(position,i+2);
   const key=Math.floor((a.x+b.x+c.x)/(3*CELL))+','+Math.floor((a.z+b.z+c.z)/(3*CELL));
   let bin=bins.get(key);
   if(!bin){bin={indices:[],bounds:new THREE.Box3()};bins.set(key,bin);}
   bin.indices.push(i,i+1,i+2);bin.bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c);
  }
  const tiles=Array.from(bins.values(),({indices,bounds})=>({indices:new Uint32Array(indices),bounds}));
  const index=new THREE.BufferAttribute(new Uint32Array(position.count),1).setUsage(THREE.DynamicDrawUsage);
  this.mesh.geometry.setIndex(index);
  this.tiles=tiles;this.index=index;return {tiles,index};
 }
 restoreColorRange(){
  if(!this.colorRangeSaved)return;
  this.full.geometry.setDrawRange(this.rangeStart,this.rangeCount);this.colorRangeSaved=false;
 }
 restore(){
  this.restoreColorRange();this.shadowOnly=false;
  this.active=false;this.mesh.visible=false;this.mesh.removeFromParent();this.full.visible=true;this.previousSystem=null;
 }
 sync(camera:THREE.Camera,shadows:boolean){
  camera.updateMatrixWorld();
  const e=camera.matrixWorld.elements,far=e[12]**2+e[13]**2+e[14]**2>MAX_CLOSE_CAMERA_SQ;
  const keepCaster=shadows&&this.full.castShadow;
  if(far||keepCaster&&!this.supportsColorOnly){
   // Force a fresh close-view choice without reallocating on return.
   this.restore();
   return;
  }
  this.pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  if(this.previousSystem===camera.coordinateSystem&&this.previousShadowPass===keepCaster&&this.previous.equals(this.pv))return;
  this.previous.copy(this.pv);this.previousSystem=camera.coordinateSystem;this.previousShadowPass=keepCaster;
  this.frustum.setFromProjectionMatrix(this.pv,camera.coordinateSystem);
  if(!this.frustum.intersectsObject(this.full)){
   this.active=false;this.shadowOnly=false;this.mesh.visible=false;this.mesh.removeFromParent();this.full.visible=true;return;
  }
  const {tiles,index}=this.prepare();
  const visible=this.visible;
  visible.length=0;let indices=0;
  for(let i=0;i<tiles.length;i++){
   const t=tiles[i];
   // Real tile bounds conservatively enclose the entire triangle.
   if(this.frustum.intersectsBox(t.bounds)){visible.push(i);indices+=t.indices.length;}
  }
  const saved=this.total-indices/3;
  const use=saved>=Math.max(this.minSaved,this.total*MIN_SAVED_FRACTION);
  this.active=use;this.shadowOnly=use&&keepCaster;this.mesh.visible=use&&indices>0;this.full.visible=!use||keepCaster;
  if(this.mesh.visible){const parent=this.full.parent;if(parent&&this.mesh.parent!==parent)parent.add(this.mesh);}
  else this.mesh.removeFromParent();
  if(!use||visible.length===this.submitted.length&&visible.every((id,i)=>id===this.submitted[i]))return;
  this.submitted.length=0;let offset=0;
  for(const id of visible){
   const tile=tiles[id];(index.array as Uint32Array).set(tile.indices,offset);
   offset+=tile.indices.length;this.submitted.push(id);
  }
  this.mesh.geometry.setDrawRange(0,offset);
  index.clearUpdateRanges();
  if(offset){index.addUpdateRange(0,offset);index.needsUpdate=true;}
 }
}
