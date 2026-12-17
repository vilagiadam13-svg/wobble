import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeThunderBat} from '../src/thunder-bat-model.ts';
import {litSegments} from '../src/thunder-bat.ts';

const glow=k=>k.startsWith('charge')||k==='tip';
const originalPalette={shell:['#d7e5df',.84,.04],edge:['#8baeb5',.7,.14],grip:['#344d60',.94,0],wrap:['#415c6b',.94,0],cyan:['#45dcff',.4,.04],ceramic:['#408fba',.78,.03],recess:['#1c4d69',.77,.05]};
const signature=m=>[m.color.r,m.color.g,m.color.b,m.roughness,m.metalness,m.flatShading,m.emissive.getHex(),m.emissiveIntensity];
function originalMaterial(key){
 const g=glow(key),[color,roughness,metalness]=originalPalette[g?'cyan':key];
 return new THREE.MeshStandardMaterial({color,roughness,metalness,flatShading:true,emissive:g?0x45dcff:0x000000,emissiveIntensity:g?1.35:0});
}
test('64 bat models share only unchanged static material palette',()=>{
 const models=Array.from({length:64},makeThunderBat),all=models.flatMap(b=>b.group.children),fixed=all.filter(m=>!glow(m.name)),dynamic=all.filter(m=>glow(m.name));
 assert.equal(new Set(all).size,all.length);
 assert.equal(fixed.length,384);assert.equal(dynamic.length,320);
 assert.equal(new Set(fixed.map(m=>m.material)).size,6);
 assert.equal(new Set(dynamic.map(m=>m.material)).size,320);
 assert.equal(new Set(all.map(m=>m.material)).size,326);
 for(const mesh of all){const expected=originalMaterial(mesh.name);assert.deepEqual(signature(mesh.material),signature(expected));assert.equal(mesh.castShadow,true);expected.dispose();}
 const unchanged=new Map(fixed.map(m=>[m.material,signature(m.material)]));
 const states=[0,.24,.25,.49,.5,.75,.99,1];
 for(let i=0;i<models.length;i++)models[i].update(states[i%states.length]);
 for(let i=0;i<models.length;i++){
  const charge=states[i%states.length];
  for(const mesh of models[i].group.children){
   const expected=originalMaterial(mesh.name);
   if(mesh.name.startsWith('charge')){
    const on=Number(mesh.name.slice(6))<litSegments(charge);expected.color.setHex(on?0x45dcff:0x1c4d69);expected.emissiveIntensity=on?1.35:0;
   }else if(mesh.name==='tip')expected.emissiveIntensity=charge>=1?1.8:0;
   assert.deepEqual(signature(mesh.material),signature(expected));expected.dispose();
  }
 }
 for(const [m,s] of unchanged)assert.deepEqual(signature(m),s);
 console.log('BAT_MATERIAL_CACHE',JSON.stringify({models:64,meshes:all.length,originalMaterials:all.length,materials:new Set(all.map(m=>m.material)).size,staticMaterials:6,independentDynamic:320}));
});
