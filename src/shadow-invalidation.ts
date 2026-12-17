import * as THREE from 'three';

// Exact, conservative cache for this scene's single fixed directional sun.
// Called after WebGLRenderer updates world matrices, before shadow rendering.
// Never quantize motion, infer rest from physics, or alter shadow resolution.
type Caster={
 geometry:THREE.BufferGeometry;position:THREE.BufferAttribute|THREE.InterleavedBufferAttribute;positionVersion:number;
 index:THREE.BufferAttribute|null;indexVersion:number;material:THREE.Material;
 side:THREE.Side;shadowSide:THREE.Side|null;wireframe:boolean;drawStart:number;drawCount:number;
 matrix:Float64Array;instances:Float32Array|null;count:number;seen:number;
};
const version=(a:THREE.BufferAttribute|THREE.InterleavedBufferAttribute)=>a instanceof THREE.InterleavedBufferAttribute?a.data.version:a.version;
const equal=(a:ArrayLike<number>,b:ArrayLike<number>,n:number)=>{for(let i=0;i<n;i++)if(a[i]!==b[i])return false;return true;};

export class ShadowInvalidation{
 private casters=new Map<THREE.Mesh,Caster>();
 private frame=0;private valid=false;private layers=-1;
 invalidate(){this.valid=false;this.casters.clear();}
 changed(scene:THREE.Scene,camera:THREE.Camera):boolean{
  const stamp=++this.frame;
  let dirty=!this.valid||this.layers!==camera.layers.mask,unsupported=false;
  this.layers=camera.layers.mask;
  // Visible hierarchy matters: hidden weapon groups, detached debris and
  // the lashing-to-snapped-rope transition all change the caster set.
  scene.traverseVisible(o=>{
   // Lights cast illumination/shadows, but are not rendered depth geometry.
   if(unsupported||o instanceof THREE.Light||!o.castShadow||!o.layers.test(camera.layers))return;
   if(!(o instanceof THREE.Mesh)||o instanceof THREE.SkinnedMesh||o instanceof THREE.BatchedMesh||o.customDepthMaterial||o.customDistanceMaterial){unsupported=true;return;}
   const g=o.geometry,m=o.material;
   // Unknown deforming or alpha/clipping-dependent depth shaders fail open.
   if(Array.isArray(m)||Object.keys(g.morphAttributes).length||!(m instanceof THREE.MeshStandardMaterial)||m.transparent||m.alphaTest>0||m.alphaHash||m.alphaMap||m.displacementMap||m.clippingPlanes?.length){unsupported=true;return;}
   if(!m.visible)return;
   const position=g.getAttribute('position'),index=g.index;
   if(!position){unsupported=true;return;}
   const inst=o instanceof THREE.InstancedMesh?o:null,count=inst?inst.count:0;
   if(inst&&count===0)return;
   const n=count*16,raw=inst?.instanceMatrix.array,values=raw instanceof Float32Array?raw:null;
   if(inst&&(!values||n>values.length)){unsupported=true;return;}
   const old=this.casters.get(o),pv=version(position),iv=index?.version??-1,world=o.matrixWorld.elements;
   if(old&&old.geometry===g&&old.position===position&&old.positionVersion===pv&&old.index===index&&old.indexVersion===iv&&old.material===m&&old.side===m.side&&old.shadowSide===m.shadowSide&&old.wireframe===m.wireframe&&old.drawStart===g.drawRange.start&&old.drawCount===g.drawRange.count&&old.count===count&&equal(old.matrix,world,16)&&(!inst||old.instances&&equal(old.instances,values!,n))){
    old.seen=stamp;return;
   }
   dirty=true;
   // Reuse storage as fighters move; only copy the active instance prefix.
   const matrix=old?.matrix??new Float64Array(16);matrix.set(world);
   let instances:Float32Array|null=null;
   if(inst){instances=old?.instances&&old.instances.length>=n?old.instances:new Float32Array(n);instances.set(values!.subarray(0,n));}
   this.casters.set(o,{geometry:g,position,positionVersion:pv,index,indexVersion:iv,material:m,side:m.side,shadowSide:m.shadowSide,wireframe:m.wireframe,drawStart:g.drawRange.start,drawCount:g.drawRange.count,matrix,instances,count,seen:stamp});
  });
  if(unsupported){this.invalidate();return true;}
  for(const [object,s] of this.casters)if(s.seen!==stamp){this.casters.delete(object);dirty=true;}
  this.valid=true;return dirty;
 }
}
