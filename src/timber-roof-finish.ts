import * as THREE from 'three';

// Roofs use existing sides, not duplicate geometry laid over the surface.
// Compute board coordinates face by face so rows remain straight and
// perpendicular to the actual edge on all four sides of a pyramid.
export function timberRoofCoordinates(g:THREE.BufferGeometry, detail:boolean){
 const position=g.getAttribute('position'),coords=new Float32Array(position.count*2);
 if(detail){
  if(g.index||position.count%3)throw Error('Roof finish needs a prepared triangle stream');
  for(let i=0;i<position.count;i+=3){
   const bottom=[i,i+1,i+2].filter(j=>position.getY(j)<0);
   if(bottom.length!==2)continue; // the original flat underside
   const [a,b]=bottom,x=position.getX(b)-position.getX(a),z=position.getZ(b)-position.getZ(a);
   const length=Math.hypot(x,z);
   for(let j=i;j<i+3;j++){
    coords[j*2]=(position.getX(j)*x+position.getZ(j)*z)/length;
    coords[j*2+1]=1+position.getY(j);
   }
  }
 }
 g.setAttribute('timberRoof',new THREE.BufferAttribute(coords,2));
}
export function makeTimberFortMaterial(){
 const material=new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.92});
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 timberRoof; varying vec2 vTimberRoof;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvTimberRoof=timberRoof;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vTimberRoof;')
   .replace('#include <color_fragment>',`#include <color_fragment>
vec2 roofGrid=vec2(vTimberRoof.x*10.0,(vTimberRoof.y-.5)*7.0);
vec2 pixel=max(fwidth(roofGrid),vec2(.004));
if(vTimberRoof.y>.25){
 float row=floor(roofGrid.y), r=fract(roofGrid.y);
 float col=roofGrid.x+mod(row,2.0)*.5;
 float seam=abs(fract(col+.5)-.5);
 float tile=mod(floor(col)+row*3.0,5.0)*.025-.05;
 float lap=1.0-smoothstep(.04-pixel.y,.15+pixel.y,r);
 float highlight=smoothstep(.12-pixel.y,.19+pixel.y,r)*(1.0-smoothstep(.22-pixel.y,.3+pixel.y,r));
 float gap=(1.0-smoothstep(.02-pixel.x,.065+pixel.x,seam))*(1.0-lap);
 float visible=1.0-smoothstep(.14,.55,max(pixel.x,pixel.y));
 diffuseColor.rgb*=1.0+visible*(tile-.24*lap+.14*highlight-.11*gap);
}`);
 };
 material.customProgramCacheKey=()=> 'wobble-timber-fort-roof-finish-1';
 return material;
}
