import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add} from '../src/ragdoll.ts';
import {PowderJugglerCombat} from '../src/powder-juggler.ts';
await RAPIER.init();

function scene(distance){
 const lab=new RagdollLab();lab.reset('standing',42,true,'grid');
 const blue=lab.addDummyAt(v(0,0,distance),Math.PI,167,'blue'),red=lab.addDummyAt(v(0,0,0),0,42,'red');
 lab.world.step();
 const game=new PowderJugglerCombat(lab);assert.ok(game.equip(red));
 const kit=game.units.get(red);kit.cooldown=0;
 return {lab,blue,red,game,kit};
}

test('a close enemy gets one low release, not a retreat or aborted windup',()=>{
 const {lab,blue,red,game,kit}=scene(1.16);
 try{
  for(let n=0;n<45;n++)game.step(red,blue,true,1,false);
  const cues=game.takeEvents().map(x=>x.cue);
  assert.deepEqual(cues,['prepare','lob']);assert.equal(kit.shots,1);
  assert.equal(kit.drops,0);assert.equal(game.toys.length,1);
  const [toy]=game.toys,velocity=toy.body.linvel();
  assert.ok(velocity.z>.4&&velocity.z<2&&velocity.y<2.1,JSON.stringify(velocity));
  assert.ok(toy.fuse<84&&toy.fuse>45);
 }finally{lab.dispose();}
});

test('one committed windup survives target, facing, and support changes without scanning again',()=>{
 const {lab,blue,red,game,kit}=scene(4.10);
 try{
  const qu=lab.world.castRay.bind(lab.world);let queries=0;
  lab.world.castRay=(...args)=>{queries++;return qu(...args);};
  game.step(red,blue,true,1,false);
  assert.ok(kit.wind>0&&queries>0);
  const during=queries;
  const old=lab.units[blue];
  const initial=lab.get('pelvis',blue).body.translation();
  for(const p of old.values())p.body.setTranslation(add(p.body.translation(),v(.6,0,-1.7)),true);
  for(let n=0;n<46;n++)game.step(red,n%2?null:blue,n%3!==0,n%2?.15:-.4,false);
  assert.equal(queries,during);
  assert.equal(kit.shots,1);assert.equal(kit.wind,0);
  assert.deepEqual(game.takeEvents().map(x=>x.cue),['prepare','lob']);
  const [toy]=game.toys;assert.ok(toy.body.linvel().z>1);
  assert.ok(lab.get('pelvis',blue).body.translation().z<initial.z);
 }finally{lab.dispose();}
});

test('a real interruption still drops a committed charge once; manual reset never does',()=>{
 for(const manual of [true,false]){
  const {lab,blue,red,game,kit}=scene(1.65);
  try{
   for(let n=0;n<17;n++)game.step(red,blue,true,1,false);
   assert.ok(kit.wind>.30&&kit.wind<1);
   if(manual)game.cancelWind(red);else game.step(red,null,false,0,true);
   game.step(red,null,false,0,true);
   assert.equal(kit.shots,0);assert.equal(kit.drops,manual?0:1);assert.equal(kit.wind,0);
   assert.deepEqual(game.takeEvents().map(x=>x.cue),manual?['prepare']:['prepare','drop']);
  }finally{lab.dispose();}
 }
});
