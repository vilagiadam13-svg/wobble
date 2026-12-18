import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {lowObstacleHeightAhead,withCorpseStepGeometry} from '../src/arena-navigation.ts';
await RAPIER.init();

test('share exact local corpse stepping heights only in the same unsolved phase',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');
  const id=l.addDummyAt(v(0,0,2));l.makeLimp(id);
  const rig=l.units[id];
  for(const p of rig.values()){
   const q=p.body.translation();p.body.setTranslation(v(q.y-1.20,.25,q.z),true);
  }
  const starts=[v(0,1.1,1.4),v(.41,1.1,1.3),v(2.4,1.1,1.3),v(0,1.1,4.0)],dir=v(0,0,1);
  const proto=Object.getPrototypeOf(rig.get('head').body),translation=proto.translation;
  let reads=0;
  proto.translation=function(){reads++;return translation.call(this);};
  try{
   const fresh=()=>starts.map(start=>lowObstacleHeightAhead(l,-1,start,dir));
   const control=fresh(),baseline=reads;
   assert.ok(control.some(h=>h>0)&&control.some(h=>h===0));
   reads=0;
   assert.deepEqual(withCorpseStepGeometry(l,()=>withCorpseStepGeometry(l,fresh)),control);
   assert.equal(reads,rig.size);
   assert.ok(reads*3<baseline,'reuse actual body reads across controllers');
   for(const p of rig.values()){const q=translation.call(p.body);p.body.setTranslation(v(q.x+10,q.y,q.z),true);}
   assert.deepEqual(withCorpseStepGeometry(l,fresh),[0,0,0,0],'new scope never reuses prior positions');
   for(const p of rig.values()){const q=translation.call(p.body);p.body.setTranslation(v(q.x-10,q.y,q.z),true);}
   assert.throws(()=>withCorpseStepGeometry(l,()=>{fresh();throw Error('abort capture');}),/abort capture/);
   reads=0;assert.deepEqual(fresh(),control);assert.equal(reads,baseline,'throws never leave a phase active');
   withCorpseStepGeometry(l,()=>{
    fresh();
    for(const p of rig.values()){const q=translation.call(p.body);p.body.setTranslation(v(q.x+10,q.y,q.z),true);}
    l.step();assert.deepEqual(fresh(),[0,0,0,0],'an intervening real solver step invalidates cached poses');
   });
  }finally{proto.translation=translation;}
 }finally{l.dispose();}
});
