import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {createKnight} from '../prototypes/equipment/knight-geometry.mjs';
import {RagdollLab,v,add,rotate} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ARMOR_IDS,footmanArmor} from '../src/footman-armor.ts';
import {makeFootmanPiece,makeFootmanWear,updateFootmanWear,FootmanVisuals,makeFootmanGhost} from '../src/footman-visual.ts';
import {CATALOG,isFighter,entry,resolvePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();
const arr=a=>Array.from(a.array);
const close=(a,b,tol=1e-5)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<tol;
test('Footman uses exact approved team geometry and a separate placement ghost',()=>{
 for(const team of ['red','blue'])for(const p of createKnight(team).pieces.filter(p=>p.kind!=='body')){
  const a=makeFootmanPiece(team,p.id),b=makeFootmanPiece(team,p.id);
  assert.notEqual(a,b);assert.equal(a.geometry,b.geometry);
  assert.deepEqual(arr(a.geometry.attributes.position),Array.from(new Float32Array(p.faces.flatMap(f=>f.flatMap(i=>p.vertices[i])))));
  assert.equal(a.geometry.attributes.color.count,p.faces.length*3);
 }
 assert.equal(makeFootmanGhost().children.length,13);
 assert.equal(isFighter('footman'),true);assert.equal(CATALOG.filter(e=>e.kind==='footman').length,1);assert.ok(entry('footman').radius>entry('plain').radius);
});
test('contact marks clone only the worn plate, stay bounded, and do not damage a pristine unit',()=>{
 const a=makeFootmanPiece('red','faceplate'),b=makeFootmanPiece('red','faceplate'),wear=makeFootmanWear(a),base=a.geometry;
 const vertices=arr(base.attributes.position),colors=arr(base.attributes.color),material=a.material;
 const p=new THREE.Vector3().fromBufferAttribute(base.attributes.position,0),n=new THREE.Vector3().fromBufferAttribute(base.attributes.normal,0).normalize();
 assert.ok(updateFootmanWear(a,wear,[{point:p,normal:n,impulse:3.2}]));
 assert.notEqual(a.geometry,base);assert.equal(b.geometry,base);assert.deepEqual(arr(base.attributes.position),vertices);assert.deepEqual(arr(base.attributes.color),colors);
 assert.ok(wear.maxDent>0&&wear.maxDent<=.040001);assert.ok(wear.maxDarkening>0&&wear.maxDarkening<=.340001);
 const first=wear.marks[0],before=arr(a.geometry.attributes.position);
 assert.equal(updateFootmanWear(a,wear,[first]),false);assert.deepEqual(arr(a.geometry.attributes.position),before);
 for(let i=0;i<10;i++)updateFootmanWear(a,wear,[{point:p,normal:n,impulse:5+i}]);
 assert.equal(wear.marks.length,6);assert.ok(wear.maxDent<=.040001);
 assert.equal(b.material,material);assert.notEqual(a.material,material);
 assert.equal(a.getObjectByName('impact-scuffs'),undefined,'worn steel must not require a separate decal mesh');
 assert.deepEqual(wear.uniforms.armorWearCenter.value[0].toArray().slice(0,3),[p.x,p.y,p.z]);
 assert.ok(wear.uniforms.armorWearCenter.value.every(u=>u.w>0&&u.w<=.92));
 assert.ok(wear.uniforms.armorWearGrain.value.every(u=>Math.abs(u.length()-1)<1e-8&&Math.abs(u.dot(n))<1e-8));
 a.geometry.dispose();a.material.dispose();
});
test('a solver-aligned blade score catches light along its stroke while a bump deforms the plate',()=>{
 const bump=makeFootmanPiece('blue','breastplate'),cut=makeFootmanPiece('blue','breastplate');
 const bw=makeFootmanWear(bump),cw=makeFootmanWear(cut);
 const p=new THREE.Vector3().fromBufferAttribute(bw.base.attributes.position,0);
 const n=new THREE.Vector3().fromBufferAttribute(bw.base.attributes.normal,0).normalize();
 const tangent=new THREE.Vector3(0,1,0).cross(n).normalize();
 assert.ok(updateFootmanWear(bump,bw,[{point:p,normal:n,impulse:9,kind:'dent'}]));
 assert.ok(updateFootmanWear(cut,cw,[{point:p,normal:n,impulse:9,kind:'cut',grain:tangent}]));
 const b=bw.uniforms.armorWearShape.value[0],c=cw.uniforms.armorWearShape.value[0];
 assert.equal(b.z,0);assert.equal(c.z,1);
 assert.ok(c.x>b.x&&c.y<b.y&&bw.maxDent>cw.maxDent*2);
 assert.ok(bw.maxDarkening<=.14&&cw.maxDarkening<=.064);
 assert.ok(cw.uniforms.armorWearGrain.value[0].dot(tangent)>.9999);
 assert.equal(bump.children.length+cut.children.length,0);
 for(const mesh of [bump,cut]){mesh.geometry.dispose();mesh.material.dispose();}
});
test('actual armor contacts and compound release keep the same rendered pieces; reset clears visuals',()=>{
 const lab=new RagdollLab(),visuals=new FootmanVisuals();try{
  lab.reset('standing',42,false,'grid');lab.setGravity(0);const a=footmanArmor(lab);assert.ok(a.equip(0));const match=new BoxingMatch(lab);const equipment=match.equipFootmanWeapons(0);assert.ok(equipment);
  visuals.sync(lab,1);const visor=a.pieces(0).find(p=>p.id==='faceplate'),shell=a.pieces(0).find(p=>p.id==='bucket-shell'),face=visuals.armor.get(visor).mesh,helmet=visuals.armor.get(shell).mesh;
  assert.equal(visuals.root.children.length,ARMOR_IDS.length+3);
  assert.ok(close(face.position,visor.part.body.translation()));assert.ok(close(visuals.weapons.get(equipment.sword).position,equipment.sword.body.translation()));
  // Current cursor semantics reject occupied ground, never silently relocate.
  assert.equal(resolvePlacement(lab,'footman',v(0,0,0)),null);
  assert.deepEqual(resolvePlacement(lab,'footman',v(4,0,0)),v(4,0,0));
  // Fix only rig and equipment for reproducible real solver impacts.
  for(const p of lab.parts)p.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
  for(const w of [equipment.sword,equipment.shield])w.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
  function shoot(at,axis,speed,mass){
   const head=lab.get('head'),q=head.body.rotation(),origin=add(head.body.translation(),rotate(at,q)),n=rotate(axis,q),start=add(origin,v(n.x*.65,n.y*.65,n.z*.65));
   const b=lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(start.x,start.y,start.z).setLinvel(-n.x*speed,-n.y*speed,-n.z*speed).setCcdEnabled(true).setGravityScale(0));
   const c=lab.world.createCollider(RAPIER.ColliderDesc.ball(.045).setMass(mass).setRestitution(.12),b);let hits=[];
   for(let i=0;i<100;i++){a.capture();lab.step();a.resolve();visuals.sync(lab,1);hits=a.contacts.filter(h=>h.source.handle===c.handle);if(hits.length)break;}
   lab.world.removeRigidBody(b);return hits;
  }
  const light=shoot(v(0,-.12*visor.scale.y,.36*visor.scale.z),v(0,0,1),3.8,.85);
  assert.ok(light.some(h=>h.id==='faceplate'&&h.impulse>0));assert.ok(visor.attached);assert.equal(visor.marks.at(-1).kind,'dent');assert.ok(visuals.armor.get(visor).wear.maxDent>0);assert.equal(visuals.armor.get(visor).mesh,face);
  const worn=face.geometry;
  const heavy=shoot(v(0,.36*shell.scale.y,0),v(0,1,0),24,3);
  assert.ok(heavy.some(h=>h.id==='bucket-shell'&&h.broken));const d=a.debris.find(x=>x.members.includes(shell));assert.ok(d);assert.ok(d.members.includes(visor));
  assert.equal(visuals.armor.get(shell).mesh,helmet);assert.equal(visuals.armor.get(visor).mesh,face);assert.equal(face.geometry,worn);
  assert.ok(close(face.position,d.current.p));assert.ok(close(helmet.position,d.current.p));
  lab.reset('standing',42,true,'grid');visuals.sync(lab,1);assert.equal(visuals.root.children.length,0);assert.equal(visuals.armor.size,0);assert.equal(visuals.weapons.size,0);
 }finally{lab.dispose();}
});

