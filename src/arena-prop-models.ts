import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {PropKind} from './ragdoll.ts';

// Original, texture-free low-poly models. Each is a single draw call with
// baked vertex colours, fitting the same unit envelope as its rigid body.
const material=new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.88});
const palette=[0x9b6239,0xa96d40,0xb67c48,0x96603b,0xc18a54,0xad7545];
class Builder{
 private pieces:THREE.BufferGeometry[]=[];
 add(geo:THREE.BufferGeometry,color:number,position=[0,0,0],rotation=[0,0,0]){
  const g=geo.index?geo.toNonIndexed():geo;g.rotateX(rotation[0]);g.rotateY(rotation[1]);g.rotateZ(rotation[2]);g.translate(position[0],position[1],position[2]);
  g.deleteAttribute('uv');const c=new THREE.Color(color),n=g.getAttribute('position').count,colors=new Float32Array(n*3);
  for(let i=0;i<n;i++){colors[i*3]=c.r;colors[i*3+1]=c.g;colors[i*3+2]=c.b;}
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));this.pieces.push(g);
 }
 box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rz=0){this.add(new THREE.BoxGeometry(w,h,d),c,[x,y,z],[0,0,rz]);}
 finish(){const g=mergeGeometries(this.pieces);if(!g)throw Error('Prop geometry merge failed');for(const p of this.pieces)p.dispose();g.computeBoundingBox();g.computeBoundingSphere();return g;}
}
function barrel(){
 const b=new Builder(),n=12,levels=[[-.48,.412],[-.34,.455],[0,.49],[.34,.455],[.48,.412]];
 b.add(new THREE.CylinderGeometry(.405,.405,.96,n),0x6d432e);
 for(let i=0;i<n;i++){
  const a=(i-.49)*Math.PI*2/n,c=(i+.49)*Math.PI*2/n,verts:number[]=[];
  for(let j=0;j<levels.length-1;j++){
   const [y,r]=levels[j],[Y,R]=levels[j+1];
   const p=[Math.cos(a)*r,y,Math.sin(a)*r],q=[Math.cos(c)*r,y,Math.sin(c)*r],P=[Math.cos(a)*R,Y,Math.sin(a)*R],Q=[Math.cos(c)*R,Y,Math.sin(c)*R];
   verts.push(...p,...P,...q,...q,...P,...Q);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.computeVertexNormals();b.add(g,palette[i%palette.length]);
 }
 // Dark forged iron hoops, with raised rivets and wooden end caps.
 for(const [y,r] of [[-.35,.463],[0,.5],[.35,.463]]){
  b.add(new THREE.CylinderGeometry(r,r,.064,n,1,true),0x414951,[0,y,0]);
  for(let i=0;i<n;i+=3){const a=i*Math.PI*2/n; b.add(new THREE.IcosahedronGeometry(.019,0),0x81868a,[Math.cos(a)*r,y,Math.sin(a)*r]);}
 }
 for(const sign of [-1,1]){
  b.add(new THREE.CylinderGeometry(.412,.412,.035,n),0x87512e,[0,sign*.4825,0]);
  for(const z of [-.24,-.08,.08,.24]){
   const w=Math.sqrt(.385**2-z*z)*2;b.box(0,sign*.499,z,w,.002,.009,0x503320);
  }
 }
 return b.finish();
}
function crate(){
 const b=new Builder();b.box(0,0,0,.91,.91,.91,0x66442d);
 for(let i=0;i<5;i++){
  const k=-.36+i*.18,c=palette[(i+2)%palette.length];
  for(const sign of [-1,1]){
   b.box(k,0,sign*.463,.174,.91,.035,c);b.box(sign*.463,0,k,.035,.91,.174,palette[i%6]);b.box(k,sign*.463,0,.174,.035,.91,c);
  }
 }
 for(const sign of [-1,1]){
  for(const k of [-.435,.435]){
   b.box(k,0,sign*.480,.12,.99,.04,0xc69458);b.box(0,k,sign*.480,.99,.12,.04,0xb78046);
   b.box(sign*.480,k,0,.04,.12,.99,0xb78046);b.box(sign*.480,0,k,.04,.99,.12,0xc69458);
   b.box(k,sign*.48,0,.12,.04,.99,0xc69458);
  }
  b.box(0,0,sign*.48,.105,1.08,.035,0x9c6638,sign*.7854);
  for(const x of [-.435,.435])for(const y of [-.435,.435])b.add(new THREE.IcosahedronGeometry(.023,0),0x53514b,[x,y,sign*.487]);
 }
 return b.finish();
}
function stone(){
 const b=new Builder();
 // Bevelled hewn boulder, with asymmetrical octagonal rings and triangular
 // chisel facets. Not a smooth sphere; its silhouette matches the block.
 const ring=[[-.34,-.5],[.32,-.5],[.5,-.31],[.5,.30],[.34,.5],[-.31,.5],[-.5,.29],[-.5,-.34]];
 const rows=[[-.5,.79],[-.33,1],[.27,1],[.5,.76]];
 const pts=rows.map(([y,s],j)=>ring.map(([x,z],i)=>[x*s,y,z*s+(j===2&&i===1?.018:0)]));
 const colors=[0x87908a,0x929b95,0x737e79,0xa3a9a0,0x818b87,0x6c7774];
 const tri=(a:number[],c:number[],d:number[],color:number)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([...a,...c,...d],3));g.computeVertexNormals();b.add(g,color);};
 for(let j=0;j<3;j++)for(let i=0;i<8;i++){const k=(i+1)%8;tri(pts[j][i],pts[j+1][i],pts[j][k],colors[(i+j*2)%6]);tri(pts[j][k],pts[j+1][i],pts[j+1][k],colors[(i+j*2+1)%6]);}
 for(let i=0;i<8;i++){const k=(i+1)%8;tri([0,-.5,0],pts[0][i],pts[0][k],0x687470);tri([0,.5,0],pts[3][k],pts[3][i],colors[(i+3)%6]);}
 return b.finish();
}
function log(){const b=new Builder();b.add(new THREE.CylinderGeometry(.49,.50,.96,10),0x765034);for(let i=0;i<10;i++){const a=i*Math.PI/5;b.add(new THREE.BoxGeometry(.045,.92,.07),i%2?0x94613c:0x68472e,[Math.cos(a)*.475,0,Math.sin(a)*.475],[0,-a,0]);}for(const sign of [-1,1]){b.add(new THREE.CylinderGeometry(.44,.44,.022,10),0xd2a673,[0,sign*.489,0]);for(const r of [.13,.25,.35])b.add(new THREE.TorusGeometry(r,.012,4,10),0x93643d,[0,sign*.501,0],[Math.PI/2,0,0]);}return b.finish();}
function fragment(){const b=new Builder();b.box(0,0,0,.94,.96,.94,0x96643e);for(const s of [-1,1]){b.box(0,0,s*.48,.96,.94,.035,0xc08b56);b.box(s*.48,0,0,.035,.94,.96,0xab7747);b.box(0,s*.48,0,.94,.035,.94,0xc99a65);}return b.finish();}
type ModelKind=PropKind|'log'|'fragment';
const cache=new Map<ModelKind,THREE.BufferGeometry>();
export function makeArenaProp(kind:ModelKind){
 let g=cache.get(kind);if(!g){g=kind==='barrel'?barrel():kind==='crate'?crate():kind==='log'?log():kind==='fragment'?fragment():stone();cache.set(kind,g);}
 const m=new THREE.Mesh(g,material);m.name='arena-'+kind;m.castShadow=true;m.receiveShadow=true;return m;
}
