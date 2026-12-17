import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createCostume} from '../prototypes/equipment/trickster-bruiser-geometry.mjs';
import {batchCostume} from '../prototypes/equipment/costume-batches.mjs';
const eps=2e-6;
test('static costume batches preserve each exact rigid mount, transformed triangle, shade and held weapon',()=>{
 for(const team of ['red','blue'])for(const kind of ['trickster','bruiser']){
  const model=createCostume(kind,team),before=model.stats(),weapon=model.weapon.children.slice(),eye=model.root.getObjectByName('wobbler-eyes'),r=batchCostume(model),after=model.stats();
  assert.ok(r.removed>=15&&after.meshes===before.meshes-r.removed);
  assert.equal(after.triangles,before.triangles);assert.equal(model.root.getObjectByName('wobbler-eyes'),eye);
  assert.deepEqual(model.weapon.children,weapon);
  for(const {mount,mesh,sources} of r.created){
   assert.equal(mesh.parent,mount);let offset=0;
   const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal,c=mesh.geometry.attributes.color;
   for(const s of sources){
    assert.equal(s.parent,null);const geo=s.geometry,index=geo.index,sp=geo.attributes.position,sn=geo.attributes.normal,sc=geo.attributes.color;
    s.updateMatrix();const nm=new THREE.Matrix3().getNormalMatrix(s.matrix),count=index?.count??sp.count;
    for(let i=0;i<count;i++){
     const j=index?index.getX(i):i;
     const a=new THREE.Vector3().fromBufferAttribute(sp,j).applyMatrix4(s.matrix);
     const b=new THREE.Vector3().fromBufferAttribute(p,offset+i);
     const na=new THREE.Vector3().fromBufferAttribute(sn,j).applyNormalMatrix(nm);
     const nb=new THREE.Vector3().fromBufferAttribute(n,offset+i);
     assert.ok(a.distanceTo(b)<eps);assert.ok(na.distanceTo(nb)<eps);
     const col=s.material.color,original=s.material.vertexColors?new THREE.Vector3().fromBufferAttribute(sc,j):new THREE.Vector3(1,1,1);
     original.multiply(new THREE.Vector3(col.r,col.g,col.b));assert.ok(original.distanceTo(new THREE.Vector3().fromBufferAttribute(c,offset+i))<eps);
    }
    offset+=count;
   }
   assert.equal(offset,p.count);
  }
  for(const pose of ['ready','held']){
   model.setPose(pose);const actual=model.stats(),expected=createCostume(kind,team);expected.setPose(pose);
   assert.deepEqual(actual.fit,expected.stats().fit);assert.equal(actual.gripError,0);
   assert.ok(model.weapon.quaternion.angleTo(expected.weapon.quaternion)<eps);
  }
  console.log('COSTUME_BATCH',JSON.stringify({kind,team,original:before.meshes,batches:after.meshes,triangles:after.triangles,merged:r.original,removed:r.removed}));
 }
});
