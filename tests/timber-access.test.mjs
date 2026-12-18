import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {ArenaNavigation} from '../src/arena-navigation.ts';
import {minePoint,TIMBER} from '../src/arena-layout.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {evaluatePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();

const ground=(lab,p)=>v(p.x,lab.groundHeight(p.x,p.z),p.z);
test('the mine entrance stays solid overhead but has a direct ground route under the lintel',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'timber');lab.step();
  const exit=ground(lab,minePoint(0,0,4.7)),inside=ground(lab,minePoint(0,0,.35));
  const overhead=minePoint(0,0,1.9);
  const ceiling=lab.world.castRay(new RAPIER.Ray(v(overhead.x,1.6,overhead.z),v(0,1,0)),3,true);
  assert.ok(ceiling&&ceiling.timeOfImpact>1.24&&ceiling.timeOfImpact<1.6);
  assert.equal(TIMBER.blocks[lab.staticColliders.findIndex(c=>c.handle===ceiling.collider.handle)].navIgnore,true);
  assert.equal(new ArenaNavigation().steer(lab,v(exit.x,exit.y+1.12,exit.z),inside,1/60),inside);
  const wall=ground(lab,minePoint(1.65,0,0));
  assert.equal(evaluatePlacement(lab,'plain',wall,0).point,null);
 }finally{lab.dispose();}
});

test('camp rocks retain full collision and are not treated as cosmetic',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'timber');lab.step();
  const rock=ground(lab,{x:10.8,z:14.4});
  assert.equal(evaluatePlacement(lab,'plain',rock,0).point,null);
  const easternApproach=ground(lab,{x:14.42,z:15.92});
  assert.ok([0,Math.PI,Math.PI/2,-Math.PI/2].some(yaw=>evaluatePlacement(lab,'footman',easternApproach,yaw).point));
 }finally{lab.dispose();}
});

const routes=[
 {name:'mine center',from:minePoint(0,0,5.25),to:minePoint(0,0,.35),max:540},
 {name:'camp east lane',from:{x:14.75,z:14.3},to:{x:11.95,z:13.85},max:540,roundTrip:true},
];
for(const {name,from,to,max,roundTrip} of routes)for(const kind of ['plain','footman'])for(const reverse of roundTrip?[false]:[false,true])for(const seed of roundTrip?[42,71]:[42]){
 test(`Timber ${name} stays traversable ${roundTrip?'there and back':reverse?'outbound':'inbound'} for ${kind} (seed ${seed})`,()=>{
  const lab=new RagdollLab();
  try{
   lab.reset('standing',seed,true,'timber');
   const start=ground(lab,reverse?to:from),goal=ground(lab,reverse?from:to);
   const heading=Math.atan2(goal.x-start.x,goal.z-start.z);
   // Some legal floor points have a preferred spawn orientation, but the
   // exact coordinate is fixed and is never nudged around a collision.
   const yaw=[heading,0,Math.PI,Math.PI/2,-Math.PI/2].find(q=>evaluatePlacement(lab,kind,start,q).point);
   assert.notEqual(yaw,undefined,'legal catalog placement at the intended coordinate');
   const point=evaluatePlacement(lab,kind,start,yaw).point;
   const actor=lab.addDummyAt(point,yaw,seed,'red'),controller=new ActiveRagdollController(lab,actor),m=new BoxingMatch(lab,true);
   const kit=kind==='footman'?m.equipFootmanWeapons(actor):null;
   if(kit)assert.ok(footmanArmor(lab).equip(actor));
   const step=goal=>{
    controller.step({goal,manualGoal:!!goal,idle:true});m.manualStep();m.capturePhysics(true);
    lab.step();m.afterStep([controller]);lab.resolveDestruction(null,false);
   };
   for(let i=0;i<45;i++)step(null);
   let last=controller.state,fallen=0;
   const walk=(target,underCanopy)=>{
    let distance=Infinity;
    for(let n=0;n<max;n++){
     step(target);if(last!=='fallen'&&controller.state==='fallen')fallen++;last=controller.state;
     const p=lab.get('pelvis',actor).body.translation();
     distance=Math.hypot(p.x-target.x,p.z-target.z);
     // A normal walk goal stops just short. For the camp route also
     // require the pelvis to actually cross between the two east posts.
     if(distance<.81&&Math.abs(p.y-target.y-1.10)<.48&&(!underCanopy||p.x<12.87&&p.z>=12.1&&p.z<14.29))return;
    }
    assert.fail('walker ended '+distance.toFixed(2)+' m from the goal');
   };
   walk(goal,roundTrip);
   if(roundTrip)walk(start,false);
   assert.deepEqual([fallen,m.health[actor],m.physicalHits,lab.integrityRepairs],[0,100,0,0]);
   if(kit)assert.ok(kit.sword.joint?.isValid()&&kit.shield.joint?.isValid());
  }finally{lab.dispose();}
 });
}