test('pristine attached copies share a team batch, remain pickable, and split when dented or removed',()=>{
 const lab=new RagdollLab(),visuals=new FootmanVisuals();
 try{
  lab.reset('standing',42,true,'grid');const a=footmanArmor(lab);
  for(let i=0;i<4;i++){const u=lab.addDummyAt(v((i-1.5)*3,0,0),0,42+i,i===3?'blue':'red');assert.equal(u,i);assert.ok(a.equip(i));}
  lab.collapse();visuals.sync(lab,1);visuals.root.updateMatrixWorld(true);
  const visor=i=>a.pieces(i).find(p=>p.id==='faceplate'),v0=visor(0),v3=visor(3);
  const original=visuals.armor.get(v0),blue=visuals.armor.get(v3);
  const active=()=>visuals.root.children.filter(o=>o.isInstancedMesh&&o.name!=='pristine-armor-short-tabard');
  assert.equal(active().length,ARMOR_IDS.length);
  assert.ok(active().every(batch=>batch.count===3));
  const cloth=visuals.root.getObjectByName('pristine-armor-short-tabard'),redCloth=visuals.tabards.get(lab.get('pelvis',0)),blueCloth=visuals.tabards.get(lab.get('pelvis',3));
  assert.ok(cloth?.isInstancedMesh&&cloth.castShadow&&cloth.receiveShadow&&cloth.count===3);
  assert.equal(cloth.geometry,redCloth.geometry);assert.notEqual(cloth.geometry,blueCloth.geometry);
  assert.equal(redCloth.visible,false);assert.equal(blueCloth.visible,true);
  assert.equal(original.mesh.visible,false);assert.equal(blue.mesh.visible,true);
  const batch=active().find(b=>b.geometry===original.mesh.geometry);
  assert.ok(batch&&batch.castShadow&&batch.receiveShadow);
  const mat=new THREE.Matrix4();batch.getMatrixAt(0,mat);
  assert.ok(mat.elements.every((x,i)=>Math.abs(x-original.mesh.matrix.elements[i])<.00001));
  const head=v0.part.current.p,ray=new THREE.Raycaster(new THREE.Vector3(head.x,head.y-.09,head.z+1),new THREE.Vector3(0,0,-1));
  assert.equal(visuals.pick(ray)?.pick.part,v0.part,'hidden proxy still picks the actual visor');
  v0.marks.push({point:v(0,-.12,.36),normal:v(0,0,1),impulse:3.2});
  visuals.sync(lab,1);
  assert.equal(batch.count,2);assert.equal(original.mesh.visible,true);assert.ok(original.wear.owned);assert.notEqual(original.mesh.geometry,batch.geometry);
  assert.ok(lab.removeDummy(1));visuals.sync(lab,1);
  assert.equal(batch.count,0);assert.equal(batch.parent,null);assert.equal(visuals.armor.get(visor(2)).mesh.visible,true);
  assert.equal(cloth.count,2,'armor damage does not split intact fabric');
  assert.ok(lab.removeDummy(2));visuals.sync(lab,1);
  assert.equal(cloth.count,0);assert.equal(cloth.parent,null);assert.equal(redCloth.visible,true);assert.equal(blueCloth.visible,true);
  lab.reset('standing',42,true,'grid');visuals.sync(lab,1);assert.equal(visuals.root.children.length,0);
 }finally{lab.dispose();}
});

