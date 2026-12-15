import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
await RAPIER.init();
test('spring glove extends and retracts through physical prismatic constraint',()=>{
 const l=new RagdollLab();try{l.reset('standing');l.setGravity(0);const m=new BoxingMatch(l,true),w=m.equipFist(0);assert.ok(w.ready);assert.ok(w.fire(v(0,0,1)));assert.equal(w.fire(v(0,0,1)),false);let max=0;for(let i=0;i<100;i++){l.step();max=Math.max(max,w.extension);}console.log('SPRING',JSON.stringify({max,end:w.extension,ready:w.ready}));assert.ok(max>.45);assert.ok(w.extension<.12);assert.ok(w.ready);w.drop();assert.equal(w.joint,null);l.removeDummy(0);assert.equal(l.fists.size,0);}finally{l.dispose();}
});
test('Spring Fist autonomous fight lands physical glove contact',()=>{
 const l=new RagdollLab();try{l.reset('standing');l.addDummy('standing',true);const cs=l.units.map((_,i)=>new ActiveRagdollController(l,i)),m=new BoxingMatch(l,true),w=m.equipFist(0);
 for(let i=0;i<4800&&!m.finished;i++){for(const c of cs)c.step({enabled:m.alive(c.unit),brawlPose:m.stance(c.unit),strength:m.power(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),defensiveLean:m.lean(c.unit)});m.beforeStep(cs);l.step();m.afterStep(cs);}
 console.log('FIST_FFA',JSON.stringify({shots:w.shots,fistHits:w.hits,health:m.health,finished:m.finished}));assert.ok(w.shots>0);assert.ok(w.hits>0);assert.ok(w.hits<=w.shots);assert.ok(l.parts.every(p=>Number.isFinite(p.current.p.y)));
 }finally{l.dispose();}
});
