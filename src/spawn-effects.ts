import * as THREE from 'three';
import type {V} from './ragdoll.ts';
const CAP=128;
type Puff={position:THREE.Vector3;velocity:THREE.Vector3;age:number;life:number;radius:number;color:THREE.Color};
export class SpawnEffects{
 readonly mesh=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshStandardMaterial({roughness:1,flatShading:true}),CAP);
 private particles:Puff[]=[];private tmp=new THREE.Object3D();private serial=0;
 constructor(){this.mesh.count=0;this.mesh.frustumCulled=false;this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);}
 emit(point:V,radius:number,color:number){
  const n=10;
  for(let i=0;i<n;i++){
   const a=i*2*Math.PI/n+this.serial*.37,r=radius*(.46+.12*Math.sin(i*4.2));
   if(this.particles.length>=CAP)this.particles.shift();
   this.particles.push({position:new THREE.Vector3(point.x+Math.cos(a)*r,point.y+.09,point.z+Math.sin(a)*r),velocity:new THREE.Vector3(Math.cos(a)*.95,.32+.3*Math.sin(i*1.7)**2,Math.sin(a)*.95),age:0,life:.32+.10*(i%3),radius:.07+radius*.075,color:new THREE.Color(0xf4eee2).lerp(new THREE.Color(color),.24)});
  }this.serial++;
 }
 update(dt:number){
  let n=0;for(const p of this.particles){
   p.age+=dt;if(p.age>=p.life)continue;
   p.position.addScaledVector(p.velocity,dt);p.velocity.multiplyScalar(Math.exp(-dt*3));
   const t=p.age/p.life,s=p.radius*(.55+1.6*t)*Math.min(1,(1-t)*4);
   this.tmp.position.copy(p.position);this.tmp.rotation.set(t*1.1,t*2,t*.7);this.tmp.scale.set(s,s*.8,s);this.tmp.updateMatrix();this.mesh.setMatrixAt(n,this.tmp.matrix);this.mesh.setColorAt(n,p.color);this.particles[n++]=p;
  }this.particles.length=n;this.mesh.count=n;this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;
 }
 clear(){this.particles=[];this.mesh.count=0;this.serial=0;}
}
