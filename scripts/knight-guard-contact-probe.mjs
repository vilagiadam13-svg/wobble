import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {captureShieldContact,readShieldContact} from '../src/knight-shield-contact.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();
for(const arena of ['grid','timber'])for(const seed of [42,167]){
 const l=new RagdollLab();
 try{
  l.reset('standing',seed,true,arena);
  const mid=arena==='timber'?-5:0;
  const ids=[l.addDummyAt(v(0,l.groundHeight(0,mid-2),mid-2),0,seed,'red'),
   l.addDummyAt(v(0,l.groundHeight(0,mid+2),mid+2),Math.PI,seed^0x9e3779b9,'blue')];
  const m=new BoxingMatch(l,true,process.env.KNIGHT_PARRY_PROBE==='1'),a=footmanArmor(l);
  const weapons=ids.map(i=>{assert.ok(a.equip(i));return m.equipFootmanWeapons(i);});
  assert.ok(weapons.every(Boolean));
  const cs=ids.map(i=>new ActiveRagdollController(l,i)),groups={},unseen=new Set(),any=new Set();
  for(let t=0;t<1650;t++){
   m.preparePickups();m.prepareRoam(true);
   for(const c of cs)c.step({enabled:m.alive(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit),strength:m.power(c.unit),idle:true});
   m.beforeStep(cs);m.capturePhysics();
   const captured=[];
   for(const i of ids){
    const j=1-i,f=m.fighters[i],defender=m.fighters[j],sword=weapons[i].sword,shield=weapons[j].shield;
    if(f.striking&&sword.committedEdge&&sword.joint&&shield.joint&&m.alive(i)&&m.alive(j)){
     const frame=captureShieldContact(l.world,shield.collider,sword.collider,l.simulationTick,true);
     if(frame)captured.push({i,j,attack:f.serial,move:f.knightMove,defender:defender.action,frame});
    }
   }
   l.step();
   for(const x of captured){
    let imp=0;l.world.contactPair(x.frame.shield,x.frame.source,m=>{for(let k=0;k<m.numContacts();k++)imp=Math.max(imp,m.contactImpulse(k));});
    const key=x.i+':'+x.attack;if(imp>.05)any.add(key);
    const hit=readShieldContact(l.world,x.frame,l.simulationTick);
    if(!hit||unseen.has(key))continue;
    unseen.add(key);groups[x.defender]=(groups[x.defender]??0)+1;
   }
   m.afterStep(cs);l.resolveDestruction();
   if(m.finished)break;
  }
  console.log('KNIGHT_GUARD_CONTACT_PROBE',JSON.stringify({seed,arena,anySwordAgainstShield:any.size,frontalGate:unseen.size,defenderActions:groups,attempts:m.knightGuardAttempts,parries:m.knightParries,hits:m.hits,shoves:m.knightShoveHits,repairs:l.integrityRepairs}));
 }finally{l.dispose();}
}
