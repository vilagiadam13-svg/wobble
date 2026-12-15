import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch,impactDamage} from '../src/boxing.ts';
await RAPIER.init();
test('damage requires impulse and closing speed, increases with impact and varies by zone',()=>{
 assert.equal(impactDamage(0,8,'head'),0);assert.equal(impactDamage(10,0,'head'),0);
 assert.ok(impactDamage(5,5,'torso')>impactDamage(2,5,'torso'));
 assert.ok(impactDamage(5,5,'torso')>impactDamage(5,2,'torso'));
 assert.ok(impactDamage(5,5,'head')>impactDamage(5,5,'torso'));
 assert.ok(impactDamage(5,5,'torso')>impactDamage(5,5,'left hand'));
});
test('autonomous boxing produces real collisions and a winner',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.addDummy('standing');const cs=[0,1].map(i=>new ActiveRagdollController(l,i)),m=new BoxingMatch(l);
 for(let i=0;i<7200&&!m.finished;i++){for(const c of cs)c.step({enabled:m.alive(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),defensiveLean:m.lean(c.unit)});m.beforeStep(cs);l.step();m.afterStep();}
 console.log('BOXING',JSON.stringify({health:m.health,hits:m.hits,blocks:m.blocks,dodges:m.dodges,counters:m.counters,reactions:m.defensiveReactions,winner:m.winner,finished:m.finished,lastImpulse:m.lastImpulse,lastSpeed:m.lastSpeed,positions:cs.map(c=>l.get('pelvis',c.unit).body.translation())}));
 assert.ok(m.hits>0);assert.ok(m.defensiveReactions>0,'must react to real incoming fist');assert.ok(m.counters>0,'must attempt a counterattack');assert.ok(m.finished);assert.ok(m.health.some(h=>h===0));assert.ok(l.parts.every(p=>Number.isFinite(p.current.p.y)));
 }finally{l.dispose();}
});

test('defensive lean is bounded and does not change hit damage formula',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.addDummy('standing');const m=new BoxingMatch(l);
 m.fighters[0].action='dodge';m.fighters[0].defense=.2;
 const a=m.lean(0);assert.ok(a&&Math.abs(Math.hypot(a.x,a.z)-.30)<1e-6);
 m.fighters[0].action='guard';assert.equal(m.lean(0),null);
 assert.ok(impactDamage(4,4,'torso')>impactDamage(4,4,'left forearm'));
 }finally{l.dispose();}
});
