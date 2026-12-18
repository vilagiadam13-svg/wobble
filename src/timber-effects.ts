import * as THREE from 'three';
import {markActiveInstances} from './active-instance-upload.ts';
import type {BowSurfaceEvent} from './bowman.ts';
import type {TimberEffect} from './arena-destruction.ts';
import {LogTrapBlastFX,type TrapBlastEffect} from './log-trap-blast-fx.ts';
type Particle={p:THREE.Vector3;v:THREE.Vector3;spin:THREE.Vector3;age:number;life:number;radius:number;phase:number;color:THREE.Color;freeFlight?:boolean};
export const DUST_CAP=96,DIRT_CAP=64;
function batch(cap:number,geometry:THREE.BufferGeometry){
 const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({roughness:1,flatShading:true}),cap);
 mesh.count=0;mesh.visible=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;return mesh;
}
// Cosmetic particles only: fixed capacity, two batched meshes, no rigid bodies.
export class TimberEffects{
 readonly group=new THREE.Group();
 readonly blast=new LogTrapBlastFX();
 readonly dust=batch(DUST_CAP,new THREE.IcosahedronGeometry(1,0));
 readonly dirt=batch(DIRT_CAP,new THREE.DodecahedronGeometry(1,0));
 private puffs:Particle[]=[];private chips:Particle[]=[];
 private tmp=new THREE.Object3D();private seed=82773;private shake=0;private time=0;
 private rand(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
 constructor(){this.group.add(this.dust,this.dirt);}
 clear(){this.puffs=[];this.chips=[];this.dust.count=0;this.dirt.count=0;this.dust.visible=this.dirt.visible=false;this.shake=0;this.time=0;this.seed=82773;this.blast.clear();this.group.remove(this.blast.group);}
 get activeCount(){return this.puffs.length+this.chips.length+this.blast.activeCount;}
 emit(event:TimberEffect|TrapBlastEffect,camera:THREE.Vector3){
  if(event.kind==='blast'){
   if(!this.blast.emit({kind:'blast',point:event.point,strength:event.strength,velocity:event.velocity}))return;
   if(this.blast.group.parent!==this.group)this.group.add(this.blast.group);
   const p=event.point,distance=Math.hypot(camera.x-p.x,camera.y-p.y,camera.z-p.z);
   if(Number.isFinite(distance))this.shake=Math.min(.085,Math.max(this.shake,.18*Math.min(1,event.strength)/(1+distance*.105)));
   return;
  }
  const k=event.strength,slam=event.kind==='slam',p=event.point;
  const count=slam?Math.round(7+10*k):3,chipCount=slam?Math.round(4+9*k):1;
  const vx=event.velocity.x,vz=event.velocity.z;
  const add=(arr:Particle[],cap:number,chip:boolean)=>{
   const a=this.rand()*Math.PI*2,r=this.rand(),speed=(chip?1.8:1.0)*(slam?.65+k: .45)*( .4+r);
   const v=new THREE.Vector3(Math.cos(a)*speed+vx*.10,(chip?1.6: .55)*(slam?.6+k: .4)*( .6+this.rand()),Math.sin(a)*speed+vz*.10);
   const origin=new THREE.Vector3(p.x+Math.cos(a)*r*(slam?.6:.3),Math.max(.05,p.y)+.04,p.z+Math.sin(a)*r*(slam?.6:.3));
   const life=(chip?.36:.40)+this.rand()*(chip?.42:.42);
   const radius=chip?.038+this.rand()*.075:.09+this.rand()*.13;
   const color=new THREE.Color(chip?0xb58a60:0xd9b88c).multiplyScalar(.90+this.rand()*.18);
   if(arr.length>=cap)arr.shift();
   arr.push({p:origin,v,spin:new THREE.Vector3(this.rand()*5,this.rand()*5,this.rand()*5),age:0,life,radius,phase:this.rand()*6.28,color});
  };
  for(let i=0;i<count;i++)add(this.puffs,DUST_CAP,false);
  for(let i=0;i<chipCount;i++)add(this.chips,DIRT_CAP,true);
  if(slam){const distance=camera.distanceTo(new THREE.Vector3(p.x,p.y,p.z));this.shake=Math.max(this.shake,Math.min(.075,.10*k/(1+distance*.09)));}
 }
 // Match the exact stopped arrow and its outward solver surface normal.
 // Reuse the existing opaque chip batch. Arrows cannot evict other effects,
 // introduce shake, or change the random stream for the log trap.
 arrowContact(event:BowSurfaceEvent,camera:THREE.Vector3){
  const {point:p,normal,cue}=event;
  if((camera.x-p.x)**2+(camera.y-p.y)**2+(camera.z-p.z)**2>65*65)return;
  const n=new THREE.Vector3(normal.x,normal.y,normal.z).normalize();
  const tangent=new THREE.Vector3().crossVectors(n,Math.abs(n.y)>.8?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0)).normalize();
  const side=new THREE.Vector3().crossVectors(n,tangent);
  const metal=cue==='metal',wood=cue==='wood',count=metal?3:2;
  let seed=(Math.imul(event.id,3266489917)^91)>>>0;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<count&&this.chips.length<DIRT_CAP;i++){
   const a=rand()*Math.PI*2,lateral=(metal?.78:.48)*(.65+.7*rand());
   const v=n.clone().multiplyScalar((metal?1.38:.79)*(.76+.52*rand())).addScaledVector(tangent,Math.cos(a)*lateral).addScaledVector(side,Math.sin(a)*lateral);
   const position=new THREE.Vector3(p.x,p.y,p.z).addScaledVector(n,.035);
   this.chips.push({p:position,v,spin:new THREE.Vector3(2+rand()*9,rand()*8,rand()*6),age:0,life:metal?.16+rand()*.05:.20+rand()*.09,radius:(metal?.030:wood?.038:.033)+rand()*.015,phase:a,color:new THREE.Color(metal?0xffdb94:wood?0xa97b47:0xa8a59a).multiplyScalar(.91+.15*rand()),freeFlight:true});
  }
 }
 update(dt:number){
  this.time+=dt;this.shake*=Math.exp(-dt*12);
  const draw=(arr:Particle[],mesh:THREE.InstancedMesh,chip:boolean)=>{
   if(!arr.length)return;
   let n=0;
   for(let i=0;i<arr.length;i++){
    const p=arr[i];p.age+=dt;if(p.age>=p.life)continue;
    p.v.y-=(chip?9.8:.35)*dt;p.v.x*=Math.exp(-dt*(chip?.5:2.6));p.v.z*=Math.exp(-dt*(chip?.5:2.6));p.p.addScaledVector(p.v,dt);
    if(!p.freeFlight&&p.p.y<.025){p.p.y=.025;if(chip){p.v.y=Math.abs(p.v.y)*.18;p.v.x*=.7;p.v.z*=.7;}else p.v.y=0;}
    const t=p.age/p.life,fade=Math.min(1,(1-t)*4),grow=chip?1:.6+t*2.7;
    const size=p.radius*grow*fade;
    this.tmp.position.copy(p.p);this.tmp.rotation.set(p.phase+p.spin.x*p.age,p.spin.y*p.age,p.spin.z*p.age);
    this.tmp.scale.set(size*(chip?1:.95),size*(chip?.7:.68),size*(chip?.8:1.05));this.tmp.updateMatrix();mesh.setMatrixAt(n,this.tmp.matrix);mesh.setColorAt(n,p.color);arr[n++]=p;
   }
   arr.length=n;mesh.count=n;mesh.visible=n>0;
   if(n){markActiveInstances(mesh.instanceMatrix,n);if(mesh.instanceColor)markActiveInstances(mesh.instanceColor,n);}
  };
  draw(this.puffs,this.dust,false);draw(this.chips,this.dirt,true);
  if(this.blast.activeCount){this.blast.update(dt);if(!this.blast.activeCount)this.group.remove(this.blast.group);}
 }
 shakeOffset(out:THREE.Vector3){
  return out.set(Math.sin(this.time*81)*this.shake,Math.sin(this.time*113+.6)*this.shake*.62,0);
 }
}
