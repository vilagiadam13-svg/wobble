import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createPowderJuggler,modelStats,makeCartoonProp,bakePowderGarments} from '../prototypes/equipment/powder-juggler-geometry.mjs';
import {createKnight,RIG} from '../prototypes/equipment/knight-geometry.mjs';
test('Powder Juggler is nominal-rig fitting with visible face and physically reachable static poses',()=>{
 const knight=createKnight('red'),budget=knight.pieces.reduce((sum,p)=>sum+p.faces.length,0);
 for(const team of ['red','blue']){
  const model=createPowderJuggler(team);
  assert.deepEqual([...model.mounts.keys()],RIG.map(([n])=>n));
  for(const name of ['soft-cap-crown','apron-bib','apron-repair-patch','cartoon-prop-pouch','mustache-left','mustache-right','round-shell','cut-workshirt','neck-kerchief','pocket-rolled-seam','spare-jar-loop','cap-wrapped-binding'])assert.ok(model.root.getObjectByName(name));
  for(const name of ['small-o-mouth','worried-brow-left','worried-brow-right'])assert.equal(model.root.getObjectByName(name),undefined);
  assert.ok(!model.root.getObjectByName('round-shell').material.emissive.getHex());
  assert.equal(model.root.getObjectByName('mustache-left').material.color.getHex(),0x161719);
  for(const pose of ['ready','throw']){
   model.setPose(pose);const s=model.stats();assert.ok(s.finite&&s.eyeVisible&&s.gripError<1e-6);
   for(const a of Object.values(s.fit)){assert.ok(Math.abs(a[0]-.45)<1e-6);assert.ok(Math.abs(a[1]-.47)<1e-6);}
   assert.ok(s.triangles<budget,'fewer triangles than nominal armored Footman');assert.ok(s.meshes<=74);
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

test('the tailored outfit bakes by rig mount with at most eleven live garment draws',()=>{
 const {root,mounts,socket,prop}=createPowderJuggler('red');
 const bodyNames=new Set(createKnight().pieces.filter(p=>p.kind==='body').map(p=>p.id));
 for(const mount of mounts.values())for(const o of mount.children.slice())if(bodyNames.has(o.name))o.removeFromParent();
 socket.removeFromParent();
 const before=modelStats(root);assert.ok(before.meshes>=40);
 bakePowderGarments(mounts);
 const result=modelStats(root);
 assert.ok(result.meshes<=11&&result.finite);
 assert.equal(result.triangles,before.triangles);
 assert.ok(result.meshes<before.meshes/4);
 const torso=root.getObjectByName('powder-garment:torso');
 assert.ok(torso.geometry.attributes.color.count>40&&torso.material.vertexColors);
 assert.ok(!torso.material.transparent);
});

test('the mustache surface hugs but clears the spherical cheeks, including between its vertices',()=>{
 const {root}=createPowderJuggler();
 for(const side of ['left','right']){
  const p=root.getObjectByName('mustache-'+side).geometry.getAttribute('position'),pts=Array.from({length:p.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(p,i));
  const frontTriangles=(9-2)*4;
  assert.ok(p.count/3>=frontTriangles);
  for(let i=0;i<frontTriangles*3;i+=3){
   const [a,b,c]=pts.slice(i,i+3);
   for(const pos of [a,b,c,a.clone().lerp(b,.5),b.clone().lerp(c,.5),c.clone().lerp(a,.5),a.clone().add(b).add(c).divideScalar(3)]){
    const skin=Math.sqrt(.25**2-pos.x*pos.x-pos.y*pos.y);
    assert.ok(pos.z-skin>.003&&pos.z-skin<.019,JSON.stringify(pos));
   }
  }
 }
 const band=root.getObjectByName('soft-cap-band');
 assert.equal(band.geometry.parameters.openEnded,true,'no head-crossing cap discs on the hat band');
 const shirt=root.getObjectByName('cut-workshirt'),shirtPositions=shirt.geometry.getAttribute('position');
 const peakZ=Math.max(...Array.from({length:shirtPositions.count},(_,i)=>shirtPositions.getZ(i)));
 const bib=root.getObjectByName('apron-bib').geometry.getAttribute('position');
 assert.ok(Math.min(...Array.from({length:bib.count},(_,i)=>bib.getZ(i)))>peakZ,'apron face and lining clear the main shirt');
});
