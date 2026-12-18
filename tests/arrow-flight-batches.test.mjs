import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BowmanCombat,MAX_BOW_ARROWS} from '../src/bowman.ts';
import {BowmanVisuals} from '../src/bowman-visual.ts';
await RAPIER.init();
test('flight batches use the bounded arrow pool, exact spawn poses and clean empty reset',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  const bow=new BowmanCombat(lab),visual=new BowmanVisuals();
  visual.sync(lab,bow,1);assert.equal(visual.root.children.length,0);
  for(let i=0;i<MAX_BOW_ARROWS+4;i++)bow.launch(-1,v(i%5-2,1.2,i%7-3),v(1,0,0));
  visual.sync(lab,bow,1);
  assert.equal(visual.root.children.length,1);
  const meshes=visual.root.children[0].children;
  assert.equal(meshes.length,3);assert.ok(meshes.every(m=>m.isInstancedMesh&&m.count===MAX_BOW_ARROWS));
  const matrix=new THREE.Matrix4(),p=new THREE.Vector3(),q=new THREE.Quaternion(),scale=new THREE.Vector3();
  for(const mesh of meshes){
   mesh.getMatrixAt(0,matrix);matrix.decompose(p,q,scale);
   assert.ok(p.distanceTo(bow.arrows[0].point)<.00001);
   assert.ok(new THREE.Vector3(0,0,1).applyQuaternion(q).distanceTo(bow.arrows[0].direction)<.00001);
  }
  bow.arrows.length=0;visual.sync(lab,bow,1);
  assert.equal(visual.root.children.length,0);assert.ok(meshes.every(m=>m.count===0));
  bow.launch(-1,v(1,2,3),v(0,1,0));visual.sync(lab,bow,1);assert.ok(meshes.every(m=>m.count===1));
  visual.sync(lab,null,1);assert.equal(visual.root.children.length,0);assert.ok(meshes.every(m=>m.count===0));
 }finally{lab.dispose();}
});

test('unchanged arrow poses avoid matrix writes and uploads without losing pending or regrown slots',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');lab.setGravity(0);lab.step();
  const bow=new BowmanCombat(lab),visual=new BowmanVisuals();
  for(let i=0;i<3;i++)bow.launch(-1,v(i,1,1),v(0,-1,0));
  for(let i=0;i<20;i++)bow.advance(()=>{});
  assert.ok(bow.arrows.every(a=>a.stuck));
  visual.sync(lab,bow,1);
  const meshes=visual.root.children[0].children;
  const versions=()=>meshes.map(m=>m.instanceMatrix.version);
  const ranges=()=>meshes.map(m=>m.instanceMatrix.updateRanges.map(r=>({...r})));
  const start=versions(),pending=ranges(),first=bow.arrows[0],matrix=new THREE.Matrix4();
  for(let i=0;i<20;i++){bow.advance(()=>{});visual.sync(lab,bow,.31);}
  assert.deepEqual(versions(),start);
  assert.deepEqual(ranges(),pending,'a no-op cannot discard an unrendered upload');
  bow.arrows.pop();visual.sync(lab,bow,0);
  assert.deepEqual(versions(),start);
  assert.ok(meshes.every(m=>m.count===2));
  first.point.x+=.125;visual.sync(lab,bow,1);
  assert.deepEqual(versions(),start.map(v=>v+1));
  assert.ok(ranges().every(r=>r.length===1&&r[0].count===32));
  for(const mesh of meshes){mesh.getMatrixAt(0,matrix);assert.equal(matrix.elements[12],.125);}
  bow.launch(-1,v(-1,4,0),v(0,0,1));visual.sync(lab,bow,1);
  assert.deepEqual(versions(),start.map(v=>v+2));
  assert.ok(ranges().every(r=>r.length===1&&r[0].count===48));
  for(const mesh of meshes){mesh.getMatrixAt(2,matrix);assert.equal(matrix.elements[12],-1);}
 }finally{lab.dispose();}
});
