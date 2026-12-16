import * as THREE from 'three';
import {WORKSHOP,CAMP,RIGHT_STAIR_FOOT} from './reference-anchors.ts';
import {yardMeshData,sceneryTerrainMeshData} from './timber-terrain.ts';
import {makeReferenceGrass} from './reference-grass.ts';
// Broad continuous dirt routes, rather than randomly scattered patches.
// These are layout colours, not final grass or terrain materials.
const paths=[
 [[0,-13],[0,-8],[1,-3],[2,1],[2,7],[2.5,12]],
 [[0,-6],[-5,-4],[-7,1],[-9,7],[WORKSHOP.x,WORKSHOP.z]],
 [[2,4],[7,4],[10,2],[13,-1],[15.3,.3]],
 [[2,-5],[6,-4.6],[RIGHT_STAIR_FOOT.x,RIGHT_STAIR_FOOT.z]],
 [[2,7],[7,9],[CAMP.x,CAMP.z]],
 [[CAMP.x,CAMP.z],[14.5,5.1],[15.0,2.1],[15.95,1.4]],
 [[WORKSHOP.x,WORKSHOP.z],[-15.7,10.0],[-17,10.8]],
 [[-8,7],[-10,11],[-10,12.4]],
 [[-12,-6],[-9,-3],[-5,-4]]
];
function pathDistance(x:number,z:number){
 let best=Infinity;
 for(const path of paths)for(let i=1;i<path.length;i++){
  const [ax,az]=path[i-1],[bx,bz]=path[i],dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
  best=Math.min(best,Math.hypot(x-ax-dx*t,z-az-dz*t));
 }return best;
}
export function paintGround(g:THREE.BufferGeometry){
 const p=g.getAttribute('position'),colors=new Float32Array(p.count*3),grass=new THREE.Color(0x8fa74e),dirt=new THREE.Color(0xc9a078),bed=new THREE.Color(0x817e65);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i),y=p.getY(i),noise=.25*Math.sin(x*1.73+z*.81)+.17*Math.cos(z*2.7-x*.93);
  const t=THREE.MathUtils.smoothstep(pathDistance(x,z)+noise,1.15,2.1);
  const c=dirt.clone().lerp(grass,t);if(z>8&&y<-.03)c.lerp(bed,Math.min(1,-y*1.7));c.multiplyScalar(1+noise*.09);
  colors.set([c.r,c.g,c.b],i*3);
 }g.setAttribute('color',new THREE.BufferAttribute(colors,3));return g;
}
export function makeReferenceGround(){
 const group=new THREE.Group(),data=yardMeshData(),g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.BufferAttribute(data.vertices,3));g.setIndex(new THREE.BufferAttribute(data.indices,1));g.computeVertexNormals();paintGround(g);
 const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:true});
 const yard=new THREE.Mesh(g,mat);yard.name='physical-yard-surface';yard.receiveShadow=true;// The shallow terrain receives structure/character shadows but must not
 // cast a low-resolution shadow onto its own triangles or the creek seam.
 yard.castShadow=false;group.add(yard);
 // Distant forest floor is scenery only, below the playable terrain.
 const sd=sceneryTerrainMeshData(),sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.BufferAttribute(sd.vertices,3));sg.setIndex(new THREE.BufferAttribute(sd.indices,1));sg.computeVertexNormals();
 const scenery=new THREE.Mesh(sg,new THREE.MeshStandardMaterial({color:0x738a55,roughness:1,flatShading:true}));scenery.name='scenery-only-hills';scenery.receiveShadow=true;scenery.castShadow=false;group.add(scenery,makeReferenceGrass(pathDistance));
 group.visible=false;return group;
}
