import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {ObjectAudio} from '../src/object-audio.ts';
await RAPIER.init();

test('the sound-off water path sees the real loose prop entry without recording dry contacts',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'timber');
  const audio=new ObjectAudio();audio.reset(l);
  const items=[
   l.spawnProp('block',v(-4,1.34,15.7)),
   l.spawnProp('crate',v(2.5,1.34,15)),
   l.spawnProp('barrel',v(-4,1.34,5)),
  ];
  items.forEach(x=>x.body.setLinvel(v(0,-2.5,0),true));
  const events=[];
  for(let n=0;n<65;n++){audio.beginWaterVisualOnly(l,()=>true);l.step();audio.collect(l,e=>events.push(e));}
  assert.deepEqual(events.map(e=>[e.cue,e.object,e.ripple]),[['footstep-water',items[0].body.handle,1.45]]);
  l.reset('standing',42,true,'grid');audio.beginWaterVisualOnly(l,()=>true);l.step();audio.collect(l,e=>events.push(e));
  assert.equal(events.length,1);
 }finally{l.dispose();}
});
