import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {planCrowdTrial,planDemoBattle} from '../src/demo-battle.ts';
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

for(const arena of ['grid','timber'])test('8v8 crowd trial uses fixed clear anchors and is non-destructive in '+arena,()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,arena);
  const props=l.props.slice(),p=planCrowdTrial(l);
  assert.equal(p?.length,16);
  assert.deepEqual(p,planCrowdTrial(l));
  assert.deepEqual(p.reduce((counts,e)=>({...counts,[e.team]:1+(counts[e.team]??0)}),{}),{red:8,blue:8});
  assert.equal(new Set(p.map(x=>x.seed)).size,16);
  assert.deepEqual(new Set(p.map(x=>x.kind)),new Set(['footman','plain','thunder','fist','bowman','powder']));
  for(const [i,e] of p.entries())for(const w of p.slice(i+1))assert.ok(Math.hypot(w.point.x-e.point.x,w.point.z-e.point.z)>1.9);
  assert.equal(l.dummyCount,0);assert.deepEqual(l.props,props);
  const first=p[0].point,prop=l.spawnProp('crate',v(first.x,first.y+.4,first.z));
  assert.ok(prop);assert.equal(planCrowdTrial(l),null);
  assert.equal(l.dummyCount,0);assert.equal(l.props.length,props.length+1);
  assert.ok(l.removeProp(prop));assert.deepEqual(planCrowdTrial(l),p);
  assert.notEqual(l.addDummyAt(first,0,42),null);assert.equal(planCrowdTrial(l),null);
 }finally{l.dispose();}
});

for(const arena of ['grid','timber'])test('10v10 performance trial keeps the existing lineup and preflights its exclusive anchors in '+arena,()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,arena);
  const props=l.props.slice(),p=planCrowdTrial(l,20);
  assert.equal(p?.length,20);assert.deepEqual(p.slice(0,16),planCrowdTrial(l));
  assert.deepEqual(p.slice(16).map(({kind,team,point,seed})=>[kind,team,point.x,point.z,seed]),[
   ['plain','red',-10.6,-4.6,15994],['plain','blue',10.6,-4.6-2.3,16991],
   ['plain','red',-10.6,2.5,17988],['plain','blue',10.6,2.5+2.3,18985],
  ]);
  assert.equal(p.filter(e=>e.team==='red').length,10);assert.equal(p.filter(e=>e.team==='blue').length,10);
  assert.equal(new Set(p.map(x=>x.seed)).size,20);
  for(const [i,e] of p.entries())for(const w of p.slice(i+1))assert.ok(Math.hypot(w.point.x-e.point.x,w.point.z-e.point.z)>1.9);
  const anchor=p[16].point,prop=l.spawnProp('crate',v(anchor.x,anchor.y+.40,anchor.z));
  assert.ok(prop);assert.equal(planCrowdTrial(l,20),null);assert.equal(planCrowdTrial(l).length,16);
  assert.equal(l.dummyCount,0);assert.equal(l.props.length,props.length+1);
  assert.ok(l.removeProp(prop));assert.deepEqual(planCrowdTrial(l,20),p);
 }finally{l.dispose();}
});
