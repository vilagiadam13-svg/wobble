import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,rotate} from '../src/ragdoll.ts';
import {ARMOR_IDS,ARMOR_SPECS,THUNDER_LIGHT_IDS,THUNDER_LIGHT_STRENGTH,footmanArmor} from '../src/footman-armor.ts';
await RAPIER.init();
const expected=['breastplate','backplate','left-pauldron','left-bracer','right-bracer'];
const mass=l=>l.parts.reduce((n,p)=>n+p.body.mass(),0);
function counts(l){let bodies=0,colliders=0;l.world.forEachRigidBody(()=>bodies++);l.world.forEachCollider(()=>colliders++);return {bodies,colliders,joints:l.joints.length};}
test('Thunder light kit mounts only the five visible armor pieces; default Knight and cleanup unchanged',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,false,'grid');const a=footmanArmor(l),before=counts(l),m=mass(l);
  assert.deepEqual([...THUNDER_LIGHT_IDS],expected);
  assert.ok(a.equip(0,'thunder-light'));assert.equal(a.equip(0),false);
  assert.deepEqual(a.attached(0).map(p=>p.id),expected);
  const added=expected.reduce((n,id)=>n+ARMOR_SPECS[id].proxies.length,0);
  assert.deepEqual(counts(l),{...before,colliders:before.colliders+added});
  assert.ok(Math.abs(mass(l)-m-3.28)<.005);
  for(const p of a.attached(0)){
   assert.equal(p.strength,THUNDER_LIGHT_STRENGTH[p.id]);assert.equal(p.part.def.name,ARMOR_SPECS[p.id].part);
   assert.ok(p.colliders.every(c=>c.parent().handle===p.part.body.handle));
  }
  assert.ok(!a.attached(0).some(p=>p.part.def.name==='head'||p.part.def.name==='pelvis'||p.id==='right-pauldron'));
  a.removeUnit(0);assert.deepEqual(counts(l),before);assert.ok(Math.abs(mass(l)-m)<.005);
  assert.ok(a.equip(0));assert.deepEqual(a.attached(0).map(p=>p.id),[...ARMOR_IDS]);
  for(const p of a.attached(0))assert.equal(p.strength,ARMOR_SPECS[p.id].strength,'default uses current Knight durability, never Thunder values');
  assert.ok(Math.abs(mass(l)-m-5.88)<.005);
  a.removeUnit(0);assert.ok(l.removeDummy(0));
  const i=l.addDummyAt(v(0,0,0),0,99);assert.equal(i,0);assert.equal(a.has(i),false);
  assert.ok(a.equip(i,'thunder-light'));l.reset('standing',42,true,'grid');
  assert.equal(a.has(i),false);assert.equal(a.debris.length,0);assert.deepEqual(counts(l),{bodies:1,colliders:1,joints:0});
  console.log('THUNDER_LIGHT_PROFILE',JSON.stringify({ids:expected,addedMass:3.28,knightMass:5.88,colliders:added}));
 }finally{l.dispose();}
});
function shoot(l,a,part,at,axis,speed,mass=.85){
 const q=part.body.rotation(),origin=add(part.body.translation(),rotate(at,q)),normal=rotate(axis,q),start=add(origin,v(normal.x*.65,normal.y*.65,normal.z*.65));
 const b=l.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(start.x,start.y,start.z).setLinvel(-normal.x*speed,-normal.y*speed,-normal.z*speed).setCcdEnabled(true).setGravityScale(0));
 const col=l.world.createCollider(RAPIER.ColliderDesc.ball(.045).setMass(mass).setRestitution(.12),b);
 let hits=[],flesh=0;
 for(let i=0;i<100;i++){
  a.capture();l.step();a.resolve();
  hits=a.contacts.filter(h=>h.source.handle===col.handle).map(h=>({id:h.id,impulse:h.impulse,speed:h.speed,broken:h.broken}));
  l.world.contactPair(part.collider,col,man=>{for(let j=0;j<man.numContacts();j++)flesh+=Math.max(0,man.contactImpulse(j));});
  if(hits.length||flesh>0)break;
 }
 l.world.removeRigidBody(b);for(let i=0;i<10;i++)l.step();
 return {hits,flesh};
}
test('actual light-kit chest wear and break, uncovered head contact and falling debris',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,false,'grid');l.setGravity(0);const a=footmanArmor(l);
  for(const part of l.parts)part.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
  assert.ok(a.equip(0,'thunder-light'));const chest=a.pieces(0).find(p=>p.id==='breastplate'),head=l.get('head'),axis=v(0,0,1);
  const headShot=shoot(l,a,head,v(0,0,head.def.size.z/2),axis,8);
  assert.ok(headShot.flesh>0);assert.equal(headShot.hits.length,0,'no invisible helmet');
  const at=v(0,.01*chest.scale.y,.285*chest.scale.z);
  const light=shoot(l,a,chest.part,at,axis,3.8);
  assert.ok(light.hits.some(h=>h.id==='breastplate'&&h.impulse>0));
  assert.equal(light.flesh,0);assert.ok(chest.damage>0&&chest.attached&&chest.marks.length>0);
  const heavy=shoot(l,a,chest.part,at,axis,24,3);
  assert.ok(heavy.hits.some(h=>h.id==='breastplate'&&h.broken));assert.equal(chest.attached,false);
  assert.equal(heavy.flesh,0);assert.equal(a.attached(0).length,4);
  const d=a.debris.find(x=>x.members.includes(chest));assert.ok(d?.body.isDynamic());
  assert.deepEqual(d.members.map(p=>p.id),['breastplate']);assert.ok(Math.abs(d.body.mass()-1.35)<.005);
  d.body.setTranslation(v(6,5,6),true);
  const exposed=shoot(l,a,chest.part,at,axis,8);assert.ok(exposed.flesh>0);assert.equal(exposed.hits.length,0);
  const y=d.body.translation().y;l.setGravity(9.81);for(let i=0;i<30;i++)l.step();
  assert.ok(d.body.translation().y<y-.1,'real released armor falls');
  console.log('THUNDER_LIGHT_CONTACT',JSON.stringify({headShot,light,heavy,exposed,debrisMass:d.body.mass(),fall:y-d.body.translation().y}));
 }finally{l.dispose();}
});
