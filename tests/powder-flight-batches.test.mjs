import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {PowderJugglerCombat,TOY_CAP} from '../src/powder-juggler.ts';
import {PowderVisuals,powderFuseRemaining} from '../src/powder-visual.ts';
await RAPIER.init();
test('No-halo fuse art uses four bounded flight draws and clears on restart',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');const combat=new PowderJugglerCombat(lab),visual=new PowderVisuals();
  for(let i=0;i<TOY_CAP;i++){const t=combat.launch(i,v(i-6,1,0),v(0,0,0));assert.ok(t);t.warned=i%2===0;t.age=t.fuse-9;}
  visual.sync(lab,combat,1);
  const flight=visual.root.children[1],fuse=visual.root.children[2];
  assert.equal(flight.children.length,2);assert.ok(flight.children.every(m=>m.isInstancedMesh&&m.count===TOY_CAP));
  const [cord,ember]=fuse.children;
  assert.equal(ember.count,TOY_CAP/2);assert.ok(cord.count<7*TOY_CAP);
  assert.ok(fuse.children.every(o=>o.isInstancedMesh&&!o.material.transparent));
  visual.sync(lab,new PowderJugglerCombat(lab),1);
  assert.ok([...flight.children,...fuse.children].every(m=>m.count===0));
 }finally{lab.dispose();}
});
test('the only glow rides the shortening cord to the inert jar cap',()=>{
 const lab=new RagdollLab(),visual=new PowderVisuals();
 try {
  lab.reset('standing',42,true,'grid');const combat=new PowderJugglerCombat(lab);
  const t=combat.launch(0,v(0,1,0),v(0,0,0));t.warned=true;
  const [cord,ember]=visual.root.children[2].children;
  const points=[];
  for(const left of [22,13,6,1]){
   t.age=t.fuse-left;visual.sync(lab,combat,1);
   const matrix=new THREE.Matrix4(),end=new THREE.Vector3();
   assert.equal(ember.count,1);ember.getMatrixAt(0,matrix);end.setFromMatrixPosition(matrix);
   cord.getMatrixAt(cord.count-1,matrix);
   assert.ok(end.distanceTo(new THREE.Vector3(0,.5,0).applyMatrix4(matrix))<.002);
   points.push(end.clone());
  }
  assert.ok(points.every((p,i)=>i===0||p.y<points[i-1].y));
  assert.ok(points[0].y-points.at(-1).y>.092);
  assert.equal(powderFuseRemaining(t.fuse-22,t.fuse,1),1);
  assert.equal(powderFuseRemaining(t.fuse,t.fuse,1),0);
  assert.ok(powderFuseRemaining(t.fuse-10,t.fuse,0)>powderFuseRemaining(t.fuse-10,t.fuse,1));
 }finally{lab.dispose();}
});

test('the live Juggler hat, cheek silhouette and sleeve mounts are fitted per physical seed',()=>{
 const lab=new RagdollLab(),visual=new PowderVisuals();
 try{
  lab.reset('standing',42,true,'grid');const combat=new PowderJugglerCombat(lab);
  const sizes=[];
  for(const [i,seed] of [[0,33],[1,87],[2,1042]]){
   assert.equal(lab.addDummyAt(v(i*3-3,0,0),0,seed,i%2?'blue':'red'),i);
   assert.ok(combat.equip(i));
  }
  visual.sync(lab,combat,.5);
  for(const [i,kit] of visual.units){
   const head=lab.get('head',i),mount=kit.root.getObjectByName('mount:head'),sleeve=kit.root.getObjectByName('mount:right upper arm');
   assert.ok(mount&&mount.children.length===1&&sleeve);
   assert.deepEqual(mount.scale.toArray(),[head.def.size.x/.5,head.def.size.y/.5,head.def.size.z/.5]);
   assert.equal(sleeve.scale.x,lab.get('right upper arm',i).def.size.x/.18);
   assert.ok(mount.position.distanceTo(new THREE.Vector3().copy(head.current.p))<.0001);
   sizes.push(mount.scale.x);
  }
  assert.ok(Math.max(...sizes)-Math.min(...sizes)>.025,'test actually exercises different head diameters');
 }finally{lab.dispose();}
});
