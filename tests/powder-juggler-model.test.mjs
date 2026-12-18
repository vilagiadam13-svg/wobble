import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createPowderJuggler,modelStats,makeCartoonProp} from '../prototypes/equipment/powder-juggler-geometry.mjs';
import {createKnight,RIG} from '../prototypes/equipment/knight-geometry.mjs';
test('Powder Juggler is nominal-rig fitting with visible face and physically reachable static poses',()=>{
 const knight=createKnight('red'),budget=knight.pieces.reduce((sum,p)=>sum+p.faces.length,0);
 for(const team of ['red','blue']){
  const model=createPowderJuggler(team);
  assert.deepEqual([...model.mounts.keys()],RIG.map(([n])=>n));
  for(const name of ['soft-cap-crown','apron-bib','apron-repair-patch','cartoon-prop-pouch','mustache-left','mustache-right','round-shell'])assert.ok(model.root.getObjectByName(name));
  for(const name of ['small-o-mouth','worried-brow-left','worried-brow-right'])assert.equal(model.root.getObjectByName(name),undefined);
  assert.equal(model.root.getObjectByName('mustache-left').material.color.getHex(),0x161719);
  for(const pose of ['ready','throw']){
   model.setPose(pose);const s=model.stats();assert.ok(s.finite&&s.eyeVisible&&s.gripError<1e-6);
   for(const a of Object.values(s.fit)){assert.ok(Math.abs(a[0]-.45)<1e-6);assert.ok(Math.abs(a[1]-.47)<1e-6);}
   assert.ok(s.triangles<budget,'fewer triangles than nominal armored Footman');assert.ok(s.meshes<=65);
   assert.ok(Math.abs(s.bounds.min[1])<.001&&s.bounds.max[1]<3.2);
   assert.ok(Math.abs(s.propOffset-.235)<1e-8);assert.ok(s.wristAlignment>.98);assert.equal(model.socket.parent,model.mounts.get('right hand'));
   const hp=model.mounts.get('right hand').position;
   assert.ok(pose==='throw'?hp.y>2:hp.y<1.5);
   console.log('JUGGLER_GEOMETRY',JSON.stringify({...s,footmanTriangleBudget:budget}));
  }
 }
});
test('cartoon prop is finite, modest and a standalone visual asset',()=>{
 const a=makeCartoonProp(),b=makeCartoonProp();assert.notEqual(a,b);const s=modelStats(a);
 assert.ok(s.finite&&s.meshes===4&&s.triangles<600);assert.ok(s.bounds.min[1]>-.18&&s.bounds.max[1]<.35);
 assert.ok(s.bounds.max[0]-s.bounds.min[0]<.36);
 assert.ok(new THREE.Box3().setFromObject(a).containsPoint(new THREE.Vector3(0,0,0)));
});
