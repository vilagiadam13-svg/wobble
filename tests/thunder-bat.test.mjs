import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {RECHARGE_TICKS,litSegments,electricKnockback} from '../src/thunder-bat.ts';
await RAPIER.init();
test('Thunder Bat starts charged, recharges in exactly 120 physics ticks and drops without velocity reset',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const m=new BoxingMatch(l,true),w=m.equipThunder(0);
 assert.ok(w.charged&&w.joint);assert.equal(w.discharge(),true);assert.equal(w.discharge(),false);
 for(let i=0;i<RECHARGE_TICKS-1;i++)l.step();
 assert.equal(w.charged,false);l.step();assert.equal(w.charged,true);
 const v=w.body.linvel();w.drop();assert.equal(w.joint,null);assert.deepEqual(w.body.linvel(),v);
 assert.equal(w.discharge(),false);assert.ok(l.removeDummy(0));assert.equal(l.weapons.size,0);
 }finally{l.dispose();}
});
test('armed fighter makes real bat contacts and electrical stun in autonomous FFA',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.addDummy('standing',true);
 const cs=l.units.map((_,i)=>new ActiveRagdollController(l,i)),m=new BoxingMatch(l,true),w=m.equipThunder(0);
 let electric=0,stun=0,peakGap=0,previousHit=0;
 for(let k=0;k<4800&&!m.finished;k++){
  for(const c of cs)c.step({enabled:m.alive(c.unit),brawlPose:m.stance(c.unit),strength:m.power(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),defensiveLean:m.lean(c.unit)});
  m.beforeStep(cs);l.step();m.afterStep(cs);
  if(m.electricHits>electric){electric=m.electricHits;stun=Math.max(stun,m.fighters[1].stun);}
  peakGap=Math.max(peakGap,l.currentGap);
  if(m.batHits>previousHit){previousHit=m.batHits;}
 }
 console.log('THUNDER',JSON.stringify({health:m.health,hits:m.hits,batHits:m.batHits,electricHits:m.electricHits,discharges:w.discharges,stun,peakGap,finished:m.finished}));
 assert.ok(m.batHits>0,'weapon must physically connect');assert.ok(electric>0,'charge must discharge on contact');assert.equal(stun,1);assert.equal(w.discharges,electric);assert.ok(l.parts.every(p=>Number.isFinite(p.current.p.y)));
 }finally{l.dispose();}
});

test('charge lights switch on one at a time and electric impulse is doubled',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const m=new BoxingMatch(l,true),w=m.equipThunder(0);
 assert.equal(litSegments(w.charge),4);w.discharge();assert.equal(litSegments(w.charge),0);
 for(let i=1;i<=120;i++){w.tick();assert.equal(litSegments(w.charge),Math.floor(i/30));}
 assert.equal(electricKnockback(10),480);assert.equal(electricKnockback(100),580);
 assert.notEqual(w.handleCollider.handle,w.collider.handle);
 }finally{l.dispose();}
});
