import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import type {Form} from './ragdoll.ts';

type Shape=Form|'shoe';
type Batches=Record<Shape,THREE.InstancedMesh>;
const order:readonly Shape[]=['box','ball','capsule','cylinder','shoe'];

export function makePerformanceRigGeometry(){
 return {
  box:new RoundedBoxGeometry(1,1,1,1,.07),
  ball:new THREE.SphereGeometry(.5,16,10),
  capsule:new THREE.CapsuleGeometry(.5,1.5,4,8),
  cylinder:new THREE.CylinderGeometry(.5,.5,1,12),
  shoe:new RoundedBoxGeometry(1,1,1,1,.23),
  joint:new THREE.SphereGeometry(1,8,6),
 };
}

// Performance alters just the tessellation of the generic rig shell.
// The picking meshes retain their exact originals outside the render
// call, and no render-quality choice changes a collision shape.
export class RigRenderTier{
 private readonly source:THREE.InstancedMesh[];
 private readonly original:THREE.BufferGeometry[];
 private compact:THREE.BufferGeometry[]|null=null;
 constructor(batches:Batches,joints:THREE.InstancedMesh){
  this.source=[...order.map(k=>batches[k]),joints];
  this.original=this.source.map(m=>m.geometry);
 }
 render(renderer:Pick<THREE.WebGLRenderer,'render'>,scene:THREE.Scene,camera:THREE.Camera,fast:boolean){
  if(!fast){renderer.render(scene,camera);return;}
  if(!this.compact){
   const g=makePerformanceRigGeometry();
   this.compact=[...order.map(k=>g[k]),g.joint];
  }
  for(const [i,m] of this.source.entries())m.geometry=this.compact[i];
  try{renderer.render(scene,camera);}
  finally{for(const [i,m] of this.source.entries())m.geometry=this.original[i];}
 }
}
