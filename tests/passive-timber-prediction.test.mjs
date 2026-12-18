import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,mul} from '../src/ragdoll.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {BoxingMatch} from '../src/boxing.ts';
await RAPIER.init();
test('predictive collision is scoped to the defeated Timber feet and shins',()=>{
 for(const arena of ['grid','timber']){
  const l=new RagdollLab();
  try{
   l.reset('standing',42,true,arena);const i=l.addDummyAt(v(0,l.groundHeight(0,-4.8),-4.8),0,42,'red');
   const j=l.addDummyAt(v(0,l.groundHeight(0,-7),-7),0,42,'blue');
   assert.equal(l.get('left foot',i).body.isCcdEnabled(),arena==='timber');
   l.makeLimp(i);
   for(const name of ['left foot','right foot','left shin','right shin']){
    assert.equal(l.get(name,i).body.isCcdEnabled(),false);
    assert.ok(Math.abs(l.get(name,i).body.softCcdPrediction()-(arena==='timber'?.18:0))<1e-6);
    assert.equal(l.get(name,j).body.isCcdEnabled(),arena==='timber');
   }
   assert.equal(l.get('head',i).body.isCcdEnabled(),true);
  }finally{l.dispose();}
 }
});
for(const [armored,kick,seed] of [[false,-16,7],[true,-16,167],[false,-33,42],[true,-33,93]])
 test('a hard Timber fall stays connected: '+JSON.stringify([armored,kick,seed]),()=>{
  const l=new RagdollLab();
  try{
   l.reset('standing',seed,true,'timber');
   const z=-4.8,i=l.addDummyAt(v(0,l.groundHeight(0,z)+4.9,z),0,seed,'red');
   if(armored){const m=new BoxingMatch(l,true);assert.ok(m.equipFootmanWeapons(i));assert.ok(footmanArmor(l).equip(i));}
   l.makeLimp(i);
   for(const p of l.units[i].values())p.body.applyImpulse(mul(v(.15,kick,.18),p.body.mass()),true);
   let foot=Infinity;
   for(let n=0;n<200;n++){
    l.step();l.resolveDestruction();
    for(const name of ['left foot','right foot']){
     const p=l.get(name,i).body.translation();foot=Math.min(foot,p.y-l.groundHeight(p.x,p.z));
    }
   }
   assert.ok(foot>-.18,JSON.stringify({foot,peak:l.peakGap}));
   assert.ok(l.peakGap<.22);assert.equal(l.integrityRepairs,0);
  }finally{l.dispose();}
 });
