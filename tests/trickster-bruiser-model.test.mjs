import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createCostume,compareBats,modelStats,THUNDER_ARMOR_IDS,previewArmorDamage} from '../prototypes/equipment/trickster-bruiser-geometry.mjs';
import {BAT_SCALE,GRIP_ROTATION,litSegments} from '../src/thunder-bat.ts';
import {REST} from '../src/spring-fist.ts';
import {RIG,createKnight} from '../prototypes/equipment/knight-geometry.mjs';
const eps=1e-6;
test('two costumes retain nominal rig mounts, distinct light outfits and exact palm-local weapon binds',()=>{
 for(const team of ['red','blue'])for(const kind of ['trickster','bruiser']){
  const model=createCostume(kind,team);
  assert.deepEqual([...model.mounts.keys()],RIG.map(([n])=>n));
  if(kind==='trickster'){
   assert.ok(model.root.getObjectByName('left-floppy-cap')&&model.root.getObjectByName('cloth-tail-1-1'));
   assert.ok(model.root.getObjectByName('sculpted-tunic')&&model.root.getObjectByName('left-shoe-cover'));
  }else{
   const expected=createKnight(team).pieces.filter(p=>THUNDER_ARMOR_IDS.includes(p.id));
   assert.deepEqual([...model.armor.keys()],expected.map(p=>p.id));
   assert.equal(model.armor.size,5);
   for(const p of expected){
    const plate=model.armor.get(p.id),v=plate.geometry.getAttribute('position');
    assert.equal(plate.parent,model.mounts.get(p.part));assert.equal(v.count,p.faces.length*3);
    let i=0;for(const face of p.faces)for(const index of face){const q=p.vertices[index];assert.ok(Math.abs(v.getX(i)-q[0])<eps&&Math.abs(v.getY(i)-q[1])<eps&&Math.abs(v.getZ(i)-q[2])<eps);i++;}
    assert.equal(plate.material.emissive.getHex(),0);
   }
   for(const id of ['bucket-shell','faceplate','right-pauldron','left-tasset','right-tasset','neo-undersuit','neo-knee-1'])assert.equal(model.root.getObjectByName(id),undefined);
   assert.ok(model.root.getObjectByName('utility-belt'));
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

test('staged wear uses the Knight renderer on independent armor surfaces and missing pieces reveal body',()=>{
 const pristine=createCostume('bruiser','red'),worn=createCostume('bruiser','red'),missing=createCostume('bruiser','red');
 const old=pristine.armor.get('breastplate').geometry.getAttribute('position').array.slice();
 previewArmorDamage(worn,'worn');previewArmorDamage(missing,'missing');
 const actual=worn.armor.get('breastplate').geometry.getAttribute('position').array;
 let change=0;for(let i=0;i<actual.length;i++)change=Math.max(change,Math.abs(actual[i]-old[i]));
 assert.ok(change>.003&&change<.041,'visible bounded shared-renderer dent');
 assert.ok(worn.armor.get('breastplate').getObjectByName('impact-scuffs'),'actual shared scratch ribbons');
 assert.deepEqual(pristine.armor.get('breastplate').geometry.getAttribute('position').array,old);
 assert.equal(missing.armor.get('breastplate').parent,null);assert.equal(missing.armor.get('left-pauldron').parent,null);
 assert.ok(missing.root.getObjectByName('body-torso'));assert.ok(missing.armor.get('backplate').parent);
 assert.ok(missing.stats().triangles<pristine.stats().triangles);
});
