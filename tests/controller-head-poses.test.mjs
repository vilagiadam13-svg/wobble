import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController,withControllerHeadPositions} from '../src/active-ragdoll.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();

test('the real head sample is shared only inside one controller pass',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  for(const z of [-2,2])assert.notEqual(lab.addDummyAt(v(0,0,z),0,42),null);
  const c=[0,1].map(i=>new ActiveRagdollController(lab,i));
  const heads=[0,1].map(i=>lab.get('head',i).body);
  let reads=0;
  for(const h of heads){const original=h.translation.bind(h);h.translation=()=>{reads++;return original();};}
  const look=()=>{c[0].updateGaze(null);c[1].updateGaze(null);return [c[0].gaze,c[1].gaze];};
  withControllerHeadPositions(lab,()=>{
   look();assert.equal(reads,2);
   withControllerHeadPositions(lab,look);assert.equal(reads,2,'nested internal pass is in the same phase');
  });
  const retained=look();assert.equal(reads,6,'standalone lookup remains fresh');
  lab.step();
  const p=heads[1].translation();heads[1].setTranslation(v(p.x+2,p.y,p.z),true);
  reads=0;
  assert.throws(()=>withControllerHeadPositions(lab,()=>{assert.notDeepEqual(look(),retained);throw new Error('test failure');}),/test failure/);
  assert.equal(reads,2);
  look();assert.equal(reads,6,'a throw cannot leave a stale active phase');
 }finally{lab.dispose();}
});
