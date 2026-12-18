import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {evaluatePlacement} from '../src/sandbox-catalog.ts';
import {RIGHT_LOOKOUT} from '../src/arena-layout.ts';
await RAPIER.init();

test('the right lookout lowers a real loaded walk without changing its supports or dropping gear',()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,'timber');
  const start=v(8.455,0,-4.435),landing=v(16.267,RIGHT_LOOKOUT.y,-5.799),yaw=7*Math.PI/12;
  const place=evaluatePlacement(l,'footman',start,yaw).point;assert.ok(place);
  const id=l.addDummyAt(place,yaw,71,'red'),c=new ActiveRagdollController(l,id),m=new BoxingMatch(l,true);
  const gear=m.equipFootmanWeapons(id);assert.ok(gear);assert.ok(footmanArmor(l).equip(id));l.spreadSpawn(id);
  const advance=goal=>{c.step({goal,manualGoal:!!goal,idle:true});m.manualStep();m.capturePhysics();l.step();m.afterStep([c]);l.resolveDestruction();};
  for(let i=0;i<45;i++)advance(null);
  let minHip=Infinity,maxDuck=0,crossed=false,outsideDuck=0,lastDuck=0;
  for(let i=0;i<975;i++){
   advance(landing);
   const p=l.get('pelvis',id).body.translation();
   assert.ok(Math.abs(c.duckDepth-lastDuck)<=.048,'lowering cannot snap to the target pose');lastDuck=c.duckDepth;
   if(p.x<13)outsideDuck=Math.max(outsideDuck,c.duckDepth);
   if(p.x>14.1&&c.duckDepth>.25&&c.footGroundMask&&Math.abs(l.supportHeight(p.x,p.z,p.y-.18)-landing.y)<.13){
    minHip=Math.min(minHip,p.y-landing.y);maxDuck=Math.max(maxDuck,c.duckDepth);
    if(Math.hypot(p.x-landing.x,p.z-landing.z)<.9){crossed=true;break;}
   }
   assert.notEqual(c.state,'fallen');
  }
  assert.ok(crossed&&maxDuck>.4&&minHip>.45&&minHip<.90,JSON.stringify({crossed,maxDuck,minHip}));
  assert.deepEqual([outsideDuck,l.integrityRepairs,m.health[id],m.physicalHits],[0,0,100,0]);
  assert.ok(gear.sword.joint?.isValid()&&gear.shield.joint?.isValid());
  c.reset();assert.equal(c.duckDepth,0);
 }finally{l.dispose();}
});
