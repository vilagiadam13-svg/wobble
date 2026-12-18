import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeThunderBat} from '../src/thunder-bat-model.ts';
import {litSegments} from '../src/thunder-bat.ts';

const glow=k=>k.startsWith('charge')||k==='tip';
const originalPalette={shell:[0x8e6947,.88],edge:[0x707b7a,.88],grip:[0x684d3c,.88],recess:[0x435356,.88],cyan:[0x45dcff,.55]};
const signature=m=>[m.color.r,m.color.g,m.color.b,m.roughness,m.metalness,m.flatShading,m.emissive.getHex(),m.emissiveIntensity];
function originalMaterial(key){
 const g=glow(key),[color,roughness]=originalPalette[g?'cyan':key];
 return new THREE.MeshStandardMaterial({color,roughness,metalness:0,flatShading:true,emissive:g?0x45dcff:0x000000,emissiveIntensity:key==='tip'?1.8:g?1.35:0});
}
test('64 dark bat models share static material while retaining independent charge',()=>{
 const models=Array.from({length:64},makeThunderBat),all=models.flatMap(b=>b.group.children),fixed=all.filter(m=>!glow(m.name)),dynamic=all.filter(m=>glow(m.name));
 assert.equal(new Set(all).size,all.length);
 assert.equal(fixed.length,256);assert.equal(dynamic.length,320);
 assert.equal(new Set(fixed.map(m=>m.material)).size,4);
 assert.equal(new Set(dynamic.map(m=>m.material)).size,320);
 assert.equal(new Set(all.map(m=>m.material)).size,324);
 for(const mesh of all){const expected=originalMaterial(mesh.name);assert.deepEqual(signature(mesh.material),signature(expected));assert.equal(mesh.castShadow,true);expected.dispose();}
 const unchanged=new Map(fixed.map(m=>[m.material,signature(m.material)]));
 const states=[0,.24,.25,.49,.5,.75,.99,1];
 for(let i=0;i<models.length;i++)models[i].update(states[i%states.length]);
 for(let i=0;i<models.length;i++){
  const charge=states[i%states.length];
  for(const mesh of models[i].group.children){
   const expected=originalMaterial(mesh.name);
   if(mesh.name.startsWith('charge')){
    const on=Number(mesh.name.slice(6))<litSegments(charge);expected.color.setHex(on?0x45dcff:0x294c55);expected.emissiveIntensity=on?1.35:0;
   }else if(mesh.name==='tip')expected.emissiveIntensity=charge>=1?1.8:0;
   assert.deepEqual(signature(mesh.material),signature(expected));expected.dispose();
  }
 }
 for(const [m,s] of unchanged)assert.deepEqual(signature(m),s);
 console.log('BAT_MATERIAL_CACHE',JSON.stringify({models:64,meshes:all.length,originalMaterials:all.length,materials:new Set(all.map(m=>m.material)).size,staticMaterials:4,independentDynamic:320}));
});

import {makeSimplifiedBat} from '../prototypes/equipment/trickster-bruiser-geometry.mjs';
test('the live darker model keeps the recovered workshop positions and charge origin exactly',()=>{
 const workshop=makeSimplifiedBat(),live=makeThunderBat();
 const names={shell:['wood-shaft'],grip:['dark-grip'],edge:['iron-lower-collar','iron-head'],recess:['core-spine']};
 const geo=m=>m.geometry.index?m.geometry.toNonIndexed():m.geometry;
 for(const mesh of live.group.children){
  const source=(names[mesh.name]??[mesh.name]).flatMap(n=>[...geo(workshop.group.getObjectByName(n)).getAttribute('position').array]);
  assert.deepEqual([...mesh.geometry.getAttribute('position').array],source,mesh.name);
 }
 const grip=live.group.getObjectByName('grip').geometry;
 grip.computeBoundingBox();assert.ok(grip.boundingBox.min.y<0&&grip.boundingBox.max.y>0);
});
