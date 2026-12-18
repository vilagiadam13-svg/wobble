import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BowmanCombat} from '../src/bowman.ts';
import {BowmanVisuals} from '../src/bowman-visual.ts';
await RAPIER.init();

test('ordinary arrow has no tracer, but the solved shaft still flies and lodges',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');l.setGravity(0);
  const wall=l.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(1.40,1.3,0));
  const barrier=l.world.createCollider(RAPIER.ColliderDesc.cuboid(.18,1.2,1.3),wall);
  l.step();const arrows=new BowmanCombat(l),visual=new BowmanVisuals();
  arrows.launch(-1,v(0,1.2,0),v(1,0,0));const [arrow]=arrows.arrows;
  visual.sync(l,arrows,1);
  assert.equal(visual.root.getObjectByName('bow-flight-streaks'),undefined);
  arrows.advance(()=>{});visual.sync(l,arrows,1);
  assert.ok(arrow.flightFrom.x<arrow.point.x&&arrow.point.x<1.22);
  assert.equal(visual.flight.children.filter(o=>o.count>0).length,3);
  assert.equal(visual.root.getObjectByName('bow-flight-streaks'),undefined);
  for(let n=0;n<10&&!arrow.stuck;n++)arrows.advance(()=>{});
  assert.equal(arrow.anchor,barrier);assert.equal(arrow.flightFrom,undefined);
  visual.sync(l,arrows,1);
  assert.equal(visual.flight.children.filter(o=>o.count>0).length,3);
  assert.equal(visual.root.children.length,1,'real lodged shaft stays rendered');
  visual.sync(l,null,1);assert.equal(visual.root.children.length,0);
 }finally{l.dispose();}
});
