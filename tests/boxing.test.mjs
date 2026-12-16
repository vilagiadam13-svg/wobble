import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,rotate,v} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {applySeed} from '../src/grab.ts';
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
 for(let i=0;i<7200&&!m.finished;i++){for(const c of cs)c.step({enabled:m.alive(c.unit),brawlPose:m.stance(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),defensiveLean:m.lean(c.unit)});m.beforeStep(cs);l.step();m.afterStep(cs);}
 console.log('BOXING',JSON.stringify({health:m.health,hits:m.hits,blocks:m.blocks,dodgeAttempts:m.dodgeAttempts,blockAttempts:m.blockAttempts,counters:m.counters,reactions:m.defensiveReactions,winner:m.winner,finished:m.finished,lastImpulse:m.lastImpulse,lastSpeed:m.lastSpeed,positions:cs.map(c=>l.get('pelvis',c.unit).body.translation())}));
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

test('seeded reactive fights: exercise both defenses, real arm interception and counters',()=>{
 const rows=[];
 for(const seed of [7,42,12345]){
  const l=new RagdollLab();try{
   l.reset('standing');l.addDummy('standing');applySeed(l,seed,0);applySeed(l,seed+1013,1);
   const cs=[0,1].map(i=>new ActiveRagdollController(l,i)),m=new BoxingMatch(l);
   let dodgeFrames=0,maxLean=0;
   for(let i=0;i<7200&&!m.finished;i++){
    for(const c of cs){const lean=m.lean(c.unit);c.step({enabled:m.alive(c.unit),brawlPose:m.stance(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),defensiveLean:lean});}
    m.beforeStep(cs);l.step();m.afterStep(cs);
    for(const c of cs){const lean=m.lean(c.unit);if(lean){dodgeFrames++;const u=rotate(v(0,1,0),l.get('torso',c.unit).body.rotation());maxLean=Math.max(maxLean,(u.x*lean.x+u.z*lean.z)/Math.hypot(lean.x,lean.z));}}
   }
   rows.push({seed,hits:m.hits,blocks:m.blocks,blockAttempts:m.blockAttempts,dodgeAttempts:m.dodgeAttempts,counters:m.counters,finished:m.finished,dodgeFrames,maxLean});
  }finally{l.dispose();}
 }
 console.log('DEFENSE_SWEEP',JSON.stringify(rows));
 assert.ok(rows.every(r=>r.finished&&r.hits>0),'fights must finish');
 assert.ok(rows.some(r=>r.blocks>0),'at least one actual arm interception');
 assert.ok(rows.some(r=>r.dodgeFrames>5&&r.maxLean>.08),'physical lateral lean');
 assert.ok(rows.some(r=>r.counters>0));
});

test('continuous FFA accepts challengers after a winner and preserves survivor HP',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.addDummy('standing',true);const m=new BoxingMatch(l,true);
 m.fighters[0].hp=61;m.fighters[1].hp=0;m.afterStep();assert.ok(m.finished);
 m.fighters[1].deadAge=2;assert.deepEqual(m.removeDefeated(1),[]);assert.deepEqual(m.removeDefeated(),[]);assert.equal(m.health[1],0); // isolated corpse remains
 assert.equal(l.removeDummy(1),true);assert.equal(m.health[1],-1);
 const unit=l.addDummy('standing',true);assert.equal(unit,1);m.addFighter(unit);
 assert.equal(m.finished,false);assert.equal(m.opponent(0),1);assert.equal(m.opponent(1),0);assert.deepEqual(m.health,[61,100]);
 }finally{l.dispose();}
});
test('FFA three fighters exchange physical hits, eliminate and retarget',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.addDummy('standing',true);l.addDummy('standing',true);
 const cs=l.units.map((_,i)=>new ActiveRagdollController(l,i)),m=new BoxingMatch(l,true);
 let close=0,engaged=0;
 for(let i=0;i<7200&&!m.finished;i++){
 for(const c of cs)if(c)c.step({enabled:m.alive(c.unit),brawlPose:m.stance(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),defensiveLean:m.lean(c.unit)});
 m.beforeStep(cs);l.step();m.afterStep(cs);
 for(const c of cs){if(!c||!m.alive(c.unit))continue;const t=m.target(c.unit);if(!t)continue;const p=l.get('pelvis',c.unit).body.translation(),d=Math.hypot(t.x-p.x,t.z-p.z);if(d<1.4){engaged++;if(d<.70)close++;}}
 }
 console.log('FFA',JSON.stringify({health:m.health,hits:m.hits,eliminations:m.eliminations,finished:m.finished,close,engaged}));
 assert.ok(m.hits>0&&m.eliminations>0);assert.ok(l.parts.every(p=>Number.isFinite(p.current.p.y)));assert.ok(engaged>0);
 }finally{l.dispose();}
});

