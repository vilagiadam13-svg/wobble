import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {Team} from './ragdoll.ts';

const cache=new Map<string,THREE.BufferGeometry>();
export function ramKitGeometry(team:Team,id:string){
 const key=team+':'+id,cached=cache.get(key);if(cached)return cached;
 const geo:THREE.BufferGeometry[]=[],fabric=team==='red'?0x884735:0x326172,leather=0x43332a,binding=0x262727,brass=0xb08a50;
 const put=(input:THREE.BufferGeometry,color:number,x:number,y:number,z:number,rz=0,sx=1,sy=1,sz=1)=>{
  const g=input.index?input.toNonIndexed():input;if(g!==input)input.dispose();
  g.scale(sx,sy,sz);g.rotateZ(rz);g.translate(x,y,z);g.deleteAttribute('uv');
  const c=new THREE.Color(color),colors=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3){colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b;}
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));geo.push(g);
 };
 const sphere=(color:number,x:number,y:number,z:number,sx:number,sy:number,sz:number,rz=0)=>put(new THREE.SphereGeometry(1,10,5),color,x,y,z,rz,sx,sy,sz);
 const box=(color:number,x:number,y:number,z:number,w:number,h:number,d:number,rz=0)=>put(new THREE.BoxGeometry(w,h,d),color,x,y,z,rz);
 if(id==='bucket-shell'){
  // Open rugby-style cap: bare brow/eyes and mouth below the rim; bulky
  // ears, stitched leather, and two soft rolled bumpers above the temple.
  put(new THREE.SphereGeometry(1,14,5,0,Math.PI*2,0,Math.PI*.50),fabric,0,.097,-.019,0,.288,.220,.285);
  put(new THREE.CylinderGeometry(.278,.281,.038,14,1,true),binding,0,.099,-.019,0,1,1,.995);
  for(const s of [-1,1]){
   sphere(leather,s*.242,-.021,-.077,.072,.149,.143,-s*.13);
   sphere(fabric,s*.283,.032,-.075,.050,.105,.116,-s*.20);
   sphere(brass,s*.252,.008,.042,.022,.023,.023);
   const roll=new THREE.CatmullRomCurve3([
    new THREE.Vector3(s*.23,.148,.073),new THREE.Vector3(s*.276,.229,.028),
    new THREE.Vector3(s*.254,.291,-.030),new THREE.Vector3(s*.173,.332,-.060),
    new THREE.Vector3(s*.130,.305,-.047),
   ]);
   put(new THREE.TubeGeometry(roll,9,.044,6,false),leather,0,0,0);
   for(let i=0;i<3;i++)box(brass,s*(.115+i*.037),.128,.237-i*.020,.013,.010,.009,s*.18);
  }
  sphere(binding,0,.230,-.175,.032,.087,.121);
 }else if(id.endsWith('pauldron')){
  const s=id.startsWith('left')?-1:1;
  sphere(leather,s*.101,.074,0,.103,.155,.158,s*.20);
  for(const y of [.023,.093,.162])sphere(fabric,s*.130,y,0,.073,.043,.144,s*.14);
  for(const z of [-.114,.114])sphere(brass,s*.165,.092,z,.018,.018,.015);
 }else if(id==='breastplate'||id==='backplate'){
  const side=id==='breastplate'?1:-1;
  sphere(leather,0,.012,side*.174,.295,.265,.097);
  for(let i=0;i<5;i++){
   const x=(i-2)*.103,y=.010,p=1-(Math.abs(i-2)*.15);
   sphere(fabric,x,y,side*(.244-Math.abs(x)*.25),.055,.231*p,.030);
  }
  for(const s of [-1,1])box(binding,s*.170,.005,side*.244,.046,.446,.016,-s*.21);
  box(brass,0,.051,side*.278,.064,.045,.013,Math.PI/4);
 }else return null;
 const combined=mergeGeometries(geo)!;for(const g of geo)g.dispose();combined.computeBoundingBox();combined.computeBoundingSphere();cache.set(key,combined);return combined;
}
