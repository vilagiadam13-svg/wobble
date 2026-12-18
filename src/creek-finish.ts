import * as THREE from 'three';

// Rendering only. Preserve the actual creek shape, height, transparency,
// contact tests, and existing single water draw. A per-bank attribute follows
// the bends and taper without re-sampling or subdividing the water mesh.
export function makeCreekFinish(geometry:THREE.BufferGeometry){
 const positions=geometry.getAttribute('position');
 if(!positions||positions.count%2!==0)throw Error('Creek finish needs matching bank vertices');
 const banks=new Float32Array(positions.count);
 for(let i=0;i<banks.length;i++)banks[i]=i%2===0?-1:1;
 geometry.setAttribute('creekBank',new THREE.BufferAttribute(banks,1));
 const phase={value:0};
 const material=new THREE.MeshStandardMaterial({color:0x619ba6,roughness:.75,transparent:true,opacity:.84,depthWrite:false});
 material.onBeforeCompile=shader=>{
  shader.uniforms.creekPhase=phase;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float creekBank; varying vec2 vCreek;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvCreek=vec2(position.x,creekBank);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float creekPhase; varying vec2 vCreek;')
   .replace('#include <color_fragment>',`#include <color_fragment>
float shallows=smoothstep(.34,.95,abs(vCreek.y));
float current=sin(vCreek.x*.78+vCreek.y*9.0-creekPhase);
vec3 depthTone=mix(vec3(.77,.87,.94),vec3(1.28,1.18,.99),shallows);
diffuseColor.rgb*=depthTone*(1.0 + .038*current*(1.0-shallows));`);
 };
 material.customProgramCacheKey=()=> 'wobble-creek-finish-1';
 return {material,atTime:(ms:number)=>{phase.value=(ms*.00075)%(Math.PI*2);}};
}
