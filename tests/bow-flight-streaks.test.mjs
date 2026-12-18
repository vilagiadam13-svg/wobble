import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BowmanCombat} from '../src/bowman.ts';
import {BowmanVisuals} from '../src/bowman-visual.ts';
await RAPIER.init();

test('cosmetic arrow streak stays inside the last travelled segment and stops on real contact',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');l.setGravity(0);
  const wall=l.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(1.40,1.3,0));
  const barrier=l.world.createCollider(RAPIER.ColliderDesc.cuboid(.18,1.2,1.3),wall);
  l.step();const arrows=new BowmanCombat(l),visual=new BowmanVisuals();
  arrows.launch(-1,v(0,1.2,0),v(1,0,0));const [arrow]=arrows.arrows;
  visual.sync(l,arrows,1);const streak=visual.streaks.mesh;
  assert.equal(streak.visible,false);assert.equal(streak.parent,null);
  arrows.advance(()=>{});visual.sync(l,arrows,1);
  assert.equal(streak.visible,true);assert.equal(streak.parent,visual.root);assert.equal(streak.geometry.drawRange.count,4);
  const p=streak.geometry.getAttribute('position');
  assert.ok(p.getX(0)>=arrow.flightFrom.x-1e-6&&p.getX(0)<p.getX(1));
  assert.ok(Math.abs(p.getX(1)-arrow.point.x)<1e-6&&p.getX(1)<1.22);
  assert.ok(p.getX(1)-p.getX(0)<=.460001);
  const version=p.version;visual.sync(l,arrows,.5);assert.equal(p.version,version);
  for(let n=0;n<10&&!arrow.stuck;n++)arrows.advance(()=>{});
  assert.equal(arrow.anchor,barrier);assert.equal(arrow.flightFrom,undefined);
  visual.sync(l,arrows,1);assert.equal(streak.visible,false);assert.equal(streak.parent,null);assert.equal(streak.geometry.drawRange.count,0);
  assert.equal(visual.root.children.length,1,'real lodged shaft stays rendered');
  visual.sync(l,null,1);assert.equal(visual.root.children.length,0);
 }finally{l.dispose();}
});
