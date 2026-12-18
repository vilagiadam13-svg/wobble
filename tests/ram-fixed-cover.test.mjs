import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {resolvePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();

function scenario(arena,action){
 const l=new RagdollLab(),gate=arena==='timber',m=new BoxingMatch(l,true);
 try{
  l.reset('standing',42,true,arena);
  for(const [i,kind,z,yaw,team] of [[0,'footman',gate?-12.61:-1.07,gate?Math.PI:0,'red'],[1,'plain',gate?-14.47:1.04,gate?0:Math.PI,'blue']]){
   const p=resolvePlacement(l,kind,v(0,l.groundHeight(0,z),z),yaw);
   assert.ok(p);assert.equal(l.addDummyAt(p,yaw,42+i*997,team),i);m.addFighter(i);
  }
  const c=[new ActiveRagdollController(l,0)];assert.ok(m.equipFootmanWeapons(0,true));assert.ok(footmanArmor(l).equip(0,true));
  for(const p of l.units[1].values())p.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
  const step=()=>{
   m.preparePickups(null);m.prepareRoam(true,null);
   c[0].step({enabled:m.alive(0),recoveryEnabled:true,strength:m.power(0),idle:true,combatTarget:m.target(0),brawlPose:m.stance(0),goal:m.goal(0)});
   m.beforeStep(c,1,null);m.capturePhysics(true);l.step();m.afterStep(c);l.resolveDestruction();
  };
  action({l,m,step});
 }finally{l.dispose();}
}
test('the real closed Timber gate never starts a futile Ram windup',()=>scenario('timber',({l,m,step})=>{
 for(let i=0;i<240;i++){step();assert.notEqual(m.fighters[0].action,'windup');}
 assert.equal(m.ramCharges,0);assert.equal(m.health[1],100);assert.equal(l.integrityRepairs,0);
}));
test('new fixed cover cancels an uncommitted brace but a clear lane can charge again',()=>scenario('grid',({l,m,step})=>{
 for(let i=0;i<20&&m.fighters[0].action!=='windup';i++)step();
 assert.equal(m.fighters[0].action,'windup');assert.equal(m.ramCharges,0);
 const b=l.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1.2,0));
 l.world.createCollider(RAPIER.ColliderDesc.cuboid(3,1.2,.09),b);
 for(let i=0;i<160;i++)step();
 assert.equal(m.ramCharges,0);
 l.world.removeRigidBody(b);
 for(let i=0;i<130&&m.ramCharges===0;i++)step();
 assert.equal(m.ramCharges,1);assert.equal(l.integrityRepairs,0);
}));
