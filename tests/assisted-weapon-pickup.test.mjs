import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,sub} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
await RAPIER.init();
const norm=p=>Math.hypot(p.x,p.y,p.z);
for(const arena of ['grid','timber'])for(const kind of ['thunder','fist'])for(const seed of [42,167])test('naturally placed loose '+kind+' is acquired by a solo Wobbler: '+arena+' seed '+seed,()=>{
 const l=new RagdollLab();try{
  l.reset('standing',seed,true,arena);
  const x=0,z=arena==='grid'?-4:-7,id=l.addDummyAt(v(x,l.groundHeight(x,z),z),0,seed),m=new BoxingMatch(l,true),c=new ActiveRagdollController(l,id);
  const px=x+.50,pz=z+1.65,w=m.spawnLoose(kind,v(px,l.groundHeight(px,pz)+1.3,pz),seed===42?0:Math.PI*.65);
  assert.ok(w&&!w.joint);const handle=w.body.handle,collider=w.collider.handle,slot=w.owner;
  let minHand=Infinity,claims=0,reaches=0,walking=0,falls=0,prev=c.state,acquired=null;const rejected={};m.pickupDiagnostic=reason=>{rejected[reason]=(rejected[reason]??0)+1;};
  for(let t=0;t<1200;t++){
   m.preparePickups();m.prepareRoam(true);if(m.pickupTarget(id))claims++;if(m.pickupReach(id))reaches++;
   c.step({enabled:m.alive(id),strength:m.power(id),idle:true,goal:m.goal(id),combatTarget:m.pickupTarget(id)??m.target(id),pickup:m.pickupReach(id),brawlPose:m.stance(id),defensiveLean:m.lean(id)});
   m.beforeStep([c]);m.capturePhysics();l.step();m.afterStep([c]);l.resolveDestruction();
   const h=l.get('right hand',id).body.translation();minHand=Math.min(minHand,norm(sub(h,w.body.translation())));
   if(c.walking)walking++;if(c.state==='fallen'&&prev!=='fallen')falls++;prev=c.state;
   if(w.joint){acquired=t+1;break;}
  }
  console.log('AUTONOMOUS_PICKUP',JSON.stringify({arena,kind,seed,acquired,claims,reaches,minHand,walking,falls,repairs:l.integrityRepairs,health:m.health[0],rejected}));
  assert.ok(acquired!==null,'solo fighter must actually acquire naturally placed item');
  const map=kind==='thunder'?l.weapons:l.fists;assert.equal(map.get(id),w);assert.equal(map.has(slot),false);assert.equal(w.body.handle,handle);assert.equal(w.collider.handle,collider);assert.equal(w.owner,id);
  assert.ok(norm(sub(w.body.translation(),l.get('right hand',id).body.translation()))<.12);assert.equal(l.integrityRepairs,0);assert.equal(m.health[0],100);
 }finally{l.dispose();}
});
