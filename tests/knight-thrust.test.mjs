import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,sub} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {footmanArmor} from '../src/footman-armor.ts';
await RAPIER.init();
const length=p=>Math.hypot(p.x,p.y,p.z);
for(const seed of [42,167])test('real articulated thrust and recovery '+seed,()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');
  const a=l.addDummyAt(v(0,0,0),0,seed,'red'),b=l.addDummyAt(v(.18,0,1.63),Math.PI,167,'blue'),m=new BoxingMatch(l,true),c=new ActiveRagdollController(l,a),d=new ActiveRagdollController(l,b);
  const w=m.equipFootmanWeapons(a);assert.ok(w);assert.ok(footmanArmor(l).equip(a));
  const torso=l.get('torso',a),enemy=l.get('torso',b);
  const step=(phase)=>{c.step({idle:false,combatTarget:enemy.body.translation(),brawlPose:'engaged'});d.step({idle:false});w.drive(enemy.body.translation(),1,phase,false,3,b);m.manualStep();m.capturePhysics();l.step();m.afterStep([c,d]);};
  let chamber=0,extension=0,peakGrip=0,contact=0,impulse=0,peakForward=0,peakAxis=0;
  for(let k=0;k<120;k++)step(undefined);
  for(let k=0;k<17;k++)step(-1+k/17);
  chamber=w.sword.hand.body.translation().z-torso.body.translation().z;
  for(let k=0;k<21;k++){
   step(k/21);const h=w.sword.hand.body.translation(),p=torso.body.translation();
   extension=Math.max(extension,h.z-p.z);peakForward=Math.max(peakForward,w.sword.tip.z-p.z);peakAxis=Math.max(peakAxis,w.sword.axis.z);
   peakGrip=Math.max(peakGrip,length(sub(w.sword.body.translation(),h)));
   for(const part of l.units[b].values())l.world.contactPair(w.sword.collider,part.collider,m=>{for(let i=0;i<m.numContacts();i++){const j=m.contactImpulse(i);if(j>.2){contact++;impulse=Math.max(impulse,j);}}});
  }
  for(let k=0;k<90;k++)step(undefined);
  const recovered=w.sword.hand.body.translation().z-torso.body.translation().z;
  console.log('KNIGHT_THRUST',JSON.stringify({seed,chamber,extension,peakForward,peakAxis,contact,impulse,peakGrip,recovered,repairs:l.integrityRepairs,health:m.health}));
  assert.ok(extension-chamber>.25,'physical palm extends forward from chamber');
  assert.ok(peakAxis>.75&&peakForward>1.1,'blade actually extends along attack line');
  assert.ok(contact>0&&impulse>.2,'actual sword blade contact with opposing rig');
  assert.ok(extension-recovered>.20,'actual palm retracts after attack');
  assert.ok(peakGrip<.12);assert.equal(l.integrityRepairs,0);
 }finally{l.dispose();}
});
