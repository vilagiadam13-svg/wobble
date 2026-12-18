import * as THREE from 'three';

const SIDE=64,PERIOD=5.3;
let sharedDetail:THREE.DataTexture|undefined;

// Two neutral, tileable scalar fields in one small mipmapped texture. Red
// gives earth a little slate/chip variation; green reads as broken turf.
// Neither changes topology, terrain height, footsteps, or material bands.
export function timberGroundDetailBytes(){
 const bytes=new Uint8Array(SIDE*SIDE*4);
 const hash=(x:number,y:number,n:number)=>
  (Math.imul(Math.imul(x,0x4595d9f)^Math.imul(y,0x119de1f3)^n,0x27d4eb2d)>>>16&255)/255;
 const smooth=(x:number)=>x*x*(3-2*x);
 const noise=(x:number,y:number,n:number,seed:number)=>{
  const u=x*n/SIDE,v=y*n/SIDE,i=Math.floor(u),j=Math.floor(v),a=smooth(u-i),b=smooth(v-j);
  const x0=i%n,x1=(i+1)%n,y0=j%n,y1=(j+1)%n;
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(x0,y0,seed),hash(x1,y0,seed),a),THREE.MathUtils.lerp(hash(x0,y1,seed),hash(x1,y1,seed),a),b)-.5;
 };
 for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
  const i=(y*SIDE+x)*4,chip=noise(x,y,23,117),soil=noise(x,y,8,7013),turf=noise(x,y,13,2141);
  bytes[i]=Math.round(128+chip*106+soil*46+(hash(x,y,411)-.5)*38);
  bytes[i+1]=Math.round(128+turf*92+noise(x,y,6,19971)*64+(hash(x,y,919)-.5)*26);
  bytes[i+2]=0;bytes[i+3]=255;
 }
 return bytes;
}
function timberGroundDetail(){
 if(sharedDetail)return sharedDetail;
 const tex=new THREE.DataTexture(timberGroundDetailBytes(),SIDE,SIDE);
 tex.name='Timber earth and turf finish';
 tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
 tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.generateMipmaps=true;
 tex.needsUpdate=true;
 return sharedDetail=tex;
}
export function makeTimberGroundMaterial(side:THREE.Side=THREE.FrontSide,roughness=1){
 const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness,flatShading:true,side});
 material.onBeforeCompile=shader=>{
  shader.uniforms.timberGroundDetail={value:timberGroundDetail()};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float timberTurf; varying vec3 vTimberFinish;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>
vTimberFinish=vec3(position.xz/${PERIOD.toFixed(2)},timberTurf);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D timberGroundDetail; varying vec3 vTimberFinish;')
   .replace('#include <color_fragment>',`#include <color_fragment>
vec2 timberGrain=texture2D(timberGroundDetail,vTimberFinish.xy).rg-vec2(.502);
float timberField=smoothstep(.15,.90,vTimberFinish.z);
float timberHue=mix(timberGrain.x,timberGrain.y,timberField);
diffuseColor.rgb*=1.0+timberHue*mix(vec3(.48,.43,.36),vec3(.39,.50,.28),timberField);`);
 };
 material.customProgramCacheKey=()=> 'wobble-timber-ground-finish-1';
 return material;
}
