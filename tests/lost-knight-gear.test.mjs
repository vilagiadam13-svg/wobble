import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {ObjectAudio} from '../src/object-audio.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();

for(const arena of ['grid','timber'])test(arena+' discards only the physically lost part of a Knight kit',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,arena);
  const a=l.addDummyAt(v(0,l.groundHeight(0,-6),-6),0,42,'red');
  const b=l.addDummyAt(v(2,l.groundHeight(2,-6),-6),0,71,'blue');
  const m=new BoxingMatch(l,true),k=m.equipFootmanWeapons(a),foe=m.equipFootmanWeapons(b);
  assert.ok(k&&foe&&footmanArmor(l).equip(a));
  const timber=arena==='timber',held=timber?k.sword:k.shield,dy=timber?25:15;
  const item=timber?k.shield:k.sword,handle=item.body.handle,cols=item.colliders.map(x=>x.handle);
  item.drop();item.body.setTranslation(v(dy,2,0),true);item.body.setLinvel(v(7,0,0),true);
  for(let i=0;i<130;i++)l.step();
  assert.ok(item.current.p.y<-8&&item.body.isValid());
  const intact=footmanArmor(l).attached(a);assert.ok(intact.length>0);
  assert.equal(m.retireLostEquipment({body:item.body}),0);
  item.body.setLinvel(v(0,4,0),true);assert.equal(m.retireLostEquipment(),0);
  item.body.setLinvel(v(0,-4,0),true);
  l.setGravity(0);assert.equal(m.retireLostEquipment(),0);
  l.setGravity(9.81);assert.equal(m.retireLostEquipment(),1);
  assert.ok(!item.available&&!l.world.getRigidBody(handle));
  assert.ok(cols.every(h=>!l.world.getCollider(h)));
  assert.equal(l.footmanWeapons.get(a),k);
  assert.ok(held.available&&held.joint&&foe.sword.joint&&foe.shield.joint&&m.alive(a));
  assert.deepEqual(footmanArmor(l).attached(a),intact);

  // The actual next frames read contact and recorded-audio sources,
  // collapse pose interpolation, and permit further placement/gravity.
  const cs=[new ActiveRagdollController(l,a),new ActiveRagdollController(l,b)],audio=new ObjectAudio();audio.reset(l);
  for(let i=0;i<24;i++){
   for(const c of cs)c.step();
   m.beforeStep(cs);m.capturePhysics(true);audio.capture(l,()=>true);l.step();m.afterStep(cs);audio.collect(l,()=>{});
  }
  l.collapse();l.setGravity(9.81);
  assert.ok(l.findObjectSpot());assert.equal(m.retireLostEquipment(),0);
  assert.ok(l.removeDummy(a));assert.ok(!l.footmanWeapons.has(a));
 }finally{l.dispose();}
});
