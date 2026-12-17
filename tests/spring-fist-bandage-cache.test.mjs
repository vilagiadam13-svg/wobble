import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeSpringFist} from '../src/spring-fist-model.ts';

// Frozen pre-cache projection, independently reconstructing the original
// knuckle transform and original triangulation, not calling the new helper.
function original(){
 const knuckle=new THREE.Mesh(new THREE.IcosahedronGeometry(1,2),new THREE.MeshStandardMaterial({color:0xde4449,roughness:.8,flatShading:true}));
 knuckle.position.set(0,.018,.02);knuckle.scale.set(.165,.167,.19);knuckle.updateMatrixWorld(true);
 const normal=new THREE.Vector3(.8,.26,.7).normalize(),right=new THREE.Vector3(normal.z,0,-normal.x).normalize(),up=new THREE.Vector3().crossVectors(normal,right);
 const centre=knuckle.position.clone(),ray=new THREE.Raycaster(),result=[];
 for(const [index,angle] of [-Math.PI/4,Math.PI/4].entries()){
  const verts=[],indices=[],n=12,w=4;
  for(let j=0;j<=n;j++)for(let i=0;i<=w;i++){
   const x=(i/w-.5)*.019,y=(j/n-.5)*.076;
   const a=x*Math.cos(angle)-y*Math.sin(angle),b=x*Math.sin(angle)+y*Math.cos(angle);
   const from=centre.clone().addScaledVector(normal,1).addScaledVector(right,a).addScaledVector(up,b);
   ray.set(from,normal.clone().negate());const hit=ray.intersectObject(knuckle,false)[0];assert.ok(hit);
   const p=hit.point.addScaledVector(normal,.002+index*.0012);verts.push(p.x,p.y,p.z);
  }
  for(let j=0;j<n;j++)for(let i=0;i<w;i++){const a=j*(w+1)+i,b=a+1,c=a+w+1,d=c+1;indices.push(a,b,d,a,d,c);}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geometry.setIndex(indices);geometry.computeVertexNormals();result.push(geometry);
 }
 return result;
}
const strips=m=>m.glove.getObjectByName('glove-bandage-x').children;
test('64 fist models project exactly once and share only immutable strip geometry',()=>{
 let rays=0;const native=THREE.Raycaster.prototype.intersectObject;THREE.Raycaster.prototype.intersectObject=function(...args){rays++;return native.apply(this,args);};
 let models;try{models=Array.from({length:64},()=>makeSpringFist());}finally{THREE.Raycaster.prototype.intersectObject=native;}
 assert.equal(rays,130);
 const oracle=original(),first=strips(models[0]),meshes=new Set(),geometries=new Set();
 for(const model of models)for(const [i,strip] of strips(model).entries()){
  meshes.add(strip);geometries.add(strip.geometry);assert.equal(strip.geometry,first[i].geometry);
  for(const name of ['position','normal'])assert.deepEqual(strip.geometry.attributes[name].array,oracle[i].attributes[name].array);
  assert.deepEqual(strip.geometry.index.array,oracle[i].index.array);
 }
 assert.equal(meshes.size,128);assert.equal(geometries.size,2);
 models[0].glove.position.set(5,6,7);first[0].position.x=2;
 assert.deepEqual(models[1].glove.position.toArray(),[0,0,0]);assert.equal(strips(models[1])[0].position.x,0);
 console.log('FIST_BANDAGE_CACHE',{rays,originalRays:64*130,meshes:meshes.size,geometries:geometries.size});
});
