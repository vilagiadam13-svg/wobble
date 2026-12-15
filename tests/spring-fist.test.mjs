import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {TRAVEL,gloveScale,fistKnockback} from '../src/spring-fist.ts';
await RAPIER.init();
test('spring glove extends and retracts through physical prismatic constraint',()=>{
 const l=new RagdollLab();try{l.reset('standing');l.setGravity(0);const m=new BoxingMatch(l,true),w=m.equipFist(0);assert.ok(w.ready);assert.ok(w.fire(v(0,0,1)));assert.equal(w.fire(v(0,0,1)),false);let max=0,maxSize=1;for(let i=0;i<150;i++){l.step();max=Math.max(max,w.extension);maxSize=Math.max(maxSize,w.currentScale);}console.log('SPRING',JSON.stringify({max,maxSize,end:w.extension,ready:w.ready}));assert.ok(max>1.4);assert.ok(maxSize>1.70);assert.ok(w.currentScale<1.02);assert.ok(w.extension<.12);assert.ok(w.ready);w.drop();assert.equal(w.joint,null);l.removeDummy(0);assert.equal(l.fists.size,0);}finally{l.dispose();}
});
test('Spring Fist autonomous fight lands physical glove contact',()=>{
 const l=new RagdollLab();try{l.reset('standing');l.addDummy('standing',true);const cs=l.units.map((_,i)=>new ActiveRagdollController(l,i)),m=new BoxingMatch(l,true),w=m.equipFist(0);let aimPeak=0,aimTicks=0,aimFrames=0,rangeMin=Infinity,rangeMax=0,closest=Infinity,flightAlign=1;
 for(let i=0;i<4800&&!m.finished;i++){for(const c of cs)c.step({enabled:m.alive(c.unit),brawlPose:m.stance(c.unit),strength:m.power(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),defensiveLean:m.lean(c.unit)});m.beforeStep(cs);aimPeak=Math.max(aimPeak,w.aimTime);if(w.aimTime>0)aimTicks++;if(m.fighters[0].action==='windup'){aimFrames++;const a=l.get('torso',0).body.translation(),b=l.get('torso',1).body.translation(),d=Math.hypot(a.x-b.x,a.z-b.z);rangeMin=Math.min(rangeMin,d);rangeMax=Math.max(rangeMax,d);}l.step();if(w.outgoing){const p=w.glove.translation(),q=l.get('torso',1).body.translation(),r=w.body.translation(),d=Math.hypot(q.x-r.x,q.y-r.y,q.z-r.z);closest=Math.min(closest,Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z));if(d>.01)flightAlign=Math.min(flightAlign,((q.x-r.x)*w.axis.x+(q.y-r.y)*w.axis.y+(q.z-r.z)*w.axis.z)/d);}m.afterStep(cs);}
 console.log('FIST_FFA',JSON.stringify({shots:w.shots,fistHits:w.hits,range:w.shotRange,aimDot:w.minAimDot,aimPeak,aimTicks,aimFrames,rangeMin,rangeMax,closest,flightAlign,health:m.health,finished:m.finished}));assert.ok(w.shots>0);assert.ok(w.shotRange>=.93&&w.shotRange<=2.47);assert.ok(w.minAimDot>.90);assert.ok(w.hits>0);assert.ok(w.hits<=w.shots);assert.ok(l.parts.every(p=>Number.isFinite(p.current.p.y)));
 }finally{l.dispose();}
});

test('comic scale and knockback have bounded values',()=>{assert.equal(gloveScale(0),1);assert.equal(gloveScale(TRAVEL),1.85);assert.equal(gloveScale(10),1.85);assert.ok(fistKnockback(10)>320);assert.equal(fistKnockback(1000),490);});
