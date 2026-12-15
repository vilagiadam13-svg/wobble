import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {TIMBER,LOG_TRAP,RAM_TRAP,logCentres} from './arena-layout.ts';
import type {Part} from './ragdoll.ts';
export function makeTimberFort(){
 const group=new THREE.Group(),pieces:THREE.BufferGeometry[]=[];
 for(const d of TIMBER.decor){
  let g:THREE.BufferGeometry;
  if(d.shape==='box')g=new THREE.BoxGeometry(1,1,1);
  else if(d.shape==='cone')g=new THREE.ConeGeometry(.5,1,d.size.x>3?4:6);
  else g=new THREE.CylinderGeometry(.5,.5,1,7);
  if(g.index){const n=g.toNonIndexed();g.dispose();g=n;}
  g.scale(d.size.x,d.size.y,d.size.z);g.applyQuaternion(new THREE.Quaternion(d.q.x,d.q.y,d.q.z,d.q.w));g.translate(d.p.x,d.p.y,d.p.z);
  g.deleteAttribute('uv');const c=new THREE.Color(d.color),count=g.getAttribute('position').count,a=new Float32Array(count*3);
  for(let i=0;i<count;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b;}g.setAttribute('color',new THREE.BufferAttribute(a,3));pieces.push(g);
 }
 const geometry=mergeGeometries(pieces);for(const g of pieces)g.dispose();if(!geometry)throw Error('Timber geometry merge failed');
 geometry.computeBoundingSphere();const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.92}));mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
 const lashings=new THREE.Group(),rope=new THREE.MeshStandardMaterial({color:0xc2a06c,roughness:1});
 // Closed taut loops around the envelope of the actual three logs.
 const centres=logCentres(),first=centres[0],last=centres[centres.length-1],s=Math.sin(LOG_TRAP.angle),c=Math.cos(LOG_TRAP.angle),r=LOG_TRAP.radius+.023;
 for(const x of [-1.10,1.10]){
  const pts:THREE.Vector3[]=[];
  const point=(p:{y:number;z:number},theta:number)=>new THREE.Vector3(x,p.y+r*(c*Math.cos(theta)-s*Math.sin(theta)),p.z+r*(s*Math.cos(theta)+c*Math.sin(theta)));
  pts.push(point(first,0),point(last,0));
  for(let i=1;i<=12;i++)pts.push(point(last,i*Math.PI/12));
  pts.push(point(first,Math.PI));
  for(let i=1;i<12;i++)pts.push(point(first,Math.PI+i*Math.PI/12));
  const path=new THREE.CurvePath<THREE.Vector3>();
  for(let i=0;i<pts.length;i++)path.add(new THREE.LineCurve3(pts[i],pts[(i+1)%pts.length]));
  const m=new THREE.Mesh(new THREE.TubeGeometry(path,96,.027,6,true),rope);m.castShadow=true;m.receiveShadow=true;lashings.add(m);
 }
 const ramRig=new THREE.Group(),iron=new THREE.MeshStandardMaterial({color:0x5c5144,roughness:.72,metalness:.2});
 const rods=[-1.10,1.10].map(()=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(.032,.032,1,6),iron);m.castShadow=true;m.receiveShadow=true;ramRig.add(m);return m;});
 group.add(lashings,ramRig);
 function updateRam(part:Part|null,alpha:number){
  ramRig.visible=!!part;if(!part)return;
  const a=part.previous,b=part.current,p=new THREE.Vector3(a.p.x,a.p.y,a.p.z).lerp(new THREE.Vector3(b.p.x,b.p.y,b.p.z),alpha);
  const q=new THREE.Quaternion(a.q.x,a.q.y,a.q.z,a.q.w).slerp(new THREE.Quaternion(b.q.x,b.q.y,b.q.z,b.q.w),alpha);
  for(let i=0;i<2;i++){
   const x=i===0?-1.10:1.10,top=new THREE.Vector3(RAM_TRAP.pivot.x+x,RAM_TRAP.pivot.y,RAM_TRAP.pivot.z),bottom=new THREE.Vector3(x,0,0).applyQuaternion(q).add(p),delta=top.clone().sub(bottom);
   rods[i].position.copy(top).add(bottom).multiplyScalar(.5);rods[i].scale.y=delta.length();rods[i].quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  }
 }
 return {group,lashings,updateRam};
}
