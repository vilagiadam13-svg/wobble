import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,rotate} from '../src/ragdoll.ts';
import {ARMOR_IDS,ARMOR_SPECS,footmanArmor} from '../src/footman-armor.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
await RAPIER.init();
const sum=a=>a.reduce((n,x)=>n+x,0);
const totalMass=lab=>sum(lab.parts.map(p=>p.body.mass()));
function counts(lab){let bodies=0,colliders=0;lab.world.forEachRigidBody(()=>bodies++);lab.world.forEachCollider(()=>colliders++);return {bodies,colliders,joints:lab.joints.length};}
const advance=(lab,armor,n)=>{for(let i=0;i<n;i++){armor.capture();lab.step();armor.resolve();}};
function fixture(lab){
 lab.reset('standing',42,false,'grid');lab.setGravity(0);
 // Fixed fixture isolates actual solver contacts from controller motion.
 // The released pieces are still dynamic; the motion test below uses a
 // completely unmodified, moving production rig.
 for(const p of lab.parts)p.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
 return footmanArmor(lab);
}
function shoot(lab,armor,zone,at,axis,speed,mass=.85){
 const part=lab.get(zone),q=part.body.rotation(),origin=add(part.body.translation(),rotate(at,q)),normal=rotate(axis,q),start=add(origin,{x:normal.x*.65,y:normal.y*.65,z:normal.z*.65});
 const body=lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(start.x,start.y,start.z).setLinvel(-normal.x*speed,-normal.y*speed,-normal.z*speed).setCcdEnabled(true).setGravityScale(0));
 const col=lab.world.createCollider(RAPIER.ColliderDesc.ball(.045).setMass(mass).setRestitution(.12),body),hits=[];let flesh=false;
 for(let i=0;i<100;i++){
  armor.capture();lab.step();armor.resolve();
  const actual=armor.contacts.filter(h=>h.source.handle===col.handle);hits.push(...actual.map(h=>({id:h.id,impulse:h.impulse,speed:h.speed,broken:h.broken,point:h.point})));
  lab.world.contactPair(part.collider,col,m=>{if(m.numSolverContacts()>0)flesh=true;});
  if(actual.length||flesh)break;
 }
 lab.world.removeRigidBody(body);advance(lab,armor,8);
 return {hits,flesh};
}
test('real armor colliders add mass without extra mounted bodies or joints; removal and reset clean ownership',()=>{
 const lab=new RagdollLab();try{
  lab.reset('standing',42,false,'grid');const a=footmanArmor(lab),before=counts(lab),mass=totalMass(lab);
  assert.ok(a.equip(0));assert.equal(a.equip(0),false);assert.equal(a.attached(0).length,10);
  const added=sum(ARMOR_IDS.map(id=>ARMOR_SPECS[id].proxies.length)),expectedMass=sum(ARMOR_IDS.map(id=>ARMOR_SPECS[id].mass));
  assert.deepEqual(counts(lab),{...before,colliders:before.colliders+added});
  assert.ok(Math.abs(totalMass(lab)-mass-expectedMass)<.005);
  for(const p of a.attached(0)){assert.equal(p.part.def.name,ARMOR_SPECS[p.id].part);assert.ok(p.colliders.every(c=>c.parent().handle===p.part.body.handle));}
  a.removeUnit(0);assert.deepEqual(counts(lab),before);assert.ok(Math.abs(totalMass(lab)-mass)<.005,'immediate removal restores mass: '+JSON.stringify({before:mass,after:totalMass(lab)}));
  assert.ok(a.equip(0));a.removeUnit(0);assert.ok(lab.removeDummy(0));
  const id=lab.addDummyAt(v(0,0,0),0,99);assert.equal(id,0);assert.equal(a.has(0),false);assert.ok(a.equip(0));
  lab.reset('standing',42,true,'grid');assert.equal(a.attached(0).length,0);assert.equal(a.debris.length,0);assert.deepEqual(counts(lab),{bodies:1,colliders:1,joints:0});
 }finally{lab.dispose();}
});
test('actual frontal impact wears visor, visor-only detachment exposes head, later shell detaches alone',()=>{
 const lab=new RagdollLab();try{
  const a=fixture(lab);a.equip(0);const visor=a.pieces(0).find(p=>p.id==='faceplate'),head=lab.get('head');
  const at=v(0,-.12*visor.scale.y,.36*visor.scale.z),forward=v(0,0,1);
  const light=shoot(lab,a,'head',at,forward,3.8);
  console.log('FOOTMAN_VISOR_LIGHT',JSON.stringify({light,damage:visor.damage,marks:visor.marks}));
  assert.ok(light.hits.some(h=>h.id==='faceplate'&&h.impulse>0&&h.speed>1));assert.equal(light.flesh,false,'intact visor stops frontal projectile before head');
  assert.ok(visor.damage>0&&visor.damage<visor.strength&&visor.attached);assert.ok(visor.marks.length>0&&Number.isFinite(visor.marks[0].point.z));
  const heavy=shoot(lab,a,'head',at,forward,20,2);
  console.log('FOOTMAN_VISOR_HEAVY',JSON.stringify({heavy,damage:visor.damage,debris:a.debris.map(d=>d.members.map(p=>p.id))}));
  assert.ok(heavy.hits.some(h=>h.id==='faceplate'&&h.broken));assert.equal(visor.attached,false);
  assert.ok(a.attached(0).some(p=>p.id==='bucket-shell'));assert.deepEqual(a.debris[0].members.map(p=>p.id),['faceplate']);
  // Move only detached debris away to isolate the next real strike.
  a.debris[0].body.setTranslation(v(6,3,6),true);
  const exposed=shoot(lab,a,'head',at,forward,6);
  console.log('FOOTMAN_EXPOSED_HEAD',JSON.stringify(exposed));
  assert.equal(exposed.flesh,true,'front of head physically exposed, not a selected-target gate');assert.equal(exposed.hits.length,0);
  const shell=shoot(lab,a,'head',v(0,.35*visor.scale.y,0),v(0,1,0),24,3);
  assert.ok(shell.hits.some(h=>h.id==='bucket-shell'&&h.broken));
  assert.deepEqual(a.debris.find(d=>d.members.some(p=>p.id==='bucket-shell')).members.map(p=>p.id),['bucket-shell']);
  assert.ok(a.debris.every(d=>d.body.isDynamic()&&Object.values(d.body.translation()).every(Number.isFinite)));
 }finally{lab.dispose();}
});
test('helmet-first impact removes shell and intact visor as one physical compound, reset clears debris',()=>{
 const lab=new RagdollLab();try{
  const a=fixture(lab);a.equip(0);const head=a.pieces(0).find(p=>p.id==='bucket-shell'),before=counts(lab);
  const hit=shoot(lab,a,'head',v(0,.36*head.scale.y,0),v(0,1,0),24,3);
  console.log('FOOTMAN_HELMET_COMPOUND',JSON.stringify({hit,attached:a.attached(0).map(p=>p.id),debris:a.debris.map(d=>({members:d.members.map(p=>p.id),colliders:d.colliders.length,mass:d.body.mass(),velocity:d.body.linvel()}))}));
  assert.ok(hit.hits.some(h=>h.id==='bucket-shell'&&h.broken));assert.equal(a.debris.length,1);const d=a.debris[0];
  assert.deepEqual(d.members.map(p=>p.id),['bucket-shell','faceplate']);assert.equal(d.colliders.length,5);assert.ok(d.colliders.every(c=>c.parent().handle===d.body.handle));
  assert.equal(a.attached(0).length,8);assert.equal(counts(lab).bodies,before.bodies+1);
  const y=d.body.translation().y;lab.setGravity(9.81);advance(lab,a,30);assert.ok(d.body.translation().y<y-.1,'released helmet falls in actual arena');
  lab.reset('standing',42,true,'grid');assert.equal(a.pieces(0).length,0);assert.equal(a.debris.length,0);assert.deepEqual(counts(lab),{bodies:1,colliders:1,joints:0});
 }finally{lab.dispose();}
});
test('armored moving production rig has finite articulation and no self-wear during stand and walk',()=>{
 const lab=new RagdollLab();try{
  lab.reset('standing',42,false,'grid');const a=footmanArmor(lab);a.equip(0);const c=new ActiveRagdollController(lab,0),start=lab.get('pelvis').body.translation();
  let maxGap=0;for(let i=0;i<360;i++){c.step({goal:i<120?null:v(0,0,5),idle:true});a.capture();lab.step();a.resolve();maxGap=Math.max(maxGap,lab.currentGap);}
  const end=lab.get('pelvis').body.translation(),distance=Math.hypot(end.x-start.x,end.z-start.z);
  console.log('FOOTMAN_REAL_MOTION',JSON.stringify({distance,end,maxGap,repairs:lab.integrityRepairs,wear:a.pieces(0).map(p=>({id:p.id,damage:p.damage,attached:p.attached}))}));
  assert.ok(Object.values(end).every(Number.isFinite));assert.ok(distance>.5);assert.ok(maxGap<.30);assert.equal(lab.integrityRepairs,0);
  assert.equal(a.attached(0).length,10);assert.ok(a.pieces(0).every(p=>p.damage===0),'normal walking does not wear armor');
 }finally{lab.dispose();}
});

