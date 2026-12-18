import * as THREE from 'three';
// Right-drag looks from the camera's current position instead of orbiting the pivot.
// Keep the camera above the horizon, matching OrbitControls' safe polar range.
export function lookTarget(camera:THREE.PerspectiveCamera,target:THREE.Vector3,dx:number,dy:number){
 const d=target.clone().sub(camera.position),length=Math.max(1.1,d.length());
 const yaw=Math.atan2(d.x,d.z)-dx*.004;
 const pitch=THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(d.y/length,-1,1))+dy*.004,-Math.PI/2+.025,-.025);
 return camera.position.clone().add(new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(length));
}
export function cameraMove(camera:THREE.PerspectiveCamera,target:THREE.Vector3,keys:ReadonlySet<string>,dt:number){
 const f=camera.getWorldDirection(new THREE.Vector3());f.y=0;f.normalize();
 const r=new THREE.Vector3().crossVectors(f,camera.up).normalize(),m=new THREE.Vector3();
 if(keys.has('KeyW'))m.add(f);if(keys.has('KeyS'))m.sub(f);if(keys.has('KeyD'))m.add(r);if(keys.has('KeyA'))m.sub(r);
 if(keys.has('KeyE')||keys.has('KeyR'))m.y++;if(keys.has('KeyQ')||keys.has('KeyT'))m.y--;
 const speed=THREE.MathUtils.clamp(camera.position.distanceTo(target)*.36,4.5,22)*(keys.has('ShiftLeft')||keys.has('ShiftRight')?2.5:1);
 if(m.lengthSq()){m.normalize().multiplyScalar(dt*speed);m.y=Math.max(.15-camera.position.y,m.y);}
 return m;
}

export type FrameSphere={centre:THREE.Vector3;radius:number};
/** Fit the actual occupied volume, not just the units' pelvis points. */
export function battleFrame(spheres:readonly FrameSphere[],offset:THREE.Vector3,fov:number,aspect:number,minDistance:number,maxDistance:number){
 if(!spheres.length||!Number.isFinite(fov)||fov<=0||fov>=180||!Number.isFinite(aspect)||aspect<=0)return null;
 const box=new THREE.Box3();
 for(const {centre,radius} of spheres){
  const reach=new THREE.Vector3(radius,radius,radius);
  box.expandByPoint(centre.clone().sub(reach)).expandByPoint(centre.clone().add(reach));
 }
 const target=box.getCenter(new THREE.Vector3()),yaw=Math.atan2(offset.x,offset.z);
 const elevation=THREE.MathUtils.clamp(Math.atan2(offset.y,Math.hypot(offset.x,offset.z)),THREE.MathUtils.degToRad(26),THREE.MathUtils.degToRad(55));
 const out=new THREE.Vector3(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),Math.cos(yaw)*Math.cos(elevation));
 const right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),up=new THREE.Vector3().crossVectors(out,right);
 const tanY=Math.tan(THREE.MathUtils.degToRad(fov)/2)*.82,tanX=tanY*aspect;
 let distance=minDistance;
 for(const {centre,radius} of spheres){
  const d=centre.clone().sub(target),near=d.dot(out)+radius;
  distance=Math.max(distance,near+(Math.abs(d.dot(right))+radius)/tanX,near+(Math.abs(d.dot(up))+radius)/tanY);
 }
 if(distance>maxDistance)return null;
 return {target,position:target.clone().addScaledVector(out,distance)};
}
