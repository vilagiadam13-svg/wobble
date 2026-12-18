import * as THREE from 'three';
import {yardMeshData,sceneryTerrainMeshData} from './timber-terrain.ts';
import {makeTimberGroundMaterial} from './timber-ground-finish.ts';
import {mineLanternSpill,mineThreshold} from './arena-layout.ts';
import {makeReferenceGrass} from './reference-grass.ts';
// Broad continuous dirt routes, rather than randomly scattered patches.
// These are layout colours, not final grass or terrain materials.
import {pathDistance} from './reference-paths.ts';
export function paintGround(g:THREE.BufferGeometry){
 const p=g.getAttribute('position'),colors=new Float32Array(p.count*3),turfMix=new Float32Array(p.count);
 const grass=new THREE.Color(0x899f50),moss=new THREE.Color(0x657d46),dirt=new THREE.Color(0xb78d62),
  wear=new THREE.Color(0xd0ae81),shoulder=new THREE.Color(0x9e8659),bed=new THREE.Color(0x7b795e),mineSoil=new THREE.Color(0x8e806b),mineRock=new THREE.Color(0x6a685c),lantern=new THREE.Color(0xe4ab69),c=new THREE.Color(),mine=new THREE.Color();
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i),y=p.getY(i),dist=pathDistance(x,z);
  // Feet wear the center of the paths. Broken shoulders mingle into the
  // meadow, while broad moss/earth variation breaks up the uniform lawn.
  // Bake into existing vertex colors: no new material, texture or draw.
  const broad=.5+.5*Math.sin(x*.45+z*.28)*Math.cos(z*.49-x*.21);
  const grain=.25*Math.sin(x*1.73+z*.81)+.17*Math.cos(z*2.7-x*.93);
  const edge=dist+grain*.65;
  const turf=THREE.MathUtils.smoothstep(edge,1.08,2.18);
  const stone=mineThreshold(x,z);
  turfMix[i]=turf*(1-stone);
  const verge=THREE.MathUtils.smoothstep(edge,.78,1.60);
  c.copy(wear).lerp(dirt,verge).lerp(shoulder,verge*.38);
  c.lerp(grass,turf).lerp(moss,turf*broad*.47);
  if(z>8&&y<-.03)c.lerp(bed,THREE.MathUtils.smoothstep(-y,.025,.52));
  // A dry stone-and-soil threshold only, through the existing color
  // buffer. Both navigation gradients and the physical ground remain.
  if(stone>0)c.lerp(mine.copy(mineSoil).lerp(mineRock,THREE.MathUtils.clamp(.56+grain*.7,0,1)),stone);
  // Warm spill is baked into this same color buffer. No point lights or shadow passes.
  const spill=mineLanternSpill(x,z);
  if(spill>0)c.lerp(lantern,spill*.31);
  c.multiplyScalar(1+grain*.12);
  colors.set([c.r,c.g,c.b],i*3);
 }g.setAttribute('color',new THREE.BufferAttribute(colors,3));g.setAttribute('timberTurf',new THREE.BufferAttribute(turfMix,1));return g;
}
export function makeReferenceGround(){
 const group=new THREE.Group(),data=yardMeshData(),g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.BufferAttribute(data.vertices,3));g.setIndex(new THREE.BufferAttribute(data.indices,1));g.computeVertexNormals();paintGround(g);
 const mat=makeTimberGroundMaterial();
 const yard=new THREE.Mesh(g,mat);yard.name='physical-yard-surface';yard.receiveShadow=true;// The shallow terrain receives structure/character shadows but must not
 // cast a low-resolution shadow onto its own triangles or the creek seam.
 yard.castShadow=false;group.add(yard);
 // Distant forest floor is scenery only, below the playable terrain.
 const sd=sceneryTerrainMeshData(),sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.BufferAttribute(sd.vertices,3));sg.setIndex(new THREE.BufferAttribute(sd.indices,1));sg.computeVertexNormals();
 const scenery=new THREE.Mesh(sg,new THREE.MeshStandardMaterial({color:0x738a55,roughness:1,flatShading:true}));scenery.name='scenery-only-hills';scenery.receiveShadow=true;scenery.castShadow=false;group.add(scenery,makeReferenceGrass(pathDistance));
 group.visible=false;return group;
}
