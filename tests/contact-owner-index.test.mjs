import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {WorldAudio} from '../src/world-audio.ts';
await RAPIER.init();

test('contact lookups retain exact rigs, compound prop parts, and replace only owners actually removed',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',3,true,'grid');
  const i=l.addDummyAt(v(0,0,0),0,17),p=l.get('left foot',i);
  const c=p.collider.handle,b=p.body.handle;
  assert.equal(l.rigOwnerOfCollider(c),i);assert.equal(l.rigPartOfCollider(c),p);assert.equal(l.rigPartOfBody(b),p);
  const box=l.spawnProp('crate',v(3,2,4)),rock=l.spawnProp('block',v(-3,2,4)),h=box.body.handle;
  assert.ok(box.colliders.length>1);for(const panel of box.colliders)assert.equal(l.propOfBody(panel.parent().handle),box);
  assert.equal(l.propOfBody(rock.body.handle),rock);
  assert.ok(l.removeProp(box));assert.equal(l.propOfBody(h),undefined);
  assert.ok(l.removeDummy(i));assert.equal(l.rigPartOfBody(b),undefined);assert.equal(l.rigOwnerOfCollider(c),undefined);
  const next=l.addDummyAt(v(0,0,0),0,33),replacement=l.get('left foot',next);
  assert.equal(next,i);assert.notEqual(replacement,p);assert.equal(l.rigPartOfCollider(replacement.collider.handle),replacement);
  l.reset('standing',13,true,'grid');
  assert.equal(l.rigPartOfCollider(replacement.collider.handle),undefined);assert.equal(l.propOfBody(rock.body.handle),undefined);
 }finally{l.dispose();}
});

test('scenery and registered physical contacts keep material priority before any terrain fallback',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',3,true,'grid');
  const audio=new WorldAudio();audio.reset(l);
  const n=l.addDummyAt(v(0,0,0),0,42),shoe=l.get('left foot',n);
  let queries=0;const g=l.groundHeight.bind(l);l.groundHeight=(...args)=>{queries++;return g(...args);};
  l.step();assert.equal(audio.foot(l,shoe).kind,'stone');assert.equal(queries,0);
  assert.equal(l.rigOwnerOfCollider(shoe.collider.handle),n);
 }finally{l.dispose();}
});

test('actual footwear contact with a compound wooden crate beats the Grid floor',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',3,true,'grid');const audio=new WorldAudio();audio.reset(l);
  const crate=l.spawnProp('crate',v(0,.41,0));
  const sole=l.spawnCustomProp('sole probe','box',v(.20,.17,.27),.8,0,v(0,1.3,0),{x:0,y:0,z:0,w:1});
  for(let n=0;n<150;n++)l.step();
  assert.ok(sole.body.translation().y>.60);
  assert.equal(audio.foot(l,sole).kind,'wood');
  assert.ok(l.removeProp(crate));sole.body.wakeUp();
  for(let n=0;n<100;n++)l.step();
  assert.ok(sole.body.translation().y<.25);
  assert.equal(audio.foot(l,sole).kind,'stone');
 }finally{l.dispose();}
});