test('helmet proxy keeps the real eye opening and all eight other plate zones can physically break',()=>{
 const lab=new RagdollLab();try{
  let a=fixture(lab);a.equip(0);const h=lab.get('head'),shell=a.pieces(0).find(p=>p.id==='bucket-shell'),s=shell.scale;
  const rayAt=(x,y)=>new RAPIER.Ray(add(h.body.translation(),rotate(v(x*s.x,y*s.y,.85*s.z),h.body.rotation())),rotate(v(0,0,-1),h.body.rotation()));
  const first=(ray,cs)=>Math.min(Infinity,...cs.map(c=>c.castRay(ray,3,true)).filter(t=>t>=0));
  const helmet=a.attached(0).filter(p=>p.part===h).flatMap(p=>p.colliders);
  for(const x of [-.098,.098]){const ray=rayAt(x,.045);assert.ok(first(ray,[h.collider])<first(ray,helmet),'eye slit is not filled by an invisible collision proxy');}
  const fixtures=[
   ['breastplate',v(0,.01,.285),v(0,0,1)],['backplate',v(0,.01,-.247),v(0,0,-1)],
   ['left-pauldron',v(-.20,.105,0),v(-1,0,0)],['right-pauldron',v(.20,.105,0),v(1,0,0)],
   ['left-bracer',v(-.11,0,0),v(-1,0,0)],['right-bracer',v(.11,0,0),v(1,0,0)],
   ['left-tasset',v(-.155,-.12,.25),v(0,0,1)],['right-tasset',v(.155,-.12,.25),v(0,0,1)]
  ];
  const results=[];
  for(const [id,at,axis] of fixtures){a=fixture(lab);a.equip(0);const p=a.pieces(0).find(x=>x.id===id);
   const hit=shoot(lab,a,p.part.def.name,v(at.x*p.scale.x,at.y*p.scale.y,at.z*p.scale.z),axis,24,3);
   results.push({id,hit,attached:a.attached(0).length,members:a.debris.flatMap(d=>d.members.map(p=>p.id))});
  }
  console.log('FOOTMAN_ALL_PLATES',JSON.stringify(results));
  for(const r of results){assert.ok(r.hit.hits.some(h=>h.id===r.id&&h.broken),r.id+' actual solver contact breaks its own zone');assert.deepEqual(r.members,[r.id]);assert.equal(r.attached,9);}
 }finally{lab.dispose();}
});

test('actual frontal face contact bypasses the Ram open cap; a crown hit still removes the fitted helmet',()=>{
 const lab=new RagdollLab();try{
  const a=fixture(lab);assert.ok(a.equip(0,true));
  const cap=a.attached(0).find(p=>p.id==='bucket-shell');
  const face=shoot(lab,a,'head',v(0,-.12,.34),v(0,0,1),6);
  assert.deepEqual(face,{hits:[],flesh:true});
  const crown=shoot(lab,a,'head',v(0,.33,0),v(0,1,0),24,3);
  assert.ok(crown.hits.some(h=>h.id==='bucket-shell'&&h.broken));
  const debris=a.debris.find(d=>d.members[0]===cap);assert.ok(debris);
  assert.deepEqual(debris.members.map(p=>p.id),['bucket-shell']);
  assert.equal(debris.colliders.length,3);
 }finally{lab.dispose();}
});
