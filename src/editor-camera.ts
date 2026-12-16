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
