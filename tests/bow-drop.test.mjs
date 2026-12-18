import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BowmanCombat} from '../src/bowman.ts';
import {LOOSE_BOW_CAP,LOOSE_BOW_LIFE} from '../src/bow-drop.ts';
import {recordings} from '../src/recorded-audio.ts';
await RAPIER.init();

test('a brief stumble keeps the bow; a downed Bowman drops it once and stops drawing',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  const unit=lab.addDummyAt(v(0,0,0),0,42),bow=new BowmanCombat(lab);
  assert.ok(bow.equip(unit));
  const arm=lab.get('left hand',unit);
  for(let i=0;i<36;i++)bow.updateDrop(unit,true);
  bow.updateDrop(unit,false);
  for(let i=0;i<36;i++)bow.updateDrop(unit,true);
  assert.equal(bow.drops.loose.length,0);
  for(let i=0;i<12;i++)bow.updateDrop(unit,true);
  const [item]=bow.drops.loose;
  assert.ok(item?.part.body.isDynamic());
  assert.equal(item.part.colliders.length,6);
  assert.equal(bow.hasBow(unit),false);
  assert.equal(bow.drop(unit),null);
  for(let i=0;i<100;i++)bow.step(unit,arm,true,1);
  assert.equal(bow.units.get(unit).draw,0);
  assert.equal(bow.units.get(unit).shots,0);
  assert.equal(bow.drops.loose.length,1);
 }finally{lab.dispose();}
});

test('the loose bow hits terrain and makes recorded contact cues, then settles quietly',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  const unit=lab.addDummyAt(v(0,0,0),0,42),bow=new BowmanCombat(lab);
  assert.ok(bow.equip(unit));
  const item=bow.drop(unit),body=item.part.body;
  body.setTranslation(v(3,2,0),true);
  body.setLinvel(v(.4,-2,0),true);
  const events=[];
  for(let i=0;i<300;i++){
   lab.step();bow.drops.step();events.push(...bow.drops.takeEvents());
  }
  assert.ok(item.part.current.p.y>0&&item.part.current.p.y<.85,JSON.stringify(item.part.current.p));
  assert.equal(item.protected,false);
  assert.ok(events.some(e=>e.cue==='bow-wood'));
  assert.ok(events.some(e=>e.cue==='bow-string'));
  for(const cue of ['bow-wood','bow-string'])assert.ok(recordings[cue].length>=3,cue);
  for(let i=0;i<120;i++){lab.step();bow.drops.step();}
  assert.deepEqual(bow.drops.takeEvents(),[]);
 }finally{lab.dispose();}
});

test('bow pool and lifespan are bounded without removing the retained grabbed bow',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  const unit=lab.addDummyAt(v(0,0,0),0,42),bow=new BowmanCombat(lab);
  const hand=lab.get('left hand',unit),held=bow.drops.release(hand,null);
  for(let i=0;i<LOOSE_BOW_CAP+5;i++)bow.drops.release(hand,null,held.part);
  assert.equal(bow.drops.loose.length,LOOSE_BOW_CAP);
  assert.ok(held.part.body.isValid());
  for(const entry of bow.drops.loose)entry.age=LOOSE_BOW_LIFE;
  bow.drops.step(held.part);
  assert.deepEqual(bow.drops.loose,[held]);
  bow.drops.step();
  assert.equal(bow.drops.loose.length,0);
  assert.ok(!held.part.body.isValid());
 }finally{lab.dispose();}
});
