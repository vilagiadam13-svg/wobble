import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {planDemoBattle,planFrostSkirmish,planRampartBattle} from '../src/demo-battle.ts';
await RAPIER.init();
test('a Timber-only 4v4 uses fixed legal positions with the log trap still armed',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');assert.equal(planRampartBattle(lab),null);
  lab.reset('standing',42,true,'timber');
  const normal=planDemoBattle(lab),frost=planFrostSkirmish(lab),trap=planRampartBattle(lab);
  assert.deepEqual(normal,planDemoBattle(lab));assert.equal(normal.length,6);assert.equal(frost.length,6);
  assert.ok(trap);assert.equal(trap.length,8);assert.deepEqual(trap,planRampartBattle(lab));
  assert.deepEqual(trap.map(p=>p.kind),['footman','footman','frost-bowman','fist','footman','footman','powder','thunder']);
  assert.equal(lab.dummyCount,0);assert.equal(lab.destruction.logsReleased,false);
  for(const p of trap)for(const q of trap)if(q!==p)assert.ok(Math.hypot(p.point.x-q.point.x,p.point.z-q.point.z)>1.65);
  assert.equal(lab.destruction.releaseLogs(lab),true);assert.equal(planRampartBattle(lab),null);
  lab.reset('standing',42,true,'timber');const spot=planRampartBattle(lab)[2].point;
  assert.ok(lab.spawnProp('crate',v(spot.x,spot.y+.45,spot.z),0));
  const before=lab.props.length;
  assert.equal(planRampartBattle(lab),null);assert.equal(lab.dummyCount,0);assert.equal(lab.props.length,before);
 }finally{lab.dispose();}
});
