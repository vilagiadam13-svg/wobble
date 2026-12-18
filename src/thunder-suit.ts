import * as THREE from 'three';
import type {Team} from './ragdoll.ts';

// Tailored cloth on the normal Wobbler rig. Keep the face and both hands
// in their standard team skin colors, with the team echoed in the shirt.
export function thunderSuitColor(name:string,team:Team){
 const red=team==='red';
 if(name==='head'||name.endsWith('hand'))return undefined;
 if(name.endsWith('foot'))return red?0x292225:0x202734;
 if(name==='torso'||name.endsWith('upper arm'))return red?0x443438:0x303c4f;
 if(name.endsWith('forearm'))return red?0x513b41:0x3d4c61;
 return red?0x362a30:0x2a3445;
}
export function makeThunderSuitDetail(capacity:number){
 const points:number[]=[],colors:number[]=[];
 // Model in the same unit bounds as the instanced rounded torso. A low
 // relief dress shirt, lapels and tie share one non-shadow-casting batch.
 const shape=(hex:number,z:number,xy:readonly number[])=>{
  const c=new THREE.Color(hex);
  for(let i=2;i<xy.length/2;i++)for(const p of [0,i-1,i]){
   points.push(xy[p*2],xy[p*2+1],z);colors.push(c.r,c.g,c.b);
  }
 };
 shape(0x958788,.504,[-.22,.39,0,-.26,.22,.39]);
 shape(0x76575b,.508,[-.28,.40,-.42,.09,-.24,.15,-.34,-.03,0,-.33]);
 shape(0x694e55,.508,[.28,.40,0,-.33,.34,-.03,.24,.15,.42,.09]);
 shape(0x2c2327,.513,[0,.32,-.079,.246,0,.165,.079,.246]);
 shape(0x32252d,.512,[0,.19,-.045,.055,-.075,-.145,0,-.23,.075,-.145,.045,.055]);
 shape(0x8c7378,.508,[-.28,-.055,-.285,-.092,-.403,-.092,-.403,-.065]);
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 const detail=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.95,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),capacity);
 detail.name='thunder-suit-cloth';detail.count=0;detail.visible=false;detail.receiveShadow=true;detail.frustumCulled=false;
 detail.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 return detail;
}
