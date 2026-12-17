import * as THREE from 'three';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';
import {barrelPanels,isBarrelLid,staveVertices} from './barrel-shell.ts';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {PropKind} from './ragdoll.ts';
import {cratePanels,type CratePanel} from './crate-shell.ts';
import {HEAVY_STONE_FACETS,HEAVY_STONE_UNDERSIDE} from './stone-palette.ts';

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
function barrelPanelMesh(p:CratePanel){
 const b=new Builder(),{x:w,y:h,z:t}=p.size;
 if(isBarrelLid(p)){
  b.add(new THREE.CylinderGeometry(w/2,w/2,h,12),0xa97543);
  // Fine plank seams on both lid faces, inset inside the circular rim.
  for(const sign of [-1,1])for(const z of [-w*.30,-w*.10,w*.10,w*.30]){
   const length=2*Math.sqrt((w*.47)**2-z*z);
   b.box(0,sign*(h/2+.0008),z,length,.0016,w*.012,0x5c3a25);
  }
 }else{
  const a=staveVertices(p.size),points:THREE.Vector3[]=[];
  for(let i=0;i<a.length;i+=3)points.push(new THREE.Vector3(a[i],a[i+1],a[i+2]));
  b.add(new ConvexGeometry(points),palette[p.face%palette.length]);
  // Hoops split with their attached staves; no extra rigid bodies.
  for(const y of [-h*.35,0,h*.35]){
   const shift=y===0?0:-t*.16;
   b.box(0,y,t/2+shift+t*.045,w*(y===0?1:.95),h*.066,t*.09,0x414951);
   if(p.face%3===0)b.add(new THREE.IcosahedronGeometry(w*.065,0),0x81868a,[0,y,t/2+shift+t*.095]);
  }
 }
 const g=b.finish();g.applyQuaternion(new THREE.Quaternion(p.q.x,p.q.y,p.q.z,p.q.w));g.translate(p.p.x,p.p.y,p.p.z);return g;
}
function barrelGeometry(panels:CratePanel[]){
 const pieces=panels.map(barrelPanelMesh),g=mergeGeometries(pieces);
 for(const p of pieces)p.dispose();if(!g)throw Error('Barrel shell merge failed');
 g.computeBoundingBox();g.computeBoundingSphere();return g;
}
function barrel(){return barrelGeometry(barrelPanels({x:1,y:1,z:1}));}
export function makeBarrelFragment(panels:CratePanel[]){
 const m=new THREE.Mesh(barrelGeometry(panels),material);m.castShadow=true;m.receiveShadow=true;m.name='barrel-fragment';return m;
}
// Each panel is built as a real thin shell; frame ends meet instead of
// sharing the same exterior plane. Rivets sit above the frame surface.
function panelMesh(p:CratePanel){
 const b=new Builder(),{x:w,y:h,z:t}=p.size;
 const frame=Math.min(w,h)*.115,base=t*.68,trim=t*.32;
 for(let i=0;i<5;i++){const dx=w/5;b.box(-w/2+dx*(i+.5),0,-trim/2,dx-.003*w,h,base,palette[(i+p.face)%palette.length]);}
 for(const s of [-1,1]){
  b.box(s*(w-frame)/2,0,base/2,frame,h,trim,0xc69458);
  b.box(0,s*(h-frame)/2,base/2,w-2*frame,frame,trim,0xb78046);
 }
 const dx=w-2*frame,dy=h-2*frame,angle=Math.atan2(dy,dx);
 b.box(0,0,base/2,Math.min(w,h)*.083,Math.hypot(dx,dy)-Math.min(w,h)*.10,trim*.92,0xa46b3c,-angle+Math.PI/2);
 for(const x of [-1,1])for(const y of [-1,1])
  b.add(new THREE.IcosahedronGeometry(Math.min(w,h)*.016,0),0x53514b,[x*(w-frame)/2,y*(h-frame)/2,t/2+.006*Math.min(w,h)]);
 const g=b.finish();g.applyQuaternion(new THREE.Quaternion(p.q.x,p.q.y,p.q.z,p.q.w));g.translate(p.p.x,p.p.y,p.p.z);return g;
}
function shellGeometry(panels:CratePanel[]){
 const pieces=panels.map(panelMesh),g=mergeGeometries(pieces);
 for(const p of pieces)p.dispose();if(!g)throw Error('Crate shell merge failed');
 g.computeBoundingBox();g.computeBoundingSphere();return g;
}
function crate(){return shellGeometry(cratePanels({x:1,y:1,z:1}));}
export function makeCrateFragment(panels:CratePanel[]){
 const m=new THREE.Mesh(shellGeometry(panels),material);m.castShadow=true;m.receiveShadow=true;m.name='crate-fragment';return m;
}
function stone(){
 const b=new Builder();
 // Bevelled hewn boulder, with asymmetrical octagonal rings and triangular
 // chisel facets. Not a smooth sphere; its silhouette matches the block.
 const ring=[[-.34,-.5],[.32,-.5],[.5,-.31],[.5,.30],[.34,.5],[-.31,.5],[-.5,.29],[-.5,-.34]];
 const rows=[[-.5,.79],[-.33,1],[.27,1],[.5,.76]];
 const pts=rows.map(([y,s],j)=>ring.map(([x,z],i)=>[x*s,y,z*s+(j===2&&i===1?.018:0)]));
 const colors=HEAVY_STONE_FACETS;
 const tri=(a:number[],c:number[],d:number[],color:number)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([...a,...c,...d],3));g.computeVertexNormals();b.add(g,color);};
 for(let j=0;j<3;j++)for(let i=0;i<8;i++){const k=(i+1)%8;tri(pts[j][i],pts[j+1][i],pts[j][k],colors[(i+j*2)%6]);tri(pts[j][k],pts[j+1][i],pts[j+1][k],colors[(i+j*2+1)%6]);}
 for(let i=0;i<8;i++){const k=(i+1)%8;tri([0,-.5,0],pts[0][i],pts[0][k],HEAVY_STONE_UNDERSIDE);tri([0,.5,0],pts[3][k],pts[3][i],colors[(i+3)%6]);}
 return b.finish();
}
// A single closed, faceted trunk. Growth rings are coplanar vertex colours,
// not raised toruses or inset caps. Axis/size match the original collider.
export function makeLogGeometry(impact=false){
 const n=12,verts:number[]=[],colors:number[]=[];
 const bark=[0x86593f,0x956346,0xa36e4d,0x916045,0x80543d,0xa06c4c,0x936248,0x79513d,0x8c5c40,0xa57452,0x98674b,0x86563d];
 const scorched=[0x4a3530,0x513b33,0x624237,0x3c3030,0x49332d,0x5a4036,0x52342d,0x403031,0x5f4034,0x4c3730,0x594138,0x42322e];
 const ring=(y:number,r:number,phase:number)=>Array.from({length:n},(_,i)=>{
  const a=i*Math.PI*2/n,rr=r*(1+.035*Math.sin(i*2.7)+.018*Math.cos(i*4.3+phase));
  return [Math.cos(a)*rr+.012*Math.sin(phase),y,Math.sin(a)*rr+.009*Math.cos(phase)];
 });
 const rows=[ring(-.5,.474,0),ring(-.465,.491,.2),ring(-.16,.486,.7),ring(.20,.497,1.3),ring(.465,.479,1.8),ring(.5,.46,2)];
 const tri=(a:number[],b:number[],c:number[],ca:number,cb=ca,cc=ca)=>{
  verts.push(...a,...b,...c);for(const hex of [ca,cb,cc]){const color=new THREE.Color(hex);colors.push(color.r,color.g,color.b);}
 };
 // Subdivide a triangle in its own plane for an inset amber rune. This
 // introduces no overlapping paint layers or changed collision envelope.
 const rune=(a:number[],b:number[],c:number[],base:number,accent:number)=>{
  const center=a.map((v,k)=>(v+b[k]+c[k])/3),inset=(p:number[])=>p.map((v,k)=>center[k]+(v-center[k])*.61),A=inset(a),B=inset(b),C=inset(c);
  tri(a,b,B,base);tri(a,B,A,base);tri(b,c,C,base);tri(b,C,B,base);tri(c,a,A,base);tri(c,A,C,base);tri(A,B,C,accent);
 };
 for(let j=0;j<rows.length-1;j++)for(let i=0;i<n;i++){
  const k=(i+1)%n;
  const shade=impact?(j===0||j===4?(i%3===0?0x78838a:0x4b5358):scorched[i]):bark[i],other=impact?shade:bark[k];
  const a=rows[j][i],b=rows[j+1][i],c=rows[j][k],d=rows[j+1][k];
  if(impact&&j===2&&i%3===0){rune(a,b,c,shade,0xffa43e);rune(c,b,d,shade,0xe66a28);}
  else{tri(a,b,c,shade);tri(c,b,d,j===0||j===4?other:shade);}
 }
 // Flush cream-coloured end grain with subtle irregular nested growth lines.
 // Every face lies exactly on y=±.5, including the dark outer bark rim.
 const bands=[.14,.153,.29,.304,.46,.474,.62,.635,.77,.784,.91,1];
 const grain=impact?[0xffd98a,0xffad43,0xe8782d,0x5b3931,0xc95728,0x553832,0xaa4625,0x523633,0xd8833f,0x423032,0x875338,0x626e74]:[0xe6c59b,0xcfa77d,0xe5c39a,0xd1ae85,0xe4c49d,0xd0ab82,0xe3c199,0xcfa980,0xe7c69f,0xd2ac83,0xe8c9a3,0x8e6044];
 for(const sign of [-1,1]){
  const outer=rows[sign<0?0:rows.length-1],centre=[sign*.025,sign*.5,-.018];
  const bandPoints=(r:number)=>outer.map((p,i)=>{
   const t=r===1?1:r*(1+.027*Math.sin(i*2.1+sign));
   return [centre[0]+(p[0]-centre[0])*t,sign*.5,centre[2]+(p[2]-centre[2])*t];
  });
  const face=(a:number[],b:number[],c:number[],color:number)=>sign>0?tri(a,c,b,color):tri(a,b,c,color);
  let inner=bandPoints(bands[0]);
  for(let i=0;i<n;i++)face(centre,inner[i],inner[(i+1)%n],grain[0]);
  for(let j=1;j<bands.length;j++){const outerBand=bandPoints(bands[j]);for(let i=0;i<n;i++){
   const k=(i+1)%n;face(inner[i],outerBand[i],outerBand[k],grain[j]);face(inner[i],outerBand[k],inner[k],grain[j]);
  }inner=outerBand;}
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;
}
function log(){return makeLogGeometry();}
function fragment(){const b=new Builder();b.box(0,0,0,.94,.96,.94,0x96643e);for(const s of [-1,1]){b.box(0,0,s*.48,.96,.94,.035,0xc08b56);b.box(s*.48,0,0,.035,.94,.96,0xab7747);b.box(0,s*.48,0,.94,.035,.94,0xc99a65);}return b.finish();}
function ram(){const g=makeLogGeometry();g.rotateZ(Math.PI/2);g.computeBoundingBox();g.computeBoundingSphere();return g;}
function lever(){const b=new Builder();b.box(0,-.045,0,.49,.87,.49,0x64513d);b.box(0,.39,0,.94,.22,.94,0xb84937);return b.finish();}
type ModelKind=PropKind|'log'|'impact-log'|'fragment'|'ram'|'lever';
const cache=new Map<ModelKind,THREE.BufferGeometry>();
export function makeArenaProp(kind:ModelKind){
 let g=cache.get(kind);if(!g){g=kind==='barrel'?barrel():kind==='crate'?crate():kind==='log'?log():kind==='impact-log'?makeLogGeometry(true):kind==='fragment'?fragment():kind==='ram'?ram():kind==='lever'?lever():stone();cache.set(kind,g);}
 const m=new THREE.Mesh(g,material);m.name='arena-'+kind;m.castShadow=true;m.receiveShadow=true;return m;
}
