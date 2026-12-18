import * as THREE from 'three';
import type {Team} from './ragdoll.ts';

// Harlequin work clothes, not armor. Team-themed but intentionally
// mismatched sleeves and stockings set it apart from the Thunder suit.
export function springTricksterColor(name:string,team:Team){
 const red=team==='red';
 if(name==='head'||name.endsWith('hand'))return undefined;
 if(name.startsWith('left')&&name.endsWith('arm'))return red?0xa35f38:0x527b65;
 if(name.startsWith('right')&&name.endsWith('arm'))return red?0x873254:0x2d617d;
 if(name==='pelvis'||name.endsWith('foot'))return red?0x49283a:0x223d50;
 if(name.startsWith('left')&&(name.endsWith('thigh')||name.endsWith('shin')))return red?0x875340:0x436d67;
 if(name.startsWith('right')&&(name.endsWith('thigh')||name.endsWith('shin')))return red?0x693851:0x386482;
 return red?0x813b4b:0x356077;
}
export function makeSpringTricksterDetail(capacity:number){
 const points:number[]=[],colors:number[]=[];
 const tri=(hex:number,z:number,xy:readonly number[])=>{
  const c=new THREE.Color(hex);
  for(let i=2;i<xy.length/2;i++)for(const p of [0,i-1,i]){
   points.push(xy[p*2],xy[p*2+1],z);colors.push(c.r,c.g,c.b);
  }
 };
 // Folded shoulder-to-hip wrap, contrasted trim, three diamond closures,
 // and a stitched pocket patch. Front relief sits on the existing torso.
 tri(0xc3aa67,.504,[-.39,.31,-.23,.42,.34,-.29,.19,-.37]);
 tri(0x986937,.506,[-.37,.288,-.329,.323,.268,-.33,.216,-.36]);
 for(const [x,y] of [[-.19,.20],[.01,-.015],[.21,-.23]])tri(0x5b3931,.512,[x,y+.048,x+.044,y,x,y-.048,x-.044,y]);
 tri(0x7d6854,.504,[-.35,-.153,-.19,-.186,-.177,-.31,-.337,-.29]);
 tri(0xc69b6b,.509,[-.34,-.168,-.19,-.197,-.188,-.218,-.338,-.19]);
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 const detail=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.98,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),capacity);
 detail.name='spring-trickster-cloth';detail.count=0;detail.visible=false;detail.receiveShadow=true;detail.frustumCulled=false;
 detail.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 return detail;
}
