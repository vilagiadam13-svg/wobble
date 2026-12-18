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
 // Small forest-floor clumps at the dry edges. A few broad leaf
 // silhouettes break up the grass without changing the route or adding
 // meshes, textures, animation or shadow casters.
 const undergrowth=makeFernPatches(pathDistance,obstructed);
 // Both bank reeds and dry understory use part of the existing meadow budget.
 const tuftBudget=Math.floor((4500-(positions.length+undergrowth.positions.length)/9)/3);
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
 const fernStart=positions.length/3;
 positions.push(...undergrowth.positions);colors.push(...undergrowth.colors);
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();geometry.computeBoundingSphere();
 const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1,flatShading:true}));
 mesh.name='batched-grass';mesh.userData.reedRoots=reedRoot;mesh.userData.reedVertices=reedRoot.length*13;mesh.userData.fernRoots=undergrowth.roots;mesh.userData.fernStart=fernStart;mesh.receiveShadow=true;mesh.castShadow=false;return mesh;
}

const FERN_CENTRES=[
 [-16,-12],[-14,-8],[-13,-2],[-16,2],[-16,6],[-12,6],[-16,10],[-13,11],
 [12,-13],[15,-8],[11,-6],[15,-3],[16,5],[17,8],[15,11],[11,12],
] as const;
function makeFernPatches(pathDistance:(x:number,z:number)=>number,obstructed:(x:number,z:number)=>boolean){
 const positions:number[]=[],colors:number[]=[],roots:number[]=[];
 const base=new THREE.Color(0x536e3c),edge=new THREE.Color(0x84934e),bud=new THREE.Color(0x9ca65c);
 const tri=(a:number[],b:number[],c:number[],ca:THREE.Color,cb:THREE.Color,cc:THREE.Color)=>{
  positions.push(...a,...b,...c);colors.push(ca.r,ca.g,ca.b,cb.r,cb.g,cb.b,cc.r,cc.g,cc.b);
 };
 for(const [i,[ox,oz]] of FERN_CENTRES.entries())for(let j=0;j<2;j++){
  const heading=i*2.399963+j*1.13;
  const x=ox+Math.cos(heading)*(j?.48:.12),z=oz+Math.sin(heading)*(j?.48:.12),h=terrainHeight(x,z);
  if(h<WATER_Y+.24||pathDistance(x,z)<2.06||obstructed(x,z)||z>10.9&&CROSSINGS.some(c=>Math.abs(x-c)<BRIDGE_WIDTH/2+.92))continue;
  const anchors=[-.45,.45].flatMap(dx=>[-.45,.45].map(dz=>terrainHeight(x+dx,z+dz)));
  if(Math.max(...anchors)-Math.min(...anchors)>.25)continue;
  const y=h-.025,scale=(j?.72:1)*(1+i%3*.15),root=[x,y,z];roots.push(x,y,z);
  for(let f=0;f<5;f++){
   const a=heading+f*Math.PI*2/5,dx=Math.cos(a),dz=Math.sin(a);
   const length=(.31+f%3*.034)*scale, rise=(.26+(f+1)%3*.043)*scale, width=(.052+f%2*.013)*scale;
   const shoulder=[x+dx*length*.44,y+rise*.74,z+dz*length*.44];
   const rib=[x+dx*length*.64,y+rise,z+dz*length*.64],tip=[x+dx*length,y+rise*.95,z+dz*length];
   const left=[shoulder[0]-dz*width,shoulder[1]-.015,shoulder[2]+dx*width];
   const right=[shoulder[0]+dz*width,shoulder[1]-.015,shoulder[2]-dx*width];
   tri(root,left,rib,base,edge,bud);tri(root,rib,right,base,bud,edge);
   tri(left,tip,rib,edge,bud,bud);tri(right,rib,tip,edge,bud,bud);
   // One small paired notch makes the frond read as foliage rather than a broad grass blade.
   const leaf=[x+dx*length*.27,y+rise*.61,z+dz*length*.27];
   const leftLeaf=[leaf[0]-dz*width*1.13,leaf[1]+.016,leaf[2]+dx*width*1.13];
   const rightLeaf=[leaf[0]+dz*width*1.13,leaf[1]+.016,leaf[2]-dx*width*1.13];
   tri(root,leftLeaf,shoulder,base,edge,bud);tri(root,shoulder,rightLeaf,base,bud,edge);
  }
 }
 return {positions,colors,roots};
}
