import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {evaluatePlacement} from '../src/sandbox-catalog.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();

for(const [x,kind,seed] of [[-10,'plain',167],[-10,'footman',927],[2.5,'plain',71],[2.5,'footman',42]])test(kind+' crosses an intact Timber bridge without taking walking damage at '+x,()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,'timber');
  const z=18.7,yaw=Math.PI,verdict=evaluatePlacement(l,kind,v(x,l.supportHeight(x,z,.52),z),yaw);
  assert.ok(verdict.point,'ordinary catalog placement must be legal');
  const id=l.addDummyAt(verdict.point,yaw,seed,'red'),controller=new ActiveRagdollController(l,id),m=new BoxingMatch(l,true);
  if(kind==='footman'){assert.ok(m.equipFootmanWeapons(id));assert.ok(footmanArmor(l).equip(id));}
  const goal=v(x,l.groundHeight(x,11.2),11.2);
  let onDeck=0,reached=false;
  for(let n=0;n<1000;n++){
   const walk=n<45?null:goal;
   controller.step({goal:walk,manualGoal:!!walk,idle:true});m.manualStep();m.capturePhysics(true);l.step();m.afterStep([controller]);l.resolveDestruction(null,false);
   const p=l.get('pelvis',id).body.translation();
   if(p.z>13&&p.z<17&&Math.abs(p.x-x)<.9&&controller.walking&&controller.footGroundMask!==0)onDeck++;
   if(n>=45&&Math.hypot(p.x-goal.x,p.z-goal.z)<.85&&Math.abs(p.y-goal.y-1.10)<.48){reached=true;break;}
  }
  assert.ok(reached&&onDeck>100,JSON.stringify({reached,onDeck,kind,x}));
  assert.equal(m.physicalHits,0);
  assert.equal(m.health[id],100);
  assert.equal(l.integrityRepairs,0);
 }finally{l.dispose();}
});

test('a deliberate free drop above the same Timber bridge still registers a real impact',()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,'timber');
  const id=l.addDummyAt(v(-10,4.5,15),Math.PI,167,'red'),m=new BoxingMatch(l,true);
  let fallEvent=false;
  const original=m.physical.read.bind(m.physical);
  m.physical.read=lab=>{
   const hits=original(lab);
   if(hits.some(h=>h.floor&&h.damage>0&&h.speed>3.2))fallEvent=true;
   return hits;
  };
  for(let n=0;n<180&&!fallEvent;n++){m.manualStep();m.capturePhysics(true);l.step();m.afterStep([]);}
  assert.equal(fallEvent,true);
  assert.ok(m.physicalHits>0&&m.health[id]<100);
 }finally{l.dispose();}
});
