import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
await RAPIER.init();

function scenario(run){
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  const match=new BoxingMatch(lab,true);
  const spawn=(x,z,team,seed=42)=>{
   const id=lab.addDummyAt(v(x,0,z),0,seed,team);
   assert.notEqual(id,null);
   match.addFighter(id);
   return id;
  };
  // Actual fixed-step solver, no artificial HP assignment or direct call to
  // private victory logic. Fixtures outside Grid intentionally fall under gravity.
  const tick=()=>{match.manualStep();match.capturePhysics(false);lab.step();match.afterStep();lab.resolveDestruction();};
  const until=(predicate,max=240)=>{for(let i=0;i<max&&!predicate();i++)tick();assert.ok(predicate(),'condition not reached in '+max+' real ticks');};
  run({lab,match,spawn,tick,until});
 }finally{lab.dispose();}
}
for(const [friend,foe] of [['red','blue'],['blue','red']]){
 test('nearest living enemy, ally exclusion and reused slot: '+friend,()=>scenario(({lab,match,spawn,tick})=>{
  const a=spawn(0,0,friend),ally=spawn(2,0,friend),near=spawn(0,4,foe),far=spawn(0,8,foe);
  assert.equal(match.opponent(a),near);
  assert.equal(match.opponent(ally),near);
  assert.deepEqual(match.target(a),lab.get('torso',near).body.translation());
  assert.equal(match.teamCounts[friend],2);
  assert.equal(match.teamCounts[foe],2);
  assert.ok(lab.removeDummy(near));
  assert.equal(match.alive(near),false);
  assert.equal(match.opponent(a),far);
  const replacement=spawn(0,4,friend,314159);
  assert.equal(replacement,near);
  assert.equal(match.health[replacement],100);
  assert.equal(match.opponent(a),far);
  assert.equal(match.opponent(replacement),far);
  tick();
  assert.equal(match.finished,false);
  assert.equal(match.winningTeam,null);
 }));
 test('two survivors win after real boundary fall, new opposing spawn resumes: '+friend,()=>scenario(({lab,match,spawn,until,tick})=>{
  const a=spawn(-3,0,friend),b=spawn(3,0,friend),falling=spawn(40,0,foe);
  assert.equal(match.opponent(a),falling);
  until(()=>!match.alive(falling));
  assert.equal(match.eliminations,1);
  assert.equal(match.health[falling],0);
  assert.ok(lab.limpUnits.has(falling));
  assert.equal(match.living,2);
  assert.equal(match.winningTeam,friend);
  assert.equal(match.finished,true);
  assert.equal(match.winner,null);
  assert.equal(match.opponent(a),null);
  assert.equal(match.opponent(b),null);
  assert.ok(lab.removeDummy(falling));
  const challenger=spawn(0,5,foe,314159);
  assert.equal(challenger,falling);
  assert.equal(match.finished,false);
  assert.equal(match.winningTeam,null);
  assert.equal(match.health[challenger],100);
  assert.equal(match.opponent(a),challenger);
  assert.equal(match.opponent(b),challenger);
  tick();
  assert.equal(match.finished,false);
  assert.equal(match.living,3);
  assert.equal(match.eliminations,1);
 }));
}
test('real gravity removes both opposing teams; no team wins a draw; reset clears match state',()=>scenario(({lab,match,spawn,until})=>{
 spawn(-40,0,'red');spawn(40,0,'blue');
 until(()=>match.living===0);
 assert.equal(match.eliminations,2);
 assert.equal(match.finished,true);
 assert.equal(match.winningTeam,null);
 assert.equal(match.winner,null);
 assert.deepEqual(match.teamCounts,{red:0,blue:0,neutral:0});
 lab.reset('standing',314159,true,'grid');
 const fresh=new BoxingMatch(lab,true);
 assert.equal(fresh.living,0);
 assert.equal(fresh.finished,false);
 assert.equal(fresh.eliminations,0);
 assert.equal(fresh.winningTeam,null);
 assert.equal(lab.dummyCount,0);
 assert.equal(lab.teams.size,0);
 assert.equal(lab.limpUnits.size,0);
}));
test('neutral free-for-all remains distinct from explicit same-team allies',()=>scenario(({match,spawn})=>{
 const a=spawn(0,0,undefined),b=spawn(3,0,undefined),c=spawn(-5,0,'red');
 assert.equal(match.opponent(a),b);
 assert.equal(match.opponent(b),a);
 assert.equal(match.opponent(c),a);
 assert.deepEqual(match.teamCounts,{red:1,blue:0,neutral:2});
 assert.equal(match.finished,false);
}));
