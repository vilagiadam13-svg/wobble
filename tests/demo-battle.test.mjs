import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {planDemoBattle} from '../src/demo-battle.ts';
await RAPIER.init();
for(const arena of ['grid','timber'])test('3v3 demo preflights every exact anchor without changing '+arena,()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,arena);
  const props=lab.props.length;
  const plan=planDemoBattle(lab);
  assert.equal(plan?.length,6);
  assert.equal(plan.filter(e=>e.team==='red').length,3);assert.equal(plan.filter(e=>e.team==='blue').length,3);
  assert.equal(new Set(plan.map(e=>e.seed)).size,6);
  assert.equal(lab.dummyCount,0);assert.equal(lab.props.length,props);
  const p=plan[0].point,prop=lab.spawnProp('crate',v(p.x,p.y+.40,p.z));
  assert.ok(prop);assert.equal(planDemoBattle(lab),null);
  assert.equal(lab.dummyCount,0);assert.equal(lab.props.length,props+1);lab.removeProp(prop);
  assert.ok(planDemoBattle(lab));
  assert.notEqual(lab.addDummyAt(p,0,42),null);
  assert.equal(planDemoBattle(lab),null);
 }finally{lab.dispose();}
});
