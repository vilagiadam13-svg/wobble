import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {BoxingMatch} from '../src/boxing.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();

test('equipment that physically falls off the map frees its slot without touching floor loot or a held object',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');const m=new BoxingMatch(l,true);
  const a=m.spawnLoose('thunder',v(15,1.3,1)),b=m.spawnLoose('fist',v(15,1.3,-1));
  const valid=m.spawnLoose('thunder',v(0,1.3,5)),lostSlot=a.owner;
  const mountedUnit=l.addDummyAt(v(-3,0,0),0,42);m.addFighter(mountedUnit);const mounted=m.equipFist(mountedUnit);
  for(let n=0;n<150;n++)l.step();
  assert.ok(a.current.p.y<-8&&b.current.p.y<-8&&b.gloveCurrent.p.y<-8);
  assert.ok(valid.current.p.y>0&&valid.body.isValid());
  assert.equal(m.retireLostEquipment({body:b.glove}),1);
  assert.equal(a.body.isValid(),false);assert.ok(b.body.isValid()&&b.glove.isValid());
  assert.ok(l.fists.get(mountedUnit)===mounted&&mounted.joint);
  assert.ok(l.weapons.get(valid.owner)===valid);
  const replacement=m.spawnLoose('fist',v(0,1.3,-5));assert.equal(replacement.owner,lostSlot);
  b.glove.setLinvel(v(0,3,0),true);assert.equal(m.retireLostEquipment(),0,'do not remove upward moving gear');
  b.glove.setLinvel(v(0,-3,0),true);assert.equal(m.retireLostEquipment(),1);
  assert.equal(b.body.isValid(),false);assert.equal(b.glove.isValid(),false);
  assert.ok(replacement.body.isValid());assert.equal(m.retireLostEquipment(),0);
  assert.equal(m.eliminations,0);assert.equal(m.hits,0);
 }finally{l.dispose();}
});
