import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {Team} from './ragdoll.ts';

const models=new Map<Team,THREE.BufferGeometry>();
export function ramShieldGeometry(team:Team){
 const cached=models.get(team);if(cached)return cached;
 const pieces:THREE.BufferGeometry[]=[];
 function part(input:THREE.BufferGeometry,color:number,x:number,y:number,z:number,rx=0,ry=0,rz=0,crest=false){
  const g=input.index?input.toNonIndexed():input;if(g!==input)input.dispose();
  g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);g.deleteAttribute('uv');
  const c=new THREE.Color(color),colors=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3){colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b;}
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));
  g.setAttribute('ramCrest',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(crest?1:0),1));pieces.push(g);
 }
 const disc=(front:number,back:number,depth:number,color:number,z:number)=>part(new THREE.CylinderGeometry(front,back,depth,12,1),color,0,0,z,Math.PI/2);
 disc(.425,.42,.075,0x444b4c,.135);
 disc(.389,.392,.028,team==='red'?0x653324:0x214751,.177);
 disc(.102,.143,.068,0xba9a61,.216);
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6;part(new THREE.IcosahedronGeometry(.021,0),0xc5ac78,Math.sin(a)*.400,Math.cos(a)*.400,.174);
 }
 // Twin curled brass horns inset into the face. Keep them inside its
 // collision footprint; the motif is ornamental, not a second hitbox.
 for(const side of [-1,1]){
  const curve=new THREE.CatmullRomCurve3([
   new THREE.Vector3(side*.07,.04,.203),new THREE.Vector3(side*.18,.12,.204),
   new THREE.Vector3(side*.285,.06,.204),new THREE.Vector3(side*.29,-.045,.204),
   new THREE.Vector3(side*.235,-.113,.204),new THREE.Vector3(side*.17,-.079,.204),
  ]);
  part(new THREE.TubeGeometry(curve,12,.028,5,false),0xb28346,0,0,0,0,0,0,true);
 }
 const g=mergeGeometries(pieces)!;for(const p of pieces)p.dispose();g.computeBoundingBox();g.computeBoundingSphere();models.set(team,g);return g;
}


// Only the existing brass horn motif lights up. There is no overlay,
// new geometry or shadow pass, and the rest of the plate keeps its color.
export function ramCrestMaterial(base:THREE.MeshStandardMaterial){
 const material=base.clone(),strength={value:0},tint=new THREE.Color(0xffbf67);
 material.onBeforeCompile=shader=>{
  shader.uniforms.ramCrestStrength=strength;shader.uniforms.ramCrestTint={value:tint};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float ramCrest; varying float vRamCrest;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvRamCrest=ramCrest;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float ramCrestStrength; uniform vec3 ramCrestTint; varying float vRamCrest;')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=ramCrestTint*ramCrestStrength*vRamCrest;');
 };
 material.customProgramCacheKey=()=> 'wobble-ram-crest-1';
 return {material,strength};
}
