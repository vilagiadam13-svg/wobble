import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,add,v} from '../src/ragdoll.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {fleshHit} from '../src/flesh-impact.ts';
import {BLOOD_AIR_CAP,BloodImpactFX} from '../src/blood-impact-fx.ts';
import {modePreferences,normalizeConfig,mergeModePreferences} from '../src/sandbox-config.ts';
await RAPIER.init();

test('blood consumes only a real exposed impact and does not inherit recycled slots',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');const id=lab.addDummyAt(v(0,0,0),0,99,'red');
  const torso=lab.get('torso',id),p=add(torso.body.translation(),v(0,0,.15)),dir=v(0,0,-1);
  assert.equal(fleshHit(lab,torso,p,dir,0,'blade'),undefined);
  assert.equal(fleshHit(lab,torso,p,dir,21,'blunt',true),undefined);
  assert.equal(fleshHit(lab,torso,p,dir,9,'blunt'),undefined);
  assert.equal(fleshHit(lab,torso,v(NaN,0,0),dir,18,'blade'),undefined);
  const event=fleshHit(lab,torso,p,dir,15,'blade');
  assert.equal(event.part,torso);assert.equal(event.point,p);
  assert.ok(event.outward.z>.9);
  assert.ok(footmanArmor(lab).equip(id));
  assert.equal(fleshHit(lab,torso,p,dir,21,'blade'),undefined);
  const foot=lab.get('right foot',id),fp=add(foot.body.translation(),v(0,0,.11));
  assert.ok(fleshHit(lab,foot,fp,dir,14,'arrow'));
  assert.ok(lab.removeDummy(id));
  assert.equal(lab.addDummyAt(v(0,0,0),0,117,'blue'),id);
  assert.equal(fleshHit(lab,torso,p,dir,25,'blade'),undefined);
 }finally{lab.dispose();}
});

test('one frame emits once; same-part cooldown, cap, simulated fade and reset hold',()=>{
 const fx=new BloodImpactFX(),hit={part:{},point:v(0,0,0),outward:v(1,0,0),damage:28,kind:'blade'};
 assert.equal(fx.mesh.visible,false);
 fx.emitFrame(1,[{flesh:hit}],'off');assert.equal(fx.active,0);
 fx.emitFrame(1,[{flesh:hit}],'low');assert.equal(fx.active,5);
 fx.emitFrame(1,[{flesh:hit}],'low');
 fx.emitFrame(2,[{flesh:hit}],'low');assert.equal(fx.active,5);
 const many=Array.from({length:24},()=>({flesh:{...hit,part:{}}}));
 for(let i=3;i<40;i++)fx.emitFrame(i,many,'standard');
 assert.equal(fx.active,BLOOD_AIR_CAP);assert.equal(fx.mesh.count,BLOOD_AIR_CAP);assert.equal(fx.mesh.castShadow,false);
 for(let i=0;i<30;i++)fx.advance(1/60);
 assert.equal(fx.active,0);assert.equal(fx.mesh.count,0);assert.equal(fx.mesh.visible,false);
 fx.clear();fx.emitFrame(1,[{flesh:hit}],'standard',true);assert.equal(fx.active,2);
 fx.clear();assert.equal(fx.active,0);assert.equal(fx.mesh.visible,false);
});

test('blood setting is valid in ordinary mode and survives saves independently of debug',()=>{
 assert.deepEqual(normalizeConfig({'blood-level':'maximum'}),{});
 assert.equal(modePreferences({'blood-level':'off',solver:7},false)['blood-level'],'off');
 assert.deepEqual(mergeModePreferences({'blood-level':'standard',solver:9},{'blood-level':'off'},false),{'blood-level':'off',solver:'9'});
});
