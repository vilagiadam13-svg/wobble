import * as THREE from 'three';
import {TIMBER,TIMBER_PROP_LAYOUT} from './arena-layout.ts';
import {terrainHeight,WATER_Y,CROSSINGS,BRIDGE_WIDTH,creekCenter} from './timber-terrain.ts';
import {rotate,v} from './ragdoll.ts';
// One static mesh. No per-blade objects, shadows, animation or colliders.
export function makeReferenceGrass(pathDistance:(x:number,z:number)=>number){
 let seed=90317;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const positions:number[]=[],colors:number[]=[],palette=[0x829342,0x98a852,0xb0b964,0x677e39].map(c=>new THREE.Color(c));
 const footprints=TIMBER.blocks.filter(b=>!b.navIgnore&&b.p.y-b.size.y/2<1.6).map(b=>{
  const a=rotate(v(b.size.x/2,0,0),b.q),c=rotate(v(0,0,b.size.z/2),b.q),d=rotate(v(0,b.size.y/2,0),b.q);
  return {x:b.p.x,z:b.p.z,rx:Math.abs(a.x)+Math.abs(c.x)+Math.abs(d.x),rz:Math.abs(a.z)+Math.abs(c.z)+Math.abs(d.z)};
 });
 const obstructed=(x:number,z:number)=>footprints.some(b=>Math.abs(b.x-x)<b.rx+.19&&Math.abs(b.z-z)<b.rz+.19)||
  TIMBER_PROP_LAYOUT.some(p=>Math.hypot(x-p.x,z-p.z)<.77);
 const reedRoot:number[]=[];
 // A thin wet-bank band already exists in the terrain. Add clustered,
 // rooted silhouettes on that band, not on walkways or in open water.
 for(const side of [-1,1])for(let x=-15.8;x<13.9;x+=.5){
  const n=.5+.5*Math.sin(x*1.03+side*2.7)*Math.cos(x*.31);
  if(n<.37||CROSSINGS.some(c=>Math.abs(x-c)<BRIDGE_WIDTH/2+.63))continue;
  const centre=creekCenter(x);
  for(let offset=.62;offset<3.65;offset+=.085){
   const z=centre+side*offset,y=terrainHeight(x,z);
   if(y<WATER_Y+.045||y>WATER_Y+.22)continue;
   if(z<19.1&&pathDistance(x,z)>1.65&&!obstructed(x,z))reedRoot.push(x,y-.025,z);
   break;
  }
 }
 const reedColors=[0x526d3e,0x829049,0xb6aa60,0xa38351].map(c=>new THREE.Color(c));
 const triangle=(a:number[],b:number[],c:number[],from:THREE.Color,to:THREE.Color)=>{
  positions.push(...a,...b,...c);colors.push(from.r,from.g,from.b,from.r,from.g,from.b,to.r,to.g,to.b);
 };
 for(let i=0;i<reedRoot.length;i+=3){
  const x=reedRoot[i],z=reedRoot[i+2];
  for(let k=0;k<4;k++){
   const a=rand()*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a),w=.028+rand()*.015,h=.32+rand()*.32;
   const shift=(rand()-.5)*.11,bx=x+dz*shift,bz=z-dx*shift,by=terrainHeight(bx,bz)-.02;
   const lean=.08+rand()*.15,base=[bx-dx*w,by,bz-dz*w],other=[bx+dx*w,by,bz+dz*w];
   const mid=[bx+dz*lean*.44,by+h*.52,bz-dx*lean*.44],top=[bx+dz*lean,by+h,bz-dx*lean];
   const inner=[mid[0]+dx*w*.64,mid[1],mid[2]+dz*w*.64];
   triangle(base,other,mid,reedColors[0],reedColors[1]);triangle(other,inner,mid,reedColors[1],reedColors[2]);triangle(mid,inner,top,reedColors[1],reedColors[2]);
   if(k===0){
    const end=[top[0]+dz*.028,top[1]+.105,top[2]-dx*.028];
    triangle([top[0]-dx*.035,top[1]-.03,top[2]-dz*.035],[top[0]+dx*.035,top[1]-.03,top[2]+dz*.035],end,reedColors[3],reedColors[2]);
   }
  }
 }
 // Spend existing meadow triangles on the more legible foreground
 // reeds instead of adding GPU work or another batch.
 const tuftBudget=Math.floor((4500-positions.length/9)/3);
 let tufts=0;
 for(let i=0;i<11500&&tufts<tuftBudget;i++){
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
 mesh.name='batched-grass';mesh.userData.reedRoots=reedRoot;mesh.userData.reedVertices=reedRoot.length*13;mesh.receiveShadow=true;mesh.castShadow=false;return mesh;
}
