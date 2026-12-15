import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,MAX_DUMMIES,MAX_PROPS,MAX_WEAPON_SLOTS,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
await RAPIER.init();
const tick=(lab,m,c=[])=>{m.manualStep();m.capturePhysics();lab.step();m.afterStep(c);};

test('team targeting ignores nearer allies and preserves neutral FFA behavior',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);
 const a=l.addDummyAt(v(0,0,0),0,42,'red'),b=l.addDummyAt(v(0,0,1.8),0,42,'red'),c=l.addDummyAt(v(0,0,5),0,42,'blue'),d=l.addDummyAt(v(3,0,0),0,42,'blue');
 const m=new BoxingMatch(l,true);
 assert.equal(m.opponent(a),d);assert.equal(m.opponent(b),c);assert.equal(m.opponent(c),b);
 assert.equal(l.enemies(a,b),false);assert.equal(l.enemies(a,c),true);
 assert.deepEqual(m.teamCounts,{red:2,blue:2,neutral:0});
 m.fighters[c].hp=0;m.fighters[d].hp=0;m.afterStep();
 assert.equal(m.finished,true);assert.equal(m.winningTeam,'red');assert.equal(m.opponent(a),null);
 const e=l.addDummyAt(v(-3,0,0),0,42,'blue');m.addFighter(e);
 assert.equal(m.finished,false);assert.equal(m.opponent(a),e);assert.equal(m.winningTeam,null);
 }finally{l.dispose();}
});

test('same-team fighters remain idle rather than deliberately boxing each other',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);l.addDummyAt(v(0,0,-.8),0,42,'red');l.addDummyAt(v(0,0,.8),Math.PI,42,'red');
 const m=new BoxingMatch(l,true),c=[new ActiveRagdollController(l,0),new ActiveRagdollController(l,1)];
 for(let k=0;k<240;k++){for(const a of c)a.step({combatTarget:m.target(a.unit),goal:m.goal(a.unit),brawlPose:m.stance(a.unit)});m.beforeStep(c);m.capturePhysics();l.step();m.afterStep(c);}
 assert.deepEqual(m.health,[100,100]);assert.equal(m.hits,0);assert.equal(m.opponent(0),null);
 }finally{l.dispose();}
});

test('a same-team accidental weapon collision still discharges and damages',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);l.addDummyAt(v(0,0,0),0,42,'red');l.addDummyAt(v(3,0,0),0,42,'red');l.setGravity(0);
 const m=new BoxingMatch(l,true),w=m.equipThunder(0);w.drop();const p=l.get('torso',1).body.translation();
 w.body.setTranslation(v(p.x-.85,p.y-.75,p.z),true);w.body.setRotation({x:0,y:0,z:0,w:1},true);w.body.setLinvel(v(4,0,0),true);
 for(let i=0;i<35;i++)tick(l,m);
 assert.equal(m.opponent(0),null);assert.equal(w.discharges,1);assert.ok(m.health[1]<100);
 }finally{l.dispose();}
});

test('expanded slots retain real physical contacts and exact high-slot weapon exclusion',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);l.setGravity(0);
 for(let i=0;i<14;i++)l.addDummyAt(v((i%7)*3-9,0,Math.floor(i/7)*4-2),0,42,i%2?'blue':'red');
 const m=new BoxingMatch(l,true),a=12,b=13,w=m.equipThunder(a);
 assert.ok(w);assert.ok(l.get('torso',b).collider.collisionGroups()!==0);
 // A dropped high-slot weapon is still excluded from its former owner,
 // but must collide with a different rig using the same membership bit.
 w.drop();const p=l.get('torso',b).body.translation();
 w.body.setTranslation(v(p.x-.85,p.y-.75,p.z),true);w.body.setRotation({x:0,y:0,z:0,w:1},true);w.body.setLinvel(v(4,0,0),true);
 for(let k=0;k<35;k++)tick(l,m);
 console.log('HIGH_SLOT',JSON.stringify({health:m.health[b],discharges:w.discharges}));
 assert.equal(w.discharges,1);assert.ok(m.health[b]<100);
 assert.ok(MAX_DUMMIES>=32&&MAX_PROPS>=64&&MAX_WEAPON_SLOTS-MAX_DUMMIES>=32);
 }finally{l.dispose();}
});
