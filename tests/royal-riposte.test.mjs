import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();

function duel(arena,seed,armor=true,parry=true){
 const l=new RagdollLab();l.reset('standing',seed,true,arena);
 const mid=arena==='timber'?-5:0;
 const a=l.addDummyAt(v(0,l.groundHeight(0,mid-2),mid-2),0,seed,'red');
 const b=l.addDummyAt(v(0,l.groundHeight(0,mid+2),mid+2),Math.PI,seed^0x9e3779b9,'blue');
 const m=new BoxingMatch(l,true,parry),c=[new ActiveRagdollController(l,a),new ActiveRagdollController(l,b)];
 const gear=[a,b].map(i=>{const w=m.equipFootmanWeapons(i);assert.ok(w);if(armor)assert.ok(footmanArmor(l).equip(i));return w;});
 return {l,m,c,gear};
}

for(const [arena,seed] of [['grid',841],['timber',314159]])test('actual '+arena+' parry earns one later physical sword riposte',()=>{
 const {l,m,c,gear}=duel(arena,seed);try{
  const grants=[],spent=[];
  for(const [owner,w] of gear.entries()){
   const arm=w.sword.armRiposte.bind(w.sword),consume=w.sword.consumeRiposte.bind(w.sword);
   w.sword.armRiposte=(target,serial,tick)=>{
    const ok=arm(target,serial,tick);
    if(ok)grants.push({owner,target,serial,tick});
    return ok;
   };
   w.sword.consumeRiposte=(target,serial,tick,damage)=>{
    const bonus=consume(target,serial,tick,damage);
    if(bonus){spent.push({owner,target,serial,tick,damage,bonus});assert.equal(w.sword.hasRiposte(tick),false);}
    return bonus;
   };
  }
  for(let i=0;i<420&&spent.length===0;i++){
   m.preparePickups();m.prepareRoam(true);
   for(const a of c)a.step({enabled:m.alive(a.unit),goal:m.goal(a.unit),combatTarget:m.target(a.unit),brawlPose:m.stance(a.unit),defensiveLean:m.lean(a.unit),strength:m.power(a.unit),idle:true});
   m.beforeStep(c);m.capturePhysics(true);l.step();
   const priorHP=m.health,hits=m.hits;
   m.afterStep(c);l.resolveDestruction();
   if(spent.length){
    const s=spent[0],g=grants.find(g=>g.owner===s.owner&&g.target===s.target);
    assert.ok(g&&s.tick>g.tick&&s.tick<g.tick+150);
    assert.notEqual(s.serial,g.serial);
    assert.ok(s.bonus>0&&s.bonus<=4);
    assert.ok(Math.abs((priorHP[s.target.unit]-m.health[s.target.unit])-(s.damage+s.bonus))<1e-8);
    assert.equal(m.hits,hits+1);assert.equal(m.knightRiposteHits,1);
   }
  }
  assert.ok(m.knightParries>0&&m.knightRiposteGrants>0);
  assert.equal(spent.length,1);assert.equal(l.integrityRepairs,0);
 }finally{l.dispose();}
});

test('same attacker and sword only: no old swing, stack, double spend, detached kit or expired window',()=>{
 const {l,m,gear}=duel('grid',42,false);try{
  const sword=gear[0].sword,a=l.get('pelvis',0),b=l.get('pelvis',1);
  assert.ok(sword.armRiposte(b,2,100));
  assert.equal(sword.armRiposte(b,2,101),false);
  assert.equal(sword.consumeRiposte(b,2,101,20),0);
  assert.equal(sword.consumeRiposte(a,3,102,20),0);
  assert.equal(sword.consumeRiposte(b,3,102,6.99),0);
  assert.equal(sword.consumeRiposte(b,3,249,42),4);
  assert.equal(sword.consumeRiposte(b,3,249,42),0);
  assert.equal(sword.armRiposte(b,4,579),false);assert.ok(sword.armRiposte(b,4,580));
  assert.equal(sword.hasRiposte(729),true);assert.equal(sword.hasRiposte(730),false);
  assert.equal(sword.consumeRiposte(b,5,730,42),0);
  assert.ok(sword.armRiposte(b,5,1060));gear[0].shield.drop();
  assert.equal(sword.hasRiposte(1061),false);
  sword.drop();assert.equal(sword.riposte,null);
  assert.equal(m.knightRiposteHits,0);
 }finally{l.dispose();}
});
