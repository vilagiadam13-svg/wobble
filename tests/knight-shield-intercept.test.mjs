import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {FootmanWeapons} from '../src/footman-weapons.ts';
await RAPIER.init();

test('read high, low and side blade lines without reaching behind the Knight',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');lab.addDummyAt(v(0,0,0),0,42,'red');
  lab.addDummyAt(v(0,0,2.4),Math.PI,167,'blue');
  const defense=new FootmanWeapons(lab,0),attack=new FootmanWeapons(lab,1),torso=lab.get('torso',0).body.translation(),incoming=attack.sword;
  const dir=v(0,0,1),right=v(1,0,0);
  incoming.body.setRotation({x:-Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2},true);
  incoming.body.setAngvel(v(0,0,0),true);incoming.body.setLinvel(v(0,0,-1.7),true);
  const read=(x,y,z)=>{incoming.body.setTranslation(v(x,torso.y+y,z),true);return defense.shieldIntercept(incoming,torso,dir,right);};
  const left=read(-.44,.41,1.05),rightLane=read(.43,-.42,1.05);
  assert.ok(left&&rightLane);
  assert.ok(left.point.x<-.30&&rightLane.point.x>.12,'the real rightward blade makes the shield cross the guard');
  assert.ok(left.point.y-torso.y>.22&&rightLane.point.y-torso.y<-.29,'height reads the blade instead of snapping to torso center');
  assert.ok(left.toward.y>0&&rightLane.toward.y<0);
  assert.equal(read(0,0,-1.4),null);
  assert.equal(read(0,0,3.8),null);
  incoming.drop();assert.equal(read(0,0,.8),null);
 }finally{lab.dispose();}
});
