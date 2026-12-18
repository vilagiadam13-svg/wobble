import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {resolvePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();

for(const [seed,yaw] of [[3,Math.PI/2],[13,Math.PI/2]])test('grounded Grid pickup takes the actual moving handle rather than waiting on a reach impulse '+seed,()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',seed,true,'grid');
  const start=resolvePlacement(l,'plain',v(0,0,-2),0),foe=resolvePlacement(l,'plain',v(0,0,8),Math.PI);
  const a=l.addDummyAt(start,0,seed,'red');l.addDummyAt(foe,Math.PI,seed^0x9e3779b9,'blue');
  const m=new BoxingMatch(l,true),c=new ActiveRagdollController(l,a),w=m.spawnLoose('thunder',v((seed%3-1)*.27+.25,.12,0),yaw);
  const body=w.body,slot=w.owner;let peak=.12,grasp=null,falls=0;
  for(let t=0;t<620&&!w.joint;t++){
   m.withOpponentPosePhase(()=>{
    m.preparePickups();
    c.step({enabled:true,goal:m.goal(a),combatTarget:m.pickupTarget(a)??m.target(a),pickup:m.pickupReach(a),brawlPose:m.stance(a),idle:true});
    m.beforeStep([c]);
   });
   grasp??=m.batGrasps.get(a)?.joint;
   m.capturePhysics(true);l.step();m.afterStep([c]);l.resolveDestruction();
   peak=Math.max(peak,body.translation().y);
   if(c.state==='fallen')falls++;
  }
  assert.ok(grasp&&!grasp.isValid(),'the temporary contact is retired once the real grip seats');
  assert.ok(w.joint?.isValid());assert.equal(w.body,body);assert.equal(l.weapons.get(a),w);
  assert.equal(l.weapons.has(slot),false);assert.equal(m.pickups,1);assert.ok(peak>.32);
  assert.equal(falls,0);assert.equal(l.integrityRepairs,0);
 }finally{l.dispose();}
});