test('the parry glint changes only the rewarded sword material and expires or detaches cleanly',()=>{
 const lab=new RagdollLab(),visuals=new FootmanVisuals();
 try{
  lab.reset('standing',42,true,'grid');const a=footmanArmor(lab),m=new BoxingMatch(lab,true);
  for(let i=0;i<2;i++){const u=lab.addDummyAt(v(i*3,0,0),0,42+i,'red');m.addFighter(u);assert.ok(m.equipFootmanWeapons(u));assert.ok(a.equip(u));}
  const sword=lab.footmanWeapons.get(0).sword,other=lab.footmanWeapons.get(1).sword;
  visuals.sync(lab,1);const target=visuals.weapons.get(sword),plain=visuals.weapons.get(other),base=target.material,g=target.geometry,objects=visuals.root.children.length;
  assert.equal(base,plain.material);assert.equal(base.emissive.getHex(),0);
  sword.lastParryFlashTick=lab.simulationTick;
  visuals.sync(lab,1);const flash=target.material;assert.notEqual(flash,base);assert.equal(flash.emissive.getHex(),0xffcb70);
  assert.equal(plain.material,base);assert.equal(target.geometry,g);assert.equal(visuals.root.children.length,objects);
  assert.equal(flash.emissiveIntensity,.33);for(let n=0;n<18;n++)lab.step();visuals.sync(lab,1);
  assert.equal(target.material,flash);assert.ok(flash.emissiveIntensity>0&&flash.emissiveIntensity<.20);
  for(let n=0;n<18;n++)lab.step();visuals.sync(lab,1);assert.equal(target.material,base);
  sword.lastParryFlashTick=lab.simulationTick;visuals.sync(lab,1);assert.equal(target.material,flash);
  sword.drop();visuals.sync(lab,1);assert.equal(target.material,base);
  let disposed=0;flash.addEventListener('dispose',()=>disposed++);
  lab.reset('standing',42,true,'grid');visuals.sync(lab,1);assert.equal(disposed,1);assert.equal(visuals.parryGlints.size,0);
 }finally{lab.dispose();}
});
