import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {TIMBER} from './arena-layout.ts';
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
 for(const x of [-.94,.94]){
  const pts=[new THREE.Vector3(x,.66,-6.76),new THREE.Vector3(x,1.49,-6.41),new THREE.Vector3(x,1.26,-5.70),new THREE.Vector3(x,1.03,-5.00),new THREE.Vector3(x,.42,-4.66)];
  const line=new THREE.CatmullRomCurve3(pts);const m=new THREE.Mesh(new THREE.TubeGeometry(line,18,.035,5,false),rope);m.castShadow=true;lashings.add(m);
 }
 group.add(lashings);return {group,lashings};
}
