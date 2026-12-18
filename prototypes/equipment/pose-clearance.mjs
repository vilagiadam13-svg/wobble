import * as THREE from 'three';

// Offline fit gate, not another collision solver. Templates supply an
// intentional clothing envelope and the non-neighbor part that must stay
// clear. Connected seams, straps and palm-to-prop contact are not bugs.
// The margin tolerates contact and small sampling/rig tolerances.
const inverse=new THREE.Matrix4(),transform=new THREE.Matrix4();
const vertex=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
const ab=new THREE.Vector3(),bc=new THREE.Vector3(),ca=new THREE.Vector3(),mid=new THREE.Vector3();
const sample=p=>[+p.x.toFixed(5),+p.y.toFixed(5),+p.z.toFixed(5)];
export function localBoxDistance(p,center,half){
 const x=Math.abs(p.x-center[0])-half[0],y=Math.abs(p.y-center[1])-half[1],z=Math.abs(p.z-center[2])-half[2];
 return Math.hypot(Math.max(0,x),Math.max(0,y),Math.max(0,z))+Math.min(0,Math.max(x,y,z));
}
export function meshEnvelopeClips(surface,reference,{label,center,half,margin=.025}){
 reference.updateWorldMatrix(true,false);surface.updateWorldMatrix(true,true);
 inverse.copy(reference.matrixWorld).invert();
 let sampled=0,inside=0,depth=0,worst=null;
 function measure(p){
  sampled++;
  const d=-localBoxDistance(p,center,half);
  if(d<=margin)return;
  inside++;
  if(d>depth){depth=d;worst=sample(p);}
 }
 surface.traverse(mesh=>{
  if(!mesh.isMesh||!mesh.visible)return;
  const pos=mesh.geometry?.attributes.position,idx=mesh.geometry?.index;
  if(!pos)return;
  transform.multiplyMatrices(inverse,mesh.matrixWorld);
  const at=(p,i)=>p.fromBufferAttribute(pos,idx?idx.getX(i):i).applyMatrix4(transform);
  // Edge and face samples catch penetration across coarse low-poly
  // triangles whose three vertices all happen to be outside the cloth.
  for(let i=0,n=idx?.count??pos.count;i+2<n;i+=3){
   at(a,i);at(b,i+1);at(c,i+2);
   measure(a);measure(b);measure(c);
   measure(ab.copy(a).lerp(b,.5));measure(bc.copy(b).lerp(c,.5));measure(ca.copy(c).lerp(a,.5));
   measure(mid.copy(a).add(b).add(c).multiplyScalar(1/3));
  }
 });
 return {label,depth,inside,sampled,worst};
}
export function sphereEnvelopeClip(world,reference,{label,center,half,margin=.025,radius}){
 reference.updateWorldMatrix(true,false);
 const local=vertex.copy(world).applyMatrix4(inverse.copy(reference.matrixWorld).invert());
 const penetration=radius-localBoxDistance(local,center,half);
 return {label,depth:penetration>margin?penetration:0,inside:Number(penetration>margin),sampled:1,worst:penetration>margin?sample(local):null};
}
