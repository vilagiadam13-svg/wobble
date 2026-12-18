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

test('returning the exact slow bow at the left hand removes one physical body, then the Bowman can shoot',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  const i=lab.addDummyAt(v(0,0,-3),0,42),j=lab.addDummyAt(v(0,0,3),Math.PI,42);
  const bow=new BowmanCombat(lab);bow.equip(i);bow.equip(j);
  const dropped=bow.drop(i),body=dropped.part.body;
  const place=(unit,hand='left hand',dx=0)=>{const p=lab.get(hand,unit).body.translation();body.setTranslation(v(p.x+dx,p.y+.055,p.z),true);body.setLinvel(lab.get(hand,unit).body.linvel(),true);};
  place(i);
  assert.equal(bow.returnReleasedBow(dropped.part,()=>true),false,'initial collision grace');
  for(let n=0;n<11;n++)bow.drops.step(dropped.part);
  place(j);assert.equal(bow.returnReleasedBow(dropped.part,()=>true),false,'not the other Bowman or his hand');
  place(i,'right hand');assert.equal(bow.returnReleasedBow(dropped.part,()=>true),false,'not the right hand');
  place(i,'left hand',.31);assert.equal(bow.returnReleasedBow(dropped.part,()=>true),false,'tip proximity is not grip proximity');
  place(i);body.setLinvel(v(7,0,0),true);
  assert.equal(bow.returnReleasedBow(dropped.part,()=>true),false,'fast throws do not become pickups');
  place(i);assert.equal(bow.returnReleasedBow(dropped.part,()=>false),false,'owner cannot currently accept');
  const hand=lab.get('left hand',i).body.translation();
  const wall=lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.025,.20,.20).setTranslation(hand.x-.12,hand.y+.055,hand.z));
  lab.step();place(i,'left hand',-.23);
  assert.equal(bow.returnReleasedBow(dropped.part,()=>true),false,'a collider between the grip and hand blocks return');
  lab.world.removeCollider(wall,true);place(i);
  const count=lab.world.bodies.len(),colliders=lab.world.colliders.len();
  assert.ok(bow.returnReleasedBow(dropped.part,u=>u===i));
  assert.equal(bow.drops.loose.length,0);assert.equal(body.isValid(),false);
  assert.equal(lab.world.bodies.len(),count-1);assert.equal(lab.world.colliders.len(),colliders-6);
  assert.equal(bow.returnReleasedBow(dropped.part,()=>true),false);
  assert.ok(bow.hasBow(i));
  const grip=lab.get('left hand',i).body.translation();
  lab.get('right hand',i).body.setTranslation(v(grip.x+.35,grip.y,grip.z-.35),true);
  for(let n=0;n<90&&!bow.units.get(i).shots;n++)bow.step(i,lab.get('torso',j),true,1);
  assert.equal(bow.units.get(i).shots,1);
 }finally{lab.dispose();}
});

test('a recycled fighter slot cannot return the preceding rig’s loose bow',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  const i=lab.addDummyAt(v(0,0,0),0,42),bow=new BowmanCombat(lab);
  bow.equip(i);const old=bow.drop(i),original=lab.units[i];
  assert.ok(lab.removeDummy(i));
  const next=lab.addDummyAt(v(0,0,0),0,43);
  assert.equal(next,i);assert.notEqual(lab.units[next],original);assert.ok(bow.equip(next));
  const current=bow.drop(next);
  for(let n=0;n<12;n++)bow.drops.step();
  const hand=lab.get('left hand',next).body.translation();
  old.part.body.setTranslation(v(hand.x,hand.y+.055,hand.z),true);
  assert.equal(bow.returnReleasedBow(old.part,()=>true),false);
  assert.ok(old.part.body.isValid());assert.ok(current.part.body.isValid());assert.equal(bow.hasBow(next),false);
 }finally{lab.dispose();}
});