test('wild FFA exercises different swings and actual heavy contact recoil',()=>{
 const rows=[];
 for(const seed of [7,42,12345]){
  const l=new RagdollLab();try{
   l.reset('standing');l.addDummy('standing',true);l.addDummy('standing',true);
   for(let j=0;j<3;j++)applySeed(l,seed+j*1013,j);
   const cs=l.units.map((_,i)=>new ActiveRagdollController(l,i)),m=new BoxingMatch(l,true);
   let maxTilt=0,maxSpeed=0;
   for(let i=0;i<7200&&!m.finished;i++){
    for(const c of cs)c.step({enabled:m.alive(c.unit),strength:m.power(c.unit),brawlPose:m.stance(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),defensiveLean:m.lean(c.unit)});
    m.beforeStep(cs);l.step();m.afterStep(cs);
    maxTilt=Math.max(maxTilt,...cs.filter(c=>m.alive(c.unit)).map(c=>c.tiltDegrees));
    maxSpeed=Math.max(maxSpeed,m.lastSpeed);
   }
   rows.push({seed,hits:m.hits,eliminations:m.eliminations,finished:m.finished,heavy:m.heavyHits,stagger:m.staggerEvents,launches:m.launches,combos:m.comboAttempts,moves:m.moveCounts,maxTilt,maxSpeed,health:m.health});
   assert.ok(l.parts.every(p=>Number.isFinite(p.current.p.y)));
  }finally{l.dispose();}
 }
 console.log('WILD',JSON.stringify(rows));
 assert.ok(rows.every(r=>r.hits>0&&r.eliminations>0),'FFA must produce real eliminations');
 assert.ok(rows.reduce((n,r)=>n+r.heavy,0)>0,'heavy physical contacts');
 assert.ok(rows.reduce((n,r)=>n+r.launches,0)>0,'grounded lunges');
 assert.ok(Object.keys(rows[0].moves).every(k=>rows.some(r=>r.moves[k]>0)),'all four attacks exercised');
 assert.ok(rows.some(r=>r.combos>0));
});

test('winner regains full muscle strength while waiting for a challenger',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.addDummy('standing',true);
 const cs=l.units.map((_,i)=>new ActiveRagdollController(l,i)),m=new BoxingMatch(l,true);
 m.fighters[0].stun=.6;m.fighters[1].hp=0;m.afterStep();
 assert.ok(m.finished&&m.power(0)<1);
 for(let i=0;i<60;i++)m.beforeStep(cs);
 assert.equal(m.power(0),1);assert.equal(m.fighters[0].hp,100);
 }finally{l.dispose();}
});

test('KO releases motors without resetting poses or linear/angular momentum',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const c=new ActiveRagdollController(l,0);
 for(let i=0;i<60;i++){c.step();l.step();}
 const p=l.get('torso');p.body.applyImpulse(v(35,12,22),true);p.body.applyTorqueImpulse(v(2,1,3),true);
 const read=()=>l.parts.map(p=>[p.body.translation(),p.body.rotation(),p.body.linvel(),p.body.angvel()]);
 const before=read();c.goLimp();assert.deepEqual(read(),before);assert.equal(c.state,'passive');
 c.step({enabled:true});assert.deepEqual(read(),before);assert.ok(l.limpUnits.has(0));
 const x=p.body.translation().x;for(let i=0;i<12;i++){c.step({enabled:false});l.step();}
 console.log('KO_CONTINUITY',JSON.stringify({dx:p.body.translation().x-x,velocity:p.body.linvel()}));
 assert.ok(p.body.translation().x>x+.05,'passive body continues moving');
 }finally{l.dispose();}
});
test('brawler approaches a distant target and retains a deliberate arm posture',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const c=new ActiveRagdollController(l,0);
 for(let i=0;i<120;i++){c.step({brawlPose:'ready'});l.step();}
 const start=l.get('pelvis').body.translation(),goal=v(start.x,0,start.z+5),handSamples=[];
 let first=0,maxSpeed=0;
 for(let i=0;i<300;i++){
 c.step({goal,combatTarget:goal,brawlPose:'ready'});l.step();
 const p=l.get('pelvis').body.translation(),vel=l.get('pelvis').body.linvel();
 if(i===179)first=p.z-start.z;maxSpeed=Math.max(maxSpeed,vel.z);
 if(i>60&&i%5===0){const t=l.get('torso').body.translation(),h=l.get('left hand').body.translation();handSamples.push(Math.hypot(h.x-t.x,h.z-t.z));}
 }
 console.log('RUSH',JSON.stringify({first,maxSpeed,handRange:[Math.min(...handSamples),Math.max(...handSamples)]}));
 assert.ok(first>1.5);assert.ok(maxSpeed>1.1);assert.ok(handSamples.every(n=>n<1.05));
 }finally{l.dispose();}
});
