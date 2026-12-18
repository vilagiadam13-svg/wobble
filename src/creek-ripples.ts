import * as THREE from 'three';
import {markActiveInstances} from './active-instance-upload.ts';
import {WATER_Y} from './timber-terrain.ts';
import type {V} from './ragdoll.ts';

export const CREEK_RIPPLE_CAP=16;
const LIFETIME=.43;
type Ripple={x:number;z:number;age:number;scale:number};

/** Cosmetic only: allow the exact swept wet entry to leave a tiny wake. */
export class CreekRipples{
 readonly mesh:THREE.InstancedMesh;
 private readonly active:Ripple[]=[];
 private readonly opacity=new THREE.InstancedBufferAttribute(new Float32Array(CREEK_RIPPLE_CAP),1);
 private readonly pose=new THREE.Object3D();
 constructor(){
  const ring=new THREE.RingGeometry(.88,1,18).rotateX(-Math.PI/2);
  this.opacity.setUsage(THREE.DynamicDrawUsage);ring.setAttribute('rippleOpacity',this.opacity);
  const material=new THREE.MeshBasicMaterial({color:0xbce8e4,transparent:true,opacity:.68,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  material.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float rippleOpacity; varying float vRippleOpacity;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvRippleOpacity=rippleOpacity;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vRippleOpacity;')
    .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vRippleOpacity;');
  };
  material.customProgramCacheKey=()=> 'wobble-creek-ripple-1';
  this.mesh=new THREE.InstancedMesh(ring,material,CREEK_RIPPLE_CAP);
  this.mesh.name='creek-ripples';this.mesh.count=0;this.mesh.visible=false;
  this.mesh.frustumCulled=false;this.mesh.renderOrder=3;this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 }
 splash(point:V,scale=1){
  if(this.active.length>=CREEK_RIPPLE_CAP)this.active.shift();
  this.active.push({x:point.x,z:point.z,age:0,scale});
 }
 clear(){this.active.length=0;this.mesh.count=0;this.mesh.visible=false;}
 update(dt:number){
  let count=0;
  for(const entry of this.active){
   entry.age+=Math.max(0,dt);
   const p=entry.age/LIFETIME;
   if(p>=1)continue;
   const radius=(.07+.30*p*(2-p))*entry.scale;
   this.pose.position.set(entry.x,WATER_Y+.009,entry.z);
   this.pose.scale.set(radius,1,radius);this.pose.updateMatrix();
   this.mesh.setMatrixAt(count,this.pose.matrix);
   this.opacity.setX(count,.76*(1-p)**1.8);
   this.active[count++]=entry;
  }
  this.active.length=count;this.mesh.count=count;this.mesh.visible=count>0;
  if(count){markActiveInstances(this.mesh.instanceMatrix,count);markActiveInstances(this.opacity,count);}
 }
}
