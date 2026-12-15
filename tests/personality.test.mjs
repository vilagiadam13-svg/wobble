import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {personality,blink,eyeLook} from '../src/personality.ts';
import {RagdollLab,parts} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
await RAPIER.init();
test('individual seeded eyes blink briefly and look within bounds',()=>{
 const p=personality(42);assert.deepEqual(p,personality(42));assert.notDeepEqual(p,personality(43));assert.notEqual(p.eyes[0],p.eyes[1]);
 let closed=0,open=0;for(let i=0;i<1200;i++){const t=i/60,b=blink(t,p),g=eyeLook(t,p,.95,-.95);assert.ok(b>=.065-1e-8&&b<=1);if(b<.2)closed++;if(b===1)open++;assert.ok(Math.abs(g.x)<=1&&Math.abs(g.y)<=1);}
 assert.ok(closed>0&&open>1000);assert.equal(blink(1,p,true),.065);
});
test('varied physical rigs retain topology, seeded shape sizes and active stance',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42);for(let i=1;i<6;i++)l.addDummy('standing',true,42+i*1013);
 const cs=l.units.map((_,i)=>new ActiveRagdollController(l,i));
 assert.equal(l.parts.length,90);assert.equal(l.joints.length,84);
 assert.ok(new Set(l.units.map(m=>m.get('head').def.size.x)).size===6);
 for(const p of l.parts){const base=parts.find(b=>b.name===p.def.name);assert.ok(p.def.size.x/base.size.x>=.90&&p.def.size.x/base.size.x<=1.101);if(p.def.form!=='ball')assert.equal(p.def.size.y,base.size.y);}
 let good=0;for(let i=0;i<360;i++){for(const c of cs)c.step({brawlPose:'ready'});l.step();if(i>=120)good+=cs.filter(c=>c.tiltDegrees<30&&l.get('pelvis',c.unit).body.translation().y>1).length;}
 console.log('VARIATION',JSON.stringify({good,total:1440,gap:l.currentGap,headSizes:l.units.map(m=>m.get('head').def.size.x)}));
 assert.ok(good>1300);assert.ok(l.currentGap<.10);
 assert.ok([...l.faces.values()].some(f=>Math.abs(f.x)>.15));l.removeDummy(1);assert.equal(l.faces.has(1),false);l.addDummy('standing',true,345);assert.equal(l.faces.get(1).age,0);
 }finally{l.dispose();}
});
test('varied FFA including Thunder Bat still lands a physical hit',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42);l.addDummy('standing',true,1055);
 const cs=l.units.map((_,i)=>new ActiveRagdollController(l,i)),m=new BoxingMatch(l,true);m.equipThunder(0);
 for(let i=0;i<4800&&!m.finished;i++){for(const c of cs)c.step({enabled:m.alive(c.unit),brawlPose:m.stance(c.unit),strength:m.power(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),defensiveLean:m.lean(c.unit)});m.beforeStep(cs);l.step();m.afterStep(cs);}
 console.log('VARIED_FFA',JSON.stringify({hits:m.hits,electric:m.electricHits,health:m.health,finished:m.finished}));
 assert.ok(m.hits>0);assert.ok(l.parts.every(p=>Number.isFinite(p.current.p.y)));
 }finally{l.dispose();}
});
