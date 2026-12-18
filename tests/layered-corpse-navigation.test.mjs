import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ArenaNavigation,corpseObstacles,lowObstacleHeightAhead,withCorpseStepGeometry} from '../src/arena-navigation.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {evaluatePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();
test('a Timber walker ignores high gallery slabs and corpses overhead while retaining same-floor blockers',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'timber');
  const upper=[];
  for(let i=0;i<2;i++){
   const p=evaluatePlacement(l,'plain',v(13.8-.32+i*.64,3.25,-7.4-.35+i*.7),0).point;
   assert.ok(p);
   const id=l.addDummyAt(p,0,42+i*173,'blue');assert.notEqual(id,null);
   upper.push(id);l.makeLimp(id);
  }
  for(let i=0;i<180;i++)l.step();
  assert.ok(corpseObstacles(l,-1,true).length>0,'there are real high portions');
  assert.equal(corpseObstacles(l,-1,true,true).length,0);
  const a=v(13.2,l.groundHeight(13.2,-8.65)+1.15,-8.65),b=v(14.9,l.groundHeight(14.9,-7.55),-7.55);
  const nav=new ArenaNavigation();
  assert.equal(nav.steer(l,a,b,1/60),b,'go under the high gallery on the ground route');
  const p=l.get('head',upper[0]).body.translation(),floor=l.supportHeight(p.x,p.z,p.y+.13),under=l.groundHeight(p.x,p.z);
  const probe=v(p.x,under+1.15,p.z-.4),toward=v(0,0,1);
  assert.ok(floor-under>2.3);
  withCorpseStepGeometry(l,()=>{
   const height=lowObstacleHeightAhead(l,-1,probe,toward);
   assert.ok(height>.1,'a projected-only query falsely sees the upper body');
   assert.equal(lowObstacleHeightAhead(l,-1,probe,toward,under),0);
   assert.equal(lowObstacleHeightAhead(l,-1,v(probe.x,floor+1.15,probe.z),toward,floor),height);
  });
  const x=(a.x+b.x)/2,z=(a.z+b.z)/2;
  l.spawnProp('block',v(x,l.groundHeight(x,z)+.40,z),0);
  for(let i=0;i<6;i++)l.step();
  assert.notEqual(nav.steer(l,a,b,1/60),b,'a genuine obstacle on the ground still blocks a straight route');
  assert.equal(l.integrityRepairs,0);
 }finally{l.dispose();}
});
