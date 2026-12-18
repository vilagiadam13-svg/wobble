import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
await RAPIER.init();
test('a torso target snapshot is fresh outside its step and after fighter replacement',()=>{
 const l=new RagdollLab();l.reset('standing',42,true,'grid');
 try{
  const a=l.addDummyAt(v(0,0,0),0,42,'red'),b=l.addDummyAt(v(0,0,4),Math.PI,166,'blue');
  const m=new BoxingMatch(l,true);
  l.setGravity(0);l.step();
  l.get('torso',b).body.setLinvel(v(2,0,0),true);
  m.withOpponentPosePhase(()=>{
   assert.equal(m.target(a),m.target(a));
   const one=m.target(a);l.step();
   assert.notDeepEqual(m.target(a),one);
  });
  const old=m.target(a),torso=l.get('torso',b).body;
  torso.setTranslation(v(old.x,old.y,old.z+.35),true);
  assert.notDeepEqual(m.target(a),old);
  m.withOpponentPosePhase(()=>{
   const first=m.target(a);assert.ok(l.removeDummy(b));
   assert.equal(l.addDummyAt(v(1,0,4),Math.PI,120,'blue'),b);m.addFighter(b);
   assert.notDeepEqual(m.target(a),first);
  });
 }finally{l.dispose();}
});
