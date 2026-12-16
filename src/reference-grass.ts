import * as THREE from 'three';
import {TIMBER,TIMBER_PROP_LAYOUT} from './arena-layout.ts';
import {terrainHeight,WATER_Y,CROSSINGS,BRIDGE_WIDTH} from './timber-terrain.ts';
import {rotate,v} from './ragdoll.ts';
// One static mesh. No per-blade objects, shadows, animation or colliders.
export function makeReferenceGrass(pathDistance:(x:number,z:number)=>number){
 let seed=90317;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const positions:number[]=[],colors:number[]=[],palette=[0x829342,0x98a852,0xb0b964,0x677e39].map(c=>new THREE.Color(c));
 const footprints=TIMBER.blocks.filter(b=>!b.navIgnore&&b.p.y-b.size.y/2<1.6).map(b=>{
  const a=rotate(v(b.size.x/2,0,0),b.q),c=rotate(v(0,0,b.size.z/2),b.q),d=rotate(v(0,b.size.y/2,0),b.q);
  return {x:b.p.x,z:b.p.z,rx:Math.abs(a.x)+Math.abs(c.x)+Math.abs(d.x),rz:Math.abs(a.z)+Math.abs(c.z)+Math.abs(d.z)};
 });
 let tufts=0;
 for(let i=0;i<11500&&tufts<1500;i++){
  const x=-19.65+rand()*39.3,z=-19.65+rand()*39.3,y=terrainHeight(x,z);
  if(y<WATER_Y+.16||pathDistance(x,z)<1.50+rand()*.45)continue;
  if(z>11.45&&z<18.55&&CROSSINGS.some(c=>Math.abs(x-c)<BRIDGE_WIDTH/2+.24))continue;
  if(footprints.some(b=>Math.abs(b.x-x)<b.rx+.08&&Math.abs(b.z-z)<b.rz+.08)||TIMBER_PROP_LAYOUT.some(p=>Math.hypot(x-p.x,z-p.z)<.64))continue;
  const noise=.5+.5*Math.sin(x*1.1+z*.56)*Math.cos(z*.83-x*.4);
  if(rand()>noise*.8+.12)continue;
  tufts++;
  for(let k=0;k<3;k++){
   const a=rand()*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a),bx=x+(rand()-.5)*.11,bz=z+(rand()-.5)*.11;
   const by=terrainHeight(bx,bz)-.015,h=.10+rand()*.18,w=.026+rand()*.025,lean=.045+rand()*.055;
   positions.push(bx-dx*w,by,bz-dz*w,bx+dx*w,by,bz+dz*w,bx+dz*lean,by+h,bz-dx*lean);
   const c=palette[Math.floor(rand()*palette.length)];for(let j=0;j<3;j++){const f=j===2?1.12:.84;colors.push(c.r*f,c.g*f,c.b*f);}
  }
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();geometry.computeBoundingSphere();
 const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1,flatShading:true}));
 mesh.name='batched-grass';mesh.receiveShadow=true;mesh.castShadow=false;return mesh;
}
