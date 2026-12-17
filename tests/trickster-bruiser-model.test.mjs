import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createCostume,compareBats,modelStats} from '../prototypes/equipment/trickster-bruiser-geometry.mjs';
import {BAT_SCALE,GRIP_ROTATION,litSegments} from '../src/thunder-bat.ts';
import {REST} from '../src/spring-fist.ts';
import {RIG} from '../prototypes/equipment/knight-geometry.mjs';
const eps=1e-6;
test('two costumes retain nominal rig mounts, distinct light outfits and exact palm-local weapon binds',()=>{
 for(const team of ['red','blue'])for(const kind of ['trickster','bruiser']){
  const model=createCostume(kind,team);
  assert.deepEqual([...model.mounts.keys()],RIG.map(([n])=>n));
  assert.ok(model.root.getObjectByName(kind==='trickster'?'left-floppy-cap':'neo-chest'));
  assert.ok(model.root.getObjectByName(kind==='trickster'?'cloth-tail-1-1':'neo-knee-1'));
  const garment=model.root.getObjectByName(kind==='trickster'?'sculpted-tunic':'neo-undersuit');assert.ok(garment);garment.geometry.computeBoundingBox();const b=garment.geometry.boundingBox;assert.ok(b.max.x>.30&&b.max.z>.17&&b.min.z<-.17);assert.ok(garment.geometry.attributes.position.count>=240);assert.ok(model.root.getObjectByName(kind==='trickster'?'left-shoe-cover':'neo-boot--1')&&model.root.getObjectByName(kind==='trickster'?'right-shoe-cover':'neo-boot-1'));
  if(kind==='bruiser'){
   const chest=model.root.getObjectByName('neo-chest'),back=model.root.getObjectByName('neo-back-plate');assert.ok(back);chest.geometry.computeBoundingBox();const cb=chest.geometry.boundingBox;assert.ok(cb.max.z-cb.min.z>.045&&cb.max.x<.27);
   for(const side of [-1,1]){const name=side<0?'left':'right';for(const [part,id] of [['upper arm','neo-shoulder'],['forearm','neo-forearm'],['thigh','neo-thigh'],['shin','neo-knee'],['foot','neo-toe']])assert.equal(model.root.getObjectByName(id+'-'+side).parent,model.mounts.get(name+' '+part));}
   for(const name of ['neo-team-chest','neo-team-back','neo-team-shoulder-1','neo-team-shoulder--1'])assert.ok(model.root.getObjectByName(name));
   assert.equal(model.root.getObjectByName('vest-front-1'),undefined);assert.equal(model.root.getObjectByName('headband-tail'),undefined);
   const glowing=[];model.root.traverse(o=>{if(o.isMesh&&o.material.emissiveIntensity>0&&o.material.emissive.getHex()!==0&&!o.name.startsWith('charge')&&o.name!=='tip')glowing.push(o);});assert.ok(glowing.length<=4&&glowing.every(o=>o.material.emissiveIntensity<=.2));
  }
  for(const pose of ['ready','held']){
   model.setPose(pose);const s=model.stats();assert.ok(s.finite&&s.eyeVisible&&s.gripError<eps);
   assert.ok(s.meshes>25&&s.meshes<85&&s.triangles>2000&&s.triangles<8000);
   for(const a of Object.values(s.fit)){assert.ok(Math.abs(a[0]-.45)<eps);assert.ok(Math.abs(a[1]-.47)<eps);}
   assert.ok(Math.abs(s.bounds.min[1])<.001,'foot floor level');assert.ok(s.bounds.max[1]<3.8);
   const expected=kind==='trickster'?new THREE.Quaternion():new THREE.Quaternion(GRIP_ROTATION.x,GRIP_ROTATION.y,GRIP_ROTATION.z,GRIP_ROTATION.w);
   assert.ok(model.weapon.quaternion.angleTo(expected)<eps);
   if(kind==='trickster'){assert.equal(model.root.getObjectByName('fist-glove').position.z,REST);}
  }
 }
});
test('simplified bat keeps original grip-relative axial extent, similar barrel width, and independent charge semantics',()=>{
 const {old,simplified}=compareBats(),a=modelStats(old.group),b=modelStats(simplified.group);
 assert.ok(a.finite&&b.finite&&b.triangles<a.triangles*.7,'substantially fewer triangles');
 assert.ok(Math.abs(a.bounds.min[1]-b.bounds.min[1])<eps);assert.ok(Math.abs(a.bounds.max[1]-b.bounds.max[1])<eps);
 assert.ok(Math.abs(b.bounds.min[1]+.205*BAT_SCALE)<eps);assert.ok(Math.abs(b.bounds.max[1]-1.457*BAT_SCALE)<eps);
 const width=s=>s.bounds.max[0]-s.bounds.min[0];assert.ok(Math.abs(width(a)-width(b))<.025,'similar physical silhouette');
 for(const charge of [0,.24,.25,.5,.75,.99,1]){
  old.update(charge);simplified.update(charge);
  for(let i=0;i<4;i++){const name='charge'+i,on=i<litSegments(charge);assert.equal(simplified.group.getObjectByName(name).material.emissiveIntensity,on?1.35:0);assert.equal(simplified.group.getObjectByName(name).material.emissiveIntensity,old.group.getObjectByName(name).material.emissiveIntensity);}
  assert.equal(simplified.group.getObjectByName('tip').material.emissiveIntensity,old.group.getObjectByName('tip').material.emissiveIntensity);
 }
 console.log('STREET_BAT_GEOMETRY',JSON.stringify({old:a,simplified:b}));
});
